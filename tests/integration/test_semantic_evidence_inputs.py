"""Public C# evidence has strict identity, provenance and path boundaries."""

from __future__ import annotations

import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))
from stardew_guide.data.public_evidence import clear_evidence_cache  # noqa: E402
from stardew_guide.data.semantic_evidence import (  # noqa: E402
    read_semantic_bytes,
    read_semantic_text,
    semantic_source_ref,
)


class EvidenceInputTests(unittest.TestCase):
    def setUp(self):
        (WORK / ".build").mkdir(exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(
            prefix="public-semantic-tests-", dir=WORK / ".build"
        )
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(clear_evidence_cache)
        self.root = Path(self.temp.name)
        self.package = self.root / "data_sources"
        (self.package / "semantics/game").mkdir(parents=True)
        self.path = self.package / "semantics/game/Crop.cs"
        self.path.write_bytes(b"// native\r\nclass Crop {}\r\n")
        self.manifest = dict(
            schemaVersion=1,
            packageId="public-evidence",
            gameVersion="1.6.15.24356",
            collections={},
            records={
                "game.crop": dict(
                    path="semantics/game/Crop.cs",
                    format="csharp-source",
                    source=dict(
                        kind="game", id="StardewValley", version="1.6.15.24356"
                    ),
                    usage="runtime-verification",
                    consumers=["native-consumer.py"],
                    purpose="Native crop rules",
                )
            },
        )
        self.write_manifest()

    def write_manifest(self, value=None):
        (self.package / "evidence.json").write_text(
            json.dumps(self.manifest if value is None else value), "utf8"
        )
        clear_evidence_cache()

    def test_captured_bytes_and_text_remain_exact(self):
        raw = b"\xef\xbb\xbf// captured\r\nclass Crop {}\r\n"
        self.path.write_bytes(raw)
        self.assertEqual(read_semantic_bytes(self.root, "game.crop"), raw)
        self.assertEqual(
            read_semantic_text(self.root, "game.crop"),
            "// captured\r\nclass Crop {}\r\n",
        )
        self.assertEqual(
            semantic_source_ref(self.root, "game.crop", "method/branch"),
            "evidence:game.crop#method/branch",
        )

    def test_unknown_and_path_style_ids_have_no_fallback(self):
        for identity in ("game.unknown", "../Crop.cs", "/game/Crop.cs"):
            with (
                self.subTest(identity=identity),
                self.assertRaisesRegex(ValueError, "Unknown public evidence ID"),
            ):
                read_semantic_bytes(self.root, identity)

    def test_known_missing_file_fails_explicitly(self):
        self.manifest["records"]["game.crop"]["path"] = "semantics/game/Missing.cs"
        self.write_manifest()
        with self.assertRaisesRegex(ValueError, "Missing or outside public evidence"):
            read_semantic_bytes(self.root, "game.crop")

    def test_missing_index_does_not_discover_another_package(self):
        other = self.root / "another-source"
        other.mkdir()
        with self.assertRaises(FileNotFoundError):
            read_semantic_bytes(other, "game.crop")

    def test_duplicate_identity_is_rejected_during_json_decode(self):
        raw = json.dumps(self.manifest)
        record = json.dumps(self.manifest["records"]["game.crop"])
        raw = raw.replace('"records": {', '"records": {"game.crop":' + record + ",", 1)
        (self.package / "evidence.json").write_text(raw, "utf8")
        with self.assertRaisesRegex(ValueError, "Duplicate public evidence identity"):
            read_semantic_bytes(self.root, "game.crop")

    def test_schema_and_game_version_are_strict(self):
        for field, value in [
            ("schemaVersion", True),
            ("schemaVersion", "1"),
            ("schemaVersion", 2),
            ("gameVersion", "other"),
        ]:
            with self.subTest(field=field, value=value):
                self.write_manifest(dict(self.manifest, **{field: value}))
                with self.assertRaisesRegex(
                    ValueError, "Current public evidence index required"
                ):
                    read_semantic_bytes(self.root, "game.crop")

    def test_paths_cannot_escape_or_use_windows_spelling(self):
        for relative in (
            "../Crop.cs",
            "/Crop.cs",
            "C:/Crop.cs",
            "game\\Crop.cs",
            "game/./Crop.cs",
            "game//Crop.cs",
        ):
            with self.subTest(path=relative):
                invalid = copy.deepcopy(self.manifest)
                invalid["records"]["game.crop"]["path"] = relative
                self.write_manifest(invalid)
                with self.assertRaisesRegex(ValueError, "Invalid public evidence path"):
                    read_semantic_bytes(self.root, "game.crop")

    def test_declared_source_and_usage_are_required(self):
        for field, value in [
            ("source", {}),
            ("usage", "unknown"),
            ("consumers", "consumer.py"),
            ("purpose", ""),
        ]:
            with self.subTest(field=field):
                invalid = copy.deepcopy(self.manifest)
                invalid["records"]["game.crop"][field] = value
                self.write_manifest(invalid)
                with self.assertRaisesRegex(
                    ValueError, "Incomplete public evidence declaration"
                ):
                    read_semantic_bytes(self.root, "game.crop")


if __name__ == "__main__":
    unittest.main()
