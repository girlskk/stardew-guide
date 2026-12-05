"""Handwritten phase-reduction and calendar expectations, without adapters."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.semantic_evidence import read_semantic_text
from stardew_guide.domain.crops.fertilizer import (
    growth_calendar,
    growth_conditions,
    growth_matrix,
    speed_phases,
)

WORK = Path(__file__).resolve().parents[2]


class FertilizerRuleContracts(unittest.TestCase):
    def test_fresh_import_and_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Fertilizer rules must be independent of I/O")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops.fertilizer import speed_phases, growth_calendar

    assert speed_phases([1, 1, 1, 1], 0.1) == [1, 0, 1, 1]
    assert growth_calendar(
        [1, 1, 1, 1], boost=0.1, agriculturist=False, paddy=False, early=False, regrow=0
    ) == {"days": 3, "regrow": 0, "harvests": 9, "seeds": 9}
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.render.planting_fertilizer",
        "stardew_guide.render.planting_methods",
        "stardew_guide.render.seasonal_report",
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

    def test_phase_order_first_day_floor_and_three_pass_limit(self):
        self.assertEqual(speed_phases([1, 1, 1, 1], 0.1), [1, 0, 1, 1])
        self.assertEqual(speed_phases([1, 1, 1, 1], 0.33), [1, 0, 0, 1])
        self.assertEqual(speed_phases([1, 20], 0.33), [1, 17])
        self.assertEqual(speed_phases([1], 0.33), [1])

    def test_sentinel_zero_phase_and_explicit_conditions(self):
        self.assertEqual(speed_phases([1, 0, 1, 1, 99999], 0.1), [1, 0, 0, 1, 99999])
        self.assertEqual(
            speed_phases([1, 1, 1, 1, 99999], 0.1, agriculturist=True),
            [1, 0, 1, 1, 99999],
        )
        self.assertEqual(speed_phases([4, 6, 8], 0, paddy=True), [2, 4, 7])
        self.assertEqual(
            speed_phases([4, 6, 8], 0, paddy=True, agriculturist=True), [1, 4, 6]
        )

    def test_float32_combined_boost_at_integer_boundary(self):
        # 33% + 10% over 100 phase days is float32(43), removing 43 days.
        # Host-double .33+.1 would ceil 43.00000000000001 to 44 instead.
        self.assertEqual(
            speed_phases([5] * 20, 0.33, agriculturist=True), [2] * 3 + [3] * 17
        )
        self.assertEqual(
            speed_phases([2, 2, 2, 2, 2], 0.1, agriculturist=True), [1, 1, 2, 2, 2]
        )
        self.assertEqual(speed_phases([4, 6, 8], 0.1), [3, 5, 8])

    def test_applied_rules_are_not_marginal_integer_day_savings(self):
        phases = [1, 1, 1, 1]
        self.assertEqual(
            growth_conditions(
                phases,
                boost=0.1,
                agriculturist=False,
                near_water=False,
                is_paddy=False,
                early=False,
            ),
            [3, 2],
        )
        self.assertEqual(
            growth_conditions(
                phases,
                boost=0,
                agriculturist=True,
                near_water=False,
                is_paddy=False,
                early=False,
            ),
            [3, 1],
        )
        self.assertEqual(
            growth_conditions(
                phases,
                boost=0.1,
                agriculturist=True,
                near_water=True,
                is_paddy=False,
                early=False,
            ),
            [3, 3],
        )
        self.assertEqual(
            growth_conditions(
                phases,
                boost=0.33,
                agriculturist=True,
                near_water=False,
                is_paddy=False,
                early=False,
            ),
            [2, 3],
        )
        # Native three-pass cap adopts Agr even though its extra integer days
        # are zero when other boosts have already reached the phase limit.
        self.assertEqual(
            growth_conditions(
                [3, 3, 5, 8, 9],
                boost=0.25,
                agriculturist=True,
                near_water=True,
                is_paddy=True,
                early=False,
            ),
            [14, 7],
        )

    def test_water_eligibility_and_early_harvest_relevant_phase(self):
        self.assertEqual(
            growth_conditions(
                [1, 2, 2, 3],
                boost=0,
                agriculturist=False,
                near_water=True,
                is_paddy=True,
                early=False,
            ),
            [6, 4],
        )
        self.assertEqual(
            growth_conditions(
                [1, 2, 2, 3],
                boost=0,
                agriculturist=False,
                near_water=True,
                is_paddy=False,
                early=False,
            ),
            [8, 0],
        )
        self.assertEqual(
            growth_conditions(
                [1, 2, 2, 3],
                boost=0,
                agriculturist=False,
                near_water=False,
                is_paddy=True,
                early=False,
            ),
            [8, 0],
        )
        for boost in (0, 0.1, 0.25, 0.33):
            for agriculturist in (False, True):
                self.assertEqual(
                    growth_conditions(
                        [1, 2, 1, 1, 1],
                        boost=boost,
                        agriculturist=agriculturist,
                        near_water=True,
                        is_paddy=False,
                        early=True,
                    ),
                    [1, 0],
                )
        self.assertEqual(
            growth_conditions(
                [1, 2, 1, 1, 1],
                boost=0.1,
                agriculturist=True,
                near_water=False,
                is_paddy=False,
                early=False,
            ),
            [4, 3],
        )

    def test_native_matrix_axes_order_and_independent_cells(self):
        phases = [1, 2, 2, 3]
        matrix = growth_matrix(phases, is_paddy=True, early=False)
        self.assertEqual(
            matrix["axes"],
            {
                "fertilizer": ["none", "465", "466", "918"],
                "agriculturist": [False, True],
                "paddy": [False, True],
            },
        )
        self.assertEqual(
            matrix["cells"],
            [
                [8, 0],
                [6, 4],
                [7, 1],
                [5, 5],
                [7, 2],
                [5, 6],
                [6, 3],
                [4, 7],
                [6, 2],
                [4, 6],
                [5, 3],
                [3, 7],
                [5, 2],
                [3, 6],
                [4, 3],
                [2, 7],
            ],
        )
        matrix["axes"]["fertilizer"].clear()
        matrix["cells"][0][0] = 100
        fresh = growth_matrix(phases, is_paddy=True, early=False)
        self.assertEqual(fresh["cells"][0], [8, 0])
        self.assertEqual(fresh["axes"]["fertilizer"], ["none", "465", "466", "918"])
        self.assertEqual(phases, [1, 2, 2, 3])

    def test_native_data_paddy_matrix_and_soil_rules_are_verified(self):
        import json

        crops = json.loads(
            (WORK / "data_sources/assets/content/Data_Crops.json").read_text(
                "utf-8-sig"
            )
        )
        paddy = {
            identity: crop
            for identity, crop in crops.items()
            if crop.get("IsPaddyCrop") is True
        }
        self.assertEqual(
            set(paddy),
            {
                "273",
                "831",
                "EastScarp_Moonflower_Seed",
                "Cornucopia_SugarcaneSeeds",
                "Cornucopia_WasabiRootSeeds",
                "Cornucopia_LotusSeeds",
                "Cornucopia_PitcherPlantSeeds",
            },
        )
        for identity, crop in paddy.items():
            cells = growth_matrix(crop["DaysInPhase"], is_paddy=True, early=False)[
                "cells"
            ]
            for dry, wet in zip(cells[::2], cells[1::2]):
                self.assertLess(wet[0], dry[0], identity)
                self.assertEqual(wet[1] & 4, 4, identity)
        self.assertEqual(
            growth_matrix(paddy["831"]["DaysInPhase"], is_paddy=True, early=False)[
                "cells"
            ][7],
            [5, 7],
        )
        source = read_semantic_text(WORK, "game.hoe-dirt")
        self.assertTrue(
            all(
                fragment in source
                for fragment in [
                    'case "(O)465":',
                    "return 0.1f;",
                    'case "(O)466":',
                    "return 0.25f;",
                    'case "(O)918":',
                    "return 0.33f;",
                    "int num = 3;",
                    "for (int i = -num; i <= num; i++)",
                    "for (int j = -num; j <= num; j++)",
                    "Location.isWaterTile",
                    " is IndoorPot",
                    "num2 += 0.25f;",
                    "num2 += 0.1f;",
                ]
            )
        )

    def test_one_time_calendar_and_key_order(self):
        value = growth_calendar(
            [1, 1, 1, 1],
            boost=0.1,
            agriculturist=False,
            paddy=False,
            early=False,
            regrow=0,
        )
        self.assertEqual(value, {"days": 3, "regrow": 0, "harvests": 9, "seeds": 9})
        self.assertEqual(list(value), ["days", "regrow", "harvests", "seeds"])

    def test_regrow_calendar_early_harvest_and_season_limit(self):
        self.assertEqual(
            growth_calendar(
                [4, 6, 8],
                boost=0.1,
                agriculturist=False,
                paddy=False,
                early=True,
                regrow=4,
            ),
            {"days": 3, "regrow": 4, "harvests": 7, "seeds": 1},
        )
        self.assertEqual(
            growth_calendar(
                [30], boost=0, agriculturist=False, paddy=False, early=False, regrow=4
            ),
            {"days": 30, "regrow": 4, "harvests": 0, "seeds": 1},
        )
        self.assertEqual(
            growth_calendar(
                [30], boost=0, agriculturist=False, paddy=False, early=False, regrow=-1
            ),
            {"days": 30, "regrow": -1, "harvests": 0, "seeds": 1},
        )

    def test_invalid_phases_conditions_and_boost_fail(self):
        for phases in ([], "1,2", [True], [1.5], [-1]):
            with (
                self.subTest(phases=phases),
                self.assertRaises((ValueError, TypeError)),
            ):
                speed_phases(phases, 0.1)
        for boost in (True, -0.1, float("nan"), float("inf")):
            with self.subTest(boost=boost), self.assertRaises(ValueError):
                speed_phases([2], boost)
        with self.assertRaises(TypeError):
            speed_phases([2], 0, agriculturist=1)
        with self.assertRaises(TypeError):
            growth_calendar(
                [2], boost=0, agriculturist=False, paddy=False, early=1, regrow=0
            )
        with self.assertRaises(TypeError):
            growth_calendar(
                [2], boost=0, agriculturist=False, paddy=False, early=False, regrow=True
            )
        with self.assertRaises(ValueError):
            growth_calendar(
                [0], boost=0, agriculturist=False, paddy=False, early=False, regrow=0
            )
        with self.assertRaises(TypeError):
            growth_matrix([2], is_paddy=1, early=False)

    def test_input_and_result_are_not_mutated_or_shared(self):
        phases = [4, 6, 8]
        before = deepcopy(phases)
        adjusted = speed_phases(phases, 0.1)
        adjusted[0] = 99
        growth_calendar(
            phases, boost=0.1, agriculturist=True, paddy=False, early=False, regrow=3
        )
        self.assertEqual(phases, before)
        self.assertEqual(speed_phases(phases, 0.1), [3, 5, 8])


if __name__ == "__main__":
    unittest.main()
