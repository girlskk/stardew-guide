"""在隔离的临时工作区检验原生 PowerShell 5.1 清理契约。

逐字节复制现行维护脚本。脚本只接收测试夹具，真实缓存、历史拒绝路径和产物均不在目标中。
"""

import ctypes
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path, PureWindowsPath
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.build import cleanup

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT
SCRIPT = WORK / "tools/cleanup_workspace.ps1"
FIXTURE_ROOT = WORK / ".build/tests/workspace-maintenance/cleanup-tests"
FIXTURE_JUNCTIONS = {
    ".build/direct-link": "outside-cache",
    ".build/tree/nested-link": "outside-cache",
    "pipeline/retired-link": "pipeline/current-sources",
    "data_sources/direct-link": "outside-cache",
    "data_sources/retired-tree/nested-link": "outside-cache",
}
MANIFEST_PATH_ARRAYS = (
    "cacheTargets",
    "obsoleteFiles",
    "emptySourceDirectories",
    "retainedInputs",
    "protectedPaths",
    "excludedTargets",
)


def _reparse(path):
    return bool(
        getattr(path.lstat(), "st_file_attributes", 0)
        & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def _plain_ancestors(path):
    if any(_reparse(candidate) for candidate in (path, *path.parents)):
        raise RuntimeError("Interrupted fixture ancestor is a reparse path")


def _release_interrupted_junctions(root=FIXTURE_ROOT):
    """仅释放经验证属于本测试套件中断遗留的目录联接，保留联接指向的目标。

    普通夹具文件继续交由 schema 3 维护工具处理。移除任何联接前检查全部候选，
    遇到无法确认的情况则全部停止。
    """
    root = Path(os.path.abspath(root))
    if not root.is_relative_to(FIXTURE_ROOT):
        raise RuntimeError("Interrupted fixture root escaped the declared test root")
    if not os.path.lexists(root):
        return 0
    _plain_ancestors(root)
    if not root.is_dir():
        raise RuntimeError("Interrupted fixture root is not its declared directory")
    pending = []
    for case in sorted(root.iterdir()):
        if _reparse(case):
            raise RuntimeError("Unknown interrupted fixture root reparse path")
        if not case.is_dir():
            continue
        links, directories = [], [case]
        while directories:
            for entry in directories.pop().iterdir():
                if _reparse(entry):
                    links.append(entry)
                elif entry.is_dir():
                    directories.append(entry)
        if not links:
            continue
        if re.fullmatch(r"case-[a-z0-9_]{8}", case.name) is None:
            raise RuntimeError("Unknown interrupted fixture case name")
        _plain_ancestors(case)
        script = case / "tools/cleanup_workspace.ps1"
        manifest_path = case / ".build/maintenance/cleanup.json"
        for path in (script, manifest_path):
            if not path.is_file():
                raise RuntimeError(
                    "Interrupted fixture lacks its exact script/manifest markers"
                )
            _plain_ancestors(path)
        if script.read_bytes() != SCRIPT.read_bytes():
            raise RuntimeError(
                "Interrupted fixture script differs from the current complete tool"
            )
        manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
        if (
            type(manifest) is not dict
            or type(manifest.get("schemaVersion")) is not int
            or manifest["schemaVersion"] != 3
            or manifest.get("batch") != "cleanup-contract"
            or manifest.get("workspace") != str(case)
            or any(type(manifest.get(key)) is not list for key in MANIFEST_PATH_ARRAYS)
        ):
            raise RuntimeError("Interrupted fixture manifest ownership differs")
        for link in links:
            relative = link.relative_to(case).as_posix()
            target_relative = FIXTURE_JUNCTIONS.get(relative)
            if target_relative is None or not link.is_junction() or link.is_symlink():
                raise RuntimeError("Unknown interrupted fixture junction position/type")
            target = case / target_relative
            if not target.is_dir():
                raise RuntimeError(
                    "Interrupted fixture target is not its existing same-case directory"
                )
            _plain_ancestors(target)
            if link.resolve(strict=True) != target:
                raise RuntimeError(
                    "Interrupted fixture junction points outside its exact same-case target"
                )
            pending.append((link, target))
    for link, target in pending:
        if not link.is_junction() or link.resolve(strict=True) != target:
            raise RuntimeError("Interrupted fixture junction changed after preflight")
        os.rmdir(link)
    return len(pending)


class NativeCleanupHostResolution(unittest.TestCase):
    def test_system_root_on_another_drive(self):
        with patch.dict(os.environ, {"SystemRoot": r"R:\Windows Test"}):
            self.assertEqual(
                cleanup.native_powershell(),
                PureWindowsPath(
                    r"R:\Windows Test\System32\WindowsPowerShell\v1.0\powershell.exe"
                ),
            )

    def test_missing_or_relative_system_root_stops_before_launch(self):
        for root in (None, "", "Windows", r"\Windows", "C:Windows"):
            with (
                self.subTest(root=root),
                patch.dict(os.environ),
                patch.object(cleanup.subprocess, "run") as launch,
            ):
                if root is None:
                    os.environ.pop("SystemRoot", None)
                else:
                    os.environ["SystemRoot"] = root
                outcome = {}
                with self.assertRaisesRegex(
                    RuntimeError, "SystemRoot must be an absolute Windows directory"
                ):
                    cleanup._run_cleanup(
                        WORK, FIXTURE_ROOT / "unused.json", "test", "Plan", outcome
                    )
                self.assertEqual(outcome, {"phase": "launch-rejected", "mode": "Plan"})
                launch.assert_not_called()


@unittest.skipUnless(
    os.name == "nt", "Requires the supported Windows native PowerShell5.1 host"
)
class CleanupExecutionContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.native = cleanup.native_powershell()
        result = subprocess.run(
            [
                str(cls.native),
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "$PSVersionTable.PSVersion.ToString()",
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        if result.returncode or not result.stdout.strip().startswith("5.1."):
            raise RuntimeError(
                "Native Windows PowerShell5.1 required: "
                + result.stdout
                + result.stderr
            )
        cls.native_version = result.stdout.strip()
        cls.released_interrupted_junctions = _release_interrupted_junctions()

    def setUp(self):
        allowed = FIXTURE_ROOT.resolve()
        if not allowed.is_relative_to(WORK.resolve()) or allowed == WORK.resolve():
            raise RuntimeError("Cleanup fixture root escaped the workspace")
        allowed.mkdir(parents=True, exist_ok=True)
        if any(
            path.is_symlink() or path.is_junction()
            for path in (allowed, *allowed.parents)
        ):
            raise RuntimeError("Cleanup fixture ancestor is a reparse path")
        self.temporary = tempfile.TemporaryDirectory(prefix="case-", dir=allowed)
        self.base = Path(self.temporary.name).resolve()
        if not self.base.is_relative_to(allowed) or self.base == allowed:
            raise RuntimeError("Cleanup fixture escaped the declared test root")
        self.links = []
        self.addCleanup(self.cleanup_case)
        self.script = self.base / "tools/cleanup_workspace.ps1"
        self.script.parent.mkdir(parents=True)
        self.script.write_bytes(SCRIPT.read_bytes())
        self.manifest_path = self.base / ".build/maintenance/cleanup.json"
        self.manifest_path.parent.mkdir(parents=True)
        self.cache = self.base / ".build"
        self.good = self.write(".build/good.bin", b"keep-until-apply")

    def cleanup_case(self):
        # 目录联接作为单独的链接删除，禁止沿链接递归处理目标。
        for link in reversed(self.links):
            absolute = Path(os.path.abspath(link))
            if not absolute.is_relative_to(
                self.base
            ) or not absolute.parent.resolve().is_relative_to(self.base):
                raise RuntimeError("Refusing out-of-case junction cleanup")
            if link.is_junction():
                os.rmdir(link)
        if not self.base.resolve().is_relative_to(FIXTURE_ROOT):
            raise RuntimeError("Refusing out-of-case fixture cleanup")
        self.temporary.cleanup()

    def write(self, relative, value):
        path = self.base / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value)
        return path

    def manifest(
        self,
        cache=None,
        retained=None,
        excluded=None,
        *,
        obsolete=None,
        protected=None,
        empty_source_directories=None,
    ):
        return {
            "schemaVersion": 3,
            "workspace": str(self.base),
            "batch": "cleanup-contract",
            "cacheTargets": [] if cache is None else cache,
            "obsoleteFiles": [] if obsolete is None else obsolete,
            "emptySourceDirectories": []
            if empty_source_directories is None
            else empty_source_directories,
            "retainedInputs": [] if retained is None else retained,
            "protectedPaths": [] if protected is None else protected,
            "excludedTargets": [] if excluded is None else excluded,
        }

    def save(self, value, destination=None):
        (destination or self.manifest_path).write_text(
            json.dumps(value), encoding="utf8"
        )

    def saved(self):
        return json.loads(self.manifest_path.read_text(encoding="utf-8-sig"))

    def run_script(
        self, mode, *, expected_batch="cleanup-contract", manifest_path=None
    ):
        return subprocess.run(
            [
                str(self.native),
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(self.script),
                "-ManifestPath",
                str(manifest_path or self.manifest_path),
                "-ExpectedBatch",
                expected_batch,
                "-Mode",
                mode,
            ],
            cwd=self.base,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )

    def success(self, mode):
        result = self.run_script(mode)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return json.loads(result.stdout)

    def rejected(
        self, value, *, mode="Plan", expected_batch="cleanup-contract", message=None
    ):
        self.save(value)
        before = self.good.read_bytes()
        result = self.run_script(mode, expected_batch=expected_batch)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertEqual(
            self.good.read_bytes(),
            before,
            "All preflight checks precede every deletion",
        )
        if message:
            self.assertIn(message, result.stderr)
        return result

    def test_original_bytes_and_native_parser(self):
        self.assertEqual(self.script.read_bytes(), SCRIPT.read_bytes())
        literal = str(self.script).replace("'", "''")
        command = f"""
$taskTokens = $null
$taskErrors = $null
[void][Management.Automation.Language.Parser]::ParseFile(
    '{literal}',
    [ref]$taskTokens,
    [ref]$taskErrors
)
[pscustomobject]@{{
    version = $PSVersionTable.PSVersion.ToString()
    errors = @($taskErrors).Count
}} | ConvertTo-Json -Compress
"""
        result = subprocess.run(
            [str(self.native), "-NoProfile", "-NonInteractive", "-Command", command],
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(
            json.loads(result.stdout), {"version": self.native_version, "errors": 0}
        )

    def test_zero_targets_and_files(self):
        self.save(self.manifest())
        self.assertEqual(self.success("Plan"), {"targets": 0, "files": 0, "bytes": 0})
        self.assertEqual(self.saved()["status"], "planned")
        self.assertTrue(self.good.exists(), "Plan cannot remove an unrelated file")
        result = self.success("Apply")
        self.assertEqual(
            (
                result["eligibleRemaining"],
                result["deletedFiles"],
                result["deletedBytes"],
            ),
            (0, 0, 0),
        )
        self.assertEqual(
            self.saved()["actualDeleted"], {"targets": 0, "files": 0, "bytes": 0}
        )
        self.assertEqual(
            self.saved()["planned"],
            {"targets": 0, "files": 0, "bytes": 0},
            "Completed snapshots retain only useful totals",
        )

    def test_single_zero_byte_file_counts_as_one_file(self):
        target = self.write(".build/zero.bin", b"")
        self.save(self.manifest([".build/zero.bin"]))
        self.assertEqual(self.success("Plan"), {"targets": 1, "files": 1, "bytes": 0})
        self.assertTrue(target.exists())
        result = self.success("Apply")
        self.assertEqual((result["deletedFiles"], result["deletedBytes"]), (1, 0))
        self.assertFalse(target.exists())
        self.assertEqual(
            self.saved()["actualDeleted"], {"targets": 1, "files": 1, "bytes": 0}
        )

    def test_multiple_files_with_nested_and_dot_named_entries(self):
        self.write(".build/multiple/a.bin", b"12")
        self.write(".build/multiple/nested/b.bin", b"34567")
        self.write(".build/multiple/.empty", b"")
        self.save(self.manifest([".build/multiple"]))
        self.assertEqual(self.success("Plan"), {"targets": 1, "files": 3, "bytes": 7})
        self.assertTrue((self.cache / "multiple/nested/b.bin").exists())
        result = self.success("Apply")
        self.assertEqual(
            (
                result["eligibleRemaining"],
                result["deletedFiles"],
                result["deletedBytes"],
            ),
            (0, 3, 7),
        )
        self.assertFalse((self.cache / "multiple").exists())
        self.assertTrue(self.good.exists())

    def test_missing_target_and_empty_directory_have_exact_actual_counts(self):
        empty = self.cache / "empty"
        empty.mkdir()
        self.save(self.manifest([".build/empty", ".build/missing"]))
        self.assertEqual(self.success("Plan"), {"targets": 2, "files": 0, "bytes": 0})
        self.success("Apply")
        self.assertFalse(empty.exists())
        self.assertEqual(
            self.saved()["actualDeleted"],
            {"targets": 1, "files": 0, "bytes": 0},
            "A previously missing target was not deleted by this run",
        )

    def test_retained_and_excluded_survive_success_with_partial_handoff(self):
        keep = self.write(".build/retained.bin", b"reference")
        excluded = self.write("outputs/checks/current/excluded.bin", b"user-only")
        self.save(
            self.manifest(
                [".build/good.bin"],
                [".build/retained.bin"],
                ["outputs/checks/current/excluded.bin"],
            )
        )
        self.success("Plan")
        result = self.success("Apply")
        self.assertFalse(self.good.exists())
        self.assertEqual(keep.read_bytes(), b"reference")
        self.assertEqual(excluded.read_bytes(), b"user-only")
        self.assertEqual(
            (
                result["eligibleRemaining"],
                result["excludedRemaining"],
                result["remaining"],
                result["retained"],
                result["missingRetained"],
            ),
            (0, 1, 1, 1, 0),
        )
        self.assertEqual(self.saved()["status"], "partial")

    def test_protection_outside_paths_and_overlap_reject_before_deletion(self):
        self.write(".build/protected/keep.bin", b"keep")
        self.write(".build/excluded.bin", b"excluded")
        cases = [
            (
                [".build/good.bin", ".build/protected/keep.bin"],
                [".build/protected/keep.bin"],
                [],
                "Protected cleanup target",
            ),
            (
                [".build/good.bin", ".build/protected"],
                [".build/protected/keep.bin"],
                [],
                "Protected cleanup target",
            ),
            (
                [".build/good.bin", ".build/excluded.bin"],
                [],
                [".build/excluded.bin"],
                "Protected cleanup target",
            ),
            ([".build/good.bin", ".build"], [], [], "Outside build cache"),
            ([".build/good.bin", ".build/"], [], [], "Outside build cache"),
            ([".build/good.bin", ".build///"], [], [], "Outside build cache"),
            ([".build/good.bin", ".build\\"], [], [], "Outside build cache"),
            ([".build/good.bin", ".build\\\\"], [], [], "Outside build cache"),
            (
                [".build/good.bin", "."],
                [],
                [],
                "Expected an explicit workspace-relative path",
            ),
            (
                [".build/good.bin", ".build-other/file.bin"],
                [],
                [],
                "Outside build cache",
            ),
            (
                [".build/good.bin", "../outside.bin"],
                [],
                [],
                "Expected an explicit workspace-relative path",
            ),
            (
                [".build/good.bin", str(self.base / "absolute.bin")],
                [],
                [],
                "Expected an explicit workspace-relative path",
            ),
            (
                [".build/good.bin", ".build/good.bin"],
                [],
                [],
                "Overlapping cleanup targets",
            ),
            (
                [".build/good.bin", ".build/protected", ".build/protected/keep.bin"],
                [],
                [],
                "Overlapping cleanup targets",
            ),
            (
                [".build/good.bin", ".build/protected", ".build/protected/"],
                [],
                [],
                "Overlapping cleanup targets",
            ),
            (
                [".build/good.bin", ".build/protected", ".BUILD\\protected\\\\"],
                [],
                [],
                "Overlapping cleanup targets",
            ),
        ]
        for targets, retained, excluded, message in cases:
            with self.subTest(targets=targets, retained=retained, excluded=excluded):
                value = self.manifest(targets, retained, excluded)
                value.update(status="planned", planned={})
                self.rejected(value, mode="Apply", message=message)
        self.rejected(
            self.manifest([".build/good.bin"], [".build/missing-retained.bin"]),
            message="Missing retained input",
        )

    def test_schema_batch_workspace_and_explicit_arrays_are_required(self):
        valid = self.manifest([".build/good.bin"])
        for version in (1, 2, 4, "3", 3.0, True):
            with self.subTest(schemaVersion=version):
                self.rejected(
                    {**valid, "schemaVersion": version}, message="Wrong manifest schema"
                )
        self.rejected(
            valid, expected_batch="another-batch", message="Wrong manifest schema"
        )
        for invalid in (
            None,
            "",
            ["cleanup-contract"],
            {"batch": "cleanup-contract"},
            30,
        ):
            with self.subTest(batch=invalid):
                self.rejected(
                    {**valid, "batch": invalid}, message="Wrong manifest schema"
                )
        for invalid in (None, [str(self.base)], {"workspace": str(self.base)}, 30):
            with self.subTest(workspace=invalid):
                self.rejected(
                    {**valid, "workspace": invalid}, message="Wrong manifest schema"
                )
        self.rejected(
            {**valid, "workspace": str(self.base.parent)},
            message="Wrong manifest schema",
        )
        for field in MANIFEST_PATH_ARRAYS:
            with self.subTest(field=field):
                self.rejected(
                    {**valid, field: "not-an-array"},
                    message="Expected explicit path array",
                )
                self.rejected(
                    {**valid, field: None}, message="Expected explicit path array"
                )
                missing = dict(valid)
                del missing[field]
                self.rejected(missing)

    def test_manifest_must_live_directly_in_maintenance_and_apply_requires_plan(self):
        value = self.manifest([".build/good.bin"])
        for relative in (
            ".build/manifest.json",
            ".build/maintenance/nested/manifest.json",
            "outputs/checks/current/manifest.json",
        ):
            with self.subTest(relative=relative):
                path = self.write(relative, b"")
                self.save(value, path)
                result = self.run_script("Plan", manifest_path=path)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Manifest must be a direct file", result.stderr)
                self.assertTrue(self.good.exists())
        self.rejected(value, mode="Apply")

    def test_mobile_input_retirement_protects_current_inputs(self):
        sample = self.write(
            ".build/mobile/inputs/tmp/export-test/build/input.json", b"{}"
        )
        current = self.write(".build/mobile/inputs/current/data/catalogue.json", b"[]")
        execution = sample.parents[1]
        destination = current.parents[1]
        with self.assertRaisesRegex(ValueError, "owned export and current inputs"):
            cleanup.retire_mobile_inputs(self.base, execution.parent, destination)
        with self.assertRaisesRegex(ValueError, "owned export and current inputs"):
            cleanup.retire_mobile_inputs(self.base, execution, destination.parent)
        result = cleanup.retire_mobile_inputs(self.base, execution, destination)
        self.assertEqual(
            (result["status"], result["files"], result["bytes"]), ("complete", 1, 2)
        )
        self.assertFalse(execution.exists())
        self.assertEqual(current.read_bytes(), b"[]")
        self.assertFalse((self.base / "outputs").exists())

    def test_apply_rechecks_counts_paths_and_protection_sets(self):
        for change in (
            "additional-file",
            "file-size",
            "same-size-rename",
            "target-path",
            "retained-set",
            "excluded-set",
            "protected-set",
            "obsolete-set",
            "target-kind",
            "empty-directory",
        ):
            with self.subTest(change=change):
                prefix = ".build/change-" + change
                first = self.write(prefix + "/a.bin", b"12")
                second = self.write(prefix + "/b.bin", b"12")
                keep_a = self.write(prefix + "-keep-a.bin", b"A")
                keep_b = self.write(prefix + "-keep-b.bin", b"B")
                value = self.manifest(
                    [prefix] if change != "target-path" else [prefix + "/a.bin"],
                    [keep_a.relative_to(self.base).as_posix()],
                )
                self.save(value)
                self.success("Plan")
                planned = self.saved()
                if change == "additional-file":
                    self.write(prefix + "/added.bin", b"")
                elif change == "file-size":
                    first.write_bytes(b"123")
                elif change == "same-size-rename":
                    first.rename(first.with_name("renamed.bin"))
                elif change == "target-path":
                    planned["cacheTargets"] = [prefix + "/b.bin"]
                    self.save(planned)
                elif change == "retained-set":
                    planned["retainedInputs"] = [
                        keep_b.relative_to(self.base).as_posix()
                    ]
                    self.save(planned)
                elif change == "excluded-set":
                    planned["excludedTargets"] = [
                        "outputs/checks/current/previously-denied.bin"
                    ]
                    self.save(planned)
                elif change == "protected-set":
                    protected = self.write(
                        "pipeline/source-" + change + ".py", b"current"
                    )
                    planned["protectedPaths"] = [
                        protected.relative_to(self.base).as_posix()
                    ]
                    self.save(planned)
                elif change == "obsolete-set":
                    obsolete = self.write(
                        "outputs/checks/current/unused-" + change + ".json", b"{}"
                    )
                    planned["obsoleteFiles"] = [
                        obsolete.relative_to(self.base).as_posix()
                    ]
                    self.save(planned)
                elif change == "target-kind":
                    # 计划中缺失的缓存目标在执行前变成了空目录。
                    value = self.manifest([prefix + "/new"])
                    self.save(value)
                    self.success("Plan")
                    (self.base / prefix / "new").mkdir()
                else:
                    (self.base / prefix / "empty").mkdir()
                result = self.run_script("Apply")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(
                    "Cleanup inputs changed or were not planned", result.stderr
                )
                self.assertTrue(
                    second.exists(),
                    "A failed complete recheck cannot delete an earlier good file",
                )
                self.assertTrue(self.good.exists())

    def test_local_dependencies_are_always_protected_inside_build_cache(self):
        dependency = self.write(
            ".build/dependencies/pylibs/current.py", b"active dependency"
        )
        for target in (
            ".build/dependencies",
            ".build/dependencies/pylibs",
            ".build/dependencies/pylibs/current.py",
            ".build/dependencies/not-created",
        ):
            with self.subTest(target=target):
                self.rejected(
                    self.manifest([".build/good.bin", target]),
                    message="Protected cleanup target",
                )
                self.assertEqual(dependency.read_bytes(), b"active dependency")

    def test_mixed_cache_and_exact_obsolete_files_use_one_plan_and_result(self):
        source = self.write("pipeline/retired-source.py", b"old")
        old_result = self.write("outputs/checks/current/retired.json", b"{}")
        keep = self.write(".build/retained.bin", b"build")
        protected = self.write("data_sources/current/data.json", b"evidence")
        protected_directory = self.base / "data_sources"
        self.save(
            self.manifest(
                [".build/good.bin"],
                [".build/retained.bin"],
                obsolete=[
                    "pipeline/retired-source.py",
                    "outputs/checks/current/retired.json",
                ],
                protected=["data_sources", "data_sources/current/data.json"],
            )
        )
        expected_bytes = len(self.good.read_bytes()) + 5
        self.assertEqual(
            self.success("Plan"), {"targets": 3, "files": 3, "bytes": expected_bytes}
        )
        planned = self.saved()["planned"]
        self.assertEqual(
            [row["category"] for row in planned["targetEntries"]],
            ["cacheTargets", "obsoleteFiles", "obsoleteFiles"],
        )
        self.assertEqual(
            [row["kind"] for row in planned["targetEntries"]], ["file"] * 3
        )
        self.assertTrue(source.exists())
        self.assertTrue(old_result.exists())
        result = self.success("Apply")
        self.assertEqual(
            (
                result["deletedFiles"],
                result["deletedBytes"],
                result["retained"],
                result["protected"],
            ),
            (3, expected_bytes, 1, 2),
        )
        self.assertEqual(
            (result["missingRetained"], result["missingProtected"]), (0, 0)
        )
        self.assertFalse(source.exists())
        self.assertFalse(old_result.exists())
        self.assertEqual(keep.read_bytes(), b"build")
        self.assertEqual(protected.read_bytes(), b"evidence")
        self.assertTrue(protected_directory.is_dir())
        self.assertTrue(self.script.exists(), "The stable tool never deletes itself")
        self.assertTrue(self.manifest_path.exists())

    def test_exact_obsolete_missing_and_zero_byte_files_have_real_counts(self):
        target = self.write("pipeline/retired-zero.py", b"")
        self.save(
            self.manifest(
                obsolete=["pipeline/retired-zero.py", "pipeline/retired-missing.py"]
            )
        )
        self.assertEqual(self.success("Plan"), {"targets": 2, "files": 1, "bytes": 0})
        self.success("Apply")
        self.assertFalse(target.exists())
        self.assertEqual(
            self.saved()["actualDeleted"], {"targets": 1, "files": 1, "bytes": 0}
        )

    def test_exact_obsolete_file_named_con_uses_the_real_directory_entry(self):
        target = self.base / "CON"
        # 扩展路径只用于在隔离夹具中创建并核对该普通文件。
        literal_target = Path("\\\\?\\" + str(target))
        contents = b"search output\r\n"
        literal_target.write_bytes(contents)
        protected = self.write("console-notes.txt", b"current notes")
        self.save(
            self.manifest(
                retained=[".build/good.bin"],
                obsolete=["CON"],
                protected=["console-notes.txt"],
            )
        )

        counts = {"targets": 1, "files": 1, "bytes": len(contents)}
        self.assertEqual(self.success("Plan"), counts)
        planned = self.saved()["planned"]
        self.assertEqual(
            planned["targetEntries"],
            [{"category": "obsoleteFiles", "path": str(target), "kind": "file"}],
        )
        self.assertEqual(
            planned["fileEntries"], [{"path": str(target), "bytes": len(contents)}]
        )
        self.assertEqual(literal_target.read_bytes(), contents)

        updated_contents = contents + b"another line\r\n"
        literal_target.write_bytes(updated_contents)
        rejected = self.run_script("Apply")
        self.assertNotEqual(rejected.returncode, 0, rejected.stdout)
        self.assertIn("Cleanup inputs changed or were not planned", rejected.stderr)
        self.assertEqual(literal_target.read_bytes(), updated_contents)

        literal_target.write_bytes(contents)
        applied = self.success("Apply")
        self.assertEqual(
            (applied["deletedFiles"], applied["deletedBytes"], applied["remaining"]),
            (1, len(contents), 0),
        )
        self.assertEqual(self.saved()["actualDeleted"], counts)
        self.assertFalse(literal_target.exists())
        self.assertEqual(self.good.read_bytes(), b"keep-until-apply")
        self.assertEqual(protected.read_bytes(), b"current notes")

    def test_retired_outputs_root_removes_only_the_empty_tree(self):
        target = self.base / "outputs"
        nested = target / "checks/current"
        nested.mkdir(parents=True)
        receipt = self.write(".build/maintenance/acceptance.json", b"current")
        manifest = self.manifest(protected=[receipt.relative_to(self.base).as_posix()])
        manifest["retiredOutputDirectories"] = ["outputs"]
        self.save(manifest)

        self.assertEqual(self.success("Plan"), {"targets": 1, "files": 0, "bytes": 0})
        planned = self.saved()["planned"]
        self.assertEqual(
            planned["targetEntries"],
            [
                {
                    "category": "retiredOutputDirectories",
                    "path": str(target),
                    "kind": "directory",
                }
            ],
        )
        self.assertEqual(
            set(planned["directoryPaths"]),
            {str(target), str(nested.parent), str(nested)},
        )
        self.assertEqual(planned["fileEntries"], [])
        self.assertEqual(self.success("Apply")["deletedFiles"], 0)
        self.assertFalse(target.exists())
        self.assertEqual(receipt.read_bytes(), b"current")

    def test_retired_output_validates_scope_and_refuses_changes_after_plan(self):
        nested = self.base / "outputs/checks/current"
        nested.mkdir(parents=True)
        current = self.write(".build/maintenance/acceptance.json", b"current")
        manifest = self.manifest([".build/good.bin"])
        for option in ("outputs/checks/current", ".build/good.bin", "data_sources"):
            with self.subTest(option=option):
                manifest["retiredOutputDirectories"] = [option]
                self.rejected(manifest, message="Expected the retired outputs root")

        manifest["retiredOutputDirectories"] = ["outputs"]
        manifest["protectedPaths"] = [nested.relative_to(self.base).as_posix()]
        self.rejected(manifest, message="Protected cleanup target")

        manifest["protectedPaths"] = []
        self.save(manifest)
        self.success("Plan")
        planned = self.saved()
        late = self.write("outputs/checks/current/late.json", b"new")
        self.rejected(
            planned, mode="Apply", message="Non-directory in empty output tree"
        )
        self.assertEqual(late.read_bytes(), b"new")
        self.assertEqual(self.good.read_bytes(), b"keep-until-apply")
        self.assertEqual(current.read_bytes(), b"current")

    def test_retired_outputs_root_refuses_a_nonempty_tree(self):
        existing_report = self.write("outputs/checks/current/report.html", b"live")
        empty_sibling = self.base / "outputs/reports/vanilla"
        empty_sibling.mkdir(parents=True)
        root = self.manifest([".build/good.bin"])
        root["retiredOutputDirectories"] = ["outputs"]
        self.rejected(root, message="Non-directory in empty output tree")
        self.assertTrue(empty_sibling.is_dir())
        self.assertTrue(self.good.is_file())
        self.assertEqual(existing_report.read_bytes(), b"live")

    def test_literal_brackets_in_every_path_array_do_not_expand(self):
        cache = self.write(".build/[FTM] cache/data[1].bin", b"cache")
        obsolete = self.write("data_sources/retired/[CP] Example/data[0].json", b"old")
        cache_neighbor = self.write(".build/F cache/data1.bin", b"cache-neighbor")
        file_neighbor = self.write(
            "data_sources/retired/[CP] Example/data0.json", b"file-neighbor"
        )
        retained = self.write(".build/[CP] keep.bin", b"retained")
        protected = self.write(
            "data_sources/current/[CP] Protected/data[2].json", b"protected"
        )
        excluded = self.write("data_sources/[FTM] waiting.json", b"excluded")
        empty_source = self.base / "data_sources/[CP] Retired tree"
        nested_source = empty_source / "maps/[FTM] region"
        nested_source.mkdir(parents=True)
        source_neighbor = self.write(
            "data_sources/C Retired tree/maps/evidence.json", b"active-data"
        )
        value = self.manifest(
            [".build/[FTM] cache"],
            [".build/[CP] keep.bin"],
            ["data_sources/[FTM] waiting.json"],
            obsolete=["data_sources/retired/[CP] Example/data[0].json"],
            protected=["data_sources/current/[CP] Protected"],
            empty_source_directories=["data_sources/[CP] Retired tree"],
        )
        self.save(value)
        self.assertEqual(self.success("Plan"), {"targets": 3, "files": 2, "bytes": 8})
        planned = self.saved()["planned"]
        self.assertEqual(
            {row["path"] for row in planned["fileEntries"]}, {str(cache), str(obsolete)}
        )
        self.assertIn(
            {
                "category": "emptySourceDirectories",
                "path": str(empty_source),
                "kind": "directory",
            },
            planned["targetEntries"],
        )
        expected_directories = {
            str(empty_source),
            str(nested_source.parent),
            str(nested_source),
        }
        self.assertLessEqual(expected_directories, set(planned["directoryPaths"]))
        self.assertTrue(nested_source.is_dir())
        self.assertEqual(planned["retainedPaths"], [str(retained)])
        self.assertEqual(planned["protectedPaths"], [str(protected.parent)])
        self.assertEqual(planned["excludedPaths"], [str(excluded)])
        result = self.success("Apply")
        self.assertEqual(
            (
                result["deletedFiles"],
                result["deletedBytes"],
                result["eligibleRemaining"],
            ),
            (2, 8, 0),
        )
        self.assertEqual(
            (
                result["missingRetained"],
                result["missingProtected"],
                result["excludedRemaining"],
            ),
            (0, 0, 1),
        )
        self.assertFalse(cache.exists())
        self.assertFalse(obsolete.exists())
        self.assertFalse(empty_source.exists())
        self.assertEqual(
            self.saved()["actualDeleted"], {"targets": 3, "files": 2, "bytes": 8}
        )
        for target, expected in (
            (cache_neighbor, b"cache-neighbor"),
            (file_neighbor, b"file-neighbor"),
            (source_neighbor, b"active-data"),
            (retained, b"retained"),
            (protected, b"protected"),
            (excluded, b"excluded"),
        ):
            self.assertEqual(target.read_bytes(), expected)
        self.assertTrue(self.good.exists())

    def test_literal_brackets_do_not_allow_wildcards_ads_or_outside_cache_directories(
        self,
    ):
        obsolete = self.write("data_sources/retired/[CP] Example/data[0].json", b"old")
        for token in ("data*.json", "data?.json", "data[0].json:stream"):
            with self.subTest(token=token, category="obsoleteFiles"):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"],
                        obsolete=["data_sources/retired/[CP] Example/" + token],
                    ),
                    message="Expected an explicit workspace-relative path",
                )
                self.assertEqual(obsolete.read_bytes(), b"old")
            with self.subTest(token=token, category="cacheTargets"):
                self.rejected(
                    self.manifest([".build/good.bin", ".build/[CP] Example/" + token]),
                    message="Expected an explicit workspace-relative path",
                )
        self.rejected(
            self.manifest(
                [".build/good.bin"], obsolete=["data_sources/retired/[CP] Example"]
            ),
            message="Expected an exact obsolete file",
        )
        self.rejected(
            self.manifest([".build/good.bin", "data_sources/retired/[CP] Example"]),
            message="Outside build cache",
        )
        self.assertEqual(obsolete.read_bytes(), b"old")

    def test_empty_source_targets_require_an_exact_unprotected_source_child(self):
        root = self.base / "data_sources/retired"
        nested = root / "maps"
        nested.mkdir(parents=True)
        other_directory = self.base / "pipeline/retired"
        other_directory.mkdir(parents=True)
        file_target = self.write("data_sources/ordinary.json", b"current")
        for invalid, message in (
            ("data_sources", "Expected a direct data_sources child directory"),
            (
                "data_sources/retired/maps",
                "Expected a direct data_sources child directory",
            ),
            ("pipeline/retired", "Expected a direct data_sources child directory"),
            (".build/good.bin", "Expected a direct data_sources child directory"),
            ("data_sources/ordinary.json", "Expected an empty source directory"),
            ("data_sources/ret*", "Expected an explicit workspace-relative path"),
            (
                "data_sources/retired:stream",
                "Expected an explicit workspace-relative path",
            ),
        ):
            with self.subTest(target=invalid):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"], empty_source_directories=[invalid]
                    ),
                    message=message,
                )
                self.assertTrue(nested.is_dir())
                self.assertEqual(file_target.read_bytes(), b"current")
        for protections in (
            {"protected": ["data_sources"]},
            {"protected": ["data_sources/retired/maps"]},
            {"excluded": ["data_sources/retired"]},
        ):
            with self.subTest(protections=protections):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"],
                        empty_source_directories=["data_sources/retired"],
                        **protections,
                    ),
                    message="Protected cleanup target",
                )
        self.rejected(
            self.manifest(
                [".build/good.bin"],
                empty_source_directories=[
                    "data_sources/retired",
                    "DATA_SOURCES/RETIRED/",
                ],
            ),
            message="Overlapping cleanup targets",
        )
        self.rejected(
            self.manifest(
                [".build/good.bin"],
                obsolete=["data_sources/retired/gone.json"],
                empty_source_directories=["data_sources/retired"],
            ),
            message="Overlapping cleanup targets",
        )
        self.assertTrue(nested.is_dir())

    def test_empty_source_target_with_nested_file_is_rejected_even_when_hidden(self):
        source_file = self.write("data_sources/retired/maps/evidence.json", b"evidence")
        value = self.manifest(
            [".build/good.bin"], empty_source_directories=["data_sources/retired"]
        )
        self.rejected(value, message="Non-directory in empty source tree")
        self.assertEqual(source_file.read_bytes(), b"evidence")
        self.assertTrue(
            ctypes.windll.kernel32.SetFileAttributesW(
                str(source_file), stat.FILE_ATTRIBUTE_HIDDEN
            )
        )
        self.assertTrue(
            source_file.stat().st_file_attributes & stat.FILE_ATTRIBUTE_HIDDEN
        )
        self.rejected(value, message="Non-directory in empty source tree")
        self.assertEqual(source_file.read_bytes(), b"evidence")

    def test_empty_source_apply_rechecks_scope_and_directory_shape(self):
        for change in ("target-path", "nested-directory", "nested-file"):
            with self.subTest(change=change):
                relative = "data_sources/retired-" + change
                nested = self.base / relative / "maps"
                nested.mkdir(parents=True)
                self.save(
                    self.manifest(
                        [".build/good.bin"], empty_source_directories=[relative]
                    )
                )
                self.success("Plan")
                expected_message = "Cleanup inputs changed or were not planned"
                if change == "target-path":
                    replacement = relative + "-alternate"
                    (self.base / replacement / "maps").mkdir(parents=True)
                    planned = self.saved()
                    planned["emptySourceDirectories"] = [replacement]
                    self.save(planned)
                elif change == "nested-directory":
                    nested.rename(nested.with_name("renamed-maps"))
                else:
                    source_file = self.write(relative + "/maps/new.json", b"evidence")
                    expected_message = "Non-directory in empty source tree"
                before = self.good.read_bytes()
                result = self.run_script("Apply")
                self.assertNotEqual(result.returncode, 0, result.stdout)
                self.assertIn(expected_message, result.stderr)
                self.assertEqual(self.good.read_bytes(), before)
                self.assertTrue((self.base / relative).is_dir())
                if change == "nested-file":
                    self.assertEqual(source_file.read_bytes(), b"evidence")

    def test_later_invalid_obsolete_target_preserves_all_earlier_targets(self):
        obsolete = self.write("pipeline/retired.py", b"obsolete")
        directory = self.base / "outputs/checks/current/retired-dir"
        directory.mkdir(parents=True)
        for last, message in (
            (str(directory.relative_to(self.base)), "Expected an exact obsolete file"),
            (".build/good.bin", "Obsolete file cannot be a build cache path"),
            (".build", "Obsolete file cannot be a build cache path"),
            ("../outside.txt", "Expected an explicit workspace-relative path"),
            ("pipeline/retired.py", "Overlapping cleanup targets"),
            ("PIPELINE/RETIRED.PY", "Overlapping cleanup targets"),
            ("pipeline/file*", "Expected an explicit workspace-relative path"),
            (
                "pipeline/retired.py:stream",
                "Expected an explicit workspace-relative path",
            ),
            ("pipeline/retired.py.", "Expected an explicit workspace-relative path"),
            ("pipeline/retired.py ", "Expected an explicit workspace-relative path"),
            (
                "pipeline\\..\\outside.txt",
                "Expected an explicit workspace-relative path",
            ),
        ):
            with self.subTest(last=last):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"], obsolete=["pipeline/retired.py", last]
                    ),
                    message=message,
                )
                self.assertEqual(obsolete.read_bytes(), b"obsolete")

    def test_builtin_and_explicit_protections_apply_to_obsolete_files(self):
        for relative in (
            "index.html",
            ".git/config",
            ".codex/config.toml",
            "data_sources/evidence.json",
        ):
            self.write(relative, b"protected")
        targets = (
            "index.html",
            ".git/config",
            ".codex/config.toml",
            "tools/cleanup_workspace.ps1",
            "data_sources/evidence.json",
        )
        for target in targets:
            with self.subTest(target=target):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"],
                        obsolete=[target],
                        protected=["data_sources"],
                    ),
                    message="Protected cleanup target",
                )
        for cache in (".build/maintenance", ".build/maintenance/cleanup.json"):
            with self.subTest(cache=cache):
                self.rejected(
                    self.manifest([cache]), message="Protected cleanup target"
                )
        self.rejected(
            self.manifest([".build/good.bin"], protected=["pipeline/missing-source"]),
            message="Missing protected path",
        )
        excluded = self.write("pipeline/excluded.py", b"denied")
        self.rejected(
            self.manifest(
                [".build/good.bin"],
                excluded=["pipeline/excluded.py"],
                obsolete=["pipeline/excluded.py"],
            ),
            message="Protected cleanup target",
        )
        self.assertEqual(excluded.read_bytes(), b"denied")

    def test_retired_report_copies_are_exact_files_and_formal_reports_survive(self):
        names = (
            "星露谷Mod四季收益排名.md",
            "星露谷Mod收益全表.html",
            "星露谷Mod收益分析.md",
            "星露谷Mod鱼类价格.html",
            "星露谷Mod鱼类价格.md",
            "星露谷四季加工优先级.html",
        )
        retired = [
            self.write(f"outputs/reports/{profile}/{name}", b"retired")
            for profile in ("vanilla", "modded")
            for name in names
        ]
        current = [
            self.write(f".build/pc/current/{profile}/outputs/current.html", b"current")
            for profile in ("vanilla", "modded")
        ]
        for report in current:
            for path in (report, report.parent, report.parent / "not-created.html"):
                with self.subTest(path=path):
                    self.rejected(
                        self.manifest(
                            [".build/good.bin", path.relative_to(self.base).as_posix()]
                        ),
                        message="Protected cleanup target",
                    )
        self.rejected(
            self.manifest([".build/pc/current"]),
            message="Protected cleanup target",
        )
        self.rejected(
            self.manifest(obsolete=["outputs/reports/vanilla"]),
            message="Expected an exact obsolete file",
        )
        self.assertTrue(all(path.is_file() for path in retired))
        self.save(
            self.manifest(
                obsolete=[path.relative_to(self.base).as_posix() for path in retired]
            )
        )
        self.assertEqual(
            self.success("Plan"), {"targets": 12, "files": 12, "bytes": 84}
        )
        planned = self.saved()["planned"]
        self.assertEqual(len(planned["builtInProtectedPaths"]), 9)
        self.assertEqual(
            [row["kind"] for row in planned["targetEntries"]], ["file"] * 12
        )
        self.assertTrue(
            all(path.is_file() for path in retired),
            "Plan keeps every exact retired report",
        )
        result = self.success("Apply")
        self.assertEqual(
            (result["deletedFiles"], result["deletedBytes"], result["remaining"]),
            (12, 84, 0),
        )
        self.assertTrue(all(not path.exists() for path in retired))
        self.assertTrue(all(path.read_bytes() == b"current" for path in current))
        self.assertTrue(self.good.is_file())

    def test_obsolete_apply_rechecks_file_length_type_and_protection(self):
        for change in ("length", "directory", "protected", "excluded", "category"):
            with self.subTest(change=change):
                relative = "pipeline/retired-" + change + ".py"
                target = self.write(relative, b"12")
                self.save(self.manifest([".build/good.bin"], obsolete=[relative]))
                self.success("Plan")
                planned = self.saved()
                if change == "length":
                    target.write_bytes(b"123")
                elif change == "directory":
                    target.unlink()
                    target.mkdir()
                elif change == "protected":
                    planned["protectedPaths"] = [relative]
                    self.save(planned)
                elif change == "excluded":
                    planned["excludedTargets"] = [relative]
                    self.save(planned)
                else:
                    planned["cacheTargets"].append(relative)
                    planned["obsoleteFiles"] = []
                    self.save(planned)
                result = self.run_script("Apply")
                self.assertNotEqual(result.returncode, 0, result.stdout)
                self.assertTrue(self.good.exists())
                self.assertTrue(target.exists())

    def test_filesystem_failure_stops_before_the_next_target_and_records_actual_deletions(
        self,
    ):
        locked = self.write("pipeline/retired-locked.py", b"locked")
        last = self.write("pipeline/retired-last.py", b"last")
        first_bytes = len(self.good.read_bytes())
        self.save(
            self.manifest(
                [".build/good.bin"],
                obsolete=["pipeline/retired-locked.py", "pipeline/retired-last.py"],
            )
        )
        self.success("Plan")
        with locked.open("rb"):
            result = self.run_script("Apply")
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertFalse(
            self.good.exists(),
            "Earlier successful work is counted rather than claimed rolled back",
        )
        self.assertEqual(locked.read_bytes(), b"locked")
        self.assertEqual(
            last.read_bytes(),
            b"last",
            "No deletion follows the first filesystem failure",
        )
        saved = self.saved()
        self.assertEqual(saved["status"], "partial")
        self.assertEqual(
            saved["actualDeleted"], {"targets": 1, "files": 1, "bytes": first_bytes}
        )
        self.assertEqual(saved["execution"]["eligibleRemaining"], 2)
        self.assertEqual(saved["execution"]["errors"][0]["phase"], "filesystem")
        self.assertEqual(len(saved["execution"]["errors"]), 1)
        self.assertEqual(
            saved["excludedTargets"],
            [],
            "The engine does not change authorization or retry exclusions",
        )
        self.assertEqual(set(saved["planned"]), {"targets", "files", "bytes"})

    @unittest.skipUnless(shutil.which("pwsh"), "PowerShell7 is not installed")
    def test_powershell7_cannot_run_the_cleanup_engine(self):
        self.save(self.manifest([".build/good.bin"]))
        result = subprocess.run(
            [
                shutil.which("pwsh"),
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(self.script),
                "-ManifestPath",
                str(self.manifest_path),
                "-ExpectedBatch",
                "cleanup-contract",
                "-Mode",
                "Plan",
            ],
            cwd=self.base,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Native Windows PowerShell5.1 required", result.stderr)
        self.assertTrue(self.good.exists())

    def junction(self, relative, target, *, external_case=None):
        link = self.base / relative
        link.parent.mkdir(parents=True, exist_ok=True)
        scope = self.base if external_case is None else Path(external_case)
        if scope != self.base:
            if (
                scope.parent != self.base.parent
                or re.fullmatch(r"case-[a-z0-9_]{8}", scope.name) is None
            ):
                raise RuntimeError(
                    "External junction fixture is not an isolated sibling test case"
                )
            _plain_ancestors(scope)
        if not link.parent.resolve().is_relative_to(
            self.base
        ) or not target.resolve().is_relative_to(scope):
            raise RuntimeError("Junction fixture escaped the isolated workspace")

        def quote(value):
            return "'" + str(value).replace("'", "''") + "'"

        command = (
            "New-Item -ItemType Junction -Path "
            + quote(link)
            + " -Target "
            + quote(target)
            + " | Out-Null"
        )
        self.links.append(link)
        result = subprocess.run(
            [str(self.native), "-NoProfile", "-NonInteractive", "-Command", command],
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue(link.is_junction())
        return link

    def test_target_ancestor_and_descendant_junctions_are_rejected(self):
        outside = self.base / "outside-cache"
        outside.mkdir()
        sentinel = self.write("outside-cache/sentinel.bin", b"untouched")
        direct = self.junction(".build/direct-link", outside)
        nested = self.junction(".build/tree/nested-link", outside)
        for target in (
            direct.relative_to(self.base).as_posix(),
            direct.relative_to(self.base).as_posix() + "/sentinel.bin",
            nested.parent.relative_to(self.base).as_posix(),
        ):
            with self.subTest(target=target):
                value = self.manifest([".build/good.bin", target])
                value.update(status="planned", planned={})
                self.rejected(value, mode="Apply")
                self.assertEqual(sentinel.read_bytes(), b"untouched")

    def test_obsolete_and_protection_junctions_reject_before_any_deletion(self):
        destination = self.base / "pipeline/current-sources"
        destination.mkdir(parents=True)
        sentinel = self.write("pipeline/current-sources/sentinel.py", b"current")
        link = self.junction("pipeline/retired-link", destination)
        relative = (link / "sentinel.py").relative_to(self.base).as_posix()
        for value in (
            self.manifest([".build/good.bin"], obsolete=[relative]),
            self.manifest([".build/good.bin"], protected=[relative]),
            self.manifest([".build/good.bin"], excluded=[relative]),
        ):
            with self.subTest(value=value):
                self.rejected(value, message="Reparse path")
                self.assertEqual(sentinel.read_bytes(), b"current")

    def test_empty_source_target_and_nested_junctions_reject_before_any_deletion(self):
        sentinel = self.write("outside-cache/sentinel.bin", b"untouched")
        self.save(self.manifest())
        direct = self.junction("data_sources/direct-link", sentinel.parent)
        nested = self.junction("data_sources/retired-tree/nested-link", sentinel.parent)
        for target, message in (
            ("data_sources/direct-link", "Reparse path"),
            ("data_sources/retired-tree", "Unexpected cleanup descendant"),
        ):
            with self.subTest(target=target):
                self.rejected(
                    self.manifest(
                        [".build/good.bin"], empty_source_directories=[target]
                    ),
                    message=message,
                )
                self.assertTrue(direct.is_junction())
                self.assertTrue(nested.is_junction())
                self.assertEqual(sentinel.read_bytes(), b"untouched")

    def test_interrupted_own_junction_release_keeps_target_and_regular_files(self):
        self.save(self.manifest())
        destination = self.base / "pipeline/current-sources"
        destination.mkdir(parents=True)
        sentinel = self.write("pipeline/current-sources/sentinel.py", b"current")
        link = self.junction("pipeline/retired-link", destination)
        before = self.good.read_bytes()
        self.assertEqual(_release_interrupted_junctions(), 1)
        self.assertFalse(os.path.lexists(link))
        self.assertEqual(sentinel.read_bytes(), b"current")
        self.assertEqual(self.good.read_bytes(), before)
        self.assertTrue(destination.is_dir())
        self.assertTrue(self.script.is_file())
        self.assertTrue(self.manifest_path.is_file())

    def test_interrupted_forged_markers_reject_before_releasing_any_link(self):
        destination = self.base / "pipeline/current-sources"
        destination.mkdir(parents=True)
        sentinel = self.write("pipeline/current-sources/sentinel.py", b"current")
        link = self.junction("pipeline/retired-link", destination)
        self.save({**self.manifest(), "batch": "forged-cleanup"})
        with self.assertRaisesRegex(RuntimeError, "manifest ownership differs"):
            _release_interrupted_junctions()
        self.assertTrue(link.is_junction())
        self.assertEqual(sentinel.read_bytes(), b"current")
        self.assertEqual(self.good.read_bytes(), b"keep-until-apply")
        self.save(self.manifest())
        original = self.script.read_bytes()
        self.script.write_bytes(original + b"\n# forged marker\n")
        with self.assertRaisesRegex(RuntimeError, "script differs"):
            _release_interrupted_junctions()
        self.assertTrue(link.is_junction())
        self.assertEqual(sentinel.read_bytes(), b"current")
        self.assertEqual(self.good.read_bytes(), b"keep-until-apply")

    def test_interrupted_outside_case_target_rejects_before_earlier_own_link(self):
        self.save(self.manifest())
        destination = self.base / "pipeline/current-sources"
        destination.mkdir(parents=True)
        self.write("pipeline/current-sources/sentinel.py", b"current")
        outside = self.base / "outside-cache"
        outside.mkdir()
        sentinel = self.write("outside-cache/sentinel.bin", b"untouched")
        valid = self.junction(".build/direct-link", outside)
        with tempfile.TemporaryDirectory(prefix="case-", dir=FIXTURE_ROOT) as sibling:
            foreign = Path(sibling)
            foreign_sentinel = foreign / "sentinel.bin"
            foreign_sentinel.write_bytes(b"foreign-untouched")
            forged = self.junction(
                "pipeline/retired-link", foreign, external_case=foreign
            )
            with self.assertRaisesRegex(
                RuntimeError, "outside its exact same-case target"
            ):
                _release_interrupted_junctions()
            self.assertTrue(
                valid.is_junction(),
                "All candidates are checked before the first link release",
            )
            self.assertTrue(forged.is_junction())
            self.assertEqual(foreign_sentinel.read_bytes(), b"foreign-untouched")
            self.assertEqual(sentinel.read_bytes(), b"untouched")
            self.assertEqual(self.good.read_bytes(), b"keep-until-apply")


if __name__ == "__main__":
    unittest.main(verbosity=2)
