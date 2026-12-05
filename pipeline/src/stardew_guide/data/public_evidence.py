"""Public source evidence selected by native/stable identities.

Layer: source adaptation. The explicit source root and evidence ID select a
record; date, environment, UI and active profile never select another capture.
The index owns provenance and paths. Native IL is stored once by full member
signature and finite evidence documents declare the members they use.
"""

from __future__ import annotations

import copy
import json
from functools import lru_cache
from pathlib import Path, PurePosixPath

INDEX = "evidence.json"
METHODS = "semantics/native-methods.json"
GAME_VERSION = "1.6.15.24356"


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate public evidence identity or field: " + key)
        result[key] = value
    return result


def _path(root, relative):
    if (
        not isinstance(relative, str)
        or not relative
        or "\\" in relative
        or ":" in relative
        or PurePosixPath(relative).is_absolute()
        or any(part in {"", ".", ".."} for part in relative.split("/"))
    ):
        raise ValueError("Invalid public evidence path: " + str(relative))
    result = (root / relative).resolve()
    if not result.is_relative_to(root) or not result.is_file():
        raise ValueError("Missing or outside public evidence: " + relative)
    return result


def _index(source_root):
    return _cached_index(str(Path(source_root).resolve()))


@lru_cache(None)
def _cached_index(source_root):
    root = (Path(source_root).resolve() / "data_sources").resolve()
    index = json.loads(
        (root / INDEX).read_text("utf-8-sig"), object_pairs_hook=_unique_object
    )
    if (
        type(index.get("schemaVersion")) is not int
        or index.get("schemaVersion") != 1
        or index.get("packageId") != "public-evidence"
        or index.get("gameVersion") != GAME_VERSION
        or not isinstance(index.get("records"), dict)
        or not isinstance(index.get("collections"), dict)
    ):
        raise ValueError("Current public evidence index required")
    for identity, row in index["records"].items():
        if (
            not isinstance(identity, str)
            or not identity
            or not isinstance(row, dict)
            or not isinstance(row.get("format"), str)
            or not isinstance(row.get("source"), dict)
            or not isinstance(row["source"].get("id"), str)
            or not row["source"]["id"]
            or not row["source"].get("version")
            or row.get("usage") not in {"runtime-verification", "manual-rule-reference"}
            or not isinstance(row.get("consumers"), list)
            or any(
                not isinstance(value, str) or not value for value in row["consumers"]
            )
            or not isinstance(row.get("purpose"), str)
            or not row["purpose"]
        ):
            raise ValueError("Incomplete public evidence declaration: " + str(identity))
        if (
            row["source"].get("kind") == "game"
            and row["source"]["id"] == "StardewValley"
            and row["source"]["version"].replace(" build ", ".") != GAME_VERSION
        ):
            raise ValueError("Unsupported public game evidence version: " + identity)
        _path(root, row.get("path"))
    return root, index


@lru_cache(None)
def _json_file(path):
    return json.loads(
        Path(path).read_text("utf-8-sig"), object_pairs_hook=_unique_object
    )


@lru_cache(None)
def _bytes_file(path):
    return Path(path).read_bytes()


def clear_evidence_cache():
    """End a read context before importing new facts in the same process.

    Ordinary builds keep their explicit source immutable. A new process or an
    explicit reset opens the new repository state; no date-based invalidation
    or environment lookup chooses another source.
    """
    _cached_index.cache_clear()
    _json_file.cache_clear()
    _bytes_file.cache_clear()


def evidence_record(source_root, identity):
    root, index = _index(source_root)
    if identity not in index["records"]:
        raise ValueError("Unknown public evidence ID: " + str(identity))
    return root, copy.deepcopy(index["records"][identity])


def evidence_ref(source_root, identity, symbol=""):
    _, row = evidence_record(source_root, identity)
    if not isinstance(symbol, str) or any(
        value in symbol for value in ("#", "\r", "\n")
    ):
        raise ValueError("Invalid native evidence symbol")
    return "evidence:" + identity + ("#" + symbol if symbol else "")


def evidence_files(source_root, identities=None):
    root, index = _index(source_root)
    wanted = list(index["records"]) if identities is None else list(identities)
    paths = [root / INDEX]
    for identity in wanted:
        if identity not in index["records"]:
            raise ValueError("Unknown public evidence ID: " + str(identity))
        paths.append(_path(root, index["records"][identity]["path"]))
    if any(
        index["records"][identity]["format"] == "native-member-projection"
        for identity in wanted
    ):
        paths.append(_path(root, METHODS))
    return tuple(dict.fromkeys(paths))


def collection(source_root, key):
    root, index = _index(source_root)
    if key not in index["collections"]:
        raise ValueError("Unknown public evidence collection: " + str(key))
    document = copy.deepcopy(index["collections"][key])
    identities = document.pop("entryIds")
    if len(identities) != len(set(identities)):
        raise ValueError("Duplicate public evidence collection identity")
    document.update(
        schemaVersion=1,
        packageId=key,
        entries=[
            dict(id=identity, **copy.deepcopy(index["records"][identity]))
            for identity in identities
        ],
    )
    evidence_files(source_root, identities)
    return root, document


def read_evidence_bytes(source_root, identity):
    root, row = evidence_record(source_root, identity)
    return _bytes_file(str(_path(root, row["path"])))


def read_evidence_text(source_root, identity):
    return read_evidence_bytes(source_root, identity).decode("utf-8-sig")


def read_evidence_json(source_root, identity):
    root, row = evidence_record(source_root, identity)
    document = copy.deepcopy(_json_file(str(_path(root, row["path"]))))
    if "assetRefs" in document:
        from .public_assets import read_asset

        for field, assets in document.pop("assetRefs").items():
            document[field] = (
                read_asset(root / "assets", assets)
                if isinstance(assets, str)
                else {asset: read_asset(root / "assets", asset) for asset in assets}
            )
    if row["format"] != "native-member-projection":
        return document
    store = _json_file(str(_path(root, METHODS)))
    if (
        type(store.get("schemaVersion")) is not int
        or store.get("schemaVersion") != 1
        or store.get("gameVersion") != GAME_VERSION
    ):
        raise ValueError("Current public native method store required")

    def members(signatures):
        if (
            not isinstance(signatures, list)
            or len(signatures) != len(set(signatures))
            or any(signature not in store["methods"] for signature in signatures)
        ):
            raise ValueError(
                "Missing or duplicate native member projection: " + identity
            )
        return [copy.deepcopy(store["methods"][signature]) for signature in signatures]

    if "methodId" in document:
        signature = document.pop("methodId")
        document.update(members([signature])[0])
    elif "methodIds" in document:
        signatures = document.pop("methodIds")
        document["methods"] = members(signatures)
    else:
        for assembly in document["assemblies"]:
            assembly["methods"] = members(assembly.pop("methodIds"))
    return document
