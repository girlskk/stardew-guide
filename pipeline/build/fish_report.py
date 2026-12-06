"""根据已采集的证据构建明确的鱼类场景。

所属层为构建编排，提供在维护的独立报告入口。输入包括已验证的来源、
环境配置和已有渲染资源。产物为 PC 临时构建目录下的鱼类专用批次与报告，
依赖构建准备、鱼类数据阶段及 fish_report_render.py。
该入口不发布 index。
"""

from __future__ import annotations

import argparse
import tempfile
from pathlib import Path

from pipeline.build.inputs import (
    FISH_FACT_STEPS,
    FISH_REPORT_FILES,
    PC_TEMP_ROOT,
    prepare_execution,
)
from pipeline.build.scenarios import (
    PROFILES,
    run_stage,
    scenario_environment,
)
from pipeline.build.unified import ROOT, prepare_pc_sources

STAGES = (
    *FISH_FACT_STEPS,
    "pipeline.build.stages.fish_report_render",
)


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=PROFILES, default="modded")
    args = parser.parse_args(argv)
    prepare_pc_sources()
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
