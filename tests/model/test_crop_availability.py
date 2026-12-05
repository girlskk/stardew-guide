"""Explicit public purchase and cultivation inputs, independent of labels."""

import copy
import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from stardew_guide.domain.crops.unlock import classify

WORK = Path(__file__).resolve().parents[2]


def _seasonal_fixture():
    def plant(seed, *, kind="作物", kind_id="crop", seasons=("spring",), stable=10):
        return {
            "seed": seed,
            "name": seed,
            "item": "item:ordinary",
            "kind": kind,
            "kindId": kind_id,
            "seasons": list(seasons),
            "growth": 5,
            "regrow": 8,
            "harvests": 3,
            "yield": 1,
            "yields": {"item:ordinary": 1},
            "cost": 25,
            "seedCost": 0,
            "seasonRawNet": 30,
            "seasonBestNet": 60,
            "seasonBestGross": 60,
            "stableNet": stable,
            "perHarvestDirect": 10,
            "perHarvestBest": 20,
            "best": None,
            "note": "",
            "status": "",
        }

    plants = [
        plant("crop:outdoor"),
        plant("crop:indoor", stable=20),
        plant("crop:winter", seasons=("winter",)),
        plant("tree:ordinary", kind="果树", kind_id="fruit-tree"),
    ]
    policies = [
        (True, ["greenhouse", "gingerIsland"]),
        (False, ["greenhouse"]),
        (True, []),
        (False, []),
    ]
    descriptions = {
        p["seed"]: {
            "summary": "明确种苗来源",
            "inlineNotes": [],
            "outdoorSeasonal": outdoor,
            "yearRoundLocations": locations,
        }
        for p, (outdoor, locations) in zip(plants, policies)
    }
    data = {
        "machines": {},
        "routes": {"item:ordinary": []},
        "objects": {"item:ordinary": {"price": 10, "category": -75}},
    }
    return plants, descriptions, data


def _render_seasons(plants, descriptions, data, devices=None):
    # The real report assembles and partitions every row. Only the final table
    # and template serialization are injected, so no game assets are needed.
    from stardew_guide.render.seasonal_report import build

    captured = []

    def table(headers, rows, **options):
        captured.append((copy.deepcopy(rows), copy.deepcopy(options)))
        return '<table data-fixture="' + options["planting_role"] + '"></table>'

    def amount(value, digits=0):
        return "—" if value is None else str(value)

    def markdown(headers, rows):
        return json.dumps([headers, rows], ensure_ascii=False)

    with patch(
        "stardew_guide.render.seasonal_report.planting_conditions",
        return_value={"notes": ["明确地点限制"]},
    ) as conditions:
        output = build(
            plants,
            amount,
            lambda p: p["seed"],
            lambda p: "直接出售",
            lambda route: "0",
            table,
            markdown,
            descriptions=descriptions,
            data=data,
            comparison_devices=devices
            if devices is not None
            else [{"id": "raw", "name": "直接出售", "chain": False, "machines": []}],
            sort_value=lambda plant, getter: getter(plant),
            visible_ids={p["seed"] for p in plants},
            source=lambda path: (
                "${season}:${all_table}:${comparison_table}:${woody_table}"
            ),
        )
    return (
        output,
        captured,
        [call.args[0]["seed"] for call in conditions.call_args_list],
    )


class CropAvailabilityContracts(unittest.TestCase):
    def test_comparison_uses_complete_native_ways_and_total_work_only(self):
        plants, descriptions, data = _seasonal_fixture()
        plants = plants[:1]

        def step(machine, *, bulk=False):
            return {
                "machine": machine,
                "input": 1,
                "count": 1,
                "days": 1 if bulk else None,
                "minutes": 0 if bulk else 800,
                "bulk": bulk,
            }

        data["machines"] = {
            "17": ["同名设备"],
            "Mill": ["同名设备"],
            "12": ["同名设备"],
            "unavailable": ["同名设备"],
        }
        data["routes"]["item:ordinary"] = [
            {
                "machines": ["17"],
                "net": 20,
                "disabled": False,
                "conditionStatus": "unconditional",
                "requirements": [],
                "steps": [step("17")],
            },
            {
                "machines": ["Mill", "12"],
                "net": 50,
                "disabled": False,
                "conditionStatus": "unconditional",
                "requirements": [],
                "steps": [step("Mill", bulk=True), step("12")],
            },
        ]
        devices = [
            {"id": "raw", "name": "直接出售", "chain": False, "machines": []},
            {"id": "17", "name": "同名设备", "chain": False, "machines": ["17"]},
            {
                "id": "chain:Mill|12",
                "name": "同名设备",
                "chain": True,
                "machines": ["Mill", "12"],
            },
            {
                "id": "unavailable",
                "name": "同名设备",
                "chain": False,
                "machines": ["unavailable"],
            },
        ]
        (_, markdown, _), tables, _ = _render_seasons(
            plants, descriptions, data, devices
        )
        rows, options = next(
            (rows, options)
            for rows, options in tables
            if options["planting_role"] == "comparison"
        )
        self.assertEqual(
            options["column_ids"],
            [
                "name",
                "raw",
                "17",
                "chain:Mill|12",
                "unavailable",
                "best",
                "acquisition",
            ],
        )
        self.assertEqual(options["sort_values"][0][1:5], [30, 60, 150, None])
        self.assertIn("总加工：1.5 天", rows[0][2])
        self.assertIn("总时长：取决于批量安排", rows[0][3])
        self.assertEqual(rows[0][4], "—")
        self.assertNotIn("单次加工", markdown)
        self.assertNotIn("每批加工天数", markdown)
        plants[0]["growth"] = 29
        (_, _, _), tables, _ = _render_seasons(plants, descriptions, data, devices)
        rows, _ = next(
            (rows, options)
            for rows, options in tables
            if options["planting_role"] == "comparison"
        )
        self.assertIn("总加工：0 天", rows[0][3])
        self.assertNotIn("批量安排", rows[0][3])

    def test_explicit_gold_route_boolean_preserves_public_classification(self):
        self.assertEqual(classify(True), ("unlocked", "可直接购买"))
        self.assertEqual(classify(False), ("unknown", "不可直接购买"))

    def test_kind_cost_and_display_fields_do_not_override_purchase_evidence(self):
        for kind in ("作物", "果树", "灌木"):
            for cost in (None, 0, 25):
                for available, expected in [
                    (True, ("unlocked", "可直接购买")),
                    (False, ("unknown", "不可直接购买")),
                ]:
                    with self.subTest(kind=kind, cost=cost, available=available):
                        record = {
                            "kind": kind,
                            "cost": cost,
                            "seedCost": cost,
                            "seedPurchaseAvailable": available,
                            "status": "配置隐藏；限量／随机／节日或未解锁",
                            "note": "任意译文；已有种苗；种植地点有限制",
                        }
                        before = copy.deepcopy(record)
                        self.assertEqual(
                            classify(record["seedPurchaseAvailable"]), expected
                        )
                        self.assertEqual(record, before)

    def test_missing_or_nonboolean_evidence_fails_without_truthiness(self):
        with self.assertRaises(TypeError):
            classify()
        for invalid in (None, 0, 1, "", "true", "false", [], {}, {"available": True}):
            with (
                self.subTest(invalid=invalid),
                self.assertRaisesRegex(
                    ValueError, "explicit seedPurchaseAvailable boolean"
                ),
            ):
                classify(invalid)

    def test_fresh_import_and_call_read_no_data_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Pure crop availability must not read data or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops.unlock import classify

    assert classify(True) == ("unlocked", "可直接购买")
    assert classify(False) == ("unknown", "不可直接购买")
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.purchase_availability",
        "stardew_guide.data.planting_acquisition",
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

    def test_seasonal_and_year_round_rows_follow_explicit_location_policy(self):
        plants, descriptions, data = _seasonal_fixture()
        before = copy.deepcopy((plants, descriptions, data))
        (_, _, meta), tables, condition_seeds = _render_seasons(
            plants, descriptions, data
        )
        self.assertEqual(
            meta,
            {
                "spring": {"cropCount": 1, "restrictedCount": 1, "woodyCount": 1},
                "summer": {"cropCount": 0, "restrictedCount": 0, "woodyCount": 0},
                "fall": {"cropCount": 0, "restrictedCount": 0, "woodyCount": 0},
                "winter": {"cropCount": 1, "restrictedCount": 0, "woodyCount": 0},
                "all": {"cropCount": 2, "restrictedCount": 1, "woodyCount": 1},
            },
        )
        identities = [
            (options["planting_role"], options["plant_ids"]) for rows, options in tables
        ]
        self.assertEqual(
            identities,
            [
                ("seasonal", ["crop:outdoor"]),
                ("comparison", ["crop:outdoor"]),
                ("woody", ["tree:ordinary"]),
                ("seasonal", []),
                ("comparison", []),
                ("woody", []),
                ("seasonal", []),
                ("comparison", []),
                ("woody", []),
                ("seasonal", ["crop:winter"]),
                ("comparison", ["crop:winter"]),
                ("woody", []),
                ("seasonal", ["crop:outdoor", "crop:winter"]),
                ("comparison", ["crop:outdoor", "crop:winter"]),
                ("woody", ["tree:ordinary"]),
                ("year-round", ["crop:indoor", "crop:outdoor"]),
            ],
        )
        self.assertEqual(
            tables[0][1]["sort_values"][0][2:8], [3, 1, 0, 30, 60, 60 / 28]
        )
        self.assertEqual(tables[-1][1]["applicable_seasons"], [["spring"], ["spring"]])
        self.assertEqual(condition_seeds, ["crop:winter"])
        self.assertEqual((plants, descriptions, data), before)

    def test_complete_seasonal_api_ignores_status_and_note_translations(self):
        plants, descriptions, data = _seasonal_fixture()
        expected = _render_seasons(plants, descriptions, data)
        for status, note in [
            ("配置隐藏", "种植地点有限制"),
            ("arbitrary translation", "任意种苗获取说明"),
        ]:
            with self.subTest(status=status):
                changed = [
                    {**plant, "status": status, "note": note} for plant in plants
                ]
                self.assertEqual(_render_seasons(changed, descriptions, data), expected)

    def test_kind_display_does_not_select_seasonal_rows_or_production_dates(self):
        plants, descriptions, data = _seasonal_fixture()
        (before_output, before_md, before_meta), before_tables, before_conditions = (
            _render_seasons(plants, descriptions, data)
        )
        changed = [
            {**plant, "kind": "灌木" if plant["kindId"] == "crop" else "作物"}
            for plant in plants
        ]
        (after_output, after_md, after_meta), after_tables, after_conditions = (
            _render_seasons(changed, descriptions, data)
        )
        self.assertEqual(
            (after_output, after_meta, after_conditions),
            (before_output, before_meta, before_conditions),
        )
        for (before_rows, before_options), (after_rows, after_options) in zip(
            before_tables, after_tables
        ):
            if before_options["planting_role"] == "woody":
                for before_row, after_row in zip(before_rows, after_rows):
                    self.assertEqual(after_row[1], "作物")
                    self.assertEqual(after_row[3], "每天")
                    after_row[1] = before_row[1]
                for before_sort, after_sort in zip(
                    before_options["sort_values"], after_options["sort_values"]
                ):
                    self.assertEqual(after_sort[1], "作物")
                    after_sort[1] = before_sort[1]
            self.assertEqual(after_options, before_options)
            self.assertEqual(after_rows, before_rows)

    def test_seasonal_input_requires_kind_id_before_filtering(self):
        for invalid in (None, "作物", "tree", "crop ", 1, True, [], {}):
            plants, descriptions, data = _seasonal_fixture()
            plants[-1]["kindId"] = invalid
            with (
                self.subTest(invalid=invalid),
                self.assertRaisesRegex(ValueError, "kindId"),
            ):
                _render_seasons(plants, descriptions, data)
        plants, descriptions, data = _seasonal_fixture()
        del plants[-1]["kindId"]
        with self.assertRaisesRegex(ValueError, "kindId"):
            _render_seasons(plants, descriptions, data)


if __name__ == "__main__":
    unittest.main()
