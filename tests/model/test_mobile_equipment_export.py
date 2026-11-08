"""Native equipment identity, numeric semantics, coverage and source projection."""
from __future__ import annotations

import base64
import json
from pathlib import Path
import sys
import unittest

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / 'pipeline/src'))
from stardew_guide.data.combat_equipment import build
from stardew_guide.data.combat_rules import build as build_combat_rules
from stardew_guide.data.mobile_equipment import native_definitions, project, trinket_english, trinket_source_evidence
from stardew_guide.domain.combat.equipment_values import weapon_level, weapon_display


class EquipmentExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.facts, cls.profiles, cls.definitions = {}, {}, {}
        root = WORK / 'data_sources/combat-2026-10-25'
        for profile in ('vanilla', 'modded'):
            facts = build(root, profile)
            definitions = native_definitions(root, profile, facts['equipment'])
            cls.facts[profile] = facts
            cls.definitions[profile] = definitions
            rules = build_combat_rules(root, profile, facts['items'])
            cls.profiles[profile] = project(profile=profile,
                provenance=dict(sourceId='2026-10-02', gameVersion='1.6.15.24356'), packs=[],
                facts=facts, definitions=definitions, icons={},
                operations=rules['operations'], drops=rules['drops'],
                english_names=trinket_english(WORK, profile), trinket_sources=trinket_source_evidence(WORK))

    def item(self, qid, profile='vanilla'):
        return next(row for row in self.profiles[profile]['items'] if row['id'] == qid)

    def test_all_public_equipment_and_qualified_identity_survive(self):
        for profile in ('vanilla', 'modded'):
            actual = self.profiles[profile]['items']
            self.assertEqual({row['id'] for row in actual}, {row['id'] for row in self.facts[profile]['equipment']})
            self.assertEqual(len(actual), len({row['id'] for row in actual}))
            self.assertTrue(all(row['id'].split(')')[0] in {'(W', '(O', '(B', '(H', '(S', '(P', '(TR'} for row in actual))
            self.assertIn('hat', {row['kind'] for row in actual})
            self.assertIn('clothing', {row['kind'] for row in actual})
        self.assertEqual(self.item('(W)47')['kind'], 'other')
        self.assertEqual(self.item('(W)32')['kind'], 'slingshot')
        self.assertIn('shield', {row['kind'] for row in self.profiles['modded']['items']})

    def test_level_uses_native_float32_and_store_half_price(self):
        infinity = self.item('(W)62')
        self.assertEqual(infinity['level'], 17)
        self.assertEqual(infinity['sale'], dict(status='known', price=850))
        # .02 is stored as float32 below the double literal .02: the engine
        # truncates this component before defense adds its separate term.
        native = next(row for row in self.facts['vanilla']['equipment'] if row['id'] == '(W)62')
        self.assertEqual(weapon_level(native['id'], native['stats'], precision=native['nativeFields']['Precision'], weapon_type=native['weaponType']), 17)
        cat = self.item('(W)65')
        self.assertEqual((cat['level'], cat['sale']['price']), (4, 200))
        self.assertEqual(self.item('(W)47')['sale'], dict(status='known', price=0))

    def test_tooltip_points_are_distinct_from_raw_stats(self):
        cat = self.item('(W)65')
        self.assertEqual(cat['stats']['speed'], 8)
        self.assertEqual(cat['displayStats']['speed'], 4)
        self.assertEqual(cat['displayStats']['weight'], 2)
        self.assertEqual(cat['stats']['critChance'], .02)
        self.assertIsNone(self.item('(W)62')['displayStats']['weight'])
        # Club native default is speed -8 and weight1.5, omitted in tooltip.
        stats = dict(speed=-8, knockback=1.5, critChance=.02, critMultiplier=3)
        self.assertEqual(weapon_display(stats, 2), dict(speed=None, weight=None, critChanceBonus=None, critPowerBonus=None))
        self.assertIsNotNone(weapon_display(stats, 1)['critChanceBonus'])

    def test_no_nonweapon_damage_or_default_crit_fabricated(self):
        for qid in ('(B)504', '(O)517', '(W)32'):
            item = self.item(qid)
            self.assertIsNone(item['stats']['minDamage'])
            self.assertIsNone(item['stats']['critChance'])
            self.assertIsNone(item['level'])
        self.assertEqual(self.item('(B)504')['sale']['price'], 50)
        self.assertEqual(self.item('(H)0')['sale'], dict(status='unknown', price=None))

    def test_modification_and_effect_dependencies_remain_explicit(self):
        changed = self.item('(W)62', 'modded')
        self.assertEqual(changed['modifiedBy'], ['SVE'])
        self.assertNotEqual(changed['level'], self.item('(W)62')['level'])
        source = {row['id']: row for row in self.facts['modded']['equipment']}
        for item in self.profiles['modded']['items']:
            original = source[item['id']]
            self.assertEqual(item['modifiedBy'], original.get('modifiedBy', []))
            if item['kind'] == 'trinket':
                self.assertEqual(item['effects'], [])
                for effect in original['effects']:
                    self.assertTrue(set(effect.get('requires', [])) <= set(item['requires']))
                    if item['trinket']['slot'] == 'weapon-keychain':
                        self.assertTrue(set(effect['sourceRefs']) <= set(item['trinket']['usage'][0]['sourceRefs']))
                continue
            self.assertEqual({effect['id']: effect['requires'] for effect in item['effects']},
                {effect['id']: effect.get('requires', []) for effect in original['effects']})

    def test_quotes_require_actual_gold_purchase_not_recipe_or_exchange(self):
        rust = self.item('(W)0')
        self.assertTrue(any(entry['priceGold'] == 250 for entry in rust['acquisition']['entries']))
        infinity = self.item('(W)62')
        self.assertFalse(any(entry['priceGold'] is not None for entry in infinity['acquisition']['entries']))
        self.assertTrue(any('银河之魂' in entry['costText'] and '60火山晶石' in entry['conditionText']
                            for entry in infinity['acquisition']['entries']))
        cat = self.item('(W)65')
        self.assertTrue(any('遥远之石' in entry['costText'] for entry in cat['acquisition']['entries']))

    def test_semantic_sources_are_shared_without_losing_item_sources(self):
        for profile in self.profiles.values():
            self.assertIn('mobile.equipment.native#MeleeWeapon.getItemLevel', profile['coverage']['sourceRefs'])
            self.assertTrue(all(item['sourceRefs'] for item in profile['items']))
            self.assertTrue(any('商店接收' in note for note in profile['coverage']['notes']))

    def test_native_icons_match_exact_equipment_ids_and_sizes(self):
        evidence = json.loads((WORK / 'data_sources/mobile-equipment-icons-2026-11-08.json').read_text('utf8'))
        for profile in ('vanilla', 'modded'):
            icons = evidence['profiles'][profile]['items']
            self.assertEqual(set(icons), {row['id'] for row in self.facts[profile]['equipment']})
            for qid, icon in icons.items():
                png = base64.b64decode(icon['dataUrl'].split(',', 1)[1])
                expected = (8, 8) if qid.startswith('(S)') else (20, 20) if qid.startswith('(H)') else (16, 16)
                self.assertEqual(tuple(icon['sourceRect'][2:]), expected)
                self.assertEqual((int.from_bytes(png[16:20], 'big'), int.from_bytes(png[20:24], 'big')), expected)
                self.assertTrue(icon['sourceRefs'])


if __name__ == '__main__':
    unittest.main()
