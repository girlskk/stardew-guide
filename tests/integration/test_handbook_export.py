"""Verify unchanged export bytes, explicit replacement and failure isolation.

The temporary workspace is beneath .build; no published handbook or user
export is changed. This integration check depends only on the output adapter
and Python's standard library.
"""

from __future__ import annotations

import importlib.util
import tempfile
import unittest
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "export_handbook", WORK / "tools/export_handbook.py"
)
EXPORT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(EXPORT)


class HandbookExportTests(unittest.TestCase):
    def setUp(self):
        temporary = WORK / ".build/tests/pc/export"
        temporary.mkdir(parents=True, exist_ok=True)
        self.directory = tempfile.TemporaryDirectory(
            prefix="export-check-", dir=temporary
        )
        self.root = Path(self.directory.name).resolve()
        assert self.root.is_relative_to(temporary.resolve())
        self.previous_root = EXPORT.ROOT
        EXPORT.ROOT = self.root
        self.source = self.root / "index.html"
        self.content = (
            b'<!doctype html>\r\n<meta charset="utf-8">\r\n' + "星露谷\n".encode("utf8")
        )
        self.source.write_bytes(self.content)
        self.target = self.root / ".build/pc/exports/星露谷数据手册.html"

    def tearDown(self):
        EXPORT.ROOT = self.previous_root
        self.directory.cleanup()

    def test_export_preserves_exact_bytes(self):
        EXPORT.export_handbook(self.source, self.target)
        self.assertEqual(self.target.read_bytes(), self.content)
        self.assertEqual(self.source.read_bytes(), self.content)
        self.assertEqual(list(self.target.parent.iterdir()), [self.target])

    def test_existing_export_requires_explicit_replacement(self):
        EXPORT.export_handbook(self.source, self.target)
        self.source.write_bytes(self.content + b"new version\r\n")
        with self.assertRaises(FileExistsError):
            EXPORT.export_handbook(self.source, self.target)
        self.assertEqual(self.target.read_bytes(), self.content)
        EXPORT.export_handbook(self.source, self.target, replace=True)
        self.assertEqual(self.target.read_bytes(), self.source.read_bytes())

    def test_invalid_output_paths_are_rejected(self):
        for target in [
            self.source,
            self.root / ".build/pc/current/vanilla/outputs/export.html",
            self.root / ".build/pc/exports/../escaped.html",
        ]:
            with self.subTest(target=target), self.assertRaises(ValueError):
                EXPORT.export_handbook(self.source, target)
        self.assertEqual(self.source.read_bytes(), self.content)
        self.assertFalse((self.root / ".build/pc/escaped.html").exists())

    def test_missing_source_keeps_entry_and_existing_export(self):
        EXPORT.export_handbook(self.source, self.target)
        with self.assertRaises(FileNotFoundError):
            EXPORT.export_handbook(
                self.root / "missing.html", self.target, replace=True
            )
        self.assertEqual(self.source.read_bytes(), self.content)
        self.assertEqual(self.target.read_bytes(), self.content)


if __name__ == "__main__":
    unittest.main()
