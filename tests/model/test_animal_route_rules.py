"""Handwritten animal-route rules, independent of adapters and old outputs."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.animals.routes import evaluate

WORK = Path(__file__).resolve().parents[2]


def objects():
    return {
        "egg": {"Name": "White Egg", "Price": 50, "Category": -5, "Edibility": 15},
        "milk": {"Name": "Milk", "Price": 80, "Category": -6},
        "curd": {"Name": "Cheese", "Price": 100, "Category": -26},
        "final": {"Name": "Final", "Price": 300, "Category": -26},
        "coal": {"Name": "Coal", "Price": 15},
        "176": {"Name": "Egg", "Price": 50, "Category": -5},
        "174": {"Name": "Large Egg", "Price": 95, "Category": -5},
        "Cornucopia_PlainYogurt": {"Name": "Yogurt", "Price": 100},
    }


def rule(source="egg", target="curd", identity="recipe", **fields):
    result = {
        "Id": identity,
        "Triggers": [{"RequiredItemId": "(O)" + source}],
        "OutputItem": [{"ItemId": "(O)" + target}],
        "MinutesUntilReady": 1600,
    }
    result.update(fields)
    return result


def machine(*rules, **fields):
    return {"OutputRules": list(rules), **fields}


class AnimalRouteRuleContracts(unittest.TestCase):
    def test_same_display_names_do_not_join_products_or_change_native_name_rules(self):
        items = objects()
        devices = {"machine-code": machine(rule(), DisplayName="同名设备")}
        expected = evaluate(items, devices, ["egg", "milk"])
        for item in items.values():
            item["DisplayName"] = "相同译名 cheese Roe 不得成为实体身份"
            item["name"] = "milk"
        self.assertEqual(evaluate(items, devices, ["egg", "milk"]), expected)
        self.assertTrue(expected["egg"][0])
        self.assertEqual(expected["milk"][0], [])
        self.assertEqual(expected["egg"][0][0]["steps"][0]["machine"], "machine-code")
        # Name is the native game code used to construct item_* context tags.
        tagged = {"m": machine(rule(Triggers=[{"RequiredTags": ["item_white_egg"]}]))}
        self.assertTrue(evaluate(items, tagged, ["egg"])["egg"][0])

    def test_obtain_evidence_uses_animal_event_mail_and_translation_keys(self):
        import stardew_guide.data.animal_data as animal_data

        bear = "FlashShifter.StardewValleyExpandedCP_Bear"
        goats = ("LemurKat.EastScarp_VoidBilly", "LemurKat.EastScarp_VoidNanny")
        animals = {
            bear: {
                "UnlockCondition": "PLAYER_HAS_SEEN_EVENT Any 8402751",
                "RequiredBuilding": "FlashShifter.StardewValleyExpandedCP_PremiumBarn",
            }
        }
        animals.update(
            {
                key: {
                    "UnlockCondition": "PLAYER_HAS_MAIL Host MarnieSellsVoidGoats",
                    "RequiredBuilding": "Deluxe Barn",
                }
                for key in goats
            }
        )
        sve = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"
        es = "East Scarp REMASTERED/East Scarp NPCs/"
        labels = {
            "Bear.Event.09": "any dialogue",
            "Bear.Event.11": "any other dialogue",
        }
        names = {"Name.Eyvinder.true": "Another translated character"}
        titles = {"mail.MarnieSellsVoidGoats.name": "Another translated mail"}
        values = {
            sve + "code/OtherEvents/Other.json": {
                "Changes": [
                    {
                        "Target": "Data/Events/Forest",
                        "Entries": {
                            "8402751/t 600 1700/e 2120303/m 5000000": "{{i18n:Bear.Event.09}} {{i18n:Bear.Event.11}}"
                        },
                    }
                ]
            },
            sve + "i18n/zh.json": labels,
            es + "assets/Eyvinder.json": {
                "Changes": [
                    {
                        "Target": "Data/Events/Town",
                        "Entries": {
                            (
                                "57877008/f Eyvinder 2249/f George 1500/"
                                "e 57877010/t 1000 1800"
                            ): "speak George speak Eyvinder"
                        },
                    }
                ]
            },
            es + "assets/Data/Mail.json": {
                "Changes": [
                    {
                        "Target": "Data/TriggerActions",
                        "Entries": {
                            "EastScarp.MarnieSellsVoidGoats": {
                                "Trigger": "DayEnding",
                                "Condition": "PLAYER_HAS_SEEN_EVENT Host 57877008",
                                "Action": "AddMail Current MarnieSellsVoidGoats Tomorrow",
                            }
                        },
                    }
                ]
            },
            es + "i18n/Zh/Mail.json": titles,
            es + "i18n/Zh/Dispositions.json": names,
        }
        before = deepcopy(animals)
        with patch.object(
            animal_data, "_mod_source", side_effect=lambda key: (values[key], key)
        ):
            descriptions, sources, methods = animal_data.verified_mod_obtain(animals)
            self.assertEqual(set(descriptions), {bear, *goats})
            self.assertEqual(set(methods), set(descriptions))
            self.assertTrue(all("需要" not in value for value in methods.values()))
            self.assertIn(names["Name.Eyvinder.true"], descriptions[goats[0]])
            self.assertIn(
                titles["mail.MarnieSellsVoidGoats.name"], descriptions[goats[1]]
            )
            labels.update({key: "重译为相同文字" for key in labels})
            names["Name.Eyvinder.true"] = "重译角色"
            titles["mail.MarnieSellsVoidGoats.name"] = "重译信件"
            changed, changed_sources, changed_methods = animal_data.verified_mod_obtain(
                animals
            )
            self.assertEqual(set(changed), set(descriptions))
            self.assertEqual(changed_sources, sources)
            self.assertIn("重译角色", changed[goats[0]])
            self.assertIn("重译信件", changed[goats[1]])
            self.assertEqual(animals, before)
            animals[bear]["UnlockCondition"] = "PLAYER_HAS_SEEN_EVENT Any forged-event"
            with self.assertRaises(AssertionError):
                animal_data.verified_mod_obtain(animals)

    def test_fresh_import_and_real_call_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Animal route rules must not read files or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.animals.routes import evaluate

    objects = {
        "egg": {"Name": "Egg", "Price": 50},
        "mayo": {"Name": "Mayonnaise", "Price": 190},
    }
    machines = {
        "custom-device": {
            "OutputRules": [
                {
                    "Id": "egg",
                    "Triggers": [{"RequiredItemId": "egg"}],
                    "OutputItem": [{"ItemId": "mayo"}],
                    "MinutesUntilReady": 800,
                }
            ]
        }
    }
    result = evaluate(objects, machines, ["egg"])
    assert list(result["egg"]) == [0, 1, 2, 4]
    assert result["egg"][0][0]["amount"] == 1 and result["egg"][0][0]["work"] == 0.5
assert (
    not {
        "stardew_guide.data.animal_data",
        "stardew_guide.data.guide_context",
        "stardew_guide.data.fish_animal_content",
        "stardew_guide.data.device_acquisition",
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
                str(WORK / "pipeline/src"),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_explicit_axes_and_exact_result_key_order(self):
        values = evaluate(
            objects(), {"custom-device": machine(rule())}, ["milk", "egg"]
        )
        self.assertEqual(list(values), ["milk", "egg"])
        self.assertEqual(list(values["egg"]), [0, 1, 2, 4])
        self.assertTrue(all(rows == [] for rows in values["milk"].values()))
        value = values["egg"][0][0]
        self.assertEqual(
            list(value),
            ["output", "price", "quality", "amount", "fuels", "work", "steps"],
        )
        self.assertEqual(value["output"], "curd")
        self.assertEqual(
            [value["price"], value["quality"], value["amount"], value["work"]],
            [100, 0, 1, 1],
        )
        self.assertEqual(
            list(value["steps"][0]),
            [
                "machine",
                "input",
                "fuels",
                "rule",
                "preserve",
                "output",
                "price",
                "quality",
                "count",
                "minutes",
                "calendarDays",
                "days",
            ],
        )
        self.assertEqual(value["steps"][0]["minutes"], 1600)
        self.assertIsNone(value["steps"][0]["calendarDays"])
        self.assertNotIn("source", value["steps"][0])

    def test_first_matching_rule_trigger_and_variant_order(self):
        ignored = rule(
            "milk",
            "missing",
            "unreachable",
            OutputItem=[{"ItemId": "missing", "Condition": "UNKNOWN_QUERY"}],
        )
        chosen = rule(
            identity="chosen",
            OutputItem=[
                {"ItemId": "missing", "Condition": "ITEM_ID Input milk"},
                {"ItemId": "curd"},
                {"ItemId": "final"},
            ],
        )
        later = rule(target="final", identity="later")
        values = evaluate(
            objects(),
            {
                "second-name": machine(ignored, chosen, later),
                "first-name": machine(rule(target="final")),
            },
            ["egg"],
        )["egg"][0]
        self.assertEqual([value["output"] for value in values], ["curd", "final"])
        self.assertEqual(
            [value["steps"][0]["machine"] for value in values],
            ["second-name", "first-name"],
        )
        self.assertEqual(values[0]["steps"][0]["rule"], "chosen")
        admission = rule(
            Triggers=[
                {
                    "RequiredTags": ["category_egg", "item_white_egg", "!quality_gold"],
                    "Condition": "ITEM_EDIBILITY Input 10",
                }
            ]
        )
        result = evaluate(objects(), {"tag-machine": machine(admission)}, ["egg"])[
            "egg"
        ]
        self.assertEqual([len(result[q]) for q in [0, 1, 2, 4]], [1, 1, 0, 1])

    def test_probability_modifiers_and_full_condition_grammar(self):
        output = {
            "ItemId": "curd",
            "MinStack": 2,
            "MaxStack": 4,
            "StackModifiers": [
                {
                    "Condition": 'ANY "RANDOM 0.5" "RANDOM 0.5"',
                    "Modification": "Add",
                    "Amount": 2,
                },
                {
                    "Condition": 'ALL "RANDOM 0.5" "RANDOM 0.5"',
                    "Modification": 2,
                    "Amount": 2,
                },
            ],
            "PriceModifiers": [
                {
                    "Condition": "ITEM_ID Input egg, !ITEM_QUALITY Input 2 4",
                    "Modification": 0,
                    "Amount": 25,
                }
            ],
            "QualityModifiers": [
                {
                    "Condition": "ITEM_CONTEXT_TAG Input category_egg",
                    "Modification": "Add",
                    "Amount": 3,
                }
            ],
        }
        result = evaluate(
            objects(), {"m": machine(rule(OutputItem=[output]))}, ["egg"]
        )["egg"]
        # Mean stack 3 -> 3 + .75*2 = 4.5 -> 4.5*(.75 + .25*2) = 5.625.
        self.assertEqual(
            [result[0][0][key] for key in ["amount", "price", "quality", "work"]],
            [5.625, 125, 4, 1],
        )
        self.assertEqual(result[2][0]["price"], 100)

    def test_batch_scaling_fuels_and_time_units(self):
        first = rule(
            Triggers=[{"RequiredItemId": "egg", "RequiredCount": 2}],
            OutputItem=[{"ItemId": "curd", "MinStack": 3, "MaxStack": 3}],
        )
        second = rule(
            "curd",
            "final",
            "finish",
            Triggers=[{"RequiredItemId": "curd", "RequiredCount": 3}],
            OutputItem=[{"ItemId": "final", "MinStack": 2, "MaxStack": 2}],
            MinutesUntilReady=60,
            DaysUntilReady=2,
        )
        result = evaluate(
            objects(),
            {
                "a": machine(
                    first,
                    AdditionalConsumedItems=[{"ItemId": "(O)coal", "RequiredCount": 2}],
                ),
                "b": machine(
                    second,
                    AdditionalConsumedItems=[{"ItemId": "coal", "RequiredCount": 1}],
                ),
            },
            ["egg"],
        )["egg"][0]
        self.assertEqual([value["output"] for value in result], ["curd", "final"])
        self.assertEqual([value["amount"] for value in result], [1.5, 1])
        self.assertEqual([value["work"] for value in result], [0.5, 1.5])
        self.assertEqual(result[1]["fuels"], [["coal", 1], ["coal", 0.5]])
        self.assertEqual(
            [result[1]["steps"][1][key] for key in ["minutes", "calendarDays", "days"]],
            [60, 2, 2],
        )

    def test_explicit_fuel_tag_variants(self):
        choices = [
            {"ItemId": "curd", "CustomData": {"RequirementTags.2": "item_egg"}},
            {"ItemId": "final", "CustomData": {"RequirementTags.3": "item_large_egg"}},
            {
                "ItemId": "curd",
                "CustomData": {"RequirementTags.1": "id_o_cornucopia_plainyogurt"},
            },
        ]
        rows = evaluate(
            objects(),
            {
                "m": machine(
                    rule(OutputItem=choices),
                    AdditionalConsumedItems=[{"ItemId": "coal"}],
                )
            },
            ["egg"],
        )["egg"][0]
        self.assertEqual([row["output"] for row in rows], ["curd", "final", "curd"])
        self.assertEqual(
            [row["fuels"] for row in rows],
            [
                [["coal", 1], ["176", 2]],
                [["coal", 1], ["174", 3]],
                [["coal", 1], ["Cornucopia_PlainYogurt", 1]],
            ],
        )

    def test_copy_price_quality_and_preserve_facts(self):
        first = rule(
            OutputItem=[
                {
                    "ItemId": "curd",
                    "CopyPrice": True,
                    "CopyQuality": True,
                    "PreserveId": "DROP_IN",
                    "PriceModifiers": [{"Modification": 0, "Amount": 5}],
                }
            ]
        )
        second = rule(
            "curd",
            "final",
            "keep",
            Triggers=[{"RequiredTags": ["preserve_sheet_index_egg"]}],
            OutputItem=[
                {
                    "ItemId": "final",
                    "CopyPrice": True,
                    "CopyQuality": True,
                    "CustomData": {"selph.ExtraMachineConfig.InheritPreserveId": True},
                }
            ],
        )
        rows = evaluate(
            objects(), {"a": machine(first), "b": machine(second)}, ["egg"]
        )["egg"][1]
        self.assertEqual([row["output"] for row in rows], ["curd", "final"])
        self.assertEqual(
            [(row["price"], row["quality"]) for row in rows], [(55, 1), (55, 1)]
        )
        self.assertEqual(
            [step["preserve"] for step in rows[1]["steps"]], ["egg", "egg"]
        )
        explicit = rule(OutputItem=[{"ItemId": "curd", "PreserveId": "source-marker"}])
        self.assertEqual(
            evaluate(objects(), {"a": machine(explicit)}, ["egg"])["egg"][0][0][
                "steps"
            ][0]["preserve"],
            "source-marker",
        )

    def test_cask_copies_input_and_skips_consecutive_casks(self):
        cask = rule(
            "curd",
            "ignored",
            "age",
            OutputItem=[
                {
                    "ItemId": "missing",
                    "OutputMethod": "Game.Cask: OutputCask",
                    "CustomData": {"AgingMultiplier": 3},
                }
            ],
        )
        result = evaluate(objects(), {"163": machine(cask)}, ["curd"])["curd"]
        self.assertEqual(
            [
                (row["output"], row["price"], row["quality"], row["work"])
                for row in result[0]
            ],
            [("curd", 100, 1, 5), ("curd", 100, 2, 10), ("curd", 100, 4, 19)],
        )
        self.assertEqual([row["work"] for row in result[1]], [5, 14])
        self.assertEqual([row["work"] for row in result[2]], [10])
        self.assertEqual(result[4], [])
        self.assertTrue(
            all(
                len(row["steps"]) == 1
                and row["steps"][0]["minutes"] is None
                and row["steps"][0]["calendarDays"] == row["work"]
                for rows in result.values()
                for row in rows
            )
        )

    def test_depth_first_prefixes_four_step_limit_and_cycles(self):
        items = {
            str(index): {"Name": str(index), "Price": 10 + index} for index in range(6)
        }
        devices = {
            str(index): machine(rule(str(index), str(index + 1), str(index)))
            for index in range(5)
        }
        devices["cycle"] = machine(rule("1", "0", "cycle"))
        rows = evaluate(items, devices, ["0"])["0"][0]
        self.assertEqual([row["output"] for row in rows], ["1", "2", "3", "4"])
        self.assertEqual([len(row["steps"]) for row in rows], [1, 2, 3, 4])
        self.assertEqual([row["work"] for row in rows], [1, 2, 3, 4])

    def test_reachable_unknown_rules_fail_and_inputs_stay_independent(self):
        cases = [
            rule(Triggers=[{"RequiredItemId": "egg", "Condition": "RANDOM 0.5"}]),
            rule(OutputItem=[{"ItemId": "curd", "Condition": "RANDOM 0.5"}]),
            rule(OutputItem=[{"ItemId": "curd", "OutputMethod": "unknown"}]),
            rule(OutputItem=[{"ItemId": "missing"}]),
            rule(MinutesUntilReady=-1),
            rule(OutputItem=[{"ItemId": "curd", "StackModifierMode": "Unknown"}]),
            rule(
                OutputItem=[
                    {"ItemId": "curd", "StackModifiers": [{"RandomAmount": [1, 2]}]}
                ]
            ),
            rule(
                OutputItem=[
                    {"ItemId": "curd", "CustomData": {"RequirementTags.1": "unknown"}}
                ]
            ),
            rule(Triggers=[{"RequiredItemId": "egg", "Condition": "UNKNOWN_QUERY"}]),
            rule(
                OutputItem=[
                    {
                        "OutputMethod": "Game.Cask: OutputCask",
                        "CustomData": {"AgingMultiplier": 0},
                    }
                ]
            ),
        ]
        for broken in cases:
            with self.subTest(rule=broken), self.assertRaises(ValueError):
                evaluate(objects(), {"m": machine(broken)}, ["egg"])
        items, devices, products = objects(), {"m": machine(rule())}, ["egg"]
        before = deepcopy((items, devices, products))
        first = evaluate(items, devices, products)
        second = evaluate(items, devices, products)
        first["egg"][0][0]["steps"][0]["price"] = -1
        self.assertEqual(second["egg"][0][0]["steps"][0]["price"], 100)
        self.assertEqual((items, devices, products), before)
        for ids in ["egg", ["egg", "egg"], ["missing"], [None]]:
            with self.subTest(ids=ids), self.assertRaises((TypeError, ValueError)):
                evaluate(items, devices, ids)
        with self.assertRaises(ValueError):
            evaluate(items, {"(BC)m": machine(rule())}, ["egg"])


if __name__ == "__main__":
    unittest.main()
