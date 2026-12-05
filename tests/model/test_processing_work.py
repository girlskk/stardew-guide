"""Independent ordered route choices and processing-unit expectations."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.crops.processing_work import (
    batch_days,
    harvest_work,
    route_work,
    select_routes,
)

WORK = Path(__file__).resolve().parents[2]


def step(machine, *, minutes=800, days=None, input=1, count=1, bulk=False):
    return {
        "machine": machine,
        "minutes": minutes,
        "days": days,
        "input": input,
        "count": count,
        "bulk": bulk,
    }


def route(net, *steps, disabled=False):
    return {
        "net": net,
        "disabled": disabled,
        "conditionStatus": "unconditional",
        "machines": [entry["machine"] for entry in steps],
        "steps": list(steps),
    }


class ProcessingWorkContracts(unittest.TestCase):
    def test_fresh_import_and_calls_read_no_data_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Processing work must be independent of I/O")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops.processing_work import (
        select_routes,
        route_work,
        harvest_work,
        batch_days,
    )

    routes = {
        "fruit": [
            {
                "net": 20,
                "disabled": False,
                "conditionStatus": "unconditional",
                "machines": ["device"],
                "steps": [
                    {
                        "machine": "device",
                        "input": 2,
                        "count": 1,
                        "days": None,
                        "minutes": 800,
                    }
                ],
            }
        ]
    }
    selected = select_routes({"fruit": 3}, routes, {"fruit": 10}, mode="best")
    assert selected[0]["routeIndex"] == 0
    assert route_work(routes["fruit"][0], 3)["work"]["device"]["days"] == 0.75
    assert harvest_work(selected, routes)["perHarvest"] == 60
    assert batch_days(selected, routes) == [0.5]
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.render.planting_methods",
        "stardew_guide.render.planting_fertilizer",
        "stardew_guide.render.seasonal_report",
        "seasonal_processing_hours",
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

    def test_original_indices_disabled_and_stable_equal_route_order(self):
        values = {
            "fruit": [
                route(999, step("hidden"), disabled=True),
                route(30, step("first")),
                route(30, step("second")),
            ]
        }
        selected = select_routes({"fruit": 2}, values, {"fruit": 10}, mode="best")
        self.assertEqual(
            selected,
            [{"item": "fruit", "amount": 2, "raw": 10, "routeIndex": 1, "unitNet": 30}],
        )
        self.assertEqual(
            list(selected[0]), ["item", "amount", "raw", "routeIndex", "unitNet"]
        )

    def test_best_equal_or_lower_net_remains_raw_and_explicit_raw_ignores_routes(self):
        values = {
            "equal": [route(10, step("a"))],
            "lower": [route(9, step("a"))],
            "higher": [route(11, step("a"))],
        }
        yields = dict.fromkeys(values, 1)
        selected = select_routes(yields, values, dict.fromkeys(values, 10), mode="best")
        self.assertEqual([entry["routeIndex"] for entry in selected], [None, None, 0])
        raw = select_routes(yields, values, dict.fromkeys(values, 10), mode="raw")
        self.assertEqual([entry["unitNet"] for entry in raw], [10, 10, 10])
        self.assertTrue(all(entry["routeIndex"] is None for entry in raw))

    def test_full_chain_requires_all_yields_and_keeps_repeat_machine_identity(self):
        values = {
            "fruit": [route(50, step("a"), step("a")), route(60, step("a"))],
            "flower": [route(30, step("a"))],
        }
        selected = select_routes(
            {"fruit": 1}, values, {"fruit": 10}, mode="chain", machines=("a", "a")
        )
        self.assertEqual(selected[0]["routeIndex"], 0)
        self.assertIsNone(
            select_routes(
                {"fruit": 1, "flower": 2},
                values,
                {"fruit": 10, "flower": 5},
                mode="chain",
                machines=("a", "a"),
            )
        )
        self.assertIsNone(batch_days(None, values))

    def test_missing_route_is_valid_raw_and_zero_yields_keep_order(self):
        selected = select_routes(
            {"missing": 0, "fruit": 2}, {}, {"missing": 7, "fruit": 10}, mode="best"
        )
        self.assertEqual([entry["item"] for entry in selected], ["missing", "fruit"])
        self.assertEqual(
            harvest_work(selected, {}),
            {
                "perHarvest": 20,
                "batchDays": [0],
                "workPerHarvest": {},
                "daysPerHarvest": 0,
            },
        )
        self.assertEqual(batch_days(selected, {}), [0.0])

    def test_raw_selection_does_not_read_machine_routes(self):
        class UnreadableRoutes(dict):
            def get(self, *args, **kwargs):
                raise AssertionError("Direct sales must not read machine routes")

            def __getitem__(self, key):
                raise AssertionError("Direct sales must not read machine routes")

        values = UnreadableRoutes()
        selected = select_routes({"fruit": 2}, values, {"fruit": 7}, mode="raw")
        self.assertEqual(harvest_work(selected, values)["perHarvest"], 14)
        self.assertEqual(batch_days(selected, values), [0.0])

    def test_forward_quantities_bulk_and_repeated_device_work(self):
        value = route(
            100,
            step("a", input=2, count=3),
            step("bulk", minutes=0, days=1, input=3, count=2, bulk=True),
            step("a", minutes=400, input=2, count=1),
        )
        facts = route_work(value, quantity=4)
        # 4 raw -> 2 batches -> 6 intermediate -> 2 bulk batches -> 4 output
        # -> 2 final batches: a = 2*.5 + 2*.25 = 1.5 device days.
        self.assertEqual(
            facts,
            {
                "work": {
                    "a": {"days": 1.5, "batches": 4.0, "bulk": False},
                    "bulk": {"days": 0, "batches": 2.0, "bulk": True},
                },
                "batchDays": 1.75,
            },
        )
        self.assertEqual(list(facts), ["work", "batchDays"])
        self.assertEqual(list(facts["work"]["a"]), ["days", "batches", "bulk"])
        self.assertEqual(route_work(None, 8), {"work": {}, "batchDays": 0})

    def test_shared_yields_accumulate_each_step_without_grouping(self):
        values = {
            "first": [route(12, step("a", minutes=1600), step("a", minutes=1600))],
            "second": [route(20, step("a", minutes=1600), step("a", minutes=1600))],
        }
        selected = select_routes(
            {"first": 5 * 10**15, "second": 1},
            values,
            {"first": 1, "second": 1},
            mode="best",
        )
        facts = harvest_work(selected, values)
        # Adding the two final +1 terms individually rounds both away. Adding a
        # preaggregated +2 would change the result to 10000000000000002.0.
        self.assertEqual(facts["workPerHarvest"]["a"]["days"], 10000000000000000.0)
        self.assertEqual(facts["workPerHarvest"]["a"]["batches"], 10000000000000000.0)
        self.assertEqual(
            list(facts), ["perHarvest", "batchDays", "workPerHarvest", "daysPerHarvest"]
        )

    def test_harvest_net_and_work_use_same_selected_facts(self):
        values = {
            "fruit": [route(90, step("a", input=5, count=1))],
            "flower": [route(70, step("a", minutes=1600))],
        }
        selected = select_routes(
            {"fruit": 2.5, "flower": 0.25},
            values,
            {"fruit": 10, "flower": 100},
            mode="best",
        )
        self.assertEqual(
            harvest_work(selected, values),
            {
                "perHarvest": 250.0,
                "batchDays": [0, 0.5],
                "workPerHarvest": {"a": {"days": 0.25, "batches": 0.5, "bulk": False}},
                "daysPerHarvest": 0.25,
            },
        )

    def test_batch_device_days_preserve_native_waits_and_precision(self):
        values = {
            "fruit": [route(20, step("a", minutes=1600))],
            "flower": [route(30, step("b", days=1, minutes=0))],
            "other": [route(40, step("c", minutes=1601))],
        }
        selected = select_routes(
            dict.fromkeys(values, 1), values, dict.fromkeys(values, 1), mode="best"
        )
        self.assertEqual(batch_days(selected, values), [1.0, 1601 / 1600])
        self.assertEqual(route_work(values["fruit"][0])["batchDays"], 1.0)
        self.assertEqual(route_work(values["flower"][0])["batchDays"], 1)
        self.assertIs(type(route_work(values["flower"][0])["batchDays"]), int)

    def test_invalid_selection_contract_is_rejected(self):
        for kwargs in (
            {"mode": "display-name"},
            {"mode": "chain"},
            {"mode": "best", "machines": ("a",)},
            {"mode": "chain", "machines": "a"},
        ):
            with (
                self.subTest(kwargs=kwargs),
                self.assertRaises((ValueError, TypeError)),
            ):
                select_routes({"x": 1}, {}, {"x": 2}, **kwargs)
        with self.assertRaises(KeyError):
            select_routes({"x": 1}, {}, {}, mode="best")
        with self.assertRaises(ValueError):
            harvest_work(None, {})
        for index in (-1, 1, True):
            with self.subTest(index=index), self.assertRaises(ValueError):
                harvest_work(
                    [{"item": "x", "amount": 1, "unitNet": 2, "routeIndex": index}],
                    {"x": [route(2, step("a"))]},
                )

    def test_inputs_are_unchanged_and_results_are_fresh(self):
        values = {"fruit": [route(20, step("a"))]}
        yields, raw = {"fruit": 2}, {"fruit": 10}
        before = deepcopy((values, yields, raw))
        selected = select_routes(yields, values, raw, mode="best")
        one = harvest_work(selected, values)
        one["workPerHarvest"]["a"]["days"] = -1
        self.assertEqual(
            harvest_work(selected, values)["workPerHarvest"]["a"]["days"], 1.0
        )
        self.assertEqual((values, yields, raw), before)

    def test_conditional_and_unresolved_prices_never_become_automatic_or_stale_choices(
        self,
    ):
        guaranteed = route(30, step("device"))
        conditional = {**route(9000, step("device")), "conditionStatus": "conditional"}
        unsupported = {**route(99000, step("device")), "conditionStatus": "unsupported"}
        values = {"fruit": [conditional, unsupported, guaranteed]}
        selected = select_routes({"fruit": 1}, values, {"fruit": 10}, mode="best")
        self.assertEqual(selected[0]["routeIndex"], 2)
        self.assertEqual(selected[0]["unitNet"], 30)
        for index in [0, 1]:
            with self.assertRaises(ValueError):
                harvest_work(
                    [
                        {
                            "item": "fruit",
                            "amount": 1,
                            "unitNet": 9000,
                            "routeIndex": index,
                        }
                    ],
                    values,
                )
        self.assertIsNone(
            select_routes(
                {"fruit": 1},
                {"fruit": [conditional, unsupported]},
                {"fruit": 10},
                mode="chain",
                machines=("device",),
            )
        )


if __name__ == "__main__":
    unittest.main()
