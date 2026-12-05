"""Merge explicit native-ID records into the one current public asset store.

Inputs are staged JSON below .build, a native asset ID, origin and source
identity/version. New records extend the shared facts; an existing different
record requires its exact native ID in --replace-id. Known sources must match
their accepted versions. Obsolete physical resources are reported for cleanup.
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.build.cleanup import (
    prepare_capture_cleanup,
    retire_consumed_source_file,
)
from stardew_guide.data.public_assets import GAME_VERSION, read_asset, read_manifest

WORK = Path(__file__).resolve().parents[2]


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate native record or field: " + key)
        result[key] = value
    return result


def merge_records(current, incoming, replace_ids=()):
    """Merge complete native records, preserving original keyed/list order."""
    if isinstance(incoming, dict):
        if any(not isinstance(key, str) or not key for key in incoming):
            raise ValueError("Nonempty native record keys required")
        if current is None:
            current = {}
        if not isinstance(current, dict):
            raise ValueError("Native asset structure cannot change during import")
        existing, additions = current, incoming
        ordered = False
    elif isinstance(incoming, list):
        if not incoming or (current is not None and not isinstance(current, list)):
            raise ValueError("Explicit Id-bearing native list records required")

        def indexed(rows):
            values = {}
            for row in rows:
                if (
                    not isinstance(row, dict)
                    or not isinstance(row.get("Id"), str)
                    or not row["Id"]
                    or row["Id"] in values
                ):
                    raise ValueError(
                        "Unique nonempty native Id fields required; positions are not identities"
                    )
                values[row["Id"]] = row
            return values

        existing, additions = indexed(current or []), indexed(incoming)
        ordered = True
    else:
        raise ValueError(
            "Only keyed native records or lists with explicit Id are supported"
        )
    replacements = set(replace_ids)
    if any(
        not isinstance(identity, str) or not identity for identity in replacements
    ) or replacements - (existing.keys() & additions.keys()):
        raise ValueError("Replacement must name an existing incoming native ID")
    conflicts = [
        identity
        for identity, value in additions.items()
        if identity in existing
        and existing[identity] != value
        and identity not in replacements
    ]
    if conflicts:
        raise ValueError(
            "Conflicting native IDs require explicit --replace-id: "
            + ", ".join(conflicts)
        )
    result = copy.deepcopy(existing)
    result.update(copy.deepcopy(additions))
    counts = dict(
        added=sum(identity not in existing for identity in additions),
        reused=sum(
            identity in existing and existing[identity] == value
            for identity, value in additions.items()
        ),
        replaced=sum(
            identity in existing and existing[identity] != value
            for identity, value in additions.items()
        ),
    )
    return (list(result.values()) if ordered else result), counts


def _json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf8")


def _require_current_source_version(manifest, source_id, source_version):
    identity = source_id.casefold()
    accepted_versions = {
        mod["version"]
        for mod in manifest.get("mods", ())
        if mod["id"].casefold() == identity
    }
    accepted_versions.update(
        entry["version"]
        for resource in manifest["files"].values()
        for entry in resource.get("sources", ())
        if entry.get("id", "").casefold() == identity
    )
    if accepted_versions - {source_version}:
        raise ValueError(
            "Source upgrade must be accepted separately from current-data import: "
            + source_id
        )


def import_asset(
    source_root,
    input_path,
    asset_id,
    origin,
    source_id,
    source_version,
    *,
    replace_ids=(),
    consume_input=False,
):
    source_root = Path(source_root).resolve()
    if consume_input:
        if source_root != WORK.resolve():
            raise ValueError("--consume-input requires the repository source root")
        staged = prepare_capture_cleanup(source_root, input_path)
    else:
        staged = Path(input_path).resolve()
    if not staged.is_relative_to(source_root / ".build") or not staged.is_file():
        raise ValueError("Explicit staged JSON below this workspace .build is required")
    if (
        not isinstance(asset_id, str)
        or not asset_id
        or "\\" in asset_id
        or ":" in asset_id
        or PurePosixPath(asset_id).is_absolute()
        or any(part in {"", ".", ".."} for part in asset_id.split("/"))
    ):
        raise ValueError("Explicit native asset ID required")
    if origin not in {"game", "content"} or not all(
        isinstance(value, str) and value and value == value.strip()
        for value in (source_id, source_version)
    ):
        raise ValueError("Explicit origin and nonempty source ID/version required")
    if source_id.casefold() == "stardewvalley" and source_version != GAME_VERSION:
        raise ValueError(
            "Source upgrade must be accepted separately from current-data import"
        )
    root = source_root / "data_sources/assets"
    if not root.resolve().is_relative_to(source_root):
        raise ValueError("Public asset source must stay within the explicit workspace")
    manifest = read_manifest(root)
    _require_current_source_version(manifest, source_id, source_version)
    definition = manifest["assets"].get(asset_id, {})
    current = (
        read_asset(root, asset_id, content=origin == "content")
        if origin in definition
        else None
    )
    staged_bytes = staged.read_bytes()
    incoming = json.loads(
        staged_bytes.decode("utf-8-sig"), object_pairs_hook=_unique_object
    )
    merged, counts = merge_records(current, incoming, replace_ids)
    other = "content" if origin == "game" else "game"
    other_value = (
        read_asset(root, asset_id, content=other == "content")
        if other in definition
        else None
    )
    declaration = dict(id=source_id, version=source_version)
    writes = {}
    obsolete = []
    old_relative = definition.get(origin)
    target = origin + "/" + asset_id.replace("/", "_") + ".json"
    # Equal facts share one physical resource. Changing one origin later splits
    # that alias so the other origin continues to describe its own native facts.
    if other in definition and merged == other_value:
        target = definition[other]
    elif old_relative and other in definition and old_relative == definition[other]:
        if origin == "game":
            detached = other + "/" + asset_id.replace("/", "_") + ".json"
            if detached in manifest["files"] and detached != old_relative:
                raise ValueError("Native origin resource collision: " + detached)
            writes[detached] = _json_bytes(other_value)
            definition[other] = detached
            manifest["files"][detached] = dict(
                copy.deepcopy(manifest["files"][old_relative]),
                bytes=len(writes[detached]),
            )
    if any(
        key != asset_id and target in values.values()
        for key, values in manifest["assets"].items()
    ):
        raise ValueError(
            "Native resource path belongs to a different asset ID: " + target
        )
    if target != definition.get(other) or merged != other_value:
        writes[target] = _json_bytes(merged)
    existing_sources = copy.deepcopy(
        manifest["files"].get(target, {}).get("sources", [])
    )
    if declaration not in existing_sources:
        existing_sources.append(declaration)
    manifest["files"][target] = dict(
        bytes=len(writes[target])
        if target in writes
        else (root / target).stat().st_size,
        sources=existing_sources,
    )
    definition[origin] = target
    manifest["assets"][asset_id] = definition
    if (
        old_relative
        and old_relative != target
        and not any(
            old_relative in values.values() for values in manifest["assets"].values()
        )
    ):
        manifest["files"].pop(old_relative, None)
        obsolete.append(str(root / old_relative))
    # All native identity/structure/version/conflict checks finish before writes.
    targets = []
    for relative, raw in writes.items():
        path = (root / relative).resolve()
        if not path.is_relative_to(root.resolve()):
            raise ValueError("Public native asset target escaped its source root")
        targets.append((path, raw))
    for path, raw in targets:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    manifest_path = root / "manifest.json"
    manifest_bytes = _json_bytes(manifest)
    manifest_path.write_bytes(manifest_bytes)
    result = dict(
        assetId=asset_id,
        origin=origin,
        path=target,
        source=declaration,
        **counts,
        obsoleteFiles=obsolete,
    )
    if consume_input:

        def verify_published():
            for path, expected in [*targets, (manifest_path, manifest_bytes)]:
                if path.read_bytes() != expected:
                    raise ValueError(f"Public asset import readback differed: {path}")
            if read_asset(root, asset_id, content=origin == "content") != merged:
                raise ValueError(f"Imported asset readback differed: {asset_id}")

        result["stagingCleanup"] = retire_consumed_source_file(
            source_root, staged, staged_bytes, verify_published=verify_published
        )
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--asset-id", required=True)
    parser.add_argument("--origin", required=True, choices=("game", "content"))
    parser.add_argument("--source-id", required=True)
    parser.add_argument("--source-version", required=True)
    parser.add_argument("--source-root", type=Path, default=WORK)
    parser.add_argument("--replace-id", action="append", default=[])
    parser.add_argument(
        "--consume-input",
        action="store_true",
        help="After verified import, remove this exact .build/source-capture input",
    )
    args = parser.parse_args(argv)
    result = import_asset(
        args.source_root,
        args.input,
        args.asset_id,
        args.origin,
        args.source_id,
        args.source_version,
        replace_ids=args.replace_id,
        consume_input=args.consume_input,
    )
    print(json.dumps(result, ensure_ascii=False))
    return int(args.consume_input and result["stagingCleanup"]["status"] != "complete")


if __name__ == "__main__":
    raise SystemExit(main())
