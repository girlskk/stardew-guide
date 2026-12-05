"""Independent native-weather and annual-average pig planning contracts."""

import json
import sys
import unittest
from contextlib import contextmanager
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.pig_planning import (
    ASSETS_ID,
    METHOD_IDS,
    METHODS_ID,
    evidence_files,
    load,
)
from stardew_guide.data.public_evidence import clear_evidence_cache, read_evidence_json
from stardew_guide.domain.animals.planning import weather_reference

WORK = Path(__file__).resolve().parents[2]


class PigPlanning(unittest.TestCase):
    def test_current_evidence_rejects_duplicate_identity_path_and_method(self):
        package = WORK / "data_sources"
        manifest_path = package / "evidence.json"
        methods_path = package / "semantics/animal-weather.json"
        original_read = Path.read_text
        manifest = json.loads(original_read(manifest_path, encoding="utf-8"))
        semantic = json.loads(original_read(methods_path, encoding="utf-8"))

        @contextmanager
        def replace_json(path, document):
            def read(actual, *args, **kwargs):
                return (
                    json.dumps(document)
                    if actual == path
                    else original_read(actual, *args, **kwargs)
                )

            clear_evidence_cache()
            try:
                with patch.object(Path, "read_text", autospec=True, side_effect=read):
                    yield
            finally:
                clear_evidence_cache()

        for name, change in (
            (
                "duplicate-id",
                lambda value: value["collections"]["animal-weather"][
                    "entryIds"
                ].__setitem__(1, ASSETS_ID),
            ),
            (
                "duplicate-path",
                lambda value: value["records"][METHODS_ID].update(
                    path=value["records"][ASSETS_ID]["path"]
                ),
            ),
            (
                "outside-path",
                lambda value: value["records"][METHODS_ID].update(
                    path="../outside.json"
                ),
            ),
            (
                "absolute-path",
                lambda value: value["records"][METHODS_ID].update(path="/outside.json"),
            ),
        ):
            damaged = deepcopy(manifest)
            change(damaged)
            with (
                self.subTest(name=name),
                replace_json(manifest_path, damaged),
                self.assertRaises(ValueError),
            ):
                evidence_files(WORK)
        for name, change in (
            (
                "duplicate-method",
                lambda value: value["methodIds"].append(value["methodIds"][0]),
            ),
            ("record-schema-bool", lambda value: value.update(schemaVersion=True)),
            ("record-version", lambda value: value.update(gameVersion="unknown")),
        ):
            damaged = deepcopy(semantic)
            change(damaged)
            with (
                self.subTest(name=name),
                replace_json(methods_path, damaged),
                self.assertRaises(ValueError),
            ):
                load(WORK)

    def test_declared_native_evidence_has_only_real_current_consumers(self):
        manifest, files = evidence_files(WORK)
        self.assertEqual(len(files), 4)
        self.assertEqual(manifest["gameVersion"], "1.6.15.24356")
        for entry in manifest["entries"]:
            for consumer in entry["consumers"]:
                self.assertTrue((WORK / consumer).is_file(), consumer)
        self.assertEqual(manifest["packageId"], "animal-weather")

    def test_native_weather_and_pig_semantics_back_the_reference(self):
        assets = read_evidence_json(WORK, ASSETS_ID)["assets"]
        semantic = read_evidence_json(WORK, METHODS_ID)
        methods = {method["id"]: method for method in semantic["methods"]}
        self.assertEqual(len(methods), 5)
        summer = "\n".join(methods[METHOD_IDS["summer"]]["instructions"])
        self.assertIn("ldc.r4 0.12", summer)
        self.assertIn("ldc.r4 0.003", summer)
        self.assertIn("StardewValley.Game1::dayOfMonth", summer)
        daily = methods[METHOD_IDS["daily"]]["instructions"]
        offset = next(
            i
            for i, line in enumerate(daily[:-2])
            if "ldc.i4.1" in line and "WorldDate::set_TotalDays" in daily[i + 2]
        )
        self.assertIn(": add", daily[offset + 1])
        self.assertIn("WorldDate::set_TotalDays", daily[offset + 2])
        green_flag = next(
            i
            for i, line in enumerate(daily)
            if "LocationWeather::set_IsGreenRain" in line
        )
        self.assertNotIn(
            "LocationWeather::set_IsRaining",
            "\n".join(daily[green_flag - 2 : green_flag + 2]),
        )
        overrides = "\n".join(methods[METHOD_IDS["overrides"]]["instructions"])
        self.assertIn("ldc.i4.s 13\nIL_0077: rem", overrides)
        self.assertIn("Utility::isFestivalDay", overrides)
        self.assertEqual(
            methods[METHOD_IDS["green"]]["embeddedInt32Arrays"][0]["values"],
            [5, 6, 7, 14, 15, 16, 18, 23],
        )
        pig = "\n".join(methods[METHOD_IDS["pig"]]["instructions"])
        self.assertIn("ldc.r8 0.002", pig)
        self.assertIn("ldc.r8 1500", pig)
        self.assertIn(
            "Game1::timeOfDay",
            pig,
            "Do not claim independent trials or a guaranteed exact daily average",
        )
        # Non-winter passive festival replacements do not force valley weather.
        for festival in assets["Data/PassiveFestivals"].values():
            if festival["Season"] != "Winter":
                self.assertTrue(
                    festival["MapReplacements"] is None
                    or set(festival["MapReplacements"]) == {"Desert"}
                )

    def test_reference_is_annual_weather_mean_not_a_real_season_schedule(self):
        facts = load(WORK)
        self.assertNotIn("schemaVersion", facts)
        self.assertEqual(
            facts["referenceWeatherDaysBySeason"],
            dict(spring=23.425, summer=22.484, fall=23.425, winter=0),
        )
        self.assertEqual(facts["referenceAnnualWeatherDays"], 69.334)
        self.assertEqual(facts["firstYearAnnualWeatherDays"], 69.066)
        self.assertEqual(facts["defaultForageDaysPerSeason"], 17.3)
        self.assertEqual(
            round(facts["firstYearAnnualWeatherDays"] / facts["seasonsPerYear"], 1),
            17.3,
        )
        self.assertEqual(facts["defaultTrufflesPerForageDay"], 3)
        self.assertAlmostEqual(
            1 / (1 - 1000 / facts["continuationFriendshipDivisor"]), 3
        )

    def test_pure_weather_rule_uses_explicit_probability_offset_and_winter(self):
        facts = dict(
            seasonDays=28,
            seasonsPerYear=4,
            springFallRainChance=0,
            summerBaseRainChance=0,
            summerDailyRainIncrement=0,
            greenRainDays=[5, 6, 7, 14, 15, 16, 18, 23],
            festivalDays=dict(
                spring=[13, 24], summer=[11, 28], fall=[16, 27], winter=[8, 25]
            ),
            summerForcedStormDivisor=13,
            weatherGenerationDayOffset=1,
            firstYearSpringRain={1: False, 2: False, 3: True, 4: False, 5: False},
        )
        before = deepcopy(facts)
        result = weather_reference(facts)
        self.assertEqual(result["referenceAnnualWeatherDays"], 82)
        self.assertEqual(result["firstYearAnnualWeatherDays"], 81)
        self.assertEqual(result["defaultForageDaysPerSeason"], 20.5)
        self.assertEqual(result["referenceWeatherDaysBySeason"]["winter"], 0)
        self.assertEqual(facts, before)
        for invalid in [None, float("nan"), -1, 1.1]:
            changed = deepcopy(facts)
            changed["springFallRainChance"] = invalid
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                weather_reference(changed)


if __name__ == "__main__":
    unittest.main()
