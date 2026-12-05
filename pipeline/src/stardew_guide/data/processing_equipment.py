"""Equipment facts from native production assets and explicit route identities.

Layer: data adaptation. ``prepare`` accepts complete facts, not a save or DOM.
``build`` reads only the current declared source boundary. Recipe amounts are
items per craft, prices are gold, construction waits are game days. Missing
learning evidence is explicit; an empty/native null unlock is never a default.
"""

from __future__ import annotations

import copy
import math
import re

SKILLS = {
    "Farming": "耕种",
    "Foraging": "采集",
    "Fishing": "钓鱼",
    "Mining": "采矿",
    "Combat": "战斗",
}
DOMAIN_ORDER = ("crops", "animals", "fish", "resources")
PRODUCTION_DOMAINS = {
    "10": "crops",
    "25": "crops",
    "MushroomLog": "crops",
    "101": "animals",
    "254": "animals",
    "156": "animals",
    "158": "animals",
    "154": "fish",
    "DeluxeWormBin": "fish",
}
ORPHAN_MACHINE_IDS = {
    "modded": frozenset({"FlashShifter.StardewValleyExpandedCP_Butter_Churner"}),
    "vanilla": frozenset(),
}


def catalogue_domains(*, profile, machines, big_craftables, route_domains):
    """Cover real native production entities without inventing sale routes."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Equipment requires a current environment")
    if not all(
        isinstance(value, dict) for value in (machines, big_craftables, route_domains)
    ):
        raise ValueError("Equipment requires complete native catalogue facts")
    result = {}
    for mid, domains in route_domains.items():
        if (
            not isinstance(mid, str)
            or not mid
            or not isinstance(domains, (list, tuple))
            or not domains
            or len(domains) != len(set(domains))
            or any(domain not in DOMAIN_ORDER for domain in domains)
        ):
            raise ValueError("Invalid equipment route membership: " + str(mid))
        result[mid] = list(domains)
    seen = set()
    for native in machines:
        if not isinstance(native, str) or not native:
            raise ValueError("Equipment requires native machine identities")
        mid = native.removeprefix("(BC)")
        if not mid or mid.startswith("(") or mid in seen:
            raise ValueError(
                "Invalid or duplicate native equipment identity: " + native
            )
        seen.add(mid)
        if mid not in big_craftables:
            if mid in ORPHAN_MACHINE_IDS[profile]:
                continue
            raise ValueError(
                "Native production machine has no effective entity: " + mid
            )
        result.setdefault(mid, [PRODUCTION_DOMAINS.get(mid, "resources")])
    return {
        mid: [domain for domain in DOMAIN_ORDER if domain in result[mid]]
        for mid in sorted(result)
    }


def _native(value, qualifier="O"):
    value = str(value)
    return (
        value
        if re.fullmatch(r"\([A-Za-z]+\).+", value)
        else "(" + qualifier + ")" + value
    )


def prepare(
    *,
    profile,
    device_domains,
    objects,
    big_craftables,
    buildings,
    crafting_recipes,
    shops,
    strings,
    acquisition,
    content_owners,
    machines,
    asset_references,
    operation_notes=(),
    recipe_variants=(),
):
    """Return the catalogue of native operating and conditional recipe facts."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Equipment requires a current environment")
    if not isinstance(device_domains, dict) or any(
        not isinstance(mid, str) or not mid for mid in device_domains
    ):
        raise ValueError("Equipment requires explicit native IDs")

    if not isinstance(asset_references, dict):
        raise ValueError("Equipment requires explicit native asset references")

    def ref(asset, key):
        reference = asset_references.get(asset)
        if not isinstance(reference, str) or not reference:
            raise ValueError("Missing equipment native asset reference: " + asset)
        return reference + ("#" + key if key else "")

    def text(value):
        if value is None:
            return ""

        def localized(match):
            asset, key = match[1].replace("\\", "/"), match[2]
            if key not in strings.get(asset, {}):
                raise ValueError("Missing equipment text: " + asset + ":" + key)
            return strings[asset][key]

        result = re.sub(r"\[LocalizedText ([^:\]]+):([^\]]+)\]", localized, str(value))
        if "[LocalizedText " in result or "{{i18n:" in result:
            raise ValueError("Unresolved equipment text: " + result)
        return result

    def material(item, amount):
        native = _native(item)
        match = re.fullmatch(r"\((O|BC)\)(.+)", native)
        if not match or type(amount) is not int or amount <= 0:
            raise ValueError("Invalid native equipment material")
        pool = big_craftables if match[1] == "BC" else objects
        if match[2] not in pool:
            raise ValueError("Missing native equipment material: " + native)
        row = pool[match[2]]
        if native not in content_owners:
            raise ValueError("Missing equipment material content owner: " + native)
        return dict(
            itemId=native,
            count=amount,
            label=text(row.get("DisplayName") or row.get("Name")),
            contentPack=content_owners[native],
        )

    def materials(value):
        pairs = value.split()
        if len(pairs) % 2:
            raise ValueError("Incomplete equipment materials")
        return [
            material(item, int(amount)) for item, amount in zip(pairs[::2], pairs[1::2])
        ]

    def operation(mid, building):
        facts, refs, fuels = [], [], []

        def fact(identity, label, value):
            if not isinstance(value, str) or not value.strip():
                raise ValueError("Nonempty equipment operation fact required")
            facts.append(dict(id=identity, label=label, value=value))

        if building is not None:
            refs.append(ref("Data/Buildings", mid))
            fact(
                "activation",
                "操作方式",
                "将原料放入左侧投料箱，次日从右侧成品箱收取；可整批投料。",
            )
            recipes = []
            for rule in building.get("ItemConversions") or []:
                tags = rule["RequiredTags"]
                candidates = [
                    iid
                    for iid, obj in objects.items()
                    if all(
                        tag in (obj.get("ContextTags") or [])
                        or tag == "id_o_" + iid.lower()
                        for tag in tags
                    )
                ]
                outputs = rule.get("ProducedItems") or []
                if (
                    len(candidates) != 1
                    or not outputs
                    or any(output.get("Condition") for output in outputs)
                ):
                    raise ValueError(
                        "Building operating conversion needs explicit current operands: "
                        + rule["Id"]
                    )
                produced = []
                for output in outputs:
                    target = output["ItemId"].removeprefix("(O)")
                    count = max(1, output.get("MinStack", 1))
                    maximum = output.get("MaxStack", -1)
                    if maximum not in (-1, count) or target not in objects:
                        raise ValueError(
                            "Building operating output quantity needs revalidation"
                        )
                    produced.append(
                        text(
                            objects[target].get("DisplayName")
                            or objects[target]["Name"]
                        )
                        + " × "
                        + str(count)
                    )
                recipes.append(
                    text(
                        objects[candidates[0]].get("DisplayName")
                        or objects[candidates[0]]["Name"]
                    )
                    + " × "
                    + str(rule["RequiredCount"])
                    + " → "
                    + " ＋ ".join(produced)
                )
                refs.append(
                    ref("Data/Buildings", mid + "/ItemConversions/" + rule["Id"])
                )
            if recipes:
                fact("conversions", "基础转换", "；".join(recipes))
            limits = {
                rule.get("MaxDailyConversions", -1)
                for rule in building.get("ItemConversions") or []
            }
            if limits == {-1}:
                fact(
                    "batch-limit",
                    "处理数量",
                    "转换规则不设每日份数上限；投料和取货受箱子容量限制。",
                )
        else:
            native = "(BC)" + mid
            if native not in machines:
                raise ValueError(
                    "Supported equipment needs its native operating definition: " + mid
                )
            raw = machines[native]
            refs.append(ref("Data/Machines", native))
            rules = raw.get("OutputRules") or []
            triggers = [
                trigger for rule in rules for trigger in rule.get("Triggers") or []
            ]

            def trigger_ids(trigger):
                value = trigger.get("Trigger")
                if type(value) is int:
                    return {
                        name
                        for bit, name in (
                            (1, "ItemPlacedInMachine"),
                            (2, "OutputCollected"),
                            (4, "MachinePutDown"),
                            (8, "DayUpdate"),
                        )
                        if value & bit
                    }
                if isinstance(value, str):
                    return {part.strip() for part in value.split(",")}
                raise ValueError("Unsupported native equipment trigger")

            kinds = (
                set().union(*(trigger_ids(trigger) for trigger in triggers))
                if triggers
                else set()
            )
            manual = [
                trigger
                for trigger in triggers
                if "ItemPlacedInMachine" in trigger_ids(trigger)
            ]
            if manual:
                fact("activation", "操作方式", "投入符合要求的原料，等待完成后收取。")
                counts = sorted({trigger["RequiredCount"] for trigger in manual})
                fact(
                    "input-quantity",
                    "单次原料用量",
                    "／".join(map(str, counts))
                    + " 份"
                    + ("，依投入物与配方而定。" if len(counts) > 1 else "。"),
                )
                ids = list(
                    dict.fromkeys(
                        trigger["RequiredItemId"]
                        for trigger in manual
                        if trigger.get("RequiredItemId")
                    )
                )
                labels = [material(iid, 1)["label"] for iid in ids]
                tag_names = {
                    "category_fruits": "水果",
                    "category_vegetable": "蔬菜",
                    "category_greens": "采集蔬菜",
                    "category_fish": "鱼类",
                    "category_egg": "蛋类",
                    "category_milk": "奶类",
                    "category_meat": "肉类",
                    "category_gem": "宝石",
                    "category_minerals": "矿物",
                    "category_flowers": "花卉",
                    "egg_item": "蛋类",
                    "large_egg_item": "大蛋",
                    "milk_item": "奶类",
                    "plant_milk_item": "植物奶",
                    "nut_item": "坚果",
                    "edible_mushroom": "可食用蘑菇",
                    "herb_item": "香草",
                    "spice_item": "香料",
                    "bone_item": "骨类材料",
                    "slime_egg_item": "史莱姆蛋",
                    "cheese_item": "奶酪",
                    "grain_item": "谷物",
                    "berry_item": "浆果",
                    "chili_item": "辣椒",
                    "flower_item": "花卉",
                }
                groups = list(
                    dict.fromkeys(
                        tag_names[tag]
                        for trigger in manual
                        for tag in trigger.get("RequiredTags") or []
                        if tag in tag_names
                    )
                )
                if labels or groups:
                    value = "、".join([*groups, *labels[:6]])
                    if len(labels) > 6:
                        value += "等指定原料"
                    fact("inputs", "原料范围", value + "；以对应配方的具体要求为准。")
            elif kinds:
                fact(
                    "activation",
                    "工作方式",
                    "每日自动检查并生产，产出后收取。"
                    if kinds == {"DayUpdate"}
                    else "放置后自动生产，收取后继续下一批；仍须满足设备的生产条件。",
                )
            modifiers = raw.get("ReadyTimeModifiers") or []
            modifier_devices = {"101", "254", "156", "21", "Cornucopia_DryingRack"}
            if modifiers or mid in modifier_devices:
                mode = raw.get("ReadyTimeModifierMode")
                if (
                    not modifiers
                    or mid not in modifier_devices
                    or not (type(mode) is int and mode == 0 or mode == "Stack")
                ):
                    raise ValueError(
                        "Native equipment time modifier needs revalidation: " + mid
                    )
                if any(
                    set(modifier)
                    != {"Id", "Condition", "Modification", "Amount", "RandomAmount"}
                    or modifier["RandomAmount"] is not None
                    or type(modifier["Amount"]) not in (int, float)
                    or not math.isfinite(modifier["Amount"])
                    or modifier["Amount"] <= 0
                    for modifier in modifiers
                ):
                    raise ValueError(
                        "Native equipment time modifier fields need revalidation: "
                        + mid
                    )
                if mid in {"101", "254", "156"}:
                    if len(modifiers) != 1:
                        raise ValueError(
                            "Native incubator time modifier count needs revalidation: "
                            + mid
                        )
                    modifier = modifiers[0]
                    if (
                        modifier["Id"] != "Coopmaster"
                        or modifier["Condition"] != "PLAYER_HAS_PROFESSION Target 2"
                        or modifier["Modification"] not in (2, "Multiply")
                        or modifier["Amount"] != 0.5
                    ):
                        raise ValueError(
                            "Native incubator time modifier needs revalidation: " + mid
                        )
                    fact(
                        "time-mechanism",
                        "时间机制",
                        "“鸡舍大师”职业生效时，孵化耗时 × "
                        + str(modifier["Amount"])
                        + "。",
                    )
                elif mid == "Cornucopia_DryingRack":
                    if len(modifiers) != 1:
                        raise ValueError(
                            "Native drying-rack time modifier count needs revalidation"
                        )
                    modifier = modifiers[0]
                    if (
                        modifier["Id"] != "Indoors"
                        or modifier["Condition"] != "LOCATION_IS_INDOORS Here"
                        or modifier["Modification"] not in (2, "Multiply")
                        or modifier["Amount"] != 2
                    ):
                        raise ValueError(
                            "Native drying-rack time modifier needs revalidation"
                        )
                    fact(
                        "time-mechanism",
                        "时间机制",
                        "放在室内时，加工耗时 × " + str(modifier["Amount"]) + "。",
                    )
                else:
                    targets = {
                        "Quartz": "80",
                        "Emerald": "60",
                        "Topaz": "68",
                        "Jade": "70",
                        "Ruby": "64",
                        "Aquamarine": "62",
                        "Amethyst": "66",
                        "Diamond": "72",
                        "FireQuartz": "82",
                        "FrozenTear": "84",
                        "EarthCrystal": "86",
                    }
                    if (
                        len(modifiers) != len(targets)
                        or {modifier["Id"] for modifier in modifiers} != set(targets)
                        or any(
                            modifier["Condition"]
                            != "ITEM_ID Target (O)" + targets[modifier["Id"]]
                            or modifier["Modification"] not in (4, "Set")
                            for modifier in modifiers
                        )
                    ):
                        raise ValueError(
                            "Native crystalarium input-specific time modifier needs revalidation"
                        )
                    fact("time-mechanism", "时间机制", "复制耗时由投入的矿物种类决定。")
                refs.extend(
                    ref("Data/Machines", native + "/ReadyTimeModifiers/" + str(index))
                    for index in range(len(modifiers))
                )
            if raw.get("OnlyCompleteOvernight"):
                fact("overnight", "完成条件", "计时结束后仍需等到隔夜更新，才能完成。")
            pauses = raw.get("PreventTimePass") or []
            pause_names = {
                1: "室内",
                5: "冬季",
                7: "雨天",
                "Inside": "室内",
                "Winter": "冬季",
                "Rain": "雨天",
            }
            if pauses:
                if any(value not in pause_names for value in pauses):
                    raise ValueError(
                        "Native equipment pause condition needs revalidation"
                    )
                fact(
                    "pause",
                    "暂停条件",
                    "、".join(pause_names[value] for value in pauses)
                    + "不累计加工进度。",
                )
            fuels = [
                material(entry["ItemId"], entry["RequiredCount"])
                for entry in raw.get("AdditionalConsumedItems") or []
            ]
        for note in operation_notes:
            if note["machineId"] != mid:
                continue
            fact(note["id"], note["label"], note["value"])
            refs.extend(note["sourceRefs"])
        return dict(
            facts=facts, consumables=fuels, sourceRefs=list(dict.fromkeys(refs))
        )

    recipes = {}
    for recipe_id, value in crafting_recipes.items():
        fields = value.split("/")
        if len(fields) < 5 or fields[3].lower() != "true":
            continue
        output = fields[2].split()
        if len(output) not in (1, 2):
            raise ValueError("Unsupported equipment recipe output: " + recipe_id)
        machine = output[0].removeprefix("(BC)")
        if machine not in device_domains:
            continue
        amount = int(output[1]) if len(output) == 2 else 1
        if amount <= 0:
            raise ValueError("Invalid equipment output amount: " + recipe_id)
        native_unlock = fields[4]
        skill = re.fullmatch(
            r"(?:s )?(Farming|Foraging|Fishing|Mining|Combat) (\d+)", native_unlock
        )
        unlock = dict(
            kind="skill" if skill else "unknown",
            native=native_unlock,
            label=(SKILLS[skill[1]] + skill[2] + "级配方")
            if skill
            else "学习方式待补充",
            sourceRefs=[ref("Data/CraftingRecipes", recipe_id)],
        )
        if skill:
            unlock.update(skillId=skill[1], level=int(skill[2]))
        row = dict(
            id=recipe_id,
            label="晾晒架改造配方"
            if recipe_id == "Cornucopia_Dehydrator"
            else "标准配方",
            snapshot=True,
            output=dict(itemId="(BC)" + machine, count=amount),
            materials=materials(fields[0]),
            unlock=unlock,
            sourceRefs=[ref("Data/CraftingRecipes", recipe_id)],
        )
        row["contentPacks"] = sorted(
            (
                {content_owners["(BC)" + machine]}
                | {item["contentPack"] for item in row["materials"]}
            )
            - {"V"}
        )
        recipes.setdefault(machine, []).append(row)

    variants, variant_conditions = {}, set()
    for source in recipe_variants:
        condition = source["condition"]
        if (
            not isinstance(condition, dict)
            or set(condition)
            != {"eventId", "contentPack", "susanCrafting", "balancedCrafting"}
            or condition["eventId"] not in (None, "1000083")
            or condition["contentPack"] != "SVE"
            or type(condition["susanCrafting"]) is not bool
            or type(condition["balancedCrafting"]) is not bool
            or condition["eventId"] is None
            and condition["susanCrafting"]
        ):
            raise ValueError("Current explicit equipment recipe condition required")
        recipe_id = source["recipeId"]
        identity = (
            recipe_id,
            condition["susanCrafting"],
            condition["balancedCrafting"],
        )
        if identity in variant_conditions:
            raise ValueError("Duplicate native equipment recipe condition")
        variant_conditions.add(identity)
        targets = [
            mid
            for mid, values in recipes.items()
            if any(row["id"] == recipe_id for row in values)
        ]
        if len(targets) != 1:
            if targets:
                raise ValueError("Ambiguous native equipment variant")
            continue
        variants.setdefault(targets[0], []).append(
            dict(
                id=source["id"],
                recipeId=recipe_id,
                snapshot=False,
                condition=copy.deepcopy(condition),
                conditionLabel=source["conditionLabel"],
                materials=materials(source["materials"]),
                contentPacks=["SVE"],
                sourceRefs=list(source["sourceRefs"]),
            )
        )
    for mid, values in variants.items():
        for recipe_id in {row["recipeId"] for row in values}:
            branches = [row for row in values if row["recipeId"] == recipe_id]
            event_ids = {row["condition"]["eventId"] for row in branches}
            if len(event_ids) != 1:
                raise ValueError("One explicit equipment event applicability required")
            states = {
                (
                    row["condition"]["susanCrafting"],
                    row["condition"]["balancedCrafting"],
                )
                for row in branches
            }
            expected = (
                {
                    (susan, balanced)
                    for susan in (False, True)
                    for balanced in (False, True)
                }
                if "1000083" in event_ids
                else {(False, False), (False, True)}
            )
            if states != expected:
                raise ValueError("Complete native equipment recipe branches required")
            base = next(
                row
                for row in branches
                if not row["condition"]["susanCrafting"]
                and not row["condition"]["balancedCrafting"]
            )
            recipe = next(row for row in recipes[mid] if row["id"] == recipe_id)
            if base["materials"] != recipe["materials"]:
                raise ValueError(
                    "Equipment base preview must retain the native base recipe"
                )

    devices = []
    for mid in sorted(device_domains):
        domains = list(device_domains[mid])
        if (
            not domains
            or len(domains) != len(set(domains))
            or any(domain not in DOMAIN_ORDER for domain in domains)
        ):
            raise ValueError("Invalid equipment domain membership: " + mid)
        domains = [domain for domain in DOMAIN_ORDER if domain in domains]
        building = buildings.get(mid) if mid == "Mill" else None
        if building is None and mid not in big_craftables:
            raise ValueError(
                "Supported equipment has no effective native entity: " + mid
            )
        entity = building if building is not None else big_craftables[mid]
        # The supported building's established handbook display name is a
        # presentation mapping keyed by its native ID, not a fabricated game
        # translation asset (Strings/Buildings was not captured).
        name = (
            "磨坊"
            if building is not None
            else text(entity.get("DisplayName") or entity.get("Name"))
        )
        description = (
            "建筑设备；按原生建筑规则隔夜批量加工。"
            if building is not None
            else text(entity.get("Description"))
        )
        entry = acquisition.get(mid)
        if entry is None:
            raise ValueError("Missing equipment acquisition facts: " + mid)
        if entry.get("coverage") not in (
            "known",
            "partial",
            "unknown",
        ) or not isinstance(entry.get("channels"), list):
            raise ValueError("Current typed equipment acquisition required: " + mid)
        construction = None
        if building is not None:
            construction = dict(
                buildingId=mid,
                priceG=building["BuildCost"],
                days=building["BuildDays"],
                materials=[
                    material(row["ItemId"], row["Amount"])
                    for row in building["BuildMaterials"]
                ],
                builderId=building["Builder"],
                builderLabel="罗宾"
                if building["Builder"] == "Robin"
                else building["Builder"],
                condition=building.get("BuildCondition"),
                conditionLabel="建造条件待补充。"
                if building.get("BuildCondition")
                else "",
                sourceRefs=[ref("Data/Buildings", mid)],
            )
        offers = []
        for shop_id, shop in shops.items():
            for offer in shop.get("Items") or []:
                native_offer = offer.get("ItemId")
                if native_offer != "(BC)" + mid and not (
                    native_offer == mid and mid not in objects
                ):
                    continue
                if not isinstance(offer.get("Id"), str) or not offer["Id"]:
                    raise ValueError("Equipment offer needs its native identity")
                trade_item = offer.get("TradeItemId")
                if trade_item:
                    trade_material = material(trade_item, offer["TradeItemAmount"])
                    cost = dict(
                        currencyId=shop["Currency"],
                        amount=trade_material["count"],
                        itemId=trade_material["itemId"],
                        itemLabel=trade_material["label"],
                    )
                else:
                    cost = dict(
                        currencyId=shop["Currency"],
                        amount=offer.get("_equipmentPrice"),
                        itemId=None,
                        itemLabel=None,
                    )
                offers.append(
                    dict(
                        id=offer["Id"],
                        shopId=shop_id,
                        itemId="(BC)" + mid,
                        recipe=bool(offer.get("IsRecipe")),
                        shopLabel={
                            "FishShop": "威利的鱼店",
                            "SeedShop": "皮埃尔杂货店",
                            "Carpenter": "罗宾的木匠商店",
                            "QiGemShop": "齐先生的核桃房商店",
                            "Casino": "赌场",
                            "LostItems": "遗失物品商店",
                            "DesertFestival_Kent": "沙漠节肯特摊位",
                        }.get(shop_id, "商店（未提供名称）"),
                        # The adapter's verified public quote is computed by the
                        # same native shop-price helper as the existing lookup.
                        cost=cost,
                        nativePrice=offer.get("Price"),
                        stock=offer.get("AvailableStock"),
                        condition=offer.get("Condition"),
                        conditionLabel=(
                            "尚未学会此设备的制作配方时可购买。"
                            if offer.get("Condition")
                            == "!PLAYER_HAS_CRAFTING_RECIPE Current "
                            + ("Dehydrator" if mid == "Dehydrator" else "Fish Smoker")
                            else "第2年及以后可购买。"
                            if offer.get("Condition") == "YEAR 2"
                            else "第1年冬季可购买。"
                            if offer.get("Condition") == "!YEAR 2, SEASON winter"
                            else "出售条件待补充。"
                            if offer.get("Condition")
                            else "未声明额外出售条件。"
                        ),
                        sourceRefs=[
                            ref("Data/Shops", shop_id + "/" + offer["Id"]),
                            *offer.get("_equipmentPriceSources", []),
                        ],
                    )
                )
        device_recipes = recipes.get(mid, [])
        for recipe in device_recipes:
            if recipe["unlock"]["kind"] != "unknown":
                continue
            declared = entry.get("recipeUnlocks", {}).get(recipe["id"])
            if declared is not None:
                if (
                    set(declared) != {"kind", "label", "sourceRefs"}
                    or not declared["kind"]
                    or not declared["label"]
                    or not declared["sourceRefs"]
                ):
                    raise ValueError("Explicit native recipe learning facts required")
                recipe["unlock"].update(copy.deepcopy(declared))
                continue
            if (mid, recipe["id"]) in (
                ("Dehydrator", "Dehydrator"),
                ("FishSmoker", "Fish Smoker"),
            ):
                recipe_offers = [offer for offer in offers if offer["recipe"]]
                if len(recipe_offers) != 1:
                    raise ValueError("Missing unique native equipment recipe offer")
                offer = recipe_offers[0]
                recipe["unlock"].update(
                    kind="purchase",
                    shopId=offer["shopId"],
                    offerId=offer["id"],
                    label=("皮埃尔杂货店" if mid == "Dehydrator" else "威利的鱼店")
                    + "购买配方",
                    sourceRefs=recipe["unlock"]["sourceRefs"] + offer["sourceRefs"],
                )
            elif recipe["id"] == "Cornucopia_Dehydrator":
                recipe["unlock"].update(
                    kind="mail",
                    label="已学会标准烘干机配方后，次日皮埃尔来信教授晾晒架改造配方；需工匠设备内容",
                    sourceRefs=recipe["unlock"]["sourceRefs"] + entry["sources"],
                )
            elif mid == "264":
                recipe_offers = [offer for offer in offers if offer["recipe"]]
                if len(recipe_offers) != 1:
                    raise ValueError("Missing native heavy tapper recipe offer")
                offer = recipe_offers[0]
                recipe["unlock"].update(
                    kind="purchase",
                    shopId=offer["shopId"],
                    offerId=offer["id"],
                    label=offer["shopLabel"] + "兑换配方",
                    sourceRefs=recipe["unlock"]["sourceRefs"] + offer["sourceRefs"],
                )
            elif mid in {
                "Cornucopia_Alembic",
                "Cornucopia_YogurtJar",
                "Cornucopia_DeluxeSmoker",
                "Cornucopia_WaxBarrel",
                "DN.SnS_oldfashionedfermenter",
            }:
                recipe["unlock"].update(
                    kind="event"
                    if mid == "DN.SnS_oldfashionedfermenter"
                    else "special-order",
                    label=entry["summary"],
                    sourceRefs=recipe["unlock"]["sourceRefs"] + entry["sources"],
                )
        devices.append(
            dict(
                id=mid,
                kind="building" if building is not None else "machine",
                name=name,
                description=description,
                contentPack="V" if profile == "vanilla" else entry["contentPack"],
                domains=domains,
                craftingStatus="construction"
                if construction
                else "recipe"
                if device_recipes
                else "not-craftable",
                recipes=device_recipes,
                recipeVariants=variants.get(mid, []),
                construction=construction,
                offers=offers,
                operation=operation(mid, building),
                acquisition=dict(
                    coverage=entry["coverage"],
                    channels=copy.deepcopy(entry["channels"]),
                    summary=entry["summary"],
                    detail=(
                        "标准配方在皮埃尔杂货店购买。其他已启用内容提供的配方及其材料、学习条件分别列于上方；购买配方不等于已经拥有成品设备。"
                        if mid == "Dehydrator"
                        else entry["detail"]
                    ),
                    sourceRefs=list(entry["sources"]),
                ),
                sourceRefs=[
                    ref(
                        "Data/Buildings"
                        if building is not None
                        else "Data/BigCraftables",
                        mid,
                    )
                ],
            )
        )
    return {"profile": profile, "devices": devices}


def build(data, *, device_domains, include_acquisition_materials=True):
    """Read existing current sources for the supplied supported-route union."""
    from stardew_guide.data.content_packs_crops import item_pack, machine_pack
    from stardew_guide.data.device_acquisition import (
        _shop_recipe_price,
        wood_chipper_quote,
    )
    from stardew_guide.data.device_acquisition import (
        build as acquisitions,
    )
    from stardew_guide.data.guide_context import (
        DATA_ROOT,
        MODS_ROOT,
        PROFILE,
        asset,
        manifest,
        read_semantic_text,
        semantic_source_ref,
        vanilla_asset,
    )
    from stardew_guide.data.public_assets import asset_reference

    asset_references = {
        asset_id: asset_reference(DATA_ROOT, asset_id, content=PROFILE == "modded")
        for asset_id in (
            "Data/Buildings",
            "Data/Machines",
            "Data/CraftingRecipes",
            "Data/Shops",
            "Data/BigCraftables",
        )
    }
    acquisition = acquisitions(
        data,
        machine_ids=device_domains,
        include_materials=include_acquisition_materials,
    )
    acquisition = {
        mid: dict(row, contentPack=machine_pack(mid))
        for mid, row in acquisition.items()
    }
    shops = asset("Data/Shops")
    objects = asset("Data/Objects")
    big_craftables = asset("Data/BigCraftables")
    for shop in shops.values():
        for offer in shop.get("Items") or []:
            native_offer = offer.get("ItemId") or ""
            mid = native_offer.removeprefix("(BC)")
            if mid in device_domains and (
                native_offer.startswith("(BC)")
                or native_offer == mid
                and mid not in objects
            ):
                try:
                    if (
                        mid == "211"
                        and not offer.get("TradeItemId")
                        and offer.get("Price") == -1
                    ):
                        offer["_equipmentPrice"], offer["_equipmentPriceSources"] = (
                            wood_chipper_quote(offer, shop, big_craftables)
                        )
                    elif shop["Currency"] == 0:
                        offer["_equipmentPrice"] = _shop_recipe_price(shop, offer)
                    else:
                        from stardew_guide.domain.crops.shop_prices import offer_price

                        base = offer.get("Price")
                        offer["_equipmentPrice"] = (
                            offer_price(base, offer, shop)
                            if type(base) in (int, float)
                            and base >= 0
                            and not offer.get("TradeItemId")
                            else None
                        )
                except (KeyError, ValueError):
                    # No invented quote for trades, conditional price modifiers
                    # or query-based offers. Raw conditions and refs remain.
                    offer["_equipmentPrice"] = None
    variants = []
    native_recipes = asset("Data/CraftingRecipes")
    if PROFILE == "modded":
        from stardew_guide.data.source_json import read_source_json

        pack = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"

        def captured(relative):
            path = MODS_ROOT / pack / relative
            entry = manifest()["files"].get(path.relative_to(DATA_ROOT).as_posix())
            if entry is None or not path.is_file():
                raise ValueError(
                    "Equipment conditional recipe evidence changed: " + relative
                )
            return read_source_json(path)

        content = captured("content.json")
        includes = []
        for change in content["Changes"]:
            if change.get("Action") == "Include":
                for relative in change["FromFile"].split(","):
                    identity = relative.strip().casefold()
                    if identity in (
                        "code/other/craftables.json",
                        "code/npcs/susan.json",
                    ):
                        if change.get("When") or change.get("Priority"):
                            raise ValueError(
                                "Unsupported native crafting include condition"
                            )
                        includes.append(identity)
        if includes != ["code/other/craftables.json", "code/npcs/susan.json"]:
            raise ValueError("Current native equipment patch order required")
        balance_source = captured("code/Other/Craftables.json")
        balanced = balance_source["Changes"][0]
        if (
            balanced.get("Action") != "EditData"
            or balanced.get("Target") != "Data/CraftingRecipes"
            or balanced.get("When") != {"BalancedCrafting": True}
            or balanced.get("Priority")
        ):
            raise ValueError("Current native balanced crafting rule required")
        susan_source = captured("code/NPCs/Susan.json")
        susan_changes = [
            (index, change)
            for index, change in enumerate(susan_source["Changes"])
            if change.get("Target") == "Data/CraftingRecipes"
        ]
        if (
            [index for index, _ in susan_changes] != [18, 19]
            or susan_changes[0][1].get("When") != {"HasSeenEvent": "1000083"}
            or susan_changes[1][1].get("When")
            != {"HasSeenEvent": "1000083", "BalancedCrafting": True}
            or any(
                change.get("Priority") or change.get("Action") != "EditData"
                for _, change in susan_changes
            )
        ):
            raise ValueError("Current native Susan recipe precedence required")
        common, event_balanced = (change["Fields"] for _, change in susan_changes)
        if set(common) != {"Keg", "Cask", "Preserves Jar"} or set(
            event_balanced
        ) != set(common):
            raise ValueError("Current native Susan crafting identities required")
        vanilla_recipes = vanilla_asset("Data/CraftingRecipes")
        for recipe, field in balanced["Fields"].items():
            if recipe not in native_recipes:
                raise ValueError(
                    "Balanced crafting refers to an absent native recipe: " + recipe
                )
            fields = native_recipes[recipe].split("/")
            if (
                len(fields) < 4
                or fields[3].lower() != "true"
                or fields[2].split()[0].removeprefix("(BC)") not in device_domains
            ):
                continue
            if fields[0] != vanilla_recipes[recipe].split("/")[0]:
                raise ValueError(
                    "Current equipment base differs from the proved unmodified recipe: "
                    + recipe
                )
            if set(field) != {"0"}:
                raise ValueError("Balanced equipment field0 projection required")
            event_id = "1000083" if recipe in common else None
            for susan in (False, True) if event_id else (False,):
                for balance in (False, True):
                    selected = field["0"] if balance else fields[0]
                    refs = [
                        asset_references["Data/CraftingRecipes"] + "#" + recipe,
                        "mods/" + pack + "content.json#/Changes/78",
                        "mods/" + pack + "content.json#/Changes/79",
                    ]
                    if balance:
                        refs.append(
                            "mods/" + pack + "code/Other/Craftables.json#/Changes/0"
                        )
                    if susan:
                        if set(common[recipe]) != {"0"} or set(
                            event_balanced[recipe]
                        ) != {"0"}:
                            raise ValueError(
                                "Susan equipment field0 projection required"
                            )
                        selected = (event_balanced if balance else common)[recipe]["0"]
                        refs.append(
                            "mods/"
                            + pack
                            + "code/NPCs/Susan.json#/Changes/"
                            + ("19" if balance else "18")
                        )
                    variants.append(
                        dict(
                            id="SVE:crafting-preview:"
                            + recipe
                            + ":susan-"
                            + str(int(susan))
                            + ":balanced-"
                            + str(int(balance)),
                            recipeId=recipe,
                            materials=selected,
                            condition=dict(
                                contentPack="SVE",
                                eventId=event_id,
                                susanCrafting=susan,
                                balancedCrafting=balance,
                            ),
                            conditionLabel=(
                                "苏珊制作技巧："
                                + ("已解锁" if susan else "未解锁")
                                + "；"
                                if event_id
                                else ""
                            )
                            + "SVE平衡工艺品："
                            + ("开启" if balance else "关闭"),
                            sourceRefs=refs,
                        )
                    )
    big_craftables = asset("Data/BigCraftables")
    content_owners = {
        **{"(O)" + iid: item_pack(iid) for iid in objects},
        **{"(BC)" + mid: machine_pack(mid) for mid in big_craftables},
    }
    cask_rule = read_semantic_text("game.cask")
    if any(
        token not in cask_rule
        for token in (
            "location is Cellar",
            'HasMapPropertyWithValue("CanCaskHere")',
            "inputItem.Quality >= 4",
        )
    ):
        raise ValueError("Current cask operating and placement semantics required")
    building_rule = read_semantic_text("game.building")
    if "CheckItemConversionRule(itemConversion, itemQueryContext)" not in building_rule:
        raise ValueError("Current overnight building conversion semantics required")
    operation_notes = [
        dict(
            machineId="163",
            id="placement",
            label="放置限制",
            value="在地窖或地图明确允许陈酿的地点使用；铱星成品不能再次投入。",
            sourceRefs=[
                semantic_source_ref("game.cask", "IsValidCaskLocation/OutputCask")
            ],
        ),
        dict(
            machineId="Mill",
            id="storage",
            label="存取方式",
            value="投料箱和成品箱相互独立；成品可以留在箱内，之后统一收取。",
            sourceRefs=[
                semantic_source_ref(
                    "game.building", "DayUpdate/CheckItemConversionRule"
                )
            ],
        ),
    ]
    object_rule = read_semantic_text("game.object")
    if "tree.GetData()?.CanBeTapped() ?? false" not in object_rule:
        raise ValueError("Current native tapper placement semantics required")
    for mid in ("105", "264"):
        operation_notes.append(
            dict(
                machineId=mid,
                id="placement",
                label="放置方式",
                value="安装在允许采液的树木上；产出随树种与设备而变，收取后继续生产。",
                sourceRefs=[
                    semantic_source_ref("game.object", "canBePlacedHere/IsTapper")
                ],
            )
        )
    lightning = read_semantic_text("game.utility")
    if (
        'pair.Value.QualifiedItemId == "(BC)9"' not in lightning
        or "Farm farm = Game1.getFarm();" not in lightning
    ):
        raise ValueError("Current lightning rod farm placement semantics required")
    operation_notes.append(
        dict(
            machineId="9",
            id="placement",
            label="使用条件",
            value="放在农场中；拦截到雷击后开始蓄电，次日可收取电池组。空闲避雷针才能拦截下一次雷击。",
            sourceRefs=[semantic_source_ref("game.utility", "performLightningUpdate")],
        )
    )
    return prepare(
        profile=PROFILE,
        device_domains=device_domains,
        objects=objects,
        big_craftables=big_craftables,
        buildings=asset("Data/Buildings"),
        crafting_recipes=native_recipes,
        shops=shops,
        strings={
            "Strings/Objects": asset("Strings/Objects.zh-CN"),
            "Strings/BigCraftables": asset("Strings/BigCraftables.zh-CN"),
        },
        acquisition=acquisition,
        content_owners=content_owners,
        machines=asset("Data/Machines"),
        asset_references=asset_references,
        operation_notes=operation_notes,
        recipe_variants=variants,
    )
