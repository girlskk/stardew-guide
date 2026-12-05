"""Pure farming-profession scenarios from explicit records and event conditions."""

import copy

from stardew_guide.domain.crops import returns
from stardew_guide.domain.crops.prices import MODES, sell
from stardew_guide.domain.processing import records as processing_records
from stardew_guide.domain.shared.price_events import data_values
from stardew_guide.domain.shared.recipe_identity import route_identity


def scenarios(data, bear=False, *, events=None):
    if events is not None:
        data = data_values(data, events)
    for plant in data["plants"]:
        returns.require_kind_id(plant)
    details = {
        item: [
            processing_records.route_sale_details(data, r, bear=bear) for r in routes
        ]
        for item, routes in data["routes"].items()
    }
    result = {}
    for mode in MODES:
        variant = copy.deepcopy(data)
        variant["farmingProfession"] = mode
        variant["bearKnowledge"] = bear
        for item, routes in variant["routes"].items():
            for route, detail in zip(routes, details[item]):
                route["gross"] = detail["salePrices"][mode] * route["rawCount"]
                route["fuelCost"] = detail["auxiliaryCosts"][mode] * route["rawCount"]
                route["net"] = (route["gross"] - route["fuelCost"]) / route["rawCount"]
        for plant in variant["plants"]:
            item = plant["item"]
            valid = [
                r
                for r in variant["routes"][item]
                if not r["disabled"] and r["conditionStatus"] == "unconditional"
            ]

            def raw(iid):
                return sell(variant, iid, variant["objects"][iid]["price"], mode)

            plant["direct"] = plant["directCurrent"] = raw(item)
            plant["best"] = max(valid, key=lambda r: r["net"], default=None)
            raw_sales = {iid: raw(iid) for iid in plant["yields"]}
            route_nets = {
                iid: [
                    route["net"]
                    for route in variant["routes"][iid]
                    if not route["disabled"]
                    and route["conditionStatus"] == "unconditional"
                ]
                for iid in plant["yields"]
            }
            plant.update(
                returns.evaluate(
                    plant["yields"],
                    raw_sales,
                    route_nets,
                    crop=returns.require_kind_id(plant) == "crop",
                    growth=plant["growth"],
                    regrow=plant["regrow"],
                    harvests=plant["harvests"],
                    seed_cost=plant["seedCost"],
                )
            )
        for aging in variant["aging"]:
            routes = [
                r
                for r in variant["routes"][aging["item"]]
                if route_identity(aging["item"], r, seed=aging["plantingId"])
                == aging["routeId"]
            ]
            assert routes, (aging["item"], aging["routeId"])
            route = routes[0]
            last = route["steps"][-1]
            # Aging changes only the final product's quality. Earlier coproducts
            # have already been sold, so they are retained at their initial price.
            initial_final = (
                sell(
                    variant, last["output"], last["price"], mode, last.get("quality", 0)
                )
                * route["outputCount"]
            )
            final = (
                sell(variant, last["output"], last["price"], mode, 4)
                * route["outputCount"]
            )
            aging["gross"] = route["gross"] - initial_final + final
            aging["perRaw"] = (aging["gross"] - route["fuelCost"]) / route["rawCount"]
            aging["extraPerCaskDay"] = (final - initial_final) / aging["days"]
        result[mode] = variant
    return result
