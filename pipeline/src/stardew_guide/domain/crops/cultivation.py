"""从明确的作物和扩展采集记录执行纯栽培规则。

内存合同 1 提供稳定的规则 ID、布尔栽培事实、当前全年可用地点 ID
及可为 null 的早收状态。这些值均无单位。
证据路径、说明翻译及资产读写由适配器提供。
"""


def _require(condition, message):
    if not condition:
        raise ValueError("Crop cultivation rules need revalidation: " + message)


def _location(seed, crop):
    rules = crop.get("PlantableLocationRules") or []
    # XNB 提取和 SMAPI 分别用整数、名称表示相同的采集枚举值。
    # 两者都是来源格式，用户偏好另有定义。
    signature = {
        (
            r.get("Id"),
            r.get("Condition") or "",
            {3: "Any", 2: "GardenPot"}.get(r.get("PlantedIn"), r.get("PlantedIn")),
            {2: "Deny"}.get(r.get("Result"), r.get("Result")),
        )
        for r in rules
    }
    _require(len(signature) == len(rules), seed + ": duplicate location rules")
    if not signature:
        return "unrestricted", True, ["greenhouse", "gingerIsland"]
    if signature == {
        (
            "NotOutsideUnlessGingerIsland",
            "LOCATION_IS_OUTDOORS Here, !LOCATION_CONTEXT Here Island",
            "Any",
            "Deny",
        )
    }:
        return "island-or-indoor", False, ["greenhouse", "gingerIsland"]
    if signature == {("NoGardenPots", "", "GardenPot", "Deny")}:
        return "no-garden-pots", True, ["greenhouse", "gingerIsland"]
    if signature == {
        (
            "OnlyPlantableInWinterOutside",
            "LOCATION_IS_OUTDOORS Here, LOCATION_CONTEXT Here Island",
            "Any",
            "Deny",
        ),
        ("NotToBePlantedInside", "LOCATION_IS_INDOORS Here", "Any", "Deny"),
    }:
        _require(
            [s.lower() for s in crop["Seasons"]] == ["winter"],
            seed + ": frost crop seasons",
        )
        return "winter-outdoors", True, []
    if signature == {
        ("NotToBePlantedInGreenhouse", "LOCATION_NAME Here Greenhouse", "Any", "Deny"),
        ("NotToBePlantedOutside", "LOCATION_IS_OUTDOORS Here", "Any", "Deny"),
    }:
        return "indoor-except-greenhouse", False, []
    raise ValueError(
        "Crop cultivation rules need revalidation: " + seed + ": " + repr(rules)
    )


def _early_harvest(seed, crop, early, extension):
    if seed != "Cornucopia_MungBeans":
        _require(not early, seed + ": unsupported early harvest variant")
        _require(
            extension is None,
            seed + ": extension must be None without an early harvest rule",
        )
        return None
    _require(
        isinstance(extension, dict), seed + ": missing captured early harvest extension"
    )
    overrides = extension.get("YieldOverrides")
    _require(
        isinstance(overrides, dict) and isinstance(overrides.get("1"), dict),
        seed + ": missing early harvest override",
    )
    phase = crop["DaysInPhase"]
    override = overrides["1"]
    _require(
        isinstance(phase, list)
        and phase
        and phase[0] == 1
        and sum(phase) == 6
        and override.get("IgnoreDefaultDrops") is True
        and override.get("RegrowDays") == -1
        and override.get("NewPhase") == -1,
        seed + ": early harvest timing and termination",
    )
    drops = override.get("Drops")
    _require(
        isinstance(drops, list)
        and bool(drops)
        and all(
            isinstance(d, dict) and d.get("ItemId") == "(O)Cornucopia_BeanSprouts"
            for d in drops
        ),
        seed + ": early harvest output",
    )
    return "selected" if early else "available"


def evaluate(seed, crop, *, early, extension):
    """返回带类型的栽培事实，无需读取文件或场景。

    seed 为稳定的基础种植 ID，crop 为该场景的 Data/Crops 记录。
    early 为必填布尔值，extension 为明确记录或 None。
    适配器仅在早收规则需要扩展记录时提供。输入记录均保留原值。
    """
    _require(
        isinstance(seed, str) and bool(seed) and not seed.isspace(),
        "base seed ID required",
    )
    _require(isinstance(crop, dict), seed + ": crop record required")
    _require(type(early) is bool, seed + ": explicit early boolean required")
    policy, outdoor, locations = _location(seed, crop)
    return {
        "locationPolicy": policy,
        "outdoorSeasonal": outdoor,
        "yearRoundLocations": locations,
        "raised": bool(crop.get("IsRaised")),
        "needsWatering": crop.get("NeedsWatering") is not False,
        "isPaddy": crop.get("IsPaddyCrop") is True,
        "earlyHarvest": _early_harvest(seed, crop, early, extension),
    }
