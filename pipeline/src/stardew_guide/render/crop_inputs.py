"""Explicit crop page inputs prepared before rendering and packaging.

Layer: page model. Inputs are complete same-scenario rules, acquisition entries,
unlock rows, methods and content metadata. Output contains no HTML. Dependencies:
the existing pure season-transition builder and standard Python containers.
"""

import re

from stardew_guide.domain.crops.returns import require_plant_identity
from stardew_guide.domain.crops.season_transition import build_transition_data


def native_item_metadata(native_id, objects, localize):
    """Project one current extracted object with an explicit source-owned localizer."""
    if not isinstance(native_id, str) or not native_id or native_id.startswith("("):
        raise ValueError("Native crop object ID required")
    if not callable(localize):
        raise TypeError("Explicit native crop text localizer required")
    row = objects[native_id]
    value = {
        "id": "(O)" + native_id,
        "name": localize(row.get("DisplayName") or row.get("zh") or row.get("Name")),
        "description": localize(row.get("Description")),
        "contentPack": row["_pack"],
    }
    _validate_item_metadata(value)
    return value


def _validate_item_metadata(item):
    if (
        not isinstance(item, dict)
        or set(item) != {"id", "name", "description", "contentPack"}
        or not isinstance(item["id"], str)
        or not re.fullmatch(r"\(O\)[^\s\x00-\x1f\x7f]+", item["id"])
        or not isinstance(item["name"], str)
        or not item["name"].strip()
        or not isinstance(item["description"], str)
        or not isinstance(item["contentPack"], str)
        or not re.fullmatch(r"[A-Z][A-Z0-9_-]*", item["contentPack"])
    ):
        raise ValueError("Missing current native crop item metadata")


def validate_views(views, planting_ids=None):
    if (
        not isinstance(views, dict)
        or set(views) != {"plants", "memberships", "honey", "aging"}
        or any(
            not isinstance(views[key], dict)
            for key in ("plants", "memberships", "honey", "aging")
        )
    ):
        raise ValueError("Missing current crop view facts")
    if planting_ids is not None and set(views["plants"]) != set(planting_ids):
        raise ValueError("Missing current crop view planting identities")
    for planting_id, plant in views["plants"].items():
        native, _ = require_plant_identity(plant)
        _validate_item_metadata(plant.get("seedItem"))
        if (
            not isinstance(plant.get("kindLabel"), str)
            or not plant["kindLabel"].strip()
        ):
            raise ValueError("Missing crop kindLabel: " + planting_id)
        if plant["seedItem"]["id"] != "(O)" + native:
            raise ValueError("Mismatched native crop seed item: " + planting_id)


def validate_inputs(value):
    lists = ("unlocks", "visiblePlants")
    mappings = ("methods", "acquisitions", "content", "views", "transition")
    if (
        not isinstance(value, dict)
        or set(value) != {*lists, *mappings}
        or any(not isinstance(value[key], list) for key in lists)
        or any(not isinstance(value[key], dict) for key in mappings)
    ):
        raise ValueError("Explicit crop page inputs required")
    validate_views(value["views"])


# Rendering contracts only: IDs, types and units never come from translated
# headings or the formatted cell text. Calculation remains in domain modules.
COLUMN_SCHEMAS = {
    "seasonal": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("harvests", "number", "harvest/season", 110),
        ("yield", "number", "item/harvest", 130),
        ("seed-cost", "number", "g/seed", 130),
        ("raw", "number", "g/plot-season", 145),
        ("net", "number", "g/plot-season", 190),
        ("daily", "number", "g/plot-day", 145),
        ("method", "text", None, 260),
        ("time", "text", None, 300),
        ("acquisition", "text", None, 420),
    ],
    "woody": [
        ("name", "text", None, 220),
        ("kind", "text", None, 86),
        ("growth", "number", "day", 110),
        ("production", "text", None, 300),
        ("yield", "number", "item/harvest", 140),
        ("cost", "number", "g/plant", 140),
        ("method", "text", None, 260),
        ("gross", "number", "g/plant-season", 145),
        ("daily", "number", "g/plant-day", 140),
        ("acquisition", "text", None, 420),
    ],
    "year-round": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("seed-cost", "number", "g/seed", 140),
        ("method", "text", None, 260),
        ("daily", "number", "g/plot-day", 145),
        ("acquisition", "text", None, 420),
    ],
    "honey": [
        ("name", "text", None, 220),
        ("honey-name", "text", None, 220),
        ("base-price", "number", "g/item", 140),
        ("growth", "number", "day", 110),
        ("seasons", "text", None, 86),
        ("sale", "number", "g/batch", 140),
        ("daily", "number", "g/bee-house-day", 140),
        ("extra", "text", None, 200),
        ("acquisition", "text", None, 420),
    ],
    "aging": [
        ("name", "text", None, 220),
        ("route", "text", None, 260),
        ("input", "number", "item/batch", 140),
        ("days", "number", "day", 110),
        ("sale", "number", "g/batch", 140),
        ("net", "number", "g/item", 140),
        ("efficiency", "number", "g/cask-day", 140),
    ],
}
DEFAULT_SORTS = {
    "seasonal": ("net", "descending"),
    "comparison": ("best", "descending"),
    "woody": ("gross", "descending"),
    "year-round": ("daily", "descending"),
    "aging": ("efficiency", "descending"),
}


def column_options(role, machines=()):
    if role == "comparison":
        schema = [("name", "text", None, 220), ("raw", "number", "g/plot-season", 165)]
        schema += [(machine, "number", "g/plot-season", 180) for machine in machines]
        schema += [
            ("best", "number", "g/plot-season", 190),
            ("acquisition", "text", None, 420),
        ]
    else:
        schema = COLUMN_SCHEMAS[role]
    return {
        "column_ids": [entry[0] for entry in schema],
        "column_kinds": [entry[1] for entry in schema],
        "column_units": [entry[2] for entry in schema],
        "column_widths": [entry[3] for entry in schema],
        "fixed_column": "name",
        "default_sort": DEFAULT_SORTS.get(role),
    }


def _method_wire(methods):
    """Serialize canonical plans/routes, leaving condition results to the model."""
    value = {
        key: item
        for key, item in methods.items()
        if key not in ("plants", "selectionPlans", "selectionRoutes")
    }
    for group in ("professions", "bearProfessions"):
        value[group] = {
            mode: {key: item for key, item in variant.items() if key != "plants"}
            for mode, variant in methods[group].items()
        }
    return value


def prepare(data, crops, unlocks, methods, acquisitions, content, *, views):
    if len({plant["seed"] for plant in unlocks}) != len(unlocks):
        raise ValueError("Duplicate planting identity in crop page inputs")
    visible = {plant["seed"] for plant in unlocks if plant["unlock"] != "disabled"}
    if not visible <= set(acquisitions):
        raise ValueError("Missing crop page acquisition input")
    validate_views(views, (plant["seed"] for plant in data["plants"]))
    for planting_id, honey in views["honey"].items():
        if (
            not isinstance(honey.get("honeyName"), str)
            or not honey["honeyName"].strip()
        ):
            raise ValueError("Missing honey display name: " + planting_id)
    return {
        "unlocks": unlocks,
        "methods": _method_wire(methods),
        "acquisitions": acquisitions,
        "content": content,
        "views": views,
        "transition": build_transition_data(data, crops, unlocks, acquisitions),
        "visiblePlants": [
            plant for plant in data["plants"] if plant["seed"] in visible
        ],
    }
