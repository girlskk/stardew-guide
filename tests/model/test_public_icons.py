"""Public images keep native identity across consumers and incremental captures."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools/sources"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from public_icon_collection import merge_groups, merge_image, new_catalogue
from stardew_guide.data.public_icons import (
    collection,
    cooking_icons,
    image,
    read_catalogue,
    ui_images,
    validate_catalogue,
)

ROOT = Path(__file__).resolve().parents[2]


class PublicIconsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalogue = read_catalogue(ROOT / "data_sources/icons/manifest.json")

    def test_native_identity_is_shared_between_domains_and_ui(self):
        shared = "(O)Powdermelon"
        self.assertIs(
            collection(self.catalogue, "forage")[shared],
            collection(self.catalogue, "crop")[shared],
        )
        self.assertEqual(
            ui_images(self.catalogue, "catalogue")["shrubs"]["dataUrl"],
            image(self.catalogue, "(O)251")["dataUrl"],
        )
        self.assertEqual(
            cooking_icons(self.catalogue)["items"]["(O)348"]["dataUrl"],
            image(self.catalogue, "(O)348")["dataUrl"],
        )

    def test_native_default_does_not_follow_captured_texture_modification(self):
        owner = self.catalogue["entities"]["(O)Powdermelon"]
        native = image(self.catalogue, "(O)Powdermelon")
        modified = image(
            self.catalogue, "(O)Powdermelon", variant_id="texture-modification"
        )
        self.assertEqual(owner["defaultVariant"], "native")
        self.assertEqual(native["origin"], "game")
        self.assertNotEqual(native["dataUrl"], modified["dataUrl"])
        self.assertEqual(
            modified["condition"],
            {"kind": "texture-modification", "verifiedAuthor": None},
        )
        self.assertNotIn("profiles", self.catalogue)
        with self.assertRaises(TypeError):
            image(self.catalogue, "(O)Powdermelon", profile="modded")

    def test_incremental_merge_preserves_other_entities_and_coalesces_sources(self):
        catalogue = new_catalogue()
        first = copy.deepcopy(image(self.catalogue, "(O)251"))
        second = copy.deepcopy(image(self.catalogue, "(O)Powdermelon"))
        merge_groups(
            catalogue, {"game": {"items": {"(O)251": first}}}, collection_name="plants"
        )
        merge_groups(
            catalogue,
            {"game": {"items": {"(O)Powdermelon": second}}},
            collection_name="crop",
        )
        addition = copy.deepcopy(first)
        addition["sourceRefs"] = ["explicit-additional-native-definition"]
        merge_image(catalogue, "(O)251", addition, source_kind="game")
        self.assertEqual(set(catalogue["entities"]), {"(O)251", "(O)Powdermelon"})
        self.assertIn(
            "explicit-additional-native-definition",
            image(catalogue, "(O)251")["sourceRefs"],
        )
        self.assertEqual(len(catalogue["entities"]["(O)251"]["variants"]), 1)
        validate_catalogue(catalogue)

    def test_unexplained_second_texture_modification_is_rejected(self):
        catalogue = new_catalogue()
        merge_image(
            catalogue,
            "(O)Powdermelon",
            image(self.catalogue, "(O)Powdermelon"),
            source_kind="game",
        )
        modified = image(
            self.catalogue, "(O)Powdermelon", variant_id="texture-modification"
        )
        merge_image(catalogue, "(O)Powdermelon", modified, source_kind="content")
        with self.assertRaisesRegex(ValueError, "explicit source identity"):
            merge_image(
                catalogue,
                "(O)Powdermelon",
                image(self.catalogue, "(O)251"),
                source_kind="content",
            )

    def test_missing_sources_and_rectangle_mismatch_fail_validation(self):
        for change in ({"sourceRefs": "unstructured"}, {"sourceRect": [0, 0, 8, 8]}):
            with self.subTest(change=change):
                catalogue = new_catalogue()
                record = {**image(self.catalogue, "(O)251"), **change}
                merge_image(catalogue, "(O)251", record, source_kind="game")
                with self.assertRaises(ValueError):
                    validate_catalogue(catalogue)


if __name__ == "__main__":
    unittest.main()
