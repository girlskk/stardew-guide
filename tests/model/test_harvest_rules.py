"""Independent per-harvest expectations, without compute or source adapters."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.crops.harvest import bush_dates, evaluate

WORK = Path(__file__).resolve().parents[2]


def crop(**values):
    return {
        "HarvestItemId": "produce",
        "DaysInPhase": [1, 2, 1],
        "RegrowDays": -1,
        "HarvestMinStack": 1,
        "HarvestMaxStack": 1,
        "ExtraHarvestChance": 0,
        "HarvestMaxIncreasePerFarmingLevel": 0,
        **values,
    }


def drop(item="other", **values):
    return {"ItemId": "(O)" + item, "MinStack": -1, "MaxStack": -1, **values}


def extension(*drops, phase="3", **values):
    return {
        "YieldOverrides": {
            phase: {"IgnoreDefaultDrops": False, "Drops": list(drops), **values}
        }
    }


def early_inputs():
    return (
        crop(HarvestItemId="Cornucopia_BeanSprouts", DaysInPhase=[1, 2, 1, 1, 1]),
        {
            "YieldOverrides": {
                "1": {
                    "IgnoreDefaultDrops": True,
                    "RegrowDays": -1,
                    "NewPhase": -1,
                    "Drops": [
                        drop("Cornucopia_BeanSprouts"),
                        drop("Cornucopia_BeanSprouts", PerItemCondition="RANDOM 0.7"),
                        drop("Cornucopia_BeanSprouts", PerItemCondition="RANDOM 0.3"),
                    ],
                },
                "5": {
                    "IgnoreDefaultDrops": False,
                    "RegrowDays": -1,
                    "NewPhase": -1,
                    "Drops": [
                        drop("Cornucopia_MungBeans"),
                        drop("Cornucopia_MungBeans", PerItemCondition="RANDOM 0.5"),
                    ],
                },
            }
        },
    )


CATEGORIES = {
    "seed": -74,
    "produce": -75,
    "other": -79,
    "last": -80,
    "Cornucopia_MungBeans": -74,
    "Cornucopia_BeanSprouts": -75,
}


def facts(
    value=None, extra=None, *, seed="seed", categories=None, level=10, early=False
):
    return evaluate(
        seed,
        crop() if value is None else value,
        extra,
        object_categories=CATEGORIES if categories is None else categories,
        farming_level=level,
        early=early,
    )


class HarvestRuleContracts(unittest.TestCase):
    def test_fresh_import_and_real_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Harvest rules must not read files or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops.harvest import evaluate, bush_dates

    c = {
        "HarvestItemId": "produce",
        "DaysInPhase": [1, 2, 1],
        "HarvestMinStack": 2,
        "HarvestMaxStack": 4,
        "ExtraHarvestChance": 0.2,
    }
    value = evaluate(
        "seed",
        c,
        None,
        object_categories={"produce": -75},
        farming_level=10,
        early=False,
    )
    assert value == {
        "item": "produce",
        "growth": 4,
        "regrow": -1,
        "yields": {"produce": 3.25},
        "bonusSeeds": 0,
    }
    assert bush_dates("DAY_OF_MONTH 3 12 28") == [3, 12, 28]
assert (
    not {
        "stardew_guide.build.stages.compute",
        "stardew_guide.data.guide_context",
        "stardew_guide.data.vanilla_support",
        "stardew_guide.data.planting_acquisition",
        "stardew_guide.render.farming_professions",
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

    def test_explicit_result_order_defaults_and_real_id_shapes(self):
        value = facts({"HarvestItemId": "(O)produce", "DaysInPhase": [1, 2, 1]})
        self.assertEqual(
            value,
            {
                "item": "produce",
                "growth": 4,
                "regrow": -1,
                "yields": {"produce": 1.0},
                "bonusSeeds": 0,
            },
        )
        self.assertEqual(
            list(value), ["item", "growth", "regrow", "yields", "bonusSeeds"]
        )
        self.assertIs(type(value["yields"]["produce"]), float)

    def test_bush_source_dates_keep_current_calendar_and_source_order(self):
        self.assertEqual(bush_dates(None), list(range(1, 29)))
        self.assertEqual(bush_dates(""), list(range(1, 29)))
        self.assertEqual(bush_dates("DAY_OF_MONTH even"), list(range(2, 29, 2)))
        self.assertEqual(bush_dates("DAY_OF_MONTH 28 3 3"), [28, 3, 3])
        # Captured raspberry includes a second, beyond-month harvest window.
        raspberry = "DAY_OF_MONTH 22 23 24 25 26 27 28 50 51 52 53 54 55 56"
        self.assertEqual(bush_dates(raspberry), [22, 23, 24, 25, 26, 27, 28])
        self.assertEqual(bush_dates("DAY_OF_MONTH 29 56"), [])
        first = bush_dates(None)
        first.clear()
        self.assertEqual(len(bush_dates(None)), 28)

    def test_unsupported_bush_source_dates_never_become_daily(self):
        for condition in (
            " ",
            "even",
            "YEAR 2",
            "DAY_OF_MONTH nevereven",
            "DAY_OF_MONTH",
            "DAY_OF_MONTH 0",
            "DAY_OF_MONTH 2.5",
            "DAY_OF_MONTH -1",
            "DAY_OF_MONTH even, YEAR 2",
            True,
            1,
            [],
        ):
            with self.subTest(condition=condition), self.assertRaises(ValueError):
                bush_dates(condition)

    def test_minimum_maximum_level_floor_and_captured_zero_stacks(self):
        self.assertEqual(
            facts(crop(HarvestMinStack=0, HarvestMaxStack=0))["yields"],
            {"produce": 1.0},
        )
        self.assertEqual(
            facts(crop(HarvestMinStack=4, HarvestMaxStack=1))["yields"],
            {"produce": 4.0},
        )
        self.assertEqual(
            facts(crop(HarvestMaxIncreasePerFarmingLevel=0.2))["yields"],
            {"produce": 2.0},
        )
        self.assertEqual(
            facts(crop(HarvestMaxIncreasePerFarmingLevel=0.1), level=5)["yields"],
            {"produce": 1.0},
        )
        self.assertEqual(
            facts(crop(HarvestMaxIncreasePerFarmingLevel=0.2), level=0)["yields"],
            {"produce": 1.0},
        )

    def test_geometric_extra_harvest_and_upper_probability_cap(self):
        self.assertEqual(
            facts(crop(ExtraHarvestChance=0.2))["yields"], {"produce": 1.25}
        )
        self.assertEqual(
            facts(crop(HarvestMinStack=4, ExtraHarvestChance=0.02))["yields"],
            {"produce": 4.020408163265306},
        )
        self.assertEqual(
            facts(crop(ExtraHarvestChance=0.03))["yields"],
            {"produce": 1.0309278350515463},
        )
        self.assertEqual(
            facts(crop(ExtraHarvestChance=0.9))["yields"],
            {"produce": 10.000000000000002},
        )
        self.assertEqual(
            facts(crop(ExtraHarvestChance=2))["yields"], {"produce": 10.000000000000002}
        )

    def test_ordered_drops_probabilities_seed_bonus_and_unknown_object(self):
        extra = extension(
            drop("other", PerItemCondition="RANDOM 0.1"),
            drop("seed", PerItemCondition="RANDOM 0.5"),
            drop("other", PerItemCondition="RANDOM 0.2"),
            drop("missing"),
            drop("last", MinStack=2, MaxStack=4),
            drop("seed", PerItemCondition="RANDOM 0.5"),
        )
        value = facts(extra=extra)
        self.assertEqual(
            value["yields"], {"produce": 1.0, "other": 0.30000000000000004, "last": 3.0}
        )
        self.assertEqual(list(value["yields"]), ["produce", "other", "last"])
        self.assertEqual(value["bonusSeeds"], 1.0)
        not_seed = facts(extra=extra, categories={**CATEGORIES, "seed": -75})
        self.assertEqual(not_seed["bonusSeeds"], 0)
        self.assertEqual(not_seed["yields"]["seed"], 1.0)

    def test_mature_phase_only_override_clear_and_regrow(self):
        extra = extension(drop("other"), IgnoreDefaultDrops=True, RegrowDays=4)
        extra["YieldOverrides"]["1"] = {
            "IgnoreDefaultDrops": True,
            "Drops": [drop("last", PerItemCondition="UNUSED_QUERY")],
        }
        self.assertEqual(
            facts(extra=extra),
            {
                "item": "produce",
                "growth": 4,
                "regrow": 4,
                "yields": {"other": 1.0},
                "bonusSeeds": 0,
            },
        )
        self.assertEqual(facts(extra=extension(IgnoreDefaultDrops=True))["yields"], {})

    def test_repeated_drop_accumulation_preserves_left_fold(self):
        extra = extension(
            drop("other", MinStack=10**16, MaxStack=10**16),
            drop("other"),
            drop("other"),
            IgnoreDefaultDrops=True,
        )
        self.assertEqual(facts(extra=extra)["yields"], {"other": 10000000000000000.0})

    def test_captured_bell_pepper_keeps_primary_and_three_native_extra_drops(self):
        items = [
            "Cornucopia_BellPepper",
            "Cornucopia_BellPepperYellow",
            "Cornucopia_BellPepperOrange",
            "Cornucopia_BellPepperGreen",
        ]
        value = facts(
            crop(HarvestItemId=items[0], DaysInPhase=[1, 2, 3, 2, 2], RegrowDays=4),
            extension(
                *(drop(item, PerItemCondition="RANDOM 0.1") for item in items[1:]),
                phase="5",
                RegrowDays=4,
            ),
            seed="Cornucopia_BellPepperSeeds",
            categories={item: -75 for item in items},
        )
        self.assertEqual(
            value,
            {
                "item": items[0],
                "growth": 10,
                "regrow": 4,
                "yields": {items[0]: 1.0, items[1]: 0.1, items[2]: 0.1, items[3]: 0.1},
                "bonusSeeds": 0,
            },
        )
        self.assertEqual(list(value["yields"]), items)

    def test_captured_mung_mature_and_early_are_distinct_plans(self):
        value, extra = early_inputs()
        mature = facts(value, extra, seed="Cornucopia_MungBeans")
        self.assertEqual(
            mature,
            {
                "item": "Cornucopia_BeanSprouts",
                "growth": 6,
                "regrow": -1,
                "yields": {"Cornucopia_BeanSprouts": 1.0},
                "bonusSeeds": 1.5,
            },
        )
        early = facts(value, extra, seed="Cornucopia_MungBeans", early=True)
        self.assertEqual(
            early,
            {
                "item": "Cornucopia_BeanSprouts",
                "growth": 1,
                "regrow": -1,
                "yields": {"Cornucopia_BeanSprouts": 2},
                "bonusSeeds": 0,
            },
        )
        self.assertIs(type(early["yields"]["Cornucopia_BeanSprouts"]), int)

    def test_early_requires_complete_current_evidence(self):
        value, extra = early_inputs()
        for mutation in (
            "timing",
            "termination",
            "probability",
            "item",
            "count",
            "drops",
        ):
            changed_crop, changed_extra = deepcopy(value), deepcopy(extra)
            rule = changed_extra["YieldOverrides"]["1"]
            if mutation == "timing":
                changed_crop["DaysInPhase"][0] = 2
            elif mutation == "termination":
                rule["NewPhase"] = 1
            elif mutation == "probability":
                rule["Drops"][1]["PerItemCondition"] = "RANDOM 0.5"
            elif mutation == "item":
                rule["Drops"][0]["ItemId"] = "(O)other"
            elif mutation == "count":
                rule["Drops"][0]["MinStack"] = 2
            else:
                rule["Drops"].pop()
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                facts(
                    changed_crop, changed_extra, seed="Cornucopia_MungBeans", early=True
                )
        with self.assertRaises(ValueError):
            facts(value, extra, seed="other", early=True)
        with self.assertRaises(ValueError):
            facts(value, None, seed="Cornucopia_MungBeans", early=True)

    def test_invalid_chances_and_unmodeled_conditions_are_rejected(self):
        for chance in (-0.1, True, ".2", None, float("nan"), float("inf")):
            with self.subTest(chance=chance), self.assertRaises(ValueError):
                facts(crop(ExtraHarvestChance=chance))
        for condition in (
            "RANDOM 0.5, YEAR 2",
            "YEAR 2",
            " RANDOM 0.5",
            "RANDOM -0.1",
            "RANDOM 1.1",
            "RANDOM nan",
            1,
            False,
        ):
            with self.subTest(condition=condition), self.assertRaises(ValueError):
                facts(extra=extension(drop(PerItemCondition=condition)))
        self.assertEqual(
            facts(extra=extension(drop(PerItemCondition="RANDOM 0")))["yields"][
                "other"
            ],
            0.0,
        )

    def test_native_suffix_is_not_a_derived_record(self):
        self.assertEqual(facts(seed="native__early"), facts(seed="native"))

    def test_explicit_axes_and_source_shapes_fail_instead_of_falling_back(self):
        for kwargs in (
            {"seed": "(O)seed"},
            {"early": 1},
            {"level": True},
            {"level": -1},
            {"categories": {}},
        ):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                facts(**kwargs)
        for value in (
            crop(HarvestItemId="(BC)produce"),
            crop(DaysInPhase=[]),
            crop(DaysInPhase=[0]),
            crop(DaysInPhase=[True]),
            crop(HarvestMinStack=1.0),
            crop(HarvestMaxIncreasePerFarmingLevel=-0.1),
        ):
            with self.subTest(value=value), self.assertRaises(ValueError):
                facts(value)
        with self.assertRaises(ValueError):
            facts(extra={"YieldOverrides": {"display-phase": {}}})
        with self.assertRaises(TypeError):
            evaluate("seed", crop(), None, object_categories=CATEGORIES)

    def test_inputs_and_results_are_fresh_without_display_dependencies(self):
        value, extra = early_inputs()
        categories = deepcopy(CATEGORIES)
        before = deepcopy((value, extra, categories))
        first = facts(value, extra, seed="Cornucopia_MungBeans", categories=categories)
        first["yields"]["Cornucopia_BeanSprouts"] = 999
        value["DisplayName"] = "arbitrary translation"
        extra["DisplayName"] = "arbitrary translation"
        again = facts(value, extra, seed="Cornucopia_MungBeans", categories=categories)
        self.assertEqual(again["yields"], {"Cornucopia_BeanSprouts": 1.0})
        value.pop("DisplayName")
        extra.pop("DisplayName")
        self.assertEqual((value, extra, categories), before)


if __name__ == "__main__":
    unittest.main()
