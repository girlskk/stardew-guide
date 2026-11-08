"""Build an explicit fish scenario from captured evidence, without publishing index.

Layer: build orchestration (maintained independent report entry). Input:
verified sources, profile and existing render assets. Output: independent reports
under outputs/reports/<profile>. Direct dependencies: build preparation, the five
fish data stages and fish_report_render.py; no import of tests or old root caches.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from stardew_guide.build.unified import BUILD, DATA_ROOT, PROFILES, ROOT, W, prepare, validate_sources
from stardew_guide.data.guide_context import SOURCE_W

STAGES = ['stardew_guide.build.stages.scan_all_fish', 'stardew_guide.data.habitat_extract', 'stardew_guide.build.stages.fish_habitats', 'stardew_guide.build.stages.pond_extract', 'stardew_guide.build.stages.fish_ponds', 'stardew_guide.build.stages.fish_report_render']


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', choices=PROFILES, default='modded')
    args = parser.parse_args()
    validate_sources()
    BUILD.mkdir(parents=True, exist_ok=True)
    temporary = Path(tempfile.mkdtemp(prefix='fish-report-' + args.profile + '-', dir=BUILD)).resolve()
    if not temporary.is_relative_to(BUILD.resolve()):
        raise ValueError('Temporary fish build must be beneath .build')
    try:
        dest = prepare(temporary.name)
        env = dict(os.environ, STARDEW_GUIDE_SOURCE=str(SOURCE_W.resolve()),
                   STARDEW_GUIDE_DATA=str(DATA_ROOT.resolve()),
                   STARDEW_GUIDE_PROFILE=args.profile,
                   PYTHONUTF8='1', PYTHONDONTWRITEBYTECODE='1',
                   PYTHONPATH=os.pathsep.join([str(dest / 'pipeline/src'), str(SOURCE_W / '.build/dependencies/pylibs')]))
        for stage in STAGES:
            print('[' + args.profile + '] ' + stage, flush=True)
            try:
                subprocess.run([sys.executable, '-B', '-X', 'utf8', '-m', stage],
                               cwd=dest, env=env, check=True)
            except subprocess.CalledProcessError as error:
                raise RuntimeError('Fish scenario ' + args.profile + ' failed at ' + stage) from error
        reports = ROOT / 'outputs/reports' / args.profile
        reports.mkdir(parents=True, exist_ok=True)
        for source in (temporary / 'outputs').iterdir():
            if source.is_file():
                shutil.copy2(source, reports / source.name)
        print('Fish reports built:', reports)
    finally:
        if temporary.is_relative_to(BUILD.resolve()) and temporary != BUILD.resolve():
            shutil.rmtree(temporary)


if __name__ == '__main__':
    main()
