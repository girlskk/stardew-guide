"""Actual source coverage, independent plant rules and thin annual projections."""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from urllib.parse import quote

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.mobile_plants import (
    build_acquisition_input,
    project,
)
from stardew_guide.data.public_icons import collection, image, read_catalogue
from stardew_guide.domain.plants.rules import stage_probabilities

WORK = Path(__file__).resolve().parents[2]


def actual_profile(profile):
    from stardew_guide.data.content_packs import catalogue
    from stardew_guide.data.cooking_inputs import object_owners
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import asset, provenance
    from stardew_guide.data.mobile_crops import project as crop_project
    from stardew_guide.data.mobile_forage import project as forage_project
    from stardew_guide.data.mobile_forage_sources import load_ftm, load_location_labels
    from stardew_guide.data.mobile_seed_acquisition import load as seed_acquisition
    from stardew_guide.data.processing_planting_conditions import conditions
    from stardew_guide.data.woody_acquisition import build as woody_acquisition

    sources = load(WORK, profile)
    owners = object_owners(sources)

    def clean(value):
        if isinstance(value, dict):
            return {key: clean(item) for key, item in value.items() if item is not None}
        if isinstance(value, list):
            return [clean(item) for item in value]
        return value

    def pool(name):
        data = clean(asset(name, default={}))
        for row in data.values():
            if "Seasons" in row:
                row["Seasons"] = [
                    ("spring", "summer", "fall", "winter")[v]
                    if type(v) is int
                    else v.lower()
                    for v in row["Seasons"]
                ]
        return data

    objects = pool("Data/Objects")
    for native, obj in objects.items():
        obj["zh"] = sources["localizer"].resolve(obj.get("DisplayName") or obj["Name"])
    extracted = dict(
        objects=objects,
        crops={
            key: value
            for key, value in pool("Data/Crops").items()
            if key not in {"495", "496", "497", "498"}
        },
        trees=pool("Data/FruitTrees"),
        bushes={
            key.removeprefix("(O)"): value
            for key, value in pool("furyx639.CustomBush/Data").items()
        },
        extras=pool("spacechase0.SpaceCore/CropExtensionData"),
    )
    packs = [dict(id="V", label="原版")] + (
        []
        if profile == "vanilla"
        else [dict(id=row["id"], label=row["name"]) for row in catalogue()]
    )
    cultivation = {}
    for seed in extracted["crops"]:
        for rule in (
            ("normal", "early-harvest")
            if seed == "Cornucopia_MungBeans"
            else ("normal",)
        ):
            cultivation[(seed, rule)] = conditions(
                dict(
                    seed=seed + "__early" if rule == "early-harvest" else seed,
                    nativeSeedId=seed,
                    harvestRuleId=rule,
                    kindId="crop",
                )
            )
    crops = crop_project(
        profile=profile,
        provenance=provenance(),
        packs=packs,
        extracted=extracted,
        sources=sources,
        owners=owners,
        icons={native: None for native in objects},
        cultivation=cultivation,
        acquisition=seed_acquisition(
            WORK, profile, extracted["crops"], objects, owners, sources
        ),
    )
    forage = forage_project(
        profile=profile,
        provenance=provenance(),
        packs=packs,
        sources=sources,
        owners=owners,
        icons={},
        ftm=load_ftm(WORK, profile),
        location_labels=load_location_labels(WORK, sources),
    )
    sprites = collection(
        read_catalogue(WORK / "data_sources/icons/manifest.json"), "plants"
    )
    plants = project(
        source_root=WORK,
        profile=profile,
        provenance=provenance(),
        packs=packs,
        sources=sources,
        extracted=extracted,
        crops=crops,
        forage=forage,
        icons={
            item: "plants/" + profile + "/" + quote(item, safe="") + ".png"
            for item in sprites
        },
        acquisition=woody_acquisition(
            build_acquisition_input(profile=profile, extracted=extracted), mobile=True
        ),
    )
    return dict(plants=plants, crops=crops)


class PlantExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = {}
        cls.crops = {}
        for profile in ("vanilla", "modded"):
            environment = dict(
                os.environ,
                STARDEW_GUIDE_PROFILE=profile,
                STARDEW_GUIDE_SOURCE=str(WORK),
                PYTHONDONTWRITEBYTECODE="1",
            )
            result = subprocess.run(
                [
                    sys.executable,
                    "-B",
                    "-X",
                    "utf8",
                    str(Path(__file__).resolve()),
                    "--profile",
                    profile,
                ],
                cwd=WORK,
                env=environment,
                capture_output=True,
                text=True,
                encoding="utf8",
            )
            if result.returncode:
                raise RuntimeError(result.stderr)
            value = json.loads(result.stdout)
            cls.data[profile] = value["plants"]
            cls.crops[profile] = value["crops"]

    def item(self, item, profile="modded"):
        return next(row for row in self.data[profile]["items"] if row["id"] == item)

    def plant(self, item, profile="modded"):
        return next(row for row in self.data[profile]["plants"] if row["id"] == item)

    def test_full_source_classification_and_kind_counts(self):
        for profile, flowers, herbs, fruit, bush, wild in [
            ("vanilla", 8, 0, 8, 1, 11),
            ("modded", 83, 24, 58, 17, 16),
        ]:
            value = self.data[profile]
            self.assertEqual(
                sum(
                    any(m["kind"] == "flower" for m in i["memberships"])
                    for i in value["items"]
                ),
                flowers,
            )
            self.assertEqual(
                sum(
                    any(m["kind"] == "herb" for m in i["memberships"])
                    for i in value["items"]
                ),
                herbs,
            )
            self.assertEqual(
                [
                    sum(p["kind"] == kind for p in value["plants"])
                    for kind in ("fruit-tree", "bush", "wild-tree")
                ],
                [fruit, bush, wild],
            )

    def test_annual_summaries_copy_same_batch_growth_without_second_formula(self):
        bluebonnet = self.item("(O)Cornucopia_Bluebonnet")
        self.assertEqual(bluebonnet["name"], "蓝色羽扇豆")
        self.assertEqual(bluebonnet["annual"]["plantings"][0]["name"], "蓝色羽扇豆种子")
        for profile, value in self.data.items():
            original = {row["id"]: row for row in self.crops[profile]["crops"]}
            for item in value["items"]:
                if item["annual"]:
                    self.assertEqual(item["detail"], dict(kind="crop", id=item["id"]))
                    self.assertEqual(item["name"], original[item["id"][3:]]["name"])
                    for summary, planting in zip(
                        item["annual"]["plantings"],
                        original[item["id"][3:]]["plantings"],
                    ):
                        self.assertEqual(summary["growth"], planting["growth"])
                        self.assertEqual(
                            summary["seedId"], "(O)" + planting["seed"]["id"]
                        )
                        self.assertEqual(summary["name"], planting["seed"]["name"])
                        self.assertEqual(summary["regrowDays"], planting["regrowDays"])
                        self.assertEqual(
                            summary["qualityMask"], planting["qualityMask"]
                        )

    def test_shared_seed_species_have_distinct_native_identities(self):
        trees = self.data["vanilla"]["plants"]
        shared = [
            row
            for row in trees
            if row["kind"] == "wild-tree" and row["seedItemIds"] == ["(O)MossySeed"]
        ]
        self.assertEqual(len(shared), 3)
        self.assertEqual(
            {json.loads(row["id"])[2] for row in shared}, {"10", "11", "12"}
        )
        for profile in ("vanilla", "modded"):
            palms = [
                row
                for row in self.data[profile]["plants"]
                if row["nativeId"] in ("6", "9")
            ]
            self.assertEqual(len(palms), 2)
            self.assertTrue(all(json.loads(row["id"])[0] == "plant" for row in palms))
            for palm in palms:
                self.assertEqual(palm["seedItemIds"], [])
                self.assertEqual(palm["acquisition"]["offers"], [])
                self.assertIn("仅在姜岛区域。", palm["production"][0]["conditions"])
                self.assertEqual(palm["acquisition"]["coverage"], "known")
            self.assertTrue(
                any(
                    offer["shopId"] == "QiGemShop"
                    for offer in self.plant("(O)891", profile)["acquisition"]["offers"]
                )
            )

    def test_fertilized_stage_probability_is_failure_retry_not_second_roll(self):
        self.assertAlmostEqual(stage_probabilities(0.2, 0.2)[1], 0.36)
        self.assertEqual(stage_probabilities(0.2, 1), (0.2, 1.0))
        mahogany = self.plant("(O)292", "vanilla")
        self.assertIsNone(mahogany["growth"]["days"])
        self.assertAlmostEqual(mahogany["growth"]["fertilizedGrowthChance"], 0.66)
        self.assertEqual(mahogany["growth"]["kind"], "random-stages")
        oak = self.plant("(O)309", "vanilla")
        self.assertTrue(
            all(
                row["seasons"] == ["spring", "summer", "fall", "winter"]
                for row in oak["production"]
            )
        )
        mushroom = self.plant("(O)891", "vanilla")
        fall = next(
            row
            for row in mushroom["production"]
            if json.loads(row["id"])[3] == "Initial_Fall"
        )
        self.assertEqual(fall["seasons"], ["fall"])
        purple = next(
            row
            for row in mushroom["production"]
            if json.loads(row["id"])[3] == "Day10Or20"
        )
        self.assertEqual(purple["dates"], [10, 20])
        self.assertEqual(purple["seasons"], ["spring", "summer", "fall"])
        self.assertIsNone(purple["intervalDays"])
        self.assertIn("秋季需1天，其余适用季节需2天。", purple["conditions"])
        self.assertIn("砍倒成熟植株时有1%概率掉落蘑菇帽×1。", mushroom["notes"])

    def test_tea_and_custom_bush_dates_remain_separate_from_annual_regrowth(self):
        tea = self.plant("(O)251", "vanilla")
        self.assertEqual(tea["growth"]["days"], 20)
        self.assertEqual(tea["production"][0]["dates"], list(range(22, 29)))
        self.assertEqual(tea["production"][0]["itemIds"], ["(O)815"])
        raspberry = self.plant("(O)Cornucopia_RaspberrySeeds")
        self.assertEqual(raspberry["growth"]["days"], 14)
        self.assertEqual(raspberry["production"][0]["dates"], list(range(22, 29)))
        self.assertIsNone(raspberry["production"][0]["intervalDays"])
        self.assertEqual(
            raspberry["production"][0]["qualityText"],
            "每次收获随机决定品质：普通40%、银星30%、金星20%、铱星10%。",
        )
        self.assertEqual(raspberry["production"][0]["qualityMask"], 15)
        self.assertNotIn("ItemsProduced", "".join(raspberry["notes"]))
        grape_bush = self.plant("(O)301")
        self.assertEqual(grape_bush["contentPack"], "MC")
        petal = self.item("(O)Cornucopia_CorpseFlowerPetal")
        petal_rule = next(
            row
            for row in self.plant(petal["producerIds"][0])["production"]
            if petal["id"] in row["itemIds"]
        )
        self.assertEqual(petal_rule["qualityMask"], 1)
        self.assertIn("植株须成熟。", petal_rule["conditions"])
        self.assertIn("室内全年可采收，室外须处于非冬季。", petal_rule["conditions"])

    def test_authored_tree_names_and_structured_shop_quotes(self):
        for seed, label in [
            ("Hibiscus", "芙蓉"),
            ("Jasmine", "茉莉"),
            ("Magnolia", "玉兰"),
            ("Wisteria", "紫藤"),
            ("YlangYlang", "依兰"),
        ]:
            self.assertEqual(
                self.plant("(O)Cornucopia_" + seed + "Sapling")["name"], label
            )
        self.assertEqual(
            self.item("(O)Cornucopia_Jasmine")["description"], "这种花带有浓郁的甜香。"
        )
        cherry = self.plant("(O)628", "vanilla")
        offer = next(
            value
            for value in cherry["acquisition"]["offers"]
            if value["shopId"] == "SeedShop"
        )
        self.assertEqual(offer["price"], 3400)
        self.assertEqual(offer["kind"], "gold")
        self.assertTrue(offer["sourceRefs"])
        offers = [
            offer
            for plant in self.data["modded"]["plants"]
            for offer in plant["acquisition"]["offers"]
        ]
        by_label = {
            "MadDog.HashtagBearFam_GunShop": "冈纳商店",
            "RSVKimpoiShop": "金坡果园商店",
        }
        for shop_id, name in by_label.items():
            matches = [offer["shop"] for offer in offers if offer["shopId"] == shop_id]
            self.assertTrue(matches)
            self.assertEqual(set(matches), {name})
        self.assertTrue(
            any(
                method["shopId"] == "Traveler" and method["mode"] == "shop-alternative"
                for method in cherry["acquisition"]["methods"]
            )
        )
        banana = self.plant("(O)69", "vanilla")
        self.assertTrue(
            any(
                method["shopId"] == "IslandTrade"
                and method["mode"] == "shop-access"
                and "10个金色核桃" in "".join(method["notes"])
                for method in banana["acquisition"]["methods"]
            )
        )

    def test_special_fruit_rules_preserve_actual_probabilities_and_tree_age_quality(
        self,
    ):
        for seed, chance in [
            ("Lemurkat_Heirloom_Cherry_Tree", 0.1),
            ("Lemurkat_Wild_Plum_Tree", 0.1),
            ("MadDog.HashtagBearFam_FerskenPeachSapling", 0.5),
        ]:
            tree = self.plant("(O)" + seed)
            self.assertEqual(tree["growth"]["days"], 28)
            self.assertEqual(tree["production"][0]["chance"], chance)
            self.assertIn("树龄", tree["production"][0]["qualityText"])

    def test_herb_membership_or_dependencies_and_cross_family_sources(self):
        onion = self.item("(O)399")
        self.assertEqual(
            {
                tuple(row["requires"])
                for row in onion["memberships"]
                if row["kind"] == "herb"
            },
            {("AM",), ("CR",)},
        )
        self.assertEqual(onion["contentPack"], "V")
        self.assertEqual(onion["detail"], dict(kind="forage", id="(O)399"))
        self.assertTrue(onion["forage"]["sources"])
        self.assertTrue(
            any("spring" in row["seasons"] for row in onion["forage"]["sources"])
        )
        crocus = self.item("(O)418", "vanilla")
        self.assertIsNone(crocus["annual"])
        self.assertTrue(
            any("winter" in row["seasons"] for row in crocus["forage"]["sources"])
        )
        self.assertTrue(
            all(
                row["sourceRefs"] and row["requires"]
                for row in crocus["forage"]["sources"]
            )
        )
        ocean_flower = self.item(
            "(O)FlashShifter.StardewValleyExpandedCP_Golden_Ocean_Flower"
        )
        self.assertEqual(
            ocean_flower["description"], "送给别人时，会给对方留下难忘的印象。"
        )
        for native in (
            "Cornucopia_CamphorLeaves",
            "Cornucopia_EucalyptusLeaves",
            "Cornucopia_MelaleucaLeaves",
            "Cornucopia_BayLeaves",
        ):
            self.assertTrue(self.item("(O)" + native)["producerIds"])
        self.assertIsNotNone(self.item("(O)Cornucopia_Basil")["annual"])

    def test_native_link_closure_and_icons_are_real_package_owned_sprites(self):
        evidence = read_catalogue(WORK / "data_sources/icons/manifest.json")
        expected = {row["id"] for value in self.data.values() for row in value["items"]}
        self.assertEqual(expected, set(collection(evidence, "plants")))
        for profile, value in self.data.items():
            items = {row["id"] for row in value["items"]}
            plants = {row["id"] for row in value["plants"]}
            self.assertEqual(len(plants), len(value["plants"]))
            for item in value["items"]:
                self.assertTrue(set(item["producerIds"]) <= plants)
                self.assertTrue(item["icon"].startswith("plants/" + profile + "/"))
                if item["annual"]:
                    self.assertTrue(
                        {row["seedId"] for row in item["annual"]["plantings"]} <= items
                    )
            for plant in value["plants"]:
                self.assertTrue(set(plant["seedItemIds"]) <= items)
                self.assertTrue(plant["acquisition"]["sourceRefs"])
                ids = [row["id"] for row in plant["production"]]
                self.assertEqual(len(ids), len(set(ids)))
                for row in plant["production"]:
                    self.assertTrue(set(row["itemIds"]) <= items)
            self.assertTrue(items <= set(collection(evidence, "plants")))
            for identity in items:
                icon = image(evidence, identity)
                raw = base64.b64decode(icon["dataUrl"].split(",", 1)[1])
                self.assertEqual(
                    (
                        int.from_bytes(raw[16:20], "big"),
                        int.from_bytes(raw[20:24], "big"),
                    ),
                    (16, 16),
                )
                self.assertTrue(icon["sourceRefs"])


if __name__ == "__main__":
    if "--profile" in sys.argv:
        print(
            json.dumps(
                actual_profile(sys.argv[sys.argv.index("--profile") + 1]),
                ensure_ascii=False,
                separators=(",", ":"),
            )
        )
    else:
        unittest.main()
