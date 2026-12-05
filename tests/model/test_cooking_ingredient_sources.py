"""Independent source examples: identities, rule facts and full dependencies.

Fixtures state native inputs and hand-written expected facts. They do not read a
generated report, a save, current season or source-builder output as an oracle.
"""

import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_acquisition import condition_label
from stardew_guide.render.cooking_ingredient_sources import build

WORK = Path(__file__).resolve().parents[2]


class Language:
    def resolve(self, value, **_):
        return str(value)

    def asset_label(self, asset, key):
        return "{0} 代币" if key == "FishingGame.cs.12013" else "齐钻"

    def references(self, *_, **__):
        return []


def fixture():
    # Two same-name object IDs and two same-name animal IDs are deliberately
    # different entities. Labels cannot merge or join these records.
    labels = {
        "176": "同名蛋",
        "180": "同名蛋",
        "184": "牛奶",
        "246": "小麦粉",
        "128": "河鱼",
        "24": "蔬菜",
        "917": "调味料",
        "999": "未收录原料",
        "C.Butter": "原料黄油",
        "C.Fuel": "辅料",
        "194": "成品料理",
        "262": "小麦",
        "888": "缺数量原料",
    }
    objects = {
        key: dict(
            Name="native_" + key,
            DisplayName=name,
            Description=name + "说明",
            Category=-5 if key in ("176", "180") else 0,
            Price=10,
            ContextTags=[],
        )
        for key, name in labels.items()
    }
    ingredients = [
        dict(
            id="(O)" + key,
            name=name,
            description=name + "说明",
            contentPack="ES" if key == "C.Fuel" else "V",
            sourceRefs=["object:" + key],
        )
        for key, name in labels.items()
    ]
    slots = [
        dict(
            predicateId="egg-any",
            label="任意蛋",
            count=2,
            candidateItemIds=["(O)176", "(O)180"],
        )
    ]
    slots += [
        dict(
            predicateId="slot:" + key,
            label=labels[key],
            count=1,
            candidateItemIds=["(O)" + key],
        )
        for key in ("184", "246", "128", "24", "999", "C.Butter")
    ]
    variants = [
        dict(id="(O)194|0", qualityId="0", qualitySource=None),
        dict(
            id="(O)194|2",
            qualityId="2",
            qualitySource=dict(
                ruleId="game.CraftingPage.qi-seasoning", ingredientItemId="(O)917"
            ),
        ),
    ]
    cooking = dict(
        itemFacts=dict(items=[]),
        itemEventRules={},
        profile="modded",
        labels=dict(qualities={"0": "普通", "1": "银星", "2": "金星", "4": "铱星"}),
        ingredientItems=ingredients,
        sources=[dict(id=key, label=key) for key in ("V", "AM", "ES")],
        items=[
            dict(id="(O)194", name=labels["194"], variants=variants),
            dict(
                id="(O)C.Butter",
                name=labels["C.Butter"],
                variants=[
                    dict(id="(O)C.Butter|0", qualityId="0", qualitySource=None),
                    dict(
                        id="(O)C.Butter|2",
                        qualityId="2",
                        qualitySource=dict(
                            ruleId="game.Machine.output-quality", qualityId="2"
                        ),
                    ),
                ],
            ),
        ],
        unlocks=[],
        recipes=[
            dict(
                id="native food recipe",
                outputItemId="(O)194",
                outputCount=1,
                ingredients=slots,
                missingIngredients=[dict(itemId="(O)888")],
                variantIds=["(O)194|0", "(O)194|2"],
                unlockIds=[],
                sourceRefs=["recipe:native food recipe"],
                contentPack="V",
            )
        ],
        acquisition=[
            dict(
                id="native-butter-machine",
                itemId="(O)C.Butter",
                kind="machine",
                label="同名设备：制作",
                machineId="(BC)C.Machine",
                ingredients=[
                    dict(label="牛奶", count=2, candidateItemIds=["(O)184"]),
                    dict(label="辅料", count=3, candidateItemIds=["(O)C.Fuel"]),
                ],
                conditionLabel="冬季可制作",
                count=1,
                maxCount=1,
                price=None,
                tradeItemCount=None,
                minutes=30,
                days=None,
                condition=dict(
                    ruleId="Butter",
                    extraInputRequirements=[],
                    outputQualityIds=["0", "2"],
                ),
                variantIds=["(O)C.Butter|0", "(O)C.Butter|2"],
                sourceRefs=["machine:C.Machine/Butter"],
            )
        ],
    )
    crops = dict(
        visiblePlants=[
            dict(
                seed=seed,
                name="同名作物",
                yields={"24": 1},
                seasons=["spring", "winter"],
                growth=4,
                regrow=0,
                pack="V",
            )
            for seed in ("seed-A", "seed-B")
        ],
        acquisitions={
            seed: dict(
                summary="指定种苗商店",
                notes=[],
                plantingNotes=[],
                sources=["seed:" + seed],
            )
            for seed in ("seed-A", "seed-B")
        },
        methods=dict(machineNames={"Mill": "磨坊", "C.Machine": "同名设备"}),
    )
    fish = [
        dict(
            id="128",
            contentPack="V",
            habitats=[
                dict(
                    habitatId=identity,
                    locationId="River",
                    location="同名河流",
                    seasons=["summer"],
                    time=time,
                    weather="雨天",
                    method="钓竿",
                    notes="需满足地点要求",
                    contentPack="ES",
                )
                for identity, time in [
                    ("native-habitat-A", "6:00–12:00"),
                    ("native-habitat-B", "12:00–24:00"),
                ]
            ],
        )
    ]

    def animal(identity, pack):
        return dict(
            id=identity,
            name="同名动物",
            contentPack=pack,
            building="鸡舍",
            obtain="购买",
            acquisition=dict(
                methodLabel="购买", requiredBuildingId="Coop", buildingLabel="鸡舍"
            ),
            DaysToMature=3,
            DaysToProduce=1,
        )

    def route(quality):
        return dict(
            machines=["C.Machine"],
            path="相同路线名",
            contentPacks=["AM"],
            output="C.Butter",
            quality=quality,
            amount=1,
            fuels=[["C.Fuel", 3]],
            work=0.5,
            steps=[
                dict(
                    machine="C.Machine",
                    inputItemId="184",
                    outputItemId="C.Butter",
                    outputQuality=quality,
                    input=2,
                    count=1,
                    days=0.5,
                    minutes=800,
                    calendarDays=None,
                    source="Data/Machines:(BC)C.Machine",
                    rule="Butter",
                )
            ],
        )

    animals = dict(
        animals=[animal("native-animal-A", "V"), animal("native-animal-B", "ES")],
        products=[
            dict(id="176", animalIds=["native-animal-A"], contentPack="V"),
            dict(id="180", animalIds=["native-animal-B"], contentPack="V"),
            dict(id="184", animalIds=["native-animal-A"], contentPack="V"),
        ],
        machinePacks={"C.Machine": "AM"},
        routes={"184": {"0": [route(0), route(2)]}},
    )

    def shop(identity):
        return dict(
            Owners=[dict(Name="NativeShopkeeper")],
            Condition="SEASON winter",
            Items=[
                dict(
                    Id=identity,
                    ItemId="246",
                    Price=35,
                    Condition="PLAYER_HAS_MAIL Current Native.Progress",
                    AvailableStock=3,
                )
            ],
        )

    raw = {
        "Data/Objects": objects,
        "Data/Characters": {"NativeShopkeeper": dict(DisplayName="同名商人")},
        "Data/Shops": {"shop-A": shop("offer-A"), "shop-B": shop("offer-B")},
        "Data/Fish": {},
        "Data/Locations": {},
        "Data/mail": {},
        "Data/TriggerActions": {},
        "Data/CraftingRecipes": {},
        "Data/Machines": {},
        "Data/BigCraftables": {},
        "selph.ExtraMachineConfig/ExtraOutputs": {},
    }
    assets = (
        "Data/Objects",
        "Data/Fish",
        "Data/Locations",
        "Data/Shops",
        "Data/Machines",
        "Data/CraftingRecipes",
        "Data/mail",
        "Data/TriggerActions",
    )
    sources = dict(
        profile="modded",
        itemEventRules={},
        assets=raw,
        localizer=Language(),
        mods=[],
        vanilla={"Data/Machines": {}},
        entries={
            ("modded", asset): dict(origin="content", id=asset) for asset in assets
        },
    )
    processing = {
        "262": [
            dict(
                conditionStatus="unconditional",
                requirements=[],
                rawCount=1,
                outputCount=2,
                extraCost=[],
                steps=[
                    dict(
                        machine="Mill",
                        rule="Default_Wheat",
                        output="246",
                        quality=0,
                        input=1,
                        count=2,
                        days=1,
                        minutes=None,
                        source="Data/Buildings/Mill",
                    )
                ],
            )
        ]
    }
    return cooking, dict(
        crops=crops,
        fish=fish,
        animals=animals,
        sources=sources,
        processing_routes=processing,
        machine_input_states={
            qid: [
                dict(
                    quality=0,
                    preserve=None,
                    contentPack="V",
                    sourceRefs=["fixture:" + qid],
                )
            ]
            for qid in ("(O)" + key for key in objects)
        },
    )


def values(fact):
    def display(detail):
        if detail["id"] != "price" or "amount" not in detail:
            return detail["value"]
        if detail["amount"] is None:
            return "按商店实际报价"
        number = (
            f"{detail['amount']:,.0f}"
            if detail["currency"] == "gold"
            else f"{detail['amount']:,.1f}".rstrip("0").rstrip(".")
        )
        return number + " " + detail["currencyLabel"]

    return {detail["id"]: display(detail) for detail in fact["details"]}


class IngredientSourceTests(unittest.TestCase):
    def test_relationship_distinguishes_player_scope_from_npc_alternatives(self):
        names = {"native.id": "人物甲"}
        self.assertEqual(
            condition_label(
                "!PLAYER_NPC_RELATIONSHIP Any native.id Dating Married", names
            ),
            "没有任何玩家满足：已与人物甲处于恋爱或结婚状态",
        )
        self.assertEqual(
            condition_label("PLAYER_NPC_RELATIONSHIP Host Any Married", names),
            "农场主：已与任一人物处于结婚状态",
        )
        self.assertEqual(
            condition_label("!PLAYER_NPC_RELATIONSHIP Current Any Unknown", names),
            "当前玩家：婚恋状态要求待核实",
        )

    def test_native_conditional_range_covers_single_trace_without_unknown_mirror(self):
        cooking, inputs = fixture()
        raw = inputs["sources"]["assets"]
        raw["Data/mail"]["native.flag"] = "原生来信正文[#]原生蜂蜜来信"
        raw["Data/BigCraftables"]["C.Machine"] = dict(DisplayName="同名设备")
        raw["Data/Machines"]["(BC)C.Machine"] = dict(
            OutputRules=[
                dict(
                    Id="NativeHoney",
                    MinutesUntilReady=90,
                    Triggers=[
                        dict(
                            Id="NativeInput",
                            Trigger="ItemPlacedInMachine",
                            RequiredItemId="24",
                            RequiredCount=1,
                            Condition="PLAYER_HAS_MAIL Current native.flag Any",
                        )
                    ],
                    OutputItem=[
                        dict(
                            Id="NativeOutput",
                            ItemId="246",
                            Quality=0,
                            MinStack=3,
                            MaxStack=6,
                        )
                    ],
                )
            ]
        )
        inputs["processing_routes"] = {}
        authoritative = build(cooking, **inputs)
        machine = [row for row in authoritative["(O)246"] if row["kind"] == "machine"]
        self.assertEqual(len(machine), 1)
        self.assertEqual(
            (
                machine[0]["production"]["minCount"],
                machine[0]["production"]["maxCount"],
                machine[0]["production"]["status"],
            ),
            (3, 6, "conditional"),
        )
        self.assertIn("原生蜂蜜来信", values(machine[0])["conditions"])
        trace = dict(
            conditionStatus="conditional",
            requirements=[dict(id="native-mail")],
            rawCount=1,
            outputCount=4.5,
            extraCost=[],
            steps=[
                dict(
                    machine="C.Machine",
                    rule="NativeHoney",
                    output="246",
                    quality=0,
                    input=1,
                    count=4.5,
                    preserve=None,
                    days=None,
                    minutes=90,
                    fuels=[],
                    source="Data/Machines:(BC)C.Machine",
                )
            ],
        )
        inputs["processing_routes"] = {"24": [trace]}
        self.assertEqual(
            build(cooking, **inputs),
            authoritative,
            (
                "Same native input/output/quality/preserve/fuels scope is fully "
                "covered; keep the original source range and condition bytes"
            ),
        )
        # A distinct input scope must never disappear merely because the rule
        # and displayed output happen to share their names.
        inputs["processing_routes"] = {"176": [trace]}
        changed = build(cooking, **inputs)
        self.assertGreater(len(changed["(O)246"]), len(authoritative["(O)246"]))

    def test_shop_variant_scope_comes_from_native_row_quality(self):
        cooking, inputs = fixture()
        inputs["sources"]["assets"]["Data/Shops"]["shop-A"]["Items"][0]["Quality"] = 2
        inputs["sources"]["assets"]["Data/Shops"]["shop-B"]["Items"][0]["Quality"] = 0
        rows = build(cooking, **inputs)["(O)246"]
        shops = {row["shopId"]: row for row in rows if row["kind"] == "shop"}
        self.assertEqual(shops["shop-A"]["itemVariant"], dict(quality=2, preserve=None))
        self.assertEqual(shops["shop-B"]["itemVariant"], dict(quality=0, preserve=None))
        self.assertEqual(shops["shop-A"]["offerId"], "offer-A")
        self.assertEqual(shops["shop-B"]["offerId"], "offer-B")

    def test_shop_flavor_scope_uses_the_native_query_input(self):
        cooking, inputs = fixture()
        raw = inputs["sources"]["assets"]
        raw["Data/Objects"]["350"] = dict(
            Name="Juice",
            DisplayName="果汁",
            Description="说明",
            Category=-26,
            Price=150,
            Edibility=20,
        )
        raw["Data/Objects"]["24"].update(Category=-75, Edibility=10)
        cooking["ingredientItems"].append(
            dict(
                id="(O)350",
                name="果汁",
                description="说明",
                contentPack="V",
                sourceRefs=["object:350"],
            )
        )
        cooking["recipes"][0]["ingredients"].append(
            dict(
                predicateId="juice-input",
                label="果汁",
                count=1,
                candidateItemIds=["(O)350"],
            )
        )
        raw["Data/Shops"]["shop-A"]["Items"] = [
            dict(Id="gold-juice", ItemId="FLAVORED_ITEM juice 24", Quality=2, Price=100)
        ]
        source = next(
            row for row in build(cooking, **inputs)["(O)350"] if row["kind"] == "shop"
        )
        self.assertEqual(source["itemVariant"], dict(quality=2, preserve="(O)24"))
        self.assertEqual(source["offerId"], "gold-juice")

    def test_condition_labels_prove_native_item_filters_without_player_state(self):
        native = dict(
            Name="native river fish",
            Category=-4,
            Type="Fish",
            ContextTags=["fish_river"],
            Edibility=20,
        )
        context = {"Target": [("(O)128", native)]}
        cart = (
            "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY Target, !ITEM_CATEGORY Target "
            "-999, !ITEM_OBJECT_TYPE Target Quest Minerals Arch"
        )
        self.assertEqual(condition_label(cart, native_items=context), "")
        self.assertEqual(
            condition_label(
                "SYNCED_RANDOM day native_pool 0.7, " + cart, native_items=context
            ),
            "每日固定随机（概率 70%）",
        )
        self.assertEqual(
            condition_label(
                (
                    'ANY "ITEM_CATEGORY Target -4" "UNKNOWN Target value", '
                    "!ITEM_CONTEXT_TAG Target traveling_cart_banned"
                ),
                native_items=context,
            ),
            "",
        )
        unknown = condition_label("!UNKNOWN Target value", native_items=context)
        self.assertIn("尚未核实", unknown)
        self.assertNotIn("UNKNOWN", unknown)
        self.assertNotEqual(
            condition_label(
                "!ITEM_CONTEXT_TAG Target quality_gold", native_items=context
            ),
            "",
        )
        self.assertNotEqual(
            condition_label("!ITEM_CATEGORY Target -4", native_items=context), ""
        )
        self.assertNotEqual(
            condition_label(
                "ITEM_CATEGORY Target -4", native_items={"Target": [("(O)128", {})]}
            ),
            "",
        )
        mixed = {"Input": [("(O)128", native), ("(O)129", dict(native, Category=-79))]}
        self.assertNotEqual(
            condition_label("ITEM_CATEGORY Input -4", native_items=mixed), ""
        )
        self.assertEqual(
            condition_label(
                "PLAYER_HAS_Mail Current Native.Progress Received",
                mail_titles={"Native.Progress": "明确的来信"},
            ),
            "当前玩家：收取信件《明确的来信》后可用",
        )
        self.assertEqual(
            condition_label("SEASON_DAY fall 4 fall 8"), "秋季4日、秋季8日"
        )
        self.assertEqual(
            condition_label(
                "!IS_PASSIVE_FESTIVAL_TODAY native:festival",
                festival_names={"native:festival": "明确活动"},
            ),
            "非明确活动当天",
        )
        self.assertEqual(
            condition_label(
                "DAY_OF_WEEK Saturday, !SYNCED_RANDOM day krobus_bread 0.0196078431"
            ),
            "星期六；每日固定随机判定未命中（命中概率 2%）",
        )

    def test_probability_display_rounds_only_the_player_label(self):
        for raw, expected in [
            ("0.123456789", "12.3"),
            ("0.0705", "7.1"),
            ("1", "100"),
            ("0", "0"),
        ]:
            with self.subTest(raw=raw):
                query = "RANDOM " + raw
                self.assertEqual(
                    condition_label(query), "随机出现（概率 " + expected + "%）"
                )
                self.assertEqual(query, "RANDOM " + raw)

    def test_native_shop_progress_and_unknown_state_are_projected_once(self):
        query = "PLAYER_HAS_ITEM Current 73, " + ", ".join(
            "PLAYER_HAS_MAIL Current NativeFlag" + str(index) for index in range(12)
        )
        text = condition_label(query, item_names={"(O)73": "金色核桃"})
        self.assertEqual(text, "当前玩家：持有金色核桃；当前玩家：需达成相应的游戏进度")
        self.assertEqual(
            condition_label(query + ", !PLAYER_HAS_MAIL Current AnotherFlag"),
            "当前玩家：持有指定物品；当前玩家：需达成相应的游戏进度；当前玩家：仅在相应游戏进度尚未达成时提供",
        )
        progress = {
            "native.flag": dict(
                label="完成特别订单「已证标题」", sourceRefs=["native:grant"]
            )
        }
        self.assertEqual(
            condition_label("PLAYER_HAS_MAIL Any native.flag", progress_names=progress),
            "任意一位玩家满足：完成特别订单「已证标题」",
        )
        self.assertEqual(
            condition_label(
                "!PLAYER_HAS_MAIL All native.flag", progress_names=progress
            ),
            "并非所有玩家都满足：完成特别订单「已证标题」",
        )
        self.assertIn(
            "尚未核实", condition_label('ANY "UNKNOWN Input a" "UNKNOWN Input b"')
        )
        self.assertEqual(
            condition_label(
                "ITEM_CONTEXT_TAG Input id_o_340 !preserve_sheet_index_-1",
                item_names={"(O)340": "蜂蜜"},
            ),
            "原料要求：物品为蜂蜜、具有具体原料口味",
        )

    def setUp(self):
        self.cooking, self.inputs = fixture()

    def result(self):
        return build(self.cooking, **self.inputs)

    def test_complete_candidate_keys_unknown_empty_and_no_save_or_file_reads(self):
        before = deepcopy(
            (
                self.cooking,
                self.inputs["crops"],
                self.inputs["fish"],
                self.inputs["animals"],
            )
        )
        with patch(
            "builtins.open",
            side_effect=AssertionError("Source projection must not open files"),
        ):
            result = self.result()
        self.assertEqual(
            set(result),
            {
                "(O)176",
                "(O)180",
                "(O)184",
                "(O)246",
                "(O)128",
                "(O)24",
                "(O)999",
                "(O)C.Butter",
                "(O)917",
                "(O)C.Fuel",
                "(O)888",
            },
        )
        self.assertEqual(result["(O)999"], [])
        self.assertEqual(result["(O)888"], [])
        self.assertNotIn("(O)194", result)
        self.assertEqual(
            (
                self.cooking,
                self.inputs["crops"],
                self.inputs["fish"],
                self.inputs["animals"],
            ),
            before,
        )
        # The supported sources describe winter, a progress flag and an ES
        # habitat in summer together; none is removed by a personal context.
        self.assertEqual(
            len([row for row in result["(O)246"] if row["kind"] == "shop"]), 2
        )
        self.assertEqual(len(result["(O)128"]), 2)

    def test_native_join_same_names_and_multiple_same_label_sources(self):
        result = self.result()
        first = result["(O)176"]
        second = result["(O)180"]
        self.assertEqual(len(first), 1)
        self.assertEqual(len(second), 1)
        self.assertEqual(first[0]["label"], second[0]["label"])
        self.assertNotEqual(first[0]["id"], second[0]["id"])
        self.assertEqual(set(first[0]["contentPacks"]), {"V"})
        self.assertEqual(set(second[0]["contentPacks"]), {"V", "ES"})
        self.assertEqual(len(result["(O)24"]), 2)
        self.assertEqual(len({row["id"] for row in result["(O)24"]}), 2)
        self.assertEqual(len({row["label"] for row in result["(O)24"]}), 1)
        before_ids = {key: [row["id"] for row in rows] for key, rows in result.items()}
        for row in self.cooking["ingredientItems"]:
            row["name"] = "完全相同的新名称"
        for row in self.inputs["animals"]["animals"]:
            row["name"] = "另一个名称"
        for row in self.inputs["crops"]["visiblePlants"]:
            row["name"] = "另一个名称"
        self.assertEqual(
            {key: [row["id"] for row in rows] for key, rows in self.result().items()},
            before_ids,
        )

    def test_habitat_native_identity_and_all_origin_dependencies(self):
        result = self.result()["(O)128"]
        self.assertEqual(
            {values(row)["time"] for row in result}, {"6:00–12:00", "12:00–24:00"}
        )
        self.assertTrue(all(set(row["contentPacks"]) == {"V", "ES"} for row in result))
        self.assertTrue(all(row["sourceRefs"] for row in result))
        identities = [json.loads(row["id"]) for row in result]
        self.assertEqual(
            {identity[-1] for identity in identities},
            {"native-habitat-A", "native-habitat-B"},
        )

    def test_flour_without_entity_link_keeps_shops_and_building_conversion(self):
        self.assertTrue(
            all("entityLinks" not in row for row in self.cooking["ingredientItems"])
        )
        result = self.result()["(O)246"]
        self.assertEqual([row["kind"] for row in result].count("shop"), 2)
        conversion = next(row for row in result if row["kind"] == "machine")
        self.assertIn("磨坊", conversion["label"])
        self.assertIn("小麦", values(conversion)["inputs"])
        self.assertIn("2", values(conversion)["output"])
        self.assertIn("Data/Buildings/Mill#Default_Wheat", conversion["sourceRefs"])
        for shop in (row for row in result if row["kind"] == "shop"):
            self.assertEqual(values(shop)["price"], "35 g")
            self.assertIn("3", values(shop)["stock"])
            self.assertNotIn(
                "每日",
                values(shop)["stock"],
                "Native stock count alone does not prove a daily refill policy",
            )

    def test_existing_cooking_machine_depends_on_machine_and_required_fuel_packs(self):
        fact = next(
            row
            for row in self.result()["(O)C.Butter"]
            if "machine:C.Machine/Butter" in row["sourceRefs"]
        )
        self.assertEqual(set(fact["contentPacks"]), {"V", "AM", "ES"})
        self.assertIn("辅料", values(fact)["ingredients"])

    def test_machine_time_displays_device_days_without_changing_rule_values(self):
        fact = self.cooking["acquisition"][0]
        for minutes, expected in (
            (30, "<0.1 天"),
            (3000, "1.9 天"),
            (6000, "3.8 天"),
            (1600, "1 天"),
        ):
            fact["minutes"] = minutes
            row = next(
                row
                for row in self.result()["(O)C.Butter"]
                if "machine:C.Machine/Butter" in row["sourceRefs"]
            )
            self.assertEqual(values(row)["minutes"], expected)
            self.assertEqual(fact["minutes"], minutes)
        conversion = next(
            row
            for row in self.result()["(O)246"]
            if "Data/Buildings/Mill#Default_Wheat" in row["sourceRefs"]
        )
        self.assertEqual(values(conversion)["time"], "磨坊：1 天（次晨）")
        animal = next(
            row
            for row in self.result()["(O)C.Butter"]
            if "Data/Machines:(BC)C.Machine#Butter" in row["sourceRefs"]
        )
        self.assertEqual(values(animal)["time"], "同名设备：0.5 天")

    def test_money_and_fractional_material_display_only_uses_explicit_units(self):
        fact = self.cooking["acquisition"][0]
        fact.update(price=1234.6, priceCurrency="gold", priceCurrencyLabel="g")
        route = self.inputs["animals"]["routes"]["184"]["0"][0]
        route["amount"] = 0.24
        route["fuels"] = [["C.Fuel", 0.26]]
        route["steps"][0].update(input=25, count=6, days=3.75, minutes=6000)
        before = deepcopy((self.cooking, self.inputs["animals"]))
        result = self.result()
        machine = next(
            row
            for row in result["(O)C.Butter"]
            if "machine:C.Machine/Butter" in row["sourceRefs"]
        )
        self.assertEqual(values(machine)["price"], "1,235 g")
        animal = next(
            row
            for row in result["(O)C.Butter"]
            if "Data/Machines:(BC)C.Machine#Butter" in row["sourceRefs"]
            and "普通" in values(row)["output"]
        )
        self.assertTrue(values(animal)["output"].endswith(" × 0.2"))
        self.assertEqual(values(animal)["fuels"], "辅料 × 0.3")
        self.assertEqual(values(animal)["time"], "同名设备：3.8 天")
        self.assertEqual((self.cooking, self.inputs["animals"]), before)
        native_ids = {key: [row["id"] for row in rows] for key, rows in result.items()}
        fact.update(priceCurrency=2, priceCurrencyLabel="齐币")
        changed = self.result()
        machine = next(
            row
            for row in changed["(O)C.Butter"]
            if "machine:C.Machine/Butter" in row["sourceRefs"]
        )
        self.assertEqual(values(machine)["price"], "1,234.6 齐币")
        self.assertEqual(
            {key: [row["id"] for row in rows] for key, rows in changed.items()},
            native_ids,
            "Display currency selection never changes source identity",
        )

    def test_animal_processing_retains_normal_and_gold_routes_and_quality(self):
        rows = [
            row
            for row in self.result()["(O)C.Butter"]
            if row["kind"] == "machine"
            and "Data/Machines:(BC)C.Machine#Butter" in row["sourceRefs"]
        ]
        self.assertEqual(
            len(rows),
            2,
            (
                "Two different output qualities are two native route facts "
                "despite identical path text"
            ),
        )
        self.assertEqual(len({row["id"] for row in rows}), 2)
        text = ["\n".join(values(row).values()) for row in rows]
        self.assertTrue(any("普通" in value for value in text))
        self.assertTrue(any("金星" in value for value in text))
        self.assertTrue(all("牛奶" in value and "辅料" in value for value in text))
        self.assertTrue(
            all(set(row["contentPacks"]) == {"V", "AM", "ES"} for row in rows)
        )

    def test_machine_alternative_inputs_are_not_shown_as_all_required(self):
        raw = self.inputs["sources"]["assets"]
        raw["Data/BigCraftables"]["C.Machine"] = dict(DisplayName="同名设备")
        raw["Data/Machines"]["(BC)C.Machine"] = dict(
            AdditionalConsumedItems=[dict(ItemId="C.Fuel", RequiredCount=3)],
            OutputRules=[
                dict(
                    Id="Flour",
                    MinutesUntilReady=30,
                    Triggers=[
                        dict(
                            Id="OnInput",
                            Trigger="ItemPlacedInMachine",
                            RequiredTags=["category_egg"],
                            RequiredCount=2,
                        )
                    ],
                    OutputItem=[dict(Id="native-output", ItemId="246", Quality=2)],
                )
            ],
        )
        rows = [
            row
            for row in self.result()["(O)246"]
            if "Data/Machines" in "\n".join(row["sourceRefs"])
        ]
        self.assertEqual(
            {row["production"]["inputItemId"] for row in rows}, {"(O)176", "(O)180"}
        )
        for row in rows:
            inputs = values(row)["inputs"]
            self.assertIn("同名蛋", inputs)
            self.assertIn("2", inputs)
            self.assertEqual(row["production"]["inputCount"], 2)
            self.assertIn("辅料", values(row)["additional"])
            self.assertIn("3", values(row)["additional"])
            self.assertEqual(set(row["contentPacks"]), {"V", "AM", "ES"})
            self.assertEqual(row["outputVariants"], [dict(quality=2, preserve=None)])

    def test_alternative_origin_packs_are_or_while_extra_material_is_required(self):
        next(row for row in self.cooking["ingredientItems"] if row["id"] == "(O)180")[
            "contentPack"
        ] = "ES"
        raw = self.inputs["sources"]["assets"]
        raw["Data/BigCraftables"]["C.Machine"] = dict(DisplayName="同名设备")
        raw["Data/Machines"]["(BC)C.Machine"] = dict(
            OutputRules=[
                dict(
                    Id="Flour",
                    MinutesUntilReady=30,
                    Triggers=[
                        dict(
                            Id="OnInput",
                            Trigger="ItemPlacedInMachine",
                            RequiredTags=["category_egg"],
                            RequiredCount=2,
                        )
                    ],
                    OutputItem=[dict(Id="native-output", ItemId="246", Quality=0)],
                )
            ]
        )
        rows = [
            row
            for row in self.result()["(O)246"]
            if "public-data:content:Data/Machines#(BC)C.Machine/Flour"
            in row["sourceRefs"]
        ]
        self.assertEqual(
            len(rows),
            2,
            "A V input or ES input must remain independently selectable source alternatives",
        )
        self.assertEqual(
            {frozenset(row["contentPacks"]) for row in rows},
            {frozenset({"V", "AM"}), frozenset({"V", "AM", "ES"})},
        )
        without_es = [row for row in rows if "ES" not in row["contentPacks"]]
        self.assertEqual(
            len(without_es),
            1,
            "Disabling an optional ES ingredient cannot remove the V alternative",
        )
        self.assertEqual(len({row["id"] for row in rows}), 2)
        raw["Data/Machines"]["(BC)C.Machine"]["AdditionalConsumedItems"] = [
            dict(ItemId="C.Fuel", RequiredCount=3)
        ]
        required = [
            row
            for row in self.result()["(O)246"]
            if "public-data:content:Data/Machines#(BC)C.Machine/Flour"
            in row["sourceRefs"]
        ]
        self.assertTrue(required)
        self.assertTrue(
            all("ES" in row["contentPacks"] for row in required),
            "A mandatory ES fuel really does require its content pack",
        )
        self.assertTrue(
            all("辅料" in "\n".join(values(row).values()) for row in required)
        )

    def test_vanilla_item_in_mod_shop_or_added_offer_requires_native_provider(self):
        sources = self.inputs["sources"]
        raw = sources["assets"]
        sources["vanilla"]["Data/Shops"] = deepcopy(raw["Data/Shops"])
        raw["Data/Shops"]["shop-A"]["Items"][0]["Price"] = 37
        extra = dict(
            Id="ES-offer", ItemId="246", Price=41, Condition=None, AvailableStock=-1
        )
        raw["Data/Shops"]["shop-A"]["Items"].append(extra)
        new_shop = dict(
            Owners=[dict(Name="NativeShopkeeper")],
            Items=[
                dict(
                    Id="ES-new-shop-offer",
                    ItemId="246",
                    Price=43,
                    Condition=None,
                    AvailableStock=-1,
                )
            ],
        )
        raw["Data/Shops"]["ES-native-shop"] = deepcopy(new_shop)
        sources["mods"] = [
            dict(
                modId="Lemurkat.EastScarp",
                data=dict(
                    Changes=[
                        dict(
                            Action="EditData",
                            Target="Data/Shops",
                            TargetField=["shop-A", "Items"],
                            Entries={
                                "offer-A": deepcopy(
                                    raw["Data/Shops"]["shop-A"]["Items"][0]
                                ),
                                "ES-offer": deepcopy(extra),
                            },
                        ),
                        dict(
                            Action="EditData",
                            Target="Data/Shops",
                            Entries={"ES-native-shop": deepcopy(new_shop)},
                        ),
                    ]
                ),
            )
        ]
        rows = [row for row in self.result()["(O)246"] if row["kind"] == "shop"]
        by_reference = {
            reference: row for row in rows for reference in row["sourceRefs"]
        }
        original = by_reference["public-data:content:Data/Shops#shop-A/offer-A"]
        added = by_reference["public-data:content:Data/Shops#shop-A/ES-offer"]
        foreign = by_reference[
            "public-data:content:Data/Shops#ES-native-shop/ES-new-shop-offer"
        ]
        self.assertEqual(set(original["contentPacks"]), {"V"})
        self.assertEqual(
            values(original)["price"],
            "37 g",
            "A price edit does not reclassify the existing vanilla offer as new Mod content",
        )
        self.assertEqual(set(added["contentPacks"]), {"V", "ES"})
        self.assertEqual(set(foreign["contentPacks"]), {"V", "ES"})
        self.assertEqual(values(added)["price"], "41 g")
        self.assertEqual(values(foreign)["price"], "43 g")
        self.assertEqual(original["label"], added["label"])
        self.assertEqual(len({original["id"], added["id"], foreign["id"]}), 3)

    def test_dynamic_shop_quote_is_not_none_zero_or_a_fixed_amount(self):
        shops = self.inputs["sources"]["assets"]["Data/Shops"]
        shops["shop-A"]["Items"][0]["PriceModifiers"] = [
            dict(Modification="Multiply", Amount=1, RandomAmount=[0.5, 1.5])
        ]
        shops["shop-B"]["Items"][0]["PriceModifiers"] = [
            dict(
                Modification="Multiply",
                Amount=0.5,
                Condition="PLAYER_HAS_MAIL Current Native.Discount",
            )
        ]
        shops["free-source"] = dict(
            Items=[dict(Id="free-offer", ItemId="246", Price=0, AvailableStock=1)]
        )
        rows = [row for row in self.result()["(O)246"] if row["kind"] == "shop"]
        by_reference = {
            reference: row for row in rows for reference in row["sourceRefs"]
        }
        for shop, offer in [("shop-A", "offer-A"), ("shop-B", "offer-B")]:
            row = by_reference["public-data:content:Data/Shops#" + shop + "/" + offer]
            quote = values(row)["price"]
            self.assertIn("报价", quote)
            self.assertNotIn("None", quote)
            self.assertNotIn(quote, ("0 g", "35 g", "17 g"))
            self.assertTrue(all("None" not in value for value in values(row).values()))
        free = by_reference["public-data:content:Data/Shops#free-source/free-offer"]
        self.assertEqual(
            values(free)["price"],
            "0 g",
            "A genuinely known zero remains distinct from a dynamic quote",
        )

    def test_native_shop_field_is_explicit_and_never_recovered_from_display_text(self):
        result = self.result()
        for rows in result.values():
            for row in rows:
                self.assertEqual(
                    set(row),
                    {
                        "id",
                        "kind",
                        "shopId",
                        "contentPacks",
                        "label",
                        "details",
                        "sourceRefs",
                    }
                    | (
                        {
                            "offerId",
                            "itemVariant",
                            "supplyKind",
                            "tradeItemId",
                            "tradeItemCount",
                        }
                        if row["kind"] == "shop"
                        else {"animalId", "productItemId"}
                        if row["kind"] == "animal"
                        else {"production", "outputVariants", "machineId"}
                        if row["kind"] == "machine"
                        else set()
                    ),
                )
                if row["kind"] == "shop":
                    self.assertIn(row["shopId"], {"shop-A", "shop-B"})
                    self.assertEqual(
                        row["offerId"],
                        {"shop-A": "offer-A", "shop-B": "offer-B"}[row["shopId"]],
                    )
                    self.assertEqual(row["itemVariant"], dict(quality=0, preserve=None))
                    self.assertNotIn("购买原料", row["label"])
                else:
                    self.assertIsNone(row["shopId"])
        shops = [row for row in result["(O)246"] if row["kind"] == "shop"]
        self.assertEqual({row["shopId"] for row in shops}, {"shop-A", "shop-B"})
        self.assertEqual(
            len({row["label"] for row in shops}),
            1,
            "Two native shops may legitimately have the same configured display name",
        )
        before = {row["shopId"]: row["id"] for row in shops}
        self.inputs["sources"]["assets"]["Data/Characters"]["NativeShopkeeper"][
            "DisplayName"
        ] = "修改后的同名商人"
        after = [row for row in self.result()["(O)246"] if row["kind"] == "shop"]
        self.assertEqual({row["shopId"]: row["id"] for row in after}, before)

    def test_same_shop_independent_random_slots_and_same_name_other_shop_remain_distinct(
        self,
    ):
        shops = self.inputs["sources"]["assets"]["Data/Shops"]
        for slot in ("native-slot-A", "native-slot-B"):
            shops["shop-A"]["Items"].append(
                dict(
                    Id=slot,
                    RandomItemId=["246", "24"],
                    Price=35,
                    AvailableStock=1,
                    AvoidRepeat=True,
                    MaxItems=1,
                )
            )
        rows = [row for row in self.result()["(O)246"] if row["kind"] == "shop"]
        self.assertEqual(len(rows), 4)
        self.assertEqual(
            len({row["id"] for row in rows}),
            4,
            "Independent native slots cannot be deduplicated by the identical display fields",
        )
        refs = {ref: row for row in rows for ref in row["sourceRefs"]}
        first = refs["public-data:content:Data/Shops#shop-A/native-slot-A"]
        second = refs["public-data:content:Data/Shops#shop-A/native-slot-B"]
        other = refs["public-data:content:Data/Shops#shop-B/offer-B"]
        self.assertEqual(
            (first["shopId"], second["shopId"], other["shopId"]),
            ("shop-A", "shop-A", "shop-B"),
        )
        self.assertEqual(first["label"], second["label"])
        self.assertEqual(first["label"], other["label"])
        self.assertEqual(values(first)["availability"], "随机供货（不保证每次出现）")
        self.assertEqual(values(second)["availability"], "随机供货（不保证每次出现）")

    def test_native_query_supply_distinguishes_enumeration_draw_limit_and_stock(self):
        raw = self.inputs["sources"]["assets"]
        raw["Data/Objects"]["24"]["ExcludeFromRandomSale"] = True
        raw["Data/Objects"]["C.Fuel"]["Price"] = 0
        rows = [
            dict(Id="fixed", ItemId="246", Price=35, AvailableStock=7),
            dict(
                Id="all",
                ItemId="ALL_ITEMS (O) @isRandomSale @requirePrice",
                Price=35,
                PerItemCondition="ITEM_ID Target 246 24 C.Fuel",
                AvailableStock=7,
            ),
            dict(
                Id="random",
                ItemId="RANDOM_ITEMS (O)",
                Price=35,
                MaxItems=2,
                PerItemCondition="ITEM_ID Target 246 C.Fuel",
                AvailableStock=7,
            ),
            dict(
                Id="random-list",
                RandomItemId=["246", "24"],
                Price=35,
                MaxItems=1,
                AvailableStock=3,
            ),
            dict(
                Id="numeric-range",
                ItemId="RANDOM_ITEMS (O) 240 250",
                Price=35,
                MaxItems=1,
                AvailableStock=5,
            ),
        ]
        raw["Data/Shops"] = {
            "native-query-shop": dict(
                Owners=[dict(Name="NativeShopkeeper")], Items=rows
            )
        }
        result = self.result()
        by_ref = {
            ref: row
            for row in result["(O)246"]
            if row["kind"] == "shop"
            for ref in row["sourceRefs"]
        }

        def source(slot):
            return by_ref["public-data:content:Data/Shops#native-query-shop/" + slot]

        self.assertEqual(
            values(source("fixed"))["availability"], "固定货品（仍需满足获取条件）"
        )
        self.assertEqual(values(source("all"))["availability"], "按条件枚举供货")
        self.assertNotIn("maxItems", values(source("all")))
        self.assertEqual(
            values(source("random"))["availability"], "随机供货（不保证每次出现）"
        )
        self.assertEqual(values(source("random"))["maxItems"], "2 种货品")
        self.assertIn(
            "7",
            values(source("random"))["stock"],
            "Stock per item is separate from the two randomly selected item types",
        )
        self.assertEqual(values(source("random-list"))["maxItems"], "1 种货品")
        self.assertIn("3", values(source("random-list"))["stock"])
        self.assertTrue(
            all(
                "public-data:content:Data/Shops#native-query-shop/Owners"
                in row["sourceRefs"]
                for row in result["(O)246"]
                if row["kind"] == "shop"
            )
        )

        def native_refs(item):
            return {
                row["offerId"]
                for row in result[item]
                if row["kind"] == "shop" and row["shopId"] == "native-query-shop"
            }

        self.assertEqual(
            native_refs("(O)C.Fuel"),
            {"random"},
            (
                "An unbounded object pool includes named Mod IDs; a numeric range "
                "and @requirePrice do not"
            ),
        )
        self.assertEqual(
            native_refs("(O)24"),
            {"random-list"},
            "The random-sale exclusion applies only to the query carrying that flag",
        )
        self.assertTrue(
            all(
                "每日" not in values(row).get("stock", "")
                for row in result["(O)246"]
                if row["kind"] == "shop"
            )
        )

    def test_rsv_pool_retains_each_possible_item_and_reports_native_draw_count(self):
        raw = self.inputs["sources"]["assets"]
        raw["Data/Shops"] = {
            "native-pool-shop": dict(
                Items=[
                    dict(
                        Id="two-of-three",
                        ItemId="rsv_choose_k 2 (O)246 (O)24 (O)C.Fuel",
                        Price=35,
                        AvailableStock=5,
                    ),
                    dict(
                        Id="broken-one",
                        ItemId="rsv_choose_k 1 (O)246 (O)24",
                        AvoidRepeat=True,
                        Price=35,
                    ),
                ]
            )
        }
        result = self.result()
        for item in ("(O)246", "(O)24", "(O)C.Fuel"):
            rows = [row for row in result[item] if row["kind"] == "shop"]
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["shopId"], "native-pool-shop")
            self.assertEqual(
                values(rows[0])["availability"], "随机供货（不保证每次出现）"
            )
            self.assertEqual(values(rows[0])["drawCount"], "2 项")
            self.assertNotIn("maxItems", values(rows[0]))
            self.assertIn("5", values(rows[0])["stock"])
            self.assertIn(
                "public-data:content:Data/Shops#native-pool-shop/two-of-three",
                rows[0]["sourceRefs"],
            )
            self.assertTrue(
                all("broken-one" not in ref for ref in rows[0]["sourceRefs"])
            )

    def test_named_shop_does_not_resolve_unused_dynamic_owner_dialogue(self):
        class DynamicLanguage(Language):
            def resolve(self, value, **options):
                if "[SuggestedItem]" in value:
                    raise AssertionError(
                        "A named shop has no consumer for contextual welcome text"
                    )
                return super().resolve(value, **options)

        self.inputs["sources"]["localizer"] = DynamicLanguage()
        for shop in self.inputs["sources"]["assets"]["Data/Shops"].values():
            shop["Owners"][0]["Dialogues"] = [
                dict(
                    Dialogue=(
                        "[LocalizedText Strings/StringsFromCSFiles:ShopMenu.cs.11512 "
                        "[EscapedText [SuggestedItem]]]"
                    )
                )
            ]
        rows = [row for row in self.result()["(O)246"] if row["kind"] == "shop"]
        self.assertEqual(len(rows), 2)
        self.assertEqual({row["shopId"] for row in rows}, {"shop-A", "shop-B"})
        self.assertTrue(all("shopMessage" not in values(row) for row in rows))


if __name__ == "__main__":
    unittest.main()
