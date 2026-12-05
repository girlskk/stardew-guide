"""Independent cultivation rules and current evidence-adapter contracts."""

import copy
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from stardew_guide.domain.crops import cultivation

WORK = Path(__file__).resolve().parents[2]


def _rule(identity, condition="", planted_in="Any", result="Deny"):
    return {
        "Id": identity,
        "Condition": condition,
        "PlantedIn": planted_in,
        "Result": result,
    }


def _crop(rules=None, seasons=None):
    return {
        "DaysInPhase": [1, 1, 1, 1, 2],
        "Seasons": ["spring"] if seasons is None else seasons,
        "PlantableLocationRules": [] if rules is None else rules,
    }


def _extension():
    return {
        "YieldOverrides": {
            "1": {
                "IgnoreDefaultDrops": True,
                "RegrowDays": -1,
                "NewPhase": -1,
                "Drops": [{"ItemId": "(O)Cornucopia_BeanSprouts"}],
            }
        }
    }


def _expected(
    policy="unrestricted",
    outdoor=True,
    locations=("greenhouse", "gingerIsland"),
    *,
    raised=False,
    watering=True,
    early=None,
    paddy=False,
):
    return {
        "locationPolicy": policy,
        "outdoorSeasonal": outdoor,
        "yearRoundLocations": list(locations),
        "raised": raised,
        "needsWatering": watering,
        "isPaddy": paddy,
        "earlyHarvest": early,
    }


class CultivationRulesContracts(unittest.TestCase):
    def test_five_full_policies_for_both_real_asset_enum_representations(self):
        cases = [
            ([], ["spring"], _expected()),
            (
                [
                    _rule(
                        "NotOutsideUnlessGingerIsland",
                        "LOCATION_IS_OUTDOORS Here, !LOCATION_CONTEXT Here Island",
                    )
                ],
                ["spring"],
                _expected("island-or-indoor", False),
            ),
            (
                [_rule("NoGardenPots", planted_in="GardenPot")],
                ["spring"],
                _expected("no-garden-pots"),
            ),
            (
                [
                    _rule(
                        "OnlyPlantableInWinterOutside",
                        "LOCATION_IS_OUTDOORS Here, LOCATION_CONTEXT Here Island",
                    ),
                    _rule("NotToBePlantedInside", "LOCATION_IS_INDOORS Here"),
                ],
                ["Winter"],
                _expected("winter-outdoors", True, ()),
            ),
            (
                [
                    _rule(
                        "NotToBePlantedInGreenhouse", "LOCATION_NAME Here Greenhouse"
                    ),
                    _rule("NotToBePlantedOutside", "LOCATION_IS_OUTDOORS Here"),
                ],
                ["fall", "winter"],
                _expected("indoor-except-greenhouse", False, ()),
            ),
        ]
        for rules, seasons, expected in cases:
            for numeric in (False, True):
                with self.subTest(policy=expected["locationPolicy"], numeric=numeric):
                    raw = copy.deepcopy(rules)
                    if numeric:
                        for rule in raw:
                            rule["PlantedIn"] = {"Any": 3, "GardenPot": 2}[
                                rule["PlantedIn"]
                            ]
                            rule["Result"] = 2
                    result = cultivation.evaluate(
                        "seed:current", _crop(raw, seasons), early=False, extension=None
                    )
                    self.assertEqual(result, expected)
                    self.assertEqual(
                        list(result),
                        [
                            "locationPolicy",
                            "outdoorSeasonal",
                            "yearRoundLocations",
                            "raised",
                            "needsWatering",
                            "isPaddy",
                            "earlyHarvest",
                        ],
                    )

    def test_matching_id_without_the_complete_signature_is_rejected(self):
        original = _rule(
            "NotOutsideUnlessGingerIsland",
            "LOCATION_IS_OUTDOORS Here, !LOCATION_CONTEXT Here Island",
        )
        for field, value in [
            ("Id", "renamed"),
            ("Condition", ""),
            ("PlantedIn", "GardenPot"),
            ("Result", "Allow"),
        ]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                cultivation.evaluate(
                    "seed:current",
                    _crop([{**original, field: value}]),
                    early=False,
                    extension=None,
                )
        for rules in [
            [{"Id": "NoGardenPots"}],
            [_rule("unknown", "LOCATION_IS_OUTDOORS Here")],
        ]:
            with self.subTest(rules=rules), self.assertRaises(ValueError):
                cultivation.evaluate(
                    "seed:current", _crop(rules), early=False, extension=None
                )

    def test_duplicate_rules_are_rejected_after_real_enum_normalization(self):
        named = _rule("NoGardenPots", planted_in="GardenPot")
        numeric = {**named, "PlantedIn": 2, "Result": 2}
        for rules in ([named, copy.deepcopy(named)], [named, numeric]):
            with (
                self.subTest(rules=rules),
                self.assertRaisesRegex(ValueError, "duplicate location rules"),
            ):
                cultivation.evaluate("499", _crop(rules), early=False, extension=None)

    def test_winter_only_policy_requires_exact_winter_seasons(self):
        rules = [
            _rule(
                "OnlyPlantableInWinterOutside",
                "LOCATION_IS_OUTDOORS Here, LOCATION_CONTEXT Here Island",
            ),
            _rule("NotToBePlantedInside", "LOCATION_IS_INDOORS Here"),
        ]
        for seasons in ([], ["spring"], ["winter", "spring"], ["winter", "winter"]):
            with (
                self.subTest(seasons=seasons),
                self.assertRaisesRegex(ValueError, "frost crop seasons"),
            ):
                cultivation.evaluate(
                    "seed:winter", _crop(rules, seasons), early=False, extension=None
                )

    def test_mung_beans_expose_available_and_selected_early_harvest_facts(self):
        crop = {**_crop(), "IsRaised": True, "NeedsWatering": False}
        for early, state in [(False, "available"), (True, "selected")]:
            with self.subTest(early=early):
                self.assertEqual(
                    cultivation.evaluate(
                        "Cornucopia_MungBeans",
                        crop,
                        early=early,
                        extension=_extension(),
                    ),
                    _expected(raised=True, watering=False, early=state),
                )

    def test_early_harvest_requires_complete_nonempty_matching_evidence(self):
        cases = [
            (_crop(), None),
            (_crop(), {}),
            ({**_crop(), "DaysInPhase": []}, _extension()),
            ({**_crop(), "DaysInPhase": [2, 1, 1, 1, 1]}, _extension()),
            ({**_crop(), "DaysInPhase": [1, 1, 1, 1, 3]}, _extension()),
        ]
        for field, value in [
            ("IgnoreDefaultDrops", False),
            ("RegrowDays", 0),
            ("NewPhase", 0),
            ("Drops", []),
            ("Drops", None),
            ("Drops", {}),
            ("Drops", [{}]),
            ("Drops", [{"ItemId": "(O)other"}]),
        ]:
            extension = _extension()
            extension["YieldOverrides"]["1"][field] = value
            cases.append((_crop(), extension))
        for index, (crop, extension) in enumerate(cases):
            with self.subTest(case=index), self.assertRaises(ValueError):
                cultivation.evaluate(
                    "Cornucopia_MungBeans", crop, early=True, extension=extension
                )
        with self.assertRaisesRegex(ValueError, "unsupported early harvest variant"):
            cultivation.evaluate("seed:ordinary", _crop(), early=True, extension=None)
        with self.assertRaisesRegex(ValueError, "extension must be None"):
            cultivation.evaluate(
                "seed:ordinary", _crop(), early=False, extension=_extension()
            )

    def test_required_base_identity_crop_and_boolean_have_no_old_format_fallback(self):
        for seed in (None, 0, "", " "):
            with (
                self.subTest(seed=seed),
                self.assertRaisesRegex(ValueError, "base seed ID required"),
            ):
                cultivation.evaluate(seed, _crop(), early=False, extension=None)
        for crop in (None, [], 0):
            with (
                self.subTest(crop=crop),
                self.assertRaisesRegex(ValueError, "crop record required"),
            ):
                cultivation.evaluate("seed:ordinary", crop, early=False, extension=None)
        for early in (None, 0, 1, "", "false", [], {}):
            with (
                self.subTest(early=early),
                self.assertRaisesRegex(ValueError, "explicit early boolean"),
            ):
                cultivation.evaluate(
                    "seed:ordinary", _crop(), early=early, extension=None
                )
        with self.assertRaises(TypeError):
            cultivation.evaluate("seed:ordinary", _crop(), extension=None)
        with self.assertRaises(TypeError):
            cultivation.evaluate("seed:ordinary", _crop(), early=False)

    def test_native_suffix_has_no_harvest_rule_meaning(self):
        self.assertEqual(
            cultivation.evaluate("native__early", _crop(), early=False, extension=None),
            cultivation.evaluate("ordinary", _crop(), early=False, extension=None),
        )

    def test_inputs_and_separate_results_are_independent_of_display_text(self):
        crop, extension = _crop(), _extension()
        before = copy.deepcopy((crop, extension))
        first = cultivation.evaluate(
            "Cornucopia_MungBeans", crop, early=False, extension=extension
        )
        changed = {
            **crop,
            "note": "种植地点有限制",
            "status": "配置隐藏",
            "DisplayName": "任意翻译",
        }
        self.assertEqual(
            cultivation.evaluate(
                "Cornucopia_MungBeans", changed, early=False, extension=extension
            ),
            first,
        )
        first["yearRoundLocations"].append("not-a-source-location")
        self.assertEqual(
            cultivation.evaluate(
                "Cornucopia_MungBeans", crop, early=False, extension=extension
            ),
            _expected(early="available"),
        )
        self.assertEqual((crop, extension), before)

    def test_real_adapter_preserves_current_text_reference_order_and_payload(self):
        import stardew_guide.data.processing_planting_conditions as adapter

        self.assertFalse(hasattr(adapter, "_location_policy"))
        self.assertFalse(hasattr(adapter, "_mung_notes"))
        self.assertFalse(hasattr(adapter, "evaluate"))
        crop = {
            **_crop([_rule("NoGardenPots", planted_in="GardenPot")]),
            "IsRaised": True,
            "NeedsWatering": False,
        }
        for vanilla, prefix in [
            (True, "public-data:game/"),
            (False, "public-data:content/"),
        ]:
            with (
                self.subTest(vanilla=vanilla),
                patch.object(adapter, "IS_VANILLA", vanilla),
                patch.object(adapter, "_crops", return_value={"499": crop}),
                patch.object(adapter, "_extensions") as extensions,
            ):
                self.assertEqual(
                    adapter.conditions(
                        {
                            "seed": "499",
                            "nativeSeedId": "499",
                            "harvestRuleId": "normal",
                            "kind": "作物",
                            "kindId": "crop",
                        }
                    ),
                    {
                        "notes": [
                            "不能种在花盆中；可在农田或温室土壤种植。",
                            "搭架作物会阻挡通行，种植时应预留通道。",
                            "无需浇水。",
                        ],
                        "outdoorSeasonal": True,
                        "yearRoundLocations": ["greenhouse", "gingerIsland"],
                        "cultivation": _expected(
                            "no-garden-pots", raised=True, watering=False
                        ),
                        "sources": [prefix + "Data_Crops.json#499"],
                    },
                )
                self.assertEqual(
                    adapter.conditions(
                        {
                            "seed": "499",
                            "nativeSeedId": "499",
                            "harvestRuleId": "normal",
                            "kind": "果树",
                            "kindId": "crop",
                        }
                    ),
                    adapter.conditions(
                        {
                            "seed": "499",
                            "nativeSeedId": "499",
                            "harvestRuleId": "normal",
                            "kind": "作物",
                            "kindId": "crop",
                        }
                    ),
                )
                extensions.assert_not_called()
        with (
            patch.object(adapter, "IS_VANILLA", False),
            patch.object(
                adapter, "_crops", return_value={"Cornucopia_MungBeans": _crop()}
            ),
            patch.object(
                adapter,
                "_extensions",
                return_value={"Cornucopia_MungBeans": _extension()},
            ),
        ):
            self.assertEqual(
                adapter.conditions(
                    {
                        "seed": "opaque-row",
                        "nativeSeedId": "Cornucopia_MungBeans",
                        "harvestRuleId": "early-harvest",
                        "kind": "作物",
                        "kindId": "crop",
                    }
                ),
                {
                    "notes": [
                        "提前采收和成熟采收都能获得豆芽。成熟时还能收获可再次播种的绿豆，提前采收后植株会消失。"
                    ],
                    "outdoorSeasonal": True,
                    "yearRoundLocations": ["greenhouse", "gingerIsland"],
                    "cultivation": _expected(early="selected"),
                    "sources": [
                        "public-data:content/Data_Crops.json#Cornucopia_MungBeans",
                        (
                            "public-data:content/"
                            "spacechase0.SpaceCore_CropExtensionData.json#Cornucopia_MungBeans"
                        ),
                    ],
                },
            )
        with (
            patch.object(adapter, "_crops") as crops,
            patch.object(adapter, "_extensions") as extensions,
        ):
            self.assertEqual(
                adapter.conditions(
                    {"seed": "tree:current", "kind": "果树", "kindId": "fruit-tree"}
                ),
                {
                    "notes": [],
                    "sources": [],
                    "outdoorSeasonal": False,
                    "yearRoundLocations": [],
                    "cultivation": None,
                },
            )
            crops.assert_not_called()
            extensions.assert_not_called()
            for invalid in (
                {"seed": "tree:current", "kind": "果树"},
                {"seed": "tree:current", "kind": "果树", "kindId": "果树"},
            ):
                with self.assertRaisesRegex(ValueError, "kindId"):
                    adapter.conditions(invalid)

    def test_fresh_import_and_full_api_call_read_no_data_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Pure cultivation rules must not read data or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import cultivation

    result = cultivation.evaluate(
        "seed:ordinary", {"PlantableLocationRules": []}, early=False, extension=None
    )
    assert result == {
        "locationPolicy": "unrestricted",
        "outdoorSeasonal": True,
        "yearRoundLocations": ["greenhouse", "gingerIsland"],
        "raised": False,
        "needsWatering": True,
        "isPaddy": False,
        "earlyHarvest": None,
    }
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.processing_planting_conditions",
        "stardew_guide.data.plant_acquisition",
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


if __name__ == "__main__":
    unittest.main()
