"""从明确的生长阶段计算加速与单季收获日历。

阶段时长和再生周期均以游戏天计。阶段缩减沿用原生 float32 加法及最多三轮的限制，
日历从第 1 天至第 28 天。
获取方式、职业标签、种子价格及展示文案由调用方处理。
"""

import math
import struct

# 原生 HoeDirt.GetFertilizerSpeedBoost 的标识和系数。
# 其他土壤选项按无加速场景处理，树肥适用独立规则。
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
    """返回新计算的调整后整数阶段，保留哨兵值 99999。"""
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
    """根据明确的成熟天数统计第 1 至第 28 天的收获次数。"""
    if type(growth) is not int or growth < 1:
        raise ValueError("Growth interval must be a positive integer number of days")
    if type(regrow) is not int:
        raise TypeError("Regrow interval must be an integer number of days")
    return max(0, 1 + (27 - growth) // regrow) if regrow > 0 else 27 // growth


def growth_calendar(phases, *, boost, agriculturist, paddy, early, regrow):
    """返回一格新播种作物的成熟天数、再生周期、收获数及种子数。"""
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
    """根据原生阶段返回选定的成熟天数与已应用规则的位标记。

    位标记分别为农业学家 1、生长加速肥 2、水田 4。
    若计算采用的系数确实缩短当前收获方式使用的阶段，即记录相应规则。
    标记与各系数单独节省的整数天数无关。
    早收只使用阶段零，后续阶段的变化无需计入。
    ``near_water`` 表明在花盆外通过了原生水域检查。
    非水田作物不使用该系数及相应标记。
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
    """提供十六种场景，输入保持不变，顺序先按肥料再按职业和近水条件。

    各轴的名称属于载荷合同。每个单元格均为新值，
    格式为 ``[game_days_to_selected_harvest, applied_rule_mask]``。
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
