"""Current semantic evidence IDs, manifests and bytes have strict input boundaries."""
from __future__ import annotations

import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / 'pipeline/src'))
sys.path.insert(0, str(WORK / 'tests/helpers'))
sys.path.insert(0, str(WORK / 'pipeline/src'))
from stardew_guide.data.semantic_evidence import read_semantic_bytes, read_semantic_text, semantic_source_ref

class EvidenceInputTests(unittest.TestCase):
    def setUp(self):
        (WORK / '.build').mkdir(exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(prefix='semantic-evidence-tests-', dir=WORK / '.build')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.package = self.root / 'data_sources/semantic-evidence'
        self.package.mkdir(parents=True)
        self.manifest = {'schemaVersion': 1, 'packageId': 'semantic-evidence',
                         'entries': [{'id': 'game.crop', 'path': 'game/Crop.cs'}]}

    def write_manifest(self, value=None):
        (self.package / 'manifest.json').write_text(json.dumps(self.manifest if value is None else value), 'utf8')

    def test_captured_bytes_and_text_remain_exact(self):
        self.write_manifest()
        path = self.package / 'game/Crop.cs'
        path.parent.mkdir()
        raw = b'\xef\xbb\xbf// captured\r\nclass Crop {}\r\n'
        path.write_bytes(raw)
        self.assertEqual(read_semantic_bytes(self.root, 'game.crop'), raw)
        self.assertEqual(read_semantic_text(self.root, 'game.crop'), '// captured\r\nclass Crop {}\r\n')
        self.assertEqual(semantic_source_ref(self.root, 'game.crop', 'method/branch'),
                         'data_sources/semantic-evidence/game/Crop.cs#method/branch')

    def test_unknown_and_path_style_ids_have_no_fallback(self):
        self.write_manifest()
        for evidence_id in ('game.unknown', '../Crop.cs', '/game/Crop.cs'):
            with self.subTest(evidence_id=evidence_id), self.assertRaisesRegex(ValueError, 'Unknown semantic evidence ID'):
                read_semantic_bytes(self.root, evidence_id)

    def test_known_id_missing_file_reports_id_and_path(self):
        self.write_manifest()
        with self.assertRaisesRegex(FileNotFoundError, r'game.crop: .*Crop.cs'):
            read_semantic_bytes(self.root, 'game.crop')

    def test_missing_manifest_does_not_use_legacy_locations(self):
        old = self.root / 'audit-2026-10-02/crops/Crop.cs'
        old.parent.mkdir(parents=True)
        old.write_text('class Crop {}', 'utf8')
        with self.assertRaisesRegex(FileNotFoundError, 'Missing semantic evidence manifest'):
            read_semantic_bytes(self.root, 'game.crop')

    def test_duplicate_id_is_rejected(self):
        duplicate = copy.deepcopy(self.manifest)
        duplicate['entries'].append({'id': 'game.crop', 'path': 'game/Other.cs'})
        self.write_manifest(duplicate)
        with self.assertRaisesRegex(ValueError, 'Duplicate semantic evidence ID'):
            read_semantic_bytes(self.root, 'game.crop')

    def test_schema_version_is_strict(self):
        for version in (True, '1', 2, None):
            with self.subTest(version=version):
                invalid = {**self.manifest, 'schemaVersion': version}
                self.write_manifest(invalid)
                with self.assertRaisesRegex(ValueError, 'schemaVersion'):
                    read_semantic_bytes(self.root, 'game.crop')

    def test_manifest_path_cannot_escape_or_use_windows_spelling(self):
        for relative in ('../Crop.cs', '/Crop.cs', 'C:/Crop.cs', 'game\\Crop.cs', 'game/./Crop.cs', 'game//Crop.cs'):
            with self.subTest(path=relative):
                invalid = {**self.manifest, 'entries': [{'id': 'game.crop', 'path': relative}]}
                self.write_manifest(invalid)
                with self.assertRaisesRegex(ValueError, 'Invalid semantic evidence path'):
                    read_semantic_bytes(self.root, 'game.crop')


if __name__ == '__main__':
    unittest.main()
