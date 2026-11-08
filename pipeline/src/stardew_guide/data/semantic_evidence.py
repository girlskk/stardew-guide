"""Read declared C# rule evidence by stable ID from an explicit source root.

Layer: data adaptation. Inputs: the work source root, evidence ID and optional
symbol. Outputs: captured bytes, UTF-8 text, or a package-relative source ref.
Dependencies: Python standard library and semantic-evidence/manifest.json.
The adapter does not collect data, inspect the environment, or use old paths.
"""
from __future__ import annotations

import json
from pathlib import Path, PurePosixPath
import re


PACKAGE_PATH = PurePosixPath("data_sources/semantic-evidence")


def _declared_entries(source_root: Path) -> tuple[Path, dict[str, dict]]:
    source_root = Path(source_root).resolve()
    package_root = (source_root / Path(PACKAGE_PATH)).resolve()
    if not package_root.is_relative_to(source_root):
        raise ValueError(f"Semantic evidence package is outside source root: {package_root}")
    manifest_path = package_root / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(
            f"Missing semantic evidence manifest: {manifest_path}; provide the declared "
            "evidence package. Normal builds do not collect or recreate it."
        )
    if not manifest_path.resolve().is_relative_to(package_root):
        raise ValueError(f"Semantic evidence manifest is outside package: {manifest_path}")
    try:
        manifest = json.loads(manifest_path.read_text("utf-8-sig"))
    except (ValueError, UnicodeError) as error:
        raise ValueError(f"Invalid semantic evidence manifest: {manifest_path}: {error}") from error
    if not isinstance(manifest, dict) or type(manifest.get("schemaVersion")) is not int or manifest["schemaVersion"] != 1:
        raise ValueError(f"Unsupported semantic evidence schemaVersion in {manifest_path}; expected 1")
    if manifest.get("packageId") != "semantic-evidence":
        raise ValueError(f"Invalid semantic evidence packageId in {manifest_path}")
    if not isinstance(manifest.get("entries"), list):
        raise ValueError(f"Semantic evidence entries must be a list: {manifest_path}")
    entries = {}
    for entry in manifest["entries"]:
        if not isinstance(entry, dict):
            raise ValueError(f"Semantic evidence entry must be an object: {manifest_path}")
        evidence_id = entry.get("id")
        if not isinstance(evidence_id, str) or not re.fullmatch(r"[a-z][a-z0-9]*(?:[._-][a-z0-9]+)+", evidence_id):
            raise ValueError(f"Invalid semantic evidence ID in {manifest_path}: {evidence_id!r}")
        if evidence_id in entries:
            raise ValueError(f"Duplicate semantic evidence ID in {manifest_path}: {evidence_id}")
        relative = entry.get("path")
        if (not isinstance(relative, str) or not relative
                or "\\" in relative or ":" in relative
                or PurePosixPath(relative).is_absolute()
                or any(part in {"", ".", ".."} for part in relative.split("/"))):
            raise ValueError(f"Invalid semantic evidence path for {evidence_id}: {relative!r}")
        path = (package_root / Path(relative)).resolve()
        if not path.is_relative_to(package_root):
            raise ValueError(f"Semantic evidence path is outside package for {evidence_id}: {relative}")
        entries[evidence_id] = entry
    return package_root, entries


def _declared_file(source_root: Path, evidence_id: str) -> tuple[Path, str]:
    package_root, entries = _declared_entries(source_root)
    if not isinstance(evidence_id, str) or evidence_id not in entries:
        raise ValueError(f"Unknown semantic evidence ID: {evidence_id}; declared in {package_root / 'manifest.json'}")
    relative = entries[evidence_id]["path"]
    path = package_root / Path(relative)
    if not path.is_file():
        raise FileNotFoundError(f"Missing semantic evidence file for {evidence_id}: {path}")
    return path, relative


def read_semantic_bytes(source_root: Path, evidence_id: str) -> bytes:
    """Return captured bytes unchanged; domain consumers retain rule checks."""
    path, _ = _declared_file(source_root, evidence_id)
    return path.read_bytes()


def read_semantic_text(source_root: Path, evidence_id: str) -> str:
    """Decode UTF-8 with an optional BOM, without changing line endings."""
    return read_semantic_bytes(source_root, evidence_id).decode("utf-8-sig")


def semantic_source_ref(source_root: Path, evidence_id: str, symbol: str = "") -> str:
    """Return a current package path with the caller's explicit method anchor."""
    _, relative = _declared_file(source_root, evidence_id)
    if not isinstance(symbol, str) or "#" in symbol or "\r" in symbol or "\n" in symbol:
        raise ValueError(f"Invalid semantic evidence symbol for {evidence_id}: {symbol!r}")
    return str(PACKAGE_PATH / relative) + ("#" + symbol if symbol else "")
