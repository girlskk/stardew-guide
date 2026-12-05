"""Explicit native object tags and shared machine input-state adaptation.

Inputs are the same-batch source package and public crop, fish, animal and pond
facts. Outputs retain native IDs, declared quality/preserve states and provenance.
Ordinary object references and supplied quality matrices are not independent
proof that every state has a natural acquisition channel. This adapter neither
reads report models nor evaluates sale, recovery or machine output formulas.
"""

from __future__ import annotations

import re

from stardew_guide.data.cooking_sources import source_ref
from stardew_guide.data.object_ownership_sources import load_object_owners

CATEGORY_TAGS = {
    -5: "category_egg",
    -6: "category_milk",
    -4: "category_fish",
    -75: "category_vegetable",
    -79: "category_fruits",
    -80: "category_flowers",
    -81: "category_greens",
    -14: "category_meat",
    -7: "category_cooking",
    -26: "category_artisan_goods",
}


def _qid(value):
    return value if value.startswith("(O)") else "(O)" + value


def object_tags(item_id, obj, fish):
    tags = set(obj.get("ContextTags") or [])
    tags.add("id_o_" + item_id.lower())
    if obj.get("Name") is not None:
        tags.add("item_" + re.sub("[^a-z0-9]+", "_", obj["Name"].lower()))
    if obj.get("Category") in CATEGORY_TAGS:
        tags.add(CATEGORY_TAGS[obj["Category"]])
    definition = fish.get(item_id, "")
    if obj.get("Category") == -4 and isinstance(definition, str) and "/" in definition:
        tags.add(
            "fish_crab_pot"
            if definition.split("/")[1] == "trap"
            else "fish_legendary"
            if item_id
            in {"159", "160", "163", "682", "775", "898", "899", "900", "901", "902"}
            else "fish_rod"
        )
    return {tag.lower() for tag in tags}


def object_owners(sources):
    """Read current native creation ownership from the explicit source package."""
    return load_object_owners(
        sources["sourceRoot"] / "assets",
        sources["assets"]["Data/Objects"],
        sources["vanilla"]["Data/Objects"],
    )


def build_input_states(sources, *, crops, fish, animals, ponds):
    """Combine declared native input quality/flavor states for machine branches.

    Ordinary references come from objects; higher states retain the supplied
    public harvest/capture/animal facts. No category or display-name guess adds
    higher qualities, and pond roe retains its actual fish preserve and price.
    """
    states = {}
    owners = object_owners(sources)
    internal = {record["id"] for record in sources["internalItems"]}

    def add(
        item_id,
        qualities,
        reference,
        *,
        preserve=None,
        base_price=None,
        price_source=None,
    ):
        item_id = _qid(item_id)
        if item_id in internal or item_id[3:] not in sources["assets"]["Data/Objects"]:
            return
        records = states.setdefault(item_id, [])
        for quality in qualities:
            prior = next(
                (
                    record
                    for record in records
                    if record["quality"] == quality and record["preserve"] == preserve
                ),
                None,
            )
            if prior:
                if reference not in prior["sourceRefs"]:
                    prior["sourceRefs"].append(reference)
                if price_source:
                    prior["priceSource"] = price_source
            else:
                records.append(
                    dict(
                        itemId=item_id,
                        quality=quality,
                        preserve=preserve,
                        contentPack=owners[item_id[3:]],
                        sourceRefs=[reference],
                        **({"basePrice": base_price} if base_price is not None else {}),
                    )
                )
            if price_source:
                for record in records:
                    if record["quality"] == quality and record["preserve"] == preserve:
                        record["priceSource"] = price_source

    for native in sources["assets"]["Data/Objects"]:
        add(native, [0], source_ref(sources, "Data/Objects", native))
    for recipe_id, value in sources["assets"]["Data/CookingRecipes"].items():
        add(
            value.split("/")[2].split()[0],
            [2],
            source_ref(sources, "Data/CookingRecipes", recipe_id),
        )
    for plant in crops["visiblePlants"]:
        for native in plant["yields"]:
            qualities = (
                [0, 1, 2, 4] if plant["kindId"] in ("crop", "fruit-tree") else [0]
            )
            add(
                native,
                qualities,
                "crop-page-model.json#visiblePlants/"
                + plant["seed"]
                + "/yields/"
                + native,
            )
    for record in fish:
        if not all(len(prices) == 4 for prices in record["prices"]):
            raise ValueError("Fish capture facts require four native quality prices")
        add(
            record["id"],
            [0, 1, 2, 4],
            "fish-prices.json#" + record["id"] + "/prices",
            price_source="fish",
        )
    for product in animals["products"]:
        add(product["id"], [0, 1, 2, 4], "animal-data.json#products/" + product["id"])
    for source in ponds["fish"]:
        if not source["canPond"]:
            continue
        for reward in source["rewards"]:
            if reward["reachable"]:
                add(
                    reward["id"],
                    [0],
                    "fish-ponds.json#" + source["id"] + "/" + reward["rewardRuleId"],
                    preserve=_qid(source["id"]) if reward["roe"] else None,
                    base_price=source["roePrice"]
                    if reward["roe"]
                    else reward["salePrice"],
                )
    return states
