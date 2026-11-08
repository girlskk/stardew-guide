"""Capture missing native forage sprites; ordinary builds use only this evidence."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import re
from pathlib import Path
import sys

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK / 'pipeline/src'), str(WORK / '.build/dependencies/pylibs')]
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_forage_sources import occurrences, load_ftm, load_location_labels
from stardew_guide.data.object_ownership_sources import load_object_owners
from stardew_guide.data.source_json import read_source_json
from collect_cooking_icons import XnbTextures, collect_profile, exported_texture, specifications


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    game = args.game_root.resolve()
    native = XnbTextures(game)
    old = read_source_json(WORK / 'data_sources/mobile-crop-icons-2026-11-08.json')
    cooking = read_source_json(WORK / 'data_sources/cooking-2026-10-18/icons/item-icons.json')
    from PIL import Image
    profiles = {}
    source = WORK / 'data_sources/2026-10-02'
    wanted = {(row.get('Texture') or 'Maps/springobjects').replace('\\', '/')
              for row in read_source_json(source / 'runtime/Data_Objects.json').values()}
    loads = {}
    for manifest_path in (source / 'mods').rglob('manifest.json'):
        manifest = read_source_json(manifest_path)
        folder = manifest_path.parent
        installed = game / 'Mods' / folder.relative_to(source / 'mods')
        if not (installed / 'manifest.json').is_file():
            continue
        if read_source_json(installed / 'manifest.json')['Version'] != manifest['Version']:
            raise ValueError('Installed content pack differs from captured version')
        for path in folder.rglob('*.json'):
            raw = path.read_bytes()
            text = raw.decode('utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')
            if not re.search(r'["\']Action["\']\s*:\s*["\']Load["\']', text):
                continue
            expanded = {value.strip().replace('\\\\', '/').replace('{{ModId}}', manifest['UniqueID'])
                        for values in re.findall(r'"Target"\s*:\s*"([^"\n]+)"', text) for value in values.split(',')}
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
    for profile in ('vanilla', 'modded'):
        sources = load(WORK, profile)
        objects = sources['assets']['Data/Objects']
        owners = load_object_owners(WORK, objects, sources['vanilla']['Data/Objects'])
        facts, _ = occurrences(sources=sources, owners=owners, ftm=load_ftm(WORK, profile), location_labels=load_location_labels(WORK, sources))
        available = {**cooking['profiles'][profile]['items'], **old['profiles'][profile]['items']}
        reused = {('(O)' + key): available['(O)' + key] for key in facts if '(O)' + key in available}
        missing = [key for key in facts if '(O)' + key not in reused]
        specs = specifications({'items': [{'id': '(O)' + key} for key in missing]}, objects)
        def load_runtime(asset):
            try:
                path = exported_texture(game / 'patch export', asset)
            except FileNotFoundError:
                candidates = {(path.resolve(), root.resolve()) for path, root in loads.get(asset, []) if path.is_file()}
                if len(candidates) != 1:
                    raise ValueError('Missing/ambiguous declared forage texture: ' + asset)
                path, root = next(iter(candidates))
                if not path.is_relative_to(root):
                    raise ValueError('Texture outside declared content pack')
            with Image.open(path) as image:
                return image.convert('RGBA'), path
        captured = collect_profile(profile, specs, native.read if profile == 'vanilla' else load_runtime)
        profiles[profile] = dict(items={**reused, **captured['items']}, textureAssets=sorted({
            (objects[key].get('Texture') or 'Maps/springobjects').replace('\\', '/') for key in facts}))
        for key, entry in profiles[profile]['items'].items():
            if not entry.get('sourceRefs'):
                raise ValueError('Native icon evidence lacks source references: ' + key)
        print(profile, len(reused), 'reused native sprites;', len(missing), 'captured native sprites', flush=True)
    from System.Diagnostics import FileVersionInfo
    version = str(FileVersionInfo.GetVersionInfo(str(game / 'Stardew Valley.dll')).FileVersion)
    if version != '1.6.15.24356':
        raise ValueError('Native game version must match current capture')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(dict(schemaVersion=1, sourceId='mobile-forage-icons', gameVersion=version,
        capturedAt=datetime.now(timezone.utc).isoformat(), profiles=profiles), ensure_ascii=False, separators=(',', ':')), encoding='utf8')


if __name__ == '__main__':
    main()
