"""Compare a temporary candidate against the current formal handbook and bundles."""

import argparse
import json
import sys
import time
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

WORK = Path(__file__).resolve().parents[2]
ROOT = WORK
sys.path.insert(0, str(WORK / "tests/helpers"))
from handbook_content import compare_handbooks, read_bound_handbook  # noqa: E402
from stardew_guide.build.inputs import PC_FORMAL_ROOT  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", required=True, type=Path)
    parser.add_argument(
        "--baseline",
        type=Path,
        default=ROOT / "index.html",
        help="Baseline handbook index.html; defaults to the formal handbook",
    )
    parser.add_argument(
        "--baseline-build-root",
        type=Path,
        default=ROOT / PC_FORMAL_ROOT,
        help="Same-build base profile bundles; defaults to the formal build root",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / ".build/pc/validation/performance-content-validation.json",
    )
    args = parser.parse_args()
    candidate = args.candidate.resolve()
    baseline = args.baseline.resolve()
    baseline_build_root = args.baseline_build_root.resolve()
    started = time.time()
    try:
        if candidate.samefile(baseline):
            raise ValueError("Candidate and baseline must be distinct handbook files")
        baseline_source, _ = read_bound_handbook(baseline, baseline_build_root)
        source = candidate.read_text("utf8")
        report = compare_handbooks(baseline_source, source)
        report["sameBaselineBundleContent"] = True
    except (OSError, ValueError, KeyError, TypeError, AssertionError) as error:
        report = {"passed": False, "error": str(error)}
    report.update(
        {
            "candidate": str(candidate),
            "baseline": str(baseline),
            "baselineBuildRoot": str(baseline_build_root),
            "startedUnix": started,
            "elapsedSeconds": round(time.time() - started, 3),
            "mode": "actual candidate content against the declared formal build",
        }
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
    print(
        json.dumps(
            {
                "passed": report["passed"],
                "pages": len(report.get("pages", [])),
                "differences": report.get("differences", []),
                "error": report.get("error"),
                "output": str(args.output),
            },
            ensure_ascii=False,
        )
    )
    raise SystemExit(not report["passed"])


if __name__ == "__main__":
    main()
