import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'pipeline/src'))
"""Compare a published handbook against the latest retained functional baseline."""
import argparse
import gzip
import json
from pathlib import Path
import sys
import time

WORK = Path(__file__).resolve().parents[2]
ROOT = WORK
sys.dont_write_bytecode = True
sys.path.insert(0, str(WORK / "tests/helpers"))
from handbook_content import compare_handbooks, decode_handbook

DEFAULT_BASELINE = ROOT / "outputs/checks/current/functional-baseline"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, default=ROOT / "index.html")
    parser.add_argument("--baseline", type=Path, default=DEFAULT_BASELINE,
                        help="Directory containing baseline index.html and two base *-profile-bundle.json.gz files")
    parser.add_argument("--output", type=Path, default=ROOT / "outputs/checks/current/performance-content-validation.json")
    args = parser.parse_args()
    started = time.time()
    try:
        baseline_source = (args.baseline / "index.html").read_text("utf8")
        source = args.candidate.read_text("utf8")
        bundles = {profile: json.loads(gzip.decompress((args.baseline / (profile + "-profile-bundle.json.gz")).read_bytes()))
                   for profile in ("vanilla", "modded")}
        # Renderer assemblies are checked independently by the strict artifact
        # contract; the delivery decoder returns profile metadata and full pages.
        bundles = {profile: {key: value for key, value in bundle.items() if key != "assemblies"}
                   for profile, bundle in bundles.items()}
        if decode_handbook(baseline_source) != bundles:
            raise ValueError("Baseline handbook and its bundled page contents do not match")
        report = compare_handbooks(baseline_source, source)
        report["sameBaselineBundleContent"] = True
    except (OSError, ValueError, KeyError, TypeError) as error:
        report = {"passed": False, "error": str(error)}
    report.update({"candidate": str(args.candidate.resolve()), "baseline": str(args.baseline.resolve()),
                   "startedUnix": started, "elapsedSeconds": round(time.time() - started, 3),
                   "mode": "actual published content against retained functional baseline"})
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
    print(json.dumps({"passed": report["passed"], "pages": len(report.get("pages", [])),
                      "differences": report.get("differences", []), "error": report.get("error"),
                      "output": str(args.output)}, ensure_ascii=False))
    raise SystemExit(not report["passed"])


if __name__ == "__main__":
    main()
