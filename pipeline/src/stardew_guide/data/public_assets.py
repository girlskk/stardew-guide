"""Read the shared native asset catalogue using explicit source boundaries.

Layer: data adaptation. Inputs are an asset-root path, a native asset ID and
an explicit choice of native game or authored-content definitions. The result
is a fresh data value, source reference or declared conditional rules. No
date, installed-game lookup, environment variable, platform or save is read.
"""

from __future__ import annotations

from pathlib import Path, PurePosixPath

from .source_json import read_source_json

SOURCE_ID = "public-data"
GAME_VERSION = "1.6.15.24356"


def _path(root, relative):
    if (
        not isinstance(relative, str)
        or not relative
        or "\\" in relative
        or ":" in relative
        or PurePosixPath(relative).is_absolute()
        or any(part in {"", ".", ".."} for part in relative.split("/"))
    ):
        raise ValueError("Invalid public asset path: " + repr(relative))
    root = Path(root).resolve()
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Missing or outside public asset: " + relative)
    return path


def read_manifest(data_root):
    """Read the one current catalogue; metadata never selects a capture date."""
    root = Path(data_root).resolve()
    document = read_source_json(root / "manifest.json")
    if (
        not isinstance(document, dict)
        or type(document.get("schemaVersion")) is not int
        or document["schemaVersion"] != 1
        or document.get("sourceId") != SOURCE_ID
        or document.get("gameVersion") != GAME_VERSION
    ):
        raise ValueError("Current public native asset catalogue required")
    if not isinstance(document.get("files"), dict) or not isinstance(
        document.get("assets"), dict
    ):
        raise ValueError("Public catalogue requires declared files and native assets")
    if not isinstance(document.get("conditions"), list):
        raise ValueError("Public conditional rules must be an explicit array")
    return document


def asset_path(data_root, asset_id, *, content=False):
    """Locate a native asset through its explicit declaration, never its label."""
    if not isinstance(asset_id, str) or not asset_id or type(content) is not bool:
        raise ValueError("Native asset ID and explicit boolean content choice required")
    document = read_manifest(data_root)
    definition = document["assets"].get(asset_id)
    kind = "content" if content else "game"
    if not isinstance(definition, dict) or kind not in definition:
        raise ValueError("Unknown public native asset: " + asset_id + " (" + kind + ")")
    relative = definition[kind]
    if relative not in document["files"]:
        raise ValueError("Undeclared public native asset file: " + repr(relative))
    return _path(data_root, relative)


def read_asset(data_root, asset_id, *, content=False):
    """Return fresh facts, including explicit expressions for variable fields.

    Content records use native random-candidate arrays where lossless. A field
    that has no single value remains a source expression or null; its complete
    rule is declared by ``read_conditions``. This function never chooses one
    random outcome or evaluates progress-dependent author conditions.
    """
    return read_source_json(asset_path(data_root, asset_id, content=content))


def source_path(public_root, entry):
    """Resolve a source selection without copying the native asset index.

    Asset selections carry their native ID and origin. Other evidence carries
    one explicit public-root-relative path. These are distinct source kinds;
    a native selection must never pin a former physical alias.
    """
    if "assetRef" in entry:
        reference = entry["assetRef"]
        if (
            "path" in entry
            or not isinstance(reference, dict)
            or set(reference) != {"id", "origin"}
            or reference["origin"] not in {"game", "content"}
        ):
            raise ValueError("Explicit public native asset selection required")
        return asset_path(
            Path(public_root) / "assets",
            reference["id"],
            content=reference["origin"] == "content",
        )
    return _path(public_root, entry.get("path"))


def asset_reference(data_root, asset_id, *, content=False):
    """Return a stable source reference after validating the declared identity."""
    path = asset_path(data_root, asset_id, content=content)
    return SOURCE_ID + ":" + path.relative_to(Path(data_root).resolve()).as_posix()


def read_conditions(data_root, asset_id):
    """Return all declared conditions for an asset without evaluating them."""
    document = read_manifest(data_root)
    if asset_id not in document["assets"]:
        raise ValueError("Unknown public native asset: " + str(asset_id))
    return [
        entry for entry in document["conditions"] if entry.get("assetId") == asset_id
    ]


def evidence_files(data_root):
    """Validate the full explicit input set for a build or maintenance check."""
    root = Path(data_root).resolve()
    document = read_manifest(root)
    paths = [root / "manifest.json"]
    for relative, record in document["files"].items():
        if (
            not isinstance(record, dict)
            or type(record.get("bytes")) is not int
            or record["bytes"] < 0
            or not isinstance(record.get("sources"), list)
            or not record["sources"]
        ):
            raise ValueError("Invalid public asset provenance: " + relative)
        path = _path(root, relative)
        if path.stat().st_size != record["bytes"]:
            raise ValueError(
                "Public asset length differs from declaration: " + relative
            )
        paths.append(path)
    for asset_id, definition in document["assets"].items():
        if (
            not isinstance(asset_id, str)
            or not asset_id
            or not isinstance(definition, dict)
            or not definition
            or set(definition) - {"game", "content"}
        ):
            raise ValueError("Invalid native asset declaration: " + repr(asset_id))
        if any(relative not in document["files"] for relative in definition.values()):
            raise ValueError("Undeclared native asset resource: " + asset_id)
    identities = set()
    for entry in document["conditions"]:
        if (
            not isinstance(entry, dict)
            or not isinstance(entry.get("id"), str)
            or not entry["id"]
            or entry["id"] in identities
            or entry.get("assetId") not in document["assets"]
            or not isinstance(entry.get("nativeId"), str)
            or not entry["nativeId"]
            or not isinstance(entry.get("field"), list)
            or not entry["field"]
            or "expression" not in entry
            or not entry.get("sourceRefs")
        ):
            raise ValueError("Invalid or duplicate public asset condition")
        identities.add(entry["id"])
    return document, tuple(paths)
