"""Native-source mobile animal projection checks; requires current artisan data.

The public animal adapter runs in an isolated profile process. Each test then
calls the producer with explicit source records, adapter facts, icons and the
same-source artisan catalogue. No existing animals export is used as an oracle.
"""

import json
import os
import re
import subprocess
import sys
import unittest
from base64 import urlsafe_b64encode
from copy import deepcopy
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_animals import project
from stardew_guide.data.public_assets import read_asset

WORK = Path(__file__).resolve().parents[2]


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def native_id(value):
    return re.sub(r"^\([A-Za-z]+\)", "", value)


class MobileAnimalExportContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = read(WORK / "data_sources/assets/manifest.json")
        cls.artisan = read(WORK / ".build/mobile/inputs/current/data/artisan.json")[
            "profiles"
        ]
        cls.native, cls.facts, cls.sources, cls.results, cls.icons = {}, {}, {}, {}, {}
        script = r"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(sys.argv[1]) / "pipeline/src"))
from stardew_guide.data.animal_data import build

build()
"""
        for profile in ("vanilla", "modded"):
            directory = WORK / ".build/mobile-animal-export-tests" / profile
            directory.mkdir(parents=True, exist_ok=True)
            environment = dict(
                os.environ,
                STARDEW_GUIDE_SOURCE=str(WORK),
                STARDEW_GUIDE_PROFILE=profile,
            )
            result = subprocess.run(
                [sys.executable, "-B", "-X", "utf8", "-c", script, str(WORK)],
                cwd=directory,
                env=environment,
                capture_output=True,
                text=True,
                encoding="utf8",
            )
            if result.returncode:
                raise AssertionError(result.stdout + result.stderr)
            cls.facts[profile] = read(directory / "animal-data.json")
            cls.native[profile] = read_asset(
                WORK / "data_sources/assets",
                "Data/FarmAnimals",
                content=profile != "vanilla",
            )
            cls.sources[profile] = load(WORK, profile)
            identities = [row["id"] for row in cls.facts[profile]["animals"]]
            identities += ["(O)" + row["id"] for row in cls.facts[profile]["products"]]
            cls.icons[profile] = {
                identity: f"animals/{profile}/"
                + urlsafe_b64encode(identity.encode("utf8")).decode("ascii").rstrip("=")
                + ".png"
                for identity in identities
            }
            cls.results[profile] = cls.project_profile(profile)

    @classmethod
    def project_profile(cls, profile, artisan=None):
        artisan = cls.artisan[profile] if artisan is None else artisan
        if artisan["profile"] != profile or artisan["provenance"] != {
            key: cls.manifest[key] for key in ("sourceId", "gameVersion")
        }:
            raise AssertionError("Same-source artisan inputs required")
        return project(
            profile=profile,
            provenance=cls.manifest,
            source_root=WORK,
            packs=artisan["contentPacks"],
            sources=cls.sources[profile],
            animal_facts=cls.facts[profile],
            icons=cls.icons[profile],
            artisan=artisan,
        )

    def test_native_entity_sets_and_all_forward_reverse_produce_edges(self):
        for profile, result in self.results.items():
            native = self.native[profile]
            obtainable = {
                key
                for key, row in native.items()
                if row.get("PurchasePrice", -1) >= 0 or row.get("EggItemIds")
            }
            for key in list(obtainable):
                for alternate in native[key].get("AlternatePurchaseTypes") or []:
                    obtainable.update(alternate.get("AnimalIds") or [])
            self.assertEqual(
                {row["id"] for row in result["animals"]}, obtainable, profile
            )
            reverse = {}
            for animal in result["animals"]:
                origin = "game" if profile == "vanilla" else "content"
                self.assertIn(
                    "public-data:" + origin + "/Data_FarmAnimals.json#" + animal["id"],
                    animal["sourceRefs"],
                )
                expected = []
                for field, kind in (
                    ("ProduceItemIds", "ordinary"),
                    ("DeluxeProduceItemIds", "deluxe"),
                ):
                    for row in native[animal["id"]].get(field) or []:
                        qid = "(O)" + native_id(row["ItemId"])
                        chance = (
                            float(row["Condition"].split()[1])
                            if row.get("Condition")
                            else 1
                        )
                        expected.append((qid, kind, row["MinimumFriendship"], chance))
                        reverse.setdefault(qid, set()).add(animal["id"])
                self.assertEqual(
                    [
                        (
                            row["productId"],
                            row["kind"],
                            row["minimumFriendship"],
                            row["conditionProbability"],
                        )
                        for row in animal["produce"]
                    ],
                    expected,
                )
                self.assertEqual(
                    len({row["id"] for row in animal["produce"]}), len(expected)
                )
                self.assertTrue(
                    all(
                        json.loads(row["id"])[0] == animal["id"]
                        for row in animal["produce"]
                    )
                )
            self.assertEqual({row["id"] for row in result["products"]}, set(reverse))
            for product in result["products"]:
                self.assertEqual(set(product["animalIds"]), reverse[product["id"]])
        self.assertEqual(
            (
                len(self.results["vanilla"]["animals"]),
                len(self.results["vanilla"]["products"]),
            ),
            (14, 17),
        )
        self.assertEqual(
            (
                len(self.results["modded"]["animals"]),
                len(self.results["modded"]["products"]),
            ),
            (21, 27),
        )

    def test_native_animal_facts_acquisition_and_cracker_exception(self):
        fields = {
            "matureDays": "DaysToMature",
            "produceDays": "DaysToProduce",
            "canGetPregnant": "CanGetPregnant",
            "canEatGoldenCrackers": "CanEatGoldenCrackers",
            "grassEatAmount": "GrassEatAmount",
            "deluxeMinimumFriendship": "DeluxeProduceMinimumFriendship",
        }
        for profile, result in self.results.items():
            for animal in result["animals"]:
                raw = self.native[profile][animal["id"]]
                for output, source in fields.items():
                    self.assertEqual(
                        animal[output], raw[source], (profile, animal["id"], output)
                    )
                self.assertEqual(
                    animal["housing"]["id"], raw.get("RequiredBuilding") or raw["House"]
                )
                self.assertEqual(
                    animal["saleBaseG"],
                    raw["SellPrice"] if raw["SellPrice"] >= 0 else None,
                )
                if raw["PurchasePrice"] >= 0:
                    self.assertEqual(animal["purchasePriceG"], raw["PurchasePrice"] * 2)
                for text in (
                    animal["description"],
                    *animal["acquisition"].values(),
                    *animal["notes"],
                ):
                    self.assertNotRegex(
                        text, r"PLAYER_HAS_|RANDOM\s|\{\{|LocalizedText"
                    )
            animals = {row["id"]: row for row in result["animals"]}
            self.assertEqual(
                [
                    row["id"]
                    for row in result["animals"]
                    if not row["canEatGoldenCrackers"]
                ],
                ["Pig"],
            )
            self.assertEqual(animals["Brown Chicken"]["purchasePriceG"], 800)
            self.assertEqual(animals["Blue Chicken"]["purchasePriceG"], 800)
            self.assertEqual(animals["Brown Cow"]["purchasePriceG"], 1500)
            self.assertIsNone(animals["Ostrich"]["purchasePriceG"])
            self.assertIn("谢恩8心", animals["Blue Chicken"]["acquisition"]["detail"])
            for key in ("Void Chicken", "Golden Chicken", "Dinosaur"):
                self.assertIn("大鸡舍或高级鸡舍", animals[key]["acquisition"]["detail"])
                self.assertIsNone(animals[key]["purchasePriceG"])
            self.assertIn(
                "核桃房兑换", animals["Golden Chicken"]["acquisition"]["detail"]
            )
            self.assertEqual(animals["White Chicken"]["acquisition"]["detail"], "")
            self.assertEqual(
                animals["White Cow"]["harvest"], {"kind": "tool", "tool": "奶桶"}
            )
            self.assertEqual(
                animals["Sheep"]["harvest"], {"kind": "tool", "tool": "剪刀"}
            )
        modded = {row["id"]: row for row in self.results["modded"]["animals"]}
        self.assertIn(
            "任一玩家",
            modded["FlashShifter.StardewValleyExpandedCP_Bear"]["acquisition"][
                "detail"
            ],
        )
        self.assertIn(
            "次日", modded["LemurKat.EastScarp_VoidNanny"]["acquisition"]["detail"]
        )
        self.assertIn(
            "农场主", modded["LemurKat.EastScarp_VoidBilly"]["acquisition"]["detail"]
        )

    def test_real_quality_event_book_and_signed_restoration_cases(self):
        for profile, result in self.results.items():
            products = {row["id"]: row for row in result["products"]}
            milk, dinosaur = products["(O)184"], products["(O)107"]
            self.assertEqual(milk["prices"]["none"], [125, 156, 187, 250])
            self.assertEqual(milk["prices"]["rancher"], [150, 187, 224, 300])
            self.assertEqual(
                milk["restoration"],
                {"energy": [38, 53, 68, 98], "health": [17, 23, 30, 44]},
            )
            self.assertEqual(dinosaur["prices"]["none"], [350, 437, 525, 700])
            self.assertEqual(
                dinosaur["artifactPrices"]["none"], [1050, 1311, 1575, 2100]
            )
            self.assertIsNone(dinosaur["restoration"])
            self.assertEqual(
                [
                    row["id"]
                    for row in result["products"]
                    if row["artifactBookEligible"]
                ],
                ["(O)107"],
            )
            self.assertEqual(
                products["(O)305"]["restoration"],
                {"energy": [-37, -52, -67, -97], "health": [0, 0, 0, 0]},
            )
            self.assertEqual(
                products["(O)430"]["prices"]["rancher"], [625, 781, 937, 1250]
            )
        products = {row["id"]: row for row in self.results["modded"]["products"]}
        milk_cases = {
            case["when"]["morganAnimalGoods"]: case
            for case in products["(O)184"]["eventCases"]
        }
        self.assertEqual(set(milk_cases), {False, True})
        self.assertEqual(milk_cases[True]["prices"]["none"], [138, 172, 207, 276])
        self.assertEqual(
            milk_cases[False]["restoration"], milk_cases[True]["restoration"]
        )
        large_goat = products["(O)438"]["eventCases"]
        self.assertEqual(
            {tuple(case["when"]) for case in large_goat},
            {("morganAnimalGoodsCurrent",)},
        )
        self.assertEqual(
            {
                case["when"]["morganAnimalGoodsCurrent"]: case["base"]
                for case in large_goat
            },
            {False: 345, True: 380},
        )
        self.assertEqual(
            products["(O)EastScarp_L_Void_Goat_Milk"]["restoration"],
            {"energy": [-62, -87, -112, -162], "health": [0, 0, 0, 0]},
        )

    def test_native_artisan_relations_dependency_alternatives_and_unknown_english(self):
        for profile, result in self.results.items():
            for product in result["products"]:
                expected = {}
                for branch in self.artisan[profile]["branches"]:
                    if any(
                        case["input"]["itemId"] == product["id"]
                        for case in branch["cases"]
                    ):
                        expected.setdefault(branch["itemId"], set()).add(
                            tuple(sorted(set(branch["contentPacks"]) - {"V"}))
                        )
                self.assertEqual(
                    {
                        row["id"]: {
                            tuple(group) for group in row["dependencyAlternatives"]
                        }
                        for row in product["artisan"]
                    },
                    expected,
                )
                native = product["id"][3:]
                raw_name = self.sources[profile]["assets"]["Data/Objects"][native][
                    "Name"
                ]
                self.assertEqual(
                    product["en"], None if raw_name == native else raw_name
                )
            self.assertEqual(
                sum(row["en"] is None for row in result["products"]),
                0 if profile == "vanilla" else 6,
            )
        # The same real input/output relation may be supplied by alternative
        # machine owners. Keep those branch requirements as OR alternatives,
        # rather than requiring the union of all owners at once.
        artisan = deepcopy(self.artisan["modded"])
        mayonnaise = next(
            branch
            for branch in artisan["branches"]
            if branch["itemId"] == "(O)306"
            and any(case["input"]["itemId"] == "(O)176" for case in branch["cases"])
        )
        alternatives = [deepcopy(mayonnaise), deepcopy(mayonnaise)]
        alternatives[0]["contentPacks"], alternatives[1]["contentPacks"] = (
            ["V", "SVE"],
            ["V", "AM"],
        )
        artisan["branches"] = alternatives
        projection = self.project_profile("modded", artisan)
        egg = next(row for row in projection["products"] if row["id"] == "(O)176")
        self.assertEqual(len(egg["artisan"]), 1)
        self.assertEqual(egg["artisan"][0]["id"], "(O)306")
        self.assertEqual(
            {tuple(row) for row in egg["artisan"][0]["dependencyAlternatives"]},
            {("SVE",), ("AM",)},
        )


if __name__ == "__main__":
    unittest.main()
