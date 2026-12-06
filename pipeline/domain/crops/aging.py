"""从显式有序的作物路线设备记录计算铱星陈酿参考值。

计价单位为每批、每件原材料和每陈酿桶天的金币数。
数量以件计，天数为游戏天。结果保留手册的参考价格投影。
职业与事件重定价和完整原生陈酿模拟由各自消费者负责。
"""

import math

from pipeline.domain.crops import processing_routes
from pipeline.domain.shared.item_identity import unqualified_item_id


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
    """返回有序参考事实。非陈酿路线和已停用路线返回 None。

    葡萄酒、啤酒、蜂蜜酒与淡啤酒保留明确的回退速率。
    按来源顺序，每条匹配的陈酿桶规则覆盖前一速率。
    仅取该规则首个产出的 AgingMultiplier，默认值为一。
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
        if unqualified_item_id(rule["_machine"]) == "163" and any(
            unqualified_item_id(trigger.get("RequiredItemId")) == final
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
