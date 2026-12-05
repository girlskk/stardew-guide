"""Speed increases and one-season harvest calendars from explicit phases.

Phase and regrow values are game days. The phase reduction preserves the game's
float32 additions and three-pass limit; calendars start on day 1 and end day 28.
No acquisition, profession labels, seed prices or display strings are read here.
"""

import math
import struct

# Native HoeDirt.GetFertilizerSpeedBoost identities and coefficients. Other
# soil choices map to the no-speed scenario; tree fertilizer is another rule.
SPEED_SCENARIOS = (("none", 0), ("465", 0.1), ("466", 0.25), ("918", 0.33))
SOIL_SCENARIOS = (
    ("none", "none"),
    ("368", "none"),
    ("369", "none"),
    ("919", "none"),
    ("370", "none"),
    ("371", "none"),
    ("920", "none"),
    ("465", "465"),
    ("466", "466"),
    ("918", "918"),
)
GROWTH_AXES = {
    "fertilizer": ["none", "465", "466", "918"],
    "agriculturist": [False, True],
    "paddy": [False, True],
}


def speed_phases(phases, boost, agriculturist=False, paddy=False):
    """Return fresh adjusted integer phases, preserving the 99999 sentinel."""
    if not isinstance(phases, (list, tuple)) or not phases:
        raise ValueError("Growth phases must be a nonempty integer sequence")
    if any(type(day) is not int or day < 0 for day in phases):
        raise ValueError("Growth phases must contain nonnegative integer days")
    if type(boost) not in (int, float) or not math.isfinite(boost) or boost < 0:
        raise ValueError("Growth boost must be a finite nonnegative number")
    if type(agriculturist) is not bool or type(paddy) is not bool:
        raise TypeError("Growth profession and paddy conditions must be bool")
    days = list(phases)

    def f32(value):
        return struct.unpack("f", struct.pack("f", value))[0]

    combined = f32(boost)
    if paddy:
        combined = f32(combined + f32(0.25))
    if agriculturist:
        combined = f32(combined + f32(0.1))
    remaining = math.ceil(f32(sum(day for day in days if day != 99999) * combined))
    for _ in range(3):
        if remaining <= 0:
            break
        for index, day in enumerate(days):
            if (index > 0 or day > 1) and day != 99999 and day > 0:
                days[index] -= 1
                remaining -= 1
            if remaining <= 0:
                break
    return days


def harvest_count(growth, regrow):
    """Count harvests from day 1 through day 28 after explicit maturity days."""
    if type(growth) is not int or growth < 1:
        raise ValueError("Growth interval must be a positive integer number of days")
    if type(regrow) is not int:
        raise TypeError("Regrow interval must be an integer number of days")
    return max(0, 1 + (27 - growth) // regrow) if regrow > 0 else 27 // growth


def growth_calendar(phases, *, boost, agriculturist, paddy, early, regrow):
    """Return days/regrow/harvests/seeds for one newly planted crop plot."""
    if type(early) is not bool:
        raise TypeError("Early harvest condition must be bool")
    if type(regrow) is not int:
        raise TypeError("Regrow interval must be an integer number of days")
    adjusted = speed_phases(phases, boost, agriculturist=agriculturist, paddy=paddy)
    growth = adjusted[0] if early else sum(adjusted)
    if growth < 1:
        raise ValueError("A harvest calendar requires at least one growth day")
    harvests = harvest_count(growth, regrow)
    return {
        "days": growth,
        "regrow": regrow,
        "harvests": harvests,
        "seeds": 1 if regrow > 0 else max(1, harvests),
    }


def growth_conditions(phases, *, boost, agriculturist, near_water, is_paddy, early):
    """Return selected maturity days and applied-rule bits from native phases.

    Bits are agriculturist=1, speed fertilizer=2, paddy=4. They describe
    coefficients adopted by a calculation which shortened the phases used by
    this harvest method, not each coefficient's marginal integer-day saving.
    Early harvest uses only phase zero; changes to later phases do not count.
    ``near_water`` means the native water-area check passed outside a garden
    pot. Non-paddy crops never receive its coefficient or applied bit.
    """
    if any(type(value) is not bool for value in (near_water, is_paddy, early)):
        raise TypeError("Growth water, paddy eligibility and harvest mode must be bool")
    paddy = near_water and is_paddy
    adjusted = speed_phases(phases, boost, agriculturist=agriculturist, paddy=paddy)
    original_days = phases[0] if early else sum(phases)
    days = adjusted[0] if early else sum(adjusted)
    if days < 1:
        raise ValueError("A harvest calendar requires at least one growth day")
    applied = (
        ((1 if agriculturist else 0) | (2 if boost > 0 else 0) | (4 if paddy else 0))
        if days < original_days
        else 0
    )
    return [days, applied]


def growth_matrix(phases, *, is_paddy, early):
    """Sixteen immutable-input scenarios, fertilizer-major, then profession/water.

    Named axes are part of the payload contract. Each fresh cell is
    ``[game_days_to_selected_harvest, applied_rule_mask]``.
    """
    cells = [
        growth_conditions(
            phases,
            boost=boost,
            agriculturist=agriculturist,
            near_water=near_water,
            is_paddy=is_paddy,
            early=early,
        )
        for _, boost in SPEED_SCENARIOS
        for agriculturist in GROWTH_AXES["agriculturist"]
        for near_water in GROWTH_AXES["paddy"]
    ]
    return {
        "axes": {key: list(values) for key, values in GROWTH_AXES.items()},
        "cells": cells,
    }
