"""Build declared inputs in fresh spaces, validate, then publish index last."""

from __future__ import annotations

import argparse
import json
import os
import stat
import subprocess
import sys
import tempfile
import time
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

from stardew_guide.build.cleanup import clean_build_intermediates, retire_build_roots
from stardew_guide.build.delivery import (
    PublicationError,
    formal_delivery_lock,
    ordinary_path_exists,
    publish_formal_build,
    publish_outputs,
    verify_work_files,
    work_directory_exists,
)
from stardew_guide.build.handbook_payload import (
    pack_profiles,
    render_template_groups,
    unpack_profiles,
)
from stardew_guide.build.inputs import (
    EXECUTION_INPUTS,
    PC_ENTITY_COVERAGE_RECEIPT,
    PC_FORMAL_ACCEPTANCE_RECEIPT,
    PC_FORMAL_ROOT,
    PC_TEMP_ROOT,
    PC_VALIDATION_ROOT,
    REPORT_FILES,
    SHELL_SCRIPT_FILES,
    SHELL_STYLE_FILES,
    STEPS,
    prepare_execution,
    validate_inputs,
)
from stardew_guide.data.guide_context import DATA_ROOT, SOURCE_W, manifest

ROOT = Path(__file__).resolve().parents[4]
W = ROOT
BUILD = ROOT / ".build"

PROFILES = ("vanilla", "modded")


def validate_sources():
    """Validate the declared public sources before either projection executes."""
    # Rebuild the explicit shared runtime before checking/copying production inputs.
    # The PC reports embed this module; no external script is needed when offline.
    subprocess.run(["node", str(W / "tools/build_core.cjs")], cwd=ROOT, check=True)
    validate_inputs(W, DATA_ROOT, SOURCE_W)
    for relative in manifest()["files"]:
        target = (DATA_ROOT / relative).resolve()
        if not target.is_relative_to(DATA_ROOT.resolve()) or not target.is_file():
            raise ValueError("Missing or escaping public source: " + relative)


def prepare(name):
    """Prepare one scenario in the current build work root."""
    return prepare_execution(BUILD, name, W)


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
            (str(dest / "pipeline/src"), str(SOURCE_W / ".build/dependencies/pylibs"))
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


def read_work_reports(build):
    """Record the bytes of the declared reports before switching the work tree."""
    reports = {}
    for name in PROFILES:
        for filename in REPORT_FILES:
            relative = Path(name) / "outputs" / filename
            source = build / relative
            if not source.is_file():
                raise FileNotFoundError("Missing generated report: " + str(source))
            reports[relative] = source.read_bytes()
    return reports


def receipt_bytes(record):
    return (json.dumps(record, ensure_ascii=False, indent=2) + "\n").encode("utf8")


def output_bytes(shell, validation, validation_dir):
    """Collect the index and its generated structure and syntax checks."""
    checks = validation_dir / "verified-build-checks.json"
    return {
        "index.html": shell.encode("utf8"),
        checks.as_posix(): receipt_bytes(validation),
    }


def write_receipt(destination, record):
    """Replace one complete JSON receipt atomically in its destination directory."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    work_directory_exists(destination.parent)
    ordinary_path_exists(destination, stat.S_ISREG, "PC receipt")
    descriptor, filename = tempfile.mkstemp(
        prefix="." + destination.name + "-", suffix=".new", dir=destination.parent
    )
    temporary = Path(filename)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(receipt_bytes(record))
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)


def preserved_formal_receipt(receipt, index, index_bytes):
    """Identify an already accepted delivery when assembly reproduces its index."""
    if not ordinary_path_exists(receipt, stat.S_ISREG, "PC formal acceptance receipt"):
        return False
    if not index.is_file() or index.read_bytes() != index_bytes:
        return False
    record = json.loads(receipt.read_text("utf8"))
    return (
        record.get("status") == "passed"
        and record.get("readbackAllBytesEqual") is True
        and record.get("authorityIndexLast") is True
        and record.get("indexBytes") == len(index_bytes)
        and bool(record.get("runId"))
        and bool(record.get("batch"))
        and (index.parent / record.get("index", "")).resolve() == index.resolve()
        and (index.parent / record.get("buildRoot", "")).resolve()
        == receipt.parent.parent
    )


def build_catalogue(build_root, source_root):
    producer = source_root / "pipeline/src/stardew_guide/build/catalogue_payload.cjs"
    result = subprocess.run(
        ["node", str(producer), str(build_root.resolve()), str(source_root)],
        cwd=source_root,
        check=True,
        capture_output=True,
        encoding="utf8",
    )
    return json.loads(result.stdout)


def require_generation_inputs(destination, source_root):
    for relative in EXECUTION_INPUTS:
        if (destination / relative).read_bytes() != (
            source_root / relative
        ).read_bytes():
            raise ValueError("Generation inputs changed before assembly: " + relative)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--profile",
        choices=PROFILES,
        help="Generate only a declared scenario; never publish.",
    )
    parser.add_argument("--prepare-only", action="store_true")
    parser.add_argument(
        "--assemble-only",
        action="store_true",
        help=(
            "Validate and assemble complete same-input scenario bundles "
            "without rerunning generation."
        ),
    )
    parser.add_argument(
        "--build-root",
        type=Path,
        help="Explicit work root for a candidate or partial build.",
    )
    parser.add_argument(
        "--candidate-root",
        type=Path,
        help="Write the complete candidate; formal index is not touched.",
    )
    args = parser.parse_args(argv)
    if args.assemble_only and (args.profile or args.prepare_only):
        parser.error("--assemble-only requires both complete scenarios")
    if args.assemble_only and args.candidate_root and not args.build_root:
        parser.error("candidate assembly requires --build-root")
    formal = not (args.candidate_root or args.profile or args.prepare_only)
    formal_work = ROOT / PC_FORMAL_ROOT
    work_override = args.build_root.resolve() if args.build_root else None
    if (
        formal
        and work_override
        and not (args.assemble_only and work_override == formal_work)
    ):
        parser.error(
            "formal PC builds use the fixed work root; use --candidate-root for a separate build"
        )
    if (
        work_override
        and (
            work_override.is_relative_to(formal_work)
            or formal_work.is_relative_to(work_override)
        )
        and not (args.assemble_only and work_override == formal_work)
    ):
        parser.error("only assembly may use the fixed formal work root as an input")
    root = args.candidate_root.resolve() if args.candidate_root else ROOT
    if args.candidate_root and (
        root.is_relative_to(formal_work) or formal_work.is_relative_to(root)
    ):
        parser.error(
            "candidate output must be separate from formal work and the repository index"
        )
    with ExitStack() as scope:
        return _build(args, root, formal, formal_work, work_override, scope)


def _build(args, root, formal, formal_work, work_override, scope):
    global BUILD
    started_at = datetime.now(timezone.utc).isoformat()
    run_id = str(uuid4())
    timer = time.perf_counter()
    stages = []
    published = []
    report_paths = []
    error_record = None
    intermediate_cleanup = {"status": "not-run"}
    batch_cleanup = {"status": "not-run"}
    syntax_dir = None
    formal_batch = None
    accepted_receipt = None
    receipt_root = ROOT / PC_VALIDATION_ROOT if formal else None
    if args.candidate_root:
        receipt_root = root / "validation"
    try:
        # Complete preflight runs before creating any execution or output space.
        validate_sources()
        if formal or work_override == formal_work:
            scope.enter_context(formal_delivery_lock(formal_work))
        if formal and args.assemble_only:
            BUILD = formal_work
        elif work_override:
            BUILD = work_override
        else:
            temporary = ROOT / PC_TEMP_ROOT
            if temporary.resolve() != temporary:
                raise ValueError(f"Expected an ordinary PC temporary root: {temporary}")
            temporary.mkdir(parents=True, exist_ok=True)
            prefix = "formal-" if formal else "inspect-"
            batch = Path(tempfile.mkdtemp(prefix=prefix, dir=temporary))
            BUILD = batch / "build"
            if formal:
                formal_batch = batch
        if receipt_root is None:
            receipt_root = BUILD / "validation"
        names = [args.profile] if args.profile else list(PROFILES)
        for name in names:
            scenario = BUILD / name
            if not args.assemble_only and scenario.exists() and any(scenario.iterdir()):
                raise FileExistsError(
                    "Build execution directory must be empty: " + str(scenario)
                )
        profiles = {}
        for name in names:
            if args.assemble_only:
                dest = BUILD / name / "work"
                require_generation_inputs(dest, W)
                profiles[name] = json.loads(
                    (dest / "profile-bundle.json").read_text("utf8")
                )
                continue
            dest = prepare(name)
            if args.prepare_only:
                continue
            # A formal handoff moves the generated report files to the fixed root.
            report_root = formal_work if formal_batch is not None else BUILD
            environment = scenario_environment(
                dest,
                name,
                handbook_index=(ROOT if args.profile else root) / "index.html",
                report_dir=report_root / name / "outputs",
            )
            for step in STEPS:
                stages.append(run_stage(dest, name, step, environment))
            profiles[name] = json.loads(
                (dest / "profile-bundle.json").read_text("utf8")
            )
        if args.profile or args.prepare_only:
            return 0
        packed = pack_profiles(profiles)
        initial_templates, page_templates = render_template_groups(profiles)
        complete = {
            name: {key: value for key, value in profile.items() if key != "assemblies"}
            for name, profile in profiles.items()
        }
        if (
            unpack_profiles(packed, initial_templates + "\n" + page_templates)
            != complete
        ):
            raise ValueError("Plain page templates changed report content")
        from stardew_guide.data.navigation_icons import read_icons
        from stardew_guide.render.global_controls import controls, script_source
        from stardew_guide.render.shell_page import render_shell

        scripts = "\n".join(
            (
                script_source(shell=True),
                *((W / relative).read_text("utf8") for relative in SHELL_SCRIPT_FILES),
            )
        )
        catalogue = build_catalogue(BUILD, W)
        shell = render_shell(
            module_icons=read_icons(SOURCE_W / "data_sources/icons/manifest.json"),
            template=(
                W / "pipeline/src/stardew_guide/render/templates/unified-shell.html"
            ).read_text("utf8"),
            manifest=packed,
            catalogue=catalogue,
            initial_page_templates=initial_templates,
            theme_style=(W / "web/pc/ui/tokens.css").read_text("utf8"),
            page_templates=page_templates,
            global_controls=controls(),
            base_style=(W / "web/pc/shell/report.css").read_text("utf8"),
            global_style=(W / "web/pc/shell/conditions-panel.css").read_text("utf8")
            + (W / "web/pc/ui/presentation.css").read_text("utf8")
            + (W / "web/pc/ui/dialog-chrome.css").read_text("utf8"),
            layout_style="".join(
                (W / relative).read_text("utf8") for relative in SHELL_STYLE_FILES
            )
            + (W / "web/pc/shell/layout.css").read_text("utf8")
            + (W / "web/pc/features/items/detail.css").read_text("utf8"),
            scripts=scripts,
        )
        from stardew_guide.build.validation import validate

        validation_root = BUILD / "validation"
        if not work_directory_exists(validation_root):
            validation_root.mkdir(parents=True)
        syntax_dir = Path(tempfile.mkdtemp(prefix="syntax-", dir=validation_root))
        checked_scripts = []
        validation = validate(
            profiles, shell, syntax_dir, catalogue, checked_scripts=checked_scripts
        )
        reports = read_work_reports(BUILD)
        bundles = {Path(profile) / "work/profile-bundle.json" for profile in profiles}
        work_files = {
            **reports,
            **{path: (BUILD / path).read_bytes() for path in bundles},
        }
        validation_dir = PC_FORMAL_ROOT / "validation" if formal else Path("validation")
        outputs = output_bytes(shell, validation, validation_dir)
        index = root / "index.html"
        formal_receipt = formal_work / PC_FORMAL_ACCEPTANCE_RECEIPT
        preserve_acceptance = (
            formal
            and args.assemble_only
            and preserved_formal_receipt(formal_receipt, index, outputs["index.html"])
        )
        if formal and args.assemble_only and not preserve_acceptance:
            # Invalidate old acceptance before the authority index can change.
            outputs[formal_receipt.relative_to(root).as_posix()] = receipt_bytes(
                {"status": "pending", "runId": run_id}
            )
        retire_entity_coverage = (
            formal
            and args.assemble_only
            and not preserve_acceptance
            and (BUILD / PC_ENTITY_COVERAGE_RECEIPT).is_file()
        )
        if formal_batch is not None:
            staged_work = BUILD
            try:
                published = publish_formal_build(
                    formal_work, staged_work, root, outputs, work_files
                )
            finally:
                if not staged_work.exists() and formal_work.is_dir():
                    BUILD = formal_work
                    syntax_dir = BUILD / syntax_dir.relative_to(staged_work)
                    checked_scripts = [
                        BUILD / path.relative_to(staged_work)
                        for path in checked_scripts
                    ]
        else:
            verify_work_files(BUILD, work_files)
            published = publish_outputs(root, outputs)
        report_paths = [str(BUILD / relative) for relative in reports]
        intermediate_cleanup = {"status": "failed"}
        intermediate_cleanup = clean_build_intermediates(
            ROOT,
            BUILD,
            syntax_dir,
            checked_scripts,
            root,
            outputs,
            profiles,
            reused_generation=args.assemble_only,
            outcome=intermediate_cleanup,
            retire_entity_coverage=retire_entity_coverage,
        )
        verify_work_files(BUILD, work_files)
        if formal_batch is not None:
            batch_cleanup = {"status": "failed"}
            batch_cleanup = retire_build_roots(
                ROOT, [formal_batch], [formal_work], outcome=batch_cleanup
            )
        if formal:
            if not preserve_acceptance:
                if (
                    published[-1:] != ["index.html"]
                    or index.read_bytes() != outputs["index.html"]
                ):
                    raise RuntimeError("Formal PC index failed final readback")
                write_receipt(
                    formal_receipt,
                    {
                        "schemaVersion": 1,
                        "status": "passed",
                        "scope": "local-formal-build-and-artifact-readback",
                        "batch": formal_batch.name
                        if formal_batch
                        else f"assemble-{run_id}",
                        "runId": run_id,
                        "recordedAt": datetime.now(timezone.utc).isoformat(),
                        "buildRoot": str(formal_work),
                        "index": str(index),
                        "indexBytes": len(outputs["index.html"]),
                        "readbackAllBytesEqual": True,
                        "authorityIndexLast": True,
                        "profileCount": len(bundles),
                        "reportCount": len(reports),
                    },
                )
            accepted_receipt = str(formal_receipt)
        print(
            "Built",
            len(profiles),
            "scenarios;",
            len(outputs["index.html"]),
            "bytes;",
            root / "index.html",
        )
        return 0
    except Exception as error:
        if hasattr(error, "stage_result"):
            stages.append(error.stage_result)
        if isinstance(error, PublicationError):
            published = error.updated
        cleanup = (
            batch_cleanup
            if batch_cleanup["status"] == "failed"
            else intermediate_cleanup
        )
        if cleanup["status"] == "failed":
            remaining_targets = []
            unreadable_targets = []
            for path in cleanup.get("targets", []):
                try:
                    if Path(path).exists():
                        remaining_targets.append(path)
                except OSError:
                    unreadable_targets.append(path)
            cleanup["remainingTargets"] = remaining_targets
            if unreadable_targets:
                cleanup["unreadableTargets"] = unreadable_targets
        error_record = {
            "type": type(error).__name__,
            "message": str(error),
            "pending": getattr(error, "pending", []),
        }
        raise
    finally:
        if args.prepare_only:
            mode = "prepare only"
        elif args.profile:
            mode = "single scenario"
        else:
            generation = (
                "complete same-input bundles"
                if args.assemble_only
                else "fresh explicit-input build"
            )
            mode = generation + (
                "; candidate" if args.candidate_root else "; local publication"
            )
        record = {
            "schemaVersion": 1,
            "runId": run_id,
            "startedAt": started_at,
            "finishedAt": datetime.now(timezone.utc).isoformat(),
            "elapsedSeconds": round(time.perf_counter() - timer, 3),
            "buildRoot": str(BUILD),
            "destination": str(root),
            "python": sys.version.split()[0],
            "command": [
                sys.executable,
                "-B",
                "-X",
                "utf8",
                str(ROOT / "tools/build_unified.py"),
                *sys.argv[1:],
            ],
            "mode": mode,
            "generationReused": args.assemble_only,
            "formalBatchCleanup": batch_cleanup,
            "formalAcceptanceReceipt": accepted_receipt,
            "sourceCapture": str(DATA_ROOT),
            "profiles": names if "names" in locals() else [],
            "declaredExecutionInputs": len(EXECUTION_INPUTS),
            "stages": stages,
            "updatedOutputs": published,
            "reportOutputs": report_paths,
            "authorityIndexUpdated": "index.html" in published,
            "intermediateCleanup": intermediate_cleanup,
            "validationScratch": (
                str(syntax_dir)
                if syntax_dir and intermediate_cleanup["status"] != "complete"
                else None
            ),
            "passed": error_record is None,
            "failure": error_record,
        }
        # Attempts and formal acceptance have independent lifetimes.
        if receipt_root is not None:
            write_receipt(receipt_root / "build-execution.json", record)


if __name__ == "__main__":
    raise SystemExit(main())
