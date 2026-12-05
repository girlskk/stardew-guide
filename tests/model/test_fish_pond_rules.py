"""Independent pond rules from hand-written evidence, without captured outputs."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def fixture():
    fish = {"id": "F", "base": 101}
    objects = {
        "F": {"Name": "Test Fish", "Price": 101, "ContextTags": ["FiSh_River"]},
        "812": {"Name": "Roe", "Price": 30, "Category": -26, "Type": "Basic"},
        "74": {
            "Name": "Prismatic Shard",
            "Price": -10,
            "Category": -2,
            "Type": "Minerals",
        },
        "337": {"Name": "Iridium Bar", "Price": 1000, "Category": -15, "Type": "Basic"},
        "428": {"Name": "Cloth", "Price": 470, "Category": -18, "Type": "Basic"},
        "mod.roe": {"Name": "Magic Roe", "Price": 200},
    }
    rule = {
        "Id": "river",
        "RequiredTags": ["category_fish"],
        "ProducedItems": [
            {
                "ItemId": "(O)74",
                "RequiredPopulation": 2,
                "Chance": 0.5,
                "Precedence": 0,
            },
            {
                "ItemId": "(O)812",
                "RequiredPopulation": 1,
                "Chance": 0.4,
                "Precedence": 1,
                "MinQuantity": 2,
                "MaxQuantity": 4,
            },
            {
                "ItemId": "(O)337",
                "RequiredPopulation": 4,
                "Chance": 1,
                "Precedence": -1,
            },
        ],
        "MaxPopulation": 3,
        "BaseMinProduceChance": 0.2,
        "BaseMaxProduceChance": 0.8,
    }
    return fish, objects, [rule]


def evaluate(fish, objects, rules):
    from stardew_guide.domain.fish import ponds

    return ponds.evaluate(fish, objects, rules)


class FishPondRuleContracts(unittest.TestCase):
    def test_reward_identity_uses_native_rule_and_source_facts(self):
        fish, objects, rules = fixture()
        initial = evaluate(fish, objects, rules)
        identities = {
            reward["id"]: reward["rewardRuleId"] for reward in initial["rewards"]
        }
        self.assertEqual(len(set(identities.values())), len(initial["rewards"]))
        renamed = deepcopy(objects)
        for row in renamed.values():
            row["DisplayName"] = "another translation"
        self.assertEqual(
            [
                reward["rewardRuleId"]
                for reward in evaluate(fish, renamed, rules)["rewards"]
            ],
            [reward["rewardRuleId"] for reward in initial["rewards"]],
        )
        changed = deepcopy(rules)
        changed[0]["ProducedItems"].insert(
            0, {"ItemId": "(O)428", "RequiredPopulation": 1}
        )
        for reward in evaluate(fish, objects, changed)["rewards"]:
            if reward["id"] in identities:
                self.assertEqual(reward["rewardRuleId"], identities[reward["id"]])
        duplicate = deepcopy(rules)
        duplicate[0]["ProducedItems"].append(deepcopy(duplicate[0]["ProducedItems"][0]))
        actual = evaluate(fish, objects, duplicate)["rewards"]
        self.assertEqual(
            len(set(reward["rewardRuleId"] for reward in actual)), len(actual)
        )

    def test_fresh_import_and_real_evaluation_read_no_data_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]
from test_fish_pond_rules import fixture

fish, objects, rules = fixture()


def reject(*args, **kwargs):
    raise AssertionError(
        "Pure pond rules must not read application data or environment"
    )


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.fish import ponds

    result = ponds.evaluate(fish, objects, rules)
    assert "schemaVersion" not in result
    assert result["selectedRuleIndex"] == 0
    assert result["roePrice"] == 80 and result["artisanAgedPrice"] == 224
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.fish_animal_content",
        "stardew_guide.data.device_acquisition",
        "stardew_guide.build.stages.fish_ponds",
    }
    & sys.modules.keys()
)
"""
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                "-c",
                script,
                str(WORK),
                str(WORK / "pipeline/src"),
                str(Path(__file__).parent),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_population_chances_keep_order_and_do_not_consume_ineligible_entries(self):
        fish, objects, rules = fixture()
        result = evaluate(fish, objects, rules)
        self.assertEqual(
            [reward["id"] for reward in result["rewards"]], ["337", "74", "812"]
        )
        self.assertFalse(result["rewards"][0]["reachable"])
        self.assertEqual(result["rewards"][1]["salePrice"], 0)
        # At population 1 the two ineligible rewards consume no remaining chance.
        # gate=.26, roe=.26*.4, mean=.104*((2+4)/2+.25).
        for population, probabilities, any_chance, mean in [
            ("1", [0, 0, 0.104], 0.104, 0.338),
            ("2", [0, 0.16, 0.064], 0.224, 0.208),
            ("3", [0, 0.19, 0.076], 0.266, 0.247),
        ]:
            with self.subTest(population=population):
                actual = result["byPopulation"][population]
                for got, expected in zip(actual["probabilities"], probabilities):
                    self.assertAlmostEqual(got, expected)
                self.assertAlmostEqual(actual["anyChance"], any_chance)
                self.assertAlmostEqual(actual["roeMean"], mean)
        self.assertEqual(
            (
                result["roePrice"],
                result["agedPrice"],
                result["artisanAgedPrice"],
                result["agedMinutes"],
            ),
            (80, 160, 224, 4000),
        )

    def test_required_tags_ignore_and_equal_rule_precedence(self):
        fish, objects, rules = fixture()
        objects["F"]["Name"] = "  A' Name  "
        generic = {**rules[0], "Precedence": 5}
        first = {
            **rules[0],
            "Id": "first",
            "Precedence": 0,
            "RequiredTags": [
                "ITEM_A_NAME",
                "CATEGORY_FISH",
                "FISH_RIVER",
                "!fish_lake",
            ],
        }
        second = {**first, "Id": "second"}
        candidates = [generic, first, second]
        self.assertEqual(evaluate(fish, objects, candidates)["selectedRuleIndex"], 1)
        objects["F"]["ContextTags"].append("FISH_LAKE")
        self.assertEqual(evaluate(fish, objects, candidates)["selectedRuleIndex"], 0)
        objects["F"]["ContextTags"].append("FiSh_PoNd_IgNoRe")
        ignored = evaluate(fish, objects, candidates)
        self.assertFalse(ignored["canPond"])
        self.assertIsNone(ignored["selectedRuleIndex"])
        self.assertNotIn("byPopulation", ignored)
        self.assertFalse(evaluate(fish, objects, [])["canPond"])

    def test_equal_product_precedence_is_stable_and_constant_gate_is_not_interpolated(
        self,
    ):
        fish, objects, rules = fixture()
        rules[0].update(
            MaxPopulation=1,
            BaseMinProduceChance=0.5,
            BaseMaxProduceChance=0.5,
            ProducedItems=[
                {"ItemId": reward, "Chance": 0.25} for reward in ["428", "74", "812"]
            ],
        )
        result = evaluate(fish, objects, rules)
        self.assertEqual(
            [reward["id"] for reward in result["rewards"]], ["428", "74", "812"]
        )
        self.assertEqual(
            result["byPopulation"]["1"]["probabilities"], [0.125, 0.09375, 0.0703125]
        )
        rules[0].update(BaseMinProduceChance=0.7, BaseMaxProduceChance=0.2)
        self.assertAlmostEqual(
            evaluate(fish, objects, rules)["byPopulation"]["1"]["probabilities"][0],
            0.175,
        )

    def test_fixed_capacity_and_independent_expansion_thresholds(self):
        fish, objects, rules = fixture()
        rule = rules[0]
        rule.update(
            MaxPopulation=-1,
            PopulationGates={
                "8": ["(O)337 1 2"],
                "2": ["(O)74"],
                "6": [],
                "4": [],
                "0": [],
                "11": [],
            },
        )
        result = evaluate(fish, objects, rules)
        self.assertEqual(result["initialPopulation"], 1)
        self.assertEqual(
            [
                (step["population"], step["fromPopulation"], step["toPopulation"])
                for step in result["expansion"]
            ],
            [(2, 1, 3), (4, 3, 5), (6, 5, 7), (8, 7, 10)],
        )
        self.assertEqual(result["expansion"][0]["choices"], ["(O)74"])
        rule["MaxPopulation"] = 1
        fixed = evaluate(fish, objects, rules)
        self.assertEqual(
            (fixed["initialPopulation"], fixed["expansion"], fixed["breeds"]),
            (1, [], False),
        )
        self.assertEqual(list(fixed["byPopulation"]), ["1"])
        rule.pop("MaxPopulation")
        rule.pop("PopulationGates")
        normal = evaluate(fish, objects, rules)
        self.assertEqual(
            (normal["initialPopulation"], normal["expansion"], normal["maxPopulation"]),
            (10, [], 10),
        )

    def test_game_item_query_quantity_fields(self):
        fish, objects, rules = fixture()
        for fields, expected in [
            ({}, (1, 1)),
            ({"MinStack": 2, "MaxStack": 4}, (2, 4)),
            (
                {
                    "MinQuantity": None,
                    "MaxQuantity": None,
                    "MinStack": 3,
                    "MaxStack": 5,
                },
                (3, 5),
            ),
            ({"MinQuantity": 0, "MaxQuantity": 3}, (1, 3)),
            ({"MinQuantity": 4, "MaxQuantity": 2}, (4, 4)),
            ({"MinQuantity": 5, "MaxQuantity": 1}, (5, 5)),
        ]:
            with self.subTest(fields=fields):
                rules[0]["ProducedItems"] = [{"ItemId": "(O)812", **fields}]
                product = evaluate(fish, objects, rules)["rewards"][0]
                self.assertEqual((product["min"], product["max"]), expected)

    def test_explicit_item_condition_and_unsupported_queries(self):
        fish, objects, rules = fixture()
        rules[0]["ProducedItems"] = [
            {
                "ItemId": "(O)74",
                "Condition": "ITEM_ID Input (O)other",
                "RandomItemId": ["unsupported"],
            },
            {
                "ItemId": "(O)812",
                "Condition": "ITEM_ID Input (O)other (O)F",
                "Quality": None,
            },
        ]
        self.assertEqual(
            [reward["id"] for reward in evaluate(fish, objects, rules)["rewards"]],
            ["812"],
        )
        for fields in [
            {"Condition": "SEASON spring"},
            {"RandomItemId": ["74"]},
            {"StackModifiers": [1]},
            {"QualityModifiers": [1]},
            {"PerItemCondition": "anything"},
            {"Quality": 2},
        ]:
            with self.subTest(fields=fields):
                rules[0]["ProducedItems"] = [{"ItemId": "(O)812", **fields}]
                with self.assertRaises(AssertionError):
                    evaluate(fish, objects, rules)

    def test_spawn_days_thresholds_and_nonbreeding_rule(self):
        fish, objects, rules = fixture()
        for base, days in [
            (0, 1),
            (30, 1),
            (31, 2),
            (80, 2),
            (81, 3),
            (120, 3),
            (121, 4),
            (250, 4),
            (251, 5),
        ]:
            with self.subTest(base=base):
                fish["base"] = objects["F"]["Price"] = base
                self.assertEqual(evaluate(fish, objects, rules)["spawnDays"], days)
        rules[0]["SpawnTime"] = 999999
        self.assertFalse(evaluate(fish, objects, rules)["breeds"])

    def test_reward_internal_metadata_and_float32_aging(self):
        fish, objects, rules = fixture()
        rules[0]["ProducedItems"] = [
            {"ItemId": item} for item in ["337", "428", "mod.roe"]
        ]
        rewards = evaluate(fish, objects, rules)["rewards"]
        self.assertTrue(rewards[0]["isBar"])
        self.assertTrue(rewards[1]["rancherEligible"])
        self.assertFalse(rewards[0]["rancherEligible"])
        self.assertTrue(rewards[2]["extraRoe"])
        self.assertFalse(rewards[2]["roe"])
        self.assertIsNone(rewards[2]["category"])
        self.assertEqual(
            evaluate(fish, objects, rules)["byPopulation"]["3"]["roeMean"], 0
        )
        # Sturgeon rounding includes a final float32 conversion (not 699).
        objects["698"] = {"Name": "Sturgeon", "Price": 200}
        sturgeon = evaluate({"id": "698", "base": 200}, objects, rules)
        self.assertEqual(
            (
                sturgeon["agedPrice"],
                sturgeon["artisanAgedPrice"],
                sturgeon["agedMinutes"],
            ),
            (500, 700, 6000),
        )
        # At this magnitude float32 spacing is 2g, distinct from double truncation.
        fish["base"] = objects["F"]["Price"] = 16777158
        large = evaluate(fish, objects, rules)
        self.assertEqual(
            (large["roePrice"], large["agedPrice"], large["artisanAgedPrice"]),
            (8388609, 16777218, 23488104),
        )

    def test_inputs_are_unchanged_and_display_text_is_not_a_rule(self):
        fish, objects, rules = fixture()
        rules[0]["MaxPopulation"] = -1
        rules[0]["PopulationGates"] = {"2": ["(O)74 1 2"]}
        before = deepcopy((fish, objects, rules))
        expected = evaluate(fish, objects, rules)
        self.assertEqual((fish, objects, rules), before)
        fish.update(
            name="配置隐藏；不可养殖", pack="同名来源", contentPack="display-only"
        )
        for obj in objects.values():
            obj["DisplayName"] = "同名翻译 Roe cheese 不得改变规则"
        self.assertEqual(evaluate(fish, objects, rules), expected)
        expected["expansion"][0]["choices"].append("caller-only")
        self.assertEqual(rules[0]["PopulationGates"]["2"], ["(O)74 1 2"])

    def test_missing_current_inputs_and_invalid_evidence_fail(self):
        fish, objects, rules = fixture()
        for value in ({"id": "F"}, {"base": 101}, {"itemId": "F", "base": 101}):
            with self.subTest(fish=value), self.assertRaises(KeyError):
                evaluate(value, objects, rules)
        with self.assertRaises(TypeError):
            from stardew_guide.domain.fish import ponds

            ponds.evaluate(fish, objects)
        with self.assertRaises(AssertionError):
            evaluate({**fish, "base": 102}, objects, rules)
        for products in [[{"ItemId": "missing"}], [{"ItemId": "no-price"}]]:
            with self.subTest(products=products):
                objects["no-price"] = {"Name": "No Price"}
                rules[0]["ProducedItems"] = products
                with self.assertRaises(AssertionError):
                    evaluate(fish, objects, rules)
        rules[0]["ProducedItems"] = [{}]
        with self.assertRaises(KeyError):
            evaluate(fish, objects, rules)


if __name__ == "__main__":
    unittest.main(verbosity=2)
