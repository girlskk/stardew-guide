"""Crop harvest facts and bush dates from explicit current source records.

Quantities are expected items per harvest; growth and regrow are game days.
The ordered output retains unpriced seed bonuses separately from sale yields.
Calendar harvest counts, acquisition, prices, names and provenance are callers.
"""

import math
import re
import struct
from typing import TypedDict


class HarvestFacts(TypedDict):
    item: str
    growth: int
    regrow: int
    yields: dict[str, int | float]
    bonusSeeds: int | float


def farming_experience(base_price, *, harvest_method, junimo=False):
    """XP per successful ordinary crop harvest, native 1.6.15 Crop.harvest.

    The caller excludes forage/wild crops and unverified Mod overrides. The
    native method reads the ordinary Object.Price after harvest transformation,
    converts 16*ln(0.018*price+1) to float32, then Math.Round uses ties-to-even.
    Quality, sale professions and stack counts do not change this one XP award.
    Natural grab/scythe methods both reach that award; Junimos skip player XP.
    """
    _integer(base_price, "ordinary object price")
    _require(base_price >= 0, "a nonnegative ordinary object price")
    _require(type(junimo) is bool, "Junimo flag as bool")
    if type(harvest_method) is bool or harvest_method not in (0, 1, "Grab", "Scythe"):
        return None
    if junimo:
        return 0
    value = 16 * math.log(0.018 * base_price + 1, math.e)
    value = struct.unpack("f", struct.pack("f", value))[0]
    return round(value)


def bush_dates(condition):
    """Return explicit day-of-month facts; never assume an unknown query is daily."""
    if condition is None or condition == "":
        return list(range(1, 29))
    if not isinstance(condition, str):
        raise ValueError("Bush production condition must be a string or null")
    if condition == "DAY_OF_MONTH even":
        return list(range(2, 29, 2))
    tokens = condition.split()
    if (
        len(tokens) < 2
        or tokens[0] != "DAY_OF_MONTH"
        or any(not re.fullmatch(r"[0-9]+", token) for token in tokens[1:])
    ):
        raise ValueError("Unsupported bush production condition: " + condition)
    dates = [int(token) for token in tokens[1:]]
    if any(day < 1 for day in dates):
        raise ValueError("Bush production candidate days must be positive")
    return [day for day in dates if day <= 28]


def _require(condition, message):
    if not condition:
        raise ValueError("Crop harvest requires " + message)


def _item_id(value):
    _require(
        isinstance(value, str) and bool(value) and not value.isspace(),
        "a stable item ID",
    )
    value = value[3:] if value.startswith("(O)") else value
    _require(
        bool(value) and not value.isspace() and not value.startswith("("),
        "an object item ID",
    )
    return value


def _integer(value, field):
    _require(type(value) is int, field + " as an integer")
    return value


def _number(value, field):
    _require(
        type(value) in (int, float) and math.isfinite(value),
        field + " as a finite number",
    )
    return value


def _probability(condition):
    if condition is None or condition == "":
        return 1
    _require(isinstance(condition, str), "a drop condition string or null")
    match = re.fullmatch(
        r"RANDOM ([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)", condition
    )
    _require(match is not None, "an empty condition or a complete RANDOM probability")
    probability = _number(float(match[1]), "drop probability")
    _require(0 <= probability <= 1, "a drop probability between 0 and 1")
    return probability


def _drops(seed, override, yields, bonus_seeds, object_categories):
    _require(isinstance(override, dict), "a phase override object")
    ignore = override.get("IgnoreDefaultDrops", False)
    _require(type(ignore) is bool, "IgnoreDefaultDrops as bool")
    if ignore:
        yields = {}
    drops = override.get("Drops", [])
    _require(isinstance(drops, list), "Drops as an ordered array")
    for drop in drops:
        _require(isinstance(drop, dict), "a drop record")
        item = _item_id(drop["ItemId"])
        probability = _probability(drop.get("PerItemCondition"))
        minimum = max(1, _integer(drop.get("MinStack", 1), "drop MinStack"))
        maximum = max(
            1, _integer(drop.get("MaxStack", drop.get("MinStack", 1)), "drop MaxStack")
        )
        quantity = probability * (minimum + maximum) / 2
        if item == seed and object_categories.get(item) == -74:
            bonus_seeds += quantity
        elif item in object_categories:
            yields[item] = yields.get(item, 0) + quantity
    return yields, bonus_seeds


def _early_override(seed, crop, phases, overrides):
    _require(seed == "Cornucopia_MungBeans", "a supported early-harvest seed")
    _require(
        phases[0] == 1 and sum(phases) == 6, "the captured early-harvest phase timing"
    )
    _require(
        _item_id(crop["HarvestItemId"]) == "Cornucopia_BeanSprouts",
        "the captured early-harvest item",
    )
    override = overrides.get("1")
    _require(
        isinstance(override, dict)
        and override.get("IgnoreDefaultDrops") is True
        and type(override.get("RegrowDays")) is int
        and override["RegrowDays"] == -1
        and type(override.get("NewPhase")) is int
        and override["NewPhase"] == -1,
        "the captured early-harvest termination rule",
    )
    drops = override.get("Drops")
    _require(
        isinstance(drops, list) and len(drops) == 3,
        "the captured three early-harvest drops",
    )
    _require(
        all(
            isinstance(drop, dict)
            and _item_id(drop.get("ItemId")) == "Cornucopia_BeanSprouts"
            and max(1, _integer(drop.get("MinStack", 1), "early MinStack")) == 1
            and max(
                1,
                _integer(
                    drop.get("MaxStack", drop.get("MinStack", 1)), "early MaxStack"
                ),
            )
            == 1
            for drop in drops
        ),
        "the captured unit early-harvest drops",
    )
    _require(
        [_probability(drop.get("PerItemCondition")) for drop in drops] == [1, 0.7, 0.3],
        "the captured early-harvest probabilities",
    )
    return override


def evaluate(
    seed, crop, extension, *, object_categories, farming_level, early
) -> HarvestFacts:
    """Return item/growth/regrow/yields/bonusSeeds without reading any source.

    seed is the unqualified base planting ID. Crop/extension retain the current
    game's raw field names; extension may be None. object_categories maps
    normalized stable object IDs to categories. farming_level and early are required.
    """
    _require(
        isinstance(seed, str)
        and bool(seed)
        and not seed.isspace()
        and not seed.startswith("("),
        "a base seed ID",
    )
    _require(isinstance(crop, dict), "a crop record")
    _require(
        extension is None or isinstance(extension, dict), "an extension object or null"
    )
    _require(isinstance(object_categories, dict), "an explicit object-category mapping")
    _integer(farming_level, "farming level")
    _require(farming_level >= 0, "a nonnegative farming level")
    _require(type(early) is bool, "early as bool")
    item = _item_id(crop["HarvestItemId"])
    _require(
        item in object_categories,
        "the primary harvest object in the supplied catalogue",
    )
    phases = crop["DaysInPhase"]
    _require(
        isinstance(phases, list)
        and bool(phases)
        and all(type(day) is int and day >= 0 for day in phases)
        and sum(phases) > 0,
        "nonnegative integer phases with positive total growth",
    )
    growth = sum(phases)
    regrow = _integer(crop.get("RegrowDays", -1), "RegrowDays")
    chance = _number(crop.get("ExtraHarvestChance", 0), "ExtraHarvestChance")
    _require(chance >= 0, "a nonnegative extra-harvest chance")
    chance = min(0.9, chance)
    minimum = max(1, _integer(crop.get("HarvestMinStack", 1), "HarvestMinStack"))
    increase = _number(
        crop.get("HarvestMaxIncreasePerFarmingLevel", 0),
        "HarvestMaxIncreasePerFarmingLevel",
    )
    _require(increase >= 0, "a nonnegative maximum-stack level increase")
    maximum = max(
        minimum,
        max(minimum, _integer(crop.get("HarvestMaxStack", 1), "HarvestMaxStack"))
        + math.floor(farming_level * increase),
    )
    yields = {item: (minimum + maximum) / 2 + (chance / (1 - chance) if chance else 0)}
    bonus_seeds = 0
    overrides = extension.get("YieldOverrides", {}) if extension is not None else {}
    _require(isinstance(overrides, dict), "YieldOverrides as a phase mapping")
    if early:
        override = _early_override(seed, crop, phases, overrides)
        yields, bonus_seeds = _drops(
            seed, override, yields, bonus_seeds, object_categories
        )
        _require(
            yields == {"Cornucopia_BeanSprouts": 2.0} and bonus_seeds == 0,
            "the captured early-harvest result",
        )
        # The verified alternative is an integral two-item plan in the current
        # output contract, unlike ordinary expected yields serialized as float.
        yields = {"Cornucopia_BeanSprouts": 2}
        growth, regrow = phases[0], -1
    else:
        for phase, override in overrides.items():
            _require(
                isinstance(phase, str) and re.fullmatch(r"\d+", phase) is not None,
                "decimal source phase keys",
            )
            if int(phase) != len(phases):
                continue
            yields, bonus_seeds = _drops(
                seed, override, yields, bonus_seeds, object_categories
            )
            regrow = _integer(override.get("RegrowDays", regrow), "override RegrowDays")
    return {
        "item": item,
        "growth": growth,
        "regrow": regrow,
        "yields": yields,
        "bonusSeeds": bonus_seeds,
    }
