"""Project mobile equipment facts from the current public combat adapter.

Identities keep their native qualifiers. Prices are gold per item; probabilities
and raw native stats are never inferred from formatted text or screenshots.
Acquisitions and effects keep their independent content dependencies.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path
import re

from .content_packs import PACKS
from .semantic_evidence import read_semantic_text, semantic_source_ref
from .source_json import read_source_json
from stardew_guide.domain.combat.equipment_values import parrot_levels, values

SCYTHES = {'(W)47', '(W)53', '(W)66'}
ASSETS = dict(W='Weapons', O='Objects', B='Boots', H='Hats', S='Shirts', P='Pants', TR='Trinkets', T='Tools')
TRINKET_EFFECT = 'combat.equipment.game:StardewValley.Objects.Trinkets.'
EQUIPMENT_NATIVE = 'data_sources/mobile-equipment-native-2026-11-08.json'


def trinket_english(source_root, profile):
    """Exact native tokens plus declared author default translations by ID."""
    source = Path(source_root) / 'data_sources'
    localization = json.loads((source / 'mobile-trinket-localization-2026-11-08.json').read_text('utf8'))
    if (localization.get('schemaVersion') != 1 or localization.get('id') != 'mobile.trinket.localization'
            or localization.get('gameVersion') != '1.6.15.24356' or localization.get('locale') != 'en'):
        raise ValueError('Explicit current native trinket English names required')
    result = copy.deepcopy(localization['items'])
    if profile == 'vanilla':
        return result
    package = source / '2026-10-02'
    manifest = json.loads((package / 'manifest.json').read_text('utf-8-sig'))
    declarations = (
        ('(O)MadDog.HashtagBearFam_BearFamilyKeyChain', 'MadDog.HashtagBearFam',
         'mods/Bear Family Custom NPCs/Data/Weapons.json', 'mods/Bear Family Custom NPCs/i18n/default.json'),
        ('(O)DN.SnS_destykeychain', 'DN.SnS',
         'mods/Sword & Sorcery/[CP] Sword & Sorcery/Data/Quests & Items/MagicItems.json',
         'mods/Sword & Sorcery/[CP] Sword & Sorcery/i18n/default/Default.json'),
    )
    for qid, uid, definitions, locale in declarations:
        if definitions not in manifest['files'] or locale not in manifest['files']:
            raise ValueError('Author English requires declared native definition and default locale')
        doc = read_source_json(package / definitions)
        candidates = [entry for patch in doc.get('Changes', []) if patch.get('Target') == 'Data/Objects'
            for key, entry in (patch.get('Entries') or {}).items()
            if '(O)' + re.sub(r'\{\{modid\}\}', lambda _: uid, key, flags=re.I) == qid]
        if len(candidates) != 1:
            raise ValueError('Native ID must locate one author English template: ' + qid)
        token = re.fullmatch(r'\{\{i18n:\s*([^{}]+?)\s*\}\}', candidates[0]['DisplayName'])
        translations = read_source_json(package / locale)
        if token is None or not isinstance(translations.get(token[1]), str) or not translations[token[1]].strip():
            raise ValueError('Exact author default display token required: ' + qid)
        result[qid] = dict(text=translations[token[1]], sourceRefs=[
            '2026-10-02:' + definitions + '#' + qid, '2026-10-02:' + locale + '#' + token[1]])
    return result


def trinket_source_evidence(source_root):
    """Validate declared acquisition and equipment-use evidence for the mobile projection."""
    root = Path(source_root) / 'data_sources/combat-2026-10-25'
    manifest = json.loads((root / 'rules-manifest.json').read_text('utf8'))
    entries = {row['id']: root / row['path'] for row in manifest['entries']}
    required = {
        'combat.rules.semantic.MineShaft.Combat': (
            'Trinket.CanSpawnTrinket(Game1.player)', 'Game1.random.NextDouble() < 0.045',
            'Game1.random.NextDouble() < 0.02', 'return Trinket.GetRandomTrinket();',
            'Item treasureRoomItem = getTreasureRoomItem();',
            'getSpecialItemForThisMineLevel(mineLevel, x / 64, y / 64)'),
        'combat.rules.semantic.GameLocation.Combat': (
            'Trinket.TrySpawnTrinket(this, monster, monster.getStandingPosition());',
            'who.isWearingRing("526")', 'who.stats.Get("Book_Void")'),
        'combat.rules.semantic.StardewValley.Objects.BreakableContainer': (
            'location is MineShaft', 'Trinket.TrySpawnTrinket(location, null,',
            'MineShaft.getSpecialItemForThisMineLevel(level, num, num2)'),
    }
    for source_id, fragments in required.items():
        content = entries[source_id].read_text('utf8')
        if any(fragment not in content for fragment in fragments):
            raise ValueError('Current complete native trinket acquisition source required: ' + source_id)
    mine = read_semantic_text(source_root, 'game.mine-shaft')
    if any(fragment not in mine for fragment in ('private void addLevelChests()',
            'if (netIsTreasureRoom.Value || flag)', 'list.Add(getTreasureRoomItem());',
            'new List<Item> { getTreasureRoomItem() }', 'getMineArea() == 121 && flag')):
        raise ValueError('Current Skull Cavern chest producer evidence required')
    location = read_semantic_text(source_root, 'game.game-location')
    if any(fragment not in location for fragment in ('who.hasTrinketWithID("IridiumSpur")',
            'buffEffects.Speed.Value = 1f;', 'Name.Equals("LewisBasement")', 'new Bat(Vector2.Zero, -789)')):
        raise ValueError('Current critical-hit buff and Lewis basement evidence required')
    native = json.loads((Path(source_root) / EQUIPMENT_NATIVE).read_text('utf8'))
    if native['id'] != 'mobile.equipment.native' or native['gameVersion'] != '1.6.15.24356':
        raise ValueError('Same-version equipment behavior evidence required')
    usage_methods = {
        'StardewValley.Companions.HungryFrogCompanion::Update': (
            '2000', '300', 'StardewValley.SlimeHutch', 'Truffle Crab', '789', '::prismatic', '::Remove(T)'),
        'StardewValley.Companions.HungryFrogCompanion::triggerFullnessTimer': ('12000', '::fullnessTime'),
        'StardewValley.Companions.HungryFrogCompanion::tongueReachedMonster': ('::set_attachedMonster(',),
        'StardewValley.Projectiles.BasicProjectile::behaviorOnCollisionWithPlayer': ('BasiliskPaw', '::takeDamage('),
        'StardewValley.Projectiles.DebuffingProjectile::behaviorOnCollisionWithPlayer': ('BasiliskPaw', '::applyBuff('),
    }
    usage_refs = {}
    for key, fragments in usage_methods.items():
        matches = [row for row in native['methods'] if key + '(' in row['signature']]
        if len(matches) != 1 or any(not any(fragment in str(ins['operand'])
                for ins in matches[0]['instructions']) for fragment in fragments):
            raise ValueError('Current complete trinket behavior member required: ' + key)
        usage_refs[key] = EQUIPMENT_NATIVE + '#' + matches[0]['signature']
    conversion = json.loads((Path(source_root) / 'data_sources/equipment-acquisition-2026-11-01/semantic-rules.json').read_text('utf8'))
    if conversion.get('id') != 'equipment.acquisition.semantic' or conversion.get('assemblyVersion') != '1.6.15.24356':
        raise ValueError('Same-version native coin receipt evidence required')
    method = next(row for row in conversion['methods'] if row['id'] == 'StardewValley.Farmer::OnItemReceived')
    operands = {str(row['operand']) for row in method['instructions']}
    if not {'(O)GoldCoin', '250', '25', '17', '90.0', 'System.Boolean StardewValley.Game1::get_IsSpring()',
            'StardewValley.Locations.Forest'} <= operands:
        raise ValueError('Native normal and special gold-coin conversion branches required')
    return dict(
        coinValueGold=250,
        coinSource='equipment.acquisition.semantic#StardewValley.Farmer::OnItemReceived',
        chestRoll=0.045,
        chestSource=semantic_source_ref(source_root, 'game.mine-shaft', 'addLevelChests'),
        spurSource=semantic_source_ref(source_root, 'game.game-location', 'damageMonster'),
        basementSource=semantic_source_ref(source_root, 'game.game-location', 'checkAction'),
        usageRefs=usage_refs,
    )


def natural_trinket_acquisitions(*, facts, definitions, drops, sources):
    """Describe the three player-facing routes and keep their native identities."""
    rule = next(row for row in drops if row['id'] == 'Trinket:TrySpawnTrinket:monsterDrop')
    natural_ids = {qid for qid, definition in definitions.items()
                   if qid.startswith('(TR)') and definition['data']['DropsNaturally']}
    if natural_ids != {row['itemId'] for row in rule['rolls']}:
        raise ValueError('Current native trinket pool must match the complete natural-drop rules')
    chest_chance = f'{sources["chestRoll"] / len(natural_ids):.1%}'
    output = {}
    for row in facts['equipment']:
        qid = row['id']
        if row['nativeType'] != 'TR' or not definitions[qid]['data']['DropsNaturally']:
            continue
        common_refs = [definitions[qid]['sourceRef'],
            TRINKET_EFFECT + 'Trinket#CanSpawnTrinket/GetRandomTrinket']
        common = dict(costText='', quantityText='', priceGold=None, requires=[])
        output[qid] = [
            dict(**common, id='natural-trinket:' + rule['id'] + ':' + qid, label='怪物掉落',
                conditionText='解锁战斗精通后，击败会正常掉落战利品的怪物便有机会获得。每日运气和幸运增益会影响掉落，窃贼戒指与怪物图鉴不会提高这类饰品的掉落率。危险模式下，携带特殊奖励的怪物也可能给出饰品。',
                sourceRefs=list(dict.fromkeys([*rule['sourceRefs'], *common_refs,
                    'combat.rules.semantic.GameLocation.Combat#monsterDrop',
                    'combat.rules.semantic.MineShaft.Combat#monsterDrop/getSpecialItemForThisMineLevel']))),
            dict(**common, id='natural-trinket:MineShaft.getTreasureRoomItem:' + qid, label='矿井宝箱',
                conditionText=f'解锁战斗精通后，骷髅洞穴的宝箱可以开出这件饰品。按一只已生成的宝箱计算，原版约有 {chest_chance} 的机会。',
                sourceRefs=[sources['chestSource'], 'combat.rules.semantic.MineShaft.Combat#getTreasureRoomItem', *common_refs]),
            dict(**common, id='natural-trinket:BreakableContainer.releaseContents:' + qid, label='矿井箱桶',
                conditionText='解锁战斗精通后，打破矿井、骷髅洞穴或采石场矿井的木箱和木桶有机会获得。每日运气、幸运增益和所在层数会影响机会，危险模式的特殊箱桶奖励也可能给出饰品。',
                sourceRefs=['combat.rules.semantic.StardewValley.Objects.BreakableContainer#releaseContents',
                    'combat.rules.semantic.MineShaft.Combat#getSpecialItemForThisMineLevel', *common_refs]),
        ]
    return output


def trinket_usage(qid, slot, effects, sources):
    """Player-facing behavior, independently sourced from the reroll table."""
    native = sources['usageRefs']
    frog = 'StardewValley.Companions.HungryFrogCompanion::'
    frog_refs = [native[frog + method] for method in ('Update', 'tongueReachedMonster', 'triggerFullnessTimer')]
    keychain_refs = list(dict.fromkeys(ref for effect in effects for ref in effect['sourceRefs']))
    entries = {
        '(TR)FrogEgg': [
            ('follow-and-eat', '装备后，青蛙会跳着跟随你。它每隔 2 秒寻找一次附近的怪物，尝试用舌头捉住约 4–5 格内的目标。吞下怪物后会饱腹 12 秒，之后才能再捕食。',
                [TRINKET_EFFECT + 'CompanionTrinketEffect#Apply', *frog_refs]),
            ('swallow-outcome', '被直接吞掉的怪物不会掉落战利品，也不会计入任务或消灭怪物目标。想收集掉落或完成击杀目标时，记得取下青蛙蛋。', frog_refs),
            ('target-exceptions', '青蛙在史莱姆屋不会主动捕食，也不会主动瞄准松露蟹、五彩史莱姆或镇长地窖的神秘敌人。',
                [native[frog + 'Update'], sources['basementSource'],
                 'combat.rules.semantic.StardewValley.Monsters.Bat#.ctor']),
        ],
        '(TR)MagicQuiver': [
            ('targeting', '装备后会自动向约 8 格内最近的可瞄准怪物发射魔法箭。箭可以穿过地形和物件，命中路径上的怪物时造成伤害。',
                [TRINKET_EFFECT + 'MagicQuiverTrinketEffect#Update']),
            ('target-exceptions', '在原版中，箭筒在史莱姆屋不会主动射击，也不会把松露蟹作为瞄准目标。',
                [TRINKET_EFFECT + 'MagicQuiverTrinketEffect#GetIgnoredLocations/GetIgnoredMonsterNames',
                 'combat.equipment.vanilla:Data/Trinkets#MagicQuiver']),
        ],
        '(TR)FairyBox': [
            ('healing', '装备后会召唤一位跟随你的仙女。生命值未满时，仙女会根据上次治疗后你造成和受到的伤害，结合最大生命值，回复一部分生命。治疗量会有波动。',
                [TRINKET_EFFECT + 'FairyBoxTrinketEffect#Apply/OnDamageMonster/OnReceiveDamage/Update']),
        ],
        '(TR)ParrotEgg': [
            ('loot-coins', '装备后会召唤一只跟随你的鹦鹉。你对怪物造成致命伤害时，有机会额外获得金币，同一次击杀可能掉落多枚。',
                [TRINKET_EFFECT + 'TrinketEffect#Apply/OnDamageMonster']),
        ],
        '(TR)IceRod': [
            ('freeze', '装备后会自动朝约 9–10 格内最近的怪物发射冰球。冰球可以穿过地形、物件和怪物，将路径上的敌人冻住，方便你拉开距离。',
                [TRINKET_EFFECT + 'IceOrbTrinketEffect#Update']),
        ],
        '(TR)IridiumSpur': [
            ('critical-move-speed', '装备后，攻击怪物打出暴击时会获得移动速度 +1。加速持续时间取决于手上这件饰品。',
                [sources['spurSource'], TRINKET_EFFECT + 'TrinketEffect#GenerateRandomStats']),
        ],
        '(TR)BasiliskPaw': [
            ('resist-debuffs', '装备后能挡住史莱姆黏液减速等战斗负面状态，也能防护怪物弹射物附带的负面效果。攻击本身仍会造成伤害。',
                ['combat.rules.semantic.StardewValley.Monsters.GreenSlime#onDealContactDamage',
                 native['StardewValley.Projectiles.BasicProjectile::behaviorOnCollisionWithPlayer'],
                 native['StardewValley.Projectiles.DebuffingProjectile::behaviorOnCollisionWithPlayer']]),
        ],
        '(TR)MagicHairDye': [
            ('hair-color', '装备后，你的头发会持续变换彩虹色。取下饰品后，头发会恢复原色。',
                [TRINKET_EFFECT + 'RainbowHairTrinketEffect#Apply/Unapply']),
        ],
    }
    if slot == 'weapon-keychain':
        stat_effects = [effect for effect in effects if effect['stat'] is not None]
        if not stat_effects or not keychain_refs:
            raise ValueError('Weapon keychain usage must retain proved wearable effects: ' + qid)
        stats = '、'.join(effect['text'] for effect in stat_effects)
        rows = [('wearable', f'手持钥饰或装入兼容的武器附件槽时，可获得{stats}。同一钥饰的多件副本不会叠加效果。', keychain_refs)]
    else:
        rows = entries[qid]
    return [dict(id=qid + ':usage:' + identity, text=text, sourceRefs=refs)
            for identity, text, refs in rows]


def native_definitions(package_root, profile, equipment):
    """Read declared native icon/price inputs for exact qualified equipment IDs.

    Runtime weapons/objects/boots/trinkets already have captured final tables.
    Scoped clothing tables use the same declared author Entries as combat's
    producer. This finite ID lookup is not a Content Patcher interpreter.
    """
    root = Path(package_root)
    manifest = json.loads((root / 'equipment-manifest.json').read_text('utf8'))
    entries = {row['id']: root / row['path'] for row in manifest['entries']}
    tables = {}
    for qualifier, asset in ASSETS.items():
        ref = 'combat.equipment.' + ('runtime' if profile == 'modded' and asset not in {'Hats', 'Shirts', 'Pants', 'Tools'} else 'vanilla') + ':Data/' + asset
        tables[qualifier] = (read_source_json(entries[ref]), ref)
    uids = {pack: uid for pack, _, uid in PACKS}
    documents, result = {}, {}
    for row in equipment:
        qid = row['id']
        qualifier, native = qid[1:].split(')', 1)
        table, ref = tables[qualifier]
        native_data = table.get(native)
        if profile == 'modded' and qualifier in {'H', 'S', 'P', 'T'}:
            for source in row['sourceRefs']:
                base, _, selector = source.partition('#')
                if not base.startswith('combat.equipment.author:') or selector != native:
                    continue
                pack = base.split(':', 2)[1]
                document = documents.setdefault(base, read_source_json(entries[base]))
                matches = []
                for change in document.get('Changes', []):
                    if change.get('Action') != 'EditData' or str(change.get('Target', '')).replace('\\', '/').lower() != ('Data/' + ASSETS[qualifier]).lower():
                        continue
                    for key, definition in (change.get('Entries') or {}).items():
                        if key.replace('{{ModId}}', uids[pack]) == native:
                            encoded = json.dumps(definition, ensure_ascii=False).replace('{{ModId}}', uids[pack])
                            matches.append(json.loads(encoded))
                if len(matches) != 1:
                    raise ValueError('Expected one declared native equipment entry: ' + qid)
                native_data, ref = matches[0], base
        if native_data is None:
            raise ValueError('Missing declared native equipment definition: ' + qid)
        result[qid] = dict(data=copy.deepcopy(native_data), sourceRef=ref + '#' + native)
    return result


def kind(row):
    category = row['categoryId']
    if category == 'melee':
        return 'other' if row['id'] in SCYTHES else {0: 'sword', 3: 'sword', 1: 'dagger', 2: 'club'}[row['weaponType']]
    if category == 'ranged':
        return 'slingshot' if row.get('weaponType') == 4 else 'other'
    return dict(shields='shield', armor='armor', boots='boots', rings='ring', clothing='clothing', hats='hat', trinkets='trinket')[category]


def operation_acquisitions(operations, native_items, equipment_ids):
    """Reuse complete proved operations; only actual equipment outputs appear."""
    output = {}
    for operation in operations:
        for result in operation['results']:
            qid = result.get('itemId')
            if qid not in equipment_ids:
                continue
            inputs = []
            for entry in operation['inputs']:
                if entry['itemId'] is None:
                    inputs.append(entry['conditionText'])
                else:
                    inputs.append(native_items[entry['itemId']]['name'] +
                        (' ×' + str(entry['quantity']) if entry['quantity'] is not None else '') +
                        ('（' + entry['conditionText'] + '）' if entry['conditionText'] else ''))
            targets = [native_items[qid]['name'] for qid in operation['targetIds'] if qid not in {entry['itemId'] for entry in operation['inputs']}]
            if targets:
                inputs.insert(0, '适用原装备：' + '、'.join(targets))
            inputs.extend(cost['text'] for cost in operation['costs'])
            conditions = [operation['conditionText'], result['conditionText'], result['text'], operation['stageText'], operation['retentionText']]
            conditions.extend(facility['name'] + ('（' + facility['conditionText'] + '）' if facility['conditionText'] else '') for facility in operation['facilities'])
            conditions.extend(group['text'] for group in operation['inputGroups'])
            output.setdefault(qid, []).append(dict(id='operation:' + result['id'], label=operation['name'],
                costText='；'.join(inputs), quantityText=('获得 ' + str(result['quantity']) + ' 件' if result['quantity'] is not None else ''),
                conditionText='；'.join(text for text in conditions if text), priceGold=None,
                requires=sorted(set([*operation['requires'], *([operation['pack']] if operation['pack'] != 'V' else [])])),
                sourceRefs=operation['sourceRefs']))
    return output


def project(*, profile, provenance, packs, facts, definitions, icons, operations, drops, english_names, trinket_sources):
    native_items = {item['id']: item for item in facts['items']}
    operation_sources = operation_acquisitions(operations, native_items, {row['id'] for row in facts['equipment']})
    natural_sources = natural_trinket_acquisitions(facts=facts, definitions=definitions, drops=drops, sources=trinket_sources)
    reforge = next(operation['reforge'] for operation in operations if operation['id'] == 'StardewValley.Object.OutputAnvil')
    targets = {target['itemId']: target for target in reforge['targets']}
    items, rule_refs = [], set()
    for row in facts['equipment']:
        qid = row['id']
        calculated = values(row, definitions[qid]['data'])
        rule_refs.update(calculated['sourceRefs'])
        rule_refs.update((row.get('specialAction') or {}).get('sourceRefs', []))
        effects = [dict(id=effect['id'], text=effect['text'], conditionText=effect.get('conditionText', ''),
            stat=effect.get('stat'), value=effect.get('value'), unit=effect.get('unit'),
            requires=effect.get('requires', []), sourceRefs=effect['sourceRefs']) for effect in row['effects']]
        acquisitions = []
        for acquisition in row['acquisitions']:
            player = acquisition['player']
            purchase = acquisition.get('purchase') or {}
            price = purchase.get('quotedPrice') if acquisition['kind'] == 'shop' and not acquisition.get('isRecipe') and purchase.get('currency') == 0 and not purchase.get('tradeItemId') else None
            acquisitions.append(dict(id=acquisition['id'], label=player['label'], costText=player['costText'],
                quantityText=player['quantityText'], conditionText=player['conditionText'], priceGold=price,
                requires=acquisition.get('requires', []), sourceRefs=acquisition['sourceRefs']))
        acquisitions.extend(operation_sources.get(qid, []))
        acquisitions.extend(natural_sources.get(qid, []))
        notes = list(dict.fromkeys(text for text in (row.get('conditionText'), row.get('mechanismText'),
            (row.get('specialAction') or {}).get('text'), row.get('usageSummary')) if text))
        trinket = None
        if row['categoryId'] == 'trinkets':
            proved_target = targets[qid]
            target = {key: proved_target[key] for key in ('status', 'reasonText', 'conditionText', 'changesText',
                'parameterColumns', 'groups', 'sourceRefs')}
            target['outcomes'] = [{key: outcome[key] for key in ('id', 'name', 'probability', 'parameters', 'sourceRefs')}
                                  for outcome in proved_target['outcomes']]
            level_effects = None
            if qid == '(TR)ParrotEgg':
                level_effects = parrot_levels(coin_value_gold=trinket_sources['coinValueGold'])
                level_effects['sourceRefs'].append(trinket_sources['coinSource'])
                level_effects.update(
                    conditionText='每次有效击杀后，按原生连续判定直到首次失败；下表期望金仅按通常每枚金币拾取兑换250g的路径计算，不是固定每次收益。',
                    noteText='特殊拾取路径：春季17日、位于森林（Forest）且原生格子Y>90时，该次拾取的金币金额被直接覆盖为25g；不是每枚25g，也不乘该次拾取的堆叠数量。等级产生的金币枚数规则不变。')
            trinket = dict(slot=row['slot'], reforge=target, levelEffects=level_effects,
                           usage=trinket_usage(qid, row['slot'], effects, trinket_sources))
            effects = []
            notes = []
            if qid == '(TR)MagicHairDye':
                acquisitions = [{**entry, 'quantityText': ''} for entry in acquisitions]
        english = english_names.get(qid)
        items.append(dict(id=qid, name=row['name'], en=english['text'] if english is not None else native_items[qid]['nativeName'],
            contentPack=row['pack'], requires=row['requires'], modifiedBy=row.get('modifiedBy', []),
            kind=kind(row), icon=icons.get(qid), description=row['description'],
            level=calculated['level'], stats=row['stats'], displayStats=calculated['displayStats'],
            effects=effects, acquisition=dict(coverage='partial' if acquisitions else 'unknown', entries=acquisitions),
            sale=calculated['sale'], notes=notes, trinket=trinket,
            sourceRefs=list(dict.fromkeys([*row['sourceRefs'], definitions[qid]['sourceRef'], *(english['sourceRefs'] if english is not None else [])]))))
    return dict(profile=profile, provenance={key: provenance[key] for key in ('sourceId', 'gameVersion')},
        contentPacks=packs, items=items, coverage=dict(kind='partial', sourceRefs=sorted(rule_refs), notes=[
            '装备范围复用当前战斗目录，包括武器、远程武器、防具、鞋、戒指、衣物、帽子与饰品。',
            '基础属性与价格为未强化的原生物品值；不模拟玩家职业、附魔、锻造或最终伤害。',
            '获取方式只展示当前证据已收录的规则；未收录金币报价不代表不可购买。',
            '基础出售参考为原生程序的未强化物品报价，不代表商店接收该物品；实际出售渠道尚未完整核实。',
            '拓展 Mod 的组合内容为已核实来源投影；不回放任意补丁。']))
