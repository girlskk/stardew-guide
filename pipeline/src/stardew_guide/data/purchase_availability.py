"""Classify possible gold purchases independently of reference seed costs.

This is a public acquisition filter, not the stock of a particular save/day.
Only supported, captured shop rules are evidence; an empty result says nothing
about crafting, rewards, barter, or other ways to obtain the same seed.
"""

import re
from functools import lru_cache

from stardew_guide.data.guide_context import IS_VANILLA, MODS_ROOT, asset, read_json
from stardew_guide.data.planting_acquisition import SHOP_NAMES
from stardew_guide.domain.crops import object_queries
from stardew_guide.domain.crops import shop_prices as price_rules

PURCHASE_SHOP_NAMES = {
    **SHOP_NAMES,
    "RSVFestGirls": "山脊村节日少女摊位",
    "RSVJericShop": "杰里克商店",
    "FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor": "黄色祝尼魔商人",
}


@lru_cache(None)
def _assets():
    return asset("Data/Objects"), asset("Data/Shops")


@lru_cache(None)
def _captured_random_candidates():
    """Recover CP random alternatives hidden by the current runtime date.

    These two captured files contain unconditional Data/Shops edits. A source
    rule is used only when its same-ID runtime entry exists, its captured
    condition can apply, and its selected runtime object is in the source list.
    This does not emulate arbitrary Content Patcher conditions or patches.
    """
    if IS_VANILLA:
        return {}
    result = {}
    for pack in ("[CP] Cornucopia More Crops", "[CP] Cornucopia More Flowers"):
        source = MODS_ROOT / pack / "data/shop_travelingcart.json"
        if not source.exists():
            continue
        for change in read_json(source).get("Changes", []):
            target = change.get("TargetField") or []
            if (
                change.get("Action") != "EditData"
                or change.get("Target") != "Data/Shops"
                or change.get("When")
                or len(target) != 2
                or target[1] != "Items"
            ):
                continue
            for key, entry in (change.get("Entries") or {}).items():
                if not isinstance(entry, dict):
                    continue
                match = re.fullmatch(
                    r"\{\{Random:\s*([^{}]+)\}\}", entry.get("ItemId") or ""
                )
                if match:
                    candidates = [value.strip() for value in match[1].split(",")]
                    result[(target[0], entry.get("Id", key))] = (
                        candidates,
                        source.relative_to(MODS_ROOT).as_posix(),
                    )
    return result


@lru_cache(None)
def purchase_sources(seed):
    """Return gold purchase routes verified from this profile's shop rules.

    Seasonal, festival, unlock-gated and random offers qualify as possible
    purchases. Their conditions and limits remain attached to each route.
    No price is inferred, and seed_cost is deliberately not consulted.
    """
    seed = object_queries.object_id(seed)
    if seed is None:
        return []
    objects, shops = _assets()
    obj = objects.get(seed)
    if obj is None:
        return []
    random_candidates = _captured_random_candidates()
    found = []
    for shop_id, shop in shops.items():
        if shop.get("Currency", 0) != 0:
            continue
        for entry in shop.get("Items") or []:
            condition = entry.get("Condition") or ""
            if (
                entry.get("TradeItemId")
                or entry.get("IsRecipe")
                or entry.get("AvailableStock") == 0
                or entry.get("MaxItems") == 0
                or price_rules.constant_condition(condition) is False
            ):
                continue
            if not object_queries.purchase_matches(
                entry.get("PerItemCondition"), seed, obj
            ):
                continue
            queries = entry.get("RandomItemId") or [entry.get("ItemId")]
            matched = any(
                object_queries.query_matches(
                    query, seed, obj, avoid_repeat=entry.get("AvoidRepeat", False)
                )
                for query in queries
            )
            restored = False
            source = None
            candidates = random_candidates.get((shop_id, entry.get("Id")))
            if candidates and entry.get("ItemId") in candidates[0]:
                if seed in [object_queries.object_id(value) for value in candidates[0]]:
                    matched = True
                    restored = True
                    source = candidates[1]
            if not matched:
                continue
            random = (
                bool(entry.get("RandomItemId"))
                or restored
                or "RANDOM" in condition.upper()
                or any(
                    str(query or "").startswith(("RANDOM_ITEMS ", "rsv_choose_k "))
                    for query in queries
                )
            )
            limited = random or entry.get("AvailableStock", -1) not in (-1, None)
            notes = []
            if random:
                notes.append("随机出售，不能保证每次到访都有货")
            if "Festival" in shop_id or shop_id.startswith("RSVFest"):
                notes.append("仅节日期间购买")
            if restored:
                notes.append("包含同一已生效规则在其他日期可能抽中的种苗")
            found.append(
                {
                    "shop": PURCHASE_SHOP_NAMES.get(shop_id, shop_id),
                    "shopId": shop_id,
                    "condition": condition,
                    "limited": limited,
                    "random": random,
                    "rule": entry.get("Id"),
                    "note": "；".join(notes),
                    "sourceAsset": "Data/Shops",
                    "sourceModPath": source,
                }
            )
    return found
