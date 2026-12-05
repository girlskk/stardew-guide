"""Public member sharing, isolated projections and explicit incremental imports."""

from __future__ import annotations

import copy
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.public_evidence import (
    clear_evidence_cache,
    evidence_files,
    read_evidence_json,
)

WORK = Path(__file__).resolve().parents[2]

spec = importlib.util.spec_from_file_location(
    "public_evidence_import", WORK / "tools/sources/import_public_evidence.py"
)
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)


class PublicEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(
            prefix="public-member-tests-", dir=WORK / ".build"
        )
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(clear_evidence_cache)
        self.root = Path(self.temp.name)
        self.data = self.root / "data_sources"
        (self.data / "semantics").mkdir(parents=True)
        self.member = "System.Void Game.Native::Run()"
        self.body = dict(
            signature=self.member,
            instructions=[dict(offset=0, opcode="ret", operand=None)],
        )
        self.store = dict(
            schemaVersion=1,
            gameVersion="1.6.15.24356",
            methods={self.member: self.body},
        )
        self.index = dict(
            schemaVersion=1,
            packageId="public-evidence",
            gameVersion="1.6.15.24356",
            collections={},
            records={},
        )
        for identity in ["rule.first", "rule.second"]:
            self.index["records"][identity] = dict(
                path="semantics/" + identity + ".json",
                format="native-member-projection",
                source=dict(kind="game", id="StardewValley", version="1.6.15.24356"),
                usage="runtime-verification",
                consumers=["native-model.py"],
                purpose="Native independent rule projection",
            )
            self.write(
                "semantics/" + identity + ".json",
                dict(
                    schemaVersion=1,
                    id=identity,
                    gameVersion="1.6.15.24356",
                    methodIds=[self.member],
                ),
            )
        self.write("evidence.json", self.index)
        self.write("semantics/native-methods.json", self.store)

    def write(self, relative, value):
        (self.data / relative).write_text(json.dumps(value), "utf8")
        clear_evidence_cache()

    def capture(self, identity, methods):
        return dict(
            schemaVersion=1, id=identity, gameVersion="1.6.15.24356", methods=methods
        )

    def install_native_cleanup(self):
        tool = self.root / "tools/cleanup_workspace.ps1"
        tool.parent.mkdir()
        tool.write_bytes((WORK / "tools/cleanup_workspace.ps1").read_bytes())

    def consume_capture(self, input_path):
        output = StringIO()
        with patch.object(importer, "WORK", self.root), redirect_stdout(output):
            status = importer.main(["--input", str(input_path), "--consume-input"])
        return status, json.loads(output.getvalue())

    def test_two_semantic_scopes_share_one_complete_native_member(self):
        first = read_evidence_json(self.root, "rule.first")
        second = read_evidence_json(self.root, "rule.second")
        self.assertEqual(first["methods"], second["methods"])
        self.assertEqual(first["methods"], [self.body])
        self.assertEqual(
            len(
                json.loads((self.data / "semantics/native-methods.json").read_text())[
                    "methods"
                ]
            ),
            1,
        )
        self.assertEqual(
            sum(
                path.name == "native-methods.json" for path in evidence_files(self.root)
            ),
            1,
        )

    def test_returned_projections_do_not_mutate_each_other_or_shared_il(self):
        first = read_evidence_json(self.root, "rule.first")
        first["methods"][0]["instructions"].append(
            dict(offset=1, opcode="nop", operand=None)
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["methods"], [self.body]
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.second")["methods"], [self.body]
        )

    def test_missing_and_duplicate_projection_members_fail(self):
        for signatures in [[self.member, self.member], ["System.Void Missing::Run()"]]:
            with self.subTest(signatures=signatures):
                self.write("semantics/rule.first.json", dict(methodIds=signatures))
                with self.assertRaisesRegex(
                    ValueError, "Missing or duplicate native member"
                ):
                    read_evidence_json(self.root, "rule.first")

    def test_native_store_version_must_match(self):
        self.write(
            "semantics/native-methods.json", dict(self.store, gameVersion="another")
        )
        with self.assertRaisesRegex(ValueError, "Current public native method store"):
            read_evidence_json(self.root, "rule.first")

    def test_new_capture_adds_members_and_preserves_existing_scope(self):
        another = dict(
            signature="System.Int32 Game.Native::Count()",
            instructions=[
                dict(offset=0, opcode="ldc.i4.1", operand=None),
                dict(offset=1, opcode="ret", operand=None),
            ],
        )
        importer.merge_document(self.root, self.capture("rule.first", [another]))
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["methods"], [self.body, another]
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.second")["methods"], [self.body]
        )

    def test_conflicting_il_does_not_use_capture_date_to_overwrite(self):
        change = copy.deepcopy(self.body)
        change["instructions"][0]["opcode"] = "nop"
        capture = self.capture("rule.first", [change])
        capture["capturedAt"] = "2999-01-01"
        before = (self.data / "semantics/native-methods.json").read_bytes()
        with self.assertRaisesRegex(
            ValueError, "Conflicting native member requires explicit replacement"
        ):
            importer.merge_document(self.root, capture)
        self.assertEqual(
            (self.data / "semantics/native-methods.json").read_bytes(), before
        )
        importer.merge_document(self.root, capture, replace_members=[self.member])
        self.assertEqual(
            read_evidence_json(self.root, "rule.second")["methods"], [change]
        )

    def test_import_cli_rejects_public_input_instead_of_treating_it_as_staging(self):
        input_path = self.data / "semantics/rule.first.json"
        before = input_path.read_bytes()
        result = subprocess.run(
            [
                sys.executable,
                "-B",
                "-X",
                "utf8",
                str(WORK / "tools/sources/import_public_evidence.py"),
                "--source-root",
                str(self.root),
                "--input",
                str(input_path),
            ],
            cwd=WORK,
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("explicit staged JSON file", result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        self.assertEqual(input_path.read_bytes(), before)

    def test_import_cli_accepts_explicit_same_root_staged_native_members(self):
        staging = self.root / ".build"
        staging.mkdir()
        input_path = staging / "native.json"
        another = dict(
            signature="System.Void Game.Native::NewRule()",
            instructions=[dict(offset=0, opcode="ret", operand=None)],
        )
        input_path.write_text(
            json.dumps(self.capture("rule.first", [another])), encoding="utf8"
        )
        result = subprocess.run(
            [
                sys.executable,
                "-B",
                "-X",
                "utf8",
                str(WORK / "tools/sources/import_public_evidence.py"),
                "--source-root",
                str(self.root),
                "--input",
                str(input_path),
            ],
            cwd=WORK,
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["id"], "rule.first")
        self.assertNotIn("stagingCleanup", json.loads(result.stdout))
        self.assertTrue(input_path.is_file())
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["methods"], [self.body, another]
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.second")["methods"], [self.body]
        )

    @unittest.skipUnless(sys.platform == "win32", "native Windows cleanup required")
    def test_consume_input_retires_only_verified_evidence_file(self):
        self.install_native_cleanup()
        staging = self.root / ".build/source-capture/reviewed"
        staging.mkdir(parents=True)
        input_path = staging / "native.json"
        pending = staging / "pending.json"
        pending.write_bytes(b"pending evidence")
        another = dict(
            signature="System.Void Game.Native::NewRule()",
            instructions=[dict(offset=0, opcode="ret", operand=None)],
        )
        input_path.write_text(
            json.dumps(self.capture("rule.first", [another])), encoding="utf8"
        )
        input_size = input_path.stat().st_size

        status, result = self.consume_capture(input_path)

        self.assertEqual(status, 0)
        self.assertEqual(result["stagingCleanup"]["status"], "complete")
        self.assertEqual(result["stagingCleanup"]["files"], 1)
        self.assertEqual(result["stagingCleanup"]["bytes"], input_size)
        self.assertEqual(list(staging.iterdir()), [pending])
        self.assertEqual(pending.read_bytes(), b"pending evidence")
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["methods"], [self.body, another]
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.second")["methods"], [self.body]
        )

    @unittest.skipUnless(sys.platform == "win32", "native Windows cleanup required")
    def test_consume_input_rejects_file_outside_capture_before_import(self):
        self.install_native_cleanup()
        staging = self.root / ".build"
        staging.mkdir()
        input_path = staging / "native.json"
        capture = self.capture("rule.first", [self.body])
        capture["capturedFrom"] = "reviewed evidence test"
        input_path.write_text(json.dumps(capture), encoding="utf8")
        before = (self.data / "evidence.json").read_bytes()
        errors = StringIO()
        with redirect_stderr(errors), self.assertRaises(SystemExit) as failure:
            self.consume_capture(input_path)

        self.assertEqual(failure.exception.code, 2)
        self.assertIn("source-capture", errors.getvalue())
        self.assertTrue(input_path.is_file())
        self.assertEqual((self.data / "evidence.json").read_bytes(), before)

    @unittest.skipUnless(sys.platform == "win32", "native Windows cleanup required")
    def test_consume_input_keeps_capture_when_import_is_rejected(self):
        self.install_native_cleanup()
        staging = self.root / ".build/source-capture"
        staging.mkdir(parents=True)
        input_path = staging / "native.json"
        capture = self.capture("rule.first", [self.body])
        capture["gameVersion"] = "other"
        input_path.write_text(json.dumps(capture), encoding="utf8")
        before = input_path.read_bytes()

        with (
            patch.object(importer, "retire_consumed_source_file") as cleanup,
            self.assertRaisesRegex(ValueError, "Declared same-version public evidence"),
        ):
            self.consume_capture(input_path)

        cleanup.assert_not_called()
        self.assertEqual(input_path.read_bytes(), before)

    @unittest.skipUnless(sys.platform == "win32", "native Windows cleanup required")
    def test_consume_input_reports_cleanup_failure_after_import(self):
        self.install_native_cleanup()
        staging = self.root / ".build/source-capture"
        staging.mkdir(parents=True)
        input_path = staging / "native.json"
        capture = self.capture("rule.first", [self.body])
        capture["capturedFrom"] = "reviewed evidence test"
        input_path.write_text(json.dumps(capture), encoding="utf8")

        def cleanup_failed(workspace, staged, original_bytes, *, verify_published):
            verify_published()
            return {"status": "failed", "phase": "apply"}

        with patch.object(
            importer, "retire_consumed_source_file", side_effect=cleanup_failed
        ):
            status, result = self.consume_capture(input_path)

        self.assertEqual(status, 1)
        self.assertEqual(result["id"], "rule.first")
        self.assertEqual(result["stagingCleanup"]["status"], "failed")
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["capturedFrom"],
            "reviewed evidence test",
        )
        self.assertTrue(input_path.is_file())

    def test_wrong_version_capture_is_rejected(self):
        capture = self.capture("rule.first", [self.body])
        capture["gameVersion"] = "other"
        with self.assertRaisesRegex(
            ValueError, "Declared same-version public evidence"
        ):
            importer.merge_document(self.root, capture)

    def test_nested_assembly_projections_share_native_store(self):
        self.write(
            "semantics/rule.first.json",
            dict(assemblies=[dict(id="game", methodIds=[self.member])]),
        )
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["assemblies"][0]["methods"],
            [self.body],
        )

    def test_incremental_assembly_capture_preserves_existing_members(self):
        self.write(
            "semantics/rule.first.json",
            dict(
                assemblies=[
                    dict(
                        id="game",
                        assemblyVersion="1.6.15.24356",
                        methodIds=[self.member],
                    )
                ]
            ),
        )
        another = dict(
            signature="System.Void Game.Native::NewRule()",
            instructions=[dict(offset=0, opcode="ret", operand=None)],
        )
        capture = dict(
            schemaVersion=1,
            id="shared-native-capture",
            assemblies=[
                dict(id="game", assemblyVersion="1.6.15.24356", methods=[another])
            ],
        )
        importer.merge_document(self.root, capture, evidence_id="rule.first")
        self.assertEqual(
            read_evidence_json(self.root, "rule.first")["assemblies"][0]["methods"],
            [self.body, another],
        )


if __name__ == "__main__":
    unittest.main()
