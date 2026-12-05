"""Independent local new-planting windows and mature-regrowth estimates."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.crops import season_calendar as rules

MODES = ("new-each-season", "continuous-regrowth")


def reference(growth, seasons, query, start, mode):
    """Tick each season independently without consuming production results."""
    ordered = [value for value in rules.SEASONS if value in seasons]
    expected = {}
    for season in ordered if query == "all" else [query]:
        previous = rules.SEASONS[(rules.SEASONS.index(season) - 1) % 4]
        inherited = (
            mode == "continuous-regrowth"
            and growth["regrow"] > 0
            and previous in seasons
            and not (len(seasons) == 4 and season == "spring")
        )
        first = 1 if inherited and query == "all" else start
        anchor, harvests, seeds = season, 0, 0
        if inherited:
            if len(seasons) == 4:
                anchor = "spring"
            else:
                while rules.SEASONS[(rules.SEASONS.index(anchor) - 1) % 4] in seasons:
                    anchor = rules.SEASONS[(rules.SEASONS.index(anchor) - 1) % 4]
            progress = 0
            for _ in range(first, 29):
                progress += 1
                if progress == growth["regrow"]:
                    harvests += 1
                    progress = 0
        else:
            seeds, remaining = 1, growth["days"]
            for day in range(first + 1, 29):
                remaining -= 1
                if remaining:
                    continue
                harvests += 1
                if growth["regrow"] > 0:
                    remaining = growth["regrow"]
                elif day + growth["days"] <= 28:
                    seeds += 1
                    remaining = growth["days"]
                else:
                    break
        expected[season] = {
            "harvests": harvests,
            "seeds": seeds,
            "activeDays": 29 - first,
            "calculation": "regrowth" if inherited else "new",
            "startDay": first,
            "runStart": anchor,
        }
    return expected


class SeasonalCalendars(unittest.TestCase):
    def plan(
        self,
        seasons=("spring", "summer"),
        days=13,
        regrow=4,
        cost=80,
        season="all",
        start=1,
        mode="continuous-regrowth",
    ):
        return rules.evaluate(
            {"days": days, "regrow": regrow, "seedCost": cost},
            list(seasons),
            season=season,
            start_day=start,
            mode=mode,
        )

    def test_new_planting_and_mature_regrowth_are_explicit(self):
        spring, summer, mean = (
            self.plan(season=value) for value in ("spring", "summer", "all")
        )
        self.assertEqual((spring["harvests"], spring["seeds"]), (4, 1))
        self.assertEqual((summer["harvests"], summer["seeds"]), (7, 0))
        self.assertEqual((mean["harvests"], mean["seeds"]), (5.5, 0.5))
        self.assertEqual(
            [rules.net(value, 100) for value in (spring, summer, mean)], [320, 700, 510]
        )
        self.assertEqual(mean["totals"], {"harvests": 11, "seeds": 1, "activeDays": 56})
        fresh = self.plan(mode="new-each-season")
        self.assertEqual((fresh["harvests"], fresh["seeds"]), (4, 1))
        self.assertEqual(rules.net(fresh, 100), 320)
        self.assertEqual(
            [row["calculation"] for row in fresh["bySeason"].values()], ["new", "new"]
        )
        self.assertEqual(list(summer["bySeason"]), ["summer"])
        self.assertEqual(
            summer["totals"], {"harvests": 7, "seeds": 0, "activeDays": 28}
        )
        self.assertNotIn("runs", mean)

    def test_single_harvest_replants_only_inside_its_own_season(self):
        for mode in MODES:
            for regrow in (-1, 0):
                value = self.plan(days=4, regrow=regrow, cost=2, mode=mode)
                self.assertEqual(
                    [
                        (row["harvests"], row["seeds"])
                        for row in value["bySeason"].values()
                    ],
                    [(6, 6), (6, 6)],
                )
                self.assertEqual(rules.net(value, 20), 108)
                self.assertTrue(
                    all(
                        row["calculation"] == "new"
                        for row in value["bySeason"].values()
                    )
                )
            impossible = self.plan(
                seasons=("winter", "spring"), days=30, regrow=-1, cost=8, mode=mode
            )
            self.assertEqual(
                impossible["totals"], {"harvests": 0, "seeds": 2, "activeDays": 56}
            )
            self.assertEqual(rules.net(impossible, 100), -8)

    def test_disconnected_seasons_restart_and_unavailable_seasons_are_null(self):
        value = self.plan(seasons=("fall", "spring"))
        self.assertEqual(list(value["bySeason"]), ["spring", "fall"])
        self.assertEqual(value["totals"], {"harvests": 8, "seeds": 2, "activeDays": 56})
        self.assertEqual(
            [row["runStart"] for row in value["bySeason"].values()], ["spring", "fall"]
        )
        self.assertIsNone(self.plan(seasons=("spring", "fall"), season="summer"))

    def test_winter_spring_and_four_season_finite_year_anchor(self):
        value = self.plan(seasons=("spring", "winter"))
        self.assertEqual(list(value["bySeason"]), ["spring", "winter"])
        self.assertEqual(value["bySeason"]["spring"]["calculation"], "regrowth")
        self.assertEqual(value["bySeason"]["spring"]["runStart"], "winter")
        self.assertEqual(value["bySeason"]["winter"]["calculation"], "new")
        four = self.plan(seasons=rules.SEASONS[::-1], days=28, regrow=56)
        self.assertEqual(list(four["bySeason"]), list(rules.SEASONS))
        self.assertEqual(
            [row["calculation"] for row in four["bySeason"].values()],
            ["new", "regrowth", "regrowth", "regrowth"],
        )
        self.assertEqual(four["totals"], {"harvests": 0, "seeds": 1, "activeDays": 112})
        self.assertTrue(
            all(row["runStart"] == "spring" for row in four["bySeason"].values())
        )

    def test_late_planting_still_uses_the_declared_mature_estimate(self):
        value = self.plan(start=28)
        self.assertEqual(
            value["bySeason"]["spring"],
            {
                "harvests": 0,
                "seeds": 1,
                "activeDays": 1,
                "calculation": "new",
                "startDay": 28,
                "runStart": "spring",
            },
        )
        self.assertEqual(
            value["bySeason"]["summer"],
            {
                "harvests": 7,
                "seeds": 0,
                "activeDays": 28,
                "calculation": "regrowth",
                "startDay": 1,
                "runStart": "spring",
            },
        )
        self.assertEqual(value["totals"], {"harvests": 7, "seeds": 1, "activeDays": 29})
        self.assertEqual(rules.net(value, 100), 310)
        self.assertEqual(self.plan(start=28, season="summer")["harvests"], 0)
        self.assertEqual(self.plan(start=28, season="summer")["activeDays"], 1)

    def test_start_day_has_explicit_all_and_single_window_meanings(self):
        mean, single = self.plan(start=10), self.plan(start=10, season="summer")
        self.assertEqual(
            (
                mean["bySeason"]["spring"]["harvests"],
                mean["bySeason"]["summer"]["harvests"],
            ),
            (2, 7),
        )
        self.assertEqual((single["harvests"], single["activeDays"]), (4, 19))
        self.assertEqual(rules.net(mean, 100), 410)
        self.assertEqual(rules.net(single, 100), 400)
        fresh = self.plan(start=10, mode="new-each-season")
        self.assertEqual(
            [row["startDay"] for row in fresh["bySeason"].values()], [10, 10]
        )
        self.assertEqual((fresh["harvests"], fresh["activeDays"]), (2, 19))
        self.assertEqual(self.plan(days=1, start=27, season="spring")["harvests"], 1)

    def test_unknown_cost_zero_cost_and_no_harvest_cash(self):
        self.assertIsNone(rules.net(self.plan(cost=None, season="spring"), 100))
        self.assertEqual(rules.net(self.plan(cost=None, season="summer"), 100), 700)
        self.assertIsNone(rules.net(self.plan(cost=None), 100))
        self.assertIsNone(
            rules.net(
                self.plan(cost=None, mode="new-each-season", season="summer"), 100
            )
        )
        self.assertEqual(rules.net(self.plan(cost=0), -10), -55)
        self.assertEqual(rules.net(self.plan(days=90, regrow=-1, start=28), 100), -80)
        self.assertEqual(
            rules.net(self.plan(cost=None, start=28, season="summer"), 100), 0
        )

    def test_all_masks_modes_and_windows_agree_with_independent_local_ticks(self):
        for mask in range(1, 16):
            seasons = [
                season
                for index, season in enumerate(rules.SEASONS)
                if mask & 1 << index
            ]
            for mode in MODES:
                for days in (1, 4, 13, 28, 30, 113):
                    for regrow in (-1, 0, 1, 4, 56):
                        for start in (1, 10, 28):
                            growth = {"days": days, "regrow": regrow, "seedCost": 2}
                            for season in ("all", *seasons):
                                result = rules.evaluate(
                                    growth,
                                    seasons,
                                    season=season,
                                    start_day=start,
                                    mode=mode,
                                )
                                expected = reference(
                                    growth, seasons, season, start, mode
                                )
                                self.assertEqual(result["bySeason"], expected)
                                self.assertEqual(result["mode"], mode)
                                self.assertEqual(result["seasonCount"], len(expected))
                                for key in ("harvests", "seeds", "activeDays"):
                                    total = sum(row[key] for row in expected.values())
                                    self.assertEqual(result["totals"][key], total)
                                    self.assertEqual(result[key], total / len(expected))
                                self.assertAlmostEqual(
                                    rules.net(result, 37),
                                    sum(
                                        row["harvests"] * 37 - row["seeds"] * 2
                                        for row in expected.values()
                                    )
                                    / len(expected),
                                )

    def test_mandatory_current_mode_validation_and_input_immutability(self):
        growth, seasons = {"days": 4, "regrow": -1, "seedCost": 0}, ["summer", "fall"]
        original = dict(growth)
        rules.evaluate(
            growth, seasons, season="all", start_day=1, mode="continuous-regrowth"
        )
        self.assertEqual(growth, original)
        self.assertEqual(seasons, ["summer", "fall"])
        self.assertIsNone(
            rules.evaluate(
                None, [], season="all", start_day=1, mode="continuous-regrowth"
            )
        )
        with self.assertRaises(TypeError):
            rules.evaluate(growth, seasons, season="all", start_day=1)
        for mode in (None, "", "continuous", "new", True, []):
            with self.assertRaisesRegex(ValueError, "planting mode"):
                rules.evaluate(growth, seasons, season="all", start_day=1, mode=mode)
        for seasons in ([], ["spring", "spring"], ["春季"], [None]):
            with self.assertRaisesRegex(ValueError, "native season"):
                rules.evaluate(
                    growth, seasons, season="all", start_day=1, mode="new-each-season"
                )
        for day in (True, 0, 29, 1.5, "1"):
            with self.assertRaisesRegex(ValueError, "planting day"):
                rules.evaluate(
                    growth,
                    ["spring"],
                    season="all",
                    start_day=day,
                    mode="new-each-season",
                )
        for changed in (
            {**growth, "days": True},
            {**growth, "regrow": 1.2},
            {**growth, "seedCost": -1},
            {"days": 4, "regrow": 0},
        ):
            with self.assertRaises(ValueError):
                rules.evaluate(
                    changed,
                    ["spring"],
                    season="all",
                    start_day=1,
                    mode="new-each-season",
                )


if __name__ == "__main__":
    unittest.main()
