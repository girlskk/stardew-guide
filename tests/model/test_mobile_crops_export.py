"""Native annual-crop projection contract and independent numeric regressions."""
from __future__ import annotations

import copy
from pathlib import Path
import sys
import unittest

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / 'pipeline/src'))
from stardew_guide.data.mobile_crops import project
from stardew_guide.domain.crops.harvest import farming_experience
from stardew_guide.data.mobile_seed_acquisition import declared_shop_dependencies, price_for_route, project_offers
from stardew_guide.data.source_json import read_source_json


class Localizer:
    strings = {}

    def asset_label(self, asset, key):
        return key

    def references(self, *args, **kwargs):
        return []

    def resolve(self, value):
        return value


class CropProjectionTests(unittest.TestCase):
    def inputs(self):
        objects = {
            '454': dict(Name='Ancient Fruit', DisplayName='上古水果', Description='原生说明',
                        Category=-79, Price=550, Edibility=-300),
            '499': dict(Name='Ancient Seeds', DisplayName='上古种子', Description='种子说明',
                        Category=-74, Price=30, Edibility=-300),
            'another-seed': dict(Name='Another Seed', DisplayName='另一种子', Description='另一说明',
                                 Category=-74, Price=10, Edibility=-300),
        }
        for identity, name in [('368', 'Basic Fertilizer'), ('369', 'Quality Fertilizer'),
                ('919', 'Deluxe Fertilizer'), ('370', 'Basic Retaining Soil'),
                ('371', 'Quality Retaining Soil'), ('920', 'Deluxe Retaining Soil'),
                ('465', 'Speed-Gro'), ('466', 'Deluxe Speed-Gro'), ('918', 'Hyper Speed-Gro')]:
            objects[identity] = dict(Name=name, DisplayName='土壤' + identity,
                                    Category=-19, Price=0, Edibility=-300)
        crop = dict(Seasons=['spring', 'summer', 'fall'], DaysInPhase=[2,7,7,7,5],
                    RegrowDays=7, HarvestItemId='454', IsRaised=False, HarvestMethod='Grab')
        extracted = dict(objects=objects, crops={'499': crop, 'another-seed': dict(crop, Seasons=['winter'])}, extras={})
        return dict(profile='vanilla', provenance=dict(sourceId='native-test', gameVersion='1.6.15'),
            packs=[], extracted=extracted,
            sources=dict(profile='vanilla', localizer=Localizer(), assets={'Data/Buffs': {}}, vanilla={}, mods=[]),
            owners={native:'V' for native in objects},
            icons={native:'crops/vanilla/'+native+'.png' for native in objects},
            acquisition={seed:dict(coverage='unknown',offers=[],methods=[]) for seed in extracted['crops']},
            cultivation={(seed,'normal'):dict(notes=[],sources=['native-crop#'+seed]) for seed in extracted['crops']})

    def test_native_harvest_identity_groups_distinct_seeds_and_keeps_seasons(self):
        output = project(**self.inputs())
        self.assertEqual(len(output['crops']), 1)
        crop = output['crops'][0]
        self.assertEqual(crop['id'], '454')
        self.assertEqual([row['seed']['id'] for row in crop['plantings']], ['499', 'another-seed'])
        self.assertEqual(crop['plantings'][1]['seasons'], ['winter'])
        self.assertEqual(crop['plantings'][0]['id'], '["crop-harvest","499","normal","454"]')

    def test_native_price_rounding_and_agriculturist_are_not_screenshot_values(self):
        crop = project(**self.inputs())['crops'][0]
        self.assertEqual(crop['prices'], [[550,687,825,1100],[605,755,907,1210]])
        self.assertEqual(crop['plantings'][0]['growthDays'], 28)
        self.assertNotIn('agriculturistGrowthDays', crop['plantings'][0])
        self.assertEqual(crop['plantings'][0]['growth']['cells'][2], [25, 1])
        self.assertEqual(crop['plantings'][0]['growth']['cells'][3], [25, 1])
        self.assertEqual(crop['plantings'][0]['regrowDays'], 7)

    def test_all_nine_native_soils_map_to_four_growth_scenarios(self):
        profile = project(**self.inputs())
        self.assertEqual([(row['id'], row['speedScenarioId']) for row in profile['fertilizers']],
            [('none','none'),('368','none'),('369','none'),('919','none'),
             ('370','none'),('371','none'),('920','none'),
             ('465','465'),('466','466'),('918','918')])
        self.assertEqual(profile['fertilizers'][0]['name'], '不施肥')
        for row in profile['fertilizers'][1:]:
            self.assertEqual(row['name'], '土壤' + row['id'])
            self.assertIn('2026-10-02:vanilla/Data_Objects.json#' + row['id'], row['sourceRefs'])
        self.assertNotIn('805', [row['id'] for row in profile['fertilizers']])
        planting = profile['crops'][0]['plantings'][0]
        self.assertIn('data_sources/semantic-evidence/game/HoeDirt.Paddy.cs#applySpeedIncreases',
                      planting['sourceRefs'])

    def test_seed_details_use_the_native_seed_object_not_the_harvest_value(self):
        seed = project(**self.inputs())['crops'][0]['plantings'][0]['seed']
        self.assertEqual(seed['id'], '499')
        self.assertNotIn('base', seed)
        self.assertEqual(seed['acquisition']['coverage'], 'unknown')
        self.assertEqual(seed['description'], '种子说明')
        self.assertEqual(seed['sourceRefs'], ['2026-10-02:vanilla/Data_Objects.json#499'])

    def test_known_manual_farming_xp_and_partial_uses(self):
        crop = project(**self.inputs())['crops'][0]
        self.assertEqual(crop['plantings'][0]['harvestExperience'], 38)
        self.assertIsNone(crop['restoration'])
        self.assertEqual(crop['usesCoverage'], 'partial')

    def test_native_manual_harvest_xp_and_uncertain_overrides_are_distinct(self):
        self.assertEqual(farming_experience(550, harvest_method=0), 38)
        self.assertEqual(farming_experience(25, harvest_method='Grab'), 6)
        self.assertEqual(farming_experience(25, harvest_method=1), 6)
        self.assertEqual(farming_experience(0, harvest_method='Scythe'), 0)
        self.assertEqual(farming_experience(550, harvest_method=0, junimo=True), 0)
        self.assertIsNone(farming_experience(550, harvest_method='unknown'))
        source = self.inputs()
        source['extracted']['extras']['499'] = {'YieldOverrides': {'4': {}}}
        crop = project(**source)['crops'][0]
        self.assertIsNone(next(row for row in crop['plantings'] if row['seed']['id'] == '499')['harvestExperience'])

    def test_native_sunflower_seed_transformation_precedes_farming_xp(self):
        source = self.inputs()
        source['extracted']['objects']['421'] = dict(Name='Sunflower', DisplayName='向日葵',
            Description='花', Category=-80, Price=80, Edibility=18)
        source['extracted']['objects']['431'] = dict(Name='Sunflower Seeds', DisplayName='向日葵种子',
            Description='种子', Category=-74, Price=20, Edibility=-300)
        source['extracted']['crops'] = {'431': dict(source['extracted']['crops']['499'], HarvestItemId='421')}
        source['acquisition']['431'] = dict(coverage='unknown',offers=[],methods=[])
        source['cultivation'] = {('431','normal'):dict(notes=[],sources=['native-crop#431'])}
        source['owners'].update({'421':'V','431':'V'})
        source['icons'].update({'421':'crops/vanilla/421.png','431':'crops/vanilla/431.png'})
        self.assertEqual(project(**source)['crops'][0]['plantings'][0]['harvestExperience'], 5)

    def test_native_signed_restoration_and_edibility(self):
        inputs = self.inputs()
        inputs['extracted']['objects']['454']['Edibility'] = -10
        crop = project(**inputs)['crops'][0]
        self.assertEqual(crop['restoration'], dict(energy=[-25,-35,-45,-65], health=[0,0,0,0]))

    def test_display_names_never_determine_identity_or_mutate_source(self):
        inputs = self.inputs()
        before = copy.deepcopy(inputs['extracted'])
        first = project(**inputs)['crops'][0]
        self.assertEqual(inputs['extracted'], before)
        inputs['extracted']['objects']['454']['DisplayName'] = '改名后'
        second = project(**inputs)['crops'][0]
        self.assertEqual(first['id'], second['id'])
        self.assertEqual(first['plantings'][0]['id'], second['plantings'][0]['id'])
        self.assertNotEqual(first['name'], second['name'])

    def test_recipe_category_is_native_and_missing_quantity_is_not_a_valid_use(self):
        inputs = self.inputs()
        objects = inputs['extracted']['objects']
        objects['1'] = dict(Name='Soup', DisplayName='汤', Category=-7, Price=100, Edibility=10)
        inputs['owners']['1'] = 'V'
        inputs['sources']['assets']['Data/CookingRecipes'] = {'soup':'-79 1/1/1 1/none/', 'invalid':'454/1/1 1/none/'}
        inputs['sources']['entries'] = {('vanilla','Data/CookingRecipes'):dict(profile='vanilla',id='Data/CookingRecipes')}
        uses = project(**inputs)['crops'][0]['uses']
        self.assertEqual(len(uses), 1)
        self.assertEqual(uses[0]['id'], '["crop-use","cooking","soup","454"]')
        self.assertEqual(uses[0]['label'], '汤')

    def test_quest_links_native_target_and_keeps_dependency_scope(self):
        inputs = self.inputs()
        inputs['quests'] = [('quest-1', ['ItemDelivery','name','','','Npc (O)454'],
            ['ItemDelivery','任务','','交付作物'], ['native-quests#quest-1'], dict(requires=['V','SVE'],excludes=[]))]
        uses = project(**inputs)['crops'][0]['uses']
        self.assertEqual(uses[0]['kind'], 'quest')
        self.assertEqual(uses[0]['contentPacks'], ['SVE','V'])
        self.assertEqual(uses[0]['label'], '任务：交付作物')

    def offer_inputs(self):
        entry = dict(Id='(O)472', ItemId='(O)472', Price=-1, UseObjectDataPrice=False,
                     PriceModifiers=None, IgnoreShopPriceModifiers=False)
        shop = dict(Items=[entry], PriceModifiers=None, Owners=[])
        offer = dict(shopId='SeedShop', rule='(O)472', price=20, condition='SEASON spring',
                     limited=False, trade=False, festival=False)
        return ('472', [offer]), dict(objects={'472':dict(Name='Parsnip Seeds',DisplayName='防风草种子',Price=10)},
            shops={'SeedShop':shop}, vanilla_shops={'SeedShop':shop}, localizer=Localizer(),
            owners={'472':'V'}, claims=({}, {}, {}, {}), profile='vanilla')

    def test_seed_gold_quotes_use_shop_prices_not_seed_sale_and_keep_conditions(self):
        arguments, context = self.offer_inputs()
        records = project_offers(*arguments, **context)
        self.assertEqual(records[0]['price'], 20)
        self.assertNotEqual(records[0]['price'], context['objects']['472']['Price'])
        self.assertEqual(records[0]['conditions'], ['出售季节：春季'])
        self.assertEqual(records[0]['contentPacks'], ['V'])

    def test_joja_membership_quotes_are_both_explicit_not_an_unlock_assumption(self):
        arguments, context = self.offer_inputs()
        context['shops']['Joja'] = dict(context['shops'].pop('SeedShop'), PriceModifiers=[dict(
            Id='NonMemberMarkup', Condition='!PLAYER_HAS_MAIL Current JojaMember',
            Modification=2, Amount=1.25)])
        context['vanilla_shops'] = context['shops']
        arguments[1][0].update(shopId='Joja',price=None)
        records = project_offers(*arguments, **context)
        self.assertEqual([row['price'] for row in records], [25,20])
        self.assertIn('非Joja会员报价。', records[0]['conditions'])
        self.assertIn('Joja会员报价。', records[1]['conditions'])
        self.assertNotEqual(records[0]['id'], records[1]['id'])

    def test_sve_native_joja_routes_resolve_regular_warehouse_and_festival_prices(self):
        source = WORK / 'data_sources/2026-10-02'
        shops = read_source_json(source / 'runtime/Data_Shops.json')
        vanilla_shops = read_source_json(source / 'vanilla/Data_Shops.json')
        objects = read_source_json(source / 'runtime/Data_Objects.json')
        claims = declared_shop_dependencies(WORK)
        entries = [row for row in shops['Joja']['Items'] if row.get('ItemId') == '(O)472']
        found = [dict(shopId='Joja',rule=row['Id'],price=None,condition=row['Condition'],
                      limited=False,trade=False,festival=False) for row in entries]
        records = project_offers('472', found, objects=objects, shops=shops, vanilla_shops=vanilla_shops,
            localizer=Localizer(), owners={'472':'V'}, claims=claims, profile='modded')
        self.assertEqual([row['price'] for row in records], [18,18,14])
        self.assertTrue(all(row['contentPacks'] == ['SVE','V'] for row in records))
        self.assertIn('出售季节：春季', records[0]['conditions'])
        self.assertIn('Joja仓库竣工剧情（事件502261）前购买。', records[0]['conditions'])
        self.assertIn('Joja仓库竣工剧情（事件502261）后购买。', records[1]['conditions'])
        self.assertIn('仅Joja日购买。', records[2]['conditions'])
        self.assertEqual(len({row['id'] for row in records}), 3)
        self.assertTrue(all(any(ref.endswith('code/Shops/vanilla/Joja.json') for ref in row['sourceRefs'])
                            for row in records))
        # This same asset expressly exempts sunflower seeds from both discounts.
        sunflowers = [row for row in shops['Joja']['Items'] if row.get('ItemId') == '(O)431']
        self.assertEqual([price_for_route(row['Price'],row,shops['Joja'],row['Condition'])
                          for row in sunflowers], [180,180,180])

    def test_route_price_needs_exact_guarantees_and_preserves_native_rounding(self):
        query = 'IS_PASSIVE_FESTIVAL_TODAY native.festival'
        shop = dict(PriceModifiers=[dict(Condition=query,Modification='Multiply',Amount=.7),
                                   dict(Condition='!'+query,Modification='Multiply',Amount=.9)])
        self.assertEqual(price_for_route(25, {}, shop, query), 17)
        self.assertEqual(price_for_route(25, {}, shop, 'SEASON Spring, !'+query), 22)
        self.assertIsNone(price_for_route(25, {}, shop, 'SEASON Spring'))
        self.assertEqual(price_for_route(25, {'IgnoreShopPriceModifiers':True}, shop, ''), 25)
        unknown_item = dict(PriceModifiers=[dict(Condition='YEAR 2',Modification='Multiply',Amount=.5)])
        self.assertIsNone(price_for_route(25, unknown_item, shop, query))

    def test_unknown_random_and_barter_are_not_fabricated_gold_prices(self):
        arguments, context = self.offer_inputs()
        arguments[1][0].update(price=None,limited=True,condition='RANDOM 0.5')
        record = project_offers(*arguments, **context)[0]
        self.assertIsNone(record['price'])
        self.assertIsNone(record['priceRange'])
        self.assertTrue(record['limited'])
        context['objects']['310'] = dict(Name='Pine Cone', DisplayName='松果',Price=5)
        context['owners']['310'] = 'V'
        context['shops']['SeedShop']['Items'][0].update(TradeItemId='(O)310',TradeItemAmount=2)
        arguments[1][0].update(trade=True,price=10)
        record = project_offers(*arguments, **context)[0]
        self.assertEqual(record['kind'], 'trade')
        self.assertIsNone(record['price'])
        self.assertEqual(record['trade'], dict(id='310',name='松果',amount=2))

    def test_vanilla_seed_in_mod_shop_retains_shop_dependency_and_unknown_creation_is_omitted(self):
        arguments, context = self.offer_inputs()
        context['vanilla_shops'] = {}
        context['claims'] = ({'SeedShop':{'SVE'}}, {}, {}, {})
        record = project_offers(*arguments, **context)[0]
        self.assertEqual(record['contentPacks'], ['SVE','V'])
        context['claims'] = ({}, {}, {}, {})
        self.assertEqual(project_offers(*arguments, **context), [])


if __name__ == '__main__':
    unittest.main()
