import json
import re
import sys
from pathlib import Path

from stardew_guide.data import machine_data
from stardew_guide.data import vanilla_support as V
from stardew_guide.data.cooking_localization import generic_factory_names
from stardew_guide.data.cooking_sources import load as load_native_text
from stardew_guide.data.guide_context import (
    PROFILE,
    SOURCE_W,
    asset,
    price_events,
    provenance,
)
from stardew_guide.data.planting_acquisition import seed_cost as shop_seed_cost
from stardew_guide.data.purchase_availability import purchase_sources
from stardew_guide.data.woody_acquisition import build as build_woody_acquisition
from stardew_guide.domain.crops import (
    aging as aging_rules,
)
from stardew_guide.domain.crops import (
    harvest as harvest_rules,
)
from stardew_guide.domain.crops import processing_routes
from stardew_guide.domain.crops import (
    returns as return_rules,
)
from stardew_guide.domain.crops.prices import tiller_applies
from stardew_guide.domain.crops.returns import require_kind_id
from stardew_guide.domain.crops.seed_costs import effective_seed_cost
from stardew_guide.domain.shared.object_prices import rancher_applies
from stardew_guide.domain.shared.price_events import object_prices
from stardew_guide.domain.shared.recipe_identity import route_identity

W = Path.cwd()

D = json.loads((W / "extracted.json").read_text("utf8"))
objects_by_id = D["objects"]
C = D["crops"]
T = D["trees"]
B = D["bushes"]
E = D["extras"]


def norm(x):
    return re.sub(r"^\([A-Za-z]+\)", "", str(x))


sys.path.insert(0, str(SOURCE_W / ".build/dependencies/pylibs"))
native_text = load_native_text(SOURCE_W, PROFILE)
for item_id, name in generic_factory_names(
    native_text["assets"]["Data/Objects"], native_text["localizer"]
).items():
    objects_by_id[item_id]["zh"] = name
for k, o in objects_by_id.items():
    if "{{" in o.get("zh", "") or "[Localized" in o.get("zh", ""):
        o["zh"] = {
            "Cornucopia_BeanSprouts": "豆芽",
            "Cornucopia_MungBeans": "绿豆",
            "Cornucopia_Mustard": "芥菜",
            "Cornucopia_PalmNut": "棕榈果",
            "Cornucopia_PalmOil": "棕榈油",
        }.get(k, o.get("Name", k).replace("Cornucopia_", ""))
# Respect the real rule order, nested overrides, and inherited machine settings.
R, MILL = machine_data.load()
# Native machine labels for the complete supported processing rules.
MN = {
    "12": ("小桶", "Keg"),
    "15": ("罐头瓶", "Preserves Jar"),
    "16": ("压酪机", "Cheese Press"),
    "17": ("织布机", "Loom"),
    "19": ("产油机", "Oil Maker"),
    "24": ("蛋黄酱机", "Mayonnaise Machine"),
    "163": ("木桶陈酿", "Cask"),
    "Dehydrator": ("烘干机", "Dehydrator"),
    "Mill": ("磨坊", "Mill"),
}
for k in [
    "Alembic",
    "ButterChurn",
    "CompactMill",
    "DeluxeSmoker",
    "DryingRack",
    "Extruder",
    "WaxBarrel",
    "YogurtJar",
    "VinegarKeg",
    "Juicer",
]:
    z = {
        "Alembic": "蒸馏器",
        "ButterChurn": "搅乳器",
        "CompactMill": "小型磨粉机",
        "DeluxeSmoker": "高级熏制机",
        "DryingRack": "晾晒架",
        "Extruder": "挤压机",
        "WaxBarrel": "制蜡桶",
        "YogurtJar": "酸奶罐",
        "VinegarKeg": "醋桶",
        "Juicer": "榨汁机",
    }[k]
    MN["Cornucopia_" + k] = (z, "Cornucopia_" + k)
BC = asset("Data/BigCraftables")
BC_STRINGS = asset("Strings/BigCraftables.zh-CN", default={})
existing = {norm(r["_machine"]) for r in R} | {"Mill"}
MN = {mid: pair for mid, pair in MN.items() if mid in existing}
for mid in sorted(existing):
    if mid not in MN and mid in BC:
        entry = BC[mid]
        label = entry.get("DisplayName") or entry.get("Name") or mid
        localized = re.search(
            r"\[LocalizedText Strings[\\/]BigCraftables:([^\]]+)\]", label
        )
        if localized:
            label = BC_STRINGS.get(localized[1], entry.get("Name", mid))
        MN[mid] = (label, entry.get("Name", mid))


def route_record(facts):
    """Project explicit route facts into the existing ordered display record."""
    steps = []
    for step in facts["steps"]:
        kind, index = step["sourceRef"]
        rule = R[index] if kind == "machine" else MILL[index]
        source = (
            rule.get("_pack", "原版") + "/" + rule.get("_file", "")
            if kind == "machine"
            else "Data/Buildings:Mill/ItemConversions"
        )
        steps.append(
            {
                ("source" if key == "sourceRef" else key): (
                    source if key == "sourceRef" else value
                )
                for key, value in step.items()
            }
        )
    record = {}
    for key, value in facts.items():
        record[key] = steps if key == "steps" else value
        if key == "item":
            record["path"] = " → ".join(
                objects_by_id[step["output"]]["zh"] for step in steps
            )
    return record


def seed_cost(seed):
    # Public acquisition is derived from the environment, never a personal save.
    if seed == "885":
        return V.seed_cost(seed, objects_by_id)
    found = shop_seed_cost(seed, objects_by_id)
    if found["quoteFound"]:
        return found["price"], found["shop"], found["status"], found["detail"]
    if seed in [
        "251",
        "885",
        "499",
        "890",
        "745",
        "347",
        "433",
        "CarrotSeeds",
        "SummerSquashSeeds",
        "BroccoliSeeds",
        "PowdermelonSeeds",
    ]:
        return V.seed_cost(seed, objects_by_id)
    return found["price"], found["shop"], found["status"], found["detail"]


object_categories = {iid: obj.get("Category") for iid, obj in objects_by_id.items()}
plants = []
for seed, c in C.items():
    iid = norm(c["HarvestItemId"])
    if iid not in objects_by_id:
        continue
    facts = harvest_rules.evaluate(
        seed,
        c,
        E.get(seed),
        object_categories=object_categories,
        farming_level=10,
        early=False,
    )
    iid = facts["item"]
    growth = facts["growth"]
    reg = facts["regrow"]
    yields = facts["yields"]
    extraNote = []
    bonusSeeds = facts["bonusSeeds"]
    if bonusSeeds:
        extraNote.append(
            f"每次收获平均额外获得{bonusSeeds:g}粒种子（附赠种子收入未计）"
        )
    cost, shop, status, note = seed_cost(seed)
    if seed == "499":
        note += "；不能种在花盆中，可在普通农田或温室土壤种植"
    elif c.get("PlantableLocationRules"):
        note += "；种植地点有限制（限姜岛/室内等允许地点）"
    if seed == "483":
        note += "；收获可能附带干草，未计入收益"
    if seed == "431":
        note += "；附赠种子未抵扣"
    plants.append(
        dict(
            seed=seed,
            nativeSeedId=seed,
            harvestRuleId="normal",
            item=iid,
            kind="作物",
            kindId="crop",
            pack=c["_pack"],
            growth=growth,
            regrow=reg,
            seasons=[x.lower() for x in c["Seasons"]],
            yields=yields,
            cost=cost,
            shop=shop,
            status=status,
            note="；".join([note] + extraNote),
            paddy=c.get("IsPaddyCrop", False),
        )
    )
    if bonusSeeds:
        plants[-1]["bonusSeeds"] = bonusSeeds
    if seed == "Cornucopia_MungBeans":
        early = harvest_rules.evaluate(
            seed,
            c,
            E.get(seed),
            object_categories=object_categories,
            farming_level=10,
            early=True,
        )
        plants.append(
            dict(
                seed=seed + "__early",
                nativeSeedId=seed,
                harvestRuleId="early-harvest",
                item=early["item"],
                kind="作物",
                kindId="crop",
                pack="MC",
                growth=early["growth"],
                regrow=early["regrow"],
                seasons=[x.lower() for x in c["Seasons"]],
                yields=early["yields"],
                cost=cost,
                shop=shop,
                status=status,
                note="提前收豆芽；与成熟后收绿豆为二选一",
                paddy=False,
            )
        )
for seed, c in T.items():
    fruit = c.get("Fruit", [])
    yields = {
        norm(f["ItemId"]): f.get("Chance", 1)
        * (
            max(1, f.get("MinStack", 1))
            + max(1, f.get("MaxStack", f.get("MinStack", 1)))
        )
        / 2
        for f in fruit
        if norm(f.get("ItemId")) in objects_by_id
    }
    if not yields:
        continue
    iid = next(iter(yields))
    cost, shop, status, note = seed_cost(seed)
    plants.append(
        dict(
            seed=seed,
            nativeSeedId=seed,
            harvestRuleId="normal",
            item=iid,
            kind="果树",
            kindId="fruit-tree",
            pack=c["_pack"],
            growth=c.get("DaysUntilMature") or 28,
            regrow=1,
            seasons=[x.lower() for x in c.get("Seasons", [])],
            yields=yields,
            cost=cost,
            shop=shop,
            status=status,
            note=note,
            paddy=False,
        )
    )
for seed, c in B.items():
    f = c["ItemsProduced"][0]
    iid = norm(f["ItemId"])
    if iid not in objects_by_id:
        continue
    dates = harvest_rules.bush_dates(f.get("Condition"))
    y = (
        max(1, f.get("MinStack", 1)) + max(1, f.get("MaxStack", f.get("MinStack", 1)))
    ) / 2
    cost, shop, status, note = seed_cost(seed)
    plants.append(
        dict(
            seed=seed,
            nativeSeedId=seed,
            harvestRuleId="normal",
            item=iid,
            kind="灌木",
            kindId="bush",
            pack=c["_pack"],
            growth=c["AgeToProduce"],
            regrow=0,
            seasons=c["Seasons"],
            dates=dates,
            yields={iid: y},
            cost=cost,
            shop=shop,
            status=status,
            note=note,
            paddy=False,
        )
    )

if not any(p["seed"] == "251" for p in plants):
    cost, shop, status, note = seed_cost("251")
    plants.append(
        dict(
            seed="251",
            nativeSeedId="251",
            harvestRuleId="normal",
            item="815",
            kind="灌木",
            kindId="bush",
            pack="V",
            growth=20,
            regrow=0,
            seasons=["spring", "summer", "fall"],
            dates=list(range(22, 29)),
            yields={"815": 1},
            cost=cost,
            shop=shop,
            status=status,
            note="成熟后每季最后7天产茶叶；山谷冬季室外不产，室内另算。" + note,
            paddy=False,
        )
    )

# Resolve woody planting sources before computing returns, so any verified
# reference cost is shared by the tables and every profession scenario.

woody_sources = build_woody_acquisition(
    {"plants": plants, "objects": objects_by_id, "profile": PROFILE}
)
for plant in plants:
    if require_kind_id(plant) == "crop":
        continue
    acquisition = woody_sources[plant["seed"]]
    plant["acquisition"] = acquisition
    plant["status"] = acquisition["summary"]
    growth_note = (
        "成熟后每季最后7天产茶叶；山谷冬季室外不产，室内另算。\n"
        if plant["seed"] == "251"
        else ""
    )
    plant["note"] = growth_note + acquisition["detail"]
    if "shop" in acquisition:
        plant["shop"] = acquisition["shop"]
    if "cost" in acquisition:
        plant["cost"] = acquisition["cost"]

# Acquisition reference values can be barter/crafting valuations rather than
# money paid. Profit from already obtained, nonpurchasable seeds deducts zero.
# Possible limited, random and conditional gold offers still qualify as buying;
# their unresolved reference quote must never become zero merely because null.
for plant in plants:
    plant["seedPurchaseAvailable"] = bool(purchase_sources(plant["nativeSeedId"]))
    plant["seedCost"] = (
        effective_seed_cost(
            plant["cost"],
            planting_id=plant["seed"],
            gold_purchase_available=plant["seedPurchaseAvailable"],
        )
        if require_kind_id(plant) == "crop"
        else plant["cost"]
    )
    produce_by_item = {}
    for item in plant["yields"]:
        category = objects_by_id[item].get("Category")
        if type(category) is not int:
            raise ValueError(
                "Plant produce requires its native object Category: " + item
            )
        types = ["category:" + str(category)]
        if "herb_item" in (objects_by_id[item].get("ContextTags") or []):
            types.append("tag:herb_item")
        produce_by_item[item] = types
    plant["produceTypeIds"] = list(
        dict.fromkeys(
            type_id for types in produce_by_item.values() for type_id in types
        )
    )
    plant["produceTypesByItem"] = produce_by_item

routecache = {}
condition_issues = {}
for pl in plants:
    for iid in pl["yields"]:
        if iid not in routecache:
            analysis = processing_routes.routes(
                objects_by_id, R, MILL, iid, machine_ids=MN
            )
            routecache[iid] = [route_record(facts) for facts in analysis["routes"]]
            for issue in analysis["conditionCoverage"]["unresolved"]:
                condition_issues.setdefault(issue["id"], issue)
    iid = pl["item"]
    raw = objects_by_id[iid]["Price"]
    rr = routecache[iid]
    valid = [
        r for r in rr if not r["disabled"] and r["conditionStatus"] == "unconditional"
    ]
    pl["name"] = objects_by_id[iid]["zh"]
    pl["base"] = raw
    pl["direct"] = processing_routes.sale_price(objects_by_id, iid, raw, tiller=True)
    pl["direct0"] = raw
    pl["directCurrent"] = processing_routes.sale_price(
        objects_by_id, iid, raw, tiller=True
    )
    best = max(valid, key=lambda x: x["net"], default=None)
    pl["best"] = best
    raw_sales = {
        i: processing_routes.sale_price(
            objects_by_id,
            i,
            objects_by_id[i]["Price"],
            tiller=tiller_applies(objects_by_id[i].get("Category")),
        )
        for i in pl["yields"]
    }
    route_nets = {
        i: [
            r["net"]
            for r in routecache[i]
            if not r["disabled"] and r["conditionStatus"] == "unconditional"
        ]
        for i in pl["yields"]
    }
    harvests = return_rules.harvest_count(
        return_rules.require_kind_id(pl),
        growth=pl["growth"],
        regrow=pl["regrow"],
        dates=pl.get("dates", ()),
    )
    pl.update(
        return_rules.evaluate(
            pl["yields"],
            raw_sales,
            route_nets,
            crop=require_kind_id(pl) == "crop",
            growth=pl["growth"],
            regrow=pl["regrow"],
            harvests=harvests,
            seed_cost=pl["seedCost"],
        )
    )

price_event_rules = price_events()
if price_event_rules:
    event_objects = object_prices(objects_by_id, price_event_rules, {"susan": True})
    for item, routes in routecache.items():
        active = {
            route_identity(item, route): route_record(route)
            for route in processing_routes.routes(
                event_objects, R, MILL, item, machine_ids=MN
            )["routes"]
        }
        if set(active) != {route_identity(item, route) for route in routes}:
            raise ValueError(
                "Price event changed native processing route identities: " + item
            )
        for route in routes:
            event_route = active[route_identity(item, route)]
            changed = {
                field: event_route[field]
                for field in ("steps", "gross", "fuelCost", "net")
                if event_route[field] != route[field]
            }
            if changed:
                route["eventValues"] = {"susan": changed}

aging = []
for pl in plants:
    for r in routecache[pl["item"]]:
        facts = aging_rules.evaluate(r, R)
        if facts is not None:
            row = dict(
                plantingId=pl["seed"],
                routeId=route_identity(pl["item"], r, seed=pl["seed"]),
                item=pl["item"],
                name=pl["name"],
                path=r["path"] + " → 铱星陈酿",
            )
            row.update(facts)
            aging.append(row)
condition_coverage = dict(
    status="partial" if condition_issues else "complete",
    unresolved=list(condition_issues.values()),
)
results = dict(
    conditionCoverage=condition_coverage,
    profile=PROFILE,
    provenance=provenance(),
    plants=plants,
    routes=routecache,
    aging=aging,
    objects={
        i: dict(
            name=o["zh"],
            price=o.get("Price"),
            category=o.get("Category"),
            rancherEligible=rancher_applies(o.get("Name"), o.get("Category")),
        )
        for i, o in objects_by_id.items()
    },
    machines=MN,
    priceEvents=price_event_rules,
)
(W / "results.json").write_text(
    json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8"
)
print("PLANTS", len(plants), "ROUTES", sum(len(v) for v in routecache.values()))
