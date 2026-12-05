"""Project edible variants and their native shop offers into the recovery planner."""

from __future__ import annotations

import json
from collections import defaultdict

from stardew_guide.domain.cooking.rules import evaluate_item, profession_prices
from stardew_guide.domain.crops.prices import BEAR_BERRIES

QUALITIES = (0, 1, 2, 4)


def branch(flag, no, yes):
    """Identical condition branches need only one unit price in the delivery."""
    return no if no == yes else [flag, no, yes]


def farming(prices):
    return branch(
        "rancher",
        branch(
            "tiller",
            prices["none"],
            branch("artisan", prices["nonartisan"], prices["artisan"]),
        ),
        prices["rancher"],
    )


def cooked_price(prices):
    return farming({k: branch("tapper", v["0"], v["1"]) for k, v in prices.items()})


def native_price(item, obj, quality):
    normal = cooked_price(profession_prices(item, obj, quality))
    if item[3:] in BEAR_BERRIES:
        return branch(
            "bear",
            normal,
            cooked_price(profession_prices(item, obj, quality, bear=True)),
        )
    return normal


def fish_price(ordinary, rivera):
    def select(row):
        return branch("fisher", row[0], branch("angler", row[1], row[2]))

    return branch("rivera", select(ordinary), select(rivera))


def artisan_price(facts):
    fishing = facts["fishing"]
    if not fishing:
        return farming(facts["farming"])
    modes = [fish_price(fishing["ordinary"][i], fishing["rivera"][i]) for i in range(2)]
    return branch("artisan", *modes)


def foraged_price(facts, i):
    return branch(
        "bear",
        branch("tiller", facts["none"][i], facts["tiller"][i]),
        branch("tiller", facts["bear"][i], facts["tillerBear"][i]),
    )


def animal_price(facts, i):
    def table(rows):
        return farming(
            {
                mode: branch("bear", rows[key][i], rows[key + "Bear"][i])
                for mode, key in [
                    ("none", "none"),
                    ("nonartisan", "tiller"),
                    ("artisan", "artisan"),
                    ("rancher", "rancher"),
                ]
            }
        )

    return branch("artifact", table(facts["prices"]), table(facts["artifactPrices"]))


def compact_id(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def project(catalogues, pc, sources):
    items = {x["id"]: x for x in pc["itemFacts"]["items"]}
    names = {x["id"]: x["name"] for x in pc["ingredientItems"]}
    raw = sources["assets"]
    objects = raw["Data/Objects"]
    fish_items = {"(O)" + r["id"]: r for r in catalogues["catalogue"]["fish"]}
    definitions = raw["Data/Buffs"]
    extensions = raw.get("spacechase0.SpaceCore/ObjectExtensionData", {})
    variants = defaultdict(list)
    labels = {}

    def effect_label(key):
        if key not in labels:
            label = definitions.get(key, {}).get("DisplayName")
            labels[key] = sources["localizer"].resolve(label) if label else key
        return labels[key] or key

    def effects(row):
        buffs = [
            [b["id"], b.get("label") or effect_label(b["id"])]
            for b in row["buffs"]
            if b["duration"]["kind"] != "none"
        ]
        actions = []
        for action in row["actions"]:
            kind = action["kind"]
            subject = (
                action.get("resource")
                or action.get("buffId")
                or action.get("statusId")
                or ""
            )
            label = action.get("label") or ""
            if kind == "remove-buff":
                label = "移除状态 · " + effect_label(subject)
            elif kind == "increase-maximum" and "amount" in action:
                label = (
                    ("永久" if action.get("permanent") else "")
                    + "提高最大能量 +"
                    + str(action["amount"])
                )
            actions.append([kind, subject, label])
        return buffs, actions

    def add(
        item,
        quality,
        preserve,
        name,
        recovery,
        price,
        *,
        requires=(),
        when=None,
        buffs=(),
        actions=(),
        origin=None,
        rank,
    ):
        if not recovery:
            return
        health, energy = recovery["health"], recovery["energy"]
        if not any(
            isinstance(n, (int, float)) and n > 0 for n in (health, energy)
        ) and not any(a[0] == "restore-full" for a in actions):
            return
        if items[item]["baseSalePrice"] is None or not objects[item[3:]].get(
            "CanBeTrashed", True
        ):
            price = None
        case = dict(
            name=name,
            health=health,
            energy=energy,
            price=price,
            requires=sorted(set(requires) - {"V"}),
            when=when or {},
            buffs=list(buffs),
            actions=list(actions),
        )
        variants[item, quality, preserve, origin].append((rank, case))

    # Native objects supply the common-quality case even when no specialist
    # catalogue claims the item. Other qualities need a declared variant.
    native_effects = {}
    for item, facts in items.items():
        obj = objects[item[3:]]
        if obj.get("Edibility", -300) <= -300:
            continue
        value = evaluate_item(
            item,
            obj,
            0,
            buff_definitions=definitions,
            extension=extensions.get(item[3:]),
        )
        buffs, actions = native_effects[item] = effects(value)
        price = native_price(item, obj, 0)
        add(
            item,
            0,
            None,
            names[item],
            value,
            price,
            buffs=buffs,
            actions=actions,
            rank=0,
        )
        # Bush.GetShakeOffItem returns these two native items. Bush.shake
        # grants an iridium berry for profession 16, otherwise normal.
        if item in {"(O)296", "(O)410"}:
            berry = evaluate_item(
                item,
                obj,
                4,
                buff_definitions=definitions,
                extension=extensions.get(item[3:]),
            )
            add(
                item,
                4,
                None,
                names[item],
                berry,
                native_price(item, obj, 4),
                buffs=buffs,
                actions=actions,
                rank=0,
            )
        for shop in facts["shops"]:
            quality = shop["quality"]
            if (
                shop["isRecipe"]
                or shop["preserve"] is not None
                or quality not in (1, 2, 4)
            ):
                continue
            value = evaluate_item(
                item,
                obj,
                quality,
                buff_definitions=definitions,
                extension=extensions.get(item[3:]),
            )
            price = native_price(item, obj, quality)
            add(
                item,
                quality,
                None,
                names[item],
                value,
                price,
                requires=shop["contentPacks"],
                buffs=buffs,
                actions=actions,
                rank=0,
            )

    # A four-quality value table describes the effect/price *if* obtained.
    # Its source must separately support that item quality.
    woody_rules = defaultdict(list)
    for plant in catalogues["plants"]["plants"]:
        for production in plant["production"]:
            for item in production["itemIds"]:
                woody_rules[item].append(
                    (
                        production["qualityMask"],
                        [*plant["requires"], *production["requires"]],
                    )
                )

    def quality_sources(domain, record, item):
        if domain == "catalogue" and record["catchProfile"]["methodId"] == "trap":
            # CrabPot.DayUpdate initializes catch quality to 0; DeluxeBait
            # sets it to 1. A second source (such as beach forage) adds its
            # own qualities independently for the same native object.
            return [(3, [])]
        if domain == "crops":
            return [
                (p["qualityMask"], [p["seed"]["contentPack"]])
                for p in record["plantings"]
            ]
        if domain == "plants":
            plantings = (record["annual"] or {}).get("plantings", ())
            return [
                *woody_rules[item],
                *((p["qualityMask"], []) for p in plantings),
                *(
                    (15, s["requires"])
                    for s in (record["forage"] or {}).get("sources", ())
                ),
            ]
        if domain == "forage":
            return [
                (15, s["contentPacks"])
                for s in record["sources"]
                if s["quality"] == "forage"
            ]
        return [(15, record.get("requires", []))]

    for domain, entries in [
        ("catalogue", "fish"),
        ("crops", "crops"),
        ("forage", "items"),
        ("plants", "items"),
        ("animals", "products"),
    ]:
        for record in catalogues[domain][entries]:
            item = (
                record["id"] if record["id"].startswith("(O)") else "(O)" + record["id"]
            )
            buffs, actions = native_effects.get(item, ([], []))
            for value in record.get("eventCases") or [record]:
                restoration = value["restoration"]
                if not restoration:
                    continue
                for i, quality in enumerate(QUALITIES):
                    prices = value["prices"]
                    if item in fish_items:
                        fish = fish_items[item]
                        price = fish_price(
                            [p[i] for p in fish["prices"]],
                            [p[i] for p in fish["riveraPrices"]],
                        )
                    elif domain == "crops":
                        price = branch("tiller", prices[0][i], prices[1][i])
                    elif domain == "animals":
                        price = animal_price(value, i)
                    else:
                        price = foraged_price(prices, i)
                    for mask, requires in quality_sources(domain, record, item):
                        if (mask or 0) & (1 << i):
                            add(
                                item,
                                quality,
                                None,
                                value.get("name", record["name"]),
                                {k: v[i] for k, v in restoration.items()},
                                price,
                                requires=requires,
                                when=value.get("when"),
                                buffs=buffs,
                                actions=actions,
                                rank=3,
                            )

    for row in catalogues["cooking"]["items"]:
        for v in row["variants"]:
            for active in [False, True] if v["susan"] else [None]:
                value = {**v, **v["susan"]} if active else v
                buffs, actions = effects(value)
                add(
                    row["id"],
                    v["qualityId"],
                    v["preservedItemId"],
                    v["name"],
                    value,
                    cooked_price(value["salePrices"]),
                    requires=v["requires"],
                    when={"susan": active} if active is not None else None,
                    buffs=buffs,
                    actions=actions,
                    rank=4,
                )

    # Product offers identify the item, its item quality and its preserve. A
    # machine can additionally carry a distinct input-price origin (e.g. roe).
    # Preserve distinct production cases when that changes the edible instance.
    artisan = catalogues["artisan"]
    artisan_items = {i["id"]: i for i in artisan["items"]}
    inputs = {
        case["id"]: case["input"] for b in artisan["branches"] for case in b["cases"]
    }
    artisan_groups = defaultdict(list)
    for v in artisan["variants"]:
        if v["restoration"]:
            key = v["itemId"], v["quality"], v["preserve"]
            artisan_groups[key].append(v)
    for (item, quality, preserve), entries in artisan_groups.items():
        buffs, actions = native_effects.get(item, ([], []))
        # The native item owns its food/drink effects even when a flavor makes
        # an otherwise inedible reference edible.
        if item not in native_effects:
            base = evaluate_item(
                item,
                objects[item[3:]],
                quality,
                buff_definitions=definitions,
                extension=extensions.get(item[3:]),
            )
            buffs, actions = effects(base)
        by_event = defaultdict(set)
        for v in entries:
            by_event[compact_id(v["when"])].add(
                compact_id(artisan_price(v["prices"]), v["restoration"])
            )
        for v in entries:
            origin = v["priceOrigin"]
            name = v["name"]
            if (
                len(by_event[compact_id(v["when"])]) > 1
                and v["sourceKind"] == "production"
            ):
                source = inputs[v["sourceCaseIds"][0]]
                origin = compact_id(v["groupId"], source.get("quality"))
                material = source.get("preserve") or source.get("itemId")
                if material in names:
                    quality_label = {1: "银星", 2: "金星", 4: "铱星"}.get(
                        source.get("quality"), "普通"
                    )
                    name += "（" + quality_label + names[material] + "加工）"
            add(
                item,
                quality,
                preserve,
                name,
                v["restoration"],
                artisan_price(v["prices"]),
                requires=[*artisan_items[item]["requires"], *v["contentPacks"]],
                when=v["when"],
                buffs=buffs,
                actions=actions,
                origin=origin,
                rank=5,
            )

    price_overrides = {
        a["id"]: a["cost"]["susanAmount"]
        for i in catalogues["cooking"]["items"]
        for a in i["acquisition"]
        if a["kind"] == "shop" and a["cost"] and a["cost"]["susanAmount"] is not None
    }
    rows, offers = [], []
    visible_offers = defaultdict(list)
    keys = {(i, q, p) for i, q, p, _ in variants}
    for item, facts in items.items():
        for s in facts["shops"]:
            key = item, s["quality"], s["preserve"]
            if s["isRecipe"] or key not in keys:
                continue
            visible_offers[key].append(len(offers))
            offers.append(
                dict(
                    id=s["id"],
                    shop=s["label"],
                    amount=s["price"],
                    susanAmount=price_overrides.get(s["id"]),
                    currency=s["currency"],
                    currencyLabel=s["currencyLabel"],
                    tradeItemId=s["tradeItemId"],
                    tradeItemName=names.get(s["tradeItemId"], s["tradeItemId"]),
                    tradeCount=s["tradeItemCount"],
                    minCount=s["minCount"],
                    maxCount=s["maxCount"],
                    stock=s["stock"],
                    condition=s["condition"],
                    supplyKind=s["supplyKind"],
                    requires=s["contentPacks"],
                )
            )
    for (item, quality, preserve, origin), candidates in variants.items():
        cases = []
        for _, case in sorted(candidates, key=lambda x: -x[0]):
            if case in cases:
                continue
            if any(
                existing["when"].items() <= case["when"].items()
                and set(existing["requires"]) <= set(case["requires"])
                for existing in cases
            ):
                continue
            cases.append(case)
        rows.append(
            dict(
                id=compact_id(item, quality, preserve, origin),
                itemId=item,
                quality=quality,
                pack=items[item]["contentPack"],
                cases=cases,
                offers=[] if origin else visible_offers[item, quality, preserve],
            )
        )
    return dict(
        profile=pc["profile"],
        provenance=catalogues["cooking"]["provenance"],
        packs=catalogues["cooking"]["contentPacks"],
        rows=rows,
        offers=offers,
    )
