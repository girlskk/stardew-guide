"""Crop-route iridium reference aging from explicit ordered machine records.

Amounts are g per batch, g per raw input and g per cask day; quantities are
items and days are game days. This preserves the handbook's reference-price
projection. Profession/event repricing and complete game cask simulation are
separate consumers and are not inferred here.
"""

import math
import re

from stardew_guide.domain.crops import processing_routes


def _norm(value):
    return re.sub(r"^\([A-Za-z]+\)", "", str(value))


def _number(value, field, *, positive=False):
    if (
        type(value) not in (int, float)
        or type(value) is float
        and not math.isfinite(value)
        or (value <= 0 if positive else value < 0)
    ):
        raise ValueError(
            field
            + " must be a finite "
            + ("positive" if positive else "nonnegative")
            + " number"
        )


def _multiplier(value):
    if type(value) not in (int, float, str):
        raise ValueError("Cask multiplier must be a finite nonnegative source number")
    try:
        result = float(value)
    except (ValueError, OverflowError) as error:
        raise ValueError(
            "Cask multiplier must be a finite nonnegative source number"
        ) from error
    if not math.isfinite(result) or result < 0:
        raise ValueError("Cask multiplier must be a finite nonnegative source number")
    return result


def evaluate(route, rules):
    """Return ordered reference facts, or None for a non-aging/disabled route.

    Wine/beer/mead/pale-ale references retain their explicit fallback rates.
    Each matching cask rule overwrites the preceding rate in source order;
    only its first output supplies AgingMultiplier, defaulting to one.
    """
    if not isinstance(route, dict) or not isinstance(rules, (list, tuple)):
        raise TypeError("Aging needs an explicit route and ordered machine rules")
    if type(route["disabled"]) is not bool:
        raise TypeError("Aging route disabled condition must be bool")
    if not isinstance(route["final"], str) or not route["final"].strip():
        raise ValueError("Aging needs a stable final item ID")
    if route["disabled"] or route["conditionStatus"] != "unconditional":
        return None
    final = route["final"]
    multiplier = {"348": 1, "346": 2, "303": 1.66, "459": 2}.get(final)
    for rule in rules:
        if not isinstance(rule, dict):
            raise TypeError("Aging machine rule must be an object")
        if _norm(rule["_machine"]) == "163" and any(
            _norm(trigger.get("RequiredItemId")) == final
            for trigger in rule.get("Triggers", [])
        ):
            outputs = rule["OutputItem"]
            if (
                not isinstance(outputs, (list, tuple))
                or not outputs
                or not isinstance(outputs[0], dict)
            ):
                raise ValueError("A matching cask rule needs its first output record")
            custom = outputs[0].get("CustomData", {})
            if not isinstance(custom, dict):
                raise ValueError("A matching cask output needs explicit custom data")
            multiplier = _multiplier(custom.get("AgingMultiplier", 1))
    if multiplier is None or multiplier == 0:
        return None
    steps = route["steps"]
    if (
        not isinstance(steps, (list, tuple))
        or not steps
        or not isinstance(steps[-1], dict)
    ):
        raise ValueError("An aging route needs its final step record")
    last = steps[-1]
    count, raw_count, base = route["outputCount"], route["rawCount"], last["price"]
    _number(count, "Aging output count", positive=True)
    _number(raw_count, "Aging raw count", positive=True)
    _number(base, "Aging product price")
    _number(route["gross"], "Aging original gross")
    _number(route["fuelCost"], "Aging fuel cost")
    days = math.ceil(56 / multiplier)
    gross = processing_routes.truncate(base * 2 * 1.4) * count
    return {
        "days": days,
        "gross": gross,
        "perRaw": (gross - route["fuelCost"]) / raw_count,
        "extraPerCaskDay": (gross - route["gross"]) / days,
        "rawCount": raw_count,
    }
