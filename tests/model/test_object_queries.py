"""Independent captured-object query and intentionally distinct quote rules."""

import json
import math
import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(WORK / "pipeline/src"))
from stardew_guide.domain.crops import object_queries as queries  # noqa: E402


def record(**values):
    return {
        "Name": "Fixture Seed",
        "Category": -74,
        "Type": "Seeds",
        "Price": 20,
        "ContextTags": ["source_tag", "season_spring"],
        "ExcludeFromRandomSale": False,
        **values,
    }


class ObjectQueryContracts(unittest.TestCase):
    def test_object_identity_accepts_only_current_object_qualifier_or_bare_id(self):
        for source, expected in [
            ("472", "472"),
            ("(O)472", "472"),
            ("Mod_Seed", "Mod_Seed"),
            ("(O)Mod_Seed", "Mod_Seed"),
            ("(BC)472", None),
            ("(W)472", None),
            ("(o)472", None),
            ("(O)(BC)472", None),
            ("(O)(O)472", None),
            ("(O)", None),
            ("", None),
            (None, None),
            (" (O)472 ", None),
            ("two ids", None),
        ]:
            with self.subTest(source=source):
                self.assertEqual(queries.object_id(source), expected)

    def test_reference_first_id_and_wide_qualifier_are_not_purchase_semantics(self):
        obj = record()
        self.assertTrue(queries.reference_matches("ITEM_ID Target (BC)A B", "A", obj))
        self.assertFalse(queries.reference_matches("ITEM_ID Target (O)A B", "B", obj))
        self.assertFalse(queries.purchase_matches("ITEM_ID Target (BC)A B", "A", obj))
        self.assertTrue(queries.purchase_matches("ITEM_ID Target (O)A B", "B", obj))
        self.assertTrue(queries.reference_matches("!ITEM_ID Target A B", "B", obj))
        self.assertFalse(queries.purchase_matches("!ITEM_ID Target A B", "B", obj))

    def test_richer_purchase_conditions_never_expand_reference_quote_grammar(self):
        obj = record()
        for condition in (
            "true",
            "ITEM_CATEGORY Target -74",
            "ITEM_OBJECT_TYPE Target Seeds",
            'ANY "ITEM_ID Target A" "ITEM_ID Target B"',
        ):
            with self.subTest(condition=condition):
                self.assertTrue(queries.purchase_matches(condition, "A", obj))
                self.assertFalse(queries.reference_matches(condition, "A", obj))

    def test_context_tags_preserve_explicit_id_name_and_four_category_derivations(self):
        for category, tag in [
            (-74, "category_seeds"),
            (-75, "category_vegetable"),
            (-79, "category_fruits"),
            (-80, "category_flowers"),
        ]:
            obj = record(Category=category, Name="Pink/Star Seed!")
            condition = (
                "ITEM_CONTEXT_TAG Target source_tag id_o_mod_seed item_pink_star_seed_ "
                + tag
            )
            with self.subTest(category=category):
                self.assertTrue(queries.reference_matches(condition, "Mod_Seed", obj))
                self.assertTrue(queries.purchase_matches(condition, "Mod_Seed", obj))
                self.assertFalse(
                    queries.purchase_matches(
                        "ITEM_CONTEXT_TAG Target missing_tag", "Mod_Seed", obj
                    )
                )
        self.assertFalse(
            queries.purchase_matches(
                "ITEM_CONTEXT_TAG Target category_seeds", "A", record(Category=0)
            )
        )

    def test_reference_conjunction_and_single_negation_keep_known_results(self):
        obj = record()
        for condition in (
            None,
            "",
            "ITEM_ID Target A",
            "ITEM_CONTEXT_TAG Target source_tag season_spring, !ITEM_ID Target B",
        ):
            with self.subTest(condition=condition):
                self.assertTrue(queries.reference_matches(condition, "A", obj))
        self.assertFalse(
            queries.reference_matches(
                "ITEM_ID Target A, !ITEM_CONTEXT_TAG Target source_tag", "A", obj
            )
        )
        self.assertFalse(queries.reference_matches("!ITEM_ID Target A", "A", obj))

    def test_purchase_literals_and_conjunctions_do_not_read_player_conditions(self):
        obj = record()
        for condition in (None, "", "true", "TRUE, !false", "!FALSE, ITEM_ID Target A"):
            with self.subTest(condition=condition):
                self.assertTrue(queries.purchase_matches(condition, "A", obj))
        for condition in (
            "false",
            "!true",
            "ITEM_ID Target A, false",
            "YEAR 2",
            "!YEAR 2",
            "PLAYER_FRIENDSHIP_POINTS Current Kimpoi 2000",
        ):
            with self.subTest(condition=condition):
                self.assertFalse(queries.purchase_matches(condition, "A", obj))

    def test_quoted_compounds_preserve_commas_and_nested_json_escapes(self):
        obj = record()
        condition = 'ANY "ITEM_ID Target A, !ITEM_CONTEXT_TAG Target blocked" "ITEM_ID Target B"'
        self.assertTrue(queries.purchase_matches(condition, "A", obj))
        self.assertTrue(queries.purchase_matches(condition, "B", obj))
        self.assertFalse(queries.purchase_matches(condition, "C", obj))
        nested = (
            "ALL " + json.dumps(condition) + ' "ITEM_CONTEXT_TAG Target source_tag"'
        )
        self.assertTrue(queries.purchase_matches(nested, "A", obj))
        self.assertFalse(queries.purchase_matches(nested, "C", obj))
        self.assertTrue(
            queries.purchase_matches(
                '!ANY "ITEM_ID Target B" "ITEM_ID Target C"', "A", obj
            )
        )

    def test_category_type_and_explicit_category_have_separate_source_meanings(self):
        self.assertTrue(
            queries.purchase_matches(
                (
                    "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY Target, !ITEM_CATEGORY Target "
                    "-999, !ITEM_OBJECT_TYPE Target Quest Minerals Arch"
                ),
                "A",
                record(),
            )
        )
        self.assertFalse(
            queries.purchase_matches(
                "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY Target", "A", record(Category=0)
            )
        )
        self.assertFalse(
            queries.purchase_matches(
                "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY Target", "A", {}
            )
        )
        self.assertTrue(
            queries.purchase_matches("ITEM_CATEGORY Target -75 -74", "A", record())
        )
        self.assertTrue(
            queries.purchase_matches(
                "ITEM_OBJECT_TYPE Target Quest Seeds", "A", record()
            )
        )
        self.assertFalse(
            queries.purchase_matches(
                "ITEM_OBJECT_TYPE Target Quest Minerals Arch", "A", record()
            )
        )

    def test_unknown_nested_conditions_cannot_become_a_source_through_negation(self):
        for condition in (
            '!ANY "UNSUPPORTED Target A"',
            '!ALL "false" "UNSUPPORTED Target A"',
            'ANY "true" "UNSUPPORTED Target A"',
            '!ALL "false, UNSUPPORTED Target A" "true"',
        ):
            with self.subTest(condition=condition):
                self.assertFalse(queries.purchase_matches(condition, "A", record()))

    def test_malformed_per_item_conditions_are_false_without_vacuous_matches(self):
        conditions = [
            " ",
            ",",
            "ITEM_ID",
            "ITEM_ID Target",
            "ITEM_CONTEXT_TAG Target",
            "ITEM_ID Other A",
            "ITEM_CONTEXT_TAG Other source_tag",
            "!!ITEM_ID Target B",
            "!",
            "ITEM_ID Target A,",
            ",ITEM_ID Target A",
            "ANY",
            "ALL",
            'ANY ""',
            'ANY "ITEM_ID Target A',
            'ITEM_ID Target A"B"',
            'ITEM_ID Target ""',
            "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY Target unexpected",
        ]
        for condition in conditions:
            with self.subTest(condition=condition):
                self.assertFalse(queries.reference_matches(condition, "A", record()))
                self.assertFalse(queries.purchase_matches(condition, "A", record()))

    def test_single_item_queries_use_strict_objects_and_exact_identity(self):
        for query, expected in [
            ("A", True),
            ("(O)A", True),
            ("B", False),
            ("(BC)A", False),
            ("(O)", False),
            (" A ", False),
            ("", False),
            (None, False),
            (" ", False),
        ]:
            with self.subTest(query=query):
                self.assertIs(
                    queries.query_matches(query, "A", record(), avoid_repeat=False),
                    expected,
                )

    def test_object_pool_aliases_do_not_admit_other_types_or_unknown_flags(self):
        for opcode in ("ALL_ITEMS", "RANDOM_ITEMS"):
            for source_type in ("(O)", "Object", "O"):
                with self.subTest(opcode=opcode, source_type=source_type):
                    self.assertTrue(
                        queries.query_matches(
                            opcode + " " + source_type,
                            "Mod_Seed",
                            record(),
                            avoid_repeat=True,
                        )
                    )
        for query in (
            "ALL_ITEMS (BC)",
            "ALL_ITEMS (F)",
            "ALL_ITEMS (O) @unknown",
            "ITEMS_SOLD_BY_PLAYER (O)",
            "FLAVORED_ITEM Bait (O)A",
            "ALL_ITEMS",
            "RANDOM_ITEMS",
            "rsv_choose_k",
        ):
            with self.subTest(query=query):
                self.assertFalse(
                    queries.query_matches(query, "A", record(), avoid_repeat=False)
                )

    def test_random_object_numeric_ranges_are_inclusive_and_do_not_coerce_mod_ids(self):
        query = "RANDOM_ITEMS (O) 2 789 @requirePrice @isRandomSale"
        for item_id, expected in [
            ("1", False),
            ("2", True),
            ("789", True),
            ("790", False),
            ("Mod_Seed", False),
        ]:
            with self.subTest(item_id=item_id):
                self.assertIs(
                    queries.query_matches(query, item_id, record(), avoid_repeat=True),
                    expected,
                )
        self.assertTrue(
            queries.query_matches(
                "RANDOM_ITEMS Object 2", "800", record(), avoid_repeat=False
            )
        )
        self.assertTrue(
            queries.query_matches(
                "RANDOM_ITEMS O -2 2", "-2", record(), avoid_repeat=False
            )
        )
        for query in (
            "RANDOM_ITEMS (O) 3 2",
            "RANDOM_ITEMS (O) 1 2 3",
            "ALL_ITEMS (O) 2",
            "RANDOM_ITEMS (O) 1.5",
            "RANDOM_ITEMS (O) 2 @requirePrice 3",
        ):
            with self.subTest(query=query):
                self.assertFalse(
                    queries.query_matches(query, "2", record(), avoid_repeat=False)
                )

    def test_pool_flags_keep_positive_source_price_and_random_sale_eligibility_distinct(
        self,
    ):
        query = "RANDOM_ITEMS (O) @requirePrice @isRandomSale"
        self.assertTrue(queries.query_matches(query, "A", record(), avoid_repeat=False))
        for obj in (
            record(Price=0),
            record(Price=-1),
            record(ExcludeFromRandomSale=True),
            {},
        ):
            with self.subTest(obj=obj):
                self.assertFalse(
                    queries.query_matches(query, "A", obj, avoid_repeat=False)
                )
        self.assertTrue(
            queries.query_matches(
                "ALL_ITEMS (O)",
                "A",
                record(Price=0, ExcludeFromRandomSale=True),
                avoid_repeat=False,
            )
        )

    def test_rsv_choose_k_uses_verified_positive_count_without_avoid_repeat(self):
        query = "rsv_choose_k 8 (O)633 (O)835 (O)69 (W)69"
        for item_id, avoid_repeat, expected in [
            ("69", False, True),
            ("835", False, True),
            ("69", True, False),
            ("A", False, False),
        ]:
            with self.subTest(item_id=item_id, avoid_repeat=avoid_repeat):
                self.assertIs(
                    queries.query_matches(
                        query, item_id, record(), avoid_repeat=avoid_repeat
                    ),
                    expected,
                )
        for query in (
            "rsv_choose_k 0 (O)69",
            "rsv_choose_k -1 (O)69",
            "rsv_choose_k 1.5 (O)69",
            "rsv_choose_k 1",
            "rsv_choose_k nope (O)69",
        ):
            with self.subTest(query=query):
                self.assertFalse(
                    queries.query_matches(query, "69", record(), avoid_repeat=False)
                )

    def test_invalid_explicit_input_types_and_nonfinite_required_prices_are_rejected(
        self,
    ):
        for value in (True, 472, [], {}):
            with self.subTest(value=value), self.assertRaises(TypeError):
                queries.object_id(value)
        for function in (queries.reference_matches, queries.purchase_matches):
            with self.subTest(function=function.__name__), self.assertRaises(TypeError):
                function([], "A", record())
            with self.assertRaises(ValueError):
                function(None, "", record())
            with self.assertRaises(TypeError):
                function(None, "A", [])
        for value in (None, 0, 1, "false"):
            with self.subTest(avoid_repeat=value), self.assertRaises(TypeError):
                queries.query_matches(None, "A", record(), avoid_repeat=value)
        for value in (True, "20", math.inf, -math.inf, math.nan):
            with self.subTest(price=value), self.assertRaises(ValueError):
                queries.query_matches(
                    "ALL_ITEMS (O) @requirePrice",
                    "A",
                    record(Price=value),
                    avoid_repeat=False,
                )
        with self.assertRaises(TypeError):
            queries.query_matches(
                "ALL_ITEMS (O) @isRandomSale",
                "A",
                record(ExcludeFromRandomSale=1),
                avoid_repeat=False,
            )

    def test_real_calls_do_not_mutate_source_record_or_query(self):
        obj = record()
        original = deepcopy(obj)
        self.assertTrue(
            queries.reference_matches(
                "ITEM_CONTEXT_TAG Target source_tag category_seeds", "A", obj
            )
        )
        self.assertTrue(
            queries.purchase_matches(
                'ALL "ITEM_ID Target A B" "ITEM_CATEGORY Target -74"', "A", obj
            )
        )
        self.assertTrue(
            queries.query_matches(
                "RANDOM_ITEMS (O) @requirePrice @isRandomSale",
                "A",
                obj,
                avoid_repeat=False,
            )
        )
        self.assertEqual(obj, original)

    def test_fresh_import_and_real_calls_do_not_read_files_or_environment(self):
        script = r"""
import sys
import os
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Object queries must not read files or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import object_queries as q

    obj = {
        "Name": "Fixture Seed",
        "Category": -74,
        "Price": 20,
        "ContextTags": ["source_tag"],
    }
    assert q.object_id("(O)A") == "A"
    assert q.reference_matches("ITEM_ID Target (BC)A B", "A", obj)
    assert not q.reference_matches("ITEM_ID Target A B", "B", obj)
    assert q.purchase_matches(
        'ANY "ITEM_ID Target B" "ITEM_CONTEXT_TAG Target source_tag"', "A", obj
    )
    assert q.query_matches("ALL_ITEMS (O) @requirePrice", "A", obj, avoid_repeat=False)
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.planting_acquisition",
        "stardew_guide.data.purchase_availability",
        "stardew_guide.data.woody_acquisition",
        "stardew_guide.build.stages.compute",
    }
    & sys.modules.keys()
)
"""
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                "-c",
                script,
                str(WORK / "pipeline/src"),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
