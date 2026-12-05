"""Check declared maintenance dependencies without installing or generating.

Tools layer: explicit configuration and installed dependency metadata in,
compact JSON and a meaningful exit code out. No product, game, DOM view or
historical result imports. Python 3.12 is the bootstrap interpreter; modes
select only their actual dependencies. All probes are offline. A legacy DOM
bundle uses recorded vendor provenance and an API probe, not a claim of live
upstream integrity verification. R2 will replace that fallback with npm.
"""

from __future__ import annotations

import argparse
import importlib.metadata
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules from the checkout.
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT


def arguments(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    for mode in ("build", "sources", "browser", "legacy-dom"):
        parser.add_argument(
            "--" + mode,
            action="store_true",
            help="Check this dependency scope; no modes means --build.",
        )
    for name, help_text in (
        ("node", "Node executable; otherwise STARDEW_GUIDE_NODE, then PATH."),
        (
            "pylibs",
            (
                "Python package directory; otherwise STARDEW_GUIDE_PYLIBS, then "
                ".build/dependencies/pylibs and interpreter packages."
            ),
        ),
        (
            "playwright",
            (
                "Installed package directory; otherwise "
                "STARDEW_GUIDE_PLAYWRIGHT, then project/Node-adjacent "
                "node_modules."
            ),
        ),
        (
            "basichtml",
            (
                "Installed package directory; otherwise STARDEW_GUIDE_BASICHTML, "
                "then project/Node-adjacent node_modules."
            ),
        ),
        (
            "chrome",
            (
                "Windows Google Chrome executable; otherwise "
                "STARDEW_GUIDE_CHROME, then standard installation paths."
            ),
        ),
    ):
        parser.add_argument("--" + name, help=help_text)
    return parser.parse_args(argv)


def selected(value, variable):
    if value is not None:
        if not value.strip():
            raise ValueError("Empty configuration argument for " + variable)
        return value, "argument"
    if variable in os.environ:
        if not os.environ[variable].strip():
            raise ValueError("Empty configuration environment variable: " + variable)
        return os.environ[variable], variable
    return None, "discovery"


def executable(value):
    candidate = Path(value).expanduser()
    if candidate.is_file():
        return candidate.resolve()
    found = (
        shutil.which(value)
        if value and not any(separator in value for separator in ("/", "\\"))
        else None
    )
    if found:
        return Path(found).resolve()
    raise FileNotFoundError("Executable not found: " + str(value))


def node_path(args):
    value, origin = selected(args.node, "STARDEW_GUIDE_NODE")
    return executable(value if value is not None else "node"), origin


def run_json(command, env=None):
    result = subprocess.run(
        command, capture_output=True, text=True, encoding="utf8", env=env, timeout=30
    )
    if result.returncode:
        raise RuntimeError(
            (result.stderr or result.stdout).strip()
            or "Dependency probe returned nonzero"
        )
    return json.loads(result.stdout.strip())


def node_version(node):
    probe = run_json(
        [
            str(node),
            "-e",
            "process.stdout.write(JSON.stringify({version:process.version,executable:process.execPath}))",
        ]
    )
    if not re.fullmatch(r"v24\.\d+\.\d+", probe["version"]):
        raise ValueError("Node 24 required; found " + probe["version"])
    return probe


def declared_python(scope):
    filename = (
        "requirements-build.txt" if scope == "build" else "requirements-sources.txt"
    )
    result = []
    for line in (ROOT / filename).read_text("utf8").splitlines():
        if line.strip() and not line.lstrip().startswith("#"):
            name, version = line.strip().split("==")
            result.append((name, version))
    return result


def distribution_in_directory(name, directory):
    """An explicit package directory cannot use another installation's metadata."""
    normalized = re.sub(r"[-_.]+", "-", name).lower()
    matches = [
        distribution
        for distribution in importlib.metadata.distributions(path=[str(directory)])
        if re.sub(r"[-_.]+", "-", distribution.metadata.get("Name", "")).lower()
        == normalized
    ]
    if not matches:
        raise importlib.metadata.PackageNotFoundError(
            name + " in configured directory " + str(directory)
        )
    if len(matches) != 1:
        raise ValueError(
            "Multiple declared package metadata entries for "
            + name
            + " in "
            + str(directory)
        )
    return matches[0]


def python_packages(args, scopes):
    value, origin = selected(args.pylibs, "STARDEW_GUIDE_PYLIBS")
    directory = (
        Path(value).expanduser().resolve()
        if value is not None
        else WORK / ".build/dependencies/pylibs"
    )
    if value is not None and not directory.is_dir():
        raise FileNotFoundError("Python package directory not found: " + str(directory))
    if directory.is_dir():
        sys.path.insert(0, str(directory))
    rows = []
    for scope in scopes:
        for name, expected in declared_python(scope):
            distribution = (
                distribution_in_directory(name, directory)
                if value is not None
                else importlib.metadata.distribution(name)
            )
            if distribution.version != expected:
                raise ValueError(
                    name + " expected " + expected + "; found " + distribution.version
                )
            metadata_root = Path(distribution.locate_file("")).resolve()
            if value is not None and not metadata_root.is_relative_to(directory):
                raise ValueError(
                    name
                    + " metadata is outside configured directory: "
                    + str(metadata_root)
                )
            module = {"pythonnet": "pythonnet", "clr_loader": "clr_loader"}.get(
                name, name
            )
            specification = importlib.util.find_spec(module)
            if specification is None:
                raise ModuleNotFoundError(
                    "Declared package has no importable module: " + module
                )
            if not isinstance(specification.origin, str) or specification.origin in (
                "built-in",
                "frozen",
            ):
                raise ValueError(
                    "Declared package has no verifiable module path: " + module
                )
            module_path = Path(specification.origin).resolve()
            if value is not None and not module_path.is_relative_to(directory):
                raise ValueError(
                    name
                    + " module is outside configured directory: "
                    + str(module_path)
                )
            if not module_path.is_relative_to(metadata_root):
                raise ValueError(
                    name
                    + " module and version metadata belong to different installations: "
                    + str(module_path)
                    + " versus "
                    + str(metadata_root)
                )
            rows.append(
                {
                    "scope": scope,
                    "name": name,
                    "version": distribution.version,
                    "module": str(module_path),
                    "metadata": str(metadata_root),
                }
            )
    return {"selection": origin, "directory": str(directory), "packages": rows}


def package_path(args, name, node, allow_absent=False):
    value, origin = selected(getattr(args, name), "STARDEW_GUIDE_" + name.upper())
    if value is not None:
        candidate = Path(value).expanduser().resolve()
        if not (candidate / "package.json").is_file():
            raise FileNotFoundError(name + " package.json not found: " + str(candidate))
        return candidate, origin
    candidates = [
        ROOT / "node_modules" / name,
        node.parent / "node_modules" / name,
        node.parent.parent / "node_modules" / name,
    ]
    for candidate in candidates:
        if (candidate / "package.json").is_file():
            return candidate.resolve(), "discovery"
    if allow_absent:
        return None, "legacy-single-file"
    raise FileNotFoundError(
        name
        + " is not installed; declare --"
        + name
        + " or install package.json dependencies"
    )


def package_metadata(directory, name):
    expected = json.loads((ROOT / "package.json").read_text("utf8"))["devDependencies"][
        name
    ]
    metadata = json.loads((directory / "package.json").read_text("utf8"))
    if metadata.get("name") != name or metadata.get("version") != expected:
        raise ValueError(
            name
            + " expected "
            + expected
            + "; found "
            + str(metadata.get("name"))
            + " "
            + str(metadata.get("version"))
        )
    return expected


def playwright_probe(args, node):
    directory, origin = package_path(args, "playwright", node)
    version = package_metadata(directory, "playwright")
    run_json(
        [
            str(node),
            "-e",
            """
const playwright = require(process.argv[1]);
if (typeof playwright.chromium?.launch !== "function") {
  throw Error("Invalid Playwright API");
}
process.stdout.write(JSON.stringify({ available: true }));
""",
            str(directory),
        ]
    )
    return {"selection": origin, "directory": str(directory), "version": version}


def chrome_probe(args):
    value, origin = selected(args.chrome, "STARDEW_GUIDE_CHROME")
    if value is None:
        candidates = [
            Path(os.environ.get(variable, "")) / suffix
            for variable, suffix in (
                ("PROGRAMFILES", "Google/Chrome/Application/chrome.exe"),
                ("PROGRAMFILES(X86)", "Google/Chrome/Application/chrome.exe"),
                ("LOCALAPPDATA", "Google/Chrome/Application/chrome.exe"),
            )
            if os.environ.get(variable)
        ]
        candidate = next(
            (path.resolve() for path in candidates if path.is_file()), None
        )
        if candidate is None:
            raise FileNotFoundError(
                "Windows Google Chrome not found; declare --chrome or STARDEW_GUIDE_CHROME"
            )
    else:
        candidate = executable(value)
    if sys.platform != "win32":
        raise RuntimeError("Browser acceptance scope is Windows Google Chrome")
    powershell = shutil.which("powershell.exe") or shutil.which("pwsh")
    if powershell is None:
        raise FileNotFoundError(
            "PowerShell is required to read Chrome executable metadata without launching it"
        )
    env = dict(os.environ, STARDEW_GUIDE_PROBE_FILE=str(candidate))
    metadata = run_json(
        [
            powershell,
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "[Diagnostics.FileVersionInfo]::GetVersionInfo($env:STARDEW_GUIDE_PROBE_FILE) | "
            "Select-Object ProductName,ProductVersion | "
            "ConvertTo-Json -Compress",
        ],
        env,
    )
    if metadata.get("ProductName") != "Google Chrome" or not re.fullmatch(
        r"\d+\.\d+\.\d+\.\d+", metadata.get("ProductVersion", "")
    ):
        raise ValueError("Not a versioned Google Chrome executable: " + str(candidate))
    return {
        "selection": origin,
        "executable": str(candidate),
        "version": metadata["ProductVersion"],
    }


def legacy_dom_probe(args, node):
    directory, origin = package_path(args, "basichtml", node, allow_absent=True)
    legacy = WORK / ".build/dependencies/html-qa/basichtml.cjs"
    if directory is not None:
        version = package_metadata(directory, "basichtml")
        published = (directory / "web.js").read_bytes()
        target = directory / "web.js"
        if legacy.is_file() and legacy.read_bytes() != published:
            raise ValueError(
                (
                    "Existing basichtml.cjs differs from declared basichtml web.js; "
                    "legacy checks still consume it"
                )
            )
        verification = (
            "installed package metadata and web.js; legacy bytes compared when present"
        )
        version_source = "installed package metadata"
    else:
        declaration = json.loads((ROOT / "package.json").read_text("utf8"))
        record = declaration.get("stardewGuide", {}).get("vendoredDom", {})
        version = record.get("version")
        if (
            version != declaration["devDependencies"]["basichtml"]
            or record.get("path") != ".build/dependencies/html-qa/basichtml.cjs"
            or not record.get("origin")
            or not record.get("verification")
        ):
            raise ValueError(
                "Legacy basichtml requires matching project recorded vendor provenance"
            )
        if not legacy.is_file():
            raise FileNotFoundError(
                "No declared basichtml installation or existing legacy bundle: "
                + str(legacy)
            )
        target = legacy
        verification = (
            "recorded path/version, existing file and basicHTML API; no "
            "upstream verification in this probe"
        )
        version_source = "project recorded vendor provenance"
    run_json(
        [
            str(node),
            "-e",
            """
require(process.argv[1]);
const api = global.basicHTML;
if (typeof api?.init !== "function") {
  throw Error("Invalid basicHTML API");
}

const document = api.init().document;
if (document.createElement("table").tagName.toLowerCase() !== "table") {
  throw Error("Invalid basicHTML document");
}
process.stdout.write(JSON.stringify({ available: true }));
""",
            str(target),
        ]
    )
    return {
        "selection": origin,
        "path": str(target),
        "version": version,
        "versionSource": version_source,
        "verification": verification,
    }


def check(args):
    modes = [
        name
        for name in ("build", "sources", "browser", "legacy_dom")
        if getattr(args, name)
    ] or ["build"]
    report = {
        "schemaVersion": 1,
        "modes": [name.replace("_", "-") for name in modes],
        "python": {
            "executable": sys.executable,
            "version": ".".join(map(str, sys.version_info[:3])),
        },
        "checks": [],
        "status": "passed",
    }

    def inspect(name, action):
        try:
            report["checks"].append({"name": name, "status": "passed", **action()})
        except Exception as error:
            report["checks"].append(
                {"name": name, "status": "failed", "error": str(error)}
            )
            report["status"] = "failed"

    def python_version():
        if sys.version_info[:2] != (3, 12):
            raise ValueError("Python 3.12 required")
        return {}

    inspect("python", python_version)
    scopes = [mode for mode in modes if mode in ("build", "sources")]
    if scopes:
        inspect("python-packages", lambda: python_packages(args, scopes))
    if any(mode in modes for mode in ("build", "browser", "legacy_dom")):
        try:
            node, origin = node_path(args)
            probe = node_version(node)
            report["checks"].append(
                {"name": "node", "status": "passed", "selection": origin, **probe}
            )
        except Exception as error:
            report["checks"].append(
                {"name": "node", "status": "failed", "error": str(error)}
            )
            report["status"] = "failed"
            for mode in ("browser", "legacy_dom"):
                if mode in modes:
                    report["checks"].append(
                        {
                            "name": mode.replace("_", "-"),
                            "status": "not-run",
                            "reason": "Node dependency failed",
                        }
                    )
            return report
        if "browser" in modes:
            inspect("playwright", lambda: playwright_probe(args, node))
            inspect("chrome", lambda: chrome_probe(args))
        if "legacy_dom" in modes:
            inspect("basichtml", lambda: legacy_dom_probe(args, node))
    return report


def main(argv=None):
    report = check(arguments(argv))
    print(json.dumps(report, ensure_ascii=False, separators=(",", ":")))
    return 0 if report["status"] == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
