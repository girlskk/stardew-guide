"""Content ownership for display filtering, never an alternate mod patch merge."""

from functools import lru_cache

from stardew_guide.data.content_packs_crops import rule_packs
from stardew_guide.data.device_acquisition import _mod_source
from stardew_guide.data.guide_context import source_pack, vanilla_asset


@lru_cache(None)
def vanilla_objects():
    return frozenset(vanilla_asset("Data/Objects"))


@lru_cache(None)
def vanilla_machines():
    return frozenset(vanilla_asset("Data/BigCraftables"))


def item_pack(item_id):
    return source_pack(
        str(item_id).removeprefix("(O)").removeprefix("(BC)"), vanilla_objects()
    )


def machine_pack(machine_id):
    value = str(machine_id).removeprefix("(BC)")
    return (
        "AM"
        if value.startswith("Cornucopia_")
        else source_pack(value, vanilla_machines())
    )


@lru_cache(None)
def sns_locations():
    data, _ = _mod_source("Sword & Sorcery/[CP] Sword & Sorcery/Data/MapData.json")
    return {
        key
        for patch in data["Changes"]
        if patch.get("Target") == "Data/Locations"
        for key in patch.get("Entries", {})
        if key.startswith("EastScarp_")
    }


@lru_cache(None)
def vanilla_locations():
    return frozenset(vanilla_asset("Data/Locations"))


@lru_cache(None)
def location_pack(location_id):
    if location_id in vanilla_locations() or location_id in (
        "ocean",
        "freshwater",
        "Mine20",
        "Mine60",
        "Mine100",
    ):
        return "V"
    if location_id.startswith("Custom_Ridgeside_"):
        return "RSV"
    if location_id.startswith("MadDog.BearFam."):
        return "BF"
    if location_id.startswith("EastScarp_"):
        return "SNS" if location_id in sns_locations() else "ES"
    if location_id.startswith("Custom_"):
        return "SVE"
    raise ValueError("Fishing location needs a content owner: " + location_id)


def route_packs(raw, pathsteps, fuels):
    packs = {item_pack(raw)}
    for step in pathsteps:
        packs.update((machine_pack(step["machine"]), item_pack(step["output"])))
        packs.update(rule_packs(step["machine"], step["rule"]))
    packs.update(item_pack(item) for item, _ in fuels)
    return sorted(packs - {"V"})
