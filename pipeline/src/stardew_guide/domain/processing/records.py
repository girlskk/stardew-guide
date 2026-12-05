"""Pure processing records from explicit data, routes and current conditions."""

import math

from stardew_guide.domain.crops.prices import MODES, sell
from stardew_guide.domain.shared.price_events import object_prices, route_values
from stardew_guide.domain.shared.recipe_identity import route_identity


def route_sale_details(data, route, bear=False, *, events=None):
    """Price the route's outputs and auxiliaries per one original input item.

    ``gross`` and ``extraCost`` in compute.py are for the last batch, whose
    original input quantity is ``rawCount``.  Earlier coproducts are sold rather
    than passed to the next machine.  Replaying quantities also prices those
    coproducts separately for every profession. The shared route gross is the
    artisan reference; each page record consumes the explicit prices returned
    here without changing that reference route.
    """
    if events is not None:
        data = {
            **data,
            "objects": object_prices(
                data["objects"], data.get("priceEvents", {}), events, field="price"
            ),
        }
        route = route_values(route, events)
    objects = data["objects"]

    prices = {}
    auxiliary_costs = {}
    for mode in MODES:
        quantity = 1
        coproduct_sale = 0
        for step in route["steps"]:
            batches = quantity / step["input"]
            coproduct_sale += sum(
                sell(data, item, objects[item]["price"], mode, bear=bear)
                * count
                * batches
                for item, count in step.get("coproducts", [])
            )
            quantity = batches * step["count"]
        final = route["steps"][-1]
        prices[mode] = (
            sell(
                data,
                final["output"],
                final["price"],
                mode,
                final.get("quality", 0),
                bear=bear,
            )
            * quantity
            + coproduct_sale
        )
        auxiliary_costs[mode] = (
            sum(
                sell(data, item, objects[item]["price"], mode, bear=bear) * count
                for item, count in route.get("extraCost", [])
            )
            / route["rawCount"]
        )
    if not bear:
        assert math.isclose(
            prices["artisan"], route["gross"] / route["rawCount"], abs_tol=1e-8
        ), route["path"]

    # Native final products and earlier coproducts use the same quantity flow as
    # pricing, per one original input. Flavored rule types are not entity IDs.
    def product(item, quality, count, role, preserve=None):
        label = objects[item]["name"]
        if preserve is not None:
            label = objects[preserve]["name"] + " · " + label
        return dict(
            itemId=item,
            preserve=preserve if preserve is not None else None,
            quality=quality,
            label=label,
            count=count,
            role=role,
        )

    quantity, previous, previous_preserve = 1, route["item"], None
    coproducts, timings = {}, []
    for step in route["steps"]:
        batches = quantity / step["input"]
        for item, count in step.get("coproducts", []):
            identity = (item, 0, None, "coproduct")
            if identity not in coproducts:
                coproducts[identity] = product(item, 0, 0, "coproduct")
            coproducts[identity]["count"] += count * batches
        quantity = batches * step["count"]
        # Per-machine, per-batch waits are distinct from chain calendar time.
        input_name = objects[previous]["name"]
        if previous_preserve is not None:
            input_name = objects[previous_preserve]["name"] + " · " + input_name
        timings.append(
            {
                "machine": step["machine"],
                "name": data["machines"][step["machine"]][0],
                "minutes": step.get("minutes"),
                "days": step.get("days"),
                "bulk": bool(step.get("bulk")),
                "input": step["input"],
                "output": step["count"],
                "outputName": objects[step["output"]]["name"],
                "inputItemId": previous,
                "inputName": input_name,
                "outputItemId": step["output"],
                "quality": step.get("quality", 0),
                "ruleId": step["rule"],
            }
        )
        previous, previous_preserve = step["output"], step.get("preserve")
    final = route["steps"][-1]
    products = [
        product(
            final["output"],
            final.get("quality", 0),
            quantity,
            "final",
            final.get("preserve"),
        ),
        *coproducts.values(),
    ]
    quantities = {}
    for item, count in route.get("extraCost", []):
        quantities[item] = quantities.get(item, 0) + count / route["rawCount"]
    auxiliaries = [
        {"item": item, "name": objects[item]["name"], "count": count}
        for item, count in sorted(quantities.items())
    ]
    return {
        "salePrices": prices,
        "auxiliaryCosts": auxiliary_costs,
        "coalUnits": quantities.get("382", 0),
        "coalReferencePrice": objects["382"]["price"]
        if quantities.get("382", 0)
        else 0,
        "auxiliaries": auxiliaries,
        "timings": timings,
        "products": products,
    }


def _prepare_record(original, route, data, *, content_packs=None):
    """Enrich one explicit row/route without reading rendered HTML or labels."""
    row = dict(original)
    if not isinstance(row["conditionLabel"], str):
        raise ValueError("Processing requires an explicit condition display label")
    row.update(
        conditionStatus="unconditional" if route is None else route["conditionStatus"],
        requirements=[] if route is None else route["requirements"],
    )
    selection = row["selectionId"]
    machines = row["machineIds"]
    if (
        not isinstance(selection, str)
        or not isinstance(machines, list)
        or any(not isinstance(mid, str) or not mid for mid in machines)
    ):
        raise ValueError(
            "Processing record requires explicit selectionId and machineIds"
        )
    seed, iid = row["plantingId"], row["itemId"]
    if (
        not isinstance(seed, str)
        or not seed.strip()
        or not isinstance(iid, str)
        or not iid.strip()
    ):
        raise ValueError("Processing record requires current plantingId and itemId")
    row["id"] = route_identity(iid, route, seed=seed)
    obj = data["objects"][iid]
    raw_prices = {
        mode: sell(data, iid, obj["price"], mode, bear=False) for mode in MODES
    }
    bear_raw = {mode: sell(data, iid, obj["price"], mode, bear=True) for mode in MODES}
    row["rawPrices"] = raw_prices
    if row["none"]:
        if selection != "none" or machines:
            raise ValueError(
                "A no-route record requires none selection and no machines"
            )
        row["professionValues"] = {
            mode: [raw, None, None, None] for mode, raw in raw_prices.items()
        }
        row.update(
            salePrices={mode: None for mode in raw_prices},
            auxiliaryCosts={mode: 0 for mode in raw_prices},
            auxiliaries=[],
            timings=[],
            products=[],
            coalUnits=0,
            coalReferencePrice=0,
        )
    else:
        if (
            route is None
            or route["disabled"]
            or route["machines"] != machines
            or selection
            != (machines[0] if len(machines) == 1 else "chain:" + "|".join(machines))
        ):
            raise ValueError("Missing explicit processing route: " + row["cropKey"])
        if content_packs is None:
            raise ValueError("Processing record requires explicit content ownership")
        details = route_sale_details(data, route)
        row["contentPacks"] = list(content_packs)
        row["professionValues"] = {}
        for mode, raw in raw_prices.items():
            net = details["salePrices"][mode] - details["auxiliaryCosts"][mode]
            gain = net - raw
            row["professionValues"][mode] = [
                raw,
                net,
                gain,
                gain / row["work"] if row["work"] else None,
            ]
        row.update(details)
        step = route["steps"][0]
        row["batchDays"] = step.get("days") or (step.get("minutes") or 0) / 1600
        row["batchInput"] = route["rawCount"]
        row["batchOutput"] = route["outputCount"]
        row["batchMinutes"] = sum(
            entry.get("days", 0) * 1600
            if entry.get("days")
            else entry.get("minutes", 0)
            for entry in route["steps"]
        )
        quantity = 1
        row["rackWork"] = 0
        for entry in route["steps"]:
            batches = quantity / entry["input"]
            if entry["machine"] == "Cornucopia_DryingRack":
                row["rackWork"] += batches * (
                    entry.get("days") or (entry.get("minutes") or 0) / 1600
                )
            quantity = batches * entry["count"]
    bear_details = (
        route_sale_details(data, route, bear=True)
        if not row["none"]
        else {"salePrices": row["salePrices"], "auxiliaryCosts": row["auxiliaryCosts"]}
    )
    bear_values = {"rawPrices": bear_raw, **bear_details, "professionValues": {}}
    for mode, raw in bear_raw.items():
        sale = bear_details["salePrices"][mode]
        net = sale - bear_details["auxiliaryCosts"][mode] if sale is not None else None
        gain = net - raw if net is not None else None
        bear_values["professionValues"][mode] = [
            raw,
            net,
            gain,
            gain / row["work"] if gain is not None and row["work"] else None,
        ]
    changed = {
        field: value for field, value in bear_values.items() if value != row.get(field)
    }
    if changed:
        row["bearValues"] = changed
    return row


def prepare_record(original, route, data, *, content_packs=None):
    """Prepare one base record and only its changed explicit event-price facts."""
    row = _prepare_record(original, route, data, content_packs=content_packs)
    events = {}
    for identifier in data.get("priceEvents", {}):
        conditions = {identifier: True}
        active_data = {
            **data,
            "objects": object_prices(
                data["objects"], data["priceEvents"], conditions, field="price"
            ),
        }
        active = _prepare_record(
            original,
            route_values(route, conditions) if route else None,
            active_data,
            content_packs=content_packs,
        )
        changed = {
            field: active.get(field)
            for field in (
                "rawPrices",
                "salePrices",
                "auxiliaryCosts",
                "professionValues",
                "bearValues",
            )
            if active.get(field) != row.get(field)
        }
        if changed:
            events[identifier] = changed
    if events:
        row["eventValues"] = events
    return row
