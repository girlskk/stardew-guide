"""Capture seventeen explicit native sprites for cold-start mobile navigation.

Fourteen sprites reuse existing declared captures without changing their pixels.
Milk, a fishing bobber and the first ordinary slime frame are finite native
captures from the matched installation. Normal builds read only this evidence.
"""
from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / '.build/dependencies/pylibs'))
from collect_cooking_icons import XnbTextures, data_url, read_json, texture_name

VERSION = '1.6.15.24356'
OUTPUT = WORK / 'data_sources/mobile-catalogue-icons-2026-11-08.json'
OBJECTS_SOURCE = WORK / 'data_sources/2026-10-02/vanilla/Data_Objects.json'
COPIED = {
    'seeds': ('mobile-crop-icons-2026-11-08.json', 'vanilla', '(O)472'),
    'crops': ('mobile-crop-icons-2026-11-08.json', 'vanilla', '(O)454'),
    'flowers': ('mobile-crop-icons-2026-11-08.json', 'vanilla', '(O)591'),
    'honey': ('mobile-artisan-icons-2026-11-08.json', 'vanilla', '(O)340'),
    'trees': ('mobile-plants-icons-2026-11-08.json', 'vanilla', '(O)628'),
    'shrubs': ('mobile-plants-icons-2026-11-08.json', 'vanilla', '(O)251'),
    'fish': ('mobile-fish-icons-2026-11-07.json', 'vanilla', '(O)145'),
    'forage': ('mobile-forage-icons-2026-11-08.json', 'vanilla', '(O)20'),
    'artisan-goods': ('mobile-artisan-icons-2026-11-08.json', 'vanilla', '(O)348'),
    'equipment': ('mobile-equipment-icons-2026-11-08.json', 'vanilla', '(W)62'),
    'trinkets': ('mobile-equipment-icons-2026-11-08.json', 'vanilla', '(TR)FairyBox'),
}
NAVIGATION = {'animals': 'animals', 'devices': 'processing', 'cooking': 'cooking'}
CATEGORY_IDS = (
    'seeds', 'crops', 'flowers', 'honey', 'trees', 'shrubs', 'fish', 'animals',
    'animal-products', 'forage', 'cooking', 'artisan-goods', 'devices',
    'sites', 'equipment', 'trinkets', 'monsters',
)


def native_sprite_defaults(game):
    """Retain the actual constructor chain that owns the slime frame size."""
    import clr
    clr.AddReference(str(game / 'smapi-internal/Mono.Cecil.dll'))
    from Mono.Cecil import AssemblyDefinition
    assembly = AssemblyDefinition.ReadAssembly(str(game / 'Stardew Valley.dll'))
    try:
        if str(assembly.Name.Version) != VERSION:
            raise ValueError('Matched game assembly version required')
        owner = next(t for t in assembly.MainModule.Types
                     if str(t.FullName) == 'StardewValley.AnimatedSprite')
        signatures = (
            'System.Void StardewValley.AnimatedSprite::.ctor()',
            'System.Void StardewValley.AnimatedSprite::.ctor(System.String)',
            'System.Void StardewValley.AnimatedSprite::.ctor(Microsoft.Xna.Framework.Content.ContentManager,System.String)',
        )
        methods = []
        width = height = None
        for signature in signatures:
            method = next(m for m in owner.Methods if str(m.FullName) == signature)
            instructions = list(method.Body.Instructions)
            methods.append(dict(signature=signature, instructions=[dict(
                offset=int(i.Offset), opcode=str(i.OpCode),
                operand=str(i.Operand) if i.Operand is not None else None,
            ) for i in instructions]))
            if signature == signatures[0]:
                for index, instruction in enumerate(instructions):
                    if str(instruction.OpCode) != 'stfld':
                        continue
                    target = str(instruction.Operand)
                    if target in (
                        'Netcode.NetInt StardewValley.AnimatedSprite::spriteWidth',
                        'Netcode.NetInt StardewValley.AnimatedSprite::spriteHeight',
                    ):
                        load, constructor = instructions[index - 2:index]
                        if (str(load.OpCode) != 'ldc.i4.s' or str(constructor.OpCode) != 'newobj'
                                or str(constructor.Operand) != 'System.Void Netcode.NetInt::.ctor(System.Int32)'):
                            raise ValueError('Native sprite dimensions initializer changed')
                        if target.endswith('::spriteWidth'):
                            width = int(load.Operand)
                        else:
                            height = int(load.Operand)
        if (width, height) != (16, 24):
            raise ValueError('Current native first slime frame must be 16 by 24')
        return width, height, methods
    finally:
        assembly.Dispose()


def crop_native(textures, *, native_id, asset, rect, source_refs):
    image, path = textures.read(asset)
    x, y, width, height = rect
    if min(x, y) < 0 or min(width, height) <= 0 or x + width > image.width or y + height > image.height:
        raise ValueError('Native catalogue sprite exceeds texture: ' + native_id)
    sprite = image.crop((x, y, x + width, y + height))
    if sprite.getbbox() is None:
        raise ValueError('Empty native catalogue sprite: ' + native_id)
    return dict(nativeId=native_id, sourceAsset=asset, sourceRect=rect,
                sourceTextureSize=list(image.size), capturedFrom=str(path),
                sourceRefs=source_refs, dataUrl=data_url(sprite))


def capture(game):
    icons = {}
    for category, (filename, profile, native) in COPIED.items():
        source = read_json(WORK / 'data_sources' / filename)
        if source.get('gameVersion') != VERSION or source.get('schemaVersion') != 1:
            raise ValueError('Matched existing mobile icon evidence required: ' + filename)
        original = source['profiles'][profile]['items'][native]
        icons[category] = dict(
            nativeId=native, sourceRect=list(original['sourceRect']),
            sourceAsset=original.get('sourceTexture') or original.get('sourceAsset'),
            sourceRefs=copy.deepcopy(original['sourceRefs']), dataUrl=original['dataUrl'],
            reusedFrom=dict(path='data_sources/' + filename, profile=profile, nativeId=native),
        )
    navigation = read_json(WORK / 'data_sources/navigation-icons-v3.json')
    if navigation.get('gameVersion') != VERSION or navigation.get('schemaVersion') != 3:
        raise ValueError('Matched native navigation evidence required')
    for category, key in NAVIGATION.items():
        original = navigation['modules'][key]
        icons[category] = dict(
            nativeId=original['nativeId'], sourceRect=list(original['sourceRect']),
            sourceAsset=original['sourceAsset'], sourceRefs=copy.deepcopy(original['sourceRefs']),
            dataUrl=original['dataUrl'], reusedFrom=dict(path='data_sources/navigation-icons-v3.json', module=key),
        )
    textures = XnbTextures(game)
    objects = read_json(OBJECTS_SOURCE)
    for category, native in (('animal-products', '184'), ('sites', '695')):
        original = objects[native]
        asset, index = texture_name(original.get('Texture')), original['SpriteIndex']
        image, _ = textures.read(asset)  # Initializes the existing CPU-only decoder.
        if type(index) is not int or index < 0:
            raise ValueError('Explicit native object sprite index required')
        rect = [index * 16 % image.width, index * 16 // image.width * 16, 16, 16]
        icons[category] = crop_native(textures, native_id='(O)' + native, asset=asset, rect=rect,
            source_refs=['2026-10-02:vanilla/Data_Objects.json#' + native])
    width, height, methods = native_sprite_defaults(game)
    monsters = read_json(WORK / 'data_sources/combat-2026-10-25/rules/raw/vanilla/Data_Monsters.json')
    if 'Green Slime' not in monsters:
        raise ValueError('Declared native monster identity required')
    semantic = 'data_sources/combat-2026-10-25/rules/semantic/game/'
    if ': base("Green Slime", position)' not in (WORK / (semantic + 'StardewValley.Monsters.GreenSlime.decompiled.cs')).read_text('utf8'):
        raise ValueError('Declared green slime constructor evidence changed')
    if 'new AnimatedSprite("Characters\\\\Monsters\\\\" + name)' not in (WORK / (semantic + 'StardewValley.Monsters.Monster.decompiled.cs')).read_text('utf8'):
        raise ValueError('Declared native monster texture naming changed')
    icons['monsters'] = crop_native(textures, native_id='Green Slime', asset='Characters/Monsters/Green Slime',
        rect=[0, 0, width, height], source_refs=[
            'combat-2026-10-25:rules/raw/vanilla/Data_Monsters.json#Green Slime',
            'combat-2026-10-25:rules/semantic/game/StardewValley.Monsters.GreenSlime.decompiled.cs',
            'combat-2026-10-25:rules/semantic/game/StardewValley.Monsters.Monster.decompiled.cs',
            'mobile-catalogue-icons:nativeSpriteMethods#System.Void StardewValley.AnimatedSprite::.ctor()',
        ])
    if set(icons) != set(CATEGORY_IDS):
        raise ValueError('All and only current seventeen categories must have native sprites')
    return dict(schemaVersion=1, sourceId='mobile-catalogue-icons', gameVersion=VERSION,
                capturedAt=datetime.now(timezone.utc).isoformat(),
                purpose='Independent lightweight native sprites for all seventeen mobile catalogue categories',
                nativeSpriteMethods=methods, icons={key: icons[key] for key in CATEGORY_IDS})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve() != OUTPUT.resolve():
        raise ValueError('Catalogue sprite evidence has one explicit maintained output')
    result = capture(args.game_root.resolve())
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(json.dumps(dict(path=str(OUTPUT), icons=len(result['icons']), gameVersion=result['gameVersion'])))


if __name__ == '__main__':
    main()
