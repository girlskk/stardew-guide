"""Independent native witnesses for the nine previously partial devices."""
from copy import deepcopy
import json
from pathlib import Path
import re
import sys
import unittest

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK), str(WORK / 'pipeline/src')]
import stardew_guide.data.device_acquisition as acquisition
from stardew_guide.data.guide_context import asset


class NativeDeviceLearning(unittest.TestCase):
    def test_eight_real_learning_paths_preserve_the_native_recipe_tokens(self):
        expected = {'13': ('Furnace', 'event', 'l 2'), '163': ('Cask', 'house-upgrade', 'null'),
                    '182': ('Geode Crusher', 'special-order', 'null'), '231': ('Solar Panel', 'special-order', 'null'),
                    '90': ('Bone Mill', 'special-order', 'null'), '254': ('Ostrich Incubator', 'event', 'null'),
                    'Anvil': ('Anvil', 'mastery', 'l 2'), 'HeavyFurnace': ('Heavy Furnace', 'mastery', 'l 2')}
        data = {'objects': {key: {'name': key} for key in asset('Data/Objects')},
                'machines': {key: [key] for key in asset('Data/BigCraftables')}}
        recipes = acquisition._recipes(); before = deepcopy(recipes)
        result = acquisition._native_recipe_acquisitions(set(expected), recipes, data)
        self.assertEqual(set(result), set(expected))
        for machine, (recipe, kind, native) in expected.items():
            current = result[machine]['recipeUnlocks'][recipe]
            self.assertEqual(set(current), {'kind', 'label', 'sourceRefs'})
            self.assertEqual(current['kind'], kind)
            self.assertTrue(current['label'] and current['sourceRefs'])
            self.assertEqual(next(row['unlock'] for row in recipes[machine] if row['key'] == recipe), native)
        self.assertEqual(recipes, before)
        for machine, mail in [('182', 'ClintReward'), ('231', 'carolineSO'), ('90', 'guntherBones')]:
            self.assertTrue(any(ref.endswith('Data_mail.json#'+mail) for ref in result[machine]['sources']))
        self.assertTrue(any(ref.endswith('Strings_Locations.json#FieldOfficeFinale') for ref in result['254']['sources']))
        damaged = deepcopy(recipes); damaged['13'][0]['unlock'] = 'Mining 2'
        with self.assertRaisesRegex(ValueError, 'special recipe token'):
            acquisition._native_recipe_acquisitions({'13'}, damaged, data)

    def test_wood_chipper_base_price_fallback_has_exact_native_scope(self):
        offer = {'ItemId': '(BC)211', 'Price': -1, 'Quality': -1, 'UseObjectDataPrice': False}
        shop = {'Currency': 0, 'PriceModifiers': None, 'ApplyProfitMargins': None}
        value, refs = acquisition.wood_chipper_quote(offer, shop, {'211': {'Price': 500}})
        self.assertEqual(value, 1000)
        self.assertTrue(any(ref.endswith('Data_BigCraftables.json#211') for ref in refs))
        self.assertTrue(any(ref.endswith('#StardewValley.Internal.ShopBuilder::GetBasePrice') for ref in refs))
        self.assertTrue(any(ref.endswith('Object.cs#salePrice') for ref in refs))
        for fields in ({'ItemId':'(BC)13'}, {'Quality':2}, {'UseObjectDataPrice':True}, {'Price':200}):
            with self.subTest(fields=fields), self.assertRaisesRegex(ValueError, 'price scope'):
                acquisition.wood_chipper_quote({**offer, **fields}, shop, {'211': {'Price': 500}})

    def test_captured_farmer_skill_switch_proves_native_indices(self):
        document = json.loads((WORK/'data_sources/equipment-acquisition-2026-11-01/semantic-rules.json').read_text(encoding='utf-8'))
        method = next(row for row in document['methods'] if row['id'] == 'StardewValley.Farmer::GetUnmodifiedSkillLevel')
        instructions = method['instructions']; by_offset = {row['offset']: index for index,row in enumerate(instructions)}
        branch = next(row for row in instructions if row['opcode'] == 'switch')
        offsets = [int(value,16) for value in re.findall(r'IL_([0-9a-fA-F]+):', branch['operand'])]
        for native, field in enumerate(('farmingLevel','fishingLevel','foragingLevel','miningLevel','combatLevel')):
            load = instructions[by_offset[offsets[native]]+1]
            self.assertEqual(load['opcode'], 'ldfld')
            self.assertTrue(load['operand'].endswith('::'+field))


if __name__ == '__main__':
    unittest.main()
