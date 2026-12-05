"""Pure cultivation policy from explicit captured crop and extension records.

Memory contract 1: stable policy IDs, boolean cultivation facts, current
year-round location IDs, and a nullable early-harvest state. All values have no
unit. Evidence paths, translated notes and asset access belong to the adapter.
"""


def _require(condition, message):
    if not condition:
        raise ValueError("Crop cultivation rules need revalidation: " + message)


def _location(seed, crop):
    rules = crop.get("PlantableLocationRules") or []
    # XNB extraction and SMAPI represent the same captured enum values using
    # integers and names respectively; neither is a user preference format.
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
    """Return typed cultivation facts without reading files or a scene.

    seed is the base stable planting ID, crop is its same-scene Data/Crops
    record, early is required bool, and extension is an explicit record/None.
    The adapter supplies the extension only where the early-harvest rule needs
    it. Neither the crop nor extension is mutated.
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
