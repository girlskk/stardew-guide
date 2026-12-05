"""Independent read-only checks of published crop semantic records and columns.

The helper accepts HTML and its same-batch results model. It never imports a
report producer or obtains numeric values from rendered text. Expected numeric
values use source records or the explicit canonical page facts. Runtime
condition projections are covered by the pure application checks separately.
"""

import json
import math
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from html.parser import HTMLParser

sys.dont_write_bytecode = True


SCHEMAS = {
    "seasonal": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("harvests", "number", "harvest/season", 110),
        ("yield", "number", "item/harvest", 130),
        ("seed-cost", "number", "g/seed", 130),
        ("raw", "number", "g/plot-season", 145),
        ("net", "number", "g/plot-season", 190),
        ("daily", "number", "g/plot-day", 145),
        ("method", "text", None, 260),
        ("time", "text", None, 300),
        ("acquisition", "text", None, 420),
    ],
    "woody": [
        ("name", "text", None, 220),
        ("kind", "text", None, 86),
        ("growth", "number", "day", 110),
        ("production", "text", None, 300),
        ("yield", "number", "item/harvest", 140),
        ("cost", "number", "g/plant", 140),
        ("method", "text", None, 260),
        ("gross", "number", "g/plant-season", 145),
        ("daily", "number", "g/plant-day", 140),
        ("acquisition", "text", None, 420),
    ],
    "year-round": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("seed-cost", "number", "g/seed", 140),
        ("method", "text", None, 260),
        ("daily", "number", "g/plot-day", 145),
        ("acquisition", "text", None, 420),
    ],
    "honey": [
        ("name", "text", None, 220),
        ("honey-name", "text", None, 220),
        ("base-price", "number", "g/item", 140),
        ("growth", "number", "day", 110),
        ("seasons", "text", None, 86),
        ("sale", "number", "g/batch", 140),
        ("daily", "number", "g/bee-house-day", 140),
        ("extra", "text", None, 200),
        ("acquisition", "text", None, 420),
    ],
    "aging": [
        ("name", "text", None, 220),
        ("route", "text", None, 260),
        ("input", "number", "item/batch", 140),
        ("days", "number", "day", 110),
        ("sale", "number", "g/batch", 140),
        ("net", "number", "g/item", 140),
        ("efficiency", "number", "g/cask-day", 140),
    ],
}
DEFAULT_SORTS = {
    "seasonal": ("net", "descending"),
    "comparison": ("best", "descending"),
    "woody": ("gross", "descending"),
    "year-round": ("daily", "descending"),
    "aging": ("efficiency", "descending"),
}
PACK_NAMES = {
    "MC": "更多作物",
    "MF": "更多花卉",
    "SVE": "SVE",
    "RSV": "山脊村",
    "V": "原版",
}
CONTENT_SOURCES = [
    ("V", "原版"),
    ("SVE", "星露谷扩展（SVE）"),
    ("RSV", "山脊村（RSV）"),
    ("ES", "东斯卡普（ES）"),
    ("SNS", "剑与魔法（SNS）"),
    ("BF", "熊家族"),
    ("MC", "更多作物"),
    ("MF", "更多花卉"),
    ("AM", "工匠设备"),
    ("CR", "料理配方"),
]
PRODUCE_TYPES = [
    ("category:-75", "蔬菜"),
    ("category:-79", "水果"),
    ("tag:herb_item", "草药"),
    ("category:-80", "花"),
    ("category:-81", "采集物"),
    ("category:-74", "种子"),
    ("category:-16", "纤维"),
    ("category:-17", "其他食材"),
    ("category:0", "其他产物"),
]
SEASON_NAMES = {"spring": "春", "summer": "夏", "fall": "秋", "winter": "冬"}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def expected_calendar(growth, seasons, *, season, start_day, mode):
    """Independent window arithmetic for accepted planting-mode semantics.

    Do not import the production calendar: these values own the numeric oracle
    for complete static tables and the strict destructive controls.
    """
    order = tuple(SEASON_NAMES)
    require(
        mode in ("new-each-season", "continuous-regrowth"),
        "Explicit current planting mode",
    )
    require(season in (*order, "all"), "Explicit current season query")
    require(
        type(start_day) is int and 1 <= start_day <= 28, "Explicit season start day"
    )
    require(
        seasons and len(set(seasons)) == len(seasons) and set(seasons) <= set(order),
        "Unique native applicable seasons",
    )
    if season != "all" and season not in seasons:
        return None
    selected = [
        value for value in order if value in seasons and season in ("all", value)
    ]
    by_season = {}
    for value in selected:
        index = order.index(value)
        previous = order[(index - 1) % 4]
        continuing = (
            mode == "continuous-regrowth"
            and growth["regrow"] > 0
            and previous in seasons
            and not (len(seasons) == 4 and value == "spring")
        )
        begin = 1 if continuing and season == "all" else start_day
        if continuing:
            harvests, seeds = (29 - begin) // growth["regrow"], 0
        else:
            first = begin + growth["days"]
            harvests = (
                0
                if first > 28
                else 1 + (28 - first) // growth["regrow"]
                if growth["regrow"] > 0
                else (28 - begin) // growth["days"]
            )
            seeds = 1 if growth["regrow"] > 0 or harvests == 0 else harvests
        run_start = value
        if continuing and len(seasons) == 4:
            run_start = "spring"
        elif continuing:
            while order[(order.index(run_start) - 1) % 4] in seasons:
                run_start = order[(order.index(run_start) - 1) % 4]
        by_season[value] = {
            "harvests": harvests,
            "seeds": seeds,
            "activeDays": 29 - begin,
            "calculation": "regrowth" if continuing else "new",
            "startDay": begin,
            "runStart": run_start,
        }
    totals = {
        key: sum(value[key] for value in by_season.values())
        for key in ("harvests", "seeds", "activeDays")
    }
    count = len(selected)
    return {
        **growth,
        "mode": mode,
        "season": season,
        "startDay": start_day,
        "seasonCount": count,
        "bySeason": by_season,
        "totals": totals,
        **{key: value / count for key, value in totals.items()},
    }


def expected_calendar_net(calendar, per_harvest):
    require(calendar is not None, "Applicable static calendar")
    if calendar["seeds"] and calendar["seedCost"] is None:
        return None
    return calendar["harvests"] * per_harvest - calendar["seeds"] * (
        calendar["seedCost"] or 0
    )


def blocks(page):
    result = {}
    for attributes, body in re.findall(
        r"<script\b([^>]*)>(.*?)</script\s*>", page, re.S
    ):
        if "application/json" not in attributes:
            continue
        identity = re.search(r'\bid="([^"]+)"', attributes)
        if identity:
            require(
                identity[1] not in result, "Duplicate crop JSON input: " + identity[1]
            )
            result[identity[1]] = json.loads(body)
    return result


class Tables(HTMLParser):
    def __init__(self, page):
        super().__init__(convert_charrefs=True)
        self.tables, self.stack, self.sections = [], [], []
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "section":
            self.sections.append(attrs.get("id"))
        if tag == "table":
            self.stack.append(
                {
                    "attrs": attrs,
                    "sections": list(self.sections),
                    "columns": [],
                    "headers": [],
                    "rows": [],
                    "row": None,
                    "cell": None,
                }
            )
            if attrs.get("data-planting-table-role"):
                self.tables.append(self.stack[-1])
        if not self.stack:
            return
        table = self.stack[-1]
        if tag == "col":
            table["columns"].append(attrs)
        elif tag == "tr":
            table["row"] = {"attrs": attrs, "cells": []}
        elif tag in ("th", "td"):
            cell = {"attrs": attrs}
            table["cell"] = cell
            if tag == "th":
                table["headers"].append(cell)
            elif table["row"] is not None:
                table["row"]["cells"].append(cell)

    def handle_endtag(self, tag):
        if tag == "section":
            self.sections.pop()
        if not self.stack:
            return
        table = self.stack[-1]
        if tag == "tr":
            if table["row"] and table["row"]["cells"]:
                table["rows"].append(table["row"])
            table["row"] = None
        elif tag in ("th", "td"):
            table["cell"] = None
        elif tag == "table":
            self.stack.pop()


def route_id(item, route, seed):
    steps = [
        [
            step["machine"],
            step["rule"],
            step["output"],
            step["quality"],
            step["input"],
            step["count"],
            step["preserve"],
            step["flavorKind"],
            [[value["id"], value["expected"]] for value in step["requirements"]],
        ]
        for step in route["steps"]
    ]
    return json.dumps([seed, item, steps], ensure_ascii=False, separators=(",", ":"))


def verify_aging_ids(models):
    known = set()
    for record in models["aging"]:
        identity = record["routeId"]
        require(
            isinstance(identity, str) and identity not in known,
            "Aging route identity must be unique string",
        )
        known.add(identity)
        matches = [
            route
            for route in models["routes"][record["item"]]
            if route_id(record["item"], route, record["plantingId"]) == identity
        ]
        require(
            len(matches) == 1,
            "Aging identity must join exactly one source recipe: " + identity,
        )
        require(
            matches[0]["conditionStatus"] == "unconditional",
            "Automatic aging recommendations require unconditional native rules",
        )
    return len(known)


def native_plant_identities(native_inputs):
    """Independent row/native/rule join from captured assets, never suffixes.

    Ordinary row identities are the native asset keys. The one supported
    derived row has an explicitly declared domain identity and is admitted
    only when its native phase/drop/termination evidence is present.
    """
    identities = {}
    for group, kind in (("crops", "crop"), ("trees", "fruit-tree"), ("bushes", "bush")):
        for native in native_inputs[group]:
            require(
                native not in identities,
                "Unambiguous native planting asset identity: " + native,
            )
            require(
                native in native_inputs["objects"],
                "Native seed object exists: " + native,
            )
            identities[native] = (native, "normal", kind)
    if "251" not in identities:
        require(
            "251" in native_inputs["objects"],
            "Explicit supplemental native tea sapling",
        )
        identities["251"] = ("251", "normal", "bush")
    native = "Cornucopia_MungBeans"
    if native in native_inputs["crops"]:
        crop = native_inputs["crops"][native]
        override = native_inputs["extras"][native]["YieldOverrides"]["1"]
        require(
            crop["DaysInPhase"][0] == 1
            and sum(crop["DaysInPhase"]) == 6
            and crop["HarvestItemId"] == "Cornucopia_BeanSprouts"
            and override["IgnoreDefaultDrops"] is True
            and override["RegrowDays"] == override["NewPhase"] == -1,
            "Captured native early-harvest phase and termination rule",
        )
        drops = override["Drops"]
        require(
            len(drops) == 3
            and all(
                drop["ItemId"] == "(O)Cornucopia_BeanSprouts"
                and drop["MinStack"] == drop["MaxStack"] == -1
                for drop in drops
            )
            and [drop.get("PerItemCondition") for drop in drops]
            == [None, "RANDOM 0.7", "RANDOM 0.3"],
            "Captured native early-harvest output and independent probabilities",
        )
        row = "Cornucopia_MungBeans__early"
        require(
            row not in identities,
            "Derived rule identity cannot replace a native planting asset",
        )
        identities[row] = (native, "early-harvest", "crop")
    return identities


def verify_catalogue(inputs, models, native_inputs, profile=None):
    catalogue, methods = (
        inputs["planting-catalogue-data"],
        inputs["planting-method-data"],
    )
    views = inputs["crop-view-data"]
    identities = native_plant_identities(native_inputs)
    require(
        {plant["seed"] for plant in models["plants"]} == set(identities),
        "Complete planting rows join captured native assets and explicit supported rules",
    )
    require(
        set(views["plants"]) == set(identities), "Complete view planting identities"
    )
    produce_labels = dict(PRODUCE_TYPES)
    for plant in models["plants"]:
        native, rule, kind = identities[plant["seed"]]
        require(
            (plant["nativeSeedId"], plant["harvestRuleId"], plant["kindId"])
            == (native, rule, kind),
            "Plant explicit native identity and rule equal independent source mapping",
        )
        fact, metadata = (
            views["plants"][plant["seed"]],
            methods["plantingMetadata"][plant["seed"]],
        )
        require(
            all(
                (record["nativeSeedId"], record["harvestRuleId"]) == (native, rule)
                for record in (fact, metadata)
            ),
            "View and method facts preserve explicit planting identity",
        )
        require(
            fact["kindLabel"]
            == {"crop": "作物", "fruit-tree": "果树", "bush": "灌木"}[kind],
            "Plant view kind label comes from its native asset group",
        )
        require(
            fact["seedItem"]["id"] == "(O)" + native
            and fact["seedItem"]["contentPack"]
            == native_inputs["objects"][native]["_pack"]
            and isinstance(fact["seedItem"]["name"], str)
            and bool(fact["seedItem"]["name"].strip())
            and isinstance(fact["seedItem"]["description"], str),
            "Current native seed object metadata",
        )
        by_item = plant["produceTypesByItem"]
        require(
            isinstance(by_item, dict) and set(by_item) == set(plant["yields"]),
            "Plant query types identify every actual harvest item ID",
        )
        union = []
        for item in plant["yields"]:
            category = models["objects"][item]["category"]
            require(
                type(category) is int,
                "Plant query category comes from native object data",
            )
            types = by_item[item]
            require(
                isinstance(types, list)
                and types
                and types[0] == "category:" + str(category)
                and len(set(types)) == len(types)
                and set(types[1:]) <= {"tag:herb_item"},
                "Plant query item types retain native category and explicit herb context tag",
            )
            union.extend(identity for identity in types if identity not in union)
        require(
            plant["produceTypeIds"] == union,
            "Plant query types preserve the deduplicated union of all native harvest categories",
        )
    produce_ids = {
        identity for plant in models["plants"] for identity in plant["produceTypeIds"]
    }
    source_ids = {plant["pack"] for plant in models["plants"]}
    require(
        source_ids <= {identity for identity, _ in CONTENT_SOURCES},
        "Plant query sources use supported content owner IDs",
    )
    type_order = list(produce_labels)
    expected = {
        "profile": profile or catalogue["profile"],
        "sources": [
            {"id": identity, "label": label}
            for identity, label in CONTENT_SOURCES
            if identity in source_ids
        ],
        "plants": [
            {
                "id": plant["seed"],
                "label": plant["name"]
                + "（"
                + PACK_NAMES.get(plant["pack"], plant["pack"])
                + "）",
                "pack": plant["pack"],
                "nativeSeedId": identities[plant["seed"]][0],
                "harvestRuleId": identities[plant["seed"]][1],
                "kindId": identities[plant["seed"]][2],
                "produceTypeIds": plant["produceTypeIds"],
                "produceTypesByItem": plant["produceTypesByItem"],
            }
            for plant in models["plants"]
        ],
        "kinds": [
            {"id": "crop", "label": "作物"},
            {"id": "fruit-tree", "label": "果树"},
            {"id": "bush", "label": "灌木"},
        ],
        "produceTypes": [
            {
                "id": identity,
                "label": produce_labels.get(
                    identity, "其他（" + identity.split(":", 1)[1] + "）"
                ),
            }
            for identity in sorted(
                produce_ids,
                key=lambda identity: (
                    type_order.index(identity)
                    if identity in type_order
                    else len(type_order),
                    identity,
                ),
            )
        ],
        "devices": [
            {
                "id": device["id"],
                "label": device["name"],
                "chain": device["chain"],
                "machines": device["machines"],
            }
            for device in methods["selectionDevices"]
        ],
        "fertilizers": [
            {"id": fertilizer["id"], "label": fertilizer["name"]}
            for fertilizer in methods["fertilizers"]
        ],
    }

    def canonical(value):
        return json.dumps(
            value,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        )

    require(
        canonical(catalogue) == canonical(expected),
        "Complete crop catalogue must equal explicit full typed source inputs",
    )
    require(catalogue["profile"] in ("vanilla", "modded"), "Crop catalogue profile")
    for group in (
        "sources",
        "plants",
        "kinds",
        "produceTypes",
        "devices",
        "fertilizers",
    ):
        ids = [entry["id"] for entry in catalogue[group]]
        require(
            all(isinstance(identity, str) and identity for identity in ids)
            and len(ids) == len(set(ids)),
            "Distinct catalogue IDs: " + group,
        )
    require(
        "methods" not in catalogue,
        "Retired income-mode choices do not enter the state catalogue",
    )
    require(
        all(
            set(entry) == {"id", "label", "chain", "machines"}
            for entry in catalogue["devices"]
        ),
        "Current selected ways use explicit ordered machine facts",
    )
    singles, chains = {}, {}
    for candidates in models["routes"].values():
        for route in candidates:
            require(
                route["conditionStatus"]
                in ("unconditional", "conditional", "unsupported"),
                "Explicit native route condition status",
            )
            if route["disabled"] or route["conditionStatus"] != "unconditional":
                continue
            machines = route["machines"]
            chain = len(machines) > 1
            identity = "chain:" + "|".join(machines) if chain else machines[0]
            (chains if chain else singles).setdefault(
                identity,
                {
                    "id": identity,
                    "name": " ＋ ".join(
                        models["machines"][machine][0] for machine in machines
                    ),
                    "chain": chain,
                    "machines": machines,
                },
            )
    expected_ways = [
        {"id": "raw", "name": "直接出售（不加工）", "chain": False, "machines": []},
        *[singles[identity] for identity in sorted(singles)],
        *chains.values(),
    ]
    require(
        canonical(methods["selectionDevices"]) == canonical(expected_ways),
        (
            "All enabled unconditional native routes independently define the "
            "complete ordered automatic selection catalogue"
        ),
    )
    way_ids = {way["id"] for way in expected_ways}
    require("options" not in methods, "The redundant fixed-method catalogue is absent")
    for group in ("professions", "bearProfessions"):
        for variant in methods[group].values():
            for candidates in variant.get("selectionRoutes", {}).values():
                for route in candidates:
                    machines = route["machines"]
                    identity = (
                        "chain:" + "|".join(machines)
                        if len(machines) > 1
                        else machines[0]
                    )
                    require(
                        route["selectionId"] == identity and identity in way_ids,
                        "Every selected route refers to its explicit native processing way",
                    )
    return catalogue


def best_path(plant):
    if len(plant["yields"]) > 1:
        return "各产物分别择优（含直接出售）"
    return (
        plant["best"]["path"]
        if plant["best"] and plant["best"]["net"] > plant["direct"]
        else "直接出售"
    )


def time_text(route, machines):
    if not route:
        return "—"

    def decimal_days(value):
        rounded = Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        if rounded == 0:
            rounded = abs(rounded)
        return f"{rounded:,.1f}".rstrip("0").rstrip(".")

    def duration(step):
        if step.get("bulk"):
            return "1天（次日批量完成；非逐件设备日）"
        if step.get("days"):
            return (
                decimal_days(step["days"])
                + "天"
                + ("（次日早晨）" if step["days"] == 1 else "")
            )
        days = (step.get("minutes", 0) or 0) / 1600
        return (
            ("<0.1" if 0 < days < 0.1 else decimal_days(days))
            + "天"
            + (
                "；室外基准，室内耗时×2，雨天停机"
                if step["machine"] == "Cornucopia_DryingRack"
                else ""
            )
        )

    return "；".join(
        machines[step["machine"]][0] + "：" + duration(step) for step in route["steps"]
    )


def expected_record(role, plant, models, inputs, *, season=None):
    acquisition = inputs["plant-acquisition-data"][plant["seed"]]
    source = " ".join(
        [
            acquisition["summary"],
            *dict.fromkeys(note for note in acquisition["inlineNotes"] if note),
        ]
    )
    record = {
        "name": plant["name"]
        + "（"
        + PACK_NAMES.get(plant["pack"], plant["pack"])
        + "）",
        "kind": plant["kind"],
        "seasons": "".join(SEASON_NAMES[season] for season in plant["seasons"]),
        "growth": plant["growth"],
        "yield": plant["yield"],
        "cost": plant["cost"],
        "seed-cost": plant["seedCost"],
        "harvests": plant["harvests"],
        "raw": plant["seasonRawNet"],
        "net": plant["seasonBestNet"],
        "daily": plant["seasonBestNet"] / 28
        if plant["seasonBestNet"] is not None
        else None,
        "method": best_path(plant),
        "time": time_text(plant["best"], models["machines"]),
        "acquisition": source,
        "base-price": plant["base"],
        "best": plant["seasonBestNet"],
    }
    calendar = None
    if role in ("seasonal", "comparison"):
        require(
            season in (*SEASON_NAMES, "all"),
            "Seasonal semantic check requires its actual table season",
        )
        calendar = expected_calendar(
            {
                "days": plant["growth"],
                "regrow": plant["regrow"],
                "seedCost": plant["seedCost"],
            },
            plant["seasons"],
            season=season,
            start_day=1,
            mode="continuous-regrowth",
        )
        raw = expected_calendar_net(calendar, plant["perHarvestDirect"])
        net = expected_calendar_net(calendar, plant["perHarvestBest"])
        record.update(
            harvests=calendar["harvests"],
            raw=raw,
            net=net,
            best=net,
            daily=net / calendar["activeDays"] if net is not None else None,
        )
    if role == "woody":
        record["production"] = (
            "每天"
            if plant["kindId"] == "fruit-tree"
            else "每月" + ",".join(map(str, plant["dates"])) + "日"
        )
    if role in ("woody", "year-round"):
        variant = inputs["planting-method-data"]["professions"]["none"]
        plan = variant["selectionPlans"][plant["seed"]]
        selected = []
        for output in plan:
            choices = variant["selectionRoutes"][output["item"]]
            route = max(choices, key=lambda value: value["net"], default=None)
            selected.append(
                (output, route if route and route["net"] > output["raw"] else None)
            )
        per_harvest = sum(
            output["amount"] * (route["net"] if route else output["raw"])
            for output, route in selected
        )
        record["method"] = (
            "各产物分别择优（含直接出售）"
            if len(plan) > 1
            else selected[0][1]["path"]
            if selected[0][1]
            else "直接出售"
        )
        if role == "woody":
            record["gross"] = plant["harvests"] * per_harvest
            record["daily"] = record["gross"] / 28
        else:
            # Preserve the public Python returns contract's arithmetic order:
            # reciprocal rate, then gross, then recurring seed expense.
            rate = 1 / plant["regrow"] if plant["regrow"] > 0 else 1 / plant["growth"]
            record["daily"] = (
                per_harvest * rate
                - (plant["seedCost"] / plant["growth"] if plant["regrow"] <= 0 else 0)
                if plant["seedCost"] is not None or plant["regrow"] > 0
                else None
            )
    if role == "honey":
        honey = inputs["crop-view-data"]["honey"][plant["seed"]]
        record["honey-name"] = honey["honeyName"]
        require(
            isinstance(record["honey-name"], str)
            and bool(record["honey-name"].strip()),
            "Explicit honey display name",
        )
        record.update(
            sale=honey["values"]["none"]["sale"],
            daily=honey["values"]["none"]["sale"] / 4,
            extra=honey["values"]["none"]["extra"],
        )
    if role == "comparison":
        for device in inputs["planting-catalogue-data"]["devices"]:
            if device["id"] == "raw":
                continue
            value = 0
            for item, amount in plant["yields"].items():
                choices = [
                    route
                    for route in models["routes"][item]
                    if route["machines"] == device["machines"]
                    and not route["disabled"]
                    and route["conditionStatus"] == "unconditional"
                ]
                if not choices:
                    value = None
                    break
                value += amount * max(choices, key=lambda route: route["net"])["net"]
            record[device["id"]] = (
                expected_calendar_net(calendar, value) if value is not None else None
            )
    return record


def verify_page(page, models, *, native_inputs, profile=None, standalone=False):
    inputs = blocks(page)
    require(
        "data-farming-values=" not in page,
        "Retired DOM numeric binding payload is absent",
    )
    require(
        set(inputs["crop-view-data"]) == {"plants", "memberships", "honey", "aging"},
        "Current explicit crop view facts",
    )
    catalogue = verify_catalogue(inputs, models, native_inputs, profile)
    verify_aging_ids(models)
    parsed = Tables(page)
    plants = {plant["seed"]: plant for plant in models["plants"]}
    aging = {record["routeId"]: record for record in models["aging"]}
    visible = {
        plant["seed"]
        for plant in inputs["planting-unlock-data"]
        if plant["unlock"] != "disabled"
    }
    counts = {
        "tables": 0,
        "rows": 0,
        "cells": 0,
        "roles": {},
        "catalogue": True,
        "agingIdentities": len(aging),
        "seasonalRankRetired": True,
        "orderedSeasonalRows": 0,
    }
    for table in parsed.tables:
        role = table["attrs"]["data-planting-table-role"]
        season = None
        require(
            role in (*SCHEMAS, "comparison"), "Known static crop semantic role: " + role
        )
        schema = SCHEMAS.get(role)
        if role == "comparison":
            schema = (
                [("name", "text", None, 220), ("raw", "number", "g/plot-season", 165)]
                + [
                    (device["id"], "number", "g/plot-season", 180)
                    for device in catalogue["devices"]
                    if device["id"] != "raw"
                ]
                + [
                    ("best", "number", "g/plot-season", 190),
                    ("acquisition", "text", None, 420),
                ]
            )
        require(
            table["attrs"].get("data-column-group") == role,
            "Crop column family: " + role,
        )
        require(
            len(table["headers"]) == len(table["columns"]) == len(schema),
            "Complete crop semantic column schema: " + role,
        )
        expected_sort = DEFAULT_SORTS.get(role)
        require(
            table["attrs"].get("data-farming-default-sort")
            == (expected_sort[0] if expected_sort else None),
            "Default crop sort ID: " + role,
        )
        require(
            table["attrs"].get("data-default-sort-direction")
            == (expected_sort[1] if expected_sort else None),
            "Default crop sort direction: " + role,
        )
        total = sum(column[3] for column in schema)
        require(
            table["attrs"]["style"] == f"min-width:{total}px",
            "Declared crop table width: " + role,
        )
        for index, ((identity, kind, unit, width), header, column) in enumerate(
            zip(schema, table["headers"], table["columns"])
        ):
            attrs = header["attrs"]
            require(
                attrs.get("data-column-id") == column.get("data-column-id") == identity,
                "Header/col semantic identity: " + role + "/" + identity,
            )
            require(
                attrs.get("data-column-kind") == attrs.get("data-sort-kind") == kind,
                "Explicit crop column kind: " + role + "/" + identity,
            )
            require(
                attrs.get("data-column-order") == str(index)
                and attrs.get("data-column-unit") == unit
                and attrs.get("data-column-fixed")
                == ("true" if identity == "name" else None),
                "Crop semantic metadata: " + role + "/" + identity,
            )
            require(
                column.get("style") == "width:" + str(width / total * 100) + "%",
                "Declared crop column width: " + role + "/" + identity,
            )
        if role in ("seasonal", "comparison"):
            seasons = [
                identity.removeprefix("season-")
                for identity in table["sections"]
                if identity and identity.startswith("season-")
            ]
            require(
                len(seasons) == 1 and seasons[0] in (*SEASON_NAMES, "all"),
                "Explicit seasonal crop table owner",
            )
            season = seasons[0]
            expected_plants = [
                plant
                for plant in models["plants"]
                if plant["kindId"] == "crop"
                and inputs["plant-acquisition-data"][plant["seed"]]["outdoorSeasonal"]
                and (
                    set(SEASON_NAMES).intersection(plant["seasons"])
                    if season == "all"
                    else season in plant["seasons"]
                )
                and (standalone or plant["seed"] in visible)
            ]

            def net_key(plant):
                value = expected_record(
                    "seasonal", plant, models, inputs, season=season
                )["net"]
                return (value is not None, value or 0)

            expected_plants.sort(key=net_key, reverse=True)
            require(
                [row["attrs"].get("data-plant-id") for row in table["rows"]]
                == [plant["seed"] for plant in expected_plants],
                "Complete native seasonal crop rows retain net ordering and stable ties: "
                + role
                + "/"
                + season,
            )
            counts["orderedSeasonalRows"] += len(expected_plants)
        for row in table["rows"]:
            require(len(row["cells"]) == len(schema), "Full crop row schema: " + role)
            if role == "aging":
                value = aging[row["attrs"]["data-entity-id"]]
                require(
                    row["attrs"].get("data-source-planting-id") == value["plantingId"],
                    "Aging row stable source planting",
                )
                amounts = inputs["crop-view-data"]["aging"][value["routeId"]]["values"][
                    "none"
                ]
                record = {
                    "name": value["name"],
                    "route": value["path"],
                    "input": value["rawCount"],
                    "days": value["days"],
                    "sale": amounts["gross"],
                    "net": amounts["perRaw"],
                    "efficiency": amounts["extraPerCaskDay"],
                }
            else:
                plant = plants[row["attrs"]["data-plant-id"]]
                record = expected_record(role, plant, models, inputs, season=season)
            for (identity, kind, unit, width), cell in zip(schema, row["cells"]):
                require(
                    cell["attrs"].get("data-column-id") == identity,
                    "Cell stable column ID: " + role + "/" + identity,
                )
                expected = record[identity]
                actual = cell["attrs"].get("data-sort-value")
                if expected is None:
                    require(
                        actual == "", "Null crop raw sort: " + role + "/" + identity
                    )
                elif isinstance(expected, (int, float)):
                    require(
                        actual is not None
                        and actual != ""
                        and math.isfinite(float(actual))
                        and float(actual) == expected,
                        "Exact crop numeric raw sort: " + role + "/" + identity,
                    )
                else:
                    require(
                        actual == str(expected),
                        "Exact crop text raw sort: " + role + "/" + identity,
                    )
                counts["cells"] += 1
            counts["rows"] += 1
        counts["tables"] += 1
        counts["roles"][role] = counts["roles"].get(role, 0) + 1
    require(
        set(counts["roles"]) == {*SCHEMAS, "comparison"},
        "All six current static crop role schemas present",
    )
    require(
        counts["tables"] == 18,
        "Exactly five seasonal/comparison/woody plus three static crop tables",
    )
    return counts
