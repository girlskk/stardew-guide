"Export dated planting and four specialist crop planning tasks from a supplied same-build pair of PC profiles."

import argparse
import json
import os
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def project(model, result, mobile, woody):
    from stardew_guide.domain.crops.prices import MODES, sell
    from stardew_guide.domain.shared.recipe_identity import route_identity
    from stardew_guide.render.crop_inputs import validate_inputs

    validate_inputs(model)
    provenance = {key: result["provenance"][key] for key in ("sourceId", "gameVersion")}
    if any(
        provenance != source["provenance"] or result["profile"] != source["profile"]
        for source in (mobile, woody)
    ):
        raise ValueError(
            "The mobile and PC crop inputs must have the same source, version and profile"
        )
    methods = model["methods"]
    views = model["views"]
    native_wood = {
        (w["kind"], seed.removeprefix("(O)")): w
        for w in woody["plants"]
        if w["kind"] in ("fruit-tree", "bush")
        for seed in (w["nativeId"], *w["seedItemIds"])
    }
    woody_production = {}
    planting = {}
    for plant in model["visiblePlants"]:
        key = plant["seed"]
        source = model["acquisitions"][key]
        item = views["plants"][key]
        if plant["kindId"] in ("fruit-tree", "bush"):
            native = native_wood[plant["kindId"], plant["nativeSeedId"]]
            woody_production[key] = [
                {
                    **{
                        field: rule[field]
                        for field in (
                            "seasons",
                            "dates",
                            "intervalDays",
                            "chance",
                            "minCount",
                            "maxCount",
                            "requires",
                        )
                    },
                    "itemIds": [
                        item_id.removeprefix("(O)") for item_id in rule["itemIds"]
                    ],
                }
                for rule in native["production"]
            ]
        planting[key] = {
            "id": key,
            "seedId": plant["nativeSeedId"],
            "ruleId": plant["harvestRuleId"],
            "itemId": plant["item"],
            "name": plant["name"],
            "kind": plant["kindId"],
            "pack": plant["pack"],
            "seasons": plant["seasons"],
            "types": plant["produceTypeIds"],
            "seedName": item["seedItem"]["name"],
            "amount": item["yield"],
            "growth": plant["growth"],
            "regrow": plant["regrow"],
            "cost": plant["seedCost"],
            "acquisition": source["summary"],
            "outdoor": source["outdoorSeasonal"],
            "locations": source["yearRoundLocations"],
            "care": source["cultivation"],
            "referenceCost": plant["cost"],
        }
    transition = {
        season: [row["seed"] for row in rows]
        for season, rows in model["transition"].items()
    }
    # Native honey without a nearby flower is priced as the unflavoured object.
    wild_honey = {
        mode: sell(result, "340", result["objects"]["340"]["price"], mode)
        for mode in MODES
    }
    aging = {}
    for key, record in views["aging"].items():
        routes = result["routes"][record["itemId"]]
        route = next(
            r
            for r in routes
            if route_identity(record["itemId"], r, seed=record["plantingId"]) == key
        )
        count = route["outputCount"]
        if not isinstance(count, (float, int)) or count <= 0:
            raise ValueError(f"Invalid cask input quantity: {key}")
        aging[key] = {**record, "caskCount": count}
    return {
        "profile": result["profile"],
        "provenance": provenance,
        "plants": planting,
        "methods": methods,
        "machinePacks": model["content"]["machines"],
        "fertilizers": mobile["fertilizers"],
        "woodyProduction": woody_production,
        "transition": transition,
        "honey": views["honey"],
        "wildHoneySaleByMode": wild_honey,
        "aging": aging,
    }


def main():
    import sys

    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root / "pipeline/src"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-root", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        default=root / ".build/mobile/inputs/current/data/planting-planning.json",
    )
    parser.add_argument(
        "--mobile-crops",
        type=Path,
        default=root / ".build/mobile/inputs/current/data/crops.json",
    )
    args = parser.parse_args()
    crops = read(args.mobile_crops)
    woody = read(args.mobile_crops.with_name("plants.json"))
    profiles = {}
    for profile in ("vanilla", "modded"):
        location = args.build_root / profile / "work"
        profiles[profile] = project(
            read(location / "crop-page-model.json"),
            read(location / "results.json"),
            crops["profiles"][profile],
            woody["profiles"][profile],
        )
    payload = {
        "profiles": profiles,
        "annualAlternatives": [
            {
                "withoutPack": a["withoutPack"],
                "seedId": p["seed"]["id"],
                "ruleId": p["ruleId"],
            }
            for a in crops["cropAlternatives"]
            for p in a["crop"]["plantings"]
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix(f".{os.getpid()}.tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False),
        encoding="utf-8",
    )
    temporary.replace(args.output)
    print(f"{args.output}: {args.output.stat().st_size} bytes")


if __name__ == "__main__":
    main()
