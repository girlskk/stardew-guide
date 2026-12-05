"""Explicit new planting and mature cross-season regrowth estimates.

Days and intervals are game days. Harvest/seed totals are integer counts; an
``all`` query returns per-applicable-season averages alongside complete totals.
Regrowth estimates do not carry an exact previous harvest or growth phase.
Winter-to-spring is adjacent. Four-season plants use one spring-anchored year.
No prices, source access, display labels or personal progress are inferred.
"""

import math

SEASONS = ("spring", "summer", "fall", "winter")


def evaluate(growth, seasons, *, season, start_day, mode):
    if mode not in ("new-each-season", "continuous-regrowth"):
        raise ValueError("Season calendar requires an explicit current planting mode")
    if growth is None:
        return None
    if (
        not isinstance(seasons, (list, tuple))
        or not seasons
        or any(type(value) is not str or value not in SEASONS for value in seasons)
        or len(set(seasons)) != len(seasons)
    ):
        raise ValueError("Season calendar requires unique native season IDs")
    if season not in (*SEASONS, "all"):
        raise ValueError("Season calendar requires an explicit season query")
    if type(start_day) is not int or not 1 <= start_day <= 28:
        raise ValueError("Season calendar requires a planting day from 1 to 28")
    if (
        not isinstance(growth, dict)
        or type(growth.get("days")) is not int
        or growth["days"] < 1
        or type(growth.get("regrow")) is not int
    ):
        raise ValueError("Season calendar requires integer growth and regrow days")
    cost = growth.get("seedCost")
    if (
        "seedCost" not in growth
        or cost is not None
        and (type(cost) not in (int, float) or not math.isfinite(cost) or cost < 0)
    ):
        raise ValueError("Season calendar requires explicit seed cost or null")
    allowed = set(seasons)
    if season != "all" and season not in allowed:
        return None
    ordered = [value for value in SEASONS if value in allowed]
    starts = (
        [0]
        if len(allowed) == 4
        else [
            index
            for index, value in enumerate(SEASONS)
            if value in allowed and SEASONS[(index - 1) % 4] not in allowed
        ]
    )
    run_starts = {}
    for index in starts:
        for offset in range(4):
            value = SEASONS[(index + offset) % 4]
            if value not in allowed:
                break
            run_starts[value] = SEASONS[index]
    selected = ordered if season == "all" else [season]
    by_season = {}
    for value in selected:
        regrowth = (
            mode == "continuous-regrowth"
            and growth["regrow"] > 0
            and run_starts[value] != value
        )
        day = 1 if regrowth and season == "all" else start_day
        active_days = 29 - day
        if regrowth:
            harvests = active_days // growth["regrow"]
            seeds = 0
        else:
            remaining = 28 - day
            if remaining < growth["days"]:
                harvests = 0
            elif growth["regrow"] > 0:
                harvests = 1 + (remaining - growth["days"]) // growth["regrow"]
            else:
                harvests = remaining // growth["days"]
            seeds = 1 if growth["regrow"] > 0 else max(1, harvests)
        by_season[value] = {
            "harvests": harvests,
            "seeds": seeds,
            "activeDays": active_days,
            "calculation": "regrowth" if regrowth else "new",
            "startDay": day,
            "runStart": run_starts[value] if regrowth else value,
        }
    totals = {
        key: sum(value[key] for value in by_season.values())
        for key in ("harvests", "seeds", "activeDays")
    }
    count = len(selected)
    return {
        "days": growth["days"],
        "regrow": growth["regrow"],
        "seedCost": cost,
        "season": season,
        "mode": mode,
        "startDay": start_day,
        "seasonCount": count,
        **{
            key: totals[key] / count if season == "all" else totals[key]
            for key in ("harvests", "seeds", "activeDays")
        },
        "totals": totals,
        "bySeason": by_season,
    }


def net(calendar, per_harvest):
    """Settle an explicit calendar with already priced per-harvest net g."""
    if calendar is None:
        return None
    if type(per_harvest) not in (int, float) or not math.isfinite(per_harvest):
        raise ValueError("Calendar return requires finite per-harvest net gold")
    if calendar["seeds"] and calendar["seedCost"] is None:
        return None
    return calendar["harvests"] * per_harvest - calendar["seeds"] * (
        calendar["seedCost"] or 0
    )
