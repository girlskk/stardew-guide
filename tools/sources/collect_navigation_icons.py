"""Collect the six explicit native module icons without changing game assets.

Maintenance layer only. Inputs are the installed game's vanilla textures plus
the declared Objects and FarmAnimals snapshots. Output is one self-contained
navigation icon evidence file; ordinary builds only read that captured file.
Existing evidence is never overwritten, and no game or save is started.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from collect_cooking_icons import XnbTextures, data_url, read_json, texture_name


WORK = Path(__file__).resolve().parents[2]
OBJECTS_SOURCE = WORK / 'data_sources/cooking-2026-10-18/vanilla/Data_Objects.json'
ANIMALS_SOURCE = WORK / 'data_sources/2026-10-02/vanilla/Data_FarmAnimals.json'
BIG_CRAFTABLES_SOURCE = WORK / 'data_sources/cooking-2026-10-18/vanilla/Data_BigCraftables.json'
WEAPONS_SOURCE = WORK / 'data_sources/combat-2026-10-25/equipment/raw/vanilla/Data_Weapons.json'
OBJECT_ICONS = {'crops': '400', 'fish': '163', 'cooking': '204'}
ANIMAL_ID = 'White Chicken'


def capture(game_root: Path, objects_path: Path, animals_path: Path,
            game_version: str, weapons_path: Path) -> dict:
    """Resolve native identities first, then use their explicit texture fields."""
    if objects_path.resolve() != OBJECTS_SOURCE.resolve():
        raise ValueError('Objects input must be the declared cooking-2026-10-18 vanilla snapshot')
    if animals_path.resolve() != ANIMALS_SOURCE.resolve():
        raise ValueError('FarmAnimals input must be the declared 2026-10-02 vanilla snapshot')
    if weapons_path.resolve() != WEAPONS_SOURCE.resolve():
        raise ValueError('Weapons input must be the declared combat vanilla snapshot')
    objects, animals = read_json(objects_path), read_json(animals_path)
    specifications = {}
    for module_id, native_id in OBJECT_ICONS.items():
        record = objects[native_id]
        index = record['SpriteIndex']
        if isinstance(index, bool) or not isinstance(index, int) or index < 0:
            raise ValueError('Invalid native object sprite index: ' + native_id)
        specifications[module_id] = dict(
            entityKind='object', nativeId='(O)' + native_id,
            sourceAsset=texture_name(record.get('Texture')),
            spriteIndex=index, spriteWidth=16, spriteHeight=16,
            sourceRefs=['cooking-2026-10-18:vanilla:Data/Objects#' + native_id],
        )
    animal = animals[ANIMAL_ID]
    width, height = animal['SpriteWidth'], animal['SpriteHeight']
    if any(isinstance(value, bool) or not isinstance(value, int) or value <= 0
           for value in (width, height)):
        raise ValueError('Invalid native animal sprite dimensions')
    specifications['animals'] = dict(
        entityKind='farm-animal', nativeId=ANIMAL_ID, variantId='adult',
        sourceAsset=animal['Texture'].replace('\\', '/'),
        spriteIndex=0, spriteWidth=width, spriteHeight=height,
        sourceRefs=['2026-10-02:vanilla:Data/FarmAnimals#' + ANIMAL_ID],
    )
    keg = read_json(BIG_CRAFTABLES_SOURCE)['12']
    specifications['processing'] = dict(
        entityKind='big-craftable', nativeId='(BC)12',
        sourceAsset=keg['Texture'] or 'TileSheets/Craftables',
        spriteIndex=keg['SpriteIndex'], spriteWidth=16, spriteHeight=32,
        sourceRefs=['cooking-2026-10-18:vanilla:Data/BigCraftables#12'],
    )
    weapon = read_json(weapons_path)['65']
    specifications['combat'] = dict(
        entityKind='weapon', nativeId='(W)65',
        sourceAsset=weapon.get('Texture') or 'TileSheets/weapons',
        spriteIndex=weapon['SpriteIndex'], spriteWidth=16, spriteHeight=16,
        sourceRefs=['combat-2026-10-25:vanilla:Data/Weapons#65'],
    )
    textures = XnbTextures(game_root)
    loaded, modules = {}, {}
    for module_id in ('crops', 'processing', 'fish', 'animals', 'cooking', 'combat'):
        spec = specifications[module_id]
        asset = spec['sourceAsset']
        if asset not in loaded:
            loaded[asset] = textures.read(asset)
        image, path = loaded[asset]
        width, height, index = spec['spriteWidth'], spec['spriteHeight'], spec['spriteIndex']
        left = index * width % image.width
        top = index * width // image.width * height
        if left + width > image.width or top + height > image.height:
            raise ValueError('Native sprite exceeds its texture: ' + module_id)
        icon = image.crop((left, top, left + width, top + height))
        if icon.getbbox() is None:
            raise ValueError('Native module icon is empty: ' + module_id)
        modules[module_id] = dict(
            **spec, sourceRect=[left, top, width, height],
            sourceTextureSize=list(image.size), capturedFrom=str(path),
            dataUrl=data_url(icon),
        )
    return dict(
        schemaVersion=3, sourceId='navigation-icons', gameVersion=game_version,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        purpose='Native icons for the six handbook module entry points',
        consumer='shell_page.render_shell: module navigation and home cards',
        sourceInputs=dict(objects=str(objects_path), farmAnimals=str(animals_path), bigCraftables=str(BIG_CRAFTABLES_SOURCE), weapons=str(weapons_path)),
        modules=modules,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', type=Path, required=True)
    parser.add_argument('--objects', type=Path, required=True)
    parser.add_argument('--farm-animals', type=Path, required=True)
    parser.add_argument('--weapons', type=Path, required=True)
    parser.add_argument('--game-version', required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if output != (WORK / 'data_sources/navigation-icons-v3.json').resolve():
        parser.error('--output must be data_sources/navigation-icons-v3.json')
    if output.exists():
        parser.error('Existing navigation icon evidence cannot be overwritten')
    if not args.game_version.strip():
        parser.error('--game-version must identify the verified installed game')
    try:
        result = capture(args.game_root.resolve(), args.objects.resolve(),
                         args.farm_animals.resolve(), args.game_version, args.weapons.resolve())
        with output.open('x', encoding='utf8') as destination:
            json.dump(result, destination, ensure_ascii=False, indent=2)
            destination.write('\n')
        print('Collected six native navigation icons:', output)
        return 0
    except Exception as error:
        print('Navigation icon collection failed:', error)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
