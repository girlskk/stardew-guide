"""Finite mobile seed acquisition adapter over current declared source inputs.

Layer: evidence/data adaptation. Normal export reads declared captured shops and
CP patches, then reuses existing shop matching/pricing and acquisition owners.
No PC model, save, installed game or formatted report participates. Gold quotes
are per seed at 100% margins; barter remains a native material amount. Coverage
is partial, and unresolved random prices stay None rather than a copied range.
"""

from __future__ import annotations

import json
import re
from itertools import product
from pathlib import Path

from stardew_guide.data.content_ownership import CREATOR_PACKS
from stardew_guide.data.cooking_localization import (
    object_display_text,
    shop_display_name,
)
from stardew_guide.data.public_assets import read_asset
from stardew_guide.data.source_json import read_source_json
from stardew_guide.domain.crops.shop_prices import (
    constant_condition,
    offer_price,
    offer_price_range,
)

SEASONS = ("spring", "summer", "fall", "winter")
METHOD_LABELS = {
    "purchase": "购买",
    "crafting": "制作",
    "event": "剧情赠送",
    "forage": "采集或挖掘",
    "drop": "怪物掉落",
    "fishing": "钓鱼获取",
    "machine": "设备加工",
}
# These finite producers describe the same shop entries as the structured offer
# projection. Keep their additional notes within the actual channel card.
METHOD_OFFERS = {
    "433": ("Traveler", "(O)433"),
    "347": ("Traveler", "(O)347"),
    "745": ("Festival_EggFestival_Pierre", "(O)745"),
    "Cornucopia_Soybeans": ("Traveler", "Cornucopia.MoreCrops_ExclusiveExtended"),
    "FlashShifter.StardewValleyExpandedCP_Gold_Carrot_Seed": (
        "DesertTrade",
        "FlashShifter.StardewValleyExpandedCP_Gold_Carrot_Seed",
    ),
    "FlashShifter.StardewValleyExpandedCP_Joja_Berry_Starter": (
        "FlashShifter.StardewValleyExpandedCP_ZoeyVendor",
        "FlashShifter.StardewValleyExpandedCP_Joja_Berry_Starter",
    ),
    "FlashShifter.StardewValleyExpandedCP_Joja_Veggie_Seeds": (
        "FlashShifter.StardewValleyExpandedCP_ZoeyVendor",
        "FlashShifter.StardewValleyExpandedCP_Joja_Veggie_Seeds",
    ),
}
TRAVELER_POOLS = {
    "RandomObjects": "旅行货车的杂货随机货位。",
    "Cornucopia.MoreCrops_CommonSeeds": "更多作物的常见种子货位。",
    "Cornucopia.MoreCrops_RareSeeds": "更多作物的稀有种子货位。",
    "Cornucopia.MoreCrops_HerbSeeds": "更多作物的草药种子货位。",
    "Cornucopia.MoreFlowers_Seeds": "更多花卉的种子货位。",
}


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def contains_offer_rule(offer_id, shop_id, rule):
    kind, shop, *members = json.loads(offer_id)
    if shop != shop_id:
        return False
    if kind == "seed-offer":
        return members[0] == rule
    return any(contains_offer_rule(member, shop_id, rule) for member in members)


def declared_condition_evidence(source_root):
    """Resolve the two current seed-unlock events by native event identity."""
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")
    requests = (
        (
            "PLAYER_HAS_SEEN_EVENT Host 57877008",
            "mods/East Scarp REMASTERED/East Scarp NPCs/assets/Eyvinder.json",
            "Data/Events/Town",
            "57877008",
            "addMailReceived Eyvind_Town",
        ),
        (
            "PLAYER_HAS_SEEN_EVENT Current 57879901",
            "mods/East Scarp REMASTERED/East Scarp NPCs/assets/Data/SpecialOrders.json",
            "Data/Events/EastScarp_AideenHouse",
            "57879901",
            "[(O)EastScarp_Bird_Of_Paradise_Seed]",
        ),
    )
    references = {}
    for query, relative, target, event, fragment in requests:
        if relative not in manifest["files"]:
            raise ValueError("Declared seed-unlock event source required: " + relative)
        document = read_source_json(root / relative)
        matches = [
            (key, value)
            for patch in document.get("Changes", [])
            if patch.get("Target") == target
            for key, value in (patch.get("Entries") or {}).items()
            if key.split("/")[0] == event
        ]
        if len(matches) != 1 or fragment not in matches[0][1]:
            raise ValueError("Exact native seed-unlock event changed: " + event)
        references[query] = [
            "public-data:" + relative + "#" + target + "/" + matches[0][0]
        ]
    return references


def declared_shop_dependencies(source_root):
    """Resolve native shop/entry claims from declared CP definitions, not IDs."""
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")
    files = [
        name
        for name in manifest["files"]
        if name.startswith("mods/") and name.endswith(".json")
    ]
    creators = {}
    for name in files:
        if name.endswith("/manifest.json"):
            value = read_source_json(root / name)
            if isinstance(value, dict) and isinstance(value.get("UniqueID"), str):
                creators[name.rsplit("/", 1)[0]] = value["UniqueID"]
    shops, entries, refs, evidence = {}, {}, {}, {}
    for name in files:
        candidates = [
            (folder, uid)
            for folder, uid in creators.items()
            if name.startswith(folder + "/")
        ]
        if not candidates:
            continue
        _, creator = max(candidates, key=lambda row: len(row[0]))
        pack = CREATOR_PACKS.get(creator.casefold())
        if not pack:
            continue
        refs[name] = pack
        refs["public-data:" + name] = pack
        if "/i18n/" in name or name.endswith(("/manifest.json", "/config.json")):
            continue
        raw_text = (root / name).read_text("utf-8-sig")
        if "Data/Shops" not in raw_text and "Data\\\\Shops" not in raw_text:
            continue
        document = read_source_json(root / name)
        if not isinstance(document, dict):
            continue
        for patch in document.get("Changes", []):
            if (
                not isinstance(patch, dict)
                or str(patch.get("Target", "")).replace("\\", "/") != "Data/Shops"
            ):
                continue
            target = patch.get("TargetField") or []
            definitions = patch.get("Entries") or {}
            if not isinstance(definitions, dict):
                continue

            def normalize(value):
                return re.sub(
                    r"\{\{modid\}\}", lambda _: creator, str(value), flags=re.I
                )

            reference = "public-data:" + name
            if not target:
                for shop_id, definition in definitions.items():
                    shop_id = normalize(shop_id)
                    if not isinstance(definition, dict):
                        continue
                    shops.setdefault(shop_id, set()).add(pack)
                    evidence.setdefault(("shop", shop_id), []).append(reference)
                    for row in definition.get("Items") or []:
                        if isinstance(row, dict) and row.get("Id"):
                            rule = normalize(row["Id"])
                            entries.setdefault((shop_id, rule), set()).add(pack)
                            evidence.setdefault(("entry", shop_id, rule), []).append(
                                reference
                            )
            elif len(target) == 1:
                # CP can replace the whole native shop record through its
                # fields; SVE's Joja Items and price modifiers use this form.
                shop_id = normalize(target[0])
                shops.setdefault(shop_id, set()).add(pack)
                evidence.setdefault(("shop", shop_id), []).append(reference)
                for row in definitions.get("Items") or []:
                    if isinstance(row, dict) and row.get("Id"):
                        rule = normalize(row["Id"])
                        entries.setdefault((shop_id, rule), set()).add(pack)
                        evidence.setdefault(("entry", shop_id, rule), []).append(
                            reference
                        )
            elif len(target) == 2 and target[1] == "Items":
                for rule, definition in definitions.items():
                    if isinstance(definition, dict):
                        shop_id, rule = (
                            normalize(target[0]),
                            normalize(definition.get("Id") or rule),
                        )
                        entries.setdefault((shop_id, rule), set()).add(pack)
                        evidence.setdefault(("entry", shop_id, rule), []).append(
                            reference
                        )
    return shops, entries, refs, evidence


def condition_terms(query):
    return frozenset(
        term.strip()
        for term in re.split(r",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)", query or "")
        if term.strip() and constant_condition(term.strip()) is not True
    )


def readable_conditions(query):
    """Describe explicit native terms; unsupported terms stay a visible gap."""
    if not query or constant_condition(query) is True:
        return []
    seasons = {"spring": "春季", "summer": "夏季", "fall": "秋季", "winter": "冬季"}
    notes = []
    unknown = False
    for term in sorted(condition_terms(query)):
        words = term.strip().split()
        if not words:
            continue
        if words[0] == "SEASON" and all(word.lower() in seasons for word in words[1:]):
            notes.append(
                "出售季节：" + "、".join(seasons[word.lower()] for word in words[1:])
            )
        elif (
            words[0] == "YEAR"
            and len(words) in (2, 3)
            and all(word.isdigit() for word in words[1:])
        ):
            notes.append(
                "第"
                + words[1]
                + (
                    "年起"
                    if len(words) == 2
                    else "年"
                    if words[1] == words[2]
                    else "至" + words[2] + "年"
                )
            )
        elif words[0] in ("RANDOM", "SYNCED_RANDOM"):
            notes.append("随机库存，不保证每次到访有货。")
        elif term.strip() in (
            "PLAYER_HAS_SEEN_EVENT Any 502261",
            "!PLAYER_HAS_SEEN_EVENT Any 502261",
        ):
            notes.append(
                "Joja仓库竣工" + ("前" if words[0].startswith("!") else "后") + "购买。"
            )
        elif term.strip() in (
            "IS_PASSIVE_FESTIVAL_TODAY FlashShifter.StardewValleyExpandedCP_JojaDay",
            "!IS_PASSIVE_FESTIVAL_TODAY FlashShifter.StardewValleyExpandedCP_JojaDay",
        ):
            notes.append(("非" if words[0].startswith("!") else "仅") + "Joja日购买。")
        elif term in (
            "PLAYER_HAS_MAIL Current JojaMember",
            "!PLAYER_HAS_MAIL Current JojaMember",
        ):
            notes.append(
                "非Joja会员报价。" if words[0].startswith("!") else "Joja会员报价。"
            )
        elif (
            words[0] in ("PLAYER_FRIENDSHIP_POINTS", "!PLAYER_FRIENDSHIP_POINTS")
            and len(words) == 4
            and words[3].isdigit()
        ):
            actor = {"Jeric": "杰里克", "Kimpoi": "金坡"}.get(words[2], words[2])
            notes.append(
                "与"
                + actor
                + "的友好度"
                + ("不足" if words[0].startswith("!") else "达到")
                + f"{int(words[3]) / 250:g}心。"
            )
        elif words[0] == "DAY_OF_WEEK" and len(words) == 2:
            weekdays = dict(
                Monday="一",
                Tuesday="二",
                Wednesday="三",
                Thursday="四",
                Friday="五",
                Saturday="六",
                Sunday="日",
            )
            notes.append("星期" + weekdays[words[1]] + "购买。")
        elif term == "WORLD_STATE_FIELD VisitsUntilY1Guarantee 0 0":
            notes.append(
                "开启第一年保证完成社区中心选项时，旅行商人保证出售红叶卷心菜种子的指定到访日。"
            )
        elif term == "PLAYER_HAS_SEEN_EVENT Current 57879901":
            notes.append("完成东斯卡普的花卉特别订单后，观看花店交付花卉的后续剧情。")
        elif term == "PLAYER_HAS_SEEN_EVENT Host 57877008":
            notes.append("农场主已观看东斯卡普精灵与乔治在鹈鹕镇重逢的剧情。")
        else:
            unknown = True
    if unknown:
        notes.append("另有解锁或购买条件，当前资料未完整收录。")
    return list(dict.fromkeys(notes))


def price_variants(base, entry, shop, route):
    """Enumerate only unresolved declared modifier predicates, not player saves."""
    terms = condition_terms(route)
    modifiers = [
        *(entry.get("PriceModifiers") or []),
        *(
            (shop.get("PriceModifiers") or [])
            if not entry.get("IgnoreShopPriceModifiers")
            else []
        ),
    ]
    families = []
    for modifier in modifiers:
        query = modifier.get("Condition")
        if (
            constant_condition(query) is not None
            or query in terms
            or ("!" + query if not query.startswith("!") else query[1:]) in terms
        ):
            continue
        if (
            query not in families
            and ("!" + query if not query.startswith("!") else query[1:])
            not in families
        ):
            families.append(query)
    output = []
    for active in product((True, False), repeat=len(families)):
        added = [
            query if enabled else (query[1:] if query.startswith("!") else "!" + query)
            for query, enabled in zip(families, active)
        ]
        branch = terms | set(added)

        def scoped(modifiers):
            return [
                modifier
                for modifier in modifiers or []
                if constant_condition(modifier.get("Condition")) is not None
                or (
                    modifier["Condition"][1:]
                    if modifier["Condition"].startswith("!")
                    else "!" + modifier["Condition"]
                )
                not in branch
            ]

        price_range = offer_price_range(
            base,
            {**entry, "PriceModifiers": scoped(entry.get("PriceModifiers"))},
            {**shop, "PriceModifiers": scoped(shop.get("PriceModifiers"))},
            tuple(branch),
        )
        if price_range is None:
            output.append((branch, None, None))
        elif price_range[0] == price_range[1]:
            output.append((branch, price_range[0], None))
        else:
            output.append((branch, None, price_range))
    return output


def _merge_terms(left, right):
    if left == right:
        return left
    a, b = left - right, right - left
    if len(a) != 1 or len(b) != 1:
        return None
    x, y = next(iter(a)), next(iter(b))
    if x == "!" + y or y == "!" + x:
        return left & right
    first_seasons, second_seasons = x.split(), y.split()
    if (
        first_seasons[:1] == second_seasons[:1] == ["SEASON"]
        and len(first_seasons) > 1
        and len(second_seasons) > 1
    ):
        union = set(first_seasons[1:] + second_seasons[1:])
        if union <= set(SEASONS):
            return (left & right) | {
                "SEASON " + " ".join(season for season in SEASONS if season in union)
            }
    first, second = (
        re.fullmatch(r"YEAR (\d+)(?: (\d+))?", x),
        re.fullmatch(r"YEAR (\d+)(?: (\d+))?", y),
    )
    if first and second:
        intervals = sorted(
            [
                (int(match[1]), int(match[2]) if match[2] else float("inf"))
                for match in (first, second)
            ]
        )
        if intervals[0][1] + 1 >= intervals[1][0]:
            lower, upper = intervals[0][0], max(value[1] for value in intervals)
            merged = left & right
            if not (lower <= 1 and upper == float("inf")):
                merged |= {
                    f"YEAR {lower}"
                    + (f" {int(upper)}" if upper != float("inf") else "")
                }
            return merged
    return None


def merge_offers(records):
    """Merge equivalent native route branches without losing any real restriction."""
    pending = list(records)
    changed = True
    while changed:
        changed = False
        for i, left in enumerate(pending):
            for j in range(i + 1, len(pending)):
                right = pending[j]
                comparable = (
                    "shopId",
                    "kind",
                    "price",
                    "priceRange",
                    "trade",
                    "limited",
                    "contentPacks",
                    "_extra",
                    "_stock",
                )
                if any(left[key] != right[key] for key in comparable):
                    continue
                terms = _merge_terms(left["_terms"], right["_terms"])
                if terms is None:
                    continue
                left["_terms"] = terms
                left["_members"] = sorted(
                    set(left["_members"]) | set(right["_members"])
                )
                left["sourceRefs"] = list(
                    dict.fromkeys([*left["sourceRefs"], *right["sourceRefs"]])
                )
                left["id"] = identity(
                    "seed-offer-group", left["shopId"], *left["_members"]
                )
                pending.pop(j)
                changed = True
                break
            if changed:
                break
    for record in pending:
        terms = record.pop("_terms")
        record["conditions"] = list(
            dict.fromkeys(
                [*readable_conditions(", ".join(sorted(terms))), *record.pop("_extra")]
            )
        )
        if record["shopId"] == "Joja" and not any(
            term.startswith("SEASON ") for term in terms
        ):
            # There is genuinely no season gate on the warehouse and Joja-day
            # routes. Keep that difference explicit rather than merging them
            # into ordinary seasonal offers with the same price.
            if any("仓库竣工" in line for line in record["conditions"]):
                record["conditions"].append("全年出售。")
        record.pop("_members")
        record.pop("_stock")
    return pending


def _label(objects, native, localizer):
    obj = objects.get(native)
    return (
        object_display_text(
            "(O)" + native, localizer.resolve(obj.get("DisplayName") or obj["Name"])
        )
        if obj
        else "兑换材料名称待补充"
    )


def price_for_route(base, entry, shop, condition):
    """Resolve only modifier facts guaranteed by this native purchase route.

    Exact top-level conjunctions can prove a price query or its negation.
    Other conditions remain unknown; no current player state is inferred and
    no price arithmetic is duplicated from the shared price owner.
    """
    terms = {
        term.strip()
        for term in re.split(r",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)", condition or "")
    }
    included = []
    layers = []
    for modifiers in (
        entry.get("PriceModifiers"),
        None if entry.get("IgnoreShopPriceModifiers") else shop.get("PriceModifiers"),
    ):
        active = []
        for modifier in modifiers or []:
            query = modifier.get("Condition")
            if constant_condition(query) is not None:
                active.append(modifier)
            elif query in terms:
                included.append(query)
                active.append(modifier)
            elif (query[1:] if query.startswith("!") else "!" + query) not in terms:
                return None
        layers.append(active)
    return offer_price(
        base,
        {**entry, "PriceModifiers": layers[0]},
        {**shop, "PriceModifiers": layers[1]},
        tuple(included),
    )


def project_offers(
    seed,
    found,
    *,
    objects,
    shops,
    vanilla_shops,
    localizer,
    owners,
    claims,
    profile,
    shop_labels=None,
    condition_evidence=None,
    shop_details=None,
):
    """Project existing parsed offers, preserving original route dependencies."""
    shop_claims, entry_claims, _, claim_refs = claims
    result = []
    source_prefix = "public-data:" + ("game/" if profile == "vanilla" else "content/")
    for offer in found:
        shop_id, rule = offer["shopId"], str(offer["rule"])
        shop = shops[shop_id]
        source_rows = [row for row in shop["Items"] if str(row.get("Id")) == rule]
        if len(source_rows) != 1:
            raise ValueError(
                "Seed shop rule must have one native identity: " + shop_id + "/" + rule
            )
        raw = source_rows[0]
        vanilla_shop = vanilla_shops.get(shop_id, {})
        vanilla_rule = any(
            str(row.get("Id")) == rule for row in vanilla_shop.get("Items") or []
        )
        dependencies = {"V", owners[seed]}
        if not vanilla_shop:
            dependencies.update(shop_claims.get(shop_id, ()))
        elif shop.get("PriceModifiers") != vanilla_shop.get("PriceModifiers"):
            dependencies.update(shop_claims.get(shop_id, ()))
        if not vanilla_rule:
            dependencies.update(entry_claims.get((shop_id, rule), ()))
            if not shop_claims.get(shop_id) and not entry_claims.get((shop_id, rule)):
                # Unknown creation cannot become an always-on vanilla route.
                continue
        try:
            label, label_refs = shop_display_name(
                shop_id, shop, localizer, localizer.strings.get("Strings/NPCNames", {})
            )
        except (ValueError, KeyError):
            label, label_refs = (shop_labels or {}).get(shop_id, "商店名称待补充"), []
        if shop_id == "FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor":
            # The same native shop is verified and named by the existing
            # finite Ancient Seeds acquisition owner.
            label = "祝尼魔森林 · 黄色祝尼魔商店"
        if shop_id == "FlashShifter.StardewValleyExpandedCP_ZoeyVendor":
            name_token = "{{i18n:Morris.10Hearts5.03}}"
            name_dialogue = localizer.resolve(
                name_token, mod_id="FlashShifter.StardewValleyExpandedCP"
            )
            if "佐伊" not in name_dialogue:
                raise ValueError("Declared Chinese Zoey introduction required")
            label = "佐伊的种子商店"
            label_refs.extend(
                localizer.references(
                    name_token, mod_id="FlashShifter.StardewValleyExpandedCP"
                )
            )
        conditions, shop_refs = (shop_details or {}).get(shop_id, ([], []))
        conditions = list(conditions)
        if offer["festival"] and shop_id == "Festival_EggFestival_Pierre":
            conditions.append("春季13日，复活节当天出售。")
        elif offer["festival"] and not shop_id.startswith("Festival_NightMarket_"):
            conditions.append("仅在节庆当天出售。")
        if raw.get("RandomItemId") and "RANDOM" not in (offer["condition"] or ""):
            conditions.append("从当季候选种子中随机上架。")
        if shop_id == "Traveler" and rule in TRAVELER_POOLS:
            conditions.append(TRAVELER_POOLS[rule])
            if rule == "RandomObjects":
                conditions.append("货品按日随机。")
        stock = raw.get("AvailableStock")
        stock_modifiers = raw.get("AvailableStockModifiers") or []
        if type(stock) is int and stock > 0 and not stock_modifiers:
            scope = (
                "每位玩家"
                if raw.get("AvailableStockLimit") in ("Player", 1)
                else "多人共享，"
            )
            conditions.append(f"{scope}限购{stock}份。")
        elif shop_id == "Traveler" and rule in ("RandomObjects", "(O)347"):
            if (
                stock != 1
                or raw.get("AvailableStockLimit") not in (None, "Global", 0)
                or len(stock_modifiers) != 1
                or stock_modifiers[0]["Condition"] != "RANDOM 0.1"
                or stock_modifiers[0]["Modification"] not in (4, "Set")
                or stock_modifiers[0]["Amount"] != 5
                or stock_modifiers[0].get("RandomAmount")
            ):
                raise ValueError("Native traveling-cart stock changed: " + rule)
            conditions.append("多人共享，通常限购1份，偶尔增至5份。")
        trade = None
        if offer["trade"]:
            native = str(raw["TradeItemId"]).removeprefix("(O)")
            trade = dict(
                id=native,
                name=_label(objects, native, localizer),
                amount=raw.get("TradeItemAmount", 1),
            )
            if native in owners:
                dependencies.add(owners[native])
        variants = [
            (
                condition_terms(offer["condition"]),
                None if trade else offer["price"],
                None,
            )
        ]
        price_modifiers = [
            *(raw.get("PriceModifiers") or []),
            *(
                (shop.get("PriceModifiers") or [])
                if not raw.get("IgnoreShopPriceModifiers")
                else []
            ),
        ]
        if not trade and price_modifiers:
            base = raw.get("Price", -1)
            if base is None or base < 0:
                base = objects[seed]["Price"] * (
                    1 if raw.get("UseObjectDataPrice") else 2
                )
            variants = price_variants(base, raw, shop, offer["condition"])
        for terms, price, price_range in variants:
            variant = (
                identity(
                    "price-conditions",
                    *sorted(terms - condition_terms(offer["condition"])),
                )
                if terms != condition_terms(offer["condition"])
                else "reference"
            )
            notes = list(conditions)
            if price is None and price_range is None and not trade:
                notes.append("当前原生报价规则尚未解析。")
            native_id = identity("seed-offer", shop_id, rule, seed, variant)
            result.append(
                dict(
                    id=native_id,
                    shopId=shop_id,
                    shop=label,
                    kind="trade" if trade else "gold",
                    price=price,
                    priceRange=price_range,
                    trade=trade,
                    conditions=[],
                    limited=offer["limited"],
                    contentPacks=sorted(dependencies),
                    _terms=terms,
                    _extra=list(dict.fromkeys(notes)),
                    _members=[native_id],
                    _stock={
                        key: raw.get(key)
                        for key in (
                            "AvailableStock",
                            "AvailableStockLimit",
                            "AvailableStockModifiers",
                            "MaxItems",
                            "RandomItemId",
                            "AvoidRepeat",
                        )
                    },
                    sourceRefs=list(
                        dict.fromkeys(
                            [
                                source_prefix
                                + "Data_Shops.json#"
                                + shop_id
                                + "/"
                                + rule,
                                *claim_refs.get(("shop", shop_id), ()),
                                *claim_refs.get(("entry", shop_id, rule), ()),
                                *(
                                    reference
                                    for term in terms
                                    for reference in (condition_evidence or {}).get(
                                        term, []
                                    )
                                ),
                                *label_refs,
                                *shop_refs,
                            ]
                        )
                    ),
                )
            )
    return merge_offers(result)


def random_seed_offers(shop_id, shop, objects, seed_ids, config):
    """Read explicit random-item pools and apply native traveling-cart filters."""
    from stardew_guide.domain.crops.object_queries import (
        purchase_matches,
        query_matches,
    )

    if shop.get("Currency", 0) != 0:
        return
    for row in shop.get("Items") or []:
        if (
            row.get("AvailableStock") == 0
            or row.get("MaxItems") == 0
            or row.get("IsRecipe")
        ):
            continue
        generic = (
            shop_id == "Traveler"
            and row["Id"] in TRAVELER_POOLS
            and str(row.get("ItemId") or "").startswith("RANDOM_ITEMS (O)")
        )
        queries = [row["ItemId"]] if generic else row.get("RandomItemId") or []
        if not queries or row.get("TradeItemId"):
            continue
        condition = row.get("Condition") or ""
        if token := re.search(r"!?\{\{Enable Extended Crops Pack\}\}", condition):
            if (
                shop_id != "Traveler"
                or not row["Id"].startswith("Cornucopia.MoreCrops_Exclusive")
                or config not in ("true", "false")
            ):
                continue
            enabled = config == str(not token.group().startswith("!")).lower()
            condition = condition.replace(token.group(), str(enabled).lower(), 1)
        if "{{" in condition or constant_condition(condition) is False:
            continue
        for native in seed_ids:
            obj = objects.get(native)
            if (
                not obj
                or not purchase_matches(row.get("PerItemCondition"), native, obj)
                or not any(
                    query_matches(
                        query, native, obj, avoid_repeat=row.get("AvoidRepeat", False)
                    )
                    for query in queries
                )
            ):
                continue
            base = row.get("Price", -1)
            if base is None or base < 0:
                base = obj["Price"] * (1 if row.get("UseObjectDataPrice") else 2)
            yield (
                native,
                dict(
                    shopId=shop_id,
                    rule=row["Id"],
                    price=offer_price(base, row, shop),
                    condition=condition,
                    limited=True,
                    trade=False,
                    festival=False,
                ),
            )


def load(source_root, profile, crops, objects, owners, sources, *, shops=None):
    """Read the same declared source snapshot and reuse finite source owners."""
    from stardew_guide.data.guide_context import asset, manifest, vanilla_asset
    from stardew_guide.data.planting_acquisition import SHOP_NAMES, offers
    from stardew_guide.data.processing_cornucopia_acquisition import (
        special_acquisition as cornucopia,
    )
    from stardew_guide.data.processing_mod_acquisition import (
        special_acquisition as modded,
    )
    from stardew_guide.data.processing_special_acquisition import (
        special_acquisition as ordinary,
    )
    from stardew_guide.data.transition_acquisition import SHOPS, non_shop, shop_details
    from stardew_guide.data.transition_special_acquisition import (
        ancient_seed_machine,
        ancient_seed_shop,
    )

    if shops is None:
        shops = asset("Data/Shops")
    vanilla_shops = vanilla_asset("Data/Shops")
    claims = (
        declared_shop_dependencies(source_root)
        if profile != "vanilla"
        else ({}, {}, {}, {})
    )
    condition_evidence = (
        declared_condition_evidence(source_root) if profile != "vanilla" else {}
    )
    localizer = sources["localizer"]
    data = dict(
        objects={
            native: {"name": _label(objects, native, localizer)} for native in objects
        }
    )
    config = (
        next(
            (
                str(mod["config"]["Enable Extended Crops Pack"]).lower()
                for mod in manifest()["mods"]
                if mod["id"] == "Cornucopia.MoreCrops"
            ),
            None,
        )
        if profile != "vanilla"
        else None
    )
    random_offers = {}
    for shop_id, shop in shops.items():
        for native, offer in random_seed_offers(shop_id, shop, objects, crops, config):
            random_offers.setdefault(native, []).append(offer)
    access_details = {
        shop_id: shop_details(shop_id)
        for shop_id in (
            "Lemurkat.EastScarp_JessieSeedShop",
            "Lemurkat.EastScarp_AideenFlowerShop",
            "Lemurkat.EastScarp_JojaMetroMart",
        )
        if shop_id in shops
    }
    result = {}
    for seed, crop in crops.items():
        parsed_offers = [
            *offers(seed, objects, shops=shops),
            *random_offers.get(seed, ()),
        ]
        projected = project_offers(
            seed,
            parsed_offers,
            objects=objects,
            shops=shops,
            vanilla_shops=vanilla_shops,
            localizer=localizer,
            owners=owners,
            claims=claims,
            profile=profile,
            shop_labels={**SHOP_NAMES, **SHOPS},
            condition_evidence=condition_evidence,
            shop_details=access_details,
        )
        plant = dict(
            seed=seed,
            nativeSeedId=seed,
            harvestRuleId="normal",
            kindId="crop",
            item=str(crop["HarvestItemId"]).removeprefix("(O)"),
        )
        record = (
            ancient_seed_machine()
            if seed == "499"
            else ordinary(plant, data)
            or modded(plant, data)
            or cornucopia(plant, data)
            or non_shop(plant, data)
        )
        methods = [ancient_seed_museum(source_root)] if seed == "499" else []
        if seed == "499":
            for offer in projected:
                if (
                    offer["shopId"]
                    == "FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor"
                ):
                    restriction, reference = ancient_seed_shop()
                    offer["conditions"].append(restriction)
                    offer["sourceRefs"].append(reference)
        if record:
            dependencies = {owners[seed]}
            for reference in record["sources"]:
                for path, owner in claims[2].items():
                    if reference.startswith(path):
                        dependencies.add(owner)
            offer_rule = METHOD_OFFERS.get(seed)
            matching = [
                offer
                for offer in projected
                if offer_rule and contains_offer_rule(offer["id"], *offer_rule)
            ]
            if record["methodIds"] == ["purchase"] and len(matching) == 1:
                offer = matching[0]
                notes = {
                    "433": ["咖啡豆可播种，收获后可留豆扩种。"],
                    "347": [],
                    "745": [],
                    "Cornucopia_Soybeans": ["大豆可直接播种。"],
                    "FlashShifter.StardewValleyExpandedCP_Gold_Carrot_Seed": [
                        "须先能到达沙漠。"
                    ],
                }.get(seed, record["notes"])
                offer["conditions"] = list(
                    dict.fromkeys([*offer["conditions"], *notes])
                )
                offer["sourceRefs"] = list(
                    dict.fromkeys([*offer["sourceRefs"], *record["sources"]])
                )
            else:
                label = "／".join(METHOD_LABELS[kind] for kind in record["methodIds"])
                material_cost = record.get("materialCost")
                source_refs = record["sources"]
                notes = [record["summary"], *record["notes"]]
                if material_cost is not None:
                    material_id = material_cost["id"]
                    material_cost = {
                        **material_cost,
                        "name": _label(objects, material_id, localizer),
                    }
                    notes = record["requirements"]
                    source_refs = [
                        *source_refs,
                        f"public-data:content/Data_Objects.json#{material_id}",
                    ]
                if seed == "885":
                    notes = [record["summary"], record["notes"][0]]
                if not label:
                    label = (
                        "混合种子播种"
                        if seed == "Cornucopia_SweetPotatoSeeds"
                        else "供货说明"
                    )
                    notes = (
                        notes[:2]
                        if seed == "Cornucopia_SweetPotatoSeeds"
                        else notes[:1]
                    )
                methods.append(
                    dict(
                        id=identity("seed-method", seed, *record["methodIds"]),
                        label=label,
                        notes=notes,
                        materialCost=material_cost,
                        contentPacks=sorted(dependencies),
                        sourceRefs=source_refs,
                    )
                )
        if seed == "433":
            methods.append(coffee_drop(source_root, profile))
        result[seed] = dict(
            coverage="partial" if projected or methods else "unknown",
            offers=projected,
            methods=methods,
        )
    return result


def ancient_seed_museum(source_root):
    root = Path(source_root) / "data_sources/assets"
    rewards = read_asset(root, "Data/MuseumRewards")
    reward_ids = ("ancient_seed", "ancient_seed_recipe")
    for reward_id, recipe in zip(reward_ids, (False, True), strict=True):
        reward = rewards[reward_id]
        if (
            reward["TargetContextTags"] != [{"Tag": "id_o_114", "Count": 1}]
            or reward["RewardItemId"] != "(O)499"
            or reward["RewardItemCount"] != 1
            or reward["RewardItemIsRecipe"] is not recipe
            or reward["RewardActions"]
        ):
            raise ValueError("Native museum reward changed: " + reward_id)
    recipes = read_asset(root, "Data/CraftingRecipes")
    if recipes["Ancient Seeds"].split("/")[:5] != [
        "114 1",
        "Field",
        "499",
        "false",
        "null",
    ]:
        raise ValueError("Native Ancient Seeds recipe changed")
    return dict(
        id=identity("seed-method", "499", "museum", *reward_ids),
        label="博物馆捐赠",
        materialCost=None,
        notes=[
            "捐赠上古种子古物后，可在博物馆领取1包上古种子和制作配方。",
            "学会配方后，每件上古种子古物可制作1包上古种子。",
        ],
        contentPacks=["V"],
        sourceRefs=[
            *(
                "public-data:game/Data_MuseumRewards.json#" + reward_id
                for reward_id in reward_ids
            ),
            "public-data:game/Data_CraftingRecipes.json#Ancient Seeds",
        ],
    )


def coffee_drop(source_root, profile):
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")["files"]
    relative = (
        "game/Data_Monsters.json"
        if profile == "vanilla"
        else "content/Data_Monsters.json"
    )
    names = "game/Data_Monsters.zh-CN.json"
    if relative not in manifest or names not in manifest:
        raise ValueError("Coffee bean drop requires declared Data/Monsters evidence")
    native = "Dust Spirit"
    fields = read_source_json(root / relative)[native].split("/")[6].split()
    drops = dict(zip(fields[::2], fields[1::2], strict=True))
    chance = float(drops["433"])
    label = read_source_json(root / names)[native].split("/")[-1]
    return dict(
        id=identity("seed-method", "433", "drop", native),
        label="怪物掉落",
        materialCost=None,
        notes=[f"击败{label}后有{chance:.0%}的基础掉落概率。"],
        contentPacks=["V"],
        sourceRefs=[
            "assets:" + relative + "#" + native,
            "assets:" + names + "#" + native,
        ],
    )
