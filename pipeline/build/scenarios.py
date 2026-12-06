"""原版与 Mod 场景的执行环境和阶段入口。"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import quote

from pipeline.data.guide_context import SOURCE_W

PROFILES = ("vanilla", "modded")


def scenario_environment(dest, name, *, handbook_index=None, report_dir=None):
    if name not in PROFILES:
        raise ValueError("Unknown base profile: " + name)
    environment = dict(
        os.environ,
        STARDEW_GUIDE_SOURCE=str(SOURCE_W.resolve()),
        STARDEW_GUIDE_PROFILE=name,
        PYTHONUTF8="1",
        PYTHONDONTWRITEBYTECODE="1",
        PYTHONPATH=os.pathsep.join(
            (str(dest), str(SOURCE_W / ".build/dependencies/pylibs"))
        ),
    )
    environment.pop("STARDEW_GUIDE_REPORT_HANDBOOK", None)
    if handbook_index is not None:
        start = report_dir if report_dir is not None else dest.parent / "outputs"
        try:
            relative = os.path.relpath(handbook_index, start)
        except ValueError:
            reference = handbook_index.resolve().as_uri()
        else:
            reference = quote(Path(relative).as_posix(), safe="/")
        environment["STARDEW_GUIDE_REPORT_HANDBOOK"] = reference
    return environment


def run_stage(dest, name, step, environment, *, arguments=(), runner=subprocess.run):
    started = time.perf_counter()
    command = [sys.executable, "-B", "-X", "utf8", "-m", step, *arguments]
    result = runner(
        command,
        cwd=dest,
        env=environment,
        capture_output=True,
        text=True,
        encoding="utf8",
        errors="replace",
    )
    record = {
        "profile": name,
        "stage": step,
        "seconds": round(time.perf_counter() - started, 3),
        "exitCode": result.returncode,
    }
    print("[" + name + "] " + step + " " + str(record["seconds"]) + "s", flush=True)
    if result.returncode:
        message = (
            "Scenario "
            + name
            + " failed at "
            + step
            + "\n"
            + result.stdout[-4000:]
            + result.stderr[-4000:]
        )
        error = RuntimeError(message)
        error.stage_result = record
        raise error
    return record
