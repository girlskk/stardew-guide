"""Build all mobile domain datasets from declared sources.

Run from the repository root. Generated inputs and data live only in .build;
the current data/catalogue.json and assets are consumed by Taro builds.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline/src"))

from functools import lru_cache

from stardew_guide.data.public_icons import collection, image, read_catalogue, ui_images

WORK = Path(__file__).resolve().parents[1]
INPUTS = WORK / ".build/mobile/inputs"
OUTPUT = INPUTS / "current"
ICON_SOURCE = WORK / "data_sources/icons/manifest.json"


@lru_cache(maxsize=1)
def icon_catalogue():
    return read_catalogue(ICON_SOURCE)


def icon_items(name):
    records = collection(icon_catalogue(), name)
    return {
        (
            key.removeprefix("(FarmAnimal)")
            if name == "animal"
            else key.removeprefix("(Building)")
            if name == "device"
            else key
        ): value
        for key, value in records.items()
    }


def read(path):
    return json.loads(Path(path).read_text("utf-8-sig"))


def write(path, payload):
    write_bytes(path, json_bytes(payload))


def write_bytes(path, contents):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(contents)
    if path.is_relative_to(OUTPUT) and path.read_bytes() != contents:
        raise OSError(f"Mobile input readback differs: {path}")


def json_bytes(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf8")


def write_icons(profile, rows, *, namespace="fish"):
    catalogue = icon_catalogue()
    result = {}
    for row in rows:
        entry = image(catalogue, "(O)" + row["id"])
        if not entry or not entry.get("sourceRefs"):
            raise ValueError("Missing native sprite evidence: " + row["id"])
        if not entry["dataUrl"].startswith("data:image/png;base64,"):
            raise ValueError("Expected captured PNG")
        data = base64.b64decode(entry["dataUrl"].split(",", 1)[1], validate=True)
        if data[:8] != b"\x89PNG\r\n\x1a\n" or (
            int.from_bytes(data[16:20], "big"),
            int.from_bytes(data[20:24], "big"),
        ) != (16, 16):
            raise ValueError("Expected native 16px sprite")
        relative = (
            "assets/"
            + namespace
            + "/"
            + profile
            + "/"
            + quote(row["id"], safe="")
            + ".png"
        )
        target = OUTPUT / relative
        write_bytes(target, data)
        result[row["id"]] = relative.removeprefix("assets/")
    return result


def write_native_icons(profile, rows, *, namespace="equipment", appearances=None):
    """Write native sprites under URL-safe filenames derived from their record IDs."""
    catalogue = icon_catalogue()
    result = {}
    for row in rows:
        qid = row["id"]
        identity = (
            qid
            if qid.startswith("(")
            else ("(Building)" if namespace == "devices" else "(FarmAnimal)") + qid
        )
        entry = (appearances or {}).get(identity) or image(catalogue, identity)
        if (
            not entry
            or not entry.get("sourceRefs")
            or not entry["dataUrl"].startswith("data:image/png;base64,")
        ):
            raise ValueError("Missing native PNG evidence: " + qid)
        data = base64.b64decode(entry["dataUrl"].split(",", 1)[1], validate=True)
        size = tuple(entry["sourceRect"][2:])
        if (
            data[:8] != b"\x89PNG\r\n\x1a\n"
            or (int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big"))
            != size
        ):
            raise ValueError("PNG differs from actual native source rectangle: " + qid)
        filename = (
            base64.urlsafe_b64encode(qid.encode("utf8")).decode("ascii").rstrip("=")
        )
        relative = namespace + "/" + profile + "/" + filename + ".png"
        target = OUTPUT / "assets" / relative
        write_bytes(target, data)
        result[qid] = relative
    return result


def artisan_worker(directory, *, sources=None):
    """Adapt artisan only, using explicit outputs from the same fresh batch."""
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, asset, provenance
    from stardew_guide.data.mobile_artisan import project

    sources = sources or load(SOURCE_W, PROFILE)
    payload = read(directory / "mobile-profile.json")
    crops = read(directory / "mobile-crops-profile.json")
    forage = read(directory / "mobile-forage-profile.json")
    if any(value["profile"] != PROFILE for value in (payload, crops, forage)):
        raise ValueError("Artisan references require the same fresh profile")
    artisan_icons = {
        "(O)" + native: path
        for native, path in write_icons(
            PROFILE,
            [
                {"id": native}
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
    from stardew_guide.data.animal_data import obtainable_animals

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
    write(directory / "mobile-artisan-profile.json", result)


def independent_artisan_worker(directory):
    """Recompute artisan using fresh native assets and current same-source peers."""
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import PROFILE, provenance
    from stardew_guide.data.mobile_artisan import _asset

    current = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    peers = {}
    for name in ("catalogue", "crops", "forage"):
        peer = read(OUTPUT / "data" / (name + ".json"))["profiles"][PROFILE]
        if peer["profile"] != PROFILE or any(
            peer["provenance"][key] != value for key, value in current.items()
        ):
            raise ValueError(
                "Artisan export requires same-source current " + name + " facts"
            )
        peers[name] = peer
    write(directory / "mobile-profile.json", peers["catalogue"])
    write(directory / "mobile-crops-profile.json", peers["crops"])
    write(directory / "mobile-forage-profile.json", peers["forage"])
    write(directory / "all-fish-data.json", peers["catalogue"]["fish"])
    write(
        directory / "extracted.json",
        dict(
            crops={
                key: value
                for key, value in _asset(WORK, PROFILE, "Data/Crops").items()
                if key not in {"495", "496", "497", "498"}
            },
            trees=_asset(WORK, PROFILE, "Data/FruitTrees"),
            extras={}
            if PROFILE == "vanilla"
            else _asset(WORK, PROFILE, "spacechase0.SpaceCore/CropExtensionData"),
        ),
    )
    artisan_worker(directory, sources=load(WORK, PROFILE))


def plants_worker(directory, *, sources=None):
    """Project plant categories from the same batch, retaining one detail owner."""
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.mobile_plants import build_acquisition_input, project
    from stardew_guide.data.woody_acquisition import build as woody_acquisition

    sources = sources or load(SOURCE_W, PROFILE)
    crops = read(directory / "mobile-crops-profile.json")
    forage = read(directory / "mobile-forage-profile.json")
    extracted = read(directory / "extracted.json")
    captured = icon_items("plants")
    icons = {
        "(O)" + item: icon
        for item, icon in write_icons(
            PROFILE,
            [{"id": item.removeprefix("(O)")} for item in captured],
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
    write(directory / "mobile-plants-profile.json", value)


def equipment_profile(*, profile, provenance, packs, source_root):
    """Project equipment independently from its declared combat sources."""
    from stardew_guide.data.combat_equipment import build as build_equipment
    from stardew_guide.data.combat_rules import build as build_combat_rules
    from stardew_guide.data.mobile_equipment import (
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
        icons=write_native_icons(profile, facts["equipment"]),
    )


def device_worker(directory):
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.mobile_devices import project

    artisan_path = directory / "mobile-artisan-profile.json"
    artisan = (
        read(artisan_path)
        if artisan_path.is_file()
        else read(OUTPUT / "data/artisan.json")["profiles"][PROFILE]
    )
    current_provenance = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    if artisan["provenance"] != current_provenance or artisan["profile"] != PROFILE:
        raise ValueError("Device association requires same-source artisan facts")
    captured = icon_items("device")
    icons = write_native_icons(
        PROFILE, [{"id": native} for native in captured], namespace="devices"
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
    write(directory / "mobile-devices-profile.json", value)


def animals_worker(directory):
    """Project animal facts and both catalogues from the same native profile."""
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.animal_data import build
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.mobile_animals import project

    artisan_path = directory / "mobile-artisan-profile.json"
    artisan = (
        read(artisan_path)
        if artisan_path.is_file()
        else read(OUTPUT / "data/artisan.json")["profiles"][PROFILE]
    )
    current_provenance = {key: provenance()[key] for key in ("sourceId", "gameVersion")}
    if artisan["profile"] != PROFILE or artisan["provenance"] != current_provenance:
        raise ValueError("Animal relations require same-source artisan facts")
    captured = icon_items("animal")
    icons = write_native_icons(
        PROFILE, [{"id": native} for native in captured], namespace="animals"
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
    write(directory / "mobile-animals-profile.json", value)
    # Association only: retain the existing same-source artisan calculations.
    # The native product membership comes from this fresh projection. Artisan
    # references retain their own subpackage's existing icons or null.
    products = {item["id"]: item for item in value["products"]}
    for reference in artisan["references"]:
        product = products.get(reference["id"])
        if product:
            reference["detailKind"] = "animal-product"
    write(directory / "mobile-artisan-profile.json", artisan)


def worker(directory):
    sys.path[:0] = [str(directory / "pipeline/src")]
    from stardew_guide.data.content_packs import catalogue
    from stardew_guide.data.cooking_sources import load as load_cooking_sources
    from stardew_guide.data.fishing_sites import build as build_sites
    from stardew_guide.data.guide_context import (
        PROFILE,
        SOURCE_W,
        asset,
        provenance,
        vanilla_asset,
    )
    from stardew_guide.data.mobile_fish import project
    from stardew_guide.render.fish_habitat_ui import enrich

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
        icons=write_icons(PROFILE, rows),
    )
    write(directory / "mobile-profile.json", payload)
    from stardew_guide.data.item_details import quest_context_cases
    from stardew_guide.data.mobile_crops import (
        GRAPE_HARVEST,
        GRAPE_PACK,
        GRAPE_REPLACEMENT,
        GRAPE_SEED,
        annual_grape_facts,
    )
    from stardew_guide.data.mobile_crops import (
        project as project_crops,
    )
    from stardew_guide.data.object_ownership_sources import load_object_owners
    from stardew_guide.data.processing_planting_conditions import conditions
    from stardew_guide.data.source_json import read_source_json

    extracted = read(directory / "extracted.json")
    crop_icons = write_icons(
        PROFILE,
        [{"id": item.removeprefix("(O)")} for item in icon_items("crop")],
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
    from stardew_guide.data.mobile_seed_acquisition import load as seed_acquisition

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
    write(directory / "mobile-crops-profile.json", crops)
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
        restored_icons = write_icons(
            "vanilla", [{"id": GRAPE_SEED}, {"id": GRAPE_HARVEST}], namespace="crops"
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
        write(
            directory / "mobile-crop-alternatives.json",
            [dict(withoutPack=GRAPE_PACK, crop=restored)],
        )
    from stardew_guide.data.mobile_forage import project as project_forage
    from stardew_guide.data.mobile_forage_sources import (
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
        icons=write_icons(
            PROFILE, [{"id": item} for item in forage_facts], namespace="forage"
        ),
    )
    write(directory / "mobile-forage-profile.json", forage)
    plants_worker(directory, sources=cooking_sources)
    artisan_worker(directory, sources=cooking_sources)
    device_worker(directory)
    animals_worker(directory)
    equipment = equipment_profile(
        profile=PROFILE,
        provenance=provenance(),
        packs=payload["contentPacks"],
        source_root=SOURCE_W,
    )
    write(directory / "mobile-equipment-profile.json", equipment)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument("--artisan-worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument(
        "--independent-artisan-worker", type=Path, help=argparse.SUPPRESS
    )
    parser.add_argument("--artisan-only", action="store_true")
    parser.add_argument("--plants-worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument("--devices-worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument("--devices-only", action="store_true")
    parser.add_argument("--animals-worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument("--animals-only", action="store_true")
    parser.add_argument("--planning-worker", type=Path, help=argparse.SUPPRESS)
    parser.add_argument(
        "--planning-only",
        action="store_true",
        help="Project planning data from the supplied same-batch structured work inputs",
    )
    parser.add_argument(
        "--cooking-only",
        action="store_true",
        help="Project the cooking catalogue from the supplied same-batch structured work inputs",
    )
    parser.add_argument(
        "--monsters-only",
        action="store_true",
        help="Project the monster catalogue from the supplied same-batch combat facts",
    )
    parser.add_argument(
        "--planning-build-root",
        type=Path,
        help="Use the same batch of structured inputs from a fresh unified build",
    )
    args = parser.parse_args()
    icon_catalogue()
    if args.worker:
        worker(args.worker)
        return
    if args.plants_worker:
        plants_worker(args.plants_worker)
        return
    if args.artisan_worker:
        artisan_worker(args.artisan_worker)
        return
    if args.independent_artisan_worker:
        independent_artisan_worker(args.independent_artisan_worker)
        return
    if args.devices_worker:
        device_worker(args.devices_worker)
        return
    if args.animals_worker:
        animals_worker(args.animals_worker)
        return
    if args.planning_worker:
        from stardew_guide.data.mobile_planning_waters import project

        waters, processing = project(args.planning_worker)
        write(args.planning_worker / "mobile-waters-planning.json", waters)
        write(args.planning_worker / "mobile-processing-planning.json", processing)
        return
    if args.planning_only or args.cooking_only or args.monsters_only:
        if (
            not args.planning_build_root
            or sum(
                (
                    args.planning_only,
                    args.cooking_only,
                    args.monsters_only,
                    args.animals_only,
                    args.devices_only,
                    args.artisan_only,
                )
            )
            != 1
        ):
            parser.error(
                (
                    "An independent structured export needs --planning-build-root "
                    "and current mobile catalogue data"
                )
            )
        build_root = resolve_structured_inputs(args.planning_build_root)
        if args.cooking_only:
            export_cooking(build_root)
        elif args.monsters_only:
            export_monsters(build_root)
        else:
            export_planning(build_root)
        return
    if sum((args.animals_only, args.devices_only, args.artisan_only)) > 1:
        parser.error("Select one independent domain export")
    sys.path[:0] = [str(WORK / "pipeline/src")]
    from stardew_guide.build.inputs import (
        MOBILE_INPUTS,
        STEPS,
        prepare_execution,
        validate_mobile_inputs,
    )
    from stardew_guide.build.unified import (
        run_stage,
        scenario_environment,
        validate_sources,
    )

    # Same evidence validation used by PC; mobile adds one explicit icon source.
    validate_sources()
    validate_mobile_inputs(WORK, WORK)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    temporary = INPUTS / "tmp"
    temporary.mkdir(parents=True, exist_ok=True)
    execution = Path(tempfile.mkdtemp(prefix="export-", dir=temporary))
    needs_structured = args.planning_build_root is None and not (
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
    for profile in ("vanilla", "modded"):
        directory = prepare_execution(execution, profile, WORK)
        # This new adapter is a declared mobile production input, not a PC input.
        for relative in MOBILE_INPUTS:
            adapter = Path(relative)
            target = directory / adapter
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((WORK / adapter).read_bytes())
        environment = scenario_environment(directory, profile)
        if needs_structured:
            stages = [
                stage
                for stage in STEPS
                if stage != "stardew_guide.build.stages.bundle_profile"
            ]
        elif args.animals_only or args.artisan_only:
            stages = ()
        elif args.devices_only:
            stages = ("stardew_guide.build.stages.analyze",)
        else:
            stages = (
                "stardew_guide.build.stages.analyze",
                "stardew_guide.build.stages.scan_all_fish",
                "stardew_guide.build.stages.fish_habitats",
            )
        for stage in stages:
            structured = needs_structured and stage in {
                "stardew_guide.build.stages.report",
                "stardew_guide.build.stages.fish_report_render",
                "stardew_guide.build.stages.render_profile",
            }
            run_stage(
                directory,
                profile,
                stage,
                environment,
                arguments=("--structured-only",) if structured else (),
            )
        subprocess.run(
            [
                sys.executable,
                "-B",
                "-X",
                "utf8",
                str(Path(__file__).resolve()),
                "--independent-artisan-worker"
                if args.artisan_only
                else "--animals-worker"
                if args.animals_only
                else "--devices-worker"
                if args.devices_only
                else "--worker",
                str(directory),
            ],
            env=environment,
            cwd=directory,
            check=True,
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
        write_artisan(artisan_profiles)
        retire_execution(execution)
        return
    if args.animals_only:
        write(
            OUTPUT / "data/animals.json",
            {"profiles": animal_profiles},
        )
        write_artisan(artisan_profiles)
        retire_execution(execution)
        return
    write(OUTPUT / "data/devices.json", {"profiles": device_profiles})
    if args.devices_only:
        retire_execution(execution)
        return
    write(OUTPUT / "data/animals.json", {"profiles": animal_profiles})
    write_dataset("catalogue", {"profiles": profiles})
    write(
        OUTPUT / "data/crops.json",
        {
            "profiles": crop_profiles,
            "cropAlternatives": crop_alternatives,
        },
    )
    write(OUTPUT / "data/forage.json", {"profiles": forage_profiles})
    write_dataset("equipment", {"profiles": equipment_profiles})
    write_artisan(artisan_profiles)
    write(OUTPUT / "data/plants.json", {"profiles": plants_profiles})
    build_root = resolve_structured_inputs(args.planning_build_root or execution)
    export_cooking(build_root)
    export_monsters(build_root)
    export_planning(build_root)
    retire_execution(execution)
    print("Mobile data:", OUTPUT / "data/catalogue.json")


def retire_execution(execution):
    from stardew_guide.build.cleanup import retire_mobile_inputs

    outcome = retire_mobile_inputs(WORK, execution, OUTPUT)
    if outcome["status"] != "complete":
        raise RuntimeError(f"Mobile inputs were written; cleanup ended with {outcome}")


def write_artisan(profiles):
    """Canonical + deterministic carrier from same-batch profile adapters."""
    write_dataset("artisan", {"profiles": profiles})


def write_carrier(name, raw):
    write(
        OUTPUT / f"data/{name}.packed.json",
        dict(
            encoding="gzip-base64",
            jsonBytes=len(raw),
            data=base64.b64encode(gzip.compress(raw, mtime=0)).decode("ascii"),
        ),
    )


def write_dataset(name, contents):
    raw = json_bytes(contents)
    target = OUTPUT / f"data/{name}.json"
    write_bytes(target, raw)
    write_carrier(name, raw)


def write_packed(name, contents):
    write_carrier(name, json_bytes(contents))


def resolve_structured_inputs(build_root):
    from stardew_guide.build.unified import PROFILES

    build_root = build_root.resolve()
    mobile_profiles = read(OUTPUT / "data/catalogue.json")["profiles"]
    provenance_fields = ("sourceId", "gameVersion", "capturedAt")
    for profile in PROFILES:
        results = read(build_root / profile / "work/results.json")
        structured = results["provenance"]
        catalogue = mobile_profiles[profile]["provenance"]
        if (
            results.get("profile") != profile
            or structured.get("profile") != profile
            or any(
                not structured.get(field) or structured[field] != catalogue.get(field)
                for field in provenance_fields
            )
        ):
            raise ValueError(
                "Structured inputs and the mobile catalogue must use the same public sources: "
                + profile
            )
    return build_root


def item_link(kind, item):
    dependencies = set(item.get("requires", ())) | {item["contentPack"]}
    return dict(kind=kind, id=item["id"], requires=sorted(dependencies - {"V"}))


def object_catalogue_links(profiles, profile):
    result = {}
    for domain, field, kind in (
        ("catalogue", "fish", "fish"),
        ("crops", "crops", "crop"),
        ("animals", "products", "animal-product"),
        ("forage", "items", "forage"),
        ("artisan", "items", "artisan"),
        ("plants", "items", "plant-item"),
    ):
        for item in profiles[domain][profile][field]:
            qid = item["id"] if item["id"].startswith("(") else "(O)" + item["id"]
            if not qid.startswith("(O)") or qid in result:
                continue
            result[qid] = item_link(kind, item)
    return result


def export_cooking(build_root):
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    from stardew_guide.build.unified import PROFILES
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.mobile_cooking import project

    current = {
        name: read(OUTPUT / f"data/{name}.json")["profiles"]
        for name in (
            "catalogue",
            "crops",
            "animals",
            "forage",
            "artisan",
            "plants",
            "devices",
        )
    }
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
        sources = load(WORK, profile)
        objects = sources["assets"]["Data/Objects"]
        english_names = {
            "(O)" + key: row["Name"]
            for key, row in objects.items()
            if row.get("Name") and row["Name"] != key
        }
        dish_ids = {item["id"] for item in data["items"]}
        captured_images = icon_catalogue()["entities"]
        ingredient_ids = set(data["ingredientSources"]) & captured_images.keys()
        icons = write_native_icons(
            "shared",
            [dict(id=qid) for qid in sorted(dish_ids | ingredient_ids)],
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
    write_dataset("cooking", {"profiles": profiles})


def scoped_monster_link(links, item, kind, paths):
    qid = "(O)" + item["id"]
    link = links.get(qid)
    if not link or link["kind"] != kind:
        return
    routes = [set(link["requires"]) | (set(path) - {"V"}) for path in paths]
    common = set.intersection(*routes) if routes else None
    # A single required set is sufficient only when it forms an actual route.
    if common in routes:
        link["requires"] = sorted(common)
    else:
        del links[qid]


def monster_links(profiles):
    links = object_catalogue_links(profiles, "modded")
    for domain, field, kind in (
        ("equipment", "items", "equipment"),
        ("cooking", "items", "cooking"),
        ("devices", "devices", "device"),
    ):
        for item in profiles[domain]["modded"][field]:
            links.setdefault(item["id"], item_link(kind, item))
    for crop in profiles["crops"]["modded"]["crops"]:
        scoped_monster_link(
            links,
            crop,
            "crop",
            ((p["seed"]["contentPack"],) for p in crop["plantings"]),
        )
        for planting in crop["plantings"]:
            seed = planting["seed"]
            links.setdefault("(O)" + seed["id"], item_link("seed", seed))
    for item in profiles["forage"]["modded"]["items"]:
        scoped_monster_link(
            links,
            item,
            "forage",
            (source["contentPacks"] for source in item["sources"]),
        )
    return links


def export_monsters(build_root):
    from stardew_guide.data.combat_rules import ftm_spawn_area_inputs
    from stardew_guide.data.mobile_monsters import project

    current = {
        name: read(OUTPUT / f"data/{name}.json")["profiles"]
        for name in (
            "catalogue",
            "crops",
            "animals",
            "forage",
            "artisan",
            "plants",
            "devices",
            "equipment",
            "cooking",
        )
    }
    regional_inputs = ftm_spawn_area_inputs(WORK / "data_sources")
    captured_images = icon_catalogue()["entities"]
    appearances = ui_images(icon_catalogue(), "monster-catalogue")
    mobile = current["catalogue"]["modded"]
    provenance = {
        key: mobile["provenance"][key]
        for key in ("sourceId", "gameVersion", "capturedAt")
    }
    data = read(build_root / "modded/work/combat-data.json")
    ids = {"(Monster)" + row["id"] for row in data["monsters"]}
    icons = write_native_icons(
        "shared",
        [dict(id=qid) for qid in sorted(ids & captured_images.keys())],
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
    write_dataset("monsters", catalogue)
    write_dataset("monster-rewards", rewards)


def export_planning(build_root):
    from export_mobile_recovery import export_recovery
    from stardew_guide.build.unified import PROFILES, scenario_environment
    from stardew_guide.data.mobile_planning_options import processing_ways

    command = [sys.executable, "-B", "-X", "utf8"]
    registry = read(WORK / "web/mobile/planning-data.json")
    output = OUTPUT / "data"
    export_recovery(build_root)
    for adapter, flag, target in (
        (
            "export_mobile_planting_planning.py",
            "--output",
            output / "planting-planning.json",
        ),
        ("export_mobile_livestock_meals.py", "--output-dir", output),
    ):
        subprocess.run(
            [
                *command,
                str(WORK / "tools" / adapter),
                "--build-root",
                str(build_root),
                flag,
                str(target),
            ],
            cwd=WORK,
            check=True,
        )
    projected = {name: {} for name in ("waters-planning", "processing-planning")}
    for profile in PROFILES:
        scenario = build_root / profile / "work"
        subprocess.run(
            [
                *command,
                str(Path(__file__).resolve()),
                "--planning-worker",
                str(scenario),
            ],
            cwd=WORK,
            check=True,
            env=scenario_environment(scenario, profile),
        )
        for name, profiles in projected.items():
            profiles[profile] = read(scenario / f"mobile-{name}.json")
    for name, profiles in projected.items():
        write(output / f"{name}.json", {"profiles": profiles})
    plants = read(output / "planting-planning.json")["profiles"]
    write(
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
        write_packed(name, payload)


if __name__ == "__main__":
    main()
