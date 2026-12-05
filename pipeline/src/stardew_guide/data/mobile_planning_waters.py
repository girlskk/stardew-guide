"Project same-build native fish and processing facts for the two mobile planning packages."

import json

from stardew_guide.data.content_packs_crops import route_packs
from stardew_guide.data.guide_context import PROFILE
from stardew_guide.domain.processing.records import prepare_record


def fields(record, names):
    return {key: record[key] for key in names.split()}


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def mode_prices(values):
    return {
        mode: [raw, values["salePrices"][mode], values["auxiliaryCosts"][mode]]
        for mode, raw in values["rawPrices"].items()
    }


def crop_routes(data):
    objects = data["objects"]
    for plant in data["plants"]:
        if not set(plant["seasons"]).intersection(
            ("spring", "summer", "fall", "winter")
        ):
            continue
        for item in plant["yields"]:
            for route in data["routes"][item]:
                if route["disabled"]:
                    continue
                machines = route["machines"]
                base = dict(
                    plantingId=plant["seed"],
                    cropKey=identity(plant["seed"], item),
                    itemId=item,
                    selectionId=machines[0]
                    if len(machines) == 1
                    else "chain:" + "|".join(machines),
                    machineIds=machines,
                    work=route["workload"],
                    bulk=route.get("bulk", False),
                    conditionLabel="、".join(r["query"] for r in route["requirements"]),
                    none=False,
                )
                prepared = prepare_record(
                    base, route, data, content_packs=route_packs(route)
                )
                prices = mode_prices(prepared)
                cases = {"base": prices}
                for susan in (False, True):
                    active = {
                        **prepared,
                        **(
                            prepared.get("eventValues", {}).get("susan", {})
                            if susan
                            else {}
                        ),
                    }
                    for bear in (False, True):
                        key = (
                            ("susan-bear" if bear else "susan")
                            if susan
                            else ("bear" if bear else "base")
                        )
                        candidate = mode_prices(
                            {**active, **(active.get("bearValues", {}) if bear else {})}
                        )
                        if candidate != prices:
                            cases[key] = candidate
                steps = [
                    dict(
                        machine=t["machine"],
                        rule=t["ruleId"],
                        input=t["inputItemId"],
                        output=t["outputItemId"],
                        count=t["output"],
                        batch=t["input"],
                        days=t["days"] or (t["minutes"] or 0) / 1600,
                    )
                    for t in prepared["timings"]
                ]
                yield dict(
                    id=prepared["id"],
                    group="crop",
                    kind=plant["kindId"],
                    item=item,
                    inputIdentity=identity(plant["seed"], item),
                    label=objects[item]["name"],
                    quality=0,
                    seasons=plant["seasons"],
                    produceTypes=plant["produceTypesByItem"][item],
                    owner=plant["pack"],
                    owners=[],
                    packs=prepared["contentPacks"],
                    steps=steps,
                    products=[
                        dict(
                            id=p["itemId"],
                            label=p["label"],
                            count=p["count"],
                            quality=p["quality"],
                            preserve=p["preserve"],
                        )
                        for p in prepared["products"]
                    ],
                    fuels=[[v["item"], v["count"], 0] for v in prepared["auxiliaries"]],
                    amount=prepared["batchOutput"] / prepared["batchInput"],
                    work=prepared["work"],
                    indoorWork=prepared["work"] + prepared["rackWork"],
                    bulk=prepared["bulk"],
                    condition=prepared["conditionStatus"],
                    requirements=[v["query"] for v in prepared["requirements"]],
                    cropPrices=cases,
                    coalPrice=prepared["coalReferencePrice"],
                )


def animal_routes(data):
    animals = {a["id"]: a for a in data["animals"]}
    for product in data["products"]:
        item = product["id"]
        for quality, rows in data["routes"].get(item, {}).items():
            for route in rows:
                steps = [
                    dict(
                        machine=t["machine"],
                        rule=t["rule"],
                        input=t["inputItemId"],
                        output=t["outputItemId"],
                        quality=t["outputQuality"],
                        preserve=t["preserve"],
                        batch=t["input"],
                        count=t["count"],
                        days=t["days"],
                    )
                    for t in route["steps"]
                ]
                output = route["output"]
                yield dict(
                    id=identity(
                        item,
                        quality,
                        output,
                        route["quality"],
                        route["preserve"],
                        [
                            [
                                s["machine"],
                                s["rule"],
                                s["output"],
                                s["quality"],
                                s["preserve"],
                                s["batch"],
                                s["count"],
                                s["days"],
                            ]
                            for s in steps
                        ],
                        route["fuels"],
                    ),
                    group="animal",
                    kind="animal-product",
                    item=item,
                    inputIdentity=identity(item, int(quality)),
                    label=product["name"],
                    quality=int(quality),
                    seasons=[],
                    owner=product["contentPack"],
                    owners=product["animalIds"],
                    houses={a: animals[a]["House"] for a in product["animalIds"]},
                    packs=route["contentPacks"],
                    steps=steps,
                    fuels=[[i, n, 0] for i, n in route["fuels"]],
                    products=[
                        dict(
                            id=output,
                            label=data["objects"][output]["name"],
                            count=route["amount"],
                            quality=route["quality"],
                            preserve=route["preserve"],
                        )
                    ],
                    amount=route["amount"],
                    work=route["work"],
                    indoorWork=route["work"],
                    bulk=False,
                    condition="unconditional",
                    requirements=[],
                    price=route["price"],
                    raw=data["objects"][item]["price"],
                )


def route_items(routes):
    items = {r["item"] for r in routes}
    items.update(s[k] for r in routes for s in r["steps"] for k in ("input", "output"))
    items.update(product["id"] for r in routes for product in r["products"])
    items.update(fuel[0] for r in routes for fuel in r["fuels"])
    return sorted(items)


def project(directory):
    def read(name):
        return json.loads((directory / name).read_text(encoding="utf8"))

    crops, animals = read("results.json"), read("animal-data.json")
    sites, ponds = read("fishing-sites-data.json"), read("fish-ponds.json")
    if {
        crops["profile"],
        animals["profile"],
        sites["profile"],
        ponds["snapshot"]["profile"],
    } != {PROFILE}:
        raise ValueError("Mixed planning data profiles")
    fish = [
        fields(
            row,
            "id name en contentPack legendary prices smoked riveraPrices riveraSmoked",
        )
        for row in read("fish-prices.json")
    ]
    waters = dict(
        profile=PROFILE,
        fish=fish,
        sites=[
            fields(s, "id locationId locationAreaId name contentPack entries")
            for s in sites["sites"]
        ],
        ponds=[
            fields(
                p,
                (
                    "id name pack contentPack maxPopulation breeds spawnDays rewards "
                    "byPopulation roePrice agedPrice artisanAgedPrice agedMinutes"
                ),
            )
            for p in ponds["fish"]
            if p["canPond"]
        ],
    )
    crop = list(crop_routes(crops))
    animal = list(animal_routes(animals))
    routes = crop + animal
    ids = {(r["group"], r["id"]) for r in routes}
    if len(ids) != len(routes):
        raise ValueError("Duplicate processing route identity")
    objects = {
        i: dict(
            fields(
                animals["objects"][i], "name price category type rancherEligible isBar"
            ),
            id=i,
        )
        for i in route_items(animal)
    }
    names = {i: crops["objects"][i]["name"] for i in route_items(crop)}
    names.update({i: o["name"] for i, o in objects.items()})
    machine_names = {
        **{i: m[0] for i, m in crops["machines"].items()},
        **animals["machines"],
    }
    machines = {
        i: machine_names[i]
        for i in sorted({s["machine"] for r in routes for s in r["steps"]})
    }
    referenced_animals = {i for r in animal for i in r["owners"]}
    animal_sources = {
        a["id"]: dict(name=a["name"], pack=a["contentPack"])
        for a in animals["animals"]
        if a["id"] in referenced_animals
    }
    return waters, dict(
        profile=PROFILE,
        routes=routes,
        objects=objects,
        names=names,
        machines=machines,
        animals=animal_sources,
    )
