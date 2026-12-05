"""Rule regressions against the explicit current combat evidence package."""

import base64
import io
import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))
from stardew_guide.data.combat_equipment import build as equipment_facts  # noqa: E402
from stardew_guide.data.combat_player_notes import (  # noqa: E402
    COMMON_DROP_RULES,
    FTM_SELECTION_SOURCE,
    attach_spawn_display,
    spacecore_condition_text,
    spawn_condition_text,
    spawn_timing_text,
    validate_player_facts,
)
from stardew_guide.data.combat_rules import (  # noqa: E402
    MAGE,
    SHIELD_SIGIL_OPERATION,
    TRINKET_REFORGE_OPERATION,
    _base_drops,
    _localize_location_names,
    _location_name_locale,
    _resolve_location_name,
    _skill_player_text,
    _skill_unlock_refs,
    build,
    location_entry_fields,
    operation_facts,
    player_information_evidence_files,
    player_information_fields,
    skill_experience_details,
    trinket_appearance_evidence_files,
    trinket_reforge_appearance,
    trinket_reforge_facts,
)
from stardew_guide.data.public_assets import read_asset  # noqa: E402
from stardew_guide.domain.combat.catalogue import compose  # noqa: E402

PACKAGE = WORK / "data_sources"


class CombatPercentageDisplayContracts(unittest.TestCase):
    def test_skill_experience_capture_rejects_other_actual_game_or_manifest_versions(
        self,
    ):
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "capture_skill_experience",
            WORK / "tools/sources/capture_skill_experience.py",
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        definition = module.SCOPES["positioning"]
        manifest = {"UniqueID": "KCC.SnS", "Version": "2.3.10"}
        module.validate_source_versions("1.6.15.24356", manifest, definition)
        for game_version, actual in (
            ("1.6.15.24355", manifest),
            ("1.6.15.24356", dict(manifest, Version="2.3.11")),
            ("1.6.15.24356", dict(manifest, UniqueID="Other.Mod")),
            ("1.6.15.24356", {}),
        ):
            with (
                self.subTest(game=game_version, manifest=actual),
                self.assertRaises(ValueError),
            ):
                module.validate_source_versions(game_version, actual, definition)

    def test_finite_skill_experience_capture_rejects_output_outside_build_before_loading_native_code(
        self,
    ):
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "capture_skill_experience",
            WORK / "tools/sources/capture_skill_experience.py",
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        for output in (
            WORK,
            WORK / ".build",
            WORK / "data_sources/semantics/unrequested.json",
            WORK.parent / "outside.json",
        ):
            with (
                self.subTest(output=output),
                self.assertRaisesRegex(ValueError, "below .build"),
            ):
                module.capture(WORK / "not-a-game", "positioning", output)

    def test_acquisition_and_spawn_gate_display_share_bounded_precision(self):
        from decimal import Decimal

        from stardew_guide.data.combat_equipment import acquisition_condition_text
        from stardew_guide.data.combat_player_notes import percentage_text

        cases = [
            ("0", "0%"),
            ("1", "100%"),
            ("0.0196078431", "2%"),
            ("0.01255", "1.3%"),
            ("0.001", "0.1%"),
            ("0.00001", "<0.1%"),
        ]
        for raw, expected in cases:
            with self.subTest(raw=raw):
                value = Decimal(raw)
                self.assertEqual(percentage_text(value), expected)
                self.assertEqual(value, Decimal(raw))
                query = "SYNCED_RANDOM day native_key " + raw
                self.assertEqual(
                    acquisition_condition_text(query), "每日随机供货，概率" + expected
                )
                conditions = {"GameStateQueries": ["RANDOM " + raw]}
                before = deepcopy(conditions)
                self.assertEqual(
                    spawn_condition_text(conditions, {}),
                    "额外随机门槛：" + expected + "（不含候选抽取）",
                )
                self.assertEqual(
                    conditions,
                    before,
                    "Display formatting preserves exact native queries",
                )
        for invalid in [
            Decimal("NaN"),
            Decimal("Infinity"),
            Decimal("-0.1"),
            Decimal("1.1"),
            0.5,
            "0.5",
        ]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                percentage_text(invalid)


class CombatRules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.equipment = {
            profile: equipment_facts(PACKAGE, profile)
            for profile in ("vanilla", "modded")
        }
        cls.facts = {
            profile: build(PACKAGE, profile, equipment["items"])
            for profile, equipment in cls.equipment.items()
        }

    def test_sorcery_experience_details_keep_each_native_action_and_conditional_award(
        self,
    ):
        skill_id = "DestyNova.SwordAndSorcery.Witchcraft"
        skill = next(
            row for row in self.facts["modded"]["skills"] if row["id"] == skill_id
        )
        details = skill["experienceDetails"]
        spells = {
            row["nativeId"]: (row["experience"], row["additionalExperience"])
            for row in details["sources"]
            if row["kind"] == "spell"
        }
        self.assertEqual(
            spells,
            {
                "spell_haste": (9, 0),
                "spell_magearmor": (15, 0),
                "spell_findfamiliar": (30, 0),
                "spell_mirrorimage": (45, 0),
                "spell_stasis": (30, 0),
                "spell_ghostlyprojection": (21, 0),
                "spell_magicmissle": (30, 0),
                "spell_lightningbolt": (30, 0),
                "spell_fireball": (30, 0),
                "spell_icebolt": (30, 0),
                "spell_polymorph": (15, 15),
                "spell_banishment": (24, 24),
            },
        )
        books = {
            row["nativeId"]: row["experience"]
            for row in details["sources"]
            if row["kind"] == "book"
        }
        self.assertEqual(books, {"(O)DN.SnS_sorcerybook": 250, "(O)PurpleBook": 250})
        actions = {row["nativeId"]: row for row in details["sources"]}
        self.assertIn("显示在技能页", actions["(O)PurpleBook"]["conditionText"])
        self.assertNotIn(
            "解锁",
            actions["(O)DN.SnS_sorcerybook"]["conditionText"],
            "Book acquisition eligibility is not the reading-XP guard",
        )
        initial = actions["SwordAndSorcerySMAPI.ModSnS.GameLoop_UpdateTicking"]
        self.assertEqual(initial["experience"], 100)
        self.assertIn("不足1级", initial["conditionText"])
        excluded = {row["nativeId"]: row for row in details["exclusions"]}
        self.assertEqual(
            set(excluded),
            {"spell_pocketchest", "spell_pocketdimension", "spell_reviveplant"},
        )
        self.assertIn("10点德鲁伊", excluded["spell_reviveplant"]["text"])
        self.assertTrue(
            all(
                row["sourceRefs"]
                for row in [*details["sources"], *details["exclusions"]]
            )
        )
        self.assertTrue(
            all(
                row["experienceDetails"] is None
                for row in self.facts["modded"]["skills"]
                if row["id"] != skill_id
            )
        )
        self.assertNotIn("9–45", skill["levelingText"])
        self.assertNotIn("需成功作用于有效目标", skill["levelingText"])

    def test_sorcery_details_reject_missing_position_confirmation_or_book_award_evidence(
        self,
    ):
        from stardew_guide.data.public_evidence import clear_evidence_cache

        native_path = PACKAGE.resolve() / "semantics/native-methods.json"
        original = Path.read_text
        for member, old, new in (
            (
                "SwordAndSorcerySMAPI.ModSnS::Input_ButtonPressed",
                "ldc.i4.3",
                "ldc.i4.4",
            ),
            ("SpaceCore.Patches.ReadBookPatcher::Before_ReadBook", "250", "251"),
        ):
            damaged = json.loads(original(native_path, encoding="utf8"))
            body = next(
                row for row in damaged["methods"].values() if row.get("id") == member
            )
            if old.startswith("ldc."):
                xp = next(
                    index
                    for index, row in enumerate(body["instructions"])
                    if "PositioningAbil::get_XP()" in (row["operand"] or "")
                )
                body["instructions"][xp + 1]["opcode"] = new
            else:
                for row in body["instructions"]:
                    if row["operand"] == old:
                        row["operand"] = new
            clear_evidence_cache()
            with patch.object(
                Path,
                "read_text",
                lambda path, *args, **kwargs: (
                    json.dumps(damaged)
                    if path == native_path
                    else original(path, *args, **kwargs)
                ),
            ):
                with (
                    self.subTest(member=member),
                    self.assertRaisesRegex(ValueError, "XP"),
                ):
                    skill_experience_details(PACKAGE)
            clear_evidence_cache()

    def test_native_monster_behaviors_cover_real_mechanisms_and_mod_constructor_data(
        self,
    ):
        for profile, facts in self.facts.items():
            monsters = {monster["id"]: monster for monster in facts["monsters"]}
            for monster in monsters.values():
                self.assertIs(type(monster["isGlider"]), bool)
                self.assertIsInstance(monster["behaviorRules"], list)
                self.assertEqual(
                    len({rule["id"] for rule in monster["behaviorRules"]}),
                    len(monster["behaviorRules"]),
                )
                for rule in monster["behaviorRules"]:
                    self.assertTrue(rule["id"].startswith(monster["id"] + ":behavior:"))
                    self.assertTrue(rule["sourceRefs"])
                    self.assertNotIn(
                        "MonsterHealthBuff",
                        rule["id"],
                        "Shared health scaling is not a monster-specific behavior",
                    )
            mummy = monsters["Mummy"]["behaviorRules"][0]
            self.assertEqual(
                mummy["id"],
                "Mummy:behavior:StardewValley.Monsters.Mummy.takeDamage:revival-finish",
            )
            self.assertIn("倒地时用炸弹", mummy["text"])
            self.assertIn("十字军", mummy["text"])
            self.assertTrue(
                any(
                    "BugKiller" not in rule["text"] and "虫子杀手" in rule["text"]
                    for rule in monsters["Bug"]["behaviorRules"]
                )
            )
            self.assertTrue(
                any(
                    "5次" in rule["text"]
                    for rule in monsters["Rock Crab"]["behaviorRules"]
                )
            )
            self.assertFalse(
                any(
                    "remove-shell" in rule["id"]
                    for rule in monsters["Stick Bug"]["behaviorRules"]
                )
            )
            self.assertTrue(
                any(
                    "潜入" in rule["text"]
                    for rule in monsters["Lava Lurk"]["behaviorRules"]
                )
            )
            for identity in ("Ghost", "Carbon Ghost", "Putrid Ghost"):
                self.assertTrue(
                    monsters[identity]["isGlider"],
                    "Native Ghost constructors override the raw monster asset movement flag",
                )
        monsters = {
            monster["id"]: monster for monster in self.facts["modded"]["monsters"]
        }
        self.assertTrue(
            any(
                "mage-spells" in rule["id"]
                for rule in monsters["Stygium Miner Mage"]["behaviorRules"]
            )
        )
        self.assertFalse(
            any(
                "mage-spells" in rule["id"]
                for rule in monsters["Stygium Miner"]["behaviorRules"]
            )
        )
        self.assertTrue(
            any(
                "segmented-body" in rule["id"]
                for rule in monsters["Stygium Leviathan"]["behaviorRules"]
            )
        )
        self.assertFalse(
            any(
                "segmented-body" in rule["id"]
                for rule in monsters["Stygium Serpent"]["behaviorRules"]
            )
        )
        for identity in ("Stygium Skull", "Stygium Droplet"):
            self.assertTrue(
                any(
                    "combat.rules.semantic.ModSnS.MonsterFactories#" in ref
                    for rule in monsters[identity]["behaviorRules"]
                    for ref in rule["sourceRefs"]
                )
            )
        self.assertFalse(
            any(
                rule["id"].endswith(":lunge")
                for rule in monsters["Stygium Droplet"]["behaviorRules"]
            )
        )
        self.assertTrue(
            any(
                rule["id"].endswith(":lunge")
                for rule in monsters["Magma Sparker"]["behaviorRules"]
            )
        )
        for identity in ("Duskspire Behemoth", "Duskspire Remnant"):
            self.assertEqual(len(monsters[identity]["behaviorRules"]), 5)
            self.assertTrue(
                any(
                    "80–120" in rule["text"]
                    for rule in monsters[identity]["behaviorRules"]
                )
            )

    def test_placement_role_and_native_recipe_ids_are_explicit(self):
        for profile, data in self.equipment.items():
            placement = {
                item["id"]: item["placementEffect"]
                for item in data["items"]
                if item["placementEffect"] is not None
            }
            self.assertEqual(
                set(placement),
                {
                    "(BC)165",
                    "(BC)272",
                    "(M)CursedMannequinFemale",
                    "(M)CursedMannequinMale",
                },
            )
            composed = compose(data, self.facts[profile], profile=profile, sources=[])
            self.assertEqual(
                {
                    item["id"]
                    for item in composed["items"]
                    if item["placementEffect"] is not None
                },
                {
                    "(BC)165",
                    "(BC)272",
                    "(M)CursedMannequinFemale",
                    "(M)CursedMannequinMale",
                },
                (
                    "Actual detail consumers retain the four current placed-item "
                    "effects in the item closure"
                ),
            )
            self.assertIn("鸡舍或畜棚", placement["(BC)165"]["text"])
            self.assertIn("松露", placement["(BC)165"]["text"])
            self.assertIn("手动抚摸", placement["(BC)272"]["text"])
            for identity in ("(M)CursedMannequinFemale", "(M)CursedMannequinMale"):
                self.assertIn("0.5%", placement[identity]["text"])
                self.assertIn("身穿上衣和裤子", placement[identity]["text"])
                self.assertIn("农舍、姜岛农舍或棚屋", placement[identity]["text"])
                self.assertIn("X>33且Y>14", placement[identity]["text"])
                self.assertIn(
                    "combat.equipment.semantic.Mannequin#Farmer.dayupdate",
                    placement[identity]["sourceRefs"],
                )
            for item in data["items"]:
                if item["id"] in placement:
                    self.assertIsNone(
                        item["heldEffect"], "A placed machine is not a held-item effect"
                    )
                for acquisition in item["acquisitions"]:
                    if acquisition["kind"] == "crafting":
                        self.assertEqual(
                            acquisition["id"], "craft:" + acquisition["nativeRecipeId"]
                        )

    def test_location_entry_public_projection_is_not_bound_to_combat_or_skills(self):
        original = Path.read_text

        def reject_skill_read(path, *args, **kwargs):
            if path.name in ("skill-experience.cs", "facts/combat.json"):
                raise AssertionError("Location entries must not read skill evidence")
            return original(path, *args, **kwargs)

        with patch.object(Path, "read_text", reject_skill_read):
            entries = location_entry_fields(PACKAGE, "vanilla")
        self.assertEqual(entries["Town"]["entryStatus"], "known")
        self.assertEqual(entries["IslandSecret"]["entryStatus"], "unknown")
        self.assertIn("Beach", entries)

    def test_operation_player_fields_cover_all_views_without_program_text(self):
        for rules in self.facts.values():
            monsters = {row["id"]: row for row in rules["monsters"]}
            self.assertEqual(monsters["Wilderness Golem"]["name"], "荒野石魔")
            self.assertEqual(monsters["Iridium Golem"]["name"], "铱石魔")
            self.assertEqual(monsters["Truffle Crab"]["name"], "松露蟹")
            goal = next(
                row
                for row in rules["slayerRewards"]
                if row["id"] == "Data.MonsterSlayerQuests:FlameSpirits"
            )
            self.assertEqual(
                goal["rewardText"], "解锁马龙的电话物品找回服务（全体玩家）"
            )
            self.assertEqual(goal["rawRewards"]["RewardFlagAll"], "Gil_Telephone")
        display = {
            "name",
            "description",
            "text",
            "conditionText",
            "stageText",
            "retentionText",
            "targetText",
            "effectText",
        }
        forbidden = (
            "CanApplyTo|IsForge|timesEnchanted|modData|MaxHealth|"
            "additionalPower|UpgradeLevel|ApplyGenerousEnchantment|"
            "RANDOM_ARTIFACT_FOR_DIG_SPOT|ArtifactSpotChances|"
            "AnimationSpeedModifier|ItemRegistry|CombinedRing|CanBeReforged|"
            "GenerateRandomStats|Slingshot|MeleeWeapon|addedSpeed|"
            "damageMonster|monsterDrop|ForShavingEnchantment|ScaledMin|"
            "MaxStackWhenShaving|IsBottomless|IsEfficient|location\\.getFish|"
            "GameLocation\\.|Rings\\.|DN\\.SnS_|\\b(?:speed|knockback|type|ID|num|"
            "true|max|Category|appearance|getItemLevel|Name|Galaxy|GalaxySoul|"
            "Paladin|Artificer|Druid|Bard|Sorcerer)\\b"
        )

        def inspect(value, path):
            if isinstance(value, dict):
                for key, item in value.items():
                    if key in display and isinstance(item, str):
                        self.assertNotRegex(item, forbidden, path + "/" + key)
                    elif isinstance(item, (dict, list)):
                        inspect(item, path + "/" + key)
            elif isinstance(value, list):
                for index, item in enumerate(value):
                    inspect(item, path + "/" + str(index))

        for profile, count in (("vanilla", 17), ("modded", 20)):
            before = deepcopy(self.equipment[profile]["items"])
            operations = operation_facts(
                PACKAGE, profile, self.equipment[profile]["items"]
            )
            self.assertEqual(
                operations,
                self.facts[profile]["operations"],
                "Public operation producer is the real composition consumer",
            )
            self.assertEqual(self.equipment[profile]["items"], before)
            self.assertEqual(len(operations), count)
            inspect(operations, profile)
        self.assertEqual(
            {
                operation["primaryView"]
                for operation in self.facts["modded"]["operations"]
            },
            {"forge", "enchant", "rings", "reforge", "workshop"},
        )

    def test_operation_labels_follow_native_ids_without_name_based_identity(self):
        original = self.equipment["modded"]["items"]
        changed = deepcopy(original)
        directory = {item["id"]: item for item in changed}
        directory["(O)60"]["name"] = "原生宝石译名"
        directory["(W)4"]["name"] = "普通短剑译名"
        directory["(W)65"]["name"] = "银河剑（仅中文名称）"
        directory["(W)DN.SnS_PaladinShield"]["name"] = "原生盾牌译名"
        directory["(O)DN.SnS_adventureguildbadge"]["name"] = "原生徽章译名"
        before = operation_facts(PACKAGE, "modded", original)
        after = operation_facts(PACKAGE, "modded", changed)
        rows = {operation["id"]: operation for operation in after}
        self.assertEqual(
            rows["StardewValley.Tool.Forge:(O)60"]["name"], "原生宝石译名武器锻造"
        )
        self.assertIn(
            "原生盾牌译名", rows[SHIELD_SIGIL_OPERATION]["inputs"][0]["conditionText"]
        )
        self.assertIn(
            "原生徽章译名",
            rows["StardewValley.Ring.Combine"]["variantRules"][0]["text"],
        )
        condition = rows["StardewValley.Tool.Forge:DragonTooth"]["conditionText"]
        self.assertIn("普通短剑译名", condition)
        self.assertNotIn("银河剑（仅中文名称）", condition)
        display = {
            "name",
            "description",
            "text",
            "conditionText",
            "stageText",
            "retentionText",
            "targetText",
            "effectText",
        }

        def structural(value):
            if isinstance(value, dict):
                return {
                    key: structural(item)
                    for key, item in value.items()
                    if key not in display
                }
            if isinstance(value, list):
                return [structural(item) for item in value]
            return value

        self.assertEqual(
            structural(before),
            structural(after),
            (
                "All native identities, amounts, units, conditions and source "
                "refs survive translation changes"
            ),
        )

    def test_operation_text_preserves_exact_rules_and_version_limitations(self):
        for facts in self.facts.values():
            rows = {operation["id"]: operation for operation in facts["operations"]}
            ruby = rows["StardewValley.Tool.Forge:(O)64"]["results"][0]["effects"][0][
                "text"
            ]
            for part in (
                "原始基础最小伤害和最大伤害",
                "10%",
                "舍去小数",
                "至少增加1点",
                "各级加成相加",
            ):
                self.assertIn(part, ruby)
            primary = {
                result["effects"][0]["id"]: result
                for result in rows["StardewValley.Tool.Forge:PrismaticShard"]["results"]
            }
            vampire = primary["Vampiric"]["effectText"]
            for part in (
                "约9%",
                "最大生命÷10",
                "最大生命÷15",
                "向零取整",
                "含两端",
                "取10%",
                "至少回复1点",
                "生命上限",
            ):
                self.assertIn(part, vampire)
            self.assertIn("跳跃型蜘蛛", primary["BugKiller"]["effectText"])
            self.assertIn("本次砍伐力度÷5", primary["Shaving"]["effectText"])
            self.assertIn("本次砍伐力度÷12", primary["Shaving"]["effectText"])
            self.assertIn("本击实际损伤缩放", primary["Shaving"]["effectText"])
            self.assertIn("66%", primary["SwiftTool"]["effectText"])
            for result in primary.values():
                self.assertEqual(
                    result["effectText"],
                    "；".join(
                        effect["text"]
                        + (
                            "（" + effect["conditionText"] + "）"
                            if effect["conditionText"]
                            else ""
                        )
                        for effect in result["effects"]
                    ),
                )
        vampire_source = (
            PACKAGE
            / "semantics/game/StardewValley.Enchantments.VampiricEnchantment.decompiled.cs"
        ).read_text("utf8")
        self.assertIn(
            "Next(-monster.MaxHealth / 10, monster.MaxHealth / 15 + 1)", vampire_source
        )
        ruby_source = (
            PACKAGE
            / "semantics/game/StardewValley.Enchantments.RubyEnchantment.decompiled.cs"
        ).read_text("utf8")
        self.assertIn("WeaponData data = meleeWeapon.GetData()", ruby_source)
        self.assertIn(
            "Math.Max(1, (int)((float)minDamage * 0.1f)) * GetLevel()", ruby_source
        )
        leaper_source = (
            PACKAGE / "semantics/game/StardewValley.Monsters.Leaper.decompiled.cs"
        ).read_text("utf8")
        self.assertIn('base("Spider", position)', leaper_source)
        workshop = next(
            row
            for row in self.facts["modded"]["operations"]
            if row["id"] == "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots"
        )
        groups = {group["id"]: group for group in workshop["inputGroups"]}
        self.assertEqual(
            [choice["quantity"] for choice in groups["coatingSlot"]["choices"]],
            [999, 300, 300, 500, 500],
        )
        for choice in groups["alloyingSlot"]["choices"]:
            self.assertEqual(choice["quantity"], 25)
            self.assertIn("不会提供", choice["effects"][0]["text"])
        aquamarine = next(
            choice
            for choice in groups["gemSlot"]["choices"]
            if choice["itemId"] == "(O)DN.SnS_ExquisiteAquamarine"
        )
        self.assertIn("材料会被消耗", aquamarine["effects"][0]["text"])
        self.assertIn("未生效", aquamarine["effects"][0]["text"])

    def test_spawn_display_is_player_wording_from_complete_native_conditions(self):
        fields = ("methodText", "countText", "timingText", "conditionText")
        for profile, facts in self.facts.items():
            self.assertNotIn("schemaVersion", facts)
            for spawn in facts["spawns"]:
                for key in fields:
                    self.assertIsInstance(spawn[key], str)
                    self.assertTrue(spawn[key], (spawn["id"], key))
                    self.assertNotRegex(
                        spawn[key],
                        (
                            "getMonster|Farm Type Manager|SpawnWeight|GameLoop_|Player_Warped|"
                            "PLAYER_|HasFlag|CPConditions|SnS\\.Ch4"
                        ),
                    )
                if FTM_SELECTION_SOURCE in spawn["sourceRefs"]:
                    self.assertNotIn("尚未整理的", spawn["conditionText"], spawn["id"])
                    self.assertIn("配置时段：", spawn["timingText"])
                    self.assertNotIn("全天", spawn["timingText"])
        rows = self.facts["modded"]["spawns"]
        spring = next(
            row for row in rows if row["id"] == "SVE:FTM:Secret Wood slime spawns 1"
        )
        self.assertIn("季节：春季", spring["conditionText"])
        low_memory = next(
            row
            for row in rows
            if row.get("conditions", {})
            .get("CPConditions", {})
            .get("HasFlag |contains=SVE_LowMemoryHighlands")
            == "true"
        )
        self.assertIn("高地低内存生成模式已启用", low_memory["conditionText"])
        for native_id, display in [
            ("Ancient_Music_Box", "古代八音盒"),
            ("Everfrost_Stone", "永霜石"),
            ("Pale_Candelabrum", "苍白烛台"),
            ("Village_Hero_Sculpture", "乡村英雄雕塑"),
        ]:
            row = next(
                row
                for row in rows
                if row.get("conditions", {}).get("GameStateQueries")
                == ["!PLAYER_HAS_ITEM Any Rafseazz.RSVCP_" + native_id]
            )
            self.assertIn("所有玩家均未持有「" + display + "」", row["conditionText"])

    def test_native_mine_reward_pools_have_explicit_internal_floor_scopes(self):
        prefix = "StardewValley.Locations.MineShaft:getMineArea:"
        expectations = {
            "(O)516": [
                ({"min": 0, "max": 19}, [prefix + "0"]),
                ({"min": 20, "max": 39}, [prefix + "0"]),
            ],
            "(O)517": [
                ({"min": 40, "max": 59}, [prefix + "40"]),
                ({"min": 60, "max": 79}, [prefix + "40"]),
            ],
            "(O)887": [
                ({"min": 100, "max": 119}, [prefix + "80"]),
                ({"min": 120, "max": None}, [prefix + "121", prefix + "77377"]),
            ],
            "(O)808": [({"min": 122, "max": None}, [prefix + "121", prefix + "77377"])],
        }
        for profile, facts in self.facts.items():
            rule = next(
                row
                for row in facts["drops"]
                if row["id"] == "MineShaft:monsterDrop:override"
            )
            for item, expected in expectations.items():
                rows = [
                    roll["player"]
                    for roll in rule["rolls"]
                    if roll.get("itemId") == item
                ]
                self.assertEqual(
                    [(row["mineLevelRange"], row["locationIds"]) for row in rows],
                    expected,
                    (profile, item),
                )
                self.assertTrue(
                    all(
                        row["locationScope"] == "only" and row["scopeRuleId"]
                        for row in rows
                    )
                )
                self.assertEqual(len({row["scopeRuleId"] for row in rows}), len(rows))
            duplicate = [
                roll for roll in rule["rolls"] if roll.get("itemId") == "(W)48"
            ]
            self.assertEqual(
                len(duplicate),
                2,
                "Two native candidate slots remain, not two independent kills",
            )
            self.assertEqual(
                {roll["player"]["scopeRuleId"] for roll in duplicate},
                {"MineShaft:getSpecialItemForThisMineLevel:normal:lava-first"},
            )
            self.assertTrue(
                all(
                    roll["quantity"] == 1 and roll["probability"] is None
                    for roll in duplicate
                )
            )

    def test_exact_location_gates_are_distinct_from_actor_and_constructor_conditions(
        self,
    ):
        prefix = "StardewValley.Locations.MineShaft:getMineArea:"
        for facts in self.facts.values():
            rules = {row["id"]: row for row in facts["drops"]}
            post = {
                roll["itemId"]: roll
                for roll in rules["GameLocation:monsterDrop:post-list"]["rolls"]
                if roll["itemId"]
            }
            self.assertEqual(post["(O)292"]["player"]["locationScope"], "only")
            self.assertEqual(post["(O)292"]["player"]["locationIds"], ["Woods"])
            self.assertIsNone(post["(O)292"]["player"]["mineLevelRange"])
            for item in ["(O)896", "(O)858"]:
                self.assertEqual(post[item]["player"]["locationScope"], "any")
                self.assertEqual(post[item]["player"]["locationIds"], [])
                self.assertIsNone(post[item]["player"]["mineLevelRange"])
            calico = next(
                roll
                for roll in rules["Monster:InitializeForLocation:conditional-items"][
                    "rolls"
                ]
                if roll["itemId"] == "(O)CalicoEgg"
            )
            self.assertEqual(
                calico["player"]["mineLevelRange"], {"min": 121, "max": None}
            )
            self.assertEqual(
                calico["player"]["locationIds"], [prefix + "121", prefix + "77377"]
            )
            for identity in [
                "BigSlime:constructor:heldItem",
                "GreenSlime:constructor:mineLevel:eggs",
            ]:
                self.assertTrue(
                    all(
                        roll["player"]["locationScope"] == "any"
                        and roll["player"]["mineLevelRange"] is None
                        for roll in rules[identity]["rolls"]
                    ),
                    "Constructor input is not current geography",
                )
            for rule in facts["drops"]:
                if rule["player"]["familyId"] == "ftm:configured-loot":
                    self.assertTrue(
                        all(
                            roll["player"]["locationScope"] == "only"
                            and roll["player"]["locationIds"] == rule["locationIds"]
                            and roll["player"]["mineLevelRange"] is None
                            for roll in rule["rolls"]
                        )
                    )

    def test_spawn_display_native_gate_scope_unknowns_and_time_boundaries(self):
        self.assertEqual(
            spawn_condition_text(
                {"CPConditions": {"HasSeenEvent: AnyPlayer|contains=1925178": "false"}},
                {},
            ),
            "所有玩家均未触发剧情事件1925178（剧情名称未收录）",
        )
        self.assertIn(
            "至少一位玩家已触发",
            spawn_condition_text(
                {"CPConditions": {"HasSeenEvent:AnyPlayer|contains=1337930": "true"}},
                {},
            ),
        )
        self.assertIn(
            "当前玩家未触发剧情事件75160263",
            spawn_condition_text(
                {"GameStateQueries": ["!PLAYER_HAS_SEEN_EVENT Current 75160263"]}, {}
            ),
        )
        self.assertIn(
            "70%（不含候选抽取）",
            spawn_condition_text({"GameStateQueries": ["RANDOM .70"]}, {}),
        )
        self.assertIn(
            "不能视为无前提",
            spawn_condition_text(
                {"GameStateQueries": ["UNSUPPORTED_NATIVE_QUERY"]}, {}
            ),
        )
        self.assertIn(
            "不能视为无条件", spacecore_condition_text("UNKNOWN_NATIVE_GATE", ["TRUE"])
        )
        value = spawn_timing_text(
            dict(
                StartTime=600,
                EndTime=600,
                MinimumTimeBetweenSpawns=10,
                MaximumSimultaneousSpawns=None,
                OnlySpawnIfAPlayerIsPresent=False,
            )
        )
        self.assertIn("06:00–06:00", value)
        self.assertIn("区域未设置同时数量上限", value)
        self.assertIn("不要求玩家在该地点", value)
        self.assertNotIn("全天", value)
        self.assertNotIn("不限", value)
        value = spawn_timing_text(
            dict(
                StartTime=2100,
                EndTime=2600,
                MinimumTimeBetweenSpawns=20,
                MaximumSimultaneousSpawns=8,
                OnlySpawnIfAPlayerIsPresent=True,
            )
        )
        self.assertIn("21:00–次日02:00", value)
        self.assertIn("最短间隔：20游戏分钟", value)
        self.assertIn("区域同时上限：8", value)
        self.assertIn("仅玩家在该地点时生成", value)

    def test_spawn_display_preserves_native_facts_and_direct_daily_attempts(self):
        rows = deepcopy(self.facts["modded"]["spawns"])
        before = deepcopy(rows)
        for row in rows:
            if FTM_SELECTION_SOURCE in row["sourceRefs"]:
                row["conditionText"] = "not a source for calculation"
                row["timingText"] = "999% must never be parsed"
        attach_spawn_display(rows, self.equipment["modded"]["items"])
        allowed = {"methodText", "countText", "timingText", "conditionText"}
        for previous, actual in zip(before, rows):
            self.assertEqual(set(previous), set(actual))
            self.assertEqual(
                {key: value for key, value in previous.items() if key not in allowed},
                {key: value for key, value in actual.items() if key not in allowed},
            )
        by_id = {row["id"]: row for row in rows}
        for pack, filename in [("SVE", "ftm-sve.json"), ("RSV", "ftm-rsv.json")]:
            source = json.loads(
                (PACKAGE / "facts/rules/raw/authors" / filename).read_text("utf8")
            )
            for area in source["Monster_Spawn_Settings"]["Areas"]:
                identity = pack + ":FTM:" + area["UniqueAreaID"]
                self.assertEqual(by_id[identity]["conditions"], area["ExtraConditions"])
                self.assertEqual(by_id[identity]["spawnTiming"], area["SpawnTiming"])
                self.assertEqual(
                    by_id[identity]["countText"],
                    f"每日{area['MinimumSpawnsPerDay']}–{area['MaximumSpawnsPerDay']}次生成尝试",
                )

    def test_both_actual_profiles_close_native_items_and_relationships(self):
        for profile in ("vanilla", "modded"):
            with self.subTest(profile=profile):
                actual = compose(
                    self.equipment[profile],
                    self.facts[profile],
                    profile=profile,
                    sources=[],
                )
                self.assertTrue(actual["items"])
                self.assertEqual(
                    len(actual["operations"]),
                    len({r["id"] for r in actual["operations"]}),
                )
                operations = {row["id"]: row for row in actual["operations"]}
                for material in ("60", "62", "64", "66", "68", "70"):
                    result = operations["StardewValley.Tool.Forge:(O)" + material][
                        "results"
                    ][0]
                    self.assertEqual(result["text"], "")
                    self.assertEqual(len(result["effects"]), 1)
                    self.assertTrue(result["effects"][0]["text"])
                diamond = operations["StardewValley.Tool.Forge:(O)72"]["results"][0]
                self.assertIn("不放回抽取", diamond["text"])
                self.assertEqual(len(diamond["effects"]), 6)
                self.assertTrue(
                    all(effect["conditionText"] for effect in diamond["effects"])
                )

    def test_actual_location_names_resolve_existing_native_keys_and_references(self):
        for profile, count in (("vanilla", 1), ("modded", 8)):
            with self.subTest(profile=profile):
                directory = "vanilla" if profile == "vanilla" else "runtime"
                raw = read_asset(
                    PACKAGE / "assets", "Data/Locations", content=profile != "vanilla"
                )
                source, locale = _location_name_locale(PACKAGE, profile)
                locations = {row["id"]: row for row in self.facts[profile]["locations"]}
                tokens = {
                    identity: raw[identity]["DisplayName"]
                    for identity in locations
                    if identity in raw
                    and "[LocalizedText" in (raw[identity].get("DisplayName") or "")
                }
                self.assertEqual(len(tokens), count)
                for identity, text in tokens.items():
                    expected, reference = _resolve_location_name(text, locale, source)
                    row = locations[identity]
                    self.assertEqual(row["name"], expected)
                    self.assertIn(reference, row["sourceRefs"])
                    self.assertIn(
                        "combat.rules." + directory + ".Data.Locations#" + identity,
                        row["sourceRefs"],
                    )
                    self.assertNotIn("[LocalizedText", row["name"])
                self.assertEqual(locations["Woods"]["name"], "秘密树林")
                if profile == "modded":
                    self.assertEqual(locations["Backwoods"]["name"], "边远森林")

    def test_location_display_resolution_keeps_native_identity_and_other_fields(self):
        token = "[LocalizedText Strings\\StringsFromCSFiles:MapPage.cs.11114]"
        rows = {
            identity: dict(
                id=identity,
                name=token,
                sourceRefs=["original-source"],
                monsterIds=["native-monster"],
                nested={"rules": [1, 2]},
            )
            for identity in ("native.location.one", "native.location.two")
        }
        rows["literal"] = dict(
            id="literal", name="作者直写名称", sourceRefs=["literal-source"]
        )
        before = deepcopy(rows)
        raw = {
            identity: dict(DisplayName=row["name"]) for identity, row in rows.items()
        }
        _localize_location_names(PACKAGE, "vanilla", rows, raw)
        self.assertEqual(set(rows), set(before))
        self.assertEqual(rows["literal"], before["literal"])
        for identity in ("native.location.one", "native.location.two"):
            self.assertEqual(rows[identity]["name"], "秘密树林")
            self.assertEqual(
                {
                    k: v
                    for k, v in rows[identity].items()
                    if k not in ("name", "sourceRefs")
                },
                {
                    k: v
                    for k, v in before[identity].items()
                    if k not in ("name", "sourceRefs")
                },
            )
            self.assertEqual(rows[identity]["sourceRefs"][0], "original-source")
        repeated = deepcopy(rows)
        _localize_location_names(PACKAGE, "vanilla", rows, raw)
        self.assertEqual(rows, repeated)

    def test_location_name_evidence_is_explicit_and_missing_data_fails(self):
        source = "declared-locale"
        self.assertEqual(
            _resolve_location_name("作者直写名称", {}, source), ("作者直写名称", None)
        )
        for token in (
            "[LocalizedText Strings\\Missing:known]",
            "[LocalizedText Strings\\StringsFromCSFiles:missing]",
            "[LocalizedText Strings\\StringsFromCSFiles:known",
        ):
            with self.subTest(token=token), self.assertRaises(ValueError):
                _resolve_location_name(token, {"known": "真实名称"}, source)
        outside = dict(
            schemaVersion=1,
            packageId="public-data",
            evidenceGroup="equipment",
            entries=[
                dict(
                    id="combat.equipment.vanilla:Strings/StringsFromCSFiles.zh-CN",
                    path="../outside.json",
                )
            ],
        )
        with (
            patch.object(Path, "read_text", return_value=json.dumps(outside)),
            self.assertRaisesRegex(ValueError, "Invalid public asset path"),
        ):
            _location_name_locale(PACKAGE, "vanilla")

    def test_location_player_text_preserves_native_floor_facts(self):
        quarry_id = "StardewValley.Locations.MineShaft:getMineArea:77377"
        for profile, facts in self.facts.items():
            locations = {row["id"]: row for row in facts["locations"]}
            quarry = locations[quarry_id]
            self.assertEqual(quarry["floorRange"], dict(min=77377, max=77377))
            self.assertIn("单层洞穴", quarry["regionText"])
            self.assertNotIn("77377", quarry["regionText"] + quarry["description"])
            bugland = locations["BugLand"]
            self.assertEqual(bugland["description"], "")
            self.assertEqual(bugland["spawnContextText"], "")
            self.assertEqual(bugland["regionText"], "")
            self.assertEqual(
                bugland["sourceRefs"],
                [
                    "combat.rules.semantic.StardewValley.Locations.BugLand",
                    "combat.player.native-entry#StardewValley.GameLocation.performTouchAction",
                    "combat.player.maps#Maps/Sewer",
                ],
            )
            spawn = next(
                row
                for row in facts["spawns"]
                if row["id"] == "BugLand:StardewValley.Locations.BugLand:native-spawns"
            )
            self.assertIn("33%", spawn["description"])
            self.assertIn("20%", spawn["description"])
            self.assertIn("50只", spawn["description"])
            self.assertEqual(spawn["monsterIds"], ["Grub", "Fly"])
            self.assertEqual(
                spawn["sourceRefs"],
                ["combat.rules.semantic.StardewValley.Locations.BugLand"],
            )
            self.assertEqual(
                spawn["probabilityFacts"]["profiles"][0]["factors"], [0.33]
            )
            for identity in ("Woods", "IslandWest", "IslandSecret", "Farm"):
                self.assertEqual(locations[identity]["spawnContextText"], "")
                self.assertEqual(locations[identity]["regionText"], "")
            self.assertEqual(
                locations["StardewValley.Locations.MineShaft:getMineArea:121"][
                    "floorRange"
                ],
                dict(min=121, max=None),
            )
            self.assertEqual(
                locations["StardewValley.Locations.MineShaft:getMineArea:121"][
                    "regionText"
                ],
                "",
            )

    def test_location_copy_has_place_facts_without_engine_or_query_policy_text(self):
        fields = (
            "name",
            "description",
            "entryText",
            "regionText",
            "spawnContextText",
            "conditionText",
        )
        forbidden = (
            "spawn_points|mineLevel|Diggable|farmEvent|cursed_doll|共享|初始化|随机格|"
            "不裁剪|资料查询|不按地图文件|原生地图|不能合为同一地点|不要把|条件不等于"
        )
        volcano_id = "StardewValley.Locations.VolcanoDungeon"
        for profile, facts in self.facts.items():
            locations = {row["id"]: row for row in facts["locations"]}
            for row in locations.values():
                self.assertNotRegex(
                    "\n".join(row[field] for field in fields), forbidden, row["id"]
                )
            self.assertEqual(locations["Farm"]["name"], "农场")
            self.assertEqual(locations["WitchHut"]["name"], "女巫小屋")
            self.assertEqual(locations[volcano_id]["floorRange"], dict(min=0, max=10))
            self.assertIn("顶层设有锻造台", locations[volcano_id]["description"])
            volcano_spawn = next(
                row
                for row in facts["spawns"]
                if row["id"] == volcano_id + ":generateContents"
            )
            self.assertIn("spawn_points最多抽7格", volcano_spawn["description"])
            self.assertIn("先25%", volcano_spawn["description"])
            self.assertIn("再20%", volcano_spawn["description"])
            if profile == "modded":
                self.assertEqual(
                    locations["BusStop"]["entryText"],
                    "可从农场、鹈鹕镇或边远森林的道路进入。",
                )
                for native, suffix, low, high in (
                    ("Dark", "第1–9层", 1, 9),
                    ("DarkMushroomTransition", "第10层", 10, 10),
                    ("Mushrooms", "第11–19层", 11, 19),
                    ("MushroomLakeTransition", "第20层", 20, 20),
                    ("Lake", "第21–30层", 21, 30),
                    ("DuskspireLairEntrance", "第31层", 31, 31),
                ):
                    row = locations["DN.SnS_DeepDark:" + native]
                    self.assertEqual(row["name"], "深暗地牢：" + suffix)
                    self.assertEqual(row["floorRange"], dict(min=low, max=high))
                    self.assertEqual(row["regionText"], "")

    def test_missing_runtime_location_names_use_declared_authored_keys(self):
        raw = json.loads(
            (PACKAGE / "assets/content/Data_Locations.json").read_text("utf8")
        )
        values = json.loads(
            (
                PACKAGE
                / "assets/mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/i18n/zh.json"
            ).read_text("utf8")
        )
        locations = {row["id"]: row for row in self.facts["modded"]["locations"]}
        for identity, key in [
            ("Custom_CastleVillageOutpost", "DisplayName.CastleVillageOutpost"),
            ("Custom_IridiumQuarry", "DisplayName.IridiumQuarry"),
        ]:
            self.assertIsNone(raw[identity]["DisplayName"])
            self.assertEqual(locations[identity]["name"], values[key])
            self.assertIn(
                "combat.equipment.author:SVE:i18n/zh.json#" + key,
                locations[identity]["sourceRefs"],
            )
            self.assertIn(
                "combat.rules.runtime.Data.Locations#" + identity,
                locations[identity]["sourceRefs"],
            )
        self.assertFalse(
            any(row["name"].startswith("Custom_") for row in locations.values())
        )
        unrelated = {
            "Custom_unknown": dict(
                id="Custom_unknown", name="Custom_unknown", sourceRefs=["fixture"]
            )
        }
        before = deepcopy(unrelated)
        _localize_location_names(
            PACKAGE, "modded", unrelated, {"Custom_unknown": {"DisplayName": None}}
        )
        self.assertEqual(
            unrelated,
            before,
            "An unregistered native ID must not be translated by guessing its key",
        )

    def test_ordered_duplicate_rolls_and_actual_debris_resources(self):
        raw = "24/5/0/0/false/1000/766 .75 766 .05 -4 .2 -6 .4/1/.01/4/2/.00/true/3/display"
        rolls = _base_drops("Green Slime", raw, "V", "fixture")["rolls"]
        self.assertEqual(
            [r["itemId"] for r in rolls], ["(O)766", "(O)766", "(O)382", "(O)384"]
        )
        self.assertEqual([r["probability"] for r in rolls], [0.75, 0.05, 0.2, 0.4])
        self.assertEqual(rolls[2]["specialToken"], "-4")
        self.assertEqual((rolls[2]["minQuantity"], rolls[2]["maxQuantity"]), (1, 3))

    def test_deep_dark_weights_are_not_floor_percentages(self):
        choices = [
            c
            for row in self.facts["modded"]["spawns"]
            for c in row["choices"]
            if c.get("monsterId") == "Stygium Party Skeleton"
        ]
        self.assertTrue(choices)
        self.assertEqual(choices[0]["weight"], 0.03)
        self.assertAlmostEqual(choices[0]["totalWeight"], 9.53)
        locations = {r["id"]: r for r in self.facts["modded"]["locations"]}
        self.assertEqual(
            locations["DN.SnS_DeepDark:Dark"]["floorRange"], dict(min=1, max=9)
        )
        self.assertTrue(
            any(
                m["Value"] == "Maps/DeepDark10"
                for m in locations["DN.SnS_DeepDark:Dark"]["mapPool"]
            )
        )
        self.assertIn("EastScarp_DuskspireLair", locations)

    def test_sns_statistics_and_inherited_extra_drop_use_real_instance_name(self):
        monsters = {r["id"]: r for r in self.facts["modded"]["monsters"]}
        self.assertEqual(monsters["Stygium Skeleton"]["statisticName"], "Skeleton")
        self.assertEqual(monsters["Stygium Droplet"]["statisticName"], "Magma Sprite")
        extra = next(
            r
            for r in self.facts["modded"]["drops"]
            if r["id"] == "Skeleton:getExtraDropItems"
        )
        self.assertIn("Stygium Skeleton", extra["monsterIds"])
        self.assertEqual(extra["rolls"][0]["itemId"], "(W)5")
        slayer = next(
            r
            for r in self.facts["modded"]["slayerRewards"]
            if r["id"].endswith(":Skeletons")
        )
        self.assertIn("Stygium Skeleton", slayer["monsterIds"])
        self.assertIn("Skeleton", slayer["statisticTargets"])
        self.assertIn(MAGE, monsters)
        self.assertNotIn("Skeleton Mage", monsters)
        base = next(
            r
            for r in self.facts["modded"]["drops"]
            if r["id"] == "Skeleton:Data.Monsters:base-drops"
        )
        self.assertIn(MAGE, base["monsterIds"])
        self.assertEqual(
            [r["itemId"] for r in base["rolls"]],
            ["(O)881", "(O)881", "(O)881", "(O)579"],
        )

    def test_arsenal_is_one_transaction_with_three_optional_groups(self):
        rows = [
            r
            for r in self.facts["modded"]["operations"]
            if r["id"] == "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots"
        ]
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["primaryView"], "workshop")
        self.assertEqual(
            {g["id"] for g in row["inputGroups"]},
            {"gemSlot", "coatingSlot", "alloyingSlot"},
        )
        self.assertTrue(all(g["optional"] for g in row["inputGroups"]))
        self.assertEqual(len(row["results"]), 3)
        self.assertEqual(row["costs"][0]["amount"], 0)
        self.assertNotIn("ranged", row["targetKinds"])
        self.assertIn("数量不足", row["retentionText"])
        self.assertEqual(
            next(g for g in row["inputGroups"] if g["id"] == "alloyingSlot")["choices"][
                0
            ]["quantity"],
            25,
        )
        choices = [
            choice for group in row["inputGroups"] for choice in group["choices"]
        ]
        self.assertTrue(all(choice["text"] == "" for choice in choices))
        self.assertTrue(
            all(
                len(choice["effects"]) == 1 and choice["effects"][0]["text"]
                for choice in choices
            )
        )
        self.assertIn(
            "不会触发",
            next(c for c in choices if c["itemId"] == "(O)DN.SnS_ExquisiteAquamarine")[
                "effects"
            ][0]["text"],
        )

    def test_shield_conversion_is_mutually_exclusive_and_does_not_inherit(self):
        rows = [
            r
            for r in self.facts["modded"]["operations"]
            if "ShieldSigilMenu:convert" in r["id"]
        ]
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(len(row["targetIds"]), 5)
        self.assertEqual(len(row["results"]), 5)
        self.assertEqual(len(row["inputGroups"][0]["choices"]), 5)
        self.assertEqual(row["costs"][0]["amount"], 0)
        self.assertIn("不继承", row["retentionText"])
        self.assertIn("互斥", row["results"][0]["conditionText"])

    def test_workshop_selection_roles_native_unlocks_and_inactive_states_are_explicit(
        self,
    ):
        operations = self.facts["modded"]["operations"]
        for profile, facts in self.facts.items():
            for operation in facts["operations"]:
                self.assertIn("workshopKind", operation)
                if operation["primaryView"] != "workshop":
                    self.assertIsNone(operation["workshopKind"])
        arsenal = next(
            row
            for row in operations
            if row["id"] == "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots"
        )
        self.assertEqual(arsenal["workshopKind"], "weapon-modification")
        self.assertEqual(
            [group["id"] for group in arsenal["inputGroups"]],
            ["gemSlot", "coatingSlot", "alloyingSlot"],
        )
        groups = {group["id"]: group for group in arsenal["inputGroups"]}
        for group_id, level in (
            ("gemSlot", 4),
            ("coatingSlot", 6),
            ("alloyingSlot", 2),
        ):
            group = groups[group_id]
            self.assertEqual(group["selectionRole"], "material")
            self.assertTrue(group["optional"])
            self.assertEqual(
                group["unlockRequirement"],
                {"skillId": "DestyNova.SwordAndSorcery.Rogue", "level": level},
            )
            for choice in group["choices"]:
                self.assertIsNone(
                    choice["unlockRequirement"],
                    "The native group requirement is not a second choice requirement",
                )
                self.assertEqual(choice["resultIds"], [arsenal["id"] + ":" + group_id])
        self.assertIsNone(groups["gemSlot"]["effectStatus"])
        self.assertIsNone(groups["coatingSlot"]["effectStatus"])
        self.assertEqual(groups["alloyingSlot"]["effectStatus"]["kind"], "inactive")
        self.assertIn("仍消耗25个", groups["alloyingSlot"]["effectStatus"]["text"])
        choices = [choice for group in groups.values() for choice in group["choices"]]
        self.assertEqual(len(choices), 17)
        inactive = [choice for choice in choices if choice["effectStatus"] is not None]
        self.assertEqual(
            [choice["itemId"] for choice in inactive], ["(O)DN.SnS_ExquisiteAquamarine"]
        )
        self.assertEqual(inactive[0]["effectStatus"]["kind"], "inactive")
        self.assertIn("仍会消耗", inactive[0]["effectStatus"]["text"])
        self.assertIn("当前未生效", arsenal["results"][0]["text"])
        self.assertIn("完整效果", arsenal["results"][1]["text"])
        self.assertIn("不会提供额外伤害", arsenal["results"][2]["text"])
        shield = next(row for row in operations if row["id"] == SHIELD_SIGIL_OPERATION)
        self.assertEqual(shield["workshopKind"], "shield-conversion")
        group = shield["inputGroups"][0]
        self.assertEqual(group["selectionRole"], "destination")
        self.assertFalse(group["optional"])
        self.assertIsNone(group["unlockRequirement"])
        self.assertIsNone(group["effectStatus"])
        self.assertEqual(
            [choice["unlockRequirement"] for choice in group["choices"]],
            [
                {"skillId": "DestyNova.SwordAndSorcery.Paladin", "level": level}
                for level in (0, 2, 4, 6, 8)
            ],
        )
        for choice, result in zip(group["choices"], shield["results"]):
            self.assertIsNone(choice["effectStatus"])
            self.assertEqual(choice["resultIds"], [result["id"]])
            self.assertEqual(choice["itemId"], result["itemId"])
        source = (
            PACKAGE / "semantics/sns/SwordAndSorcerySMAPI.ArsenalMenu.decompiled.cs"
        ).read_text("utf8")
        for level in (2, 4, 6):
            self.assertIn(f"ModSnS.RogueSkill) < {level}", source)
        shield_source = (
            PACKAGE
            / "semantics/sns/SwordAndSorcerySMAPI.Framework.Menus.ShieldSigilMenu.decompiled.cs"
        ).read_text("utf8")
        self.assertIn("new int[5] { 0, 2, 4, 6, 8 }", shield_source)
        self.assertIn("ModTOP.PaladinSkill) >= num2", shield_source)

    def test_skill_levels_keep_every_level_health_and_hide_method_names(self):
        skills = {skill["id"]: skill for skill in self.facts["modded"]["skills"]}
        for suffix, health in (("Rogue", 3), ("Paladin", 5)):
            skill = skills["DestyNova.SwordAndSorcery." + suffix]
            self.assertEqual(
                [level["level"] for level in skill["levels"]], list(range(1, 11))
            )
            for level in skill["levels"]:
                self.assertTrue(
                    level["text"].startswith(
                        f"最大生命值 +{health}（每提升1级均获得，包括5级和10级）"
                    ),
                    level["text"],
                )
            source = (
                PACKAGE
                / (
                    "semantics/sns/SwordAndSorcerySMAPI.Framework.ModSkills."
                    + suffix
                    + "Skill.decompiled.cs"
                )
            ).read_text("utf8")
            self.assertIn(f"Game1.player.maxHealth += {health}", source)
            self.assertIn("public override void DoLevelPerk(int level)", source)
        levels = [level for skill in skills.values() for level in skill["levels"]]
        self.assertEqual(len(levels), 50)
        for level in levels:
            self.assertNotRegex(
                level["text"],
                r"DoLevelPerk|GetExtraLevelUpInfo|GetCustomSkillLevel|\{\{",
            )

    def test_trinket_reforge_covers_current_equipment_with_exact_native_eligibility(
        self,
    ):
        supported = {
            "(TR)" + name
            for name in (
                "FrogEgg",
                "MagicQuiver",
                "FairyBox",
                "ParrotEgg",
                "IceRod",
                "IridiumSpur",
            )
        }
        for profile in ("vanilla", "modded"):
            operation = next(
                row
                for row in self.facts[profile]["operations"]
                if row["id"] == TRINKET_REFORGE_OPERATION
            )
            self.assertEqual(set(operation["targetIds"]), supported)
            self.assertEqual(
                operation["stageText"], "耗时10游戏分钟；结果按本饰品规则重新生成"
            )
            expected = {
                row["itemId"]
                for row in self.equipment[profile]["equipment"]
                if row["categoryId"] == "trinkets"
            }
            targets = operation["reforge"]["targets"]
            self.assertEqual(len(targets), 8 if profile == "vanilla" else 10)
            self.assertEqual({row["itemId"] for row in targets}, expected)
            self.assertEqual(sum(len(row["outcomes"]) for row in targets), 34)
            for target in targets:
                self.assertNotRegex(
                    " ".join(
                        target[field]
                        for field in ("reasonText", "conditionText", "changesText")
                    ),
                    (
                        "CanBeReforged|GenerateRandomStats|GeneralStat|RerollStats|"
                        "TrinketEffectClass"
                    ),
                )
                if target["itemId"] not in supported:
                    self.assertEqual(target["status"], "ineligible")
                    self.assertTrue(target["reasonText"])
                    self.assertEqual(target["outcomes"], [])
                for outcome in target["outcomes"]:
                    parts = json.loads(outcome["id"])
                    self.assertEqual(
                        parts[:3],
                        [
                            "trinket-reforge-outcome",
                            TRINKET_REFORGE_OPERATION,
                            target["itemId"],
                        ],
                    )
                    self.assertNotRegex(
                        " ".join(
                            outcome[field]
                            for field in (
                                "name",
                                "resultText",
                                "conditionText",
                                "noteText",
                            )
                        ),
                        (
                            "CanBeReforged|GenerateRandomStats|GeneralStat|RerollStats|"
                            "NextBool|Next\\("
                        ),
                    )
            self.assertEqual(
                operation["reforge"],
                trinket_reforge_facts(
                    PACKAGE, profile, self.equipment[profile]["items"]
                ),
            )
            self.assertTrue(
                all(
                    row["reforge"] is None
                    for row in self.facts[profile]["operations"]
                    if row["id"] != operation["id"]
                )
            )
            compose(
                self.equipment[profile],
                self.facts[profile],
                profile=profile,
                sources=[],
            )

    def test_trinket_random_outcomes_follow_native_branch_probabilities_and_parameters(
        self,
    ):
        operation = next(
            row
            for row in self.facts["vanilla"]["operations"]
            if row["id"] == TRINKET_REFORGE_OPERATION
        )
        targets = {row["itemId"]: row for row in operation["reforge"]["targets"]}
        frog = targets["(TR)FrogEgg"]["outcomes"]
        self.assertEqual([json.loads(row["id"])[-1] for row in frog], list(range(8)))
        self.assertEqual(
            [row["name"] for row in frog],
            [
                "绿蛙蛋",
                "棕蛙蛋",
                "蓝绿蛙蛋",
                "蓝蛙蛋",
                "红蛙蛋",
                "黄蛙蛋",
                "虚空蛙蛋",
                "五彩蛙蛋",
            ],
        )
        probabilities = [
            0.2 + 0.8 * 0.8 / 3,
            0.8 * 0.8 / 3,
            0.8 * 0.8 / 3,
            *[0.8 * 0.2 * 0.8 / 3] * 3,
            *[0.8 * 0.2 * 0.2 / 2] * 2,
        ]
        for row, expected in zip(frog, probabilities):
            self.assertAlmostEqual(row["probability"], expected)
        quiver = targets["(TR)MagicQuiver"]["outcomes"]
        for row, expected in zip(
            quiver, [0.04, 0.96 * 0.1 * 0.5, 0.96 * 0.1 * 0.5, 0.96 * 0.9]
        ):
            self.assertAlmostEqual(row["probability"], expected)
        for row in quiver[1:]:
            self.assertIn("伤害上限始终比下限高5点", row["resultText"])
            self.assertIn("不是下限和上限分别随机", row["noteText"])
        self.assertIn("10毫秒", quiver[1]["resultText"])
        fairy = targets["(TR)FairyBox"]["outcomes"]
        probabilities = [
            0.55 * 0.75 * 0.875 * 0.9325,
            0.45,
            0.55 * 0.25,
            0.55 * 0.75 * 0.125,
            0.55 * 0.75 * 0.875 * 0.0675,
        ]
        for level, (row, expected) in enumerate(zip(fairy, probabilities), 1):
            self.assertAlmostEqual(row["probability"], expected)
            self.assertIn(
                f"治疗间隔{(5000 - level * 300) / 1000:g}秒", row["resultText"]
            )
            self.assertIn(f"治疗强度系数{(7 + level) / 10:g}", row["resultText"])
        parrot = targets["(TR)ParrotEgg"]
        self.assertEqual(parrot["status"], "conditional")
        self.assertIn("至少750000金", parrot["conditionText"])
        self.assertIn("不消耗输入饰品或铱锭", parrot["conditionText"])
        self.assertIn(
            "evidence:game.object#PlaceInMachine/OutputMachine", parrot["sourceRefs"]
        )
        self.assertEqual(len(parrot["outcomes"]), 9)
        for maximum in (2, 3, 4):
            rows = [
                row for row in parrot["outcomes"] if json.loads(row["id"])[4] == maximum
            ]
            self.assertEqual(
                [json.loads(row["id"])[-1] for row in rows], list(range(maximum))
            )
            self.assertTrue(all(row["probability"] == 1 / maximum for row in rows))
            self.assertAlmostEqual(sum(row["probability"] for row in rows), 1)
        ice = targets["(TR)IceRod"]["outcomes"]
        self.assertEqual([row["probability"] for row in ice], [0.05, 0.95])
        self.assertIn("1毫秒", ice[1]["resultText"])
        self.assertIn("1位小数", ice[1]["noteText"])
        self.assertIn("普通品也可能抽到与完美品相同", ice[1]["noteText"])
        spur = targets["(TR)IridiumSpur"]["outcomes"]
        self.assertEqual(
            [json.loads(row["id"])[-1] for row in spur], list(range(5, 11))
        )
        self.assertTrue(all(row["probability"] == 1 / 6 for row in spur))
        for native in ("FrogEgg", "MagicQuiver", "FairyBox", "IceRod", "IridiumSpur"):
            self.assertAlmostEqual(
                sum(row["probability"] for row in targets["(TR)" + native]["outcomes"]),
                1,
            )
        root = PACKAGE / "semantics"
        base = (
            root / "StardewValley.Objects.Trinkets.TrinketEffect.decompiled.cs"
        ).read_text("utf8")
        self.assertIn("if (num <= 1)", base)
        self.assertIn("return GeneralStat != generalStat;", base)
        self.assertIn("GeneralStat = random.Next(0, num);", base)
        self.assertIn("GeneralStat = random.Next(5, 11);", base)
        companion = (
            root / "StardewValley.Objects.Trinkets.CompanionTrinketEffect.decompiled.cs"
        ).read_text("utf8")
        self.assertIn("Variant = random.Next(3);", companion)
        self.assertIn("Variant = random.Next(3) + 3;", companion)
        self.assertIn("Variant = random.Next(2) + 6;", companion)
        for filename, fragments in {
            "MagicQuiverTrinketEffect": (
                "random.NextBool(0.04)",
                "random.NextBool(0.1)",
                "random.NextBool(0.5)",
                "random.Next(10, 15)",
                "random.Next(25, 41)",
                "random.Next(15, 31)",
                "600 + random.Next(11) * 10",
                "1500 + random.Next(6) * 100",
            ),
            "FairyBoxTrinketEffect": (
                "random.NextBool(0.45)",
                "random.NextBool(0.25)",
                "random.NextBool(0.125)",
                "random.NextBool(0.0675)",
            ),
            "IceOrbTrinketEffect": (
                "random.Next(3000, 5001)",
                "random.Next(2000, 4001)",
                "random.NextDouble() < 0.05",
            ),
        }.items():
            source = (
                root / ("StardewValley.Objects.Trinkets." + filename + ".decompiled.cs")
            ).read_text("utf8")
            for fragment in fragments:
                self.assertIn(fragment, source)

    def test_trinket_reforge_unknown_effect_class_and_translations_do_not_invent_support(
        self,
    ):
        items = deepcopy(self.equipment["modded"]["items"])
        before = deepcopy(items)
        for item in items:
            item["name"] = "相同中文名"
            if item.get("equipmentUnavailableText"):
                item["equipmentUnavailableText"] = "任意显示文案，保留明确不可装备状态"
        baseline = trinket_reforge_facts(PACKAGE, "modded", before)
        self.assertEqual(trinket_reforge_facts(PACKAGE, "modded", items), baseline)
        self.assertNotIn(
            "(TR)DN.SnS_BookKeychain", {row["itemId"] for row in baseline["targets"]}
        )
        asset = PACKAGE / "assets/content/Data_Trinkets.json"
        original = Path.read_bytes

        def reader(path, *args, **kwargs):
            text = original(path, *args, **kwargs)
            if path == asset:
                value = json.loads(text)
                value["FrogEgg"]["TrinketEffectClass"] = "Unknown.NativeEffectClass"
                return json.dumps(value).encode("utf8")
            return text

        with patch.object(Path, "read_bytes", new=reader):
            changed = trinket_reforge_facts(PACKAGE, "modded", before)
        target = next(
            row for row in changed["targets"] if row["itemId"] == "(TR)FrogEgg"
        )
        self.assertEqual(target["status"], "unknown")
        self.assertEqual(target["outcomes"], [])
        self.assertTrue(target["reasonText"])

    def test_trinket_previews_parameters_and_income_groups_cover_the_complete_native_ranges(
        self,
    ):
        for profile, facts in self.facts.items():
            catalogue = next(
                row["reforge"]
                for row in facts["operations"]
                if row["id"] == TRINKET_REFORGE_OPERATION
            )
            for part in (
                "3个铱锭",
                "10游戏分钟",
                "随机属性全部重新生成",
                "战斗精通解锁",
            ):
                self.assertIn(part, catalogue["commonText"])
            targets = {row["itemId"]: row for row in catalogue["targets"]}
            for native, parts in {
                "MagicQuiver": ("4种", "普通86.4%", "完美4%"),
                "IridiumSpur": ("5–10秒", "6档", "等概率"),
                "FairyBox": ("1–5级", "治疗间隔", "强度"),
                "ParrotEgg": ("累计收入", "最高4级"),
                "FrogEgg": ("8种颜色", "概率不同"),
            }.items():
                for part in parts:
                    self.assertIn(part, targets["(TR)" + native]["summaryText"])
            for target in targets.values():
                column_ids = [row["id"] for row in target["parameterColumns"]]
                for outcome in target["outcomes"]:
                    self.assertEqual(set(outcome["parameters"]), set(column_ids))
                    self.assertTrue(all(outcome["parameters"].values()))
                if target["status"] in ("ineligible", "unknown"):
                    self.assertEqual(target["summaryText"], "")
                    self.assertEqual(target["parameterColumns"], [])
                    self.assertEqual(target["groups"], [])
            quiver = targets["(TR)MagicQuiver"]
            self.assertEqual(
                [row["id"] for row in quiver["parameterColumns"]],
                ["damage", "interval"],
            )
            self.assertEqual(
                quiver["outcomes"][0]["parameters"],
                dict(damage="固定30–35", interval="固定0.9秒"),
            )
            for row in quiver["outcomes"][1:]:
                self.assertIn("每1点一档", row["parameters"]["damage"])
                self.assertIn("上限＝下限＋5", row["parameters"]["damage"])
                self.assertIn("一档", row["parameters"]["interval"])
            fairy = targets["(TR)FairyBox"]
            self.assertEqual(
                [row["id"] for row in fairy["parameterColumns"]],
                ["healInterval", "healStrength"],
            )
            for level, outcome in enumerate(fairy["outcomes"], 1):
                self.assertEqual(
                    outcome["parameters"],
                    dict(
                        healInterval=f"{5 - level * 0.3:g}秒",
                        healStrength=f"{0.7 + level * 0.1:g}",
                    ),
                )
            parrot = targets["(TR)ParrotEgg"]
            self.assertEqual(parrot["parameterColumns"], [])
            self.assertEqual(
                [group["conditionText"] for group in parrot["groups"]],
                ["75万至不足150万金", "150万至不足225万金", "225万金及以上"],
            )
            self.assertEqual(
                [len(group["outcomeIds"]) for group in parrot["groups"]], [2, 3, 4]
            )
            self.assertEqual(
                [value for group in parrot["groups"] for value in group["outcomeIds"]],
                [row["id"] for row in parrot["outcomes"]],
            )
            for maximum, group in zip((2, 3, 4), parrot["groups"]):
                self.assertEqual(
                    json.loads(group["id"]),
                    [
                        "trinket-reforge-group",
                        TRINKET_REFORGE_OPERATION,
                        "(TR)ParrotEgg",
                        "IncomeMaximum",
                        maximum,
                    ],
                )
                rows = {row["id"]: row for row in parrot["outcomes"]}
                self.assertTrue(
                    all(
                        rows[value]["probability"] == 1 / maximum
                        for value in group["outcomeIds"]
                    )
                )
            self.assertTrue(
                all(row["noteText"] == parrot["noteText"] for row in parrot["outcomes"])
            )

    def test_frog_previews_are_lossless_native_rows_and_sampled_real_prismatic_colors(
        self,
    ):
        from PIL import Image
        from stardew_guide.data.public_evidence import clear_evidence_cache

        root = PACKAGE
        manifest, files = trinket_appearance_evidence_files(root)
        self.assertEqual(len(files), 4)
        self.assertEqual(manifest["gameVersion"], "1.6.15.24356")
        appearances = trinket_reforge_appearance(root)
        self.assertEqual(set(appearances), set(range(8)))
        with Image.open(root / "textures/TileSheets_companions.png") as opened:
            texture = opened.convert("RGBA")
        palette = manifest["prismatic"]["colors"]
        for variant, appearance in appearances.items():
            self.assertEqual(appearance["variantId"], variant)
            self.assertEqual(
                appearance["sourceRect"],
                dict(x=0, y=16 + variant * 16, width=16, height=16),
            )
            self.assertEqual(appearance["textureAsset"], "TileSheets/companions")
            image = Image.open(
                io.BytesIO(
                    base64.b64decode(
                        appearance["imageUrl"].split(",", 1)[1], validate=True
                    )
                )
            )
            self.assertEqual(image.size, (16, 16))
            self.assertTrue(appearance["previewText"])
            original = texture.crop((0, 16 + variant * 16, 16, 32 + variant * 16))
            if variant != 7:
                self.assertTrue(
                    appearance["imageUrl"].startswith("data:image/png;base64,")
                )
                self.assertEqual(image.convert("RGBA").tobytes(), original.tobytes())
                self.assertEqual(appearance["effect"], "none")
            else:
                self.assertEqual(appearance["effect"], "prismatic")
                self.assertTrue(
                    appearance["imageUrl"].startswith("data:image/gif;base64,")
                )
                self.assertEqual(image.n_frames, 90)
                duration = 0
                for frame in range(image.n_frames):
                    image.seek(frame)
                    duration += image.info["duration"]
                    self.assertEqual(image.info["duration"], 100)
                self.assertEqual(duration, 9000)
                for color_index, tint in enumerate(palette):
                    image.seek(color_index * 15)
                    expected = [
                        tuple(
                            channel * color // 255
                            for channel, color in zip(pixel, tint)
                        )
                        for pixel in original.getdata()
                    ]
                    actual = list(image.convert("RGBA").getdata())
                    self.assertEqual(
                        [pixel for pixel in actual if pixel[3]],
                        [pixel for pixel in expected if pixel[3]],
                    )
                self.assertIn(
                    "combat.trinket-appearance.prismatic", appearance["sourceRefs"]
                )
        original_reader = Path.read_text
        changed = json.loads((root / "evidence.json").read_text("utf8"))
        changed["records"]["combat.trinket-appearance.frog-draw"]["path"] = (
            "../outside.cs"
        )
        clear_evidence_cache()
        with patch.object(
            Path,
            "read_text",
            new=lambda path, *a, **k: (
                json.dumps(changed)
                if path == root.resolve() / "evidence.json"
                else original_reader(path, *a, **k)
            ),
        ):
            with self.assertRaisesRegex(ValueError, "Invalid public evidence path"):
                trinket_appearance_evidence_files(root)
        clear_evidence_cache()

    def test_rsv_ring_recipe_has_one_complete_fee_and_exact_input_pair(self):
        row = next(r for r in self.facts["modded"]["operations"] if r["pack"] == "RSV")
        self.assertEqual(row["primaryView"], "rings")
        self.assertEqual([i["quantity"] for i in row["inputs"]], [1, 1, 20])
        self.assertTrue(
            row["results"][0]["itemId"].endswith("The_Ring_of_the_Ridge_Deities")
        )
        ordinary = next(
            r
            for r in self.facts["modded"]["operations"]
            if r["id"] == "StardewValley.Ring.Combine"
        )
        self.assertEqual(
            {r["requires"][0] for r in ordinary["variantRules"]}, {"SNS", "RSV"}
        )

    def test_sns_and_sve_conditions_are_individually_gated(self):
        slime = next(
            r for r in self.facts["modded"]["monsters"] if r["id"] == "Green Slime"
        )
        self.assertNotIn("MonsterHealthBuff", slime["variantText"])
        rules = slime["variantRules"]
        health_rule = next(
            r for r in rules if r["id"] == "SNS:ModSnS:MonsterHealthBuff"
        )
        self.assertEqual(health_rule["requires"], ["SNS"])
        self.assertIn("生命", health_rule["text"])
        self.assertNotIn("MonsterHealthBuff", health_rule["text"])
        self.assertTrue(
            any(
                r["requires"] == ["SVE"]
                and r.get("stats") == {"health": 30, "damage": 15}
                for r in rules
            )
        )
        shadow = next(
            r for r in self.facts["modded"]["monsters"] if r["id"] == "Shadow Brute"
        )
        self.assertTrue(
            any(
                r.get("conditions", {}).get("HasSeenevent") == "1090508"
                for r in shadow["variantRules"]
            )
        )

    def test_inactive_data_and_missing_arcane_primer_are_not_normal_content(self):
        for profile in ("vanilla", "modded"):
            ids = {r["id"] for r in self.facts[profile]["monsters"]}
            self.assertTrue(
                {
                    "Fireball",
                    "Crow",
                    "Frog",
                    "Cat",
                    "Skeleton Warrior",
                    "Skeleton Mage",
                }.isdisjoint(ids)
            )
        self.assertFalse(
            any(
                "SecondEnchantment" in r["id"]
                for r in self.facts["modded"]["operations"]
            )
        )
        self.assertTrue(
            any(
                "SecondEnchantment" in r["id"]
                for r in self.facts["modded"]["coverage"]["inactive"]
            )
        )

    def test_all_five_skills_have_complete_native_profession_branches(self):
        skills = self.facts["modded"]["skills"]
        self.assertEqual(len(skills), 5)
        for skill in skills:
            self.assertTrue(skill["levelingText"])
            self.assertNotEqual(
                skill["levelingText"], "独立成长；经验与职业分支和原版分别计算。"
            )
            self.assertEqual(len(skill["levels"]), 10)
            self.assertEqual(len(skill["branches"]), 6)
            self.assertEqual([b["level"] for b in skill["branches"]].count(5), 2)
            self.assertEqual([b["level"] for b in skill["branches"]].count(10), 4)
            identities = {b["id"] for b in skill["branches"]}
            self.assertTrue(
                all(
                    b["parentId"] in identities
                    for b in skill["branches"]
                    if b["level"] == 10
                )
            )
            self.assertTrue(all(b["description"] for b in skill["branches"]))
        self.assertEqual(self.facts["vanilla"]["skills"], [])

    def test_sorcery_level_four_renders_explicit_grants_without_duplicate_recipe(self):
        capture = json.loads((PACKAGE / "facts/combat.json").read_text("utf8"))[
            "skills"
        ]
        snapshot = deepcopy(capture)
        result = _skill_player_text(PACKAGE, deepcopy(capture))
        raw_skill = next(
            row
            for row in capture
            if row["id"] == "DestyNova.SwordAndSorcery.Witchcraft"
        )
        adapted = next(row for row in result if row["id"] == raw_skill["id"])
        level = next(row for row in adapted["levels"] if row["level"] == 4)
        self.assertEqual(
            level["text"], "+10 最大以太值；法术: 镜影术；解锁配方：传送法阵"
        )
        self.assertNotIn("{{", level["text"])
        self.assertEqual(level["text"].count("传送法阵"), 1)
        self.assertEqual(level["recipeIds"], ["DN.SnS_TeleportCircle"])
        self.assertIn("combat.rules.runtime.SkillRecipes.crafting", level["sourceRefs"])
        normalized = deepcopy(adapted)
        normalized.pop("experienceDetails")
        for key in ("levelingText", "unlockText", "conditionText", "sourceRefs"):
            normalized[key] = raw_skill[key]
        for branch, original in zip(normalized["branches"], raw_skill["branches"]):
            branch["conditionText"] = original["conditionText"]
        normalized["levels"][3]["text"] = raw_skill["levels"][3]["text"]
        normalized["levels"][3]["sourceRefs"] = raw_skill["levels"][3]["sourceRefs"]
        self.assertEqual(
            normalized,
            raw_skill,
            "Existing progression is preserved beside the explicit experience details",
        )
        self.assertEqual(capture, snapshot, "Captured evidence is never edited")
        broken = deepcopy(capture)
        next(row for row in broken if row["id"] == raw_skill["id"])["levels"][3][
            "recipeIds"
        ] = ["unrelated-native-recipe"]
        with self.assertRaisesRegex(ValueError, "recipe grant"):
            _skill_player_text(PACKAGE, broken)

    def test_skill_unlock_refs_are_native_typed_closed_and_do_not_link_bow_placeholder(
        self,
    ):
        skills = self.facts["modded"]["skills"]
        levels = [level for skill in skills for level in skill["levels"]]
        refs = [ref for level in levels for ref in level["unlockRefs"]]
        self.assertEqual(len(levels), 50)
        self.assertEqual(len(refs), 32)
        self.assertEqual(sum(ref["kind"] == "recipe-output" for ref in refs), 28)
        self.assertEqual(sum(ref["kind"] == "equipment-option" for ref in refs), 4)
        self.assertTrue(all(ref["sourceRefs"] for ref in refs))
        self.assertNotIn("(O)0", {ref["itemId"] for ref in refs})
        rogue = next(
            skill
            for skill in skills
            if skill["id"] == "DestyNova.SwordAndSorcery.Rogue"
        )
        first = rogue["levels"][0]
        bow = next(
            recipe for recipe in first["recipes"] if recipe["id"] == "DN.SnS_Bow"
        )
        self.assertIsNone(bow["outputItemId"])
        self.assertIn("实际制作产物关联尚未收录", first["text"])
        self.assertEqual(
            {ref["itemId"] for ref in first["unlockRefs"]},
            {"(O)DN.SnS_ClothArmor", "(O)DN.SnS_Arrow"},
        )
        paladin = next(
            skill
            for skill in skills
            if skill["id"] == "DestyNova.SwordAndSorcery.Paladin"
        )
        self.assertEqual(
            [
                (level["level"], ref["itemId"], ref["operationId"])
                for level in paladin["levels"]
                for ref in level["unlockRefs"]
            ],
            [
                (level, "(W)DN.SnS_" + native + "Shield", SHIELD_SIGIL_OPERATION)
                for level, native in (
                    (2, "Artificer"),
                    (4, "Druid"),
                    (6, "Bard"),
                    (8, "Sorcerer"),
                )
            ],
        )
        renamed = deepcopy(skills)
        for skill in renamed:
            skill["name"] = "完全相同的展示名"
            for level in skill["levels"]:
                level["text"] = "不含原物品名称"
                for recipe in level["recipes"]:
                    recipe["name"] = "完全相同的配方名"
        projected = _skill_unlock_refs(
            renamed,
            self.equipment["modded"]["items"],
            self.facts["modded"]["operations"],
        )
        self.assertEqual(
            [level["unlockRefs"] for skill in projected for level in skill["levels"]],
            [level["unlockRefs"] for skill in skills for level in skill["levels"]],
            "Native association never consumes formatted level text or names",
        )
        compose(
            self.equipment["modded"], self.facts["modded"], profile="modded", sources=[]
        )

    def test_location_entry_evidence_is_complete_and_spawn_context_remains_independent(
        self,
    ):
        for profile, facts in self.facts.items():
            expected = player_information_fields(PACKAGE, profile)["locations"]
            self.assertEqual(len(expected), 19 if profile == "vanilla" else 37)
            self.assertTrue(
                {location["id"] for location in facts["locations"]} <= set(expected)
            )
            for location in facts["locations"]:
                self.assertNotIn("accessText", location)
                self.assertIsInstance(location["spawnContextText"], str)
                self.assertEqual(
                    location["entryText"], expected[location["id"]]["entryText"]
                )
                self.assertEqual(
                    location["entrySourceRefs"],
                    expected[location["id"]]["entrySourceRefs"],
                )
                self.assertTrue(location["entrySourceRefs"])
                self.assertTrue(
                    set(location["entrySourceRefs"]) <= set(location["sourceRefs"])
                )
                self.assertNotRegex(
                    location["entryText"],
                    r"SnS\.Ch|Custom_|HasFlag|DaysPlayed|krobusUnseal|Data/",
                )
            locations = {location["id"]: location for location in facts["locations"]}
            self.assertIn(
                "春季第5日",
                locations["StardewValley.Locations.MineShaft:getMineArea:0"][
                    "entryText"
                ],
            )
            self.assertIn(
                "沙漠节期间允许无钥匙",
                locations["StardewValley.Locations.MineShaft:getMineArea:121"][
                    "entryText"
                ],
            )
            self.assertIn("钢斧", locations["Woods"]["entryText"])
            self.assertIn("10个金色核桃", locations["IslandWest"]["entryText"])
            self.assertEqual(
                locations["IslandSecret"]["entryText"], "进入方式尚未核实。"
            )
            self.assertEqual(locations["Woods"]["spawnContextText"], "")
            self.assertEqual(locations["Farm"]["spawnContextText"], "")
            self.assertEqual(locations["WitchHut"]["spawnContextText"], "")
            rules = {rule["id"]: rule for rule in facts["spawns"]}
            self.assertIn(
                "50次",
                rules["Woods:StardewValley.Locations.Woods:native-spawns"][
                    "description"
                ],
            )
            self.assertIn(
                "19:00", rules["Farm:StardewValley.Farm:native-spawns"]["description"]
            )
            self.assertIn(
                "被诅咒娃娃相关邮件",
                rules["WitchHut:setUpLocationSpecificFlair:cursed-doll"][
                    "conditionText"
                ],
            )
            compose(self.equipment[profile], facts, profile=profile, sources=[])

    def test_skill_experience_and_unlock_display_follows_native_methods_and_event_ids(
        self,
    ):
        skills = {skill["id"]: skill for skill in self.facts["modded"]["skills"]}
        prefix = "DestyNova.SwordAndSorcery."
        for key, words in (
            ("Rogue", ("采矿或战斗", "一半", "小数累计", "马特奥", "8心")),
            ("Druidics", ("耕种或采集", "一半", "小数累计", "赫克托", "10心")),
            ("Bardics", ("交谈", "友情", "25或50", "西瑞斯", "10心")),
            (
                "Witchcraft",
                ("12种法术", "9–48", "250", "100", "丹德里恩与罗丝琳", "9心"),
            ),
            (
                "Paladin",
                (
                    "普通任务",
                    "100",
                    "250",
                    "星之果实茶50",
                    "最爱16",
                    "喜欢9",
                    "普通4",
                    "提前解锁圣骑士",
                ),
            ),
        ):
            skill = skills[prefix + key]
            text = skill["levelingText"] + skill["unlockText"]
            for word in words:
                self.assertIn(word, text)
            self.assertEqual(
                skill["conditionText"],
                "",
                "Unlock events are not additional skill-wide use restrictions",
            )
            self.assertNotRegex(skill["unlockText"], r"SnS\.Ch|EarlyPaladinUnlock")
            self.assertTrue(
                any(
                    ref.startswith("combat.player.skill-experience#")
                    for ref in skill["sourceRefs"]
                )
            )
            self.assertTrue(
                all(branch["conditionText"] == "" for branch in skill["branches"])
            )
        paladin = skills[prefix + "Paladin"]
        self.assertIn("交谈本身不授予", paladin["levelingText"])
        self.assertNotIn("与NPC交谈或完成任务可提升技能等级", paladin["description"])
        for identity, fields in player_information_fields(PACKAGE, "modded")[
            "skills"
        ].items():
            self.assertEqual(
                skills[identity]["sourceRefs"][-len(fields["sourceRefs"]) :],
                fields["sourceRefs"],
            )
        self.assertEqual(player_information_fields(PACKAGE, "vanilla")["skills"], {})

    def test_only_proven_woods_entry_variant_restores_when_sve_is_disabled(self):
        vanilla = {row["id"]: row for row in self.facts["vanilla"]["locations"]}
        modded = {row["id"]: row for row in self.facts["modded"]["locations"]}
        self.assertEqual(
            [row["id"] for row in modded.values() if row.get("modifiedBy")], ["Woods"]
        )
        current = modded["Woods"]
        self.assertEqual(current["modifiedBy"], ["SVE"])
        self.assertIn("西边煤矿森林", current["entryText"])
        self.assertEqual(
            set(current["vanilla"]),
            {"entryText", "entrySourceRefs", "entryStatus", "sourceRefs"},
        )
        for key in ("entryText", "entrySourceRefs"):
            self.assertEqual(current["vanilla"][key], vanilla["Woods"][key])
        self.assertFalse(
            any("ForestWest" in ref for ref in current["vanilla"]["sourceRefs"])
        )
        self.assertTrue(any("ForestWest" in ref for ref in current["entrySourceRefs"]))
        self.assertEqual(
            player_information_fields(PACKAGE, "modded")["locations"]["Woods"][
                "vanilla"
            ]["entryText"],
            player_information_fields(PACKAGE, "vanilla")["locations"]["Woods"][
                "entryText"
            ],
        )
        for identity in set(vanilla) - {"Woods"}:
            self.assertEqual(
                modded[identity]["entryText"], vanilla[identity]["entryText"]
            )
            self.assertEqual(
                modded[identity]["entrySourceRefs"],
                vanilla[identity]["entrySourceRefs"],
            )

    def test_player_information_sources_are_unique_explicit_and_reject_missing_rule_facts(
        self,
    ):
        from stardew_guide.data.public_evidence import clear_evidence_cache

        root = PACKAGE
        manifest, files = player_information_evidence_files(root)
        self.assertEqual(len(files), 5)
        self.assertEqual(len(manifest["entries"]), 4)
        self.assertTrue(all(file.is_relative_to(root.resolve()) for file in files))
        original = Path.read_text
        damaged = json.loads((root / "evidence.json").read_text("utf8"))
        damaged["records"]["combat.player.native-entry"]["path"] = damaged["records"][
            "combat.player.skill-experience"
        ]["path"]
        clear_evidence_cache()
        with patch.object(
            Path,
            "read_text",
            lambda path, *args, **kwargs: (
                json.dumps(damaged)
                if path == root.resolve() / "evidence.json"
                else original(path, *args, **kwargs)
            ),
        ):
            with self.assertRaisesRegex(ValueError, "duplicate"):
                player_information_evidence_files(root)
        clear_evidence_cache()
        xp_path = root.resolve() / "semantics/mods/SkillExperience.cs"
        with patch.object(
            Path,
            "read_text",
            lambda path, *args, **kwargs: (
                original(path, *args, **kwargs).replace(
                    "ModTOP.PaladinSkill, 250", "ModTOP.PaladinSkill, 251"
                )
                if path == xp_path
                else original(path, *args, **kwargs)
            ),
        ):
            with self.assertRaisesRegex(ValueError, "experience evidence"):
                player_information_fields(PACKAGE, "modded")
        clear_evidence_cache()

    def test_rogue_and_paladin_level_notes_follow_only_their_own_native_unlock_keys(
        self,
    ):
        capture = json.loads((PACKAGE / "facts/combat.json").read_text("utf8"))[
            "skills"
        ]
        before = deepcopy(capture)
        adapted = {
            skill["id"]: skill
            for skill in _skill_player_text(PACKAGE, deepcopy(capture))
        }
        rogue = adapted["DestyNova.SwordAndSorcery.Rogue"]
        paladin = adapted["DestyNova.SwordAndSorcery.Paladin"]
        for number in (2, 4, 6, 8):
            self.assertNotIn("盾牌升级", rogue["levels"][number - 1]["text"])
        for word in ("护甲栏", "纯净矿石", "精致宝石", "刀刃添加涂层"):
            self.assertFalse(any(word in level["text"] for level in paladin["levels"]))
        self.assertIn("纯净矿石", rogue["levels"][1]["text"])
        self.assertIn("奇械师盾牌升级", paladin["levels"][1]["text"])
        self.assertEqual(capture, before, "Source captures remain unchanged")

    def test_authored_skill_chapters_keep_information_and_render_public_placeholders(
        self,
    ):
        captured = {
            row["id"]: row
            for row in json.loads((PACKAGE / "facts/combat.json").read_text("utf8"))[
                "skills"
            ]
        }
        adapted = {row["id"]: row for row in self.facts["modded"]["skills"]}
        bard_id = "DestyNova.SwordAndSorcery.Bardics"
        paladin_id = "DestyNova.SwordAndSorcery.Paladin"
        self.assertEqual(
            adapted[bard_id]["description"],
            captured[bard_id]["description"].replace("{{HorseName}}", "坐骑"),
        )
        self.assertEqual(
            adapted[paladin_id]["description"],
            captured[paladin_id]["description"]
            .replace("{{Config}}", "模组设置")
            .replace("每提升一级，最大生命值增加10点", "每提升一级，最大生命值增加5点")
            .replace(
                "与NPC交谈或完成任务可提升技能等级。",
                "完成任务、特别订单或送礼可提升技能等级。",
            ),
        )
        self.assertIn(
            "每提升一级，最大生命值增加5点", adapted[paladin_id]["description"]
        )
        self.assertIn(
            "combat.rules.semantic.SwordAndSorcerySMAPI.Framework.ModSkills.PaladinSkill#DoLevelPerk",
            adapted[paladin_id]["sourceRefs"],
        )
        for identity in (bard_id, paladin_id):
            normalized = deepcopy(adapted[identity])
            normalized.pop("experienceDetails")
            for key in ("levelingText", "unlockText", "conditionText"):
                normalized[key] = captured[identity][key]
            normalized["description"] = captured[identity]["description"]
            normalized["sourceRefs"] = captured[identity]["sourceRefs"]
            for branch, original in zip(
                normalized["branches"], captured[identity]["branches"]
            ):
                branch["conditionText"] = original["conditionText"]
            for level, original in zip(
                normalized["levels"], captured[identity]["levels"]
            ):
                level.pop("unlockRefs")
                if identity == paladin_id:
                    level["text"] = original["text"]
                    level["sourceRefs"] = original["sourceRefs"]
            self.assertEqual(
                normalized,
                captured[identity],
                "Every unique author explanation and structured rule remains",
            )
            self.assertNotIn("{{", adapted[identity]["description"])

    def test_constructor_additions_preserve_native_boundaries_and_repeated_rolls(self):
        rules = {row["id"]: row for row in self.facts["modded"]["drops"]}
        eggs = rules["GreenSlime:constructor:mineLevel:eggs"]
        self.assertEqual(
            [r["itemId"] for r in eggs["rolls"]],
            ["(O)680", "(O)413", "(O)437", "(O)439"],
        )
        self.assertNotIn("Stygium Droplet", eggs["monsterIds"])
        self.assertIn("FTM Loot", eggs["ruleText"])
        special = rules["GreenSlime:constructor:9999899:replace-drops"]
        self.assertEqual(special["monsterIds"], ["Sludge"])
        self.assertIn("清空", special["rolls"][0]["conditionText"])
        golem = rules["RockGolem:constructor:difficultyMod"]["rolls"]
        self.assertEqual(sum(r["itemId"] == "(O)386" for r in golem), 2)
        self.assertEqual(sum(r["itemId"] == "(O)337" for r in golem), 2)
        initialized = rules["Monster:InitializeForLocation:conditional-items"]
        self.assertIn("(O)CalicoEgg", {r["itemId"] for r in initialized["rolls"]})

    def test_boss_drop_and_map_identity_are_distinct_from_floor_31_entry(self):
        rows = self.facts["modded"]
        boss = next(r for r in rows["spawns"] if r["id"].endswith(":DuskspireRemnant"))
        self.assertEqual(boss["locationIds"], ["EastScarp_DuskspireLair"])
        self.assertIn("剑与魔法终章剧情", boss["conditionText"])
        self.assertIn("没有现存残影", boss["conditionText"])
        reward = next(
            r for r in rows["drops"] if r["id"] == "SNS:DuskspireMonster:death:Heart"
        )
        self.assertEqual(reward["rolls"][0]["itemId"], "(O)DN.SnS_DuskspireHeart")
        self.assertIn("12.3秒", reward["ruleText"])

    def test_all_current_probability_and_player_fields_are_explicit(self):
        for profile, data in self.facts.items():
            with self.subTest(profile=profile):
                self.assertNotIn("schemaVersion", data)
                validate_player_facts(data["spawns"], data["drops"])
                self.assertTrue(
                    all(row["probabilityFacts"]["sourceRefs"] for row in data["spawns"])
                )
                for drop in data["drops"]:
                    self.assertEqual(
                        drop["player"]["scope"],
                        "common" if drop["id"] in COMMON_DROP_RULES else "specific",
                    )
                    if drop["player"]["familyId"] != "ftm:configured-loot":
                        self.assertTrue(
                            all(
                                roll["player"]["monsterIds"] == drop["monsterIds"]
                                for roll in drop["rolls"]
                            )
                        )
                    visible = [
                        drop["player"][key]
                        for key in ("label", "conditionText", "noteText")
                    ]
                    visible.extend(
                        roll["player"][key]
                        for roll in drop["rolls"]
                        for key in ("conditionText", "noteText")
                    )
                    for text in visible:
                        self.assertNotRegex(
                            text,
                            (
                                "getExtraDropItems|hasSpecialItem|NextBool|mineLevel|PLAYER_|"
                                "HasFlag|SpawnWeight|parseMonsterInfo|DN\\.SnS_"
                            ),
                        )

    def test_ftm_pool_keeps_complete_native_weights_and_new_semantic_reference(self):
        spawns = {row["id"]: row for row in self.facts["modded"]["spawns"]}
        for pack in ("SVE", "RSV"):
            source = json.loads(
                (
                    PACKAGE / f"facts/rules/raw/authors/ftm-{pack.lower()}.json"
                ).read_text("utf8")
            )
            for area in source["Monster_Spawn_Settings"]["Areas"]:
                row = spawns[pack + ":FTM:" + area["UniqueAreaID"]]
                self.assertEqual(row["probabilityFacts"]["kind"], "weighted-pool")
                self.assertEqual(
                    [c["weight"] for c in row["probabilityFacts"]["pool"]],
                    [c["Settings"]["SpawnWeight"] for c in area["MonsterTypes"]],
                )
                self.assertIn(FTM_SELECTION_SOURCE, row["sourceRefs"])
                self.assertIn(
                    FTM_SELECTION_SOURCE, row["probabilityFacts"]["sourceRefs"]
                )
        manifest = json.loads(
            (PACKAGE / "catalogues/combat-rules.json").read_text("utf8")
        )
        entry = next(
            row for row in manifest["entries"] if row["id"] == FTM_SELECTION_SOURCE
        )
        self.assertEqual(entry["sourceVersion"], "FarmTypeManager assembly 1.26.1.0")
        evidence = (PACKAGE / entry["path"]).read_text("utf8")
        self.assertIn("public static void MonsterGeneration()", evidence)
        self.assertIn("RNG.Next(0, num2)", evidence)
        self.assertIn("public static List<MonsterType> ValidateMonsterTypes(", evidence)

    def test_green_slime_independent_and_configured_sources_cannot_be_mixed(self):
        drops = self.facts["modded"]["drops"]
        ordinary = next(
            row for row in drops if row["id"] == "Green Slime:Data.Monsters:base-drops"
        )
        slime = [r for r in ordinary["rolls"] if r["itemId"] == "(O)766"]
        self.assertEqual([r["probability"] for r in slime], [0.75, 0.05])
        self.assertEqual([r["quantity"] for r in slime], [1, 1])
        self.assertTrue(
            all(r["player"]["monsterIds"] == ["Green Slime"] for r in slime)
        )
        self.assertEqual(
            {r["player"]["independenceGroupId"] for r in slime}, {ordinary["id"]}
        )
        configured = next(
            row
            for row in drops
            if row["id"] == "SVE:FTM:Secret Wood slime spawns 1:Loot"
        )
        roll = configured["rolls"][0]
        self.assertEqual(configured["player"]["scope"], "specific")
        self.assertEqual(configured["player"]["kind"], "replacement")
        self.assertEqual(roll["player"]["monsterIds"], ["Green Slime"])
        self.assertIsNone(roll["player"]["independenceGroupId"])
        self.assertEqual(roll["player"]["configuredQuantity"], 1)
        self.assertEqual(
            json.loads(roll["player"]["configuredOutcomeId"]),
            [configured["id"], "configured-loot-outcome", "Green Slime", ["(O)766"]],
        )
        duplicates = [
            r
            for drop in drops
            for r in drop["rolls"]
            if r["player"]["configuredQuantity"]
            and r["player"]["configuredQuantity"] > 1
        ]
        self.assertTrue(duplicates)
        for r in duplicates:
            native = json.loads(r["player"]["configuredOutcomeId"])[3]
            self.assertEqual(
                native.count(r["itemId"]), r["player"]["configuredQuantity"]
            )

    def test_ftm_loot_applicability_is_captured_from_each_native_candidate(self):
        source = json.loads(
            (PACKAGE / "facts/rules/raw/authors/ftm-sve.json").read_text("utf8")
        )
        areas = {
            area["UniqueAreaID"]: area
            for area in source["Monster_Spawn_Settings"]["Areas"]
        }
        drops = {row["id"]: row for row in self.facts["modded"]["drops"]}

        highlands = areas["Highlands Rare Event Spawn - Spring"]
        native_ids = {"green slime": "Green Slime", "big green slime": "Big Slime"}
        self.assertEqual(
            {candidate["MonsterName"] for candidate in highlands["MonsterTypes"]},
            set(native_ids),
        )
        actual = drops["SVE:FTM:Highlands Rare Event Spawn - Spring:Loot"]
        for native_type, monster_id in native_ids.items():
            # Read complete source candidate lists independently of the
            # adapted outcome identity. Each duplicate is a real list entry.
            expected = [
                candidate["Settings"]["Loot"].count(766)
                for candidate in highlands["MonsterTypes"]
                if candidate["MonsterName"] == native_type
                for item in candidate["Settings"]["Loot"]
                if item == 766
            ]
            rolls = [
                roll
                for roll in actual["rolls"]
                if roll["itemId"] == "(O)766"
                and monster_id in roll["player"]["monsterIds"]
            ]
            self.assertEqual(
                [roll["player"]["configuredQuantity"] for roll in rolls], expected
            )
            self.assertTrue(
                all(roll["player"]["monsterIds"] == [monster_id] for roll in rolls)
            )
        self.assertEqual(
            [
                roll["player"]["configuredQuantity"]
                for roll in actual["rolls"]
                if roll["itemId"] == "(O)766"
                and "Green Slime" in roll["player"]["monsterIds"]
            ],
            [1, 1],
        )
        self.assertTrue(
            all(
                "Big Slime" in roll["player"]["monsterIds"]
                for roll in actual["rolls"]
                if roll["itemId"] == "(O)20"
            )
        )

        forest = areas["Forest Ambush [SPRING]"]
        self.assertEqual(
            [
                (candidate["MonsterName"], candidate["Settings"]["Loot"])
                for candidate in forest["MonsterTypes"]
            ],
            [("green slime", [766]), ("Wilderness Golem", [770])],
        )
        actual = drops["SVE:FTM:Forest Ambush [SPRING]:Loot"]
        self.assertEqual(
            {
                roll["itemId"]
                for roll in actual["rolls"]
                if "Green Slime" in roll["player"]["monsterIds"]
            },
            {"(O)766"},
        )
        self.assertEqual(
            {
                roll["itemId"]
                for roll in actual["rolls"]
                if "Wilderness Golem" in roll["player"]["monsterIds"]
            },
            {"(O)770"},
        )

    def test_empty_roll_monster_scope_is_only_an_explicit_region_path(self):
        original = next(
            row
            for row in self.facts["vanilla"]["drops"]
            if row["id"] == "Green Slime:Data.Monsters:base-drops"
        )
        regional = deepcopy(original)
        regional["monsterIds"] = []
        regional["locationIds"] = ["Woods"]
        for roll in regional["rolls"]:
            roll["player"]["monsterIds"] = []
        validate_player_facts([], [regional])

        missing_monster = deepcopy(original)
        missing_monster["rolls"][0]["player"]["monsterIds"] = []
        with self.assertRaisesRegex(
            ValueError, "Explicit native roll monster applicability required"
        ):
            validate_player_facts([], [missing_monster])
        regional["locationIds"] = []
        with self.assertRaisesRegex(
            ValueError, "Explicit native roll monster applicability required"
        ):
            validate_player_facts([], [regional])

    def test_native_chance_profiles_preserve_inputs_and_unknown_mine_chances(self):
        rows = {row["id"]: row for row in self.facts["vanilla"]["spawns"]}
        barrel = rows["StardewValley.Locations.VolcanoDungeon:BreakableContainer:174"][
            "probabilityFacts"
        ]["profiles"][0]
        self.assertEqual(barrel["ruleKind"], "volcano-container-sentry")
        self.assertEqual(
            [
                barrel[key]
                for key in (
                    "primaryChance",
                    "lootChance",
                    "outcomeCount",
                    "fallbackLootChance",
                )
            ],
            [0.75, 0.8, 7, 0.4],
        )
        self.assertNotIn("probability", barrel)
        flying = rows["StardewValley.Locations.VolcanoDungeon:performTenMinuteUpdate"][
            "probabilityFacts"
        ]["profiles"]
        self.assertEqual([r["factors"] for r in flying], [[0.1], [0.1, 0.5]])
        self.assertEqual(
            rows[
                "StardewValley.Locations.MineShaft:getMineArea:0:getMonsterForThisLevel"
            ]["probabilityFacts"]["kind"],
            "not-fixed",
        )

    def test_mystery_boxes_share_path_but_have_distinct_mastery_conditions(self):
        rule = next(
            row
            for row in self.facts["modded"]["drops"]
            if row["id"] == "GameLocation:monsterDrop:modifiers"
        )
        rolls = {r["itemId"]: r for r in rule["rolls"]}
        self.assertIn(
            "尚未解锁采集精通", rolls["(O)MysteryBox"]["player"]["conditionText"]
        )
        self.assertIn(
            "已解锁采集精通", rolls["(O)GoldenMysteryBox"]["player"]["conditionText"]
        )
        self.assertEqual(
            rolls["(O)MysteryBox"]["player"]["conditionText"],
            "主玩家已见过神秘飞机；击杀者尚未解锁采集精通",
        )
        self.assertEqual(
            rolls["(O)GoldenMysteryBox"]["player"]["conditionText"],
            "主玩家已见过神秘飞机；击杀者已解锁采集精通",
        )
        for roll in rolls.values():
            self.assertIsNone(roll["probability"])
            self.assertIn("互相替代", roll["player"]["noteText"])
        specific_qi = [
            row
            for row in self.facts["modded"]["drops"]
            if row["player"]["scope"] == "specific"
            and any(r["itemId"] == "(O)858" for r in row["rolls"])
        ]
        self.assertTrue(specific_qi)

    def test_common_qi_gem_branch_follows_galaxy_soul_not_radioactive_ore(self):
        rule = next(
            row
            for row in self.facts["modded"]["drops"]
            if row["id"] == "GameLocation:monsterDrop:post-list"
        )
        rolls = {r["itemId"]: r for r in rule["rolls"] if r["itemId"]}
        self.assertIn("未触发银河之魂", rolls["(O)858"]["player"]["conditionText"])
        self.assertNotIn("放射性矿石", rolls["(O)858"]["player"]["conditionText"])
        self.assertIn("击杀危险怪物", rolls["(O)896"]["player"]["conditionText"])

    def test_enchantment_outcomes_have_native_names_and_complete_separate_effect_metadata(
        self,
    ):
        primary = "StardewValley.Tool.Forge:PrismaticShard"
        innate = "StardewValley.Tool.Forge:DragonTooth"
        primary_locale = json.loads(
            (PACKAGE / "assets/game/Strings_EnchantmentNames.zh-CN.json").read_text(
                "utf8"
            )
        )
        for profile, facts in self.facts.items():
            operations = {
                row["id"]: row
                for row in facts["operations"]
                if row["primaryView"] == "enchant"
            }
            self.assertEqual(set(operations), {primary, innate})
            self.assertEqual(len(operations[primary]["results"]), 17)
            self.assertEqual(len(operations[innate]["results"]), 8)
            for operation in operations.values():
                self.assertEqual(
                    len(operation["results"]),
                    len({row["id"] for row in operation["results"]}),
                )
                for result in operation["results"]:
                    self.assertTrue(result["name"])
                    self.assertNotIn("{0}", result["name"])
                    self.assertTrue(result["sourceRefs"])
                    self.assertTrue(result["targetText"])
                    self.assertEqual(len(result["targetKinds"]), 1)
                    self.assertIn(result["targetKinds"][0], operation["targetKinds"])
                    self.assertEqual(
                        result["effectText"],
                        "；".join(
                            effect["text"]
                            + (
                                "（" + effect["conditionText"] + "）"
                                if effect["conditionText"]
                                else ""
                            )
                            for effect in result["effects"]
                        ),
                    )
            for result in operations[primary]["results"]:
                self.assertEqual(
                    result["text"],
                    "",
                    (
                        "A name/effect prefix is not repeated as a second independent "
                        "result explanation"
                    ),
                )
                source = next(
                    ref
                    for ref in result["sourceRefs"]
                    if ref.startswith(
                        "combat.rules.vanilla.Strings.EnchantmentNames.zh-CN#"
                    )
                )
                key = source.split("#", 1)[1]
                self.assertEqual(result["name"], primary_locale[key])
                native = result["effects"][0]["id"]
                semantic = (
                    PACKAGE
                    / (
                        "semantics/game/StardewValley.Enchantments."
                        + native
                        + "Enchantment.decompiled.cs"
                    )
                ).read_text("utf8")
                self.assertIn(
                    'return "' + key + '";',
                    semantic,
                    (
                        "Localized names follow native GetName keys, not a formatted "
                        "Chinese result prefix"
                    ),
                )
            main = {
                row["effects"][0]["id"]: row for row in operations[primary]["results"]
            }
            weapon_ids = {"Artful", "BugKiller", "Vampiric", "Crusader", "Haymaker"}
            for native, result in main.items():
                self.assertEqual(
                    result["targetKinds"],
                    ["melee"] if native in weapon_ids else ["tools"],
                )
            self.assertEqual(main["Master"]["targetText"], "钓竿")
            self.assertEqual(main["AutoHook"]["targetText"], "钓竿")
            self.assertEqual(main["Preserving"]["targetText"], "钓竿")
            self.assertIn("FishingRodEnchantment", main["Master"]["sourceRefs"][-1])
            self.assertEqual(
                main["ReachingTool"]["targetText"], "铱锄头、铱喷壶、铱淘盘"
            )
            self.assertNotIn("钓竿", main["EfficientTool"]["targetText"])
            self.assertIn("钓竿", main["SwiftTool"]["targetText"])
            extra = {
                row["effects"][0]["id"]: row for row in operations[innate]["results"]
            }
            self.assertTrue(
                all(
                    row["targetKinds"] == ["melee"]
                    and row["targetText"] == "非镰刀近战武器"
                    for row in extra.values()
                )
            )
            self.assertEqual(extra["SlimeSlayer"]["name"], "史莱姆专杀")
            self.assertEqual(extra["SlimeGatherer"]["name"], "史莱姆刮泥")
            self.assertEqual(extra["Defense"]["name"], "防御")
            self.assertIn("伤害×133%", extra["SlimeSlayer"]["effectText"])
            self.assertIn("不包括大型史莱姆", extra["SlimeSlayer"]["effectText"])
            self.assertIn("√怪物最大生命值÷3", extra["SlimeGatherer"]["effectText"])
            self.assertIn(
                "主候选五选一",
                extra["SlimeSlayer"]["text"],
                "Generation conditions remain independent of the actual effect",
            )
            self.assertIn("每级增加1点", extra["Defense"]["effectText"])


if __name__ == "__main__":
    unittest.main()
