"""根据明确的同场景事实投影已知原料来源。

本模块为 PC 和手机的料理目录投影来源事实。名称和描述沿用配置文本，所有记录通过原生 ID 关联。
无需读取文件、环境、DOM 或存档状态。
"""

from __future__ import annotations

import json
from itertools import product as slot_product

from pipeline.data import cooking_inputs, processing_rule_owners
from pipeline.data.content_patcher import expand_mod_id
from pipeline.data.cooking_acquisition import (
    condition_label,
    condition_progress_refs,
    extra_machine_inputs,
    flavored_query,
    machine_case_label,
    machine_outputs,
    passive_festival_names,
    progress_flag_labels,
    reward_items,
    shop_offer_identity,
    shop_offers,
    shop_price_input,
)
from pipeline.data.cooking_content_packs import (
    COOKING_CONTENT_PACKS,
    cooking_owner_pack,
)
from pipeline.data.item_acquisition import crafting_learning, shop_dependencies
from pipeline.data.native_content import source_ref
from pipeline.data.native_localization import shop_display_name
from pipeline.data.presentation_values import format_device_days, format_number
from pipeline.domain.shared.item_identity import qualified_object_id

SEASONS = {"spring": "春季", "summer": "夏季", "fall": "秋季", "winter": "冬季"}


def _step_time(step):
    days = step.get("days")
    if days is None:
        minutes = step.get("minutes")
        days = None if minutes is None else minutes / 1600
    duration = format_device_days(days)
    if step.get("bulk"):
        return duration + "（次晨批量）"
    if step.get("calendarDays") == 1 or step.get("days") == 1:
        return duration + "（次晨）"
    return duration


def ingredient_ids(cooking):
    """公开料理原料契约中所有原生输入 ID 的精确并集。"""
    ids = set()
    items = {item["id"]: item for item in cooking["items"]}
    for recipe in cooking["recipes"]:
        ids.update(
            item for slot in recipe["ingredients"] for item in slot["candidateItemIds"]
        )
        ids.update(slot["itemId"] for slot in recipe["missingIngredients"])
        for variant in items[recipe["outputItemId"]]["variants"]:
            source = variant["qualitySource"]
            if (
                variant["id"] in recipe["variantIds"]
                and source
                and source["ruleId"] == "game.CraftingPage.qi-seasoning"
            ):
                ids.add(source["ingredientItemId"])
    for fact in cooking["acquisition"]:
        if fact["kind"] in ("crafting", "machine"):
            ids.update(
                item
                for slot in fact.get("ingredients", [])
                for item in slot["candidateItemIds"]
            )
    return sorted(ids)


def build(
    cooking, *, crops, fish, animals, sources, processing_routes, machine_input_states
):
    """按原料原生 ID 提供完整的已知来源展示事实。

    `crops` 为同批种植事实，`fish` 为 fish-prices 记录，
    `animals` 为 animal-data，processing_routes 为 results.routes。
    各项均由同一场景组装器直接提供。空数组表示这些受支持的输入未记录来源。
    """
    ids = ingredient_ids(cooking)
    result = {item: [] for item in ids}
    objects = sources["assets"]["Data/Objects"]
    raw = sources["assets"]
    localizer = sources["localizer"]
    event_rules = sources["itemEventRules"]
    shop_owners = shop_dependencies(
        sources, owner_pack=cooking_owner_pack, expand=expand_mod_id
    )
    quality_names = {
        0: cooking["labels"]["qualities"]["0"],
        1: "银星",
        2: cooking["labels"]["qualities"]["2"],
        4: "铱星",
    }
    entries = {item["id"]: item for item in cooking["ingredientItems"]}
    names = {item: item_data["name"] for item, item_data in entries.items()}
    packs = {item: item_data["contentPack"] for item, item_data in entries.items()}
    known_sources = {
        "V",
        "OTHER",
        *(pack for pack, label in COOKING_CONTENT_PACKS.values()),
    }
    rule_owners = processing_rule_owners.rule_owners(sources)
    npc_names = {
        native: localizer.resolve(value.get("DisplayName") or native)
        for native, value in raw.get("Data/Characters", {}).items()
    }
    mail = (
        raw.get("Data/mail.zh-CN", raw.get("Data/mail", {}))
        if cooking["profile"] == "vanilla"
        else raw.get("Data/mail", {})
    )
    mail_titles = {
        key: value.split("[#]")[-1]
        for key, value in mail.items()
        if isinstance(value, str) and "[#]" in value
    }
    tags = {
        qualified_object_id(native): cooking_inputs.object_tags(
            native, obj, raw.get("Data/Fish", {})
        )
        for native, obj in objects.items()
    }

    def ref(asset, key=""):
        return source_ref(sources, asset, key)

    seen = set()

    def detail(identity, label, value):
        return (
            dict(
                id=identity,
                label=label,
                value=format_number(value)
                if type(value) in (int, float)
                else str(value),
            )
            if value is not None and value != ""
            else None
        )

    def price_detail(amount, currency, currency_label, price_input):
        return dict(
            id="price",
            label="报价",
            amount=amount,
            currency=currency,
            currencyLabel=currency_label,
            priceInput=price_input,
        )

    def add(
        item,
        kind,
        native,
        label,
        details,
        refs,
        dependencies=(),
        *,
        shop_id=None,
        offer_id=None,
        item_variant=None,
        supply_kind=None,
        animal_id=None,
        product_item_id=None,
        production=None,
        output_variants=None,
        trade_item_id=None,
        trade_item_count=None,
        source_machine_id=None,
    ):
        if item not in result:
            return
        identity = json.dumps(
            ["ingredient-source", item, kind, native],
            ensure_ascii=False,
            separators=(",", ":"),
            sort_keys=True,
        )
        if identity in seen:
            return
        seen.add(identity)
        dependencies = sorted(set(["V", packs[item], *dependencies]))
        if any(pack not in known_sources for pack in dependencies):
            raise ValueError(
                "Ingredient source has an undeclared content owner "
                + str(set(dependencies) - known_sources)
                + ": "
                + identity
            )
        refs = list(dict.fromkeys(value for value in refs if value))
        if not refs:
            raise ValueError("Ingredient source requires real provenance: " + identity)
        if (kind == "shop") != (isinstance(shop_id, str) and bool(shop_id)):
            raise ValueError(
                "Shop sources require their explicit native shop ID: " + identity
            )
        record = dict(
            id=identity,
            kind=kind,
            shopId=shop_id,
            contentPacks=dependencies,
            label=label,
            details=[value for value in details if value],
            sourceRefs=refs,
        )
        if kind == "shop":
            record.update(
                offerId=offer_id,
                itemVariant=item_variant,
                supplyKind=supply_kind,
                tradeItemId=trade_item_id,
                tradeItemCount=trade_item_count,
            )
        if kind == "animal":
            record.update(animalId=animal_id, productItemId=product_item_id)
        if kind == "machine":
            record.update(
                production=production,
                outputVariants=output_variants,
                machineId=source_machine_id,
            )
        result[item].append(record)

    def machine_reference(value):
        if value is None:
            return None
        if value.startswith("(BC)"):
            return value
        return "(BC)" + value if value in raw.get("Data/BigCraftables", {}) else value

    def machine_production(
        steps,
        input_item,
        input_count,
        output_item,
        output_count,
        quality,
        input_qualities,
        fuels=(),
        *,
        input_preserve=None,
        output_preserve=None,
        minimum=None,
        maximum=None,
        status="exact",
        branch=None,
    ):
        native_steps = [
            [machine_reference(machine), rule, result_quality]
            for machine, rule, result_quality in steps
        ]
        signature = [
            "machine-acquisition",
            native_steps,
            input_item,
            float(input_count) if input_count is not None else None,
            output_item,
            float(output_count) if output_count is not None else None,
            quality,
            sorted([qualified_object_id(item), count] for item, count in fuels),
            input_preserve,
            output_preserve,
            minimum,
            maximum,
            branch,
        ]
        if input_item:
            input_name = names.get(
                input_item,
                localizer.resolve(
                    objects[input_item[3:]].get("DisplayName") or "原料名称待补充"
                ),
            )
        elif input_count is None:
            input_name = "无需主投入"
        else:
            input_name = "具体投入原料待核实"
        if input_preserve is not None:
            input_name += (
                "（"
                + names.get(
                    input_preserve,
                    localizer.resolve(
                        objects[input_preserve[3:]].get("DisplayName")
                        or "口味名称待补充"
                    ),
                )
                + "口味）"
            )
        return dict(
            identity=json.dumps(signature, ensure_ascii=False, separators=(",", ":")),
            inputName=input_name,
            outputName=names.get(
                output_item,
                localizer.resolve(
                    objects[output_item[3:]].get("DisplayName") or "产物名称待补充"
                ),
            ),
            inputCount=input_count,
            outputCount=output_count,
            outputQualityId=str(quality) if quality is not None else None,
            inputQualityIds=[str(q) for q in input_qualities],
            machineId=native_steps[-1][0] if native_steps else None,
            ruleId=steps[-1][1] if steps else None,
            triggerId=branch.get("triggerId") if branch else None,
            outputId=branch.get("outputId") if branch else None,
            inputItemId=input_item,
            inputPreserve=input_preserve,
            outputItemId=output_item,
            outputPreserve=output_preserve,
            minCount=minimum if minimum is not None else output_count,
            maxCount=maximum if maximum is not None else output_count,
            status=status,
        )

    def ingredients_text(slots):
        return "；".join(
            slot["label"]
            + (
                "（"
                + "／".join(quality_names[int(value)] for value in slot["qualityIds"])
                + "）"
                if slot.get("qualityIds")
                else ""
            )
            + " × "
            + (
                "数量未提供"
                if slot.get("count") is None
                else format_number(slot["count"])
            )
            for slot in slots
        )

    festival_names = passive_festival_names(sources)
    progress_names = progress_flag_labels(sources)

    def condition(query, *, input_ids=(), target_id=None):
        native_items = {
            "Input": [
                (item, dict(objects[item[3:]], ContextTags=sorted(tags[item])))
                for item in input_ids
            ]
        }
        if target_id is not None:
            native_items["Target"] = [
                (
                    target_id,
                    dict(objects[target_id[3:]], ContextTags=sorted(tags[target_id])),
                )
            ]
        return condition_label(
            query,
            npc_names,
            mail_titles,
            names,
            native_items=native_items,
            festival_names=festival_names,
            progress_names=progress_names,
        )

    def dependencies_for(machine, rule):
        machine = machine.removeprefix("(BC)") if machine else None
        dependencies = list(rule_owners.get((machine, rule), []))
        if machine in animals.get("machinePacks", {}):
            dependencies.append(animals["machinePacks"][machine])
        return dependencies

    def input_paths(slots):
        groups = []
        for slot in slots:
            by_pack = {}
            for item in slot.get("candidateItemIds", []):
                by_pack.setdefault(packs[item], []).append(item)
            groups.append(
                [
                    dict(
                        slot,
                        candidateItemIds=sorted(values),
                        label=("（任选一种）" if len(values) > 1 else "")
                        + "／".join(names[item] for item in sorted(values)),
                    )
                    for values in by_pack.values()
                ]
                or [slot]
            )
        for path in slot_product(*groups):
            yield (
                list(path),
                sorted(
                    {
                        packs[item]
                        for slot in path
                        for item in slot.get("candidateItemIds", [])
                    }
                ),
                [slot.get("candidateItemIds", []) for slot in path],
            )

    # 已有料理事实保留全部条件。可用性独立于采集者所在季节、信件、职业或解锁进度。
    for recipe in cooking["recipes"]:
        item = recipe["outputItemId"]
        unlocks = [
            row for row in cooking["unlocks"] if row["id"] in recipe["unlockIds"]
        ]
        for slots, input_packs, groups in input_paths(recipe["ingredients"]):
            add(
                item,
                "recipe",
                [recipe["id"], groups],
                "烹饪：" + names[item],
                [
                    detail("ingredients", "制作原料", ingredients_text(slots)),
                    detail(
                        "output",
                        "每次产出",
                        format_number(recipe["outputCount"]) + " 份",
                    ),
                    detail(
                        "learning",
                        "配方学习",
                        "；".join(
                            row["label"]
                            + (
                                "；" + row["conditionLabel"]
                                if row.get("conditionLabel")
                                else ""
                            )
                            for row in unlocks
                        ),
                    ),
                ],
                [
                    *recipe["sourceRefs"],
                    *(reference for row in unlocks for reference in row["sourceRefs"]),
                ],
                [recipe["contentPack"], *input_packs],
            )
    for fact in cooking["acquisition"]:
        if fact["kind"] in ("shop", "recipe-shop"):
            continue  # 下方的原生报价保留实际条目归属。
        details = [
            detail(
                "ingredients", "投入原料", ingredients_text(fact.get("ingredients", []))
            ),
            detail("conditions", "获取条件", fact.get("conditionLabel")),
            detail(
                "count",
                "每次获得",
                format_number(fact["count"])
                + (
                    "～" + format_number(fact["maxCount"])
                    if fact.get("maxCount") != fact["count"]
                    else ""
                )
                + " 份"
                if fact.get("count") is not None
                else None,
            ),
            price_detail(
                fact["price"],
                fact["priceCurrency"],
                fact["priceCurrencyLabel"],
                fact.get("priceInput"),
            )
            if fact.get("price") is not None
            else None,
            detail(
                "trade",
                "兑换材料",
                format_number(fact["tradeItemCount"]) + " × " + fact["tradeItemLabel"]
                if fact.get("tradeItemCount") is not None
                else None,
            ),
            detail(
                "minutes",
                "制作时间",
                format_device_days(fact["minutes"] / 1600)
                if fact.get("minutes") is not None
                else None,
            ),
            detail(
                "days",
                "制作时间",
                format_device_days(fact["days"])
                if fact.get("days") is not None
                else None,
            ),
        ]
        for slots, input_packs, groups in input_paths(fact.get("ingredients", [])):
            candidate_ids = {
                value for slot in slots for value in slot.get("candidateItemIds", [])
            }
            item = next(
                value for value in cooking["items"] if value["id"] == fact["itemId"]
            )
            variants = [
                variant
                for variant in item["variants"]
                if variant["id"] in fact["variantIds"]
                and (
                    not variant.get("preservedItemId")
                    or variant["preservedItemId"] in candidate_ids
                )
            ]
            path_details = [
                detail("ingredients", "投入原料", ingredients_text(slots)),
                detail(
                    "variants",
                    "产出物品与品质",
                    "；".join(
                        dict.fromkeys(
                            (variant.get("name") or item["name"])
                            + "（"
                            + quality_names[int(variant["qualityId"])]
                            + "）"
                            for variant in variants
                        )
                    ),
                ),
                *details[1:],
            ]
            add(
                fact["itemId"],
                "shop" if fact["kind"] == "recipe-shop" else fact["kind"],
                [fact["id"], groups],
                fact["label"],
                path_details,
                fact["sourceRefs"],
                [
                    *dependencies_for(
                        fact.get("machineId"), fact.get("condition", {}).get("ruleId")
                    ),
                    *input_packs,
                ],
                output_variants=[
                    dict(
                        quality=int(value["qualityId"]),
                        preserve=value.get("preservedItemId"),
                    )
                    for value in variants
                ]
                if fact["kind"] == "machine"
                else None,
                source_machine_id=machine_reference(fact.get("machineId")),
            )
    for plant in crops["visiblePlants"]:
        acquisition = crops["acquisitions"][plant["seed"]]
        for native in plant["yields"]:
            add(
                qualified_object_id(native),
                "planting",
                plant["seed"],
                "种植：" + plant["name"],
                [
                    detail(
                        "seasons",
                        "生长季节",
                        "、".join(SEASONS[season] for season in plant["seasons"]),
                    ),
                    detail(
                        "growth", "初次成熟", format_number(plant["growth"]) + " 天"
                    ),
                    detail(
                        "regrow",
                        "复收间隔",
                        format_number(plant["regrow"]) + " 天"
                        if plant["regrow"] > 0
                        else "不复收",
                    ),
                    detail("acquisition", "种苗获取", acquisition["summary"]),
                    detail(
                        "notes",
                        "种植说明",
                        "；".join(
                            dict.fromkeys(
                                [*acquisition["notes"], *acquisition["plantingNotes"]]
                            )
                        ),
                    ),
                ],
                acquisition["sources"],
                [plant["pack"]],
            )
    for record in fish:
        for habitat in record["habitats"]:
            add(
                qualified_object_id(record["id"]),
                "fish",
                habitat["habitatId"],
                "捕获：" + habitat["location"],
                [
                    detail(
                        "seasons",
                        "季节",
                        "、".join(SEASONS[season] for season in habitat["seasons"]),
                    ),
                    detail("time", "时间", habitat["time"]),
                    detail("weather", "天气", habitat["weather"]),
                    detail("method", "方式", habitat["method"]),
                    detail("notes", "条件与说明", habitat["notes"]),
                ],
                [
                    ref("Data/Fish", record["id"]),
                    ref("Data/Locations", habitat["locationId"]),
                ],
                [record["contentPack"], habitat["contentPack"]],
            )
    animal_index = {animal["id"]: animal for animal in animals["animals"]}
    for product in animals["products"]:
        for native in product["animalIds"]:
            animal = animal_index[native]
            add(
                qualified_object_id(product["id"]),
                "animal",
                native,
                "养殖：" + animal["name"],
                [
                    detail(
                        "building", "饲养建筑", animal["acquisition"]["buildingLabel"]
                    ),
                    detail("obtain", "动物获取", animal["acquisition"]["methodLabel"]),
                    detail(
                        "maturity",
                        "成年时间",
                        format_number(animal["DaysToMature"]) + " 天",
                    ),
                    detail(
                        "production",
                        "基础生产间隔",
                        format_number(animal["DaysToProduce"]) + " 天",
                    ),
                    detail(
                        "conditions",
                        "生产条件",
                        "成年且满足饲养与对应产物条件；"
                        "冬季、好感度和职业的适用影响按动物规则计算",
                    ),
                ],
                [
                    "animal-data.json#animals/" + native,
                    "animal-data.json#products/" + product["id"],
                ],
                [animal["contentPack"], product["contentPack"]],
                animal_id=native,
                product_item_id=qualified_object_id(product["id"]),
            )
    # 原料制作配方与可食用料理条目分别呈现。
    remaining = set(ids) - {item["id"] for item in cooking["items"]}
    for shop_id, shop, row, item, price, query in shop_offers(
        raw.get("Data/Shops", {}), objects, set(ids), tags
    ):
        if row.get("IsRecipe"):
            continue
        shop_label, label_refs = shop_display_name(shop_id, shop, localizer, npc_names)
        currency = shop.get("Currency") or "gold"
        currency_labels = {
            "gold": "g",
            1: localizer.asset_label(
                "Strings/StringsFromCSFiles", "FishingGame.cs.12013"
            )
            .split("{0}")[-1]
            .strip(),
            2: "齐币",
            4: localizer.asset_label("Strings/Objects", "QiGem_Name"),
        }
        trade = (
            qualified_object_id(row["TradeItemId"]) if row.get("TradeItemId") else None
        )
        flavor = flavored_query(query)
        offered_name = names[item]
        if flavor and flavor["ingredientItemId"] != "DROP_IN_ID":
            current = next(
                (value for value in cooking["items"] if value["id"] == item), None
            )
            variant = (
                next(
                    (
                        value
                        for value in current["variants"]
                        if value.get("preservedItemId") == flavor["ingredientItemId"]
                        and value.get("flavorType") == flavor["flavorType"]
                    ),
                    None,
                )
                if current
                else None
            )
            if variant:
                offered_name = variant.get("name") or current["name"]
        random_pool = bool(row.get("RandomItemId"))
        query_parts = query.split()
        native_quality = row.get("Quality", -1)
        item_variant = None
        if type(native_quality) is int and native_quality in (-1, 0, 1, 2, 4):
            if flavor and flavor["ingredientItemId"] != "DROP_IN_ID":
                item_variant = dict(
                    quality=max(0, native_quality), preserve=flavor["ingredientItemId"]
                )
            elif len(query_parts) == 1 or query_parts[0] in (
                "ALL_ITEMS",
                "RANDOM_ITEMS",
                "rsv_choose_k",
            ):
                item_variant = dict(quality=max(0, native_quality), preserve=None)
        random_query = query_parts[0] in ("RANDOM_ITEMS", "rsv_choose_k")
        if random_pool or random_query:
            supply_kind = "random"
            availability = "随机供货（不保证每次出现）"
        elif query_parts[0] == "ALL_ITEMS":
            supply_kind = "conditional"
            availability = "按条件枚举供货"
        else:
            supply_kind = "fixed"
            availability = "固定货品（仍需满足获取条件）"

        stock = row.get("AvailableStock")
        if stock == -1:
            stock_label = "不限量"
        elif stock is not None:
            stock_label = "库存 " + format_number(stock) + " 份"
        else:
            stock_label = None

        price_input = shop_price_input(
            row,
            shop,
            item,
            event_rules,
            currency=currency,
            currency_label=currency_labels[currency],
        )
        event_refs = (
            [
                reference
                for rule in event_rules.values()
                if item[3:] in rule["prices"]
                for reference in rule["sourceRefs"]
            ]
            if price_input
            else []
        )
        event_refs += [
            reference
            for query in (
                shop.get("Condition"),
                row.get("Condition"),
                row.get("PerItemCondition"),
            )
            for reference in condition_progress_refs(query, progress_names)
        ]
        add(
            item,
            "shop",
            shop_offer_identity(shop_id, row, item, query),
            shop_label,
            [
                detail(
                    "item",
                    "购买物品",
                    offered_name
                    + "（"
                    + (
                        quality_names[item_variant["quality"]]
                        if item_variant
                        else "品质与口味待核实"
                    )
                    + "）",
                ),
                detail("availability", "供货方式", availability),
                detail(
                    "drawCount",
                    "候选池抽取",
                    format_number(int(query_parts[1])) + " 项"
                    if query_parts[0] == "rsv_choose_k"
                    else None,
                ),
                detail(
                    "maxItems",
                    "每次最多生成",
                    format_number(row["MaxItems"]) + " 种货品"
                    if row.get("MaxItems") is not None
                    else None,
                ),
                price_detail(price, currency, currency_labels[currency], price_input),
                detail(
                    "trade",
                    "另需兑换材料",
                    format_number(row.get("TradeItemAmount")) + " × " + names[trade]
                    if trade
                    else None,
                ),
                detail(
                    "conditions",
                    "获取条件",
                    "；".join(
                        value
                        for value in [
                            condition(shop.get("Condition"), target_id=item),
                            condition(row.get("Condition"), target_id=item),
                            condition(row.get("PerItemCondition"), target_id=item),
                        ]
                        if value
                    ),
                ),
                detail("stock", "库存", stock_label),
            ],
            [
                ref("Data/Shops", shop_id + "/" + str(row.get("Id") or item)),
                *(
                    [ref("Data/Shops", shop_id + "/Owners")]
                    if shop.get("Owners")
                    else []
                ),
                *label_refs,
                *event_refs,
            ],
            [
                *shop_owners["shops"].get(shop_id, []),
                *shop_owners["offers"].get((shop_id, str(row.get("Id") or item)), []),
                *([packs[trade]] if trade else []),
            ],
            trade_item_id=trade,
            trade_item_count=row.get("TradeItemAmount") if trade else None,
            shop_id=shop_id,
            offer_id=row.get("Id")
            if isinstance(row.get("Id"), str) and row["Id"]
            else None,
            item_variant=item_variant,
            supply_kind=supply_kind,
        )
    big = raw.get("Data/BigCraftables", {})
    machine_packs = animals.get("machinePacks", {})
    proof_outputs = (
        remaining
        | {
            qualified_object_id(step["output"])
            for routes in processing_routes.values()
            for route in routes
            for step in route["steps"]
        }
        | {
            qualified_object_id(step["outputItemId"])
            for qualities in animals["routes"].values()
            for routes in qualities.values()
            for route in routes
            for step in route["steps"]
        }
    )
    canonical_cases = []
    for branch in machine_outputs(
        raw.get("Data/Machines", {}),
        objects,
        proof_outputs,
        tags,
        raw.get("selph.ExtraMachineConfig/ExtraOutputs", {}),
        input_states=machine_input_states,
    ):
        machine_id, machine, rule, trigger, output, item = (
            branch[key]
            for key in ("machineId", "machine", "rule", "trigger", "output", "itemId")
        )
        if machine_id.removeprefix("(BC)") not in big:
            continue
        machine_name = localizer.resolve(
            big[machine_id.removeprefix("(BC)")]["DisplayName"]
        )
        for case in branch["cases"]:
            canonical_cases.append((branch, case))
            if item not in remaining:
                continue
            input_item = case["inputItemId"]
            input_quality = case["inputQualityId"]
            inputs = (
                [
                    dict(
                        candidateItemIds=[input_item],
                        count=case["inputCount"],
                        label=names.get(
                            input_item,
                            localizer.resolve(
                                objects[input_item[3:]].get("DisplayName")
                                or "原料名称待补充"
                            ),
                        ),
                        qualityIds=[str(input_quality)]
                        if input_quality is not None
                        else [],
                    )
                ]
                if input_item
                else []
            )
            if inputs and case["inputPreserve"] is not None:
                inputs[0]["label"] += (
                    "（"
                    + names.get(
                        case["inputPreserve"],
                        localizer.resolve(
                            objects[case["inputPreserve"][3:]].get("DisplayName")
                            or "口味名称待补充"
                        ),
                    )
                    + "口味）"
                )
            additional = []
            for extra in machine.get("AdditionalConsumedItems") or []:
                extra_id = qualified_object_id(extra["ItemId"])
                additional.append(
                    dict(
                        candidateItemIds=[extra_id],
                        count=extra["RequiredCount"],
                        label=names.get(
                            extra_id,
                            localizer.resolve(
                                objects[extra_id[3:]].get("DisplayName")
                                or "材料名称待补充"
                            ),
                        ),
                    )
                )
            for extra in extra_machine_inputs(output, tags):
                additional.append(
                    dict(
                        extra,
                        label="／".join(
                            names.get(
                                value,
                                localizer.resolve(
                                    objects[value[3:]].get("DisplayName")
                                    or "材料名称待补充"
                                ),
                            )
                            for value in extra["candidateItemIds"]
                        ),
                    )
                )
            quality = case["outputQualityId"]
            count = case["minCount"] if case["minCount"] == case["maxCount"] else None
            identity_branch = dict(
                ruleId=rule.get("Id"),
                triggerId=trigger.get("Id"),
                outputId=output.get("Id"),
                triggerIndex=branch["triggerIndex"],
                outputIndex=branch["outputIndex"],
                conditions=case["conditions"],
                excluded=case["excluded"],
                inputStackMax=case["inputStackMax"],
                quantityEffects=case.get("quantityEffects", []),
                extraInputs=case.get("extraInputs", []),
                timeModifiers=case.get("timeModifiers", []),
            )
            production = machine_production(
                [(machine_id, rule["Id"], quality)],
                input_item,
                case["inputCount"],
                item,
                count,
                quality,
                [input_quality] if input_quality is not None else [],
                input_preserve=case["inputPreserve"],
                output_preserve=case["outputPreserve"],
                minimum=case["minCount"],
                maximum=case["maxCount"],
                status=case["status"],
                branch=identity_branch,
            )
            if quality is None:
                production = None
            scope = (
                None
                if quality is None
                else [dict(quality=quality, preserve=case["outputPreserve"])]
            )
            conditions = machine_case_label(
                case,
                npc_names=npc_names,
                mail_titles=mail_titles,
                item_names=names,
                festival_names=festival_names,
                progress_names=progress_names,
            )
            if machine.get("OnlyCompleteOvernight"):
                conditions = "；".join(filter(None, [conditions, "仅在过夜后完成"]))
            if (
                not rule.get("UseFirstValidOutput")
                and len(rule.get("OutputItem") or []) > 1
            ):
                conditions = "；".join(
                    filter(None, [conditions, "从满足条件的产出中随机选择一种"])
                )
            input_dependencies = [
                packs[value]
                for slot in inputs + additional
                for value in slot["candidateItemIds"]
                if value in packs
            ]
            add(
                item,
                "machine",
                [
                    machine_id,
                    rule["Id"],
                    branch["triggerIndex"],
                    branch["outputIndex"],
                    case["inputItemId"],
                    case["inputQualityId"],
                    case["inputPreserve"],
                    case["inputCount"],
                    case["inputStackMax"],
                    case["outputQualityId"],
                    case["outputPreserve"],
                    case["conditions"],
                    case["excluded"],
                ],
                machine_name
                + "："
                + ("熟成原料" if case.get("locationRuleId") else "制作原料"),
                [
                    detail("inputs", "主原料", ingredients_text(inputs)),
                    detail("additional", "额外必需材料", ingredients_text(additional)),
                    detail(
                        "output",
                        "每批产出",
                        (
                            "数量待核实"
                            if case["minCount"] is None
                            else format_number(case["minCount"])
                            + (
                                "～" + format_number(case["maxCount"])
                                if case["maxCount"] != case["minCount"]
                                else ""
                            )
                            + " 份"
                        ),
                    ),
                    detail("conditions", "制作条件", conditions),
                    detail(
                        "minutes",
                        "制作时间",
                        format_device_days(case["minutes"] / 1600)
                        if case["minutes"] is not None
                        else None,
                    ),
                    detail(
                        "days",
                        "制作时间",
                        format_device_days(case["days"])
                        if case["days"] is not None
                        else None,
                    ),
                ],
                [ref("Data/Machines", machine_id + "/" + str(rule["Id"]))],
                [*dependencies_for(machine_id, rule["Id"]), *input_dependencies],
                production=production,
                output_variants=scope,
                source_machine_id=machine_id,
            )
    native_machine_rules = {
        machine.removeprefix("(BC)"): {
            rule.get("Id") for rule in value.get("OutputRules") or []
        }
        for machine, value in raw.get("Data/Machines", {}).items()
    }

    def declared_native(steps):
        return all(
            step["machine"] in native_machine_rules
            and step.get("rule") in native_machine_rules[step["machine"]]
            for step in steps
        )

    def already_native(
        steps,
        initial_item,
        initial_quality=0,
        *,
        final_preserve=None,
        animal=False,
        no_fuels=False,
        covered_conditional_single=False,
    ):
        states = {(qualified_object_id(initial_item), initial_quality, None)}
        for index, step in enumerate(steps):
            target = qualified_object_id(
                step["outputItemId"] if animal else step["output"]
            )
            out_quality = step["outputQuality"] if animal else step.get("quality", 0)
            next_states = set()
            for item, quality, preserve in states:
                for branch, case in canonical_cases:
                    if (
                        branch["machineId"].removeprefix("(BC)") == step["machine"]
                        and branch["rule"].get("Id") == step.get("rule")
                        and branch["itemId"] == target
                        and case["inputItemId"] == item
                        and case["inputQualityId"] == quality
                        and case["inputPreserve"] == preserve
                        and case["outputQualityId"] == out_quality
                        and case["inputCount"] == step["input"]
                        and (
                            (
                                case["minCount"] == case["maxCount"] == step["count"]
                                and case["status"] == "exact"
                            )
                            or (
                                covered_conditional_single
                                and case["status"] in ("exact", "conditional")
                                and case["minCount"] is not None
                                and case["maxCount"] is not None
                            )
                        )
                        and (
                            case["inputStackMax"] is None
                            or step["input"] <= case["inputStackMax"]
                        )
                    ):
                        if not animal and case["outputPreserve"] != (
                            qualified_object_id(step["preserve"])
                            if step.get("preserve") is not None
                            else None
                        ):
                            continue
                        if (
                            index == len(steps) - 1
                            and case["outputPreserve"] != final_preserve
                        ):
                            continue
                        raw_fuels = [
                            (
                                qualified_object_id(fuel["ItemId"]),
                                fuel.get("RequiredCount", 1),
                            )
                            for fuel in branch["machine"].get("AdditionalConsumedItems")
                            or []
                        ]
                        if list(extra_machine_inputs(branch["output"], tags)):
                            continue
                        if animal:
                            if not no_fuels or raw_fuels:
                                continue
                        elif sorted(raw_fuels) != sorted(
                            (qualified_object_id(fuel), count)
                            for fuel, count in step.get("fuels", [])
                        ):
                            continue
                        next_states.add((target, out_quality, case["outputPreserve"]))
            states = next_states
            if not states:
                return False
        return bool(states)

    # 现有公开路线步骤涵盖设备资产遗漏的建筑加工，例如磨坊。
    # 这些步骤直接提供结构化身份和路径。
    for native, routes in processing_routes.items():
        for route in routes:
            steps = route["steps"]
            item = qualified_object_id(steps[-1]["output"])
            # 正式的单设备来源保存完整原生范围及进度条件。
            # 路线均值仅用于计算，不产生额外的获取身份或重复记录。
            covered_single = (
                len(steps) == 1 and route["conditionStatus"] == "conditional"
            )
            if item not in remaining or already_native(
                steps,
                native,
                final_preserve=qualified_object_id(steps[-1]["preserve"])
                if steps[-1].get("preserve") is not None
                else None,
                covered_conditional_single=covered_single,
            ):
                continue
            uncertain = declared_native(steps)
            dependencies = (
                [packs[qualified_object_id(native)]]
                if qualified_object_id(native) in packs
                else []
            )
            for step in steps:
                if step["machine"] in machine_packs:
                    dependencies.append(machine_packs[step["machine"]])
                dependencies.extend(
                    rule_owners.get((step["machine"], step.get("rule")), [])
                )
            machine_names = crops["methods"]["machineNames"]
            add(
                item,
                "machine",
                [
                    [
                        step["machine"],
                        step.get("rule"),
                        step["output"],
                        step.get("quality", 0),
                        step["input"],
                        step["count"],
                    ]
                    for step in steps
                ],
                "加工："
                + " → ".join(
                    machine_names.get(step["machine"], step["machine"])
                    for step in steps
                ),
                [
                    detail(
                        "inputs",
                        "主原料",
                        names.get(qualified_object_id(native), native)
                        + " × "
                        + format_number(route["rawCount"]),
                    ),
                    detail(
                        "output",
                        "每批产出",
                        "数量与资格待原生规则核实"
                        if uncertain
                        else format_number(route["outputCount"]) + " 份",
                    ),
                    detail(
                        "verification",
                        "规则核对",
                        "该汇总路线尚未通过原生有序规则核对，不能据此保证当前口味的产出。"
                        if uncertain
                        else None,
                    ),
                    detail(
                        "time",
                        "加工耗时",
                        "；".join(
                            (machine_names.get(step["machine"], step["machine"]))
                            + "："
                            + _step_time(step)
                            for step in steps
                        ),
                    ),
                    detail(
                        "extra",
                        "额外材料",
                        "；".join(
                            names.get(qualified_object_id(item), item)
                            + " × "
                            + format_number(count)
                            for item, count in route.get("extraCost", [])
                        ),
                    ),
                ],
                [step["source"] + "#" + str(step.get("rule") or "") for step in steps],
                dependencies,
                source_machine_id=machine_reference(steps[-1]["machine"]),
                output_variants=None
                if uncertain
                else [
                    dict(
                        quality=steps[-1].get("quality", 0),
                        preserve=qualified_object_id(steps[-1]["preserve"])
                        if steps[-1].get("preserve") is not None
                        else None,
                    )
                ],
            )
    for recipe_id, value in raw.get("Data/CraftingRecipes", {}).items():
        parts = value.split("/")
        if len(parts) < 4 or parts[3].lower() != "false":
            continue
        output = parts[2].split()
        item = qualified_object_id(output[0])
        if item not in remaining:
            continue
        tokens = parts[0].split()
        if len(tokens) % 2:
            raise ValueError("Incomplete ingredient crafting source: " + recipe_id)
        learning = crafting_learning(
            parts[4] if len(parts) > 4 else None, localizer=localizer
        )
        add(
            item,
            "crafting",
            recipe_id,
            "制作：" + names[item],
            [
                detail(
                    "inputs",
                    "制作原料",
                    "；".join(
                        names[qualified_object_id(tokens[at])]
                        + " × "
                        + format_number(int(tokens[at + 1]))
                        for at in range(0, len(tokens), 2)
                    ),
                ),
                detail(
                    "output",
                    "每次产出",
                    format_number(int(output[1]) if len(output) > 1 else 1) + " 份",
                ),
                detail("learning", "配方学习", learning),
            ],
            [ref("Data/CraftingRecipes", recipe_id)],
        )
    for asset, definition in raw.items():
        if (
            asset != "Data/mail"
            and asset != "Data/TriggerActions"
            and not asset.startswith("Data/Events/")
        ):
            continue
        values = (
            definition.items()
            if isinstance(definition, dict)
            else ((entry["Id"], entry) for entry in definition)
        )
        for native, value in values:
            for item, quantity_options in reward_items(value, remaining):
                add(
                    item,
                    "reward",
                    [asset, native],
                    "信件赠送" if asset == "Data/mail" else "剧情或事件奖励",
                    [
                        detail(
                            "count",
                            "获得数量",
                            format_number(min(quantity_options))
                            + (
                                "～" + format_number(max(quantity_options))
                                if min(quantity_options) != max(quantity_options)
                                else ""
                            )
                            + " 份",
                        ),
                        detail(
                            "no-reward",
                            "随机结果",
                            "可能没有奖励" if 0 in quantity_options else None,
                        ),
                        detail(
                            "conditions",
                            "触发条件",
                            condition(value.get("Condition"))
                            if isinstance(value, dict)
                            else None,
                        ),
                    ],
                    [ref(asset, native)],
                )
    machine_names = crops["methods"]["machineNames"]
    for native, qualities in animals["routes"].items():
        for input_quality, routes in qualities.items():
            for route in routes:
                item = qualified_object_id(route["output"])
                steps = route["steps"]
                if item not in result or already_native(
                    steps,
                    native,
                    int(input_quality),
                    final_preserve=qualified_object_id(route["preserve"])
                    if route.get("preserve") is not None
                    else None,
                    animal=True,
                    no_fuels=not route["fuels"],
                ):
                    continue
                uncertain = declared_native(steps)
                add(
                    item,
                    "machine",
                    [
                        "animal-route",
                        native,
                        int(input_quality),
                        route["output"],
                        route["quality"],
                        [
                            [
                                step["machine"],
                                step.get("rule"),
                                step["input"],
                                step["count"],
                            ]
                            for step in steps
                        ],
                    ],
                    "加工："
                    + " → ".join(
                        machine_names.get(step["machine"], step["machine"])
                        for step in steps
                    ),
                    [
                        detail(
                            "input",
                            "主原料",
                            names.get(qualified_object_id(native), native)
                            + "（"
                            + quality_names[int(input_quality)]
                            + "） × "
                            + format_number(steps[0]["input"]),
                        ),
                        detail(
                            "output",
                            "产出",
                            "数量与资格待原生规则核实"
                            if uncertain
                            else names.get(item, route["output"])
                            + "（"
                            + quality_names[route["quality"]]
                            + "） × "
                            + format_number(route["amount"]),
                        ),
                        detail(
                            "verification",
                            "规则核对",
                            "该汇总路线尚未通过原生有序规则核对，不能据此保证当前口味的产出。"
                            if uncertain
                            else None,
                        ),
                        detail(
                            "fuels",
                            "额外必需材料",
                            "；".join(
                                names.get(qualified_object_id(fuel), fuel)
                                + " × "
                                + format_number(count)
                                for fuel, count in route["fuels"]
                            ),
                        ),
                        detail(
                            "time",
                            "加工耗时",
                            "；".join(
                                machine_names.get(step["machine"], step["machine"])
                                + "："
                                + _step_time(step)
                                for step in steps
                            ),
                        ),
                    ],
                    [
                        step["source"] + "#" + str(step.get("rule") or "")
                        for step in steps
                    ],
                    [
                        *route["contentPacks"],
                        packs.get(qualified_object_id(native), "V"),
                        *(
                            packs[qualified_object_id(fuel)]
                            for fuel, count in route["fuels"]
                        ),
                    ],
                    production=machine_production(
                        [
                            (
                                step["machine"],
                                step.get("rule"),
                                step.get(
                                    "outputQuality",
                                    route["quality"]
                                    if index == len(steps) - 1
                                    else None,
                                ),
                            )
                            for index, step in enumerate(steps)
                        ],
                        qualified_object_id(native),
                        steps[0]["input"],
                        item,
                        None if uncertain else route["amount"],
                        route["quality"],
                        [int(input_quality)],
                        route["fuels"],
                        status="unresolved" if uncertain else "exact",
                        output_preserve=qualified_object_id(route["preserve"])
                        if route.get("preserve") is not None
                        else None,
                    ),
                    source_machine_id=machine_reference(steps[-1]["machine"]),
                    output_variants=None
                    if uncertain
                    else [
                        dict(
                            quality=route["quality"],
                            preserve=qualified_object_id(route["preserve"])
                            if route.get("preserve") is not None
                            else None,
                        )
                    ],
                )
    for rows in result.values():
        rows.sort(key=lambda row: row["id"])
    return result
