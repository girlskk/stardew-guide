"""根据显式、有序的数值事实选择路线和计算工作量。

数量以件计，价格以金币计，工作量以设备天计，每设备天为 1600 加工分钟。
单批等待时间使用相同的原生设备天单位。路线索引指向完整输入数组，
包括已停用条目。计算无需使用展示名称或个人状态。
"""

import math
from typing import Literal, TypedDict


class Selection(TypedDict):
    item: str
    amount: int | float
    raw: int | float
    routeIndex: int | None
    unitNet: int | float


def _number(value, label, *, positive=False):
    if type(value) not in (int, float) or not math.isfinite(value):
        raise TypeError(label + " must be a finite number")
    if value < 0 or (positive and value == 0):
        raise ValueError(
            label + " must be " + ("positive" if positive else "nonnegative")
        )
    return value


def select_routes(
    yields, routes, raw_sales, *, mode: Literal["best", "raw", "chain"], machines=()
) -> list[Selection] | None:
    """为各产出分别选择一次，保留原始路线索引及同值次序。"""
    if mode not in ("best", "raw", "chain"):
        raise ValueError("Unknown processing selection mode: " + str(mode))
    if isinstance(machines, (str, bytes)):
        raise TypeError("Processing machines must be an explicit ID sequence")
    machines = tuple(machines)
    if any(not isinstance(machine, str) or not machine for machine in machines):
        raise ValueError("Processing machines require nonempty stable IDs")
    if mode == "chain" and not machines:
        raise ValueError("A processing chain requires at least one machine")
    if mode != "chain" and machines:
        raise ValueError("Only chain selection accepts machines")
    selected = []
    for item, amount in yields.items():
        _number(amount, "Yield amount")
        raw = _number(raw_sales[item], "Raw sale")
        chosen = None
        if mode != "raw":
            candidates = [
                (index, route)
                for index, route in enumerate(routes.get(item, []))
                if not route["disabled"]
                and route["conditionStatus"] == "unconditional"
                and (mode != "chain" or tuple(route["machines"]) == machines)
            ]
            chosen = max(candidates, key=lambda entry: entry[1]["net"], default=None)
        if mode == "best" and chosen is not None and chosen[1]["net"] <= raw:
            chosen = None
        if mode == "chain" and chosen is None:
            return None
        selected.append(
            {
                "item": item,
                "amount": amount,
                "raw": raw,
                "routeIndex": chosen[0] if chosen is not None else None,
                "unitNet": chosen[1]["net"] if chosen is not None else raw,
            }
        )
    return selected


def _selected_route(selection, routes):
    index = selection["routeIndex"]
    if index is None:
        return None
    values = routes[selection["item"]]
    if type(index) is not int or not 0 <= index < len(values):
        raise ValueError("Selected route index is outside its complete input array")
    route = values[index]
    if route["disabled"] or route["conditionStatus"] != "unconditional":
        raise ValueError("A selected route must be enabled")
    return route


def _batch_days(route):
    return (
        sum(
            step["days"] if step.get("days") else (step.get("minutes") or 0) / 1600
            for step in route["steps"]
        )
        if route is not None
        else 0
    )


def _accumulate(route, quantity, work):
    if route is None:
        return
    for step in route["steps"]:
        batches = quantity / step["input"]
        days = step["days"] if step.get("days") else (step.get("minutes") or 0) / 1600
        machine = work.setdefault(step["machine"], {"days": 0, "batches": 0})
        machine["bulk"] = machine.get("bulk", False) or step.get("bulk", False)
        machine["days"] += 0 if step.get("bulk") else batches * days
        machine["batches"] += batches
        quantity = batches * step["count"]


def route_work(route, quantity=1):
    """正向投影一条路线。批量设备工作量为零，但保留单批耗时。"""
    _number(quantity, "Processing quantity")
    work = {}
    _accumulate(route, quantity, work)
    return {"work": work, "batchDays": _batch_days(route)}


def harvest_work(selections, routes):
    """投影已经选中的产出，无需重新选择路线或合并工作量。"""
    if selections is None:
        raise ValueError("Harvest work requires an available selection")
    total, batch_days, work = 0, [], {}
    for selection in selections:
        amount = _number(selection["amount"], "Yield amount")
        route = _selected_route(selection, routes)
        total += amount * selection["unitNet"]
        batch_days.append(_batch_days(route))
        # 逐项累积每次产出和每一步。先汇总单位数量路线会改变共用设备的浮点运算结合顺序。
        _accumulate(route, amount, work)
    return {
        "perHarvest": total,
        "batchDays": sorted(set(batch_days)),
        "workPerHarvest": work,
        "daysPerHarvest": sum(machine["days"] for machine in work.values()),
    }


def batch_days(selections, routes):
    """返回未舍入的原生单批设备天数。无法计算时返回 None。"""
    if selections is None:
        return None
    days = []
    for selection in selections:
        route = _selected_route(selection, routes)
        days.append(_batch_days(route))
    return sorted(set(days))
