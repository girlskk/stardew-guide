"""Native relation projection regressions for the mobile fish exporter."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_sources import load as load_cooking_sources
from stardew_guide.data.mobile_fish import habitat_context, project, restoration
from stardew_guide.domain.fish.habitats import catch_profile

WORK = Path(__file__).resolve().parents[2]


class MobileFishProjectionTests(unittest.TestCase):
    def inputs(self):
        definition = (
            "Pufferfish/80/floater/1/36/1200 1600/summer/sunny/690 .4 685 .1/"
            "4/.3/.5/0/true"
        )
        habitat = {
            "habitatId": "native-rule:Forest#1",
            "locationId": "Forest",
            "locationAreaId": None,
            "contentPack": "V",
            "location": "森林",
            "seasons": ["summer"],
            "season": "夏",
            "time": "06:00—20:00",
            "weather": "雨天",
            "method": "鱼竿",
            "notes": "仅对应规则",
            "magic": False,
            "rule": {
                "condition": None,
                "requiremagicbait": False,
                "playerposition": None,
                "bobberposition": None,
            },
            "days": [],
            "definition": definition,
            "capture": {
                "method": "rod",
                "times": [[600, 2000]],
                "weatherId": "rain",
                "eventIds": [],
                "ruleKey": "Forest#1",
                "unsupportedPatchConditions": [],
            },
        }
        row = {
            "id": "128",
            "name": "展示名",
            "en": "Display Name",
            "contentPack": "V",
            "base": 30,
            "legendary": False,
            "prices": [[30, 37, 45, 60], [37, 46, 56, 75], [45, 55, 67, 90]],
            "catchProfile": catch_profile(
                definition, source_refs=["native:Data/Fish#128"]
            ),
            "habitats": [habitat],
            "habitatSeasons": ["summer"],
            "habitatSeasonText": "夏",
            "habitatTimeText": "06:00—20:00",
            "habitatLocationText": "森林",
        }
        sites = [
            {
                "id": "Forest|" + area,
                "name": area,
                "locationId": "Forest",
                "locationAreaId": area,
                "contentPack": "V",
                "access": {},
                "entries": [{"fish": "128", "ruleKey": rule}],
            }
            for area, rule in [
                ("River", "Forest#1"),
                ("Lake", "Forest#1"),
                ("Other", "Forest#2"),
            ]
        ]
        return dict(
            profile="vanilla",
            provenance=dict(
                sourceId="test",
                gameVersion="test",
                capturedAt="test",
                environmentLabel="test",
                limitations=[],
            ),
            packs=[],
            fish=[row],
            source_habitats={"128": [habitat]},
            sources={
                "assets": {
                    "Data/Objects": {
                        "128": {
                            "Edibility": 30,
                            "Price": 30,
                            "Name": "Pufferfish",
                            "Category": -4,
                        }
                    },
                    "Data/Buffs": {},
                }
            },
            sites=sites,
            icons={"128": "fish/vanilla/128.png"},
        )

    def test_general_habitat_keeps_all_exact_rule_site_relations(self):
        inputs = self.inputs()
        before = copy.deepcopy(inputs)
        output = project(**inputs)
        self.assertEqual(
            output["fish"][0]["habitats"][0]["siteIds"], ["Forest|River", "Forest|Lake"]
        )
        self.assertEqual(inputs, before)
        self.assertEqual(output["fish"][0]["prices"], before["fish"][0]["prices"])
        self.assertEqual(output["fish"][0]["riveraPrices"], before["fish"][0]["prices"])

    def test_conditional_fish_definition_supplies_recorded_catch_profile(self):
        inputs = self.inputs()
        row = inputs["fish"][0]
        row["catchProfile"] = catch_profile(None, source_refs=[])
        native = inputs["source_habitats"]["128"][0]
        native["sources"] = ["author:Data/Fish#128"]
        actual = project(**inputs)["fish"][0]["catchProfile"]
        self.assertEqual(actual["difficulty"], 80)
        self.assertEqual(actual["motionId"], "floater")
        self.assertEqual(actual["sourceRefs"], ["author:Data/Fish#128"])

    def test_translated_names_do_not_determine_identity(self):
        inputs = self.inputs()
        inputs["fish"][0]["name"] = "另一个名字"
        inputs["sites"][0]["name"] = "另一个地点"
        output = project(**inputs)
        self.assertEqual(output["fish"][0]["id"], "128")
        self.assertEqual(
            output["fish"][0]["habitats"][0]["siteIds"], ["Forest|River", "Forest|Lake"]
        )

    def test_trap_does_not_invent_rod_relation(self):
        inputs = self.inputs()
        inputs["fish"][0]["habitats"][0]["capture"]["method"] = "trap"
        inputs["fish"][0]["habitats"][0]["capture"]["ruleKey"] = None
        output = project(**inputs)["fish"][0]["habitats"][0]
        self.assertEqual(output["siteIds"], [])
        self.assertIsNone(output["context"]["minimumFishingLevel"])

    def test_minimum_level_respects_location_gate_and_ignored_definition(self):
        native = self.inputs()["source_habitats"]["128"][0]
        self.assertEqual(habitat_context(native)["minimumFishingLevel"], 0)
        fields = native["definition"].split("/")
        fields[12] = "6"
        native["definition"] = "/".join(fields)
        native["rule"]["minfishinglevel"] = 3
        self.assertEqual(habitat_context(native)["minimumFishingLevel"], 6)
        native["rule"]["ignorefishdatarequirements"] = True
        self.assertEqual(habitat_context(native)["minimumFishingLevel"], 3)
        native["rule"]["ignorefishdatarequirements"] = False
        native["rule"]["requiremagicbait"] = True
        self.assertEqual(habitat_context(native)["minimumFishingLevel"], 3)
        native.update(locationId="Mine20")
        native["capture"]["ruleKey"] = "Mine20#special:158"
        native.pop("definition")
        self.assertEqual(habitat_context(native)["minimumFishingLevel"], 0)

    def test_native_legend_metadata_and_four_quality_restoration(self):
        definitions = json.loads(
            (WORK / "data_sources/assets/game/Data_Fish.json").read_text("utf-8-sig")
        )
        profile = catch_profile(
            definitions["163"], source_refs=["public-data:game/Data_Fish.json#163"]
        )
        self.assertEqual(profile["difficulty"], 110)
        self.assertEqual(profile["motionId"], "mixed")
        self.assertEqual(
            (profile["minLengthInches"], profile["maxLengthInches"]), (50, 50)
        )
        sources = load_cooking_sources(WORK, "vanilla")
        self.assertEqual(sources["assets"]["Data/Objects"]["163"]["Edibility"], 200)
        self.assertEqual(
            restoration("163", sources),
            {"energy": [500, 700, 900, 1300], "health": [225, 315, 405, 585]},
        )

    def test_restoration_distinguishes_inedible_zero_and_negative_values(self):
        sources = self.inputs()["sources"]
        obj = sources["assets"]["Data/Objects"]["128"]
        obj["Edibility"] = -300
        self.assertIsNone(restoration("128", sources))
        obj["Edibility"] = 0
        self.assertEqual(
            restoration("128", sources),
            {"energy": [0, 0, 0, 0], "health": [0, 0, 0, 0]},
        )
        obj["Edibility"] = -5
        self.assertEqual(
            restoration("128", sources),
            {"energy": [-12, -17, -22, -32], "health": [0, 0, 0, 0]},
        )
        sources["assets"]["spacechase0.SpaceCore/ObjectExtensionData"] = {
            "128": {
                "EatenHealthRestoredOverride": -4,
                "EatenStaminaRestoredOverride": -6,
            }
        }
        self.assertEqual(
            restoration("128", sources),
            {"energy": [-6, -6, -6, -6], "health": [-4, -4, -4, -4]},
        )

    def test_distinct_native_rules_at_one_place_remain_distinct(self):
        inputs = self.inputs()
        other = copy.deepcopy(inputs["fish"][0]["habitats"][0])
        other["habitatId"] = "native-rule:Forest#2"
        other["capture"]["ruleKey"] = "Forest#2"
        inputs["fish"][0]["habitats"].append(other)
        inputs["source_habitats"]["128"].append(other)
        output = project(**inputs)["fish"][0]["habitats"]
        self.assertEqual(
            [entry["context"]["ruleKey"] for entry in output], ["Forest#1", "Forest#2"]
        )
        self.assertEqual(output[1]["siteIds"], ["Forest|Other"])

    def test_special_context_comes_from_native_inputs_and_survives_translation(self):
        inputs = self.inputs()
        native = inputs["source_habitats"]["128"][0]
        native["rule"]["bobberposition"] = dict(x=51, y=100, width=15, height=255)
        expected = habitat_context(native)
        self.assertEqual(expected["specialReasons"], ["position"])
        self.assertEqual(
            expected["bobberPosition"], dict(x=51, y=100, width=15, height=255)
        )
        native.update(
            location="翻译后的森林",
            notes="魔法鱼饵／节庆／任务并不是数据",
            season="翻译",
            time="翻译",
            weather="翻译",
            method="翻译",
        )
        self.assertEqual(habitat_context(native), expected)
        self.assertEqual(
            project(**inputs)["fish"][0]["habitats"][0]["context"], expected
        )

    def test_native_special_contexts_do_not_depend_only_on_event_ids(self):
        base = self.inputs()["source_habitats"]["128"][0]
        cases = [
            ({"rule": {"requiremagicbait": True}}, ["magic-bait"]),
            ({"capture": {"eventIds": ["191393"]}}, ["event"]),
            (
                {
                    "rule": {"condition": "IS_PASSIVE_FESTIVAL_OPEN TroutDerby"},
                    "days": [20, 21],
                },
                ["festival", "date"],
            ),
            ({"locationId": "Submarine", "days": [15, 16, 17]}, ["festival", "date"]),
            (
                {
                    "rule": {
                        "condition": "PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current LEGENDARY_FAMILY"
                    }
                },
                ["special-order"],
            ),
            ({"days": [7]}, ["date"]),
            ({"rule": {"condition": "IS_ISLAND Here"}}, ["other-condition"]),
            (
                {
                    "capture": {
                        "unsupportedPatchConditions": [
                            {"key": "Weather", "value": "storm"}
                        ]
                    }
                },
                ["unsupported"],
            ),
        ]
        for changes, expected in cases:
            with self.subTest(changes=changes):
                native = copy.deepcopy(base)
                for key, value in changes.items():
                    if isinstance(value, dict):
                        native[key].update(value)
                    else:
                        native[key] = value
                self.assertEqual(habitat_context(native)["specialReasons"], expected)
        derby = copy.deepcopy(base)
        derby["rule"]["condition"] = "IS_PASSIVE_FESTIVAL_OPEN TroutDerby"
        self.assertEqual(habitat_context(derby)["festivalIds"], ["TroutDerby"])

    def test_negative_family_order_and_common_conditions_stay_ordinary(self):
        native = self.inputs()["source_habitats"]["128"][0]
        native["rule"]["condition"] = (
            "!PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current LEGENDARY_FAMILY, "
            "WEATHER Here Rain Storm GreenRain, LOCATION_SEASON Here Spring, TIME 600 2000"
        )
        context = habitat_context(native)
        self.assertEqual(context["specialReasons"], [])
        self.assertEqual(context["condition"], native["rule"]["condition"])

    def test_special_reason_order_is_stable_and_duplicate_festivals_are_removed(self):
        native = self.inputs()["source_habitats"]["128"][0]
        native["rule"].update(
            requiremagicbait=True,
            playerposition=dict(x=-1, y=2, width=1, height=1),
            condition="IS_ISLAND Here, IS_PASSIVE_FESTIVAL_OPEN TroutDerby, "
            "PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current LEGENDARY_FAMILY, "
            "IS_PASSIVE_FESTIVAL_OPEN TroutDerby",
        )
        native["capture"].update(eventIds=["191393"], weatherId="unsupported")
        native["days"] = [21, 20, 20]
        context = habitat_context(native)
        self.assertEqual(
            context["specialReasons"],
            [
                "magic-bait",
                "event",
                "festival",
                "date",
                "position",
                "special-order",
                "other-condition",
                "unsupported",
            ],
        )
        self.assertEqual(context["days"], [20, 21])
        self.assertEqual(context["festivalIds"], ["TroutDerby"])

    def test_position_and_days_reject_invalid_native_values(self):
        base = self.inputs()["source_habitats"]["128"][0]
        for rectangle in [
            dict(x=1.5, y=2, width=1, height=1),
            dict(x=1, y=2, width=0, height=1),
        ]:
            native = copy.deepcopy(base)
            native["rule"]["bobberposition"] = rectangle
            with self.assertRaisesRegex(ValueError, "position"):
                habitat_context(native)
        for days in [[0], [29], [True], [1, True]]:
            native = copy.deepcopy(base)
            native["days"] = days
            with self.assertRaisesRegex(ValueError, "days"):
                habitat_context(native)

    def test_dangling_site_fish_fails_at_data_boundary(self):
        inputs = self.inputs()
        inputs["sites"][0]["entries"][0]["fish"] = "missing"
        with self.assertRaisesRegex(ValueError, "absent fish"):
            project(**inputs)

    def test_duplicate_native_id_fails_at_data_boundary(self):
        inputs = self.inputs()
        inputs["fish"].append(copy.deepcopy(inputs["fish"][0]))
        with self.assertRaisesRegex(ValueError, "Duplicate native fish"):
            project(**inputs)


if __name__ == "__main__":
    unittest.main()
