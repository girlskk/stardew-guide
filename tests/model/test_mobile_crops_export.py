"""Native annual-crop projection contract and independent numeric regressions."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.mobile_crops import project
from stardew_guide.data.mobile_seed_acquisition import (
    ancient_seed_museum,
    coffee_drop,
    contains_offer_rule,
    declared_shop_dependencies,
    price_for_route,
    project_offers,
    random_seed_offers,
    readable_conditions,
)
from stardew_guide.data.source_json import read_source_json
from stardew_guide.domain.crops.harvest import farming_experience
from stardew_guide.domain.crops.shop_prices import offer_price_range

WORK = Path(__file__).resolve().parents[2]


class Localizer:
    strings = {}

    def asset_label(self, asset, key):
        return key

    def references(self, *args, **kwargs):
        return []

    def resolve(self, value, **kwargs):
        return value


class CropProjectionTests(unittest.TestCase):
    def inputs(self):
        objects = {
            "454": dict(
                Name="Ancient Fruit",
                DisplayName="上古水果",
                Description="原生说明",
                Category=-79,
                Price=550,
                Edibility=-300,
            ),
            "499": dict(
                Name="Ancient Seeds",
                DisplayName="上古种子",
                Description="种子说明",
                Category=-74,
                Price=30,
                Edibility=-300,
            ),
            "another-seed": dict(
                Name="Another Seed",
                DisplayName="另一种子",
                Description="另一说明",
                Category=-74,
                Price=10,
                Edibility=-300,
            ),
        }
        for identity, name in [
            ("368", "Basic Fertilizer"),
            ("369", "Quality Fertilizer"),
            ("919", "Deluxe Fertilizer"),
            ("370", "Basic Retaining Soil"),
            ("371", "Quality Retaining Soil"),
            ("920", "Deluxe Retaining Soil"),
            ("465", "Speed-Gro"),
            ("466", "Deluxe Speed-Gro"),
            ("918", "Hyper Speed-Gro"),
        ]:
            objects[identity] = dict(
                Name=name,
                DisplayName="土壤" + identity,
                Category=-19,
                Price=0,
                Edibility=-300,
            )
        crop = dict(
            Seasons=["spring", "summer", "fall"],
            DaysInPhase=[2, 7, 7, 7, 5],
            RegrowDays=7,
            HarvestItemId="454",
            IsRaised=False,
            HarvestMethod="Grab",
        )
        extracted = dict(
            objects=objects,
            crops={"499": crop, "another-seed": dict(crop, Seasons=["winter"])},
            extras={},
        )
        return dict(
            profile="vanilla",
            provenance=dict(sourceId="native-test", gameVersion="1.6.15"),
            packs=[],
            extracted=extracted,
            sources=dict(
                profile="vanilla",
                localizer=Localizer(),
                assets={"Data/Buffs": {}},
                vanilla={},
                mods=[],
            ),
            owners={native: "V" for native in objects},
            icons={native: "crops/vanilla/" + native + ".png" for native in objects},
            acquisition={
                seed: dict(coverage="unknown", offers=[], methods=[])
                for seed in extracted["crops"]
            },
            cultivation={
                (seed, "normal"): dict(notes=[], sources=["native-crop#" + seed])
                for seed in extracted["crops"]
            },
        )

    def test_native_harvest_identity_groups_distinct_seeds_and_keeps_seasons(self):
        output = project(**self.inputs())
        self.assertEqual(len(output["crops"]), 1)
        crop = output["crops"][0]
        self.assertEqual(crop["id"], "454")
        self.assertEqual(
            [row["seed"]["id"] for row in crop["plantings"]], ["499", "another-seed"]
        )
        self.assertEqual(crop["plantings"][1]["seasons"], ["winter"])
        self.assertEqual(
            crop["plantings"][0]["id"], '["crop-harvest","499","normal","454"]'
        )

    def test_native_price_rounding_and_agriculturist_are_not_screenshot_values(self):
        crop = project(**self.inputs())["crops"][0]
        self.assertEqual(crop["prices"], [[550, 687, 825, 1100], [605, 755, 907, 1210]])
        self.assertEqual(crop["plantings"][0]["growthDays"], 28)
        self.assertNotIn("agriculturistGrowthDays", crop["plantings"][0])
        self.assertEqual(crop["plantings"][0]["growth"]["cells"][2], [25, 1])
        self.assertEqual(crop["plantings"][0]["growth"]["cells"][3], [25, 1])
        self.assertEqual(crop["plantings"][0]["regrowDays"], 7)

    def test_all_nine_native_soils_map_to_four_growth_scenarios(self):
        profile = project(**self.inputs())
        self.assertEqual(
            [(row["id"], row["speedScenarioId"]) for row in profile["fertilizers"]],
            [
                ("none", "none"),
                ("368", "none"),
                ("369", "none"),
                ("919", "none"),
                ("370", "none"),
                ("371", "none"),
                ("920", "none"),
                ("465", "465"),
                ("466", "466"),
                ("918", "918"),
            ],
        )
        self.assertEqual(profile["fertilizers"][0]["name"], "不施肥")
        for row in profile["fertilizers"][1:]:
            self.assertEqual(row["name"], "土壤" + row["id"])
            self.assertIn(
                "public-data:game/Data_Objects.json#" + row["id"], row["sourceRefs"]
            )
        self.assertNotIn("805", [row["id"] for row in profile["fertilizers"]])
        planting = profile["crops"][0]["plantings"][0]
        self.assertIn(
            "data_sources/semantics/game/HoeDirt.Paddy.cs#applySpeedIncreases",
            planting["sourceRefs"],
        )

    def test_seed_details_use_the_native_seed_object_not_the_harvest_value(self):
        seed = project(**self.inputs())["crops"][0]["plantings"][0]["seed"]
        self.assertEqual(seed["id"], "499")
        self.assertNotIn("base", seed)
        self.assertEqual(seed["acquisition"]["coverage"], "unknown")
        self.assertEqual(seed["description"], "种子说明")
        self.assertEqual(seed["sourceRefs"], ["public-data:game/Data_Objects.json#499"])

    def test_known_manual_farming_xp_and_partial_uses(self):
        crop = project(**self.inputs())["crops"][0]
        self.assertEqual(crop["plantings"][0]["harvestExperience"], 38)
        self.assertIsNone(crop["restoration"])
        self.assertEqual(crop["usesCoverage"], "partial")

    def test_native_manual_harvest_xp_and_uncertain_overrides_are_distinct(self):
        self.assertEqual(farming_experience(550, harvest_method=0), 38)
        self.assertEqual(farming_experience(25, harvest_method="Grab"), 6)
        self.assertEqual(farming_experience(25, harvest_method=1), 6)
        self.assertEqual(farming_experience(0, harvest_method="Scythe"), 0)
        self.assertEqual(farming_experience(550, harvest_method=0, junimo=True), 0)
        self.assertIsNone(farming_experience(550, harvest_method="unknown"))
        source = self.inputs()
        source["extracted"]["extras"]["499"] = {"YieldOverrides": {"5": {}}}
        crop = project(**source)["crops"][0]
        self.assertIsNone(crop["plantings"][0]["harvestExperience"])
        source["extracted"]["extras"]["499"]["YieldOverrides"]["5"][
            "ExperienceGained"
        ] = 5
        self.assertEqual(
            project(**source)["crops"][0]["plantings"][0]["harvestExperience"], 5
        )
        source["extracted"]["extras"]["499"]["YieldOverrides"]["4"] = source[
            "extracted"
        ]["extras"]["499"]["YieldOverrides"].pop("5")
        self.assertEqual(
            project(**source)["crops"][0]["plantings"][0]["harvestExperience"], 38
        )

    def test_native_sunflower_seed_transformation_precedes_farming_xp(self):
        source = self.inputs()
        source["extracted"]["objects"]["421"] = dict(
            Name="Sunflower",
            DisplayName="向日葵",
            Description="花",
            Category=-80,
            Price=80,
            Edibility=18,
        )
        source["extracted"]["objects"]["431"] = dict(
            Name="Sunflower Seeds",
            DisplayName="向日葵种子",
            Description="种子",
            Category=-74,
            Price=20,
            Edibility=-300,
        )
        source["extracted"]["crops"] = {
            "431": dict(source["extracted"]["crops"]["499"], HarvestItemId="421")
        }
        source["acquisition"]["431"] = dict(coverage="unknown", offers=[], methods=[])
        source["cultivation"] = {
            ("431", "normal"): dict(notes=[], sources=["native-crop#431"])
        }
        source["owners"].update({"421": "V", "431": "V"})
        source["icons"].update(
            {"421": "crops/vanilla/421.png", "431": "crops/vanilla/431.png"}
        )
        self.assertEqual(
            project(**source)["crops"][0]["plantings"][0]["harvestExperience"], 5
        )

    def test_native_signed_restoration_and_edibility(self):
        inputs = self.inputs()
        inputs["extracted"]["objects"]["454"]["Edibility"] = -10
        crop = project(**inputs)["crops"][0]
        self.assertEqual(
            crop["restoration"], dict(energy=[-25, -35, -45, -65], health=[0, 0, 0, 0])
        )

    def test_display_names_never_determine_identity_or_mutate_source(self):
        inputs = self.inputs()
        before = copy.deepcopy(inputs["extracted"])
        first = project(**inputs)["crops"][0]
        self.assertEqual(inputs["extracted"], before)
        inputs["extracted"]["objects"]["454"]["DisplayName"] = "改名后"
        second = project(**inputs)["crops"][0]
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(first["plantings"][0]["id"], second["plantings"][0]["id"])
        self.assertNotEqual(first["name"], second["name"])

    def test_recipe_category_is_native_and_missing_quantity_is_not_a_valid_use(self):
        inputs = self.inputs()
        objects = inputs["extracted"]["objects"]
        objects["1"] = dict(
            Name="Soup", DisplayName="汤", Category=-7, Price=100, Edibility=10
        )
        inputs["owners"]["1"] = "V"
        inputs["sources"]["assets"]["Data/CookingRecipes"] = {
            "soup": "-79 1/1/1 1/none/",
            "invalid": "454/1/1 1/none/",
        }
        inputs["sources"]["entries"] = {
            ("vanilla", "Data/CookingRecipes"): dict(
                origin="game", id="Data/CookingRecipes"
            )
        }
        uses = project(**inputs)["crops"][0]["uses"]
        self.assertEqual(len(uses), 1)
        self.assertEqual(uses[0]["id"], '["crop-use","cooking","soup","454"]')
        self.assertEqual(uses[0]["label"], "汤")

    def test_quest_links_native_target_and_keeps_dependency_scope(self):
        inputs = self.inputs()
        inputs["quests"] = [
            (
                "quest-1",
                ["ItemDelivery", "name", "", "", "Npc (O)454"],
                ["ItemDelivery", "任务", "", "交付作物"],
                ["native-quests#quest-1"],
                dict(requires=["V", "SVE"], excludes=[]),
            )
        ]
        uses = project(**inputs)["crops"][0]["uses"]
        self.assertEqual(uses[0]["kind"], "quest")
        self.assertEqual(uses[0]["contentPacks"], ["SVE", "V"])
        self.assertEqual(uses[0]["label"], "任务：交付作物")

    def offer_inputs(self):
        entry = dict(
            Id="(O)472",
            ItemId="(O)472",
            Price=-1,
            UseObjectDataPrice=False,
            PriceModifiers=None,
            IgnoreShopPriceModifiers=False,
        )
        shop = dict(Items=[entry], PriceModifiers=None, Owners=[])
        offer = dict(
            shopId="SeedShop",
            rule="(O)472",
            price=20,
            condition="SEASON spring",
            limited=False,
            trade=False,
            festival=False,
        )
        return ("472", [offer]), dict(
            objects={
                "472": dict(Name="Parsnip Seeds", DisplayName="防风草种子", Price=10)
            },
            shops={"SeedShop": shop},
            vanilla_shops={"SeedShop": shop},
            localizer=Localizer(),
            owners={"472": "V"},
            claims=({}, {}, {}, {}),
            profile="vanilla",
        )

    def test_seed_gold_quotes_use_shop_prices_not_seed_sale_and_keep_conditions(self):
        arguments, context = self.offer_inputs()
        records = project_offers(*arguments, **context)
        self.assertEqual(records[0]["price"], 20)
        self.assertNotEqual(records[0]["price"], context["objects"]["472"]["Price"])
        self.assertEqual(records[0]["conditions"], ["出售季节：春季"])
        self.assertEqual(records[0]["contentPacks"], ["V"])

    def test_joja_membership_quotes_are_both_explicit_not_an_unlock_assumption(self):
        arguments, context = self.offer_inputs()
        context["shops"]["Joja"] = dict(
            context["shops"].pop("SeedShop"),
            PriceModifiers=[
                dict(
                    Id="NonMemberMarkup",
                    Condition="!PLAYER_HAS_MAIL Current JojaMember",
                    Modification=2,
                    Amount=1.25,
                )
            ],
        )
        context["vanilla_shops"] = context["shops"]
        arguments[1][0].update(shopId="Joja", price=None)
        records = project_offers(*arguments, **context)
        self.assertEqual([row["price"] for row in records], [25, 20])
        self.assertIn("非Joja会员报价。", records[0]["conditions"])
        self.assertIn("Joja会员报价。", records[1]["conditions"])
        self.assertNotEqual(records[0]["id"], records[1]["id"])

    def test_sve_native_joja_routes_resolve_regular_warehouse_and_festival_prices(self):
        source = WORK / "data_sources/assets"
        shops = read_source_json(source / "content/Data_Shops.json")
        vanilla_shops = read_source_json(source / "game/Data_Shops.json")
        objects = read_source_json(source / "content/Data_Objects.json")
        claims = declared_shop_dependencies(WORK)
        entries = [
            row for row in shops["Joja"]["Items"] if row.get("ItemId") == "(O)472"
        ]
        found = [
            dict(
                shopId="Joja",
                rule=row["Id"],
                price=None,
                condition=row["Condition"],
                limited=False,
                trade=False,
                festival=False,
            )
            for row in entries
        ]
        records = project_offers(
            "472",
            found,
            objects=objects,
            shops=shops,
            vanilla_shops=vanilla_shops,
            localizer=Localizer(),
            owners={"472": "V"},
            claims=claims,
            profile="modded",
        )
        self.assertEqual([row["price"] for row in records], [18, 18, 14])
        self.assertTrue(all(row["contentPacks"] == ["SVE", "V"] for row in records))
        self.assertIn("出售季节：春季", records[0]["conditions"])
        self.assertIn("Joja仓库竣工前购买。", records[0]["conditions"])
        self.assertIn("Joja仓库竣工后购买。", records[1]["conditions"])
        self.assertIn("全年出售。", records[1]["conditions"])
        self.assertNotIn("全年出售。", records[0]["conditions"])
        self.assertIn("仅Joja日购买。", records[2]["conditions"])
        self.assertEqual(len({row["id"] for row in records}), 3)
        self.assertTrue(
            all(
                any(
                    ref.endswith("code/Shops/vanilla/Joja.json")
                    for ref in row["sourceRefs"]
                )
                for row in records
            )
        )
        # This same asset expressly exempts sunflower seeds from both discounts.
        sunflowers = [
            row for row in shops["Joja"]["Items"] if row.get("ItemId") == "(O)431"
        ]
        self.assertEqual(
            [
                price_for_route(row["Price"], row, shops["Joja"], row["Condition"])
                for row in sunflowers
            ],
            [180, 180, 180],
        )

    def test_route_price_needs_exact_guarantees_and_preserves_native_rounding(self):
        query = "IS_PASSIVE_FESTIVAL_TODAY native.festival"
        shop = dict(
            PriceModifiers=[
                dict(Condition=query, Modification="Multiply", Amount=0.7),
                dict(Condition="!" + query, Modification="Multiply", Amount=0.9),
            ]
        )
        self.assertEqual(price_for_route(25, {}, shop, query), 17)
        self.assertEqual(price_for_route(25, {}, shop, "SEASON Spring, !" + query), 22)
        self.assertIsNone(price_for_route(25, {}, shop, "SEASON Spring"))
        self.assertEqual(
            price_for_route(25, {"IgnoreShopPriceModifiers": True}, shop, ""), 25
        )
        unknown_item = dict(
            PriceModifiers=[
                dict(Condition="YEAR 2", Modification="Multiply", Amount=0.5)
            ]
        )
        self.assertIsNone(price_for_route(25, unknown_item, shop, query))

    def test_identical_adjacent_years_merge_but_real_price_and_stock_changes_survive(
        self,
    ):
        arguments, context = self.offer_inputs()
        second = copy.deepcopy(context["shops"]["SeedShop"]["Items"][0])
        second["Id"] = "second-year"
        context["shops"]["SeedShop"]["Items"].append(second)
        first = arguments[1][0]
        first["condition"] = "SEASON winter, YEAR 1 1"
        later = {**first, "rule": "second-year", "condition": "SEASON winter, YEAR 2"}
        records = project_offers("472", [first, later], **context)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["conditions"], ["出售季节：冬季"])
        self.assertEqual(len(records[0]["sourceRefs"]), 2)
        self.assertIn("seed-offer-group", records[0]["id"])
        self.assertEqual(
            len(project_offers("472", [first, {**later, "price": 30}], **context)), 2
        )
        second["AvailableStock"] = 5
        self.assertEqual(len(project_offers("472", [first, later], **context)), 2)

    def test_complementary_story_branches_merge_only_when_other_conditions_match(self):
        arguments, context = self.offer_inputs()
        base = context["shops"]["SeedShop"]["Items"][0]
        context["shops"]["SeedShop"]["Items"].append({**base, "Id": "warehouse"})
        first = {
            **arguments[1][0],
            "condition": "SEASON spring, !PLAYER_HAS_SEEN_EVENT Any 502261",
        }
        second = {
            **arguments[1][0],
            "rule": "warehouse",
            "condition": "SEASON spring, PLAYER_HAS_SEEN_EVENT Any 502261",
        }
        records = project_offers("472", [first, second], **context)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["conditions"], ["出售季节：春季"])
        different = {**second, "condition": "PLAYER_HAS_SEEN_EVENT Any 502261"}
        self.assertEqual(len(project_offers("472", [first, different], **context)), 2)

    def test_equal_seasonal_offers_merge_without_hiding_a_real_price_difference(self):
        arguments, context = self.offer_inputs()
        base = context["shops"]["SeedShop"]["Items"][0]
        context["shops"]["SeedShop"]["Items"].append({**base, "Id": "later-season"})
        first = {**arguments[1][0], "condition": "YEAR 2, SEASON spring"}
        second = {
            **first,
            "rule": "later-season",
            "condition": "YEAR 2, SEASON summer fall",
        }
        records = project_offers("472", [first, second], **context)
        self.assertEqual(len(records), 1)
        self.assertEqual(
            records[0]["conditions"], ["出售季节：春季、夏季、秋季", "第2年起"]
        )
        self.assertEqual(len(records[0]["sourceRefs"]), 2)
        self.assertEqual(
            len(project_offers("472", [first, {**second, "price": 40}], **context)), 2
        )

    def test_coffee_uses_native_dust_sprite_drop_in_both_profiles(self):
        for profile in ("vanilla", "modded"):
            record = coffee_drop(WORK, profile)
            self.assertEqual(record["label"], "怪物掉落")
            self.assertIn("击败灰尘精灵后有1%的基础掉落概率。", record["notes"])
            self.assertTrue(
                record["sourceRefs"][0].endswith("Data_Monsters.json#Dust Spirit")
            )

    def test_ancient_seed_museum_reward_and_recipe_use_native_ids(self):
        record = ancient_seed_museum(WORK)
        self.assertEqual(record["label"], "博物馆捐赠")
        self.assertEqual(record["contentPacks"], ["V"])
        self.assertEqual(
            {ref.split("#")[-1] for ref in record["sourceRefs"]},
            {"ancient_seed", "ancient_seed_recipe", "Ancient Seeds"},
        )

    def test_generic_joja_seeds_split_native_festival_prices_instead_of_unknown(self):
        arguments, context = self.offer_inputs()
        query = "IS_PASSIVE_FESTIVAL_TODAY FlashShifter.StardewValleyExpandedCP_JojaDay"
        shop = context["shops"].pop("SeedShop")
        shop["PriceModifiers"] = [
            dict(Condition="!" + query, Modification="Multiply", Amount=0.9),
            dict(Condition=query, Modification="Multiply", Amount=0.7),
        ]
        context["shops"]["Joja"] = shop
        context["vanilla_shops"] = context["shops"]
        arguments[1][0].update(shopId="Joja", price=None)
        records = project_offers(*arguments, **context)
        self.assertEqual([row["price"] for row in records], [18, 14])
        self.assertTrue(any("非Joja日购买。" in row["conditions"] for row in records))
        self.assertTrue(any("仅Joja日购买。" in row["conditions"] for row in records))

    def test_native_random_amount_quotes_have_exact_ranges_not_unknown_or_fixed(self):
        source = WORK / "data_sources/assets"
        shops = read_source_json(source / "game/Data_Shops.json")
        objects = read_source_json(source / "game/Data_Objects.json")
        native = next(
            row for row in shops["Traveler"]["Items"] if row["Id"] == "(O)485"
        )
        self.assertEqual(offer_price_range(50, native, shops["Traveler"]), [150, 1000])
        found = [
            dict(
                shopId="Traveler",
                rule="(O)485",
                price=None,
                condition=native["Condition"],
                limited=True,
                trade=False,
                festival=False,
            )
        ]
        record = project_offers(
            "485",
            found,
            objects=objects,
            shops=shops,
            vanilla_shops=shops,
            localizer=Localizer(),
            owners={"485": "V"},
            claims=({}, {}, {}, {}),
            profile="vanilla",
        )[0]
        self.assertEqual(record["priceRange"], [150, 1000])
        self.assertIsNone(record["price"])
        self.assertFalse(any("未核实" in text for text in record["conditions"]))
        self.assertIn("保证出售", "；".join(record["conditions"]))

    def test_native_random_seed_pools_keep_shared_stock_and_actual_quote_conditions(
        self,
    ):
        source = WORK / "data_sources/assets"
        shops = read_source_json(source / "content/Data_Shops.json")
        vanilla = read_source_json(source / "game/Data_Shops.json")
        objects = read_source_json(source / "content/Data_Objects.json")
        claims = declared_shop_dependencies(WORK)

        def project_pool(shop, seeds, owner):
            candidates = list(
                random_seed_offers(shop, shops[shop], objects, seeds, "true")
            )
            return {
                seed: project_offers(
                    seed,
                    [row for native, row in candidates if native == seed],
                    objects=objects,
                    shops=shops,
                    vanilla_shops=vanilla,
                    localizer=Localizer(),
                    owners={seed: owner},
                    claims=claims,
                    profile="modded",
                )
                for seed in seeds
            }

        parsnip = project_pool("RSVJericShop", ["472"], "V")["472"]
        self.assertEqual([row["price"] for row in parsnip], [12, 14])
        for row in parsnip:
            self.assertIn("多人共享，限购9份。", row["conditions"])
            self.assertIn("出售季节：春季", row["conditions"])
            self.assertEqual(
                sum(
                    "Data_Shops.json#RSVJericShop/" in ref for ref in row["sourceRefs"]
                ),
                3,
            )

        for rows in project_pool(
            "Traveler", ["Cornucopia_Soybeans", "Cornucopia_GinsengSeeds"], "MC"
        ).values():
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["priceRange"], [1200, 3500])
            self.assertIn("每位玩家限购1份。", rows[0]["conditions"])
            self.assertIn("随机库存，不保证每次到访有货。", rows[0]["conditions"])
            self.assertFalse(
                any(
                    "待补充" in text or "另有" in text for text in rows[0]["conditions"]
                )
            )

        native = project_pool("Traveler", ["472", "433", "745"], "V")
        self.assertEqual(native["745"], [])
        for seed in ("472", "433"):
            (offer,) = native[seed]
            self.assertEqual(offer["priceRange"], [100, 1000])
            self.assertIn("多人共享，通常限购1份，偶尔增至5份。", offer["conditions"])
            self.assertTrue(
                contains_offer_rule(offer["id"], "Traveler", "RandomObjects")
            )
            self.assertFalse(contains_offer_rule(offer["id"], "Traveler", "(O)" + seed))

        (mung,) = project_pool("Traveler", ["Cornucopia_MungBeans"], "MC")[
            "Cornucopia_MungBeans"
        ]
        self.assertEqual(mung["priceRange"], [300, 1000])
        self.assertIn("更多作物的稀有种子货位。", mung["conditions"])
        self.assertFalse(any("限购" in text for text in mung["conditions"]))

    def test_seed_conditions_translate_true_weekday_friendship_and_story(self):
        self.assertEqual(readable_conditions("SEASON winter, true"), ["出售季节：冬季"])
        self.assertEqual(readable_conditions("DAY_OF_WEEK Wednesday"), ["星期三购买。"])
        self.assertEqual(
            readable_conditions("PLAYER_FRIENDSHIP_POINTS Current Jeric 2000"),
            ["与杰里克的友好度达到8心。"],
        )
        self.assertIn(
            "花卉特别订单",
            readable_conditions("PLAYER_HAS_SEEN_EVENT Current 57879901")[0],
        )

    def test_unknown_random_and_barter_are_not_fabricated_gold_prices(self):
        arguments, context = self.offer_inputs()
        arguments[1][0].update(price=None, limited=True, condition="RANDOM 0.5")
        record = project_offers(*arguments, **context)[0]
        self.assertIsNone(record["price"])
        self.assertIsNone(record["priceRange"])
        self.assertTrue(record["limited"])
        context["objects"]["310"] = dict(Name="Pine Cone", DisplayName="松果", Price=5)
        context["owners"]["310"] = "V"
        context["shops"]["SeedShop"]["Items"][0].update(
            TradeItemId="(O)310", TradeItemAmount=2
        )
        arguments[1][0].update(trade=True, price=10)
        record = project_offers(*arguments, **context)[0]
        self.assertEqual(record["kind"], "trade")
        self.assertIsNone(record["price"])
        self.assertEqual(record["trade"], dict(id="310", name="松果", amount=2))

    def test_vanilla_seed_in_mod_shop_retains_shop_dependency_and_unknown_creation_is_omitted(
        self,
    ):
        arguments, context = self.offer_inputs()
        context["vanilla_shops"] = {}
        context["claims"] = ({"SeedShop": {"SVE"}}, {}, {}, {})
        record = project_offers(*arguments, **context)[0]
        self.assertEqual(record["contentPacks"], ["SVE", "V"])
        context["claims"] = ({}, {}, {}, {})
        self.assertEqual(project_offers(*arguments, **context), [])


if __name__ == "__main__":
    unittest.main()
