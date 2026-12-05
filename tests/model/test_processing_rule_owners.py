"""Manifest-backed processing ownership, independent of names and ID prefixes."""

import json
import sys
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data import processing_rule_owners
from stardew_guide.data.cooking_sources import load

WORK = Path(__file__).resolve().parents[2]


def mod(creator, changes):
    return dict(modId=creator, data=dict(Changes=changes))


class ProcessingOwnerTests(unittest.TestCase):
    def test_added_rule_providers_keep_native_rules_and_all_patch_shapes(self):
        changes = [
            dict(
                Target="Data/Machines",
                TargetField=["(BC)12", "OutputRules"],
                Entries={"existing": dict(Id="Default"), "new": dict(Id="OpaqueAdded")},
            ),
            dict(
                Target="Data/Machines",
                Entries={
                    "(BC)opaque-machine": dict(OutputRules=[dict(Id="OpaqueNative")]),
                    "another-native": dict(
                        OutputRules={
                            "entry-key": dict(Id="ExplicitRule"),
                            "native-rule-id": {},
                        }
                    ),
                },
            ),
            dict(
                Target="Data/Buildings",
                TargetField=["Mill", "ItemConversions"],
                Entries={
                    "default": dict(Id="Default_Wheat"),
                    "added": dict(Id="NewConversion"),
                },
            ),
        ]
        sources = dict(
            profile="modded",
            vanilla={
                "Data/Machines": {"(BC)12": dict(OutputRules=[dict(Id="Default")])}
            },
            mods=[
                mod("Cornucopia.ArtisanMachines", changes),
                mod("Lemurkat.EastScarp", [changes[0]]),
                mod("unrelated.framework", [changes[0]]),
            ],
        )
        original = deepcopy(sources)
        self.assertEqual(
            processing_rule_owners.rule_owners(sources),
            {
                ("12", "OpaqueAdded"): {"AM", "ES"},
                ("opaque-machine", "OpaqueNative"): {"AM"},
                ("another-native", "ExplicitRule"): {"AM"},
                ("another-native", "native-rule-id"): {"AM"},
                ("Mill", "NewConversion"): {"AM"},
            },
        )
        self.assertEqual(sources, original)
        self.assertEqual(
            processing_rule_owners.rule_owners(dict(sources, profile="vanilla")), {}
        )

    def test_machine_creator_uses_only_declared_whole_definition_and_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "data_sources/assets"
            folder = package / "mods/source-with-no-semantic-name"
            folder.mkdir(parents=True)
            (folder / "manifest.json").write_text(
                json.dumps(dict(UniqueID="Cornucopia.ArtisanMachines")), "utf8"
            )
            changes = [
                dict(
                    Action="EditData",
                    Target="Data/BigCraftables",
                    Entries={
                        "opaque-native": dict(Name="Same Native Label", SpriteIndex=5),
                        "12": dict(Name="Changed existing record", SpriteIndex=0),
                        "Cornucopia_Unproved": dict(Price=50),
                    },
                )
            ]
            (folder / "content.json").write_text(
                json.dumps(dict(Changes=changes)), "utf8"
            )
            (package / "manifest.json").write_text(
                json.dumps(
                    dict(
                        files={
                            "mods/source-with-no-semantic-name/manifest.json": {},
                            "mods/source-with-no-semantic-name/content.json": {},
                        }
                    )
                ),
                "utf8",
            )
            # A real-looking but undeclared file cannot create a claim.
            (folder / "not-a-declared-source.json").write_text(
                json.dumps(
                    dict(
                        Changes=[
                            dict(
                                Action="EditData",
                                Target="Data/BigCraftables",
                                Entries={
                                    "Cornucopia_Unproved": dict(
                                        Name="Another label", SpriteIndex=1
                                    )
                                },
                            )
                        ]
                    )
                ),
                "utf8",
            )
            sources = dict(
                profile="modded",
                sourceRoot=root / "data_sources",
                assets={
                    "Data/BigCraftables": {
                        native: {}
                        for native in (
                            "12",
                            "opaque-native",
                            "Cornucopia_Unproved",
                            "Lemurkat.EastScarp_Generator",
                        )
                    }
                },
                vanilla={"Data/BigCraftables": {"12": {}}},
                mods=[
                    mod(
                        "Lemurkat.EastScarp",
                        [
                            dict(
                                Action="EditData",
                                Target="Data/BigCraftables",
                                Entries={
                                    "{{ModID}}_Generator": dict(
                                        Name="Same Native Label", SpriteIndex=2
                                    )
                                },
                            )
                        ],
                    )
                ],
            )
            original = deepcopy(sources)
            self.assertEqual(
                processing_rule_owners.machine_owners(sources),
                {
                    "12": "V",
                    "opaque-native": "AM",
                    "Cornucopia_Unproved": "OTHER",
                    "Lemurkat.EastScarp_Generator": "ES",
                },
            )
            self.assertEqual(sources, original)
            sources["mods"].append(
                mod(
                    "FlashShifter.StardewValleyExpandedCP",
                    [
                        dict(
                            Action="EditData",
                            Target="Data/BigCraftables",
                            Entries={
                                "opaque-native": dict(
                                    Name="Same Native Label", SpriteIndex=5
                                )
                            },
                        )
                    ],
                )
            )
            with self.assertRaisesRegex(
                ValueError,
                "Unresolved native BigCraftable creator claims: opaque-native",
            ):
                processing_rule_owners.machine_owners(sources)

    def test_actual_scoped_rules_and_complete_bigcraftable_creator_evidence(self):
        for profile in ("vanilla", "modded"):
            sources = load(WORK, profile)
            owners = processing_rule_owners.machine_owners(sources)
            self.assertEqual(set(owners), set(sources["assets"]["Data/BigCraftables"]))
            self.assertTrue(
                all(
                    owners[native] == "V"
                    for native in sources["vanilla"]["Data/BigCraftables"]
                )
            )
            for native in ("10", "12", "24", "163", "117"):
                self.assertEqual(owners[native], "V")
            providers = processing_rule_owners.rule_owners(sources)
            if profile == "vanilla":
                self.assertEqual(providers, {})
            else:
                self.assertEqual(owners["Cornucopia_Juicer"], "AM")
                self.assertEqual(owners["Cornucopia_DeluxeSmoker"], "AM")
                self.assertNotIn(("12", "Default_Juice"), providers)
                self.assertTrue(any("AM" in values for values in providers.values()))


if __name__ == "__main__":
    unittest.main()
