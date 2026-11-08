"""Native woody facts and thin flower/herb catalogues for independent mobile.

Annual summaries copy same-batch canonical crop facts. Tree/bush native rules,
object identities and evidence own classification; names never join records.
"""
from __future__ import annotations
import copy
from functools import lru_cache
import json
from pathlib import Path

from .cooking_acquisition import condition_label
from .cooking_inputs import object_owners
from .cooking_localization import object_display_text
from .cooking_sources import source_ref
from .source_json import read_source_json
from stardew_guide.domain.cooking.rules import evaluate_item,spawn_stack_bounds
from stardew_guide.domain.crops.harvest import bush_dates,evaluate as harvest
from stardew_guide.domain.crops.prices import sale_price
from stardew_guide.domain.plants.rules import stage_probabilities

SEASONS=('spring','summer','fall','winter')
QUALITIES=(0,1,2,4)
NATIVE='mobile.plants.native'


def identity(*parts):
    return json.dumps(parts,ensure_ascii=False,sort_keys=True,separators=(',',':'))


def qid(value):
    value=str(value)
    return value if value.startswith('(O)') else '(O)'+value


def _seasons(values):
    if values is None:return []
    if not isinstance(values,list):values=[values]
    return [SEASONS[value] if type(value)is int else value.lower()for value in values]


def native_evidence(source_root):
    result=read_source_json(Path(source_root)/'data_sources/mobile-plants-native-2026-11-08.json')
    if result.get('id')!=NATIVE or result.get('gameVersion')!='1.6.15.24356' or len(result['vanilla'])!=11 or len(result['supplements'])!=5:
        raise ValueError('Current finite native plant asset and member evidence required')
    return result


def icon_objects(*,source_root,profile,sources,extracted):
    """Only native objects that have an actual plants-package consumer."""
    objects=sources['assets']['Data/Objects'];wanted={qid(k)for k,v in objects.items()if v.get('Category')==-80 or'herb_item'in(v.get('ContextTags')or[])}
    wanted.add('(O)251');wanted.add('(O)815')
    for field,records in [('Fruit',extracted['trees']),('ItemsProduced',extracted['bushes'])]:
        for seed,value in records.items():
            wanted.add(qid(seed))
            for row in value.get(field)or[]:
                for item in([row['ItemId']]if row.get('ItemId')else row.get('RandomItemId')or[]):wanted.add(qid(item))
    evidence=native_evidence(source_root)
    definitions=list(evidence['vanilla'].values())+([row['definition']for row in evidence['supplements']]if profile!='vanilla'else[])
    for value in definitions:
        if value.get('SeedItemId'):wanted.add(qid(value['SeedItemId']))
        for field in ('TapItems','ShakeItems','ChopItems','SeedDropItems'):
            for row in value.get(field)or[]:
                for item in([row['ItemId']]if row.get('ItemId')else row.get('RandomItemId')or[]):wanted.add(qid(item))
    # Annual summaries link their true seeds. The same package owns their tiny
    # native reference sprites; it never borrows the crop subpackage namespace.
    categories={native:row['Category']for native,row in objects.items()}
    for seed,crop in extracted.get('crops',{}).items():
        if seed in {'495','496','497','498'}:continue
        fact=harvest(seed,crop,extracted.get('extras',{}).get(seed),object_categories=categories,farming_level=0,early=False)
        if any(qid(item)in wanted for item in fact['yields']):wanted.add(qid(seed))
    return {item for item in wanted if item[3:]in objects}


def build_acquisition_input(*,profile,extracted):
    plants=[dict(seed=seed,nativeSeedId=seed,harvestRuleId='normal',kindId='fruit-tree')for seed in extracted['trees']]
    plants.extend(dict(seed=seed.removeprefix('(O)'),nativeSeedId=seed.removeprefix('(O)'),harvestRuleId='normal',kindId='bush')for seed in extracted['bushes'])
    if not any(row['seed']=='251'for row in plants):
        plants.append(dict(seed='251',nativeSeedId='251',harvestRuleId='normal',kindId='bush'))
    return dict(profile=profile,objects=extracted['objects'],plants=plants)


def _acquisition(seed,acquisition,refs):
    value=acquisition.get(seed)
    if value is None:return dict(coverage='unknown',summary='种苗获取方式尚未收录',detail='未收录不表示无法获取或种植。',sourceRefs=refs)
    return dict(coverage='known'if value['coverage']=='known'else'partial',summary=value['summary'],detail=value['detail'],sourceRefs=value['sources'])


def _membership(native,kind,objects,owners,profile,source_root,sources):
    base=source_ref(sources,'Data/Objects',native)
    if kind=='flower' or owners[native]!='V':
        return [dict(kind=kind,requires=[]if owners[native]=='V'else[owners[native]],sourceRefs=[base])]
    if native!='399':raise ValueError('New vanilla herb tag requires explicit provider evidence: '+native)
    root=Path(source_root)/'data_sources/2026-10-02';manifest=read_source_json(root/'manifest.json')
    definitions=[('AM','mods/[CP] Cornucopia Artisan Machines/data/objectcontexttags.json'),
        ('CR','mods/[CP] Cornucopia Cooking Recipes/contexttags_compat/contexttags_vanilla.json')]
    result=[]
    for pack,relative in definitions:
        if relative not in manifest['files']:raise ValueError('Declared herb membership provider required')
        document=read_source_json(root/relative)
        rows=[row for row in document['Changes']if row.get('Target')=='Data/Objects'and row.get('TargetField')==['399','ContextTags']and'herb_item'in(row.get('Entries')or{}).values()]
        if len(rows)!=1 or rows[0].get('When'):raise ValueError('Native spring-onion herb membership predicate changed')
        result.append(dict(kind=kind,requires=[pack],sourceRefs=['2026-10-02:'+relative]))
    return result


def project(*,source_root,profile,provenance,packs,sources,extracted,crops,forage,icons,acquisition):
    """Schema1 profile from explicit same-batch domains and captured raw facts."""
    objects=sources['assets']['Data/Objects'];owners=object_owners(sources);localizer=sources['localizer']
    evidence=native_evidence(source_root)
    crop_items={row['id']:row for row in crops['crops']};forage_items={row['id']:row for row in forage['items']}
    def name(item):
        obj=objects[item.removeprefix('(O)')]
        return object_display_text(qid(item),localizer.resolve(obj.get('DisplayName')or obj['Name']))
    names={qid(key):name(key)for key in objects}
    wanted=icon_objects(source_root=source_root,profile=profile,sources=sources,extracted=extracted)
    plants=[];producers={}
    prefix='2026-10-02:'+('vanilla/'if profile=='vanilla'else'runtime/')
    def production(plant,field,row,refs,*,seasons=(),dates=None,interval=None,conditions=(),notes=(),quality='',resolved_ids=None):
        ids=resolved_ids if resolved_ids is not None else[qid(item)for item in([row['ItemId']]if row.get('ItemId')else row.get('RandomItemId')or[])if str(item).removeprefix('(O)')in objects]
        if not ids:return
        wanted.update(ids)
        minimum,maximum=spawn_stack_bounds(row.get('MinStack',-1),row.get('MaxStack',-1),is_recipe=bool(row.get('IsRecipe')),original_stack=1)
        if row.get('StackModifiers'):minimum=maximum=None
        condition=list(conditions)
        for query in (row.get('Condition'),row.get('PerItemCondition')):
            if query:condition.append(condition_label(query,item_names=names))
        if row.get('PreviousItemId')is not None:
            previous=row['PreviousItemId']if isinstance(row['PreviousItemId'],list)else[row['PreviousItemId']]
            condition.append('上一份产物：'+'／'.join(names.get(qid(item),item)if item else'没有上一份产物'for item in previous))
        item_owner={owners[item[3:]]for item in ids}-{'V'}
        record=dict(id=identity('plant-production',plant['id'],field,row.get('Id'),ids,row.get('Condition'),row.get('Season'),row.get('PreviousItemId'),row.get('ForStump'),row.get('MinSize'),row.get('MaxSize')),
            itemIds=ids,minCount=minimum,maxCount=maximum,chance=row.get('Chance',1),seasons=_seasons(list(seasons)),dates=dates,intervalDays=interval,
            qualityText=quality,conditions=list(dict.fromkeys(condition)),notes=list(notes),requires=sorted(item_owner),sourceRefs=refs)
        plant['production'].append(record)
        for item in ids:producers.setdefault(item,[]).append(plant['id'])
    def plant_base(seed,native,kind,raw,refs,*,pack=None,identity_id=None):
        seeds=[qid(seed)]if seed and seed.removeprefix('(O)')in objects else[]
        wanted.update(seeds)
        missing_name=False
        try:raw_name=localizer.resolve(raw.get('DisplayName')or'')
        except ValueError as error:
            if not str(error).startswith('Missing localized asset/key:'):raise
            raw_name='';missing_name=True
        label=raw_name or(names[seeds[0]]if seeds else'原生树种 '+native)
        obj=objects[seeds[0][3:]]if seeds else{}
        return dict(id=identity_id or seeds[0],nativeId=native,kind=kind,name=label,en=obj.get('Name')if obj.get('Name')and obj['Name']!=seed else None,
            contentPack=pack or owners[seed.removeprefix('(O)')],requires=[],icon=icons.get(seeds[0])if seeds else None,
            description=localizer.resolve(raw.get('Description')or obj.get('Description')or''),seedItemIds=seeds,
            growth=dict(kind='unknown',days=None,growthChance=None,fertilizedGrowthChance=None,treeFertilizer='not-applicable',notes=[],sourceRefs=refs),
            production=[],acquisition=_acquisition(seed.removeprefix('(O)')if seed else'',acquisition,refs),
            notes=['原生树名引用的语言键尚未收录；此处显示已核实的对应种苗名称。']if missing_name else[],sourceRefs=refs)
    for seed,raw in extracted['trees'].items():
        refs=[prefix+'Data_FruitTrees.json#'+seed,'2026-10-03-woody-acquisition:Game_FruitTree.cs']
        plant=plant_base(seed,seed,'fruit-tree',raw,refs)
        plant['growth'].update(kind='fixed',days=28,notes=['由新种下的种苗起算，在没有生长障碍且原生生长速率为1时，28日成熟。','周围8格的障碍会阻止未成熟果树生长；年度生长肥、农业学家与临水加速不适用。'])
        plant['notes'].extend(['成熟后最多积存3份产物；满足季节且未满时，每日按有序规则尝试添加首个成功的产物。','果树品质随成熟后的树龄变化；每112日提高一档，至铱星。雷击与未成熟有独立原生规则。'])
        for row in raw.get('Fruit')or[]:
            seasons=_seasons(raw.get('Seasons')or[])
            if row.get('Season')is not None:seasons=_seasons(row['Season'])
            production(plant,'Fruit',row,refs,seasons=seasons,interval=1,conditions=['仅成熟、非树桩、符合地点季节规则且积存产物不足3份时尝试。'],
                notes=['有序首成功规则；Chance为此条目的单次判定率，不等于每天保证产出。','原生最终品质由树龄GetQuality覆盖产物条目的Quality。'],quality='随果树树龄：普通／银星／金星／铱星。')
        plants.append(plant)
    for seed,raw in extracted['bushes'].items():
        bare=seed.removeprefix('(O)');refs=[prefix+'furyx639.CustomBush_Data.json#'+seed,NATIVE+':CustomBush.OnDayStarted']
        plant=plant_base(bare,seed,'bush',raw,refs);plant['growth'].update(kind='fixed',days=raw['AgeToProduce'],notes=['达到原生植株年龄后，再检查季节与产出条件。年度生长肥、农业学家与临水加速不适用。'])
        conditions=[condition_label(query,item_names=names)for query in raw.get('ConditionsToProduce')or[]]
        plant['notes']=['产出条件按OR逐项检查，命中后按ItemsProduced有序首成功规则缓存一份实际产物。','已有可收取的缓存产物时，不会每天叠加；收取后再按原生每日逻辑生成。']
        for row in raw['ItemsProduced']:
            dates=bush_dates(row.get('Condition'))
            production(plant,'ItemsProduced',row,refs,seasons=_seasons(raw.get('Seasons')or[]),dates=dates,interval=None,
                conditions=conditions,notes=['名义季节来自灌木定义；实际先检查产出资格，再独立检查产物条目。',
                    '地点忽略季节或植株受遮蔽时，产出资格中的季节查询可以被忽略。',
                    '产物条目若另设季节字段，当前插件在地点不忽略季节时反而跳过该字段；仅地点忽略季节时才要求其等于当前季节。这与前述产出资格查询是两个分支。',
                    '品质与数量来自原生产物选择器，不自动套用植物学家或年度肥料。'],
                quality='原生品质修饰器随机选择；保留各品质物品参考值。'if row.get('QualityModifiers')else'原生产物品质。')
        plants.append(plant)
    if not any(plant['id']=='(O)251'for plant in plants):
        refs=[NATIVE+':Bush.inBloom/dayUpdate'];plant=plant_base('251','251','bush',{},refs)
        plant['growth'].update(kind='fixed',days=20,notes=['植株年龄达到20日后可按原生日期条件产茶；年度生长加成不适用。'])
        production(plant,'native-tea',dict(Id='tea',ItemId='(O)815',MinStack=1,MaxStack=1),refs,seasons=['spring','summer','fall'],dates=list(range(22,29)),
            conditions=['每季22–28日；室外冬季不产，受到遮蔽的地点可按原生规则产茶。'],quality='普通品质。')
        plants.append(plant)
    wild=[dict(nativeId=key,definition=value,contentPack='V',when={},sourceRefs=[NATIVE+':Data/WildTrees#'+key])for key,value in evidence['vanilla'].items()]
    if profile!='vanilla':wild.extend(dict(entry,definition=dict(evidence['defaults'],**entry['definition']))for entry in evidence['supplements'])
    seed_counts={}
    for entry in wild:
        seed=entry['definition'].get('SeedItemId')
        if seed:seed_counts[qid(seed)]=seed_counts.get(qid(seed),0)+1
    for entry in wild:
        native=entry['nativeId'];raw=entry['definition'];seed=raw.get('SeedItemId');refs=entry['sourceRefs']+[NATIVE+':Tree.dayUpdate/fertilize/IsInSeason']
        unique=seed and raw.get('SeedPlantable')and seed_counts[qid(seed)]==1 and seed.removeprefix('(O)')in objects
        plant=plant_base(seed,native,'wild-tree',{},refs,pack=entry['contentPack'],identity_id=qid(seed)if unique else identity('plant','wild-tree',native))
        normal,fertilized=stage_probabilities(raw['GrowthChance'],raw['FertilizedGrowthChance'])
        plant['growth'].update(kind='random-stages',growthChance=normal,fertilizedGrowthChance=fertilized,treeFertilizer='effective',
            notes=['未成熟阶段每日先按普通成长率判定；失败后，施过树肥的树再按独立重试率'+format(raw['FertilizedGrowthChance'],'.0%')+'判定。显示的施肥成长率为两次判定的综合概率。',
                '成熟阶段为5；随机逐阶段成长，不保证固定成熟天数。树肥只能用于未成熟且尚未施肥的普通树。',
                '树肥允许冬季生长，但不解除地图禁植、种子同格占用或邻近成熟普通树的阻挡。',
                '冬季也自然生长。'if raw.get('GrowsInWinter')else'未施树肥时，冬季暂停；地点忽略季节时例外。'])
        if not raw.get('SeedPlantable'):plant['notes'].append('此树种的原生SeedPlantable为false，不能将关联物品当作可直接种植的种子。')
        if seed and seed_counts[qid(seed)]>1:plant['notes'].append('多个原生树种共用此物品；本树种以独立原生树种身份保存。')
        for key,value in entry['when'].items():
            label={'Enable Extended Trees Pack':'扩展树包','Enable Extended Flowers Pack':'扩展花卉包'}.get(key)
            if label is None:raise ValueError('Unmapped authored wild-tree configuration predicate')
            plant['notes'].append(('需要启用'if value else'需要停用')+label+'；本定义来自明确的内容包资料，不冒充最终合并运行资产。')
        for field in ('TapItems','ShakeItems','ChopItems','SeedDropItems'):
            for row in raw.get(field)or[]:
                notes=['树液采集的有序首成功规则；各条目不会同时保证产出。','标出的间隔为普通采集器基础日历日；重型采集器及原生时间修饰器另行影响，不能换成固定分钟。']if field=='TapItems'else['摇树／砍伐掉落条件与树液采集独立。']
                if row.get('DaysUntilReadyModifiers'):notes.append('有额外原生时间修饰器，实际间隔需同时满足对应条件。')
                conditions=['方式：'+{'TapItems':'树液采集','ShakeItems':'摇树','ChopItems':'砍伐','SeedDropItems':'种子掉落'}[field]]
                if row.get('ForStump')is not None:conditions.append('仅树桩。'if row['ForStump']else'仅非树桩。')
                if row.get('MinSize')is not None:conditions.append('最低原生成长阶段：'+str(row['MinSize']))
                if row.get('MaxSize')is not None:conditions.append('最高原生成长阶段：'+str(row['MaxSize']))
                resolved_ids=None
                if row.get('ItemId')=='PREVIOUS_OUTPUT_ID':
                    resolved_ids=sorted({qid(other['ItemId'])for other in raw.get('TapItems')or[]if other.get('ItemId')and other['ItemId'].removeprefix('(O)')in objects})
                    notes.append('实际沿用上一份产物；所列候选仅为本树种已收录路径可产生的前产物，不会同时生成这些物品。')
                if str(row.get('ItemId','')).startswith('(H)'):
                    minimum,maximum=spawn_stack_bounds(row.get('MinStack',-1),row.get('MaxStack',-1),is_recipe=bool(row.get('IsRecipe')),original_stack=1)
                    plant['notes'].append('另有原生帽类掉落'+row['ItemId']+'：'+format(row.get('Chance',1),'.4%')+'单次规则概率，数量'+str(minimum)+'–'+str(maximum)+'；'+'；'.join(conditions)+'。此处尚未展开其装备详情。')
                production(plant,field,row,refs,seasons=list(SEASONS)if row.get('Season')is None else _seasons(row['Season']),interval=row.get('DaysUntilReady')if field=='TapItems'else None,
                    conditions=conditions,notes=notes,quality='按原生产物字段与修饰器生成。',resolved_ids=resolved_ids)
        plants.append(plant)
    ids=[plant['id']for plant in plants]
    if len(ids)!=len(set(ids)):raise ValueError('Native plant identity collision')
    items=[]
    for item in sorted(wanted):
        native=item[3:];obj=objects[native];annual=crop_items.get(native);spawned=forage_items.get(native)
        values=[evaluate_item(item,obj,quality,buff_definitions=sources['assets']['Data/Buffs'],extension=sources['assets'].get('spacechase0.SpaceCore/ObjectExtensionData',{}).get(native))for quality in QUALITIES]
        category=0 if spawned and obj['Category']==-79 and not annual else obj['Category']
        prices={key:[sale_price(native,category,obj['Price'],mode,quality,bear=bear)for quality in QUALITIES]for key,mode,bear in [('none','none',False),('tiller','nonartisan',False),('bear','none',True),('tillerBear','nonartisan',True)]}
        if annual:prices.update(none=annual['prices'][0],tiller=annual['prices'][1])
        if spawned and not annual:prices=copy.deepcopy(spawned['prices'])
        memberships=[]
        for kind,member in [('flower',obj.get('Category')==-80),('herb','herb_item'in(obj.get('ContextTags')or[]))]:
            if member:memberships.extend(_membership(native,kind,objects,owners,profile,source_root,sources))
        summary=None
        if annual:
            summary=dict(plantings=[dict(id=row['id'],seedId=qid(row['seed']['id']),name=row['seed']['name'],seasons=row['seasons'],special=row['special'],growthDays=row['growthDays'],growth=copy.deepcopy(row['growth']),regrowDays=row['regrowDays'],sickle=row['sickle'],trellis=row['trellis'],harvestExperience=row['harvestExperience'])for row in annual['plantings']])
        buffs=[dict(id=row['effectInstanceId'],label=names[item],attributes=row['attributes'],duration=row['duration'],regen=row['regen'],isDebuff=row['isDebuff'])for row in values[0]['buffs']]
        items.append(dict(id=item,name=names[item],en=obj['Name']if obj['Name']!=native else None,contentPack=owners[native],icon=icons.get(item),
            description=object_display_text(item,localizer.resolve(obj.get('Description')or''),description=True),categoryId=obj['Category'],memberships=memberships,base=obj['Price'],prices=prices,
            restoration={key:[row[key]for row in values]for key in ('energy','health')}if obj.get('Edibility',-300)>-300 else None,buffs=buffs,annual=summary,
            forage=dict(sources=[dict(id=row['id'],seasons=list(row['seasons']),special=row['special'],requires=list(row['contentPacks']),sourceRefs=list(row['sourceRefs']))for row in spawned['sources']])if spawned else None,
            producerIds=list(dict.fromkeys(producers.get(item,[]))),detail=dict(kind='crop'if annual else'forage'if spawned else'plant-item',id=item),
            sourceRefs=[source_ref(sources,'Data/Objects',native)]))
    return dict(profile=profile,provenance={key:provenance[key]for key in ('sourceId','gameVersion')},contentPacks=packs,fertilizers=copy.deepcopy(crops['fertilizers']),
        items=items,plants=plants,coverage=dict(kind='partial',notes=['花按原生Category=-80、草药按herb_item证据列出；年度摘要直接消费同批作物事实。',
            '普通野树资料为同版原生资产及五个分别声明的完整新增定义，不是任意Mod组合的最终运行合并结果。',
            '未收录种植或获取资料不表示无法种植或无法获取。','树液间隔为基础日历日；完整条件分支与随机概率分开呈现，不保证每日固定产量。'],
            sourceRefs=[NATIVE,'2026-10-03-woody-acquisition:Game_FruitTree.cs',prefix+'furyx639.CustomBush_Data.json'] ))
