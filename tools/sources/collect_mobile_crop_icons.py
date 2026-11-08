"""Capture native annual-crop and seed icons for the explicit mobile dataset.

This maintenance command reads matched captured/installed content packs and
native textures. Normal builds consume the resulting evidence, never a game.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import re
from pathlib import Path
import sys

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK / 'pipeline/src'), str(WORK / '.build/dependencies/pylibs')]
from stardew_guide.data.guide_context import read_json
from stardew_guide.data.source_json import read_source_json
from collect_cooking_icons import XnbTextures, collect_profile, exported_texture, specifications


def crop_objects(crops, extensions):
    """Include all native harvest alternatives, not just the primary fruit."""
    ids = set(crops)
    for seed, crop in crops.items():
        ids.add(str(crop['HarvestItemId']).removeprefix('(O)'))
        for override in (extensions.get(seed) or {}).get('YieldOverrides', {}).values():
            for drop in override.get('Drops') or []:
                item = str(drop.get('ItemId', '')).removeprefix('(O)')
                if item:
                    ids.add(item)
    return ids


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    from PIL import Image
    source = WORK / 'data_sources/2026-10-02'
    game = args.game_root.resolve()
    current_objects = read_json(source / 'runtime/Data_Objects.json')
    current_crops = read_json(source / 'runtime/Data_Crops.json')
    current_extensions = read_json(source / 'runtime/spacechase0.SpaceCore_CropExtensionData.json')
    wanted = {(current_objects[item].get('Texture') or 'Maps/springobjects').replace('\\', '/')
              for item in crop_objects(current_crops, current_extensions)}
    # Declared Load patches are used only when the final CP export is absent.
    loads = {}
    for manifest_path in (source / 'mods').rglob('manifest.json'):
        manifest = read_json(manifest_path)
        captured = manifest_path.parent
        installed = game / 'Mods' / captured.relative_to(source / 'mods')
        if not (installed / 'manifest.json').is_file():
            continue
        if read_json(installed / 'manifest.json')['Version'] != manifest['Version']:
            raise ValueError('Installed content pack version differs: ' + str(installed))
        for path in captured.rglob('*.json'):
            content = path.read_bytes()
            text = content.decode('utf-16' if content.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')
            if not re.search(r'["\']Action["\']\s*:\s*["\']Load["\']', text):
                continue
            targets = re.findall(r'"Target"\s*:\s*"([^"\n]+)"', text)
            expanded = {value.strip().replace('\\\\', '/').replace('{{ModId}}', manifest['UniqueID'])
                        for values in targets for value in values.split(',')}
            if not wanted.intersection(expanded):
                continue
            document = read_source_json(path)
            for patch in document.get('Changes', []) if isinstance(document, dict) else []:
                if patch.get('Action') != 'Load' or patch.get('When'):
                    continue
                for target in str(patch['Target']).split(','):
                    target = target.strip().replace('\\', '/').replace('{{ModId}}', manifest['UniqueID'])
                    relative = str(patch['FromFile']).replace('\\', '/').replace('{{ModId}}', manifest['UniqueID'])
                    relative = relative.replace('{{TargetWithoutPath}}', target.rsplit('/', 1)[-1])
                    if '{{' not in target + relative:
                        loads.setdefault(target, []).append((installed / relative, installed))
    native = XnbTextures(game)
    profiles = {}
    for profile, folder in (('vanilla', 'vanilla'), ('modded', 'runtime')):
        objects = read_json(source / folder / 'Data_Objects.json')
        crops = {key: row for key, row in read_json(source / folder / 'Data_Crops.json').items()
                 if key not in {'495', '496', '497', '498'}}
        extensions = {} if profile == 'vanilla' else read_json(source / folder / 'spacechase0.SpaceCore_CropExtensionData.json')
        ids = crop_objects(crops, extensions)
        if not ids <= objects.keys():
            raise ValueError('Crop icon lacks native object: ' + str(ids - objects.keys()))
        specs = specifications({'items': [{'id': '(O)' + key} for key in sorted(ids)]}, objects)
        def load_runtime(asset):
            try:
                path = exported_texture(game / 'patch export', asset)
            except FileNotFoundError:
                candidates = {(path.resolve(), root.resolve()) for path, root in loads.get(asset, []) if path.is_file()}
                if len(candidates) != 1:
                    raise ValueError('Missing/ambiguous declared crop texture: ' + asset)
                path, root = next(iter(candidates))
                if not path.is_relative_to(root):
                    raise ValueError('Texture outside declared content pack')
            with Image.open(path) as image:
                return image.convert('RGBA'), path
        profiles[profile] = collect_profile(profile, specs, native.read if profile == 'vanilla' else load_runtime)
        for item_id, icon in profiles[profile]['items'].items():
            icon['sourceRefs'].append('2026-10-02:' + folder + '/Data_Objects.json#' + item_id[3:])
        print(profile, len(profiles[profile]['items']), 'captured crop/seed sprites', flush=True)
    from System.Diagnostics import FileVersionInfo
    version = str(FileVersionInfo.GetVersionInfo(str(game / 'Stardew Valley.dll')).FileVersion)
    if version != '1.6.15.24356':
        raise ValueError('Installed game must match captured native sources')
    output = args.output.resolve()
    if not output.is_relative_to((WORK / 'data_sources').resolve()):
        raise ValueError('Evidence output belongs below data_sources')
    with output.open('x', encoding='utf8') as handle:
        json.dump(dict(schemaVersion=1, sourceId='mobile-crop-icons', gameVersion=version,
                       capturedAt=datetime.now(timezone.utc).isoformat(), profiles=profiles),
                  handle, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
