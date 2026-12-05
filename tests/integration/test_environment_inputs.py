"""Configuration and failure tests for the maintenance-only dependency probe.

Small temporary metadata fixtures have independent expected versions. No game,
dependency installation, browser launch, project artifacts or network access.
"""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "tools/checks/check_environment.py"
specification = importlib.util.spec_from_file_location("environment_probe", SCRIPT)
probe = importlib.util.module_from_spec(specification)
specification.loader.exec_module(probe)


class EnvironmentInputs(unittest.TestCase):
    def test_default_selects_only_build_scope(self):
        with (
            patch.object(
                probe, "python_packages", return_value={"packages": []}
            ) as python,
            patch.object(probe, "node_path", return_value=(Path("node"), "discovery")),
            patch.object(probe, "node_version", return_value={"version": "v26.14.0"}),
            patch.object(probe, "chrome_probe") as chrome,
        ):
            result = probe.check(probe.arguments([]))
        self.assertEqual(result["modes"], ["build"])
        python.assert_called_once()
        chrome.assert_not_called()

    def test_explicit_node_wins_over_environment(self):
        with tempfile.TemporaryDirectory() as temporary:
            explicit = Path(temporary) / "explicit.exe"
            environment = Path(temporary) / "environment.exe"
            explicit.touch()
            environment.touch()
            with patch.dict(os.environ, {"STARDEW_GUIDE_NODE": str(environment)}):
                actual, origin = probe.node_path(
                    probe.arguments(["--node", str(explicit)])
                )
            self.assertEqual(actual, explicit.resolve())
            self.assertEqual(origin, "argument")

    def test_environment_node_wins_over_path_discovery(self):
        with tempfile.TemporaryDirectory() as temporary:
            environment = Path(temporary) / "environment.exe"
            environment.touch()
            with (
                patch.dict(os.environ, {"STARDEW_GUIDE_NODE": str(environment)}),
                patch.object(
                    probe.shutil,
                    "which",
                    side_effect=AssertionError("PATH must not override environment"),
                ),
            ):
                actual, origin = probe.node_path(probe.arguments([]))
            self.assertEqual(actual, environment.resolve())
            self.assertEqual(origin, "STARDEW_GUIDE_NODE")

    def test_bad_explicit_node_does_not_fall_back(self):
        with (
            patch.dict(os.environ, {"STARDEW_GUIDE_NODE": sys.executable}),
            patch.object(
                probe.shutil,
                "which",
                side_effect=AssertionError("No fallback for invalid explicit path"),
            ),
        ):
            with self.assertRaisesRegex(FileNotFoundError, "Executable not found"):
                probe.node_path(probe.arguments(["--node", "missing/deliberately.exe"]))

    def test_missing_node_reports_downstream_not_run_and_nonzero(self):
        with patch.object(
            probe, "node_path", side_effect=FileNotFoundError("Node missing")
        ):
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                status = probe.main(["--browser"])
        self.assertEqual(status, 1)
        result = json.loads(output.getvalue())
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["checks"][-1]["status"], "not-run")
        self.assertEqual(result["checks"][-2]["error"], "Node missing")

    def test_wrong_node_major_is_rejected(self):
        with patch.object(probe, "run_json", return_value={"version": "v24.22.2"}):
            with self.assertRaisesRegex(ValueError, "Node 26 required"):
                probe.node_version(Path("node"))

    def test_chrome_discovery_uses_windows_installation_roots(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            program_files = root / "Programs"
            user_data = root / "User applications"
            relative_executable = Path("Google/Chrome/Application/chrome.exe")
            system_chrome = program_files / relative_executable
            user_chrome = user_data / relative_executable
            with patch.dict(
                os.environ,
                {
                    "PROGRAMFILES": str(program_files),
                    "PROGRAMFILES(X86)": str(root / "Programs (x86)"),
                    "LOCALAPPDATA": str(user_data),
                },
            ):
                user_chrome.parent.mkdir(parents=True)
                user_chrome.touch()
                self.assertEqual(probe.discover_installed_chrome(), user_chrome)

                system_chrome.parent.mkdir(parents=True)
                system_chrome.touch()
                self.assertEqual(probe.discover_installed_chrome(), system_chrome)

    def test_missing_python_package_is_not_success(self):
        with patch.object(
            probe.importlib.metadata,
            "distribution",
            side_effect=probe.importlib.metadata.PackageNotFoundError("json5"),
        ):
            with self.assertRaises(probe.importlib.metadata.PackageNotFoundError):
                probe.python_packages(probe.arguments([]), ["build"])

    def test_wrong_python_package_version_is_rejected(self):
        class Distribution:
            version = "0.9.0"

        with patch.object(
            probe.importlib.metadata, "distribution", return_value=Distribution()
        ):
            with self.assertRaisesRegex(
                ValueError, "json5 expected 0.15.0; found 0.9.0"
            ):
                probe.python_packages(probe.arguments([]), ["build"])

    def test_empty_cli_configuration_does_not_become_discovery_or_cwd(self):
        for name, operation in self.configuration_operations().items():
            for value in ("", "   "):
                with self.subTest(name=name, value=value):
                    with self.assertRaisesRegex(
                        ValueError, "Empty configuration argument"
                    ):
                        operation(probe.arguments(["--" + name, value]))

    def test_empty_environment_configuration_does_not_become_discovery_or_cwd(self):
        for name, operation in self.configuration_operations().items():
            for value in ("", "   "):
                with (
                    self.subTest(name=name, value=value),
                    patch.dict(os.environ, {"STARDEW_GUIDE_" + name.upper(): value}),
                ):
                    with self.assertRaisesRegex(
                        ValueError, "Empty configuration environment variable"
                    ):
                        operation(probe.arguments([]))

    @staticmethod
    def configuration_operations():
        return {
            "node": probe.node_path,
            "pylibs": lambda args: probe.python_packages(args, ["build"]),
            "playwright": lambda args: probe.package_path(
                args, "playwright", Path(sys.executable)
            ),
            "basichtml": lambda args: probe.package_path(
                args, "basichtml", Path(sys.executable), allow_absent=True
            ),
            "chrome": probe.chrome_probe,
        }

    @staticmethod
    def fixture_distribution(directory):
        """Version metadata fixture; no third-party package is installed or loaded."""
        metadata = directory / "json5-0.15.0.dist-info"
        metadata.mkdir(parents=True)
        (metadata / "METADATA").write_text(
            "Metadata-Version: 2.1\nName: json5\nVersion: 0.15.0\n", "utf8"
        )
        return probe.importlib.metadata.PathDistribution(metadata)

    def test_explicit_python_directory_without_package_never_uses_interpreter_fallback(
        self,
    ):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            for origin in ("argument", "environment"):
                with (
                    self.subTest(origin=origin),
                    patch.object(probe.sys, "path", list(sys.path)),
                    patch.object(
                        probe.importlib.metadata,
                        "distribution",
                        side_effect=AssertionError("No interpreter fallback"),
                    ),
                    patch.dict(os.environ, {"STARDEW_GUIDE_PYLIBS": str(directory)}),
                ):
                    args = probe.arguments(
                        ["--pylibs", str(directory)] if origin == "argument" else []
                    )
                    with self.assertRaisesRegex(
                        probe.importlib.metadata.PackageNotFoundError,
                        "configured directory",
                    ):
                        probe.python_packages(args, ["build"])

    def test_expected_metadata_without_local_module_does_not_validate_another_installation(
        self,
    ):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "selected"
            self.fixture_distribution(directory)
            other_module = Path(temporary) / "other-install/json5/__init__.py"
            with (
                patch.object(probe.sys, "path", list(sys.path)),
                patch.object(
                    probe.importlib.util,
                    "find_spec",
                    return_value=SimpleNamespace(origin=str(other_module)),
                ),
            ):
                with self.assertRaisesRegex(
                    ValueError, "module is outside configured directory"
                ):
                    probe.python_packages(
                        probe.arguments(["--pylibs", str(directory)]), ["build"]
                    )

    def test_explicit_python_directory_rejects_external_metadata(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "selected"
            directory.mkdir()
            outside = self.fixture_distribution(Path(temporary) / "other-install")
            with (
                patch.object(probe.sys, "path", list(sys.path)),
                patch.object(
                    probe.importlib.metadata, "distributions", return_value=[outside]
                ),
            ):
                with self.assertRaisesRegex(
                    ValueError, "metadata is outside configured directory"
                ):
                    probe.python_packages(
                        probe.arguments(["--pylibs", str(directory)]), ["build"]
                    )

    def test_discovery_rejects_expected_metadata_with_module_from_different_installation(
        self,
    ):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "metadata-install"
            distribution = self.fixture_distribution(directory)
            other_module = Path(temporary) / "actual-install/json5/__init__.py"
            with (
                patch.dict(os.environ, {}, clear=True),
                patch.object(probe.sys, "path", list(sys.path)),
                patch.object(
                    probe.importlib.metadata, "distribution", return_value=distribution
                ),
                patch.object(
                    probe.importlib.util,
                    "find_spec",
                    return_value=SimpleNamespace(origin=str(other_module)),
                ),
            ):
                with self.assertRaisesRegex(ValueError, "different installations"):
                    probe.python_packages(probe.arguments([]), ["build"])

    def test_explicit_python_directory_accepts_matching_metadata_and_module(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            self.fixture_distribution(directory)
            module = directory / "json5/__init__.py"
            with (
                patch.object(probe.sys, "path", list(sys.path)),
                patch.object(
                    probe.importlib.util,
                    "find_spec",
                    return_value=SimpleNamespace(origin=str(module)),
                ),
            ):
                result = probe.python_packages(
                    probe.arguments(["--pylibs", str(directory)]), ["build"]
                )
            self.assertEqual(result["selection"], "argument")
            self.assertEqual(result["packages"][0]["version"], "0.15.0")
            self.assertEqual(
                result["packages"][0]["metadata"], str(directory.resolve())
            )

    def test_discovery_accepts_interpreter_fallback_when_metadata_and_module_match(
        self,
    ):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "interpreter-packages"
            distribution = self.fixture_distribution(directory)
            module = directory / "json5/__init__.py"
            with (
                patch.dict(os.environ, {}, clear=True),
                patch.object(probe.sys, "path", list(sys.path)),
                patch.object(probe, "WORK", Path(temporary) / "no-vendor"),
                patch.object(
                    probe.importlib.metadata, "distribution", return_value=distribution
                ),
                patch.object(
                    probe.importlib.util,
                    "find_spec",
                    return_value=SimpleNamespace(origin=str(module)),
                ),
            ):
                result = probe.python_packages(probe.arguments([]), ["build"])
            self.assertEqual(result["selection"], "discovery")
            self.assertEqual(
                result["packages"][0]["metadata"], str(directory.resolve())
            )

    def test_explicit_missing_package_does_not_use_vendor_fallback(self):
        with patch.dict(
            os.environ,
            {"STARDEW_GUIDE_BASICHTML": str(ROOT / ".build/dependencies/html-qa")},
        ):
            with self.assertRaisesRegex(
                FileNotFoundError, "basichtml package.json not found"
            ):
                probe.package_path(
                    probe.arguments(["--basichtml", "missing/package"]),
                    "basichtml",
                    Path(sys.executable),
                    allow_absent=True,
                )

    def test_wrong_package_metadata_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            (folder / "package.json").write_text(
                json.dumps({"name": "basichtml", "version": "2.4.8"}), "utf8"
            )
            with self.assertRaisesRegex(ValueError, "basichtml expected 2.4.9"):
                probe.package_metadata(folder, "basichtml")

    def test_unregistered_legacy_bundle_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            (folder / "package.json").write_text(
                json.dumps({"devDependencies": {"basichtml": "2.4.9"}}), "utf8"
            )
            with (
                patch.object(probe, "ROOT", folder),
                patch.object(
                    probe, "package_path", return_value=(None, "legacy-single-file")
                ),
            ):
                with self.assertRaisesRegex(
                    ValueError, "matching project recorded vendor provenance"
                ):
                    probe.legacy_dom_probe(
                        probe.arguments(["--legacy-dom"]), Path(sys.executable)
                    )

    def test_help_works_without_game_or_dependencies(self):
        environment = dict(
            os.environ,
            STARDEW_GUIDE_NODE="missing/node",
            STARDEW_GUIDE_PYLIBS="missing/pylibs",
            STARDEW_GUIDE_PLAYWRIGHT="missing/playwright",
        )
        result = subprocess.run(
            [sys.executable, "-B", "-X", "utf8", str(SCRIPT), "--help"],
            capture_output=True,
            text=True,
            encoding="utf8",
            env=environment,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--legacy-dom", result.stdout)
        self.assertIn("--sources", result.stdout)


if __name__ == "__main__":
    unittest.main()
