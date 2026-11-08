"""Mobile production devices projected from the current public equipment facts.

IDs retain their native qualifier; Mill retains its Data/Buildings identity.
Amounts are items, quotes are gold or the declared currency, waits are minutes
or game days. Unknown machine-query results remain explicit nulls.
"""
from __future__ import annotations

import json
import re

from .processing_equipment import build, catalogue_domains
from .processing_rule_owners import machine_owners
from .mobile_artisan import processing_providers


def project(*, sources, extracted, profile, provenance, packs, source_root, icons, artisan):
    from .guide_context import asset
    machines = asset('Data/Machines')
    craftables = asset('Data/BigCraftables')
    domains = catalogue_domains(profile=profile, machines=machines,
        big_craftables=craftables, route_domains={'Mill': ['crops']})
    # Acquisition consumes only these explicit object and device identities.
    normalized = dict(profile=profile, objects={
        key: dict(name=value.get('DisplayName') or value['Name'])
        for key, value in extracted['objects'].items()}, machines={})
    facts = build(normalized, device_domains=domains)
    owners = machine_owners(sources)
    providers, _ = processing_providers(source_root, profile, sources)
    native_rules = {(mid.removeprefix('(BC)'), rule['Id'])
        for mid, value in sources['vanilla']['Data/Machines'].items()
        for rule in value.get('OutputRules') or []}
    strings = {'Objects': asset('Strings/Objects.zh-CN'),
        'BigCraftables': asset('Strings/BigCraftables.zh-CN')}
    objects = asset('Data/Objects')

    def label(value):
        value = str(value or '')
        return re.sub(r'\[LocalizedText Strings[/\\](Objects|BigCraftables):([^\]]+)\]',
            lambda match: strings[match[1]][match[2]], value)

    def item_label(qid):
        match = re.fullmatch(r'\((O|BC)\)(.+)', str(qid))
        pool = objects if match and match[1] == 'O' else craftables
        row = pool.get(match[2]) if match else None
        return label(row.get('DisplayName') or row['Name']) if row else None

    def requires(values):
        return sorted(set(values) - {'V'})

    def material(row):
        return {key: row[key] for key in ('itemId', 'label', 'count', 'contentPack')}

    result = []
    for row in facts['devices']:
        native = row['id']
        qid = native if row['kind'] == 'building' else '(BC)' + native
        owner = 'V' if row['kind'] == 'building' else owners[native]
        if owner == 'OTHER':
            raise ValueError('Unproved mobile device owner: ' + native)
        recipes = []
        for recipe in row['recipes']:
            recipes.append(dict(id=recipe['id'], recipeId=recipe['id'], label=recipe['label'],
                count=recipe['output']['count'], unlock=recipe['unlock']['label'],
                materials=[material(value) for value in recipe['materials']],
                condition=None, requires=requires(recipe['contentPacks'])))
        for variant in row['recipeVariants']:
            original = next(recipe for recipe in row['recipes'] if recipe['id'] == variant['recipeId'])
            recipes.append(dict(id=variant['id'], recipeId=variant['recipeId'], label=original['label'],
                count=original['output']['count'], unlock=original['unlock']['label'],
                materials=[material(value) for value in variant['materials']],
                condition=variant['conditionLabel'], requires=requires(variant['contentPacks'])))
        rules = []
        for rule in machines.get(qid, {}).get('OutputRules') or []:
            key = (native, rule['Id'])
            dependencies = requires([owner, *providers.get(key, [])])
            if key not in native_rules and key not in providers:
                # Keep the verified full-combination rule, explicitly scoped to
                # that full combination instead of guessing its creator.
                dependencies = requires(pack['id'] for pack in packs)
            triggers = rule.get('Triggers') or []
            inputs = []
            for trigger in triggers:
                name = item_label(trigger.get('RequiredItemId'))
                if name:
                    inputs.append(name + ' × ' + str(trigger.get('RequiredCount', 1)))
            outputs = []
            for output in rule.get('OutputItem') or []:
                name = item_label(output.get('ItemId'))
                if name:
                    outputs.append(name)
                elif output.get('ItemId') == 'DROP_IN':
                    outputs.append('投入的原料')
            minutes = rule.get('MinutesUntilReady', -1)
            days = rule.get('DaysUntilReady', -1)
            conditional = any(trigger.get('Condition') or trigger.get('RequiredTags') for trigger in triggers)
            conditional = conditional or any(output.get('Condition') or output.get('StackModifiers') or output.get('QualityModifiers') for output in rule.get('OutputItem') or [])
            identity = [qid, rule['Id']]
            if rule['Id'] is None:
                identity.extend([
                    [[trigger.get(field) for field in ('Id', 'RequiredItemId', 'RequiredTags', 'Condition')] for trigger in triggers],
                    [[output.get(field) for field in ('Id', 'ItemId', 'OutputMethod', 'Condition')] for output in rule.get('OutputItem') or []],
                ])
            rules.append(dict(id=json.dumps(identity, ensure_ascii=False, separators=(',', ':')),
                input='、'.join(dict.fromkeys(inputs)) or '依原料类别或设备触发条件',
                output='、'.join(dict.fromkeys(outputs)) or '依原料与生产条件变化',
                minutes=minutes if minutes >= 0 else None, days=days if days >= 0 else None,
                condition='包含原料、品质或环境条件，具体产出以对应生产资料为准。' if conditional else None,
                requires=dependencies))
        related = {}
        for branch in artisan['branches']:
            if branch['machineId'] == qid:
                item = next(item for item in artisan['items'] if item['id'] == branch['itemId'])
                related[item['id']] = dict(id=item['id'], name=item['name'],
                    requires=list(item['requires']))
        definition = craftables.get(native, {})
        offers = []
        for offer in row['offers']:
            offers.append(dict(id=offer['id'], shopId=offer['shopId'], shopLabel=offer['shopLabel'],
                recipe=offer['recipe'], currencyId=offer['cost']['currencyId'],
                amount=offer['cost']['amount'], itemId=offer['cost']['itemId'],
                itemLabel=offer['cost']['itemLabel'], condition=offer['conditionLabel']))
        construction = row['construction']
        if construction:
            construction = dict(priceG=construction['priceG'], days=construction['days'],
                builderLabel=construction['builderLabel'],
                materials=[material(value) for value in construction['materials']],
                condition=construction['conditionLabel'] or None)
        result.append(dict(id=qid, kind=row['kind'], name=row['name'],
            en=definition.get('Name') or ('Mill' if native == 'Mill' else None),
            description=row['description'], contentPack=owner, requires=requires([owner]),
            icon=icons.get(qid), acquisition=dict(coverage=row['acquisition']['coverage'],
                summary=label(row['acquisition']['summary']), detail=label(row['acquisition']['detail']),
                sourceRefs=row['acquisition']['sourceRefs']),
            recipes=recipes,
            offers=offers, construction=construction, operation=row['operation'], rules=rules,
            artisan=list(related.values()), sourceRefs=list(dict.fromkeys([
                *row['sourceRefs'], *row['acquisition']['sourceRefs'], *row['operation']['sourceRefs'],
            ]))))
    known = {row['id'] for row in result}
    missing = {branch['machineId'] for branch in artisan['branches']} - known
    if missing:
        raise ValueError('Artisan machine is missing from mobile devices: ' + str(sorted(missing)))
    return dict(profile=profile, provenance=provenance, contentPacks=packs, devices=result)
