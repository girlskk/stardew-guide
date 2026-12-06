"""从公开游戏证据及同批结构化场景生成手机输入。"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from pipeline.build.mobile_input_delivery import MobileInputDelivery, read
from pipeline.data.mobile_artisan_codec import read_artisan_data
from pipeline.data.mobile_catalogue_links import (
    monster_links,
    object_catalogue_links,
)
from pipeline.data.public_icons import ui_images

ASSET_SOURCE_FIELDS = ("sourceId", "gameVersion", "capturedAt")
PLANNING_FACTS = (
    "cooking-data.json",
    "planting-facts.json",
    "animal-data.json",
    "combat-data.json",
    "fishing-sites-data.json",
    "fish-ponds.json",
    "fish-prices.json",
)
BORROWED_FACTS = {
    "cooking": ("cooking-data.json",),
    "recovery": ("cooking-data.json",),
    "monsters": ("combat-data.json",),
    "planning": PLANNING_FACTS,
}


def main(workspace, argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--artisan-only", action="store_true")
    selection.add_argument("--devices-only", action="store_true")
    selection.add_argument("--animals-only", action="store_true")
    selection.add_argument(
        "--planning-only",
        action="store_true",
        help="Project planning data from the supplied same-batch structured work inputs",
    )
    selection.add_argument(
        "--cooking-only",
        action="store_true",
        help="Project the cooking catalogue from the supplied same-batch structured work inputs",
    )
    selection.add_argument(
        "--monsters-only",
        action="store_true",
        help="Project the monster catalogue from the supplied same-batch combat facts",
    )
    selection.add_argument(
        "--recovery-only",
        action="store_true",
        help="Project only restoration planning from the supplied same-batch inputs",
    )
    parser.add_argument(
        "--scenario-data-root",
        type=Path,
        help="Read matching original and modded scenario facts",
    )
    args = parser.parse_args(argv)

    inputs = workspace / ".build/mobile/inputs"
    delivery = MobileInputDelivery(
        inputs / "current", workspace / "data_sources/icons/manifest.json"
    )
    if not args.recovery_only:
        delivery.icon_catalogue()
    for selected, mode, project in (
        (args.planning_only, "planning", export_planning),
        (args.cooking_only, "cooking", export_cooking),
        (args.monsters_only, "monsters", export_monsters),
        (args.recovery_only, "recovery", export_recovery),
    ):
        if not selected:
            continue
        if args.scenario_data_root is None:
            parser.error(
                "An independent structured export needs --scenario-data-root "
                "and current mobile catalogue data"
            )
        mobile_profiles = read(delivery.output / "data/catalogue.json")["profiles"]
        build_root = preflight_borrowed_scenario(
            args.scenario_data_root, mode, mobile_profiles=mobile_profiles
        )
        project(build_root, workspace, delivery)
        return

    export_scenarios(workspace, inputs, delivery, args)


def run_worker(
    operation, directory, workspace, delivery, environment, *, cwd, projection=None
):
    output = ["--projection", str(projection)] if projection is not None else []
    subprocess.run(
        [
            sys.executable,
            "-B",
            "-X",
            "utf8",
            "-m",
            "pipeline.build.mobile_export_workers",
            operation,
            str(directory),
            "--workspace",
            str(workspace),
            "--output",
            str(delivery.output),
            *output,
        ],
        env=environment,
        cwd=cwd,
        check=True,
    )


def export_scenarios(workspace, inputs, delivery, args):
    from pipeline.build.inputs import (
        FACT_STEPS,
        MOBILE_EXECUTION_INPUTS,
        prepare_execution,
        validate_mobile_inputs,
        validate_scenario_inputs,
    )
    from pipeline.build.scenarios import PROFILES, run_stage, scenario_environment
    from pipeline.data.guide_context import DATA_ROOT, SOURCE_W

    validate_scenario_inputs(workspace, DATA_ROOT, SOURCE_W, MOBILE_EXECUTION_INPUTS)
    validate_mobile_inputs(workspace, workspace)
    borrowed_root = None
    if args.scenario_data_root and not (
        args.animals_only or args.artisan_only or args.devices_only
    ):
        borrowed_root = preflight_borrowed_scenario(args.scenario_data_root, "planning")

    delivery.output.mkdir(parents=True, exist_ok=True)
    temporary = inputs / "tmp"
    temporary.mkdir(parents=True, exist_ok=True)
    execution = Path(tempfile.mkdtemp(prefix="export-", dir=temporary))
    needs_structured = args.scenario_data_root is None and not (
        args.animals_only or args.artisan_only or args.devices_only
    )
    profiles = {}
    crop_profiles = {}
    crop_alternatives = []
    forage_profiles = {}
    equipment_profiles = {}
    artisan_profiles = {}
    plants_profiles = {}
    device_profiles = {}
    animal_profiles = {}
    operation = "catalogues"
    if args.artisan_only:
        operation = "artisan"
    elif args.animals_only:
        operation = "animals"
    elif args.devices_only:
        operation = "devices"

    for profile in PROFILES:
        directory = prepare_execution(
            execution, profile, workspace, MOBILE_EXECUTION_INPUTS
        )
        environment = scenario_environment(directory, profile)
        if needs_structured:
            stages = FACT_STEPS
        elif args.animals_only or args.artisan_only:
            stages = ()
        elif args.devices_only:
            stages = ("pipeline.build.stages.analyze",)
        else:
            stages = (
                "pipeline.build.stages.analyze",
                "pipeline.build.stages.scan_all_fish",
                "pipeline.build.stages.fish_habitats",
            )
        for stage in stages:
            run_stage(directory, profile, stage, environment)
        run_worker(
            operation,
            directory,
            workspace,
            delivery,
            environment,
            cwd=directory,
        )
        if args.artisan_only:
            artisan_profiles[profile] = read(directory / "mobile-artisan-profile.json")
            print(
                profile,
                len(artisan_profiles[profile]["items"]),
                "artisan items",
                flush=True,
            )
            continue
        if args.animals_only:
            animal_profiles[profile] = read(directory / "mobile-animals-profile.json")
            artisan_profiles[profile] = read(directory / "mobile-artisan-profile.json")
            print(
                profile,
                len(animal_profiles[profile]["animals"]),
                "animals;",
                len(animal_profiles[profile]["products"]),
                "animal products",
                flush=True,
            )
            continue
        device_profiles[profile] = read(directory / "mobile-devices-profile.json")
        if args.devices_only:
            print(
                profile, len(device_profiles[profile]["devices"]), "devices", flush=True
            )
            continue
        animal_profiles[profile] = read(directory / "mobile-animals-profile.json")
        profiles[profile] = read(directory / "mobile-profile.json")
        crop_profiles[profile] = read(directory / "mobile-crops-profile.json")
        if profile == "modded":
            crop_alternatives = read(directory / "mobile-crop-alternatives.json")
        forage_profiles[profile] = read(directory / "mobile-forage-profile.json")
        equipment_profiles[profile] = read(directory / "mobile-equipment-profile.json")
        artisan_profiles[profile] = read(directory / "mobile-artisan-profile.json")
        plants_profiles[profile] = read(directory / "mobile-plants-profile.json")
        print(
            profile,
            len(profiles[profile]["fish"]),
            "fish;",
            len(profiles[profile]["sites"]),
            "sites",
            flush=True,
        )
        print(profile, len(crop_profiles[profile]["crops"]), "crops", flush=True)
        print(
            profile, len(forage_profiles[profile]["items"]), "forage items", flush=True
        )
        print(
            profile,
            len(equipment_profiles[profile]["items"]),
            "equipment items",
            flush=True,
        )
        print(
            profile,
            len(artisan_profiles[profile]["items"]),
            "artisan items",
            flush=True,
        )
        print(
            profile, len(plants_profiles[profile]["plants"]), "woody plants", flush=True
        )
    if args.artisan_only:
        delivery.write_artisan(artisan_profiles)
        retire_execution(workspace, execution, delivery)
        return
    if args.animals_only:
        delivery.write(
            delivery.output / "data/animals.json",
            {"profiles": animal_profiles},
        )
        delivery.write_artisan(artisan_profiles)
        retire_execution(workspace, execution, delivery)
        return
    if args.devices_only:
        delivery.write(
            delivery.output / "data/devices.json", {"profiles": device_profiles}
        )
        retire_execution(workspace, execution, delivery)
        return
    build_root = borrowed_root or execution
    verify_scenario_catalogue_sources(build_root, profiles)
    delivery.write(delivery.output / "data/devices.json", {"profiles": device_profiles})
    delivery.write(delivery.output / "data/animals.json", {"profiles": animal_profiles})
    delivery.write_dataset("catalogue", {"profiles": profiles})
    delivery.write(
        delivery.output / "data/crops.json",
        {
            "profiles": crop_profiles,
            "cropAlternatives": crop_alternatives,
        },
    )
    delivery.write(delivery.output / "data/forage.json", {"profiles": forage_profiles})
    delivery.write_dataset("equipment", {"profiles": equipment_profiles})
    delivery.write_artisan(artisan_profiles)
    delivery.write(delivery.output / "data/plants.json", {"profiles": plants_profiles})
    export_cooking(build_root, workspace, delivery)
    export_monsters(build_root, workspace, delivery)
    export_planning(build_root, workspace, delivery)
    retire_execution(workspace, execution, delivery)
    print("Mobile data:", delivery.output / "data/catalogue.json")


def retire_execution(workspace, execution, delivery):
    from pipeline.build.cleanup import retire_mobile_inputs

    outcome = retire_mobile_inputs(workspace, execution, delivery.output)
    if outcome["status"] != "complete":
        raise RuntimeError(f"Mobile inputs were written; cleanup ended with {outcome}")


def verify_scenario_catalogue_sources(build_root, mobile_profiles):
    from pipeline.build.scenarios import PROFILES

    for profile in PROFILES:
        results = read(build_root / profile / "work/results.json")
        structured = results["provenance"]
        catalogue = mobile_profiles[profile]["provenance"]
        if (
            results.get("profile") != profile
            or structured.get("profile") != profile
            or any(
                not structured.get(field) or structured[field] != catalogue.get(field)
                for field in ASSET_SOURCE_FIELDS
            )
        ):
            raise ValueError(
                "Structured inputs and the mobile catalogue must use the same public sources: "
                + profile
            )


def read_scenario_fact(path):
    try:
        return read(path)
    except (UnicodeError, json.JSONDecodeError) as error:
        raise ValueError(f"Invalid scenario fact JSON: {path}") from error


def validate_borrowed_fact(path, profile, source):
    value = read_scenario_fact(path)
    filename = path.name
    if filename == "fish-prices.json":
        prices = ("prices", "smoked", "riveraPrices", "riveraSmoked")
        if (
            not isinstance(value, list)
            or not value
            or any(
                not isinstance(row, dict)
                or row.get("profile") != profile
                or any(not isinstance(row.get(field), list) for field in prices)
                for row in value
            )
        ):
            raise ValueError(f"Invalid finalized fish prices in borrowed facts: {path}")
        return
    if not isinstance(value, dict):
        raise ValueError(f"Expected an object in borrowed scenario facts: {path}")

    if filename == "planting-facts.json":
        fields = (
            "methods",
            "acquisitions",
            "content",
            "transition",
            "seedItems",
            "honey",
            "aging",
        )
        if not isinstance(value.get("visiblePlants"), list) or any(
            not isinstance(value.get(field), dict) for field in fields
        ):
            raise ValueError(f"Invalid borrowed planting facts: {path}")
        return

    if filename == "fish-ponds.json":
        identity = value.get("snapshot")
        expected = {"profile": profile, "checkedAt": source["capturedAt"]}
    else:
        if value.get("profile") != profile:
            raise ValueError(f"Wrong profile in borrowed scenario facts: {path}")
        if filename == "cooking-data.json":
            identity = value.get("source")
            # 料理采集时间独立于资产快照。现役料理消费者以来源和版本关联。
            if isinstance(identity, dict):
                version = identity.get("gameVersion")
                identity = {
                    **identity,
                    "gameVersion": version.replace(" build ", ".")
                    if isinstance(version, str)
                    else None,
                }
            expected = {
                "scenarioId": profile,
                "id": source["sourceId"],
                "gameVersion": source["gameVersion"],
            }
        elif filename == "combat-data.json":
            identity = value.get("evidence")
            expected = {
                "packageId": source["sourceId"],
                "gameVersion": source["gameVersion"],
            }
        else:
            identity = value.get("provenance")
            expected = {"profile": profile, **source}
    if not isinstance(identity, dict) or any(
        identity.get(field) != expected_value
        for field, expected_value in expected.items()
    ):
        raise ValueError(f"Wrong source identity in borrowed scenario facts: {path}")


def preflight_borrowed_scenario(build_root, mode, *, mobile_profiles=None):
    """只读取借用资料，先核对所需事实与当前来源身份。"""
    from pipeline.build.scenarios import PROFILES
    from pipeline.data.guide_context import manifest

    build_root = build_root.resolve()
    configured_source = manifest() if mobile_profiles is None else None
    files = BORROWED_FACTS[mode]
    for profile in PROFILES:
        basis = configured_source
        if mobile_profiles is not None:
            catalogue = mobile_profiles[profile]
            if catalogue.get("profile") != profile:
                raise ValueError(
                    f"Wrong profile in current mobile catalogue: {profile}"
                )
            basis = catalogue["provenance"]
        source = {field: basis.get(field) for field in ASSET_SOURCE_FIELDS}
        if any(not value for value in source.values()):
            raise ValueError(f"Missing current mobile source identity: {profile}")
        scenario = build_root / profile / "work"
        validate_borrowed_fact(scenario / "results.json", profile, source)
        if mode == "monsters" and profile == "vanilla":
            continue
        for filename in files:
            validate_borrowed_fact(scenario / filename, profile, source)
    return build_root


def export_cooking(build_root, workspace, delivery):
    sys.path.insert(0, str(workspace / ".build/dependencies/pylibs"))
    from pipeline.build.scenarios import PROFILES
    from pipeline.data.cooking_sources import load
    from pipeline.data.mobile_cooking import project

    current = {
        name: read(delivery.output / f"data/{name}.json")["profiles"]
        for name in (
            "catalogue",
            "crops",
            "animals",
            "forage",
            "plants",
            "devices",
        )
    }
    current["artisan"] = read_artisan_data(delivery.output / "data/artisan.json")[
        "profiles"
    ]
    vanilla = read(build_root / "vanilla/work/cooking-data.json")
    profiles = {}
    for profile in PROFILES:
        mobile = current["catalogue"][profile]
        provenance = mobile["provenance"]
        data = (
            vanilla
            if profile == "vanilla"
            else read(build_root / profile / "work/cooking-data.json")
        )
        source = data["source"]
        if (
            data["profile"] != profile
            or source["id"] != provenance["sourceId"]
            or source["gameVersion"].replace(" build ", ".")
            != provenance["gameVersion"]
        ):
            raise ValueError(
                "Cooking facts differ from the current mobile provenance: " + profile
            )
        sources = load(workspace, profile)
        objects = sources["assets"]["Data/Objects"]
        english_names = {
            "(O)" + key: row["Name"]
            for key, row in objects.items()
            if row.get("Name") and row["Name"] != key
        }
        dish_ids = {item["id"] for item in data["items"]}
        captured_images = delivery.icon_catalogue()["entities"]
        ingredient_ids = set(data["ingredientSources"]) & captured_images.keys()
        icons = delivery.write_entity_sprites(
            "shared",
            {qid: qid for qid in sorted(dish_ids | ingredient_ids)},
            namespace="cooking",
        )
        profiles[profile] = project(
            data,
            provenance=provenance,
            content_packs=mobile["contentPacks"],
            icons=icons,
            english_names=english_names,
            links=object_catalogue_links(current, profile),
            sources=sources,
            baseline=vanilla,
            plants=current["plants"][profile]["plants"],
            device_links={
                device["id"]: dict(
                    kind="device", id=device["id"], requires=device["requires"]
                )
                for device in current["devices"][profile]["devices"]
            },
        )
        print(profile, len(profiles[profile]["items"]), "cooking entries", flush=True)
    delivery.write_dataset("cooking", {"profiles": profiles})


def export_monsters(build_root, workspace, delivery):
    from pipeline.data.combat_rules import ftm_spawn_area_inputs
    from pipeline.data.mobile_monsters import project

    current = {
        name: read(delivery.output / f"data/{name}.json")["profiles"]
        for name in (
            "catalogue",
            "crops",
            "animals",
            "forage",
            "plants",
            "devices",
            "equipment",
            "cooking",
        )
    }
    current["artisan"] = read_artisan_data(delivery.output / "data/artisan.json")[
        "profiles"
    ]
    regional_inputs = ftm_spawn_area_inputs(workspace / "data_sources")
    captured_images = delivery.icon_catalogue()["entities"]
    appearances = ui_images(delivery.icon_catalogue(), "monster-catalogue")
    mobile = current["catalogue"]["modded"]
    provenance = {
        key: mobile["provenance"][key]
        for key in ("sourceId", "gameVersion", "capturedAt")
    }
    data = read(build_root / "modded/work/combat-data.json")
    ids = {"(Monster)" + row["id"] for row in data["monsters"]}
    icons = delivery.write_entity_sprites(
        "shared",
        {qid: qid for qid in sorted(ids & captured_images.keys())},
        namespace="monsters",
        appearances=appearances,
    )
    catalogue, rewards = project(
        data,
        provenance=provenance,
        content_packs=mobile["contentPacks"],
        icons=icons,
        regional_inputs=regional_inputs,
        links=monster_links(current),
    )
    print(
        len(catalogue["items"]),
        "monster entries,",
        len(icons),
        "native sprites",
        flush=True,
    )
    delivery.write_dataset("monsters", catalogue)
    delivery.write_dataset("monster-rewards", rewards)


def export_recovery(build_root, workspace, delivery):
    from pipeline.build.scenarios import PROFILES
    from pipeline.data.cooking_sources import load
    from pipeline.data.mobile_recovery import project

    sys.path.insert(0, str(workspace / ".build/dependencies/pylibs"))
    mobile = {
        name: read(delivery.output / "data" / (name + ".json"))["profiles"]
        for name in (
            "cooking",
            "catalogue",
            "animals",
            "crops",
            "plants",
            "forage",
        )
    }
    mobile["artisan"] = read_artisan_data(delivery.output / "data/artisan.json")[
        "profiles"
    ]
    profiles = {}
    for profile in PROFILES:
        domains = {name: data[profile] for name, data in mobile.items()}
        cooking_facts = read(build_root / profile / "work/cooking-data.json")
        identity = (
            cooking_facts["source"]["id"],
            cooking_facts["source"]["gameVersion"].replace(" build ", "."),
        )
        if any(
            (p["provenance"]["sourceId"], p["provenance"]["gameVersion"]) != identity
            or p["profile"] != profile
            for p in domains.values()
        ):
            raise ValueError("恢复补给输入来源不一致：" + profile)
        profiles[profile] = project(domains, cooking_facts, load(workspace, profile))
    delivery.write_dataset("recovery-planning", {"profiles": profiles})
    for profile, data in profiles.items():
        print(
            profile,
            len(data["rows"]),
            "recovery variants,",
            len(data["offers"]),
            "shop offers",
        )


def export_planning(build_root, workspace, delivery):
    from pipeline.build.scenarios import PROFILES, scenario_environment
    from pipeline.data import mobile_planning
    from pipeline.data.mobile_planning_options import processing_ways

    registry = read(workspace / "web/mobile/planning-data.json")
    output = delivery.output / "data"
    export_recovery(build_root, workspace, delivery)
    crops = read(output / "crops.json")
    woody = read(output / "plants.json")
    planting_profiles = {}
    for profile in PROFILES:
        scenario = build_root / profile / "work"
        planting_profiles[profile] = mobile_planning.planting(
            read(scenario / "planting-facts.json"),
            read(scenario / "results.json"),
            crops["profiles"][profile],
            woody["profiles"][profile],
        )
    delivery.write_planting(
        {
            "profiles": planting_profiles,
            "annualAlternatives": mobile_planning.planting_alternatives(crops),
        }
    )

    specs = [
        ("livestock-planning", "animal-data", mobile_planning.livestock),
        ("meals-planning", "cooking-data", mobile_planning.meals),
        ("equipment-comparison", "combat-data", mobile_planning.comparison),
    ]
    sources = {}
    for name, source, project in specs:
        profiles = {}
        for profile in PROFILES:
            data = read(build_root / profile / "work" / f"{source}.json")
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
        delivery.write(output / f"{name}.json", {"profiles": profiles})

    projected = {name: {} for name in ("waters-planning", "processing-planning")}
    temporary = delivery.output.parent / "tmp"
    temporary.mkdir(parents=True, exist_ok=True)
    execution = Path(tempfile.mkdtemp(prefix="export-planning-", dir=temporary))
    for profile in PROFILES:
        scenario = build_root / profile / "work"
        projection = execution / (profile + ".json")
        # 外部场景只提供事实；代码和投影各由当前手机导出持有。
        environment = scenario_environment(workspace, profile)
        run_worker(
            "planning",
            scenario,
            workspace,
            delivery,
            environment,
            cwd=workspace,
            projection=projection,
        )
        facts = read(projection)
        for name, profiles in projected.items():
            profiles[profile] = facts[name]
    for name, profiles in projected.items():
        delivery.write(output / f"{name}.json", {"profiles": profiles})
    plants = read(output / "planting-planning.json")["profiles"]
    delivery.write(
        output / "planning-settings.json",
        {
            "profiles": {
                profile: processing_ways(
                    plants[profile], projected["processing-planning"][profile]
                )
                for profile in PROFILES
            },
        },
    )
    for name in registry:
        payload = read(output / f"{name}.json")
        profiles = payload.get("profiles")
        if not isinstance(profiles, dict) or set(profiles) != set(PROFILES):
            raise ValueError("Invalid current planning data: " + name)
        delivery.write_packed(name, payload)
    retire_execution(workspace, execution, delivery)
