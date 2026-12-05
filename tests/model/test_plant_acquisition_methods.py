"""Typed seed acquisition methods follow explicit native producer branches."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
import stardew_guide.data.plant_acquisition as registry
import stardew_guide.data.planting_acquisition as purchases
import stardew_guide.data.processing_cornucopia_acquisition as cornucopia
import stardew_guide.data.processing_mod_acquisition as mod
import stardew_guide.data.transition_special_acquisition as special
import stardew_guide.data.woody_acquisition as woody

WORK = Path(__file__).resolve().parents[2]


def source(methods=(), coverage="not-assessed"):
    return {
        "summary": "任意显示文字：商店／钓获都不是身份",
        "notes": [],
        "sources": ["opaque:native-evidence"],
        "methodIds": list(methods),
        "coverage": coverage,
    }


def project(
    value,
    *,
    seed="seed",
    native_seed="seed",
    rule="normal",
    purchase_flag=True,
    shop_rows=(),
):
    plant = {
        "seed": seed,
        "nativeSeedId": native_seed,
        "harvestRuleId": rule,
        "kindId": "crop",
        "kind": "作物",
        "name": "任意译名",
        "pack": "V",
        "cost": None,
        "seedPurchaseAvailable": purchase_flag,
    }
    policy = dict(
        locationPolicy="unrestricted",
        outdoorSeasonal=True,
        yearRoundLocations=["greenhouse", "gingerIsland"],
        raised=False,
        needsWatering=True,
        isPaddy=False,
        earlyHarvest=("selected" if rule == "early-harvest" else "available")
        if native_seed == "Cornucopia_MungBeans"
        else None,
    )
    care = {
        "notes": [],
        "sources": [],
        "outdoorSeasonal": policy["outdoorSeasonal"],
        "yearRoundLocations": policy["yearRoundLocations"],
        "cultivation": policy,
    }
    with (
        patch.object(registry, "conditions", return_value=care),
        patch.object(
            registry, "crops", return_value={"seed": {}, "Cornucopia_MungBeans": {}}
        ),
        patch.object(registry, "cost_assets", return_value=({}, {})),
        patch.object(registry, "offers", return_value=list(shop_rows)),
        patch.object(registry, "vanilla_special", return_value=deepcopy(value)),
        patch.object(registry, "crop_notes", return_value=[]),
    ):
        return registry.build({"plants": [plant]})[seed]


class TypedPlantAcquisition(unittest.TestCase):
    def test_positive_native_method_does_not_use_purchase_planning_or_text(self):
        for flag in (False, True):
            for summary in ("商店购买", "钓鱼", "无来源", "翻译已更改"):
                value = source(("fishing",), "known")
                value["summary"] = summary
                result = project(value, purchase_flag=flag)
                self.assertEqual(result["methodIds"], ["fishing"])
                self.assertEqual(result["coverage"], "known")
                self.assertEqual(result["summary"], summary)

    def test_unrecorded_never_becomes_other_or_unobtainable(self):
        result = project(source())
        self.assertEqual(result["methodIds"], [])
        self.assertEqual(result["coverage"], "not-assessed")
        self.assertEqual(result["sources"], ["opaque:native-evidence"])

    def test_verified_offer_adds_purchase_without_deleting_other_method(self):
        for methods, expected in [
            ((), ["purchase"]),
            (("fishing",), ["fishing", "purchase"]),
        ]:
            result = project(
                source(methods),
                shop_rows=[{"shopId": "native-shop", "rule": "native-offer"}],
            )
            self.assertEqual(result["methodIds"], expected)
            self.assertEqual(result["coverage"], "known")
        result = project(
            source(("fishing",), "partial"),
            shop_rows=[{"shopId": "native-shop", "rule": "native-offer"}],
        )
        self.assertEqual(result["coverage"], "partial")

    def test_actual_offer_parser_requires_matching_native_item(self):
        objects = {
            "seed": {"Price": 20, "Type": "Seeds", "Category": -74},
            "other": {"Price": 40, "Type": "Seeds", "Category": -74},
        }
        shops = {
            "SeedShop": {
                "Items": [{"Id": "native-offer", "ItemId": "(O)seed", "Price": 20}]
            }
        }
        with patch.object(purchases, "shop_asset", return_value=shops):
            self.assertEqual(len(purchases.offers("seed", objects)), 1)
            self.assertEqual(purchases.offers("other", objects), [])

    def test_mung_method_is_fishing_from_native_location_records(self):
        objects = {
            "Data/Locations": {
                location: {
                    "Fish": [
                        {
                            "ItemId": "(O)Cornucopia_MungBeans",
                            "Condition": None,
                            "Season": None,
                            "MinFishingLevel": 0,
                            "Chance": 0.1,
                        }
                    ]
                }
                for location in ("Town", "Forest", "Mountain")
            },
            "Data/Crops": {"Cornucopia_MungBeans": {}},
        }
        with patch.object(cornucopia, "_runtime", side_effect=objects.__getitem__):
            result = cornucopia._mung()
        self.assertEqual(result["methodIds"], ["fishing"])
        self.assertEqual(result["coverage"], "known")
        self.assertEqual(
            result["notes"], ["随机钓获，没有固定购种价；播种消耗绿豆本身。"]
        )
        self.assertEqual(len(result["sources"]), 4)

    def test_early_identity_is_only_the_declared_single_native_mapping(self):
        with (
            patch.object(cornucopia, "IS_VANILLA", False),
            patch.object(
                cornucopia, "_mung", return_value=source(("fishing",), "known")
            ) as native,
        ):
            result = cornucopia.special_acquisition(
                {
                    "seed": "opaque-rule",
                    "nativeSeedId": "Cornucopia_MungBeans",
                    "harvestRuleId": "early-harvest",
                },
                {},
            )
            self.assertEqual(result["methodIds"], ["fishing"])
            native.assert_called_once()
            self.assertIsNone(
                cornucopia.special_acquisition(
                    {
                        "seed": "Other__early",
                        "nativeSeedId": "Other__early",
                        "harvestRuleId": "normal",
                    },
                    {},
                )
            )
        result = project(
            source(("fishing",), "known"),
            seed="opaque-rule",
            native_seed="Cornucopia_MungBeans",
            rule="early-harvest",
        )
        self.assertEqual(result["methodIds"], ["fishing"])

    def test_mixed_seed_crop_does_not_claim_acquisition_of_its_native_seed_item(self):
        seed = "Cornucopia_SweetPotatoSeeds"
        compat = {
            "Changes": [
                {
                    "Target": "Data/Objects",
                    "TargetField": [seed, "ContextTags"],
                    "When": {
                        "SVE Compat Patch": True,
                        "HasMod|contains=FlashShifter.StardewValleyExpandedCP": True,
                        "Enable Extended Crops Pack": True,
                    },
                    "Entries": {
                        "cornucopia_shop_pierre": None,
                        "traveling_cart_banned": "traveling_cart_banned",
                    },
                }
            ]
        }
        mixed = {
            "Changes": [
                {
                    "Target": "Mods/mistyspring.ItemExtensions/MixedSeeds",
                    "When": {"Enhanced Mixed Seeds": True},
                    "Entries": {
                        "770": [
                            {
                                "ItemId": seed,
                                "Condition": "LOCATION_NAME Here IslandWest, {{Enable Extended Crops Pack}}",
                            }
                        ]
                    },
                }
            ]
        }
        with (
            patch.object(cornucopia, "_enabled"),
            patch.object(
                cornucopia,
                "_mods",
                return_value={"FlashShifter.StardewValleyExpandedCP": {}},
            ),
            patch.object(
                cornucopia,
                "_mod",
                side_effect=lambda name: (
                    compat if name == "compat.json" else mixed,
                    ["native:" + name],
                ),
            ),
            patch.object(
                cornucopia,
                "_runtime",
                return_value={seed: {"ContextTags": ["traveling_cart_banned"]}},
            ),
        ):
            result = cornucopia._compat(seed)
        self.assertEqual(result["methodIds"], [])
        self.assertEqual(result["coverage"], "not-assessed")

    def test_special_wrappers_preserve_typed_methods(self):
        with patch.object(
            special, "_ancient", return_value=source(("machine", "purchase"), "known")
        ):
            result = special.special_acquisition(
                {"seed": "499", "nativeSeedId": "499", "harvestRuleId": "normal"}, {}
            )
            self.assertEqual(result["methodIds"], ["machine", "purchase"])
        with (
            patch.object(mod, "IS_VANILLA", False),
            patch.object(mod, "_sns", return_value=source(("crafting",), "known")),
        ):
            result = mod.special_acquisition(
                {
                    "seed": "DN.SnS_ancientbottlegourd.seed",
                    "nativeSeedId": "DN.SnS_ancientbottlegourd.seed",
                    "harvestRuleId": "normal",
                },
                {},
            )
            self.assertEqual(result["methodIds"], ["crafting"])

    def test_unknown_woody_source_is_not_a_player_seed_acquisition(self):
        seed = "Lemurkat.EastScarp_Golden_Apple_Tree"
        with (
            patch.object(
                woody,
                "_supplement",
                return_value=("fruit " + seed + " 4 4", "native:map"),
            ),
            patch.object(
                woody,
                "_mod_source",
                return_value=({"EastScarp_GoldenApplePeak": {}}, "native:locations"),
            ),
        ):
            result = woody._east_scarp(seed)
        self.assertEqual(result["methodIds"], [])
        self.assertEqual(result["coverage"], "not-assessed")
        self.assertIsNone(result["cost"])


if __name__ == "__main__":
    unittest.main()
