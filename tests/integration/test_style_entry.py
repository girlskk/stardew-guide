"""Regression checks for scope, write opt-in and failure propagation."""

import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools/checks"))
import check_style as style  # noqa: E402


class StyleEntryTests(unittest.TestCase):
    def test_maintained_sources_and_exclusions(self):
        selected = set(style.select_files([]))
        self.assertIn(style.ROOT / "web/mobile/src/index.html", selected)
        self.assertIn(style.ROOT / "tools/checks/check_style.py", selected)
        self.assertTrue(any(p.name.endswith(".d.mts") for p in selected))
        for name in (
            "index.html",
            "package-lock.json",
            ".build",
            "outputs",
            "data_sources",
        ):
            with self.subTest(name=name):
                self.assertFalse(
                    any(p.is_relative_to(style.ROOT / name) for p in selected)
                )

    def test_write_requires_explicit_scope_and_validates_all_paths_first(self):
        with patch.object(style, "invoke") as invoke, redirect_stderr(StringIO()):
            for paths in ([], ["package.json", "index.html"]):
                with patch.object(sys, "argv", ["check_style", "--write", *paths]):
                    with self.assertRaises(SystemExit) as error:
                        style.main()
                    self.assertEqual(error.exception.code, 2)
            invoke.assert_not_called()

    def test_failure_does_not_skip_other_tools_or_write_sources(self):
        args = [
            "check_style",
            "tools/checks/check_style.py",
            "web/mobile/src/index.html",
        ]
        with (
            patch.object(sys, "argv", args),
            patch.object(style, "invoke", side_effect=[False, True, True]) as invoke,
            redirect_stdout(StringIO()),
        ):
            self.assertEqual(style.main(), 1)
        commands = [call.args[1] for call in invoke.call_args_list]
        self.assertIn("--check", commands[0])
        self.assertIn("check", commands[1])
        self.assertIn("tools/checks/check_template_style.py", commands[2])

    def test_batches_preserve_all_paths(self):
        paths = ["a" * 15000, "b" * 15000, "c"]
        self.assertEqual(list(style.batches(paths)), [paths[:1], paths[1:]])


if __name__ == "__main__":
    unittest.main()
