"""Exercise declared inputs and publication failures without running a build.

Fixtures live only in .build/architecture-repair/boundary-tests. These
checks do not claim scene generation, determinism, or browser acceptance.
"""
from contextlib import redirect_stdout
import importlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT
sys.path.insert(0, str(WORK / 'pipeline/src'))
from stardew_guide.build import delivery, inputs
from test_cleanup_execution import CleanupExecutionContracts


class BuildBoundaries(unittest.TestCase):
    def setUp(self):
        allowed = (WORK / '.build' / 'architecture-repair').resolve()
        fixture_root = (allowed / 'boundary-tests').resolve()
        if not allowed.is_relative_to(WORK.resolve()) or not fixture_root.is_relative_to(allowed) or fixture_root == allowed:
            raise RuntimeError('Fixture target escaped its declared root')
        fixture_root.mkdir(parents=True, exist_ok=True)
        if any(path.is_symlink() or path.is_junction() for path in (fixture_root, *fixture_root.parents)):
            raise RuntimeError('Fixture ancestor is a filesystem link')
        self.temporary = tempfile.TemporaryDirectory(prefix='case-', dir=fixture_root)
        self.base = Path(self.temporary.name).resolve()
        if not self.base.is_relative_to(fixture_root) or self.base == fixture_root:
            raise RuntimeError('Temporary fixture escaped its declared root')
        self.addCleanup(self.temporary.cleanup)
        self.code, self.data, self.evidence = (self.base / name for name in ('code', 'data', 'evidence'))
        for relative in inputs.EXECUTION_INPUTS + inputs.ENTRY_INPUTS:
            self.write(self.code / relative, ('declared ' + relative).encode())
        self.write(self.data / 'manifest.json', b'{"files":{}}')
        for name in ('2026-10-02-device-acquisition', '2026-10-03-woody-acquisition'):
            package = self.evidence / 'data_sources' / name
            self.write(package / 'manifest.json', b'{"files":{"source.json":{}}}')
            self.write(package / 'source.json', b'{}')
        semantic = self.evidence / 'data_sources/semantic-evidence'
        self.write(semantic / 'manifest.json', b'{"entries":[{"id":"game-example","path":"game/example.cs"}]}')
        self.write(semantic / 'game/example.cs', b'// evidence')
        cooking = self.evidence / 'data_sources/cooking-2026-10-18'
        self.write(cooking / 'manifest.json', json.dumps({'schemaVersion': 1,
            'packageId': cooking.name, 'entries': [{'id': 'Data/Objects', 'profile': 'vanilla',
            'path': 'vanilla/objects.json', 'consumer': 'cooking source fixture'}]}).encode())
        self.write(cooking / 'vanilla/objects.json', b'{}')
        combat = self.evidence / 'data_sources/combat-2026-10-25'
        self.write(combat / 'manifest.json', json.dumps({'schemaVersion': 1,
            'packageId': combat.name, 'groups': {group: group + '-manifest.json'
                for group in ('equipment', 'rules')}}).encode())
        for group in ('equipment', 'rules'):
            self.write(combat / (group + '-manifest.json'), json.dumps({'schemaVersion': 1,
                'packageId': combat.name, 'evidenceGroup': group,
                'entries': [{'id': group + ':fixture', 'path': group + '.json', 'consumer': 'explicit fixture'}],
                **({'contentOwnershipSource': dict(id='native-content-ownership:2026-10-02:itemPacks',
                    packageId='2026-10-02', path='manifest.json', selector='itemPacks',
                    consumer='combat_equipment.build: current native content ownership')}
                    if group == 'equipment' else {})}).encode())
            self.write(combat / (group + '.json'), b'{}')
        self.write(self.evidence / 'data_sources/2026-10-02/manifest.json', b'{"itemPacks":{}}')
        # Build validation reads the explicitly declared supplemental packages before
        # reporting missing generic inputs. Their semantic producers have their
        # own evidence checks; this fixture exercises the declared file boundary.
        packages = {
            'entity-detail-content-2026-11-07': {
                'gameVersion': '1.6.15.24356',
                'entries': [dict(id='detail.content.' + identity, path=identity + suffix,
                                consumer='explicit finite detail boundary fixture')
                    for identity, suffix in (('map-connections', '.json'), ('vanilla-quests', '.json'),
                        ('vanilla-quests.zh-CN', '.json'), ('native-location-access', '.cs'),
                        ('sns-pocket-dimension', '.cs'), ('vanilla-special-orders', '.json'),
                        ('vanilla-special-order-strings', '.json'), ('vanilla-special-order-strings.zh-CN', '.json'),
                        ('vanilla-item-exchange-dialogue', '.json'), ('vanilla-event-item-context', '.json'))],
            },
            'equipment-acquisition-2026-11-01': {
                'source': {'version': '1.6.15.24356'},
                'entries': [dict(id=identity, path=identity.replace('/', '_') + '.json',
                                consumer='pipeline/src/stardew_guide/data/device_acquisition.py')
                    for identity in ('equipment.acquisition.semantic', 'Data/LostItemsShop',
                                     'Data/Events/Town', 'Data/Events/Farm', 'Strings/Locations')],
            },
            'combat-player-information-2026-10-28': {
                'sourceVersions': dict(game='1.6.15.24356', SNS='2.3.9.0', SVE='1.15.11', RSV='2.5.17'),
                'entries': [dict(id='combat.player.' + identity, path=filename, consumer='explicit boundary fixture')
                    for identity, filename in (('skill-experience', 'skills.cs'), ('native-entry', 'entry.cs'),
                                              ('maps', 'maps.json'), ('patches', 'patches.json'))],
            },
            'combat-trinket-appearance-2026-10-30': {
                'gameVersion': '1.6.15.24356',
                'texture': dict(asset='TileSheets/companions', width=256, height=256),
                'prismatic': dict(colors=[[255, 0, 0, 255], [255, 120, 0, 255], [255, 217, 0, 255],
                                         [0, 255, 0, 255], [0, 255, 255, 255], [238, 130, 238, 255]],
                                 stepMilliseconds=1500),
                'entries': [dict(id='combat.trinket-appearance.' + identity, path=filename,
                                consumer='stardew_guide.data.combat_rules.trinket_reforge_appearance')
                    for identity, filename in (('frog-draw', 'HungryFrogCompanion.Draw.cs'),
                                              ('prismatic', 'Utility.Prismatic.cs'),
                                              ('texture', 'TileSheets_companions.png'))],
            },
            'pig-planning-2026-10-28': {
                'gameVersion': '1.6.15.24356',
                'entries': [dict(id=identity, path=filename, sourceVersion='1.6.15.24356',
                                consumers=['explicit boundary fixture'])
                    for identity, filename in (('pig-planning.vanilla.weather-assets', 'weather.json'),
                                              ('pig-planning.native.methods', 'methods.json'))],
            },
        }
        for identity, manifest in packages.items():
            package = self.evidence / 'data_sources' / identity
            self.write(package / 'manifest.json', json.dumps(dict(schemaVersion=1, packageId=identity, **manifest)).encode())
            for entry in manifest['entries']:
                self.write(package / entry['path'], b'fixture evidence')
        self.write(self.evidence / 'data_sources/navigation-icons-v3.json', b'{"schemaVersion":1}')
        self.write(self.evidence / '.build/dependencies/pylibs/json5/__init__.py', b'# dependency')

    @staticmethod
    def write(path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value)

    def validate(self):
        return inputs.validate_inputs(self.code, self.data, self.evidence)

    def test_complete_inputs_and_missing_code(self):
        required = self.validate()
        self.assertIn(str(self.code / inputs.EXECUTION_INPUTS[0]), required)
        missing = self.code / 'pipeline/src/stardew_guide/build/stages/report.py'
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))
        self.assertFalse((self.base / 'execution').exists())

    def test_missing_supplementary_evidence(self):
        for folder in ('2026-10-02-device-acquisition', '2026-10-03-woody-acquisition'):
            missing = self.evidence / 'data_sources' / folder / 'source.json'
            missing.unlink()
            with self.subTest(folder=folder), self.assertRaises(FileNotFoundError) as caught:
                self.validate()
            self.assertIn(str(missing), str(caught.exception))
            self.write(missing, b'{}')

    def test_missing_semantic_evidence(self):
        missing = self.evidence / 'data_sources/semantic-evidence/game/example.cs'
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))

    def test_current_finite_detail_evidence_is_explicit_and_required(self):
        missing = self.evidence / 'data_sources/entity-detail-content-2026-11-07/native-location-access.cs'
        self.assertIn(str(missing), self.validate())
        missing.unlink()
        with self.assertRaisesRegex(ValueError, 'Missing, duplicate or outside finite detail source'):
            self.validate()

    def test_navigation_icon_evidence_is_required(self):
        missing = self.evidence / 'data_sources/navigation-icons-v3.json'
        self.assertIn(str(missing), self.validate())
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))

    def test_combat_inputs_are_explicit_and_cannot_escape_package(self):
        folder = self.evidence / 'data_sources/combat-2026-10-25'
        manifest = json.loads((folder / 'rules-manifest.json').read_text('utf8'))
        missing = folder / 'rules.json'
        missing.unlink()
        with self.assertRaisesRegex(ValueError, 'Missing or outside combat evidence'):
            self.validate()
        self.write(missing, b'{}')
        manifest['entries'][0]['path'] = '../outside.json'
        self.write(folder / 'rules-manifest.json', json.dumps(manifest).encode())
        with self.assertRaisesRegex(ValueError, 'Missing or outside combat evidence'):
            self.validate()

    def test_cooking_inputs_are_complete_and_scoped(self):
        folder = self.evidence / 'data_sources/cooking-2026-10-18'
        missing = folder / 'vanilla/objects.json'
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))
        self.write(missing, b'{}')
        manifest = json.loads((folder / 'manifest.json').read_text('utf8'))
        for bad in ('../outside.json', str(self.base / 'outside.json')):
            changed = json.loads(json.dumps(manifest))
            changed['entries'][0]['path'] = bad
            self.write(folder / 'manifest.json', json.dumps(changed).encode())
            with self.assertRaisesRegex(ValueError, 'Invalid cooking evidence'):
                self.validate()
        manifest['entries'].append(dict(manifest['entries'][0]))
        self.write(folder / 'manifest.json', json.dumps(manifest).encode())
        with self.assertRaisesRegex(ValueError, 'Duplicate cooking evidence'):
            self.validate()

    def test_missing_node_dependency_is_failure(self):
        with patch.object(inputs.shutil, 'which', return_value=None), self.assertRaisesRegex(RuntimeError, 'Node.js'):
            self.validate()

    def test_invalid_manifest_relative_paths(self):
        for relative in ('../outside.cs', str(self.base / 'absolute.cs')):
            with self.subTest(relative=relative):
                self.write(self.evidence / 'data_sources/semantic-evidence/manifest.json',
                           json.dumps({'entries': [{'path': relative}]}).encode())
                with self.assertRaisesRegex(ValueError, 'Invalid semantic evidence path'):
                    self.validate()

    def test_execution_copies_only_declared_production(self):
        for relative in ('unused.py', 'check-never.py', 'tests/private.cjs', '.build/old.html'):
            self.write(self.code / relative, b'not declared')
        execution = inputs.prepare_execution(self.base / 'execution', 'vanilla', self.code)
        copied = {path.relative_to(execution).as_posix() for path in execution.rglob('*') if path.is_file()}
        self.assertEqual(copied, set(inputs.EXECUTION_INPUTS))
        for relative in inputs.EXECUTION_INPUTS:
            self.assertEqual((execution / relative).read_bytes(), (self.code / relative).read_bytes())
        self.assertEqual(list((execution.parent / 'outputs').iterdir()), [])

    def test_html_templates_have_one_declared_source(self):
        prefix = Path('pipeline/src/stardew_guide/render/templates')
        declared = {relative for relative in inputs.EXECUTION_INPUTS if relative.endswith('.html')}
        actual = {path.relative_to(WORK).as_posix() for path in (WORK / prefix).rglob('*.html')}
        self.assertTrue(declared, 'Current rendering requires explicit template inputs')
        self.assertEqual(declared, actual, 'Every template is a real declared execution input')
        self.assertTrue(all(Path(relative).is_relative_to(prefix) for relative in declared))
        self.assertEqual({path.name for path in WORK.glob('*.html')}, {'index.html'}, 'Only the formal handbook belongs at the repository root')

    def test_stale_execution_is_rejected_without_reusing_content(self):
        stale = self.base / 'execution/vanilla/work/results.json'
        self.write(stale, b'old result')
        with self.assertRaisesRegex(FileExistsError, 'must be empty'):
            inputs.prepare_execution(self.base / 'execution', 'vanilla', self.code)
        self.assertEqual(stale.read_bytes(), b'old result')
        self.assertFalse((stale.parent / 'pipeline/src/stardew_guide/build/stages/report.py').exists())

    def test_invalid_execution_name(self):
        for name in ('../escape', 'vanilla/child', ''):
            with self.subTest(name=name), self.assertRaises(ValueError):
                inputs.prepare_execution(self.base / 'execution', name, self.code)

    def publication_fixture(self):
        destination = self.base / 'publication'
        outputs = {'index.html': b'new index',
                   'outputs/reports/vanilla/report.html': b'new report',
                   'outputs/checks/current/verified-build.json': b'new metadata'}
        for relative in outputs:
            self.write(destination / relative, ('old ' + relative).encode())
        return destination, outputs, sorted(key for key in outputs if key != 'index.html') + ['index.html']

    def assert_no_staging_files(self, destination):
        self.assertFalse(list(destination.rglob('*.new')))

    def test_publication_stages_all_outputs_and_updates_index_last(self):
        destination, outputs, ordered = self.publication_fixture()
        calls = []

        def replace(source, target):
            if not calls:
                staged = list(destination.rglob('*.new'))
                self.assertEqual(len(staged), len(outputs), 'All bytes are staged before the first update')
                self.assertEqual({path.read_bytes() for path in staged}, set(outputs.values()))
            relative = target.relative_to(destination).as_posix()
            if relative != 'index.html':
                self.assertEqual((destination / 'index.html').read_bytes(), b'old index.html')
            calls.append(relative)
            source.replace(target)

        updated = delivery.publish_outputs(destination, outputs, replace=replace)
        self.assertEqual(calls, ordered)
        self.assertEqual(updated, ordered)
        for relative, value in outputs.items():
            self.assertEqual((destination / relative).read_bytes(), value)
        self.assert_no_staging_files(destination)

    def assert_publication_failure(self, failed_relative):
        destination, outputs, ordered = self.publication_fixture()
        updated = []

        def replace(source, target):
            relative = target.relative_to(destination).as_posix()
            if relative == failed_relative:
                raise PermissionError('Injected write rejection at ' + relative)
            source.replace(target)
            updated.append(relative)

        with self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs, replace=replace)
        error = caught.exception
        failed_index = ordered.index(failed_relative)
        self.assertEqual(error.updated, ordered[:failed_index])
        self.assertEqual(error.updated, updated)
        self.assertEqual(error.pending, ordered[failed_index:])
        self.assertIsInstance(error.__cause__, PermissionError)
        self.assertEqual((destination / 'index.html').read_bytes(), b'old index.html')
        for relative in ordered:
            expected = outputs[relative] if relative in updated else ('old ' + relative).encode()
            self.assertEqual((destination / relative).read_bytes(), expected)
        self.assert_no_staging_files(destination)

    def test_metadata_write_failure_reports_no_updated_outputs(self):
        self.assert_publication_failure('outputs/checks/current/verified-build.json')

    def test_report_write_failure_reports_partial_commit_and_unchanged_index(self):
        self.assert_publication_failure('outputs/reports/vanilla/report.html')

    def test_index_write_failure_reports_prior_outputs_and_unchanged_index(self):
        self.assert_publication_failure('index.html')

    def test_staging_write_failure_updates_nothing(self):
        destination, outputs, ordered = self.publication_fixture()
        original_fdopen = os.fdopen
        opened = 0

        class FailingWriter:
            def __init__(self, handle):
                self.handle = handle
            def __enter__(self):
                return self
            def __exit__(self, *_):
                self.handle.close()
            def write(self, _):
                raise OSError('Injected staging write failure')

        def fdopen(descriptor, mode):
            nonlocal opened
            opened += 1
            handle = original_fdopen(descriptor, mode)
            return FailingWriter(handle) if opened == 2 else handle

        with patch.object(delivery.os, 'fdopen', side_effect=fdopen), self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual(caught.exception.pending, ordered)
        for relative in ordered:
            self.assertEqual((destination / relative).read_bytes(), ('old ' + relative).encode())
        self.assert_no_staging_files(destination)

    def test_staging_silent_byte_corruption_updates_nothing(self):
        destination, outputs, ordered = self.publication_fixture()
        original_fdopen = os.fdopen

        class CorruptWriter:
            def __init__(self, handle):
                self.handle = handle
            def __enter__(self):
                return self
            def __exit__(self, *_):
                self.handle.close()
            def write(self, value):
                # A successful length return is insufficient evidence of bytes.
                return self.handle.write(bytes(len(value)))
            def flush(self):
                return self.handle.flush()
            def fileno(self):
                return self.handle.fileno()

        def fdopen(descriptor, mode):
            return CorruptWriter(original_fdopen(descriptor, mode))

        with patch.object(delivery.os, 'fdopen', side_effect=fdopen), self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual(caught.exception.pending, ordered)
        for relative in ordered:
            self.assertEqual((destination / relative).read_bytes(), ('old ' + relative).encode())
        self.assert_no_staging_files(destination)

    def test_replace_silent_byte_corruption_reports_updated_and_preserves_index(self):
        destination, outputs, ordered = self.publication_fixture()
        first = ordered[0]

        def replace(source, target):
            source.replace(target)
            # Simulate a filesystem operation reporting success with bad bytes.
            target.write_bytes(bytes(len(outputs[first])))

        with self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs, replace=replace)
        self.assertEqual(caught.exception.updated, [first], 'The replaced file has already changed even when readback fails')
        self.assertEqual(caught.exception.pending, ordered[1:])
        self.assertEqual((destination / first).read_bytes(), bytes(len(outputs[first])))
        for relative in ordered[1:]:
            self.assertEqual((destination / relative).read_bytes(), ('old ' + relative).encode())
        self.assertEqual((destination / 'index.html').read_bytes(), b'old index.html')
        self.assert_no_staging_files(destination)

    def test_invalid_publication_paths_are_rejected_before_writes(self):
        destination, outputs, _ = self.publication_fixture()
        invalid = ['../escape.html', str(self.base / 'absolute.html'), '', '.']
        if os.name == 'nt':
            invalid.extend(['D:relative.html', 'C:relative.html'])
        for relative in invalid:
            with self.subTest(relative=relative), self.assertRaises(ValueError):
                delivery.publish_outputs(destination, {**outputs, relative: b'invalid'})
        self.assertEqual((destination / 'index.html').read_bytes(), b'old index.html')
        self.assert_no_staging_files(destination)

    def test_non_bytes_and_missing_index_are_rejected(self):
        for outputs in ({'index.html': 'text'}, {'outputs/report.html': b'no index'}):
            with self.subTest(outputs=outputs), self.assertRaises(ValueError):
                delivery.publish_outputs(self.base / 'invalid-output', outputs)
        self.assertFalse((self.base / 'invalid-output').exists())

    def test_runner_failure_identifies_scene_stage_and_failure_output(self):
        builder = importlib.import_module('stardew_guide.build.unified')
        calls = []

        def runner(command, **options):
            calls.append((command, options))
            return SimpleNamespace(returncode=9, stdout='out', stderr='stage details')

        execution = self.base / 'execution/vanilla/work'
        environment = {'EXPLICIT_INPUT': 'fixture'}
        with redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError) as caught:
            builder.run_stage(execution, 'vanilla', 'stardew_guide.build.stages.report', environment, runner=runner)
        self.assertIn('Scenario vanilla failed at stardew_guide.build.stages.report', str(caught.exception))
        self.assertIn('stage details', str(caught.exception))
        self.assertEqual(caught.exception.stage_result['profile'], 'vanilla')
        self.assertEqual(caught.exception.stage_result['stage'], 'stardew_guide.build.stages.report')
        self.assertEqual(caught.exception.stage_result['exitCode'], 9)
        self.assertEqual(calls[0][0][-1], 'stardew_guide.build.stages.report')
        self.assertEqual(calls[0][1]['cwd'], execution)
        self.assertEqual(calls[0][1]['env'], environment)


if __name__ == '__main__':
    unittest.main(verbosity=2)
