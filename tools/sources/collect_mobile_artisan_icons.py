"""Finite capture of all native category -26 artisan object sprites.

Only current ID-selected objects, matched native XNB assets and declared final
content-pack textures are read. No prices or game rules are collected here.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK / 'pipeline/src'), str(WORK / '.build/dependencies/pylibs')]
from stardew_guide.data.cooking_sources import load, source_ref
from collect_cooking_icons import XnbTextures, collect_profile, exported_texture, specifications
from collect_mobile_equipment_icons import declared_textures


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    from PIL import Image
    game = args.game_root.resolve()
    sources = {profile:load(WORK, profile) for profile in ('vanilla','modded')}
    specs = {}
    for profile, source in sources.items():
        objects = source['assets']['Data/Objects']
        specs[profile] = specifications(dict(items=[dict(id='(O)' + native) for native,row in objects.items() if row.get('Category') == -26]), objects)
    loads, edits = declared_textures(game, {row['sourceTexture'] for row in specs['modded'].values()})
    native = XnbTextures(game)
    def runtime(asset):
        try:
            path = exported_texture(game / 'patch export', asset)
        except FileNotFoundError:
            candidates = {path for path in loads.get(asset,set()) if path.is_file()}
            if len(candidates) != 1 or asset in edits:
                raise ValueError('Missing/ambiguous final artisan texture: ' + asset)
            path = next(iter(candidates))
        with Image.open(path) as image:
            return image.convert('RGBA'), path
    profiles = {}
    for profile in ('vanilla','modded'):
        profiles[profile] = collect_profile(profile, specs[profile], native.read if profile == 'vanilla' else runtime)
        for item_id, entry in profiles[profile]['items'].items():
            entry['sourceRefs'].append(source_ref(sources[profile], 'Data/Objects', item_id[3:]))
        print(profile, len(profiles[profile]['items']), 'native artisan icons', flush=True)
    from System.Diagnostics import FileVersionInfo
    version = str(FileVersionInfo.GetVersionInfo(str(game / 'Stardew Valley.dll')).FileVersion)
    if version != '1.6.15.24356':
        raise ValueError('Installed game must match maintained native sources')
    output = args.output.resolve()
    if not output.is_relative_to((WORK / 'data_sources').resolve()):
        raise ValueError('Native icon evidence belongs below data_sources')
    with output.open('x', encoding='utf8') as handle:
        json.dump(dict(schemaVersion=1, sourceId='mobile-artisan-icons', gameVersion=version,
            capturedAt=datetime.now(timezone.utc).isoformat(), profiles=profiles), handle, ensure_ascii=False, separators=(',',':'))


if __name__ == '__main__':
    main()
