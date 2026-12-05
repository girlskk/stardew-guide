"""Acceptance checks for the shipped mobile monster facts and compressed payload."""

import base64
import gzip
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MOBILE = ROOT / ".build/mobile"
ASSETS = ROOT / "data_sources/assets"
SKULL_CAVERN = "StardewValley.Locations.MineShaft:getMineArea:121"


def load(path):
    return json.loads(path.read_text("utf-8"))


class MobileMonstersExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.export = load(MOBILE / "data/monsters.json")
        cls.reward_export = load(MOBILE / "data/monster-rewards.json")
        cls.monsters = {monster["id"]: monster for monster in cls.export["items"]}
        cls.vanilla_ids = {
            monster["id"]
            for monster in cls.monsters.values()
            if monster["contentPack"] == "V" and not monster["requires"]
        }

    def test_pack_roundtrip_and_sprite_references(self):
        for name, export in (
            ("monsters", self.export),
            ("monster-rewards", self.reward_export),
        ):
            with self.subTest(name=name):
                self.assertNotIn("schemaVersion", export)
                self.assertNotIn("profiles", export)
                packed = load(MOBILE / f"data/{name}.packed.json")
                self.assertEqual(set(packed), {"encoding", "jsonBytes", "data"})
                raw = gzip.decompress(base64.b64decode(packed["data"], validate=True))
                self.assertEqual(len(raw), packed["jsonBytes"])
                self.assertEqual(json.loads(raw), export)
        self.assertEqual(len(self.monsters), len(self.export["items"]))
        for monster in self.monsters.values():
            path = MOBILE / "static/assets" / monster["icon"]
            self.assertEqual(path.read_bytes()[:8], b"\x89PNG\r\n\x1a\n", path)

    def test_common_rewards_share_native_rolls_and_preserve_applicability(self):
        index_fields = {
            "id",
            "itemId",
            "name",
            "locationIds",
            "floorRange",
            "requires",
            "monsterIds",
        }
        catalogue = self.export
        rewards = self.reward_export
        for key in ("provenance", "contentPacks"):
            self.assertEqual(rewards[key], catalogue[key])
        self.assertEqual({row["id"] for row in rewards["items"]}, self.monsters.keys())
        self.assertEqual(len(rewards["items"]), len(self.monsters))
        self.assertTrue(
            all(
                drop["scope"] == "specific"
                for monster in self.monsters.values()
                for drop in monster["drops"]
            )
        )
        groups = {group["id"]: group for group in rewards["groups"]}
        self.assertEqual(len(groups), len(rewards["groups"]))
        self.assertTrue(all(group["scope"] == "common" for group in groups.values()))
        rolls = [roll for group in rewards["groups"] for roll in group["rolls"]]
        self.assertEqual(len(rolls), 89)
        self.assertEqual(len({roll["id"] for roll in rolls}), len(rolls))
        self.assertEqual(sum(len(roll["monsterIds"]) for roll in rolls), 3915)
        self.assertEqual(
            sum(
                len(self.vanilla_ids.intersection(roll["monsterIds"]))
                for roll in rolls
                if not roll["requires"]
            ),
            3465,
        )
        self.assertTrue(
            all(
                roll["monsterIds"] and set(roll["monsterIds"]) <= self.monsters.keys()
                for roll in rolls
            )
        )
        self.assertEqual(
            catalogue["commonDropIndex"],
            [{key: roll[key] for key in index_fields} for roll in rolls],
        )
        self.assertEqual(
            {row["id"] for row in rewards["locations"]},
            {key for roll in rolls for key in roll["locationIds"]},
        )
        override = groups["MineShaft:monsterDrop:override"]
        self.assertTrue(
            all("(Monster)Mummy" in roll["monsterIds"] for roll in override["rolls"])
        )
        self.assertTrue(
            all(
                "(Monster)Truffle Crab" not in roll["monsterIds"]
                for roll in override["rolls"]
            )
        )
        pendant = next(roll for roll in override["rolls"] if roll["itemId"] == "(O)808")
        self.assertEqual(pendant["probability"], 0.001)
        self.assertIn(SKULL_CAVERN, pendant["locationIds"])
        self.assertTrue(any(roll["itemId"] is None for roll in rolls))

    def test_native_monster_stats_drops_and_goal(self):
        monsters = self.monsters
        slime = monsters["(Monster)Green Slime"]
        native = load(ASSETS / "game/Data_Monsters.json")["Green Slime"].split("/")
        self.assertEqual(
            slime["stats"],
            dict(
                health=int(native[0]),
                damage=int(native[1]),
                defense=int(native[7]),
                speed=int(native[10]),
                missChance=float(native[11]),
                experience=int(native[13]),
                jitteriness=float(native[8]),
            ),
        )
        ordinary = next(drop for drop in slime["drops"] if drop["kind"] == "ordinary")
        tokens = native[6].split()
        expected = [
            ("(O)" + key, float(chance))
            for key, chance in zip(tokens[0::2], tokens[1::2])
        ]
        self.assertEqual(
            [(roll["itemId"], roll["probability"]) for roll in ordinary["rolls"]],
            expected,
        )
        self.assertEqual(len({roll["id"] for roll in ordinary["rolls"]}), len(expected))
        self.assertTrue(
            all(
                roll["probabilityKind"] == "independent-roll"
                for roll in ordinary["rolls"]
            )
        )
        self.assertEqual(monsters["(Monster)Dust Spirit"]["en"], "Dust Sprite")
        mummy = monsters["(Monster)Mummy"]
        goal = mummy["slayerGoals"][0]
        quests = load(ASSETS / "game/Data_MonsterSlayerQuests.json")
        self.assertEqual(
            (goal["count"], goal["rewardItemId"]),
            (quests["Mummies"]["Count"], quests["Mummies"]["RewardItemId"]),
        )
        self.assertEqual(
            goal["rewardLink"],
            dict(kind="equipment", id=goal["rewardItemId"], requires=[]),
        )
        self.assertTrue(any("十字军附魔" in row["text"] for row in mummy["behaviors"]))

    def test_player_floors_and_conditional_spawn_rates(self):
        for monster, start in (
            ("Mummy", 1),
            ("Pepper Rex", 6),
            ("Iridium Crab", 26),
            ("Iridium Bat", 51),
        ):
            rows = [
                row
                for row in self.monsters["(Monster)" + monster]["spawns"]
                if row["locationId"] == SKULL_CAVERN and not row["requires"]
            ]
            self.assertEqual(
                [row["floorRange"] for row in rows], [dict(min=start, max=None)]
            )
        frost_woods = [
            row
            for row in self.monsters["(Monster)Frost Jelly"]["spawns"]
            if row["locationId"] == "Woods" and not row["requires"]
        ]
        self.assertEqual([row["probability"] for row in frost_woods], [0.125, 0.25])
        self.assertTrue(
            all(
                "秋季" in row["condition"] or "冬季" in row["condition"]
                for row in frost_woods
            )
        )
        fly = next(
            row
            for row in self.monsters["(Monster)Fly"]["spawns"]
            if row["locationId"] == "BugLand"
        )
        self.assertEqual((fly["probability"], fly["timing"]), (0.2, "每10游戏分钟"))
        crab = next(
            row
            for row in self.monsters["(Monster)Truffle Crab"]["spawns"]
            if row["locationId"] == "Farm"
        )
        self.assertEqual(crab["probability"], 0.002)
        self.assertIn("combat.rules.semantic.FarmAnimal.Combat", crab["sourceRefs"])

    def test_optional_mod_entrance_and_links_do_not_gate_base_spawns_or_loot(self):
        frost_jelly = self.monsters["(Monster)Frost Jelly"]
        woods = next(
            row for row in frost_jelly["spawns"] if row["locationId"] == "Woods"
        )
        self.assertEqual(woods["requires"], [])
        self.assertIn("钢斧", woods["entry"])
        self.assertNotIn("西边煤矿森林", woods["entry"])
        self.assertEqual(woods["entryOverride"]["requires"], ["SVE"])
        self.assertIn("西边煤矿森林", woods["entryOverride"]["text"])
        self.assertTrue(woods["entryOverride"]["text"].startswith(woods["entry"]))

        for monster, item_id, pack, kind, probability in (
            ("Frost Jelly", "412", "SVE", "forage", 0.08),
            ("Sludge", "797", "ES", "crop", 0.01),
        ):
            with self.subTest(monster=monster, item=item_id):
                drops = self.monsters["(Monster)" + monster]["drops"]
                group, roll = next(
                    (group, roll)
                    for group in drops
                    for roll in group["rolls"]
                    if roll["itemId"] == "(O)" + item_id
                )
                self.assertEqual((group["requires"], roll["requires"]), ([], []))
                self.assertEqual(roll["probability"], probability)
                self.assertEqual(
                    roll["link"], dict(kind=kind, id=item_id, requires=[pack])
                )

    def test_map_spawn_rules_merge_only_equivalent_regions(self):
        monsters = self.monsters
        wilderness_golem = monsters["(Monster)Wilderness Golem"]
        highlands = {
            json.loads(row["id"])[0]: row
            for row in wilderness_golem["spawns"]
            if row["locationId"] == "Custom_Highlands"
        }
        self.assertEqual(len(highlands), 32)
        for season_id, label in (
            ("SPRING", "春季"),
            ("SUMMER", "夏季"),
            ("FALL", "秋季"),
            ("WINTER", "冬季"),
        ):
            with self.subTest(season=season_id):
                ruins = highlands[f"SVE:FTM:Ruins Ambush [{season_id}]"]
                self.assertNotIn(
                    f"SVE:FTM:Mountain Peek Ambush [{season_id}]", highlands
                )
                self.assertIn(label, ruins["condition"])
                self.assertEqual(ruins["probability"], 1)
                mountain = highlands[f"SVE:FTM:Mountain Ambush [{season_id}]"]
                self.assertNotEqual(
                    (mountain["quantity"], mountain["timing"]),
                    (ruins["quantity"], ruins["timing"]),
                )
        for row in highlands.values():
            self.assertNotRegex(row["condition"], r"\d+[,，]\d+|指定生成范围|排除范围")

        rock_crab = monsters["(Monster)Rock Crab"]
        cavern = "Custom_HighlandsCavern"
        crab_rules = [row for row in rock_crab["spawns"] if row["locationId"] == cavern]
        self.assertEqual(len(crab_rules), 1)
        self.assertEqual(crab_rules[0]["quantity"], "各区域每天尝试生成 10 次")
        self.assertEqual(crab_rules[0]["probability"], 1)
        self.assertEqual(
            {
                row["id"]
                for row in rock_crab["drops"]
                if "Crab Spawns:Loot" in row["id"]
            },
            {
                "SVE:FTM:Highlands Cavern Copper Crab Spawns:Loot",
                "SVE:FTM:Highlands Cavern Iron Crab Spawns:Loot",
                "SVE:FTM:Highlands Cavern Gold Crab Spawns:Loot",
            },
        )
        variants = [
            row
            for row in rock_crab["variants"]
            if row["id"].startswith("[") and json.loads(row["id"])[1] == cavern
        ]
        self.assertEqual({row["stats"]["health"] for row in variants}, {200, 250, 300})

    def test_mod_branches_are_scoped_to_real_dependencies(self):
        monsters = self.monsters
        self.assertEqual(len(self.vanilla_ids), 49)
        self.assertEqual(len(self.monsters), 67)
        crab = "(Monster)Stygium Crab"
        self.assertNotIn(crab, self.vanilla_ids)
        self.assertEqual(monsters[crab]["contentPack"], "SNS")
        self.assertEqual(monsters[crab]["requires"], ["ES", "SNS"])
        mod_slime = monsters["(Monster)Green Slime"]
        spring = "SVE:FTM:Secret Wood slime spawns 1"
        rule = next(
            row for row in mod_slime["spawns"] if json.loads(row["id"])[0] == spring
        )
        self.assertEqual((rule["requires"], rule["probability"]), (["SVE"], 1))
        self.assertIn("春季", rule["condition"])
        variant = next(
            row
            for row in mod_slime["variants"]
            if row["id"].startswith('["' + spring + '",')
        )
        self.assertEqual(
            (variant["requires"], variant["stats"]),
            (["SVE"], {"health": 50, "damage": 10}),
        )
        replacement = next(
            row for row in mod_slime["drops"] if row["id"] == spring + ":Loot"
        )
        self.assertEqual(
            (replacement["kind"], replacement["requires"]), ("replacement", ["SVE"])
        )
        self.assertEqual(
            [
                (roll["itemId"], roll["probabilityKind"])
                for roll in replacement["rolls"]
            ],
            [("(O)766", "configured-loot-entry")],
        )
        self.assertTrue(
            all(roll["requires"] == ["SVE"] for roll in replacement["rolls"])
        )
        swarm = "SVE:FTM:Toxic Bubble Haunted Skull Rare Swarm"
        skull = monsters["(Monster)Haunted Skull"]
        haunted = next(
            row for row in skull["spawns"] if json.loads(row["id"])[0] == swarm
        )
        self.assertAlmostEqual(haunted["probability"], 10 / 11)
        rare_loot = (
            "SVE:FTM:The Legendary Purple Mushroom Crab - Only one appears "
            "per day anywhere in the maze.:Loot"
        )
        group = next(
            row
            for monster in monsters.values()
            for row in monster["drops"]
            if row["id"] == rare_loot
        )
        purple_mushroom = [row for row in group["rolls"] if row["itemId"] == "(O)422"]
        self.assertEqual(
            [(row["minQuantity"], row["maxQuantity"]) for row in purple_mushroom],
            [(8, 8)],
        )


if __name__ == "__main__":
    unittest.main()
