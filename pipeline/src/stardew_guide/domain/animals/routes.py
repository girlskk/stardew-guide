"""Animal input boundary over the shared finite native machine traversal.

The public output remains item -> native quality -> ordered routes. Animal
production, prices and labels remain owned by their existing domain/adapters.
"""

import json
from collections.abc import Mapping, Sequence

from stardew_guide.domain.shared.machine_routes import evaluate_inputs

_QUALITIES = (0, 1, 2, 4)


def evaluate(objects: Mapping, machines: Mapping, product_ids: Sequence[str]):
    if not isinstance(objects, Mapping) or not isinstance(machines, Mapping):
        raise TypeError("Animal routes require explicit object and machine mappings")
    if isinstance(product_ids, (str, bytes)) or not isinstance(product_ids, Sequence):
        raise TypeError("Animal routes require an ordered product ID sequence")
    if any(
        not isinstance(i, str) or not i or i != i.strip() or i not in objects
        for i in product_ids
    ):
        raise ValueError("Animal routes require current known product IDs")
    if len(set(product_ids)) != len(product_ids):
        raise ValueError("Animal routes require unique product IDs")
    inputs = [
        dict(
            id=json.dumps([raw, quality]),
            item=raw,
            price=objects[raw]["Price"],
            quality=quality,
            preserve=None,
        )
        for index, (raw, quality) in enumerate(
            (raw, quality) for raw in product_ids for quality in _QUALITIES
        )
    ]
    values = evaluate_inputs(objects, machines, inputs)

    def animal_routes(rows):
        result = []
        for row in rows:
            value = {
                key: row[key]
                for key in (
                    "output",
                    "price",
                    "quality",
                    "amount",
                    "fuels",
                    "work",
                    "steps",
                )
            }
            value["steps"] = [
                {
                    key: step[key]
                    for key in (
                        "machine",
                        "input",
                        "fuels",
                        "rule",
                        "preserve",
                        "output",
                        "price",
                        "quality",
                        "count",
                        "minutes",
                        "calendarDays",
                        "days",
                    )
                }
                for step in row["steps"]
            ]
            result.append(value)
        return result

    return {
        raw: {
            quality: animal_routes(values[json.dumps([raw, quality])])
            for quality in _QUALITIES
        }
        for raw in product_ids
    }
