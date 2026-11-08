"""Declared native forage occurrences, not a guessed object-category inventory.

Data/Locations.Forage is a positive spawn source. The captured enabled SVE/RSV
FTM forage lists are additional positive sources; native Object.isForage then
excludes ore, weapons and other scenery. FTM's documented Name selector reads
the native object's Name property; translated/display names never identify it.
Builds read only the existing declared 2026-10-02 package, never an installation.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .cooking_sources import source_ref
from .content_packs import PACKS
from .source_json import read_source_json

SEASONS = ('spring', 'summer', 'fall', 'winter')
FTM_FILES = (
    ('SVE', 'mods/Stardew Valley Expanded/[FTM] Stardew Valley Expanded/content.json'),
    ('RSV', 'mods/Ridgeside Village/[FTM] Ridgeside Village/content.json'),
)
FTM_RULE = 'https://github.com/Esca-MMC/FarmTypeManager#item-settings'
FORAGE_RULE = 'semantic-evidence:game.object#isForage'
FTM_NATIVE = 'mobile-forage-native-2026-11-08:Esca.FarmTypeManager.Utility.SpawnForage'
WORLD_MAP_FILE = 'mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/Locations/WorldMap.json'


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def native_forage(native, obj):
    """Captured Object.isForage, applied only after a positive spawn match."""
    return (obj.get('Category') in {-79, -81, -80, -75, -23}
            or 'forage_item' in (obj.get('ContextTags') or []) or native == '430')


def load_ftm(source_root, profile):
    if profile == 'vanilla':
        return []
    root = Path(source_root) / 'data_sources/2026-10-02'
    manifest = read_source_json(root / 'manifest.json')
    evidence = read_source_json(Path(source_root) / 'data_sources/mobile-forage-native-2026-11-08.json')
    if (evidence.get('id') != 'mobile.forage.ftm' or evidence.get('gameVersion') != '1.6.15.24356'
            or evidence.get('modVersion') != '1.26.1'):
        raise ValueError('Current finite native FTM forage evidence required')
    method = next(row for row in evidence['methods'] if '::CanBePickedUp(' in row['signature'])
    rejected = {row['operand'] for row in method['instructions'] if row['opcode'] == 'ldstr'}
    if method['instructions'][-4:] != [dict(offset=3420, opcode='ldc.i4.0', operand=None),
            dict(offset=3421, opcode='ret', operand=None), dict(offset=3422, opcode='ldc.i4.1', operand=None),
            dict(offset=3423, opcode='ret', operand=None)]:
        raise ValueError('Captured native FTM pickup rejection branch changed')
    result = []
    for pack, relative in FTM_FILES:
        if relative not in manifest['files']:
            raise ValueError('Declared FTM forage source required: ' + relative)
        document = read_source_json(root / relative)
        if document.get('ForageSpawnEnabled') is not True:
            continue
        result.append((pack, '2026-10-02:' + relative, dict(document, rejectedNativeIds=rejected)))
    return result


def _season(value):
    if value is None:
        return list(SEASONS)
    if type(value) is int and value in range(4):
        return [SEASONS[value]]
    if isinstance(value, str) and value.lower() in SEASONS:
        return [value.lower()]
    raise ValueError('Unsupported native forage season: ' + str(value))


def _rule_seasons(rule):
    result = _season(rule.get('Season'))
    for term in str(rule.get('Condition') or '').split(','):
        tokens = term.strip().split()
        if tokens and tokens[0].upper() == 'LOCATION_SEASON' and len(tokens) >= 3 and tokens[1].lower() == 'here':
            explicit = {value.lower() for value in tokens[2:]}
            if explicit <= set(SEASONS):
                result = [value for value in result if value in explicit]
    return result


def _extra_condition(value):
    """A native location-season predicate is already ordinary season scope."""
    for term in str(value).split(','):
        tokens = term.strip().split()
        if not tokens:
            continue
        if (len(tokens) >= 3 and tokens[0].upper() == 'LOCATION_SEASON' and tokens[1].lower() == 'here'
                and {value.lower() for value in tokens[2:]} <= set(SEASONS)):
            continue
        return True
    return False


def _ftm_special(area):
    extra = area.get('ExtraConditions') or {}
    return (any(value for key, value in extra.items() if key not in {'Seasons', 'LimitedNumberOfSpawns'})
            or extra.get('LimitedNumberOfSpawns') is not None or bool(area.get('IncludeCoordinates'))
            or bool(area.get('DaysUntilSpawnsExpire')))


def _location_label(native, data, localizer, labels):
    value = data.get('DisplayName')
    if value:
        return localizer.resolve(value)
    return labels[native]['label'] if native in labels else '地点名称尚未收录'


def world_map_labels(document, *, mod_id, localizer, reference):
    """Native map-area IDs/location names point to their declared ScrollText."""
    result = {}
    for index, patch in enumerate(document.get('Changes') or []):
        if (patch.get('Action') != 'EditData' or patch.get('Target') != 'Data/WorldMap'
                or patch.get('When') or (patch.get('TargetField') or [])[-1:] != ['MapAreas']):
            continue
        for entry_id, entry in (patch.get('Entries') or {}).items():
            if not isinstance(entry, dict) or not entry.get('ScrollText'):
                continue
            identities = {entry.get('Id'), *(position.get('LocationName') for position in entry.get('WorldPositions') or [])}
            token = entry['ScrollText']
            label = localizer.resolve(token, mod_id=mod_id)
            refs = [reference + '#Changes/' + str(index) + '/Entries/' + entry_id + '/ScrollText',
                    *localizer.references(token, mod_id=mod_id)]
            for native in identities - {None, ''}:
                if native in result and result[native]['label'] != label:
                    raise ValueError('Ambiguous native map display label: ' + native)
                result[native] = dict(label=label, sourceRefs=list(dict.fromkeys([*result.get(native, {}).get('sourceRefs', []), *refs])))
    return result


def load_location_labels(source_root, sources):
    if sources['profile'] == 'vanilla':
        return {}
    root = Path(source_root) / 'data_sources/2026-10-02'
    manifest = read_source_json(root / 'manifest.json')
    if WORLD_MAP_FILE not in manifest['files']:
        raise ValueError('Declared native SVE WorldMap display source required')
    return world_map_labels(read_source_json(root / WORLD_MAP_FILE), mod_id='FlashShifter.StardewValleyExpandedCP',
        localizer=sources['localizer'], reference='2026-10-02:' + WORLD_MAP_FILE)


def _condition_label(condition):
    labels = dict(zip(SEASONS, ('春季', '夏季', '秋季', '冬季')))
    result = []
    for term in str(condition).split(','):
        tokens = term.strip().split()
        if not tokens:
            continue
        if (len(tokens) >= 3 and tokens[0].upper() == 'LOCATION_SEASON' and tokens[1].lower() == 'here'
                and {value.lower() for value in tokens[2:]} <= set(SEASONS)):
            result.append('出现季节：' + '、'.join(labels[value.lower()] for value in tokens[2:]))
        else:
            result.append('还需满足额外的原生生成条件，当前说明尚未收录。')
    return '；'.join(result)


def _ftm_selector(native, obj, selector):
    """The documented FTM object-only native ID/Name selector, never aliases."""
    if isinstance(selector, dict):
        if str(selector.get('Category', '')).lower() != 'object' or selector.get('CanBePickedUp') is False:
            return False
        selector = selector.get('Name')
    if type(selector) is int:
        return native == str(selector)
    return isinstance(selector, str) and (
        selector.removeprefix('(O)') == native or selector.casefold() == (obj.get('Name') or '').casefold())


def _conditions(area):
    result = []
    extra = area.get('ExtraConditions') or {}
    labels = {'Years': '年份', 'Days': '每季日期', 'WeatherYesterday': '前日天气',
              'WeatherToday': '当日天气', 'WeatherTomorrow': '次日天气'}
    for key, label in labels.items():
        if extra.get(key):
            result.append(label + '：' + '、'.join(map(str, extra[key])))
    if extra.get('Seasons'):
        result.append('生成季节限制：' + '、'.join(str(value) for value in extra['Seasons']))
    for key, label in (('GameStateQueries', '生成条件'), ('EPUPreconditions', '额外生成条件')):
        result.extend(label + '：' + str(value) for value in extra.get(key) or [])
    if extra.get('CPConditions'):
        result.append('生成前提：' + json.dumps(extra['CPConditions'], ensure_ascii=False, separators=(',', ':')))
    if extra.get('LimitedNumberOfSpawns') is not None:
        result.append('本规则总生成次数上限：' + str(extra['LimitedNumberOfSpawns']) + '。')
    if area.get('IncludeCoordinates'):
        result.append('限地图内指定区域生成。')
    if area.get('DaysUntilSpawnsExpire'):
        result.append('未拾取的生成物保留' + str(area['DaysUntilSpawnsExpire']) + '天。')
    return result


def occurrences(*, sources, owners, ftm, location_labels):
    """Return native-ID keyed positive occurrence rules with dependency scopes."""
    objects, locations = sources['assets']['Data/Objects'], sources['assets']['Data/Locations']
    vanilla_locations = sources['vanilla']['Data/Locations']
    pack_ids = {native.lower(): code for code, _, native in PACKS}
    location_packs = {}
    occurrence_packs = {}
    for source in sources['mods'] if sources['profile'] == 'modded' else []:
        pack = pack_ids.get(source['modId'].lower())
        if pack is None:
            continue
        for change in source['data'].get('Changes', []) if isinstance(source['data'], dict) else []:
            if change.get('Action') != 'EditData' or change.get('Target') != 'Data/Locations':
                continue
            expand = lambda value: str(value).replace('{{ModId}}', source['modId']).replace('{{modid}}', source['modId'])
            entries = change.get('Entries') or {}
            target = change.get('TargetField') or []
            if not target:
                for location, record in entries.items():
                    location = expand(location)
                    if location not in vanilla_locations:
                        location_packs.setdefault(location, set()).add(pack)
                    if isinstance(record, dict):
                        for rule in record.get('Forage') or []:
                            occurrence_packs.setdefault((location, expand(rule.get('Id'))), set()).add(pack)
            elif len(target) >= 2 and str(target[1]) == 'Forage':
                for key in entries:
                    occurrence_packs.setdefault((expand(target[0]), expand(key)), set()).add(pack)
    result = {}
    skipped = 0
    for location, data in locations.items():
        if location == 'Default':
            continue
        if data.get('MaxDailyForageSpawn', 0) <= 0 or data.get('MaxSpawnedForageAtOnce', 0) <= 0:
            continue
        if location not in vanilla_locations and not location_packs.get(location):
            skipped += len(data.get('Forage') or [])
            continue
        for rule in [*(locations.get('Default', {}).get('Forage') or []), *(data.get('Forage') or [])]:
            choices = rule.get('RandomItemId') or [rule.get('ItemId')]
            for value in choices:
                native = str(value).removeprefix('(O)')
                if native not in objects or not native_forage(native, objects[native]):
                    skipped += 1
                    continue
                deps = {'V', owners[native], *location_packs.get(location, set()),
                        *occurrence_packs.get((location, str(rule.get('Id'))), set())}
                conditions = [str(rule[key]) for key in ('Condition', 'PerItemCondition') if rule.get(key)]
                seasons = _rule_seasons(rule)
                if not seasons:
                    continue
                rule_id = rule.get('Id') or identity('spawn-selector', rule.get('ItemId'), rule.get('RandomItemId'), rule.get('Season'), rule.get('Condition'), rule.get('PerItemCondition'))
                label = location_labels.get(location)
                result.setdefault(native, []).append(dict(id=identity('location-forage', location, str(rule_id), native),
                    locationId=location, location=_location_label(location, data, sources['localizer'], location_labels),
                    seasons=seasons, special=any(_extra_condition(value) for value in conditions), conditions=[_condition_label(value) for value in conditions],
                    quality='forage', contentPacks=sorted(deps),
                    sourceRefs=[source_ref(sources, 'Data/Locations', location + '/Forage/' + str(rule_id)), FORAGE_RULE,
                        *([] if data.get('DisplayName') or not label else label['sourceRefs'])]))
    for pack, ref, document in ftm:
        for area in document.get('Forage_Spawn_Settings', {}).get('Areas') or []:
            for season in SEASONS:
                selectors = area.get(season.title() + 'ItemIndex') or []
                restricted = [str(value).lower() for value in (area.get('ExtraConditions') or {}).get('Seasons') or []]
                if restricted and season not in restricted:
                    continue
                # FTM Name is a rule input, not entity identity. Refuse an
                # ambiguous selector instead of attaching it to every match.
                matched = []
                for value in selectors:
                    candidates = [native for native, obj in objects.items() if _ftm_selector(native, obj, value)]
                    if len(candidates) == 1:
                        matched.append(candidates[0])
                    elif candidates:
                        skipped += 1
                for native, obj in objects.items():
                    if not native_forage(native, obj) or native not in matched or native in document['rejectedNativeIds']:
                        continue
                    location = str(area['MapName'])
                    data = locations.get(location, {})
                    label = location_labels.get(location)
                    current = dict(id=identity('ftm-forage', ref, str(area['UniqueAreaID']), native),
                        locationId=location, location=_location_label(location, data, sources['localizer'], location_labels),
                        seasons=[season], special=_ftm_special(area), conditions=_conditions(area), quality='forage',
                        contentPacks=sorted({'V', pack, owners[native]}), sourceRefs=[ref + '#Forage_Spawn_Settings/Areas/' + str(area['UniqueAreaID']), FTM_RULE, FORAGE_RULE, FTM_NATIVE,
                            *([] if data.get('DisplayName') or not label else label['sourceRefs'])])
                    existing = next((row for row in result.get(native, []) if row['id'] == current['id']), None)
                    if existing:
                        existing['seasons'].append(season)
                    else:
                        result.setdefault(native, []).append(current)
    return result, skipped
