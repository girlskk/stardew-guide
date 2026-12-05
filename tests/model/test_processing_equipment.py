"""Native equipment facts, alternatives and unavailable/unknown boundaries."""

import copy
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_inputs import object_tags
from stardew_guide.data.mobile_devices import describe_machine_rule, method_descriptions
from stardew_guide.data.processing_equipment import catalogue_domains, prepare
from stardew_guide.data.public_assets import read_asset


def fixture():
    return dict(
        profile="modded",
        device_domains={"a": ["crops"], "b": ["fish"], "Mill": ["crops"]},
        objects={"388": {"DisplayName": "木材"}, "709": {"DisplayName": "硬木"}},
        big_craftables={
            "a": {"DisplayName": "同名设备", "Description": "第一台"},
            "b": {"DisplayName": "同名设备", "Description": "另一台"},
        },
        machines={"(BC)a": {}, "(BC)b": {}},
        buildings={
            "Mill": dict(
                Name="unused-native-localized-label",
                Description="unused",
                BuildCost=2500,
                BuildDays=2,
                BuildMaterials=[dict(ItemId="(O)388", Amount=150)],
                Builder="Robin",
                BuildCondition=None,
            )
        },
        crafting_recipes={
            "native.recipe.a": "388 20/Home/a 2/true/null/",
            "native.recipe.a.alternate": "(BC)b 1 709 2/Home/a/true/Farming 6/",
        },
        shops={
            "native.shop": {
                "Currency": 0,
                "Items": [
                    dict(
                        Id="native.offer",
                        ItemId="(BC)b",
                        IsRecipe=False,
                        Price=100,
                        AvailableStock=-1,
                        Condition="SEASON spring",
                        _equipmentPrice=100,
                    )
                ],
            }
        },
        asset_references={
            "Data/Buildings": "public-data:game/Data_Buildings.json",
            "Data/Machines": "public-data:content/Data_Machines.json",
            "Data/CraftingRecipes": "public-data:content/Data_CraftingRecipes.json",
            "Data/Shops": "public-data:content/Data_Shops.json",
            "Data/BigCraftables": "public-data:content/Data_BigCraftables.json",
        },
        strings={},
        acquisition={
            mid: dict(
                coverage="known",
                channels=[],
                summary="明确来源",
                detail="说明",
                sources=["native:source/" + mid],
                contentPack="V",
            )
            for mid in ("a", "b", "Mill")
        },
        content_owners={"(O)388": "V", "(O)709": "V", "(BC)a": "V", "(BC)b": "AM"},
        recipe_variants=[
            dict(
                id="native.rule:condition:" + str(susan) + ":" + str(balanced),
                recipeId="native.recipe.a",
                materials="388 "
                + str(
                    5 if susan and balanced else 10 if susan else 15 if balanced else 20
                ),
                condition=dict(
                    eventId="1000083",
                    contentPack="SVE",
                    susanCrafting=susan,
                    balancedCrafting=balanced,
                ),
                conditionLabel="独立制作事件",
                sourceRefs=["author:rule"],
            )
            for susan in (False, True)
            for balanced in (False, True)
        ],
    )


class EquipmentFacts(unittest.TestCase):
    def test_mobile_rule_does_not_localize_unrelated_objects(self):
        objects = {"input": {}, "output": {}, "unused": {}}
        visited = []

        def label(qid):
            visited.append(qid)
            if qid == "(O)unused":
                raise ValueError("unrelated missing localized key")
            return {"(O)input": "原料", "(O)output": "产物"}.get(qid)

        rule = dict(
            Triggers=[dict(RequiredItemId="(O)input", RequiredCount=1)],
            OutputItem=[dict(Id="native-output", ItemId="(O)output")],
        )
        steps, notes = describe_machine_rule(
            rule,
            item_label=label,
            objects=objects,
            tags={"(O)" + key: set() for key in objects},
            methods={},
            identity=["(BC)test", "base"],
        )
        self.assertEqual(
            [(step["input"], step["output"]) for step in steps], [("原料 ×1", "产物")]
        )
        self.assertEqual(notes, [])
        self.assertNotIn("(O)unused", visited)

    def test_mobile_native_processing_rules_describe_categories_and_delegates(self):
        root = Path(__file__).resolve().parents[2]
        assets = root / "data_sources/assets"
        objects = read_asset(assets, "Data/Objects", content=True)
        machines = read_asset(assets, "Data/Machines", content=True)
        craftables = read_asset(assets, "Data/BigCraftables", content=True)
        fish = read_asset(assets, "Data/Fish", content=True)
        tags = {
            "(O)" + key: object_tags(key, value, fish) for key, value in objects.items()
        }

        def label(qid):
            if not qid:
                return None
            if not qid.startswith("("):
                qid = "(O)" + qid
            pool = objects if qid.startswith("(O)") else craftables
            row = pool.get(qid.split(")", 1)[-1])
            return row.get("DisplayName") or row["Name"] if row else None

        methods = method_descriptions(root)
        facts = {}
        for native, machine in machines.items():
            for rule in machine.get("OutputRules") or []:
                steps, notes = describe_machine_rule(
                    rule,
                    item_label=label,
                    objects=objects,
                    tags=tags,
                    methods=methods,
                    identity=[native, rule["Id"]],
                )
                facts[native, rule["Id"]] = steps
                self.assertTrue(steps)
                self.assertTrue(all(step["input"] and step["output"] for step in steps))
                self.assertNotIn("依原料类别或设备触发条件", str((steps, notes)))
                self.assertNotIn("包含原料、品质或环境", str((steps, notes)))
                self.assertNotIn("具体条件待核实", str((steps, notes)))
                if (native, rule["Id"]) == (
                    "(BC)Cornucopia_YogurtJar",
                    "Cornucopia_FlavoredYogurt",
                ):
                    self.assertTrue(
                        all(
                            "该设备明确接受的原料" not in step["input"]
                            for step in steps
                        )
                    )
                    self.assertTrue(
                        any("当前资料没有符合额外条件的物品" in note for note in notes)
                    )
                    self.assertTrue(
                        all(label("(O)395") in step["input"] for step in steps)
                    )
                    self.assertTrue(
                        all(
                            label("(O)Cornucopia_Vanilla") in step["input"]
                            for step in steps
                        )
                    )
        self.assertIn("作物-水果", facts["(BC)12", "Default_Wine"][0]["input"])
        self.assertIn("作物-蔬菜", facts["(BC)12", "Default_Juice"][0]["input"])
        self.assertIn("生日人物最爱的礼物", facts["(BC)127", "Default"][0]["output"])
        self.assertIn("四种普通产物等概率", facts["(BC)127", "Default"][0]["notes"][0])
        self.assertIn("总售价最高", facts["(BC)265", "Default"][0]["output"])
        self.assertIn("铜锭 ×2", facts["(BC)265", "Default"][0]["notes"][0])
        for rule_id in ("Default_Trash", "Default_Driftwood"):
            self.assertTrue(
                any("×1–3" in step["output"] for step in facts["(BC)20", rule_id])
            )
        self.assertIn("（金星）", facts["(BC)24", "Default_LargeEgg"][0]["output"])
        self.assertIn("（金星）", facts["(BC)16", "Default_LargeMilk"][0]["output"])
        self.assertIn(
            "同投入品质） ×10", facts["(BC)24", "Default_OstrichEgg"][0]["output"]
        )
        for native, rule_id in (
            ("(BC)FishSmoker", "SmokedFish"),
            ("(BC)Cornucopia_DeluxeSmoker", "Cornucopia_SmokedFish"),
        ):
            self.assertIn("熏鱼（同投入品质）", facts[native, rule_id][0]["output"])
        garlic = facts["(BC)24", "Cornucopia_GarlicMayonnaise"]
        self.assertIn("（金星）", garlic[0]["output"])
        self.assertIn(label("(O)174"), garlic[0]["input"])
        self.assertIn(label("(O)176"), garlic[1]["input"])
        yogurt = facts["(BC)Cornucopia_YogurtJar", "Cornucopia_FlavoredYogurt"]
        for displayed, output, step in zip(
            ("铱星", "金星", "银星"), ("金星", "金星", "普通"), yogurt
        ):
            self.assertIn(
                label("(O)Cornucopia_PlainYogurt") + "（" + displayed + "） ×1",
                step["input"],
            )
            self.assertIn("（" + output + "）", step["output"])
        for rule_id, rates in (
            ("Default", [0.15, 0.50, 1]),
            ("EastScarp.BlackWoolLoom", [0.075, 0.25, 1]),
            ("Cornucopia_CottonCloth", [0.15, 0.50, 1]),
        ):
            normal, *bonuses = facts["(BC)17", rule_id]
            self.assertIn("普通", normal["input"])
            self.assertTrue(normal["output"].endswith(" ×1"))
            self.assertEqual(
                [step["quantityBonus"] for step in bonuses],
                [dict(chance=rate, multiplier=2, baseCount=1) for rate in rates],
            )
        self.assertEqual(
            [step["quantityBonus"] for step in facts["(BC)90", "Default"]],
            [
                dict(chance=0.1, multiplier=2, baseCount=amount)
                for amount in (3, 5, 10, 5)
            ],
        )

    def test_mobile_output_candidates_keep_their_own_fuels_quality_and_counts(self):
        prefix = "selph.ExtraMachineConfig."
        objects = {key: {} for key in ("input", "small", "large", "output")}
        names = {
            "(O)input": "原料",
            "(O)small": "小蛋",
            "(O)large": "大蛋",
            "(O)output": "成品",
        }
        tags = {"(O)" + key: set() for key in objects}
        tags["(O)small"].add("small_egg")
        tags["(O)large"].add("large_egg")
        rule = dict(
            Triggers=[dict(RequiredItemId="(O)input", RequiredCount=1)],
            OutputItem=[
                dict(
                    Id="large",
                    ItemId="(O)output",
                    Quality=2,
                    MinStack=1,
                    MaxStack=3,
                    CustomData={
                        prefix + "RequirementTags.1": "large_egg, quality_gold",
                        prefix + "RequirementCount.1": "2",
                    },
                ),
                dict(
                    Id="small",
                    ItemId="(O)output",
                    CustomData={prefix + "RequirementTags.1": "small_egg"},
                ),
            ],
            UseFirstValidOutput=True,
        )
        steps, notes = describe_machine_rule(
            rule,
            item_label=names.get,
            objects=objects,
            tags=tags,
            methods={},
            identity=["(BC)test", "base"],
        )
        self.assertEqual(
            [(step["input"], step["output"]) for step in steps],
            [
                ("原料 ×1 ＋ 大蛋（金星） ×2", "成品（金星） ×1–3"),
                ("原料 ×1 ＋ 小蛋 ×1", "成品（普通） ×1"),
            ],
        )
        self.assertEqual(notes, ["按顺序产出首个符合条件的物品"])

    def test_native_production_catalogue_is_not_limited_to_sale_routes(self):
        native_ids = (
            "10",
            "25",
            "MushroomLog",
            "101",
            "254",
            "156",
            "158",
            "154",
            "DeluxeWormBin",
            "13",
        )
        values = dict(
            profile="vanilla",
            machines={"(BC)" + mid: {} for mid in native_ids},
            big_craftables={mid: {} for mid in native_ids},
            route_domains={"Mill": ["crops"], "12": ["fish", "crops"]},
        )
        before = copy.deepcopy(values)
        result = catalogue_domains(**values)
        self.assertEqual(values, before)
        self.assertEqual(set(result), set(native_ids) | {"Mill", "12"})
        self.assertEqual(result["12"], ["crops", "fish"])
        for mid in ("10", "25", "MushroomLog"):
            self.assertEqual(result[mid], ["crops"])
        for mid in ("101", "254", "156", "158"):
            self.assertEqual(result[mid], ["animals"])
        for mid in ("154", "DeluxeWormBin"):
            self.assertEqual(result[mid], ["fish"])
        self.assertEqual(result["13"], ["resources"])

    def test_only_known_nonentity_mod_patch_is_excluded(self):
        orphan = "FlashShifter.StardewValleyExpandedCP_Butter_Churner"
        values = dict(
            profile="modded",
            machines={"(BC)" + orphan: {}, "(BC)13": {}},
            big_craftables={"13": {}},
            route_domains={},
        )
        self.assertEqual(catalogue_domains(**values), {"13": ["resources"]})
        with self.assertRaisesRegex(ValueError, "no effective entity"):
            catalogue_domains(**{**values, "profile": "vanilla"})
        with self.assertRaisesRegex(ValueError, "no effective entity"):
            catalogue_domains(**{**values, "machines": {"(BC)unknown-native-id": {}}})
        with self.assertRaisesRegex(ValueError, "duplicate"):
            catalogue_domains(**{**values, "machines": {"13": {}, "(BC)13": {}}})

    def test_ids_multiple_recipes_outputs_and_conditional_materials(self):
        values = fixture()
        original = copy.deepcopy(values)
        output = prepare(**values)
        self.assertEqual(values, original)
        devices = {row["id"]: row for row in output["devices"]}
        self.assertEqual(set(devices), {"a", "b", "Mill"})
        self.assertEqual(devices["a"]["name"], devices["b"]["name"])
        first, second = devices["a"]["recipes"]
        self.assertEqual(first["id"], "native.recipe.a")
        self.assertEqual(first["output"], {"itemId": "(BC)a", "count": 2})
        self.assertEqual(first["materials"][0]["itemId"], "(O)388")
        self.assertEqual(first["unlock"]["kind"], "unknown")
        self.assertEqual(second["materials"][0]["itemId"], "(BC)b")
        self.assertEqual(second["contentPacks"], ["AM"])
        self.assertEqual(second["unlock"]["skillId"], "Farming")
        self.assertEqual(second["unlock"]["level"], 6)
        variant = next(
            row
            for row in devices["a"]["recipeVariants"]
            if row["condition"]["susanCrafting"]
            and not row["condition"]["balancedCrafting"]
        )
        self.assertFalse(variant["snapshot"])
        self.assertEqual(variant["condition"]["eventId"], "1000083")
        self.assertEqual(variant["materials"][0]["count"], 10)
        self.assertEqual(first["materials"][0]["count"], 20)

    def test_source_references_use_the_explicit_native_index_projection(self):
        values = fixture()
        values["asset_references"]["Data/CraftingRecipes"] = (
            "public-data:game/SharedRecipes.json"
        )
        before = copy.deepcopy(values)
        devices = {row["id"]: row for row in prepare(**values)["devices"]}
        self.assertEqual(
            devices["a"]["recipes"][0]["sourceRefs"],
            ["public-data:game/SharedRecipes.json#native.recipe.a"],
        )
        self.assertEqual(
            devices["Mill"]["sourceRefs"], ["public-data:game/Data_Buildings.json#Mill"]
        )
        self.assertEqual(values, before)
        del values["asset_references"]["Data/CraftingRecipes"]
        with self.assertRaisesRegex(
            ValueError, "Missing equipment native asset reference: Data/CraftingRecipes"
        ):
            prepare(**values)

    def test_building_and_purchase_only_are_distinct(self):
        devices = {row["id"]: row for row in prepare(**fixture())["devices"]}
        self.assertEqual(devices["b"]["craftingStatus"], "not-craftable")
        self.assertEqual(devices["b"]["recipes"], [])
        self.assertEqual(devices["b"]["offers"][0]["shopId"], "native.shop")
        self.assertEqual(
            devices["b"]["offers"][0]["cost"],
            dict(currencyId=0, amount=100, itemId=None, itemLabel=None),
        )
        mill = devices["Mill"]
        self.assertEqual(mill["craftingStatus"], "construction")
        self.assertEqual(mill["construction"]["priceG"], 2500)
        self.assertEqual(mill["construction"]["days"], 2)
        self.assertEqual(mill["construction"]["materials"][0]["count"], 150)

    def test_resource_use_and_building_fixture_are_explicit(self):
        values = fixture()
        values["device_domains"]["b"] = ["resources"]
        values["device_domains"]["101"] = ["animals"]
        values["big_craftables"]["101"] = {"Name": "Incubator", "DisplayName": "孵化器"}
        values["machines"]["(BC)101"] = {
            "ReadyTimeModifierMode": 0,
            "ReadyTimeModifiers": [
                dict(
                    Id="Coopmaster",
                    Condition="PLAYER_HAS_PROFESSION Target 2",
                    Modification=2,
                    Amount=0.5,
                    RandomAmount=None,
                )
            ],
        }
        values["acquisition"]["101"] = dict(
            coverage="known",
            channels=[],
            summary="大鸡舍／豪华鸡舍自带",
            detail="建筑附带设施",
            sources=["native:building/Big Coop"],
            contentPack="V",
        )
        devices = {row["id"]: row for row in prepare(**values)["devices"]}
        self.assertEqual(devices["b"]["domains"], ["resources"])
        self.assertEqual(devices["101"]["craftingStatus"], "not-craftable")
        self.assertEqual(devices["101"]["recipes"], [])
        self.assertEqual(devices["101"]["offers"], [])

    def test_equipment_detail_does_not_present_recipe_base_minutes_or_days(self):
        values = fixture()
        values["machines"]["(BC)a"]["OutputRules"] = [
            dict(
                Id="native.rule",
                MinutesUntilReady=5000,
                DaysUntilReady=7,
                Triggers=[],
                OutputItem=[],
            )
        ]
        output = prepare(**values)
        facts = next(row for row in output["devices"] if row["id"] == "a")["operation"][
            "facts"
        ]
        self.assertFalse(
            any(
                row["id"] == "duration" or row["label"] == "基础加工时间"
                for row in facts
            )
        )

    def test_native_time_mechanism_fields_and_unknown_changes_are_explicit(self):
        for mid in ("101", "254", "156", "Cornucopia_DryingRack"):
            with self.subTest(mid=mid):
                values = fixture()
                values["device_domains"][mid] = [
                    "animals" if mid != "Cornucopia_DryingRack" else "crops"
                ]
                values["big_craftables"][mid] = dict(Name=mid)
                values["content_owners"]["(BC)" + mid] = "V"
                values["acquisition"][mid] = copy.deepcopy(values["acquisition"]["a"])
                rack = mid == "Cornucopia_DryingRack"
                native = dict(
                    ReadyTimeModifierMode="Stack",
                    ReadyTimeModifiers=[
                        dict(
                            Id="Indoors" if rack else "Coopmaster",
                            Condition="LOCATION_IS_INDOORS Here"
                            if rack
                            else "PLAYER_HAS_PROFESSION Target 2",
                            Modification="Multiply",
                            Amount=2.0 if rack else 0.5,
                            RandomAmount=None,
                        )
                    ],
                )
                values["machines"]["(BC)" + mid] = native
                before = copy.deepcopy(values)
                device = next(
                    row for row in prepare(**values)["devices"] if row["id"] == mid
                )
                (fact,) = [
                    row
                    for row in device["operation"]["facts"]
                    if row["id"] == "time-mechanism"
                ]
                self.assertEqual(fact["label"], "时间机制")
                self.assertIn("室内" if rack else "鸡舍大师", fact["value"])
                self.assertIn(
                    str(native["ReadyTimeModifiers"][0]["Amount"]), fact["value"]
                )
                self.assertTrue(
                    any(
                        "ReadyTimeModifiers/0" in ref
                        for ref in device["operation"]["sourceRefs"]
                    )
                )
                self.assertEqual(values, before)
                for field, changed in [
                    ("Condition", "UNKNOWN_NATIVE Target"),
                    ("Amount", 0.75),
                    ("RandomAmount", [0.5]),
                    ("Modification", "Add"),
                    ("Id", "new-modifier"),
                ]:
                    altered = copy.deepcopy(values)
                    altered["machines"]["(BC)" + mid]["ReadyTimeModifiers"][0][
                        field
                    ] = changed
                    with (
                        self.subTest(field=field),
                        self.assertRaisesRegex(ValueError, "time modifier"),
                    ):
                        prepare(**altered)
                for changed in ("Largest", False):
                    altered = copy.deepcopy(values)
                    altered["machines"]["(BC)" + mid]["ReadyTimeModifierMode"] = changed
                    with self.assertRaisesRegex(ValueError, "time modifier"):
                        prepare(**altered)
        values = fixture()
        values["machines"]["(BC)a"] = copy.deepcopy(native)
        with self.assertRaisesRegex(ValueError, "time modifier"):
            prepare(**values)

    def test_unknown_price_is_not_native_offer_price(self):
        value = fixture()
        del value["shops"]["native.shop"]["Items"][0]["_equipmentPrice"]
        offer = next(row for row in prepare(**value)["devices"] if row["id"] == "b")[
            "offers"
        ][0]
        self.assertIsNone(offer["cost"]["amount"])
        self.assertEqual(offer["nativePrice"], 100)

    def test_native_unique_unqualified_machine_offer_and_coin_currency(self):
        value = fixture()
        value["shops"]["native.shop"]["Currency"] = 2
        value["shops"]["native.shop"]["Items"][0]["ItemId"] = "b"
        offer = next(row for row in prepare(**value)["devices"] if row["id"] == "b")[
            "offers"
        ][0]
        self.assertEqual(offer["itemId"], "(BC)b")
        self.assertEqual(offer["cost"]["currencyId"], 2)
        value["objects"]["b"] = dict(DisplayName="同ID普通物品")
        self.assertEqual(
            next(row for row in prepare(**value)["devices"] if row["id"] == "b")[
                "offers"
            ],
            [],
        )
        value["shops"]["native.shop"]["Items"][0]["ItemId"] = "(O)b"
        self.assertEqual(
            next(row for row in prepare(**value)["devices"] if row["id"] == "b")[
                "offers"
            ],
            [],
        )

    def test_qi_gem_trade_keeps_recipe_and_cost_identity(self):
        value = fixture()
        value["objects"]["858"] = dict(DisplayName="齐钻")
        value["content_owners"]["(O)858"] = "V"
        shop = value["shops"].pop("native.shop")
        shop["Currency"] = 4
        shop["Items"][0].update(
            IsRecipe=True,
            Price=-1,
            TradeItemId="(O)858",
            TradeItemAmount=20,
            _equipmentPrice=None,
        )
        value["shops"]["QiGemShop"] = shop
        offer = next(row for row in prepare(**value)["devices"] if row["id"] == "b")[
            "offers"
        ][0]
        self.assertTrue(offer["recipe"])
        self.assertEqual(offer["shopLabel"], "齐先生的核桃房商店")
        self.assertEqual(
            offer["cost"],
            dict(currencyId=4, amount=20, itemId="(O)858", itemLabel="齐钻"),
        )

    def test_acquisition_coverage_is_independent_of_crafting_and_is_required(self):
        value = fixture()
        value["acquisition"]["b"].update(
            coverage="partial", channels=[dict(id="native:claim", kind="interaction")]
        )
        output = prepare(**value)
        self.assertEqual(set(output), {"profile", "devices"})
        row = next(row for row in output["devices"] if row["id"] == "b")
        self.assertEqual(row["craftingStatus"], "not-craftable")
        self.assertEqual(row["acquisition"]["coverage"], "partial")
        self.assertEqual(row["acquisition"]["channels"][0]["id"], "native:claim")
        self.assertNotIn("recipeStatus", row)
        del value["acquisition"]["b"]["coverage"]
        with self.assertRaisesRegex(ValueError, "typed equipment acquisition"):
            prepare(**value)

    def test_orphan_and_unresolved_native_material_rejected(self):
        for mutate in (
            lambda row: row["big_craftables"].pop("a"),
            lambda row: row["objects"].pop("388"),
            lambda row: row["content_owners"].pop("(O)388"),
            lambda row: row["crafting_recipes"].update(
                {"native.recipe.a": "388 0/Home/a/true/null/"}
            ),
            lambda row: row["crafting_recipes"].update(
                {"native.recipe.a": "388/Home/a/true/null/"}
            ),
            lambda row: row["crafting_recipes"].update(
                {"native.recipe.a": "388 1/Home/a 0/true/null/"}
            ),
        ):
            value = fixture()
            mutate(value)
            with self.assertRaises(ValueError):
                prepare(**value)

    def test_only_explicit_complete_susan_conditions_are_accepted(self):
        value = fixture()
        device = next(row for row in prepare(**value)["devices"] if row["id"] == "a")
        self.assertEqual(
            [
                entry["condition"]["balancedCrafting"]
                for entry in device["recipeVariants"]
            ],
            [False, True, False, True],
        )
        for mutate in (
            lambda row: row["recipe_variants"].pop(),
            lambda row: row["recipe_variants"].append(
                copy.deepcopy(row["recipe_variants"][0])
            ),
            lambda row: row["recipe_variants"][0]["condition"].update(
                configurationApplicable=True
            ),
            lambda row: row["recipe_variants"][0]["condition"].update(
                capturedBalancedCrafting=False
            ),
            lambda row: row["recipe_variants"][0]["condition"].update(
                balancedCrafting=0
            ),
            lambda row: row["recipe_variants"][0]["condition"].update(contentPack="V"),
            lambda row: row["recipe_variants"][0]["condition"].pop("susanCrafting"),
            lambda row: row["recipe_variants"][0]["condition"].update(eventId=None),
        ):
            bad = fixture()
            mutate(bad)
            with self.assertRaises(ValueError):
                prepare(**bad)


class NativeEquipmentEvidence(unittest.TestCase):
    def test_acquisition_can_omit_materials_without_losing_learning_conditions(self):
        script = r"""
import json, sys

sys.path.insert(0, "pipeline/src")
from stardew_guide.data.guide_context import asset, PROFILE
from stardew_guide.data.device_acquisition import build

data = dict(
    profile=PROFILE,
    objects={
        key: dict(name=value.get("Name") or key)
        for key, value in asset("Data/Objects").items()
    },
    machines={},
)
ids = ["12", "13", "163", "Dehydrator", "Mill"]
if PROFILE == "modded":
    ids += ["Cornucopia_Alembic", "DN.SnS_oldfashionedfermenter"]
full = build(data, machine_ids=ids)
compact = build(data, machine_ids=ids, include_materials=False)
for identity in ids:
    a, b = full[identity], compact[identity]
    assert a["summary"] == b["summary"] and a["sources"] == b["sources"]
    assert b["coverage"] == a["coverage"]
    assert (
        "制作材料：" not in b["detail"]
        and "替代材料：" not in b["detail"]
        and "建造花费：" not in b["detail"]
    )
    if identity != "Mill":
        assert b["detail"] and len(b["detail"]) < len(a["detail"])
    assert all("制作材料：" not in row["conditionText"] for row in b["channels"])
assert "克林特" in compact["13"]["detail"] and "06:00" in compact["13"]["detail"]
assert "第3级" in compact["163"]["detail"]
print(json.dumps(dict(count=len(ids), profile=PROFILE)))
"""
        root = Path(__file__).resolve().parents[2]
        for profile in ("vanilla", "modded"):
            with self.subTest(profile=profile):
                run = subprocess.run(
                    [sys.executable, "-B", "-c", script],
                    cwd=root,
                    env=dict(os.environ, STARDEW_GUIDE_PROFILE=profile),
                    capture_output=True,
                    text=True,
                    check=True,
                )
                self.assertGreaterEqual(json.loads(run.stdout)["count"], 5)

    def test_current_native_rewards_fixtures_and_currency_in_both_environments(self):
        script = r"""
import json, sys

sys.path.insert(0, "pipeline/src")
from stardew_guide.data.guide_context import asset, PROFILE
from stardew_guide.data.processing_equipment import build

objects = asset("Data/Objects")
data = {
    "profile": PROFILE,
    "objects": {
        key: {"name": value.get("Name") or key} for key, value in objects.items()
    },
    "machines": {},
    "routes": {},
}
ids = [
    "117",
    "128",
    "246",
    "127",
    "160",
    "280",
    "264",
    "265",
    "101",
    "12",
    "15",
    "163",
    "10",
    "13",
    "16",
    "24",
    "25",
    "17",
    "19",
    "20",
    "154",
    "114",
    "105",
    "9",
    "156",
    "158",
    "21",
    "182",
]
if PROFILE == "modded":
    ids.append("FlashShifter.StardewValleyExpandedCP_Statue_Of_Treasure")
print(
    json.dumps(
        build(data, device_domains={identity: ["resources"] for identity in ids})
    )
)
"""
        root = Path(__file__).resolve().parents[2]
        for profile in ("vanilla", "modded"):
            with self.subTest(profile=profile):
                env = dict(os.environ, STARDEW_GUIDE_PROFILE=profile)
                run = subprocess.run(
                    [sys.executable, "-B", "-c", script],
                    cwd=root,
                    env=env,
                    capture_output=True,
                    text=True,
                    check=True,
                )
                model = json.loads(run.stdout)
                self.assertEqual(set(model), {"profile", "devices"})
                rows = {row["id"]: row for row in model["devices"]}
                for identity in ("117", "128", "246", "127", "160", "280"):
                    row = rows[identity]
                    self.assertEqual(row["craftingStatus"], "not-craftable")
                    self.assertEqual(row["acquisition"]["coverage"], "known")
                    self.assertTrue(row["acquisition"]["channels"])
                    self.assertTrue(
                        all(
                            channel["sourceRefs"]
                            for channel in row["acquisition"]["channels"]
                        )
                    )

                def channels(identity, kind):
                    return [
                        row
                        for row in rows[identity]["acquisition"]["channels"]
                        if row["kind"] == kind
                    ]

                self.assertFalse(channels("128", "location-fixture")[0]["movable"])
                self.assertEqual(
                    channels("128", "location-fixture")[0]["locationId"], "FarmCave"
                )
                self.assertEqual(
                    channels("127", "purchase")[0]["cost"]["amount"], 1000000
                )
                self.assertEqual(
                    channels("127", "purchase")[0]["cost"]["currencyId"], 0
                )
                self.assertIn(
                    "!doesItemExistAnywhere:(BC)160",
                    channels("160", "interaction")[0]["conditions"],
                )
                self.assertEqual(channels("160", "replacement"), [])
                self.assertEqual(
                    channels("280", "interaction")[0]["conditions"],
                    [
                        "host-mail-received:Farm_Eternal",
                        "host-mail-not-received:GotPerfectionStatue",
                    ],
                )
                self.assertIn(
                    "联机共享全农场一次领取",
                    channels("280", "interaction")[0]["conditionText"],
                )
                for identity, flag in (
                    ("117", "502261"),
                    ("246", "georgeGifts"),
                    ("280", "GotPerfectionStatue"),
                ):
                    replacement = channels(identity, "replacement")[0]
                    self.assertIn(flag, replacement["conditions"])
                    self.assertIn(
                        "eligibleCount>itemsInSave", replacement["conditions"]
                    )
                    self.assertEqual(replacement["cost"]["amount"], 10000)
                for identity, recipe in (("264", True), ("265", False)):
                    offer = rows[identity]["offers"][0]
                    self.assertEqual(offer["recipe"], recipe)
                    self.assertEqual(offer["shopId"], "QiGemShop")
                    self.assertEqual(offer["cost"]["amount"], 20)
                    self.assertEqual(offer["cost"]["currencyId"], 4)
                    self.assertEqual(offer["cost"]["itemId"], "(O)858")
                    self.assertEqual(rows[identity]["acquisition"]["coverage"], "known")
                self.assertEqual(
                    rows["264"]["recipes"][0]["unlock"]["kind"], "purchase"
                )
                self.assertEqual(
                    len(channels("117", "quest-mail")), int(profile == "modded")
                )
                base = {
                    "15": [("388", 50), ("390", 40), ("382", 8)],
                    "12": [("388", 30), ("334", 1), ("335", 1), ("725", 1)],
                    "163": [("388", 20), ("709", 1)],
                }
                susan = {
                    "15": [
                        [("388", 25), ("390", 20), ("382", 4)],
                        [("390", 15), ("388", 20), ("709", 3), ("725", 1)],
                    ],
                    "12": [
                        [("388", 20), ("335", 1), ("725", 1)],
                        [("388", 30), ("334", 1), ("335", 1), ("725", 1)],
                    ],
                    "163": [[("388", 20)], [("388", 20), ("725", 1)]],
                }

                def material_pairs(record):
                    return [
                        (entry["itemId"][3:], entry["count"])
                        for entry in record["materials"]
                    ]

                for identity in ("12", "15", "163"):
                    self.assertEqual(
                        material_pairs(rows[identity]["recipes"][0]), base[identity]
                    )
                    variants = rows[identity]["recipeVariants"]
                    self.assertEqual(len(variants), 4 if profile == "modded" else 0)
                    for variant in variants:
                        condition = variant["condition"]
                        self.assertEqual(
                            set(condition),
                            {
                                "eventId",
                                "contentPack",
                                "susanCrafting",
                                "balancedCrafting",
                            },
                        )
                        self.assertEqual(condition["eventId"], "1000083")
                        self.assertEqual(condition["contentPack"], "SVE")
                        if condition["susanCrafting"]:
                            expected = susan[identity][
                                int(condition["balancedCrafting"])
                            ]
                        elif condition["balancedCrafting"]:
                            expected = {
                                "12": [("388", 65), ("334", 2), ("335", 2), ("725", 2)],
                                "15": [
                                    ("388", 10),
                                    ("390", 10),
                                    ("709", 10),
                                    ("725", 1),
                                ],
                                "163": [("388", 50), ("725", 1)],
                            }[identity]
                        else:
                            expected = base[identity]
                        self.assertEqual(material_pairs(variant), expected)
                affected = {
                    "10",
                    "12",
                    "163",
                    "13",
                    "16",
                    "24",
                    "25",
                    "17",
                    "19",
                    "20",
                    "154",
                    "15",
                    "114",
                    "105",
                    "9",
                    "156",
                    "158",
                    "21",
                    "182",
                }
                changed = {
                    identity for identity, row in rows.items() if row["recipeVariants"]
                }
                self.assertEqual(changed, affected if profile == "modded" else set())
                if profile == "modded":
                    from stardew_guide.data.source_json import read_source_json

                    native_fields = read_source_json(
                        root
                        / (
                            "data_sources/assets/mods/Stardew Valley Expanded/[CP] Stardew "
                            "Valley Expanded/code/Other/Craftables.json"
                        )
                    )["Changes"][0]["Fields"]
                    for identity in affected - {"12", "15", "163"}:
                        variants = rows[identity]["recipeVariants"]
                        self.assertEqual(len(variants), 2)
                        for variant in variants:
                            self.assertIsNone(variant["condition"]["eventId"])
                            self.assertFalse(variant["condition"]["susanCrafting"])
                            if variant["condition"]["balancedCrafting"]:
                                tokens = native_fields[variant["recipeId"]]["0"].split()
                                self.assertEqual(
                                    material_pairs(variant),
                                    [
                                        (tokens[index], int(tokens[index + 1]))
                                        for index in range(0, len(tokens), 2)
                                    ],
                                )
                            else:
                                self.assertEqual(
                                    material_pairs(variant),
                                    material_pairs(rows[identity]["recipes"][0]),
                                )
                    self.assertEqual(
                        sum(len(row["recipeVariants"]) for row in rows.values()), 44
                    )
                if profile == "modded":
                    row = rows[
                        "FlashShifter.StardewValleyExpandedCP_Statue_Of_Treasure"
                    ]
                    self.assertEqual(row["offers"][0]["shopId"], "Casino")
                    self.assertEqual(row["offers"][0]["shopLabel"], "赌场")
                    self.assertEqual(row["offers"][0]["cost"]["currencyId"], 2)
                    self.assertEqual(row["offers"][0]["cost"]["amount"], 12000)
                    self.assertEqual(row["acquisition"]["coverage"], "known")


if __name__ == "__main__":
    unittest.main()
