"""Derive seed offers from the selected environment's shop asset.

An offer establishes a conditional acquisition route, not that a reader has
unlocked it. Unsupported queries stay unknown instead of becoming free seeds.
"""

import re
from functools import lru_cache

from stardew_guide.data.guide_context import asset
from stardew_guide.domain.crops import object_queries
from stardew_guide.domain.crops import shop_prices as price_rules

SHOP_NAMES = {
    "SeedShop": "皮埃尔",
    "Sandy": "沙漠绿洲",
    "AnimalShop": "玛妮",
    "IslandTrade": "姜岛商人",
    "Carpenter": "罗宾",
    "Dwarf": "矮人",
    "Joja": "Joja",
    "Traveler": "旅行货车",
    "Festival_EggFestival_Pierre": "复活节皮埃尔商店",
    "RSVKimpoiShop": "金坡商店",
}


@lru_cache(None)
def shop_asset():
    return asset("Data/Shops")


def norm(value):
    return re.sub(r"^\([A-Za-z]+\)", "", str(value or ""))


def conditional_price_note(value, entry, shop):
    modifiers = list(entry.get("PriceModifiers") or [])
    if not entry.get("IgnoreShopPriceModifiers"):
        modifiers += shop.get("PriceModifiers") or []
    conditions = list(
        dict.fromkeys(
            m.get("Condition")
            for m in modifiers
            if price_rules.constant_condition(m.get("Condition")) is None
        )
    )
    if not conditions:
        return ""
    notes = ["参考价不计条件价格调整"]
    for condition in conditions:
        price = price_rules.offer_price(value, entry, shop, (condition,))
        friendship = re.fullmatch(
            r"PLAYER_FRIENDSHIP_POINTS Current (\S+) (\d+)", condition
        )
        label = condition
        if friendship:
            npc, points = friendship.groups()
            npc = {"Kimpoi": "金坡"}.get(npc, npc)
            label = f"与{npc}友好度达到{int(points) / 250:g}心"
        notes.append(
            label
            + (f"时为{price:g}g" if price is not None else "时价格另按商店规则调整")
        )
    return "；".join(notes)


def offers(seed, objects, *, shops=None):
    obj = objects.get(seed)
    if not obj:
        return []
    found = []
    for shop_id, shop in (shop_asset() if shops is None else shops).items():
        for entry in shop.get("Items") or []:
            if entry.get("AvailableStock") == 0 or entry.get("MaxItems") == 0:
                continue
            if shop.get("Currency", 0) != 0 and not norm(entry.get("TradeItemId")):
                continue
            iid = entry.get("ItemId") or ""
            generic = iid in ["ALL_ITEMS (O)", "ALL_ITEMS Object"]
            if norm(iid) != seed and not (
                generic
                and object_queries.reference_matches(
                    entry.get("PerItemCondition"), seed, obj
                )
            ):
                continue
            if not generic and not object_queries.reference_matches(
                entry.get("PerItemCondition"), seed, obj
            ):
                continue
            condition = entry.get("Condition") or ""
            if price_rules.constant_condition(condition) is False:
                continue
            if entry.get("IsRecipe"):
                continue
            trade = norm(entry.get("TradeItemId"))
            note = ""
            if trade:
                amount = entry.get("TradeItemAmount", 1)
                price = objects.get(trade, {}).get("Price")
                price = price * amount if price is not None else None
                note = f"兑换 {amount}×{objects.get(trade, {}).get('zh', trade)}；按基础直售价折算"
            else:
                price = entry.get("Price", -1)
                if price is None or price < 0:
                    price = obj.get("Price", 0) * (
                        1 if entry.get("UseObjectDataPrice") else 2
                    )
                base_price = price
                price = price_rules.offer_price(base_price, entry, shop)
                if price is not None:
                    note = conditional_price_note(base_price, entry, shop)
            # A scheduled festival is a purchase window, not a stock limit.
            # Explicitly unlimited festival offers retain their verified price.
            festival = "Festival" in shop_id
            if shop_id == "Festival_EggFestival_Pierre":
                note += "；春13日节日期间购买；春1日播种模型须提前留种，当年首次购买请把播种日设为春13日或之后"
            elif festival:
                note += "；仅节日期间购买；季初播种及重复补种须预先备足种子，不能假设平日商店开放"
            limited = (
                "RANDOM" in condition
                or "Traveler" in shop_id
                or entry.get("AvailableStock", -1) not in [-1, None]
            )
            found.append(
                dict(
                    shop=SHOP_NAMES.get(shop_id, shop_id),
                    shopId=shop_id,
                    price=price,
                    condition=condition,
                    note=note.strip("；"),
                    limited=limited,
                    festival=festival,
                    rule=entry.get("Id"),
                    trade=bool(trade),
                )
            )
    return found


def seed_cost(seed, objects):
    found = offers(seed, objects)
    reference = price_rules.reference_quote(found)
    if reference is not None:
        chosen = found[reference["offerIndex"]]
        condition = chosen["condition"]
        status = "条件商店：请核对解锁条件" if condition else "商店条目：需能进入该商店"
        if chosen["festival"]:
            status = "节日期间购买；季初种植须提前留种"
        if chosen["limited"]:
            status = "限量／随机获取；不作无限购种"
        detail = "；".join(
            filter(
                None,
                [
                    chosen["note"],
                    "条件：" + condition if condition else "",
                    f"商店规则：{chosen['shopId']}/{chosen['rule']}",
                ],
            )
        )
        return {
            "price": reference["price"],
            "shop": chosen["shop"],
            "status": status,
            "detail": detail,
            "quoteFound": True,
        }
    return {
        "price": None,
        "shop": "获取条件待确认",
        "status": "待确认；未建立稳定种苗成本",
        "detail": "当前资产中没有已解析的稳定商店报价；不能视作免费或已解锁",
        "quoteFound": False,
    }
