"""Independent mobile animal/product facts from the current public sources.

The public animal adapter owns eligibility and acquisition. Object values reuse
the sole sale/consumption evaluators and explicit native event cases. No farm
save, PC HTML, local installation or reverse-name relation enters this adapter.
"""
from __future__ import annotations

import json

from .cooking_localization import object_display_text
from .cooking_sources import source_ref
from .object_ownership_sources import load_object_owners
from .price_events import detail_from_sources
from stardew_guide.domain.cooking.rules import evaluate_item
from stardew_guide.domain.crops.prices import sale_price
from stardew_guide.domain.shared.object_prices import rancher_applies

QUALITIES = (0, 1, 2, 4)
PRICE_MODES = (
    ('none', 'none', False), ('rancher', 'rancher', False),
    ('tiller', 'nonartisan', False), ('artisan', 'artisan', False),
    ('noneBear', 'none', True), ('rancherBear', 'rancher', True),
    ('tillerBear', 'nonartisan', True), ('artisanBear', 'artisan', True),
)


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def project(*, profile, provenance, packs, source_root, sources, animal_facts, icons, artisan):
    objects = sources['assets']['Data/Objects']
    owners = load_object_owners(source_root, objects, sources['vanilla']['Data/Objects'])
    event_data = detail_from_sources(profile=profile, objects=objects,
        vanilla_objects=sources['vanilla']['Data/Objects'], mods=sources['mods'],
        base_source_ref=source_ref(sources, 'Data/Objects', profile='vanilla'))
    event_items = {item['id']: item for item in event_data['items']}
    localizer = sources['localizer']

    def display(qid, value, description=False):
        return object_display_text(qid, localizer.resolve(value), description=description)

    def values(qid, obj):
        native = qid[3:]
        selected = [evaluate_item(qid, obj, quality,
            buff_definitions=sources['assets']['Data/Buffs'],
            extension=sources['assets'].get('spacechase0.SpaceCore/ObjectExtensionData', {}).get(native))
            for quality in QUALITIES]
        eligible = rancher_applies(obj['Name'], obj.get('Category'))
        def prices(artifact_book):
            return {key: [sale_price(native, obj.get('Category'), obj['Price'], mode, quality,
                bear=bear, rancher_eligible=eligible, artifact_eligible=obj.get('Type') == 'Arch',
                artifact_book=artifact_book) for quality in QUALITIES]
                for key, mode, bear in PRICE_MODES}
        return dict(name=display(qid, obj.get('DisplayName') or obj['Name']),
            description=display(qid, obj.get('Description') or '', True), base=obj['Price'],
            prices=prices(False), artifactPrices=prices(True),
            restoration=({key: [value[key] for value in selected] for key in ('energy', 'health')}
                if obj.get('Edibility', -300) > -300 else None),
            buffs=[dict(id=buff['effectInstanceId'], attributes=buff['attributes'], duration=buff['duration'])
                for buff in selected[0]['buffs']])

    animals = []
    for original in animal_facts['animals']:
        native = original['id']
        harvest = original['HarvestType']
        kind = {0:'drop', 1:'tool', 2:'dig',
            'DropOvernight':'drop', 'HarvestWithTool':'tool', 'DigUp':'dig'}.get(harvest, 'unknown')
        tool = {'Milk Pail':'奶桶', 'Shears':'剪刀'}.get(original.get('HarvestTool'))
        produce = []
        for field, produce_kind in (('ProduceItemIds', 'ordinary'), ('DeluxeProduceItemIds', 'deluxe')):
            for rule in original[field]:
                product_id = '(O)' + rule['ItemId']
                chance = rule['conditionProbability']
                produce.append(dict(id=identity(native, field, rule['Id'], product_id),
                    productId=product_id, kind=produce_kind, minimumFriendship=rule['MinimumFriendship'],
                    conditionProbability=chance,
                    condition=None if not rule.get('Condition') else '此候选需通过概率为' + format(chance * 100, 'g') + '%的条件检查。',
                    requires=sorted({original['contentPack'], owners[rule['ItemId']]} - {'V'})))
        faster_friendship = original['FriendshipForFasterProduce']
        notes = ['成熟天数与基础产出周期按原生定义显示；饱腹、心情及实际生产条件会影响成长和产出。',
            '普通与优质产物先筛选候选，再按动物的心情、友好度与原生规则选择；候选条件概率不是每天最终产出概率。']
        if original['GrassEatAmount'] < 1:
            notes.append('该动物原生配置不需要吃草来补充饱腹。')
        else:
            notes.append('每日保证进食；可让动物在户外吃草，或在动物房食槽放置干草。原生吃草量不等于每日消耗的干草份数。')
        if faster_friendship >= 0:
            notes.append('友好度达到' + str(faster_friendship) + '时，基础产出间隔减少1天。')
        faster_profession = original['ProfessionForFasterProduce']
        if faster_profession >= 0:
            notes.append('动物所属农场主的对应职业生效时，基础产出间隔减少1天。')
        if kind == 'dig':
            notes.append('需成年并在户外、非雨天及非冬季活动，才会尝试挖出产物；当天觅食次数受实际位置与友好度等条件影响。')
        notes.append('动物出售栏为原生基础出售价，实际出售所得还会随友好度等状态变化。')
        animals.append(dict(id=native, name=original['name'],
            en=native if original['contentPack'] == 'V' else None,
            description=original['obtain'], contentPack=original['contentPack'],
            requires=[] if original['contentPack'] == 'V' else [original['contentPack']],
            icon=icons[native], housing=dict(id=original['acquisition']['requiredBuildingId'], label=original['building']),
            acquisition=dict(summary=original['acquisition']['methodLabel'], detail=original['obtain']),
            purchasePriceG=original['buy'], saleBaseG=original['SellPrice'] if original['SellPrice'] >= 0 else None,
            matureDays=original['DaysToMature'], produceDays=original['DaysToProduce'],
            canGetPregnant=original['CanGetPregnant'], canEatGoldenCrackers=original['CanEatGoldenCrackers'],
            grassEatAmount=original['GrassEatAmount'], harvest=dict(kind=kind, tool=tool),
            deluxeMinimumFriendship=original['DeluxeProduceMinimumFriendship'],
            friendshipForFasterProduce=faster_friendship if faster_friendship >= 0 else None,
            fasterProduceProfession=str(faster_profession) if faster_profession >= 0 else None,
            qualityProfession=str(original['ProfessionForQualityBoost']) if original['ProfessionForQualityBoost'] >= 0 else None,
            produce=produce, notes=notes,
            sourceRefs=[provenance['sourceId'] + ':' + ('vanilla' if profile == 'vanilla' else 'runtime') + '/Data_FarmAnimals.json#' + native,
                'semantic-evidence:game.farm-animal#dayUpdate/GetProduceID/ReloadTextureIfNeeded'] +
                [value for value in animal_facts['sources'] if value.startswith(('mods/', '2026-10-02:'))]))
    products = []
    item_lookup = {item['id']: item for item in artisan['items']}
    for original in animal_facts['products']:
        native = original['id']
        qid = '(O)' + native
        owner = owners[native]
        if owner == 'OTHER':
            raise ValueError('Animal product requires proved native object ownership: ' + qid)
        event = event_items.get(qid)
        baseline = next((case['native'] for case in event['cases']
            if not any(case['when'].values())), None) if event else None
        obj = baseline or objects[native]
        event_cases = [dict(id=identity(qid, case['when']), when=case['when'], **values(qid, case['native']),
            sourceRefs=case['sourceRefs']) for case in event['cases']] if event else []
        related = {}
        for branch in artisan['branches']:
            if any(case['input']['itemId'] == qid for case in branch['cases']):
                output_id = branch['itemId']
                item = item_lookup[output_id]
                reference = related.setdefault(output_id, dict(id=output_id, name=item['name'],
                    requires=item['requires'], dependencyAlternatives=[]))
                dependencies = sorted(set(branch['contentPacks']) - {'V'})
                if dependencies not in reference['dependencyAlternatives']:
                    reference['dependencyAlternatives'].append(dependencies)
        notes = ['品质表展示物品各品质数值，实际能获得的品质取决于具体来源与动物状态。']
        if native == '430':
            notes.append('松露由猪挖到地面后拾取，按采集物决定品质；符合条件时受植物学家影响。')
        products.append(dict(id=qid, **values(qid, obj),
            en=None if obj['Name'] == native else obj['Name'],
            contentPack=owner, requires=[] if owner == 'V' else [owner], icon=icons[qid],
            artifactBookEligible=obj.get('Type') == 'Arch',
            eventCases=event_cases, animalIds=original['animalIds'], artisan=list(related.values()),
            notes=notes, sourceRefs=[source_ref(sources, 'Data/Objects', native),
                'semantic-evidence:game.object#getPriceAfterMultipliers/staminaRecoveredOnConsumption/healthRecoveredOnConsumption']))
    return dict(profile=profile, provenance={key:provenance[key] for key in ('sourceId', 'gameVersion')},
        contentPacks=packs, animals=animals, products=products)
