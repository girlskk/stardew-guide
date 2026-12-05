"""Handwritten crop route contracts, independent of assets and old engines."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def _objects():
    return {
        "raw": {
            "Name": "Field Fruit",
            "zh": "原料显示",
            "Price": 20,
            "Category": -79,
            "ContextTags": ["eligible"],
            "Edibility": 5,
        },
        "mid": {
            "Name": "Intermediate",
            "zh": "中间显示",
            "Price": 100,
            "Category": -26,
        },
        "final": {"Name": "Final", "zh": "成品显示", "Price": 200, "Category": -26},
        "co": {"Name": "Coproduct", "Price": 30, "Category": -26},
        "382": {"Name": "Coal", "Price": 10, "Category": -15},
        "176": {"Name": "Egg", "Price": 50, "Category": -5},
        "Cornucopia_PlainYogurt": {
            "Name": "Plain Yogurt",
            "Price": 60,
            "Category": -26,
        },
        "247": {"Name": "Oil", "Price": 100, "Category": -26},
        "350": {"Name": "Juice", "Price": 1, "Category": -26},
    }


def _rule(
    identifier="first-rule",
    machine="first",
    item="raw",
    output="mid",
    *,
    required=1,
    produced=1,
    minutes=800,
    days=None,
):
    return {
        "Id": identifier,
        "_machine": "(BC)" + machine,
        "Triggers": [{"RequiredItemId": "(O)" + item, "RequiredCount": required}],
        "OutputItem": [{"ItemId": "(O)" + output, "MinStack": produced}],
        "MinutesUntilReady": minutes,
        "DaysUntilReady": days,
    }


def _machines(*machines):
    return frozenset(machines)


class CropRouteRuleContracts(unittest.TestCase):
    def test_fresh_import_and_all_public_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Pure crop routes must not read data or environment")


objects = {
    "raw": {"Name": "Fruit", "Price": 20, "Category": -79},
    "out": {"Name": "Output", "Price": 100, "Category": -26},
}
rules = [
    {
        "Id": "first",
        "_machine": "(BC)m",
        "Triggers": [{"RequiredItemId": "raw", "RequiredCount": 1}],
        "OutputItem": [{"ItemId": "out"}],
        "MinutesUntilReady": 800,
    }
]
with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import processing_routes as engine

    assert engine.truncate(3.999999999) == 4
    assert engine.sale_price(objects, "raw", 20, tiller=True) == 22
    assert engine.step_options(objects, rules, [], "raw", 20, machine_ids={"m"})[
        "options"
    ][0]["sourceRef"] == ("machine", 0)
    route = engine.routes(objects, rules, [], "raw", machine_ids={"m"})["routes"][0]
    assert (route["gross"], route["net"], route["workload"]) == (140.0, 140.0, 0.5)
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.build.stages.compute",
        "stardew_guide.data.machine_data",
        "stardew_guide.data.vanilla_support",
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
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_sale_quality_professions_oil_exclusion_and_epsilon(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        self.assertEqual(
            [engine.sale_price(objects, "mid", 65, quality=q) for q in (0, 1, 2, 4)],
            [91, 113, 135, 182],
        )
        self.assertEqual(
            engine.sale_price(objects, "raw", 65, tiller=True, quality=1), 89
        )
        self.assertEqual(engine.sale_price(objects, "247", 65, quality=2), 97)
        self.assertEqual(
            engine.sale_price(objects, "mid", 65, artisan=False, quality=1), 81
        )
        self.assertEqual(engine.truncate(3.999999999), 4)
        self.assertEqual(engine.truncate(3.9999), 3)
        self.assertEqual(engine.truncate(-0.1), -1)

    def test_tags_conditions_quality_preserve_and_unknown_rejection(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        rule = _rule()
        rule["Triggers"] = [
            {
                "RequiredTags": [
                    "eligible",
                    "category_fruits",
                    "id_o_raw",
                    "item_field_fruit",
                    "quality_gold",
                    "!blocked",
                ],
                "Condition": (
                    "ITEM_ID Input (O)raw, ITEM_EDIBILITY Input 5, ITEM_QUALITY Input "
                    "2 4, !ITEM_CONTEXT_TAG Input blocked"
                ),
            }
        ]
        rule["OutputItem"][0]["Condition"] = (
            "ITEM_CONTEXT_TAG Input preserve_sheet_index_origin"
        )
        selected = engine.step_options(
            objects,
            [rule],
            [],
            "raw",
            20,
            machine_ids={"first"},
            preserve="Origin",
            quality=2,
        )["options"]
        self.assertEqual([step["output"] for step in selected], ["mid"])
        self.assertEqual(
            engine.step_options(
                objects,
                [rule],
                [],
                "raw",
                20,
                machine_ids={"first"},
                preserve="Origin",
                quality=0,
            )["options"],
            [],
        )
        self.assertEqual(
            engine.step_options(
                objects, [rule], [], "raw", 20, machine_ids={"first"}, quality=2
            )["options"],
            [],
        )
        for condition in ("RANDOM .5", "UNKNOWN Input true"):
            with self.subTest(condition=condition):
                rule = _rule()
                rule["Triggers"][0]["Condition"] = condition
                self.assertEqual(
                    engine.step_options(
                        objects, [rule], [], "raw", 20, machine_ids={"first"}
                    )["options"],
                    [],
                )
        rule = _rule()
        rule["Triggers"] = [{}]
        self.assertEqual(
            engine.step_options(objects, [rule], [], "raw", 20, machine_ids={"first"})[
                "options"
            ],
            [],
        )

    def test_derived_edible_mushroom_tag(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        objects["raw"].update(ContextTags=["mushroom_item"], Edibility=1, Category=-81)
        rule = _rule()
        rule["Triggers"] = [{"RequiredTags": ["edible_mushroom", "category_greens"]}]
        self.assertEqual(
            len(
                engine.step_options(
                    objects, [rule], [], "raw", 20, machine_ids={"first"}
                )["options"]
            ),
            1,
        )
        objects["raw"]["Edibility"] = 0
        self.assertEqual(
            engine.step_options(objects, [rule], [], "raw", 20, machine_ids={"first"})[
                "options"
            ],
            [],
        )

    def test_first_machine_rule_disabled_branch_and_explicit_machine_directory(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rules = [
            _rule("unmodeled"),
            _rule("first-valid"),
            _rule("later-valid", output="final"),
            _rule("disabled-valid", output="final"),
            _rule("cask", machine="163"),
            _rule("outside-directory", machine="outside"),
        ]
        rules[0]["Triggers"][0]["Condition"] = "RANDOM .5"
        rules[3]["_config"] = True
        selected = engine.step_options(
            _objects(), rules, [], "raw", 20, machine_ids={"first", "163"}
        )["options"]
        self.assertEqual(
            [(step["rule"], step["sourceRef"], step["disabled"]) for step in selected],
            [("disabled-valid", ("machine", 3), True)],
        )

    def test_output_requirement_filter_and_missing_first_output(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rule = _rule()
        rule["OutputItem"] = [
            {"ItemId": "final", "CustomData": {"RequirementTags": "quality_gold"}},
            {"ItemId": "final", "CustomData": {"RequirementTags": "large_egg"}},
            {"ItemId": "mid"},
            {"ItemId": "final"},
        ]
        self.assertEqual(
            engine.step_options(
                _objects(), [rule], [], "raw", 20, machine_ids={"first"}
            )["options"][0]["output"],
            "mid",
        )
        # Missing effective native outputs fail explicitly, rather than silently
        # replacing a selected rule with an unrelated later fallback.
        rule["OutputItem"] = [{"ItemId": "missing"}, {"ItemId": "final"}]
        with self.assertRaisesRegex(ValueError, "Missing native crop route output"):
            engine.step_options(
                _objects(),
                [rule, _rule("fallback-rule")],
                [],
                "raw",
                20,
                machine_ids={"first"},
            )

    def test_flavored_modifiers_copy_quality_and_preserve_inheritance(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rule = _rule(required=3)
        rule["OutputItem"] = [
            {
                "ItemId": "FLAVORED_ITEM Juice DROP_IN_ID",
                "Quality": 2,
                "MinStack": 1,
                "MaxStack": 3,
                "PriceModifiers": [
                    {"Modification": 2, "Amount": 1.5},
                    {"Modification": "Add", "Amount": 0.9},
                ],
            }
        ]
        step = engine.step_options(
            _objects(), [rule], [], "raw", 65, machine_ids={"first"}, quality=4
        )["options"][0]
        self.assertEqual(
            (
                step["price"],
                step["count"],
                step["input"],
                step["quality"],
                step["preserve"],
            ),
            (219, 2.0, 3, 2, "raw"),
        )
        rule["OutputItem"][0].update(
            CopyPrice=True,
            CopyQuality=True,
            PriceModifiers=[
                {"Modification": "Multiply", "Amount": 2},
                {"Modification": 0, "Amount": 0.75},
            ],
            CustomData={"selph.ExtraMachineConfig.InheritPreserveId": True},
        )
        step = engine.step_options(
            _objects(),
            [rule],
            [],
            "raw",
            65,
            machine_ids={"first"},
            preserve="origin",
            quality=4,
        )["options"][0]
        self.assertEqual(
            (step["price"], step["quality"], step["preserve"]), (130, 4, "origin")
        )
        rule["OutputItem"][0] = {"ItemId": "mid", "PreserveId": "DROP_IN"}
        self.assertEqual(
            engine.step_options(
                _objects(), [rule], [], "raw", 20, machine_ids={"first"}
            )["options"][0]["preserve"],
            "raw",
        )

    def test_machine_and_custom_fuels_and_explicit_smoker_inheritance(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rule = _rule(machine="Cornucopia_DeluxeSmoker")
        step = engine.step_options(
            _objects(), [rule], [], "raw", 20, machine_ids={"Cornucopia_DeluxeSmoker"}
        )["options"][0]
        self.assertEqual(step["fuels"], [("382", 1)])
        rule["_machineExtras"] = {
            "AdditionalConsumedItems": [{"ItemId": "(O)382", "RequiredCount": 2}]
        }
        rule["OutputItem"][0]["CustomData"] = {
            "eggFuel": "item_egg",
            "yogurtFuel": "id_o_cornucopia_plainyogurt",
        }
        step = engine.step_options(
            _objects(), [rule], [], "raw", 20, machine_ids={"Cornucopia_DeluxeSmoker"}
        )["options"][0]
        self.assertEqual(
            step["fuels"], [("382", 2), ("176", 1), ("Cornucopia_PlainYogurt", 1)]
        )

    def test_two_step_quantity_fuel_and_workload(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rules = [
            _rule(required=2, produced=3),
            _rule(
                "second-rule",
                "second",
                "mid",
                "final",
                required=5,
                produced=2,
                minutes=None,
                days=2,
            ),
        ]
        rules[0]["_machineExtras"] = {"AdditionalConsumedItems": [{"ItemId": "382"}]}
        rules[1]["_machineExtras"] = {
            "AdditionalConsumedItems": [{"ItemId": "382", "RequiredCount": 2}]
        }
        statuses = _machines("first", "second")
        result = engine.routes(_objects(), rules, [], "raw", machine_ids=statuses)[
            "routes"
        ]
        self.assertEqual([route["final"] for route in result], ["mid", "final"])
        first, second = result
        self.assertEqual(
            (
                first["rawCount"],
                first["outputCount"],
                first["gross"],
                first["fuelCost"],
                first["net"],
                first["workload"],
            ),
            (2.0, 3.0, 420.0, 10, 205.0, 0.25),
        )
        self.assertAlmostEqual(second["rawCount"], 10 / 3)
        self.assertEqual(second["outputCount"], 2.0)
        self.assertEqual(second["gross"], 560.0)
        self.assertAlmostEqual(second["fuelCost"], 110 / 3)
        self.assertAlmostEqual(second["net"], 157)
        self.assertAlmostEqual(second["workload"], 0.85)
        self.assertEqual(second["extraCost"], [("382", 5 / 3), ("382", 2)])

    def test_mill_all_outputs_coproducts_bulk_and_chained_scaling(self):
        from stardew_guide.domain.crops import processing_routes as engine

        mill = [
            {
                "Id": "mill-rule",
                "RequiredTags": ["eligible", "!blocked"],
                "RequiredCount": 4,
                "ProducedItems": [
                    {"ItemId": "mid", "MinStack": 2},
                    {"ItemId": "co", "MinStack": 3},
                ],
            }
        ]
        rules = [_rule("after-mill", "second", "mid", "final", required=2, minutes=400)]
        status = _machines("Mill", "second")
        self.assertEqual(
            engine.step_options(_objects(), [], mill, "raw", 20, machine_ids=())[
                "options"
            ],
            [],
        )
        self.assertEqual(
            engine.routes(_objects(), [], mill, "raw", machine_ids=())["routes"], []
        )
        options = engine.step_options(
            _objects(), [], mill, "raw", 20, machine_ids=status
        )["options"]
        self.assertEqual(
            [
                (step["output"], step["coproducts"], step["sourceRef"])
                for step in options
            ],
            [("mid", [("co", 3)], ("mill", 0)), ("co", [("mid", 2)], ("mill", 0))],
        )
        result = engine.routes(_objects(), rules, mill, "raw", machine_ids=status)[
            "routes"
        ]
        self.assertEqual([route["final"] for route in result], ["mid", "final", "co"])
        self.assertEqual([route["gross"] for route in result], [406, 406.0, 406])
        self.assertEqual([route["net"] for route in result], [101.5, 101.5, 101.5])
        self.assertTrue(
            all(route["bulk"] and route["workload"] == 0 for route in result)
        )
        self.assertEqual([route["rawCount"] for route in result], [4.0, 4.0, 4.0])

    def test_product_identity_cycle_four_step_limit_and_disabled_propagation(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        for item in ("a", "b", "c", "d", "e"):
            objects[item] = {"Name": item, "Price": 10, "Category": 0}
        rules = [
            _rule("raw-a", "chain", "raw", "a"),
            _rule("a-b", "chain", "a", "b"),
            _rule("b-c", "chain", "b", "c"),
            _rule("c-d", "chain", "c", "d"),
            _rule("d-e", "chain", "d", "e"),
            _rule("cycle", "loop", "a", "raw"),
        ]
        rules[0]["_config"] = True
        rules[-1]["OutputItem"][0]["Quality"] = 4
        statuses = _machines("chain", "loop")
        result = engine.routes(objects, rules, [], "raw", machine_ids=statuses)[
            "routes"
        ]
        self.assertEqual([route["final"] for route in result], ["a", "b", "c", "d"])
        self.assertEqual([len(route["steps"]) for route in result], [1, 2, 3, 4])
        self.assertTrue(all(route["disabled"] for route in result))

    def test_reference_prices_and_retired_player_state_have_one_current_contract(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        objects["fuel-fruit"] = {"Name": "Fuel fruit", "Price": 10, "Category": -79}
        rule = _rule()
        rule["_machineExtras"] = {"AdditionalConsumedItems": [{"ItemId": "fuel-fruit"}]}
        route = engine.routes(objects, [rule], [], "raw", machine_ids={"first"})[
            "routes"
        ][0]
        self.assertEqual(
            (route["gross"], route["fuelCost"], route["net"]), (140, 10, 130)
        )
        self.assertFalse(
            set(route) & {"net0", "netCurrent", "known", "available", "owned"}
        )
        for old in (
            {"machine_status": {}},
            {"current_artisan": True},
            {"current_tiller": False},
        ):
            with self.subTest(old=old), self.assertRaises(TypeError):
                engine.routes(objects, [rule], [], "raw", machine_ids={"first"}, **old)
        for invalid in ("first", b"first", {""}, {" first"}, {1}):
            with self.subTest(machine_ids=invalid), self.assertRaises(TypeError):
                engine.routes(objects, [rule], [], "raw", machine_ids=invalid)

    def test_source_labels_and_translations_never_control_numeric_facts(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects, rules, status = _objects(), [_rule()], _machines("first")
        before = engine.routes(objects, rules, [], "raw", machine_ids=status)["routes"]
        for obj in objects.values():
            obj["zh"] = "任意新译名"
        rules[0].update(_pack="任意来源显示", _file="改名路径")
        after = engine.routes(objects, rules, [], "raw", machine_ids=status)["routes"]
        self.assertEqual(after, before)
        self.assertNotIn("path", after[0])
        self.assertNotIn("source", after[0]["steps"][0])

    def test_current_input_contracts_and_input_result_isolation(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects, rules, status = _objects(), [_rule()], _machines("first")
        rules[0]["_machineExtras"] = {
            "AdditionalConsumedItems": [{"ItemId": "382", "RequiredCount": 2}]
        }
        before = deepcopy((objects, rules, status))
        result = engine.routes(objects, rules, [], "raw", machine_ids=status)["routes"]
        result[0]["steps"][0]["fuels"].append(("176", 100))
        result[0]["extraCost"].append(("176", 100))
        self.assertEqual((objects, rules, status), before)
        again = engine.routes(objects, rules, [], "raw", machine_ids=status)["routes"]
        self.assertEqual(again[0]["steps"][0]["fuels"], [("382", 2)])
        for quality in (3, True, "0", None, 1.0):
            with self.subTest(quality=quality), self.assertRaises(ValueError):
                engine.step_options(
                    objects, rules, [], "raw", 20, machine_ids=status, quality=quality
                )["options"]
        with self.assertRaises(TypeError):
            engine.sale_price(objects, "raw", 20, artisan=1)


class ConditionalRouteContracts(unittest.TestCase):
    def test_mail_and_later_rule_are_disjoint_and_never_unconditional(self):
        from stardew_guide.domain.crops import processing_routes as engine

        first, later = _rule("conditional"), _rule("later", output="final")
        first["Triggers"][0]["Condition"] = "PLAYER_HAS_MAIL Current native.flag Any"
        result = engine.routes(
            _objects(), [first, later], [], "raw", machine_ids={"first"}
        )
        self.assertEqual(
            result["conditionCoverage"],
            {"status": "complete", "unresolved": []},
        )
        routes = result["routes"]
        self.assertEqual(
            [(row["final"], row["conditionStatus"]) for row in routes],
            [("mid", "conditional"), ("final", "conditional")],
        )
        self.assertEqual(
            [row["requirements"][0]["expected"] for row in routes], [True, False]
        )
        self.assertEqual(
            [row["requirements"][0]["mailId"] for row in routes],
            ["native.flag", "native.flag"],
        )
        self.assertEqual(
            routes[0]["requirements"][0]["id"], routes[1]["requirements"][0]["id"]
        )
        # With no unconditionally legal machine choice, neither maximum price
        # may become the automatic guaranteed outcome.
        from stardew_guide.domain.crops.processing_work import select_routes

        self.assertIsNone(
            select_routes({"raw": 1}, {"raw": routes}, {"raw": 20}, mode="best")[0][
                "routeIndex"
            ]
        )

    def test_unsupported_first_rule_blocks_guaranteed_fallback_and_exposes_evidence(
        self,
    ):
        from stardew_guide.domain.crops import processing_routes as engine

        first, later = _rule("unknown"), _rule("later", output="final")
        first["Triggers"][0]["Condition"] = "UNSUPPORTED_NATIVE Input explicit"
        result = engine.routes(
            _objects(), [first, later], [], "raw", machine_ids={"first"}
        )
        self.assertEqual(result["routes"], [])
        self.assertEqual(result["conditionCoverage"]["status"], "partial")
        (issue,) = result["conditionCoverage"]["unresolved"]
        self.assertEqual(
            (
                issue["machineId"],
                issue["ruleId"],
                issue["inputItemId"],
                issue["stage"],
                issue["query"],
                issue["reasonId"],
                issue["sourceRef"],
            ),
            (
                "first",
                "unknown",
                "raw",
                "trigger",
                "UNSUPPORTED_NATIVE Input explicit",
                "unsupported-native-condition",
                ("machine", 0),
            ),
        )
        first["Triggers"][0]["Condition"] = (
            "ITEM_ID Input different, UNSUPPORTED_NATIVE Input explicit"
        )
        result = engine.routes(
            _objects(), [first, later], [], "raw", machine_ids={"first"}
        )
        self.assertEqual(
            [(row["final"], row["conditionStatus"]) for row in result["routes"]],
            [("final", "unconditional")],
        )
        self.assertEqual(result["conditionCoverage"]["status"], "complete")

    def test_output_priority_and_trigger_batch_counts_keep_native_scope(self):
        from stardew_guide.domain.crops import processing_routes as engine

        rule = _rule()
        rule["Triggers"] = [
            {
                "Id": "mail",
                "RequiredItemId": "raw",
                "RequiredCount": 2,
                "Condition": "PLAYER_HAS_MAIL Current native.flag Any",
            },
            {"Id": "otherwise", "RequiredItemId": "raw", "RequiredCount": 5},
        ]
        values = engine.step_options(
            _objects(), [rule], [], "raw", 20, machine_ids={"first"}
        )["options"]
        self.assertEqual([value["input"] for value in values], [2, 5])
        self.assertEqual(
            [value["requirements"][0]["expected"] for value in values], [True, False]
        )
        rule = _rule()
        rule["OutputItem"] = [
            {
                "Id": "conditional",
                "ItemId": "mid",
                "Condition": "PLAYER_HAS_MAIL Current native.flag Any",
            },
            {"Id": "otherwise", "ItemId": "final"},
        ]
        values = engine.step_options(
            _objects(), [rule], [], "raw", 20, machine_ids={"first"}
        )["options"]
        self.assertEqual(
            [
                (value["output"], value["requirements"][0]["expected"])
                for value in values
            ],
            [("mid", True), ("final", False)],
        )

    def test_flavor_kind_and_native_identity_are_separate(self):
        from stardew_guide.domain.crops import processing_routes as engine

        objects = _objects()
        for native, kind in [
            ("348", "Wine"),
            ("350", "Juice"),
            ("344", "Jelly"),
            ("342", "Pickle"),
            ("DriedMushrooms", "DriedMushroom"),
        ]:
            objects[native] = {"Name": "Native object", "Price": 25, "Category": -26}
            rule = _rule(output="unused")
            rule["OutputItem"] = [{"ItemId": "FLAVORED_ITEM " + kind + " DROP_IN_ID"}]
            (value,) = engine.step_options(
                objects, [rule], [], "raw", 20, machine_ids={"first"}
            )["options"]
            self.assertEqual(
                (value["output"], value["flavorKind"], value["preserve"]),
                (native, kind, "raw"),
            )
            self.assertEqual(value["conditionStatus"], "unconditional")
            self.assertEqual(value["requirements"], [])
        self.assertFalse(
            {"Wine", "Juice", "Jelly", "Pickles", "DriedMushroom"} & set(objects)
        )

    def test_compound_precedence_covers_each_legal_mail_case_once(self):
        from stardew_guide.domain.crops import processing_routes as engine

        first, later = _rule("both"), _rule("otherwise", output="final")
        first["Triggers"][0]["Condition"] = (
            "PLAYER_HAS_MAIL Current flag.a Any, PLAYER_HAS_MAIL Current flag.b Any"
        )
        rows = engine.step_options(
            _objects(), [first, later], [], "raw", 20, machine_ids={"first"}
        )["options"]
        for a, b in [(False, False), (False, True), (True, False), (True, True)]:
            flags = {"flag.a": a, "flag.b": b}
            selected = [
                row
                for row in rows
                if all(
                    flags[value["mailId"]] == value["expected"]
                    for value in row["requirements"]
                )
            ]
            self.assertEqual(
                [row["output"] for row in selected], ["mid" if a and b else "final"]
            )
            self.assertTrue(
                all(row["conditionStatus"] == "conditional" for row in selected)
            )

    def test_nonplacement_and_native_seed_workflow_have_explicit_other_owners(self):
        from stardew_guide.domain.crops import processing_routes as engine

        day = _rule()
        day["Triggers"][0]["Trigger"] = "DayUpdate"
        day["Triggers"][0]["Condition"] = "UNSUPPORTED_NATIVE location"
        self.assertEqual(
            engine.step_options(
                _objects(), [day], [], "raw", 20, machine_ids={"first"}
            ),
            {"options": [], "unresolved": []},
        )
        seed = _rule(machine="25")
        seed["Id"] = "Default"
        seed["OutputItem"] = [
            {"OutputMethod": "StardewValley.Object, Stardew Valley: OutputSeedMaker"}
        ]
        self.assertEqual(
            engine.step_options(_objects(), [seed], [], "raw", 20, machine_ids={"25"}),
            {"options": [], "unresolved": []},
        )
        seed["OutputItem"][0]["OutputMethod"] = "Unregistered.Native: UnknownOutput"
        with self.assertRaisesRegex(ValueError, "Missing native crop route output"):
            engine.step_options(_objects(), [seed], [], "raw", 20, machine_ids={"25"})

    def test_same_version_native_peach_recipe_has_independent_values_and_condition(
        self,
    ):
        import json

        from stardew_guide.domain.crops import processing_routes as engine

        source = WORK / "data_sources/assets/content"
        machines = json.loads((source / "Data_Machines.json").read_text("utf-8-sig"))
        objects = json.loads((source / "Data_Objects.json").read_text("utf-8-sig"))
        machine = machines["(BC)13"]
        native = deepcopy(
            next(
                row
                for row in machine["OutputRules"]
                if row["Id"] == "MadDog.HashtagBearFam_FerskenPeachHoney"
            )
        )
        self.assertEqual(
            native["Triggers"][0]["Condition"],
            "PLAYER_HAS_MAIL Current SigMansplainsHoney Any",
        )
        self.assertEqual(
            native["OutputItem"][0]["ItemId"],
            "(O)MadDog.HashtagBearFam_FerskenPeach_Honey",
        )
        self.assertEqual(
            (
                native["OutputItem"][0]["MinStack"],
                native["OutputItem"][0]["MaxStack"],
                native["MinutesUntilReady"],
            ),
            (3, 6, 90),
        )
        native.update(
            _machine="(BC)13",
            _machineExtras={
                "AdditionalConsumedItems": machine["AdditionalConsumedItems"]
            },
            DaysUntilReady=None,
        )
        value = engine.routes(
            objects,
            [native],
            [],
            "MadDog.HashtagBearFam_FerskenPeach",
            machine_ids={"13"},
        )["routes"][0]
        self.assertEqual(
            (
                value["steps"][0]["price"],
                value["outputCount"],
                value["rawCount"],
                value["gross"],
                value["fuelCost"],
                value["net"],
                value["workload"],
            ),
            (350, 4.5, 1, 2205, 15, 2190, 0.05625),
        )
        self.assertEqual(value["conditionStatus"], "conditional")
        self.assertEqual(
            (value["requirements"][0]["kind"], value["requirements"][0]["mailId"]),
            ("player-mail", "SigMansplainsHoney"),
        )


if __name__ == "__main__":
    unittest.main()
