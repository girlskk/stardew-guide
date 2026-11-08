"""Capture only eight native trinket English display-name keys, without a game.

The maintained native Data/Trinkets IDs select exact LocalizedText tokens. This
finite source supplements English names; no snapshot or game data is upgraded.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys

WORK = Path(__file__).resolve().parents[2]


def capture(game_root, output):
    sys.path.insert(0, str(WORK / '.build/dependencies/pylibs'))
    from pythonnet import load
    load('coreclr')
    import clr
    sys.path.append(str(game_root))
    clr.AddReference(str(game_root / 'MonoGame.Framework.dll'))
    clr.AddReference('System.Text.Json')
    from Microsoft.Xna.Framework import GameServiceContainer
    from Microsoft.Xna.Framework.Content import ContentManager
    from System import Object
    from System.Diagnostics import FileVersionInfo
    from System.Text.Json import JsonSerializer, JsonSerializerOptions
    version = str(FileVersionInfo.GetVersionInfo(str(game_root / 'Stardew Valley.dll')).FileVersion)
    if version != '1.6.15.24356':
        raise ValueError('Native localization must match the maintained game version')
    definitions = json.loads((WORK / 'data_sources/combat-2026-10-25/equipment/raw/vanilla/Data_Trinkets.json').read_text('utf8'))
    content = ContentManager(GameServiceContainer(), str(game_root / 'Content'))
    try:
        names = content.Load[Object]('Strings/1_6_Strings')
        options = JsonSerializerOptions()
        values = json.loads(str(JsonSerializer.Serialize(names, names.GetType(), options)))
    finally:
        content.Dispose()
    items = {}
    for native, row in definitions.items():
        match = re.fullmatch(r'\[LocalizedText Strings\\1_6_Strings:([^\]]+_Name)\]', row['DisplayName'])
        if not match or not isinstance(values.get(match[1]), str) or not values[match[1]].strip():
            raise ValueError('Missing native English trinket display name: ' + native)
        key = match[1]
        items['(TR)' + native] = dict(text=values[key], asset='Strings/1_6_Strings', key=key,
            sourceRefs=['mobile.trinket.localization#' + key])
    if len(items) != 8:
        raise ValueError('Expected the eight native trinket localization tokens')
    result = dict(schemaVersion=1, id='mobile.trinket.localization', gameVersion=version, locale='en',
        capturedAt=datetime.now(timezone.utc).isoformat(),
        capturedFrom=str(game_root / 'Content/Strings/1_6_Strings.xnb'),
        captureMethod='Native ContentManager asset load; only the eight declared native display-name tokens retained',
        consumers=['pipeline/src/stardew_guide/data/mobile_equipment.py'], items=items)
    if not output.is_relative_to((WORK / 'data_sources').resolve()):
        raise ValueError('Finite localization evidence belongs below data_sources')
    with output.open('x', encoding='utf8') as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    print(json.dumps(dict(path=str(output), items=len(items))))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-root', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    capture(args.game_root.resolve(), args.output.resolve())
