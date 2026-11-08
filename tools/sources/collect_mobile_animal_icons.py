"""Finite animal and animal-product sprite capture with native dimensions."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK / 'pipeline/src'), str(WORK / '.build/dependencies/pylibs')]
from stardew_guide.data.animal_data import obtainable_animals
from stardew_guide.data.source_json import read_source_json
from collect_mobile_equipment_icons import declared_textures
from collect_cooking_icons import XnbTextures, exported_texture, data_url


def specifications(profile):
    folder = WORK / 'data_sources/2026-10-02' / ('vanilla' if profile == 'vanilla' else 'runtime')
    def asset(name):
        return json.loads((folder / (name.replace('/', '_') + '.json')).read_text('utf-8-sig'))
    animals = obtainable_animals(asset('Data/FarmAnimals'))
    objects = asset('Data/Objects')
    products = {re.sub(r'^\(O\)', '', row['ItemId'])
        for animal in animals.values() for field in ('ProduceItemIds', 'DeluxeProduceItemIds')
        for row in animal.get(field) or []}
    result = {native:dict(sourceTexture=animal['Texture'].replace('\\', '/'),
        sourceRect=[0, 0, animal['SpriteWidth'], animal['SpriteHeight']],
        sourceRefs=['2026-10-02:' + ('vanilla' if profile == 'vanilla' else 'runtime') +
            '/Data_FarmAnimals.json#' + native, 'semantic-evidence:game.farm-animal#ReloadTextureIfNeeded'])
        for native, animal in animals.items()}
    for native in products:
        obj = objects[native]
        result['(O)' + native] = dict(sourceTexture=(obj.get('Texture') or 'Maps/springobjects').replace('\\', '/'),
            spriteIndex=obj['SpriteIndex'], sourceRefs=['2026-10-02:' + ('vanilla' if profile == 'vanilla' else 'runtime') +
                '/Data_Objects.json#' + native])
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    from PIL import Image
    game = args.game_root.resolve()
    specs = {profile:specifications(profile) for profile in ('vanilla', 'modded')}
    wanted = {row['sourceTexture'] for row in specs['modded'].values()}
    loads, edits = declared_textures(game, wanted)
    # The three native ES goat assets use the explicitly captured GoatSkin
    # configuration token and a lowercase TargetWithoutPath token.
    es_relative = 'East Scarp REMASTERED/East Scarp Core'
    es_root = WORK / 'data_sources/2026-10-02/mods' / es_relative
    es_content = read_source_json(es_root / 'content.json')
    es_config = read_source_json(es_root / 'config.json')
    goat_assets = {'Animals/VoidBilly', 'Animals/VoidNanny', 'Animals/VoidKid'}
    matches = [patch for patch in es_content['Changes'] if patch.get('Action') == 'Load'
        and set(part.strip() for part in patch.get('Target', '').split(',')) == goat_assets]
    if len(matches) != 1 or matches[0]['FromFile'] != 'assets/Animals/{{GoatSkin}}/{{targetwithoutpath}}.png':
        raise ValueError('Current explicit East Scarp goat texture mapping required')
    for asset in goat_assets & wanted:
        relative = matches[0]['FromFile'].replace('{{GoatSkin}}', es_config['GoatSkin']).replace('{{targetwithoutpath}}', asset.rsplit('/', 1)[-1])
        loads[asset] = {game / 'Mods' / es_relative / relative}
    native = XnbTextures(game)
    profiles = {}
    for profile, rows in specs.items():
        items = {}
        for entity, spec in sorted(rows.items()):
            texture = spec['sourceTexture']
            baseline = specs['vanilla'].get(entity)
            if profile == 'vanilla' or baseline and all(spec.get(key) == baseline.get(key) for key in ('sourceTexture', 'sourceRect', 'spriteIndex')):
                image, path = native.read(texture)
            else:
                try:
                    path = exported_texture(game / 'patch export', texture)
                except FileNotFoundError:
                    candidates = {path for path in loads.get(texture, set()) if path.is_file()}
                    if len(candidates) != 1 or texture in edits:
                        raise ValueError('Missing or ambiguous animal/product texture: ' + texture)
                    path = next(iter(candidates))
                with Image.open(path) as original:
                    image = original.convert('RGBA')
            rect = spec.get('sourceRect')
            if rect is None:
                index = spec['spriteIndex']
                rect = [index * 16 % image.width, index * 16 // image.width * 16, 16, 16]
            x, y, width, height = rect
            if min(x, y) < 0 or min(width, height) <= 0 or x + width > image.width or y + height > image.height:
                raise ValueError('Animal/product source rectangle outside texture: ' + entity)
            sprite = image.crop((x, y, x + width, y + height))
            if sprite.getbbox() is None:
                raise ValueError('Empty animal/product sprite: ' + entity)
            items[entity] = dict(sourceTexture=texture, sourceRect=rect, sourceTextureSize=list(image.size),
                capturedFrom=str(path), sourceRefs=spec['sourceRefs'], dataUrl=data_url(sprite))
        profiles[profile] = dict(items=items)
    from System.Diagnostics import FileVersionInfo
    version = str(FileVersionInfo.GetVersionInfo(str(game / 'Stardew Valley.dll')).FileVersion)
    if version != '1.6.15.24356':
        raise ValueError('Installed game differs from maintained animal facts')
    with args.output.open('x', encoding='utf-8') as target:
        json.dump(dict(schemaVersion=1, sourceId='mobile-animal-icons', gameVersion=version,
            capturedAt=datetime.now(timezone.utc).isoformat(), profiles=profiles),
            target, ensure_ascii=False, separators=(',', ':'))
    print({profile: len(value['items']) for profile, value in profiles.items()})


if __name__ == '__main__':
    main()
