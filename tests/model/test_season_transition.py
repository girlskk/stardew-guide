"""Pure transition-page input contracts, with explicit cultivation policy."""

import copy
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.crops.season_transition import build_transition_data

WORK = Path(__file__).resolve().parents[2]


def _fixture():
    plant = {
        "seed": "seed:ordinary",
        "nativeSeedId": "seed:ordinary",
        "harvestRuleId": "normal",
        "kind": "作物",
        "kindId": "crop",
        "cost": 25,
        "note": "种植地点有限制",
        "status": "配置隐藏",
    }
    crop = {
        "Seasons": ["spring", "summer"],
        "DaysInPhase": [2, 3],
        "RegrowDays": 4,
        "NeedsWatering": False,
        "IsRaised": True,
        "PlantableLocationRules": [{"Id": "NotOutsideUnlessGingerIsland"}],
    }
    unlock = {
        "seed": plant["seed"],
        "kindId": "crop",
        "label": "只作显示",
        "unlock": "unknown",
        "unlockLabel": "不可直接购买",
    }
    source = {
        "summary": "当前明确来源",
        "inlineNotes": ["当前明确备注"],
        "outdoorSeasonal": True,
    }
    return {"plants": [plant]}, {plant["seed"]: crop}, [unlock], {plant["seed"]: source}


class SeasonTransitionContracts(unittest.TestCase):
    def test_explicit_policy_preserves_values_and_source_identity(self):
        inputs = _fixture()
        before = copy.deepcopy(inputs)
        result = build_transition_data(*inputs)
        source = inputs[3]["seed:ordinary"]
        self.assertEqual(
            result,
            {
                "spring": [
                    {
                        "seed": "seed:ordinary",
                        "label": "只作显示",
                        "unlock": "unknown",
                        "unlockLabel": "不可直接购买",
                        "purchaseSummary": "当前明确来源 当前明确备注",
                        "seasons": ["spring", "summer"],
                        "consecutive": 2,
                        "lastSeason": "summer",
                        "growth": 5,
                        "regrow": 4,
                        "cost": 25,
                        "acquisition": source,
                        "watering": False,
                        "raised": True,
                    }
                ],
                "summer": [],
                "fall": [],
                "winter": [],
            },
        )
        self.assertIs(result["spring"][0]["acquisition"], source)
        self.assertEqual(inputs, before)

    def test_labels_notes_status_and_rule_names_do_not_determine_policy(self):
        inputs = _fixture()
        baseline = build_transition_data(*inputs)
        for notes, status, rules in [
            ("", "", []),
            ("任意翻译", "arbitrary status", [{"Id": "NoGardenPots"}]),
            ("配置隐藏", "种植地点有限制", [{"Id": "renamed-rule"}]),
        ]:
            with self.subTest(notes=notes, status=status, rules=rules):
                changed = copy.deepcopy(inputs)
                changed[0]["plants"][0].update(
                    kind="renamed display", note=notes, status=status
                )
                changed[1]["seed:ordinary"]["PlantableLocationRules"] = rules
                self.assertEqual(build_transition_data(*changed), baseline)

    def test_outdoor_denied_uses_policy_even_without_warning_text(self):
        data, crops, unlocks, sources = _fixture()
        data["plants"][0].update(note="", status="")
        crops["seed:ordinary"]["PlantableLocationRules"] = []
        sources["seed:ordinary"]["outdoorSeasonal"] = False
        self.assertEqual(
            build_transition_data(data, crops, unlocks, sources),
            {"spring": [], "summer": [], "fall": [], "winter": []},
        )

    def test_missing_and_invalid_kind_ids_fail_before_policy_filtering(self):
        for invalid in (None, "作物", "tree", "crop ", True, 1, [], {}):
            data, crops, unlocks, sources = _fixture()
            data["plants"][0]["kindId"] = invalid
            with (
                self.subTest(invalid=invalid),
                self.assertRaisesRegex(ValueError, "kindId"),
            ):
                build_transition_data(data, crops, unlocks, sources)
        data, crops, unlocks, sources = _fixture()
        del data["plants"][0]["kindId"]
        with self.assertRaisesRegex(ValueError, "kindId"):
            build_transition_data(data, crops, unlocks, sources)

    def test_current_boolean_is_required_without_truthiness_or_fallback(self):
        for invalid in [None, "", "true", "false", 0, 1, [], {}]:
            with self.subTest(invalid=invalid):
                data, crops, unlocks, sources = _fixture()
                sources["seed:ordinary"]["outdoorSeasonal"] = invalid
                with self.assertRaisesRegex(
                    ValueError, "outdoorSeasonal boolean: seed:ordinary"
                ):
                    build_transition_data(data, crops, unlocks, sources)
        for source in [{}, None]:
            data, crops, unlocks, sources = _fixture()
            sources["seed:ordinary"] = source
            with self.assertRaisesRegex(ValueError, "outdoorSeasonal boolean"):
                build_transition_data(data, crops, unlocks, sources)
        data, crops, unlocks, _ = _fixture()
        with self.assertRaisesRegex(ValueError, "outdoorSeasonal boolean"):
            build_transition_data(data, crops, unlocks, {})

    def test_cross_year_and_all_seasons_use_canonical_order(self):
        data, crops, unlocks, sources = _fixture()
        crop = crops["seed:ordinary"]
        crop["Seasons"] = ["spring", "winter"]
        value = build_transition_data(data, crops, unlocks, sources)
        self.assertEqual(
            [len(value[season]) for season in ("spring", "summer", "fall", "winter")],
            [0, 0, 0, 1],
        )
        self.assertEqual(
            (
                value["winter"][0]["seasons"],
                value["winter"][0]["consecutive"],
                value["winter"][0]["lastSeason"],
            ),
            (["spring", "winter"], 2, "spring"),
        )
        crop["Seasons"] = ["fall", "spring", "winter", "summer"]
        value = build_transition_data(data, crops, unlocks, sources)
        self.assertEqual(list(value), ["spring", "summer", "fall", "winter"])
        self.assertEqual(
            [value[season][0]["lastSeason"] for season in value],
            ["winter", "spring", "summer", "fall"],
        )
        self.assertTrue(all(value[season][0]["consecutive"] == 4 for season in value))

    def test_nontransition_cases_preserve_existing_semantics(self):
        for reason in [
            "disabled",
            "early",
            "quest",
            "woody",
            "single-season",
            "missing-crop",
        ]:
            with self.subTest(reason=reason):
                data, crops, unlocks, sources = _fixture()
                plant = data["plants"][0]
                if reason == "disabled":
                    unlocks[0]["unlock"] = "disabled"
                elif reason == "early":
                    plant["nativeSeedId"] = "Cornucopia_MungBeans"
                    plant["harvestRuleId"] = "early-harvest"
                elif reason == "quest":
                    old = plant["seed"]
                    plant["seed"] = plant["nativeSeedId"] = unlocks[0]["seed"] = "890"
                    crops["890"] = crops.pop(old)
                    sources["890"] = sources.pop(old)
                elif reason == "woody":
                    plant["kindId"] = "fruit-tree"
                elif reason == "single-season":
                    crops["seed:ordinary"]["Seasons"] = ["winter"]
                elif reason == "missing-crop":
                    crops.clear()
                self.assertEqual(
                    build_transition_data(data, crops, unlocks, sources),
                    {"spring": [], "summer": [], "fall": [], "winter": []},
                )

    def test_woody_same_price_sources_use_shop_and_rule_ids(self):
        import stardew_guide.data.woody_acquisition as woody

        objects = {"sapling": {"Name": "Native Sapling", "Price": 50}}
        shops = {
            "SeedShop": {"Items": [{"Id": "z", "Price": 100}]},
            "Sandy": {"Items": [{"Id": "b", "Price": 100}, {"Id": "a", "Price": 100}]},
        }
        offers = [
            {
                "shopId": shop,
                "rule": rule,
                "condition": "",
                "trade": False,
                "limited": False,
                "price": 100,
                "shop": "irrelevant display",
            }
            for shop, rule in [("SeedShop", "z"), ("Sandy", "b"), ("Sandy", "a")]
        ]
        for labels in (
            {"SeedShop": "A display", "Sandy": "Z display"},
            {"SeedShop": "同名", "Sandy": "同名"},
        ):
            with (
                self.subTest(labels=labels),
                patch.object(woody, "offers", return_value=offers),
                patch.object(woody, "SHOP_NAMES", labels),
                patch.object(woody, "_shop_gate", return_value=("", [])),
                patch.object(woody, "purchase_sources", return_value=[{}]),
            ):
                value = woody._regular_record({}, objects, shops, "sapling")
            self.assertEqual(value["cost"], 100)
            self.assertEqual(value["summary"], labels["Sandy"] + "：100g")
            self.assertEqual(
                [ref.partition("#")[2] for ref in value["sources"][:3]],
                ["Sandy/a", "Sandy/b", "SeedShop/z"],
            )
        conditional = [
            {**offer, "condition": "YEAR 2" if offer["shopId"] == "Sandy" else ""}
            for offer in offers
        ]
        with (
            patch.object(woody, "offers", return_value=conditional),
            patch.object(woody, "_condition", return_value=""),
            patch.object(woody, "_shop_gate", return_value=("", [])),
            patch.object(woody, "purchase_sources", return_value=[{}]),
        ):
            value = woody._regular_record({}, objects, shops, "sapling")
        self.assertEqual(value["shop"], woody.SHOP_NAMES["SeedShop"])
        self.assertEqual(value["sources"][0].partition("#")[2], "SeedShop/z")

    def test_woody_current_source_ids_are_required_without_name_fallback(self):
        import stardew_guide.data.woody_acquisition as woody

        for shop_id, rule_id in [
            ("SeedShop", None),
            ("SeedShop", ""),
            ("SeedShop", 1),
            ("display name", "rule"),
        ]:
            with (
                self.subTest(shop=shop_id, rule=rule_id),
                self.assertRaisesRegex(ValueError, "explicit woody"),
            ):
                woody._source_record(
                    {},
                    {},
                    {"SeedShop": {"Items": []}},
                    "sapling",
                    {"shopId": shop_id, "rule": rule_id},
                )

    def test_traveler_descriptions_use_ids_and_structured_source_references(self):
        import stardew_guide.data.woody_acquisition as woody

        shops = {"Traveler": {"Items": [{"Id": "a"}, {"Id": "b"}]}}
        rows = [
            {
                "shopId": "Traveler",
                "rule": rule,
                "sourceAsset": "Data/Shops",
                "sourceModPath": None if rule == "a" else "native-pack/data/cart.json",
            }
            for rule in ("a", "b")
        ]
        with (
            patch.object(woody, "purchase_sources", return_value=rows),
            patch.object(
                woody, "_mod_source", return_value=({}, "captured/native/cart.json")
            ) as mod_source,
        ):
            value = {
                "detail": "无关文字提到旅行货车，不能代表已说明该来源。",
                "sources": [],
                "mobileRoutes": [],
            }
            woody._extra_sources(
                {}, {}, shops, "sapling", value, described_shop_ids=set()
            )
            self.assertEqual(value["detail"].count("旅行货车：属于可抽中的随机库存"), 1)
            self.assertEqual(
                [(row["shopId"], row["rule"]) for row in value["mobileRoutes"]],
                [("Traveler", "a")],
            )
            self.assertEqual(
                [ref.partition("#")[2] for ref in value["sources"][:2]],
                ["Traveler/a", "Traveler/b"],
            )
            self.assertIn("captured/native/cart.json", value["sources"])
            mod_source.assert_called_once_with("native-pack/data/cart.json")
            described = {
                "detail": "任意改译的既有来源说明",
                "sources": [],
                "mobileRoutes": [],
            }
            woody._extra_sources(
                {}, {}, shops, "sapling", described, described_shop_ids={"Traveler"}
            )
            self.assertEqual(described["detail"], "任意改译的既有来源说明")
            self.assertEqual(described["sources"], value["sources"])
            self.assertEqual(described["mobileRoutes"], [])
        old_shape = [
            {"shopId": "Traveler", "rule": "a", "source": "Data/Shops + mods/old-path"}
        ]
        with (
            patch.object(woody, "purchase_sources", return_value=old_shape),
            self.assertRaisesRegex(KeyError, "sourceAsset"),
        ):
            woody._extra_sources(
                {},
                {},
                shops,
                "sapling",
                {"detail": "", "sources": [], "mobileRoutes": []},
                described_shop_ids=set(),
            )

    def test_purchase_source_asset_and_mod_path_are_explicit(self):
        import stardew_guide.data.purchase_availability as purchase

        objects = {"sapling": {"Name": "Native Sapling", "Price": 50}}
        shops = {"Traveler": {"Items": [{"Id": "rule:a", "ItemId": "(O)sapling"}]}}
        for mod_path in (None, "native-pack/data/cart.json"):
            candidates = (
                {}
                if mod_path is None
                else {("Traveler", "rule:a"): (["(O)sapling"], mod_path)}
            )
            purchase.purchase_sources.cache_clear()
            try:
                with (
                    patch.object(purchase, "_assets", return_value=(objects, shops)),
                    patch.object(
                        purchase, "_captured_random_candidates", return_value=candidates
                    ),
                ):
                    rows = purchase.purchase_sources("sapling")
            finally:
                purchase.purchase_sources.cache_clear()
            self.assertEqual(len(rows), 1)
            self.assertEqual(
                (rows[0]["shopId"], rows[0]["rule"]), ("Traveler", "rule:a")
            )
            self.assertEqual(rows[0]["sourceAsset"], "Data/Shops")
            self.assertEqual(rows[0]["sourceModPath"], mod_path)
            self.assertNotIn("source", rows[0])

    def test_gunnar_display_translation_does_not_define_shop_identity(self):
        import stardew_guide.data.woody_acquisition as woody

        native_shop = "MadDog.HashtagBearFam_GunShop"
        trigger_id = "MadDog.Bearfam_BearsArriveLetter"
        records = {
            "i18n/zh.json": {"GunnarDisplayName": "改译商人"},
            "Data/Triggers.json": {
                "Changes": [
                    {
                        "Action": "EditData",
                        "Target": "Data/TriggerActions",
                        "Entries": {
                            trigger_id: {
                                "Condition": "PLAYER_STAT Host daysPlayed 26",
                                "Actions": ["AddMail Host BearFamExtraMembers now"],
                            }
                        },
                    }
                ]
            },
            "Data/LocationsData.json": {
                "Changes": [
                    {
                        "FromFile": "Custom_BearFamGunShopPatch.tmx",
                        "When": {"flag": "BearFamExtraMembers"},
                    }
                ]
            },
        }

        def mod_source(relative):
            for suffix, value in records.items():
                if relative.endswith(suffix):
                    return value, "captured/" + suffix
            self.fail("Unexpected source: " + relative)

        woody._shop_gate.cache_clear()
        try:
            with (
                patch.object(woody, "_mod_source", side_effect=mod_source),
                patch.object(
                    woody,
                    "_supplement",
                    return_value=(
                        "OpenShop " + native_shop + " none 600 2400",
                        "captured/map.tmx",
                    ),
                ),
            ):
                text, refs = woody._shop_gate(native_shop)
        finally:
            woody._shop_gate.cache_clear()
        self.assertTrue(text.startswith("改译商人商店位于矿井旁"))
        self.assertIn("captured/Data/Triggers.json#" + trigger_id, refs)

    def test_east_scarp_npc_labels_do_not_define_shop_or_owner_codes(self):
        import stardew_guide.data.transition_acquisition as adapter

        jessie = "Lemurkat.EastScarp_JessieSeedShop"
        aideen = "Lemurkat.EastScarp_AideenFlowerShop"
        changes = []
        for shop, days in [
            (jessie, "Wednesday, Friday"),
            (aideen, "Monday, Tuesday, Thursday"),
        ]:
            changes.append(
                {
                    "Action": "EditMap",
                    "Target": "Maps/EastScarp_Village",
                    "When": {"DayOfWeek": days},
                    "MapTiles": [
                        {
                            "Position": {"X": 23, "Y": 50},
                            "Layer": "Buildings",
                            "SetProperties": {
                                "Action": "OpenShop "
                                + shop
                                + " None 1100 1400 23 49 1 1"
                            },
                        }
                    ],
                }
            )
        changes.append(
            {
                "Action": "EditMap",
                "Target": "Maps/EastScarp_Village",
                "When": {"Day": "2, 16"},
                "MapTiles": [
                    {
                        "Position": {"X": 23, "Y": 50},
                        "Layer": "Buildings",
                        "SetProperties": {
                            "Action": "OpenShop " + aideen + " None 1100 1400"
                        },
                    }
                ],
            }
        )

        def source(relative, *tokens):
            if relative.endswith("Dispositions.json"):
                return {
                    "Name.Jessie": "改译甲",
                    "Name.Aideen": "改译乙",
                }, "captured/npc-labels"
            self.assertEqual(tokens[0] in (jessie, aideen), True)
            return {"Changes": changes}, "captured/shop-rules"

        owners = {
            jessie: {"Owners": [{"Name": "Jessie", "Type": "NamedNpc"}]},
            aideen: {"Owners": [{"Type": "None"}]},
        }
        adapter.shop_details.cache_clear()
        try:
            with (
                patch.object(adapter, "checked_mod", side_effect=source),
                patch.object(adapter, "shop_asset", return_value=owners),
            ):
                jessie_notes, jessie_refs = adapter.shop_details(jessie)
                aideen_notes, aideen_refs = adapter.shop_details(aideen)
        finally:
            adapter.shop_details.cache_clear()
        self.assertIn("需改译甲在摊位", jessie_notes[0])
        self.assertIn("改译乙不在时可自助购买", aideen_notes[0])
        self.assertTrue(
            any(ref.endswith("#" + jessie + "/Owners") for ref in jessie_refs)
        )
        self.assertTrue(
            any(ref.endswith("#" + aideen + "/Owners") for ref in aideen_refs)
        )

    def test_location_translation_uses_native_ids_and_translation_tokens(self):
        import stardew_guide.data.transition_acquisition as adapter

        seed = "Lemurkat.EastScarp_GiggleFitSeeds"
        locations = {
            "EastScarp_Orchard": {
                "ArtifactSpots": [
                    {
                        "ItemId": "(O)" + seed,
                        "Condition": "LOCATION_SEASON Here winter fall",
                    },
                    {
                        "ItemId": "(O)" + seed,
                        "Condition": "LOCATION_SEASON Here spring summer",
                    },
                ]
            },
            "EastScarp_FairyPool": {
                "ArtifactSpots": [
                    {
                        "ItemId": "(O)" + seed,
                        "Condition": "LOCATION_SEASON Here winter fall",
                    }
                ]
            },
        }
        labels = {
            "EastScarp.Locations.Orchard": "地点甲",
            "EastScarp.Locations.FairyPool": "地点乙",
        }
        with (
            patch.object(adapter, "asset", return_value=locations),
            patch.object(
                adapter,
                "checked_mod",
                return_value=(labels, "captured/location-labels"),
            ) as source,
        ):
            value = adapter.non_shop(
                {"seed": seed, "nativeSeedId": seed, "harvestRuleId": "normal"}, {}
            )
        self.assertEqual(
            value["summary"], "东斯卡普挖掘蚯蚓点随机获得：地点甲全年、地点乙秋冬。"
        )
        self.assertEqual(
            source.call_args.args[1:],
            ("EastScarp.Locations.Orchard", "EastScarp.Locations.FairyPool"),
        )
        self.assertTrue(
            any(
                ref.endswith("#EastScarp_Orchard/ArtifactSpots")
                for ref in value["sources"]
            )
        )
        self.assertTrue(
            any(
                ref.endswith("#EastScarp_FairyPool/ArtifactSpots")
                for ref in value["sources"]
            )
        )

    def test_pure_import_and_actual_call_read_no_data(self):
        script = r"""
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]
from test_season_transition import _fixture

sys.modules.pop("stardew_guide.domain.crops.season_transition", None)


def reject(*args, **kwargs):
    raise AssertionError("Transition inputs must not read application data")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
):
    from stardew_guide.domain.crops.season_transition import build_transition_data

    assert build_transition_data(*_fixture())["spring"][0]["growth"] == 5
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.plant_acquisition",
        "stardew_guide.data.processing_planting_conditions",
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


if __name__ == "__main__":
    unittest.main()
