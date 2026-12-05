"""Retire generated outputs and consumed staging files via native cleanup."""

import json
import os
import stat
import subprocess
import tempfile
from pathlib import Path, PureWindowsPath
from uuid import uuid4

from stardew_guide.build.inputs import (
    PC_ENTITY_COVERAGE_RECEIPT,
    PC_TEMP_ROOT,
    REPORT_FILES,
)

MAINTENANCE_ROOT = Path(".build/maintenance")
RENDERED_INTERMEDIATES = (
    "rendered-crop-view.json",
    "rendered-fish-view.json",
    "rendered-profile.json",
)


def native_powershell():
    """Locate the native Windows PowerShell host under the installed system root."""
    system_root = PureWindowsPath(os.environ.get("SystemRoot", ""))
    if not system_root.is_absolute():
        raise OSError("SystemRoot must be an absolute Windows directory")
    return system_root / "System32/WindowsPowerShell/v1.0/powershell.exe"


def _run_cleanup(workspace, manifest, batch, mode, outcome):
    outcome["phase"] = mode.lower()
    try:
        result = subprocess.run(
            [
                str(native_powershell()),
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(workspace / "tools/cleanup_workspace.ps1"),
                "-ManifestPath",
                str(manifest),
                "-ExpectedBatch",
                batch,
                "-Mode",
                mode,
            ],
            cwd=workspace,
            capture_output=True,
            text=True,
            errors="replace",
        )
    except OSError as error:
        outcome["phase"] = "launch-rejected"
        outcome["mode"] = mode
        raise RuntimeError(
            f"Workspace cleanup could not start {mode}: {error}"
        ) from error
    if result.returncode:
        try:
            record = json.loads(manifest.read_text("utf-8-sig"))
        except (OSError, ValueError):
            record = {}
        for field in ("execution", "actualDeleted"):
            if field in record:
                outcome[field] = record[field]
        detail = "\n".join(
            part.strip() for part in (result.stdout, result.stderr) if part.strip()
        )
        raise RuntimeError(f"Workspace cleanup {mode} failed: {detail}")
    return json.loads(manifest.read_text("utf-8-sig"))


def clean_build_intermediates(
    workspace,
    build,
    syntax_dir,
    checked_scripts,
    destination,
    outputs,
    profiles,
    *,
    reused_generation,
    outcome,
    retire_entity_coverage=False,
):
    if not build.is_relative_to(workspace / ".build"):
        return {
            "status": "skipped",
            "reason": "build root is outside the workspace .build",
        }
    if os.name != "nt":
        return {"status": "skipped", "reason": "native Windows cleanup is unavailable"}

    works = [build / name / "work" for name in profiles]
    rendered = (
        []
        if reused_generation
        else [work / name for work in works for name in RENDERED_INTERMEDIATES]
    )
    if retire_entity_coverage:
        rendered.append(build / PC_ENTITY_COVERAGE_RECEIPT)
    retained = [work / "profile-bundle.json" for work in works]
    published = [destination / path for path in outputs]
    protected = [
        build / name / "outputs" / filename
        for name in profiles
        for filename in REPORT_FILES
    ]
    protected.extend(
        path for work in works for path in sorted(work.glob("unified-*.html"))
    )
    protected.extend(path for path in published if path.is_relative_to(workspace))

    expected_targets = {path: "file" for path in rendered}
    expected_targets[syntax_dir] = "directory"
    batch = "pc-build-intermediates-" + uuid4().hex
    outcome.update(
        phase="preflight", batch=batch, targets=[str(path) for path in expected_targets]
    )
    expected_files = {
        path: path.stat().st_size for path in [*rendered, *checked_scripts]
    }
    result = _apply_cleanup(
        workspace,
        expected_targets,
        expected_files,
        {syntax_dir},
        retained,
        protected,
        outcome,
    )
    for relative, content in outputs.items():
        if (destination / relative).read_bytes() != content:
            raise RuntimeError(
                f"PC intermediate cleanup changed a delivered output: {relative}"
            )
    return result


def _ordinary_item(path):
    info = path.lstat()
    if stat.S_ISLNK(info.st_mode) or (
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    ):
        raise ValueError(f"Workspace cleanup path contains a link: {path}")
    return info


def prepare_capture_cleanup(workspace, input_path):
    """Validate the literal path of an explicitly consumed capture before import."""
    if os.name != "nt":
        raise ValueError("Consuming a capture requires native Windows cleanup")
    workspace = Path(workspace).resolve()
    root = workspace / ".build/source-capture"
    path = Path(input_path).absolute()
    if path == root or not path.is_relative_to(root):
        raise ValueError("--consume-input requires a file inside .build/source-capture")
    if any(
        part.endswith((".", " "))
        or any(character in ':*?"<>|' or ord(character) < 32 for character in part)
        for part in path.relative_to(workspace).parts
    ):
        raise ValueError(f"Expected a literal Windows capture path: {path}")
    if not stat.S_ISREG(_ordinary_item(path).st_mode):
        raise ValueError(f"Expected a regular capture file: {path}")
    for parent in path.parents:
        if not stat.S_ISDIR(_ordinary_item(parent).st_mode):
            raise ValueError(f"Expected a regular capture parent: {parent}")
        if parent == workspace:
            break
    tool = workspace / "tools/cleanup_workspace.ps1"
    if not stat.S_ISDIR(_ordinary_item(tool.parent).st_mode) or not stat.S_ISREG(
        _ordinary_item(tool).st_mode
    ):
        raise ValueError(f"Expected the native workspace cleanup tool: {tool}")
    return path


def retire_consumed_source_file(workspace, staged, original_bytes, *, verify_published):
    """After import, retire exactly the staged file whose bytes were consumed."""
    workspace = Path(workspace).resolve()
    staged = Path(staged)
    outcome = {
        "status": "failed",
        "phase": "preflight",
        "batch": "consumed-source-capture-" + uuid4().hex,
        "targets": [str(staged)],
    }

    def confirm_capture():
        verify_published()
        if prepare_capture_cleanup(workspace, staged).read_bytes() != original_bytes:
            raise RuntimeError(f"Staged capture changed since import: {staged}")

    try:
        confirm_capture()
        result = _apply_cleanup(
            workspace,
            {staged: "file"},
            {staged: len(original_bytes)},
            set(),
            [],
            [workspace / "data_sources"],
            outcome,
            before_apply=confirm_capture,
        )
        if not staged.parent.is_dir():
            raise RuntimeError(f"Capture directory disappeared: {staged.parent}")
    except (KeyError, OSError, RuntimeError, ValueError) as error:
        return {**outcome, "input": str(staged), "error": str(error)}
    return {**result, "input": str(staged)}


def retire_build_roots(workspace, roots, protected, *, outcome=None):
    """Retire only complete, invocation-owned batches inside the PC temporary root."""
    roots = tuple(roots)
    temp_root = workspace / PC_TEMP_ROOT
    if not roots or any(
        root.parent != temp_root or not root.name.startswith(("accept-", "formal-"))
        for root in roots
    ):
        raise ValueError(
            "PC cleanup requires named batches inside the managed temporary root"
        )
    return _retire_build_batches(
        workspace,
        roots,
        protected,
        batch_prefix="pc-build-batches-",
        outcome=outcome,
    )


def retire_mobile_inputs(workspace, execution, output):
    """Retire the execution copy of one completed mobile input export."""
    inputs = workspace / ".build/mobile/inputs"
    if (
        execution.parent != inputs / "tmp"
        or not execution.name.startswith("export-")
        or output != inputs / "current"
    ):
        raise ValueError("Mobile cleanup requires an owned export and current inputs")
    return _retire_build_batches(
        workspace, (execution,), [output], batch_prefix="mobile-input-export-"
    )


def _retire_build_batches(workspace, roots, protected, *, batch_prefix, outcome=None):
    if os.name != "nt":
        return {"status": "skipped", "reason": "native Windows cleanup is unavailable"}
    if outcome is None:
        outcome = {"status": "failed"}
    outcome.update(
        phase="preflight",
        batch=batch_prefix + uuid4().hex,
        targets=[str(root) for root in roots],
    )
    for root in roots:
        for parent in root.parents:
            if not stat.S_ISDIR(_ordinary_item(parent).st_mode):
                raise ValueError(f"Expected an ordinary build cleanup parent: {parent}")
            if parent == workspace:
                break
    files = {}
    directories = set()
    pending = list(roots)
    while pending:
        path = pending.pop()
        info = _ordinary_item(path)
        if stat.S_ISDIR(info.st_mode):
            directories.add(path)
            pending.extend(path.iterdir())
        elif stat.S_ISREG(info.st_mode) and path not in roots:
            files[path] = info.st_size
        else:
            raise ValueError(f"Unexpected build cleanup entry: {path}")
    return _apply_cleanup(
        workspace,
        dict.fromkeys(roots, "directory"),
        files,
        directories,
        [],
        protected,
        outcome,
    )


def _apply_cleanup(
    workspace,
    expected_targets,
    expected_files,
    expected_dirs,
    retained,
    protected,
    outcome,
    *,
    before_apply=None,
):
    batch = outcome["batch"]
    expected_preserved = {path: path.stat().st_size for path in [*retained, *protected]}
    manifest = {
        "schemaVersion": 3,
        "workspace": str(workspace),
        "batch": batch,
        "cacheTargets": [str(path.relative_to(workspace)) for path in expected_targets],
        "obsoleteFiles": [],
        "emptySourceDirectories": [],
        "retainedInputs": [str(path.relative_to(workspace)) for path in retained],
        "protectedPaths": [str(path.relative_to(workspace)) for path in protected],
        "excludedTargets": [],
    }
    maintenance = workspace / MAINTENANCE_ROOT
    if not stat.S_ISDIR(_ordinary_item(maintenance.parent).st_mode):
        raise ValueError(f"Expected an ordinary build directory: {maintenance.parent}")
    maintenance.mkdir(exist_ok=True)
    if not stat.S_ISDIR(_ordinary_item(maintenance).st_mode):
        raise ValueError(f"Expected an ordinary maintenance directory: {maintenance}")
    # The temporary file belongs to this call. The native tool owns all deletions
    # from the build tree, and the build receipt only retains the outcome.
    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf8",
        dir=maintenance,
        prefix=".workspace-cleanup-",
        delete_on_close=False,
    ) as temporary:
        json.dump(manifest, temporary, ensure_ascii=False)
        manifest_path = Path(temporary.name)
        temporary.close()
        result = _run_cleanup(workspace, manifest_path, batch, "Plan", outcome)
        plan = result["planned"]
        target_entries = {
            Path(entry["path"]): (entry["kind"], entry["category"])
            for entry in plan["targetEntries"]
        }
        file_entries = {
            Path(entry["path"]): entry["bytes"] for entry in plan["fileEntries"]
        }
        if (
            result["batch"] != batch
            or result["status"] != "planned"
            or target_entries
            != {path: (kind, "cacheTargets") for path, kind in expected_targets.items()}
            or file_entries != expected_files
            or {Path(path) for path in plan["directoryPaths"]} != expected_dirs
            or {Path(path) for path in plan["retainedPaths"]} != set(retained)
            or {Path(path) for path in plan["protectedPaths"]} != set(protected)
            or plan["excludedPaths"]
        ):
            raise RuntimeError(f"Workspace cleanup Plan changed: {outcome['targets']}")
        if before_apply is not None:
            outcome["phase"] = "pre-apply"
            before_apply()
        result = _run_cleanup(workspace, manifest_path, batch, "Apply", outcome)
    outcome.update(phase="verify", actualDeleted=result["actualDeleted"])
    expected_deleted = {
        "targets": len(expected_targets),
        "files": len(expected_files),
        "bytes": sum(expected_files.values()),
    }
    if (
        result["batch"] != batch
        or result["status"] != "complete"
        or result["actualDeleted"] != expected_deleted
        or any(path.exists() for path in expected_targets)
    ):
        raise RuntimeError(
            f"Workspace cleanup Apply verification failed: {outcome['targets']}"
        )
    for path, size in expected_preserved.items():
        if path.stat().st_size != size:
            raise RuntimeError(f"Workspace cleanup changed a retained input: {path}")
    return {"status": "complete", "batch": batch, **expected_deleted}
