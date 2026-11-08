"""Build all mobile domain datasets from declared sources.

Run from the repository root. Generated inputs and data live only in .build;
the current data/catalogue.json and static/assets are consumed by Taro builds.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import quote

WORK = Path(__file__).resolve().parents[1]
OUTPUT = WORK / '.build/mobile'
ICON_SOURCE = WORK / 'data_sources/mobile-fish-icons-2026-11-07.json'
CROP_ICON_SOURCE = WORK / 'data_sources/mobile-crop-icons-2026-11-08.json'
FORAGE_ICON_SOURCE = WORK / 'data_sources/mobile-forage-icons-2026-11-08.json'
EQUIPMENT_ICON_SOURCE = WORK / 'data_sources/mobile-equipment-icons-2026-11-08.json'
ARTISAN_ICON_SOURCE = WORK / 'data_sources/mobile-artisan-icons-2026-11-08.json'
PLANTS_ICON_SOURCE = WORK / 'data_sources/mobile-plants-icons-2026-11-08.json'
DEVICE_ICON_SOURCE = WORK / 'data_sources/mobile-device-icons-2026-11-08.json'
ANIMAL_ICON_SOURCE = WORK / 'data_sources/mobile-animal-icons-2026-11-08.json'


def read(path):
    return json.loads(Path(path).read_text('utf-8-sig'))


def write(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), 'utf8')


def write_icons(profile, rows, *, source=ICON_SOURCE, namespace='fish'):
    evidence = read(source)
    if evidence.get('schemaVersion') != 1 or evidence.get('gameVersion') != '1.6.15.24356':
        raise ValueError('Current captured native mobile icons required')
    items = evidence['profiles'][profile]['items']
    result = {}
    for row in rows:
        entry = items.get('(O)' + row['id'])
        if not entry or not entry.get('sourceRefs'):
            raise ValueError('Missing native sprite evidence: ' + row['id'])
        if not entry['dataUrl'].startswith('data:image/png;base64,'):
            raise ValueError('Expected captured PNG')
        data = base64.b64decode(entry['dataUrl'].split(',', 1)[1], validate=True)
        if data[:8] != b'\x89PNG\r\n\x1a\n' or (int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big')) != (16, 16):
            raise ValueError('Expected native 16px sprite')
        relative = 'static/assets/' + namespace + '/' + profile + '/' + quote(row['id'], safe='') + '.png'
        target = OUTPUT / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        result[row['id']] = relative.removeprefix('static/assets/')
    return result


def write_equipment_icons(profile, equipment, *, source=EQUIPMENT_ICON_SOURCE, namespace='equipment'):
    """Qualified native equipment icons retain their actual native dimensions."""
    evidence = read(source)
    if evidence.get('schemaVersion') != 1 or evidence.get('gameVersion') != '1.6.15.24356':
        raise ValueError('Current captured equipment sprite evidence required')
    items = evidence['profiles'][profile]['items']
    result = {}
    for row in equipment:
        qid = row['id']
        entry = items.get(qid)
        if not entry or not entry.get('sourceRefs') or not entry['dataUrl'].startswith('data:image/png;base64,'):
            raise ValueError('Missing qualified equipment PNG evidence: ' + qid)
        data = base64.b64decode(entry['dataUrl'].split(',', 1)[1], validate=True)
        size = tuple(entry['sourceRect'][2:])
        if data[:8] != b'\x89PNG\r\n\x1a\n' or (int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big')) != size:
            raise ValueError('Equipment PNG differs from actual native source rectangle: ' + qid)
        relative = namespace + '/' + profile + '/' + quote(qid, safe='') + '.png'
        target = OUTPUT / 'static/assets' / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        result[qid] = relative
    return result


def artisan_worker(directory, *, sources=None):
    """Adapt artisan only, using explicit outputs from the same fresh batch."""
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance, asset
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.mobile_artisan import project
    sources = sources or load(SOURCE_W, PROFILE)
    payload = read(directory / 'mobile-profile.json')
    crops = read(directory / 'mobile-crops-profile.json')
    forage = read(directory / 'mobile-forage-profile.json')
    if any(value['profile'] != PROFILE for value in (payload,crops,forage)):
        raise ValueError('Artisan references require the same fresh profile')
    artisan_icons = {'(O)' + native: path for native, path in write_icons(PROFILE,
        [{'id': native} for native,row in sources['assets']['Data/Objects'].items() if row.get('Category') == -26],
        source=ARTISAN_ICON_SOURCE, namespace='artisan').items()}
    detail_kinds = {**{'(O)' + row['id']: 'crop' for row in crops['crops']},
        **{'(O)' + row['id']: 'fish' for row in payload['fish']},
        **{'(O)' + row['id']: 'forage' for row in forage['items']},
        **{native:'artisan' for native in artisan_icons}}
    from stardew_guide.data.animal_data import obtainable_animals
    for animal in obtainable_animals(asset('Data/FarmAnimals')).values():
        for field in ('ProduceItemIds', 'DeluxeProduceItemIds'):
            for row in animal.get(field) or []:
                native = row['ItemId'].removeprefix('(O)')
                detail_kinds['(O)' + native] = 'animal-product'
    result = project(source_root=SOURCE_W, profile=PROFILE, provenance=provenance(), packs=payload['contentPacks'],
        sources=sources, extracted=read(directory / 'extracted.json'), fish=read(directory / 'all-fish-data.json'),
        icons=artisan_icons, detail_kinds=detail_kinds, reference_icons=artisan_icons)
    write(directory / 'mobile-artisan-profile.json', result)


def independent_artisan_worker(directory):
    """Recompute artisan using fresh native assets and current same-source peers."""
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, provenance
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.mobile_artisan import _asset
    current = {key:provenance()[key] for key in ('sourceId', 'gameVersion')}
    peers = {}
    for name in ('catalogue', 'crops', 'forage'):
        peer = read(OUTPUT / 'data' / (name + '.json'))['profiles'][PROFILE]
        if peer['profile'] != PROFILE or any(peer['provenance'][key] != value for key,value in current.items()):
            raise ValueError('Artisan export requires same-source current ' + name + ' facts')
        peers[name] = peer
    write(directory / 'mobile-profile.json', peers['catalogue'])
    write(directory / 'mobile-crops-profile.json', peers['crops'])
    write(directory / 'mobile-forage-profile.json', peers['forage'])
    write(directory / 'all-fish-data.json', peers['catalogue']['fish'])
    write(directory / 'extracted.json', dict(
        crops={key:value for key,value in _asset(WORK, PROFILE, 'Data/Crops').items() if key not in {'495','496','497','498'}},
        trees=_asset(WORK, PROFILE, 'Data/FruitTrees'),
        extras={} if PROFILE == 'vanilla' else _asset(WORK, PROFILE, 'spacechase0.SpaceCore/CropExtensionData')))
    artisan_worker(directory, sources=load(WORK, PROFILE))


def plants_worker(directory, *, sources=None):
    """Project plant categories from the same batch, retaining one detail owner."""
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.mobile_plants import project, build_acquisition_input
    from stardew_guide.data.woody_acquisition import build as woody_acquisition
    sources = sources or load(SOURCE_W, PROFILE)
    crops = read(directory / 'mobile-crops-profile.json')
    forage = read(directory / 'mobile-forage-profile.json')
    extracted = read(directory / 'extracted.json')
    captured = read(PLANTS_ICON_SOURCE)['profiles'][PROFILE]['items']
    icons = {'(O)' + item: icon for item, icon in write_icons(PROFILE,
        [{'id': item.removeprefix('(O)')} for item in captured], source=PLANTS_ICON_SOURCE, namespace='plants').items()}
    value = project(source_root=SOURCE_W, profile=PROFILE, provenance=provenance(),
        packs=crops['contentPacks'], sources=sources, extracted=extracted,
        crops=crops, forage=forage, icons=icons,
        acquisition=woody_acquisition(build_acquisition_input(profile=PROFILE, extracted=extracted)))
    write(directory / 'mobile-plants-profile.json', value)


def equipment_profile(*, profile, provenance, packs, source_root):
    """Project equipment independently from its declared combat sources."""
    from stardew_guide.data.combat_equipment import build as build_equipment
    from stardew_guide.data.combat_rules import build as build_combat_rules
    from stardew_guide.data.mobile_equipment import native_definitions, project, trinket_english, trinket_source_evidence

    equipment_root = source_root / 'data_sources/combat-2026-10-25'
    facts = build_equipment(equipment_root, profile)
    rules = build_combat_rules(equipment_root, profile, facts['items'])
    return project(profile=profile, provenance=provenance, packs=packs,
        facts=facts, definitions=native_definitions(equipment_root, profile, facts['equipment']),
        operations=rules['operations'], drops=rules['drops'],
        english_names=trinket_english(source_root, profile), trinket_sources=trinket_source_evidence(source_root),
        icons=write_equipment_icons(profile, facts['equipment']))


def device_worker(directory):
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.mobile_devices import project
    artisan_path = directory / 'mobile-artisan-profile.json'
    artisan = read(artisan_path) if artisan_path.is_file() else read(OUTPUT / 'data/artisan.json')['profiles'][PROFILE]
    current_provenance = {key: provenance()[key] for key in ('sourceId', 'gameVersion')}
    if artisan['provenance'] != current_provenance or artisan['profile'] != PROFILE:
        raise ValueError('Device association requires same-source artisan facts')
    captured = read(DEVICE_ICON_SOURCE)['profiles'][PROFILE]['items']
    icons = write_equipment_icons(PROFILE, [{'id': native} for native in captured],
        source=DEVICE_ICON_SOURCE, namespace='devices')
    value = project(sources=load(SOURCE_W, PROFILE), extracted=read(directory / 'extracted.json'),
        profile=PROFILE, provenance=current_provenance, packs=artisan['contentPacks'],
        source_root=SOURCE_W, icons=icons, artisan=artisan)
    write(directory / 'mobile-devices-profile.json', value)


def animals_worker(directory):
    """Project animal facts and both catalogues from the same native profile."""
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
    from stardew_guide.data.cooking_sources import load
    from stardew_guide.data.animal_data import build
    from stardew_guide.data.mobile_animals import project
    artisan_path = directory / 'mobile-artisan-profile.json'
    artisan = read(artisan_path) if artisan_path.is_file() else read(OUTPUT / 'data/artisan.json')['profiles'][PROFILE]
    current_provenance = {key:provenance()[key] for key in ('sourceId', 'gameVersion')}
    if artisan['profile'] != PROFILE or artisan['provenance'] != current_provenance:
        raise ValueError('Animal relations require same-source artisan facts')
    captured = read(ANIMAL_ICON_SOURCE)['profiles'][PROFILE]['items']
    icons = write_equipment_icons(PROFILE, [{'id':native} for native in captured],
        source=ANIMAL_ICON_SOURCE, namespace='animals')
    value = project(profile=PROFILE, provenance=current_provenance, source_root=SOURCE_W,
        packs=artisan['contentPacks'], sources=load(SOURCE_W, PROFILE),
        animal_facts=build(), icons=icons, artisan=artisan)
    write(directory / 'mobile-animals-profile.json', value)
    # Association only: retain the existing same-source artisan calculations.
    # The native product membership comes from this fresh projection. Artisan
    # references retain their own subpackage's existing icons or null.
    products = {item['id']:item for item in value['products']}
    for reference in artisan['references']:
        product = products.get(reference['id'])
        if product:
            reference['detailKind'] = 'animal-product'
    write(directory / 'mobile-artisan-profile.json', artisan)


def worker(directory):
    sys.path[:0] = [str(directory / 'pipeline/src')]
    from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance, vanilla_asset
    from stardew_guide.data.content_packs import catalogue
    from stardew_guide.render.fish_habitat_ui import enrich
    from stardew_guide.data.fishing_sites import build as build_sites
    from stardew_guide.data.mobile_fish import project
    from stardew_guide.data.cooking_sources import load as load_cooking_sources
    cooking_sources = load_cooking_sources(SOURCE_W, PROFILE)
    rows = read(directory / 'all-fish-data.json')
    audit = read(directory / 'fish-habitat-audit.json')
    if audit['missing']:
        raise ValueError('Mobile data cannot omit missing habitats')
    source_habitats = read(directory / 'fish-habitats.json')
    enrich(rows, source_habitats)
    sites = build_sites()['sites']
    payload = project(profile=PROFILE, provenance=provenance(),
        packs=[] if PROFILE == 'vanilla' else [{'id': p['id'], 'label': p['name']} for p in catalogue()],
        fish=rows, source_habitats=source_habitats, sources=cooking_sources,
        sites=sites, icons=write_icons(PROFILE, rows))
    write(directory / 'mobile-profile.json', payload)
    from stardew_guide.data.object_ownership_sources import load_object_owners
    from stardew_guide.data.processing_planting_conditions import conditions
    from stardew_guide.data.mobile_crops import project as project_crops
    from stardew_guide.data.item_details import quest_context_cases
    extracted = read(directory / 'extracted.json')
    crop_icons = write_icons(PROFILE,
        [{'id': item.removeprefix('(O)')} for item in read(CROP_ICON_SOURCE)['profiles'][PROFILE]['items']],
        source=CROP_ICON_SOURCE, namespace='crops')
    cultivation = {}
    for seed in extracted['crops']:
        for rule in ('normal', 'early-harvest') if seed == 'Cornucopia_MungBeans' else ('normal',):
            cultivation[(seed, rule)] = conditions(dict(seed=seed + ('__early' if rule == 'early-harvest' else ''),
                nativeSeedId=seed, harvestRuleId=rule, kindId='crop'))
    from stardew_guide.data.mobile_seed_acquisition import load as seed_acquisition
    owners = load_object_owners(SOURCE_W, extracted['objects'], vanilla_asset('Data/Objects'))
    acquisitions = seed_acquisition(SOURCE_W, PROFILE, extracted['crops'], extracted['objects'], owners, cooking_sources)
    crops = project_crops(profile=PROFILE, provenance=provenance(), packs=payload['contentPacks'],
        extracted=extracted, sources=cooking_sources, quests=quest_context_cases(cooking_sources, SOURCE_W),
        owners=owners, acquisition=acquisitions,
        icons=crop_icons, cultivation=cultivation)
    write(directory / 'mobile-crops-profile.json', crops)
    from stardew_guide.data.mobile_forage import project as project_forage
    from stardew_guide.data.mobile_forage_sources import load_ftm, load_location_labels, occurrences
    ftm = load_ftm(SOURCE_W, PROFILE)
    location_labels = load_location_labels(SOURCE_W, cooking_sources)
    forage_owners = load_object_owners(SOURCE_W, cooking_sources['assets']['Data/Objects'], cooking_sources['vanilla']['Data/Objects'])
    forage_facts, _ = occurrences(sources=cooking_sources, owners=forage_owners, ftm=ftm, location_labels=location_labels)
    forage = project_forage(profile=PROFILE, provenance=provenance(), packs=payload['contentPacks'],
        sources=cooking_sources, owners=forage_owners, ftm=ftm, location_labels=location_labels,
        icons=write_icons(PROFILE, [{'id': item} for item in forage_facts], source=FORAGE_ICON_SOURCE, namespace='forage'))
    write(directory / 'mobile-forage-profile.json', forage)
    plants_worker(directory, sources=cooking_sources)
    artisan_worker(directory, sources=cooking_sources)
    device_worker(directory)
    animals_worker(directory)
    equipment = equipment_profile(profile=PROFILE, provenance=provenance(),
        packs=payload['contentPacks'], source_root=SOURCE_W)
    write(directory / 'mobile-equipment-profile.json', equipment)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--artisan-worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--independent-artisan-worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--artisan-only', action='store_true')
    parser.add_argument('--plants-worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--devices-worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--devices-only', action='store_true')
    parser.add_argument('--animals-worker', type=Path, help=argparse.SUPPRESS)
    parser.add_argument('--animals-only', action='store_true')
    args = parser.parse_args()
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
    if sum((args.animals_only, args.devices_only, args.artisan_only)) > 1:
        parser.error('Select one independent domain export')
    sys.path[:0] = [str(WORK / 'pipeline/src')]
    from stardew_guide.build.unified import scenario_environment, validate_sources, run_stage
    from stardew_guide.build.inputs import prepare_execution, MOBILE_INPUTS, validate_mobile_inputs
    # Same evidence validation used by PC; mobile adds one explicit icon source.
    validate_sources()
    validate_mobile_inputs(WORK, WORK)
    read(ICON_SOURCE)
    read(CROP_ICON_SOURCE)
    read(FORAGE_ICON_SOURCE)
    read(EQUIPMENT_ICON_SOURCE)
    read(ARTISAN_ICON_SOURCE)
    read(PLANTS_ICON_SOURCE)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    execution = Path(tempfile.mkdtemp(prefix='inputs-', dir=OUTPUT))
    profiles = {}
    crop_profiles = {}
    forage_profiles = {}
    equipment_profiles = {}
    artisan_profiles = {}
    plants_profiles = {}
    device_profiles = {}
    animal_profiles = {}
    for profile in ('vanilla', 'modded'):
        directory = prepare_execution(execution, profile, WORK)
        # This new adapter is a declared mobile production input, not a PC input.
        for relative in MOBILE_INPUTS:
            adapter = Path(relative)
            target = directory / adapter
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((WORK / adapter).read_bytes())
        environment = scenario_environment(directory, profile)
        stages = () if args.animals_only or args.artisan_only else ('stardew_guide.build.stages.analyze',) if args.devices_only else (
            'stardew_guide.build.stages.analyze', 'stardew_guide.build.stages.scan_all_fish', 'stardew_guide.build.stages.fish_habitats')
        for stage in stages:
            run_stage(directory, profile, stage, environment)
        subprocess.run([sys.executable, '-B', '-X', 'utf8', str(Path(__file__).resolve()),
                        '--independent-artisan-worker' if args.artisan_only else '--animals-worker' if args.animals_only else '--devices-worker' if args.devices_only else '--worker',
                        str(directory)], env=environment, cwd=directory, check=True)
        if args.artisan_only:
            artisan_profiles[profile] = read(directory / 'mobile-artisan-profile.json')
            print(profile, len(artisan_profiles[profile]['items']), 'artisan items', flush=True)
            continue
        if args.animals_only:
            animal_profiles[profile] = read(directory / 'mobile-animals-profile.json')
            artisan_profiles[profile] = read(directory / 'mobile-artisan-profile.json')
            print(profile, len(animal_profiles[profile]['animals']), 'animals;',
                len(animal_profiles[profile]['products']), 'animal products', flush=True)
            continue
        device_profiles[profile] = read(directory / 'mobile-devices-profile.json')
        if args.devices_only:
            print(profile, len(device_profiles[profile]['devices']), 'devices', flush=True)
            continue
        animal_profiles[profile] = read(directory / 'mobile-animals-profile.json')
        profiles[profile] = read(directory / 'mobile-profile.json')
        crop_profiles[profile] = read(directory / 'mobile-crops-profile.json')
        forage_profiles[profile] = read(directory / 'mobile-forage-profile.json')
        equipment_profiles[profile] = read(directory / 'mobile-equipment-profile.json')
        artisan_profiles[profile] = read(directory / 'mobile-artisan-profile.json')
        plants_profiles[profile] = read(directory / 'mobile-plants-profile.json')
        print(profile, len(profiles[profile]['fish']), 'fish;', len(profiles[profile]['sites']), 'sites', flush=True)
        print(profile, len(crop_profiles[profile]['crops']), 'crops', flush=True)
        print(profile, len(forage_profiles[profile]['items']), 'forage items', flush=True)
        print(profile, len(equipment_profiles[profile]['items']), 'equipment items', flush=True)
        print(profile, len(artisan_profiles[profile]['items']), 'artisan items', flush=True)
        print(profile, len(plants_profiles[profile]['plants']), 'woody plants', flush=True)
    if args.artisan_only:
        write_artisan(artisan_profiles)
        return
    if args.animals_only:
        write(OUTPUT / 'data/animals.json', {'schemaVersion':1, 'profiles':animal_profiles})
        write_artisan(artisan_profiles)
        return
    write(OUTPUT / 'data/devices.json', {'schemaVersion':1, 'profiles':device_profiles})
    if args.devices_only:
        return
    write(OUTPUT / 'data/animals.json', {'schemaVersion':1, 'profiles':animal_profiles})
    write(OUTPUT / 'data/catalogue.json', {'schemaVersion': 3, 'profiles': profiles})
    write(OUTPUT / 'data/crops.json', {'schemaVersion': 4, 'profiles': crop_profiles})
    write(OUTPUT / 'data/forage.json', {'schemaVersion': 1, 'profiles': forage_profiles})
    write(OUTPUT / 'data/equipment.json', {'schemaVersion': 3, 'profiles': equipment_profiles})
    write_artisan(artisan_profiles)
    write(OUTPUT / 'data/plants.json', {'schemaVersion':1, 'profiles':plants_profiles})
    print('Mobile data:', OUTPUT / 'data/catalogue.json')


def write_artisan(profiles):
    """Canonical + deterministic carrier from same-batch profile adapters."""
    artisan = {'schemaVersion': 2, 'profiles': profiles}
    write(OUTPUT / 'data/artisan.json', artisan)
    raw = json.dumps(artisan, ensure_ascii=False, separators=(',', ':')).encode('utf8')
    write(OUTPUT / 'data/artisan.packed.json', dict(schemaVersion=1, encoding='gzip-base64', jsonBytes=len(raw),
        data=base64.b64encode(gzip.compress(raw, mtime=0)).decode('ascii')))


if __name__ == '__main__':
    main()
