"""Captured object queries for reference quotes and possible gold purchases.

These are two intentionally different matching contracts. Reference quotes use
the original narrow per-item grammar and first-ID comparison; purchases also
support captured object pools and item-only compound conditions. Neither reads
assets or evaluates a player's game state. Unsupported or malformed queries
cannot establish a source, including when nested inside a negated condition.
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
    """Return a bare object ID; other item types or empty IDs are not objects."""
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
    # The quote matcher historically strips any source item qualifier. This is
    # deliberately different from the object-only purchase matcher.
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
    """Match the quote adapter's narrow, first-ID per-item condition grammar."""
    _inputs(item_id, obj)
    _query(query)
    if query is None or query == "":
        return True
    # A richer parser here would silently turn additional sources into quotes.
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
    """Split conjunctions while preserving commas in quoted subconditions."""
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
    """Match supported captured item conditions, without player-state GSQs."""
    _inputs(item_id, obj)
    _query(query)
    if query is None or query == "":
        return True
    return _purchase_value(query, item_id, obj) is True


def query_matches(query, item_id, obj, *, avoid_repeat):
    """Whether a captured item query can yield this object at some visit."""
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
        # Captured RSV has inverted prev.Add handling when avoidRepeat=true.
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
        # Buyback and other item types do not establish an object purchase.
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
