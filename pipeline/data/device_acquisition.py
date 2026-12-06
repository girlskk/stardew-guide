"""根据采集的游戏资产核实公开设备获取方式。

提供各个在用设备的可复现学习和建造途径。读者的配方、好感度、
任务进度和已有设备通过明确条件表示。
"""

from __future__ import annotations

import json
import math
import re

from pipeline.data.guide_context import (
    IS_VANILLA,
    SOURCE_W,
    asset,
    current_asset_reference,
    read_evidence_with_reference,
    read_mod_source,
    require_acquisition_evidence,
)
from pipeline.data.public_evidence import evidence_ref, read_evidence_json

SKILLS = {
    "Farming": "耕种",
    "Foraging": "采集",
    "Fishing": "钓鱼",
    "Mining": "采矿",
    "Combat": "战斗",
}
CORN = "[CP] Cornucopia Artisan Machines"
SNS = "Sword & Sorcery/[CP] Sword & Sorcery"


def _wax_prerequisite():
    orders, order_source = read_evidence_with_reference("asset.game:Data/SpecialOrders")
    events, event_source = read_evidence_with_reference(
        "asset.game:Data/Events/JoshHouse"
    )
    labels, label_source = read_evidence_with_reference(
        "asset.game:Strings/SpecialOrderStrings.zh-CN"
    )
    order = orders["Evelyn"]
    require_acquisition_evidence(
        order["Requester"] == "Evelyn"
        and order["RequiredTags"] == "season_spring"
        and not order.get("Condition"),
        "Evelyn prerequisite order",
    )
    require_acquisition_evidence(order["Name"] == "[Evelyn_Name]", "Evelyn order title")
    require_acquisition_evidence(
        [
            (o["Type"], o["RequiredCount"], o["Data"]["AcceptedContextTags"])
            for o in order["Objectives"]
        ]
        == [("Collect", "12", "item_leek"), ("Donate", "12", "item_leek")],
        "Evelyn leek objectives",
    )
    require_acquisition_evidence(
        any(
            r["Type"] == "Mail" and r["Data"]["MailReceived"] == "georgeGifts"
            for r in order["Rewards"]
        ),
        "Evelyn order completion mail",
    )
    require_acquisition_evidence(
        "5837189/n georgeGifts" in events, "George gift-opening event"
    )
    text = (
        "前置：春季完成原版艾芙琳的“"
        + labels["Evelyn_Name"]
        + "”（任务期间收集并交付12根韭葱），随后在乔治家看过拆礼物剧情。"
    )
    return text, [
        order_source + "#Evelyn",
        event_source + "#5837189/n georgeGifts",
        label_source + "#Evelyn_Name",
    ]


def _entries(content, target):
    entries = {}
    for patch in content["Changes"]:
        if (
            patch.get("Action") == "EditData"
            and patch.get("Target") == target
            and "Entries" in patch
        ):
            for key, value in patch["Entries"].items():
                require_acquisition_evidence(
                    key not in entries, "duplicate unmerged entry " + target + "/" + key
                )
                entries[key] = value
    return entries


def _token(value, translations):
    match = re.fullmatch(r"\{\{i18n:\s*([^{}]+?)\s*\}\}", value)
    require_acquisition_evidence(
        match is not None and match[1] in translations,
        "missing localized entry " + value,
    )
    return translations[match[1]]


def _recipes():
    by_output = {}
    for key, value in asset("Data/CraftingRecipes").items():
        fields = value.split("/")
        if len(fields) < 5 or fields[3].lower() != "true":
            continue
        output = fields[2].split()[0].removeprefix("(BC)")
        ingredients = fields[0].split()
        require_acquisition_evidence(
            len(ingredients) % 2 == 0, "ingredient pairs for " + key
        )
        materials = [
            (ingredients[i], int(ingredients[i + 1]))
            for i in range(0, len(ingredients), 2)
        ]
        by_output.setdefault(output, []).append(
            {"key": key, "materials": materials, "unlock": fields[4]}
        )
    return by_output


def _materials(data, ingredients):
    names = []
    for item, count in ingredients:
        is_machine = item.startswith("(BC)")
        item_id = re.sub(r"^\([^)]+\)", "", item)
        pool = data["machines"] if is_machine else data["objects"]
        require_acquisition_evidence(item_id in pool, "material label " + item)
        name = pool[item_id][0] if is_machine else pool[item_id]["name"]
        names.append(name + "×" + str(count))
    return "、".join(names)


def _recipe_by_key(recipes, key):
    matches = [recipe for recipe in recipes if recipe["key"] == key]
    require_acquisition_evidence(len(matches) == 1, "recipe key " + key)
    return matches[0]


def _shop_recipe_price(shop, offer):
    require_acquisition_evidence(
        shop["Currency"] == 0 and not offer.get("TradeItemId"), "recipe gold purchase"
    )
    require_acquisition_evidence(
        not offer.get("PriceModifiers") and not offer.get("ApplyProfitMargins"),
        "recipe item price modifiers",
    )
    require_acquisition_evidence(
        not shop.get("ApplyProfitMargins"), "recipe shop profit margins"
    )
    price = offer["Price"]
    require_acquisition_evidence(price > 0, "explicit recipe price")
    if not offer.get("IgnoreShopPriceModifiers", False):
        require_acquisition_evidence(
            shop.get("PriceModifierMode") in ("Stack", 0), "shop price modifier mode"
        )
        for modifier in shop.get("PriceModifiers") or []:
            require_acquisition_evidence(
                not modifier.get("Condition") and not modifier.get("RandomAmount"),
                "conditional recipe price modifier",
            )
            method, amount = modifier["Modification"], modifier["Amount"]
            if method in ("Multiply", 2):
                price *= amount
            elif method in ("Add", 0):
                price += amount
            else:
                raise ValueError(
                    "Unsupported recipe price modification: " + str(method)
                )
    return math.floor(price)


def _material_detail(data, materials, include_materials):
    return (
        "\n制作材料：" + _materials(data, materials) + "。" if include_materials else ""
    )


def _cornucopia_acquisition(data, recipes, *, include_materials):
    orders, order_source = read_mod_source(CORN + "/data/specialorders.json")
    events, event_source = read_mod_source(CORN + "/data/events.json")
    letters, letter_source = read_mod_source(CORN + "/data/letters.json")
    translations, translation_source = read_mod_source(CORN + "/i18n/zh.json")
    orders = _entries(orders, "Data/SpecialOrders")
    letters = _entries(letters, "Data/Mail")
    specs = {
        "Cornucopia_Alembic": (
            "Emily",
            "艾米丽",
            "!season_winter",
            "HaleyHouse",
            "艾米丽和海莉的家",
            "_OilsEssential",
        ),
        "Cornucopia_YogurtJar": (
            "Marnie",
            "玛妮",
            "",
            "AnimalShop",
            "玛妮的牧场",
            "_CulturedYogurt",
        ),
        "Cornucopia_DeluxeSmoker": ("Gus", "格斯", "", None, None, None),
        "Cornucopia_WaxBarrel": (
            "George",
            "乔治",
            "event_5837189, !season_winter",
            "JoshHouse",
            "乔治和艾芙琳的家",
            "_GiftsForEvelyn",
        ),
    }
    result = {}
    for machine, (
        npc_id,
        npc_name,
        tags,
        place,
        place_name,
        event_suffix,
    ) in specs.items():
        key = "Cornucopia.ArtisanMachines_" + machine.removeprefix("Cornucopia_")
        order = orders[key]
        require_acquisition_evidence(
            order["Requester"] == npc_id
            and order.get("RequiredTags", "") == tags
            and not order.get("Condition"),
            "order prerequisites " + key,
        )
        title = _token(order["Name"], translations)
        recipe = _recipe_by_key(recipes[machine], machine)
        require_acquisition_evidence(
            recipe["unlock"] in ("", "null"), "special-order recipe " + machine
        )
        letter_key = key + "Recipe"
        letter = _token(letters[letter_key], translations)
        require_acquisition_evidence(
            "%item craftingRecipe " + recipe["key"] + " %%" in letter,
            "recipe letter " + letter_key,
        )
        rewards = [
            reward["Data"]["MailReceived"]
            for reward in order["Rewards"]
            if reward["Type"] == "Mail"
        ]
        sources = [
            order_source + "#" + key,
            letter_source + "#" + letter_key,
            translation_source,
            current_asset_reference("Data/CraftingRecipes", recipe["key"]),
        ]
        if place:
            require_acquisition_evidence(key in rewards, "order completion mail " + key)
            choices = [
                (event, script)
                for event, script in _entries(events, "Data/Events/" + place).items()
                if event.split("/")[0].endswith(event_suffix)
            ]
            require_acquisition_evidence(len(choices) == 1, "follow-up event " + key)
            event, script = choices[0]
            require_acquisition_evidence(
                event.split("/")[1:] == ["LocalMail " + key],
                "follow-up event conditions " + key,
            )
            require_acquisition_evidence(
                "/action AddMail Current " + letter_key + " tomorrow" in script,
                "follow-up recipe mail " + key,
            )
            summary = npc_name + "特别订单＋后续剧情"
            detail = (
                "获取：在特别订单板接取并完成“"
                + title
                + "”，随后进入"
                + place_name
                + "观看后续剧情，次日来信赠送配方。"
            )
            sources.append(event_source + "#" + event)
        else:
            require_acquisition_evidence(
                letter_key in rewards, "direct recipe mail " + key
            )
            objective = order["Objectives"]
            require_acquisition_evidence(
                len(objective) == 1
                and objective[0]["Type"] == "Ship"
                and objective[0]["RequiredCount"] == "25"
                and objective[0]["Data"]["AcceptedContextTags"] == "id_o_smokedfish",
                "smoked-fish order objective",
            )
            summary = npc_name + "特别订单奖励配方"
            detail = (
                "获取：在特别订单板接取“"
                + title
                + "”，按任务要求出货25条熏鱼；完成后通过奖励信取得配方。"
            )
        if machine == "Cornucopia_Alembic":
            detail += "\n任务条件：订单不在冬季出现，需交付15朵订单指定的当季花朵。"
            objective = order["Objectives"]
            require_acquisition_evidence(
                len(objective) == 1
                and objective[0]["Type"] == "Donate"
                and objective[0]["RequiredCount"] == "15",
                "flower order objective",
            )
        elif machine == "Cornucopia_YogurtJar":
            require_acquisition_evidence(
                [
                    (o["Type"], o["RequiredCount"], o["Data"]["AcceptedContextTags"])
                    for o in order["Objectives"]
                ]
                == [
                    ("Collect", "50", "category_milk"),
                    ("Donate", "50", "category_milk"),
                ],
                "milk order objectives",
            )
            detail += "\n任务条件：任务期间收集50份奶，并放入玛妮牧场的任务冰箱。"
        elif machine == "Cornucopia_WaxBarrel":
            prerequisite, prerequisite_sources = _wax_prerequisite()
            detail += (
                "\n"
                + prerequisite
                + "\n任务条件：乔治的这个订单不在冬季出现；需按订单收集并交付花朵、浆果，启用香草扩展时还包含香草。"
            )
            sources += prerequisite_sources
        detail += _material_detail(data, recipe["materials"], include_materials)
        result[machine] = {"summary": summary, "detail": detail, "sources": sources}
    return result


def _sns_acquisition(data, recipes, *, include_materials):
    machine = "DN.SnS_oldfashionedfermenter"
    content, source = read_mod_source(SNS + "/Data/Events/EventsData_Ch4.json")
    choices = [
        (key, script)
        for key, script in _entries(content, "Data/Events/EastScarp_LionsMane").items()
        if key.startswith("SnS.Ch4.Cirrus.1/")
    ]
    require_acquisition_evidence(len(choices) == 1, "SnS fermenter teaching event")
    key, script = choices[0]
    require_acquisition_evidence(
        key == "SnS.Ch4.Cirrus.1/e SnS.Ch4.Roslin.3/f Cirrus 2500/t 800 2200/F",
        "SnS teaching requirements",
    )
    action = "MarkCraftingRecipeKnown Current {{ModID}}_oldfashionedfermenter"
    require_acquisition_evidence(
        "/action " + action in script and "/setSkipActions " + action in script,
        "SnS teaching reward",
    )
    recipe = _recipe_by_key(recipes[machine], machine)
    require_acquisition_evidence(
        recipe["unlock"] == "null", "SnS recipe learning method"
    )
    labels, label_source = read_mod_source(SNS + "/i18n/zh/zh.json")
    cirrus, roslin = labels["Core.Cirrus.Name"], labels["Core.Roslin.Name"]
    return {
        "summary": "SnS 第4章" + cirrus + "教学",
        "detail": "获取："
        + cirrus
        + "的姜汁啤酒教学剧情直接解锁配方，跳过剧情也会解锁。\n前提：先看过"
        + roslin
        + "第4章第3段剧情，与"
        + cirrus
        + "达到10心；非节日的08:00–22:00进入狮鬃酒馆。"
        + _material_detail(data, recipe["materials"], include_materials),
        "sources": [
            source + "#" + key,
            label_source + "#Core.Cirrus.Name,Core.Roslin.Name",
            current_asset_reference("Data/CraftingRecipes", recipe["key"]),
        ],
    }


def _dehydrator_alternative(data, recipes, *, include_materials):
    content, source = read_mod_source(CORN + "/data/letters.json")
    labels, label_source = read_mod_source(CORN + "/i18n/zh.json")
    key = "Cornucopia.ArtisanMachines_PierreDehydratorAlternate"
    triggers = _entries(content, "Data/TriggerActions")
    trigger = triggers["Cornucopia.ArtisanMachines_SendPierreDehydratorAlternate"]
    require_acquisition_evidence(
        trigger["Trigger"] == "DayEnding"
        and trigger["Condition"] == "PLAYER_HAS_CRAFTING_RECIPE Current Dehydrator"
        and trigger["Action"] == "AddMail Current " + key + " tomorrow",
        "alternate dehydrator recipe trigger",
    )
    letter = _token(_entries(content, "Data/Mail")[key], labels)
    match = re.search(r"%item craftingRecipe (\S+) %%", letter)
    require_acquisition_evidence(
        match is not None, "alternate dehydrator recipe letter"
    )
    recipe = _recipe_by_key(recipes, match[1])
    text = (
        "\nMod 替代配方：学会标准烘干机配方后，次日皮埃尔来信赠送晾晒架改造配方。"
        + (
            "替代材料：" + _materials(data, recipe["materials"]) + "。"
            if include_materials
            else ""
        )
    )
    return text, [
        source + "#" + key,
        label_source + "#Mail_PierreDehydratorAlternate",
        current_asset_reference("Data/CraftingRecipes", recipe["key"]),
    ]


def _native_equipment_sources():
    """原生成员及资产来自共用的公开证据索引。"""

    def captured(identity):
        key = (
            identity
            if identity == "equipment.acquisition.semantic"
            else "asset.game:" + identity
        )
        return read_evidence_json(SOURCE_W, key), evidence_ref(SOURCE_W, key)

    semantics, semantic_path = captured("equipment.acquisition.semantic")
    require_acquisition_evidence(
        semantics["assemblyVersion"] == "1.6.15.24356",
        "native equipment methods version",
    )
    methods = {row["id"]: row for row in semantics["methods"]}

    def method(identity, *tokens):
        require_acquisition_evidence(
            identity in methods, "equipment method " + identity
        )
        text = "\n".join(
            row["opcode"] + " " + str(row["operand"] or "")
            for row in methods[identity]["instructions"]
        )
        require_acquisition_evidence(
            all(token in text for token in tokens),
            "equipment native branch " + identity,
        )
        return semantic_path + "#" + identity

    return captured, method, semantics


def _native_recipe_acquisitions(machines, recipes, data, *, include_materials):
    """依据明确的原生学习方式。旧 l2 或 null 标记不提供来源。"""
    captured, method, _ = _native_equipment_sources()
    values = {}

    def learning(machine, recipe_id, kind, label, refs):
        if machine not in machines:
            return
        recipe = _recipe_by_key(recipes[machine], recipe_id)
        require_acquisition_evidence(
            recipe["unlock"] in ("l 2", "null"),
            "native special recipe token " + recipe_id,
        )
        refs = list(
            dict.fromkeys(
                [current_asset_reference("Data/CraftingRecipes", recipe_id), *refs]
            )
        )
        values[machine] = dict(
            summary=label,
            detail=label
            + _material_detail(data, recipe["materials"], include_materials),
            sources=refs,
            recipeUnlocks={recipe_id: dict(kind=kind, label=label, sourceRefs=refs)},
        )

    farms, farm_ref = captured("Data/Events/Farm")
    furnace_event = "992553/t 600 1130/n copperFound"
    require_acquisition_evidence(
        "/addCraftingRecipe Furnace/" in farms[furnace_event],
        "native furnace teaching event",
    )
    copper_ref = method(
        "StardewValley.Farmer::OnItemReceived",
        "copperFound",
        "get_CopperFound",
        "addMailForTomorrow",
    )
    command_ref = method(
        "StardewValley.Event/DefaultCommands::AddCraftingRecipe",
        "craftingRecipes",
        "TryAdd",
    )
    learning(
        "13",
        "Furnace",
        "event",
        "取得铜矿石后，次日起06:00–11:30在农场触发克林特赠送熔炉蓝图的剧情，学会配方。",
        [farm_ref + "#" + furnace_event, copper_ref, command_ref],
    )
    house_ref = method(
        "StardewValley.Locations.FarmHouse::setMapForUpgradeLevel",
        "ldc.i4.3",
        "AddCellarTiles",
        "ldstr Cask",
        "craftingRecipes",
        "TryAdd",
    )
    learning(
        "163",
        "Cask",
        "house-upgrade",
        "农舍升级至第3级、开放地窖时学会木桶配方。",
        [house_ref],
    )

    orders, order_ref = read_evidence_with_reference("asset.game:Data/SpecialOrders")
    labels, label_ref = read_evidence_with_reference(
        "asset.game:Strings/SpecialOrderStrings.zh-CN"
    )
    letters, letter_ref = read_evidence_with_reference("asset.game:Data/mail")
    for machine, recipe_id, order_id, mail_id, objectives in (
        ("182", "Geode Crusher", "Clint", "ClintReward", [("Slay", "50")]),
        (
            "231",
            "Solar Panel",
            "Caroline",
            "carolineSO",
            [("Collect", "100"), ("Ship", "100")],
        ),
        (
            "90",
            "Bone Mill",
            "Gunther",
            "guntherBones",
            [("Collect", "100"), ("Donate", "100")],
        ),
    ):
        order = orders[order_id]
        require_acquisition_evidence(
            order["Requester"] == order_id
            and order["Name"] == "[" + order_id + "_Name]",
            "native recipe order identity " + order_id,
        )
        require_acquisition_evidence(
            [(row["Type"], row["RequiredCount"]) for row in order["Objectives"]]
            == objectives,
            "native recipe order objectives " + order_id,
        )
        require_acquisition_evidence(
            any(
                row["Type"] == "Mail"
                and row["Data"]["MailReceived"] == mail_id
                and row["Data"]["NoLetter"] == "false"
                for row in order["Rewards"]
            ),
            "native recipe order mail " + mail_id,
        )
        require_acquisition_evidence(
            "%item craftingRecipe " + recipe_id.replace(" ", "_") + " %%"
            in letters[mail_id],
            "native recipe letter " + recipe_id,
        )
        title = labels[order_id + "_Name"]
        learning(
            machine,
            recipe_id,
            "special-order",
            "完成“" + title + "”特别订单后，从委托人的奖励信学习配方。",
            [
                order_ref + "#" + order_id,
                label_ref + "#" + order_id + "_Name",
                letter_ref + "#" + mail_id,
            ],
        )

    mastery_ctor = method(
        "StardewValley.Menus.MasteryTrackerMenu::.ctor",
        "ldstr Heavy Furnace",
        "ldstr Anvil",
        "getCurrentMasteryLevel",
        "masteryLevelsSpent",
    )
    mastery_claim = method(
        "StardewValley.Menus.MasteryTrackerMenu::claimReward",
        "myAlternateID",
        "craftingRecipes",
        "TryAdd",
        "masteryLevelsSpent",
    )
    mastery_click = method(
        "StardewValley.Menus.MasteryTrackerMenu::receiveLeftClick", "claimReward"
    )
    skill_ref = method(
        "StardewValley.Farmer::GetUnmodifiedSkillLevel",
        "farmingLevel",
        "fishingLevel",
        "foragingLevel",
        "miningLevel",
        "combatLevel",
    )
    for machine, recipe_id, skill_name in [
        ("Anvil", "Anvil", "战斗"),
        ("HeavyFurnace", "Heavy Furnace", "采矿"),
    ]:
        learning(
            machine,
            recipe_id,
            "mastery",
            "在精通洞穴消耗1个未花费精通点，首次领取"
            + skill_name
            + "精通奖励时学会配方。",
            [mastery_ctor, mastery_claim, mastery_click, skill_ref],
        )

    locations, location_ref = captured("Strings/Locations")
    require_acquisition_evidence(
        "/addCraftingRecipe Ostrich Incubator/" in locations["FieldOfficeFinale"]
        and "/addMailReceived fieldOfficeFinale/" in locations["FieldOfficeFinale"],
        "native field office recipe finale",
    )
    office_ref = method(
        "StardewValley.Locations.IslandFieldOffice::resetLocalState",
        "fieldOfficeFinale",
        "isRangeAllTrue",
        "plantsRestoredRight",
        "plantsRestoredLeft",
    )
    survey_ref = method(
        "StardewValley.Locations.IslandFieldOffice::answerDialogueAction",
        "fieldOfficeFinale",
        "isRangeAllTrue",
        "plantsRestoredRight",
        "plantsRestoredLeft",
    )
    finale_ref = method(
        "StardewValley.Locations.IslandFieldOffice::_StartFinaleEvent",
        "Strings\\Locations:FieldOfficeFinale",
        "startEvent",
    )
    learning(
        "254",
        "Ostrich Incubator",
        "event",
        "完成姜岛办事处的全部化石捐赠和两项岛屿调查，触发蜗牛教授的完成剧情时学会配方。",
        [
            location_ref + "#FieldOfficeFinale",
            office_ref,
            survey_ref,
            finale_ref,
            command_ref,
        ],
    )
    return values


def wood_chipper_quote(offer, shop, big_craftables):
    """BC211 的明确原生 salePrice 回退。未知查询仍为未知。"""
    from pipeline.data.guide_context import read_semantic_text, semantic_source_ref
    from pipeline.domain.crops.shop_prices import offer_price

    require_acquisition_evidence(
        offer.get("ItemId") == "(BC)211"
        and offer.get("Price") == -1
        and not offer.get("IsRecipe")
        and not offer.get("RandomItemId")
        and not offer.get("UseObjectDataPrice")
        and offer.get("Quality", -1) in (-1, 0)
        and not offer.get("QualityModifiers")
        and not offer.get("ApplyProfitMargins")
        and not shop.get("ApplyProfitMargins")
        and shop["Currency"] == 0,
        "native unmodified wood chipper price scope",
    )
    _, method, _ = _native_equipment_sources()
    native_ref = method(
        "StardewValley.Internal.ShopBuilder::GetBasePrice",
        "get_Price",
        "salePrice",
        "useObjectDataPrice",
    )
    code = read_semantic_text("game.object")
    require_acquisition_evidence(
        "public override int salePrice(bool ignoreProfitMargins = false)" in code
        and "price.Value * 2" in code
        and "quality.Value * 0.25f" in code,
        "native ordinary Object salePrice fallback",
    )
    price = big_craftables["211"]["Price"]
    require_acquisition_evidence(
        type(price) is int and price > 0, "native wood chipper object price"
    )
    return offer_price(price * 2, offer, shop), [
        current_asset_reference("Data/BigCraftables", "211"),
        native_ref,
        semantic_source_ref("game.object", "salePrice"),
    ]


def _native_reward_acquisitions(machines):
    """适配范围明确的同版本原生方法和资产，无需读取玩家存档。"""
    from pipeline.data.guide_context import read_semantic_text, semantic_source_ref

    captured, method, semantics = _native_equipment_sources()

    def channel(
        identity,
        kind,
        label,
        text,
        refs,
        *,
        conditions=(),
        location=None,
        movable=None,
        cost=None,
    ):
        return dict(
            id=identity,
            kind=kind,
            label=label,
            conditionText=text,
            conditions=list(conditions),
            locationId=location,
            movable=movable,
            cost=cost,
            sourceRefs=refs,
        )

    values = {}
    towns, town_path = captured("Data/Events/Town")
    joja_key = "502261/J/w sunny/H"
    require_acquisition_evidence(
        joja_key in towns and "/awardFestivalPrize joja/" in towns[joja_key],
        "Joja completion event reward",
    )
    joja_ref = method(
        "StardewValley.Event/DefaultCommands::AwardFestivalPrize",
        "ldstr joja",
        "ldstr (BC)117",
        "addItemByMenuIfNecessary",
    )
    values["117"] = [
        channel(
            "event:502261:joja",
            "event-reward",
            "Joja社区发展工程完成奖励",
            "完成Joja社区发展工程后，在晴天触发镇上的Joja庆典并领取汽水机。",
            [town_path + "#" + joja_key, joja_ref],
            conditions=[joja_key],
            location="Town",
        )
    ]

    farms, farm_path = captured("Data/Events/Farm")
    cave_key = "65/m 25000/t 600 1200/H"
    require_acquisition_evidence(
        cave_key in farms and "/cave/" in farms[cave_key], "Demetrius cave choice event"
    )
    cave_ref = method(
        "StardewValley.Locations.FarmCave::setUpMushroomHouse",
        "ldstr (BC)128",
        "StardewValley.Object::fragility",
        "ldc.i4.2",
    )
    require_acquisition_evidence(
        [4, 0, 0, 0, 6, 0, 0, 0, 8, 0, 0, 0]
        in semantics["referencedFieldInitialBytes"].values(),
        "mushroom fixture positions",
    )
    values["128"] = [
        channel(
            "location-fixture:FarmCave:128",
            "location-fixture",
            "农场蘑菇洞附属设施",
            "在德米特里厄斯的农场洞穴选择事件中选择蘑菇，洞内会设置6个蘑菇盒子；它们是地点附属设施，不能作为设备成品领取。",
            [farm_path + "#" + cave_key, cave_ref],
            conditions=[cave_key],
            location="FarmCave",
            movable=False,
        )
    ]

    location_source = read_semantic_text("game.game-location")
    require_acquisition_evidence(
        'case "ClubSeller_I\'ll":' in location_source
        and "Game1.player.Money >= 1000000" in location_source
        and "Game1.player.Money -= 1000000" in location_source
        and 'ItemRegistry.Create("(BC)127")' in location_source,
        "casino fortune statue purchase",
    )
    values["127"] = [
        channel(
            "interaction:ClubSeller:127",
            "purchase",
            "赌场商人购买",
            "进入赌场后，与出售雕像的商人交谈购买；费用使用金币，不是齐币。",
            [
                semantic_source_ref(
                    "game.game-location", "answerDialogueAction:ClubSeller_I'll"
                )
            ],
            conditions=["ClubSeller_I'll"],
            location="Club",
            cost=dict(currencyId=0, amount=1000000, itemId=None, itemLabel=None),
        )
    ]

    shrine_ref = method(
        "StardewValley.Farm::checkAction",
        "StardewValley.Farm::grandpaScore",
        "ldc.i4.4",
        "ldstr (BC)160",
        "Utility::doesItemExistAnywhere",
        "grandpaStatueCallback",
    )
    values["160"] = [
        channel(
            "interaction:GrandpaShrine:160",
            "interaction",
            "爷爷神龛领取／遗失后重领",
            "爷爷评价达到四烛，并且游戏存档中已不存在完美雕像时，与农场的爷爷神龛互动领取；遗失后满足相同条件可重领。",
            [shrine_ref],
            conditions=["grandpaScore>=4", "!doesItemExistAnywhere:(BC)160"],
            location="Farm",
        )
    ]

    perfection_ref = method(
        "StardewValley.GameLocation::ShowQiCat",
        "Game1::get_MasterPlayer",
        "ldstr Farm_Eternal",
        "ldstr GotPerfectionStatue",
        "ldstr (BC)280",
    )
    method(
        "StardewValley.Game1::UpdateFarmPerfection",
        "StardewValley.FarmerTeam::farmPerfect",
        "hasFinishedJojaRoute",
    )
    method(
        "StardewValley.Game1/<>c::<UpdateFarmPerfection>b__786_0", "ldstr Farm_Eternal"
    )
    require_acquisition_evidence(
        'case "QiCat":' in location_source and "ShowQiCat();" in location_source,
        "Qi tracker interaction",
    )
    values["280"] = [
        channel(
            "interaction:QiCat:280",
            "interaction",
            "完美度奖励领取",
            (
                "主机记录已达成农场完美并触发完成提示，且尚未记录领取时，"
                "与齐先生核桃房的完美度追踪器互动领取真正完美的雕像。首次领取记录由主机保存，"
                "联机共享全农场一次领取；遗失后的补购是另一条渠道。"
            ),
            [
                perfection_ref,
                semantic_source_ref("game.game-location", "performAction:QiCat"),
            ],
            conditions=[
                "host-mail-received:Farm_Eternal",
                "host-mail-not-received:GotPerfectionStatue",
            ],
            location="QiNutRoom",
        )
    ]

    orders, order_path = read_evidence_with_reference("asset.game:Data/SpecialOrders")
    order = orders["Evelyn"]
    require_acquisition_evidence(
        order["RequiredTags"] == "season_spring"
        and [
            (o["Type"], o["RequiredCount"], o["Data"]["AcceptedContextTags"])
            for o in order["Objectives"]
        ]
        == [("Collect", "12", "item_leek"), ("Donate", "12", "item_leek")]
        and any(
            r["Type"] == "Mail" and r["Data"]["MailReceived"] == "georgeGifts"
            for r in order["Rewards"]
        ),
        "coffee order reward",
    )
    mail = asset("Data/mail")
    require_acquisition_evidence(
        "%item id (BC)246 %%" in mail["georgeGifts"], "coffee mail attachment"
    )
    mail_path = current_asset_reference("Data/mail", "")
    values["246"] = [
        channel(
            "quest-mail:Evelyn:georgeGifts:246",
            "quest-mail",
            "艾芙琳特别订单奖励邮件",
            "春季接受“给乔治的礼物”，在订单期间收集12根韭葱并放入艾芙琳厨房的收货点；完成后奖励邮件附送咖啡机。乔治家的拆礼物演出不是领取咖啡机的条件。",
            [order_path + "#Evelyn", mail_path + "#georgeGifts"],
            conditions=["season_spring", "SpecialOrder:Evelyn", "georgeGifts"],
            location="JoshHouse",
        )
    ]

    lost, lost_path = captured("Data/LostItemsShop")
    lost_ref = method(
        "StardewValley.Locations.Woods::ResetLostItemsShop",
        "RequireMailReceived",
        "RequireEventSeen",
        "itemsInSave",
        "sub",
    )
    method(
        "StardewValley.Locations.Woods/<>c__DisplayClass10_0::<ResetLostItemsShop>b__0",
        "itemsInSave",
    )
    offers = [
        row
        for row in asset("Data/Shops")["LostItems"]["Items"]
        if row.get("ItemId") == "LOST_UNIQUE_ITEMS"
    ]
    require_acquisition_evidence(
        len(offers) == 1 and offers[0]["Price"] == 10000, "lost items shop native quote"
    )
    for mid, expected_mail, expected_event, condition_label in (
        ("117", None, "502261", "已经看过原版Joja庆典"),
        ("246", "georgeGifts", None, "已经收到艾芙琳的订单奖励邮件"),
        ("280", "GotPerfectionStatue", None, "已经领取过真正完美的雕像"),
    ):
        matches = [row for row in lost if row["ItemId"] == "(BC)" + mid]
        require_acquisition_evidence(
            len(matches) == 1
            and matches[0]["RequireMailReceived"] == expected_mail
            and matches[0]["RequireEventSeen"] == expected_event,
            "lost equipment eligibility " + mid,
        )
        row = matches[0]
        values[mid].append(
            channel(
                "replacement:LostItems:" + row["Id"],
                "replacement",
                "遗失物品商店补购",
                condition_label
                + "后，遗失物品商店按全体玩家的领取资格数减去存档中现有物品数量补足缺额；只有存在缺额时才供货。",
                [
                    lost_path + "#" + row["Id"],
                    lost_ref,
                    current_asset_reference(
                        "Data/Shops", "LostItems/" + offers[0]["Id"]
                    ),
                ],
                conditions=[
                    value
                    for value in (
                        expected_mail,
                        expected_event,
                        "eligibleCount>itemsInSave",
                    )
                    if value
                ],
                location="Woods",
                cost=dict(currencyId=0, amount=10000, itemId=None, itemLabel=None),
            )
        )

    if not IS_VANILLA:
        es = "East Scarp REMASTERED/East Scarp NPCs"
        content, es_path = read_mod_source(es + "/assets/Data/SpecialOrders.json")
        es_order = _entries(content, "Data/SpecialOrders")[
            "EastScarp.SpecialOrders.JojaCola"
        ]
        es_mail = _entries(content, "Data/Mail")["EastScarp.SpecialOrders.JojaCola"]
        require_acquisition_evidence(
            es_order["Requester"] == "Juliet"
            and es_order["Repeatable"] == "true"
            and es_order["Objectives"][0]["RequiredCount"] == "50"
            and es_order["Objectives"][0]["Data"]["AcceptedContextTags"]
            == "item_joja_cola"
            and "%item bigobject 117 %%" in es_mail
            and "%item bigobject 117 %%" in mail["EastScarp.SpecialOrders.JojaCola"],
            "East Scarp soda reward",
        )
        values["117"].append(
            channel(
                "quest-mail:EastScarp.SpecialOrders.JojaCola:117",
                "quest-mail",
                "东斯卡普Joja订单奖励邮件",
                (
                    "启用东斯卡普特别订单时，可接受Juliet的Joja可乐订单；"
                    "赠送50份Joja可乐后，奖励邮件附送汽水机。订单可重复。仅通过此订单取得设备，"
                    "不等于满足原版Joja庆典的遗失补购资格。"
                ),
                [
                    es_path + "#EastScarp.SpecialOrders.JojaCola",
                    mail_path + "#EastScarp.SpecialOrders.JojaCola",
                ],
                conditions=[
                    "EnableSpecialOrders=true",
                    "EastScarp.SpecialOrders.JojaCola",
                ],
            )
        )
    return {
        mid: dict(
            coverage="known",
            channels=channels,
            summary="／".join(row["label"] for row in channels),
            detail="\n".join(row["conditionText"] for row in channels),
            sources=list(
                dict.fromkeys(ref for row in channels for ref in row["sourceRefs"])
            ),
        )
        for mid, channels in values.items()
        if mid in machines
    }


def build(data, *, machine_ids=None, include_materials=True):
    """为实际启用的路线返回按设备 ID 索引的获取说明。"""
    require_acquisition_evidence(
        (data.get("profile") == "vanilla") == IS_VANILLA, "data/profile mismatch"
    )
    machines = (
        {
            machine
            for routes in data["routes"].values()
            for route in routes
            if not route["disabled"]
            for machine in route["machines"]
        }
        if machine_ids is None
        else set(machine_ids)
    )
    require_acquisition_evidence(
        all(isinstance(mid, str) and mid for mid in machines),
        "explicit machine identities",
    )
    # 制作材料本身可能是销售路线目录之外的生产设备，例如高级蚯蚓箱需要蚯蚓箱。
    # 按 ID 关联当前的原生实体，并保留已经采用的当前展示名称。
    craftables = asset("Data/BigCraftables")
    strings = asset("Strings/BigCraftables.zh-CN")
    material_machines = {}
    for mid, row in craftables.items():
        label = row.get("DisplayName") or row.get("Name")
        match = re.fullmatch(
            r"\[LocalizedText Strings[\\/]BigCraftables:([^\]]+)\]", label or ""
        )
        if match:
            require_acquisition_evidence(
                match[1] in strings, "material translation " + mid
            )
            label = strings[match[1]]
        require_acquisition_evidence(
            isinstance(label, str)
            and label
            and "[LocalizedText " not in label
            and "{{i18n:" not in label,
            "material native label " + mid,
        )
        material_machines[mid] = (label, row.get("Name"))
    data = {**data, "machines": {**material_machines, **data["machines"]}}
    recipes = _recipes()
    result = {}
    verified = set()
    objects = asset("Data/Objects")
    for machine in sorted(machines):
        if machine == "101":
            buildings = asset("Data/Buildings")
            sources = []
            for bid in ("Big Coop", "Deluxe Coop"):
                matches = [
                    row
                    for row in buildings[bid].get("IndoorItems") or []
                    if row.get("Id") == "Default_Incubator"
                ]
                require_acquisition_evidence(
                    len(matches) == 1
                    and matches[0].get("ItemId") == "(BC)101"
                    and matches[0].get("Indestructible") is True,
                    "built-in incubator " + bid,
                )
                sources.append(
                    current_asset_reference(
                        "Data/Buildings", bid + "/IndoorItems/Default_Incubator"
                    )
                )
            result[machine] = {
                "summary": "大鸡舍／豪华鸡舍自带孵化器，无需单独制作",
                "detail": "获取：将鸡舍升级为大鸡舍或豪华鸡舍后，室内自带孵化器。它是建筑附带设施，无独立制作配方，也无需购买单独的设备成品。",
                "sources": sources,
            }
            verified.add(machine)
            continue
        if machine == "Mill":
            building = asset("Data/Buildings")["Mill"]
            require_acquisition_evidence(
                building["Builder"] == "Robin"
                and not building["BuildCondition"]
                and not building["BuildingToUpgrade"],
                "mill construction",
            )
            materials = [
                (item["ItemId"], item["Amount"]) for item in building["BuildMaterials"]
            ]
            result[machine] = {
                "summary": "罗宾建造磨坊：" + f"{building['BuildCost']:,}g",
                "detail": "获取：在罗宾的木匠商店选择建造磨坊；它是建筑，无需学习制作配方。"
                + (
                    "\n建造花费："
                    + f"{building['BuildCost']:,}g"
                    + "及"
                    + _materials(data, materials)
                    + "。\n建造耗时："
                    + str(building["BuildDays"])
                    + "天。"
                    if include_materials
                    else ""
                ),
                "sources": [current_asset_reference("Data/Buildings", "Mill")],
            }
            verified.add(machine)
            continue
        candidates = recipes.get(machine, [])
        if not candidates:
            offers = [
                (shop_id, offer)
                for shop_id, shop in asset("Data/Shops").items()
                for offer in shop.get("Items") or []
                if (
                    offer.get("ItemId") == "(BC)" + machine
                    or offer.get("ItemId") == machine
                    and machine not in objects
                )
                and not offer.get("IsRecipe")
            ]
            result[machine] = (
                {
                    "summary": "商店购买设备成品",
                    "detail": "可在商店购买设备成品，商店与供货条件见购买条目。",
                    "sources": [
                        current_asset_reference(
                            "Data/Shops", shop_id + "/" + offer["Id"]
                        )
                        for shop_id, offer in offers
                    ],
                }
                if offers
                else {
                    "summary": "获取方式待补充",
                    "detail": "获取方式待补充。",
                    "sources": [current_asset_reference("Data/BigCraftables", machine)],
                }
            )
            if offers:
                verified.add(machine)
            continue
        skills = [
            (
                recipe,
                re.fullmatch(
                    r"(?:s )?(Farming|Foraging|Fishing|Mining|Combat) (\d+)",
                    recipe["unlock"],
                ),
            )
            for recipe in candidates
        ]
        skills = [(recipe, skill) for recipe, skill in skills if skill]
        if skills:
            require_acquisition_evidence(
                len(skills) == 1, "multiple skill recipes for " + machine
            )
            recipe, skill = skills[0]
            summary = SKILLS[skill[1]] + skill[2] + "级配方"
            result[machine] = {
                "summary": summary,
                "detail": "获取：达到"
                + SKILLS[skill[1]]
                + skill[2]
                + "级后学习制作配方。"
                + _material_detail(data, recipe["materials"], include_materials),
                "sources": [
                    current_asset_reference("Data/CraftingRecipes", recipe["key"])
                ],
            }
            verified.add(machine)
        elif machine in ("Dehydrator", "FishSmoker"):
            recipe = _recipe_by_key(
                candidates, "Dehydrator" if machine == "Dehydrator" else "Fish Smoker"
            )
            shop_id, shop_name = (
                ("SeedShop", "皮埃尔杂货店")
                if machine == "Dehydrator"
                else ("FishShop", "威利的鱼店")
            )
            shop = asset("Data/Shops")[shop_id]
            offers = [
                offer
                for offer in shop["Items"]
                if offer.get("ItemId") == "(BC)" + machine and offer.get("IsRecipe")
            ]
            require_acquisition_evidence(
                len(offers) == 1, "native machine recipe offer " + machine
            )
            offer = offers[0]
            if machine == "Dehydrator":
                require_acquisition_evidence(
                    offer["Condition"]
                    == "!PLAYER_HAS_CRAFTING_RECIPE Current " + recipe["key"],
                    "Pierre recipe availability",
                )
            price = _shop_recipe_price(shop, offer)
            result[machine] = {
                "summary": shop_name + "购买配方：" + f"{price:,}g",
                "detail": "获取：在"
                + shop_name
                + "购买对应制作配方，实际售价"
                + f"{price:,}g"
                + "；购买的是配方。"
                + _material_detail(data, recipe["materials"], include_materials),
                "sources": [
                    current_asset_reference("Data/Shops", shop_id + "/" + offer["Id"]),
                    current_asset_reference("Data/CraftingRecipes", recipe["key"]),
                ],
            }
            verified.add(machine)
            if machine == "Dehydrator" and not IS_VANILLA:
                text, sources = _dehydrator_alternative(
                    data, candidates, include_materials=include_materials
                )
                result[machine]["detail"] += text
                result[machine]["sources"] += sources
        elif machine == "264":
            offer = next(
                row
                for row in asset("Data/Shops")["QiGemShop"]["Items"]
                if row.get("ItemId") == "(BC)264" and row.get("IsRecipe")
            )
            require_acquisition_evidence(
                offer["TradeItemId"] == "(O)858" and offer["TradeItemAmount"] == 20,
                "heavy tapper recipe trade",
            )
            result[machine] = dict(
                summary="齐先生核桃房商店兑换制作配方",
                detail="在齐先生核桃房商店用20齐钻兑换重型树液采集器的制作配方；兑换的是配方。"
                + _material_detail(data, candidates[0]["materials"], include_materials),
                sources=[
                    current_asset_reference("Data/Shops", "QiGemShop/" + offer["Id"]),
                    current_asset_reference(
                        "Data/CraftingRecipes", candidates[0]["key"]
                    ),
                ],
            )
            verified.add(machine)
        else:
            result[machine] = {
                "summary": "学习方式待补充",
                "detail": "学习方式待补充。"
                + _material_detail(data, candidates[0]["materials"], include_materials),
                "sources": [
                    current_asset_reference("Data/CraftingRecipes", recipe["key"])
                    for recipe in candidates
                ],
            }
    if not IS_VANILLA:
        special = _cornucopia_acquisition(
            data, recipes, include_materials=include_materials
        )
        special["DN.SnS_oldfashionedfermenter"] = _sns_acquisition(
            data, recipes, include_materials=include_materials
        )
        result.update(
            {
                machine: value
                for machine, value in special.items()
                if machine in machines
            }
        )
        verified.update(set(special) & machines)
    learned = _native_recipe_acquisitions(
        machines, recipes, data, include_materials=include_materials
    )
    result.update(learned)
    verified.update(learned)
    for machine, entry in result.items():
        entry["coverage"] = (
            "known"
            if machine in verified
            else "partial"
            if machine in recipes
            else "unknown"
        )
        if machine in verified:
            kind = (
                "construction"
                if machine == "Mill"
                else "crafting"
                if machine in recipes
                else "purchase"
            )
            entry["channels"] = [
                dict(
                    id=kind + ":" + machine,
                    kind=kind,
                    label=entry["summary"],
                    conditionText=entry["detail"],
                    conditions=[recipe["key"] for recipe in recipes.get(machine, [])],
                    locationId=None,
                    movable=None,
                    cost=None,
                    sourceRefs=list(entry["sources"]),
                )
            ]
        else:
            entry["channels"] = []
        if (
            machine in verified
            and machine not in recipes
            and machine not in ("Mill", "101")
        ):
            channels = []
            for shop_id, shop in asset("Data/Shops").items():
                for offer in shop.get("Items") or []:
                    if offer.get("IsRecipe") or not (
                        offer.get("ItemId") == "(BC)" + machine
                        or offer.get("ItemId") == machine
                        and machine not in objects
                    ):
                        continue
                    trade = offer.get("TradeItemId")
                    price_refs = []
                    if trade:
                        item_id = trade if trade.startswith("(") else "(O)" + trade
                        native = re.sub(r"^\([^)]+\)", "", item_id)
                        require_acquisition_evidence(
                            native in data["objects"],
                            "equipment trade object " + item_id,
                        )
                        cost = dict(
                            currencyId=shop["Currency"],
                            amount=offer["TradeItemAmount"],
                            itemId=item_id,
                            itemLabel=data["objects"][native]["name"],
                        )
                    else:
                        from pipeline.domain.crops.shop_prices import offer_price

                        base = offer.get("Price")
                        if machine == "211" and base == -1:
                            amount, price_refs = wood_chipper_quote(
                                offer, shop, asset("Data/BigCraftables")
                            )
                        else:
                            amount = (
                                offer_price(base, offer, shop)
                                if type(base) in (int, float) and base >= 0
                                else None
                            )
                        cost = dict(
                            currencyId=shop["Currency"],
                            amount=amount,
                            itemId=None,
                            itemLabel=None,
                        )
                    channels.append(
                        dict(
                            id=json.dumps(
                                ["shop-offer", shop_id, offer["Id"]],
                                ensure_ascii=False,
                                separators=(",", ":"),
                            ),
                            kind="purchase",
                            label={
                                "Casino": "赌场购买",
                                "QiGemShop": "齐先生核桃房商店兑换",
                                "Carpenter": "罗宾木匠商店购买",
                                "DesertFestival_Kent": "沙漠节肯特摊位兑换",
                            }.get(shop_id, "商店购买设备成品"),
                            shopId=shop_id,
                            offerId=offer["Id"],
                            conditionText=(
                                {
                                    "YEAR 2": "第2年及以后可购买。",
                                    "!YEAR 2, SEASON winter": "第1年冬季可购买。",
                                }.get(offer.get("Condition"))
                                or "该条目的出售条件尚待核实。"
                                if offer.get("Condition")
                                else "商店出售设备成品。"
                            ),
                            conditions=[offer["Condition"]]
                            if offer.get("Condition")
                            else [],
                            locationId=None,
                            movable=None,
                            cost=cost,
                            sourceRefs=[
                                current_asset_reference(
                                    "Data/Shops", shop_id + "/" + offer["Id"]
                                ),
                                *price_refs,
                            ],
                        )
                    )
            entry["channels"] = channels
            if machine == "211":
                entry["sources"] = list(
                    dict.fromkeys(
                        [
                            *entry["sources"],
                            *(ref for row in channels for ref in row["sourceRefs"]),
                        ]
                    )
                )
            if any(row["cost"]["amount"] is None for row in channels):
                entry["coverage"] = "partial"
    if "101" in result:
        entry = result["101"]
        entry["channels"] = [
            dict(
                id="building-fixture:101",
                kind="location-fixture",
                label="鸡舍升级自带",
                conditionText=entry["detail"],
                conditions=["Big Coop", "Deluxe Coop"],
                locationId=None,
                movable=False,
                cost=None,
                sourceRefs=list(entry["sources"]),
            )
        ]
    result.update(_native_reward_acquisitions(machines))
    require_acquisition_evidence(
        set(result) == machines,
        "missing machines " + ", ".join(sorted(machines - result.keys())),
    )
    return result
