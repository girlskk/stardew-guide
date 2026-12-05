"""A rendered seasonal producer consumes allocated calendar values and work."""

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.render.seasonal_report import build

WORK = Path(__file__).resolve().parents[2]


class SeasonalReportCalendar(unittest.TestCase):
    def test_reference_tables_use_explicit_mature_regrowth_estimate_and_average_work(
        self,
    ):
        plant = {
            "seed": "native:seed",
            "item": "native:item",
            "kindId": "crop",
            "kind": "任意翻译",
            "seasons": ["spring", "summer"],
            "growth": 13,
            "regrow": 5,
            "harvests": 3,
            "yield": 1,
            "yields": {"native:item": 1},
            "cost": 80,
            "seedCost": 80,
            "seasonRawNet": 220,
            "seasonBestNet": 520,
            "perHarvestDirect": 100,
            "perHarvestBest": 200,
            "stableNet": 50,
        }
        route = {
            "disabled": False,
            "conditionStatus": "unconditional",
            "net": 200,
            "machines": ["native:jar"],
            "steps": [
                {
                    "machine": "native:jar",
                    "input": 1,
                    "count": 1,
                    "output": "native:item",
                    "minutes": 1600,
                }
            ],
        }
        plant["best"] = route
        data = {
            "objects": {"native:item": {"price": 100, "category": -79}},
            "routes": {"native:item": [route]},
        }
        sources = {
            "native:seed": {
                "summary": "真实来源",
                "inlineNotes": [],
                "outdoorSeasonal": True,
                "yearRoundLocations": ["greenhouse"],
            }
        }
        captured = []

        def table(headers, rows, **options):
            captured.append(
                {
                    "headers": headers,
                    "rows": copy.deepcopy(rows),
                    "sort": options["sort_values"],
                    "role": options["planting_role"],
                }
            )
            return '<table data-fixture="explicit"></table>'

        before = copy.deepcopy((plant, data, sources))
        build(
            [plant],
            lambda value, *_: "—" if value is None else str(value),
            lambda value: value["seed"],
            lambda _: "明确路线",
            lambda _: "1天",
            table,
            lambda headers, rows: "",
            descriptions=sources,
            data=data,
            comparison_devices=[
                {"id": "raw", "name": "直接出售", "machines": []},
                {"id": "native:jar", "name": "设备", "machines": ["native:jar"]},
            ],
            sort_value=lambda value, getter: getter(value),
            visible_ids={"native:seed"},
            source=lambda relative: (WORK / relative).read_text("utf8"),
        )
        seasonal = [entry for entry in captured if entry["role"] == "seasonal"]
        comparison = [entry for entry in captured if entry["role"] == "comparison"]
        self.assertEqual(
            [entry["sort"][0][2] if entry["sort"] else None for entry in seasonal],
            [3, 5, None, None, 4],
        )
        self.assertEqual(
            [entry["sort"][0][5:8] if entry["sort"] else None for entry in seasonal],
            [
                [220, 520, 520 / 28],
                [500, 1000, 1000 / 28],
                None,
                None,
                [360, 760, 760 / 28],
            ],
        )
        self.assertEqual(
            [entry["sort"][0][2] if entry["sort"] else None for entry in comparison],
            [520, 1000, None, None, 760],
        )
        self.assertRegex(comparison[0]["rows"][0][2], r"总加工：3\s*天")
        self.assertRegex(comparison[1]["rows"][0][2], r"总加工：5\s*天")
        self.assertRegex(comparison[4]["rows"][0][2], r"季均加工：4\s*天")
        self.assertEqual((plant, data, sources), before)


if __name__ == "__main__":
    unittest.main()
