"""Project explicit, same-source cooking facts for the independent mobile guide."""

from __future__ import annotations

import json
from collections import defaultdict

from stardew_guide.domain.cooking.rules import profession_prices
from stardew_guide.domain.crops.shop_prices import offer_price
from stardew_guide.render.cooking_model import expand, owner_pack

from .item_details import crafting_dependencies, shop_dependencies
from .processing_rule_owners import rule_owners
from .source_json import read_source_json

SEASONING_RULE = "game.CraftingPage.qi-seasoning"
SKILLS = {
    "Farming": "耕种",
    "Foraging": "采集",
    "Fishing": "钓鱼",
    "Mining": "采矿",
    "Combat": "战斗",
}


def fields(row, names):
    return {name: row[name] for name in names if name in row}


def notes(*values):
    return list(
        dict.fromkeys(
            line
            for value in values
            if value
            for text in value.splitlines()
            if (line := text.strip())
        )
    )


def native_key(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def quantity_text(minimum, maximum):
    if minimum is None:
        return None
    return (
        str(minimum)
        if maximum is None or maximum == minimum
        else f"{minimum}–{maximum}"
    )


def effects(row):
    buffs = [
        fields(buff, ("id", "kind", "attributes", "regen", "duration", "label"))
        for buff in row["buffs"]
    ]
    actions = [
        fields(
            action,
            ("id", "kind", "label", "resource", "statusId", "buffId", "destinationId"),
        )
        for action in row["actions"]
    ]
    return dict(
        energy=row["energy"], health=row["health"], buffs=buffs, actions=actions
    )


def native_variant(row, *, susan, active_consumption, objects):
    projected = fields(row, ("id", "label", "name", "price", "salePrices"))
    source = row["qualitySource"]
    seasoning = source is not None and source["ruleId"] == SEASONING_RULE
    active = active_consumption.get(row["id"])
    sale = row.get("priceInput")
    conditional_prices = None
    if sale and "priceCases" not in row:
        target = sale["itemId"].removeprefix("(O)")
        conditional_prices = profession_prices(
            sale["itemId"],
            {**objects[target], "Price": susan["prices"][target]["active"]},
            int(row["qualityId"]),
        )
    return dict(
        **projected,
        **effects(row),
        qualityId=int(row["qualityId"]),
        preservedItemId=row.get("preservedItemId"),
        description=row.get("description"),
        requires=sorted(set(row["contentPacks"]) - {"V"}),
        seasoning=seasoning,
        susan=None
        if active is None and conditional_prices is None
        else {
            **effects({**row, **(active or {})}),
            "salePrices": conditional_prices
            if conditional_prices is not None
            else row["salePrices"],
        },
    )


def quote(*, amount, currency, trade_id, trade_count, trade_label, pricing, susan):
    active = None
    if pricing:
        base = susan["prices"][pricing["itemId"].removeprefix("(O)")]["active"]
        entry = {
            key: value for key, value in pricing["entry"].items() if value is not None
        }
        active = offer_price(base * pricing["multiplier"], entry, pricing["shop"])
    return dict(
        amount=amount,
        currencyLabel=currency or "g",
        tradeItemId=trade_id,
        tradeItemLabel=trade_label,
        tradeItemCount=trade_count,
        susanAmount=active,
    )


def device_link(identity, device_links):
    return device_links.get(identity) if identity else None


def machine_notes(row):
    condition = row["condition"]
    original = row.get("conditionLabel")
    slots = row.get("ingredients", [])
    inputs = "、".join(
        slot["label"] + (f" × {slot['count']}" if slot["count"] is not None else "")
        for slot in slots
        if slot["label"]
    )
    amount = quantity_text(row.get("count"), row.get("maxCount"))
    output = f"每批产出 {amount} 份" if amount and amount != "1" else None
    minutes, days = row.get("minutes"), row.get("days")
    trigger = condition.get("trigger")
    if (
        row["machineId"] == "(BC)246"
        and row["itemId"] == "(O)395"
        and minutes == 0
        and trigger in (8, "DayUpdate")
    ):
        return ["每天早上自动产出 1 杯咖啡，未收取时不会累积。"]
    if minutes == 0 and trigger in (8, "DayUpdate"):
        duration = "每天早上自动产出"
    elif days:
        duration = f"处理用时 {days} 天"
    elif minutes:
        duration = f"处理用时 {minutes:,} 分钟"
    else:
        duration = None
    return notes("每批投入 " + inputs if inputs else None, output, duration, original)


def new_provider_map(sources):
    added = defaultdict(set)
    for mod in sources["mods"] if sources["profile"] == "modded" else []:
        creator = owner_pack(mod["modId"])
        if creator == "OTHER":
            continue
        for patch in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            asset = str(patch.get("Target") or "").replace("\\", "/").casefold()
            if asset not in {
                "data/mail",
                "data/triggeractions",
            } and not asset.startswith("data/events/"):
                continue
            for key in patch.get("Entries") or {}:
                added[(asset, expand(key, mod["modId"]))].add(creator)
    return added


class Projection:
    def __init__(self, data, baseline, sources, device_links, content_packs):
        self.data = data
        self.baseline_acquisitions = {row["id"] for row in baseline["acquisition"]}
        self.baseline_unlocks = {row["id"] for row in baseline["unlocks"]}
        self.mod_packs = {row["id"] for row in content_packs} - {"V"}
        self.devices = device_links
        self.shop_owners = shop_dependencies(
            sources, owner_pack=owner_pack, expand=expand
        )
        self.crafting_owners = crafting_dependencies(
            sources, owner_pack=owner_pack, expand=expand
        )
        self.machine_owners = rule_owners(sources)
        self.condition_owners = new_provider_map(sources)
        self.items = {item["id"]: item for item in data["items"]}
        self.ingredients = {item["id"]: item for item in data["ingredientItems"]}
        self.acquisitions = {row["id"]: row for row in data["acquisition"]}
        self.unlocks = {row["id"]: row for row in data["unlocks"]}
        self.flavors = {row["recipeId"]: row for row in data["flavorRules"]}
        self.susan = data["itemEventRules"].get("susan", {})
        self.active_consumption = {
            rule["variantId"]: rule["active"]
            for item in self.susan.get("consumption", ())
            for rule in item["variants"]
        }
        self.objects = sources["assets"]["Data/Objects"]

    def scope(self, *parts, unmatched=False):
        required = set().union(*parts) - {"V"}
        if unmatched or required - self.mod_packs:
            # The fact was verified in this complete installed scenario only.
            return sorted(self.mod_packs)
        return sorted(required)

    def acquisition_scope(self, row):
        kind, item_id = row["kind"], row["itemId"]
        condition = row["condition"]
        item_packs = {self.items[item_id]["contentPack"]}
        owner = set()
        dependencies = set()
        if kind == "shop" or kind == "recipe-shop":
            shop_id, offer_id = row["shopId"], row["offerId"]
            owner.update(self.shop_owners["shops"].get(shop_id, ()))
            owner.update(self.shop_owners["offers"].get((shop_id, offer_id), ()))
            trade = self.ingredients.get(row.get("tradeItemId"))
            if trade:
                dependencies.add(trade["contentPack"])
            flavor = condition.get("nativeFlavor")
            if flavor and (
                ingredient := self.ingredients.get(flavor["ingredientItemId"])
            ):
                dependencies.add(ingredient["contentPack"])
        elif kind == "machine":
            native = row["machineId"]
            owner.update(
                self.machine_owners.get(
                    (native.removeprefix("(BC)"), condition["ruleId"]), ()
                )
            )
            machine = self.devices.get(native)
            if machine:
                owner.update(machine["requires"])
            independent_cases = {
                tuple(sorted(set(case["contentPacks"]) - {"V"}))
                for case in condition.get("machineCases", [])
            }
            if len(independent_cases) == 1:
                dependencies.update(next(iter(independent_cases)))
        elif kind == "crafting":
            owner.update(self.crafting_owners.get(row["craftingRecipeId"], ()))
        else:
            owner.update(
                self.condition_owners.get(
                    (condition.get("asset", "").casefold(), condition.get("entryId")),
                    (),
                )
            )
        # A new native route declaring no provider can only be asserted for
        # the complete captured profile. Native IDs never supply ownership by prefix.
        inputs = {
            self.ingredients[i]["contentPack"]
            for slot in row.get("ingredients", ())
            if (i := slot.get("requiredItemId")) in self.ingredients
        }
        unmatched = row["id"] not in self.baseline_acquisitions and not (
            owner or (item_packs - {"V"})
        )
        return self.scope(item_packs, inputs, owner, dependencies, unmatched=unmatched)

    def acquisition(self, row):
        kind, cost, link = row["kind"], None, None
        if kind in ("shop", "recipe-shop"):
            cost = quote(
                amount=row["price"],
                currency=row["priceCurrencyLabel"],
                trade_id=row["tradeItemId"],
                trade_count=row["tradeItemCount"],
                trade_label=row["tradeItemLabel"],
                pricing=row["priceInput"],
                susan=self.susan,
            )
            condition = row["condition"]
            random = condition["randomSelection"] or condition["itemQuery"].startswith(
                "RANDOM_ITEMS"
            )
            amount = quantity_text(row["count"], row["maxCount"])
            details = notes(
                row["conditionLabel"],
                "随机供货" if random else None,
                f"每次购买 {amount} 份" if amount and amount != "1" else None,
                row["stockLabel"] if condition["stock"] not in (None, -1) else None,
            )
        elif kind == "machine":
            link = device_link(row["machineId"], self.devices)
            details = machine_notes(row)
        else:
            amount = quantity_text(row.get("count"), row.get("maxCount"))
            details = notes(
                row["conditionLabel"],
                f"每次获得 {amount} 份" if amount and amount != "1" else None,
            )
        return dict(
            id=row["id"],
            kind=kind,
            label=row["label"],
            notes=details,
            cost=cost,
            requires=self.acquisition_scope(row),
            variantIds=row["variantIds"],
            link=link,
        )

    def unlock(self, row, recipe):
        if row["kind"] == "recipe-shop":
            return [
                self.acquisition(self.acquisitions[identity])
                for identity in row["acquisitionIds"]
            ]
        condition = row["condition"]
        providers = {
            owner_pack(value["modId"])
            for value in condition.get("contentPatches") or ()
        }
        providers.update(
            self.condition_owners.get(
                (condition.get("asset", "").casefold(), condition.get("entryId")), ()
            )
        )
        label = row["label"]
        if row["kind"] == "skill" and (skill := SKILLS.get(condition["skillId"])):
            label = f"{skill}达到 {condition['level']} 级后学习"
        recipe_owner = {recipe["contentPack"]}
        unmatched = row["id"] not in self.baseline_unlocks and not (
            providers or recipe_owner - {"V"}
        )
        return [
            dict(
                id=row["id"],
                kind=row["kind"],
                label=label,
                notes=notes(row["conditionLabel"]),
                variantIds=[],
                cost=None,
                link=None,
                requires=self.scope(recipe_owner, providers, unmatched=unmatched),
            )
        ]

    def ingredient_source(self, row):
        cost, details = None, []
        omitted = {"shopIdentity", "shopMessage", "trade", "item"}
        if row["kind"] == "animal":
            omitted.add(
                "conditions"
            )  # Native animal detail covers full production predicates.
        for detail in row["details"]:
            if detail["id"] == "price":
                trade_id = row.get("tradeItemId")
                cost = quote(
                    amount=detail["amount"],
                    currency=detail["currencyLabel"],
                    trade_id=trade_id,
                    trade_count=row.get("tradeItemCount"),
                    trade_label=self.ingredients[trade_id]["name"]
                    if trade_id
                    else None,
                    pricing=detail["priceInput"],
                    susan=self.susan,
                )
            elif (
                detail.get("value")
                and detail["value"] != row["label"]
                and detail["id"] not in omitted
            ):
                details.append(detail["value"])
        if row.get("tradeItemId") and cost is None:
            trade_id = row["tradeItemId"]
            cost = quote(
                amount=None,
                currency=None,
                trade_id=trade_id,
                trade_count=row["tradeItemCount"],
                trade_label=self.ingredients[trade_id]["name"],
                pricing=None,
                susan=self.susan,
            )
        return dict(
            id=row["id"],
            kind=row["kind"],
            label=row["label"],
            notes=notes(*details),
            cost=cost,
            variantIds=[],
            requires=self.scope(row["contentPacks"]),
            link=device_link(row.get("machineId"), self.devices),
        )

    def recipe(self, raw):
        slots = [
            *raw["ingredients"],
            *(
                dict(slot, requiredItemId=slot["itemId"])
                for slot in raw["missingIngredients"]
            ),
        ]
        projected_slots = recipe_slots(raw["id"], slots)
        flavor = self.flavors.get(raw["id"])
        flavor_slot = None
        if flavor:
            candidates = [
                projected["id"]
                for slot, projected in zip(slots, projected_slots, strict=True)
                if slot.get("predicateId") == flavor["ingredientPredicateId"]
            ]
            if not candidates:
                # The flavor selector can be a narrower native predicate than
                # the recipe slot itself (e.g. meat tag without category alias).
                flavor_items = set(flavor["candidateItemIds"])
                candidates = [
                    slot["id"]
                    for slot in projected_slots
                    if flavor_items and flavor_items <= set(slot["candidates"])
                ]
            if len(candidates) != 1:
                raise ValueError(
                    "Flavor rule needs exactly one native recipe slot: " + raw["id"]
                )
            flavor_slot = candidates[0]
        return dict(
            id=raw["id"],
            kind="cooking",
            isValid=raw["isValid"],
            outputCount=raw["outputCount"],
            slots=projected_slots,
            flavorSlotId=flavor_slot,
            unlocks=[
                channel
                for identity in raw["unlockIds"]
                for channel in self.unlock(self.unlocks[identity], raw)
            ],
            variantIds=raw["variantIds"],
            requires=self.scope([raw["contentPack"]]),
        )

    def crafting_recipe(self, raw):
        identity = raw["craftingRecipeId"]
        unlock = dict(
            id=raw["id"],
            kind="crafting",
            label="学习制作配方",
            notes=notes(raw["conditionLabel"].removeprefix("需先学会对应制作配方；")),
            cost=None,
            variantIds=[],
            link=None,
            requires=self.acquisition_scope(raw),
        )
        return dict(
            id=identity,
            kind="crafting",
            isValid=True,
            outputCount=raw["count"],
            slots=recipe_slots(identity, raw["ingredients"]),
            flavorSlotId=None,
            unlocks=[unlock],
            variantIds=raw["variantIds"],
            requires=unlock["requires"],
        )


def recipe_slots(recipe_id, slots):
    return [
        dict(
            id=native_key(
                recipe_id, row.get("predicateId") or row["requiredItemId"], index
            ),
            label=row["label"],
            count=row["count"],
            requiredItemId=row["requiredItemId"],
            candidates=row["candidateItemIds"],
        )
        for index, row in enumerate(slots)
    ]


def extra_channel(identity, kind, label, details, requires, link=None):
    return dict(
        id=identity,
        kind=kind,
        label=label,
        notes=details,
        cost=None,
        variantIds=[],
        requires=requires,
        link=link,
    )


def tree_syrup(plants):
    tree = next(
        (
            row
            for row in plants
            if row["id"] == "(O)MysticTreeSeed" and row["nativeId"] == "13"
        ),
        None,
    )
    if not tree:
        return None
    production = [
        row for row in tree["production"] if "(O)MysticSyrup" in row["itemIds"]
    ]
    if len(production) != 1 or production[0]["intervalDays"] is None:
        raise ValueError("Current native Mystic Syrup production requires review")
    rule = production[0]
    required = sorted(
        (set(tree["requires"]) | set(rule["requires"]) | {tree["contentPack"]}) - {"V"}
    )
    return extra_channel(
        rule["id"],
        "planting",
        "神秘树 · 树液采集",
        [f"给成熟的神秘树装上普通树液采集器，每 {rule['intervalDays']} 天可收取。"],
        required,
        dict(kind="plant", id=tree["id"], requires=required),
    )


def orchard_wine(sources):
    orchard = sources["assets"]["Data/Locations"].get("EastScarp_Orchard")
    if not orchard:
        return None
    match = [
        row
        for row in orchard.get("ArtifactSpots") or ()
        if row.get("ItemId") == "(O)Lemurkat.EastScarp_Cherry_Orchard_Wine"
    ]
    if (
        len(match) != 1
        or match[0].get("Condition") != "LOCATION_SEASON Here winter fall"
    ):
        raise ValueError("Current native orchard wine route requires review")
    label = sources["localizer"].resolve(orchard["DisplayName"])
    return extra_channel(
        native_key("artifact-spot", "EastScarp_Orchard", match[0]["Id"]),
        "reward",
        label or "东斯卡普果园",
        ["秋季和冬季，锄挖果园里的远古斑点时有机会获得。"],
        ["ES"],
    )


def return_potion(sources, items):
    identifier = "(O)DN.SnS_ReturnPotion"
    assets = sources["sourceRoot"] / "assets"
    authored = read_source_json(assets / "manifest.json")["files"]
    folder = "mods/Sword & Sorcery/[CP] Sword & Sorcery/Data/"

    def entries(filename, native_target):
        path = folder + filename
        if path not in authored:
            raise ValueError("Missing declared Sword & Sorcery data: " + path)
        return {
            key: row
            for change in read_source_json(assets / path)["Changes"]
            if change.get("Target") == native_target
            for key, row in change["Entries"].items()
        }

    recipes = entries("AlchemyRecipes.json", "DN.SnS/AlchemyRecipes")
    recipe = recipes["ReturnPotion"]
    research = entries("WitchcraftResearch.json", "KCC.SnS/WitchcraftResearch")
    candidates = [
        (key, row)
        for key, row in research.items()
        if row["Type"] == "AlchemyRecipe"
        and "(O)" + expand(row.get("Value"), "DN.SnS") == identifier
    ]
    if len(candidates) != 1 or expand(recipe["OutputItem"], "DN.SnS") != identifier:
        raise ValueError(
            "Native Return Potion recipe/research relationship requires review"
        )
    key, unlock = candidates[0]

    def materials(values):
        return "、".join(
            f"{items[expand(native, 'DN.SnS')]['name']} × {count}"
            for native, count in values.items()
        )

    return extra_channel(
        native_key(
            "alchemy-recipe",
            "DN.SnS/AlchemyRecipes",
            "ReturnPotion",
            expand(key, "DN.SnS"),
        ),
        "crafting",
        "炼金制作",
        [
            "先研究回归药水，消耗" + materials(unlock["ResearchCosts"]) + "。",
            "每次投入 "
            + materials(recipe["Ingredients"])
            + f"，产出 {recipe['OutPutQuantity']} 瓶。",
        ],
        ["SNS"],
    )


def project(
    data,
    *,
    provenance,
    content_packs,
    icons,
    english_names,
    links,
    sources,
    baseline,
    device_links=None,
    plants=(),
):
    """Return a mobile profile from a validated same-batch cooking snapshot."""
    profile = data["profile"]
    source = data["source"]
    if (
        baseline["profile"] != "vanilla"
        or profile != sources["profile"]
        or source["id"] != provenance["sourceId"]
        or source["gameVersion"].replace(" build ", ".") != provenance["gameVersion"]
    ):
        raise ValueError("Current cooking snapshot and matching mobile source required")
    model = Projection(data, baseline, sources, device_links or {}, content_packs)
    recipes = defaultdict(list)
    for row in data["recipes"]:
        recipes[row["outputItemId"]].append(model.recipe(row))
    acquisition = defaultdict(list)
    for row in data["acquisition"]:
        if row["itemId"] not in model.items:
            continue
        if row["kind"] == "crafting":
            recipes[row["itemId"]].append(model.crafting_recipe(row))
        elif row["kind"] != "recipe-shop":
            acquisition[row["itemId"]].append(model.acquisition(row))
    for identity, get_channel in (
        ("(O)MysticSyrup", lambda: tree_syrup(plants)),
        ("(O)Lemurkat.EastScarp_Cherry_Orchard_Wine", lambda: orchard_wine(sources)),
        ("(O)DN.SnS_ReturnPotion", lambda: return_potion(sources, model.ingredients)),
    ):
        if identity in model.items and (channel := get_channel()):
            acquisition[identity].append(channel)
    ingredient_sources = {
        identity: [model.ingredient_source(row) for row in rows]
        for identity, rows in data["ingredientSources"].items()
    }
    for identity in model.items:
        if not recipes[identity] and not acquisition[identity]:
            acquisition[identity] = ingredient_sources.get(identity, [])

    def shared_info(row):
        identity = row["id"]
        return dict(
            id=identity,
            name=row["name"],
            en=english_names.get(identity),
            description=row["description"],
            contentPack=row["contentPack"],
            icon=icons.get(identity),
        )

    def ingredient_link(identity):
        if identity in links:
            return links[identity]
        if identity in model.items:
            return dict(
                id=identity,
                kind="cooking",
                requires=model.scope([model.items[identity]["contentPack"]]),
            )
        return None

    return dict(
        profile=profile,
        provenance=provenance,
        contentPacks=content_packs,
        kinds=data["kinds"],
        attributes=[fields(row, ("id", "label", "unit")) for row in data["attributes"]],
        items=[
            dict(
                **shared_info(row),
                kindId=row["kindId"],
                priceSource=row["priceSource"],
                variants=[
                    native_variant(
                        v,
                        susan=model.susan,
                        active_consumption=model.active_consumption,
                        objects=model.objects,
                    )
                    for v in row["variants"]
                ],
                recipes=recipes[row["id"]],
                acquisition=acquisition[row["id"]],
            )
            for row in data["items"]
        ],
        ingredients=[
            dict(
                **shared_info(model.ingredients[identity]),
                sources=rows,
                link=ingredient_link(identity),
            )
            for identity, rows in ingredient_sources.items()
        ],
    )
