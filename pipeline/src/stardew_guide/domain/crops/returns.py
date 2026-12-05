"""Pure crop/wood harvest returns from explicit prices, yields and calendars.

Prices are g per item, yields are items per harvest and growth/regrow are game
days. Callers supply their own priced raw objects and ordered eligible route
net values; this module does not select professions, events or source records.
"""

import math

from stardew_guide.domain.crops import fertilizer


def require_kind_id(plant):
    """Read contract-1 classification, independent of the display-only kind.

    Every planting record requires one exact string ID: crop, fruit-tree or
    bush. The source adapter declares it; labels never supply a fallback.
    """
    if not isinstance(plant, dict) or "kindId" not in plant:
        raise ValueError("Plant requires explicit kindId")
    value = plant["kindId"]
    if type(value) is not str or value not in ("crop", "fruit-tree", "bush"):
        raise ValueError("Plant kindId must be crop, fruit-tree or bush")
    return value


def require_plant_identity(plant):
    """Return explicit native O seed identity and a separate harvest rule ID.

    ``seed`` is an opaque planting-row identity. Its spelling has no rule
    meaning; native IDs ending in __early are valid ordinary identities.
    """
    if not isinstance(plant, dict):
        raise ValueError("Plant requires explicit nativeSeedId and harvestRuleId")
    native, rule = plant.get("nativeSeedId"), plant.get("harvestRuleId")
    if (
        not isinstance(native, str)
        or not native
        or native.strip() != native
        or native.startswith("(")
        or any(ord(char) < 32 or ord(char) == 127 for char in native)
        or rule not in ("normal", "early-harvest")
        or rule == "early-harvest"
        and native != "Cornucopia_MungBeans"
    ):
        raise ValueError("Plant requires current nativeSeedId and harvestRuleId")
    return native, rule


def harvest_count(role, *, growth, regrow, dates=()):
    """Count a reference season's harvests without reading display labels."""
    if role == "crop":
        return fertilizer.harvest_count(growth, regrow)
    if role == "fruit-tree":
        return 28
    if role == "bush":
        return len(dates)
    raise ValueError("Unknown planting role: " + str(role))


def _number(value, field, *, negative=False):
    if (
        type(value) not in (int, float)
        or (type(value) is float and not math.isfinite(value))
        or (not negative and value < 0)
    ):
        raise ValueError(
            field
            + " must be a finite "
            + ("number" if negative else "nonnegative number")
        )


def evaluate(
    yields, raw_sales, route_nets, *, crop, growth, regrow, harvests, seed_cost
):
    """Project per-harvest, season and continuing returns without input changes.

    ``crop`` is an explicit bool. Woody harvests ignore the initial purchase
    cost. A crop with unknown cost has unknown season net; its continuing net
    is still known when regrowth needs no further seed purchase.

    Built-in sum, raw-first max ties and arithmetic association are deliberate:
    mixed integer/float amounts keep the current Python numeric contract.
    """
    if type(crop) is not bool:
        raise TypeError("Planting crop condition must be bool")
    if type(harvests) is not int or harvests < 0:
        raise ValueError("Harvests must be a nonnegative integer")
    if crop:
        if type(growth) is not int or growth < 1:
            raise ValueError("Crop growth must be a positive integer number of days")
        if type(regrow) is not int:
            raise TypeError("Crop regrow must be an integer number of days")
    if seed_cost is not None:
        _number(seed_cost, "Seed cost")
    for item, amount in yields.items():
        _number(amount, "Yield amount")
        _number(raw_sales[item], "Raw sale")
        for net in route_nets[item]:
            _number(net, "Route net", negative=True)
    per_harvest_direct = sum(
        raw_sales[item] * amount for item, amount in yields.items()
    )
    per_harvest_best = sum(
        max([raw_sales[item]] + route_nets[item]) * amount
        for item, amount in yields.items()
    )
    quantity = sum(yields.values())
    season_raw_gross = harvests * per_harvest_direct
    season_best_gross = harvests * per_harvest_best
    rate = (1 / regrow if regrow > 0 else 1 / growth) if crop else harvests / 28
    stable_gross = per_harvest_best * rate
    if crop:
        seeds = 1 if regrow > 0 else max(1, harvests)
        season_raw_net = (
            season_raw_gross - seeds * seed_cost if seed_cost is not None else None
        )
        season_best_net = (
            season_best_gross - seeds * seed_cost if seed_cost is not None else None
        )
        stable_net = (
            stable_gross - (seed_cost / growth if regrow <= 0 else 0)
            if seed_cost is not None or regrow > 0
            else None
        )
    else:
        season_raw_net = season_raw_gross
        season_best_net = season_best_gross
        stable_net = stable_gross
    return {
        "perHarvestDirect": per_harvest_direct,
        "perHarvestBest": per_harvest_best,
        "yield": quantity,
        "harvests": harvests,
        "seasonRawGross": season_raw_gross,
        "seasonBestGross": season_best_gross,
        "seasonRawNet": season_raw_net,
        "seasonBestNet": season_best_net,
        "stableGross": stable_gross,
        "stableNet": stable_net,
    }
