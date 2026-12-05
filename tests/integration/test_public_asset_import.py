"""Incremental public asset imports use native IDs and explicit corrections."""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.build import cleanup
from stardew_guide.data.public_assets import evidence_files, read_asset

WORK = Path(__file__).resolve().parents[2]

spec = importlib.util.spec_from_file_location(
    "public_asset_import", WORK / "tools/sources/import_public_assets.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PublicAssetImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(
            prefix="public-asset-import-tests-", dir=WORK / ".build"
        )
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.assets = self.root / "data_sources/assets"
        self.assets.mkdir(parents=True)
        (self.root / ".build").mkdir()
        self.input = self.root / ".build/capture.json"
        self.manifest = dict(
            schemaVersion=1,
            sourceId="public-data",
            gameVersion="1.6.15.24356",
            files={},
            assets={},
            conditions=[],
        )
        (self.assets / "manifest.json").write_text(json.dumps(self.manifest), "utf8")

    def load_manifest(self):
        return json.loads((self.assets / "manifest.json").read_text("utf8"))

    def capture(
        self,
        value,
        *,
        origin="game",
        asset="Data/Test",
        replace=(),
        source="StardewValley",
        version="1.6.15.24356",
    ):
        self.input.write_text(json.dumps(value), "utf8")
        return module.import_asset(
            self.root, self.input, asset, origin, source, version, replace_ids=replace
        )

    def stage_for_cli(self, value):
        script = self.root / "tools/cleanup_workspace.ps1"
        script.parent.mkdir()
        script.write_bytes((WORK / "tools/cleanup_workspace.ps1").read_bytes())
        batch = self.root / ".build/source-capture/reviewed-batch"
        batch.mkdir(parents=True)
        consumed = batch / "capture.json"
        consumed.write_text(json.dumps(value), "utf8")
        (batch / "pending.json").write_text('{"unreviewed": true}', "utf8")
        return consumed

    def run_cli(self, staged, origin="game", *, consume=False):
        args = [
            "--input",
            str(staged),
            "--asset-id",
            "Data/Test",
            "--origin",
            origin,
            "--source-id",
            "StardewValley",
            "--source-version",
            "1.6.15.24356",
        ]
        if consume:
            args.append("--consume-input")
        output = StringIO()
        with patch.object(module, "WORK", self.root), redirect_stdout(output):
            code = module.main(args)
        return code, json.loads(output.getvalue())

    @unittest.skipUnless(sys.platform == "win32", "Native cleanup requires Windows")
    def test_cli_consumes_only_the_explicit_input_after_its_last_origin(self):
        records = {"1": {"Price": 10}}
        staged = self.stage_for_cli(records)
        code, first = self.run_cli(staged)
        self.assertEqual(code, 0)
        self.assertNotIn("stagingCleanup", first)
        self.assertTrue(staged.is_file())

        code, last = self.run_cli(staged, "content", consume=True)

        self.assertEqual(code, 0, last)
        self.assertEqual(last["stagingCleanup"]["status"], "complete")
        self.assertFalse(staged.exists())
        self.assertEqual(
            (staged.parent / "pending.json").read_text("utf8"), '{"unreviewed": true}'
        )
        self.assertEqual(read_asset(self.assets, "Data/Test"), records)
        self.assertEqual(read_asset(self.assets, "Data/Test", content=True), records)
        self.assertEqual(first["path"], last["path"])
        evidence_files(self.assets)

    @unittest.skipUnless(sys.platform == "win32", "Native cleanup requires Windows")
    def test_failed_import_preserves_consumable_input_and_public_asset(self):
        accepted = {"1": {"Price": 10}}
        self.capture(accepted)
        candidate = {"1": {"Price": 12}}
        staged = self.stage_for_cli(candidate)

        with self.assertRaisesRegex(ValueError, "Conflicting native IDs"):
            self.run_cli(staged, consume=True)

        self.assertEqual(json.loads(staged.read_text("utf8")), candidate)
        self.assertEqual(read_asset(self.assets, "Data/Test"), accepted)

    @unittest.skipUnless(sys.platform == "win32", "Native cleanup requires Windows")
    def test_failed_public_readback_retains_input_and_reports_cleanup_failure(self):
        records = {"1": {"Price": 10}}
        staged = self.stage_for_cli(records)

        with patch.object(module, "read_asset", return_value={}):
            code, result = self.run_cli(staged, consume=True)

        self.assertEqual(code, 1)
        self.assertEqual(result["added"], 1)
        self.assertEqual(result["stagingCleanup"]["status"], "failed")
        self.assertTrue(staged.is_file())
        self.assertEqual(read_asset(self.assets, "Data/Test"), records)

    @unittest.skipUnless(sys.platform == "win32", "Native cleanup requires Windows")
    def test_same_length_capture_edit_after_plan_stops_before_apply(self):
        records = {"1": {"Price": 10}}
        staged = self.stage_for_cli(records)
        original = staged.read_bytes()
        edited = original.replace(b"10", b"11")
        self.assertEqual(len(edited), len(original))
        self.assertNotEqual(edited, original)
        native_cleanup = cleanup._run_cleanup

        def edit_after_plan(workspace, manifest, batch, mode, outcome):
            result = native_cleanup(workspace, manifest, batch, mode, outcome)
            if mode == "Plan":
                staged.write_bytes(edited)
            return result

        with patch.object(cleanup, "_run_cleanup", side_effect=edit_after_plan) as run:
            code, result = self.run_cli(staged, consume=True)

        self.assertEqual(code, 1)
        self.assertEqual([call.args[3] for call in run.call_args_list], ["Plan"])
        self.assertEqual(result["stagingCleanup"]["status"], "failed")
        self.assertIn("Staged capture changed", result["stagingCleanup"]["error"])
        self.assertEqual(staged.read_bytes(), edited)
        self.assertEqual(read_asset(self.assets, "Data/Test"), records)

    @unittest.skipUnless(sys.platform == "win32", "Native cleanup requires Windows")
    def test_cli_consume_rejects_input_outside_source_capture_before_writes(self):
        self.stage_for_cli({"1": 2})
        self.input.write_text('{"1": 10}', "utf8")
        before = self.load_manifest()

        with self.assertRaisesRegex(ValueError, "source-capture"):
            self.run_cli(self.input, consume=True)

        self.assertEqual(self.load_manifest(), before)
        self.assertTrue(self.input.is_file())

    def test_add_reuse_and_preserve_unmentioned_native_records(self):
        self.capture({"1": {"Price": 10}, "2": {"Price": 20}})
        result = self.capture({"1": {"Price": 10}, "3": {"Price": 30}})
        self.assertEqual(
            (result["added"], result["reused"], result["replaced"]), (1, 1, 0)
        )
        self.assertEqual(
            read_asset(self.assets, "Data/Test"),
            {"1": {"Price": 10}, "2": {"Price": 20}, "3": {"Price": 30}},
        )
        evidence_files(self.assets)

    def test_conflict_requires_precise_native_id_and_does_not_write(self):
        self.capture({"1": {"Price": 10}, "2": {"Price": 20}})
        before = {p: p.read_bytes() for p in self.assets.rglob("*") if p.is_file()}
        with self.assertRaisesRegex(ValueError, "Conflicting native IDs"):
            self.capture({"1": {"Price": 12}}, source="ReviewedAuthor", version="newer")
        self.assertTrue(all(p.read_bytes() == raw for p, raw in before.items()))
        result = self.capture({"1": {"Price": 12}}, replace=["1"])
        self.assertEqual(result["replaced"], 1)
        self.assertEqual(read_asset(self.assets, "Data/Test")["2"], {"Price": 20})

    def test_replacement_cannot_authorize_an_unmentioned_or_new_id(self):
        self.capture({"1": 10})
        for replacement in [["2"], ["1", "2"]]:
            with (
                self.subTest(replacement=replacement),
                self.assertRaisesRegex(ValueError, "existing incoming native ID"),
            ):
                self.capture({"1": 11}, replace=replacement)

    def test_lists_join_by_native_id_and_preserve_existing_order(self):
        self.capture([{"Id": "first", "Value": 1}, {"Id": "second", "Value": 2}])
        self.capture(
            [
                {"Id": "second", "Value": 3},
                {"Id": "first", "Value": 1},
                {"Id": "third", "Value": 4},
            ],
            replace=["second"],
        )
        self.assertEqual(
            read_asset(self.assets, "Data/Test"),
            [
                {"Id": "first", "Value": 1},
                {"Id": "second", "Value": 3},
                {"Id": "third", "Value": 4},
            ],
        )

    def test_list_without_native_ids_and_duplicate_ids_are_rejected(self):
        for rows in [[{"Value": 1}], [{"Id": "same"}, {"Id": "same"}], [1, 2], []]:
            with (
                self.subTest(rows=rows),
                self.assertRaisesRegex(ValueError, "native|Id"),
            ):
                self.capture(rows)

    def test_unknown_and_changed_asset_structure_fails(self):
        for value in [5, "text", None]:
            with (
                self.subTest(value=value),
                self.assertRaisesRegex(ValueError, "Only keyed native records"),
            ):
                self.capture(value)
        self.capture({"1": {"Value": 1}})
        with self.assertRaisesRegex(ValueError, "Id-bearing"):
            self.capture([{"Id": "1", "Value": 1}])

    def test_content_only_addition_does_not_invent_game_definition(self):
        self.capture(
            {"Mod.Native": {"Value": 1}},
            origin="content",
            source="Example.Mod",
            version="2.0",
        )
        self.assertEqual(set(self.load_manifest()["assets"]["Data/Test"]), {"content"})
        with self.assertRaisesRegex(ValueError, "Unknown public native asset"):
            read_asset(self.assets, "Data/Test")

    def test_declared_mod_version_applies_when_adding_an_asset(self):
        self.manifest["mods"] = [{"id": "Example.Mod", "version": "2.0"}]
        manifest_path = self.assets / "manifest.json"
        manifest_path.write_text(json.dumps(self.manifest), "utf8")
        before = manifest_path.read_bytes()

        with self.assertRaisesRegex(ValueError, "Source upgrade"):
            self.capture(
                {"1": 1}, origin="content", source="example.mod", version="3.0"
            )

        self.assertEqual(manifest_path.read_bytes(), before)
        self.assertFalse((self.assets / "content").exists())
        self.capture({"1": 1}, origin="content", source="Example.Mod", version="2.0")
        self.assertEqual(read_asset(self.assets, "Data/Test", content=True), {"1": 1})

    def test_file_provenance_guards_source_version_across_assets(self):
        source = "Example.NewSource"
        self.capture({"1": 1}, origin="content", source=source, version="2.0")
        manifest_path = self.assets / "manifest.json"
        before = manifest_path.read_bytes()

        with self.assertRaisesRegex(ValueError, "Source upgrade"):
            self.capture(
                {"1": 2},
                origin="content",
                asset="Data/Another",
                source=source,
                version="1.0",
            )

        self.assertEqual(manifest_path.read_bytes(), before)
        self.assertFalse((self.assets / "content/Data_Another.json").exists())
        self.capture(
            {"1": 2},
            origin="content",
            asset="Data/Another",
            source=source,
            version="2.0",
        )
        self.assertEqual(
            read_asset(self.assets, "Data/Another", content=True), {"1": 2}
        )

    def test_equal_game_and_content_share_one_physical_resource(self):
        self.capture({"1": 10})
        self.capture({"1": 10}, origin="content", source="Example.Mod", version="2.0")
        manifest = self.load_manifest()
        entry = manifest["assets"]["Data/Test"]
        self.assertEqual(entry["game"], entry["content"])
        self.assertEqual(len(manifest["files"]), 1)
        self.assertIn(
            dict(id="Example.Mod", version="2.0"),
            manifest["files"][entry["content"]]["sources"],
        )
        evidence_files(self.assets)

    def test_shared_content_can_change_without_modifying_native_game_facts(self):
        self.capture({"1": 10})
        self.capture({"1": 10}, origin="content")
        self.capture({"1": 15}, origin="content", replace=["1"])
        self.assertEqual(read_asset(self.assets, "Data/Test"), {"1": 10})
        self.assertEqual(read_asset(self.assets, "Data/Test", content=True), {"1": 15})
        evidence_files(self.assets)

    def test_shared_game_can_change_without_modifying_content_facts(self):
        self.capture({"1": 10})
        self.capture({"1": 10}, origin="content")
        self.capture({"1": 15}, replace=["1"])
        self.assertEqual(read_asset(self.assets, "Data/Test"), {"1": 15})
        self.assertEqual(read_asset(self.assets, "Data/Test", content=True), {"1": 10})
        evidence_files(self.assets)

    def test_explicit_staging_native_id_and_source_version_boundaries(self):
        self.input.write_text("{}", "utf8")
        outside = self.root / "outside.json"
        outside.write_text("{}", "utf8")
        with self.assertRaisesRegex(ValueError, "staged JSON below"):
            module.import_asset(
                self.root, outside, "Data/Test", "game", "StardewValley", "1.6.15.24356"
            )
        for asset in ["../outside", "/outside", "C:/outside", "Data\\Test"]:
            with (
                self.subTest(asset=asset),
                self.assertRaisesRegex(ValueError, "native asset ID"),
            ):
                self.capture({}, asset=asset)
        with self.assertRaisesRegex(ValueError, "Source upgrade"):
            self.capture({}, source="stardewvalley", version="different")
        with self.assertRaisesRegex(ValueError, "nonempty source ID/version"):
            self.capture({}, source=" StardewValley", version="different")

    def test_filename_collision_between_native_asset_keys_is_rejected(self):
        self.capture({"1": 1}, asset="A/B")
        with self.assertRaisesRegex(ValueError, "different asset ID"):
            self.capture({"2": 2}, asset="A_B")


if __name__ == "__main__":
    unittest.main()
