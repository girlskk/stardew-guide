"""Positive native forage membership, conditional sources and numeric facts."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_localization import Localizer as NativeLocalizer
from stardew_guide.data.mobile_forage import project
from stardew_guide.data.mobile_forage_sources import (
    _conditions,
    _location_label,
    load_location_labels,
    occurrences,
)
from stardew_guide.data.source_json import read_source_json

WORK = Path(__file__).resolve().parents[2]


class Localizer:
    strings = {}

    def resolve(self, value):
        return value

    def asset_label(self, asset, key):
        return key


class ForageProjectionTests(unittest.TestCase):
    def test_current_ftm_conditions_are_player_readable_and_keep_additive_year_rules(
        self,
    ):
        conditions = _conditions(
            dict(
                MinimumSpawnsPerDay=0,
                MaximumSpawnsPerDay=2,
                ExtraConditions=dict(
                    Years=["3+"],
                    GameStateQueries=[
                        (
                            "PLAYER_COMBAT_LEVEL Current 3, PLAYER_FORAGING_LEVEL Current 3, "
                            "RANDOM 0.75"
                        )
                    ],
                    CPConditions={"FarmCave": "Bats"},
                ),
            )
        )
        text = "".join(conditions)
        for expected in (
            "第3年起",
            "战斗等级至少3级",
            "采集等级至少3级",
            "75%",
            "果蝠",
            "0–2份",
        ):
            self.assertIn(expected, text)
        self.assertNotIn("PLAYER_", text)
        self.assertIn(
            "阿圭尔",
            "".join(
                _conditions(
                    dict(
                        ExtraConditions=dict(
                            CPConditions={
                                "HasDialogueAnswer": "751600641",
                                "HasDialogueAnswer|contains=751600642": "false",
                            }
                        )
                    )
                )
            ),
        )

    def inputs(self):
        objects = {
            "410": dict(
                Name="Blackberry",
                DisplayName="黑莓",
                Description="浆果",
                Category=-79,
                Price=20,
                Edibility=10,
            ),
            "16": dict(
                Name="Wild Horseradish",
                DisplayName="野山葵",
                Description="采集物",
                Category=-81,
                Price=50,
                Edibility=5,
            ),
            "berry": dict(
                Name="Dewdrop Berry",
                DisplayName="露水浆果",
                Description="原生说明",
                Category=-79,
                Price=45,
                Edibility=90,
                Buffs=[
                    dict(
                        Duration=5143,
                        CustomAttributes=dict(
                            MaxStamina=50, MagneticRadius=75, Speed=2, LuckLevel=2
                        ),
                    )
                ],
            ),
            "crop": dict(
                Name="Ordinary Crop",
                DisplayName="种植水果",
                Category=-79,
                Price=100,
                Edibility=20,
            ),
        }
        locations = {
            "Default": dict(Forage=[]),
            "Beach": dict(
                DisplayName="海滩",
                MinDailyForageSpawn=1,
                MaxDailyForageSpawn=4,
                MaxSpawnedForageAtOnce=6,
                Forage=[
                    dict(
                        Id="berry-rule",
                        ItemId="(O)410",
                        Season=None,
                        Condition="LOCATION_SEASON Here spring summer fall",
                    ),
                    dict(Id="root-rule", ItemId="(O)16", Season=0, Condition=None),
                ],
            ),
        }
        sources = dict(
            profile="vanilla",
            assets={
                "Data/Objects": objects,
                "Data/Locations": locations,
                "Data/Buffs": {},
            },
            vanilla={"Data/Locations": copy.deepcopy(locations)},
            mods=[],
            localizer=Localizer(),
            entries={
                ("vanilla", asset): dict(origin="game", id=asset)
                for asset in ("Data/Locations", "Data/Objects")
            },
        )
        return dict(
            profile="vanilla",
            provenance=dict(sourceId="native-test", gameVersion="1.6.15.24356"),
            packs=[dict(id="V", label="原版")],
            sources=sources,
            owners={key: "V" for key in objects},
            icons={key: "forage/vanilla/" + key + ".png" for key in objects},
            ftm=[],
            location_labels={},
        )

    def test_members_require_positive_spawn_not_category(self):
        output = project(**self.inputs())
        self.assertEqual({row["id"] for row in output["items"]}, {"410", "16"})
        self.assertEqual(output["coverage"]["kind"], "partial")

    def test_season_condition_intersects_explicit_field_and_identity_survives_order(
        self,
    ):
        source = self.inputs()
        before = project(**source)["items"]
        berry = next(row for row in before if row["id"] == "410")
        self.assertEqual(berry["sources"][0]["seasons"], ["spring", "summer", "fall"])
        self.assertFalse(berry["sources"][0]["special"])
        self.assertEqual(berry["sources"][0]["conditions"], [])
        source["sources"]["assets"]["Data/Locations"]["Beach"]["Forage"].reverse()
        after = next(row for row in project(**source)["items"] if row["id"] == "410")
        self.assertEqual(after["sources"][0]["id"], berry["sources"][0]["id"])
        rule = source["sources"]["assets"]["Data/Locations"]["Beach"]["Forage"][1]
        rule["Season"] = 3
        self.assertNotIn("410", [row["id"] for row in project(**source)["items"]])

    def test_spawned_fruit_does_not_get_tiller_bear_still_applies(self):
        berry = next(
            row for row in project(**self.inputs())["items"] if row["id"] == "410"
        )
        self.assertEqual(berry["prices"]["none"], [20, 25, 30, 40])
        self.assertEqual(berry["prices"]["tiller"], [20, 25, 30, 40])
        self.assertEqual(berry["prices"]["bear"], [60, 75, 90, 120])
        self.assertEqual(berry["prices"]["tillerBear"], [60, 75, 90, 120])

    def test_actual_consumption_and_buff_duration_are_not_reference_numbers(self):
        source = self.inputs()
        source["sources"]["assets"]["Data/Locations"]["Beach"]["Forage"] = [
            dict(Id="native-berry", ItemId="berry", Season=None)
        ]
        berry = project(**source)["items"][0]
        self.assertEqual(
            berry["restoration"],
            dict(energy=[225, 315, 405, 585], health=[101, 141, 182, 263]),
        )
        self.assertEqual(
            berry["buffs"][0]["duration"], dict(kind="timed", milliseconds=3600100)
        )
        self.assertEqual(berry["buffs"][0]["attributes"]["MaxStamina"], 50)
        self.assertIn("银星、金星、铱星品质增益持续89分59秒。", berry["notes"])
        self.assertEqual(sum("品质增益持续" in note for note in berry["notes"]), 1)

    def test_ftm_unique_native_name_selector_keeps_native_identity_and_conditions(self):
        source = self.inputs()
        source["ftm"] = [
            (
                "V",
                "native-ftm",
                dict(
                    rejectedNativeIds=set(),
                    Forage_Spawn_Settings=dict(
                        Areas=[
                            dict(
                                UniqueAreaID="native-area",
                                MapName="Beach",
                                SpringItemIndex=["Dewdrop Berry"],
                                SummerItemIndex=["Dewdrop Berry"],
                                ExtraConditions=dict(
                                    Days=["1", "14"], LimitedNumberOfSpawns=1
                                ),
                            )
                        ]
                    ),
                ),
            )
        ]
        berry = next(row for row in project(**source)["items"] if row["id"] == "berry")
        self.assertEqual(berry["sources"][0]["seasons"], ["spring", "summer"])
        self.assertTrue(berry["sources"][0]["special"])
        self.assertTrue(
            any("总生成次数上限" in row for row in berry["sources"][0]["conditions"])
        )
        source["sources"]["assets"]["Data/Objects"]["ambiguous"] = dict(
            source["sources"]["assets"]["Data/Objects"]["berry"]
        )
        source["owners"]["ambiguous"] = "V"
        self.assertNotIn("berry", [row["id"] for row in project(**source)["items"]])

    def test_unknown_mod_location_is_not_pretended_vanilla(self):
        source = self.inputs()
        source["sources"]["assets"]["Data/Locations"]["unknown"] = copy.deepcopy(
            source["sources"]["assets"]["Data/Locations"]["Beach"]
        )
        result, skipped = occurrences(
            sources=source["sources"],
            owners=source["owners"],
            ftm=[],
            location_labels={},
        )
        self.assertTrue(
            all(
                row["locationId"] != "unknown"
                for rows in result.values()
                for row in rows
            )
        )
        self.assertEqual(skipped, 2)

    def test_native_pickup_rejection_cannot_enter_ftm_sources(self):
        source = self.inputs()
        source["ftm"] = [
            (
                "V",
                "native-ftm",
                dict(
                    rejectedNativeIds={"berry"},
                    Forage_Spawn_Settings=dict(
                        Areas=[
                            dict(
                                UniqueAreaID="native-area",
                                MapName="Beach",
                                SpringItemIndex=["Dewdrop Berry"],
                            )
                        ]
                    ),
                ),
            )
        ]
        self.assertNotIn("berry", [row["id"] for row in project(**source)["items"]])

    def test_current_declared_world_map_resolves_native_location_and_chinese_token(
        self,
    ):
        mod = "FlashShifter.StardewValleyExpandedCP"
        relative = (
            "mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/i18n/zh.json"
        )
        translations = read_source_json(WORK / "data_sources/assets" / relative)
        localizer = NativeLocalizer(
            {},
            {mod: translations},
            translation_refs={
                (mod, key): "public-data:" + relative + "#" + key
                for key in translations
            },
        )
        labels = load_location_labels(WORK, dict(profile="modded", localizer=localizer))
        grove = labels["Custom_EnchantedGrove"]
        self.assertEqual(grove["label"], "魔法树林")
        self.assertTrue(
            any(
                "WorldMap.json#Changes/17/Entries/" in ref
                for ref in grove["sourceRefs"]
            )
        )
        self.assertTrue(
            any(
                "i18n/zh.json#DisplayName.EnchantedGrove" in ref
                for ref in grove["sourceRefs"]
            )
        )

    def test_location_label_refs_follow_native_ids_and_missing_title_is_honest(self):
        source = self.inputs()
        source["sources"]["assets"]["Data/Locations"]["Beach"]["DisplayName"] = None
        source["location_labels"] = {
            "Beach": dict(label="实际地图译名", sourceRefs=["native-map#Beach"])
        }
        row = next(item for item in project(**source)["items"] if item["id"] == "410")[
            "sources"
        ][0]
        self.assertEqual(row["location"], "实际地图译名")
        self.assertIn("native-map#Beach", row["sourceRefs"])
        source["location_labels"] = {}
        row = next(item for item in project(**source)["items"] if item["id"] == "410")[
            "sources"
        ][0]
        self.assertEqual(row["location"], "地点名称尚未收录")
        self.assertEqual(row["locationId"], "Beach")

    def test_duplicated_forest_rules_show_actual_distinct_native_regions(self):
        location = (
            "mods/Stardew Valley Expanded/[FTM] Stardew Valley Expanded/content.json"
        )
        document = read_source_json(WORK / "data_sources/assets" / location)
        areas = {
            row["UniqueAreaID"]: row
            for row in document["Forage_Spawn_Settings"]["Areas"]
        }
        region_one = _conditions(areas["Forest West forage area 1"])
        region_two = _conditions(areas["Forest West forage area 2"])
        region_six = _conditions(areas["Forest West forage area 6"])
        self.assertIn(
            "生成区域：横 8–149 格、纵 35–132 格；横 76–152 格、纵 5–35 格。",
            region_one,
        )
        self.assertIn("生成区域：横 80–151 格、纵 9–37 格。", region_two)
        self.assertTrue(
            any("横 57–65 格、纵 144–150 格" in line for line in region_six)
        )
        self.assertNotEqual(region_two, region_six)

    def test_known_unnamed_and_untranslated_locations_have_chinese_display_labels(self):
        for native, label in {
            "FarmCave": "农场洞穴",
            "IslandNorthCave1": "姜岛北部蘑菇洞",
            "Summit": "山顶",
            "EastScarp_GoldenApplePeak": "金苹果峰",
            "EastScarp_DeepMountainCrossroads": "深山岔路口",
        }.items():
            self.assertEqual(_location_label(native, {}, Localizer(), {}), label)
            self.assertEqual(
                _location_label(
                    native,
                    {"DisplayName": "(no translation:author-native-key)"},
                    Localizer(),
                    {},
                ),
                label,
            )


if __name__ == "__main__":
    unittest.main()
