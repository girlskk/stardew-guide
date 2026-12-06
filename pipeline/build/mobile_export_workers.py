"""在同批隔离场景中生成手机结构化事实。"""

from __future__ import annotations

import argparse
from pathlib import Path

from pipeline.build.mobile_input_delivery import MobileInputDelivery, read
from pipeline.data.mobile_artisan_codec import read_artisan_data
from pipeline.data.mobile_catalogue_links import link_animal_product_references


def artisan_worker(directory, delivery, *, sources=None):
    """只适配工匠资料，使用同一新批次的显式输出。"""
    from pipeline.data.cooking_sources import load
    from pipeline.data.guide_context import PROFILE, SOURCE_W, asset, provenance
    from pipeline.data.mobile_artisan import project

    sources = sources or load(SOURCE_W, PROFILE)
    payload = read(directory / "mobile-profile.json")
    crops = read(directory / "mobile-crops-profile.json")
    forage = read(directory / "mobile-forage-profile.json")
    if any(value["profile"] != PROFILE for value in (payload, crops, forage)):
        raise ValueError("Artisan references require the same fresh profile")
    artisan_icons = {
        "(O)" + native: path
        for native, path in delivery.write_object_sprites(
            PROFILE,
            [
                native
                for native, row in sources["assets"]["Data/Objects"].items()
                if row.get("Category") == -26
            ],
            namespace="artisan",
        ).items()
    }
    detail_kinds = {
        **{"(O)" + row["id"]: "crop" for row in crops["crops"]},
        **{"(O)" + row["id"]: "fish" for row in payload["fish"]},
        **{"(O)" + row["id"]: "forage" for row in forage["items"]},
        **{native: "artisan" for native in artisan_icons},
    }
    from pipeline.data.animal_data import obtainable_animals

    for animal in obtainable_animals(asset("Data/FarmAnimals")).values():
        for field in ("ProduceItemIds", "DeluxeProduceItemIds"):
            for row in animal.get(field) or []:
                native = row["ItemId"].removeprefix("(O)")
                detail_kinds["(O)" + native] = "animal-product"
    result = project(
        source_root=SOURCE_W,
        profile=PROFILE,
        provenance=provenance(),
        packs=payload["contentPacks"],
        sources=sources,
        extracted=read(directory / "extracted.json"),
        fish=read(directory / "all-fish-data.json"),
        icons=artisan_icons,
        detail_kinds=detail_kinds,
        reference_icons=artisan_icons,
    )
    delivery.write(directory / "mobile-artisan-profile.json", result)


def independent_artisan_worker(directory, workspace, delivery):
    """使用新生成的原生资源及同源的最新资料重新计算工匠资料。"""
    from pipeline.data.cooking_sources import load
    from pipeline.data.guide_context import PROFILE, provenance
    from pipeline.data.public_assets import read_asset

    current = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    peers = {}
    for name in ("catalogue", "crops", "forage"):
        peer = read(delivery.output / "data" / (name + ".json"))["profiles"][PROFILE]
        if peer["profile"] != PROFILE or any(
            peer["provenance"][key] != value for key, value in current.items()
        ):
            raise ValueError(
                "Artisan export requires same-source current " + name + " facts"
            )
        peers[name] = peer
    delivery.write(directory / "mobile-profile.json", peers["catalogue"])
    delivery.write(directory / "mobile-crops-profile.json", peers["crops"])
    delivery.write(directory / "mobile-forage-profile.json", peers["forage"])
    delivery.write(directory / "all-fish-data.json", peers["catalogue"]["fish"])
    assets_root = workspace / "data_sources/assets"
    content = PROFILE != "vanilla"
    delivery.write(
        directory / "extracted.json",
        dict(
            crops={
                key: value
                for key, value in read_asset(
                    assets_root, "Data/Crops", content=content
                ).items()
                if key not in {"495", "496", "497", "498"}
            },
            trees=read_asset(assets_root, "Data/FruitTrees", content=content),
            extras={}
            if PROFILE == "vanilla"
            else read_asset(
                assets_root, "spacechase0.SpaceCore/CropExtensionData", content=content
            ),
        ),
    )
    artisan_worker(directory, delivery, sources=load(workspace, PROFILE))


def plants_worker(directory, delivery, *, sources=None):
    """从同一批次投影植物分类，保留唯一的详情所有者。"""
    from pipeline.data.cooking_sources import load
    from pipeline.data.guide_context import PROFILE, SOURCE_W, provenance
    from pipeline.data.mobile_plants import build_acquisition_input, project
    from pipeline.data.woody_acquisition import build as woody_acquisition

    sources = sources or load(SOURCE_W, PROFILE)
    crops = read(directory / "mobile-crops-profile.json")
    forage = read(directory / "mobile-forage-profile.json")
    extracted = read(directory / "extracted.json")
    captured = delivery.icon_collection_ids("plants")
    icons = {
        "(O)" + item: icon
        for item, icon in delivery.write_object_sprites(
            PROFILE,
            [item.removeprefix("(O)") for item in captured],
            namespace="plants",
        ).items()
    }
    value = project(
        source_root=SOURCE_W,
        profile=PROFILE,
        provenance=provenance(),
        packs=crops["contentPacks"],
        sources=sources,
        extracted=extracted,
        crops=crops,
        forage=forage,
        icons=icons,
        acquisition=woody_acquisition(
            build_acquisition_input(profile=PROFILE, extracted=extracted), mobile=True
        ),
    )
    delivery.write(directory / "mobile-plants-profile.json", value)


def equipment_profile(*, profile, provenance, packs, source_root, delivery):
    """根据已声明的战斗来源独立投影装备。"""
    from pipeline.data.combat_equipment import build as build_equipment
    from pipeline.data.combat_rules import build as build_combat_rules
    from pipeline.data.mobile_equipment import (
        acquisition_details,
        native_definitions,
        native_reward_acquisitions,
        project,
        trinket_english,
        trinket_source_evidence,
    )

    equipment_root = source_root / "data_sources"
    facts = build_equipment(equipment_root, profile)
    rules = build_combat_rules(equipment_root, profile, facts["items"])
    return project(
        profile=profile,
        provenance=provenance,
        packs=packs,
        facts=facts,
        definitions=native_definitions(equipment_root, profile, facts["equipment"]),
        operations=rules["operations"],
        drops=rules["drops"],
        monsters=rules["monsters"],
        locations=rules["locations"],
        slayer_rewards=rules["slayerRewards"],
        acquisition_details=acquisition_details(source_root, profile),
        native_rewards=native_reward_acquisitions(source_root, profile),
        english_names=trinket_english(source_root, profile),
        trinket_sources=trinket_source_evidence(source_root),
        icons=delivery.write_entity_sprites(
            profile,
            {item["id"]: item["id"] for item in facts["equipment"]},
            namespace="equipment",
        ),
    )


def device_worker(directory, delivery):
    from pipeline.data.cooking_sources import load
    from pipeline.data.guide_context import PROFILE, SOURCE_W, provenance
    from pipeline.data.mobile_devices import project

    artisan_path = directory / "mobile-artisan-profile.json"
    artisan = (
        read(artisan_path)
        if artisan_path.is_file()
        else read_artisan_data(delivery.output / "data/artisan.json")["profiles"][
            PROFILE
        ]
    )
    current_provenance = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    if artisan["provenance"] != current_provenance or artisan["profile"] != PROFILE:
        raise ValueError("Device association requires same-source artisan facts")
    device_ids = delivery.icon_collection_ids("device")
    icons = delivery.write_entity_sprites(
        PROFILE,
        {identity.removeprefix("(Building)"): identity for identity in device_ids},
        namespace="devices",
    )
    value = project(
        sources=load(SOURCE_W, PROFILE),
        extracted=read(directory / "extracted.json"),
        profile=PROFILE,
        provenance=current_provenance,
        packs=artisan["contentPacks"],
        source_root=SOURCE_W,
        icons=icons,
        artisan=artisan,
    )
    delivery.write(directory / "mobile-devices-profile.json", value)


def animals_worker(directory, delivery):
    """从同一个原生配置投影动物事实及两套图鉴。"""
    from pipeline.data.animal_data import build
    from pipeline.data.cooking_sources import load
    from pipeline.data.guide_context import PROFILE, SOURCE_W, provenance
    from pipeline.data.mobile_animals import project

    artisan_path = directory / "mobile-artisan-profile.json"
    artisan = (
        read(artisan_path)
        if artisan_path.is_file()
        else read_artisan_data(delivery.output / "data/artisan.json")["profiles"][
            PROFILE
        ]
    )
    current_provenance = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    if artisan["profile"] != PROFILE or artisan["provenance"] != current_provenance:
        raise ValueError("Animal relations require same-source artisan facts")
    animal_ids = delivery.icon_collection_ids("animal")
    icons = delivery.write_entity_sprites(
        PROFILE,
        {identity.removeprefix("(FarmAnimal)"): identity for identity in animal_ids},
        namespace="animals",
    )
    value = project(
        profile=PROFILE,
        provenance=current_provenance,
        source_root=SOURCE_W,
        packs=artisan["contentPacks"],
        sources=load(SOURCE_W, PROFILE),
        animal_facts=build(),
        icons=icons,
        artisan=artisan,
    )
    delivery.write(directory / "mobile-animals-profile.json", value)
    # 此处只关联，沿用已有同源工匠计算。
    # 原生商品集合取自本批投影，工匠引用继续使用自身分包中现有的图标或 null。
    link_animal_product_references(artisan, value["products"])
    delivery.write(directory / "mobile-artisan-profile.json", artisan)


def export_catalogue_profile(directory, delivery):
    from pipeline.data.content_packs import catalogue
    from pipeline.data.cooking_sources import load as load_cooking_sources
    from pipeline.data.fish_habitat_projection import enrich
    from pipeline.data.fishing_sites import build as build_sites
    from pipeline.data.guide_context import (
        PROFILE,
        SOURCE_W,
        asset,
        provenance,
        vanilla_asset,
    )
    from pipeline.data.mobile_fish import project

    cooking_sources = load_cooking_sources(SOURCE_W, PROFILE)
    rows = read(directory / "all-fish-data.json")
    audit = read(directory / "fish-habitat-audit.json")
    if audit["missing"]:
        raise ValueError("Mobile data cannot omit missing habitats")
    source_habitats = read(directory / "fish-habitats.json")
    enrich(rows, source_habitats)
    sites = build_sites()["sites"]
    payload = project(
        profile=PROFILE,
        provenance=provenance(),
        packs=[]
        if PROFILE == "vanilla"
        else [{"id": p["id"], "label": p["name"]} for p in catalogue()],
        fish=rows,
        source_habitats=source_habitats,
        sources=cooking_sources,
        sites=sites,
        icons=delivery.write_object_sprites(
            PROFILE, [row["id"] for row in rows], namespace="fish"
        ),
    )
    delivery.write(directory / "mobile-profile.json", payload)
    from pipeline.data.item_context import quest_context_cases
    from pipeline.data.mobile_crops import (
        GRAPE_HARVEST,
        GRAPE_PACK,
        GRAPE_REPLACEMENT,
        GRAPE_SEED,
        annual_grape_facts,
    )
    from pipeline.data.mobile_crops import (
        project as project_crops,
    )
    from pipeline.data.object_ownership_sources import load_object_owners
    from pipeline.data.planting_conditions import conditions
    from pipeline.data.source_json import read_source_json

    extracted = read(directory / "extracted.json")
    crop_icons = delivery.write_object_sprites(
        PROFILE,
        [item.removeprefix("(O)") for item in delivery.icon_collection_ids("crop")],
        namespace="crops",
    )
    cultivation = {}
    for seed in extracted["crops"]:
        for rule in (
            ("normal", "early-harvest")
            if seed == "Cornucopia_MungBeans"
            else ("normal",)
        ):
            cultivation[(seed, rule)] = conditions(
                dict(
                    seed=seed + ("__early" if rule == "early-harvest" else ""),
                    nativeSeedId=seed,
                    harvestRuleId=rule,
                    kindId="crop",
                )
            )
    from pipeline.data.mobile_seed_acquisition import load as seed_acquisition

    owners = load_object_owners(
        SOURCE_W / "data_sources/assets",
        extracted["objects"],
        vanilla_asset("Data/Objects"),
    )
    acquisitions = seed_acquisition(
        SOURCE_W,
        PROFILE,
        extracted["crops"],
        extracted["objects"],
        owners,
        cooking_sources,
    )
    quests = quest_context_cases(cooking_sources, SOURCE_W)
    crops = project_crops(
        profile=PROFILE,
        provenance=provenance(),
        packs=payload["contentPacks"],
        extracted=extracted,
        sources=cooking_sources,
        quests=quests,
        owners=owners,
        acquisition=acquisitions,
        icons=crop_icons,
        cultivation=cultivation,
    )
    delivery.write(directory / "mobile-crops-profile.json", crops)
    if PROFILE == "modded":
        vanilla_crops = vanilla_asset("Data/Crops")
        original = vanilla_crops[GRAPE_SEED]
        root = SOURCE_W / "data_sources/assets"
        if GRAPE_REPLACEMENT not in read(root / "manifest.json")["files"]:
            raise ValueError("The Cornucopia grape replacement must be declared")
        objects, shops = annual_grape_facts(
            set(vanilla_crops) - set(asset("Data/Crops")),
            original,
            extracted["objects"],
            vanilla_asset("Data/Objects")[GRAPE_SEED],
            asset("Data/Shops"),
            vanilla_asset("Data/Shops"),
            read_source_json(root / GRAPE_REPLACEMENT),
        )
        season_names = ("spring", "summer", "fall", "winter")
        original = {
            **original,
            "Seasons": [season_names[value] for value in original["Seasons"]],
        }
        restored_crops = {GRAPE_SEED: original}
        base_planting = dict(
            seed=GRAPE_SEED,
            nativeSeedId=GRAPE_SEED,
            harvestRuleId="normal",
            kindId="crop",
        )
        restored_icons = delivery.write_object_sprites(
            "vanilla", [GRAPE_SEED, GRAPE_HARVEST], namespace="crops"
        )
        restored_acquisition = seed_acquisition(
            SOURCE_W,
            PROFILE,
            restored_crops,
            objects,
            owners,
            cooking_sources,
            shops=shops,
        )
        (restored,) = project_crops(
            profile=PROFILE,
            native_profile="vanilla",
            provenance=provenance(),
            packs=payload["contentPacks"],
            sources=cooking_sources,
            quests=quests,
            extracted=dict(objects=objects, crops=restored_crops, extras={}),
            owners=owners,
            acquisition=restored_acquisition,
            icons=restored_icons,
            cultivation={
                (GRAPE_SEED, "normal"): conditions(base_planting, native_crop=original)
            },
        )["crops"]
        restored["sourceRefs"].append("assets:" + GRAPE_REPLACEMENT + "#Data/Crops/301")
        delivery.write(
            directory / "mobile-crop-alternatives.json",
            [dict(withoutPack=GRAPE_PACK, crop=restored)],
        )
    from pipeline.data.mobile_forage import project as project_forage
    from pipeline.data.mobile_forage_sources import (
        load_ftm,
        load_location_labels,
        occurrences,
    )

    ftm = load_ftm(SOURCE_W, PROFILE)
    location_labels = load_location_labels(SOURCE_W, cooking_sources)
    forage_owners = load_object_owners(
        SOURCE_W / "data_sources/assets",
        cooking_sources["assets"]["Data/Objects"],
        cooking_sources["vanilla"]["Data/Objects"],
    )
    forage_facts, _ = occurrences(
        sources=cooking_sources,
        owners=forage_owners,
        ftm=ftm,
        location_labels=location_labels,
    )
    forage = project_forage(
        profile=PROFILE,
        provenance=provenance(),
        packs=payload["contentPacks"],
        sources=cooking_sources,
        owners=forage_owners,
        ftm=ftm,
        location_labels=location_labels,
        icons=delivery.write_object_sprites(PROFILE, forage_facts, namespace="forage"),
    )
    delivery.write(directory / "mobile-forage-profile.json", forage)
    plants_worker(directory, delivery, sources=cooking_sources)
    artisan_worker(directory, delivery, sources=cooking_sources)
    device_worker(directory, delivery)
    animals_worker(directory, delivery)
    equipment = equipment_profile(
        profile=PROFILE,
        provenance=provenance(),
        packs=payload["contentPacks"],
        source_root=SOURCE_W,
        delivery=delivery,
    )
    delivery.write(directory / "mobile-equipment-profile.json", equipment)


def project_planning_profile(scenario):
    from pipeline.data.content_packs_crops import route_packs
    from pipeline.data.guide_context import PROFILE
    from pipeline.data.mobile_planning_processing import (
        project_processing_planning,
    )
    from pipeline.data.mobile_planning_waters import project_waters_planning

    crops = read(scenario / "results.json")
    crops["routes"] = {
        item: [
            route
            if route["disabled"]
            else {**route, "contentPacks": route_packs(route)}
            for route in routes
        ]
        for item, routes in crops["routes"].items()
    }

    return {
        "waters-planning": project_waters_planning(
            read(scenario / "fish-prices.json"),
            read(scenario / "fishing-sites-data.json"),
            read(scenario / "fish-ponds.json"),
            profile=PROFILE,
        ),
        "processing-planning": project_processing_planning(
            crops,
            read(scenario / "animal-data.json"),
            profile=PROFILE,
        ),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "operation", choices=("catalogues", "artisan", "animals", "devices", "planning")
    )
    parser.add_argument("directory", type=Path)
    parser.add_argument("--workspace", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--projection", type=Path)
    args = parser.parse_args(argv)
    if (args.operation == "planning") != (args.projection is not None):
        parser.error("Only planning workers require a separate projection output")
    if args.projection is not None and args.projection.resolve().is_relative_to(
        args.directory.resolve()
    ):
        parser.error("Planning projection must be outside the read-only scenario")

    delivery = MobileInputDelivery(
        args.output, args.workspace / "data_sources/icons/manifest.json"
    )
    delivery.icon_catalogue()

    if args.operation == "planning":
        delivery.write(args.projection, project_planning_profile(args.directory))
    elif args.operation == "artisan":
        independent_artisan_worker(args.directory, args.workspace, delivery)
    elif args.operation == "animals":
        animals_worker(args.directory, delivery)
    elif args.operation == "devices":
        device_worker(args.directory, delivery)
    else:
        export_catalogue_profile(args.directory, delivery)


if __name__ == "__main__":
    main()
