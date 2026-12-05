"""Pure explicit event-price selection; no data, environment or view reads."""

import copy


def enabled(events, identifier):
    if not isinstance(events, dict) or type(events.get(identifier, False)) is not bool:
        raise TypeError("Price events require explicit boolean conditions")
    return events.get(identifier, False)


def object_prices(objects, rules, events, *, field="Price"):
    """Return fresh object facts with current conditional base g/item prices."""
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
    """Select sparse route facts produced by the same native route algorithm."""
    result = route
    for identifier, values in route.get("eventValues", {}).items():
        if enabled(events, identifier):
            result = {**result, **values}
    return result


def data_values(data, events):
    """Apply explicit prices/routes before the existing profession calculation."""
    result = copy.deepcopy(data)
    result["objects"] = object_prices(
        result["objects"], data.get("priceEvents", {}), events, field="price"
    )
    result["routes"] = {
        native: [route_values(route, events) for route in routes]
        for native, routes in result["routes"].items()
    }
    return result
