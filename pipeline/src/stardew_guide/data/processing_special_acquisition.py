"""Verified ordinary-game special seed sources for processing route hints.

These are practical acquisition routes, not an exhaustive list of sources. No
seed prices or profitability calculations are changed by this presentation data.
"""

import hashlib
from functools import lru_cache

from stardew_guide.data.device_acquisition import _asset_source, _supplement
from stardew_guide.data.guide_context import (
    asset,
    read_semantic_bytes,
    semantic_source_ref,
)
from stardew_guide.domain.crops.returns import require_plant_identity

SEED_SPOTS = {
    "CarrotSeeds": ("Spring", "冬季21日至春季23日"),
    "SummerSquashSeeds": ("Summer", "春季24日至夏季20日"),
    "BroccoliSeeds": ("Fall", "夏季21日至秋季20日"),
    "PowdermelonSeeds": ("Winter", "秋季21日至冬季20日"),
}
CODE_HASHES = {
    "game.utility": "2c5174d8a569ed96de326dbb2a93ca33e1b1dc463faa72416960d26f26fe1e40",
    "game.object": "6ff56729633e4f3a039778a56ef715cc0a8e56f31b063b3f6ca243649183db5d",
}


def require(condition, message):
    if not condition:
        raise ValueError("Processing seed acquisition needs revalidation: " + message)


def result(summary, notes, sources, *, method_ids, coverage="known"):
    return {
        "summary": summary,
        "notes": list(notes),
        "sources": list(sources),
        "methodIds": list(method_ids),
        "coverage": coverage,
    }


@lru_cache(None)
def checked_code(evidence_id):
    raw = read_semantic_bytes(evidence_id)
    require(hashlib.sha256(raw).hexdigest() == CODE_HASHES[evidence_id], evidence_id)
    return raw.decode("utf-8-sig").replace("\r\n", "\n")


@lru_cache(None)
def shop_entry(shop_id, seed):
    shop = asset("Data/Shops")[shop_id]
    entries = [
        entry
        for entry in shop["Items"]
        if str(entry.get("ItemId", "")).removeprefix("(O)") == seed
    ]
    require(len(entries) == 1, shop_id + "/" + seed)
    entry = entries[0]
    require(
        shop["Currency"] == 0
        and not shop.get("PriceModifiers")
        and not entry.get("PriceModifiers")
        and not entry.get("TradeItemId")
        and not shop.get("ApplyProfitMargins")
        and not entry.get("ApplyProfitMargins")
        and not entry.get("IsRecipe")
        and not entry.get("PerItemCondition"),
        "plain gold offer " + shop_id + "/" + seed,
    )
    return entry, _asset_source("Data/Shops", shop_id + "/" + entry["Id"])


@lru_cache(None)
def seed_spot(seed):
    utility = checked_code("game.utility")
    body = utility.split("public static Item getRaccoonSeedForCurrentTimeOfYear(", 1)[1]
    body = body.split("public static Vector2 PointToVector2(", 1)[0]
    require(
        "if (Game1.dayOfMonth > ((season == Season.Spring) ? 23 : 20))" in body
        and "season = (Season)((int)(season + 1) % 4);" in body
        and "int num = r.Next(2, 4);" in body,
        "seed-spot season rollover",
    )
    season, dates = SEED_SPOTS[seed]
    require(
        f'case Season.{season}:\n\t\t\titem = ItemRegistry.Create("(O){seed}");'
        in body,
        "seed-spot season " + seed,
    )
    objects = checked_code("game.object")
    block = objects.split(
        'if (base.QualifiedItemId == "(O)590" || base.QualifiedItemId == "(O)SeedSpot")',
        1,
    )[1]
    block = block.split("if (bigCraftable.Value", 1)[0]
    require(
        "if (t is Hoe)" in block
        and 'if (base.QualifiedItemId == "(O)SeedSpot")' in block
        and "Utility.getRaccoonSeedForCurrentTimeOfYear(t.getLastFarmerToUse(), random2)"
        in block,
        "hoe seed-spot output",
    )
    return result(
        f"{dates}，用锄头挖掘地面的种子点可获得。",
        ["每处通常获得2—3包，也可能更多；种子点随机生成，不保证每天能找到。"],
        [
            semantic_source_ref("game.utility", "getRaccoonSeedForCurrentTimeOfYear"),
            semantic_source_ref("game.object", "performToolAction/SeedSpot"),
        ],
        method_ids=["forage"],
    )


@lru_cache(None)
def qi_bean():
    orders, orders_ref = _supplement("Data_SpecialOrders.json")
    labels, labels_ref = _supplement("Strings_SpecialOrderStrings.zh-CN.json")
    order = orders["QiChallenge2"]
    require(
        order["Name"] == "[QiChallenge2_Name]"
        and order["OrderType"] == "Qi"
        and order["SpecialRule"] == "QI_BEANS, DROP_QI_BEANS",
        "Qi bean order rule",
    )
    title = labels["QiChallenge2_Name"]
    entries = [
        entry
        for entry in asset("Data/Locations")["Default"]["ArtifactSpots"]
        if entry.get("ItemId") == "(O)890"
    ]
    require(
        len(entries) == 1
        and entries[0]["Condition"]
        == "PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current DROP_QI_BEANS"
        and entries[0]["MinStack"] == 2
        and entries[0]["MaxStack"] == 5
        and entries[0]["Chance"] == 0.25,
        "Qi bean artifact spot drop",
    )
    return result(
        f"接取齐先生特别订单“{title}”后，任务期间挖掘蚯蚓点有机会获得齐豆。",
        ["属于限时任务种子，不能按普通商店种子规划持续供应；并非每次挖掘都会掉落。"],
        [
            orders_ref + "#QiChallenge2",
            labels_ref + "#QiChallenge2_Name",
            _asset_source("Data/Locations", "Default/ArtifactSpots/(O)890"),
        ],
        method_ids=["forage"],
    )


def special_acquisition(plant, data):
    seed, _ = require_plant_identity(plant)
    if seed in SEED_SPOTS:
        return seed_spot(seed)
    if seed == "890":
        return qi_bean()
    if seed == "745":
        entry, source = shop_entry("Festival_EggFestival_Pierre", seed)
        require(
            entry["Price"] == 100
            and not entry.get("Condition")
            and entry["AvailableStock"] == -1,
            "egg festival strawberry seed offer",
        )
        return result(
            "复活节期间，在皮埃尔的节日摊位购买：100g/包。",
            ["这是节日摊位的售价；规划种植时需留出取得首批种子的时间。"],
            [source],
            method_ids=["purchase"],
        )
    if seed == "347":
        entry, source = shop_entry("Traveler", seed)
        stock_modifiers = entry.get("AvailableStockModifiers") or []
        require(
            entry["Price"] == 1000
            and entry["Condition"] == "SEASON spring summer"
            and entry["AvailableStock"] == 1
            and entry["AvailableStockLimit"] in ("Global", 0)
            and len(stock_modifiers) == 1
            and stock_modifiers[0]["Id"] == "RareMultiplier"
            and stock_modifiers[0]["Condition"] == "RANDOM 0.1"
            and stock_modifiers[0]["Modification"] in ("Set", 4)
            and stock_modifiers[0]["Amount"] == 5
            and not stock_modifiers[0].get("RandomAmount"),
            "traveling cart rare seed offer",
        )
        return result(
            "春、夏季到旅行货车购买：1,000g/包。",
            ["该固定商品通常限1包，偶尔增至5包；多人共享库存。"],
            [source],
            method_ids=["purchase"],
        )
    return None
