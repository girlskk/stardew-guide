"""Independent shop reference arithmetic and candidate-selection contracts."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def modifier(operation, amount, **extra):
    return {"Modification": operation, "Amount": amount, **extra}


def offer(price, *, limited=False, trade=False):
    return {"price": price, "limited": limited, "trade": trade}


class ShopPriceContracts(unittest.TestCase):
    def test_fresh_import_and_real_calls_read_no_files_or_environment(self):
        script = r"""
import sys
import os
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Shop price rules must not read files or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import shop_prices

    assert shop_prices.constant_condition('ANY "false, YEAR 2" "YEAR 3"') is None
    assert (
        shop_prices.modified_price(
            2400,
            [
                {"Modification": "Multiply", "Amount": 2.5},
                {"Modification": "Multiply", "Amount": 0.5},
            ],
            "Minimum",
        )
        == 1200
    )
    assert (
        shop_prices.offer_price(
            3,
            {"PriceModifiers": [{"Modification": "Multiply", "Amount": 0.5}]},
            {"PriceModifiers": [{"Modification": "Multiply", "Amount": 1.5}]},
        )
        == 1
    )
    assert shop_prices.reference_quote(
        [
            {"price": None, "limited": False, "trade": False},
            {"price": 0, "limited": True, "trade": False},
        ]
    ) == {"offerIndex": 1, "price": 0}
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

    def test_constant_conditions_are_three_state_and_respect_quoted_commas(self):
        from stardew_guide.domain.crops import shop_prices

        for query in (None, "", " ", "true", "!false", "TRUE, !FALSE"):
            with self.subTest(query=query):
                self.assertIs(shop_prices.constant_condition(query), True)
        for query in (
            "false",
            "!true",
            "YEAR 2, false",
            "!true, SYNCED_RANDOM day seeds 0.6",
        ):
            with self.subTest(query=query):
                self.assertIs(shop_prices.constant_condition(query), False)
        for query in (
            "YEAR 2",
            "PLAYER_FRIENDSHIP_POINTS Current Kimpoi 2000",
            'ANY "false, YEAR 2" "YEAR 3"',
            'ALL "true, YEAR 2" "YEAR 3"',
        ):
            with self.subTest(query=query):
                self.assertIsNone(shop_prices.constant_condition(query))

    def test_modes_apply_modifiers_to_original_or_preceding_value(self):
        from stardew_guide.domain.crops import shop_prices

        modifiers = [modifier("Multiply", 2.5), modifier("Multiply", 0.5)]
        for mode, expected in [
            ("Stack", 3000),
            ("Minimum", 1200),
            ("Maximum", 6000),
            (0, 3000),
            (1, 1200),
            (2, 6000),
            (None, 3000),
        ]:
            with self.subTest(mode=mode):
                self.assertEqual(
                    shop_prices.modified_price(2400, modifiers, mode), expected
                )

    def test_source_operation_names_and_integer_enums_have_fixed_results(self):
        from stardew_guide.domain.crops import shop_prices

        for code, name, amount, expected in [
            (0, "Add", 3, 13),
            (1, "Subtract", 3, 7),
            (2, "Multiply", 3, 30),
            (3, "Divide", 4, 2),
            (4, "Set", 4, 4),
        ]:
            for operation in (code, name):
                with self.subTest(operation=operation):
                    self.assertEqual(
                        shop_prices.modified_price(10, [modifier(operation, amount)]),
                        expected,
                    )

    def test_one_layer_keeps_fractions_until_its_final_truncation(self):
        from stardew_guide.domain.crops import shop_prices

        self.assertEqual(
            shop_prices.modified_price(
                3, [modifier("Multiply", 0.5), modifier("Multiply", 1.5)]
            ),
            2,
        )
        self.assertEqual(shop_prices.modified_price(10.9, []), 10)
        self.assertEqual(shop_prices.modified_price(10.9, None), 10)
        self.assertEqual(shop_prices.modified_price(3, [modifier("Subtract", 5.5)]), -2)
        self.assertEqual(shop_prices.modified_price(10, [modifier("Add", -2.5)]), 7)

    def test_item_then_shop_layers_truncate_separately_and_can_be_ignored(self):
        from stardew_guide.domain.crops import shop_prices

        entry = {"PriceModifiers": [modifier("Multiply", 0.5)]}
        shop = {"PriceModifiers": [modifier("Multiply", 1.5)]}
        self.assertEqual(shop_prices.offer_price(3, entry, shop), 1)
        self.assertEqual(
            shop_prices.offer_price(
                3, {**entry, "IgnoreShopPriceModifiers": True}, shop
            ),
            1,
        )
        self.assertEqual(
            shop_prices.offer_price(
                10, {**entry, "IgnoreShopPriceModifiers": True}, shop
            ),
            5,
        )
        self.assertEqual(shop_prices.offer_price(10, entry, shop), 7)
        self.assertEqual(shop_prices.offer_price(None, entry, shop), None)

    def test_unknown_conditions_need_a_reference_anchor_or_explicit_inclusion(self):
        from stardew_guide.domain.crops import shop_prices

        condition = "PLAYER_FRIENDSHIP_POINTS Current Kimpoi 2000"
        conditional = modifier("Multiply", 0.5, Condition=condition)
        self.assertIsNone(shop_prices.modified_price(2400, [conditional]))
        modifiers = [modifier("Multiply", 2.5), conditional]
        self.assertEqual(shop_prices.modified_price(2400, modifiers, "Minimum"), 6000)
        self.assertEqual(
            shop_prices.modified_price(2400, modifiers, "Minimum", (condition,)), 1200
        )
        self.assertEqual(
            shop_prices.modified_price(2400, modifiers, "Stack", (condition,)), 3000
        )
        self.assertEqual(
            shop_prices.modified_price(20, [modifier("Set", 1, Condition="false")]), 20
        )
        self.assertEqual(
            shop_prices.modified_price(
                20,
                [modifier("Set", 1, Condition="false")],
                include_conditions=("false",),
            ),
            20,
        )

    def test_unknown_operations_modes_random_amounts_and_zero_division_stay_unknown(
        self,
    ):
        from stardew_guide.domain.crops import shop_prices

        for operation in ("Unknown", 9, None):
            with self.subTest(operation=operation):
                self.assertIsNone(
                    shop_prices.modified_price(10, [modifier(operation, 2)])
                )
        for mode in ("Unknown", 9):
            with self.subTest(mode=mode):
                self.assertIsNone(shop_prices.modified_price(10, [], mode))
        self.assertIsNone(shop_prices.modified_price(10, [modifier("Divide", 0)]))
        self.assertIsNone(
            shop_prices.modified_price(10, [modifier("Set", 0, RandomAmount=[50, 60])])
        )
        self.assertEqual(
            shop_prices.modified_price(10, [modifier("Multiply", 2, RandomAmount=[])]),
            20,
        )
        self.assertEqual(
            shop_prices.modified_price(
                10, [modifier("Multiply", 2, RandomAmount=None)]
            ),
            20,
        )

    def test_reference_selection_prioritizes_repeatability_before_gold(self):
        from stardew_guide.domain.crops import shop_prices

        offers = [offer(None), offer(2, limited=True), offer(25, trade=True)]
        self.assertEqual(
            shop_prices.reference_quote(offers), {"offerIndex": 2, "price": 25}
        )
        self.assertEqual(
            shop_prices.reference_quote([offer(20), offer(2, limited=True)]),
            {"offerIndex": 0, "price": 20},
        )

    def test_reference_selection_prioritizes_gold_then_price_and_keeps_first_tie(self):
        from stardew_guide.domain.crops import shop_prices

        offers = [offer(1, trade=True), offer(20), offer(10), offer(10)]
        self.assertEqual(
            shop_prices.reference_quote(offers), {"offerIndex": 2, "price": 10}
        )
        offers[2]["label"] = "translation does not select another source"
        self.assertEqual(
            shop_prices.reference_quote(offers), {"offerIndex": 2, "price": 10}
        )

    def test_limited_gold_is_known_but_limited_barter_reference_remains_null(self):
        from stardew_guide.domain.crops import shop_prices

        self.assertEqual(
            shop_prices.reference_quote([offer(2500, limited=True)]),
            {"offerIndex": 0, "price": 2500},
        )
        self.assertEqual(
            shop_prices.reference_quote([offer(750, limited=True, trade=True)]),
            {"offerIndex": 0, "price": None},
        )
        self.assertEqual(
            shop_prices.reference_quote([offer(25, trade=True)]),
            {"offerIndex": 0, "price": 25},
        )

    def test_zero_unknown_and_fractional_reference_prices_are_distinct(self):
        from stardew_guide.domain.crops import shop_prices

        self.assertIsNone(shop_prices.reference_quote([]))
        self.assertIsNone(shop_prices.reference_quote([offer(None)]))
        self.assertEqual(
            shop_prices.reference_quote([offer(None), offer(0)]),
            {"offerIndex": 1, "price": 0},
        )
        value = shop_prices.reference_quote([offer(7.5)])
        self.assertEqual(value, {"offerIndex": 0, "price": 7.5})
        self.assertIs(type(value["price"]), float)
        self.assertEqual(shop_prices.modified_price(0, []), 0)
        self.assertIsNone(shop_prices.modified_price(None, []))

    def test_invalid_numbers_flags_and_structures_are_rejected(self):
        from stardew_guide.domain.crops import shop_prices

        for value in (True, "10", float("nan"), float("inf"), float("-inf")):
            with self.subTest(value=value), self.assertRaises((TypeError, ValueError)):
                shop_prices.modified_price(value, [])
            with self.subTest(amount=value), self.assertRaises((TypeError, ValueError)):
                shop_prices.modified_price(10, [modifier("Add", value)])
            with self.subTest(random=value), self.assertRaises((TypeError, ValueError)):
                shop_prices.modified_price(
                    10, [modifier("Set", 0, RandomAmount=[value])]
                )
        for kwargs in (
            {"mode": True},
            {"mode": 0.0},
            {"include_conditions": "YEAR 2"},
            {"include_conditions": [True]},
        ):
            with self.subTest(kwargs=kwargs), self.assertRaises(TypeError):
                shop_prices.modified_price(10, [], **kwargs)
        for query in (True, 1, [], {}):
            with self.subTest(query=query), self.assertRaises(TypeError):
                shop_prices.constant_condition(query)
        for mods in ("x", {}, [1]):
            with self.subTest(mods=mods), self.assertRaises(TypeError):
                shop_prices.modified_price(10, mods)
        for operation in (True, 2.0, []):
            with self.subTest(operation=operation), self.assertRaises(TypeError):
                shop_prices.modified_price(10, [modifier(operation, 1)])
        for ignore in (None, 0, "false"):
            with self.subTest(ignore=ignore), self.assertRaises(TypeError):
                shop_prices.offer_price(10, {"IgnoreShopPriceModifiers": ignore}, {})

    def test_invalid_unselected_reference_candidates_fail_instead_of_disappearing(self):
        from stardew_guide.domain.crops import shop_prices

        for price in (-1, True, "10", float("nan"), float("inf"), float("-inf")):
            with self.subTest(price=price), self.assertRaises((TypeError, ValueError)):
                shop_prices.reference_quote([offer(1), offer(price, limited=True)])
        for field in ("limited", "trade"):
            for value in (None, 0, 1, "false"):
                with (
                    self.subTest(field=field, value=value),
                    self.assertRaises(TypeError),
                ):
                    shop_prices.reference_quote(
                        [offer(1), {**offer(None), field: value}]
                    )
        for value in ({}, "offers", [1]):
            with self.subTest(value=value), self.assertRaises(TypeError):
                shop_prices.reference_quote(value)
        with self.assertRaises(KeyError):
            shop_prices.reference_quote([{"price": 20}])

    def test_all_inputs_are_unmodified_and_reference_output_is_independent(self):
        from stardew_guide.domain.crops import shop_prices

        entry = {"PriceModifiers": [modifier("Multiply", 0.5)]}
        shop = {"PriceModifiers": [modifier("Add", 2)]}
        offers = [offer(5), offer(5)]
        before = deepcopy((entry, shop, offers))
        self.assertEqual(shop_prices.offer_price(10, entry, shop), 7)
        value = shop_prices.reference_quote(offers)
        value["price"] = 999
        value["offerIndex"] = 1
        self.assertEqual((entry, shop, offers), before)


if __name__ == "__main__":
    unittest.main()
