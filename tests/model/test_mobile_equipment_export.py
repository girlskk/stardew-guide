"""Native equipment identity, numeric semantics, coverage and source projection."""

from __future__ import annotations

import base64
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.combat_equipment import build
from stardew_guide.data.combat_rules import build as build_combat_rules
from stardew_guide.data.mobile_equipment import (
    acquisition_details,
    native_definitions,
    native_reward_acquisitions,
    project,
    trinket_english,
    trinket_source_evidence,
)
from stardew_guide.data.public_icons import collection, image, read_catalogue
from stardew_guide.domain.combat.equipment_values import weapon_display, weapon_level

WORK = Path(__file__).resolve().parents[2]


class EquipmentExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.facts, cls.profiles, cls.definitions = {}, {}, {}
        root = WORK / "data_sources"
        for profile in ("vanilla", "modded"):
            facts = build(root, profile)
            definitions = native_definitions(root, profile, facts["equipment"])
            cls.facts[profile] = facts
            cls.definitions[profile] = definitions
            rules = build_combat_rules(root, profile, facts["items"])
            cls.profiles[profile] = project(
                profile=profile,
                provenance=dict(sourceId="public-data", gameVersion="1.6.15.24356"),
                packs=[],
                facts=facts,
                definitions=definitions,
                icons={},
                operations=rules["operations"],
                drops=rules["drops"],
                monsters=rules["monsters"],
                locations=rules["locations"],
                slayer_rewards=rules["slayerRewards"],
                acquisition_details=acquisition_details(WORK, profile),
                native_rewards=native_reward_acquisitions(WORK, profile),
                english_names=trinket_english(WORK, profile),
                trinket_sources=trinket_source_evidence(WORK),
            )

    def item(self, qid, profile="vanilla"):
        return next(row for row in self.profiles[profile]["items"] if row["id"] == qid)

    def test_all_public_equipment_and_qualified_identity_survive(self):
        for profile in ("vanilla", "modded"):
            actual = self.profiles[profile]["items"]
            self.assertEqual(
                {row["id"] for row in actual},
                {row["id"] for row in self.facts[profile]["equipment"]},
            )
            self.assertEqual(len(actual), len({row["id"] for row in actual}))
            self.assertTrue(
                all(
                    row["id"].split(")")[0]
                    in {"(W", "(O", "(B", "(H", "(S", "(P", "(TR"}
                    for row in actual
                )
            )
            self.assertIn("hat", {row["kind"] for row in actual})
            self.assertIn("clothing", {row["kind"] for row in actual})
        self.assertEqual(self.item("(W)47")["kind"], "other")
        self.assertEqual(self.item("(W)32")["kind"], "slingshot")
        self.assertIn(
            "shield", {row["kind"] for row in self.profiles["modded"]["items"]}
        )

    def test_level_uses_native_float32_and_store_half_price(self):
        infinity = self.item("(W)62")
        self.assertEqual(infinity["level"], 17)
        self.assertEqual(infinity["sale"], dict(status="known", price=850))
        # .02 is stored as float32 below the double literal .02: the engine
        # truncates this component before defense adds its separate term.
        native = next(
            row for row in self.facts["vanilla"]["equipment"] if row["id"] == "(W)62"
        )
        self.assertEqual(
            weapon_level(
                native["id"],
                native["stats"],
                precision=native["nativeFields"]["Precision"],
                weapon_type=native["weaponType"],
            ),
            17,
        )
        cat = self.item("(W)65")
        self.assertEqual((cat["level"], cat["sale"]["price"]), (4, 200))
        self.assertEqual(self.item("(W)47")["sale"], dict(status="known", price=0))

    def test_tooltip_points_are_distinct_from_raw_stats(self):
        cat = self.item("(W)65")
        self.assertEqual(cat["stats"]["speed"], 8)
        self.assertEqual(cat["displayStats"]["speed"], 4)
        self.assertEqual(cat["displayStats"]["weight"], 2)
        self.assertEqual(cat["stats"]["critChance"], 0.02)
        self.assertIsNone(self.item("(W)62")["displayStats"]["weight"])
        # Club native default is speed -8 and weight1.5, omitted in tooltip.
        stats = dict(speed=-8, knockback=1.5, critChance=0.02, critMultiplier=3)
        self.assertEqual(
            weapon_display(stats, 2),
            dict(speed=None, weight=None, critChanceBonus=None, critPowerBonus=None),
        )
        self.assertIsNotNone(weapon_display(stats, 1)["critChanceBonus"])

    def test_no_nonweapon_damage_or_default_crit_fabricated(self):
        for qid in ("(B)504", "(O)517", "(W)32"):
            item = self.item(qid)
            self.assertIsNone(item["stats"]["minDamage"])
            self.assertIsNone(item["stats"]["critChance"])
            self.assertIsNone(item["level"])
        self.assertEqual(self.item("(B)504")["sale"]["price"], 50)
        self.assertEqual(self.item("(H)0")["sale"], dict(status="unknown", price=None))

    def test_modification_and_effect_dependencies_remain_explicit(self):
        changed = self.item("(W)62", "modded")
        self.assertEqual(changed["modifiedBy"], ["SVE"])
        self.assertNotEqual(changed["level"], self.item("(W)62")["level"])
        source = {row["id"]: row for row in self.facts["modded"]["equipment"]}
        for item in self.profiles["modded"]["items"]:
            original = source[item["id"]]
            self.assertEqual(item["modifiedBy"], original.get("modifiedBy", []))
            if item["kind"] == "trinket":
                self.assertEqual(item["effects"], [])
                for effect in original["effects"]:
                    self.assertTrue(
                        set(effect.get("requires", [])) <= set(item["requires"])
                    )
                    if item["trinket"]["slot"] == "weapon-keychain":
                        self.assertTrue(
                            set(effect["sourceRefs"])
                            <= set(item["trinket"]["usage"][0]["sourceRefs"])
                        )
                continue
            self.assertEqual(
                {effect["id"]: effect["requires"] for effect in item["effects"]},
                {
                    effect["id"]: effect.get("requires", [])
                    for effect in original["effects"]
                },
            )

    def test_quotes_require_actual_gold_purchase_not_recipe_or_exchange(self):
        rust = self.item("(W)0")
        self.assertTrue(
            any(entry["priceGold"] == 250 for entry in rust["acquisition"]["entries"])
        )
        infinity = self.item("(W)62")
        self.assertFalse(
            any(
                entry["priceGold"] is not None
                for entry in infinity["acquisition"]["entries"]
            )
        )
        self.assertTrue(
            any(
                "银河之魂" in entry["costText"]
                and "60火山晶石" in entry["conditionText"]
                for entry in infinity["acquisition"]["entries"]
            )
        )
        cat = self.item("(W)65")
        self.assertTrue(
            any(
                "遥远之石" in entry["costText"]
                for entry in cat["acquisition"]["entries"]
            )
        )

    def test_semantic_sources_are_shared_without_losing_item_sources(self):
        for profile in self.profiles.values():
            self.assertIn(
                "evidence:equipment.native#MeleeWeapon.getItemLevel",
                profile["coverage"]["sourceRefs"],
            )
            self.assertTrue(all(item["sourceRefs"] for item in profile["items"]))
            self.assertTrue(
                any("商店接收" in note for note in profile["coverage"]["notes"])
            )

    def test_drops_and_slayer_rewards_are_actual_acquisition_channels(self):
        for qid, count in (
            ("(O)520", 1000),
            ("(O)526", 500),
            ("(W)13", 80),
            ("(O)810", 60),
        ):
            entries = self.item(qid)["acquisition"]["entries"]
            reward = next(
                entry for entry in entries if entry["id"].startswith("slayer-reward:")
            )
            self.assertIn(str(count) + "只", reward["conditionText"])
            self.assertIn("吉尔", reward["conditionText"])
        dark = self.item("(W)2")["acquisition"]["entries"]
        self.assertTrue(any("幽灵骷髅" in entry["label"] for entry in dark))
        yeti = self.item("(W)48")["acquisition"]["entries"]
        self.assertTrue(any("80–99层" in entry["conditionText"] for entry in yeti))
        self.assertEqual(len({entry["id"] for entry in yeti}), len(yeti))
        # Mod monster loot is an additional independent source of a vanilla
        # ring, not a new content dependency on the item or vanilla reward.
        crab = self.item("(O)810", "modded")
        source = next(
            entry
            for entry in crab["acquisition"]["entries"]
            if "Stygium Crab" in entry["id"]
        )
        self.assertEqual(source["requires"], ["ES", "SNS"])
        self.assertTrue(
            any(not entry["requires"] for entry in crab["acquisition"]["entries"])
        )
        self.assertNotIn("SNS", crab["requires"])

    def test_treble_cleaver_resolves_exact_native_event(self):
        item = self.item("(W)Rafseazz.RSVCP_Treble_Cleaver", "modded")
        entry = next(
            entry
            for entry in item["acquisition"]["entries"]
            if entry["id"] == "shop:RSVMysticFalls2:Rafseazz.RSVCP.LoveFallsItem20"
        )
        self.assertEqual(
            entry["conditionText"], "已完成俊的8心剧情（海滩谈心）；与俊的关系达到8心"
        )
        self.assertIn("灵魂精华 ×50", entry["costText"])
        self.assertTrue(any("/94620008/" in ref for ref in entry["sourceRefs"]))
        self.assertNotIn("待补充", entry["conditionText"])

    def test_known_equipment_sources_keep_materials_and_exact_bert_branches(self):
        entries = self.item("(H)57")["acquisition"]["entries"]
        firework = next(entry for entry in entries if "FromFireworks" in entry["id"])
        pizza = next(entry for entry in entries if "FromPizza" in entry["id"])
        self.assertIn("左槽：布料", firework["conditionText"])
        self.assertIn("烟花", firework["conditionText"])
        self.assertIn("披萨", pizza["conditionText"])
        ring = next(
            entry
            for entry in self.item("(O)527")["acquisition"]["entries"]
            if entry["id"] == "craft:Iridium Band"
        )
        self.assertIn("铱锭 ×5", ring["costText"])
        self.assertIn("虚空精华 ×50", ring["costText"])
        hat = next(
            entry
            for entry in self.item("(H)0")["acquisition"]["entries"]
            if "HatMouse" in entry["id"]
        )
        self.assertIn("成就「全套收集」", hat["conditionText"])
        self.assertIn("博物馆", hat["conditionText"])
        gambler = self.item("(W)Rafseazz.RSVCP_The_Green_Gambler", "modded")[
            "acquisition"
        ]["entries"]
        routes = [entry for entry in gambler if "FriendFallsItem" in entry["id"]]
        self.assertEqual(len(routes), 2)
        for branch, entry in zip(("周年晚餐", "出城约会"), routes):
            self.assertIn(branch, entry["conditionText"])
            self.assertIn("10心", entry["conditionText"])

    def test_bone_sword_chest_and_mystery_equipment_rewards(self):
        expected = {
            "(W)60",
            "(O)525",
            "(O)529",
            "(O)888",
            "(O)531",
            "(O)532",
            "(O)533",
            "(O)534",
            "(H)MysteryHat",
            "(S)MysteryShirt",
        }
        rewards = native_reward_acquisitions(WORK, "vanilla")
        self.assertEqual(
            {
                qid
                for qid, entries in rewards.items()
                if any("Utility." in entry["id"] for entry in entries)
            },
            expected,
        )
        routes = [entry for entries in rewards.values() for entry in entries]
        self.assertEqual(
            sum("MineShaft.addLevelChests" in entry["id"] for entry in routes), 9
        )
        self.assertEqual(
            sum("MineShaft.GetReplacementChestItem" in entry["id"] for entry in routes),
            36,
        )
        for profile in ("vanilla", "modded"):
            bone = self.item("(W)60", profile)["acquisition"]["entries"]
            self.assertEqual(len(bone), 2)
            chest = next(
                entry
                for entry in bone
                if "MineShaft.GetReplacementChestItem" in entry["id"]
            )
            self.assertIn("第90层", chest["label"])
            self.assertIn("重新混合", chest["conditionText"])
            self.assertIn("仅可领取一次", chest["conditionText"])
            box = next(entry for entry in bone if ":advanced:" in entry["id"])
            self.assertIn("超过10个", box["conditionText"])
            self.assertIn("金色谜之盒", box["label"])
            for qid in expected:
                entries = self.item(qid, profile)["acquisition"]["entries"]
                self.assertTrue(
                    any(
                        entry["id"].startswith("native:Utility.getTreasureFromGeode:")
                        for entry in entries
                    )
                )
                self.assertEqual(len(entries), len({entry["id"] for entry in entries}))

    def test_native_icons_match_exact_equipment_ids_and_sizes(self):
        evidence = read_catalogue(WORK / "data_sources/icons/manifest.json")
        public = collection(evidence, "equipment")
        expected = {
            row["id"] for facts in self.facts.values() for row in facts["equipment"]
        }
        self.assertEqual(set(public), expected)
        for profile in ("vanilla", "modded"):
            icons = {
                row["id"]: image(evidence, row["id"])
                for row in self.facts[profile]["equipment"]
            }
            self.assertEqual(
                set(icons), {row["id"] for row in self.facts[profile]["equipment"]}
            )
            for qid, icon in icons.items():
                png = base64.b64decode(icon["dataUrl"].split(",", 1)[1])
                expected = (
                    (8, 8)
                    if qid.startswith("(S)")
                    else (20, 20)
                    if qid.startswith("(H)")
                    else (16, 16)
                )
                self.assertEqual(tuple(icon["sourceRect"][2:]), expected)
                self.assertEqual(
                    (
                        int.from_bytes(png[16:20], "big"),
                        int.from_bytes(png[20:24], "big"),
                    ),
                    expected,
                )
                self.assertTrue(icon["sourceRefs"])


if __name__ == "__main__":
    unittest.main()
