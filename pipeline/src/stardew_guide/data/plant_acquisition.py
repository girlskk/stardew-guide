"""Shared, verified player-facing acquisition and cultivation descriptions.

Calculation records keep their original fields. All report views consume this
separate presentation registry instead of exposing legacy status/GSQ notes.
"""

from functools import lru_cache

from stardew_guide.data.guide_context import DATA_ROOT, IS_VANILLA, PACK_LABELS, asset
from stardew_guide.data.planting_acquisition import offers
from stardew_guide.data.processing_cornucopia_acquisition import (
    special_acquisition as cornucopia_special,
)
from stardew_guide.data.processing_mod_acquisition import (
    special_acquisition as mod_special,
)
from stardew_guide.data.processing_planting_conditions import conditions
from stardew_guide.data.processing_special_acquisition import SEED_SPOTS
from stardew_guide.data.processing_special_acquisition import (
    special_acquisition as vanilla_special,
)
from stardew_guide.data.public_assets import asset_reference
from stardew_guide.data.transition_acquisition import acquisition, crop_notes
from stardew_guide.domain.crops.returns import require_kind_id, require_plant_identity


@lru_cache(None)
def crops():
    return asset("Data/Crops")


@lru_cache(None)
def cost_assets():
    return asset("Data/Objects"), asset("Data/Shops")


def cost_notes(plant, data):
    """Explain the existing reference cost without changing the model's value."""
    seed, _ = require_plant_identity(plant)
    cost = plant["cost"]
    notes, sources = [], []
    if require_kind_id(plant) != "crop" or cost is None:
        return notes, sources
    objects, shops = cost_assets()
    shop_source = asset_reference(DATA_ROOT, "Data/Shops", content=not IS_VANILLA)
    object_source = asset_reference(DATA_ROOT, "Data/Objects", content=not IS_VANILLA)
    if seed in SEED_SPOTS:
        expected_trade = {
            "CarrotSeeds": ("310", 1),
            "SummerSquashSeeds": ("92", 15),
            "BroccoliSeeds": ("Moss", 5),
            "PowdermelonSeeds": ("311", 2),
        }[seed]
        shop = shops["Raccoon"]
        rows = [
            r for r in shop["Items"] if str(r.get("ItemId")).removeprefix("(O)") == seed
        ]
        assert len(rows) == 1, seed + ": raccoon trade"
        row = rows[0]
        item, count = expected_trade
        assert (
            str(row["TradeItemId"]).removeprefix("(O)") == item
            and row["TradeItemAmount"] == count
        ), seed + ": raccoon material"
        assert (
            not row.get("Condition")
            and not row.get("PerItemCondition")
            and not row.get("PriceModifiers")
            and not shop.get("PriceModifiers")
        ), seed + ": raccoon trade conditions"
        assert row["MinStack"] in (-1, 1) and row["MaxStack"] in (-1, 1), (
            seed + ": raccoon seed stack"
        )
        assert abs(cost - objects[item]["Price"] * count) < 1e-8, (
            seed + ": raccoon reference cost"
        )
        material = data["objects"][item]["name"]
        notes.extend(
            [
                f"浣熊商店解锁后，也可用{count}份{material}兑换1包种子。",
                f"种苗参考成本{cost:g}g/包按上述兑换材料的普通品质基础直售价折算；挖掘种子点不支付这笔金币。",
            ]
        )
        sources.extend(
            [shop_source + "#Raccoon/" + row["Id"], object_source + "#" + item]
        )
    festival_shops = {
        "745": "Festival_EggFestival_Pierre",
        "Cornucopia_WasabiRootSeeds": "Festival_EggFestival_Pierre",
        "Cornucopia_KiwiSeeds": "Festival_Luau_Pierre",
        "Cornucopia_WatermelonSeeds": "Festival_Luau_Pierre",
    }
    if seed in festival_shops:
        shop_id = festival_shops[seed]
        rows = [r for r in offers(seed, objects) if r["shopId"] == shop_id]
        assert len(rows) == 1 and rows[0]["price"] == cost and rows[0]["festival"], (
            seed + ": festival reference price"
        )
        notes.append(
            "按季初播种规划时须提前留存节日种子；当季首次购买，应将播种日设为节日当天或之后。"
        )
        sources.append(shop_source + "#" + shop_id + "/" + rows[0]["rule"])
    return notes, sources


def inline_notes(plant, source, care):
    """Keep practical conditions in tables, complete alternate steps in details."""
    source_notes = source.get("inlineNotes", source["notes"])
    if require_kind_id(plant) == "crop" and require_plant_identity(plant)[0] == "499":
        # The extended seed-maker workflow belongs to the dialog.  The actual
        # shop prerequisite remains visible without repeating that workflow.
        source_notes = (
            ["完成社区中心修复庆典后，可进入祝尼魔森林购买。"] if not IS_VANILLA else []
        )
    if require_kind_id(plant) == "crop" and require_plant_identity(plant)[0] == "745":
        # The cultivation note already gives the more precise festival timing.
        source_notes = []
    return list(dict.fromkeys([*source_notes, *care["notes"]]))


def build(data):
    registry = {}
    for plant in data["plants"]:
        seed = plant["seed"]
        native_seed, rule = require_plant_identity(plant)
        care = conditions(plant)
        cost_detail, cost_sources = cost_notes(plant, data)
        care["notes"].extend(cost_detail)
        care["sources"].extend(cost_sources)
        if require_kind_id(plant) == "crop" and not plant["seedPurchaseAvailable"]:
            care["notes"].append(
                "按已获得种苗计算，利润不扣获取成本（0g）；尚未拥有时请忽略此作物。"
            )
        if require_kind_id(plant) != "crop":
            value = plant["acquisition"]
            source = {
                "summary": value["summary"],
                "notes": value["detail"].splitlines(),
                "inlineNotes": value["inlineNotes"],
                "sources": value["sources"],
                "methodIds": list(value["methodIds"]),
                "coverage": value["coverage"],
            }
        else:
            source = (
                vanilla_special(plant, data)
                or mod_special(plant, data)
                or cornucopia_special(plant, data)
                or acquisition(plant, data)
            )
            extra = crop_notes(plant)
            # Restrictions belong in the cultivation block, not twice in the
            # source and cultivation blocks with slightly different phrasing.
            source = {**source, "notes": [n for n in source["notes"] if n not in extra]}
            care["notes"].extend(n for n in extra if seed != "499")
        assert source["summary"] and source["sources"], (
            "Missing verified plant acquisition: " + seed
        )
        methods = set(source["methodIds"])
        if offers(native_seed, cost_assets()[0]):
            methods.add("purchase")
        assert methods <= {
            "purchase",
            "crafting",
            "machine",
            "fishing",
            "forage",
            "drop",
            "event",
        }
        coverage = source["coverage"]
        if methods and coverage not in ("known", "partial"):
            coverage = "known"
        assert coverage in ("known", "partial", "unknown", "not-assessed")
        assert coverage != "known" or methods, (
            "Known acquisition requires a positive method: " + seed
        )
        registry[seed] = {
            "name": plant["name"]
            + "（"
            + PACK_LABELS.get(plant["pack"], plant["pack"])
            + "）"
            + ("· 提前收获" if rule == "early-harvest" else ""),
            "summary": source["summary"],
            "methodIds": sorted(methods),
            "coverage": coverage,
            "notes": list(dict.fromkeys(source["notes"])),
            "plantingNotes": list(dict.fromkeys(care["notes"])),
            "inlineNotes": inline_notes(plant, source, care),
            "outdoorSeasonal": care["outdoorSeasonal"],
            "yearRoundLocations": care["yearRoundLocations"],
            "cultivation": care["cultivation"],
            "sources": list(dict.fromkeys(source["sources"] + care["sources"])),
        }
    return registry


def note_text(entry):
    return " ".join(entry["notes"] + entry["plantingNotes"])
