"""Public facts are shared, identity-preserving and independent of readers.

Expected conditional values are checked against the author's retained CP
records, rather than another generated catalogue or a selected runtime draw.
"""

from __future__ import annotations

import os
import re
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.data.public_assets import (
    asset_reference,
    evidence_files,
    read_asset,
    read_conditions,
    read_manifest,
)
from stardew_guide.data.source_json import read_source_json

ROOT = Path(__file__).resolve().parents[2]

ASSETS = ROOT / "data_sources/assets"


def author(relative):
    return read_source_json(ASSETS / "mods" / relative)


class PublicAssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = read_manifest(ASSETS)

    def test_every_declared_native_asset_is_readable_by_its_id(self):
        self.assertGreaterEqual(len(self.manifest["assets"]), 86)
        self.assertIn("Data/Objects", self.manifest["assets"])
        self.assertIn("Data/WildTrees", self.manifest["assets"])
        for native, definitions in self.manifest["assets"].items():
            for kind in definitions:
                with self.subTest(asset=native, kind=kind):
                    value = read_asset(ASSETS, native, content=kind == "content")
                    self.assertIsInstance(value, (dict, list))
                    if (
                        isinstance(value, list)
                        and value
                        and all(
                            isinstance(row, dict) and row.get("Id") for row in value
                        )
                    ):
                        identities = [row["Id"] for row in value]
                        self.assertEqual(len(identities), len(set(identities)), native)
        _, files = evidence_files(ASSETS)
        self.assertEqual(len(files), len(self.manifest["files"]) + 1)

    def test_reader_selection_never_uses_process_environment_or_clock(self):
        expected = read_asset(ASSETS, "Data/Objects", content=True)
        variables = {
            "UNRELATED_DATA_ROOT": "missing-personal-capture",
            "STARDEW_GUIDE_PROFILE": "invalid",
            "STARDEW_GUIDE_SOURCE": "missing-platform-root",
            "TZ": "UTC",
        }
        with (
            patch.dict(os.environ, variables, clear=True),
            patch("time.time", return_value=0),
        ):
            self.assertEqual(read_asset(ASSETS, "Data/Objects", content=True), expected)
        with (
            patch.dict(os.environ, {"TZ": "Asia/Shanghai"}, clear=True),
            patch("time.time", return_value=9999999999),
        ):
            self.assertEqual(read_asset(ASSETS, "Data/Objects", content=True), expected)
        expected["458"]["Price"] = 0
        self.assertEqual(
            read_asset(ASSETS, "Data/Objects", content=True)["458"]["Price"], 100
        )

    def test_native_asset_ids_and_paths_are_explicit(self):
        for invalid in [
            "2026-10-02:Data/Objects",
            "../Data/Objects",
            "物品",
            "Data_Objects.json",
        ]:
            with self.subTest(asset=invalid), self.assertRaises(ValueError):
                read_asset(ASSETS, invalid)
        with self.assertRaises(ValueError):
            read_asset(ASSETS, "Data/Objects", content="modded")
        self.assertTrue(
            asset_reference(ASSETS, "Data/Objects").startswith("public-data:game/")
        )
        # Native asset names contain underscores; storage filenames cannot
        # recover their separator boundaries or replace these explicit IDs.
        self.assertIsInstance(read_asset(ASSETS, "Strings/1_6_Strings.zh-CN"), dict)
        self.assertIsInstance(
            read_asset(ASSETS, "Strings/1_6_Strings", content=True), dict
        )
        for name in ["CoastalGuild", "DeepMountains", "Underforge", "Village"]:
            self.assertIsInstance(
                read_asset(ASSETS, "Data/Events/EastScarp_" + name, content=True), dict
            )
        with self.assertRaises(ValueError):
            read_asset(ASSETS, "Strings/1/6/Strings", content=True)
        for relative in self.manifest["files"]:
            self.assertNotRegex(relative, r"\d{4}-\d{2}-\d{2}")
        # Unmodified definitions have one physical file, not per-reader copies.
        definition = self.manifest["assets"]["Data/Fish"]
        self.assertNotEqual(definition["game"], definition["content"])
        for native, definition in self.manifest["assets"].items():
            if "game" in definition and "content" in definition:
                game = read_asset(ASSETS, native)
                content = read_asset(ASSETS, native, content=True)
                if game == content:
                    self.assertEqual(definition["game"], definition["content"], native)

    def test_event_price_uses_game_base_and_retains_author_predicate(self):
        raw = author("East Scarp REMASTERED/East Scarp NPCs/assets/Aideen.json")
        patches = [
            change
            for change in raw["Changes"]
            if change.get("Target") == "Data/Objects"
            and change.get("TargetField") == ["458"]
        ]
        self.assertEqual(len(patches), 1)
        source = patches[0]
        objects = read_asset(ASSETS, "Data/Objects", content=True)
        game = read_asset(ASSETS, "Data/Objects")
        self.assertEqual(objects["458"]["Price"], game["458"]["Price"])
        rules = [
            entry
            for entry in read_conditions(ASSETS, "Data/Objects")
            if entry["nativeId"] == "458" and entry["field"] == ["Price"]
        ]
        self.assertEqual(len(rules), 1)
        self.assertEqual(rules[0]["when"], source["When"])
        self.assertEqual(rules[0]["expression"], source["Entries"]["Price"])
        self.assertEqual(source["When"], {"HasSeenEvent": "57871006"})

    def test_random_color_retains_all_author_choices(self):
        native = "MadDog.HashtagBearFam_RegenPotions_NordswainsGlowPotion"
        changes = author("Bear Family Custom NPCs/Data/Objects.json")["Changes"]
        records = [
            change["Entries"][native]
            for change in changes
            if native in change.get("Entries", {})
        ]
        self.assertEqual(len(records), 1)
        expression = records[0]["Buffs"][0]["GlowColor"]
        objects = read_asset(ASSETS, "Data/Objects", content=True)
        self.assertEqual(objects[native]["Buffs"][0]["GlowColor"], expression)
        rules = [
            entry
            for entry in read_conditions(ASSETS, "Data/Objects")
            if entry["nativeId"] == native
            and entry["field"] == ["Buffs", 0, "GlowColor"]
        ]
        self.assertEqual(len(rules), 1)
        choices = re.fullmatch(r"\{\{Random:\s*([^{}]+)\}\}", expression)[1].split(",")
        self.assertEqual(rules[0]["choices"], [value.strip() for value in choices])

    def test_shop_random_choices_and_unknown_stock_have_author_evidence(self):
        shops = read_asset(ASSETS, "Data/Shops", content=True)
        source = author("Bear Family Custom NPCs/Data/Shops.json")
        native = "MadDog.HashtagBearFam_HouseCoffeeMachine"
        coffee = next(
            row
            for row in shops[native]["Items"]
            if row["Id"] == "MadDog.HashtagBearfam_CupofCoffee"
        )
        authored = next(
            change["Entries"][native]["Items"][0]
            for change in source["Changes"]
            if native in change.get("Entries", {})
        )
        expression = authored["ItemId"]
        match = re.search(r"\{\{Random:\s*([^{}]+)\}\}", expression)
        candidates = [
            expression[: match.start()] + value.strip() + expression[match.end() :]
            for value in match[1].split(",")
        ]
        self.assertIsNone(coffee["ItemId"])
        self.assertEqual(coffee["RandomItemId"], candidates)
        gun = "MadDog.HashtagBearFam_GunShop"
        authored_gun = next(
            change["Entries"][gun]
            for change in source["Changes"]
            if gun in change.get("Entries", {})
        )
        for native in [
            "MadDog.HashtagBearfam_CaveJelly",
            "MadDog.HashtagBearfam_SeaJelly",
        ]:
            item = next(row for row in shops[gun]["Items"] if row["Id"] == native)
            raw = next(row for row in authored_gun["Items"] if row["Id"] == native)
            self.assertIsNone(item["AvailableStock"])
            rules = [
                entry
                for entry in read_conditions(ASSETS, "Data/Shops")
                if entry["nativeId"] == gun
                and entry["field"] == ["Items", native, "AvailableStock"]
            ]
            self.assertEqual(len(rules), 1)
            self.assertEqual(rules[0]["expression"], raw["AvailableStock"])
            self.assertEqual(rules[0]["choices"], [1, 3, 5])

    def test_added_records_keep_native_ids_and_variable_actions_are_not_draws(self):
        shops = read_asset(ASSETS, "Data/Shops", content=True)
        self.assertIn("MadDog.HashtagBearFam_CellarBeeHouse", shops)
        self.assertIn("MadDog.HashtagBearFam_CellarFlowerBox", shops)
        triggers = {
            row["Id"]: row
            for row in read_asset(ASSETS, "Data/TriggerActions", content=True)
        }
        self.assertIn("mail.Lemurkat.Juliet_VetDone", triggers)
        native = "MadDog.Bearfam_AdventurerCacheOpened"
        raw = author("Bear Family Custom NPCs/Data/Triggers.json")
        source = next(
            row
            for change in raw["Changes"]
            for row in (change.get("Entries") or {}).values()
            if isinstance(row, dict) and row.get("Id") == native
        )
        self.assertEqual(triggers[native]["Actions"], source["Actions"])
        self.assertIn("{{Random:", triggers[native]["Actions"][0])


if __name__ == "__main__":
    unittest.main()
