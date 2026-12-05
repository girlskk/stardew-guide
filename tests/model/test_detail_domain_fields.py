"""Independent native characteristics, water scenarios and concise device facts."""

import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.fishing_access import build as access_facts
from stardew_guide.domain.crops.fertilizer import growth_calendar
from stardew_guide.domain.fish.habitats import catch_profile

WORK = Path(__file__).resolve().parents[2]


class DetailDomainFields(unittest.TestCase):
    def test_rod_trap_and_missing_are_distinct_native_profiles(self):
        root = WORK / "data_sources/assets/game"
        fish = json.loads((root / "Data_Fish.json").read_bytes())
        value = catch_profile(fish["698"], source_refs=["native:698"])
        self.assertEqual(
            (
                value["methodId"],
                value["difficulty"],
                value["motionId"],
                value["minLengthInches"],
                value["maxLengthInches"],
            ),
            ("rod", 78, "mixed", 12, 60),
        )
        trap = catch_profile(fish["715"], source_refs=["native:715"])
        self.assertEqual(
            (
                trap["methodId"],
                trap["difficulty"],
                trap["motionId"],
                trap["minLengthInches"],
                trap["maxLengthInches"],
            ),
            ("trap", None, None, 2, 20),
        )
        self.assertEqual(catch_profile(None, source_refs=[])["methodId"], "unrecorded")
        self.assertEqual(
            catch_profile("Fish/20/Dart/1/10", source_refs=["native"])["motionId"],
            "dart",
        )
        for definition in (
            "Fish/20/unknown/1/10",
            "Fish/20/dart/10/1",
            "Fish/-1/dart/1/10",
            "Fish/trap/.1",
        ):
            with self.subTest(definition=definition), self.assertRaises(ValueError):
                catch_profile(definition, source_refs=["native"])

    def test_rice_and_taro_all_sixteen_water_fertilizer_profession_cases(self):
        crops = json.loads(
            (WORK / "data_sources/assets/game/Data_Crops.json").read_bytes()
        )
        # Fixed native phase-rule examples; no browser calculation is used as
        # the expected value for the producer or vice versa.
        expected = {
            "273": [[8, 7, 6, 5], [7, 6, 5, 4], [6, 5, 4, 3], [5, 4, 3, 2]],
            "831": [[10, 9, 7, 6], [9, 8, 6, 5], [7, 6, 5, 4], [6, 5, 4, 3]],
        }
        for identity, rows in expected.items():
            self.assertTrue(crops[identity]["IsPaddyCrop"])
            actual = []
            for paddy in (False, True):
                for agriculturist in (False, True):
                    actual.append(
                        [
                            growth_calendar(
                                crops[identity]["DaysInPhase"],
                                boost=boost,
                                agriculturist=agriculturist,
                                paddy=paddy,
                                early=False,
                                regrow=-1,
                            )["days"]
                            for boost in (0, 0.1, 0.25, 0.33)
                        ]
                    )
            self.assertEqual(actual, rows)

    def test_fishing_access_uses_native_map_ids_and_transport_rules(self):
        raw = json.loads(
            (WORK / "data_sources/assets/game/Data_Locations.json").read_bytes()
        )
        facts = access_facts(
            WORK,
            "vanilla",
            locations=raw,
            site_names={
                identity: "相同译名"
                for identity in (
                    "Mountain",
                    "Mine20",
                    "Mine60",
                    "Mine100",
                    "Submarine",
                    "Desert",
                    "Caldera",
                    "IslandSouthEast",
                    "IslandSouthEastCave",
                )
            },
        )
        self.assertIn("第20层", facts["Mine20"]["routeText"])
        self.assertIn("第60层", facts["Mine60"]["routeText"])
        self.assertIn("第100层", facts["Mine100"]["routeText"])
        self.assertIn("1000g", facts["Submarine"]["requirementsText"])
        self.assertIn("500g", facts["Desert"]["routeText"])
        self.assertIn("20个金核桃", facts["IslandSouthEast"]["requirementsText"])
        self.assertIn(
            "海盗不在时也可以进洞钓鱼", facts["IslandSouthEastCave"]["routeText"]
        )
        self.assertTrue(
            any(
                "game.island-fishing-access" in ref
                for ref in facts["IslandSouthEastCave"]["sourceRefs"]
            )
        )
        self.assertTrue(
            all(
                value["coverage"] == "known" and value["sourceRefs"]
                for value in facts.values()
            )
        )
        self.assertNotEqual(facts["Mine20"]["routeText"], facts["Mine60"]["routeText"])
        modded = json.loads(
            (WORK / "data_sources/assets/content/Data_Locations.json").read_bytes()
        )
        special = access_facts(
            WORK,
            "modded",
            locations=modded,
            site_names={
                "Custom_FerngillRepublicFrontier": "同名地点",
                "EastScarp_PocketDimension": "同名地点",
                "EastScarp_PirateShip": "同名地点",
            },
        )
        self.assertEqual(
            special["Custom_FerngillRepublicFrontier"]["coverage"], "known"
        )
        self.assertIn(
            "边疆农场", special["Custom_FerngillRepublicFrontier"]["routeText"]
        )
        self.assertEqual(special["EastScarp_PocketDimension"]["coverage"], "known")
        self.assertIn("9级", special["EastScarp_PocketDimension"]["routeText"])
        self.assertEqual(
            special["EastScarp_PirateShip"]["coverage"],
            "unknown",
            "A shared map asset is not a shared native location identity",
        )
        self.assertIn(
            "public-data:content/Data_Locations.json#EastScarp_PirateShip",
            special["EastScarp_PirateShip"]["sourceRefs"],
        )

    def test_all_current_devices_have_native_operation_and_mill_conversions(self):
        script = r"""
import json, sys

sys.path[:0] = ["pipeline/src"]
from stardew_guide.data.guide_context import PROFILE, asset
from stardew_guide.data.processing_equipment import build, catalogue_domains

objects = asset("Data/Objects")
craftables = asset("Data/BigCraftables")
machines = asset("Data/Machines")
data = dict(
    profile=PROFILE,
    objects={id: {"name": row.get("Name") or id} for id, row in objects.items()},
    machines={},
    routes={},
)
domains = catalogue_domains(
    profile=PROFILE,
    machines=machines,
    big_craftables=craftables,
    route_domains={"Mill": ["crops"]},
)
print(json.dumps(build(data, device_domains=domains)))
"""
        for profile, count in (("vanilla", 40), ("modded", 53)):
            with self.subTest(profile=profile):
                run = subprocess.run(
                    [sys.executable, "-B", "-X", "utf8", "-c", script],
                    cwd=WORK,
                    env=dict(os.environ, STARDEW_GUIDE_PROFILE=profile),
                    capture_output=True,
                    text=True,
                    encoding="utf8",
                )
                self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
                model = json.loads(run.stdout)
                self.assertEqual(set(model), {"profile", "devices"})
                self.assertEqual(len(model["devices"]), count)
                rows = {row["id"]: row for row in model["devices"]}
                self.assertTrue(
                    all(
                        row["operation"]["facts"] and row["operation"]["sourceRefs"]
                        for row in rows.values()
                    )
                )
                self.assertFalse(
                    any(
                        fact["id"] == "duration" or fact["label"] == "基础加工时间"
                        for row in rows.values()
                        for fact in row["operation"]["facts"]
                    )
                )
                for mid in ("101", "254", "156"):
                    (mechanism,) = [
                        fact
                        for fact in rows[mid]["operation"]["facts"]
                        if fact["id"] == "time-mechanism"
                    ]
                    self.assertIn("鸡舍大师", mechanism["value"])
                    self.assertIn("0.5", mechanism["value"])
                (crystal,) = [
                    fact
                    for fact in rows["21"]["operation"]["facts"]
                    if fact["id"] == "time-mechanism"
                ]
                self.assertIn("投入的矿物", crystal["value"])
                self.assertNotIn("5000", str(rows["21"]["operation"]))
                if profile == "modded":
                    (rack,) = [
                        fact
                        for fact in rows["Cornucopia_DryingRack"]["operation"]["facts"]
                        if fact["id"] == "time-mechanism"
                    ]
                    self.assertIn("室内", rack["value"])
                    self.assertIn("2.0", rack["value"])
                self.assertEqual(
                    rows["13"]["operation"]["consumables"][0]["itemId"], "(O)382"
                )
                self.assertEqual(rows["13"]["operation"]["consumables"][0]["count"], 1)
                self.assertTrue(
                    any(
                        "地窖" in row["value"]
                        for row in rows["163"]["operation"]["facts"]
                    )
                )
                mill = next(
                    row["value"]
                    for row in rows["Mill"]["operation"]["facts"]
                    if row["id"] == "conversions"
                )
                self.assertIn(" × 3", mill)
                self.assertNotIn("table", mill)


if __name__ == "__main__":
    unittest.main()
