"""Independent native-ID and completeness regressions for combat equipment."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.combat_equipment import (  # noqa: E402
    QUALIFIERS,
    acquisition_condition_text,
    acquisition_facts,
    apply_acquisition_facts,
    basic_melee_mechanism,
    fill_basic_melee_mechanisms,
    prepare,
    project_equipment_overviews,
    project_held_effects,
    project_player_acquisitions,
    project_recipe_unlocks,
    project_shop_names,
    project_special_actions,
    registry_item_id,
    validate,
    validate_capture,
)
from stardew_guide.data.combat_equipment import (  # noqa: E402
    build as equipment_facts,
)
from stardew_guide.data.public_definitions import project_definitions  # noqa: E402
from stardew_guide.data.shop_contexts import resolve_shop_context, shop_context_request  # noqa: E402


def fixture():
    assets = {name: {} for name in QUALIFIERS}
    assets.update(Strings={}, Buffs={}, Shops={}, CraftingRecipes={})
    assets["Weapons"] = {
        "alpha": dict(
            Name="Native Alpha",
            DisplayName="同名",
            Description="剑",
            Type=3,
            MinDamage=10,
            MaxDamage=20,
            Speed=1,
            Defense=2,
            Knockback=1,
            CritChance=0.02,
            CritMultiplier=3,
            CustomFields=None,
        ),
        "beta": dict(
            Name="Native Beta",
            DisplayName="同名",
            Description="剑",
            Type=3,
            MinDamage=20,
            MaxDamage=30,
            Speed=-1,
            Defense=0,
            Knockback=2,
            CritChance=0.05,
            CritMultiplier=4,
            CustomFields=None,
        ),
        "sling": dict(
            Name="Native Sling",
            DisplayName="不是名字判断",
            Description="原生",
            Type=4,
            MinDamage=1,
            MaxDamage=3,
            Speed=308,
            CustomFields=None,
        ),
        "bow": dict(
            Name="Native Bow",
            DisplayName="也不看名字",
            Description="弓",
            Type=0,
            MinDamage=0,
            MaxDamage=0,
            Speed=0,
            CustomFields={"Bow": "True"},
        ),
        "shield": dict(
            Name="Native Shield",
            DisplayName="剑的名字",
            Description="盾",
            Type=3,
            MinDamage=2,
            MaxDamage=3,
            Speed=1,
            Defense=2,
            CustomFields={"DN.SnS_Shield": "True", "ArmorValue": "35"},
        ),
    }
    assets["Objects"] = {
        "390": dict(
            Name="Stone", DisplayName="石头", Description="", Type="Basic", Category=-2
        ),
        "fruit": dict(
            Name="Fruit", DisplayName="水果", Description="", Type="Basic", Category=-79
        ),
        "arrow": dict(
            Name="Arrow",
            DisplayName="木头名字",
            Description="",
            Type="Basic",
            Category=0,
            ContextTags=["arrow_item"],
        ),
        "armor": dict(
            Name="Armor",
            DisplayName="衬衫名字",
            Description="",
            Type="Basic",
            Category=-29,
            ContextTags=["armor_item"],
            CustomFields={"ArmorValue": "25"},
        ),
        "ring": dict(
            Name="Ring",
            DisplayName="上衣名字",
            Description="",
            Type="Ring",
            Category=-96,
        ),
    }
    assets["Shirts"]["shirt"] = dict(
        Name="Shirt", DisplayName="背包名字", Description="上衣", CanBeDyed=False
    )
    assets["Pants"]["pants"] = dict(
        Name="Pants", DisplayName="裤子", Description="裤装", CanBeDyed=True
    )
    identities = {
        f"({qualifier}){key}": dict(
            pack="V", requires=[], sourceRefs=["fixture:" + name + "#" + key]
        )
        for name, qualifier in QUALIFIERS.items()
        for key in assets[name]
    }
    return assets, identities


class EquipmentTests(unittest.TestCase):
    def test_native_owner_projection_preserves_source_author_and_rules(self):
        from stardew_guide.data.combat_equipment import project_content_ownership

        ids = [
            "Cornucopia_" + suffix
            for suffix in ["Salt", "SeaSalt", "WheatNoodles", "CornFlour"]
        ]

        def item(native, pack, source_pack):
            qid = "(O)" + native
            return dict(
                id=qid,
                pack=pack,
                requires=[],
                sourceRefs=["original-author#" + native],
                acquisitions=[
                    dict(
                        id="offer:" + native,
                        itemIds=[qid],
                        pack=source_pack,
                        requires=sorted({pack, source_pack}),
                        price=123,
                        conditions=[{"native": "unchanged"}],
                        sourceRefs=["original-shop#" + native],
                    )
                ],
            )

        data = dict(
            items=[
                item(native, "CR", "BF" if native.endswith("SeaSalt") else "CR")
                for native in ids
            ],
            equipment=[],
        )
        before = copy.deepcopy(data)
        ref = "native-content-ownership:assets:itemPacks"
        result = project_content_ownership(data, {native: "AM" for native in ids}, ref)
        self.assertEqual(data, before)
        for original, row in zip(before["items"], result["items"]):
            self.assertEqual(row["pack"], "AM")
            self.assertEqual(
                row["sourceRefs"], [*original["sourceRefs"], ref + "#" + row["id"][3:]]
            )
            source = row["acquisitions"][0]
            expected = copy.deepcopy(original["acquisitions"][0])
            expected["requires"] = sorted({"AM", expected["pack"]})
            self.assertEqual(source, expected)
        mixed = copy.deepcopy(data)
        mixed["items"].append(item("nativeCR", "CR", "CR"))
        mixed["items"][0]["acquisitions"][0]["itemIds"].append("(O)nativeCR")
        self.assertEqual(
            project_content_ownership(mixed, {native: "AM" for native in ids}, ref)[
                "items"
            ][0]["acquisitions"][0]["requires"],
            ["AM", "CR"],
        )
        self.assertEqual(project_content_ownership(data, {}, ref), data)

    def test_current_four_early_defaults_use_effective_native_owner(self):
        root = Path(__file__).resolve().parents[2] / "data_sources"
        result = equipment_facts(root, "modded")
        items = {row["id"]: row for row in result["items"]}
        ref = "native-content-ownership:assets:itemPacks"
        for suffix in ["Salt", "SeaSalt", "WheatNoodles", "CornFlour"]:
            native = "Cornucopia_" + suffix
            row = items["(O)" + native]
            self.assertEqual(row["pack"], "AM")
            self.assertIn(ref + "#" + native, row["sourceRefs"])
            self.assertIn(
                "combat.equipment.author:CR:data/basicingredients.json#" + native,
                row["sourceRefs"],
            )
            for acquisition in row["acquisitions"]:
                self.assertIn("AM", acquisition["requires"])

    def test_player_acquisition_keeps_barter_currency_and_raw_conditions_separate(self):
        assets, identities = fixture()
        assets["Shops"]["exchange"] = dict(
            Currency=0,
            Items=[
                dict(
                    Id="barter",
                    ItemId="(O)ring",
                    Price=0,
                    TradeItemId="390",
                    TradeItemAmount=100,
                    Condition="PLAYER_STAT Current mastery_4 1",
                )
            ],
        )
        assets["Shops"]["tokens"] = dict(
            Currency=1,
            Items=[
                dict(
                    Id="coins",
                    ItemId="(O)ring",
                    Price=1000,
                    Condition="MINE_LOWEST_LEVEL_REACHED 40",
                )
            ],
        )
        source = project_shop_names(
            apply_acquisition_facts(
                prepare(profile="vanilla", assets=assets, identities=identities), {}
            ),
            {
                "exchange": ("节日摊位", ["fixture:exchange"]),
                "tokens": ("星星币商店", ["fixture:tokens"]),
            },
        )
        before = copy.deepcopy(source)
        adapted = project_player_acquisitions(source, assets["Shops"])
        for group in ("items", "equipment"):
            entries = {
                value["offerId"]: value
                for value in next(
                    row for row in adapted[group] if row["id"] == "(O)ring"
                )["acquisitions"]
            }
            trade, tokens = entries["barter"], entries["coins"]
            self.assertEqual(
                trade["purchase"],
                dict(
                    currency=0,
                    price=0,
                    quotedPrice=0,
                    tradeItemId="(O)390",
                    tradeAmount=100,
                ),
            )
            self.assertEqual(trade["player"]["costText"], "石头 ×100")
            self.assertNotIn("0g", trade["player"]["costText"])
            self.assertEqual(trade["conditionText"], "PLAYER_STAT Current mastery_4 1")
            self.assertEqual(trade["player"]["conditionText"], "已解锁战斗精通")
            self.assertEqual(tokens["player"]["costText"], "1000星星币")
            self.assertEqual(tokens["player"]["conditionText"], "曾到达矿井第40层")
        self.assertEqual(source, before)

    def test_quotes_apply_native_two_layers_without_changing_raw_price_or_trade(self):
        assets, identities = fixture()
        assets["Shops"]["quote"] = dict(
            Currency=0,
            PriceModifiers=[dict(Modification="Multiply", Amount=2)],
            Items=[
                dict(
                    Id="layers",
                    ItemId="(O)ring",
                    Price=101,
                    PriceModifiers=[dict(Modification="Multiply", Amount=0.8)],
                ),
                dict(
                    Id="ignore",
                    ItemId="(O)ring",
                    Price=75,
                    IgnoreShopPriceModifiers=True,
                ),
                dict(
                    Id="conditional",
                    ItemId="(O)ring",
                    Price=75,
                    IgnoreShopPriceModifiers=True,
                    PriceModifiers=[
                        dict(
                            Modification="Multiply",
                            Amount=0.5,
                            Condition="PLAYER_STAT Current native.progress 1",
                        )
                    ],
                ),
                dict(
                    Id="trade",
                    ItemId="(O)ring",
                    Price=0,
                    TradeItemId="390",
                    TradeItemAmount=2,
                ),
            ],
        )
        source = project_shop_names(
            apply_acquisition_facts(
                prepare(profile="vanilla", assets=assets, identities=identities), {}
            ),
            {"quote": ("明确商店", ["fixture:quote"])},
        )
        before = copy.deepcopy(source)
        current = project_player_acquisitions(source, assets["Shops"])
        for group in ("items", "equipment"):
            offers = {
                value["offerId"]: value
                for value in next(
                    row for row in current[group] if row["id"] == "(O)ring"
                )["acquisitions"]
            }
            self.assertEqual(offers["layers"]["purchase"]["price"], 101)
            self.assertEqual(
                offers["layers"]["purchase"]["quotedPrice"],
                160,
                "Each native price layer truncates separately",
            )
            self.assertEqual(offers["layers"]["player"]["costText"], "160g")
            self.assertEqual(offers["ignore"]["purchase"]["quotedPrice"], 75)
            self.assertEqual(
                offers["conditional"]["purchase"]["quotedPrice"],
                None,
                "An unresolved conditional price cannot be claimed fixed",
            )
            self.assertEqual(
                offers["conditional"]["player"]["costText"], "价格依商店实际供货"
            )
            self.assertEqual(offers["trade"]["player"]["costText"], "石头 ×2")
        self.assertEqual(source, before)

    def test_shared_shop_context_uses_native_identity_and_explicit_evidence(self):
        identity = "FlashShifter.StardewValleyExpandedCP_RedJunimoVendor"
        self.assertEqual(
            shop_context_request(identity), ("SVE", "ShopsDialogue.RedJunimo")
        )
        self.assertEqual(
            resolve_shop_context(
                identity,
                "已收录作者店铺对话",
                ["fixture:locale#ShopsDialogue.RedJunimo"],
            ),
            ("红色祝尼魔商人", ["fixture:locale#ShopsDialogue.RedJunimo"]),
        )
        self.assertIsNone(shop_context_request("same displayed name"))
        self.assertIsNone(
            resolve_shop_context("unknown.native.shop", "有名商店", ["fixture:locale"])
        )
        for text, refs in [
            ("", ["fixture:locale"]),
            ("(no translation:native.key)", ["fixture:locale"]),
            ("已解析", []),
        ]:
            with self.subTest(text=text, refs=refs), self.assertRaises(ValueError):
                resolve_shop_context(identity, text, refs)

    def test_player_conditions_keep_native_scope_probability_and_unknown_progress(self):
        label = acquisition_condition_text
        self.assertEqual(
            label("PLAYER_STAT Current ticketPrizesClaimed 11"),
            "已用奖券兑换奖励至少11次",
        )
        self.assertEqual(
            label(
                "PLAYER_HAS_MAIL Current MythFlowerLetter",
                mail_titles={"MythFlowerLetter": "先知对花朵的奖赏"},
            ),
            "已寄出或收到信件《先知对花朵的奖赏》",
        )
        self.assertEqual(label("RANDOM 0.5"), "随机供货，概率50%")
        self.assertEqual(
            label("SYNCED_RANDOM day native_key 0.5"), "每日随机供货，概率50%"
        )
        self.assertEqual(
            label("SYNCED_RANDOM day krobus_bread 0.0196078431"), "每日随机供货，概率2%"
        )
        self.assertEqual(label("IS_MULTIPLAYER"), "多人游戏")
        self.assertEqual(label("s Combat 4"), "战斗等级达到4级时学会配方")
        self.assertEqual(
            label('ANY "DAY_OF_WEEK Wednesday" "!true"'),
            "满足任一条件：星期三；或不开放",
        )
        self.assertEqual(
            label("开放6:00–24:00。未启用SVE时摊位在山地(54,7)，启用SVE时在(80,10)。"),
            "另有获取条件（具体要求待补充）",
        )
        unknown = label("PLAYER_HAS_SEEN_EVENT Current native.unknown")
        self.assertIn("剧情名称待补充", unknown)
        self.assertNotIn("native.unknown", unknown)
        self.assertNotIn("PLAYER_", unknown)
        self.assertEqual(
            label("PLAYER_HAS_SEEN_EVENT Host 502261"),
            "主机玩家：已完成相关剧情（剧情名称待补充）",
        )
        self.assertEqual(
            label(
                (
                    "PLAYER_HAS_SEEN_EVENT Any native.event, "
                    "!PLAYER_HAS_CRAFTING_RECIPE Current native.recipe"
                )
            ),
            "至少一位玩家（含离线玩家）：已完成相关剧情（剧情名称待补充）；不满足「已学会对应制作配方」时",
        )
        self.assertEqual(
            label("PLAYER_HAS_MAIL All native.mail"),
            "所有玩家（含离线玩家）：需要相关信件进度（信件要求待补充）",
        )
        self.assertEqual(
            label(
                (
                    "PLAYER_HEARTS Current Krobus 10, !PLAYER_NPC_RELATIONSHIP "
                    "Current Any Engaged Married"
                ),
                npc_names={"Krobus": "科罗布斯"},
            ),
            "与科罗布斯的关系达到10心；未与任何人物处于订婚或结婚状态",
        )
        self.assertEqual(
            label("PLAYER_HEARTS Current AnyDateable 8"),
            "与任一可约会人物的关系达到8心",
        )

    def test_forged_result_equipment_text_preserves_native_effect_rules(self):
        import json

        package = Path(__file__).resolve().parents[2] / "data_sources"
        captured = project_definitions(
            json.loads((package / "facts/equipment.json").read_text("utf8")),
            content=True,
        )
        old = {row["id"]: row for row in captured["equipment"]}
        facts = equipment_facts(package, "modded")
        current = {row["id"]: row for row in facts["equipment"]}
        expected = {
            "(W)DN.SnS_ArtificerShield": (
                "projectiles",
                1.75,
                "multiplier",
                "主手或副手持有：远程弹药伤害×175%（取整）",
            ),
            "(W)DN.SnS_SorcererShield": (
                "throw-shockwave",
                0.15,
                "probability",
                "投盾命中：15%概率产生震荡波",
            ),
            "(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities": (
                "companion",
                None,
                None,
                None,
            ),
        }
        for item_id, (suffix, value, unit, summary) in expected.items():
            native_id = item_id + ":" + suffix
            source = next(
                effect
                for effect in old[item_id]["effects"]
                if effect["id"] == native_id
            )
            effect = next(
                effect
                for effect in current[item_id]["effects"]
                if effect["id"] == native_id
            )
            self.assertEqual(effect["value"], value)
            self.assertEqual(effect["unit"], unit)
            self.assertEqual(effect.get("summary"), summary)
            self.assertEqual(
                {
                    key: val
                    for key, val in effect.items()
                    if key not in ("text", "conditionText", "summary")
                },
                {
                    key: val
                    for key, val in source.items()
                    if key not in ("text", "conditionText", "summary")
                },
            )
            self.assertNotRegex(
                effect["text"] + " " + effect["conditionText"],
                r"GetAmmoDamage|Damage|Rafseazz|CustomCompanions",
            )
        projectile = next(
            effect
            for effect in current["(W)DN.SnS_ArtificerShield"]["effects"]
            if effect["id"].endswith(":projectiles")
        )
        self.assertIn("乘175%后取整数", projectile["text"])
        self.assertIn("不增加武器的基础近战伤害", projectile["text"])
        shockwave = next(
            effect
            for effect in current["(W)DN.SnS_SorcererShield"]["effects"]
            if effect["id"].endswith(":throw-shockwave")
        )
        self.assertIn("15%概率", shockwave["text"])
        self.assertIn("本次投盾的实际伤害为计算基础", shockwave["text"])
        companion = next(
            effect
            for effect in current["(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities"][
                "effects"
            ]
            if effect["id"].endswith(":companion")
        )
        self.assertIn("1名仅作外观跟随", companion["text"])
        self.assertEqual(
            companion["conditionText"], "佩戴戒指，并启用山脊村及其随行伙伴组件时"
        )
        for item_id in ("(W)DN.SnS_Bow", "(W)DN.SnS_longlivetheking_gun"):
            for effect in current[item_id]["effects"]:
                self.assertNotRegex(
                    effect["text"], r"GetAmmoDamage|arrow_item|bullet_item"
                )
                self.assertIn("25", effect["text"])
        channels = {
            entry["id"]: entry
            for row in current.values()
            for entry in row["acquisitions"]
        }
        treasure = channels["fishing-treasure:(W)14"]
        self.assertIn(
            "clearWaterDistance",
            treasure["conditionText"],
            "Captured raw formula remains available",
        )
        self.assertIn(
            "5%×(1＋每日运气)×(离岸距离÷5)", treasure["player"]["conditionText"]
        )
        for identity in (
            "hidden:legendarySword",
            "hidden:GoldenScythe",
            "hidden:ForestPylon",
            "fishing-treasure:(W)14",
            "fishing-treasure:(W)51",
        ):
            self.assertNotRegex(
                channels[identity]["player"]["conditionText"],
                (
                    "legendarySword|gotGoldenScythe|WizardHatch|MagicWarp|specialItem|"
                    "clearWaterDistance|Next\\("
                ),
            )
        prices = {
            row["id"]: {
                entry["offerId"]: entry["player"]["costText"]
                for entry in row["acquisitions"]
                if entry["kind"] == "shop"
            }
            for row in current.values()
        }
        self.assertIn("卡利科三花蛋 ×100", prices["(TR)MagicHairDye"].values())
        self.assertIn("1000星星币", prices["(O)888"].values())
        self.assertIn(
            "灵魂精华 ×250",
            prices["(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring"].values(),
        )
        glove = current["(O)Rafseazz.RSVCP_Glove_of_the_Assassin"]
        self.assertIn("除以2并向下取整，最低为2", glove["effects"][0]["text"])
        self.assertIn("画面右侧或下侧", glove["effects"][1]["text"])
        for effect in glove["effects"]:
            self.assertNotRegex(
                effect["text"], r"NPC\.|withinPlayerThreshold|max\(|前缀"
            )
        for item_id, offer_id, quote in [
            ("(O)368", "(O)368", 100),
            (
                "(O)FlashShifter.StardewValleyExpandedCP_Birch_Syrup",
                "FlashShifter.StardewValleyExpandedCP_Birch_Syrup",
                5000,
            ),
        ]:
            source = next(
                value
                for value in next(
                    row for row in facts["items"] if row["id"] == item_id
                )["acquisitions"]
                if value["shopId"] == "SeedShop" and value["offerId"] == offer_id
            )
            self.assertEqual(source["purchase"]["quotedPrice"], quote)

    def test_trinket_identity_requires_native_type_or_real_keychain_tag(self):
        base = self.prepare()
        for native_type, slot, tags in [
            ("T", "trinket", []),
            ("O", "weapon-keychain", []),
            ("O", "trinket", ["keychain_item"]),
        ]:
            damaged = copy.deepcopy(base)
            item = next(item for item in damaged["items"] if item["id"] == "(O)ring")
            row = next(row for row in damaged["equipment"] if row["id"] == "(O)ring")
            item.update(nativeType=native_type, contextTags=tags)
            row.update(categoryId="trinkets", slot=slot, nativeType=native_type)
            with (
                self.subTest(nativeType=native_type, slot=slot, tags=tags),
                self.assertRaisesRegex(ValueError, "native Trinket"),
            ):
                validate_capture(damaged)

    def test_held_buff_preserves_native_tools_and_materials_without_trinket_identity(
        self,
    ):
        assets, identities = fixture()
        assets["Buffs"]["native:curse"] = dict(Effects=dict(LuckLevel=-10, Defense=-10))
        tools = ["Hoe", "Pickaxe", "Axe", "WateringCan"]
        held_ids = ["(T)native:" + kind for kind in tools] + [
            "(O)native:ore",
            "(O)native:bar",
        ]
        for kind in tools:
            assets["Tools"]["native:" + kind] = dict(
                Name="Native " + kind,
                DisplayName="魔法饰品",
                Description="同名不参与分类",
                ClassName=kind,
                UpgradeLevel=5,
                ConventionalUpgradeFrom=None,
            )
        for kind in ("ore", "bar"):
            assets["Objects"]["native:" + kind] = dict(
                Name="Native " + kind,
                DisplayName="魔法饰品",
                Description="同名不参与分类",
                Type="Basic",
                Category=-15,
            )
        assets["Objects"]["native:keychain"] = dict(
            Name="Keychain",
            DisplayName="锄头",
            Description="",
            Type="Basic",
            Category=-2,
            ContextTags=["keychain_item"],
        )
        assets["Trinkets"]["native:trinket"] = dict(
            Name="Trinket", DisplayName="锄头", Description=""
        )
        for item_id in [*held_ids, "(O)native:keychain", "(TR)native:trinket"]:
            identities[item_id] = dict(
                pack="SNS", requires=["ES"], sourceRefs=["fixture:" + item_id]
            )
        rules = [
            dict(
                id="wearable:" + item_id + ":native:curse",
                itemId=item_id,
                buffId="native:curse",
                conditions=[],
                conditionText="",
                requires=["SNS"],
                sourceRefs=["fixture:wearable:" + item_id],
                note="原生手持机制",
            )
            for item_id in held_ids
        ]
        before = copy.deepcopy((assets, identities, rules))
        result = prepare(
            profile="modded", assets=assets, identities=identities, wearable_rules=rules
        )
        items = {row["id"]: row for row in result["items"]}
        equipment = {row["id"]: row for row in result["equipment"]}
        self.assertFalse(set(held_ids).intersection(equipment))
        self.assertEqual(equipment["(O)native:keychain"]["categoryId"], "trinkets")
        self.assertEqual(equipment["(TR)native:trinket"]["categoryId"], "trinkets")
        self.assertTrue(all("heldEffect" in item for item in items.values()))
        self.assertIsNone(items["(O)native:keychain"]["heldEffect"])
        for item_id in held_ids:
            held = items[item_id]["heldEffect"]
            self.assertEqual(
                {
                    effect["stat"]: effect["value"]
                    for effect in held["effects"]
                    if effect["stat"]
                },
                dict(LuckLevel=-10, Defense=-10),
            )
            self.assertEqual(len(held["effects"]), 3)
            self.assertEqual(held["sourceRefs"], ["fixture:wearable:" + item_id])
            self.assertTrue(held["usageText"])
            self.assertTrue(
                all(effect["requires"] == ["SNS"] for effect in held["effects"])
            )
        for kind in tools:
            self.assertEqual(
                items["(T)native:" + kind]["nativeFields"]["ClassName"], kind
            )
        self.assertEqual(result["coverage"]["categories"]["trinkets"], 2)
        self.assertEqual(result["coverage"]["equipment"], len(equipment))
        self.assertEqual(project_held_effects(result), result)
        self.assertEqual((assets, identities, rules), before)

    def prepare(self, **kwargs):
        assets, identities = fixture()
        return prepare(
            profile="vanilla", assets=assets, identities=identities, **kwargs
        )

    def test_display_precision_keeps_native_projectile_values(self):
        assets, identities = fixture()
        projectile = dict(
            Id="native-shot",
            Damage=1.23456,
            Bounces=2,
            MaxDistance=3.45678,
            Velocity=0.56789,
            Explodes=False,
            MinAngleOffset=0,
            MaxAngleOffset=0,
        )
        assets["Weapons"]["alpha"]["Projectiles"] = [projectile]
        before = copy.deepcopy(assets)
        result = prepare(profile="vanilla", assets=assets, identities=identities)
        row = next(row for row in result["equipment"] if row["id"] == "(W)alpha")
        effect = next(
            effect
            for effect in row["effects"]
            if effect["id"] == "(W)alpha:projectile:native-shot"
        )
        self.assertEqual(effect["value"], 1.23456)
        self.assertEqual(effect["projectile"], projectile)
        self.assertEqual(
            effect["text"],
            "挥动时发射投射物：基础伤害 1.2，反弹 2 次，最大距离 3.5 格，原生速度 0.6，碰撞不爆炸。",
        )
        self.assertEqual(assets, before)

    def test_identity_and_native_slots_do_not_follow_names(self):
        result = self.prepare()
        rows = {row["id"]: row for row in result["equipment"]}
        self.assertEqual(rows["(W)alpha"]["name"], rows["(W)beta"]["name"])
        self.assertNotEqual(
            rows["(W)alpha"]["stats"]["minDamage"],
            rows["(W)beta"]["stats"]["minDamage"],
        )
        self.assertEqual(rows["(O)armor"]["categoryId"], "armor")
        self.assertEqual(rows["(S)shirt"]["categoryId"], "clothing")
        self.assertEqual(rows["(S)shirt"]["slot"], "shirt")
        self.assertEqual(rows["(P)pants"]["slot"], "pants")
        self.assertEqual(rows["(O)ring"]["categoryId"], "rings")

    def test_ranged_placeholder_damage_is_not_published_as_melee(self):
        rows = {row["id"]: row for row in self.prepare()["equipment"]}
        for identity in ("(W)sling", "(W)bow"):
            self.assertEqual(rows[identity]["categoryId"], "ranged")
            self.assertIsNone(rows[identity]["stats"]["minDamage"])
            self.assertIsNone(rows[identity]["stats"]["speed"])
        self.assertEqual(set(rows["(W)sling"]["ammoIds"]), {"(O)390", "(O)fruit"})
        self.assertEqual(rows["(W)bow"]["ammoIds"], ["(O)arrow"])
        self.assertEqual(rows["(W)sling"]["ammoRules"][0]["baseDamage"], 5)

    def test_armor_capacity_and_defense_remain_distinct(self):
        rows = {row["id"]: row for row in self.prepare()["equipment"]}
        shield = rows["(W)shield"]
        self.assertEqual(shield["stats"]["armorValue"], 35)
        self.assertEqual(shield["stats"]["defense"], 2)
        self.assertNotEqual(
            shield["statsUnits"]["armorValue"], shield["statsUnits"]["defense"]
        )
        self.assertEqual(rows["(W)alpha"]["categoryId"], "melee")
        self.assertIsNone(rows["(W)alpha"]["stats"]["armorValue"])
        self.assertNotEqual(rows["(W)alpha"]["slot"], "armor")

    def test_shield_uses_actual_custom_field_presence(self):
        assets, identities = fixture()
        assets["Weapons"]["shield"]["CustomFields"]["DN.SnS_Shield"] = "False"
        rows = {
            row["id"]: row
            for row in prepare(profile="modded", assets=assets, identities=identities)[
                "equipment"
            ]
        }
        self.assertEqual(rows["(W)shield"]["categoryId"], "shields")

    def test_unenabled_framework_tooltip_stays_item_without_active_equipment(self):
        assets, identities = fixture()
        assets["Trinkets"]["tooltip"] = dict(
            DisplayName="说明用饰品",
            Description="原文声称召唤",
            TrinketEffectClass=None,
        )
        identities["(TR)tooltip"] = dict(
            pack="SNS",
            requires=["ES"],
            sourceRefs=["fixture:tooltip"],
            equipmentUnavailableText="需要未启用的真实框架",
        )
        result = prepare(profile="modded", assets=assets, identities=identities)
        self.assertIn("(TR)tooltip", {row["id"] for row in result["items"]})
        self.assertNotIn("(TR)tooltip", {row["id"] for row in result["equipment"]})

    def test_description_is_not_interpreted_as_an_applied_effect(self):
        assets, identities = fixture()
        assets["Objects"]["ring"]["Description"] = (
            "作者原文称持续恢复生命；尚无程序证据"
        )
        row = next(
            row
            for row in prepare(profile="modded", assets=assets, identities=identities)[
                "equipment"
            ]
            if row["id"] == "(O)ring"
        )
        self.assertEqual(row["effects"], [])
        self.assertEqual(row["description"], assets["Objects"]["ring"]["Description"])

    def test_conditional_wearable_preserves_all_positive_and_negative_stats(self):
        assets, identities = fixture()
        assets["Buffs"]["buff"] = dict(
            Effects=dict(
                MiningLevel=2, LuckLevel=2, Speed=2, MagneticRadius=64, FishingLevel=-10
            )
        )
        rule = dict(
            id="wearable:(S)shirt:buff",
            itemId="(S)shirt",
            buffId="buff",
            conditions=[{"HasSeenEvent": "native.event"}],
            conditionText="剧情后",
            requires=["SNS"],
            sourceRefs=["fixture:wearable", "fixture:buff"],
        )
        result = prepare(
            profile="modded",
            assets=assets,
            identities=identities,
            wearable_rules=[rule],
        )
        row = next(row for row in result["equipment"] if row["id"] == "(S)shirt")
        self.assertEqual(len(row["effects"]), 5)
        self.assertEqual(
            {effect["stat"]: effect["value"] for effect in row["effects"]},
            dict(
                MiningLevel=2, LuckLevel=2, Speed=2, MagneticRadius=64, FishingLevel=-10
            ),
        )
        magnet = next(
            effect for effect in row["effects"] if effect["stat"] == "MagneticRadius"
        )
        self.assertEqual(magnet["unit"], "pixel")
        self.assertTrue(
            all(
                effect["conditionText"] == "剧情后" and effect["requires"] == ["SNS"]
                for effect in row["effects"]
            )
        )
        self.assertNotIn("无额外", row["effectStatusText"])

    def test_unknown_author_buff_field_is_never_promoted_to_a_known_stat(self):
        assets, identities = fixture()
        assets["Buffs"]["invalid"] = dict(Effects={"Luck": 3})
        rule = dict(
            id="wearable:(S)shirt:invalid",
            itemId="(S)shirt",
            buffId="invalid",
            sourceRefs=["fixture"],
        )
        with self.assertRaisesRegex(
            ValueError, "Unknown current BuffEffects field Luck"
        ):
            prepare(
                profile="modded",
                assets=assets,
                identities=identities,
                wearable_rules=[rule],
            )

    def test_vanilla_projection_requires_an_explicit_modifying_source(self):
        assets, identities = fixture()
        original = prepare(profile="vanilla", assets=assets, identities=identities)
        assets["Weapons"]["alpha"]["MinDamage"] = 80
        with self.assertRaisesRegex(
            ValueError, "explicitly evidenced modifying source"
        ):
            prepare(
                profile="modded", assets=assets, identities=identities, vanilla=original
            )
        current = prepare(
            profile="modded",
            assets=assets,
            identities=identities,
            vanilla=original,
            modified_by={"(W)alpha": ["SVE"]},
        )
        row = next(row for row in current["equipment"] if row["id"] == "(W)alpha")
        self.assertEqual(row["stats"]["minDamage"], 80)
        self.assertEqual(row["vanilla"]["stats"]["minDamage"], 10)
        self.assertEqual(row["modifiedBy"], ["SVE"])
        self.assertIn("原版基础右键：举剑格挡", row["vanilla"]["mechanismText"])
        self.assertEqual(
            row["vanilla"]["effectStatusText"], "见基础属性、使用机制及完整说明"
        )

    def test_acquisition_dependencies_and_category_materials_are_explicit(self):
        assets, identities = fixture()
        assets["CraftingRecipes"]["native.recipe"] = (
            "390 2 -4 1/unused/ring 1/false/default"
        )
        assets["Shops"]["native.shop"] = dict(
            Items=[dict(Id="native.offer", ItemId="(O)ring", Price=100)]
        )
        result = prepare(
            profile="modded",
            assets=assets,
            identities=identities,
            acquisition_sources={
                "shop:native.shop:native.offer": dict(pack="BF", requires=["SNS"])
            },
        )
        row = next(row for row in result["equipment"] if row["id"] == "(O)ring")
        shop = next(value for value in row["acquisitions"] if value["kind"] == "shop")
        self.assertEqual(shop["requires"], ["BF", "SNS"])
        recipe = next(
            value for value in row["acquisitions"] if value["kind"] == "crafting"
        )
        self.assertEqual(recipe["itemIds"], ["(O)390"])
        self.assertEqual(
            recipe["materials"][1],
            dict(itemId=None, categoryId=-4, count=1, text="任意鱼"),
        )
        self.assertNotIn("(O)-4", {item["id"] for item in result["items"]})

    def test_author_only_offer_does_not_claim_a_runtime_exported_offer(self):
        assets, identities = fixture()
        assets["Shops"]["native.shop"] = dict(
            Items=[dict(Id="native.offer", ItemId="(O)ring", Price=100)]
        )
        author = "combat.equipment.author:BF:Data/Shops.json#native.shop/native.offer"
        result = prepare(
            profile="modded",
            assets=assets,
            identities=identities,
            acquisition_sources={
                "shop:native.shop:native.offer": dict(
                    pack="BF",
                    requires=[],
                    primarySourceRefs=[author],
                    sourceRefs=[author],
                )
            },
        )
        row = next(row for row in result["equipment"] if row["id"] == "(O)ring")
        self.assertEqual(row["acquisitions"][0]["sourceRefs"], [author])

    def test_data_adaptation_does_not_mutate_source_facts(self):
        assets, identities = fixture()
        before = copy.deepcopy((assets, identities))
        prepare(profile="vanilla", assets=assets, identities=identities)
        self.assertEqual((assets, identities), before)

    def test_registry_qualifies_native_ids_by_actual_priority(self):
        native = {"(O)7", "(F)7", "(S)7", "(F)8", "(W)8", "(S)unique-shirt"}
        self.assertEqual(registry_item_id("7", native), "(O)7")
        self.assertEqual(registry_item_id("8", native), "(F)8")
        self.assertEqual(registry_item_id("unique-shirt", native), "(S)unique-shirt")
        self.assertEqual(registry_item_id("(S)7", native), "(S)7")
        self.assertIsNone(registry_item_id("显示名称", native))

    def test_unqualified_clothing_shop_and_recipe_purchase_have_distinct_facts(self):
        assets, identities = fixture()
        assets["Shops"]["native.shop"] = dict(
            Items=[
                dict(Id="shirt-offer", ItemId="shirt", Price=2500),
                dict(Id="recipe-offer", ItemId="(O)ring", Price=500, IsRecipe=True),
            ]
        )
        data = prepare(profile="vanilla", assets=assets, identities=identities)
        rows = {row["id"]: row for row in data["equipment"]}
        self.assertEqual(rows["(S)shirt"]["acquisitions"][0]["price"], 2500)
        recipe = rows["(O)ring"]["acquisitions"][0]
        self.assertEqual(recipe["kind"], "recipe-shop")
        self.assertTrue(recipe["isRecipe"])
        self.assertIn("购买的是制作配方", recipe["text"])

    def test_tailoring_or_materials_keep_content_dependencies_and_names_out_of_text(
        self,
    ):
        assets, identities = fixture()
        assets["Objects"]["428"] = dict(
            Name="Cloth", DisplayName="布料", Description="", Type="Basic", Category=-26
        )
        assets["Objects"]["other-fruit"] = dict(
            Name="Other Fruit",
            DisplayName="模组水果",
            Description="",
            Type="Basic",
            Category=-79,
        )
        identities["(O)428"] = dict(pack="V", requires=[], sourceRefs=["fixture:cloth"])
        identities["(O)other-fruit"] = dict(
            pack="MC", requires=[], sourceRefs=["fixture:fruit"]
        )
        data = prepare(profile="modded", assets=assets, identities=identities)
        recipe = dict(
            Id="native.recipe",
            FirstItemTags=["item_cloth"],
            SecondItemTags=["category_fruits"],
            CraftedItemId=None,
            CraftedItemIds=["(S)shirt", "(P)pants"],
            CraftedItemIdFeminine=None,
            SpendRightItem=False,
        )
        additions = acquisition_facts(
            profile="modded",
            items=data["items"],
            shops={},
            tailoring=[recipe],
            furniture_ids=[],
            categories={"(O)fruit": -79, "(O)other-fruit": -79},
        )
        record = additions["(S)shirt"][0]
        material = record["materials"][1]
        self.assertEqual(set(material["itemIds"]), {"(O)fruit", "(O)other-fruit"})
        self.assertIsNone(material["itemId"])
        self.assertFalse(material["consumed"])
        self.assertEqual(record["requires"], [])
        self.assertNotIn("(O)other-fruit", record["itemIds"])
        self.assertNotIn("模组水果", record["text"])
        self.assertIn("等概率随机选1件", record["conditionText"])
        self.assertEqual(record["randomResultIds"], ["(S)shirt", "(P)pants"])

    def test_acquisition_unknown_is_explicit_and_merge_keeps_inputs_unchanged(self):
        data = self.prepare()
        before = copy.deepcopy(data)
        record = dict(
            id="native-source",
            kind="source",
            text="原生渠道",
            pack="V",
            requires=[],
            conditionText="",
            itemIds=[],
            sourceRefs=["fixture:native"],
        )
        result = apply_acquisition_facts(data, {"(W)alpha": [record]})
        rows = {row["id"]: row for row in result["equipment"]}
        self.assertIn("已收录", rows["(W)alpha"]["acquisitionStatusText"])
        self.assertEqual(
            rows["(W)beta"]["acquisitionStatusText"], "本期尚未收录获取渠道。"
        )
        self.assertTrue(all(row["acquisitionStatusText"] for row in result["items"]))
        self.assertEqual(data, before)

    def test_basic_melee_uses_native_type_and_real_scythe_entry_conditions(self):
        sword = basic_melee_mechanism("(W)native", 0, "A Native Weapon")
        self.assertIn("举剑格挡", sword["text"])
        self.assertIn("基础冷却1.5秒", sword["text"])
        dagger = basic_melee_mechanism("(W)native", 1, "A Native Weapon")
        self.assertIn("4次快速刺击", dagger["text"])
        self.assertIn("基础冷却3秒", dagger["text"])
        club = basic_melee_mechanism("(W)native", 2, "A Native Weapon")
        self.assertIn("384×384像素", club["text"])
        self.assertIn("基础冷却6秒", club["text"])
        for identity in ("(W)47", "(W)53", "(W)66"):
            self.assertIn(
                "不触发", basic_melee_mechanism(identity, 0, "完全不同的原生名")["text"]
            )
        self.assertIn(
            "入口被禁用", basic_melee_mechanism("(W)other", 3, "Custom Scythe")["text"]
        )
        self.assertIn(
            "举剑格挡", basic_melee_mechanism("(W)other", 3, "Custom scythe")["text"]
        )
        self.assertIn(
            "4次快速刺击", basic_melee_mechanism("(W)other", 1, "Custom Scythe")["text"]
        )

    def test_basic_melee_completion_preserves_special_mod_mechanisms_and_inputs(self):
        data = self.prepare()
        row = next(row for row in data["equipment"] if row["id"] == "(W)alpha")
        row["mechanismText"] = "明确的Mod专用机制"
        before = copy.deepcopy(data)
        result = fill_basic_melee_mechanisms(data)
        self.assertEqual(
            next(row for row in result["equipment"] if row["id"] == "(W)alpha")[
                "mechanismText"
            ],
            "明确的Mod专用机制",
        )
        self.assertEqual(data, before)
        self.assertEqual(result, fill_basic_melee_mechanisms(result))

    def test_adapted_special_action_preserves_native_rule_without_repeated_mechanism(
        self,
    ):
        captured = self.prepare()
        before = copy.deepcopy(captured)
        result = project_special_actions(captured, vanilla_data=captured)
        rows = {row["id"]: row for row in result["equipment"]}
        sword = rows["(W)alpha"]
        self.assertEqual(sword["mechanismText"], "")
        self.assertEqual(sword["specialAction"]["summary"], "举剑格挡；基础冷却1.5秒")
        self.assertEqual(sword["specialAction"]["cooldownSeconds"], 1.5)
        self.assertTrue(sword["specialAction"]["id"].startswith("(W)alpha:"))
        self.assertIn("巧妙附魔", sword["specialAction"]["text"])
        self.assertIsNone(rows["(W)shield"]["specialAction"])
        self.assertEqual(captured, before)
        next(row for row in captured["equipment"] if row["id"] == "(W)alpha")[
            "mechanismText"
        ] = "意外的新专用规则"
        with self.assertRaisesRegex(ValueError, "differs from audited special rule"):
            project_special_actions(captured)

    def test_special_action_uses_original_facts_in_vanilla_projection(self):
        assets, identities = fixture()
        original = prepare(profile="vanilla", assets=assets, identities=identities)
        assets["Weapons"]["alpha"]["Type"] = 1
        current = prepare(
            profile="modded",
            assets=assets,
            identities=identities,
            vanilla=original,
            modified_by={"(W)alpha": ["SVE"]},
        )
        row = next(
            row
            for row in project_special_actions(current, vanilla_data=original)[
                "equipment"
            ]
            if row["id"] == "(W)alpha"
        )
        self.assertEqual(row["specialAction"]["name"], "连刺")
        self.assertEqual(row["vanilla"]["specialAction"]["name"], "格挡")
        self.assertEqual(row["vanilla"]["mechanismText"], "")

    def test_display_metadata_never_removes_effect_rules_or_changes_stats(self):
        data = self.prepare()
        row = next(row for row in data["equipment"] if row["id"] == "(W)shield")
        row["effects"] = [
            dict(
                id="(W)shield:shield-capacity",
                stat=None,
                value=None,
                text="容量完整条件",
                sourceRefs=["fixture:capacity"],
            )
        ]
        before = copy.deepcopy(row)
        current = next(
            row
            for row in project_equipment_overviews(data)["equipment"]
            if row["id"] == "(W)shield"
        )
        self.assertEqual(current["stats"], before["stats"])
        self.assertEqual(current["effects"][0]["text"], "容量完整条件")
        self.assertFalse(current["effects"][0]["overview"])
        self.assertEqual(current["effectStatusText"], "")
        self.assertEqual(current["usageSummary"], "主手／副手；使用护甲容量")

    def test_overviews_preserve_plain_appearance_and_slot_sensitive_wearables(self):
        data = self.prepare()
        armor = next(row for row in data["equipment"] if row["id"] == "(O)armor")
        armor["effects"] = [
            dict(
                id="(O)armor:armor-absorption",
                stat=None,
                value=None,
                text="完整吸伤规则",
                sourceRefs=["fixture:armor"],
            )
        ]
        ring = next(row for row in data["equipment"] if row["id"] == "(O)ring")
        ring["effects"] = [
            dict(
                id="wearable:(O)ring:actual.buff:mechanism",
                stat=None,
                value=None,
                text="完整刷新规则",
                sourceRefs=[
                    "combat.equipment.spacecore:SpaceCore.VanillaAssetExpansion."
                    "VanillaAssetExpansion#GameLoop_UpdateTicking"
                ],
            )
        ]
        rows = {
            row["id"]: row for row in project_equipment_overviews(data)["equipment"]
        }
        self.assertEqual(rows["(S)shirt"]["effectSummary"], "纯外观，无额外属性")
        self.assertEqual(rows["(W)alpha"]["effectSummary"], "")
        self.assertEqual(rows["(O)ring"]["effectSummary"], "")
        self.assertEqual(rows["(O)ring"]["usageSummary"], "戒指；穿戴或手持时生效")
        self.assertFalse(rows["(O)ring"]["effects"][0]["overview"])
        self.assertEqual(
            rows["(O)armor"]["usageSummary"], "独立护甲槽；按剩余容量吸收伤害"
        )
        self.assertFalse(rows["(O)armor"]["effects"][0]["overview"])
        self.assertEqual(rows["(O)armor"]["effects"][0]["text"], "完整吸伤规则")

    def test_shop_names_keep_native_identity_and_conditional_offer_facts(self):
        assets, identities = fixture()
        assets["Shops"]["native.shop"] = dict(
            Items=[
                dict(
                    Id="native.offer",
                    ItemId="(O)ring",
                    Price=100,
                    Condition="PLAYER_HAS_MAIL Current native.event",
                )
            ]
        )
        data = prepare(profile="vanilla", assets=assets, identities=identities)
        before = copy.deepcopy(data)
        current = project_shop_names(
            data, {"native.shop": ("测试中文店", ["fixture:locale#name"])}
        )
        shop = next(row for row in current["equipment"] if row["id"] == "(O)ring")[
            "acquisitions"
        ][0]
        self.assertEqual(shop["shopId"], "native.shop")
        self.assertEqual(shop["shopName"], "测试中文店")
        self.assertNotIn("native.shop", shop["text"])
        self.assertIn("100g", shop["text"])
        self.assertEqual(shop["conditionText"], "PLAYER_HAS_MAIL Current native.event")
        self.assertIn("fixture:locale#name", shop["sourceRefs"])
        self.assertEqual(data, before)

    def test_recipe_learning_uses_native_recipe_and_item_pair_not_display_name(self):
        assets, identities = fixture()
        assets["CraftingRecipes"]["native.recipe"] = "390 2/unused/armor 1/false/null"
        data = prepare(profile="modded", assets=assets, identities=identities)
        for row in data["items"] + data["equipment"]:
            if row["id"] in ("(O)armor", "(O)ring"):
                row["name"] = "同名物品"
        skills = [
            dict(
                id="native.skill",
                name="测试技能",
                levels=[
                    dict(
                        level=4,
                        unlockRefs=[
                            dict(
                                kind="recipe-output",
                                recipeId="native.recipe",
                                itemId="(O)ring",
                                sourceRefs=["fixture:wrong-output"],
                            ),
                            dict(
                                kind="recipe-output",
                                recipeId="other.recipe",
                                itemId="(O)armor",
                                sourceRefs=["fixture:wrong-recipe"],
                            ),
                        ],
                    )
                ],
            )
        ]
        unresolved = project_recipe_unlocks(data, skills)
        for rows in (unresolved["items"], unresolved["equipment"]):
            source = next(row for row in rows if row["id"] == "(O)armor")[
                "acquisitions"
            ][0]
            self.assertEqual(source["text"], "制作配方")
            self.assertEqual(source["conditionText"], "配方学习条件未收录")
            self.assertNotIn("fixture:wrong-output", source["sourceRefs"])
            self.assertNotIn("fixture:wrong-recipe", source["sourceRefs"])
        skills[0]["levels"][0]["unlockRefs"].append(
            dict(
                kind="recipe-output",
                recipeId="native.recipe",
                itemId="(O)armor",
                sourceRefs=["fixture:skill#level4"],
            )
        )
        before = copy.deepcopy((data, skills))
        current = project_recipe_unlocks(data, skills)
        for rows in (current["items"], current["equipment"]):
            source = next(row for row in rows if row["id"] == "(O)armor")[
                "acquisitions"
            ][0]
            self.assertEqual(source["conditionText"], "达到测试技能 4级时解锁制作配方")
            self.assertEqual(source["text"], "制作配方")
            self.assertNotIn("null", source["text"])
            self.assertIn("fixture:skill#level4", source["sourceRefs"])
            self.assertNotIn("fixture:wrong-output", source["sourceRefs"])
            self.assertNotIn("fixture:wrong-recipe", source["sourceRefs"])
            original = next(
                row for row in data["equipment"] if row["id"] == "(O)armor"
            )["acquisitions"][0]
            for key in (
                "id",
                "materials",
                "itemIds",
                "outputCount",
                "pack",
                "requires",
            ):
                self.assertEqual(source[key], original[key])
        self.assertEqual((data, skills), before)

    def test_current_armor_recipes_show_all_evidenced_skill_unlock_levels(self):
        from stardew_guide.data.combat_rules import build as rule_facts

        package = Path(__file__).resolve().parents[2] / "data_sources"
        data = equipment_facts(package, "modded")
        rules = rule_facts(package, "modded", data["items"])
        current = project_recipe_unlocks(data, rules["skills"])
        expected = {
            "ClothArmor": 1,
            "CopperArmor": 3,
            "IronArmor": 4,
            "GoldArmor": 7,
            "IridiumArmor": 8,
            "RadioactiveArmor": 9,
            "StygiumArmor": 9,
            "ElysiumArmor": 9,
        }
        rows = {row["id"]: row for row in current["equipment"]}
        for native_id, level in expected.items():
            row = rows["(O)DN.SnS_" + native_id]
            source = next(
                value
                for value in row["acquisitions"]
                if value["id"] == "craft:DN.SnS_" + native_id
            )
            self.assertEqual(
                source["conditionText"], f"达到奇械师 {level}级时解锁制作配方"
            )
            self.assertEqual(source["text"], "制作配方")
            self.assertIn(
                "combat.rules.runtime.SkillRecipes.crafting", source["sourceRefs"]
            )
            self.assertNotIn("null", source["text"])
        vanilla = equipment_facts(package, "vanilla")
        projected = project_recipe_unlocks(vanilla, [])
        for rows in (projected["items"], projected["equipment"]):
            wedding = next(row for row in rows if row["id"] == "(O)801")
            source = next(
                value
                for value in wedding["acquisitions"]
                if value["id"] == "craft:Wedding Ring"
            )
            original = next(
                value
                for value in next(
                    row for row in vanilla["equipment"] if row["id"] == "(O)801"
                )["acquisitions"]
                if value["id"] == "craft:Wedding Ring"
            )
            self.assertEqual(source["text"], "制作配方")
            self.assertEqual(source["conditionText"], "配方学习条件未收录")
            self.assertEqual(source["sourceRefs"], original["sourceRefs"])
            for key in ("materials", "itemIds", "outputCount", "pack", "requires"):
                self.assertEqual(source[key], original[key])

    def test_ranged_usage_is_based_on_native_fields_and_real_ammo_records(self):
        data = self.prepare()
        rows = {
            row["id"]: row for row in project_equipment_overviews(data)["equipment"]
        }
        self.assertEqual(rows["(W)sling"]["usageSummary"], "弹弓；装填石块等适用弹药")
        self.assertEqual(rows["(W)bow"]["usageSummary"], "弓；使用匹配箭矢")
        sling = next(row for row in data["equipment"] if row["id"] == "(W)sling")
        sling["ammoRules"] = [
            rule for rule in sling["ammoRules"] if rule["itemId"] != "(O)390"
        ]
        bow = next(row for row in data["equipment"] if row["id"] == "(W)bow")
        bow["nativeFields"]["CustomFields"]["Bullets"] = "True"
        rows = {
            row["id"]: row for row in project_equipment_overviews(data)["equipment"]
        }
        self.assertEqual(
            rows["(W)sling"]["usageSummary"], "弹弓；装填详情列出的适用弹药"
        )
        self.assertEqual(rows["(W)bow"]["usageSummary"], "枪；使用匹配子弹")

    def test_product_validator_requires_current_projection_not_capture(self):
        captured = self.prepare()
        with self.assertRaisesRegex(
            ValueError, "adapted combat equipment presentation"
        ):
            validate(captured)
        current = project_equipment_overviews(project_special_actions(captured))
        validate(current)
        next(row for row in current["equipment"] if row["id"] == "(W)alpha")[
            "specialAction"
        ]["cooldownSeconds"] = "1.5"
        with self.assertRaisesRegex(ValueError, "raw seconds"):
            validate(current)


if __name__ == "__main__":
    unittest.main()
