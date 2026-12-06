"""从原生资产与语义证据准备场景中的种植条件。"""

from functools import lru_cache

from pipeline.data.cultivation_notes import cultivation_notes
from pipeline.data.guide_context import (
    DATA_ROOT,
    IS_VANILLA,
    asset,
    read_semantic_text,
    semantic_source_ref,
)
from pipeline.data.public_assets import asset_reference
from pipeline.domain.crops import cultivation
from pipeline.domain.crops.returns import require_kind_id, require_plant_identity


def _require(condition, message):
    if not condition:
        raise ValueError("Planting conditions need revalidation: " + message)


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
    """返回一株植物的可读说明与采集引用。"""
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
    if policy["earlyHarvest"] is not None:
        sources.extend(
            [
                _reference("Data/Crops", seed),
                _reference("spacechase0.SpaceCore/CropExtensionData", seed),
            ]
        )
    return {
        "notes": cultivation_notes(policy),
        "outdoorSeasonal": policy["outdoorSeasonal"],
        "yearRoundLocations": policy["yearRoundLocations"],
        "cultivation": policy,
        "sources": list(dict.fromkeys(sources)),
    }
