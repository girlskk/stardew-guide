"""Independent existing-stock expense and unknown purchase quote boundaries."""

import math
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
import stardew_guide.data.planting_acquisition as acquisition  # noqa: E402
from stardew_guide.data.planting_acquisition import seed_cost  # noqa: E402
from stardew_guide.domain.crops.seed_costs import effective_seed_cost  # noqa: E402


class SeedExpenseTests(unittest.TestCase):
    def test_owned_nonpurchasable_stock_does_not_charge_unknown_acquisition(self):
        self.assertEqual(
            effective_seed_cost(
                None, planting_id="fixture-seed", gold_purchase_available=False
            ),
            0,
        )

    def test_owned_nonpurchasable_stock_does_not_charge_barter_materials(self):
        # Four broccoli seeds at the material valuation 25g each do not
        # retrospectively charge the owner another 100g to plant them.
        cost = effective_seed_cost(
            25, planting_id="fixture-seed", gold_purchase_available=False
        )
        self.assertEqual(4 * 70 - 4 * cost, 280)

    def test_known_buyable_seed_retains_verified_quote(self):
        self.assertEqual(
            effective_seed_cost(
                20, planting_id="fixture-seed", gold_purchase_available=True
            ),
            20,
        )
        self.assertEqual(
            effective_seed_cost(
                7.5, planting_id="fixture-seed", gold_purchase_available=True
            ),
            7.5,
        )

    def test_missing_buyable_quote_stays_unknown(self):
        self.assertIsNone(
            effective_seed_cost(
                None, planting_id="fixture-seed", gold_purchase_available=True
            )
        )

    def test_known_free_purchase_is_distinct_from_unknown(self):
        self.assertEqual(
            effective_seed_cost(
                0, planting_id="fixture-seed", gold_purchase_available=True
            ),
            0,
        )

    def test_explicit_eligibility_required(self):
        for value in (None, 0, 1, "不可购买", "false"):
            with self.subTest(value=value), self.assertRaises(TypeError):
                effective_seed_cost(
                    None, planting_id="fixture-seed", gold_purchase_available=value
                )

    def test_invalid_reference_values_fail_even_without_purchase(self):
        for value in (-1, math.inf, -math.inf, math.nan, True, "20"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                effective_seed_cost(
                    value, planting_id="fixture-seed", gold_purchase_available=False
                )

    def test_owned_ancient_fruit_uses_no_cash_seed_input(self):
        for available in (True, False):
            for quote in (None, 0, 8000):
                self.assertEqual(
                    effective_seed_cost(
                        quote, planting_id="499", gold_purchase_available=available
                    ),
                    0,
                )
        self.assertEqual(
            effective_seed_cost(
                8000, planting_id="other-seed", gold_purchase_available=True
            ),
            8000,
        )

    def test_seed_identity_is_required_and_not_coerced(self):
        for identity in (None, 499, "", " "):
            with self.subTest(identity=identity), self.assertRaises(ValueError):
                effective_seed_cost(
                    8000, planting_id=identity, gold_purchase_available=True
                )


class SeedQuoteTests(unittest.TestCase):
    """Known shop prices remain prices even when supply is restricted."""

    @staticmethod
    def offer(price, *, limited=True, trade=False, condition=""):
        return {
            "price": price,
            "limited": limited,
            "trade": trade,
            "condition": condition,
            "note": "",
            "festival": False,
            "shop": "fixture shop",
            "shopId": "fixture-shop",
            "rule": "fixture-rule",
        }

    def quote(self, offers):
        # Explicit source fixtures isolate price/supply semantics from file I/O.
        with patch(
            "stardew_guide.data.planting_acquisition.offers", return_value=offers
        ):
            return seed_cost("fixture-seed", {})

    def test_limited_ancient_seed_quote_is_not_unknown(self):
        # Captured SVE YellowJunimoVendor: ancient seeds cost 8000g, stock 10.
        result = self.quote([self.offer(8000)])
        price = result["price"]
        self.assertEqual(price, 8000)
        self.assertEqual(
            effective_seed_cost(price, planting_id="499", gold_purchase_available=True),
            0,
        )
        self.assertEqual(
            550
            - effective_seed_cost(
                price, planting_id="499", gold_purchase_available=True
            ),
            550,
        )
        self.assertEqual(result["status"], "限量／随机获取；不作无限购种")
        self.assertIn("fixture-shop/fixture-rule", result["detail"])
        self.assertIs(result["quoteFound"], True)

    def test_random_appearance_does_not_erase_coffee_or_bramble_price(self):
        # Traveler coffee: 2500g at 25%; BF stone bramble: 2g at 50%.
        for price, condition in ((2500, "RANDOM 0.25"), (2, "RANDOM 0.5")):
            with self.subTest(price=price):
                result = self.quote([self.offer(price, condition=condition)])
                self.assertEqual(result["price"], price)
                self.assertEqual(result["status"], "限量／随机获取；不作无限购种")
                self.assertIn("条件：" + condition, result["detail"])

    def test_rare_seed_fixed_limited_quote_is_1000(self):
        # Captured Traveler spring/summer rare seed is 1000g, normally stock 1.
        result = self.quote([self.offer(1000, condition="SEASON spring summer")])
        self.assertEqual(result["price"], 1000)
        self.assertEqual(3000 - result["price"], 2000)

    def test_repeatable_quote_stays_preferred_over_cheaper_limited_quote(self):
        result = self.quote([self.offer(20, limited=False), self.offer(2)])
        self.assertEqual(result["price"], 20)

    def test_unresolved_buyable_quote_stays_unknown(self):
        result = self.quote([self.offer(None)])
        self.assertIsNone(result["price"])
        self.assertIs(result["quoteFound"], False)
        self.assertIsNone(
            effective_seed_cost(
                result["price"],
                planting_id="fixture-seed",
                gold_purchase_available=True,
            )
        )

    def test_limited_barter_reference_policy_is_unchanged(self):
        result = self.quote([self.offer(750, trade=True)])
        self.assertIsNone(result["price"])
        self.assertIs(result["quoteFound"], True)
        self.assertEqual(
            effective_seed_cost(
                result["price"],
                planting_id="fixture-seed",
                gold_purchase_available=False,
            ),
            0,
        )

    def test_regular_barter_reference_policy_is_unchanged(self):
        result = self.quote([self.offer(25, limited=False, trade=True)])
        self.assertEqual(result["price"], 25)
        self.assertEqual(
            effective_seed_cost(
                result["price"],
                planting_id="fixture-seed",
                gold_purchase_available=False,
            ),
            0,
        )

    def test_reference_identity_and_found_flag_do_not_use_display_text(self):
        unknown = self.offer(None)
        known = self.offer(750, trade=True)
        known["shop"] = "获取条件待确认"
        known["rule"] = "known-barter"
        result = self.quote([unknown, known])
        self.assertEqual(
            list(result), ["price", "shop", "status", "detail", "quoteFound"]
        )
        self.assertIsNone(result["price"])
        self.assertEqual(result["shop"], "获取条件待确认")
        self.assertIn("known-barter", result["detail"])
        self.assertIs(result["quoteFound"], True)


class SeedOfferAdapterTests(unittest.TestCase):
    """Current source currency/stock eligibility remains separate from price."""

    objects = {"fixture-seed": {"Name": "Fixture Seed", "Price": 10, "Category": -74}}

    @staticmethod
    def entry(**values):
        return {
            "Id": "fixture-rule",
            "ItemId": "(O)fixture-seed",
            "Price": 20,
            "AvailableStock": -1,
            **values,
        }

    def quote(self, shops):
        with patch.object(acquisition, "shop_asset", return_value=shops):
            return acquisition.offers("fixture-seed", self.objects), seed_cost(
                "fixture-seed", self.objects
            )

    def test_non_gold_currency_cannot_supply_a_gold_reference_quote(self):
        non_gold = {"Currency": 1, "Items": [self.entry(Price=2)]}
        offers, result = self.quote({"token-shop": non_gold})
        self.assertEqual(offers, [])
        self.assertIsNone(result["price"])
        self.assertIs(result["quoteFound"], False)
        offers, result = self.quote(
            {
                "token-shop": non_gold,
                "gold-shop": {"Currency": 0, "Items": [self.entry()]},
            }
        )
        self.assertEqual([offer["shopId"] for offer in offers], ["gold-shop"])
        self.assertEqual(result["price"], 20)
        self.assertEqual(result["shop"], "gold-shop")

    def test_explicit_zero_stock_or_max_items_is_not_a_quote_or_free_seed(self):
        for field in ("AvailableStock", "MaxItems"):
            with self.subTest(field=field):
                inactive = self.entry(**{field: 0}, Price=1)
                offers, result = self.quote({"fixture-shop": {"Items": [inactive]}})
                self.assertEqual(offers, [])
                self.assertIsNone(result["price"])
                self.assertIs(result["quoteFound"], False)
                offers, result = self.quote(
                    {"fixture-shop": {"Items": [inactive, self.entry(Id="active")]}}
                )
                self.assertEqual([offer["rule"] for offer in offers], ["active"])
                self.assertEqual(result["price"], 20)

    def test_zero_gold_price_is_known_and_never_erased_by_truthiness(self):
        offers, result = self.quote(
            {"free-gold-shop": {"Items": [self.entry(Price=0)]}}
        )
        self.assertEqual(offers[0]["price"], 0)
        self.assertEqual(result["price"], 0)
        self.assertIs(result["quoteFound"], True)
        self.assertEqual(
            effective_seed_cost(
                result["price"],
                planting_id="fixture-seed",
                gold_purchase_available=True,
            ),
            0,
        )

    def test_non_gold_shop_explicit_barter_retains_material_reference(self):
        objects = {**self.objects, "material": {"Name": "Material", "Price": 7}}
        shops = {
            "token-shop": {
                "Currency": 1,
                "Items": [
                    self.entry(Price=250, TradeItemId="(O)material", TradeItemAmount=3)
                ],
            }
        }
        with patch.object(acquisition, "shop_asset", return_value=shops):
            offers = acquisition.offers("fixture-seed", objects)
            result = seed_cost("fixture-seed", objects)
        self.assertEqual(offers[0]["price"], 21)
        self.assertIs(offers[0]["trade"], True)
        self.assertEqual(result["price"], 21)
        self.assertIs(result["quoteFound"], True)
        self.assertIn("兑换 3×material", result["detail"])
        # Material valuation is still not a gold purchase expense.
        self.assertEqual(
            effective_seed_cost(
                result["price"],
                planting_id="fixture-seed",
                gold_purchase_available=False,
            ),
            0,
        )


class AcquisitionIdentityContracts(unittest.TestCase):
    def test_retired_seasonal_combinations_have_no_special_source_handlers(self):
        import stardew_guide.data.processing_special_acquisition as special
        import stardew_guide.data.vanilla_support as vanilla

        self.assertFalse(hasattr(special, "WILD"))
        self.assertFalse(hasattr(special, "wild_seeds"))
        self.assertFalse(hasattr(vanilla, "WILD"))
        with patch.object(
            special,
            "asset",
            side_effect=AssertionError("No retired source evidence is read"),
        ):
            for seed in ("495", "496", "497", "498"):
                self.assertIsNone(
                    special.special_acquisition(
                        {"seed": seed, "nativeSeedId": seed, "harvestRuleId": "normal"},
                        {"objects": {}},
                    )
                )

    def test_generic_crafting_reference_cost_still_supports_fiber_seeds(self):
        import stardew_guide.data.vanilla_support as vanilla

        recipes = {"Fiber Seeds": "770 1 92 5 330 1/Field/885 4/false/null"}
        objects = {"770": {"Price": 0}, "92": {"Price": 2}, "330": {"Price": 20}}
        with patch.object(vanilla, "asset", return_value=recipes):
            self.assertEqual(vanilla.crafting_cost("885", objects), 7.5)
            self.assertEqual(vanilla.seed_cost("885", objects)[0], 7.5)

    def qi_source(self, title, *, rule="QI_BEANS, DROP_QI_BEANS"):
        import stardew_guide.data.processing_special_acquisition as special

        orders = {
            "QiChallenge2": {
                "Name": "[QiChallenge2_Name]",
                "OrderType": "Qi",
                "SpecialRule": rule,
            }
        }
        locations = {
            "Default": {
                "ArtifactSpots": [
                    {
                        "ItemId": "(O)890",
                        "Condition": "PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current DROP_QI_BEANS",
                        "MinStack": 2,
                        "MaxStack": 5,
                        "Chance": 0.25,
                    }
                ]
            }
        }

        def supplement(filename):
            return (
                orders
                if filename == "Data_SpecialOrders.json"
                else {"QiChallenge2_Name": title}
            ), "fixture/" + filename

        special.qi_bean.cache_clear()
        self.addCleanup(special.qi_bean.cache_clear)
        with (
            patch.object(special, "_supplement", side_effect=supplement),
            patch.object(special, "asset", return_value=locations),
            patch.object(
                special,
                "_asset_source",
                side_effect=lambda asset, key: asset + "#" + key,
            ),
        ):
            return special.qi_bean()

    def test_qi_order_identity_survives_translation_and_shared_title(self):
        first = self.qi_source("A renamed order")
        second = self.qi_source("另一个订单也可以使用此标题")
        self.assertIn("A renamed order", first["summary"])
        self.assertIn("另一个订单也可以使用此标题", second["summary"])
        self.assertEqual(first["sources"], second["sources"])
        self.assertEqual(first["notes"], second["notes"])
        self.assertTrue(any(ref.endswith("#QiChallenge2") for ref in first["sources"]))

    def test_qi_order_display_cannot_restore_an_invalid_rule(self):
        with self.assertRaisesRegex(ValueError, "Qi bean order rule"):
            self.qi_source("齐先生的作物", rule="ANOTHER_ORDER")

    def fern_source(self, native_code, *, loot_code=None):
        import stardew_guide.data.processing_mod_acquisition as mod

        seed = mod.SVE_ID + "Ancient_Ferns_Seed"
        area = {
            "UniqueAreaID": "Ancient Ferns Spawns",
            "MapName": "Woods",
            "DaysUntilSpawnsExpire": 1,
            "MinimumSpawnsPerDay": 1,
            "MaximumSpawnsPerDay": 2,
            "SpawnTiming": {"StartTime": 600, "EndTime": 600},
            "ExtraConditions": {"Days": ["1", "3", "6", "10", "15", "24", "28"]},
        }
        for season in ("Spring", "Summer", "Fall", "Winter"):
            area[season + "ItemIndex"] = [
                {
                    "Category": "Buried",
                    "contents": [native_code if loot_code is None else loot_code],
                }
            ]
        source = {
            "ForageSpawnEnabled": True,
            "Forage_Spawn_Settings": {"Areas": [area]},
        }
        # The source protocol's reference code is an attribute of the explicit
        # ID record. Another object may share its display label without joining.
        objects = {
            seed: {"Name": native_code, "DisplayName": "Same translated label"},
            "unrelated:seed": {
                "Name": "Other code",
                "DisplayName": "Same translated label",
            },
        }
        mod._sve.cache_clear()
        self.addCleanup(mod._sve.cache_clear)
        with (
            patch.object(mod, "_mod_source", return_value=(source, "fixture/FTM")),
            patch.object(mod, "asset", return_value=objects),
            patch.object(
                mod, "_asset_source", side_effect=lambda asset, key: asset + "#" + key
            ),
        ):
            return mod._sve(seed)

    def test_native_external_reference_is_read_from_object_id(self):
        first = self.fern_source("Native code unrelated to ID spelling")
        second = self.fern_source("Another native code, same explicit ID")
        self.assertEqual(first, second)
        self.assertIn(
            "Data/Objects#FlashShifter.StardewValleyExpandedCP_Ancient_Ferns_Seed",
            first["sources"],
        )

    def test_display_or_id_spelling_cannot_restore_wrong_external_reference(self):
        with self.assertRaisesRegex(
            ValueError, "processing ancient fern seasonal item"
        ):
            self.fern_source("Current native code", loot_code="Ancient Ferns Seed")


if __name__ == "__main__":
    unittest.main()
