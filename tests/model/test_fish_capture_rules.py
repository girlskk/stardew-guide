"""Independent current capture contracts, with no generated-data oracle."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def definition(*, times="600 2600", weather="both"):
    # The legacy Data/Fish season slot deliberately says winter. Location rules
    # and their complete definition variants determine actual seasons.
    return "/".join(
        [
            "Test",
            "50",
            "mixed",
            "1",
            "0",
            times,
            "winter",
            weather,
            "1",
            "5",
            ".1",
            ".25",
            "0",
            "false",
        ]
    )


def facts(
    rule=None,
    *,
    data=None,
    when=None,
    definition_when=None,
    location="Beach",
    method="rod",
    inherited=False,
):
    from stardew_guide.domain.fish import habitats

    return habitats.evaluate(
        {"_rulekey": "Beach#0"} if rule is None else rule,
        definition() if data is None else data,
        when={} if when is None else when,
        definition_when={} if definition_when is None else definition_when,
        location_id=location,
        method=method,
        inherited=inherited,
    )


class FishCaptureRuleContracts(unittest.TestCase):
    def test_fresh_import_and_real_call_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]
from test_fish_capture_rules import definition


def reject(*args, **kwargs):
    raise AssertionError("Pure capture rules must not read data or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.fish import habitats

    result = habitats.evaluate(
        {"_rulekey": "Beach#0"},
        definition(),
        when={},
        definition_when={},
        location_id="Beach",
        method="rod",
        inherited=False,
    )
    assert result["capture"]["times"] == [[600, 2600]]
    assert result["capture"]["weatherId"] == "all"
    assert habitats.identity("Beach", result, definition())
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.build.stages.fish_habitats",
        "stardew_guide.data.fishing_sites",
        "stardew_guide.data.habitat_extract",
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
                str(WORK),
                str(WORK / "pipeline/src"),
                str(Path(__file__).parent),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_exact_current_capture_and_location_seasons(self):
        result = facts()
        self.assertEqual(
            result["capture"],
            {
                "method": "rod",
                "times": [[600, 2600]],
                "weatherId": "all",
                "eventIds": [],
                "inherited": False,
                "unsupportedPatchConditions": [],
                "ruleKey": "Beach#0",
            },
        )
        self.assertEqual(result["seasons"], ["spring", "summer", "fall", "winter"])
        self.assertEqual(result["days"], [])
        result = facts(
            {
                "_rulekey": "Beach#0",
                "season": 3,
                "condition": "LOCATION_SEASON Here fall winter",
            },
            when={"Season": "spring,winter"},
            definition_when={"Season": "winter"},
        )
        self.assertEqual(result["seasons"], ["winter"])

    def test_raw_hhmm_intersection_cross_midnight_and_ignore(self):
        result = facts(
            {"_rulekey": "Beach#0", "condition": "TIME 1800 2500"},
            data=definition(times="600 1200 1800 2600"),
        )
        self.assertEqual(result["capture"]["times"], [[1800, 2510]])
        for flag in ("ignorefishdatarequirements", "requiremagicbait"):
            with self.subTest(flag=flag):
                result = facts(
                    {"_rulekey": "Beach#0", flag: True},
                    data=definition(times="1800 2600", weather="rainy"),
                )
                self.assertEqual(result["capture"]["times"], [[600, 2600]])
                self.assertEqual(result["capture"]["weatherId"], "all")
        self.assertEqual(
            facts(
                {"_rulekey": "Beach#0", "condition": "TIME 1300 1400"},
                data=definition(times="600 1200"),
            )["capture"]["times"],
            [],
        )

    def test_festival_and_night_market_dates_are_independent_facts(self):
        squid = facts(
            {"_rulekey": "Beach#1", "condition": "IS_PASSIVE_FESTIVAL_OPEN SquidFest"}
        )
        self.assertEqual((squid["seasons"], squid["days"]), (["winter"], [12, 13]))
        trout = facts(
            {"_rulekey": "River#1", "condition": "IS_PASSIVE_FESTIVAL_OPEN TroutDerby"}
        )
        self.assertEqual((trout["seasons"], trout["days"]), (["summer"], [20, 21]))
        night = facts({"_rulekey": "Submarine#0"}, location="Submarine")
        self.assertEqual(
            (night["seasons"], night["days"], night["capture"]["times"]),
            (["winter"], [15, 16, 17], [[1700, 2600]]),
        )
        incompatible = facts(
            {
                "_rulekey": "BeachNightMarket#1",
                "condition": "IS_PASSIVE_FESTIVAL_OPEN SquidFest",
            },
            location="BeachNightMarket",
        )
        self.assertEqual(incompatible["days"], [])
        for condition in (
            "IS_PASSIVE_FESTIVAL_OPEN NotSquidFest",
            "IS_PASSIVE_FESTIVAL_OPEN SquidFestExtra",
            "IS_PASSIVE_FESTIVAL_OPEN TroutDerbyExtra",
            "OTHER SquidFest",
            "!IS_PASSIVE_FESTIVAL_OPEN SquidFest",
            "IS_PASSIVE_FESTIVAL_OPEN SquidFest extra",
        ):
            with self.subTest(condition=condition):
                result = facts({"_rulekey": "Beach#1", "condition": condition})
                self.assertEqual(
                    (result["seasons"], result["days"]),
                    (["spring", "summer", "fall", "winter"], []),
                )

    def test_known_weather_and_complete_rain_tokens(self):
        for raw, identifier in [("both", "all"), ("rainy", "rain"), ("sunny", "dry")]:
            with self.subTest(raw=raw):
                self.assertEqual(
                    facts(data=definition(weather=raw))["capture"]["weatherId"],
                    identifier,
                )
        for tokens in ("Rain", "Rain Storm GreenRain", "Storm GreenRain", "GreenRain"):
            with self.subTest(tokens=tokens):
                result = facts(
                    {"_rulekey": "Mountain#0", "condition": "WEATHER Here " + tokens}
                )
                self.assertEqual(
                    (result["rawWeather"], result["capture"]["weatherId"]),
                    ("rainy", "rain"),
                )

    def test_unknown_weather_is_not_guessed_from_a_substring(self):
        for raw in ("RainUnknown", "Rain Snow", "GreenRainUnknown", "Snow", "Wind"):
            with self.subTest(raw=raw):
                result = facts(
                    {"_rulekey": "Beach#0", "condition": "WEATHER Here " + raw}
                )
                self.assertEqual(
                    (result["rawWeather"], result["capture"]["weatherId"]),
                    (raw, "unsupported"),
                )
        self.assertEqual(
            facts(data=definition(weather="cloudy"))["capture"]["weatherId"],
            "unsupported",
        )

    def test_events_patch_conditions_and_inheritance_are_not_notes(self):
        result = facts(
            {
                "_rulekey": "Child#0>Parent#1",
                "condition": "PLAYER_HAS_SEEN_EVENT Current E2, PLAYER_HAS_SEEN_EVENT Current E1",
                "notes": "显示文字不含任何剧情",
            },
            when={
                "Has Seen Event": "E2",
                "Season": "spring",
                "HasMod|contains=CP": True,
                "Toggle": "yes",
            },
            definition_when={"HasSeenEvent": "E3", "Toggle": "yes", "Other": "off"},
            inherited=True,
        )
        self.assertEqual(result["capture"]["eventIds"], ["E2", "E1", "E3"])
        self.assertTrue(result["capture"]["inherited"])
        self.assertEqual(
            result["capture"]["unsupportedPatchConditions"],
            [{"key": "Toggle", "value": "yes"}, {"key": "Other", "value": "off"}],
        )
        plain = facts(
            {"_rulekey": "Beach#0", "notes": "继承；待确认补丁条件；剧情（123）"}
        )
        self.assertEqual(
            (
                plain["capture"]["eventIds"],
                plain["capture"]["inherited"],
                plain["capture"]["unsupportedPatchConditions"],
            ),
            ([], False, []),
        )

    def test_trap_and_three_explicit_mine_identities(self):
        trap = facts(
            {"trapType": "ocean"},
            method="trap",
            data="any captured trap definition",
            when={"Season": "summer"},
            location="ocean",
        )
        self.assertEqual(
            (
                trap["capture"]["method"],
                trap["capture"]["ruleKey"],
                trap["capture"]["times"],
                trap["capture"]["weatherId"],
                trap["seasons"],
            ),
            ("trap", None, [], "all", ["summer"]),
        )
        for location, item in [
            ("Mine20", "158"),
            ("Mine60", "161"),
            ("Mine100", "162"),
        ]:
            with self.subTest(location=location):
                key = location + "#special:" + item
                mine = facts(
                    {"_rulekey": key},
                    location=location,
                    data=definition(times="1800 2000", weather="rainy"),
                )
                self.assertEqual(
                    (
                        mine["capture"]["ruleKey"],
                        mine["capture"]["times"],
                        mine["capture"]["weatherId"],
                    ),
                    (key, [[600, 2600]], "all"),
                )
                with self.assertRaises(ValueError):
                    facts({"_rulekey": location + "|legacy"}, location=location)

    def test_identity_excludes_display_and_seasons_but_keeps_business_facts(self):
        from stardew_guide.domain.fish import habitats

        original = facts()
        expected = habitats.identity("Beach", original, definition())
        changed = deepcopy(original)
        changed.update(
            location="另一译名",
            time="不同格式",
            weather="翻译",
            notes="继承；待确认补丁条件",
            seasons=["winter"],
        )
        self.assertEqual(habitats.identity("Beach", changed, definition()), expected)
        changed["days"] = [12, 13]
        self.assertNotEqual(habitats.identity("Beach", changed, definition()), expected)
        first = facts(data=definition(weather="unknown-a"))
        second = facts(data=definition(weather="unknown-b"))
        self.assertNotEqual(
            habitats.identity("Beach", first, None),
            habitats.identity("Beach", second, None),
        )

    def test_inputs_are_not_mutated_and_current_required_inputs_fail(self):
        from stardew_guide.domain.fish import habitats

        rule = {"_rulekey": "Beach#0", "condition": "PLAYER_HAS_SEEN_EVENT Current E1"}
        when = {"Toggle": "yes"}
        before = deepcopy((rule, when))
        result = facts(rule, when=when)
        result["capture"]["eventIds"].append("caller-only")
        result["capture"]["unsupportedPatchConditions"][0]["value"] = "caller-only"
        self.assertEqual((rule, when), before)
        with self.assertRaises(KeyError):
            facts({})
        for change in (
            {"rule": {"_rulekey": ""}},
            {"inherited": 1},
            {"method": "鱼竿"},
            {"location": ""},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                facts(**change)
        with self.assertRaises(TypeError):
            habitats.evaluate(rule, definition())
        with self.assertRaises(ValueError):
            habitats.evaluate(
                rule,
                definition(),
                when=None,
                definition_when={},
                location_id="Beach",
                method="rod",
                inherited=False,
            )

    def test_summary_groups_real_location_time_and_season_facts_not_labels(self):
        from stardew_guide.render.fish_habitat_ui import enrich

        def habitat(location, area, *, seasons=None, times=None, label="同名地点"):
            return {
                "locationId": location,
                "locationAreaId": area,
                "location": label,
                "seasons": ["spring", "summer"] if seasons is None else seasons,
                "season": "所有翻译都一样",
                "time": "同名时段",
                "capture": {"times": [[600, 1200]] if times is None else times},
                "rule": {},
            }

        source = {
            "fish-id": [
                habitat("Town", "River"),
                habitat("Town", "River", label="另一译名"),
                habitat("Town", "Lake"),
                habitat("OtherTown", "River"),
            ]
        }
        before = deepcopy(source)
        row = enrich([{"id": "fish-id"}], source)[0]
        self.assertEqual(row["habitatLocationText"], "同名地点；同名地点；同名地点")
        self.assertEqual(row["habitatTimeText"], "同名时段")
        self.assertFalse(row["habitatVaries"])
        self.assertEqual(source, before)
        source["fish-id"][0]["sources"] = ["local source evidence retained upstream"]
        projected = enrich([{"id": "fish-id"}], source)[0]
        self.assertNotIn(
            "sources",
            projected["habitats"][0],
            "Local evidence is not duplicated in the acquisition dialog payload",
        )
        self.assertEqual(
            source["fish-id"][0]["sources"], ["local source evidence retained upstream"]
        )
        source["fish-id"][1]["seasons"] = ["summer", "spring"]
        self.assertFalse(enrich([{"id": "fish-id"}], source)[0]["habitatVaries"])
        source["fish-id"][1]["seasons"] = ["fall"]
        source["fish-id"][1]["capture"]["times"] = [[1200, 2600]]
        changed = enrich([{"id": "fish-id"}], source)[0]
        self.assertTrue(changed["habitatVaries"])
        self.assertEqual(changed["habitatTimeText"], "依钓点／方式变化")
        for entry in source["fish-id"]:
            entry["capture"]["times"] = [[600, 2600]]
            entry["time"] = "全天的其他译法"
        self.assertEqual(
            enrich([{"id": "fish-id"}], source)[0]["habitatTimeText"], "全天"
        )

    def test_summary_requires_area_identity_and_source_counts_keep_same_name_owners(
        self,
    ):
        from stardew_guide.render.fish_habitat_ui import content_counts, enrich

        records = [
            {"id": "one", "contentPack": "V", "pack": "同名"},
            {"id": "two", "contentPack": "SVE", "pack": "同名"},
            {"id": "three", "contentPack": "V", "pack": "另一译名"},
        ]
        self.assertEqual(content_counts(records), {"V": 2, "SVE": 1})
        for record in records:
            record["pack"] = "重译"
        self.assertEqual(content_counts(records), {"V": 2, "SVE": 1})
        for invalid in ({"pack": "V"}, {"contentPack": ""}, {"contentPack": None}):
            with (
                self.subTest(record=invalid),
                self.assertRaises((KeyError, ValueError)),
            ):
                content_counts([invalid])
        habitat = {
            "locationId": "Beach",
            "locationAreaId": None,
            "location": "label",
            "seasons": ["spring"],
            "season": "label",
            "time": "label",
            "capture": {"times": []},
            "rule": {},
        }
        self.assertEqual(
            enrich([{"id": "F"}], {"F": [habitat]})[0]["habitatLocationText"], "label"
        )
        for invalid in ("", " River", False, 1):
            with self.subTest(area=invalid), self.assertRaises(ValueError):
                enrich([{"id": "F"}], {"F": [{**habitat, "locationAreaId": invalid}]})
        del habitat["locationAreaId"]
        with self.assertRaises(KeyError):
            enrich([{"id": "F"}], {"F": [habitat]})

    def test_legendary_order_uses_id_and_rule_while_title_is_only_display(self):
        import stardew_guide.data.fishing_sites as fishing_sites

        order = {"SpecialRule": "LEGENDARY_FAMILY", "Name": "[QiChallenge8_Name]"}
        values = {
            "Data_SpecialOrders.json": {"QiChallenge8": order},
            "Strings_SpecialOrderStrings.zh-CN.json": {
                "QiChallenge8_Name": "Different title"
            },
        }
        fishing_sites.legendary_order_name.cache_clear()
        self.addCleanup(fishing_sites.legendary_order_name.cache_clear)
        with patch.object(
            fishing_sites, "_supplement", side_effect=lambda key: (values[key], key)
        ):
            self.assertEqual(fishing_sites.legendary_order_name(), "Different title")
            values["Strings_SpecialOrderStrings.zh-CN.json"]["QiChallenge8_Name"] = (
                "重译任务"
            )
            fishing_sites.legendary_order_name.cache_clear()
            self.assertEqual(fishing_sites.legendary_order_name(), "重译任务")
            order["SpecialRule"] = "OTHER_RULE"
            fishing_sites.legendary_order_name.cache_clear()
            with self.assertRaises(ValueError):
                fishing_sites.legendary_order_name()

    def test_event_evidence_uses_stable_keys_and_tokens_after_retranslation(self):
        import stardew_guide.data.fishing_sites as fishing_sites

        root = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"
        labels = {
            key: "arbitrary translated text"
            for key in (
                "Willy.Event2.01",
                "Morris.10Hearts3.01",
                "Morris.10Hearts3.11",
                "Camilla.Kittyfish.06",
            )
        }
        election = "{{i18n:Morris.10Hearts3.01}} {{i18n:Morris.10Hearts3.11}}"
        morris = {
            "Changes": [
                {
                    "Target": "Data/Events/Custom_JojaEmporium",
                    "Entries": {"5553214": "source"},
                },
                {
                    "When": {"HasSeenEvent": "6665297"},
                    "Entries": {"5553210/H": "source"},
                },
                {"Entries": {"6665293/w sunny/t 800 1700/H": election}},
            ]
        }
        for identity, previous in [
            ("6665297/H", "6665296"),
            ("6665296/H", "6665295"),
            ("6665295/H", "6665294"),
            ("6665294/w sunny/t 1100 1600/H", "6665293"),
        ]:
            morris["Changes"].append(
                {"When": {"HasSeenEvent": previous}, "Entries": {identity: "source"}}
            )
        values = {
            "i18n/zh.json": labels,
            "code/NPCs/Morris.json": morris,
            "code/NPCs/Willy.json": {
                "Changes": [
                    {
                        "When": {"HasSeenEvent": "5553214"},
                        "Entries": {
                            "1056732/t 900 1400/w sunny": "{{i18n:Willy.Event2.01}}"
                        },
                    }
                ]
            },
            "code/NPCs/Camilla.json": {
                "Changes": [
                    {
                        "Entries": {
                            "69069247/z spring/z summer/z winter": (
                                "changeLocation Custom_ShearwaterBridge "
                                "{{i18n:Camilla.Kittyfish.06}}"
                            )
                        }
                    }
                ]
            },
        }

        def source(relative):
            self.assertTrue(relative.startswith(root))
            key = relative.removeprefix(root)
            return values[key], key

        fishing_sites.event_description.cache_clear()
        self.addCleanup(fishing_sites.event_description.cache_clear)
        with patch.object(fishing_sites, "_mod_source", side_effect=source):
            expected = {
                identity: fishing_sites.event_description(identity)
                for identity in ("1056732", "5553210", "69069247")
            }
            labels.update({key: "全部改为相同译名" for key in labels})
            fishing_sites.event_description.cache_clear()
            self.assertEqual(
                {
                    identity: fishing_sites.event_description(identity)
                    for identity in expected
                },
                expected,
            )
            values["code/NPCs/Willy.json"]["Changes"][0]["Entries"][
                "1056732/t 900 1400/w sunny"
            ] = "forged token"
            fishing_sites.event_description.cache_clear()
            with self.assertRaises(AssertionError):
                fishing_sites.event_description("1056732")
            with self.assertRaises(ValueError):
                fishing_sites.event_description("unknown-event")


if __name__ == "__main__":
    unittest.main(verbosity=2)
