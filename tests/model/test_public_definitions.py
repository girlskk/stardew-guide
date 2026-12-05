"""Native definition projections keep identities, order and independent values."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.public_definitions import apply_change, project_definitions

WORK = Path(__file__).resolve().parents[2]


class PublicDefinitionContracts(unittest.TestCase):
    def setUp(self):
        self.game = {
            "items": [
                {"id": "(W)1", "damage": 10, "tags": ["native"]},
                {"id": "(W)2", "damage": 20, "tags": []},
            ],
            "rules": {"crafting": ["native-rule"]},
        }
        self.records = dict(
            kind="records",
            remove=["(W)2"],
            add={"(W)Mod.New": {"id": "(W)Mod.New", "damage": 30, "tags": []}},
            change={
                "(W)1": dict(
                    kind="fields",
                    remove=[],
                    add={},
                    change={"damage": dict(kind="value", value=15)},
                )
            },
            order=["(W)Mod.New", "(W)1"],
        )
        self.document = dict(
            schemaVersion=2,
            packageId="public-data",
            game=self.game,
            contentChanges=dict(
                kind="fields", remove=[], add={}, change={"items": self.records}
            ),
        )

    def test_native_record_changes_and_order_are_explicit(self):
        result = project_definitions(self.document, content=True)
        self.assertEqual([row["id"] for row in result["items"]], ["(W)Mod.New", "(W)1"])
        self.assertEqual([row["damage"] for row in result["items"]], [30, 15])
        self.assertEqual(result["rules"], self.game["rules"])

    def test_unknown_deletion_is_rejected(self):
        invalid = dict(self.records, remove=["(W)Missing"])
        with self.assertRaisesRegex(ValueError, "Unknown removed public record"):
            apply_change(self.game["items"], invalid)
        with self.assertRaisesRegex(ValueError, "Unknown removed public field"):
            apply_change(
                self.game, dict(kind="fields", remove=["missing"], add={}, change={})
            )

    def test_duplicate_native_records_and_order_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "Duplicate public native record ID"):
            apply_change([self.game["items"][0], self.game["items"][0]], self.records)
        with self.assertRaisesRegex(ValueError, "Duplicate public native record order"):
            apply_change(self.game["items"], dict(self.records, order=["(W)1", "(W)1"]))

    def test_changes_cannot_replace_native_identity_or_record_structure(self):
        for value in [{"id": "(W)Other", "damage": 15}, {"damage": 15}, [], 15]:
            with self.subTest(value=value):
                invalid = dict(
                    self.records, change={"(W)1": dict(kind="value", value=value)}
                )
                with self.assertRaisesRegex(
                    ValueError, "cannot replace native identity"
                ):
                    apply_change(self.game["items"], invalid)
        for value in [{"id": "(W)Wrong"}, [], 15]:
            with self.subTest(added=value):
                invalid = dict(self.records, add={"(W)Mod.New": value})
                with self.assertRaisesRegex(ValueError, "Invalid added public record"):
                    apply_change(self.game["items"], invalid)

    def test_game_and_content_projections_do_not_mutate_source_or_each_other(self):
        before = deepcopy(self.document)
        content = project_definitions(self.document, content=True)
        native = project_definitions(self.document, content=False)
        content["items"][1]["tags"].append("changed")
        native["rules"]["crafting"].append("changed")
        self.assertEqual(self.document, before)
        self.assertEqual(project_definitions(self.document, content=False), self.game)

    def test_native_identity_and_explicit_selection_contract_is_strict(self):
        for identity in ["", None, 1]:
            with (
                self.subTest(identity=identity),
                self.assertRaisesRegex(ValueError, "require native IDs"),
            ):
                apply_change([dict(id=identity)], self.records)
        for content, version in [("modded", 2), (True, 2.0)]:
            with (
                self.subTest(content=content, version=version),
                self.assertRaisesRegex(
                    ValueError, "Current public native definition contract"
                ),
            ):
                project_definitions(
                    dict(self.document, schemaVersion=version), content=content
                )


if __name__ == "__main__":
    unittest.main()
