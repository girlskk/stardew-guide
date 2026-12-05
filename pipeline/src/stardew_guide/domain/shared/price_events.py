"""纯计算明确的事件价格选项，独立于数据读取、环境和视图。"""

import copy


def enabled(events, identifier):
    if not isinstance(events, dict) or type(events.get(identifier, False)) is not bool:
        raise TypeError("Price events require explicit boolean conditions")
    return events.get(identifier, False)


def object_prices(objects, rules, events, *, field="Price"):
    """返回新的物品事实，包含当前条件下的基础金币单价。"""
    result = dict(objects)
    for identifier, rule in rules.items():
        active = enabled(events, identifier)
        if rule["contentPack"] != "SVE" or rule["eventId"] != "5407917":
            raise ValueError("Unknown current native object-price event")
        for native, prices in rule["prices"].items():
            if set(prices) != {"base", "active"} or any(
                type(value) is not int or value < 0 for value in prices.values()
            ):
                raise ValueError("Invalid event base price facts")
            if native not in objects or objects[native][field] not in prices.values():
                raise ValueError("Event base price needs revalidation: " + native)
            result[native] = {
                **objects[native],
                field: prices["active" if active else "base"],
            }
    return result


def route_values(route, events):
    """选择由同一原生路线算法生成的稀疏路线事实。"""
    result = route
    for identifier, values in route.get("eventValues", {}).items():
        if enabled(events, identifier):
            result = {**result, **values}
    return result


def data_values(data, events):
    """在现有职业计算之前应用显式价格与路线数据。"""
    result = copy.deepcopy(data)
    result["objects"] = object_prices(
        result["objects"], data.get("priceEvents", {}), events, field="price"
    )
    result["routes"] = {
        native: [route_values(route, events) for route in routes]
        for native, routes in result["routes"].items()
    }
    return result
