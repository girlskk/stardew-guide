"""核对实际来源覆盖范围及独立的原生单设备规则预期。"""

from __future__ import annotations

import base64
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_artisan import _asset, identity, project
from stardew_guide.data.mobile_artisan_codec import (
    pack_artisan_data,
    unpack_artisan_data,
)
from stardew_guide.data.public_icons import collection, image, read_catalogue
from stardew_guide.domain.fish.prices import raw_prices

WORK = Path(__file__).resolve().parents[2]


class ArtisanCodecTests(unittest.TestCase):
    def test_one_identity_table_preserves_wire_order_and_native_ids(self):
        vanilla = {
            "items": [dict(id="(O)348", branchIds=["branch"], variantIds=["variant"])],
            "variants": [
                dict(
                    id="variant",
                    groupId="group",
                    sourceCaseIds=["case"],
                    preserve="(O)268",
                )
            ],
            "branches": [
                dict(
                    id="branch",
                    machineId="(BC)12",
                    cases=[dict(id="case", groupId="group", variantIds=["variant"])],
                )
            ],
        }
        modded = dict(
            vanilla,
            variants=[
                *vanilla["variants"],
                dict(id="added", groupId="group", sourceCaseIds=["case"]),
            ],
        )
        original = {"profiles": {"modded": modded, "vanilla": vanilla}}

        packed = pack_artisan_data(original)

        self.assertEqual(
            packed["identities"], ["branch", "variant", "group", "case", "added"]
        )
        self.assertEqual(list(packed["profiles"]), ["vanilla", "modded"])
        self.assertEqual(
            packed["profiles"]["vanilla"],
            {
                "items": [dict(id="(O)348", branchIds=[0], variantIds=[1])],
                "variants": [
                    dict(id=1, groupId=2, sourceCaseIds=[3], preserve="(O)268")
                ],
                "branches": [
                    dict(
                        id=0,
                        machineId="(BC)12",
                        cases=[dict(id=3, groupId=2, variantIds=[1])],
                    )
                ],
            },
        )
        self.assertEqual(packed["profiles"]["modded"]["variants"][1]["id"], 4)
        self.assertEqual(unpack_artisan_data(json.loads(json.dumps(packed))), original)

    def test_rejects_ambiguous_tables_and_invalid_references(self):
        empty = dict(items=[], variants=[], branches=[])
        with self.assertRaisesRegex(ValueError, "identity table"):
            unpack_artisan_data({"profiles": {"vanilla": empty, "modded": empty}})

        for index in (-1, 1, False, "0"):
            with self.subTest(index=index):
                vanilla = dict(empty, branches=[dict(id=index, cases=[])])
                with self.assertRaisesRegex(ValueError, "identity index"):
                    unpack_artisan_data(
                        dict(
                            identities=["branch"],
                            profiles=dict(vanilla=vanilla, modded=empty),
                        )
                    )

        with self.assertRaisesRegex(ValueError, "distinct artisan identities"):
            unpack_artisan_data(
                dict(
                    identities=["branch", "branch"],
                    profiles=dict(vanilla=empty, modded=empty),
                )
            )


class ArtisanExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data, cls.sources = {}, {}
        for profile in ("vanilla", "modded"):
            sources = load(WORK, profile)
            cls.sources[profile] = sources
            objects = sources["assets"]["Data/Objects"]
            extracted = dict(
                crops={
                    key: value
                    for key, value in _asset(WORK, profile, "Data/Crops").items()
                    if key not in {"495", "496", "497", "498"}
                },
                trees=_asset(WORK, profile, "Data/FruitTrees"),
                extras={}
                if profile == "vanilla"
                else _asset(WORK, profile, "spacechase0.SpaceCore/CropExtensionData"),
            )
            fish = [
                dict(id=native, base=value["Price"], prices=raw_prices(value["Price"]))
                for native, value in objects.items()
                if value.get("Category") == -4
            ]
            cls.data[profile] = project(
                source_root=WORK,
                profile=profile,
                provenance=dict(sourceId="public-data", gameVersion="1.6.15.24356"),
                packs=[],
                sources=sources,
                extracted=extracted,
                fish=fish,
                icons={},
                detail_kinds={},
                reference_icons={},
            )

    def values(self, item, preserve=None, profile="vanilla"):
        return [
            row
            for row in self.data[profile]["variants"]
            if row["itemId"] == item
            and row["preserve"] == preserve
            and row["sourceKind"] == "production"
        ]

    def test_full_native_catalogue_and_unique_identities(self):
        for profile, count in [("vanilla", 23), ("modded", 152)]:
            data = self.data[profile]
            self.assertEqual(len(data["items"]), count)
            self.assertEqual(
                {row["id"] for row in data["items"]},
                {
                    "(O)" + key
                    for key, value in self.sources[profile]["assets"][
                        "Data/Objects"
                    ].items()
                    if value.get("Category") == -26
                },
            )
            for key in ("items", "variants", "branches", "references"):
                self.assertEqual(len(data[key]), len({row["id"] for row in data[key]}))
            cases = {
                case["id"] for branch in data["branches"] for case in branch["cases"]
            }
            variants = {row["id"] for row in data["variants"]}
            for row in data["variants"]:
                self.assertTrue(set(row["sourceCaseIds"]) <= cases)
                self.assertTrue(row["sourceRefs"])
            for branch in data["branches"]:
                for case in branch["cases"]:
                    self.assertTrue(set(case["variantIds"]) <= variants)
                if not any(case["input"]["itemId"] for case in branch["cases"]) and any(
                    case["input"]["count"] for case in branch["cases"]
                ):
                    self.assertEqual(branch["inputRole"], "unknown")

    def test_compound_identity_unescapes_only_typed_parent(self):
        parent = identity("artisan-production", "(BC)13", {"Condition": "native"})
        child = identity("artisan-case", parent, "(O)276", 0)
        self.assertIsInstance(json.loads(child)[1], list)
        self.assertEqual(
            json.loads(identity("artisan-case", "[native string]"))[1],
            "[native string]",
        )

    def test_wild_and_fairy_rose_honey_are_environment_not_consumed(self):
        wild = self.values("(O)340")
        self.assertEqual(wild[0]["base"], 100)
        self.assertEqual(wild[0]["prices"]["farming"]["artisan"], 140)
        rose = self.values("(O)340", "(O)595")
        self.assertEqual(rose[0]["base"], 680)
        self.assertEqual(rose[0]["prices"]["farming"]["artisan"], 952)
        branch = next(
            row
            for row in self.data["vanilla"]["branches"]
            if row["inputRole"] == "nearby-flower"
        )
        self.assertTrue(branch["native"]["recalculateOnCollect"])
        expected_seasons = {
            None: None,
            "(O)376": ["summer"],
            "(O)421": ["summer", "fall"],
            "(O)591": ["spring"],
            "(O)593": ["summer"],
            "(O)595": ["fall"],
            "(O)597": ["spring"],
        }
        self.assertEqual(
            {
                case["input"]["itemId"]: case["nectarFlowerSeasons"]
                for case in branch["cases"]
            },
            expected_seasons,
        )
        for case in branch["cases"]:
            self.assertEqual(case["input"]["count"], 0)
            self.assertEqual(case["time"]["calendarDays"], 4)
            self.assertIsNone(case["time"]["minutes"])
            self.assertEqual(
                case["time"]["pausedDuring"], ["室内时暂停", "地点处于冬季时暂停"]
            )
            self.assertEqual(case["time"]["seasons"], ["spring", "summer", "fall"])

    def test_honey_byproducts_match_current_flavor_and_keep_probability(self):
        branch = next(
            row
            for row in self.data["modded"]["branches"]
            if row["inputRole"] == "nearby-flower"
        )
        cases = {row["input"]["itemId"]: row for row in branch["cases"]}
        self.assertEqual(cases[None]["byproducts"], [])
        self.assertEqual(cases["(O)591"]["byproducts"], [])
        for flower, probability in (("(O)595", 0.01), ("(O)421", 0.03)):
            side = cases[flower]["byproducts"]
            self.assertEqual(len(side), 1)
            self.assertEqual(side[0]["itemId"], "(O)Cornucopia_RoyalJelly")
            self.assertEqual(side[0]["probability"], probability)
            self.assertEqual((side[0]["minCount"], side[0]["maxCount"]), (1, 1))
            self.assertEqual(side[0]["requires"], ["MF"])
            self.assertEqual(side[0]["conditionText"], "")
            self.assertFalse(
                any(
                    "条件副产物" in note or "原料要求" in note
                    for note in cases[flower]["notes"]
                )
            )

    def test_native_honey_membership_and_complete_production_flavors(self):
        for profile, expected in [("vanilla", 7), ("modded", 54)]:
            data = self.data[profile]
            raw = self.sources[profile]["assets"]["Data/Objects"]
            honey = {row["id"] for row in data["items"] if row["honey"]}
            self.assertTrue(all(type(row["honey"]) is bool for row in data["items"]))
            self.assertEqual(
                honey,
                {
                    "(O)" + native
                    for native, obj in raw.items()
                    if obj.get("Category") == -26
                    and "honey_item" in (obj.get("ContextTags") or [])
                },
            )
            flavors = {
                (row["itemId"], row["preserve"])
                for row in data["variants"]
                if row["itemId"] in honey and row["sourceKind"] == "production"
            }
            self.assertEqual(len(flavors), expected)
            self.assertIn(("(O)340", None), flavors)
            self.assertIn(("(O)340", "(O)595"), flavors)
            self.assertNotIn("(O)Cornucopia_HoneyButter", honey)
            self.assertNotIn("(O)FlashShifter.StardewValleyExpandedCP_Honey_Jar", honey)
        self.assertEqual(
            {row["id"] for row in self.data["vanilla"]["items"] if row["honey"]},
            {"(O)340"},
        )

    def test_special_honey_keeps_furnace_input_quantity_event_and_edibility(self):
        native = "(O)MadDog.HashtagBearFam_FerskenPeach_Honey"
        data = self.data["modded"]
        branches = [row for row in data["branches"] if row["itemId"] == native]
        self.assertTrue(branches)
        for branch in branches:
            self.assertEqual(branch["machineId"], "(BC)13")
            self.assertEqual(branch["inputRole"], "drop-in")
            for case in branch["cases"]:
                self.assertEqual(case["when"], dict(sigMansplainsHoney=True))
                self.assertEqual(
                    case["input"]["itemId"], "(O)MadDog.HashtagBearFam_FerskenPeach"
                )
                self.assertEqual(case["input"]["count"], 1)
                self.assertEqual(
                    (case["output"]["minCount"], case["output"]["maxCount"]), (3, 6)
                )
                self.assertEqual(case["time"]["minutes"], 90)
                self.assertIsNone(case["time"]["calendarDays"])
                self.assertTrue(
                    any(
                        slot["itemIds"] == ["(O)382"] and slot["count"] == 1
                        for slot in case["extraInputs"]
                    )
                )
        produced = [
            row
            for row in data["variants"]
            if row["itemId"] == native and row["sourceKind"] == "production"
        ]
        self.assertTrue(produced)
        self.assertTrue(all(row["quality"] == 0 for row in produced))
        self.assertTrue(
            all(
                row["base"] == 350 and row["prices"]["farming"]["artisan"] == 490
                for row in produced
            )
        )
        self.assertTrue(
            all(row["restoration"] == dict(energy=25, health=11) for row in produced)
        )

    def test_juice_uses_actual_pumpkin_price_and_edibility(self):
        values = self.values("(O)350", "(O)276")
        self.assertTrue(values)
        self.assertTrue(all(row["base"] == 720 for row in values))
        self.assertTrue(
            all(row["prices"]["farming"]["artisan"] == 1008 for row in values)
        )
        self.assertTrue(
            all(row["restoration"] == dict(energy=320, health=144) for row in values)
        )

    def test_large_egg_gold_mayonnaise_and_ostrich_quantity(self):
        branches = [
            row
            for row in self.data["vanilla"]["branches"]
            if row["itemId"] == "(O)306" and row["machineId"] == "(BC)24"
        ]
        large = [
            case
            for row in branches
            for case in row["cases"]
            if case["input"]["itemId"] == "(O)174"
        ]
        self.assertTrue(large)
        self.assertTrue(all(case["output"]["quality"] == 2 for case in large))
        ostrich = [
            case
            for row in branches
            for case in row["cases"]
            if case["input"]["itemId"] == "(O)289"
        ]
        self.assertTrue(ostrich)
        self.assertTrue(
            all(
                case["output"]["minCount"] == 10 and case["output"]["maxCount"] == 10
                for case in ostrich
            )
        )
        self.assertEqual({case["input"]["quality"] for case in ostrich}, {0, 1, 2, 4})
        self.assertTrue(
            all(
                case["input"]["quality"] == case["output"]["quality"]
                for case in ostrich
            )
        )

    def test_smoked_salmon_preserves_quality_and_fishing_professions(self):
        values = self.values("(O)SmokedFish", "(O)139")
        self.assertEqual({row["quality"] for row in values}, {0, 1, 2, 4})
        for row in values:
            if row["quality"] == 1:
                self.assertEqual(row["prices"]["fishing"]["ordinary"][0][0], 187)
                self.assertEqual(row["prices"]["fishing"]["ordinary"][1][2], 392)
            self.assertEqual(
                row["restoration"]["energy"],
                {0: 55, 1: 77, 2: 99, 4: 143}[row["quality"]],
            )
        branch = next(
            row
            for row in self.data["vanilla"]["branches"]
            if row["machineId"] == "(BC)FishSmoker"
        )
        self.assertTrue(
            any(
                slot["itemIds"] == ["(O)382"] and slot["count"] == 1
                for slot in branch["cases"][0]["extraInputs"]
            )
        )

    def test_wine_aging_has_actual_output_qualities_and_days(self):
        cases = [
            case
            for row in self.data["vanilla"]["branches"]
            if row["machineId"] == "(BC)163" and row["itemId"] == "(O)348"
            for case in row["cases"]
            if case["input"]["itemId"] == "(O)348"
            and case["input"]["preserve"] == "(O)398"
            and case["input"]["quality"] == 0
        ]
        self.assertEqual(
            {case["output"]["quality"]: case["time"]["agingDays"] for case in cases},
            {1: 14, 2: 28, 4: 56},
        )

    def test_unflavored_roe_retains_aged_roe_template_edibility(self):
        for profile in ("vanilla", "modded"):
            values = self.values("(O)447", profile=profile)
            self.assertEqual(len(values), 1)
            self.assertEqual(values[0]["prices"]["farming"]["none"], 60)
            self.assertEqual(values[0]["edibility"], "edible")
            self.assertEqual(values[0]["restoration"], dict(energy=100, health=45))

    def test_smoked_cheese_aging_retains_actual_input_price_under_events(self):
        values = self.values("(O)Cornucopia_SmokedCheese", "(O)424", "modded")
        for marnie, morgan, price in (
            (False, False, 460),
            (False, True, 506),
            (True, False, 552),
            (True, True, 552),
        ):
            target = [
                row
                for row in values
                if row["quality"] == 1
                and row["when"] == dict(marnieCheese=marnie, morganAnimalGoods=morgan)
            ]
            self.assertTrue(target)
            self.assertEqual({row["base"] for row in target}, {price})
            self.assertEqual(
                {row["prices"]["farming"]["none"] for row in target},
                {int(price * 1.25)},
            )
            self.assertTrue(all(row["name"].startswith("烟熏") for row in target))

    def test_aged_smoked_nut_cheese_keeps_each_native_price_origin(self):
        data = self.data["modded"]
        variants = {row["id"]: row for row in data["variants"]}
        cases = [
            case
            for branch in data["branches"]
            if branch["ruleId"] == "Cornucopia_AgedSmokedCheese"
            for case in branch["cases"]
            if case["output"]["preserve"] == "(O)Cornucopia_NutCheese"
        ]
        self.assertEqual(len(cases), 6)
        for case in cases:
            self.assertEqual(case["status"], "conditional")
            self.assertEqual(case["conditions"], ["需地窖或允许熟成的地图地点"])
            candidates = [variants[native] for native in case["variantIds"]]
            self.assertEqual(
                len({row["priceOrigin"] for row in candidates}), len(candidates)
            )
            self.assertEqual(len(candidates), 14)
            self.assertEqual(
                {row["base"] for row in candidates} - {None},
                {112, 280, 300, 374, 450, 476, 504, 562, 624, 702, 730},
            )
            self.assertTrue(all(row["restoration"] is not None for row in candidates))
        silver = next(case for case in cases if case["output"]["quality"] == 1)
        by_origin = {
            variants[native]["priceOrigin"]: variants[native]
            for native in silver["variantIds"]
        }
        self.assertEqual(by_origin["(O)309"]["prices"]["farming"]["none"], 140)
        self.assertEqual(by_origin["(O)309"]["prices"]["farming"]["artisan"], 196)
        self.assertEqual(
            by_origin["(O)Cornucopia_Soybeans"]["prices"]["farming"]["none"], 912
        )
        self.assertIn("MC", by_origin["(O)Cornucopia_Soybeans"]["contentPacks"])

    def test_events_remain_sparse_native_cases_with_current_implies_any(self):
        data = self.data["modded"]
        references = [
            row
            for row in data["variants"]
            if row["itemId"] == "(O)426" and row["sourceKind"] == "reference"
        ]
        self.assertEqual(len(references), 6)
        self.assertEqual(len({row["name"] for row in references}), 2)
        self.assertEqual(len({row["description"] for row in references}), 2)
        for row in data["variants"]:
            self.assertFalse(
                row["when"].get("morganAnimalGoodsCurrent")
                and not row["when"].get("morganAnimalGoods")
            )
        peach = [
            row
            for row in data["branches"]
            if row["ruleId"] == "MadDog.HashtagBearFam_FerskenPeachHoney"
        ]
        self.assertTrue(peach)
        self.assertTrue(
            all(
                case["when"] == dict(sigMansplainsHoney=True)
                for row in peach
                for case in row["cases"]
            )
        )
        self.assertTrue(
            all(
                "BF" in row["contentPacks"]
                or all(
                    "BF"
                    in data["variants"][
                        next(
                            i
                            for i, v in enumerate(data["variants"])
                            if v["id"] == case["variantIds"][0]
                        )
                    ]["contentPacks"]
                    for case in row["cases"]
                )
                for row in peach
            )
        )
        self.assertTrue(
            all(row["providerStatus"] == "known" for row in data["branches"])
        )
        self.assertTrue(all("BF" in row["contentPacks"] for row in peach))
        self.assertTrue(
            all(
                any(ref.startswith("public-data:mods/") for ref in row["sourceRefs"])
                for row in data["variants"]
                if any(
                    case["id"] in row["sourceCaseIds"]
                    for branch in peach
                    for case in branch["cases"]
                )
            )
        )

    def test_captured_icons_are_complete_actual_native_16px(self):
        evidence = read_catalogue(WORK / "data_sources/icons/manifest.json")
        items = collection(evidence, "artisan")
        expected = {
            "(O)" + key
            for source in self.sources.values()
            for key, value in source["assets"]["Data/Objects"].items()
            if value.get("Category") == -26
        }
        self.assertEqual(set(items), expected)
        for profile, count in [("vanilla", 23), ("modded", 152)]:
            actual = self.data[profile]["items"]
            self.assertEqual(len(actual), count)
            for item in actual:
                row = image(evidence, item["id"])
                data = base64.b64decode(row["dataUrl"].split(",", 1)[1])
                self.assertEqual(
                    (
                        int.from_bytes(data[16:20], "big"),
                        int.from_bytes(data[20:24], "big"),
                    ),
                    (16, 16),
                )
                self.assertTrue(row["sourceRefs"])
        self.assertEqual(image(evidence, "(O)Raisins")["origin"], "game")


if __name__ == "__main__":
    unittest.main()
