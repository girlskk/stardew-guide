"""Readable acquisition routes for outdoor crops used to bridge seasons.

Use captured offers rather than the legacy reference-price note. This is a
curated practical route, not an exhaustive inventory or a personal unlock check.
"""

import json
from functools import lru_cache

from stardew_guide.data.device_acquisition import (
    _mod_source,
)
from stardew_guide.data.device_acquisition import (
    _supplement as order_source,
)
from stardew_guide.data.guide_context import DATA_ROOT, IS_VANILLA, asset
from stardew_guide.data.planting_acquisition import norm, offers, shop_asset
from stardew_guide.data.public_assets import asset_reference
from stardew_guide.data.transition_special_acquisition import special_acquisition
from stardew_guide.data.woody_acquisition import _shop_gate
from stardew_guide.data.woody_acquisition import _supplement as woody_source
from stardew_guide.domain.crops.returns import require_plant_identity

SEASONS = ("spring", "summer", "fall", "winter")
SEASON_NAMES = dict(zip(SEASONS, ("春", "夏", "秋", "冬")))
SHOPS = {
    "SeedShop": "皮埃尔杂货店",
    "Sandy": "沙漠绿洲商店",
    "AnimalShop": "玛妮牧场",
    "IslandTrade": "姜岛商人",
    "Dwarf": "矿井矮人",
    "MadDog.HashtagBearFam_GunShop": "冈纳商店",
    "Lemurkat.EastScarp_JessieSeedShop": "东斯卡普杰西的种子摊",
    "Lemurkat.EastScarp_AideenFlowerShop": "东斯卡普艾登的花摊",
    "Lemurkat.EastScarp_JojaMetroMart": "祖祖城郊的Joja地铁商场",
}
ES = "East Scarp REMASTERED/"


def require(condition, message):
    if not condition:
        raise ValueError("Transition acquisition needs revalidation: " + message)


def asset_ref(name, key):
    reference = asset_reference(DATA_ROOT, name, content=not IS_VANILLA)
    return reference + ("#" + key if key else "")


@lru_cache(None)
def offer_objects():
    # Shop matching needs the complete game objects (context tags and base
    # prices), not the report's compact localized object dictionary.
    return asset("Data/Objects")


@lru_cache(None)
def checked_mod(path, *tokens):
    data, reference = _mod_source(path)
    serialized = json.dumps(data, ensure_ascii=False)
    for token in tokens:
        require(token in serialized, path + ": " + token)
    return data, reference


def result(summary, notes, sources, *, method_ids, coverage="known"):
    return {
        "summary": summary,
        "notes": list(dict.fromkeys(n for n in notes if n)),
        "sources": list(dict.fromkeys(sources)),
        "methodIds": list(method_ids),
        "coverage": coverage,
    }


@lru_cache(None)
def event_requirement(query):
    if query == "PLAYER_HAS_SEEN_EVENT Host 57877008":
        _, ref = checked_mod(
            ES + "East Scarp NPCs/assets/Eyvinder.json",
            "57877008/f Eyvinder 2249/f George 1500/e 57877010/t 1000 1800",
        )
        return "农场主看过埃温德与乔治在镇上重逢的剧情后解锁。", [ref + "#57877008"]
    if query == "PLAYER_HAS_SEEN_EVENT Current 57879901":
        _, ref = checked_mod(
            ES + "East Scarp NPCs/assets/Data/SpecialOrders.json",
            "57879901/n EastScarp.SpecialOrders.AideenFlowersMail/c 1",
        )
        _, mail = checked_mod(
            ES + "East Scarp NPCs/assets/Data/Mail.json",
            "Lemurkat.EastScarp_Aideen_SpecialOrdersBOP",
        )
        return (
            "购买者本人完成艾登任一季节鲜花特别订单，收到邀请后到她家观看赠种剧情；背包至少留1格。",
            [ref + "#57879901", mail + "#Lemurkat.EastScarp_Aideen_SpecialOrdersBOP"],
        )
    raise ValueError("Unsupported transition event condition: " + query)


def condition_parts(query):
    seasons = set(SEASONS)
    first, last = 1, None
    notes, sources = [], []
    for clause in (query or "").split(","):
        clause = clause.strip()
        if not clause or clause.lower() == "true":
            continue
        words = clause.split()
        if words[0] == "SEASON" and all(s.lower() in SEASONS for s in words[1:]):
            seasons &= {s.lower() for s in words[1:]}
        elif words[0] == "YEAR" and len(words) in (2, 3):
            first = max(first, int(words[1]))
            if len(words) == 3:
                last = min(last, int(words[2])) if last is not None else int(words[2])
        elif words[0] == "PLAYER_HAS_SEEN_EVENT":
            note, refs = event_requirement(clause)
            notes.append(note)
            sources.extend(refs)
        elif clause == "RANDOM 0.5":
            notes.append("随机库存，不保证每次到访都有货。")
        else:
            raise ValueError("Unsupported transition offer condition: " + clause)
    return seasons, (first, last), notes, sources


def merged_ranges(ranges):
    merged = []
    for low, high in sorted(
        set(ranges), key=lambda r: (r[0], r[1] if r[1] is not None else float("inf"))
    ):
        if merged and (merged[-1][1] is None or low <= merged[-1][1] + 1):
            old = merged[-1]
            merged[-1] = (
                old[0],
                None if old[1] is None or high is None else max(old[1], high),
            )
        else:
            merged.append((low, high))
    return tuple(merged)


def calendar(found):
    per_season = {s: [] for s in SEASONS}
    notes, sources = [], []
    for offer in found:
        seasons, years, detail, refs = condition_parts(offer["condition"])
        for season in seasons:
            per_season[season].append(years)
        notes.extend(detail)
        sources.extend(refs)
    groups = {}
    for season, ranges in per_season.items():
        if ranges:
            groups.setdefault(merged_ranges(ranges), []).append(season)
    labels = []
    for years, seasons in groups.items():
        season_text = (
            "全年"
            if len(seasons) == 4
            else "、".join(SEASON_NAMES[s] for s in seasons) + "季"
        )
        for first, last in years:
            year = (
                ""
                if first == 1 and last is None
                else (
                    f"第{first}年起，"
                    if last is None
                    else f"第{first}年，"
                    if first == last
                    else f"第{first}至{last}年，"
                )
            )
            labels.append(year + season_text + "出售")
    return "；".join(labels), notes, sources


@lru_cache(None)
def shop_details(shop):
    if shop in ("IslandTrade", "MadDog.HashtagBearFam_GunShop"):
        note, refs = _shop_gate(shop)
        return [note.split("商品另有")[0]], refs
    if shop in (
        "Lemurkat.EastScarp_JessieSeedShop",
        "Lemurkat.EastScarp_AideenFlowerShop",
        "Lemurkat.EastScarp_JojaMetroMart",
    ):
        names, names_ref = checked_mod(ES + "East Scarp NPCs/i18n/Zh/Dispositions.json")
        jessie, aideen = names["Name.Jessie"], names["Name.Aideen"]
        require(
            all(
                isinstance(name, str) and bool(name.strip())
                for name in (jessie, aideen)
            ),
            "ES display labels",
        )
        patches, ref = checked_mod(ES + "East Scarp Core/assets/Data/Shops.json", shop)
        if shop == "Lemurkat.EastScarp_JojaMetroMart":
            _, gate = checked_mod(
                ES + "East Scarp Core/content.json", "191393", "JojaMetroMart"
            )
            return ["完成社区中心庆典后，可从祖祖城郊进入该商场。"], [
                ref,
                gate,
                names_ref,
            ]
        is_jessie = shop == "Lemurkat.EastScarp_JessieSeedShop"
        days = "Wednesday, Friday" if is_jessie else "Monday, Tuesday, Thursday"
        scheduled = [
            change
            for change in patches["Changes"]
            if change.get("Action") == "EditMap"
            and change.get("Target") == "Maps/EastScarp_Village"
            and change.get("When") == {"DayOfWeek": days}
        ]
        expected_tile = {
            "Position": {"X": 23, "Y": 50},
            "Layer": "Buildings",
            "SetProperties": {"Action": f"OpenShop {shop} None 1100 1400 23 49 1 1"},
        }
        require(
            len(scheduled) == 1 and scheduled[0].get("MapTiles") == [expected_tile],
            "ES seed stall opening hours: " + shop,
        )
        owners = shop_asset()[shop]["Owners"]
        owner_ref = asset_ref("Data/Shops", shop + "/Owners")
        if is_jessie:
            require(
                len(owners) == 1
                and owners[0].get("Name") == "Jessie"
                and owners[0].get("Type") == "NamedNpc"
                and not owners[0].get("Condition")
                and not owners[0].get("ClosedMessage"),
                "Jessie must be at the stall",
            )
            return [
                "周三、周五11:00–14:00出摊；需"
                + jessie
                + "在摊位，建议换季前提前备种。"
            ], [ref, names_ref, owner_ref]
        unattended = [
            change
            for change in patches["Changes"]
            if change.get("Action") == "EditMap"
            and change.get("Target") == "Maps/EastScarp_Village"
            and change.get("When") == {"Day": "2, 16"}
        ]
        unattended_tile = {
            "Position": {"X": 23, "Y": 50},
            "Layer": "Buildings",
            "SetProperties": {"Action": f"OpenShop {shop} None 1100 1400"},
        }
        require(
            len(unattended) == 1
            and unattended[0].get("MapTiles") == [unattended_tile]
            and any(
                owner.get("Type") == "None"
                and not owner.get("Condition")
                and not owner.get("ClosedMessage")
                for owner in owners
            ),
            "Aideen unattended shop availability",
        )
        return [
            "周一、周二、周四11:00–14:00营业；"
            + aideen
            + "不在时可自助购买，建议换季前提前备种。"
        ], [ref, names_ref, owner_ref]
    return [], []


def crop_notes(plant):
    notes = []
    if plant.get("bonusSeeds"):
        notes.append(
            f"每次收获平均额外获得{plant['bonusSeeds']:g}粒种子；参考成本未抵扣附赠种子。"
        )
    if require_plant_identity(plant)[0] == "499":
        notes.append("不能种在花盆中；可在普通农田或温室土壤种植。")
    elif require_plant_identity(plant)[0] == "483":
        notes.append("收获还可能获得干草，未计入表内收益。")
    elif require_plant_identity(plant)[0] == "431":
        notes.append("收获可附赠种子；参考成本未抵扣附赠种子。")
    return notes


def non_shop(plant, data):
    seed, _ = require_plant_identity(plant)
    if seed == "885":
        recipe = asset("Data/CraftingRecipes")["Fiber Seeds"]
        require(
            recipe.split("/")[0] == "770 1 92 5 330 1"
            and recipe.split("/")[2] == "885 4",
            "fiber recipe",
        )
        orders, order_ref = order_source("Data_SpecialOrders.json")
        labels, labels_ref = order_source("Strings_SpecialOrderStrings.zh-CN.json")
        mail, mail_ref = woody_source("Data_mail.json")
        require(
            any(
                r["Type"] == "Mail" and r["Data"]["MailReceived"] == "linusTrashCleanup"
                for r in orders["Linus"]["Rewards"]
            )
            and "craftingRecipe Fiber_Seeds" in mail["linusTrashCleanup"],
            "fiber recipe reward",
        )
        return result(
            "制作：混合种子×1＋纤维×5＋黏土×1，可得4粒纤维种子。",
            [
                "完成莱纳斯“" + labels["Linus_Name"] + "”特别订单后，从回信学会配方。",
                "7.5g/格为材料基础直售价折算，并非购种价；须自行准备混合种子。",
            ],
            [
                asset_ref("Data/CraftingRecipes", "Fiber Seeds"),
                order_ref + "#Linus",
                labels_ref + "#Linus_Name",
                mail_ref + "#linusTrashCleanup",
            ],
            method_ids=["crafting"],
        )
    if seed == "433":
        matches = [
            o for o in offers(seed, offer_objects()) if o["shopId"] == "Traveler"
        ]
        require(
            len(matches) == 1
            and matches[0]["condition"]
            == "SEASON fall winter, SYNCED_RANDOM day cart_coffee_bean 0.25",
            "coffee cart condition",
        )
        require(plant["item"] == seed, "coffee beans are both seeds and harvest")
        return result(
            f"旅行货车：秋、冬季随机出售，{matches[0]['price']:g}g。",
            ["不保证到访时有货；咖啡豆本身可播种，收获后可留豆扩种。"],
            [
                asset_ref("Data/Shops", "Traveler/" + matches[0]["rule"]),
                asset_ref("Data/Crops", seed),
            ],
            method_ids=["purchase"],
        )
    if seed == "EastScarp_Moonflower_Seed":
        _, ref = checked_mod(
            ES + "East Scarp NPCs/assets/Leximonster.json",
            "57872024/f Leximonster 2500/t 800 1600/w sunny",
            "[(O)EastScarp_Moonflower_Seed]",
        )
        return result(
            "莱西10心剧情赠送月光花种子，种下后收获珍珠。",
            ["晴天08:00–16:00进入东斯卡普海边洞窟触发；剧情赠送，不是无限购种。"],
            [ref + "#57872024"],
            method_ids=["event"],
        )
    if seed == "Lemurkat.EastScarp_GiggleFitSeeds":
        locations = asset("Data/Locations")
        for location, expected in [
            ("EastScarp_Orchard", {"winter fall", "spring summer"}),
            ("EastScarp_FairyPool", {"winter fall"}),
        ]:
            clauses = {
                r["Condition"].removeprefix("LOCATION_SEASON Here ")
                for r in locations[location]["ArtifactSpots"]
                if norm(r.get("ItemId")) == seed
            }
            require(clauses == expected, "Gigglefit dig spots: " + location)
        labels, labels_ref = checked_mod(
            ES + "East Scarp Core/i18n/zh.json",
            "EastScarp.Locations.Orchard",
            "EastScarp.Locations.FairyPool",
        )
        orchard, fairy_pool = (
            labels["EastScarp.Locations.Orchard"],
            labels["EastScarp.Locations.FairyPool"],
        )
        require(
            all(
                isinstance(name, str) and bool(name.strip())
                for name in (orchard, fairy_pool)
            ),
            "ES location display labels",
        )
        return result(
            "东斯卡普挖掘蚯蚓点随机获得：" + orchard + "全年、" + fairy_pool + "秋冬。",
            ["没有固定购种价；建议获得后预留种子，不能保证临近换季时挖到。"],
            [
                asset_ref("Data/Locations", "EastScarp_Orchard/ArtifactSpots"),
                asset_ref("Data/Locations", "EastScarp_FairyPool/ArtifactSpots"),
                labels_ref,
            ],
            method_ids=["forage"],
        )
    return special_acquisition(plant, data)


def acquisition(plant, data):
    special = non_shop(plant, data)
    if special:
        special["notes"] = list(dict.fromkeys(special["notes"] + crop_notes(plant)))
        return special
    found = [
        o
        for o in offers(require_plant_identity(plant)[0], offer_objects())
        if o["shopId"] in SHOPS and o["price"] is not None
    ]
    require(found, "no verified practical acquisition for " + plant["seed"])
    # Prefer a regular coin purchase at the reference price. Festival offers
    # are not selected merely because they appeared first in the asset.
    chosen = min(
        found,
        key=lambda o: (
            o["limited"],
            o["trade"],
            o["price"] != plant["cost"],
            o["price"],
            list(SHOPS).index(o["shopId"]),
        ),
    )
    equivalent = [
        o
        for o in found
        if (o["shopId"], o["price"], o["trade"], o["limited"])
        == (chosen["shopId"], chosen["price"], chosen["trade"], chosen["limited"])
    ]
    calendar_text, notes, references = calendar(equivalent)
    shop = shop_asset()[chosen["shopId"]]
    entries = [
        e for e in shop["Items"] if e.get("Id") in {o["rule"] for o in equivalent}
    ]
    require(entries, "shop item rules for " + plant["seed"])
    if chosen["trade"]:
        trades = {
            (norm(e["TradeItemId"]), e.get("TradeItemAmount", 1)) for e in entries
        }
        require(len(trades) == 1, "ambiguous trade materials")
        item, amount = next(iter(trades))
        name = data["objects"][item]["name"]
        summary = f"{SHOPS[chosen['shopId']]}：用{amount:g}个{name}兑换种子。"
        notes.append("参考成本按兑换材料基础直售价折算，并非金币售价。")
    else:
        if any("RANDOM" in o["condition"] for o in equivalent):
            calendar_text = calendar_text.replace("出售", "随机出售")
        summary = f"{SHOPS[chosen['shopId']]}：{calendar_text}，{chosen['price']:g}g。"
    for entry in entries:
        stock = entry.get("AvailableStock", -1)
        if stock is None:
            notes.append("库存数量未固定，不作无限购种。")
        elif stock >= 0:
            scope = (
                "每位玩家"
                if entry.get("AvailableStockLimit") == "Player"
                else "多人共享"
            )
            notes.append(f"库存上限{stock}粒（{scope}），不作无限购种。")
    detail, refs = shop_details(chosen["shopId"])
    notes.extend(detail)
    notes.extend(crop_notes(plant))
    references.extend(refs)
    references.extend(
        asset_ref("Data/Shops", o["shopId"] + "/" + str(o["rule"])) for o in equivalent
    )
    if plant.get("bonusSeeds"):
        references.append(
            asset_ref(
                "spacechase0.SpaceCore/CropExtensionData",
                require_plant_identity(plant)[0],
            )
        )
    return result(summary, notes, references, method_ids=["purchase"])
