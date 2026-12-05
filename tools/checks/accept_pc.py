"""Run PC checks in an isolated batch and retire it after successful acceptance."""

from __future__ import annotations

import argparse
import json
import stat
import subprocess
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import uuid4

sys.dont_write_bytecode = True
import run_checks  # noqa: E402
from stardew_guide.build.delivery import (  # noqa: E402
    formal_delivery_lock,
    ordinary_path_exists,
    work_directory_exists,
)
from stardew_guide.build.inputs import (  # noqa: E402
    PC_ENTITY_COVERAGE_RECEIPT,
    PC_FORMAL_ACCEPTANCE_RECEIPT,
    PC_FORMAL_ROOT,
    PC_TEMP_ROOT,
    PC_VALIDATION_ROOT,
)

WORK = Path(__file__).resolve().parents[2]
MANAGED_OPTIONS = (
    "--candidate",
    "--build-root",
    "--output",
    "--temporary-root",
)


def acceptance_arguments(raw_args, batch):
    parser = argparse.ArgumentParser(
        description=__doc__,
        usage="%(prog)s --mode {quick,domain,delivery} [PC check options]",
        epilog=(
            "Use --list to inspect selected checks. See tools/checks/run_checks.py "
            "--help for check options. This entry manages the candidate, build "
            "and all check output paths. Quick checks inspect source only."
        ),
        allow_abbrev=False,
    )
    parser.add_argument(
        "--mode", choices=("quick", "domain", "delivery"), required=True
    )
    parser.add_argument("--list", action="store_true")
    parser.add_argument(
        "--entity-coverage",
        action="store_true",
        help="Also verify the accepted formal handbook's entity coverage",
    )
    for value in raw_args:
        option = value.split("=", 1)[0]
        if (
            option.startswith("--")
            and option != "--"
            and any(managed.startswith(option) for managed in MANAGED_OPTIONS)
        ):
            parser.error(f"{option} is managed by this command")
    selection, forwarded = parser.parse_known_args(raw_args)
    if selection.mode == "quick" and selection.entity_coverage:
        parser.error("--entity-coverage requires --mode domain or delivery")
    check_args = ["--mode", selection.mode, *forwarded]
    if selection.list:
        check_args.append("--list")
    else:
        check_args.extend(
            (
                "--output",
                str(batch / "checks/check-run.json"),
                "--temporary-root",
                str(batch / "scratch"),
            )
        )
        if selection.mode != "quick":
            check_args.extend(
                (
                    "--candidate",
                    str(batch / "candidate/index.html"),
                    "--build-root",
                    str(batch / "build"),
                )
            )
    options = run_checks.arguments(check_args)
    options.entity_coverage = selection.entity_coverage
    try:
        run_checks.select_checks(run_checks.registry(options), options)
    except ValueError as error:
        parser.error(str(error))
    return options, check_args


def run_entity_coverage(batch, py, summary):
    """Verify the accepted formal build and retain its compact coverage receipt."""
    formal = WORK / PC_FORMAL_ROOT
    index = WORK / "index.html"
    accepted_path = formal / PC_FORMAL_ACCEPTANCE_RECEIPT
    inventory = batch / "checks/entity-coverage-inventory.json"
    verification = batch / "checks" / PC_ENTITY_COVERAGE_RECEIPT.name
    common = [
        "--index",
        str(index),
        "--build-root",
        str(formal),
        "--acceptance-receipt",
        str(accepted_path),
    ]
    coverage = {"status": "failed", "scope": "accepted-formal"}
    summary["entityCoverage"] = coverage
    with formal_delivery_lock(formal):
        if not work_directory_exists(formal):
            raise FileNotFoundError(f"Missing accepted PC work directory: {formal}")
        if not ordinary_path_exists(
            accepted_path, stat.S_ISREG, "PC acceptance receipt"
        ):
            raise FileNotFoundError(
                f"Missing formal PC acceptance receipt: {accepted_path}"
            )
        accepted_text = accepted_path.read_text("utf8")
        accepted = json.loads(accepted_text)
        coverage["stage"] = "generation"
        generated = subprocess.run(
            [
                *py,
                str(WORK / "tools/checks/entity_coverage_inventory.py"),
                *common,
                "--audit-date",
                date.today().isoformat(),
                "--output",
                str(inventory),
            ],
            cwd=WORK,
        )
        if generated.returncode:
            return generated.returncode
        coverage["stage"] = "verification"
        verified = subprocess.run(
            [
                *py,
                str(WORK / "tests/integration/check_entity_coverage_inventory.py"),
                *common,
                "--inventory",
                str(inventory),
                "--output",
                str(verification),
            ],
            cwd=WORK,
        )
        if verified.returncode:
            return verified.returncode

        coverage["stage"] = "receipt"
        result = json.loads(verification.read_text("utf8"))
        if result.get("status") != "passed":
            raise ValueError("A passing entity coverage verification is required")
        if accepted_path.read_text("utf8") != accepted_text:
            raise ValueError("The formal acceptance receipt changed during coverage")
        result.update(
            runId=batch.name,
            checkRunId=summary["checkRunId"],
            recordedAt=datetime.now(timezone.utc).isoformat(),
            acceptedBatch=accepted["batch"],
            acceptedBuildRunId=accepted["runId"],
        )
        receipt = formal / PC_ENTITY_COVERAGE_RECEIPT
        if not work_directory_exists(receipt.parent):
            receipt.parent.mkdir()
        ordinary_path_exists(receipt, stat.S_ISREG, "entity coverage receipt")
        verification.write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n", "utf8"
        )
        verification.replace(receipt)
        coverage.update(
            status="passed",
            stage="complete",
            receipt=str(receipt),
            acceptedBuildRunId=accepted["runId"],
        )
    return 0


def run_acceptance(batch, options, check_args, summary):
    py = [sys.executable, "-B", "-X", "utf8"]
    if options.mode != "quick":
        summary["phase"] = "build"
        build = subprocess.run(
            [
                *py,
                str(WORK / "tools/build_unified.py"),
                "--build-root",
                str(batch / "build"),
                "--candidate-root",
                str(batch / "candidate"),
            ],
            cwd=WORK,
        )
        summary["buildExitCode"] = build.returncode
        if build.returncode:
            return build.returncode

    summary["phase"] = "checks"
    checks = subprocess.run(
        [*py, str(WORK / "tools/checks/run_checks.py"), *check_args], cwd=WORK
    )
    summary["checksExitCode"] = checks.returncode
    report = (
        json.loads(options.output.read_text("utf8")) if options.output.is_file() else {}
    )
    summary.update(
        checkRunId=report.get("runId"),
        checkStatus=report.get("status", "not-recorded"),
        counts=report.get("counts"),
        documentationStatus=report.get("documentation", {}).get("status"),
    )
    if (
        checks.returncode
        or summary["checkStatus"] != "passed"
        or not summary["checkRunId"]
    ):
        return checks.returncode or 1

    if any(
        item["id"] == "functional-content" and item["status"] == "passed"
        for item in report["checks"]
    ):
        comparison = json.loads(
            (options.output.parent / "performance-content-validation.json").read_text(
                "utf8"
            )
        )
        if not comparison["passed"] or not comparison["sameBaselineBundleContent"]:
            raise ValueError("A passing functional content comparison is required")
        summary["functionalContent"] = {
            "passed": comparison["passed"],
            "candidate": comparison["candidate"],
            "baseline": comparison["baseline"],
            "baselineBuildRoot": comparison["baselineBuildRoot"],
            "pageCount": len(comparison["pages"]),
        }

    if options.entity_coverage:
        summary["phase"] = "entity-coverage"
        returncode = run_entity_coverage(batch, py, summary)
        if returncode:
            return returncode

    summary["phase"] = "cleanup"
    from stardew_guide.build.cleanup import retire_build_roots

    formal = WORK / PC_FORMAL_ROOT
    cleanup = {"status": "failed"}
    summary["cleanup"] = cleanup
    counts = retire_build_roots(
        WORK, [batch], [formal] if formal.exists() else [], outcome=cleanup
    )
    summary["cleanup"] = counts
    if counts["status"] != "complete":
        summary["error"] = counts.get(
            "reason", "Temporary batch cleanup did not complete"
        )
        return 1
    summary.update(status="passed", phase="complete")
    return 0


def main(argv=None):
    raw_args = sys.argv[1:] if argv is None else argv
    batch = WORK / PC_TEMP_ROOT / f"accept-{uuid4().hex}"
    options, check_args = acceptance_arguments(raw_args, batch)
    if options.list:
        return run_checks.main(check_args)

    if batch.parent.resolve() != batch.parent:
        raise ValueError(f"Expected an ordinary PC temporary root: {batch.parent}")
    batch.mkdir(parents=True, exist_ok=False)
    summary = {
        "schemaVersion": 1,
        "runId": batch.name,
        "mode": options.mode,
        "domain": options.domain,
        "only": options.only,
        "browserRequested": options.mode == "delivery" or options.browser,
        "performanceRequested": options.performance or options.interaction_performance,
        "status": "failed",
        "phase": "prepare",
        "temporaryRoot": str(batch),
        "buildRoot": str(batch / "build") if options.mode != "quick" else None,
        "cleanup": None,
    }
    try:
        return run_acceptance(batch, options, check_args, summary)
    except (OSError, RuntimeError, ValueError) as error:
        summary["error"] = str(error)
        return 1
    finally:
        summary["recordedAt"] = datetime.now(timezone.utc).isoformat()
        validation = WORK / PC_VALIDATION_ROOT
        if not work_directory_exists(validation):
            validation.mkdir(parents=True, exist_ok=True)
        receipt = validation / "pc-temporary-acceptance.json"
        ordinary_path_exists(receipt, stat.S_ISREG, "PC temporary acceptance receipt")
        pending = receipt.with_name(f".{receipt.stem}-{batch.name}.new")
        pending.write_text(
            json.dumps(summary, ensure_ascii=False, indent=2) + "\n", "utf8"
        )
        pending.replace(receipt)
        if summary["status"] == "passed":
            print(f"PC acceptance passed; temporary batch retired: {receipt}")
        else:
            print(
                f"PC acceptance stopped during {summary['phase']}; "
                f"temporary batch: {batch}\nSummary: {receipt}",
                file=sys.stderr,
            )
            if "error" in summary:
                print(summary["error"], file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())
