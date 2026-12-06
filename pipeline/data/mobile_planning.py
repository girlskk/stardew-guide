"""将现役作物、动物、料理和战斗资料投影为手机规划输入。"""


def planting(facts, result, mobile, woody):
    from pipeline.domain.crops.prices import sell
    from pipeline.domain.shared.object_prices import MODES
    from pipeline.domain.shared.recipe_identity import route_identity

    provenance = {key: result["provenance"][key] for key in ("sourceId", "gameVersion")}
    if any(
        provenance != source["provenance"] or result["profile"] != source["profile"]
        for source in (mobile, woody)
    ):
        raise ValueError(
            "The mobile and scenario crop inputs must have the same source, version and profile"
        )
    methods = facts["methods"]
    native_wood = {
        (w["kind"], seed.removeprefix("(O)")): w
        for w in woody["plants"]
        if w["kind"] in ("fruit-tree", "bush")
        for seed in (w["nativeId"], *w["seedItemIds"])
    }
    woody_production = {}
    planting = {}
    for plant in facts["visiblePlants"]:
        key = plant["seed"]
        source = facts["acquisitions"][key]
        if plant["kindId"] in ("fruit-tree", "bush"):
            native = native_wood[plant["kindId"], plant["nativeSeedId"]]
            woody_production[key] = [
                {
                    **{
                        field: rule[field]
                        for field in (
                            "seasons",
                            "dates",
                            "intervalDays",
                            "chance",
                            "minCount",
                            "maxCount",
                            "requires",
                        )
                    },
                    "itemIds": [
                        item_id.removeprefix("(O)") for item_id in rule["itemIds"]
                    ],
                }
                for rule in native["production"]
            ]
        planting[key] = {
            "id": key,
            "seedId": plant["nativeSeedId"],
            "ruleId": plant["harvestRuleId"],
            "itemId": plant["item"],
            "name": plant["name"],
            "kind": plant["kindId"],
            "pack": plant["pack"],
            "seasons": plant["seasons"],
            "types": plant["produceTypeIds"],
            "seedName": facts["seedItems"][key]["name"],
            "amount": plant["yield"],
            "growth": plant["growth"],
            "regrow": plant["regrow"],
            "cost": plant["seedCost"],
            "acquisition": source["summary"],
            "outdoor": source["outdoorSeasonal"],
            "locations": source["yearRoundLocations"],
            "care": source["cultivation"],
            "referenceCost": plant["cost"],
        }
    transition = {
        season: [row["seed"] for row in rows]
        for season, rows in facts["transition"].items()
    }
    # 附近没有花朵时，原生蜂蜜按无口味的物品定价。
    wild_honey = {
        mode: sell(result, "340", result["objects"]["340"]["price"], mode)
        for mode in MODES
    }
    aging = {}
    for key, record in facts["aging"].items():
        routes = result["routes"][record["itemId"]]
        route = next(
            r
            for r in routes
            if route_identity(record["itemId"], r, seed=record["plantingId"]) == key
        )
        count = route["outputCount"]
        if not isinstance(count, (float, int)) or count <= 0:
            raise ValueError(f"Invalid cask input quantity: {key}")
        aging[key] = {**record, "caskCount": count}
    return {
        "profile": result["profile"],
        "provenance": provenance,
        "plants": planting,
        "methods": methods,
        "machinePacks": facts["content"]["machines"],
        "fertilizers": mobile["fertilizers"],
        "woodyProduction": woody_production,
        "transition": transition,
        "honey": facts["honey"],
        "wildHoneySaleByMode": wild_honey,
        "aging": aging,
    }


def planting_alternatives(crops):
    return [
        {
            "withoutPack": alternative["withoutPack"],
            "seedId": planting["seed"]["id"],
            "ruleId": planting["ruleId"],
        }
        for alternative in crops["cropAlternatives"]
        for planting in alternative["crop"]["plantings"]
    ]


def fields(value, names):
    return {key: value[key] for key in names if key in value}


def livestock(data):
    animal_fields = (
        "id",
        "contentPack",
        "name",
        "House",
        "buy",
        "DaysToMature",
        "DaysToProduce",
        "FriendshipForFasterProduce",
        "ProfessionForFasterProduce",
        "ProduceItemIds",
        "DeluxeProduceItemIds",
        "DeluxeProduceMinimumFriendship",
        "DeluxeProduceCareDivisor",
        "DeluxeProduceLuckMultiplier",
        "GrassEatAmount",
        "CanEatGoldenCrackers",
        "ProfessionForQualityBoost",
    )
    return {
        **fields(
            data,
            (
                "profile",
                "provenance",
                "objects",
                "products",
                "machines",
                "machinePacks",
                "routes",
            ),
        ),
        "pigPlanning": data["pigPlanning"],
        "animals": [fields(animal, animal_fields) for animal in data["animals"]],
    }


def consumption(variant):
    attrs = ("id", "name", "label", "contentPacks", "qualityId", "energy", "health")
    return {
        **fields(variant, attrs),
        "buffs": [
            fields(buff, ("id", "kind", "attributes", "regen", "duration", "label"))
            for buff in variant["buffs"]
        ],
        "actions": [
            fields(action, ("kind", "buffId", "resource", "label"))
            for action in variant["actions"]
        ],
    }


def meals(data):
    event = data["itemEventRules"].get("susan", {})
    active = {
        row["variantId"]: row["active"]
        for item in event.get("consumption", [])
        for row in item["variants"]
    }

    def variants(item):
        for row in item["variants"]:
            extra = active.get(row["id"])
            if row["buffs"] or (extra and extra.get("buffs")):
                value = consumption(row)
                if extra:
                    value["susan"] = consumption({**row, **extra})
                yield value

    items = []
    for item in data["items"]:
        rows = list(variants(item))
        if rows:
            items.append(
                {
                    **fields(item, ("id", "name", "kindId", "contentPack")),
                    "variants": rows,
                }
            )
    return {
        **fields(
            data, ("profile", "source", "labels", "kinds", "sources", "attributes")
        ),
        "items": items,
    }


def comparison(data):
    keys = (
        "id",
        "itemId",
        "categoryId",
        "slot",
        "statsUnits",
        "effectStatusText",
        "usageSummary",
        "mechanismText",
        "conditionText",
        "specialAction",
        "variantRules",
        "effectSummary",
        "weaponType",
        "requires",
    )
    ammo_ids = {
        ammo["itemId"] for row in data["equipment"] for ammo in row.get("ammoRules", [])
    }
    ammo = {
        row["id"]: fields(row, ("name", "pack", "requires"))
        for row in data["items"]
        if row["id"] in ammo_ids
    }
    if ammo_ids != set(ammo):
        raise ValueError(
            "Equipment comparison requires the named records of all ammunition"
        )

    def effect_facts(effect):
        out = fields(
            effect,
            (
                "id",
                "stat",
                "value",
                "unit",
                "conditions",
                "conditionText",
                "text",
                "overview",
            ),
        )
        if "requires" in effect:
            out["requires"] = effect["requires"]
        elif effect.get("projectile", {}).get("Id"):
            # Data/Weapons 将该抛射物定义内嵌在武器记录中。
            # 武器可见时即可读取，无额外装备效果依赖。
            out["requires"] = []
        else:
            raise ValueError(
                f"Equipment effect has no declared dependency scope: {effect['id']}"
            )
        return out

    return {
        "profile": data["profile"],
        "ammo": ammo,
        "items": [
            {
                **fields(row, keys),
                "ammoRules": [
                    fields(a, ("itemId", "baseDamage"))
                    for a in row.get("ammoRules", [])
                ],
                "effects": [effect_facts(effect) for effect in row["effects"]],
            }
            for row in data["equipment"]
        ],
    }
