"""Merge explicit native sprite captures into the maintained public catalogue.

Collectors supply game definitions and content definitions separately. They do
not persist a second image table for every application environment.
"""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.data.public_icons import (
    GAME_VERSION,
    SOURCE_ID,
    read_catalogue,
    validate_catalogue,
)

WORK = Path(__file__).resolve().parents[2]


def new_catalogue():
    return dict(
        schemaVersion=1,
        sourceId=SOURCE_ID,
        gameVersion=GAME_VERSION,
        entities={},
        derived={},
        collections={},
        ui={},
        rules={},
        captures=[],
    )


def _combine(target, addition):
    target["sourceRefs"] = sorted(
        set(target["sourceRefs"]) | set(addition["sourceRefs"])
    )
    origins = set(target.get("captureOrigins", [])) | set(
        addition.get("captureOrigins", [])
    )
    for record in (target, addition):
        if record.get("capturedFrom"):
            origins.add(record["capturedFrom"])
    if origins:
        target["captureOrigins"] = sorted(origins)


def merge_image(catalogue, identity, record, *, source_kind, derived=False):
    """Merge one native identity; unexplained conflicting captures fail closed."""
    if source_kind not in {"game", "content"}:
        raise ValueError("Explicit native definition source required")
    entry = copy.deepcopy(record)
    entry.pop("reusedFrom", None)
    field = "derived" if derived else "entities"
    owner = catalogue[field].setdefault(
        identity, dict(defaultVariant="native", variants={})
    )
    variants = owner["variants"]
    for variant, current in variants.items():
        if current["dataUrl"] == entry["dataUrl"]:
            _combine(current, entry)
            return variant
    variant = "native"
    if variants:
        original = variants["native"]
        if source_kind == "game" and original.get("origin") == "content-definition":
            variants["texture-modification"] = variants.pop("native")
            variants["texture-modification"]["origin"] = "captured-texture-modification"
            variants["texture-modification"]["condition"] = {
                "kind": "texture-modification",
                "verifiedAuthor": None,
            }
        elif source_kind == "game" and original.get("sourceRect") != entry.get(
            "sourceRect"
        ):
            variant = "frame:" + ",".join(map(str, entry["sourceRect"]))
        else:
            variant = "texture-modification"
        if variant in variants:
            raise ValueError(
                "Conflicting public image capture requires an explicit source identity: "
                + identity
            )
    entry["origin"] = (
        "captured-texture-modification"
        if variant == "texture-modification"
        else "game"
        if source_kind == "game"
        else "content-definition"
    )
    if variant == "texture-modification":
        entry["condition"] = {"kind": "texture-modification", "verifiedAuthor": None}
    variants[variant] = entry
    return variant


def merge_groups(catalogue, groups, *, collection_name):
    """Merge game/content captures; collections reference identities only."""
    members = set(catalogue["collections"].get(collection_name, []))
    for scope in ("game", "content"):
        for identity, record in groups.get(scope, {}).get("items", {}).items():
            if not identity.startswith("("):
                identity = (
                    "(Building)" if collection_name == "device" else "(FarmAnimal)"
                ) + identity
            merge_image(catalogue, identity, record, source_kind=scope)
            members.add(identity)
        for identity, record in groups.get(scope, {}).get("variants", {}).items():
            merge_image(catalogue, identity, record, source_kind=scope, derived=True)
    catalogue["collections"][collection_name] = sorted(members)
    return catalogue


def save_catalogue(path, catalogue):
    destination = Path(path).resolve()
    if destination != (WORK / "data_sources/icons/manifest.json").resolve():
        raise ValueError("Native images have one maintained public destination")
    normalize_references(catalogue, WORK)
    validate_catalogue(catalogue)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(catalogue, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8"
    )


def normalize_references(catalogue, source_root):
    """Resolve captured source citations against actual public declarations."""
    root = Path(source_root) / "data_sources"
    equipment = json.loads((root / "catalogues/equipment.json").read_text("utf-8-sig"))
    authors = {
        entry["id"]: entry["path"].removeprefix("assets/")
        for entry in equipment["entries"]
        if entry["id"].startswith("combat.equipment.author:")
    }

    def normalize(reference):
        value, marker, symbol = reference.partition("#")
        if value in authors:
            value = "public-data:" + authors[value]
        return value + (marker + symbol if marker else "")

    for field in ("entities", "derived"):
        for owner in catalogue[field].values():
            for record in owner["variants"].values():
                record["sourceRefs"] = sorted(
                    {normalize(value) for value in record["sourceRefs"]}
                )
    return catalogue


def merge_capture(path, groups, *, collection_name, captured_at=None, rules=None):
    destination = Path(path)
    catalogue = (
        read_catalogue(destination) if destination.is_file() else new_catalogue()
    )
    merge_groups(catalogue, groups, collection_name=collection_name)
    if rules:
        catalogue["rules"].update(rules)
    if captured_at:
        capture = dict(collection=collection_name, capturedAt=captured_at)
        if capture not in catalogue["captures"]:
            catalogue["captures"].append(capture)
    save_catalogue(destination, catalogue)
    return catalogue


def merge_ui_capture(path, records, *, group, captured_at=None, rules=None):
    destination = Path(path)
    catalogue = (
        read_catalogue(destination) if destination.is_file() else new_catalogue()
    )
    references = catalogue["ui"].setdefault(group, {})
    for purpose, record in records.items():
        identity = record.get("nativeId")
        if identity and not identity.startswith("("):
            identity = (
                "(Monster)"
                if group == "catalogue" and purpose == "monsters"
                else "(FarmAnimal)"
            ) + identity
        if not identity:
            asset = record.get("sourceAsset") or record.get("sourceTexture")
            identity = "(UI)" + asset + "#" + ",".join(map(str, record["sourceRect"]))
        variant = merge_image(
            catalogue,
            identity,
            {key: value for key, value in record.items() if key != "derivedId"},
            source_kind="game",
        )
        reference = dict(entityId=identity, variantId=variant)
        for key in ("nativeId", "entityKind", "icon", "derivedId"):
            if key in record:
                reference[key] = record[key]
        references[purpose] = reference
    if rules:
        catalogue["rules"].update(rules)
    if captured_at:
        capture = dict(collection=group, capturedAt=captured_at)
        if capture not in catalogue["captures"]:
            catalogue["captures"].append(capture)
    save_catalogue(destination, catalogue)
    return catalogue
