"""Native own-item evidence regressions, independent of a report build."""
import json
from copy import deepcopy
from pathlib import Path
import subprocess
import sys
import unittest

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK / 'pipeline/src'), str(WORK / '.build/dependencies/pylibs')]
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.item_details import (build, crafting_learning, shop_dependencies,
    crafting_dependencies, TRIGGER_USE_ITEMS, validate_stardrop_consumption,
    validate_festival_and_tea_uses, golden_key_context)
from stardew_guide.data.cooking_acquisition import progress_flag_labels
from stardew_guide.data.semantic_evidence import read_semantic_text
from stardew_guide.data import cooking_inputs
from stardew_guide.render.cooking_model import scene_object_metadata, owner_pack, expand


class NativeItemDetails(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.facts = {}
        cls.sources = {}
        for profile in ('vanilla', 'modded'):
            sources = load(WORK, profile)
            internal = {entry['id'][3:] for entry in sources['internalItems']}
            objects = {native: value for native, value in sources['assets']['Data/Objects'].items() if native not in internal}
            names = {'(O)' + native: sources['localizer'].resolve(value.get('DisplayName') or value['Name']) for native, value in objects.items()}
            facts = build(sources, owners=cooking_inputs.object_owners(sources), names=names,
                tags={'(O)' + native: cooking_inputs.object_tags(native, value, sources['assets']['Data/Fish']) for native, value in objects.items()},
                scene_objects={'(O)' + native: scene_object_metadata(sources, native, value) for native, value in objects.items()},
                shop_dependencies=shop_dependencies(sources, owner_pack=owner_pack, expand=expand),
                recipe_dependencies=crafting_dependencies(sources, owner_pack=owner_pack, expand=expand))
            cls.facts[profile] = {item['id']: item for item in facts['items']}
            cls.sources[profile] = sources

    def test_native_scope_and_current_contract(self):
        for profile, facts in self.facts.items():
            source = self.sources[profile]
            internal = {entry['id'] for entry in source['internalItems']}
            self.assertEqual(set(facts), {'(O)' + native for native in source['assets']['Data/Objects']} - internal)
            script = "const fs=require('fs'),F=require('./web/pc/features/items/facts.js'),d=JSON.parse(fs.readFileSync(0,'utf8'));F.validate(d,{itemIds:new Set(d.items.map(v=>v.id)),sourceIds:new Set([...d.items.map(v=>v.contentPack),...d.items.flatMap(v=>v.effects.flatMap(e=>[...e.scope.requires,...e.scope.excludes]))]),requiredItems:d.items.map(v=>({id:v.id,scene:v.scene!==null,contentPack:v.contentPack}))});"
            result = subprocess.run(['node', '-e', script], cwd=WORK,
                input=json.dumps(dict(schemaVersion=1, items=list(facts.values()))), text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_magic_bait_item_bundle_and_recipe_are_distinct(self):
        for facts in self.facts.values():
            bait = facts['(O)908']
            self.assertEqual(bait['baseSalePrice'], 1)
            self.assertEqual([(value['tradeItemId'], value['tradeItemCount'], value['minCount']) for value in bait['shops'] if value['shopId'] == 'QiGemShop' and not value['isRecipe']], [('(O)858', 5, 20)])
            self.assertEqual([value['tradeItemCount'] for value in bait['shops'] if value['shopId'] == 'QiGemShop' and value['isRecipe']], [20])
            recipe = bait['crafting'][0]
            self.assertEqual(recipe['nativeRecipeId'], 'Magic Bait')
            self.assertEqual(recipe['outputCount'], 5)
            self.assertEqual([(value['itemIds'], value['count']) for value in recipe['ingredients']], [(['(O)909'], 1), (['(O)684'], 3)])
            self.assertEqual(recipe['learning'], [])
            self.assertTrue(any(effect['id'] == 'game.GameLocation.magic-bait' for effect in bait['effects']))

    def test_null_learning_never_means_initial(self):
        localizer = self.sources['vanilla']['localizer']
        self.assertIsNone(crafting_learning('null', localizer=localizer))
        self.assertIsNone(crafting_learning('', localizer=localizer))
        self.assertEqual(crafting_learning('default', localizer=localizer), '初始配方')
        self.assertEqual(crafting_learning('s Fishing 2', localizer=localizer), '钓鱼 2级')
        self.assertEqual(crafting_learning('Farming 1', localizer=localizer), '耕种 1级')

    def test_quality_retention_and_skill_books_are_different_rules(self):
        facts = self.facts['vanilla']
        self.assertEqual(facts['(O)368']['effects'][0]['facts'][0]['value'], 1)
        self.assertEqual(facts['(O)920']['effects'][0]['facts'][0]['value'], 100)
        skill = facts['(O)SkillBook_2']['effects'][0]['facts'][1]
        self.assertEqual((skill['label'], skill['value']), ('采集经验', 250))
        repeat = facts['(O)Book_Bombs']['effects'][0]['facts'][-1]
        self.assertEqual(repeat['value'], '采矿经验 +100')

    def test_native_quest_context_and_scene_appearance_are_not_shop_acquisition(self):
        for profile, facts in self.facts.items():
            axe = facts['(O)788']
            quest = next(effect for effect in axe['effects'] if effect['id'] == 'game.Quest:100')
            self.assertEqual(quest['title'], '任务资料')
            self.assertEqual(next(fact['value'] for fact in quest['facts'] if fact['id'] == 'recipient'), '罗宾')
            self.assertIsNone(axe['baseSalePrice'])
            twig = facts['(O)294']['scene']
            self.assertEqual(twig['toolIds'], ['Axe'])
            self.assertEqual(twig['appearance']['coverage'], 'known')
            self.assertEqual(twig['appearance']['methodIds'], ['spawn'])
            mineral = facts['(O)380']
            self.assertTrue(any(effect['id'] == 'game.GameLocation.breakStone' for effect in mineral['effects']))

    def test_quest_current_full_and_partial_scopes_select_one_position(self):
        script = r"""
const fs=require('fs'),assert=require('assert/strict'),Input=require('./web/pc/contracts/effective-input.js'),Content=require('./web/pc/features/cooking/content-model.js'),rows=JSON.parse(fs.readFileSync(0,'utf8'));
function fixture(profile,row){return {schemaVersion:13,profile,source:{},labels:{healthRegen:'生命',energyRegen:'体力',qualities:{'0':'普通','1':'银星','2':'金星','4':'铱星'}},attributes:[],kinds:[],sources:[{id:'V',label:'原版'},...profile==='modded'?[{id:'SVE',label:'SVE'}]:[]],items:[],detailItems:[],internalItems:[],recipes:[],unlocks:[],acquisition:[],ingredientConditions:[],flavorRules:[],issues:[],detailEventRules:{events:[],items:[]},itemEventRules:{},ingredientItems:[{id:row.id,name:'遗失的斧头',description:'任务物品',contentPack:'V',nativeType:'Quest',nativeCategory:0,sceneObject:null,sourceRefs:['native:788']}],ingredientSources:{},ingredientSourcePacks:profile==='modded'?['V','SVE']:['V'],itemFacts:{schemaVersion:1,items:[row]}}}
for(const [profile,packs,x,y]of [['vanilla',null,110,81],['modded',null,109,83],['modded',[],110,81],['modded',['SVE'],109,83]]){const data=fixture(profile,rows[profile]),resolved=Content.resolve(data,Input.create({environment:profile,contentPacks:packs})).facts.visibleData,quests=resolved.itemFacts.items[0].effects.filter(effect=>effect.id.startsWith('game.Quest:'));assert.equal(quests.length,1);const tile=quests[0].facts.find(fact=>fact.id==='tile').value;assert(tile.includes('X='+x)&&tile.includes('Y='+y),tile)}
"""
        result = subprocess.run(['node', '-e', script], cwd=WORK,
            input=json.dumps({profile: facts['(O)788'] for profile, facts in self.facts.items()}), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_current_common_scene_rules_and_mod_spawn_chain(self):
        for facts in self.facts.values():
            for native in ('2','95','843','25','816','817','818','PotOfGold'):
                self.assertEqual(facts['(O)' + native]['scene']['appearance']['coverage'], 'known', native)
            for native in ('0','75','76','77','452','750','792','793','794'):
                self.assertEqual(facts['(O)' + native]['scene']['appearance']['coverage'], 'not-assessed', native)
        self.assertEqual(self.facts['modded']['(O)DN.SnS_StygiumOreStone']['scene']['appearance']['coverage'], 'known')

    def test_existing_quest_objects_have_specific_native_purposes(self):
        for facts in self.facts.values():
            for native in ('71','742','864','865','866','867','868','869','870','875','876','791','897','GoldenBobber'):
                self.assertTrue(facts['(O)'+native]['effects'], native)
            shorts=facts['(O)71']['effects'][0]
            self.assertEqual(shorts['id'],'game.NPC.trimmed-shorts')
            self.assertEqual(shorts['facts'][0]['value'],'刘易斯')
            bracelet=facts['(O)742']['effects'][0]
            self.assertTrue(any('普通背包赠礼' in line for line in bracelet['paragraphs']))
            for native in range(864,870):
                effect=facts['(O)'+str(native)]['effects'][0]
                output=next(fact for fact in effect['facts'] if fact['id']=='output')
                self.assertEqual(output['itemId'],'(O)'+str(native+1))
                self.assertTrue(any('#Characters/Dialogue/' in ref for ref in effect['sourceRefs']))
            self.assertTrue(any('不能放入晶球粉碎机' in fact['value'] for effect in facts['(O)791']['effects'] for fact in effect['facts'] if isinstance(fact['value'],str)))
            for native,order,reward in [('875','Wizard',2500),('876','Wizard2',5000)]:
                effect=next(row for row in facts['(O)'+native]['effects'] if row['id']=='game.SpecialOrder:'+order)
                self.assertEqual(next(fact['value'] for fact in effect['facts'] if fact['id']=='money'),reward)
                self.assertFalse(any('结束' in text or '清理' in text for text in effect['paragraphs']))
            bobber=facts['(O)GoldenBobber']['effects'][0]
            self.assertEqual(next(fact['value'] for fact in bobber['facts'] if fact['id']=='time'),'沙漠节第3天')
            reward=next(fact for fact in bobber['facts'] if fact['id']=='reward')
            self.assertEqual(reward['itemId'],'(O)CalicoEgg')
            self.assertTrue(reward['value'].startswith('30 × '))
            self.assertFalse(any('永久' in text for text in bobber['paragraphs']))

    def test_mod_context_uses_real_tailoring_and_native_gift_allow_lists(self):
        facts=self.facts['modded']
        hat=facts['(O)EastScarp_Tristan_Oversized_Woolly_Hat']['effects'][0]
        self.assertEqual(hat['id'],'eastscarp.Tailoring:Lemurkat.TristanWoollyHat')
        self.assertEqual(next(fact['itemId'] for fact in hat['facts'] if fact['id']=='material'),'(O)440')
        self.assertEqual(next(fact['value'] for fact in hat['facts'] if fact['id']=='result'),'特里斯坦的羊毛帽')
        self.assertFalse(any('赠送' in text or '获得' in text for text in hat['paragraphs']))
        ring=facts['(O)EastScarp_Vintage_Ruby_Ring']['effects'][0]
        self.assertEqual(ring['id'],'eastscarp.Quest:5787_VintageRubyRing')
        self.assertEqual(next(fact['value'] for fact in ring['facts'] if fact['id']=='recipient'),'罗莎')
        for native,target in [('MadDog.HashtagBearFam_Teren_Book','特伦'),('MadDog.HashtagBearFam_KingoftheForest_Whiskey','西格')]:
            effect=facts['(O)'+native]['effects'][0]
            self.assertEqual(effect['facts'][0]['value'],target)
            self.assertTrue(all('ObjectExtensionData' in ref or 'Data/Characters' in ref for ref in effect['sourceRefs']))
            self.assertFalse(any('出货' in text for text in effect['paragraphs']))

    def test_fact_item_links_are_explicit_strict_and_render_once(self):
        script=r"""
const fs=require('fs'),assert=require('assert/strict'),F=require('./web/pc/features/items/facts.js'),data=JSON.parse(fs.readFileSync(0,'utf8')),options={itemIds:new Set(data.items.map(item=>item.id)),sourceIds:new Set(data.items.map(item=>item.contentPack)),requiredItems:data.items.map(item=>({id:item.id,scene:false,contentPack:item.contentPack}))};
F.validate(data,options);const projected=F.project(data,'(O)864',{lookup:id=>({name:id}),number:String,reference:{id:'(O)864'}}),fact=projected.sections[0].facts.find(fact=>fact.label==='换得物品');assert.deepEqual(fact.value,{type:'inline',tokens:[{type:'link',label:'下一件交换物',reference:{id:'(O)865'}}]});
const invalid=structuredClone(data);delete invalid.items[0].effects[0].facts[0].itemId;assert.throws(()=>F.validate(invalid,options),/explicit effect value/);const bad=structuredClone(data);bad.items[0].effects[0].facts[0].itemId='(O)missing';assert.throws(()=>F.validate(bad,options),/known own-fact item/);
"""
        item=dict(id='(O)864',contentPack='V',baseSalePrice=None,effects=[dict(id='native-exchange',title='任务交换',facts=[dict(id='output',label='换得物品',value='下一件交换物',unit=None,itemId='(O)865')],paragraphs=[],sourceRefs=['native:864'],scope=dict(requires=['V'],excludes=[]))],crafting=[],shops=[],rewards=[],scene=None,sourceRefs=['native:864'])
        target=dict(item,id='(O)865',effects=[],sourceRefs=['native:865'])
        result=subprocess.run(['node','-e',script],cwd=WORK,input=json.dumps(dict(schemaVersion=1,items=[item,target])),text=True,capture_output=True)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_current_native_special_item_use_and_duration(self):
        for profile, facts in self.facts.items():
            validate_stardrop_consumption(self.sources[profile])
            for native, rule in [('842', 'game.Object.journal-scrap'), ('915', 'game.Object.pressure-nozzle'),
                                 ('879', 'game.Object.monster-musk')]:
                self.assertTrue(any(row['id'] == rule for row in facts['(O)' + native]['effects']))
            nozzle = next(row for row in facts['(O)915']['effects'] if row['id'] == 'game.Object.pressure-nozzle')
            radius = next(row for row in nozzle['facts'] if row['id'] == 'radius')
            self.assertEqual((radius['value'], radius['unit']), (1, 'tiles'))
            musk = next(row for row in facts['(O)879']['effects'] if row['id'] == 'game.Object.monster-musk')
            self.assertEqual(next(row['value'] for row in musk['facts'] if row['id'] == 'duration'), 600)
            self.assertTrue(any('Data/Buffs#24' in ref for ref in musk['sourceRefs']))
            for native in ('MysteryBox', 'GoldenMysteryBox'):
                row = next(row for row in facts['(O)' + native]['effects'] if row['id'] == 'game.Utility.open-mystery-box:' + native)
                self.assertTrue(any('克林特' in fact['value'] for fact in row['facts'] if isinstance(fact['value'], str)))
                self.assertTrue(any('不能放入' in fact['value'] for fact in row['facts'] if isinstance(fact['value'], str)))

    def test_stardrop_evidence_guard_rejects_a_different_native_increment(self):
        evidence = deepcopy(self.sources['vanilla']['assets']['rules/consumption'])
        method = next(method for assembly in evidence['assemblies'] if assembly['id'] == 'game'
                      for method in assembly['methods']
                      if method['declaringType'] == 'StardewValley.Farmer' and method['name'] == 'doneEating')
        method['instructions'] = [line.replace('ldc.i4.s 34', 'ldc.i4.s 35') for line in method['instructions']]
        with self.assertRaisesRegex(ValueError, 'maximum \\+34'):
            validate_stardrop_consumption({'assets': {'rules/consumption': evidence}})

    def test_twenty_one_trigger_use_items_have_short_native_effects(self):
        self.assertEqual(len(TRIGGER_USE_ITEMS), 21)
        native = self.facts['modded']
        effects = {}
        for item_id in TRIGGER_USE_ITEMS:
            own = [row for row in native['(O)' + item_id]['effects'] if row['id'].startswith('["native-item-use",')]
            self.assertEqual(len(own), 1, item_id)
            effect = effects[item_id] = own[0]
            self.assertLessEqual(len(effect['facts']), 4)
            self.assertFalse(any(key in effect for key in ('rows', 'links', 'recipes', 'rewards')))
            self.assertTrue(any('ObjectExtensionData#' + item_id in ref for ref in effect['sourceRefs']))
            self.assertTrue(any('Data/TriggerActions#' in ref for ref in effect['sourceRefs']))
            self.assertTrue(all(fact['itemId'] is None for fact in effect['facts']))
        for native, count in [('TerenRecipes', 7), ('BearRecipes', 6), ('SondraRecipes', 5), ('GunnarRecipes', 6)]:
            self.assertEqual(next(row['value'] for row in effects['MadDog.HashtagBearFam_' + native]['facts'] if row['id'] == 'recipe-count'), count)
        self.assertEqual(next(row['value'] for row in effects['Cornucopia_RecipeinaBottle']['facts'] if row['id'] == 'recipe-count'), 45)
        self.assertTrue(any('返还' in text for text in effects['Cornucopia_RecipeinaBottle']['paragraphs']))
        self.assertTrue(any('移除' in row['value'] for row in effects['Cornucopia_PaperHat']['facts'] if row['id'] == 'consumption'))
        self.assertTrue(any('共6件' in row['value'] for row in effects['MadDog.HashtagBearFam_Adventurer_Cache']['facts'] if row['id'] == 'contents'))
        for suffix in ('SweetSensations', 'AroundTheWorld'):
            self.assertTrue(any('首次' in row['value'] for row in effects['Cornucopia_RecipeBook_' + suffix]['facts'] if row['id'] == 'consumption'))
        self.assertFalse(any(row['id'].startswith('["native-item-use",') for item in self.facts['vanilla'].values() for row in item['effects']))

    def test_own_shop_progress_uses_the_same_proved_order_and_sources(self):
        progress = progress_flag_labels(self.sources['modded'])['SophiaFairyGarden']
        shops = [shop for item in self.facts['modded'].values() for shop in item['shops']
                 if progress['label'] in shop['condition']]
        self.assertTrue(shops)
        for shop in shops:
            self.assertTrue(set(progress['sourceRefs']).issubset(shop['sourceRefs']))
            self.assertNotIn('SophiaFairyGarden', shop['condition'])

    def test_festival_currency_tag_and_tea_have_bounded_native_own_facts(self):
        rules = {'CalicoEgg': 'game.Shop.calico-egg-currency',
                 'TroutDerbyTag': 'game.FishingRod.trout-derby-tag',
                 'StardropTea': 'game.NPC.stardrop-tea-gift-limits'}
        for profile, facts in self.facts.items():
            effects = {}
            for native, rule in rules.items():
                matches = [effect for effect in facts['(O)' + native]['effects'] if effect['id'] == rule]
                self.assertEqual(len(matches), 1, (profile, native))
                effect = effects[native] = matches[0]
                self.assertLessEqual(len(effect['facts']), 4)
                self.assertFalse(any(key in effect for key in ('rows', 'rewards', 'recipes')))
                self.assertEqual(len({fact['id'] for fact in effect['facts']}), len(effect['facts']))
            currency = effects['CalicoEgg']
            self.assertEqual(len(currency['sourceRefs']), 1)
            self.assertTrue(currency['sourceRefs'][0].endswith('Data/Shops#DesertFestival_EggShop'))
            self.assertIn('沙漠节', currency['facts'][0]['value'])
            tag = effects['TroutDerbyTag']
            fields = {fact['id']: fact for fact in tag['facts']}
            self.assertEqual(fields['fish']['itemId'], '(O)138')
            self.assertEqual(fields['period']['value'], '夏季20—21日')
            self.assertEqual(fields['consumption']['value'], 1)
            self.assertTrue(any('鱼塘捕获不适用' in text for text in tag['paragraphs']))
            self.assertTrue(any('#doneHoldingFish' in ref for ref in tag['sourceRefs']))
            self.assertTrue(any('#answerDialogueAction:TroutDerbyBooth_Rewards' in ref for ref in tag['sourceRefs']))
            self.assertFalse(any(fact['id'] in {'probability', 'reward'} for fact in tag['facts']))
            tea = effects['StardropTea']
            fields = {fact['id']: fact for fact in tea['facts']}
            self.assertEqual(fields['consumption']['value'], 1)
            self.assertIn('不计入', fields['gift-limit']['value'])
            self.assertIn('每日／每周', fields['gift-limit']['value'])
            self.assertFalse(any(fact['id'] == 'friendship' for fact in tea['facts']))
            self.assertTrue(any('#tryToReceiveActiveObject:StardropTea' in ref for ref in tea['sourceRefs']))

    def test_festival_and_tea_guards_reject_changed_native_rules(self):
        source = self.sources['vanilla']
        semantics = {identity: read_semantic_text(WORK, identity) for identity in
                     ('game.fishing-rod', 'game.game-location', 'game.npc-item-exchange')}
        validate_festival_and_tea_uses(semantics, source['assets'])
        changes = [('game.fishing-rod', '!fromFishPond && ', ''),
                   ('game.fishing-rod', 'Game1.dayOfMonth <= 21', 'Game1.dayOfMonth <= 22'),
                   ('game.fishing-rod', 'whichFish.QualifiedItemId == "(O)138"', 'whichFish.QualifiedItemId == "(O)139"'),
                   ('game.game-location', 'ReduceId("TroutDerbyTag", 1)', 'ReduceId("TroutDerbyTag", 2)'),
                   ('game.npc-item-exchange', '|| who.ActiveObject.QualifiedItemId == "(O)StardropTea"', '|| false'),
                   ('game.npc-item-exchange', 'who.reduceActiveItemByOne()', 'keepActiveItem()')]
        for identity, before, after in changes:
            with self.subTest(identity=identity, before=before):
                self.assertIn(before, semantics[identity])
                changed = dict(semantics, **{identity: semantics[identity].replace(before, after)})
                with self.assertRaises(ValueError):
                    validate_festival_and_tea_uses(changed, source['assets'])
        shops = deepcopy(source['assets']['Data/Shops'])
        for row in shops['DesertFestival_EggShop']['Items']:
            if row.get('TradeItemId') in ('CalicoEgg', '(O)CalicoEgg'):
                row['TradeItemId'] = 'TroutDerbyTag'
        with self.assertRaisesRegex(ValueError, 'festival trade currency'):
            validate_festival_and_tea_uses(semantics, {'Data/Shops': shops})

    def test_golden_key_uses_only_two_current_native_rescue_branches(self):
        native = 'FlashShifter.StardewValleyExpandedCP_Golden_Key'
        self.assertNotIn('(O)' + native, self.facts['vanilla'])
        key = self.facts['modded']['(O)' + native]
        effect = next(row for row in key['effects'] if row['id'] == 'sve.Event:55134259')
        self.assertEqual(effect['scope'], {'requires': ['SVE'], 'excludes': []})
        self.assertEqual(effect['sourceRefs'], golden_key_context(self.sources['modded']))
        self.assertEqual(len(effect['sourceRefs']), 2)
        self.assertTrue(all('/Entries/55134259/' in ref and 'n HasDwarvishTranslationGuide' in ref
                            and 'i ' + native in ref for ref in effect['sourceRefs']))
        self.assertIn('钥匙', next(fact['value'] for fact in effect['facts'] if fact['id'] == 'consumption'))
        self.assertFalse(any(field in effect for field in ('rows', 'rewards', 'recipes')))
        source = next(row for row in self.sources['modded']['mods']
                      if row['modId'] == 'FlashShifter.StardewValleyExpandedCP'
                      and row['path'].endswith('/code/NPCs/asNPCs.json'))
        for remove in ('n HasDwarvishTranslationGuide', 'removeItem ' + native):
            changed = deepcopy(source)
            for change in changed['data']['Changes']:
                entries = change.get('Entries') or {}
                for identity, script in list(entries.items()):
                    if identity.startswith('55134259/'):
                        del entries[identity]
                        entries[identity.replace('/' + remove, '')] = script.replace(remove, 'keepKey')
            with self.subTest(remove=remove), self.assertRaisesRegex(ValueError, 'rescue prerequisites/consumption'):
                golden_key_context({'mods': [changed]})


if __name__ == '__main__':
    unittest.main()
