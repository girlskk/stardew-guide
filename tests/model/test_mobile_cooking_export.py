"""Check the mobile cooking export against independent recorded source facts."""

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "data_sources/assets"


def load(path):
    return json.loads(path.read_text("utf-8"))


class MobileCookingExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        profiles = load(ROOT / ".build/mobile/inputs/current/data/cooking.json")[
            "profiles"
        ]
        cls.profiles = {
            profile: {row["id"]: row for row in data["items"]}
            for profile, data in profiles.items()
        }

    def test_every_current_cooking_recipe_keeps_native_amount(self):
        for profile, directory in [("vanilla", "game"), ("modded", "content")]:
            current = self.profiles[profile]
            native = load(ASSETS / directory / "Data_CookingRecipes.json")
            overrides = {}
            extension = (
                ASSETS / directory / "spacechase0.SpaceCore_CookingRecipeOverrides.json"
            )
            if extension.is_file():
                overrides = load(extension)
            # Cooking-only native output quantities. Overrides are authored
            # explicit rules and are audited separately below.
            actual = {
                recipe["id"]: recipe
                for item in current.values()
                for recipe in item["recipes"]
                if recipe["kind"] == "cooking"
            }
            self.assertEqual(set(actual), set(native))
            for key, recipe in native.items():
                if key in overrides:
                    continue
                output = recipe.split("/")[2].split()
                self.assertEqual(
                    actual[key]["outputCount"],
                    int(output[1]) if len(output) > 1 else 1,
                    key,
                )
        incomplete = self.profiles["modded"]["(O)Cornucopia_LukChup"]["recipes"][0]
        self.assertFalse(incomplete["isValid"])
        self.assertEqual(
            [(slot["requiredItemId"], slot["count"]) for slot in incomplete["slots"]],
            [("(O)Cornucopia_MungBeans", 4), ("(O)Cornucopia_GellingPowder", None)],
        )

    def test_native_coffee_morning_and_event_price_are_not_display_guesses(self):
        machine = load(ASSETS / "game/Data_Machines.json")["(BC)246"]["OutputRules"][0]
        self.assertEqual(machine["Triggers"][0]["Trigger"], 8)
        for profile in self.profiles.values():
            coffee = next(
                row
                for row in profile["(O)395"]["acquisition"]
                if row["link"] and row["link"]["id"] == "(BC)246"
            )
            self.assertEqual(
                coffee["notes"], ["每天早上自动产出 1 杯咖啡，未收取时不会累积。"]
            )
        current = self.profiles["modded"]["(O)346"]["variants"][0]
        self.assertEqual(current["price"], 200)
        self.assertEqual(current["susan"]["salePrices"]["none"]["0"], 300)
        self.assertEqual(current["susan"]["salePrices"]["artisan"]["0"], 420)

    def test_orchard_syrup_and_alchemy_keep_real_independent_channels(self):
        current = self.profiles["modded"]
        raw = load(ASSETS / "content/Data_Locations.json")["EastScarp_Orchard"][
            "ArtifactSpots"
        ]
        identity = "(O)Lemurkat.EastScarp_Cherry_Orchard_Wine"
        rule = next(spot for spot in raw if spot["ItemId"] == identity)
        wine = next(
            row
            for row in current[identity]["acquisition"]
            if json.loads(row["id"])[0] == "artifact-spot"
        )
        self.assertEqual(json.loads(wine["id"])[2], rule["Id"])
        self.assertEqual(wine["requires"], ["ES"])
        self.assertIn("秋季和冬季", wine["notes"][0])
        for profile in self.profiles.values():
            syrup = next(
                row
                for row in profile["(O)MysticSyrup"]["acquisition"]
                if row["kind"] == "planting"
            )
            self.assertEqual(syrup["link"]["id"], "(O)MysticTreeSeed")
            self.assertEqual(syrup["requires"], [])
            self.assertIn("7 天", syrup["notes"][0])
        potion = current["(O)DN.SnS_ReturnPotion"]["acquisition"][0]
        self.assertEqual(
            json.loads(potion["id"])[:3],
            ["alchemy-recipe", "DN.SnS/AlchemyRecipes", "ReturnPotion"],
        )
        self.assertEqual(potion["requires"], ["SNS"])
        self.assertIn("× 15", potion["notes"][0])
        self.assertIn("× 10", potion["notes"][1])


if __name__ == "__main__":
    unittest.main()
