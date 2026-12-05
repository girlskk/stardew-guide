"""Independent native recipe expectations for the shared finite traversal."""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from stardew_guide.data import fish_processing
from stardew_guide.data.fish_processing import (
    _recipe_key,
    flavored_output,
    machine_time_conditions,
)
from stardew_guide.domain.shared.flavored_prices import base_price
from stardew_guide.domain.shared.machine_routes import evaluate_inputs

WORK = Path(__file__).resolve().parents[2]


def objects():
    return {
        "128": {"Name": "Pufferfish", "Price": 200, "Category": -4},
        "698": {"Name": "Sturgeon", "Price": 200, "Category": -4},
        "812": {"Name": "Roe", "Price": 30, "Category": -23},
        "447": {"Name": "Aged Roe", "Price": 100, "Category": -26},
        "445": {"Name": "Caviar", "Price": 500, "Category": -26},
        "SmokedFish": {"Name": "Smoked", "Price": 25, "Category": -26},
        "SpecificBait": {"Name": "Bait", "Price": 5, "Category": -21},
        "382": {"Name": "Coal", "Price": 15, "Category": -15},
    }


def rule(identity, output, **values):
    return dict(
        Id=identity,
        Triggers=[dict(RequiredTags=["category_fish"], RequiredCount=1)],
        OutputItem=[dict(ItemId=output)],
        MinutesUntilReady=50,
        **values,
    )


class AtlasRecipeRules(unittest.TestCase):
    def test_native_flavored_name_templates_and_id_overrides(self):
        strings = {
            "SmokedFish_Flavored_Name": "烟熏{0}",
            "SmokedFish_Flavored_(O)128_Name": "特别烟熏{0}",
            "Roe_Flavored_Name": "{0}鱼籽",
            "AgedRoe_Flavored_Name": "腌制的{0}鱼籽",
            "DriedFruit_Flavored_Name": "{0}干",
        }
        definition = fish_processing.flavor_name_definition("SmokedFish", strings)
        self.assertEqual(
            definition,
            dict(
                sourceKey="SmokedFish_Flavored_Name",
                template="烟熏{0}",
                overrides={"128": "特别烟熏{0}"},
                trimFishSuffix=False,
            ),
        )
        self.assertTrue(
            fish_processing.flavor_name_definition("812", strings)["trimFishSuffix"]
        )
        self.assertTrue(
            fish_processing.flavor_name_definition("447", strings)["trimFishSuffix"]
        )
        self.assertEqual(
            fish_processing.flavor_name_definition("DriedMushrooms", strings)[
                "sourceKey"
            ],
            "DriedFruit_Flavored_Name",
        )
        self.assertIsNone(fish_processing.flavor_name_definition("445", strings))
        with self.assertRaisesRegex(ValueError, "Missing native flavored"):
            fish_processing.flavor_name_definition("SpecificBait", strings)

    def test_smoke_copyprice_and_native_quality(self):
        machines = {
            "FishSmoker": {
                "AdditionalConsumedItems": [dict(ItemId="(O)382", RequiredCount=1)],
                "OutputRules": [
                    rule(
                        "SmokedFish",
                        "FLAVORED_ITEM SmokedFish DROP_IN_ID DROP_IN_QUALITY",
                    )
                ],
            },
            "deluxe": {
                "OutputRules": [
                    rule(
                        "smoke",
                        "FLAVORED_ITEM SmokedFish DROP_IN_ID DROP_IN_QUALITY",
                        **{},
                    )
                ]
            },
        }
        machines["deluxe"]["OutputRules"][0]["OutputItem"][0].update(
            CopyPrice=True, PriceModifiers=[dict(Modification=2, Amount=2)]
        )
        inputs = [
            dict(
                id="fish:128:" + str(q), item="128", price=200, quality=q, preserve=None
            )
            for q in [0, 1, 2, 4]
        ]
        result = evaluate_inputs(
            objects(), machines, inputs, resolve_flavored=flavored_output
        )
        for q in [0, 1, 2, 4]:
            rows = result["fish:128:" + str(q)]
            self.assertEqual([row["price"] for row in rows], [400, 400])
            self.assertEqual([row["quality"] for row in rows], [q, q])
            self.assertEqual(rows[0]["fuels"], [["382", 1]])
            self.assertEqual(rows[0]["preserve"], "128")
            self.assertEqual(rows[0]["work"], 50 / 1600)

    def test_bait_native_base_and_random_range(self):
        bait = rule("bait", "FLAVORED_ITEM Bait DROP_IN_ID")
        bait.update(MinutesUntilReady=10)
        bait["OutputItem"][0].update(MinStack=5, MaxStack=10)
        rows = evaluate_inputs(
            objects(),
            {"BaitMaker": {"OutputRules": [bait]}},
            [dict(id="fish:128:4", item="128", price=200, quality=4, preserve=None)],
            resolve_flavored=flavored_output,
        )["fish:128:4"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(
            [rows[0][key] for key in ["output", "price", "quality", "amount"]],
            ["SpecificBait", 20, 0, 7.5],
        )
        self.assertEqual(
            [rows[0]["steps"][0][key] for key in ["countMin", "countMax", "count"]],
            [5, 10, 7.5],
        )
        self.assertEqual(base_price("Bait", 9), 1)
        self.assertEqual(base_price("Bait", 155), 15)

    def test_roe_preserve_first_match_and_native_output(self):
        sturgeon = dict(
            Id="Default_SturgeonRoe",
            Triggers=[
                dict(RequiredItemId="(O)812", RequiredTags=["preserve_sheet_index_698"])
            ],
            OutputItem=[dict(ItemId="(O)445")],
            MinutesUntilReady=6000,
        )
        ordinary = dict(
            Id="Default_Roe",
            Triggers=[dict(RequiredItemId="(O)812")],
            OutputItem=[
                dict(ItemId="FLAVORED_ITEM AgedRoe DROP_IN_ID DROP_IN_PRESERVE")
            ],
            MinutesUntilReady=4000,
        )
        values = evaluate_inputs(
            objects(),
            {"15": {"OutputRules": [sturgeon, ordinary]}},
            [
                dict(id="roe:128", item="812", price=130, quality=0, preserve="128"),
                dict(id="roe:698", item="812", price=130, quality=0, preserve="698"),
            ],
            resolve_flavored=flavored_output,
        )
        self.assertEqual(
            [(r["output"], r["price"]) for r in values["roe:128"]], [("447", 260)]
        )
        self.assertEqual(
            [(r["output"], r["price"]) for r in values["roe:698"]], [("445", 500)]
        )
        self.assertEqual(
            values["roe:698"][0]["steps"][0]["rule"], "Default_SturgeonRoe"
        )

    def test_explicit_machine_time_conditions_reject_unhandled_rules(self):
        ordinary = machine_time_conditions(
            "FishSmoker",
            dict(
                ReadyTimeModifiers=None,
                PreventTimePass=None,
                OnlyCompleteOvernight=False,
                ClearContentsOvernightCondition=None,
            ),
        )
        self.assertEqual(ordinary["basis"], "unconditional")
        self.assertEqual(ordinary["indoorMultiplier"], 1)
        rack = dict(
            ReadyTimeModifiers=[
                dict(
                    Id="Indoors",
                    Condition="LOCATION_IS_INDOORS Here",
                    Modification="Multiply",
                    Amount=2,
                    RandomAmount=None,
                )
            ],
            ReadyTimeModifierMode="Stack",
            PreventTimePass=["Rain"],
        )
        timing = machine_time_conditions("Cornucopia_DryingRack", rack)
        self.assertEqual(
            (timing["basis"], timing["indoorMultiplier"], timing["pausedDuring"]),
            ("outdoors-dry", 2, ["rain"]),
        )
        self.assertEqual(len(timing["sourceRefs"]), 2)
        for change in [
            dict(OnlyCompleteOvernight=True),
            dict(PreventTimePass=["Snow"]),
            dict(
                ReadyTimeModifiers=[
                    dict(Condition="UNRECOGNIZED", Modification="Multiply", Amount=2)
                ]
            ),
        ]:
            with self.assertRaisesRegex(ValueError, "Unsupported reachable"):
                machine_time_conditions("future", dict(rack, **change))

    def test_distinct_native_fuel_variants_have_distinct_stable_identity(self):
        steps = [
            dict(machineId="yogurt", ruleId="flavor", outputId="yogurt-item", quality=0)
        ]
        first = _recipe_key(
            '["pond-product","91"]', steps, [dict(item="176", quantity=1, quality=0)]
        )
        second = _recipe_key(
            '["pond-product","91"]', steps, [dict(item="174", quantity=1, quality=0)]
        )
        iridium = _recipe_key(
            '["pond-product","91"]', steps, [dict(item="176", quantity=1, quality=4)]
        )
        self.assertEqual(len({first, second, iridium}), 3)
        self.assertIsInstance(first, tuple)
        self.assertEqual(
            first,
            _recipe_key(
                '["pond-product","91"]',
                [dict(steps[0], label="翻译变化")],
                [dict(item="176", quantity=1, quality=0)],
            ),
        )

    def test_entities_own_metadata_and_routes_keep_only_native_facts(self):
        machine = {
            "AdditionalConsumedItems": [dict(ItemId="(O)382", RequiredCount=1)],
            "OutputRules": [
                rule(
                    "SmokedFish", "FLAVORED_ITEM SmokedFish DROP_IN_ID DROP_IN_QUALITY"
                )
            ],
        }
        assets = {
            "Data/Objects": objects(),
            "Data/Machines": {"(BC)FishSmoker": machine},
            "Data/BigCraftables": {"FishSmoker": {}},
            "Strings/Objects.zh-CN": {"SmokedFish_Flavored_Name": "烟熏{0}"},
            "Data/FishPondData": [],
        }
        fish_processing._build.cache_clear()
        try:
            with (
                patch.object(
                    fish_processing,
                    "asset",
                    side_effect=lambda key, default=None: assets.get(key, default),
                ),
                patch.object(
                    fish_processing,
                    "cooking_sources",
                    return_value={
                        "assets": {"Data/Objects": objects()},
                        "localizer": None,
                    },
                ),
                patch.object(fish_processing, "generic_factory_names", return_value={}),
                patch.object(fish_processing, "item_pack", return_value="V"),
                patch.object(fish_processing, "machine_pack", return_value="V"),
                patch.object(fish_processing, "route_packs", return_value=[]),
                patch.object(fish_processing, "price_events", return_value={}),
                patch.object(
                    fish_processing.pond_rules,
                    "evaluate",
                    return_value={"canPond": False},
                ),
            ):
                data = fish_processing.build()
        finally:
            fish_processing._build.cache_clear()
        self.assertNotIn("schemaVersion", data)
        self.assertEqual(
            data["objects"]["SmokedFish"]["flavorName"]["template"], "烟熏{0}"
        )
        self.assertIsNone(data["objects"]["128"]["flavorName"])
        self.assertNotIn("machinePacks", data)
        self.assertEqual(set(data["machines"]), set(data["equipmentIds"]))
        self.assertEqual(
            data["machines"]["FishSmoker"],
            dict(
                id="FishSmoker",
                name="熏鱼机",
                contentPack="V",
                timing=dict(
                    basis="unconditional",
                    indoorMultiplier=1,
                    pausedDuring=[],
                    sourceRefs=[],
                ),
            ),
        )
        identities = []
        for row in data["inputs"]:
            for route in row["routes"]:
                self.assertEqual(route["steps"][0]["inputPreserve"], None)
                self.assertEqual(route["steps"][0]["inputQuality"], row["quality"])
                self.assertEqual(route["steps"][0]["preserve"], row["item"])
                self.assertNotIn("id", route)
                self.assertNotIn("fuels", route)
                self.assertEqual(
                    route["fuelDetails"], [dict(item="382", quantity=1.0, quality=0)]
                )
                identities.append(
                    _recipe_key(row["id"], route["steps"], route["fuelDetails"])
                )
                for step in route["steps"]:
                    self.assertFalse(
                        {"machineLabel", "inputLabel", "outputLabel", "timing"}
                        & step.keys()
                    )
                    self.assertIn(step["inputId"], data["objects"])
                    self.assertIn(step["outputId"], data["objects"])
                    self.assertEqual(
                        step["sourceRef"], "Data/Machines:(BC)FishSmoker/SmokedFish"
                    )
        self.assertEqual(len(identities), 8)
        self.assertEqual(len(set(identities)), 8)
        self.assertEqual(set(data["objects"]), {"128", "698", "382", "SmokedFish"})

    def test_first_matching_special_rule_and_unknown_reachable_fail(self):
        special = rule("special", "(O)445")
        special["Triggers"] = [dict(RequiredItemId="(O)128")]
        general = rule("general", "FLAVORED_ITEM SmokedFish DROP_IN_ID DROP_IN_QUALITY")
        row = dict(id="fish:128:0", item="128", price=200, quality=0, preserve=None)
        result = evaluate_inputs(
            objects(),
            {"machine": {"OutputRules": [special, general]}},
            [row],
            resolve_flavored=flavored_output,
        )
        self.assertEqual(result[row["id"]][0]["steps"][0]["rule"], "special")
        bad = rule("unsupported", "(O)445")
        bad["Triggers"][0]["Condition"] = "UNRECOGNIZED true"
        with self.assertRaisesRegex(ValueError, "Unsupported reachable"):
            evaluate_inputs(
                objects(),
                {"machine": {"OutputRules": [bad]}},
                [row],
                resolve_flavored=flavored_output,
            )


if __name__ == "__main__":
    unittest.main()
