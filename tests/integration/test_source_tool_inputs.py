"""Exercise collection command contracts without loading CLR or collecting assets."""
from __future__ import annotations

import argparse
import builtins
import contextlib
from contextlib import contextmanager
from copy import deepcopy
import importlib.util
import io
import json
import subprocess
import sys
from types import SimpleNamespace
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT
SOURCES = WORK / 'tools/sources'


class SourceToolInputs(unittest.TestCase):
    @contextmanager
    def runtime_adapter(self):
        original_import, original_read = builtins.__import__, Path.read_text
        def guarded_import(name, *args, **kwargs):
            if name in {'stardew_guide.build.stages.compute', 'stardew_guide.data.machine_data', 'stardew_guide.data.guide_context'}:
                raise AssertionError('Runtime comparison must consume the explicit pure rule API')
            return original_import(name, *args, **kwargs)
        def guarded_read(path, *args, **kwargs):
            if path.name == 'compute.py':
                raise AssertionError('Runtime comparison must not extract compute source')
            return original_read(path, *args, **kwargs)
        with patch('builtins.__import__', guarded_import), patch.object(Path, 'read_text', guarded_read):
            spec = importlib.util.spec_from_file_location('source_tool_runtime_fixture', SOURCES / 'compare_runtime.py')
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            yield module

    def runtime_fixture(self):
        objects = {'fruit': {'Name': 'Fruit', 'Price': 23, 'Category': -79, 'Edibility': 5},
                   '382': {'Name': 'Coal', 'Price': 250, 'Category': -15}}
        for item_id, name in (('348', 'Wine'), ('350', 'Juice'), ('344', 'Jelly'), ('342', 'Pickles')):
            objects[item_id] = {'Name': name, 'Price': 100, 'Category': -26}
        first = {'Id': 'First', 'Triggers': [{'RequiredItemId': '(O)fruit', 'RequiredCount': 2}],
                 'OutputItem': [{'ItemId': 'FLAVORED_ITEM Wine DROP_IN_ID', 'MinStack': 2, 'MaxStack': 4,
                                 'PriceModifiers': [{'Modification': 'Multiply', 'Amount': 2},
                                                    {'Modification': 'Add', 'Amount': 1}]}],
                 'MinutesUntilReady': 0, 'DaysUntilReady': -1}
        later = deepcopy(first)
        later['Id'] = 'Later'
        later['OutputItem'][0]['PriceModifiers'] = [{'Modification': 'Add', 'Amount': 999}]
        machines = {'(BC)12': {'AdditionalConsumedItems': [{'ItemId': '(O)382', 'RequiredCount': 2}],
                              'OutputRules': [first, later]}}
        return objects, machines

    def run_tool(self, path, *arguments):
        return subprocess.run([sys.executable, '-B', str(path), *map(str, arguments)],
                              cwd=ROOT, capture_output=True, text=True, timeout=15)

    def unpack_entries(self):
        return [SOURCES / name
                for name in ('unpack_vanilla.py', 'unpack_fishing.py', 'unpack_animals.py')]

    def test_all_help_commands_are_available_without_game_inputs(self):
        entries = self.unpack_entries()
        entries += [SOURCES / 'compare_runtime.py']
        for entry in entries:
            with self.subTest(entry=entry):
                result = self.run_tool(entry, '--help')
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('usage:', result.stdout)

    def test_unpack_requires_explicit_game_and_staging_paths(self):
        for entry in self.unpack_entries():
            with self.subTest(entry=entry):
                result = self.run_tool(entry)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn('--game-root', result.stderr)
                self.assertIn('--output', result.stderr)
                self.assertNotIn('Traceback', result.stderr)

    def test_unpack_rejects_evidence_and_deleted_legacy_destinations(self):
        for entry in self.unpack_entries():
            for output in (WORK / 'data_sources/2026-10-02', WORK / 'vanilla'):
                with self.subTest(entry=entry, output=output):
                    result = self.run_tool(entry, '--game-root', WORK / 'missing-game-input',
                                           '--output', output)
                    self.assertEqual(result.returncode, 2, result.stderr)
                    self.assertIn('.build', result.stderr)
                    self.assertNotIn('Traceback', result.stderr)

    def test_unpack_missing_game_fails_before_creating_staging(self):
        output = WORK / '.build' / ('source-input-check-' + uuid.uuid4().hex)
        for entry in self.unpack_entries():
            with self.subTest(entry=entry):
                result = self.run_tool(entry, '--game-root', output / 'missing-game', '--output', output)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn('Missing game collection inputs', result.stderr)
                self.assertNotIn('Traceback', result.stderr)
                self.assertFalse(output.exists())

    def test_runtime_comparison_refuses_old_cache_and_source_outputs(self):
        entry = SOURCES / 'compare_runtime.py'
        result = self.run_tool(entry)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('--export-root', result.stderr)
        result = self.run_tool(entry, '--export-root', WORK / 'missing-export', '--model-root', WORK)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('source-adjacent old caches are unsupported', result.stderr)
        result = self.run_tool(entry, '--export-root', WORK / 'missing-export',
                               '--output', WORK / 'runtime-comparison.json')
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('beneath outputs/checks', result.stderr)
        result = self.run_tool(entry, '--export-root', WORK / 'missing-export')
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn('Missing runtime comparison inputs', result.stderr)

    def test_runtime_adapter_calls_current_rules_with_zero_time_and_immutable_exports(self):
        objects, machines = self.runtime_fixture()
        original_objects, original_machines = deepcopy(objects), deepcopy(machines)
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(objects, machines, {'12': ['display label', 'recipe']})
            analysis = tool.processing_routes.step_options(**prepared, item='fruit', price=23)
            self.assertEqual(analysis['unresolved'], [])
            steps = analysis['options']
            self.assertEqual(len(steps), 1)
            self.assertEqual(tool.signature(steps[0]), {'output': '348', 'price': 139, 'count': 3.0,
                'input': 2, 'minutes': 0, 'days': None, 'fuels': [('382', 2)], 'rule': 'First',
                'quality': 0, 'preserve': 'fruit', 'conditionStatus': 'unconditional', 'requirements': [], 'disabled': False})
            self.assertEqual(steps[0]['sourceRef'], ('machine', 0))
            self.assertNotIn('sourceRef', tool.signature(steps[0]))
            self.assertEqual(prepared['objects'], original_objects)
            self.assertNotIn('Wine', prepared['objects'])
            self.assertEqual(objects, original_objects)
            self.assertEqual(machines, original_machines)
            self.assertNotIn('Wine', objects)

    def test_runtime_comparison_executes_real_adapter_and_keeps_export_limitations(self):
        objects, machines = self.runtime_fixture()
        runtime_objects = deepcopy(objects)
        runtime_objects['fruit']['Price'] = 31
        provenance = {'sourceId': 'fixture', 'profile': 'modded', 'gameVersion': 'fixture-version',
                      'capturedAt': 'fixture-time'}
        model_root = WORK / '.build/source-tool-fixture/work'
        export_root = WORK / '.build/source-tool-fixture/exports'
        args = SimpleNamespace(model_root=model_root, export_root=export_root,
                               output=ROOT / 'outputs/checks/current/source-tool-fixture.json')
        prior = {'profile': 'modded', 'provenance': provenance, 'priceEvents': {},
                 'machines': {'12': ['display label', 'recipe']}, 'routes': {'fruit': []}}
        inputs = {model_root / 'results.json': prior,
                  model_root / 'extracted.json': {'provenance': provenance, 'objects': objects},
                  model_root / 'effective-machines.json': machines,
                  export_root / 'Data_Objects.json': runtime_objects,
                  export_root / 'Data_Machines.json': machines}
        original_inputs, written = deepcopy(inputs), {}
        def write(path, value, *unused_args, **unused_kwargs):
            written[path] = value
            return len(value)
        with self.runtime_adapter() as tool, patch.object(tool, 'read', lambda path: deepcopy(inputs[path])), \
                patch.object(Path, 'mkdir'), patch.object(Path, 'write_text', autospec=True, side_effect=write), \
                patch('builtins.print'):
            tool.compare(argparse.ArgumentParser(), args)
        self.assertEqual(inputs, original_inputs)
        self.assertEqual(set(written), {args.output})
        result = json.loads(written[args.output])
        self.assertEqual(result['differences'], [{'item': 'fruit', 'machine': '12',
            'before': [{'output': '348', 'price': 139, 'count': 3.0, 'input': 2,
                       'minutes': 0, 'days': None, 'fuels': [['382', 2]], 'rule': 'First',
                       'quality': 0, 'preserve': 'fruit', 'conditionStatus': 'unconditional', 'requirements': [], 'disabled': False}],
            'after': [{'output': '348', 'price': 187, 'count': 3.0, 'input': 2,
                      'minutes': 0, 'days': None, 'fuels': [['382', 2]], 'rule': 'First',
                      'quality': 0, 'preserve': 'fruit', 'conditionStatus': 'unconditional', 'requirements': [], 'disabled': False}],
            'classification': {'kind': 'unexplained-current-input-difference'}}])
        self.assertEqual(result['unresolved'], [])
        self.assertEqual(result['modelIdentity'], provenance)
        self.assertIn('Export version and runtime scenario are not validated by this comparison.', result['limitations'])
        self.assertNotIn('sourceRef', written[args.output])

    def test_native_conditional_branches_and_unresolved_admission_are_preserved(self):
        objects, machines = self.runtime_fixture()
        first, later = machines['(BC)12']['OutputRules']
        first['Triggers'][0]['Condition'] = 'PLAYER_HAS_MAIL Current fixture.native.flag Any'
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(objects, machines, {'12': ['display', 'recipe']})
            analysis = tool.processing_routes.step_options(**prepared, item='fruit', price=23)
            self.assertEqual(analysis['unresolved'], [])
            grouped = tool.machine_options(analysis)
            self.assertEqual([value['rule'] for value in grouped['12']], ['First', 'Later'])
            self.assertEqual([value['conditionStatus'] for value in grouped['12']], ['conditional', 'conditional'])
            self.assertEqual([value['requirements'][0]['expected'] for value in grouped['12']], [True, False])
            first['Triggers'][0]['Condition'] = 'UNSUPPORTED_NATIVE Input explicit'
            prepared = tool.comparison_inputs(objects, machines, {'12': ['display', 'recipe']})
            analysis = tool.processing_routes.step_options(**prepared, item='fruit', price=23)
            self.assertEqual(analysis['options'], [])
            issue, = analysis['unresolved']
            self.assertEqual((issue['machineId'], issue['ruleId'], issue['query']),
                             ('12', 'First', 'UNSUPPORTED_NATIVE Input explicit'))

    def test_raw_maxstack_sentinel_matches_native_minimum_without_mutating_exports(self):
        for minimum in (2, 3):
            with self.subTest(minimum=minimum):
                objects, machines = self.runtime_fixture()
                output = machines['(BC)12']['OutputRules'][0]['OutputItem'][0]
                output.update(MinStack=minimum, MaxStack=-1)
                original = deepcopy((objects, machines))
                with self.runtime_adapter() as tool:
                    prepared = tool.comparison_inputs(objects, machines, {'12': ['display', 'recipe']})
                    self.assertEqual(prepared['rules'][0]['OutputItem'][0]['MaxStack'], minimum)
                    analysis = tool.processing_routes.step_options(**prepared, item='fruit', price=23)
                    step, = analysis['options']
                    self.assertEqual(step['count'], minimum)
                self.assertEqual((objects, machines), original)
                self.assertEqual(output['MaxStack'], -1)

    def test_only_exact_native_susan_price_change_is_explained(self):
        objects, machines = self.runtime_fixture()
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(objects, machines, {'12': ['display', 'recipe']})
            step, = tool.processing_routes.step_options(**prepared, item='fruit', price=23)['options']
            before = tool.signature(step)
            before.update(output='346', price=200)
            after = dict(before, price=300)
            rules = {'susan': {'eventId': '5407917', 'prices': {'346': {'base': 200, 'active': 300}},
                               'sourceRefs': ['fixture:native-event#5407917']}}
            explained = tool.classify_difference([before], [after], rules)
            self.assertEqual((explained['kind'], explained['eventId'], explained['modelState'], explained['runtimeState']),
                             ('captured-event-state', '5407917', 'base', 'active'))
            self.assertEqual(explained['nativeFields'], [{'itemId': '(O)346', 'field': 'Price', 'model': 200, 'runtime': 300}])
            for changed in (dict(after, count=2), dict(after, price=301), dict(after, output='303')):
                self.assertEqual(tool.classify_difference([before], [changed], rules),
                                 {'kind': 'unexplained-current-input-difference'})

    def test_runtime_model_identity_accepts_only_current_base_environment_sources(self):
        model_root=WORK/'.build/source-tool-fixture/work'
        args=SimpleNamespace(model_root=model_root)
        for profile in ('vanilla','modded'):
            provenance={'sourceId':'fixture','profile':profile,'gameVersion':'fixture-version','capturedAt':'fixture-time'}
            inputs={model_root/'results.json':{'profile':profile,'provenance':deepcopy(provenance)},
                    model_root/'extracted.json':{'provenance':deepcopy(provenance),'objects':{}},
                    model_root/'effective-machines.json':{}}
            with self.runtime_adapter() as tool, patch.object(tool,'read',lambda path:deepcopy(inputs[path])):
                self.assertEqual(tool.model_inputs(argparse.ArgumentParser(),args)[-1],provenance)
                for filename in ('results.json','extracted.json'):
                    inputs[model_root/filename]['provenance']['susanBonus']=False
                    with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                        tool.model_inputs(argparse.ArgumentParser(),args)
                    del inputs[model_root/filename]['provenance']['susanBonus']


if __name__ == '__main__':
    unittest.main()
