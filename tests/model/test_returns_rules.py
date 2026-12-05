"""Independent harvest-return contracts with no captured product as oracle."""

import copy
import subprocess
import sys
import unittest
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


class ReturnsRuleContracts(unittest.TestCase):
    def test_fresh_import_and_actual_calls_read_no_data_or_environment(self):
        script = r"""
import sys
import os
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Return rules must not read application data or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import returns

    assert (
        returns.require_kind_id({"kindId": "crop", "kind": "arbitrary display"})
        == "crop"
    )
    assert returns.harvest_count("crop", growth=7, regrow=0) == 3
    assert returns.harvest_count("fruit-tree", growth=0, regrow=0) == 28
    value = returns.evaluate(
        {"a": 1, "b": 1, "c": 1},
        {"a": 1e16, "b": 1.0, "c": 1.0},
        {"a": [], "b": [], "c": []},
        crop=True,
        growth=1,
        regrow=0,
        harvests=1,
        seed_cost=0,
    )
    assert value["perHarvestBest"] == 10000000000000002.0
    assert value["seasonBestNet"] == 10000000000000002.0
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.build.stages.compute",
        "stardew_guide.data.content_packs_crops",
        "stardew_guide.render.planting_methods",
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

    def test_current_kind_ids_ignore_conflicting_or_missing_display_labels(self):
        from stardew_guide.domain.crops import returns

        for identifier in ("crop", "fruit-tree", "bush"):
            for display in ("作物", "果树", "灌木", "arbitrary translation", None):
                with self.subTest(identifier=identifier, display=display):
                    record = {"kindId": identifier, "kind": display}
                    original = copy.deepcopy(record)
                    self.assertEqual(returns.require_kind_id(record), identifier)
                    self.assertEqual(record, original)
            self.assertEqual(
                returns.require_kind_id({"kindId": identifier}), identifier
            )

    def test_missing_or_invalid_kind_ids_fail_without_label_fallback(self):
        from stardew_guide.domain.crops import returns

        for record in ({}, {"kind": "作物"}, None, [], "crop"):
            with (
                self.subTest(record=record),
                self.assertRaisesRegex(ValueError, "explicit kindId"),
            ):
                returns.require_kind_id(record)
        for invalid in (
            None,
            True,
            False,
            0,
            1,
            "",
            "作物",
            "tree",
            "Crop",
            " crop",
            "crop ",
            [],
            {},
            float("nan"),
        ):
            with (
                self.subTest(invalid=invalid),
                self.assertRaisesRegex(ValueError, "kindId must be"),
            ):
                returns.require_kind_id({"kindId": invalid, "kind": "作物"})

    def test_crop_calendar_boundaries_and_nonregrowing_sentinel(self):
        from stardew_guide.domain.crops import returns

        for growth, regrow, expected in [
            (1, -1, 27),
            (7, 0, 3),
            (14, -1, 1),
            (27, 0, 1),
            (28, 0, 0),
            (14, 4, 4),
            (27, 1, 1),
            (28, 1, 0),
            (32, 4, 0),
        ]:
            with self.subTest(growth=growth, regrow=regrow):
                self.assertEqual(
                    returns.harvest_count("crop", growth=growth, regrow=regrow),
                    expected,
                )

    def test_explicit_woody_roles_use_mature_days_or_supplied_dates(self):
        from stardew_guide.domain.crops import returns

        self.assertEqual(returns.harvest_count("fruit-tree", growth=99, regrow=0), 28)
        self.assertEqual(
            returns.harvest_count("bush", growth=99, regrow=0, dates=[15, 16, 17]), 3
        )
        self.assertEqual(returns.harvest_count("bush", growth=0, regrow=0, dates=[]), 0)
        for role in ("作物", "tree", None, 1):
            with self.subTest(role=role), self.assertRaises(ValueError):
                returns.harvest_count(role, growth=7, regrow=0)

    def test_mixed_yields_and_exact_operation_order(self):
        from stardew_guide.domain.crops import returns

        value = returns.evaluate(
            {"a": 2, "b": 0.5},
            {"a": 10, "b": 20},
            {"a": [15, 12], "b": []},
            crop=True,
            growth=7,
            regrow=0,
            harvests=3,
            seed_cost=4,
        )
        self.assertEqual(
            value,
            {
                "perHarvestDirect": 30.0,
                "perHarvestBest": 40.0,
                "yield": 2.5,
                "harvests": 3,
                "seasonRawGross": 90.0,
                "seasonBestGross": 120.0,
                "seasonRawNet": 78.0,
                "seasonBestNet": 108.0,
                "stableGross": 5.7142857142857135,
                "stableNet": 5.142857142857142,
            },
        )
        self.assertNotEqual(value["stableNet"], 36 / 7)
        self.assertEqual(
            list(value),
            [
                "perHarvestDirect",
                "perHarvestBest",
                "yield",
                "harvests",
                "seasonRawGross",
                "seasonBestGross",
                "seasonRawNet",
                "seasonBestNet",
                "stableGross",
                "stableNet",
            ],
        )

    def test_regrowth_pays_one_seed_and_has_no_continuing_seed_expense(self):
        from stardew_guide.domain.crops import returns

        value = returns.evaluate(
            {"a": 1},
            {"a": 10},
            {"a": [15]},
            crop=True,
            growth=14,
            regrow=4,
            harvests=4,
            seed_cost=20,
        )
        self.assertEqual(
            (
                value["seasonRawGross"],
                value["seasonBestGross"],
                value["seasonRawNet"],
                value["seasonBestNet"],
                value["stableNet"],
            ),
            (40, 60, 20, 40, 3.75),
        )

    def test_unknown_cost_retains_null_season_and_known_regrowth_return(self):
        from stardew_guide.domain.crops import returns

        for regrow, stable in [(0, None), (4, 3.75)]:
            for harvests in (0, 3):
                with self.subTest(regrow=regrow, harvests=harvests):
                    value = returns.evaluate(
                        {"a": 1},
                        {"a": 10},
                        {"a": [15]},
                        crop=True,
                        growth=7,
                        regrow=regrow,
                        harvests=harvests,
                        seed_cost=None,
                    )
                    self.assertIsNone(value["seasonRawNet"])
                    self.assertIsNone(value["seasonBestNet"])
                    self.assertEqual(value["stableNet"], stable)

    def test_zero_harvest_still_accounts_for_one_planted_seed(self):
        from stardew_guide.domain.crops import returns

        for regrow in (0, 4):
            with self.subTest(regrow=regrow):
                value = returns.evaluate(
                    {"a": 1},
                    {"a": 10},
                    {"a": [15]},
                    crop=True,
                    growth=28,
                    regrow=regrow,
                    harvests=0,
                    seed_cost=8,
                )
                self.assertEqual(
                    (
                        value["seasonRawGross"],
                        value["seasonBestGross"],
                        value["seasonRawNet"],
                        value["seasonBestNet"],
                    ),
                    (0, 0, -8, -8),
                )
        self.assertEqual(value["stableNet"], 3.75)

    def test_zero_acquisition_cost_is_a_known_value(self):
        from stardew_guide.domain.crops import returns

        value = returns.evaluate(
            {"a": 1},
            {"a": 10},
            {"a": [15]},
            crop=True,
            growth=3,
            regrow=0,
            harvests=9,
            seed_cost=0,
        )
        self.assertEqual(
            (value["seasonRawNet"], value["seasonBestNet"], value["stableNet"]),
            (90, 135, 5.0),
        )

    def test_woody_returns_ignore_initial_unknown_or_positive_purchase_cost(self):
        from stardew_guide.domain.crops import returns

        for harvests, raw_gross, best_gross, stable in [
            (28, 560, 840, 30.0),
            (7, 140, 210, 7.5),
            (0, 0, 0, 0.0),
        ]:
            for cost in (None, 500):
                with self.subTest(harvests=harvests, cost=cost):
                    value = returns.evaluate(
                        {"a": 1},
                        {"a": 20},
                        {"a": [30]},
                        crop=False,
                        growth=None,
                        regrow=None,
                        harvests=harvests,
                        seed_cost=cost,
                    )
                    self.assertEqual(
                        (
                            value["seasonRawNet"],
                            value["seasonBestNet"],
                            value["stableNet"],
                        ),
                        (raw_gross, best_gross, stable),
                    )

    def test_builtin_sum_preserves_float_and_mixed_integer_contracts(self):
        from stardew_guide.domain.crops import returns

        yields = {"a": 1, "b": 1, "c": 1}
        nets = {"a": [], "b": [], "c": []}
        for small, expected in [(1.0, 10000000000000002.0), (1, 1e16)]:
            with self.subTest(small_type=type(small)):
                value = returns.evaluate(
                    yields,
                    {"a": 1e16, "b": small, "c": small},
                    nets,
                    crop=True,
                    growth=1,
                    regrow=0,
                    harvests=1,
                    seed_cost=0,
                )
                self.assertEqual(value["perHarvestDirect"], expected)
                self.assertEqual(value["perHarvestBest"], expected)
                self.assertEqual(value["yield"], 3)
                self.assertIs(type(value["yield"]), int)

    def test_raw_first_ties_preserve_integer_or_float_values(self):
        from stardew_guide.domain.crops import returns

        for raw, net, expected_type in [(10, 10.0, int), (10.0, 10, float)]:
            with self.subTest(raw_type=type(raw)):
                value = returns.evaluate(
                    {"a": 1},
                    {"a": raw},
                    {"a": [net, 5]},
                    crop=True,
                    growth=1,
                    regrow=0,
                    harvests=1,
                    seed_cost=0,
                )
                self.assertEqual(value["perHarvestBest"], 10)
                self.assertIs(type(value["perHarvestBest"]), expected_type)

    def test_all_profession_and_bear_price_inputs_remain_explicit(self):
        from stardew_guide.domain.crops import prices, returns

        data = {"objects": {"410": {"category": -79}, "402": {"category": -80}}}
        yields = {"410": 0.5, "402": 0.25}
        for mode, raw_expected, best_expected, route_net in [
            ("none", 22.5, 147.5, 270),
            ("nonartisan", 24.75, 150.75, 274),
            ("artisan", 24.75, 200.75, 374),
            ("rancher", 22.5, 147.5, 270),
        ]:
            for bear in (False, True):
                with self.subTest(mode=mode, bear=bear):
                    raw = {
                        item: prices.sell(data, item, base, mode, bear=bear)
                        for item, base in [("410", 20), ("402", 50)]
                    }
                    value = returns.evaluate(
                        yields,
                        raw,
                        {"410": [route_net], "402": []},
                        crop=True,
                        growth=7,
                        regrow=0,
                        harvests=3,
                        seed_cost=5,
                    )
                    self.assertEqual(
                        value["perHarvestDirect"],
                        raw_expected
                        + (
                            (22 if mode in ("nonartisan", "artisan") else 20)
                            if bear
                            else 0
                        ),
                    )
                    self.assertEqual(value["perHarvestBest"], best_expected)
                    self.assertEqual(value["seasonBestNet"], 3 * best_expected - 15)

    def test_inputs_are_unmodified_and_current_fields_are_required(self):
        from stardew_guide.domain.crops import returns

        yields, raw, nets = {"a": 2}, {"a": 10}, {"a": [15, 15]}
        before = copy.deepcopy((yields, raw, nets))
        value = returns.evaluate(
            yields, raw, nets, crop=True, growth=7, regrow=0, harvests=3, seed_cost=4
        )
        value["perHarvestBest"] = -1
        self.assertEqual((yields, raw, nets), before)
        for field in (None, 0, 1, "crop"):
            with self.subTest(crop=field), self.assertRaises(TypeError):
                returns.evaluate(
                    yields,
                    raw,
                    nets,
                    crop=field,
                    growth=7,
                    regrow=0,
                    harvests=3,
                    seed_cost=4,
                )
        for missing_raw, missing_nets in [({}, nets), (raw, {})]:
            with (
                self.subTest(raw=missing_raw, nets=missing_nets),
                self.assertRaises(KeyError),
            ):
                returns.evaluate(
                    yields,
                    missing_raw,
                    missing_nets,
                    crop=True,
                    growth=7,
                    regrow=0,
                    harvests=3,
                    seed_cost=4,
                )

    def test_invalid_numbers_are_rejected_without_coercing_legal_values(self):
        from stardew_guide.domain.crops import returns

        kwargs = {
            "crop": True,
            "growth": 7,
            "regrow": -1,
            "harvests": 3,
            "seed_cost": 4,
        }
        for field, invalids in [
            ("harvests", [True, -1, 1.0, "1", None]),
            ("growth", [True, 0, -1, 7.0, "7", None]),
            ("regrow", [True, 0.0, "0", None]),
            ("seed_cost", [True, -1, float("nan"), float("inf"), "4"]),
        ]:
            for invalid in invalids:
                with (
                    self.subTest(field=field, invalid=invalid),
                    self.assertRaises((TypeError, ValueError)),
                ):
                    returns.evaluate(
                        {"a": 1}, {"a": 10}, {"a": [15]}, **{**kwargs, field: invalid}
                    )
        for field in ("yield", "raw", "net"):
            invalids = [True, float("nan"), float("inf"), float("-inf"), "1", None]
            if field != "net":
                invalids.append(-1)
            for invalid in invalids:
                with (
                    self.subTest(field=field, invalid=invalid),
                    self.assertRaises(ValueError),
                ):
                    returns.evaluate(
                        {"a": invalid if field == "yield" else 1},
                        {"a": invalid if field == "raw" else 10},
                        {"a": [invalid if field == "net" else 15]},
                        **kwargs,
                    )
        value = returns.evaluate({"a": 0}, {"a": 0}, {"a": [-10]}, **kwargs)
        self.assertEqual(
            (value["perHarvestDirect"], value["perHarvestBest"], value["yield"]),
            (0, 0, 0),
        )
        self.assertIs(type(value["perHarvestBest"]), int)


if __name__ == "__main__":
    unittest.main()
