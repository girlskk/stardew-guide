"""Complete native trinket rerolls, level effects, acquisition and localization."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.build.inputs import validate_mobile_inputs
from stardew_guide.data.combat_equipment import build
from stardew_guide.data.combat_rules import build as build_rules
from stardew_guide.data.mobile_equipment import (
    acquisition_details,
    native_definitions,
    native_reward_acquisitions,
    project,
    trinket_english,
    trinket_source_evidence,
)
from stardew_guide.domain.combat.equipment_values import parrot_levels

WORK = Path(__file__).resolve().parents[2]


class TrinketExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs, cls.profiles = {}, {}
        root = WORK / "data_sources"
        for profile in ("vanilla", "modded"):
            facts = build(root, profile)
            rules = build_rules(root, profile, facts["items"])
            cls.inputs[profile] = dict(
                profile=profile,
                provenance=dict(sourceId="public-data", gameVersion="1.6.15.24356"),
                packs=[],
                facts=facts,
                definitions=native_definitions(root, profile, facts["equipment"]),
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
            cls.profiles[profile] = project(**cls.inputs[profile])

    def items(self, profile="vanilla"):
        return {
            row["id"]: row
            for row in self.profiles[profile]["items"]
            if row["trinket"] is not None
        }

    def target(self, native):
        return self.items()["(TR)" + native]["trinket"]["reforge"]

    def test_every_equipment_has_explicit_trinket_contract_and_supported_scope(self):
        for profile, count in (("vanilla", 8), ("modded", 10)):
            items = self.items(profile)
            self.assertEqual(len(items), count)
            for item in self.profiles[profile]["items"]:
                self.assertIn("trinket", item)
                self.assertEqual(item["trinket"] is not None, item["kind"] == "trinket")
            self.assertNotIn("(TR)DN.SnS_OwlBoyKeychain", items)
        keys = [
            item
            for item in self.items("modded").values()
            if item["id"].startswith("(O)")
        ]
        self.assertEqual(len(keys), 2)
        self.assertTrue(
            all(
                item["trinket"]["slot"] == "weapon-keychain"
                and item["trinket"]["reforge"]["status"] == "ineligible"
                for item in keys
            )
        )

    def test_reforge_tables_preserve_complete_native_parameters_without_redundant_prose(
        self,
    ):
        for profile in ("vanilla", "modded"):
            operation = next(
                row
                for row in self.inputs[profile]["operations"]
                if row["id"] == "StardewValley.Object.OutputAnvil"
            )
            expected = {row["itemId"]: row for row in operation["reforge"]["targets"]}
            for qid, item in self.items(profile).items():
                before = copy.deepcopy(expected[qid])
                for key in ("itemId", "summaryText", "noteText"):
                    del before[key]
                for outcome in before["outcomes"]:
                    for key in (
                        "appearance",
                        "resultText",
                        "conditionText",
                        "noteText",
                    ):
                        del outcome[key]
                self.assertEqual(item["trinket"]["reforge"], before)
            self.assertEqual(
                sum(
                    len(item["trinket"]["reforge"]["outcomes"])
                    for item in self.items(profile).values()
                ),
                34,
            )

    def test_complete_native_branches_and_exact_probability_distributions(self):
        for native, count in (
            ("FrogEgg", 8),
            ("MagicQuiver", 4),
            ("FairyBox", 5),
            ("IceRod", 2),
            ("IridiumSpur", 6),
        ):
            target = self.target(native)
            self.assertEqual(len(target["outcomes"]), count)
            self.assertAlmostEqual(
                sum(row["probability"] for row in target["outcomes"]), 1
            )
            self.assertTrue(
                all(
                    set(row["parameters"])
                    == {column["id"] for column in target["parameterColumns"]}
                    for row in target["outcomes"]
                )
            )
        self.assertEqual(
            [row["probability"] for row in self.target("MagicQuiver")["outcomes"]],
            [0.04, 0.048, 0.048, 0.864],
        )
        self.assertEqual(
            [row["probability"] for row in self.target("IceRod")["outcomes"]],
            [0.05, 0.95],
        )
        self.assertEqual(self.target("MagicHairDye")["status"], "ineligible")
        self.assertEqual(self.target("BasiliskPaw")["status"], "ineligible")

    def test_parrot_income_groups_keep_conditional_probabilities_and_rejection(self):
        target = self.target("ParrotEgg")
        self.assertEqual(target["status"], "conditional")
        self.assertIn("750000", target["conditionText"])
        self.assertIn("不消耗", target["conditionText"])
        self.assertEqual(len(target["groups"]), 3)
        rows = {row["id"]: row for row in target["outcomes"]}
        seen = []
        for group, count in zip(target["groups"], (2, 3, 4)):
            self.assertEqual(len(group["outcomeIds"]), count)
            self.assertAlmostEqual(
                sum(rows[qid]["probability"] for qid in group["outcomeIds"]), 1
            )
            self.assertTrue(group["conditionText"])
            seen.extend(group["outcomeIds"])
        self.assertEqual(len(seen), len(set(seen)))
        self.assertEqual(set(seen), set(rows))

    def test_coin_continuation_is_distinct_from_reroll_probability(self):
        effects = self.items()["(TR)ParrotEgg"]["trinket"]["levelEffects"]
        self.assertEqual(effects["coinValueGold"], 250)
        for row, probability, expected in zip(
            effects["rows"], (0.1, 0.2, 0.3, 0.4), (1 / 9, 1 / 4, 3 / 7, 2 / 3)
        ):
            self.assertAlmostEqual(row["coinContinuationProbability"], probability)
            self.assertAlmostEqual(row["expectedCoins"], expected)
            self.assertAlmostEqual(row["expectedGold"], expected * 250)
            self.assertEqual(
                json.loads(row["id"])[:3],
                [
                    "trinket-level-effect",
                    "(TR)ParrotEgg",
                    "TrinketEffect.OnDamageMonster",
                ],
            )
        self.assertIn("通常", effects["conditionText"])
        for fragment in ("春季17", "Forest", "Y>90", "覆盖为25g", "不乘"):
            self.assertIn(fragment, effects["noteText"])
        self.assertTrue(
            any("OnItemReceived" in source for source in effects["sourceRefs"])
        )
        self.assertTrue(
            all(row["expectedGold"] is None for row in parrot_levels()["rows"])
        )
        for invalid in (-1, float("nan"), True):
            with self.assertRaises(ValueError):
                parrot_levels(coin_value_gold=invalid)

    def test_native_sources_do_not_grant_natural_drop_to_hair_or_keys(self):
        for profile in ("vanilla", "modded"):
            for qid, item in self.items(profile).items():
                entries = [
                    entry
                    for entry in item["acquisition"]["entries"]
                    if entry["id"].startswith("natural-trinket:")
                ]
                expected = qid.startswith("(TR)") and qid != "(TR)MagicHairDye"
                self.assertEqual(len(entries), 3 if expected else 0)
                if expected:
                    self.assertEqual(
                        [entry["label"] for entry in entries],
                        ["怪物掉落", "矿井宝箱", "矿井箱桶"],
                    )
                    monster, chest, barrel = entries
                    self.assertTrue(
                        all("战斗精通" in entry["conditionText"] for entry in entries)
                    )
                    self.assertIn(
                        "窃贼戒指与怪物图鉴不会提高", monster["conditionText"]
                    )
                    self.assertIn("骷髅洞穴", chest["conditionText"])
                    self.assertIn("约有 0.6%", chest["conditionText"])
                    self.assertTrue(
                        any("addLevelChests" in ref for ref in chest["sourceRefs"])
                    )
                    self.assertIn("采石场矿井", barrel["conditionText"])
                    self.assertIn("幸运增益", barrel["conditionText"])
                    self.assertNotRegex(
                        " ".join(entry["conditionText"] for entry in entries),
                        r"MaxHealth|4\.5%|20%|77377|5000",
                    )
                    self.assertTrue(
                        all(
                            entry["sourceRefs"] and entry["priceGold"] is None
                            for entry in entries
                        )
                    )
        hair = self.items()["(TR)MagicHairDye"]["acquisition"]["entries"]
        self.assertEqual(len(hair), 1)
        self.assertIn("100", hair[0]["costText"])
        self.assertIsNone(hair[0]["priceGold"])

    def test_keychain_sources_follow_exact_author_rewards(self):
        items = self.items("modded")
        bear = items["(O)MadDog.HashtagBearFam_BearFamilyKeyChain"]["acquisition"][
            "entries"
        ]
        stiles = items["(O)DN.SnS_destykeychain"]["acquisition"]["entries"]
        self.assertEqual(len(bear), 1)
        self.assertEqual(bear[0]["requires"], ["BF", "SNS"])
        self.assertIn("真希望你也在这里", bear[0]["label"])
        self.assertTrue(any("FamilyKeychain" in ref for ref in bear[0]["sourceRefs"]))
        self.assertEqual(len(stiles), 1)
        self.assertEqual(stiles[0]["requires"], ["SNS"])
        self.assertIn("第五章结局", stiles[0]["label"])
        self.assertTrue(any("SnS.Ch5.End" in ref for ref in stiles[0]["sourceRefs"]))

    def test_localization_uses_display_tokens_instead_of_native_codes(self):
        items = self.items("modded")
        self.assertTrue(
            all(
                item["en"] and item["en"] != item["id"].split(")", 1)[1]
                for item in items.values()
            )
        )
        self.assertEqual(items["(TR)MagicHairDye"]["en"], "Magic Hair Gel")
        self.assertEqual(items["(TR)IridiumSpur"]["en"], "Golden Spur")
        self.assertEqual(items["(O)DN.SnS_destykeychain"]["en"], "Stiles' Keychain")
        self.assertEqual(
            items["(O)MadDog.HashtagBearFam_BearFamilyKeyChain"]["en"],
            "Bear Family Commemorative Keychain",
        )
        self.assertTrue(
            all(
                any(
                    "localization" in ref or "/i18n/default" in ref
                    for ref in item["sourceRefs"]
                )
                for item in items.values()
            )
        )

    def test_same_eight_native_trinkets_keep_same_rules_across_profiles(self):
        vanilla, modded = self.items(), self.items("modded")
        for qid, item in vanilla.items():
            other = modded[qid]
            self.assertEqual(item["trinket"]["slot"], other["trinket"]["slot"])
            self.assertEqual(
                item["trinket"]["levelEffects"], other["trinket"]["levelEffects"]
            )
            self.assertEqual(item["trinket"]["usage"], other["trinket"]["usage"])
            for key in ("status", "groups", "parameterColumns", "changesText"):
                self.assertEqual(
                    item["trinket"]["reforge"][key], other["trinket"]["reforge"][key]
                )
            self.assertEqual(
                [row["probability"] for row in item["trinket"]["reforge"]["outcomes"]],
                [row["probability"] for row in other["trinket"]["reforge"]["outcomes"]],
            )

    def test_finite_english_localization_is_explicit_mobile_input(self):
        paths = validate_mobile_inputs(WORK, WORK)
        self.assertIn(str(WORK / "data_sources/localization/trinkets.en.json"), paths)

    def test_usage_contains_equipped_behavior_with_native_sources_instead_of_reroll_prose(
        self,
    ):
        items = self.items("modded")
        for qid, item in items.items():
            usage = item["trinket"]["usage"]
            self.assertTrue(usage)
            self.assertTrue(
                all(
                    row["id"].startswith(qid + ":usage:") and row["sourceRefs"]
                    for row in usage
                )
            )
            self.assertEqual(item["effects"], [])
            self.assertEqual(item["notes"], [])
        frog = items["(TR)FrogEgg"]["trinket"]["usage"]
        paragraphs = " ".join(row["text"] for row in frog)
        for fragment in (
            "4–5 格",
            "2 秒",
            "12 秒",
            "不会掉落战利品",
            "不会计入任务",
            "五彩史莱姆",
            "松露蟹",
            "镇长地窖",
        ):
            self.assertIn(fragment, paragraphs)
        self.assertNotIn("重铸", paragraphs)
        self.assertTrue(
            any(
                "HungryFrogCompanion::Update" in ref
                for row in frog
                for ref in row["sourceRefs"]
            )
        )
        self.assertIn(
            "防御 +1",
            items["(O)MadDog.HashtagBearFam_BearFamilyKeyChain"]["trinket"]["usage"][0][
                "text"
            ],
        )
        self.assertIn(
            "攻击 +20", items["(O)DN.SnS_destykeychain"]["trinket"]["usage"][0]["text"]
        )


if __name__ == "__main__":
    unittest.main()
