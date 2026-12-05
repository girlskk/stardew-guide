"""Verified planting restrictions retained alongside processing acquisitions.

Processing compares ingredients already owned, so these notes describe how a
crop can be grown rather than filtering recipes by the reader's save progress.
"""

from functools import lru_cache

from stardew_guide.data.guide_context import (
    DATA_ROOT,
    IS_VANILLA,
    asset,
    read_semantic_text,
    semantic_source_ref,
)
from stardew_guide.data.public_assets import asset_reference
from stardew_guide.domain.crops import cultivation
from stardew_guide.domain.crops.returns import require_kind_id, require_plant_identity


def _require(condition, message):
    if not condition:
        raise ValueError("Processing planting conditions need revalidation: " + message)


def _reference(asset_name, key):
    reference = asset_reference(DATA_ROOT, asset_name, content=not IS_VANILLA)
    return reference + ("#" + key if key else "")


@lru_cache(None)
def _crops():
    return asset("Data/Crops")


@lru_cache(None)
def _extensions():
    return asset("spacechase0.SpaceCore/CropExtensionData")


def conditions(plant, *, native_crop=None):
    """Return plain-language notes and captured references for one plant."""
    if require_kind_id(plant) != "crop":
        return {
            "notes": [],
            "sources": [],
            "outdoorSeasonal": False,
            "yearRoundLocations": [],
            "cultivation": None,
        }
    raw_seed = plant["seed"]
    seed, rule = require_plant_identity(plant)
    early = rule == "early-harvest"
    crop = _crops().get(seed) if native_crop is None else native_crop
    _require(crop is not None, raw_seed + ": missing captured crop")
    extension = _extensions().get(seed) if seed == "Cornucopia_MungBeans" else None
    policy = cultivation.evaluate(seed, crop, early=early, extension=extension)
    location_notes = {
        "unrestricted": [],
        "island-or-indoor": ["户外仅限姜岛；也可在温室等室内种植。"],
        "no-garden-pots": ["不能种在花盆中；可在农田或温室土壤种植。"],
        "winter-outdoors": ["仅冬季非姜岛的户外可种；温室及其他室内、姜岛均不可种。"],
        "indoor-except-greenhouse": ["仅室内可种，但普通温室除外；户外不可种。"],
    }
    notes = location_notes[policy["locationPolicy"]]
    if policy["raised"]:
        notes.append("搭架作物会阻挡通行，种植时应预留通道。")
    if not policy["needsWatering"]:
        notes.append("无需浇水。")
    source = (
        _reference("Data/Crops", seed)
        if native_crop is None
        else asset_reference(DATA_ROOT, "Data/Crops", content=False) + "#" + seed
    )
    sources = [source]
    if policy["isPaddy"]:
        crop_rule = read_semantic_text("game.crop-paddy")
        dirt_rule = read_semantic_text("game.hoe-dirt-paddy")
        _require(
            "GetData()?.IsPaddyCrop ?? false" in crop_rule
            and "int num = 3;" in dirt_rule
            and " is IndoorPot" in dirt_rule
            and "Location.isWaterTile" in dirt_rule
            and all(
                fragment in dirt_rule
                for fragment in (
                    "num2 += 0.25f;",
                    "num2 += 0.1f;",
                    "Math.Ceiling",
                    "num4 < 3",
                )
            ),
            seed + ": current native paddy semantics",
        )
        sources.extend(
            [
                semantic_source_ref("game.crop-paddy", "isPaddyCrop"),
                semantic_source_ref("game.hoe-dirt-paddy", "paddyWaterCheck"),
            ]
        )
        notes.append(
            "周围横纵各3格内有水域时，可自动保持浇水并加快首次成熟；花盆不享受临水效果。"
        )
    if policy["earlyHarvest"] is not None:
        notes.append(
            "提前采收和成熟采收都能获得豆芽。成熟时还能收获可再次播种的绿豆，提前采收后植株会消失。"
        )
        sources.extend(
            [
                _reference("Data/Crops", seed),
                _reference("spacechase0.SpaceCore/CropExtensionData", seed),
            ]
        )
    return {
        "notes": list(dict.fromkeys(notes)),
        "outdoorSeasonal": policy["outdoorSeasonal"],
        "yearRoundLocations": policy["yearRoundLocations"],
        "cultivation": policy,
        "sources": list(dict.fromkeys(sources)),
    }
