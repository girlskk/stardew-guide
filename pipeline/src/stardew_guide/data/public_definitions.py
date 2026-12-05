"""Project shared native definitions and explicit content changes.

Data layer: a source document and an explicit content selection enter; a fresh
definition leaves. Mapping keys and record IDs address changes. Array positions,
display labels, date, environment variables and saved settings are not inputs.
"""

from __future__ import annotations

from copy import deepcopy


def apply_change(base, change):
    if not isinstance(change, dict):
        raise ValueError("Public definition change must be an object")
    kind = change.get("kind")
    if kind == "value":
        return deepcopy(change["value"])
    if kind == "fields":
        if not isinstance(base, dict):
            raise ValueError("Public field changes require an object")
        result = deepcopy(base)
        for key in change["remove"]:
            if key not in result:
                raise ValueError("Unknown removed public field: " + key)
            del result[key]
        for key, value in change["add"].items():
            if key in result:
                raise ValueError("Duplicate added public field: " + key)
            result[key] = deepcopy(value)
        for key, value in change["change"].items():
            if key not in result:
                raise ValueError("Unknown modified public field: " + key)
            result[key] = apply_change(result[key], value)
        return result
    if kind == "records":
        if not isinstance(base, list) or any(
            not isinstance(row, dict)
            or not isinstance(row.get("id"), str)
            or not row["id"]
            for row in base
        ):
            raise ValueError("Public record changes require native IDs")
        original = {row["id"]: row for row in base}
        if len(original) != len(base):
            raise ValueError("Duplicate public native record ID")
        order = change["order"]
        if not isinstance(order, list) or any(
            not isinstance(identity, str) or not identity for identity in order
        ):
            raise ValueError("Public record order requires native IDs")
        if len(order) != len(set(order)):
            raise ValueError("Duplicate public native record order")
        records = {
            key: deepcopy(value)
            for key, value in original.items()
            if key not in change["remove"]
        }
        if set(change["remove"]) - set(original):
            raise ValueError("Unknown removed public record")
        for key, value in change["add"].items():
            if key in records or not isinstance(value, dict) or value.get("id") != key:
                raise ValueError("Invalid added public record: " + str(key))
            records[key] = deepcopy(value)
        for key, value in change["change"].items():
            if key not in records:
                raise ValueError("Unknown changed public record: " + str(key))
            records[key] = apply_change(records[key], value)
            if not isinstance(records[key], dict) or records[key].get("id") != key:
                raise ValueError("Public content change cannot replace native identity")
        if set(order) != set(records):
            raise ValueError("Incomplete public native record order")
        return [records[key] for key in order]
    raise ValueError("Unknown public definition change kind: " + str(kind))


def project_definitions(document, *, content):
    """Materialize native game definitions with optional explicit content edits."""
    if (
        type(content) is not bool
        or not isinstance(document, dict)
        or type(document.get("schemaVersion")) is not int
        or document.get("schemaVersion") != 2
        or document.get("packageId") != "public-data"
        or "game" not in document
        or "contentChanges" not in document
    ):
        raise ValueError("Current public native definition contract required")
    return (
        apply_change(document["game"], document["contentChanges"])
        if content
        else deepcopy(document["game"])
    )
