"""Merge a finite verified native capture into the stable public evidence store.

The input is an explicit staged JSON document. Existing native members remain
unless the capture supplies the same signature. Conflicting same-version member
bodies require their exact signatures in --replace-member; dates never choose a
winner. This tool does not collect data, read saves or create a dated package.
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.build.cleanup import (
    prepare_capture_cleanup,
    retire_consumed_source_file,
)
from stardew_guide.data.public_evidence import (
    GAME_VERSION,
    clear_evidence_cache,
    read_evidence_json,
)

WORK = Path(__file__).resolve().parents[2]


def _write(path, value, published):
    text = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    path.write_text(text, encoding="utf8")
    if published is not None:
        published[path] = text.replace("\n", os.linesep).encode("utf8")


def merge_document(
    source_root, document, *, evidence_id=None, replace_members=(), published=None
):
    root = Path(source_root).resolve() / "data_sources"
    index_path = root / "evidence.json"
    index = json.loads(index_path.read_text("utf-8-sig"))
    identity = evidence_id or document.get("id")
    version = document.get("gameVersion", document.get("assemblyVersion"))
    if version is None and isinstance(document.get("assemblies"), list):
        versions = {
            row.get("assemblyVersion")
            for row in document["assemblies"]
            if row.get("id") == "game"
        }
        version = next(iter(versions)) if len(versions) == 1 else None
    if (
        document.get("schemaVersion") != 1
        or version != GAME_VERSION
        or index.get("gameVersion") != GAME_VERSION
        or identity not in index["records"]
    ):
        raise ValueError("Declared same-version public evidence identity required")
    record = index["records"][identity]
    target = (root / record["path"]).resolve()
    if not target.is_relative_to(root) or not target.is_file():
        raise ValueError("Existing public evidence path required")
    existing = json.loads(target.read_text("utf-8-sig"))
    incoming = copy.deepcopy(document)
    if record["format"] == "native-member-projection":
        store_path = root / "semantics/native-methods.json"
        store = json.loads(store_path.read_text("utf-8-sig"))
        if store.get("gameVersion") != GAME_VERSION:
            raise ValueError("Native member source version mismatch")
        single = "signature" in incoming
        nested = "assemblies" in incoming
        if nested:
            rows = []
            old_assemblies = {row["id"]: row for row in existing["assemblies"]}
            for assembly in incoming["assemblies"]:
                old = old_assemblies.get(assembly["id"])
                if old is None or assembly.get("assemblyVersion") != old.get(
                    "assemblyVersion"
                ):
                    raise ValueError(
                        "Native assembly source version must match the current public scope"
                    )
                captured = assembly.pop("methods")
                rows.extend(captured)
                assembly["methodIds"] = list(
                    dict.fromkeys(
                        [*old["methodIds"], *(row["signature"] for row in captured)]
                    )
                )
        else:
            rows = (
                [{key: incoming.pop(key) for key in ("signature", "instructions")}]
                if single
                else incoming.pop("methods")
            )
        signatures = [row.get("signature", row.get("id")) for row in rows]
        if (
            not signatures
            or any(
                not isinstance(signature, str) or "::" not in signature
                for signature in signatures
            )
            or len(signatures) != len(set(signatures))
            or any(
                not isinstance(row.get("instructions"), list) or not row["instructions"]
                for row in rows
            )
        ):
            raise ValueError("Unique complete native member signatures required")
        permitted = set(replace_members)
        if permitted - set(signatures):
            raise ValueError("Replacement must name an incoming native member")
        for signature, row in zip(signatures, rows):
            previous = store["methods"].get(signature)
            if previous is not None and previous != row and signature not in permitted:
                raise ValueError(
                    "Conflicting native member requires explicit replacement: "
                    + signature
                )
            store["methods"][signature] = row
        if single:
            if existing.get("methodId") != signatures[0]:
                raise ValueError("Single native projection identity changed")
            incoming["methodId"] = signatures[0]
        elif not nested:
            incoming["methodIds"] = list(
                dict.fromkeys([*existing.get("methodIds", []), *signatures])
            )
        # Common asset references belong to the public source and stay explicit.
        if "assetRefs" in existing:
            incoming["assetRefs"] = existing["assetRefs"]
            for field in existing["assetRefs"]:
                incoming.pop(field, None)
        merged = dict(existing, **incoming)
        _write(store_path, store, published)
    elif identity == "trinket.localization":
        if incoming.get("locale") != existing.get("locale") or not isinstance(
            incoming.get("items"), dict
        ):
            raise ValueError("Matching native localization locale required")
        merged = dict(
            existing, **incoming, items={**existing["items"], **incoming["items"]}
        )
    else:
        raise ValueError(
            "This importer accepts finite native IL and native trinket localization"
        )
    captures = record.setdefault("captures", [])
    source = incoming.get("source") or {
        key: incoming[key] for key in ("capturedAt", "capturedFrom") if key in incoming
    }
    if source and source not in captures:
        captures.append(source)
    _write(target, merged, published)
    _write(index_path, index, published)
    clear_evidence_cache()
    return {
        "id": identity,
        "path": record["path"],
        "members": len(merged.get("methodIds", [])) + int("methodId" in merged),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        required=True,
        help="Explicit finite capture JSON in .build staging",
    )
    parser.add_argument("--source-root", type=Path, default=WORK)
    parser.add_argument(
        "--id",
        help="Exact registered evidence ID when the capture contains shared assembly metadata",
    )
    parser.add_argument(
        "--replace-member",
        action="append",
        default=[],
        help="Exact independently reviewed native signature",
    )
    parser.add_argument(
        "--consume-input",
        action="store_true",
        help="Confirm this source-capture file is finished and retire it after verified import",
    )
    args = parser.parse_args(argv)
    source_root = args.source_root.resolve()
    workspace = WORK.resolve()
    published = None
    if args.consume_input:
        if source_root != workspace:
            parser.error("--consume-input requires the current workspace source root")
        try:
            input_path = prepare_capture_cleanup(workspace, args.input)
        except (OSError, RuntimeError, ValueError) as error:
            parser.error(str(error))
        published = {}
    else:
        input_path = args.input.resolve()
        if (
            not input_path.is_relative_to(source_root / ".build")
            or not input_path.is_file()
        ):
            parser.error(
                "--input must be an explicit staged JSON file below this source root .build"
            )
    input_bytes = input_path.read_bytes()
    result = merge_document(
        source_root,
        json.loads(input_bytes.decode("utf-8-sig")),
        evidence_id=args.id,
        replace_members=args.replace_member,
        published=published,
    )
    if published is not None:

        def verify_published():
            for path, expected in published.items():
                if path.read_bytes() != expected:
                    raise RuntimeError(
                        f"Published evidence changed before cleanup: {path}"
                    )
            clear_evidence_cache()
            read_evidence_json(workspace, result["id"])

        result["stagingCleanup"] = retire_consumed_source_file(
            workspace, input_path, input_bytes, verify_published=verify_published
        )
    print(json.dumps(result, ensure_ascii=False))
    return int(
        published is not None and result["stagingCleanup"]["status"] != "complete"
    )


if __name__ == "__main__":
    raise SystemExit(main())
