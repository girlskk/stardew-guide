"""Public native images selected by stable identity and explicit image variant.

Layer: data adaptation. Input: an explicit catalogue path and native identity.
Output: evidenced image records; no profile, date, platform or install lookup.
"""

from __future__ import annotations

import base64
import json
from pathlib import Path

SOURCE_ID = "native-icons"
GAME_VERSION = "1.6.15.24356"


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate public image identity or field: " + key)
        result[key] = value
    return result


def _record(entry, identity):
    if (
        not isinstance(entry, dict)
        or not isinstance(entry.get("sourceRefs"), list)
        or not entry["sourceRefs"]
        or any(
            not isinstance(value, str) or not value.strip()
            for value in entry["sourceRefs"]
        )
    ):
        raise ValueError("Missing public image source: " + identity)
    url = entry.get("dataUrl", "")
    if not isinstance(url, str) or not url.startswith("data:image/png;base64,"):
        raise ValueError("Public image must contain a PNG: " + identity)
    try:
        data = base64.b64decode(url.partition(",")[2], validate=True)
    except ValueError as error:
        raise ValueError("Invalid public image encoding: " + identity) from error
    if len(data) < 33 or data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise ValueError("Invalid public image PNG: " + identity)
    size = [int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")]
    rectangle = entry.get("sourceRect")
    if rectangle is not None and (
        not isinstance(rectangle, list)
        or len(rectangle) != 4
        or any(type(value) is not int or value < 0 for value in rectangle)
        or rectangle[2:] != size
    ):
        raise ValueError("Public image rectangle differs from PNG: " + identity)
    if not all(size):
        raise ValueError("Empty public image: " + identity)


def validate_catalogue(catalogue):
    if (
        not isinstance(catalogue, dict)
        or type(catalogue.get("schemaVersion")) is not int
        or catalogue["schemaVersion"] != 1
        or catalogue.get("sourceId") != SOURCE_ID
        or catalogue.get("gameVersion") != GAME_VERSION
    ):
        raise ValueError("Current public native image catalogue required")
    for field in ("entities", "derived"):
        entries = catalogue.get(field)
        if not isinstance(entries, dict):
            raise ValueError("Public image identities must be a mapping: " + field)
        for identity, entry in entries.items():
            if (
                not isinstance(identity, str)
                or not identity
                or not isinstance(entry, dict)
                or not isinstance(entry.get("variants"), dict)
                or entry.get("defaultVariant") not in entry["variants"]
            ):
                raise ValueError("Invalid public image identity: " + str(identity))
            for variant, record in entry["variants"].items():
                if not isinstance(variant, str) or not variant:
                    raise ValueError("Invalid public image variant: " + identity)
                _record(record, identity + ":" + variant)
    if not isinstance(catalogue.get("collections"), dict) or not isinstance(
        catalogue.get("ui"), dict
    ):
        raise ValueError("Public image collections and UI references required")
    for name, members in catalogue["collections"].items():
        if (
            not isinstance(members, list)
            or len(members) != len(set(members))
            or any(identity not in catalogue["entities"] for identity in members)
        ):
            raise ValueError("Invalid public image collection: " + name)
    for group, references in catalogue["ui"].items():
        if not isinstance(references, dict):
            raise ValueError("Invalid public UI image references: " + group)
        for reference in references.values():
            record = _ui_image(catalogue, reference)
            if "derivedId" in reference:
                _record(record, reference["derivedId"])
    return catalogue


def read_catalogue(path):
    """Read only the explicit public catalogue, without hidden source selection."""
    return validate_catalogue(
        json.loads(Path(path).read_text("utf-8-sig"), object_pairs_hook=_unique_object)
    )


def image(catalogue, entity_id, *, variant_id=None):
    """Choose a declared image variant; defaults belong to the public record."""
    entry = catalogue["entities"].get(entity_id)
    if entry is None:
        raise ValueError("Unknown public image identity: " + str(entity_id))
    variant = entry["defaultVariant"] if variant_id is None else variant_id
    if variant not in entry["variants"]:
        raise ValueError(
            "Unknown public image variant: " + entity_id + ":" + str(variant)
        )
    return entry["variants"][variant]


def collection(catalogue, name):
    return {
        identity: image(catalogue, identity)
        for identity in catalogue["collections"][name]
    }


def _ui_image(catalogue, reference):
    base = image(catalogue, reference["entityId"], variant_id=reference["variantId"])
    record = base
    if "derivedId" in reference:
        owner = catalogue["derived"].get(reference["derivedId"])
        if owner is None or base.get("sourceRect") is None:
            raise ValueError(
                "Invalid derived public UI image: " + str(reference["derivedId"])
            )
        record = {
            **owner["variants"][owner["defaultVariant"]],
            "sourceRect": base["sourceRect"],
        }
    return {
        **record,
        **reference,
        "nativeId": reference.get(
            "derivedId", reference.get("nativeId", reference["entityId"])
        ),
        "sourceAsset": base.get("sourceAsset") or base.get("sourceTexture"),
    }


def ui_images(catalogue, group):
    return {
        identity: _ui_image(catalogue, reference)
        for identity, reference in catalogue["ui"][group].items()
    }


def cooking_icons(catalogue):
    """The cooking view consumes the same originals as every other caller."""
    return {
        "items": collection(catalogue, "cooking"),
        "variants": {
            identity: entry["variants"][entry["defaultVariant"]]
            for identity, entry in catalogue["derived"].items()
        },
    }
