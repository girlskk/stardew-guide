"""Run repository formatters and linters on maintained files, never build outputs."""

import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUFF = ROOT / ".build/dependencies/style-python/bin/ruff.exe"
PYTHON = {".py", ".pyi"}
SCRIPT = {".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"}
STYLES = {".css", ".scss"}
POWERSHELL = {".ps1", ".psm1", ".psd1"}
PRETTIER = SCRIPT | STYLES | {".json"}
SUPPORTED = PYTHON | PRETTIER | POWERSHELL | {".html"}
SKIP = {
    ".build",
    ".git",
    ".swc",
    ".venv",
    "node_modules",
    "__pycache__",
    "outputs",
    "data_sources",
}
ROOTS = ("pipeline", "web", "tools", "tests")


def maintained_files():
    for path in ROOT.iterdir():
        if (
            path.is_file()
            and path.suffix in SUPPORTED
            and path.suffix != ".html"
            and path.name != "package-lock.json"
        ):
            yield path

    for folder in ROOTS:
        for directory, folders, files in os.walk(ROOT / folder):
            folders[:] = [
                name
                for name in folders
                if name not in SKIP and not (Path(directory) / name).is_junction()
            ]
            for name in files:
                path = Path(directory) / name
                if path.suffix in SUPPORTED and name != "package-lock.json":
                    yield path


def select_files(requested):
    allowed = {p for p in maintained_files() if p.resolve() == p}
    if not requested:
        return sorted(allowed)

    selected = set()
    for name in requested:
        path = (ROOT / name).resolve()
        matches = {p for p in allowed if p.is_relative_to(path)}
        if not matches:
            raise ValueError(f"No maintained source selected: {name}")
        selected.update(matches)
    return sorted(selected)


def batches(paths):
    # Stay below the Windows process command-line limit, including quoting.
    batch = []
    size = 0
    for path in paths:
        if size + len(path) + 3 > 24000 and batch:
            yield batch
            batch = []
            size = 0
        batch.append(path)
        size += len(path) + 3
    if batch:
        yield batch


def invoke(label, command, verbose):
    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except OSError as error:
        print(f"FAIL {label}: {error} (see docs/development/setup.md)")
        return False

    lines = result.stdout.splitlines()
    if not verbose and len(lines) > 18:
        lines = [*lines[:12], "... use --verbose for all diagnostics ...", *lines[-5:]]
    print("\n".join(lines))
    print(f"{'FAIL' if result.returncode else 'PASS'} {label}", flush=True)
    return result.returncode == 0


def review_width(paths, verbose):
    count = 0
    for path in paths:
        for number, line in enumerate(
            path.read_text(encoding="utf-8-sig").splitlines(), 1
        ):
            width = len(line)
            if width > 120:
                count += 1
                if verbose or count <= 5:
                    print(
                        f"Review {path.relative_to(ROOT)}:{number} ({width} characters)"
                    )
    print(
        f"Review only: {count} lines over 120 characters. Check visual width separately."
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write",
        action="store_true",
        help="Format explicitly named files or directories, then check.",
    )
    parser.add_argument("--verbose", action="store_true", help="Print all diagnostics.")
    parser.add_argument(
        "paths",
        nargs="*",
        help="Repository-relative files or directories. Default: check all.",
    )
    args = parser.parse_args()
    if args.write and not args.paths:
        parser.error("--write requires explicit paths")

    try:
        files = select_files(args.paths)
    except ValueError as error:
        parser.error(str(error))
    if not files:
        parser.error("No maintained source files found")

    print(f"Selected {len(files)} maintained files", flush=True)
    results = []

    def run(label, extensions, command):
        paths = [
            p.relative_to(ROOT).as_posix() for p in files if p.suffix in extensions
        ]
        for batch in batches(paths):
            results.append(
                invoke(f"{label} ({len(batch)})", [*command, *batch], args.verbose)
            )

    prettier = ["node", "node_modules/prettier/bin/prettier.cjs"]
    powershell = [
        "pwsh",
        "-NoProfile",
        "-NonInteractive",
        "-File",
        "tools/checks/check_powershell.ps1",
    ]
    if args.write:
        run("Ruff format", PYTHON, [RUFF, "format"])
        run("Prettier write", PRETTIER, [*prettier, "--write"])
        run("PowerShell format", POWERSHELL, [*powershell, "-Write"])

    run(
        "Ruff format", PYTHON, [RUFF, "format", "--check", "--output-format", "concise"]
    )
    run("Ruff lint", PYTHON, [RUFF, "check", "--output-format", "concise"])
    run("Prettier", PRETTIER, [*prettier, "--check"])
    run(
        "ESLint",
        SCRIPT,
        [
            "node",
            "node_modules/eslint/bin/eslint.js",
            "--max-warnings",
            "0",
        ],
    )
    run("Stylelint", STYLES, ["node", "node_modules/stylelint/bin/stylelint.mjs"])
    run("PowerShell", POWERSHELL, powershell)
    run(
        "HTML templates (check only)",
        {".html"},
        [sys.executable, "-B", "-X", "utf8", "tools/checks/check_template_style.py"],
    )

    if any(p.suffix in {".ts", ".tsx", ".mts", ".cts"} for p in files):
        results.append(
            invoke(
                "TypeScript (mobile tsconfig scope)",
                [
                    "node",
                    "node_modules/typescript/bin/tsc",
                    "-p",
                    "web/mobile/tsconfig.json",
                    "--noEmit",
                ],
                args.verbose,
            )
        )

    review_width(files, args.verbose)
    failed = results.count(False)
    print(
        f"{len(results) - failed} passed, {failed} failed. See docs/development/testing.md."
    )
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())
