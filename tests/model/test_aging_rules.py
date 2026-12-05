"""Independent crop iridium-reference arithmetic without captured outputs."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def route(final="348", **values):
    return {
        "final": final,
        "disabled": False,
        "conditionStatus": "unconditional",
        "steps": [{"price": 100}],
        "outputCount": 2,
        "rawCount": 4,
        "gross": 280,
        "fuelCost": 12,
        **values,
    }


def rule(item="custom", multiplier="4", *, machine="(BC)163"):
    return {
        "_machine": machine,
        "Triggers": [{"RequiredItemId": "(O)" + item}],
        "OutputItem": [{"CustomData": {"AgingMultiplier": multiplier}}],
    }


class AgingRuleContracts(unittest.TestCase):
    def test_fresh_import_and_actual_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Aging rules must not read files or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import aging

    route = {
        "final": "348",
        "disabled": False,
        "conditionStatus": "unconditional",
        "steps": [{"price": 100}],
        "outputCount": 2,
        "rawCount": 4,
        "gross": 280,
        "fuelCost": 12,
    }
    assert aging.evaluate(route, []) == {
        "days": 56,
        "gross": 560,
        "perRaw": 137.0,
        "extraPerCaskDay": 5.0,
        "rawCount": 4,
    }
    route["final"] = "custom"
    rules = [
        {
            "_machine": "(BC)163",
            "Triggers": [{"RequiredItemId": "(O)custom"}],
            "OutputItem": [{"CustomData": {"AgingMultiplier": "4"}}],
        }
    ]
    assert aging.evaluate(route, rules)["days"] == 14
assert (
    not {
        "stardew_guide.build.stages.compute",
        "stardew_guide.data.guide_context",
        "stardew_guide.data.machine_data",
        "stardew_guide.data.content_packs_crops",
        "stardew_guide.build.stages.report",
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

    def test_reference_fallbacks_and_result_field_order(self):
        from stardew_guide.domain.crops import aging

        for final, days in [("348", 56), ("346", 28), ("303", 34), ("459", 28)]:
            with self.subTest(final=final):
                value = aging.evaluate(route(final), [])
                self.assertEqual(value["days"], days)
                self.assertEqual(
                    (value["gross"], value["perRaw"], value["rawCount"]),
                    (560, 137.0, 4),
                )
                self.assertEqual(value["extraPerCaskDay"], 280 / days)
                self.assertEqual(
                    list(value),
                    ["days", "gross", "perRaw", "extraPerCaskDay", "rawCount"],
                )
        self.assertIsNone(aging.evaluate(route("not-aged"), []))

    def test_explicit_machine_and_item_identity_without_display_aliases(self):
        from stardew_guide.domain.crops import aging

        self.assertEqual(aging.evaluate(route("custom"), [rule()])["days"], 14)
        self.assertEqual(
            aging.evaluate(route("custom"), [rule(machine="163")])["days"], 14
        )
        self.assertIsNone(aging.evaluate(route("custom"), [rule(machine="(BC)12")]))
        self.assertIsNone(aging.evaluate(route("custom"), [rule("different")]))
        # The native Wine ID closes directly to the source cask rule.
        self.assertEqual(aging.evaluate(route(), [rule("348", "4")])["days"], 14)
        tags_only = {
            "_machine": "(BC)163",
            "Triggers": [{"RequiredTags": ["id_o_custom"]}],
            "OutputItem": [{"CustomData": {"AgingMultiplier": "4"}}],
        }
        self.assertIsNone(aging.evaluate(route("custom"), [tags_only]))

    def test_last_matching_rule_overrides_earlier_rate_in_source_order(self):
        from stardew_guide.domain.crops import aging

        self.assertEqual(
            aging.evaluate(
                route("custom"), [rule(multiplier="2"), rule(multiplier="4")]
            )["days"],
            14,
        )
        self.assertEqual(
            aging.evaluate(
                route("custom"), [rule(multiplier="4"), rule(multiplier="2")]
            )["days"],
            28,
        )
        self.assertEqual(
            aging.evaluate(
                route("custom"), [rule(multiplier="0"), rule(multiplier="2")]
            )["days"],
            28,
        )
        self.assertEqual(aging.evaluate(route("348"), [rule("348", "4")])["days"], 14)

    def test_first_output_and_missing_multiplier_default_are_deliberate(self):
        from stardew_guide.domain.crops import aging

        current = rule()
        current["OutputItem"] = [{}, {"CustomData": {"AgingMultiplier": "99"}}]
        self.assertEqual(aging.evaluate(route("custom"), [current])["days"], 56)
        current["OutputItem"][0] = {"CustomData": {}}
        self.assertEqual(aging.evaluate(route("custom"), [current])["days"], 56)

    def test_batch_counts_raw_inputs_and_fuel_are_separate(self):
        from stardew_guide.domain.crops import aging

        self.assertEqual(
            aging.evaluate(route(), []),
            {
                "days": 56,
                "gross": 560,
                "perRaw": 137.0,
                "extraPerCaskDay": 5.0,
                "rawCount": 4,
            },
        )
        fractional = route(
            outputCount=1.5, rawCount=2, gross=2, fuelCost=1, steps=[{"price": 1}]
        )
        value = aging.evaluate(fractional, [])
        self.assertEqual(
            (value["gross"], value["perRaw"], value["extraPerCaskDay"]),
            (3.0, 1.0, 1 / 56),
        )
        self.assertIs(type(value["gross"]), float)

    def test_epsilon_truncation_happens_before_multiplying_output_quantity(self):
        from stardew_guide.domain.crops import aging

        value = aging.evaluate(
            route(
                steps=[{"price": 45}], outputCount=3, rawCount=2, fuelCost=8, gross=180
            ),
            [],
        )
        self.assertEqual((value["gross"], value["perRaw"]), (378, 185.0))
        self.assertEqual(value["extraPerCaskDay"], 198 / 56)
        self.assertIs(type(value["gross"]), int)

    def test_pale_ale_ceil_and_reference_ordinary_susan_prices(self):
        from stardew_guide.domain.crops import aging

        for final, price, old_gross, days, expected in [
            ("346", 200, 280, 28, 560),
            ("346", 300, 420, 28, 840),
            ("303", 300, 420, 34, 840),
            ("303", 450, 630, 34, 1260),
        ]:
            with self.subTest(final=final, price=price):
                value = aging.evaluate(
                    route(
                        final,
                        steps=[{"price": price}],
                        outputCount=1.0,
                        rawCount=1.0,
                        fuelCost=0,
                        gross=old_gross,
                    ),
                    [],
                )
                self.assertEqual(
                    (value["days"], value["gross"], value["perRaw"]),
                    (days, expected, expected),
                )
                self.assertEqual(
                    value["extraPerCaskDay"], (expected - old_gross) / days
                )

    def test_disabled_or_final_zero_multiplier_is_not_an_aging_plan(self):
        from stardew_guide.domain.crops import aging

        self.assertIsNone(aging.evaluate({"final": "Wine", "disabled": True}, []))
        self.assertIsNone(aging.evaluate(route("custom"), [rule(multiplier="0")]))
        self.assertIsNone(aging.evaluate(route(), [rule("348", 0)]))

    def test_invalid_multipliers_counts_and_amounts_fail_explicitly(self):
        from stardew_guide.domain.crops import aging

        for multiplier in (
            -1,
            "-1",
            float("nan"),
            "nan",
            float("inf"),
            "inf",
            True,
            None,
            "unknown",
        ):
            with self.subTest(multiplier=multiplier), self.assertRaises(ValueError):
                aging.evaluate(route("custom"), [rule(multiplier=multiplier)])
        for field in ("outputCount", "rawCount"):
            for amount in (0, -1, True, None, "2", float("nan"), float("inf")):
                with (
                    self.subTest(field=field, amount=amount),
                    self.assertRaises(ValueError),
                ):
                    aging.evaluate(route(**{field: amount}), [])
        for field in ("gross", "fuelCost"):
            for amount in (-1, True, None, "2", float("nan"), float("inf")):
                with (
                    self.subTest(field=field, amount=amount),
                    self.assertRaises(ValueError),
                ):
                    aging.evaluate(route(**{field: amount}), [])
        for price in (-1, True, None, "2", float("nan"), float("inf")):
            with self.subTest(price=price), self.assertRaises(ValueError):
                aging.evaluate(route(steps=[{"price": price}]), [])

    def test_current_required_shapes_fail_without_alternate_fields(self):
        from stardew_guide.domain.crops import aging

        for invalid in (0, 1, None, "false"):
            with self.subTest(disabled=invalid), self.assertRaises(TypeError):
                aging.evaluate(route(disabled=invalid), [])
        for final in ("", " ", None, 1):
            with self.subTest(final=final), self.assertRaises(ValueError):
                aging.evaluate(route(final), [])
        for steps in ([], None, [1]):
            with self.subTest(steps=steps), self.assertRaises(ValueError):
                aging.evaluate(route(steps=steps), [])
        for output in ([], None, [1]):
            invalid = rule()
            invalid["OutputItem"] = output
            with self.subTest(output=output), self.assertRaises(ValueError):
                aging.evaluate(route("custom"), [invalid])
        for field in ("outputCount", "rawCount", "gross", "fuelCost"):
            invalid = route()
            del invalid[field]
            with self.subTest(field=field), self.assertRaises(KeyError):
                aging.evaluate(invalid, [])

    def test_inputs_and_outputs_are_independent_of_names_paths_and_sources(self):
        from stardew_guide.domain.crops import aging

        current = route("custom", name="名称", path="任意显示路径")
        rules = [rule()]
        before = deepcopy((current, rules))
        value = aging.evaluate(current, rules)
        value["gross"] = -1
        current["name"], current["path"] = "translated", "different"
        rules[0]["_source"] = "display-only provenance"
        again = aging.evaluate(current, rules)
        self.assertEqual((again["days"], again["gross"]), (14, 560))
        current["name"], current["path"] = before[0]["name"], before[0]["path"]
        rules[0].pop("_source")
        self.assertEqual((current, rules), before)

    def test_conditional_or_unresolved_products_are_not_automatic_aging_recommendations(
        self,
    ):
        from stardew_guide.domain.crops import aging

        for status in ["conditional", "unsupported"]:
            self.assertIsNone(aging.evaluate(route(conditionStatus=status), []))


if __name__ == "__main__":
    unittest.main()
