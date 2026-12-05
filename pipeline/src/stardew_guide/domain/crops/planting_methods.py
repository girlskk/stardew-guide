"""Planting method facts from explicit records and price conditions.

Prices and returns are g, quantities are items, and workload is device days.
Route indices refer to the complete original per-item arrays, including disabled
entries. Names, paths, times, content ownership and serialization are adapters.
"""

import math
from typing import Literal, TypedDict

from stardew_guide.domain.crops import prices, processing_work
from stardew_guide.domain.crops.returns import require_kind_id


class Method(TypedDict):
    id: str
    mode: Literal["best", "raw", "chain"]
    machines: tuple[str, ...]


def seasonal_raw_sales(plant, objects):
    """Return the seasonal batch-hour comparison's explicit reference prices.

    This reference uses the original epsilon/Tiller threshold. It is distinct
    from a current profession's sale matrix.
    """
    require_kind_id(plant)
    return {
        item: math.floor(
            objects[item]["price"]
            * (1.1 if prices.tiller_applies(objects[item]["category"]) else 1)
            + 1e-8
        )
        for item in plant["yields"]
    }


def seasonal_net(plant, selections, *, sequential=False):
    """Return crop plot seasonal g with the consumer's explicit sum contract.

    Method values use Python's sum. Seasonal comparison cells accumulate each
    yield in order; sequential=True keeps their distinct floating-point result.
    """
    if type(sequential) is not bool:
        raise TypeError("Seasonal accumulation condition must be bool")
    require_kind_id(plant)
    if selections is None or plant["seedCost"] is None:
        return None
    seeds = 1 if plant["regrow"] > 0 else max(1, plant["harvests"])
    if sequential:
        per_harvest = 0
        for selection in selections:
            per_harvest += selection["amount"] * selection["unitNet"]
    else:
        per_harvest = sum(
            selection["amount"] * selection["unitNet"] for selection in selections
        )
    return plant["harvests"] * per_harvest - seeds * plant["seedCost"]


def evaluate(plants, objects, routes, *, profession, bear) -> dict:
    """Build the complete method catalogue and one set of numerical choices.

    Each plant's kindId is its required source-declared classification. Every
    plant, including woody plants, still receives selected-device input plans.
    Neither current device ownership nor translated plant kinds select routes.
    """
    if profession not in prices.MODES:
        raise ValueError("Unknown planting price profession: " + str(profession))
    if type(bear) is not bool:
        raise TypeError("Planting bear knowledge must be bool")
    crop_ids = frozenset(
        plant["seed"] for plant in plants if require_kind_id(plant) == "crop"
    )
    plant_ids = [plant["seed"] for plant in plants]
    if len(set(plant_ids)) != len(plant_ids):
        raise ValueError("Planting methods require unique plants")
    sequences = sorted(
        {
            tuple(route["machines"])
            for plant in plants
            if plant["seed"] in crop_ids
            for item in plant["yields"]
            for route in routes.get(item, [])
            if not route["disabled"] and route["conditionStatus"] == "unconditional"
        },
        key=lambda sequence: (len(sequence), sequence),
    )
    methods = [
        {"id": "best", "mode": "best", "machines": ()},
        {"id": "raw", "mode": "raw", "machines": ()},
    ]
    methods += [
        {"id": "|".join(sequence), "mode": "chain", "machines": sequence}
        for sequence in sequences
    ]
    values, plans, selected_routes = {}, {}, {}
    for plant in plants:
        seed = plant["seed"]
        plan = []
        raw_sales = {}
        for item, amount in plant["yields"].items():
            obj = objects[item]
            raw = prices.sell(
                {"objects": objects}, item, obj["price"], profession, bear=bear
            )
            raw_sales[item] = raw
            plan.append({"item": item, "amount": amount, "raw": raw})
            if item in selected_routes:
                continue
            selected_routes[item] = []
            for index, route in enumerate(routes.get(item, [])):
                if route["disabled"] or route["conditionStatus"] != "unconditional":
                    continue
                work = processing_work.route_work(route, quantity=1)
                coal_units = (
                    sum(
                        count
                        for iid, count in route.get("extraCost", [])
                        if iid == "382"
                    )
                    / route["rawCount"]
                )
                selected_routes[item].append(
                    {
                        "routeIndex": index,
                        "net": route["net"],
                        "machines": list(route["machines"]),
                        "work": work["work"],
                        "coalUnits": coal_units,
                        "coalReferencePrice": objects["382"]["price"]
                        if coal_units
                        else 0,
                        "batchDays": work["batchDays"],
                    }
                )
        plans[seed] = plan
        if seed not in crop_ids:
            continue
        choices = {}
        for method in methods:
            selections = processing_work.select_routes(
                plant["yields"],
                routes,
                raw_sales,
                mode=method["mode"],
                machines=method["machines"],
            )
            if selections is None:
                continue
            if method["mode"] == "best":
                net = plant["seasonBestNet"]
            elif method["mode"] == "raw":
                net = plant["seasonRawNet"]
            else:
                net = seasonal_net(plant, selections)
            choices[method["id"]] = {"net": net, "selections": selections}
        values[seed] = choices
    return {
        "methods": methods,
        "plants": values,
        "selectionPlans": plans,
        "selectionRoutes": selected_routes,
    }
