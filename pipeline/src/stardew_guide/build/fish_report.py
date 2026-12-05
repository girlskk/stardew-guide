"""Build an explicit fish scenario from captured evidence, without publishing index.

Layer: build orchestration (maintained independent report entry). Input:
verified sources, profile and existing render assets. Output: a fish-only work
batch and its reports under the PC temporary build root. Direct dependencies:
build preparation, the five fish data stages and fish_report_render.py.
"""

from __future__ import annotations

import argparse
import tempfile
from pathlib import Path

from stardew_guide.build.inputs import (
    FISH_REPORT_FILES,
    PC_TEMP_ROOT,
    prepare_execution,
)
from stardew_guide.build.unified import (
    PROFILES,
    ROOT,
    run_stage,
    scenario_environment,
    validate_sources,
)

STAGES = [
    "stardew_guide.build.stages.scan_all_fish",
    "stardew_guide.data.habitat_extract",
    "stardew_guide.build.stages.fish_habitats",
    "stardew_guide.build.stages.pond_extract",
    "stardew_guide.build.stages.fish_ponds",
    "stardew_guide.build.stages.fish_report_render",
]


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=PROFILES, default="modded")
    args = parser.parse_args(argv)
    validate_sources()
    temporary = ROOT / PC_TEMP_ROOT
    if temporary.resolve() != temporary:
        raise ValueError(f"Expected an ordinary PC temporary root: {temporary}")
    temporary.mkdir(parents=True, exist_ok=True)
    batch = Path(tempfile.mkdtemp(prefix=f"fish-{args.profile}-", dir=temporary))
    build = batch / "build"
    dest = prepare_execution(build, args.profile, ROOT)
    environment = scenario_environment(
        dest, args.profile, handbook_index=ROOT / "index.html"
    )
    for stage in STAGES:
        run_stage(dest, args.profile, stage, environment)
    reports = build / args.profile / "outputs"
    for filename in FISH_REPORT_FILES:
        (reports / filename).read_bytes()
    print("Fish reports built:", reports)


if __name__ == "__main__":
    main()
