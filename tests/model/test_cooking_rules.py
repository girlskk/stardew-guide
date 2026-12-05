"""Independent cooking examples from the recorded game and Mod contracts."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_localization import (
    Localizer,
    generic_factory_names,
    object_display_text,
)
from stardew_guide.data.semantic_evidence import read_semantic_text
from stardew_guide.domain.cooking.rules import (
    cask_aging_days,
    evaluate_item,
    flavored_object,
    native_flavored_object,
    native_item_predicate,
    profession_prices,
    spawn_stack_bounds,
)

WORK = Path(__file__).resolve().parents[2]


def food(edibility=20, buffs=None, **fields):
    return dict(
        Name="native-rule-input",
        Category=-7,
        Price=35,
        Edibility=edibility,
        IsDrink=False,
        Buffs=buffs,
        **fields,
    )


class CookingRulesTests(unittest.TestCase):
    def test_factory_generic_metadata_does_not_expose_native_templates(self):
        for native, raw, expected in [
            ("DriedFruit", "Dried", "果干"),
            ("DriedMushrooms", "Dried", "蘑菇干"),
            ("SmokedFish", "Smoked", "熏鱼"),
        ]:
            self.assertEqual(object_display_text("(O)" + native, raw), expected)
        self.assertEqual(
            object_display_text("(O)SmokedFish", "由{0}熏制。", description=True),
            "具体原料与说明随口味变化，请选择已收录口味。",
        )
        self.assertEqual(
            object_display_text(
                "(O)DriedMushrooms", "一包美味蘑菇。", description=True
            ),
            "一包美味蘑菇。",
        )
        self.assertEqual(object_display_text("(O)native-unrelated", "Smoked"), "Smoked")
        self.assertEqual(
            object_display_text(
                "(O)SpecificBait", "增加钓到{0}的几率。", description=True
            ),
            "增加钓到指定鱼类的几率。",
        )
        self.assertEqual(
            object_display_text("(O)unrelated", "原生{0}说明", description=True),
            "原生{0}说明",
        )

    def test_generic_factory_names_respect_profile_native_locale(self):
        objects = {
            native: {
                "Name": raw,
                "DisplayName": "[LocalizedText Strings/Objects:" + native + "_Name]",
            }
            for native, raw in [
                ("DriedFruit", "Dried"),
                ("DriedMushrooms", "Dried"),
                ("SmokedFish", "Smoked"),
            ]
        }
        for fruit, expected in [("Dried", "果干"), ("干果", "干果")]:
            localizer = Localizer(
                {
                    "Strings/Objects": {
                        "DriedFruit_Name": fruit,
                        "DriedMushrooms_Name": "Dried",
                        "SmokedFish_Name": "Smoked",
                    }
                }
            )
            self.assertEqual(
                generic_factory_names(objects, localizer),
                {
                    "DriedFruit": expected,
                    "DriedMushrooms": "蘑菇干",
                    "SmokedFish": "熏鱼",
                },
            )

    def test_native_flavored_evidence(self):
        definition = read_semantic_text(WORK, "game.object-data-definition")
        for method in [
            "CreateFlavoredWine",
            "CreateFlavoredJuice",
            "CreateFlavoredJelly",
            "CreateFlavoredPickle",
            "CreateFlavoredDriedFruit",
            "CreateFlavoredDriedMushroom",
            "CreateFlavoredSmokedFish",
            "CreateFlavoredAgedRoe",
        ]:
            self.assertIn(method, definition)
        self.assertIn("GetObjectDisplayName", read_semantic_text(WORK, "game.object"))

    def test_flavored_consumption_follows_each_native_constructor(self):
        base = food(edibility=5)
        base["Price"] = 30
        ingredient = food(edibility=10)
        ingredient["Price"] = 20
        for flavor, expected in [
            ("wine", 17),
            ("juice", 20),
            ("jelly", 20),
            ("pickle", 17),
            ("driedfruit", 30),
            ("driedmushroom", 30),
            ("smokedfish", 15),
        ]:
            with self.subTest(flavor=flavor):
                self.assertEqual(
                    native_flavored_object(base, ingredient, flavor)["Edibility"],
                    expected,
                )
        inedible = food(edibility=-300)
        inedible["Price"] = 100
        for flavor, expected in [
            ("wine", 10),
            ("juice", 40),
            ("jelly", 20),
            ("pickle", 25),
            ("driedfruit", 50),
            ("driedmushroom", -900),
            ("smokedfish", 30),
        ]:
            with self.subTest(flavor=flavor):
                self.assertEqual(
                    native_flavored_object(base, inedible, flavor)["Edibility"],
                    expected,
                )
        self.assertEqual(
            native_flavored_object(base, ingredient, "agedroe", ingredient_id="(O)812")[
                "Edibility"
            ],
            base["Edibility"],
        )

    def test_item_predicate_proof_uses_only_explicit_native_object_fields(self):
        item = dict(
            Name="native berry",
            Category=-79,
            Type="Basic",
            ContextTags=["fruit"],
            Edibility=20,
        )
        cases = [
            ("ITEM_CATEGORY", ["-79"], True),
            ("ITEM_CATEGORY", ["-4"], False),
            ("ITEM_ID", ["(O)native:berry", "other"], True),
            ("ITEM_CONTEXT_TAG", ["fruit"], True),
            ("ITEM_CONTEXT_TAG", ["unknown"], None),
            ("ITEM_CONTEXT_TAG", ["quality_gold"], None),
            ("ITEM_HAS_EXPLICIT_OBJECT_CATEGORY", [], True),
            ("ITEM_OBJECT_TYPE", ["Basic"], True),
            ("ITEM_EDIBILITY", ["1"], True),
            ("ITEM_EDIBILITY", ["1", "10"], False),
            ("ITEM_EDIBILITY", ["broken"], None),
            ("PLAYER_HAS_MAIL", ["Current", "Flag"], None),
        ]
        for rule, args, expected in cases:
            with self.subTest(rule=rule, args=args):
                self.assertIs(
                    native_item_predicate(
                        rule, args, item_id="(O)native:berry", item=item
                    ),
                    expected,
                )
        for rule, args in [
            ("ITEM_CATEGORY", ["-79"]),
            ("ITEM_CONTEXT_TAG", ["fruit"]),
            ("ITEM_EDIBILITY", ["1"]),
        ]:
            self.assertIsNone(
                native_item_predicate(rule, args, item_id="(O)native:berry", item={})
            )

    def test_native_apply_item_fields_stack_branches(self):
        # Independent expected examples follow the recorded native branches,
        # including MaxStack=-1 as a sentinel and preserved query stacks.
        cases = [
            (-1, -1, 7, False, (7, 7)),
            (-1, -1, None, False, (None, None)),
            (1, -1, 1, False, (1, 1)),
            (5, -1, 1, False, (5, 5)),
            (10, -1, 1, False, (10, 10)),
            (3, 1, 1, False, (3, 3)),
            (5, 2, 1, False, (5, 5)),
            (-1, 3, 1, False, (1, 3)),
            (2, 3, 1, False, (2, 3)),
            (0, 0, 1, False, (1, 1)),
            (1, 1, 8, False, (1, 1)),
            (5, -1, 8, True, (1, 1)),
            (-1, -1, 8, True, (1, 1)),
        ]
        for minimum, maximum, original, recipe, expected in cases:
            with self.subTest(minimum=minimum, maximum=maximum, recipe=recipe):
                self.assertEqual(
                    spawn_stack_bounds(
                        minimum, maximum, is_recipe=recipe, original_stack=original
                    ),
                    expected,
                )
        for minimum, maximum, recipe, original in [
            (True, -1, False, 1),
            (1, 1.5, False, 1),
            (1, -1, 1, 1),
            (1, -1, False, True),
        ]:
            with self.assertRaises(ValueError):
                spawn_stack_bounds(
                    minimum, maximum, is_recipe=recipe, original_stack=original
                )

    def test_native_wine_and_juice_use_real_input_price_edibility_and_names(self):
        base = food()
        fruit = dict(Name="Strawberry", Price=120, Edibility=20)
        wine = native_flavored_object(base, fruit, "wine")
        juice = native_flavored_object(base, fruit, "juice")
        self.assertEqual(
            (wine["Price"], wine["Edibility"], wine["Name"]),
            (360, 35, "Strawberry Wine"),
        )
        self.assertEqual((juice["Price"], juice["Edibility"]), (270, 40))
        self.assertEqual(
            [
                evaluate_item("(O)348", wine, q, buff_definitions={})["energy"]
                for q in (0, 2)
            ],
            [88, 158],
        )
        fruit.update(Price=333, Edibility=-300)
        self.assertEqual(
            (
                native_flavored_object(base, fruit, "wine")["Edibility"],
                native_flavored_object(base, fruit, "juice")["Edibility"],
            ),
            (33, 133),
        )
        self.assertEqual(native_flavored_object(base, fruit, "juice")["Price"], 749)

    def test_native_profession_tables_use_rule_attributes_and_float32(self):
        obj = dict(Name="Native Mayonnaise Medicine", Category=-26, Price=101)
        prices = profession_prices("(O)fixture", obj, 2)
        self.assertEqual(prices["none"], {"0": 151, "1": 151})
        self.assertEqual(prices["artisan"], {"0": 211, "1": 211})
        self.assertEqual(prices["rancher"], {"0": 181, "1": 181})
        obj = dict(Name="Native syrup", Category=-27, Price=333)
        self.assertEqual(
            profession_prices("(O)fixture", obj, 2)["none"], {"0": 499, "1": 623}
        )
        self.assertEqual(
            (
                cask_aging_days(0, 2, "1"),
                cask_aging_days(0, 2, "2"),
                cask_aging_days(0, 2, "1.66"),
            ),
            (28, 14, 17),
        )
        self.assertEqual([cask_aging_days(0, q, 1) for q in (1, 2, 4)], [14, 28, 56])
        self.assertEqual([cask_aging_days(1, q, 4) for q in (2, 4)], [4, 11])
        self.assertEqual(cask_aging_days(2, 4, 4), 7)
        for first, last in ((4, 4), (4, 2), (2, 1), (0, 0), (3, 4)):
            with self.assertRaises(ValueError):
                cask_aging_days(first, last, 1)

    def test_wild_honey_has_no_flower_and_keeps_native_base_fields(self):
        base = dict(Name="Honey", Price=100, Edibility=-300, Category=-26)
        wild = native_flavored_object(base, None, "honey")
        self.assertEqual(wild, dict(base, Name="Wild Honey"))
        flower = dict(Name="Fairy Rose", Price=290, Edibility=18)
        flavored = native_flavored_object(base, flower, "honey")
        self.assertEqual((flavored["Price"], flavored["Edibility"]), (680, -300))
        self.assertEqual(base["Name"], "Honey")
        for kind in ("wine", "juice", "smokedfish"):
            with self.assertRaises(ValueError):
                native_flavored_object(base, None, kind)

    def test_fried_egg_normal_and_seasoned(self):
        obj = food()
        self.assertEqual(
            [
                evaluate_item("(O)194", obj, q, buff_definitions={})[key]
                for q in (0, 2)
                for key in ("energy", "health", "price")
            ],
            [50, 22, 35, 90, 40, 52],
        )

    def test_quality_changes_only_the_actual_nine_attributes(self):
        obj = food(
            buffs=[
                dict(
                    Id="Potion",
                    Duration=600,
                    CustomAttributes=dict(
                        Speed=2,
                        Attack=2,
                        MagneticRadius=32,
                        FarmingLevel=-1,
                        CombatLevel=1,
                    ),
                )
            ]
        )
        result = evaluate_item("(O)fixture", obj, 2, buff_definitions={})["buffs"][0]
        self.assertEqual(result["id"], "food")
        self.assertEqual(
            result["attributes"],
            dict(Speed=2, Attack=3, MagneticRadius=33, FarmingLevel=0, CombatLevel=1),
        )
        self.assertEqual(result["duration"], dict(kind="timed", milliseconds=630000))

    def test_external_special_effect_preserves_identity_and_its_duration(self):
        obj = food(buffs=[dict(Id="Food", BuffId="23", Duration=0)])
        result = evaluate_item(
            "(O)772", obj, 2, buff_definitions={"23": dict(Duration=600000)}
        )["buffs"][0]
        self.assertEqual(
            (result["id"], result["kind"], result["duration"]["milliseconds"]),
            ("23", "special", 600000),
        )

    def test_external_explicit_duration_and_attribute_merge(self):
        obj = food(
            buffs=[dict(BuffId="17", Duration=300, CustomAttributes=dict(Defense=2))]
        )
        result = evaluate_item(
            "(O)fixture",
            obj,
            0,
            buff_definitions={"17": dict(Duration=500, Effects=dict(Speed=-1))},
        )["buffs"][0]
        self.assertEqual(result["attributes"], dict(Speed=-1, Defense=2))
        self.assertEqual(result["duration"]["milliseconds"], 210000)

    def test_regeneration_lives_on_the_replaced_drink(self):
        obj = food(
            buffs=[
                dict(
                    Id="MadDog.Buffs.FantasiaPotion",
                    Duration=60,
                    CustomAttributes=dict(Speed=3),
                    CustomFields={
                        "spacechase0.SpaceCore/HealthRegeneration": "25",
                        "spacechase0.SpaceCore/StaminaRegeneration": "25",
                    },
                )
            ]
        )
        obj["IsDrink"] = True
        result = evaluate_item(
            "(O)MadDog.HashtagBearFam_RegenPotions_FantasiaPotion",
            obj,
            0,
            buff_definitions={},
        )
        self.assertEqual(result["buffs"][0]["id"], "drink")
        self.assertEqual(
            result["buffs"][0]["regen"], dict(healthPerSecond=25, energyPerSecond=25)
        )

    def test_current_spacecore_negative_recovery_overrides(self):
        result = evaluate_item(
            "(O)MadDog.HashtagBearFam_GunnarBadPotion",
            food(1),
            2,
            buff_definitions={},
            extension=dict(
                EatenHealthRestoredOverride=-30, EatenStaminaRestoredOverride=-30
            ),
        )
        self.assertEqual((result["energy"], result["health"]), (-30, -30))

    def test_full_health_and_explicit_consume_actions(self):
        result = evaluate_item("(O)773", food(80), 0, buff_definitions={})
        self.assertEqual((result["energy"], result["health"]), (0, None))
        self.assertEqual(
            result["actions"],
            [
                dict(
                    id="game.consume.life-elixir",
                    kind="restore-full",
                    resource="health",
                )
            ],
        )
        result = evaluate_item("(O)903", food(25), 0, buff_definitions={})
        self.assertEqual(result["actions"][0]["buffId"], "25")

    def test_stardrop_permanently_increases_maximum_and_restores_to_new_cap(self):
        for quality in (0, 1, 2, 4):
            for extension in (
                None,
                dict(EatenHealthRestoredOverride=999, EatenStaminaRestoredOverride=999),
            ):
                result = evaluate_item(
                    "(O)434",
                    food(100),
                    quality,
                    buff_definitions={},
                    extension=extension,
                )
                self.assertEqual((result["energy"], result["health"]), (None, 0))
                self.assertEqual(
                    result["actions"],
                    [
                        dict(
                            id="game.consume.stardrop.maximum-energy",
                            kind="increase-maximum",
                            resource="energy",
                            amount=34,
                            permanent=True,
                        ),
                        dict(
                            id="game.consume.stardrop.restore-energy",
                            kind="restore-full",
                            resource="energy",
                        ),
                    ],
                )
        ordinary = evaluate_item("(O)fixture", food(100), 0, buff_definitions={})
        self.assertEqual(ordinary["energy"], 250)
        self.assertEqual(ordinary["actions"], [])

    def test_flavor_price_uses_raw_price_once_and_keeps_recovery(self):
        obj = food(40)
        ingredient = dict(Price=80, Edibility=1000)
        original = deepcopy(obj)
        changed = flavored_object(obj, ingredient, 1.2)
        self.assertEqual(changed["Price"], 131)
        self.assertEqual(changed["Edibility"], 40)
        self.assertEqual(obj, original)
        self.assertEqual(
            evaluate_item("(O)flavor", changed, 2, buff_definitions={})["price"], 196
        )

    def test_unknown_buff_and_unknown_nonzero_attribute_are_rejected(self):
        with self.assertRaises(ValueError):
            evaluate_item(
                "(O)fixture",
                food(buffs=[dict(BuffId="missing")]),
                0,
                buff_definitions={},
            )
        with self.assertRaises(ValueError):
            evaluate_item(
                "(O)fixture",
                food(buffs=[dict(Duration=10, CustomAttributes=dict(NewStat=1))]),
                0,
                buff_definitions={},
            )

    def test_native_ids_and_inputs_unchanged_by_translation(self):
        obj = food(buffs=[dict(Duration=300, CustomAttributes=dict(LuckLevel=6))])
        before = deepcopy(obj)
        first = evaluate_item(
            "(O)MadDog.HashtagBearFam_GunnarRemedyAll", obj, 0, buff_definitions={}
        )
        obj["DisplayName"] = "改译同一物品"
        self.assertEqual(
            evaluate_item(
                "(O)MadDog.HashtagBearFam_GunnarRemedyAll", obj, 0, buff_definitions={}
            ),
            first,
        )
        obj.pop("DisplayName")
        self.assertEqual(obj, before)


if __name__ == "__main__":
    unittest.main()
