"""Build declared inputs in fresh spaces, validate, then publish index last."""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

from stardew_guide.data.guide_context import DATA_ROOT, SOURCE_W, manifest
from stardew_guide.build.handbook_payload import pack_profiles, render_template_groups, unpack_profiles

ROOT = Path(__file__).resolve().parents[4]
W = ROOT
BUILD = ROOT / '.build'
from stardew_guide.build.inputs import (
    EXECUTION_INPUTS, RESOURCE_FILES, REPORT_FILES, STEPS, SHELL_SCRIPT_FILES, SHELL_STYLE_FILES,
    prepare_execution, validate_inputs,
)
from stardew_guide.build.delivery import PublicationError, publish_outputs

PROFILES = ('vanilla', 'modded')


def validate_sources():
    """Use the original capture validation; no new fingerprint mechanism."""
    # Rebuild the explicit shared runtime before checking/copying production inputs.
    # The PC reports embed this module; no external script is needed when offline.
    subprocess.run(['node', str(W / 'tools/build_core.cjs')], cwd=ROOT, check=True)
    validate_inputs(W, DATA_ROOT, SOURCE_W)
    for relative, expected in manifest()['files'].items():
        if hashlib.sha256((DATA_ROOT / relative).read_bytes()).hexdigest() != expected['sha256']:
            raise ValueError('Captured source changed: ' + relative)


def prepare(name):
    """Public preparation interface consumed by the independent fish entry."""
    return prepare_execution(BUILD, name, W)


def scenario_environment(dest, name):
    if name not in PROFILES:
        raise ValueError('Unknown base profile: ' + name)
    return dict(os.environ, STARDEW_GUIDE_SOURCE=str(SOURCE_W.resolve()),
                STARDEW_GUIDE_DATA=str(DATA_ROOT.resolve()),
                STARDEW_GUIDE_PROFILE=name,
                PYTHONUTF8='1', PYTHONDONTWRITEBYTECODE='1',
                PYTHONPATH=os.pathsep.join((str(dest / 'pipeline/src'), str(SOURCE_W / '.build/dependencies/pylibs'))))


def run_stage(dest, name, step, environment, *, runner=subprocess.run):
    started = time.perf_counter()
    command = [sys.executable, '-B', '-X', 'utf8', '-m', step]
    result = runner(command, cwd=dest, env=environment, capture_output=True,
                    text=True, encoding='utf8', errors='replace')
    record = {'profile': name, 'stage': step, 'seconds': round(time.perf_counter() - started, 3),
              'exitCode': result.returncode}
    print('[' + name + '] ' + step + ' ' + str(record['seconds']) + 's', flush=True)
    if result.returncode:
        message = 'Scenario ' + name + ' failed at ' + step + '\n' + result.stdout[-4000:] + result.stderr[-4000:]
        error = RuntimeError(message)
        error.stage_result = record
        raise error
    return record


def output_bytes(profiles, shell, build, validation):
    """Collect the complete explicit output set before any public mutation."""
    outputs = {'index.html': shell.encode('utf8')}
    for name in PROFILES:
        for filename in REPORT_FILES:
            source = build / name / 'outputs' / filename
            if not source.is_file():
                raise FileNotFoundError('Missing generated report: ' + str(source))
            outputs['outputs/reports/' + name + '/' + filename] = source.read_bytes()
    metadata = {name: {key: value for key, value in profile.items() if key not in ('pages', 'assemblies')}
                for name, profile in profiles.items()}
    outputs['outputs/checks/current/verified-build.json'] = json.dumps(metadata, ensure_ascii=False, indent=2).encode('utf8')
    outputs['outputs/checks/current/verified-build-checks.json'] = json.dumps(validation, ensure_ascii=False).encode('utf8')
    return outputs


def main(argv=None):
    global BUILD
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', choices=PROFILES, help='Generate only a declared scenario; never publish.')
    parser.add_argument('--prepare-only', action='store_true')
    parser.add_argument('--build-root', type=Path, help='Empty execution root; previous scenario directories are rejected.')
    parser.add_argument('--candidate-root', type=Path, help='Write the complete candidate; formal index is not touched.')
    args = parser.parse_args(argv)
    started_at = datetime.now(timezone.utc).isoformat()
    timer = time.perf_counter()
    stages = []
    published = []
    error_record = None
    root = args.candidate_root.resolve() if args.candidate_root else ROOT
    try:
        # Complete preflight runs before creating any execution or output space.
        validate_sources()
        if args.build_root:
            BUILD = args.build_root.resolve()
        else:
            BUILD.mkdir(parents=True, exist_ok=True)
            BUILD = Path(tempfile.mkdtemp(prefix='build-', dir=BUILD)).resolve()
        names = [args.profile] if args.profile else list(PROFILES)
        for name in names:
            scenario = BUILD / name
            if scenario.exists() and any(scenario.iterdir()):
                raise FileExistsError('Build execution directory must be empty: ' + str(scenario))
        profiles = {}
        for name in names:
            dest = prepare(name)
            if args.prepare_only:
                continue
            environment = scenario_environment(dest, name)
            for step in STEPS:
                stages.append(run_stage(dest, name, step, environment))
            profiles[name] = json.loads((dest / 'profile-bundle.json').read_text('utf8'))
        if args.profile or args.prepare_only:
            return 0
        packed = pack_profiles(profiles)
        initial_templates, page_templates = render_template_groups(profiles)
        complete = {name: {key: value for key, value in profile.items() if key != 'assemblies'}
                    for name, profile in profiles.items()}
        if unpack_profiles(packed, initial_templates + '\n' + page_templates) != complete:
            raise ValueError('Plain page templates changed report content')
        from stardew_guide.render.global_controls import controls, script_source
        from stardew_guide.render.shell_page import render_shell
        from stardew_guide.data.navigation_icons import read_icons
        scripts = '\n'.join((script_source(shell=True), *((W / relative).read_text('utf8') for relative in SHELL_SCRIPT_FILES)))
        shell = render_shell(
            module_icons=read_icons(SOURCE_W / 'data_sources/navigation-icons-v3.json'),
            template=(W / 'pipeline/src/stardew_guide/render/templates/unified-shell.html').read_text('utf8'),
            manifest=packed, initial_page_templates=initial_templates,
            theme_style=(W / 'web/pc/ui/tokens.css').read_text('utf8'),
            page_templates=page_templates, global_controls=controls(),
            base_style=(W / 'web/pc/shell/report.css').read_text('utf8'),
            global_style=(W / 'web/pc/shell/conditions-panel.css').read_text('utf8') + (W / 'web/pc/ui/mobile-presentation.css').read_text('utf8') + (W / 'web/pc/ui/dialog-chrome.css').read_text('utf8'),
            layout_style=''.join((W / relative).read_text('utf8') for relative in SHELL_STYLE_FILES) + (W / 'web/pc/shell/layout.css').read_text('utf8') + (W / 'web/pc/features/items/detail.css').read_text('utf8'),
            scripts=scripts)
        from stardew_guide.build.validation import validate
        validation = validate(profiles, shell, BUILD / 'validation')
        outputs = output_bytes(profiles, shell, BUILD, validation)
        published = publish_outputs(root, outputs)
        print('Built', len(profiles), 'scenarios;', len(outputs['index.html']), 'bytes;', root / 'index.html')
        return 0
    except Exception as error:
        if hasattr(error, 'stage_result'):
            stages.append(error.stage_result)
        if isinstance(error, PublicationError):
            published = error.updated
        error_record = {'type': type(error).__name__, 'message': str(error),
                        'pending': getattr(error, 'pending', [])}
        raise
    finally:
        record = {'schemaVersion': 1, 'startedAt': started_at,
                  'finishedAt': datetime.now(timezone.utc).isoformat(),
                  'elapsedSeconds': round(time.perf_counter() - timer, 3),
                  'buildRoot': str(BUILD), 'destination': str(root),
                  'python': sys.version.split()[0],
                  'command': [sys.executable, '-B', '-X', 'utf8', str(ROOT / 'tools/build_unified.py'), *sys.argv[1:]],
                  'mode': 'fresh explicit-input build; candidate' if args.candidate_root else 'fresh explicit-input build; local publication',
                  'sourceCapture': str(DATA_ROOT),
                  'profiles': names if 'names' in locals() else [],
                  'declaredExecutionInputs': len(EXECUTION_INPUTS),
                  'stages': stages, 'updatedOutputs': published,
                  'authorityIndexUpdated': 'index.html' in published,
                  'passed': error_record is None, 'failure': error_record}
        # Current execution result is independent of product acceptance and never
        # overwrites the verified metadata while stages are still incomplete.
        destination = ROOT / 'outputs/checks/current/build-execution.json'
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n', 'utf8')


if __name__ == '__main__':
    raise SystemExit(main())
