"""根据采集规则提供公开苗木和灌木获取方式，独立于存档进度。"""

from __future__ import annotations

import xml.etree.ElementTree as ET
from functools import lru_cache

from pipeline.data.guide_context import (
    IS_VANILLA,
    SOURCE_W,
    asset,
    current_asset_reference,
    read_mod_source,
    require_acquisition_evidence,
)
from pipeline.data.planting_acquisition import norm, offers
from pipeline.data.public_evidence import (
    evidence_ref,
    read_evidence_json,
    read_evidence_text,
)
from pipeline.data.purchase_availability import purchase_sources
from pipeline.domain.crops import shop_prices as price_rules
from pipeline.domain.crops.returns import require_kind_id

SHOP_NAMES = {
    "SeedShop": "皮埃尔杂货店",
    "Sandy": "沙漠绿洲商店",
    "AnimalShop": "玛妮牧场",
    "IslandTrade": "姜岛商人",
    "Dwarf": "矿井矮人商店",
    "RSVKimpoiShop": "金坡果园商店",
    "MadDog.HashtagBearFam_GunShop": "冈纳商店",
}
MAIN_SHOPS = set(SHOP_NAMES)
SEASONS = {"spring": "春", "summer": "夏", "fall": "秋", "winter": "冬"}


def _mobile_route(
    rule, label, notes, *, shop=None, mode="method", cost=None, requires=()
):
    return dict(
        rule=rule,
        label=label,
        notes=list(notes),
        shopId=shop,
        mode=mode,
        cost=cost,
        contentPacks=list(requires),
    )


@lru_cache(None)
def _supplement(filename):
    identities = {
        "Data_Events_Sunroom.json": "asset.game:Data/Events/Sunroom",
        "Data_mail.json": "asset.game:Data/mail",
        "Game_IslandNorth.cs": "game.island-north",
        "Game_SunroomDoor.cs": "game.sunroom-door",
        "Game_FruitTree.cs": "game.fruit-tree",
        "Game_Axe.cs": "game.axe",
        "Game_TilePropertyLookup.cs": "game.tile-property-lookup",
        "SnS_DruidicsSkill.cs": "mod.sns-druidics-skill",
        "SVE_ActionProperties.cs": "mod.sve-action-properties",
        "ES_FruitTreePatches.cs": "mod.es-fruit-tree-patches",
        "TMXTile.cs": "mod.tmx-tile",
        "BF_GunnarShop.tmx": "map.bf-gunnar-shop",
        "ES_Orchard.tmx": "map.es-orchard",
        "ES_GoldenApple.tmx": "map.es-golden-apple",
        "RSV_Gathering.tmx": "map.rsv-gathering",
    }
    identity = identities[filename]
    read = read_evidence_json if filename.endswith(".json") else read_evidence_text
    return read(SOURCE_W, identity), evidence_ref(SOURCE_W, identity)


def _entries(content, target):
    entries = {}
    for patch in content["Changes"]:
        if patch.get("Action") == "EditData" and patch.get("Target") == target:
            entries.update(patch.get("Entries") or {})
    return entries


@lru_cache(None)
def _shop_gate(shop_id):
    if shop_id == "IslandTrade":
        source, ref = _supplement("Game_IslandNorth.cs")
        require_acquisition_evidence(
            '"Trader", "Island_UpgradeHouse"' in source
            and "traderActivated.Value = true" in source
            and "new Point(32, 72), new Microsoft.Xna.Framework.Rectangle(33, 68, 5, 5), 10"
            in source,
            "Island Trader upgrade",
        )
        return (
            "到达姜岛并修复姜岛农舍后，花10个金色核桃解锁北部商人；以上费用是逐份种苗的兑换材料。",
            [ref],
        )
    if shop_id == "MadDog.HashtagBearFam_GunShop":
        labels, labels_ref = read_mod_source("Bear Family Custom NPCs/i18n/zh.json")
        triggers, triggers_ref = read_mod_source(
            "Bear Family Custom NPCs/Data/Triggers.json"
        )
        locations, locations_ref = read_mod_source(
            "Bear Family Custom NPCs/Data/LocationsData.json"
        )
        tmx, tmx_ref = _supplement("BF_GunnarShop.tmx")
        name = labels["GunnarDisplayName"]
        require_acquisition_evidence(
            isinstance(name, str) and bool(name.strip()), "Gunnar display label"
        )
        trigger = _entries(triggers, "Data/TriggerActions")[
            "MadDog.Bearfam_BearsArriveLetter"
        ]
        require_acquisition_evidence(
            trigger["Condition"] == "PLAYER_STAT Host daysPlayed 26"
            and "AddMail Host BearFamExtraMembers now" in trigger["Actions"],
            "Gunnar arrival flag",
        )
        patches = [
            patch
            for patch in locations["Changes"]
            if "Custom_BearFamGunShopPatch.tmx" in str(patch.get("FromFile", ""))
        ]
        require_acquisition_evidence(
            patches
            and all("BearFamExtraMembers" in str(p.get("When")) for p in patches),
            "Gunnar shop map gate",
        )
        require_acquisition_evidence(
            "OpenShop MadDog.HashtagBearFam_GunShop none 600 2400" in tmx,
            "Gunnar shop action",
        )
        return (
            name
            + "商店位于矿井旁；熊家新成员到来后开放，店铺交互时间06:00–24:00。商品另有上列年份、季节或随机库存条件。",
            [
                labels_ref + "#GunnarDisplayName",
                triggers_ref + "#MadDog.Bearfam_BearsArriveLetter",
                locations_ref,
                tmx_ref,
            ],
        )
    if shop_id == "RSVKimpoiShop":
        shop, shop_ref = read_mod_source(
            "Ridgeside Village/[CP] Ridgeside Village/Data/Shops.json"
        )
        events, event_ref = read_mod_source(
            "Ridgeside Village/[CP] Ridgeside Village/Data/Events/Events.json"
        )
        patches = [
            p
            for p in shop["Changes"]
            if p.get("Target") == "Maps/Custom_Ridgeside_AlissaShed"
            and "OpenShop RSVKimpoiShop" in str(p)
        ]
        require_acquisition_evidence(
            len(patches) == 1
            and patches[0]["When"][
                "HasFlag: hostPlayer |contains=RSV.UnlockOrchardShop"
            ]
            is True,
            "Kimpoi shop map gate",
        )
        flat = {
            key: value
            for patch in events["Changes"]
            for key, value in (patch.get("Entries") or {}).items()
        }
        arrival = [key for key in flat if key.startswith("75160251/")]
        opening = [key for key in flat if key.startswith("75160252/")]
        require_acquisition_evidence(
            len(arrival) == len(opening) == 1
            and "/H/" in arrival[0]
            and "/w sunny/" in arrival[0]
            and "/t 600 1600/" in arrival[0]
            and "/e 75160086" in arrival[0]
            and "RSVInstallDay}} + 30" in arrival[0]
            and "addMailReceived RSV.UnlockOrchardShop" in flat[opening[0]],
            "Kimpoi return and opening events",
        )
        return (
            (
                "开店前提：先看莱妮的村庄介绍；安装山脊村超过30个游戏日后，"
                "主机玩家在晴天06:00–16:00到巴士站看金坡回归剧情，"
                "再于06:00–16:00回农场接开店通知。"
                "之后在夜莺果园棚屋柜台有人营业时购买。"
            ),
            [
                shop_ref + "#RSVKimpoiShop",
                event_ref + "#" + arrival[0],
                event_ref + "#" + opening[0],
            ],
        )
    return "", []


@lru_cache(None)
def _rsv_gathering():
    base = "Ridgeside Village/[CP] Ridgeside Village/"
    dates, dates_ref = read_mod_source(base + "Data/Festivals/FestivalData.json")
    event, event_ref = read_mod_source(
        base + "Data/Festivals/RidgesideFestivals/Gathering.json"
    )
    labels, labels_ref = read_mod_source(base + "i18n/zh.json")
    require_acquisition_evidence(
        _entries(dates, "Data/Festivals/FestivalDates")["fall20"]
        == "{{i18n:Ridgeside.Gathering}}"
        and event["conditions"] == "Custom_Ridgeside_RidgesideVillage/900 1800",
        "Ridgeside Gathering date and entry",
    )
    return labels["Ridgeside.Gathering"], [
        dates_ref + "#fall20",
        event_ref + "#conditions",
        labels_ref + "#Ridgeside.Gathering",
    ]


def _stock_scope(entry):
    return (
        "（每位玩家）"
        if entry.get("AvailableStockLimit") == "Player"
        else "（多人共享）"
        if entry.get("AvailableStockLimit") == "Global"
        else ""
    )


def _name(data, objects, item):
    item = norm(item)
    current = data.get("objects", {}).get(item, {})
    return current.get("zh") or current.get("name") or objects[item]["Name"]


def _condition(query):
    text = []
    for term in (query or "").split(","):
        term = term.strip()
        if not term:
            continue
        tokens = term.split()
        if tokens[0] == "YEAR" and len(tokens) in (2, 3):
            low = int(tokens[1])
            text.append(
                "第" + str(low) + "年起"
                if len(tokens) == 2
                else "第" + str(low) + "年"
                if tokens[1] == tokens[2]
                else "第" + str(low) + "至" + tokens[2] + "年"
            )
        elif tokens[0] == "SEASON" and all(s.lower() in SEASONS for s in tokens[1:]):
            text.append("、".join(SEASONS[s.lower()] for s in tokens[1:]) + "季出售")
        elif tokens[0] == "RANDOM" and len(tokens) == 2:
            text.append(
                "随机库存（该条目出现概率" + f"{float(tokens[1]) * 100:g}%" + "）"
            )
        else:
            raise ValueError("Unsupported woody acquisition condition: " + term)
    return "；".join(text)


def _source_record(data, objects, shops, seed, offer):
    shop_id = offer["shopId"]
    rule_id = offer["rule"]
    require_acquisition_evidence(
        isinstance(shop_id, str) and bool(shop_id) and shop_id in shops,
        "explicit woody shop ID",
    )
    require_acquisition_evidence(
        isinstance(rule_id, str) and bool(rule_id), "explicit woody shop rule ID"
    )
    shop = shops[shop_id]
    entries = [entry for entry in shop["Items"] if entry.get("Id") == offer["rule"]]
    require_acquisition_evidence(
        len(entries) == 1, "woody shop entry " + shop_id + "/" + str(offer["rule"])
    )
    entry = entries[0]
    require_acquisition_evidence(
        shop.get("Currency", 0) == 0, "woody currency " + shop_id
    )
    condition = _condition(offer["condition"])
    if offer["trade"]:
        amount = entry.get("TradeItemAmount", 1)
        item = norm(entry["TradeItemId"])
        price = None
        price_text = str(amount) + "×" + _name(data, objects, item)
        line = SHOP_NAMES[shop_id] + "：用" + price_text + "兑换1份种苗"
    else:
        price = entry.get("Price", -1)
        if price is None or price < 0:
            price = objects[seed]["Price"] * (
                1 if entry.get("UseObjectDataPrice") else 2
            )
        price = price_rules.offer_price(price, entry, shop)
        require_acquisition_evidence(
            price is not None and price > 0, "woody shop price " + shop_id + "/" + seed
        )
        price_text = f"{price:,}g"
        line = SHOP_NAMES[shop_id] + "：" + price_text + "/份"
    if condition:
        line += "；" + condition
    limit = entry.get("AvailableStock", -1)
    stock_note = ""
    if limit not in (-1, None):
        stock_note = "该库存条目限" + str(limit) + "份" + _stock_scope(entry) + "。"
        line += "；" + stock_note.removesuffix("。")
    line += "。"
    return {
        "shop": SHOP_NAMES[shop_id],
        "shopId": shop_id,
        "ruleId": rule_id,
        "price": price,
        "priceText": price_text,
        "condition": condition,
        "hasCondition": bool(offer["condition"].strip()),
        "stockNote": stock_note,
        "line": line,
        "trade": offer["trade"],
        "limited": offer["limited"],
        "source": current_asset_reference(
            "Data/Shops", shop_id + "/" + str(offer["rule"])
        ),
    }


def _regular_record(data, objects, shops, seed):
    found = [
        _source_record(data, objects, shops, seed, offer)
        for offer in offers(seed, objects)
        if offer["shopId"] in MAIN_SHOPS
    ]
    if not found:
        return None
    found.sort(
        key=lambda r: (
            r["trade"],
            r["limited"],
            r["price"] if r["price"] is not None else float("inf"),
            r["hasCondition"],
            r["shopId"],
            r["ruleId"],
        )
    )
    stable = [
        source for source in found if not source["trade"] and not source["limited"]
    ]
    primary = stable[0] if stable else found[0]
    summary = primary["shop"] + "：" + primary["priceText"]
    if primary["limited"]:
        summary += "（随机／限量）"
    elif primary["hasCondition"]:
        summary += "（" + primary["condition"] + "）"
    detail = "主要来源：\n" + "\n".join(source["line"] for source in found)
    inline = (
        [primary["condition"] + "。"]
        if primary["limited"] and primary["hasCondition"]
        else []
    )
    if primary["stockNote"]:
        inline.append(primary["stockNote"])
    sources = [source["source"] for source in found] + [
        current_asset_reference("Data/Objects", seed)
    ]
    mobile_routes = []
    for shop_id in dict.fromkeys(source["shopId"] for source in found):
        text, refs = _shop_gate(shop_id)
        if text:
            detail += "\n进入商店：" + text
            sources += refs
            mobile_routes.append(
                _mobile_route(
                    "access",
                    SHOP_NAMES[shop_id],
                    [text],
                    shop=shop_id,
                    mode="shop-access",
                )
            )
            if shop_id == primary["shopId"]:
                inline.append(
                    {
                        "IslandTrade": "修复姜岛农舍后，花10个金色核桃开放北部商人。",
                        "MadDog.HashtagBearFam_GunShop": "熊家新成员到来后开放；位于矿井旁，06:00–24:00营业。",
                        "RSVKimpoiShop": "先看村庄介绍、金坡回归及开店通知剧情，再到夜莺果园棚屋柜台购买。",
                    }[shop_id]
                )
    if any(source["shopId"] == "RSVKimpoiShop" for source in found):
        modifiers = shops["RSVKimpoiShop"]["PriceModifiers"]
        require_acquisition_evidence(
            shops["RSVKimpoiShop"]["PriceModifierMode"] == "Minimum"
            and [
                (m.get("Condition"), m["Modification"], m["Amount"]) for m in modifiers
            ]
            == [
                (None, "Multiply", 2.5),
                ("PLAYER_FRIENDSHIP_POINTS Current Kimpoi 2000", "Multiply", 0.5),
            ],
            "Kimpoi friendship pricing",
        )
        detail += "\n金坡达到8心后，上述树苗降为1,200g/份；参考成本使用普通价格。"
        inline.append("金坡8心后树苗降为1,200g/份；初次参考成本使用普通价格。")
    return {
        "methodIds": ["purchase"],
        "coverage": "known",
        "summary": summary,
        "detail": detail,
        "sources": sources,
        "mobileRoutes": mobile_routes,
        "inlineNotes": inline,
        "cost": primary["price"] if stable else None,
        "shop": primary["shop"],
        "purchase": bool(purchase_sources(seed)),
    }


def _withdrawn(seed, objects):
    aliases = {
        "Cornucopia_PearSapling": "FlashShifter.StardewValleyExpandedCP_Pear_Sapling",
        "Cornucopia_NectarineSapling": "FlashShifter.StardewValleyExpandedCP_Nectarine_Sapling",
        "Cornucopia_PersimmonSapling": "FlashShifter.StardewValleyExpandedCP_Persimmon_Sapling",
    }
    if seed not in aliases:
        return None
    content, source = read_mod_source("[CP] Cornucopia More Crops/data/compat.json")
    config, config_source = read_mod_source("[CP] Cornucopia More Crops/config.json")
    require_acquisition_evidence(
        str(config["SVE Compat Patch"]).lower() == "true",
        "SVE duplicate-tree compatibility setting",
    )
    matches = [
        patch
        for patch in content["Changes"]
        if patch.get("Target") == "Data/Objects"
        and patch.get("TargetField") == [seed, "ContextTags"]
        and patch.get("When", {}).get("SVE Compat Patch") is True
        and patch.get("When", {}).get(
            "HasMod|contains=FlashShifter.StardewValleyExpandedCP"
        )
        is True
    ]
    require_acquisition_evidence(
        len(matches) == 1
        and matches[0]["Entries"].get("cornucopia_shop_pierre") is None
        and matches[0]["Entries"].get("traveling_cart_banned")
        == "traveling_cart_banned",
        "duplicate-tree withdrawal " + seed,
    )
    require_acquisition_evidence(
        "cornucopia_shop_pierre" not in objects[seed]["ContextTags"]
        and "traveling_cart_banned" in objects[seed]["ContextTags"],
        "active duplicate-tree withdrawal " + seed,
    )
    for field, enabled in matches[0].get("When", {}).items():
        if field.startswith("Enable "):
            require_acquisition_evidence(
                str(config[field]).lower() == str(enabled).lower(),
                "duplicate-tree pack setting " + field,
            )
    require_acquisition_evidence(
        aliases[seed] in objects, "SVE replacement sapling " + seed
    )
    name = {
        "Cornucopia_PearSapling": "梨",
        "Cornucopia_NectarineSapling": "油桃",
        "Cornucopia_PersimmonSapling": "柿子",
    }[seed]
    return {
        "methodIds": [],
        "coverage": "not-assessed",
        "summary": "当前组合停售；可买SVE同类树苗",
        "detail": "当前 Cornucopia 的 SVE 兼容设置已移除这种重复树苗在皮埃尔的售卖标签，并将其排除出旅行货车。\n替代来源：皮埃尔出售 SVE 的"
        + name
        + "树苗，手册中列为单独品种。\n本行保留该树的产出数据，供已有树木的存档查阅；它不代表当前可以购买 Cornucopia 版本的树苗。",
        "sources": [
            source + "#" + seed,
            config_source + "#SVE Compat Patch",
            current_asset_reference("Data/Objects", seed),
        ],
        "mobileRoutes": [
            _mobile_route(
                "withdrawn",
                "Cornucopia 树苗当前停售",
                [
                    "启用山谷扩展兼容设置后，原 Cornucopia 种苗不再由皮埃尔和旅行货车出售。",
                    "皮埃尔出售山谷扩展的" + name + "树苗，图鉴中可按单独品种查看。",
                ],
                requires=["SVE"],
            )
        ],
        "inlineNotes": [
            "当前 Cornucopia 树苗不再出售；皮埃尔的 SVE " + name + "树苗列为单独品种。"
        ],
        "cost": None,
        "shop": "当前组合停售",
        "purchase": False,
        "replacement": aliases[seed],
    }


def _tea(data, objects):
    events, event_source = _supplement("Data_Events_Sunroom.json")
    letters, letter_source = _supplement("Data_mail.json")
    matches = [
        (key, script) for key, script in events.items() if key.startswith("719926/")
    ]
    require_acquisition_evidence(len(matches) == 1, "Caroline tea event")
    key, script = matches[0]
    require_acquisition_evidence(
        "t 900 1700" in key and "w sunny" in key and "CarolineTea" in script,
        "tea event conditions and mail",
    )
    require_acquisition_evidence(
        "%item craftingRecipe Tea_Sapling" in letters["CarolineTea"],
        "tea sapling recipe letter",
    )
    door, door_source = _supplement("Game_SunroomDoor.cs")
    require_acquisition_evidence(
        'getFriendshipHeartLevelForNPC("Caroline") >= 2' in door
        and 'Game1.warpFarmer("Sunroom"' in door,
        "Caroline sunroom friendship gate",
    )
    recipes = asset("Data/CraftingRecipes")
    matches = [
        (name, recipe.split("/"))
        for name, recipe in recipes.items()
        if norm(recipe.split("/")[2].split()[0]) == "251"
    ]
    require_acquisition_evidence(len(matches) == 1, "tea sapling recipe output")
    recipe_key, fields = matches[0]
    require_acquisition_evidence(
        fields[0] == "-777 2 771 5 388 5", "tea sapling materials"
    )
    recipe_unlock = "卡洛琳达到2心后，在晴天09:00–17:00从皮埃尔家厨房后门进入她的日光室，观看喝茶剧情；次日信件赠送茶苗配方。"
    recipe_materials = "任意四季野生种子共2份、纤维5份、木材5份。"
    return {
        "methodIds": ["crafting"],
        "coverage": "known",
        "summary": "卡洛琳2心剧情后学配方制作",
        "detail": "获取配方："
        + recipe_unlock
        + "\n制作材料："
        + recipe_materials
        + (
            "\n其他来源：旅行货车可随机出售茶苗；沙漠节卡洛琳摊位用30枚卡利科三花蛋兑换，"
            "每个库存条目限10份。\n茶苗没有统一的稳定金币购苗价，"
            "表中不把制作或兑换材料折成商店售价。"
        ),
        "mobileRoutes": [
            _mobile_route(
                "719926",
                "卡洛琳剧情与制作",
                [recipe_unlock, "制作材料：" + recipe_materials],
            ),
            _mobile_route(
                "RandomObjects",
                "旅行货车",
                ["随机上架，到访时以实际库存和售价为准。"],
                shop="Traveler",
                mode="shop-alternative",
            ),
            _mobile_route(
                "(O)251",
                "沙漠节卡洛琳摊位",
                ["卡洛琳摆摊时可兑换，每个库存条目限10份。"],
                shop="DesertFestival_Caroline",
                mode="shop-access",
            ),
        ],
        "sources": [
            event_source + "#" + key,
            letter_source + "#CarolineTea",
            door_source,
            current_asset_reference("Data/CraftingRecipes", recipe_key),
            current_asset_reference("Data/Shops", "DesertFestival_Caroline/(O)251"),
            current_asset_reference("Data/Shops", "Traveler/RandomObjects"),
        ],
        "inlineNotes": [
            "晴天09:00–17:00进入日光室看剧情，次日取得配方。",
            "制作每株需野生种子2份、纤维5份、木材5份；随机购苗及节日兑换另见详情。",
        ],
        "cost": None,
        "shop": "卡洛琳剧情／制作",
        "purchase": bool(purchase_sources("251")),
    }


def _sve_coin(data, objects):
    seed = "FlashShifter.StardewValleyExpandedCP_Tree_Coin"
    content, ref = read_mod_source(
        "Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/NPCs/Henchman.json"
    )
    code, code_ref = _supplement("SVE_ActionProperties.cs")
    labels, label_ref = read_mod_source(
        "Stardew Valley Expanded/[CP] Stardew Valley Expanded/i18n/zh.json"
    )
    npc = labels["Name.Henchman"]
    tiles = [
        tile
        for patch in content["Changes"]
        if patch.get("Target") == "Maps/Custom_HenchmanBackyard"
        for tile in patch.get("MapTiles", [])
        if tile.get("SetProperties", {}).get("Success") == "O " + seed + " 1"
    ]
    require_acquisition_evidence(
        len(tiles) == 1 and tiles[0]["Position"] == {"X": 48, "Y": 29},
        "tree coin exchange tile",
    )
    action = tiles[0]["SetProperties"]["Action"].split()
    require_acquisition_evidence(
        action[:3]
        == ["SVE_Lock", "20", "FlashShifter.StardewValleyExpandedCP_Supernatural_Goo"],
        "tree coin exchange requirements",
    )
    require_acquisition_evidence(
        "who.reduceActiveItemByOne();" in code
        and "who.addItemByMenuIfNecessary(val" in code,
        "tree coin exchange consumes ingredients",
    )
    paths = [
        patch
        for patch in content["Changes"]
        if str(patch.get("FromFile", "")).endswith("HenchmanBackyardPathway.tmx")
    ]
    require_acquisition_evidence(
        len(paths) == 1
        and paths[0]["When"].get("HasSeenEvent: anyPlayer|contains=418172") is True
        and paths[0]["When"].get(
            "HasSeenEvent: anyPlayer|contains=SVE.Henchman.8heart.p1"
        )
        is True
        and paths[0]["When"].get("HasFlag: anyPlayer|contains=HenchmanHouseFixed")
        is True,
        "tree coin backyard access",
    )
    material = _name(data, objects, action[2])
    gate = (
        "看过魔法墨水剧情、"
        + npc
        + "8心的第一段剧情，并完成其住宅修复，后院通路才会开放。"
    )
    return {
        "methodIds": ["purchase"],
        "coverage": "known",
        "summary": npc + "后院：20×" + material + "兑换",
        "detail": "获取：到"
        + npc
        + "后院，手持20份"
        + material
        + "与兑换点交互，取得1枚可种植的树币；材料足够时可以重复兑换。\n前提："
        + gate
        + "\n它是材料兑换，表中不把材料直售价折成金币购苗价。",
        "mobileRoutes": [
            _mobile_route(
                "HenchmanBackyard/(48,29)",
                npc + "后院兑换",
                [gate, "手持材料与兑换点交互可换1枚树币，材料足够时可重复兑换。"],
                cost=material + " × 20",
            )
        ],
        "sources": [
            ref + "#Maps/Custom_HenchmanBackyard/(48,29)",
            ref + "#HenchmanBackyardPathway",
            code_ref,
            label_ref + "#Name.Henchman",
        ],
        "inlineNotes": [
            "先看魔法墨水与" + npc + "8心第一段剧情，并完成住宅修复，才可进入后院。"
        ],
        "cost": None,
        "shop": npc + "后院兑换",
        "purchase": False,
    }


def _sns_tree(data, objects):
    seed = "DN.SnS_ancientglowinghuckleberry.seed"
    skill, skill_ref = _supplement("SnS_DruidicsSkill.cs")
    crops, crops_ref = read_mod_source(
        "Sword & Sorcery/[CP] Sword & Sorcery/Data/Quests & Items/DruidicCrops.json"
    )
    content, content_ref = read_mod_source(
        "Sword & Sorcery/[CP] Sword & Sorcery/content.json"
    )
    labels, labels_ref = read_mod_source(
        "Sword & Sorcery/[SMAPI] Sword & Sorcery/i18n/zh.json"
    )
    require_acquisition_evidence(
        'new string[2] { "DN.SnS_ancientglowinghuckleberry.seed", "DN.SnS_ancienthuckleberryicecream" }'
        in skill
        and ").TryAdd(array[level][0], 0);" in skill,
        "druidics level-nine recipe",
    )
    source_recipe = _entries(crops, "Data/CraftingRecipes")[
        "{{ModID}}_ancientglowinghuckleberry.seed"
    ]
    require_acquisition_evidence(
        "{{ModID}}_druidicessence {{DruidicsCost10}}/" in source_recipe,
        "druidic seed material token",
    )
    tokens = [
        token for token in content["DynamicTokens"] if token["Name"] == "DruidicsCost10"
    ]
    require_acquisition_evidence(
        tokens
        == [
            {"Name": "DruidicsCost10", "Value": "10"},
            {
                "Name": "DruidicsCost10",
                "Value": "9",
                "When": {"HasProfession": "-197421760"},
            },
        ],
        "druidic seed cost scenarios",
    )
    profession = labels["druidics.profession.agriculture.name"]
    material = _name(data, objects, "DN.SnS_druidicessence")
    materials = (
        "通常每份种子消耗10份" + material + "；选择“" + profession + "”职业后消耗9份。"
    )
    return {
        "methodIds": ["crafting"],
        "coverage": "known",
        "summary": "德鲁伊技能9级：制作种子",
        "detail": "获取配方：剑与魔法的德鲁伊技能达到9级时学习上古发光越橘种子配方；它生长为树。\n制作材料："
        + materials
        + "\n当前生效数据没有它的金币商店条目，不能把物品定义中的基础售价当作买价。",
        "mobileRoutes": [
            _mobile_route(
                seed, "德鲁伊种子配方", ["德鲁伊技能达到9级解锁。", materials]
            )
        ],
        "sources": [
            skill_ref,
            crops_ref + "#Data/CraftingRecipes/" + seed,
            content_ref + "#DruidicsCost10",
            labels_ref + "#druidics.profession.agriculture.name",
        ],
        "inlineNotes": [
            "每份种子通常需10份" + material + "；“" + profession + "”职业为9份。"
        ],
        "cost": None,
        "shop": "德鲁伊技能／制作",
        "purchase": False,
    }


def _east_scarp(seed):
    map_name = (
        "ES_GoldenApple.tmx"
        if seed == "Lemurkat.EastScarp_Golden_Apple_Tree"
        else "ES_Orchard.tmx"
    )
    tmx, tmx_ref = _supplement(map_name)
    locations, ref = read_mod_source(
        "East Scarp REMASTERED/East Scarp Core/assets/Data/LocationData.json"
    )
    code, code_ref = _supplement("ES_FruitTreePatches.cs")
    if seed == "Lemurkat.EastScarp_Golden_Apple_Tree":
        require_acquisition_evidence(
            "fruit " + seed + " 4 4" in tmx
            and "EastScarp_GoldenApplePeak" in str(locations),
            "golden apple map definition",
        )
        return {
            "methodIds": [],
            "coverage": "not-assessed",
            "summary": "当前未提供正常种苗获取途径",
            "detail": (
                "本版本保留金苹果树及专用地图资源，"
                "但本次核对的商店、奖励、制作与地图入口中没有正常获取这棵树苗的途径。"
                "\n本行用于查阅已有树木或特殊存档的产出数据；"
                "不将物品基础价格当成可以买到的树苗价格。"
            ),
            "sources": [ref + "#EastScarp_GoldenApplePeak", tmx_ref],
            "mobileRoutes": [
                _mobile_route(
                    "EastScarp_GoldenApplePeak",
                    "金苹果树专用地图",
                    [
                        "当前版本保留此植株。已核对的商店、奖励、制作和地图入口中，尚未找到常规种苗来源。"
                    ],
                )
            ],
            "inlineNotes": ["种苗获取方式待补充；已有树木仍可查询产出。"],
            "cost": None,
            "shop": "无正常种苗途径",
            "purchase": False,
        }
    require_acquisition_evidence(
        "EastScarpe.FruitTreeCut" in str(locations)
        and "private static bool PrefixCut" in code,
        "protected orchard trees",
    )
    if seed == "Lemurkat_Heirloom_Cherry_Tree":
        tree_map = ET.fromstring(tmx)
        cherry_tiles = {
            (int(float(obj.get("x"))) // 16, int(float(obj.get("y"))) // 16)
            for obj in tree_map.findall(".//object")
            if any(
                prop.get("name") == "SpawnTree"
                and prop.get("value") == "fruit " + seed + " 4 4"
                for prop in obj.findall("./properties/property")
            )
        }
        protected = {
            (tile["Position"]["X"], tile["Position"]["Y"])
            for patch in locations["Changes"]
            if patch.get("Target") == "Maps/EastScarp_Orchard"
            for tile in patch.get("MapTiles", [])
            if tile.get("Layer") == "Back"
            and "EastScarpe.FruitTreeCut" in tile.get("SetProperties", {})
        }
        require_acquisition_evidence(
            len(cherry_tiles) == 16
            and cherry_tiles - protected == {(42, 11)}
            and (18, 28) in protected,
            "single unprotected heirloom cherry and protected wild plum",
        )
        fruit_tree, fruit_ref = _supplement("Game_FruitTree.cs")
        axe, axe_ref = _supplement("Game_Axe.cs")
        loader, loader_ref = _supplement("TMXTile.cs")
        lookup, lookup_ref = _supplement("Game_TilePropertyLookup.cs")
        require_acquisition_evidence(
            'ItemRegistry.Create("(O)" + treeId.Value, 1, GetQuality())' in fruit_tree
            and "stump.Value = true" in fruit_tree
            and "value.performToolAction(this, 0, tile)" in axe,
            "mature fruit tree stump returns one sapling",
        )
        require_acquisition_evidence(
            "@object.Properties" in loader
            and "tile2.Properties.TryGetValue" in lookup
            and "tile2.TileIndexProperties.TryGetValue" in lookup,
            "orchard per-tile protection lookup",
        )
        return {
            "methodIds": ["forage"],
            "coverage": "known",
            "summary": "果园指定樱桃树：砍树取苗",
            "detail": (
                "获取位置：东斯卡普公共果园东北侧的指定传家樱桃树（地图格坐标42,11）。"
                "\n获取步骤：用斧头砍倒这棵成熟树，再继续砍完树桩，可取得1株传家樱桃树苗；"
                "这会移除原有的公共果树。\n来源范围："
                "当前地图中其余15株传家樱桃树及野梅树受保护，不能照此砍取。"
                "这里只计这1株原有树，不把它当作会无限刷新的种苗来源。售苗价格待补充。"
            ),
            "sources": [
                ref + "#" + seed,
                tmx_ref,
                code_ref,
                fruit_ref,
                axe_ref,
                loader_ref,
                lookup_ref,
            ],
            "mobileRoutes": [
                _mobile_route(
                    "EastScarp_Orchard/(42,11)",
                    "东斯卡普公共果园",
                    [
                        "在果园东北侧（42,11）砍倒指定的成熟传家樱桃树，再砍掉树桩可取得1株种苗。",
                        "此操作会移除这株公共果树。其余15株传家樱桃树和野梅树受保护。",
                    ],
                )
            ],
            "inlineNotes": [
                "地图格42,11的指定树可砍倒并清除树桩取1株苗；会移除原有公共树，不视为无限供应。"
            ],
            "cost": None,
            "shop": "东斯卡普公共果园",
            "purchase": False,
        }
    else:
        require_acquisition_evidence(
            seed == "Lemurkat_Wild_Plum_Tree" and seed in str(locations),
            "wild plum orchard tree",
        )
        detail = "东斯卡普公共果园有预置的野梅树；对应地图格与代码阻止砍伐，不能通过砍这棵树取得可移植树苗。\n种苗获取方式与初次种苗价格待补充，已有树木仍可查询产出。"
    return {
        "methodIds": [],
        "coverage": "not-assessed",
        "summary": "东斯卡普果园原有树，无售苗途径",
        "detail": detail,
        "sources": [ref + "#" + seed, tmx_ref, code_ref],
        "mobileRoutes": [
            _mobile_route(
                "EastScarp_Orchard",
                "东斯卡普公共果园",
                [
                    "果园有原生野梅树，地图和程序均阻止砍伐。当前尚未核实可移植种苗的来源。"
                ],
            )
        ],
        "inlineNotes": [
            "公共果园原有树受保护，不能砍取可移植树苗；已有植株仍可查阅产出。"
        ],
        "cost": None,
        "shop": "东斯卡普公共果园",
        "purchase": False,
    }


def _extra_sources(data, objects, shops, seed, value, *, described_shop_ids):
    """保留已核实的季节性或随机备选方案，成本另按计价规则确定。"""
    require_acquisition_evidence(
        isinstance(described_shop_ids, (set, frozenset))
        and all(isinstance(shop, str) and shop in shops for shop in described_shop_ids),
        "explicit described shop IDs",
    )
    lines, refs, described = [], [], set(described_shop_ids)
    purchases = purchase_sources(seed)
    for found in purchases:
        shop_id = found["shopId"]
        if shop_id in MAIN_SHOPS:
            continue
        entries = [
            entry
            for entry in shops[shop_id]["Items"]
            if entry.get("Id") == found["rule"]
        ]
        require_acquisition_evidence(
            len(entries) == 1, "extra woody offer " + shop_id + "/" + str(found["rule"])
        )
        entry = entries[0]
        if shop_id == "Traveler":
            if shop_id not in described:
                lines.append(
                    "旅行货车：属于可抽中的随机库存；到访不保证有货，售价与数量按当次库存条目。不能将整池出现概率当成这一个品种的出现概率。"
                )
                described.add(shop_id)
                value["mobileRoutes"].append(
                    _mobile_route(
                        str(found["rule"]),
                        "旅行货车",
                        ["随机上架，到访时以实际库存和售价为准。"],
                        shop=shop_id,
                        mode="shop-alternative",
                    )
                )
            refs.append(
                current_asset_reference("Data/Shops", "Traveler/" + str(found["rule"]))
            )
            require_acquisition_evidence(
                found["sourceAsset"] == "Data/Shops", "explicit purchase source asset"
            )
            source_mod_path = found["sourceModPath"]
            if source_mod_path is not None:
                require_acquisition_evidence(
                    isinstance(source_mod_path, str) and bool(source_mod_path.strip()),
                    "explicit purchase Mod source path",
                )
                _, ref = read_mod_source(source_mod_path)
                refs.append(ref)
            continue
        labels = {
            "RSVFestGirls": "山脊村节日女生摊位",
            "RSVFestBoys": "山脊村节日男生摊位",
            "Festival_FestivalOfIce_TravelingMerchant": "冰雪节旅行商人",
            "Festival_NightMarket_MagicBoat_Day3": "夜市第3日魔法货船",
            "Lemurkat.EastScarp_JojaMetroMart": "东斯卡普JojaMetro商店",
        }
        if shop_id not in labels:
            # 主条目已完整描述该路线。Joja 重叠的活动与折扣场景缺少已核实价格。
            continue
        price = entry.get("Price", -1)
        if price is None or price < 0:
            price = objects[seed]["Price"] * (
                1 if entry.get("UseObjectDataPrice") else 2
            )
        price = price_rules.offer_price(price, entry, shops[shop_id])
        require_acquisition_evidence(
            price is not None and price > 0,
            "additional woody price " + shop_id + "/" + seed,
        )
        line = labels[shop_id] + "：" + f"{price:,}g/份"
        notes = []
        if shop_id.startswith("RSVFest"):
            festival, festival_refs = _rsv_gathering()
            notes.append(
                "秋20日“"
                + festival
                + "”期间随机上架，抽中才有售；09:00–18:00到山脊村广场入场"
            )
            refs += festival_refs
        condition = _condition(entry.get("Condition"))
        if condition:
            notes.append(condition)
        limit = entry.get("AvailableStock", -1)
        if limit not in (-1, None):
            notes.append("该库存条目限" + str(limit) + "份" + _stock_scope(entry))
        line += "".join("；" + note for note in notes)
        lines.append(line + "。")
        refs.append(
            current_asset_reference("Data/Shops", shop_id + "/" + str(found["rule"]))
        )
        requires = (
            ["RSV"]
            if shop_id.startswith("RSVFest")
            else ["ES"]
            if shop_id == "Lemurkat.EastScarp_JojaMetroMart"
            else []
        )
        value["mobileRoutes"].append(
            _mobile_route(
                str(found["rule"]),
                labels[shop_id],
                [note + "。" for note in notes],
                shop=shop_id,
                mode="shop-alternative",
                cost=f"{price:,} g",
                requires=requires,
            )
        )
    # 金币购买分类明确排除以物易物。
    if seed == "69" and "DesertFestival_Leo" in shops:
        entries = [
            entry
            for entry in shops["DesertFestival_Leo"]["Items"]
            if norm(entry.get("ItemId")) == seed
        ]
        require_acquisition_evidence(
            len(entries) == 1 and norm(entries[0]["TradeItemId"]) == "CalicoEgg",
            "Leo desert-festival sapling offer",
        )
        entry = entries[0]
        lines.append(
            "沙漠节雷欧摊位：用"
            + str(entry["TradeItemAmount"])
            + "枚卡利科三花蛋兑换1份香蕉树苗；需遇到雷欧摆摊，库存条目限"
            + str(entry["AvailableStock"])
            + "份。"
        )
        refs.append(
            current_asset_reference("Data/Shops", "DesertFestival_Leo/" + entry["Id"])
        )
        value["mobileRoutes"].append(
            _mobile_route(
                str(entry["Id"]),
                "沙漠节雷欧摊位",
                [
                    "雷欧摆摊时可兑换，库存条目限"
                    + str(entry["AvailableStock"])
                    + "份。"
                ],
                shop="DesertFestival_Leo",
                mode="shop-access",
            )
        )
    if lines:
        value["detail"] += "\n其他获取方式：\n" + "\n".join(lines)
    value["sources"] = list(dict.fromkeys(value["sources"] + refs))


def build(data, *, mobile=False):
    """返回以种子为键的说明。成本为稳定金币报价或 None。"""
    require_acquisition_evidence(
        (data.get("profile") == "vanilla") == IS_VANILLA, "woody data/profile mismatch"
    )
    objects, shops = asset("Data/Objects"), asset("Data/Shops")
    for item, obj in objects.items():
        obj["zh"] = _name(data, objects, item)
    result = {}
    for plant in data["plants"]:
        if require_kind_id(plant) == "crop":
            continue
        seed = plant["seed"]
        value = (
            _tea(data, objects)
            if seed == "251"
            else (_withdrawn(seed, objects) if not IS_VANILLA else None)
        )
        if not IS_VANILLA and value is None:
            if seed == "FlashShifter.StardewValleyExpandedCP_Tree_Coin":
                value = _sve_coin(data, objects)
            elif seed == "DN.SnS_ancientglowinghuckleberry.seed":
                value = _sns_tree(data, objects)
            elif seed in (
                "Lemurkat_Heirloom_Cherry_Tree",
                "Lemurkat_Wild_Plum_Tree",
                "Lemurkat.EastScarp_Golden_Apple_Tree",
            ):
                value = _east_scarp(seed)
        if value is None:
            value = _regular_record(data, objects, shops, seed)
        require_acquisition_evidence(
            value is not None, "woody source not yet modeled: " + seed
        )
        _extra_sources(
            data,
            objects,
            shops,
            seed,
            value,
            described_shop_ids={"Traveler"} if seed == "251" else set(),
        )
        if offers(seed, objects):
            value["methodIds"] = sorted(set(value["methodIds"]) | {"purchase"})
            value["coverage"] = "known"
        if not mobile:
            value.pop("mobileRoutes")
        result[seed] = value
    return result
