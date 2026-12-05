"""Independent current-owner contracts; no captured data or display inference."""

import copy
import subprocess
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
import stardew_guide.data.content_packs as content_packs

WORK = Path(__file__).resolve().parents[2]


class ContentPackSourceContracts(unittest.TestCase):
    def test_native_declarations_are_authoritative_and_unknown_cornucopia_is_not_mc(
        self,
    ):
        import stardew_guide.data.guide_context as guide_context

        with (
            patch.object(guide_context, "object_packs", return_value={}),
            patch.object(
                guide_context,
                "manifest",
                return_value={
                    "itemPacks": {"Cornucopia_Exact": "AM", "unprefixed-native": "MF"}
                },
            ),
        ):
            self.assertEqual(guide_context.source_pack("Cornucopia_Exact"), "AM")
            self.assertEqual(guide_context.source_pack("unprefixed-native"), "MF")
            self.assertEqual(guide_context.source_pack("Cornucopia_Unmapped"), "OTHER")
            self.assertEqual(
                guide_context.source_pack("Cornucopia_Exact", {"Cornucopia_Exact"}), "V"
            )

    def test_object_ownership_uses_creation_evidence_not_spelling_or_patch_labels(self):
        from stardew_guide.data.content_ownership import object_owners

        definitions = [
            (
                "Cornucopia.CookingRecipes",
                {
                    "opaque-id": {"Name": "Native", "Type": "Crafting"},
                    "foreign-edit": {"Price": 1},
                },
            ),
            (
                "Cornucopia.ArtisanMachines",
                {"shared": {"Name": "Native", "Type": "Crafting"}},
            ),
        ]
        objects = {
            key: {}
            for key in (
                "opaque-id",
                "foreign-edit",
                "FlashShifter.unproven",
                "shared",
                "123",
                "base",
                "holder",
            )
        }
        value = object_owners(
            objects,
            {"base": {}},
            {"shared": "MF"},
            definitions,
            [{"id": "(O)holder", "contentPack": "EMC"}],
        )
        self.assertEqual(
            value,
            {
                "opaque-id": "CR",
                "foreign-edit": "OTHER",
                "FlashShifter.unproven": "OTHER",
                "shared": "MF",
                "123": "OTHER",
                "base": "V",
                "holder": "EMC",
            },
        )
        other = [
            (
                "Cornucopia.MoreCrops",
                {"opaque-id": {"Name": "Native", "Type": "Crafting"}},
            )
        ]
        with self.assertRaisesRegex(ValueError, "Unresolved native object creator"):
            object_owners(objects, {}, {}, definitions + other)

    def test_current_complete_ordinary_object_owners_share_creation_evidence(self):
        from collections import Counter

        import stardew_guide.data.guide_context as guide_context
        from stardew_guide.data import cooking_inputs
        from stardew_guide.data.cooking_sources import load

        sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
        try:
            for profile, total in [("vanilla", 807), ("modded", 2442)]:
                source = load(WORK, profile)
                expected = cooking_inputs.object_owners(source)
                with patch.object(guide_context, "PROFILE", profile):
                    guide_context.object_packs.cache_clear()
                    actual = guide_context.object_packs()
                self.assertEqual(set(actual), set(source["assets"]["Data/Objects"]))
                self.assertEqual(actual, expected)
                self.assertEqual(len(actual), total)
                self.assertNotIn("OTHER", set(actual.values()))
                self.assertEqual(
                    Counter(actual.values())["CR"], 0 if profile == "vanilla" else 553
                )
                if profile == "modded":
                    self.assertEqual(actual["Cornucopia_EgglessEgg"], "AM")
                    self.assertEqual(actual["Cornucopia_Salt"], "AM")
                    self.assertEqual(
                        actual["FlashShifter.StardewValleyExpandedCP_Aegis_Elixir"],
                        "SVE",
                    )
                    self.assertEqual(actual["selph.ExtraMachineConfig.Holder"], "EMC")
        finally:
            guide_context.object_packs.cache_clear()

    def test_all_current_ids_and_display_labels_are_independent(self):
        # Explicit expected IDs, not a catalogue-derived oracle.
        ids = ["V", "MC", "MF", "AM", "CR", "SVE", "RSV", "ES", "SNS", "BF"]
        plants = [{"seed": "seed:" + owner, "pack": owner} for owner in ids]
        fish = [
            {
                "id": "fish:" + owner,
                "contentPack": owner,
                "pack": "arbitrary translated label",
            }
            for owner in ids
        ]
        animals = [
            {
                "id": "animal:" + owner,
                "contentPack": owner,
                "pack": "原版" if owner != "V" else "East Scarp",
            }
            for owner in ids
        ]
        before = copy.deepcopy((plants, fish, animals))
        self.assertIsNone(content_packs.validate_sources(plants, fish, animals))
        self.assertEqual((plants, fish, animals), before)
        self.assertIsNone(content_packs.validate_sources([], [], []))
        self.assertFalse(hasattr(content_packs, "ALIASES"))

    def test_missing_and_invalid_current_owner_is_not_recovered(self):
        bad = [
            None,
            "",
            " ",
            " V",
            "V ",
            "sve",
            "unknown",
            "原版",
            "East Scarp",
            "东斯卡普",
            "更多作物",
            1,
            True,
            [],
            {},
            ["V"],
        ]
        for index, (group, field) in enumerate(
            (("plants", "pack"), ("fish", "contentPack"), ("animals", "contentPack"))
        ):
            for invalid in [{}, *[{field: value} for value in bad], None, [], "V"]:
                with self.subTest(group=group, invalid=invalid):
                    rows = [[], [], []]
                    # A valid first row proves the diagnostic identifies the
                    # bad record, rather than only inspecting one group member.
                    rows[index] = [{field: "V"}, invalid]
                    with self.assertRaisesRegex(ValueError, rf"{group}\[1\]\.{field}"):
                        content_packs.validate_sources(*rows)
            if field == "contentPack":
                for display in ["原版", "SVE", "East Scarp", "更多花卉"]:
                    rows = [[], [], []]
                    rows[index] = [{"pack": display}]
                    with self.assertRaisesRegex(
                        ValueError, rf"{group}\[0\]\.contentPack"
                    ):
                        content_packs.validate_sources(*rows)

    def test_fish_and_animals_do_not_read_display_pack(self):
        class DisplayMustNotBeRead(dict):
            def get(self, key, *args):
                if key == "pack":
                    raise AssertionError("Display labels are not owner IDs")
                return super().get(key, *args)

            def __getitem__(self, key):
                if key == "pack":
                    raise AssertionError("Display labels are not owner IDs")
                return super().__getitem__(key)

        value = DisplayMustNotBeRead(contentPack="ES", pack="原版")
        self.assertIsNone(content_packs.validate_sources([], [value], [value]))

    def test_pure_import_and_validation_do_not_load_environment_or_read_data(self):
        script = r"""
import builtins
import os
from pathlib import Path
import sys
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])
original_import = builtins.__import__


def reject(*args, **kwargs):
    raise AssertionError("Owner validation must not read environment or data")


def guarded_import(name, *args, **kwargs):
    if (
        name.startswith("stardew_guide.data.")
        and name != "stardew_guide.data.content_packs"
    ):
        raise AssertionError("Pure ownership checks must not load source adapters")
    return original_import(name, *args, **kwargs)


with (
    patch("builtins.__import__", guarded_import),
    patch("builtins.open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch.object(os, "getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.data.content_packs import validate_sources

    assert (
        validate_sources(
            [{"pack": "MC"}], [{"contentPack": "RSV"}], [{"contentPack": "ES"}]
        )
        is None
    )
    try:
        validate_sources([], [{"pack": "原版"}], [])
    except ValueError:
        pass
    else:
        raise AssertionError("Missing stable owner must fail")
assert "stardew_guide.data.guide_context" not in sys.modules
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

    def test_catalogue_still_uses_declared_ids_names_and_manifest_versions(self):
        expected = [
            ("SVE", "星露谷扩展（SVE）", "FlashShifter.StardewValleyExpandedCP"),
            ("RSV", "山脊村（RSV）", "Rafseazz.RSVCP"),
            ("ES", "东斯卡普（ES）", "Lemurkat.EastScarp"),
            ("SNS", "剑与魔法（SNS）", "DN.SnS"),
            ("BF", "熊家族", "MadDog.HashtagBearFam"),
            ("MC", "更多作物", "Cornucopia.MoreCrops"),
            ("MF", "更多花卉", "Cornucopia.MoreFlowers"),
            ("AM", "工匠设备", "Cornucopia.ArtisanMachines"),
            ("CR", "料理配方", "Cornucopia.CookingRecipes"),
        ]
        captured = {
            "mods": [
                {"id": uid.swapcase(), "version": "fixture-" + owner}
                for owner, _, uid in reversed(expected)
            ]
        }
        before = copy.deepcopy(captured)
        adapter = types.ModuleType("stardew_guide.data.guide_context")
        adapter.manifest = lambda: captured
        with patch.dict(sys.modules, {"stardew_guide.data.guide_context": adapter}):
            self.assertEqual(
                content_packs.catalogue(),
                [
                    {"id": owner, "name": name, "version": "fixture-" + owner}
                    for owner, name, _ in expected
                ],
            )
        self.assertEqual(captured, before)


if __name__ == "__main__":
    unittest.main()
