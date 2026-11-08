"""Project annual-crop facts for mobile; no file, game, HTML or browser reads.

Input: same-batch extracted native crop/object records, declared localized
objects/recipe evidence, owner IDs, cultivation notes and captured icon paths.
Output: schema4 profile. Native object IDs identify harvests and seeds; one
harvest can retain several seed/rule variants. Prices/recovery/growth use their
existing domain owners, not another mobile formula. Days are game days, prices
gold per item, restoration per consumed item, yield an expected count at the
explicit reference farming level 10. XP is the native successful manual farming
award; unverified wild/forage/Mod override paths stay null.
Only positive, recorded uses are listed; partial coverage never proves absence.
"""
from __future__ import annotations

import json

from stardew_guide.data.cooking_localization import object_display_text
from stardew_guide.data.cooking_sources import source_ref
from stardew_guide.data.content_packs import PACKS
from stardew_guide.data import planting_fertilizers
from stardew_guide.domain.cooking.rules import evaluate_item
from stardew_guide.domain.crops.fertilizer import growth_matrix
from stardew_guide.domain.crops.harvest import evaluate as harvest, farming_experience
from stardew_guide.domain.crops.object_queries import purchase_matches
from stardew_guide.domain.crops.prices import sale_price

QUALITIES = (0, 1, 2, 4)
CATEGORY_LABELS = {-75: '蔬菜', -79: '水果', -80: '花卉', -81: '采集品',
                   -74: '种子', -17: '种子', -16: '资源', 0: '其他'}
HARVEST_EVIDENCE = 'mobile-crop-harvest-2026-11-08:StardewValley.Crop::harvest'


def experience(seed, crop, extension, objects, *, early):
    """Recorded ordinary manual harvest; special/overridden cases stay unknown."""
    item = _raw(crop['HarvestItemId'])
    if (early or seed in ('495', '496', '497', '498')
            or objects[item]['Category'] == -81
            or (extension and extension.get('YieldOverrides'))
            or crop.get('CustomFields')):
        return None
    # The native method transforms Sunflower into Sunflower Seeds before the
    # XP calculation; never substitute the flower's sale price for that input.
    xp_item = '431' if item == '421' else item
    if xp_item not in objects:
        return None
    return farming_experience(objects[xp_item]['Price'],
        harvest_method=crop.get('HarvestMethod', 0))


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def _raw(value):
    return str(value).removeprefix('(O)')


def recipe_uses(sources, harvest_ids, objects, owners):
    """Native recipe ingredient selectors are explicit IDs or native categories.

    Cooking overrides with unsupported selectors remain outside this partial
    inventory; this does not assert there are no other uses.
    """
    result = {native: [] for native in harvest_ids}
    localizer, assets = sources['localizer'], sources['assets']
    pack_ids = {native.lower(): code for code, _, native in PACKS}
    recipe_packs = {}
    for mod in sources['mods'] if sources['profile'] != 'vanilla' else []:
        owner = pack_ids.get(mod['modId'].lower())
        if owner is None:
            continue
        for patch in mod['data'].get('Changes', []) if isinstance(mod['data'], dict) else []:
            target = str(patch.get('Target', '')).replace('\\', '/')
            if target not in {'Data/CookingRecipes', 'Data/CraftingRecipes', 'spacechase0.SpaceCore/CookingRecipeOverrides'}:
                continue
            target = 'Data/CookingRecipes' if target == 'spacechase0.SpaceCore/CookingRecipeOverrides' else target
            for native in patch.get('Entries') or {}:
                native = str(native).replace('{{ModId}}', mod['modId']).replace('{{modid}}', mod['modId'])
                recipe_packs.setdefault((target, native), set()).add(owner)
    for asset, kind in (('Data/CookingRecipes', 'cooking'), ('Data/CraftingRecipes', 'crafting')):
        for native, value in assets.get(asset, {}).items():
            fields = value.split('/')
            ingredients = fields[0].split()
            if len(fields) < 3:
                raise ValueError('Malformed native recipe: ' + native)
            override = sources['assets'].get('spacechase0.SpaceCore/CookingRecipeOverrides', {}).get(native) if kind == 'cooking' else None
            if not override and len(ingredients) % 2:
                # Current native Luk Chup data has a missing ingredient count;
                # the existing cooking producer also marks it uncraftable.
                continue
            output = _raw(override['ProductQualifiedId'] if override else fields[2].split()[0])
            big = kind == 'crafting' and len(fields) > 3 and fields[3].lower() == 'true'
            definition = assets.get('Data/BigCraftables', {}).get(output) if big else objects.get(output)
            label = localizer.resolve((definition or {}).get('DisplayName') or (definition or {}).get('Name') or native)
            deps = recipe_packs.get((asset, native), set())
            for item in harvest_ids:
                if override:
                    matched = False
                    for slot in override['Ingredients']:
                        if slot['Type'] == 'Item':
                            matched |= _raw(slot['Value']) == item
                        elif slot['Type'] == 'Category':
                            matched |= str(objects[item]['Category']) == str(slot['Value'])
                        elif slot['Type'] == 'ContextTag':
                            terms = [term.strip().lower() for term in slot['Value'].split(',')]
                            checks = [purchase_matches(('!' if term.startswith('!') else '') +
                                'ITEM_CONTEXT_TAG Target ' + term.lstrip('!'), item, objects[item]) for term in terms]
                            matched |= all(checks) if slot.get('ContextTagsRequireAll') else any(checks)
                else:
                    matched = any(_raw(selector) == item or selector == str(objects[item]['Category'])
                                  for selector in ingredients[::2])
                if not matched:
                    continue
                output_owner = owners.get(output, 'V') if not big else 'V'
                result[item].append(dict(id=identity('crop-use', kind, native, item), kind=kind,
                    label=label, contentPacks=sorted({'V', owners[item], output_owner, *deps}),
                    sourceRefs=[source_ref(sources, 'spacechase0.SpaceCore/CookingRecipeOverrides' if override else asset, native)]))
    return result


def project(*, profile, provenance, packs, extracted, sources, owners, icons, cultivation, acquisition, quests=()):
    """Adapt explicit current annual crops; woody records never enter this list."""
    objects, crops, extras = extracted['objects'], extracted['crops'], extracted['extras']
    categories = {native: row['Category'] for native, row in objects.items()}
    localizer = sources['localizer']
    prefix = '2026-10-02:' + ('vanilla/' if profile == 'vanilla' else 'runtime/')
    facts = {}
    for seed, raw in crops.items():
        variants = [('normal', False)]
        if seed == 'Cornucopia_MungBeans':
            variants.append(('early-harvest', True))
        for rule, early in variants:
            record = harvest(seed, raw, extras.get(seed), object_categories=categories,
                             farming_level=10, early=early)
            for item, count in record['yields'].items():
                facts.setdefault(item, []).append((seed, raw, rule, early, record, count))
    uses = recipe_uses(sources, facts.keys(), objects, owners)
    for quest_id, original, localized, refs, scope in quests:
        if len(original) < 5 or len(localized) < 4 or original[0] != 'ItemDelivery':
            continue
        target = original[4].split()
        if len(target) < 2 or _raw(target[1]) not in uses:
            continue
        item = _raw(target[1])
        if scope['excludes']:
            # The finite current crop quest list has no exclusion variants;
            # do not silently flatten an unsupported content-scope condition.
            raise ValueError('Crop quest requires an explicit exclusion contract: ' + quest_id)
        uses[item].append(dict(id=identity('crop-use', 'quest', quest_id, item), kind='quest',
            label=localized[1] + '：' + localized[3], contentPacks=sorted({owners[item], *scope['requires']}),
            sourceRefs=refs))
    result = []
    for item, variants in sorted(facts.items()):
        obj = objects[item]
        name = object_display_text('(O)' + item, localizer.resolve(obj.get('DisplayName') or obj['Name']))
        description = object_display_text('(O)' + item, localizer.resolve(obj.get('Description') or ''), description=True)
        restoration = None
        if obj.get('Edibility', -300) > -300:
            values = [evaluate_item('(O)' + item, obj, quality,
                buff_definitions=sources['assets']['Data/Buffs'],
                extension=sources['assets'].get('spacechase0.SpaceCore/ObjectExtensionData', {}).get(item))
                for quality in QUALITIES]
            restoration = {field: [value[field] for value in values] for field in ('energy', 'health')}
        plantings = []
        for seed, raw, rule, early, record, count in variants:
            seed_obj = objects[seed]
            current = cultivation[(seed, rule)]
            phases = raw['DaysInPhase']
            notes = list(dict.fromkeys([*current['notes'],
                *(['提前收获豆芽；与成熟后收绿豆为二选一。'] if early else [])]))
            plantings.append(dict(id=identity('crop-harvest', seed, rule, item), ruleId=rule,
                seed=dict(id=seed, name=object_display_text('(O)' + seed, localizer.resolve(seed_obj.get('DisplayName') or seed_obj['Name'])),
                          en=seed_obj['Name'], contentPack=owners[seed], icon=icons[seed],
                          acquisition=acquisition[seed],
                          description=object_display_text('(O)' + seed,
                              localizer.resolve(seed_obj.get('Description') or ''), description=True),
                          sourceRefs=[prefix + 'Data_Objects.json#' + seed]),
                seasons=raw['Seasons'], special=bool(raw.get('PlantableLocationRules')),
                growthDays=record['growth'],
                growth=growth_matrix(phases, is_paddy=raw.get('IsPaddyCrop') is True, early=early),
                regrowDays=record['regrow'] if record['regrow'] > 0 else None,
                harvestExperience=experience(seed, raw, extras.get(seed), objects, early=early),
                sickle=raw.get('HarvestMethod') in ('Scythe', 1),
                trellis=raw.get('IsRaised') is True, cultivationNotes=notes,
                sourceRefs=list(dict.fromkeys([prefix + 'Data_Crops.json#' + seed,
                    *current['sources'], HARVEST_EVIDENCE, planting_fertilizers.GROWTH_SOURCE,
                    *([prefix + 'spacechase0.SpaceCore_CropExtensionData.json#' + seed] if seed in extras else [])]))))
        result.append(dict(id=item, name=name, en=obj['Name'], contentPack=owners[item], icon=icons[item],
            categoryId=obj['Category'], categoryLabel=CATEGORY_LABELS[obj['Category']], base=obj['Price'],
            prices=[[sale_price(item, obj['Category'], obj['Price'], mode, quality) for quality in QUALITIES]
                    for mode in ('none', 'nonartisan')], restoration=restoration,
            description=description, notes=[], plantings=plantings, uses=uses[item], usesCoverage='partial',
            sourceRefs=[prefix + 'Data_Objects.json#' + item]))
    return dict(profile=profile, provenance={key: provenance[key] for key in ('sourceId', 'gameVersion')},
                contentPacks=packs, crops=result,
                fertilizers=planting_fertilizers.catalogue(objects, localizer,
                    object_source_prefix=prefix + 'Data_Objects.json#'))
