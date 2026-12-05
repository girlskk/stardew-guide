"""用明确的售价、产量和日历计算纯作物与树木类收获收益。

售价为每件金币数，产量为每次收获件数，生长与再生周期以游戏天计。
调用方提供已定价的原料以及有序合法路线的净值，并决定职业、事件和来源记录。
"""

import math

from stardew_guide.domain.crops import fertilizer


def require_kind_id(plant):
    """读取合同 1 的分类，kind 仅供展示。

    每条种植记录须使用来源适配器声明的精确字符串 ID，
    取值为 crop、fruit-tree 或 bush。没有声明时直接报错。
    """
    if not isinstance(plant, dict) or "kindId" not in plant:
        raise ValueError("Plant requires explicit kindId")
    value = plant["kindId"]
    if type(value) is not str or value not in ("crop", "fruit-tree", "bush"):
        raise ValueError("Plant kindId must be crop, fruit-tree or bush")
    return value


def require_plant_identity(plant):
    """返回明确的原生 O 类种子身份和独立收获规则 ID。

    ``seed`` 是不可拆解的种植行身份，其拼写与规则无关。
    以 __early 结尾的原生 ID 也是合法的普通身份。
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
    """根据结构化值计算参考季的收获次数。"""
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
    """投影单次收获、整季及持续收益，保留原始输入。

    ``crop`` 是明确的布尔值。树木类收获不扣除初始购种成本。
    作物成本未知时，单季净收益也未知。若再生无需再购买种子，持续净收益仍可计算。

    特意使用内置 sum、同值时优先直接出售的 max，以及既定运算结合顺序。
    整数和浮点混用时保持现行 Python 数值合同。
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
