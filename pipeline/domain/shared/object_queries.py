"""参考报价和可能的金币购买所用的已采集物品查询规则。

参考报价使用原有的窄范围逐物品语法和首个 ID 匹配。
购买匹配还支持已采集的物品池和仅涉及物品的复合条件。
两者都独立于资产读取及玩家状态。
不支持或格式错误的查询无法证实来源，即使查询位于否定条件中。
"""

import json
import math
import re
from collections.abc import Mapping


def _inputs(item_id, obj):
    if not isinstance(item_id, str) or not item_id or any(c.isspace() for c in item_id):
        raise ValueError("Object query item_id must be an explicit nonempty ID")
    if not isinstance(obj, Mapping):
        raise TypeError("Object query record must be a mapping")


def _query(query):
    if query is not None and not isinstance(query, str):
        raise TypeError("Object query must be a string or null")


def object_id(value):
    """返回裸物品 ID。其他物品类型或空 ID 无法匹配。"""
    _query(value)
    if not value or any(c.isspace() for c in value):
        return None
    if value.startswith("("):
        if not value.startswith("(O)"):
            return None
        bare = value[3:]
        return bare if bare and not bare.startswith("(") else None
    return value


def _simple_id(value):
    # 报价匹配历来会去掉来源中任意物品类型限定符。
    # 购买匹配仅接受普通物品类型，适用范围更窄。
    return re.sub(r"^\([A-Za-z]+\)", "", value)


def _item_tags(item_id, obj):
    values = obj.get("ContextTags") or []
    if not isinstance(values, (list, tuple, set)) or any(
        not isinstance(v, str) for v in values
    ):
        raise TypeError("Object ContextTags must be a string collection or null")
    name = obj.get("Name", item_id)
    if not isinstance(name, str):
        raise TypeError("Object Name must be a string")
    tags = set(values)
    tags.update(
        ["id_o_" + item_id.lower(), "item_" + re.sub("[^a-z0-9]+", "_", name.lower())]
    )
    categories = {
        -74: "category_seeds",
        -75: "category_vegetable",
        -79: "category_fruits",
        -80: "category_flowers",
    }
    category = obj.get("Category")
    if category in categories:
        tags.add(categories[category])
    return tags


def reference_matches(query, item_id, obj):
    """按报价适配器的窄范围逐物品条件匹配首个 ID。"""
    _inputs(item_id, obj)
    _query(query)
    if query is None or query == "":
        return True
    # 扩展此处解析规则会把更多来源悄然纳入报价。
    if '"' in query:
        return False
    matches = []
    for term in query.split(","):
        term = term.strip()
        negate = term.startswith("!")
        body = term[1:].strip() if negate else term
        parts = body.split()
        if not body or body.startswith("!") or len(parts) < 3 or parts[1] != "Target":
            return False
        if parts[0] == "ITEM_CONTEXT_TAG":
            tags = _item_tags(item_id, obj)
            match = all(tag in tags for tag in parts[2:])
        elif parts[0] == "ITEM_ID":
            match = _simple_id(parts[2]) == item_id
        else:
            return False
        matches.append(match != negate)
    return all(matches)


def _terms(query):
    """拆分“且”条件，同时保留带引号的子条件中的逗号。"""
    terms, start, quoted, escaped = [], 0, False, False
    for index, char in enumerate(query):
        if escaped:
            escaped = False
        elif quoted and char == "\\":
            escaped = True
        elif char == '"':
            quoted = not quoted
        elif char == "," and not quoted:
            terms.append(query[start:index])
            start = index + 1
    if quoted or escaped:
        return None
    terms.append(query[start:])
    return terms


def _tokens(query):
    tokens, end = [], 0
    for match in re.finditer(r'"(?:\\.|[^"\\])*"|[^\s"]+', query):
        gap = query[end : match.start()]
        if (tokens and not gap) or gap and not gap.isspace():
            return None
        token = match[0]
        if token.startswith('"'):
            try:
                token = json.loads(token)
            except ValueError:
                return None
        tokens.append(token)
        end = match.end()
    if query[end:].strip():
        return None
    return tokens


def _purchase_value(query, item_id, obj):
    terms = _terms(query)
    if terms is None:
        return None
    values = []
    for term in terms:
        term = term.strip()
        negate = term.startswith("!")
        body = term[1:].strip() if negate else term
        if not body or body.startswith("!"):
            return None
        tokens = _tokens(body)
        if not tokens:
            return None
        key = tokens[0]
        if key.lower() in ("true", "false") and len(tokens) == 1:
            match = key.lower() == "true"
        elif key in ("ANY", "ALL"):
            if len(tokens) < 2 or any(not token.strip() for token in tokens[1:]):
                return None
            children = [_purchase_value(value, item_id, obj) for value in tokens[1:]]
            if any(value is None for value in children):
                return None
            match = any(children) if key == "ANY" else all(children)
        elif len(tokens) < 2 or tokens[1] != "Target":
            return None
        elif key == "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY" and len(tokens) == 2:
            category = obj.get("Category", 0)
            if type(category) is not int:
                raise TypeError("Object Category must be an integer")
            match = category < 0
        elif len(tokens) < 3 or any(not token for token in tokens[2:]):
            return None
        elif key == "ITEM_CONTEXT_TAG":
            match = all(tag in _item_tags(item_id, obj) for tag in tokens[2:])
        elif key == "ITEM_ID":
            match = item_id in [object_id(value) for value in tokens[2:]]
        elif key == "ITEM_CATEGORY":
            match = str(obj.get("Category", 0)) in tokens[2:]
        elif key == "ITEM_OBJECT_TYPE":
            match = obj.get("Type") in tokens[2:]
        else:
            return None
        values.append(match != negate)
    return all(values)


def purchase_matches(query, item_id, obj):
    """匹配受支持的已采集物品条件，无需解析玩家状态 GSQ。"""
    _inputs(item_id, obj)
    _query(query)
    if query is None or query == "":
        return True
    return _purchase_value(query, item_id, obj) is True


def query_matches(query, item_id, obj, *, avoid_repeat):
    """判断采集到的物品查询能否在某次访问中产出该物品。"""
    _inputs(item_id, obj)
    _query(query)
    if type(avoid_repeat) is not bool:
        raise TypeError("Object query avoid_repeat must be an explicit boolean")
    if not query:
        return False
    parts = query.split()
    if not parts:
        return False
    if len(parts) == 1:
        return (
            parts[0] not in ("ALL_ITEMS", "RANDOM_ITEMS", "rsv_choose_k")
            and object_id(query) == item_id
        )
    if parts[0] == "rsv_choose_k":
        # 采集到的 RSV 规则在 avoidRepeat=true 时反向处理 prev.Add 的结果。
        return (
            not avoid_repeat
            and len(parts) > 2
            and re.fullmatch(r"\d+", parts[1]) is not None
            and int(parts[1]) > 0
            and item_id in [object_id(value) for value in parts[2:]]
        )
    if parts[0] not in ("ALL_ITEMS", "RANDOM_ITEMS") or parts[1] not in (
        "(O)",
        "Object",
        "O",
    ):
        # 回购和其他物品类型不足以证明可以购买该物品。
        return False
    tail, numbers = parts[2:], []
    while tail and re.fullmatch(r"-?\d+", tail[0]):
        numbers.append(int(tail[0]))
        tail = tail[1:]
    if len(numbers) > 2 or numbers and parts[0] != "RANDOM_ITEMS":
        return False
    if any(flag not in ("@isRandomSale", "@requirePrice") for flag in tail):
        return False
    if numbers:
        if not re.fullmatch(r"-?\d+", item_id):
            return False
        if int(item_id) < numbers[0] or len(numbers) > 1 and int(item_id) > numbers[1]:
            return False
    if "@isRandomSale" in tail:
        excluded = obj.get("ExcludeFromRandomSale", False)
        if type(excluded) is not bool:
            raise TypeError("Object ExcludeFromRandomSale must be a boolean")
        if excluded:
            return False
    if "@requirePrice" in tail:
        price = obj.get("Price", 0)
        if (
            type(price) not in (int, float)
            or type(price) is float
            and not math.isfinite(price)
        ):
            raise ValueError("Object Price must be a finite number")
        if price <= 0:
            return False
    return True
