"""Independent native witnesses for the nine previously partial devices."""

import json
import re
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import stardew_guide.data.device_acquisition as acquisition
from stardew_guide.data.guide_context import asset
from stardew_guide.data.public_evidence import read_evidence_json

WORK = Path(__file__).resolve().parents[2]


class NativeDeviceLearning(unittest.TestCase):
    def test_native_asset_reference_uses_declared_alias_and_one_anchor(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "game").mkdir()
            (root / "game/SharedLetters.json").write_text("{}", encoding="utf8")
            document = dict(
                schemaVersion=1,
                sourceId="public-data",
                gameVersion="1.6.15.24356",
                assets={
                    "Data/mail": {
                        "game": "game/SharedLetters.json",
                        "content": "game/SharedLetters.json",
                    }
                },
                files={"game/SharedLetters.json": {"bytes": 2, "sources": ["game"]}},
                conditions=[],
            )
            (root / "manifest.json").write_text(json.dumps(document), encoding="utf8")
            for vanilla in (False, True):
                with (
                    self.subTest(vanilla=vanilla),
                    patch.object(acquisition, "DATA_ROOT", root),
                    patch.object(acquisition, "IS_VANILLA", vanilla),
                ):
                    base = acquisition._asset_source("Data/mail", "")
                    self.assertEqual(base, "public-data:game/SharedLetters.json")
                    self.assertEqual(
                        base + "#georgeGifts",
                        "public-data:game/SharedLetters.json#georgeGifts",
                    )
                    self.assertEqual(
                        acquisition._asset_source("Data/mail", "georgeGifts"),
                        base + "#georgeGifts",
                    )
                    with self.assertRaisesRegex(
                        ValueError, "Unknown public native asset"
                    ):
                        acquisition._asset_source("Data_mail.json", "")

    def test_eight_real_learning_paths_preserve_the_native_recipe_tokens(self):
        expected = {
            "13": ("Furnace", "event", "l 2"),
            "163": ("Cask", "house-upgrade", "null"),
            "182": ("Geode Crusher", "special-order", "null"),
            "231": ("Solar Panel", "special-order", "null"),
            "90": ("Bone Mill", "special-order", "null"),
            "254": ("Ostrich Incubator", "event", "null"),
            "Anvil": ("Anvil", "mastery", "l 2"),
            "HeavyFurnace": ("Heavy Furnace", "mastery", "l 2"),
        }
        data = {
            "objects": {key: {"name": key} for key in asset("Data/Objects")},
            "machines": {key: [key] for key in asset("Data/BigCraftables")},
        }
        recipes = acquisition._recipes()
        before = deepcopy(recipes)
        result = acquisition._native_recipe_acquisitions(
            set(expected), recipes, data, include_materials=True
        )
        self.assertEqual(set(result), set(expected))
        for machine, (recipe, kind, native) in expected.items():
            current = result[machine]["recipeUnlocks"][recipe]
            self.assertEqual(set(current), {"kind", "label", "sourceRefs"})
            self.assertEqual(current["kind"], kind)
            self.assertTrue(current["label"] and current["sourceRefs"])
            self.assertEqual(
                next(row["unlock"] for row in recipes[machine] if row["key"] == recipe),
                native,
            )
        self.assertEqual(recipes, before)
        for machine, mail in [
            ("182", "ClintReward"),
            ("231", "carolineSO"),
            ("90", "guntherBones"),
        ]:
            self.assertIn(
                "evidence:asset.game:Data/mail#" + mail, result[machine]["sources"]
            )
        self.assertIn(
            "evidence:asset.game:Strings/Locations#FieldOfficeFinale",
            result["254"]["sources"],
        )
        damaged = deepcopy(recipes)
        damaged["13"][0]["unlock"] = "Mining 2"
        with self.assertRaisesRegex(ValueError, "special recipe token"):
            acquisition._native_recipe_acquisitions(
                {"13"}, damaged, data, include_materials=True
            )

    def test_wood_chipper_base_price_fallback_has_exact_native_scope(self):
        offer = {
            "ItemId": "(BC)211",
            "Price": -1,
            "Quality": -1,
            "UseObjectDataPrice": False,
        }
        shop = {"Currency": 0, "PriceModifiers": None, "ApplyProfitMargins": None}
        value, refs = acquisition.wood_chipper_quote(
            offer, shop, {"211": {"Price": 500}}
        )
        self.assertEqual(value, 1000)
        self.assertTrue(
            any(ref.endswith("Data_BigCraftables.json#211") for ref in refs)
        )
        self.assertTrue(
            any(
                ref.endswith("#StardewValley.Internal.ShopBuilder::GetBasePrice")
                for ref in refs
            )
        )
        self.assertIn("evidence:game.object#salePrice", refs)
        for fields in (
            {"ItemId": "(BC)13"},
            {"Quality": 2},
            {"UseObjectDataPrice": True},
            {"Price": 200},
        ):
            with (
                self.subTest(fields=fields),
                self.assertRaisesRegex(ValueError, "price scope"),
            ):
                acquisition.wood_chipper_quote(
                    {**offer, **fields}, shop, {"211": {"Price": 500}}
                )

    def test_captured_farmer_skill_switch_proves_native_indices(self):
        document = read_evidence_json(WORK, "equipment.acquisition.semantic")
        method = next(
            row
            for row in document["methods"]
            if row["id"] == "StardewValley.Farmer::GetUnmodifiedSkillLevel"
        )
        instructions = method["instructions"]
        by_offset = {row["offset"]: index for index, row in enumerate(instructions)}
        branch = next(row for row in instructions if row["opcode"] == "switch")
        offsets = [
            int(value, 16)
            for value in re.findall(r"IL_([0-9a-fA-F]+):", branch["operand"])
        ]
        for native, field in enumerate(
            (
                "farmingLevel",
                "fishingLevel",
                "foragingLevel",
                "miningLevel",
                "combatLevel",
            )
        ):
            load = instructions[by_offset[offsets[native]] + 1]
            self.assertEqual(load["opcode"], "ldfld")
            self.assertTrue(load["operand"].endswith("::" + field))


if __name__ == "__main__":
    unittest.main()
