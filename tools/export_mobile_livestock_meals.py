"""Export planning inputs from one explicit pair of PC build profiles."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from export_mobile import write


def fields(value, names):
    return {key: value[key] for key in names if key in value}


def livestock(data):
    animal_fields = (
        "id",
        "contentPack",
        "name",
        "House",
        "buy",
        "DaysToMature",
        "DaysToProduce",
        "FriendshipForFasterProduce",
        "ProfessionForFasterProduce",
        "ProduceItemIds",
        "DeluxeProduceItemIds",
        "DeluxeProduceMinimumFriendship",
        "DeluxeProduceCareDivisor",
        "DeluxeProduceLuckMultiplier",
        "GrassEatAmount",
        "CanEatGoldenCrackers",
        "ProfessionForQualityBoost",
    )
    return {
        **fields(
            data,
            (
                "profile",
                "provenance",
                "objects",
                "products",
                "machines",
                "machinePacks",
                "routes",
            ),
        ),
        "pigPlanning": data["pigPlanning"],
        "animals": [fields(animal, animal_fields) for animal in data["animals"]],
    }


def consumption(variant):
    attrs = ("id", "name", "label", "contentPacks", "qualityId", "energy", "health")
    return {
        **fields(variant, attrs),
        "buffs": [
            fields(buff, ("id", "kind", "attributes", "regen", "duration", "label"))
            for buff in variant["buffs"]
        ],
        "actions": [
            fields(action, ("kind", "buffId", "resource", "label"))
            for action in variant["actions"]
        ],
    }


def meals(data):
    event = data["itemEventRules"].get("susan", {})
    active = {
        row["variantId"]: row["active"]
        for item in event.get("consumption", [])
        for row in item["variants"]
    }

    def variants(item):
        for row in item["variants"]:
            extra = active.get(row["id"])
            if row["buffs"] or (extra and extra.get("buffs")):
                value = consumption(row)
                if extra:
                    value["susan"] = consumption({**row, **extra})
                yield value

    items = []
    for item in data["items"]:
        rows = list(variants(item))
        if rows:
            items.append(
                {
                    **fields(item, ("id", "name", "kindId", "contentPack")),
                    "variants": rows,
                }
            )
    return {
        **fields(
            data, ("profile", "source", "labels", "kinds", "sources", "attributes")
        ),
        "items": items,
    }


def comparison(data):
    keys = (
        "id",
        "itemId",
        "categoryId",
        "slot",
        "statsUnits",
        "effectStatusText",
        "usageSummary",
        "mechanismText",
        "conditionText",
        "specialAction",
        "variantRules",
        "effectSummary",
        "weaponType",
        "requires",
    )
    ammo_ids = {
        ammo["itemId"] for row in data["equipment"] for ammo in row.get("ammoRules", [])
    }
    ammo = {
        row["id"]: fields(row, ("name", "pack", "requires"))
        for row in data["items"]
        if row["id"] in ammo_ids
    }
    if ammo_ids != set(ammo):
        raise ValueError(
            "Equipment comparison requires the named records of all ammunition"
        )

    def effect_facts(effect):
        out = fields(
            effect,
            (
                "id",
                "stat",
                "value",
                "unit",
                "conditions",
                "conditionText",
                "text",
                "overview",
            ),
        )
        if "requires" in effect:
            out["requires"] = effect["requires"]
        elif effect.get("projectile", {}).get("Id"):
            # Data/Weapons embeds this projectile in the weapon itself. Once the
            # weapon is visible there is no additional equipment-effect dependency.
            out["requires"] = []
        else:
            raise ValueError(
                f"Equipment effect has no declared dependency scope: {effect['id']}"
            )
        return out

    return {
        "profile": data["profile"],
        "ammo": ammo,
        "items": [
            {
                **fields(row, keys),
                "ammoRules": [
                    fields(a, ("itemId", "baseDamage"))
                    for a in row.get("ammoRules", [])
                ],
                "effects": [effect_facts(effect) for effect in row["effects"]],
            }
            for row in data["equipment"]
        ],
    }


def export(build_root, output_dir):
    specs = [
        ("livestock-planning", "animal-data", livestock),
        ("meals-planning", "cooking-data", meals),
        ("equipment-comparison", "combat-data", comparison),
    ]
    sources = {}
    for name, source, project in specs:
        profiles = {}
        for profile in ("vanilla", "modded"):
            data = json.loads(
                (build_root / profile / "work" / f"{source}.json").read_text("utf-8")
            )
            if data["profile"] != profile:
                raise ValueError(f"Wrong planning input profile: {source} {profile}")
            if source == "animal-data":
                origin = data["provenance"]
                identity = origin["sourceId"], origin["gameVersion"]
            elif source == "cooking-data":
                origin = data["source"]
                identity = origin["id"], origin["gameVersion"].replace(" build ", ".")
            else:
                origin = data["evidence"]
                identity = origin["packageId"], origin["gameVersion"]
            if sources.setdefault(profile, identity) != identity:
                raise ValueError(
                    f"Inconsistent planning source: {source} {profile} {identity}"
                )
            profiles[profile] = project(data)
        write(output_dir / f"{name}.json", {"profiles": profiles})


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--build-root", required=True, type=Path)
    cli.add_argument(
        "--output-dir", default=Path(".build/mobile/inputs/current/data"), type=Path
    )
    options = cli.parse_args()
    export(options.build_root, options.output_dir)
