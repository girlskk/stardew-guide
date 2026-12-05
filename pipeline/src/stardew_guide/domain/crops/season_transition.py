"""可在相邻季节切换时存活的普通户外作物。"""

from stardew_guide.domain.crops.returns import require_kind_id, require_plant_identity

SEASONS = ["spring", "summer", "fall", "winter"]


def build_transition_data(data, crops, unlocks, descriptions):
    unlocks = {p["seed"]: p for p in unlocks}
    result = {s: [] for s in SEASONS}
    for plant in data["plants"]:
        native_seed, rule = require_plant_identity(plant)
        if require_kind_id(plant) != "crop" or rule == "early-harvest":
            continue
        seed = plant["seed"]
        crop = crops.get(native_seed)
        unlock = unlocks.get(seed)
        if not crop or not unlock or unlock["unlock"] == "disabled":
            continue
        if native_seed == "890":
            continue
        # 获取适配器已经解释完整的地点规则签名。
        # 展示说明和各规则名称只供展示，不参与栽培规则计算。
        source = descriptions.get(seed)
        if (
            not isinstance(source, dict)
            or type(source.get("outdoorSeasonal")) is not bool
        ):
            raise ValueError(
                "Transition crop requires explicit outdoorSeasonal boolean: " + seed
            )
        if not source["outdoorSeasonal"]:
            continue
        allowed = {s.lower() for s in crop["Seasons"]}
        seasons = [s for s in SEASONS if s in allowed]
        for index, season in enumerate(SEASONS):
            following = SEASONS[(index + 1) % 4]
            if season not in seasons or following not in seasons:
                continue
            consecutive = 1
            while consecutive < 4 and SEASONS[(index + consecutive) % 4] in seasons:
                consecutive += 1
            result[season].append(
                {
                    "seed": seed,
                    "label": unlock["label"],
                    "unlock": unlock["unlock"],
                    "unlockLabel": unlock["unlockLabel"],
                    "purchaseSummary": " ".join(
                        [source["summary"], *source["inlineNotes"]]
                    ),
                    "seasons": seasons,
                    "consecutive": consecutive,
                    "lastSeason": SEASONS[(index + consecutive - 1) % 4],
                    "growth": sum(crop["DaysInPhase"]),
                    "regrow": crop.get("RegrowDays", -1),
                    "cost": plant["cost"],
                    "acquisition": source,
                    "watering": crop.get("NeedsWatering", True),
                    "raised": crop.get("IsRaised", False),
                }
            )
    return result
