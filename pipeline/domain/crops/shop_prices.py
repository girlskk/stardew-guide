"""从显式的现役商店价格记录提供种子和苗木参考报价。

金额为每件商品折合金币。None 表示参考价未确定，零表示已知零价。
枚举整数与名称都来自现役游戏采集格式。
计算独立于玩家状态、资产读取和展示标签。
"""

import math
import re
from itertools import product


def _number(value, field):
    if (
        type(value) not in (int, float)
        or type(value) is float
        and not math.isfinite(value)
    ):
        raise ValueError(field + " must be a finite number")


def constant_condition(query):
    """解析字面的“且”条件，游戏状态查询保留未知。"""
    if query is not None and not isinstance(query, str):
        raise TypeError("Shop condition must be a string or null")
    if not query:
        return True
    # ANY 或 ALL 内带引号的参数不会被拆成顶层的“且”条件。
    terms = re.split(
        r',(?=(?:[^"\\]*(?:\\.[^"\\]*)*"[^"\\]*(?:\\.[^"\\]*)*")*[^"\\]*(?:\\.[^"\\]*)*$)',
        query,
    )
    literals = [term.strip().lower() for term in terms if term.strip()]
    if any(term in ("false", "!true") for term in literals):
        return False
    if all(term in ("true", "!false") for term in literals):
        return True
    return None


def modified_price(value, modifiers, mode="Stack", include_conditions=()):
    """应用一层有序的定价规则，整层完成后才截断。

    Minimum 和 Maximum 将每个生效修正作用于初始输入。
    Stack 将后一个修正作用于前一步的结果。其他规则能确定参考价时，
    省略未知条件。无此依据时，保留价格未知。
    明确指定的条件独立于个人玩家进度。
    """
    if value is None:
        return None
    _number(value, "Shop base price")
    if modifiers is not None and not isinstance(modifiers, (list, tuple)):
        raise TypeError("Shop modifiers must be an ordered array or null")
    if not isinstance(include_conditions, (list, tuple)) or any(
        not isinstance(condition, str) for condition in include_conditions
    ):
        raise TypeError("Included shop conditions must be an explicit string array")
    if type(mode) not in (str, int, type(None)):
        raise TypeError("Shop modifier mode must be a source integer, string or null")
    active, conditional = [], False
    for modifier in modifiers or []:
        if not isinstance(modifier, dict):
            raise TypeError("Shop modifier must be an object")
        condition = modifier.get("Condition")
        state = constant_condition(condition)
        if state is False:
            continue
        if state is None and condition not in include_conditions:
            conditional = True
            continue
        random_amount = modifier.get("RandomAmount")
        if random_amount is not None:
            if not isinstance(random_amount, list):
                raise TypeError("Random shop amounts must be an array or null")
            for amount in random_amount:
                _number(amount, "Random shop amount")
            if random_amount:
                return None
        active.append(modifier)
    if conditional and not active:
        return None
    mode = {0: "Stack", 1: "Minimum", 2: "Maximum", None: "Stack"}.get(mode, mode)
    if mode not in ("Stack", "Minimum", "Maximum"):
        return None
    values, current = [], value
    for modifier in active:
        original = current if mode == "Stack" else value
        operation, amount = modifier.get("Modification"), modifier.get("Amount", 0)
        if operation is not None and type(operation) not in (str, int):
            raise TypeError(
                "Shop modification must be a source integer, string or null"
            )
        _number(amount, "Shop modifier amount")
        if operation in (2, "Multiply"):
            result = original * amount
        elif operation in (0, "Add"):
            result = original + amount
        elif operation in (1, "Subtract"):
            result = original - amount
        elif operation in (3, "Divide") and amount:
            result = original / amount
        elif operation in (4, "Set"):
            result = amount
        else:
            return None
        _number(result, "Modified shop price")
        current = result
        values.append(result)
    result = (
        (
            min(values)
            if mode == "Minimum"
            else max(values)
            if mode == "Maximum"
            else current
        )
        if values
        else value
    )
    return int(result)


def offer_price(value, entry, shop, include_conditions=()):
    """先应用条目、再应用商店价格层，分别保留原有的截断。"""
    if not isinstance(entry, dict) or not isinstance(shop, dict):
        raise TypeError("Shop price layers require explicit entry and shop objects")
    ignore_shop = entry.get("IgnoreShopPriceModifiers", False)
    if type(ignore_shop) is not bool:
        raise TypeError("Ignore shop modifiers condition must be bool")
    value = modified_price(
        value,
        entry.get("PriceModifiers"),
        entry.get("PriceModifierMode"),
        include_conditions,
    )
    if not ignore_shop:
        value = modified_price(
            value,
            shop.get("PriceModifiers"),
            shop.get("PriceModifierMode"),
            include_conditions,
        )
    return value


def offer_price_range(value, entry, shop, include_conditions=()):
    """计算已声明的原生 RandomAmount 有限选项中的最小和最大报价。

    枚举明确金额并复用同一套双层计算，包括各层的截断和
    Stack、Minimum 及 Maximum 规则。条件查询由调用方明确提供。
    """
    layers = [
        entry.get("PriceModifiers") or [],
        []
        if entry.get("IgnoreShopPriceModifiers")
        else shop.get("PriceModifiers") or [],
    ]
    slots = [
        (index, offset, modifier["RandomAmount"])
        for index, modifiers in enumerate(layers)
        for offset, modifier in enumerate(modifiers)
        if modifier.get("RandomAmount")
    ]
    for _, _, choices in slots:
        for amount in choices:
            _number(amount, "Random shop amount")
    values = []
    for choices in product(*(slot[2] for slot in slots)):
        copied = [[dict(modifier) for modifier in modifiers] for modifiers in layers]
        for (index, offset, _), amount in zip(slots, choices):
            copied[index][offset].update(Amount=amount, RandomAmount=None)
        price = offer_price(
            value,
            {**entry, "PriceModifiers": copied[0]},
            {**shop, "PriceModifiers": copied[1]},
            include_conditions,
        )
        if price is None:
            return None
        values.append(price)
    return [min(values), max(values)] if values else None


def reference_quote(offers):
    """根据结构化输入选择原始报价索引并计算参考价。

    优先选择已知且可重复购买的报价。在选定集合内，金币购买优先于以物易物，
    再比较价格。完全相同的报价保留来源顺序。
    限量易货能证实获取渠道，但种子成本需有独立报价。限量金币报价仍为已知价格。
    """
    if not isinstance(offers, (list, tuple)):
        raise TypeError("Reference offers must be an ordered array")
    known, repeatable = [], []
    for index, offer in enumerate(offers):
        if not isinstance(offer, dict):
            raise TypeError("Reference offer must be an object")
        if type(offer["limited"]) is not bool or type(offer["trade"]) is not bool:
            raise TypeError("Reference supply and trade conditions must be bool")
        price = offer["price"]
        if price is None:
            continue
        _number(price, "Reference offer price")
        if price < 0:
            raise ValueError("Reference offer price must be nonnegative")
        known.append((index, offer))
        if not offer["limited"]:
            repeatable.append((index, offer))
    if not known:
        return None
    index, chosen = min(
        repeatable or known, key=lambda row: (row[1]["trade"], row[1]["price"])
    )
    return {
        "offerIndex": index,
        "price": chosen["price"]
        if not chosen["limited"] or not chosen["trade"]
        else None,
    }
