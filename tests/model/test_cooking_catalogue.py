"""Full source-batch checks with independent native consumption examples."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data import cooking_inputs
from stardew_guide.data.cooking_acquisition import (
    condition_label,
    learning_patch_condition_label,
    teaching_recipes,
    used_item_learning_context,
)
from stardew_guide.data.cooking_localization import object_display_text
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.public_assets import read_asset
from stardew_guide.render.cooking_model import build, scene_object_metadata

WORK = Path(__file__).resolve().parents[2]


class CookingCatalogueTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def inputs(profile):
            def read(native):
                return read_asset(
                    WORK / "data_sources/assets", native, content=profile != "vanilla"
                )

            raw = read("Data/FarmAnimals")
            animal_rows = [
                dict(
                    id=native,
                    ProduceItemIds=row.get("ProduceItemIds") or [],
                    DeluxeProduceItemIds=row.get("DeluxeProduceItemIds") or [],
                )
                for native, row in raw.items()
            ]
            products = sorted(
                {
                    entry["ItemId"]
                    for animal in animal_rows
                    for field in ("ProduceItemIds", "DeluxeProduceItemIds")
                    for entry in animal[field]
                }
            )
            # Independent explicit public source fixtures. Prices are not used
            # as an oracle: only their four declared native capture qualities.
            source = load(WORK, profile)
            fish = [
                dict(id=native, prices=[[obj["Price"]] * 4])
                for native, obj in source["assets"]["Data/Objects"].items()
                if native in source["assets"].get("Data/Fish", {})
            ]
            plants = [
                dict(seed=seed, kindId="crop", yields={row["HarvestItemId"]: 1})
                for seed, row in read("Data/Crops").items()
                if row.get("HarvestItemId") in source["assets"]["Data/Objects"]
            ]
            for seed, tree in read("Data/FruitTrees").items():
                for fruit in tree["Fruit"]:
                    native = (fruit.get("ItemId") or "").removeprefix("(O)")
                    if native in source["assets"]["Data/Objects"]:
                        plants.append(
                            dict(seed=seed, kindId="fruit-tree", yields={native: 1})
                        )
            return dict(
                animals=dict(
                    animals=animal_rows,
                    products=[dict(id=native) for native in products],
                ),
                crops=dict(visiblePlants=plants),
                fish=fish,
                ponds=dict(fish=[]),
            )

        cls.modded = build(WORK, "modded", **inputs("modded"))
        cls.vanilla = build(WORK, "vanilla", **inputs("vanilla"))
        cls.items = {item["id"]: item for item in cls.modded["items"]}

    def test_scene_objects_preserve_native_set_and_known_interactions(self):
        from stardew_guide.data.semantic_evidence import read_semantic_text

        native_object = read_semantic_text(WORK, "game.object")
        native_location = read_semantic_text(WORK, "game.game-location")
        self.assertIn("public const int litterCategory = -999;", native_object)
        self.assertIn('return Name == "Stone";', native_object)
        self.assertIn('return Name == "Twig";', native_object)
        self.assertIn('Name.ContainsIgnoreCase("weeds")', native_object)
        self.assertIn('case "(O)PotOfGold":', native_object)
        self.assertIn('ItemRegistry.Create("(O)GoldCoin"', native_object)
        self.assertIn('ItemRegistry.Create("(H)LeprechuanHat")', native_object)
        self.assertIn('base.QualifiedItemId == "(O)SeedSpot"', native_object)
        self.assertIn("Utility.getRaccoonSeedForCurrentTimeOfYear", native_object)
        self.assertIn(
            'random.NextBool(0.166) ? "(O)SeedSpot" : "(O)590"', native_location
        )
        for profile, catalogue, count in [
            ("vanilla", self.vanilla, 95),
            ("modded", self.modded, 105),
        ]:
            source = load(WORK, profile)
            rows = {row["id"]: row for row in catalogue["ingredientItems"]}
            internal = {row["id"] for row in catalogue["internalItems"]}
            self.assertEqual(
                set(rows),
                {"(O)" + native for native in source["assets"]["Data/Objects"]}
                - internal,
            )
            self.assertEqual(
                sum(row["sceneObject"] is not None for row in rows.values()), count
            )
            self.assertEqual(rows["(O)343"]["sceneObject"]["kind"], "stone-node")
            self.assertEqual(rows["(O)313"]["sceneObject"]["kind"], "weed")
            self.assertEqual(rows["(O)294"]["sceneObject"]["kind"], "twig")
            self.assertIsNone(rows["(O)390"]["sceneObject"])
            for native, name, kind in [
                ("590", "古物点", "artifact-spot"),
                ("SeedSpot", "种子点", "seed-spot"),
                ("PotOfGold", "金币罐", "gold-pot"),
            ]:
                row = rows["(O)" + native]
                self.assertEqual(
                    (row["name"], row["sceneObject"]["kind"]), (name, kind)
                )
                self.assertEqual(row["description"], row["sceneObject"]["brief"])
            self.assertIn(
                'Game1.random.Choose("(O)294", "(O)295", "(O)343", "(O)450")',
                native_location,
            )
            self.assertEqual(
                rows["(O)343"]["sceneObject"]["appearance"]["methodIds"], ["spawn"]
            )
            self.assertEqual(
                rows["(O)343"]["sceneObject"]["appearance"]["coverage"], "known"
            )
            self.assertEqual(
                rows["(O)590"]["sceneObject"]["appearance"]["methodIds"], ["spawn"]
            )
            if profile == "modded":
                salt = rows["(O)Cornucopia_SeaSaltRock"]
                self.assertEqual(salt["name"], "岩盐矿点")
                self.assertEqual(salt["sceneObject"]["kind"], "stone-node")
                native_trigger = next(
                    row
                    for row in source["assets"]["Data/TriggerActions"]
                    if row["Id"] == "Cornucopia_SeaSaltRock_Spawn"
                )
                self.assertEqual(
                    native_trigger["Condition"], "WORLD_STATE_ID beachBridgeFixed"
                )
                self.assertEqual(native_trigger["Trigger"], "DayStarted")
                self.assertTrue(native_trigger["HostOnly"])
                self.assertEqual(
                    native_trigger["Actions"],
                    [
                        (
                            "If RANDOM 0.05 ## spacechase0.SpaceCore_TriggerSpawnGroup "
                            "Cornucopia_SeaSaltRock Beach 62,10,31,16"
                        )
                    ]
                    * 3,
                )
                self.assertIn(
                    "3次独立的5%", salt["sceneObject"]["appearance"]["summary"]
                )
                self.assertEqual(salt["sceneObject"]["appearance"]["coverage"], "known")
                self.assertTrue(
                    any(
                        "SpawnableDefinitions" not in ref
                        and "/forage.json#Changes/" in ref
                        for ref in salt["sceneObject"]["sourceRefs"]
                    )
                )

    def test_scene_role_never_comes_from_display_name_and_unknown_stays_unknown(self):
        sources = dict(
            profile="vanilla",
            mods=[],
            assets={"Data/TriggerActions": []},
            entries={
                ("vanilla", "Data/Objects"): {"origin": "game", "id": "Data/Objects"}
            },
        )
        self.assertIsNone(
            scene_object_metadata(
                sources,
                "native-resource",
                dict(Name="Stone", Type="Basic", Category=-16, DisplayName="杂草"),
            )
        )
        self.assertEqual(
            scene_object_metadata(
                sources,
                "native-node",
                dict(Name="Stone", Type="Litter", Category=-999, DisplayName="矿物"),
            )["kind"],
            "stone-node",
        )
        unknown = scene_object_metadata(
            sources,
            "unknown-native",
            dict(Name="Unknown", Type="Litter", Category=-999),
        )
        self.assertEqual(unknown["kind"], "unverified-litter")
        self.assertEqual(
            unknown["appearance"],
            dict(
                methodIds=[],
                coverage="not-assessed",
                summary="出现地点和条件暂未收录。",
            ),
        )
        salt = scene_object_metadata(
            sources,
            "Cornucopia_SeaSaltRock",
            dict(Name="Cornucopia_SeaSaltRock", Type="Litter", Category=-999),
        )
        self.assertEqual(salt["kind"], "unverified-litter")

    def test_local_event_cases_follow_native_scope_order_and_leave_base_unchanged(self):
        self.assertEqual(self.vanilla["detailEventRules"], {"events": [], "items": []})
        rules = self.modded["detailEventRules"]
        self.assertEqual(
            {event["id"]: len(event["itemIds"]) for event in rules["events"]},
            {"morganAnimalGoods": 20, "morganAnimalGoodsCurrent": 2, "marnieCheese": 2},
        )
        items = {item["id"]: item for item in rules["items"]}
        self.assertEqual(
            set(items),
            {
                "(O)" + native
                for native in (
                    "176 180 174 182 442 107 305 184 186 436 438 424 426 306 307 308 "
                    "807 440 428 430 432"
                ).split()
            },
        )

        def selected(
            native, any_player=False, current=False, cheese=False, quality="0"
        ):
            flags = dict(
                morganAnimalGoods=any_player,
                morganAnimalGoodsCurrent=current,
                marnieCheese=cheese,
            )
            case = next(
                case
                for case in items["(O)" + native]["variantOverrides"]
                if all(flags[key] == value for key, value in case["when"].items())
            )
            return case, next(
                variant
                for variant in case["variants"]
                if variant["qualityId"] == quality
            )

        self.assertEqual(selected("176")[1]["price"], 50)
        self.assertEqual(selected("176", True)[1]["price"], 55)
        self.assertEqual(selected("438", True)[1]["price"], 345)
        self.assertEqual(selected("438", True, True)[1]["price"], 380)
        self.assertEqual(selected("424", True)[1]["price"], 253)
        self.assertEqual(selected("426", True)[1]["price"], 400)
        self.assertEqual(selected("426", True, True)[1]["price"], 440)
        for any_player, current in [(False, False), (True, False), (True, True)]:
            case, variant = selected("424", any_player, current, True)
            self.assertEqual(
                (case["name"], variant["price"], variant["energy"], variant["health"]),
                ("奶酪圈", 276, 250, 112),
            )
            case, variant = selected("426", any_player, current, True)
            self.assertEqual(
                (case["name"], variant["price"], variant["energy"], variant["health"]),
                ("羊奶酪圈", 480, 325, 146),
            )
        wool = selected("440", True)[1]
        self.assertFalse(wool["isEdible"])
        self.assertEqual(wool["price"], 374)
        self.assertEqual(
            [
                variant["qualityId"]
                for variant in items["(O)440"]["variantOverrides"][0]["variants"]
            ],
            ["0", "1", "2", "4"],
        )
        base = next(
            item
            for item in self.modded["items"] + self.modded["detailItems"]
            if item["id"] == "(O)424"
        )
        self.assertEqual(base["name"], "奶酪")
        self.assertEqual(base["variants"][0]["price"], 230)
        self.assertEqual(base["variants"][0]["energy"], 125)
        source = load(WORK, "modded")
        self.assertEqual(source["assets"]["Data/Objects"]["424"]["Price"], 230)
        self.assertEqual(source["assets"]["Data/Objects"]["424"]["Edibility"], 50)

    def test_real_local_event_facet_uses_third_preview_without_table_mutation(self):
        import subprocess

        script = r"""
const fs = require("node:fs");
const assert = require("node:assert/strict");
const App = require("./web/pc/features/cooking/application.js");
const C = require("./web/pc/contracts/global-conditions.js");
const Input = require("./tests/helpers/effective-domain-inputs.cjs");

const data = JSON.parse(fs.readFileSync(0, "utf8"));
const Contract = require("./web/pc/contracts/cooking.js");

// This catalogue-stage fixture tests local native facts only. Acquisition

// production is a separate renderer and is explicitly unrecorded here.

data.ingredientSources = Object.fromEntries(
  Contract.ingredientIds(data).map((id) => [id, []]),
);
data.ingredientSourcePacks = data.sources.map((source) => source.id);

const original = JSON.stringify(data);
const app = App.create({ input: Input.cooking(data) });
const global = C.defaults();

let count = 0;
for (const [any, current] of [
  [false, false],
  [true, false],
  [true, true],
]) {
  for (const marnie of [false, true]) {
    for (const [id, base, boost] of [
      ["176", 50, 55],
      ["424", 230, 253],
      ["426", 400, 440],
      ["440", 340, 374],
      ["438", 345, 380],
    ]) {
      const preview = {
        events: {
          morganAnimalGoods: any,
          morganAnimalGoodsCurrent: current,
          marnieCheese: marnie,
        },
      };
      const result = app.itemFacet(
        { id: "(O)" + id, quality: 0, preserve: null },
        global,
        preview,
      );
      const prices = result.sections.find(
        (section) =>
          section.id ===
          (id === "440"
            ? "cooking-detail-event-prices"
            : "cooking-consumption"),
      );
      const expected =
        ["424", "426"].includes(id) && marnie
          ? id === "424"
            ? 276
            : 480
          : (["426", "438"].includes(id) ? current : any)
            ? boost
            : base;

      assert.equal(prices.rows.values[0][id === "440" ? 1 : 3], expected, id);
      if (id === "440") {
        assert.deepEqual(prices.rows.columns, ["品质", "售价（g）"]);
        assert.equal(prices.rows.values.length, 4);
        assert(
          !result.sections.some(
            (section) => section.id === "cooking-consumption",
          ),
        );
      }
      if (id === "424" && marnie) {
        assert.equal(result.item.name, "奶酪圈");
        assert.equal(prices.rows.values[0][1], 250);
      }
      count++;
    }
  }
}

assert.throws(
  () =>
    app.itemFacet({ id: "(O)426" }, global, {
      events: { morganAnimalGoods: false, morganAnimalGoodsCurrent: true },
    }),
  /Current-player/,
);
assert.equal(JSON.stringify(data), original);
assert.equal(app.describe({ id: "(O)424" }).item.name, "奶酪");
assert.equal(app.itemFacet({ id: "(O)424" }, global).item.name, "奶酪");
app.dispose();
console.log(JSON.stringify({ cases: count, immutable: true }));
"""
        result = subprocess.run(
            ["node", "-e", script],
            cwd=WORK,
            input=json.dumps(self.modded, ensure_ascii=False),
            text=True,
            encoding="utf-8",
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {"cases": 30, "immutable": True})

    def test_current_native_ownership_and_internal_objects(self):
        from stardew_guide.data.content_ownership import declared_owners

        sources = load(WORK, "modded")
        owners = cooking_inputs.object_owners(sources)
        artisan = [
            "EgglessEgg",
            "Kimchi",
            "PickleSpears",
            "PickledEggs",
            "PickledFish",
            "Sauerkraut",
            "StinkyTofu",
            "Umeboshi",
        ]
        directory = {item["id"]: item for item in self.modded["ingredientItems"]}
        for suffix in artisan:
            native = "Cornucopia_" + suffix
            self.assertEqual(owners[native], "AM")
            self.assertEqual(directory["(O)" + native]["contentPack"], "AM")
        for suffix in ["Salt", "WheatNoodles", "CornFlour", "SeaSalt"]:
            self.assertEqual(
                owners["Cornucopia_" + suffix],
                "AM",
                (
                    "The native declaration and effective AM definition override CR "
                    "Priority=Early fallback entries"
                ),
            )
            self.assertEqual(directory["(O)Cornucopia_" + suffix]["contentPack"], "AM")
        holder = "(O)selph.ExtraMachineConfig.Holder"
        self.assertEqual(
            [
                (item["id"], item["contentPack"], item["kind"])
                for item in self.modded["internalItems"]
            ],
            [(holder, "EMC", "technical-placeholder")],
        )
        self.assertEqual(self.vanilla["internalItems"], [])
        self.assertIn(holder[3:], sources["assets"]["Data/Objects"])
        self.assertEqual(len(self.modded["internalItems"][0]["sourceRefs"]), 3)
        for collection in ["ingredientItems", "items", "detailItems"]:
            self.assertNotIn(holder, {item["id"] for item in self.modded[collection]})
        states = cooking_inputs.build_input_states(
            sources,
            crops={"visiblePlants": []},
            fish=[],
            animals={"animals": [], "products": []},
            ponds={"fish": []},
        )
        self.assertNotIn(holder, states)
        for suffix in artisan:
            self.assertEqual(states["(O)Cornucopia_" + suffix][0]["contentPack"], "AM")
        self.assertEqual(
            {source["id"] for source in self.modded["sources"]},
            {
                item["contentPack"]
                for key in ["ingredientItems", "items", "detailItems"]
                for item in self.modded[key]
            },
        )
        self.assertEqual(
            declared_owners({"itemPacks": {"native-with-no-pack-prefix": "AM"}}),
            {"native-with-no-pack-prefix": "AM"},
        )
        for entry in [
            None,
            [],
            {"native": None},
            {"native": []},
            {"native": "中文标签"},
            {"(O)native": "AM"},
            {" native": "AM"},
        ]:
            with self.assertRaises(ValueError):
                declared_owners({"itemPacks": entry})

    def normal(self, native):
        return next(
            v
            for v in self.items["(O)" + native]["variants"]
            if v["qualityId"] == "0" and not v.get("ruleId")
        )

    def test_edible_details_stay_outside_the_primary_catalogue(self):
        for profile, data in [("vanilla", self.vanilla), ("modded", self.modded)]:
            raw = load(WORK, profile)["assets"]["Data/Objects"]
            primary = {item["id"] for item in data["items"]}
            details = {item["id"]: item for item in data["detailItems"]}
            self.assertFalse(primary & details.keys())
            raw_edible = {
                "(O)" + native
                for native, obj in raw.items()
                if obj.get("Edibility", -300) > -300
            } - primary
            self.assertTrue(raw_edible <= details.keys())
            native_templates = {
                "(O)344",
                "(O)342",
                "(O)812",
                "(O)447",
                "(O)DriedFruit",
                "(O)DriedMushrooms",
                "(O)SmokedFish",
            }
            native_templates.update(
                "(O)Cornucopia_" + native
                for native in (
                    "Candles",
                    "DriedFlower",
                    "DriedHerb",
                    "DriedVegetable",
                    "EssentialOil",
                    "PickledEggs",
                    "WaxMelts",
                    "NutButter",
                    "PickledFish",
                )
            )
            self.assertTrue(set(details) - raw_edible <= native_templates)
            for item in details.values():
                self.assertEqual((item["recipeIds"], item["acquisitionIds"]), ([], []))
            egg = details["(O)176"]
            self.assertEqual(
                [(v["qualityId"], v["energy"], v["health"]) for v in egg["variants"]],
                [("0", 25, 11), ("1", 35, 15), ("2", 45, 20), ("4", 65, 29)],
            )
            fish = details["(O)128"]
            self.assertEqual(fish["priceSource"], "fish")
            self.assertTrue(all(v["price"] is None for v in fish["variants"]))
            smoked = details["(O)SmokedFish"]
            self.assertEqual(smoked["priceSource"], "fish")
            tuna = [v for v in smoked["variants"] if v["preservedItemId"] == "(O)130"]
            self.assertEqual(
                [(v["qualityId"], v["energy"], v["health"]) for v in tuna],
                [("0", 55, 24), ("1", 77, 34), ("2", 99, 44), ("4", 143, 64)],
            )
            self.assertTrue(all(v["price"] is None for v in smoked["variants"]))
            self.assertTrue(all(v.get("preservedItemId") for v in smoked["variants"]))
            self.assertEqual(smoked["name"], "熏鱼")
            self.assertNotIn("{0}", smoked["description"])
            self.assertEqual(tuna[0]["description"], "一整条金枪鱼，烟熏风味恰到好处。")
            berry = details["(O)410"]
            self.assertEqual(berry["variants"][0]["bearSalePrices"]["none"]["0"], 60)

    def test_recipe_purchase_facts_are_explicit_learning_costs(self):
        for data in (self.vanilla, self.modded):
            purchase = next(
                fact
                for fact in data["acquisition"]
                if fact["kind"] == "recipe-shop"
                and fact["shopId"] == "Saloon"
                and fact["itemId"] == "(O)195"
            )
            self.assertEqual(purchase["price"], 100)
            unlock = next(
                unlock
                for unlock in data["unlocks"]
                if purchase["id"] in unlock["acquisitionIds"]
            )
            self.assertEqual(unlock["recipeId"], "Omelet")
            self.assertTrue(purchase["condition"]["isRecipe"])

    def test_native_legal_machine_qualities_and_friendly_missing_book_text(self):
        for data in (self.vanilla, self.modded):
            item = next(item for item in data["items"] if item["id"] == "(O)306")
            self.assertEqual(
                {v["qualityId"] for v in item["variants"]}, {"0", "1", "2", "4"}
            )
            default = [
                fact
                for fact in data["acquisition"]
                if fact["kind"] == "machine"
                and fact["itemId"] == "(O)306"
                and fact["condition"]["ruleId"] == "Default_Egg"
            ]
            forbidden = {
                "(O)107",
                "(O)174",
                "(O)182",
                "(O)305",
                "(O)442",
                "(O)289",
                "(O)928",
            }
            self.assertFalse(
                forbidden
                & {
                    case["inputItemId"]
                    for fact in default
                    for case in fact["condition"]["machineCases"]
                }
            )
        for native in [
            "DN.SnS_ancientappleberrygingerbeer",
            "DN.SnS_ancienthuckleberrygingerbeer",
            "DN.SnS_blueberrygingerbeer",
            "DN.SnS_peachgingerbeer",
        ]:
            self.assertEqual(
                {v["qualityId"] for v in self.items["(O)" + native]["variants"]},
                {"0", "1", "2", "4"},
            )
        book = next(
            item
            for item in self.modded["ingredientItems"]
            if item["id"] == "(O)MadDog.HashtagBearFam_EasyPerfectionRecipeBook"
        )
        self.assertEqual(book["name"], "配方书（中文名称待补充）")
        self.assertEqual(book["description"], "原始来源尚未提供可用的中文说明。")

    def test_current_ingredient_descriptions_and_native_distinctions(self):
        for profile, data in [("vanilla", self.vanilla), ("modded", self.modded)]:
            sources = load(WORK, profile)
            objects = sources["assets"]["Data/Objects"]
            localizer = sources["localizer"]
            ingredients = {row["id"]: row for row in data["ingredientItems"]}
            self.assertEqual(len(ingredients), len(data["ingredientItems"]))
            for row in ingredients.values():
                raw = objects[row["id"][3:]]
                self.assertIsInstance(row["description"], str)
                if row["id"] == "(O)Cornucopia_SeaSaltRock":
                    # The native object copied an unrelated English diamond
                    # description. The verified native minable definition owns
                    # this scene-only object's present interaction summary.
                    self.assertEqual(
                        row["sceneObject"]["ruleId"],
                        "spacecore.SpawnableDefinitions:SeaSaltRock",
                    )
                    self.assertEqual(
                        row["description"], "可用镐开采的场景岩盐矿点，可获得海盐。"
                    )
                elif row["id"] in {
                    "(O)MadDog.HashtagBearFam_" + native
                    for native in (
                        "TerenRecipes",
                        "BearRecipes",
                        "SondraRecipes",
                        "GunnarRecipes",
                    )
                }:
                    native = row["id"].removeprefix("(O)MadDog.HashtagBearFam_")
                    count = {
                        "TerenRecipes": 7,
                        "BearRecipes": 6,
                        "SondraRecipes": 5,
                        "GunnarRecipes": 6,
                    }[native]
                    kind = "药剂" if native == "GunnarRecipes" else "料理"
                    self.assertEqual(
                        row["description"],
                        "阅读后学习"
                        + str(count)
                        + "份"
                        + kind
                        + "配方；使用后消耗1件。",
                    )
                    self.assertTrue(
                        any("TriggerActions" in ref for ref in row["sourceRefs"])
                    )
                else:
                    self.assertEqual(
                        row["description"],
                        object_display_text(
                            row["id"],
                            localizer.resolve(raw.get("Description") or ""),
                            description=True,
                        ),
                    )
                self.assertTrue(
                    set(localizer.references(raw.get("Description")))
                    <= set(row["sourceRefs"])
                )
                self.assertNotIn("qualityId", row)
                self.assertNotIn("iconDataUrl", row)
            self.assertEqual(
                ingredients["(O)176"]["name"], ingredients["(O)180"]["name"]
            )
            self.assertEqual(
                ingredients["(O)174"]["name"], ingredients["(O)182"]["name"]
            )
            for native, language_key in [
                ("176", "WhiteEgg_Description"),
                ("180", "BrownEgg_Description"),
                ("174", "LargeWhiteEgg_Description"),
                ("182", "LargeBrownEgg_Description"),
            ]:
                row = ingredients["(O)" + native]
                self.assertEqual(
                    row["description"],
                    localizer.asset_label("Strings/Objects", language_key),
                )
                self.assertTrue(
                    any(
                        reference.endswith("#" + language_key)
                        for reference in row["sourceRefs"]
                    )
                )
            self.assertNotEqual(
                ingredients["(O)176"]["description"],
                ingredients["(O)180"]["description"],
            )
            if profile == "modded":
                female = ingredients["(O)EastScarp_PheasantEgg_female"]
                male = ingredients["(O)EastScarp_PheasantEgg_male"]
                self.assertEqual(female["name"], male["name"])
                self.assertNotEqual(female["description"], male["description"])
                peppers = [
                    ingredients["(O)Cornucopia_" + suffix]
                    for suffix in [
                        "BellPepper",
                        "BellPepperGreen",
                        "BellPepperOrange",
                        "BellPepperYellow",
                    ]
                ]
                self.assertEqual(len({row["id"] for row in peppers}), 4)
                self.assertEqual(
                    len(
                        {
                            (row["name"], row["contentPack"], row["description"])
                            for row in peppers
                        }
                    ),
                    1,
                )

    def test_animal_milk_quality_family_uses_real_native_sources(self):
        for data, expected_count in [(self.vanilla, 4), (self.modded, 6)]:
            milk = [
                item
                for item in data["items"]
                if any(
                    v.get("qualitySource", {}).get("ruleId")
                    == "game.FarmAnimal.product-quality"
                    for v in item["variants"]
                    if v.get("qualitySource")
                )
            ]
            self.assertEqual(len(milk), expected_count)
            for item in milk:
                self.assertEqual(
                    [v["qualityId"] for v in item["variants"]], ["0", "1", "2", "4"]
                )
                for variant in item["variants"][1:]:
                    self.assertEqual(
                        variant["qualitySource"]["productItemId"], item["id"]
                    )
                    self.assertTrue(variant["qualitySource"]["animalIds"])
            large = next(item for item in milk if item["id"] == "(O)186")
            self.assertEqual(
                [(v["energy"], v["health"], v["price"]) for v in large["variants"]],
                [(50, 22, 190), (70, 31, 237), (90, 40, 285), (130, 58, 380)],
            )
            shop = next(
                row
                for row in data["acquisition"]
                if row["itemId"] == "(O)186" and row["kind"] == "shop"
            )
            self.assertEqual(shop["variantIds"], ["(O)186|quality:0"])
            self.assertNotIn("每日", shop["stockLabel"])

    def test_native_ingredient_metadata_has_current_source_types(self):
        for profile, data in [("vanilla", self.vanilla), ("modded", self.modded)]:
            raw = load(WORK, profile)["assets"]["Data/Objects"]
            self.assertNotIn("schemaVersion", data)
            for item in data["ingredientItems"]:
                native = raw[item["id"][3:]]
                self.assertEqual(item["nativeType"], native.get("Type"), item["id"])
                self.assertEqual(
                    item["nativeCategory"], native.get("Category"), item["id"]
                )
                self.assertTrue(
                    item["nativeType"] is None or isinstance(item["nativeType"], str)
                )
                self.assertTrue(
                    item["nativeCategory"] is None
                    or type(item["nativeCategory"]) is int
                )
            directory = {item["id"]: item for item in data["ingredientItems"]}
            self.assertEqual(
                (
                    directory["(O)472"]["nativeType"],
                    directory["(O)472"]["nativeCategory"],
                ),
                ("Seeds", -74),
            )
            self.assertEqual(
                (
                    directory["(O)128"]["nativeType"],
                    directory["(O)128"]["nativeCategory"],
                ),
                ("Fish", -4),
            )

    def test_current_quality_sources_and_exact_output_membership(self):
        self.assertEqual(self.vanilla["profile"], "vanilla")
        vanilla = {row["id"]: row for row in self.vanilla["items"]}
        egg = vanilla["(O)194"]
        gold = next(row for row in egg["variants"] if row["qualityId"] == "2")
        self.assertEqual(
            gold["qualitySource"],
            dict(
                ruleId="game.CraftingPage.qi-seasoning",
                ingredientItemId="(O)917",
                ingredientCount=1,
                countUnit="craft",
            ),
        )
        self.assertIsNone(
            next(row for row in egg["variants"] if row["qualityId"] == "0")[
                "qualitySource"
            ]
        )
        recipe = next(
            row for row in self.vanilla["recipes"] if row["id"] == "Fried Egg"
        )
        self.assertEqual(
            set(recipe["variantIds"]), {"(O)194|quality:0", "(O)194|quality:2"}
        )
        for data in (self.vanilla, self.modded):
            items = {row["id"]: row for row in data["items"]}
            for source in data["acquisition"]:
                if not source["variantIds"]:
                    self.assertTrue(
                        all(
                            case["status"] == "unresolved"
                            for case in source["condition"]["machineCases"]
                        )
                    )
                self.assertLessEqual(
                    set(source["variantIds"]),
                    {variant["id"] for variant in items[source["itemId"]]["variants"]},
                )
                if (
                    source["kind"] == "shop"
                    and source["condition"]["outputQualityId"] == "0"
                ):
                    self.assertTrue(
                        all(
                            next(
                                v
                                for v in items[source["itemId"]]["variants"]
                                if v["id"] == id
                            )["qualityId"]
                            == "0"
                            for id in source["variantIds"]
                        )
                    )

    def test_native_machine_gold_and_copy_quality_have_real_sources(self):
        vanilla = {row["id"]: row for row in self.vanilla["items"]}
        mayonnaise = vanilla["(O)306"]
        gold = next(row for row in mayonnaise["variants"] if row["qualityId"] == "2")
        self.assertEqual(
            gold["qualitySource"]["ruleId"], "game.Object.obtainable-quality"
        )
        self.assertEqual(gold["qualitySource"]["qualityId"], "2")
        self.assertTrue(gold["qualitySource"]["sourceRefs"])
        fixed = [
            row
            for row in self.vanilla["acquisition"]
            if row["itemId"] == "(O)306"
            and row["kind"] == "machine"
            and (row["condition"].get("output") or {}).get("Quality") == 2
        ]
        self.assertEqual(
            {row["condition"]["ruleId"] for row in fixed},
            {"Default_GoldenEgg", "Default_LargeEgg"},
        )
        self.assertTrue(all(row["variantIds"] == ["(O)306|quality:2"] for row in fixed))
        copied = next(
            row
            for row in self.vanilla["acquisition"]
            if row["itemId"] == "(O)306"
            and row["kind"] == "machine"
            and (row["condition"].get("output") or {}).get("CopyQuality")
        )
        self.assertEqual(copied["ingredients"][0]["candidateItemIds"], ["(O)289"])
        self.assertEqual(
            set(copied["variantIds"]),
            {"(O)306|quality:" + quality for quality in ("0", "1", "2", "4")},
        )
        beer = self.items["(O)DN.SnS_orangegingerbeer"]
        self.assertEqual(
            {row["qualityId"] for row in beer["variants"]}, {"0", "1", "2", "4"}
        )
        wine = next(
            row for row in self.items["(O)348"]["variants"] if row["qualityId"] == "2"
        )
        self.assertEqual(
            wine["qualitySource"]["ruleId"], "game.Object.obtainable-quality"
        )
        self.assertTrue(wine["qualitySource"]["sourceRefs"])
        coffee_sources = [
            row
            for row in self.modded["acquisition"]
            if row["itemId"] == "(O)395" and row["kind"] == "machine"
        ]
        self.assertTrue(
            all(row["variantIds"] == ["(O)395|quality:0"] for row in coffee_sources)
        )

    def test_acquisition_titles_resolve_actual_language_keys(self):
        sources = {
            row["shopId"]: row
            for row in self.modded["acquisition"]
            if row["kind"] == "shop"
        }
        for native, expected in [
            ("Hospital", "哈维的诊所"),
            ("BooksellerTrade", "书摊老板"),
            ("RSVPikaShop", "皮卡餐厅"),
            ("FlashShifter.StardewValleyExpandedCP_SophiaLedger", "索菲娅的订单簿"),
        ]:
            self.assertEqual(sources[native]["shopLabel"], expected)
            self.assertIn(native, sources[native]["id"])
            self.assertTrue(
                any("#" in reference for reference in sources[native]["sourceRefs"])
            )
        self.assertTrue(
            all(row["shopLabel"] != row["shopId"] for row in sources.values())
        )
        self.assertNotIn(
            "配置未提供",
            sources["FlashShifter.StardewValleyExpandedCP_ChloeVendor1"]["shopLabel"],
        )
        self.assertTrue(
            any(
                "ChloeVendor1" in reference
                for reference in sources[
                    "FlashShifter.StardewValleyExpandedCP_ChloeVendor1"
                ]["sourceRefs"]
            )
        )
        for data in (self.vanilla, self.modded):
            offer = next(
                row
                for row in data["acquisition"]
                if row.get("shopId") == "IslandTrade"
                and row["offerId"] == "(O)904 (Recipe)"
            )
            self.assertEqual(
                (offer["shopLabel"], offer["label"]), ("姜岛商人", "姜岛商人：购买配方")
            )

    def test_condition_summaries_keep_native_codes_in_structured_facts(self):
        self.assertEqual(condition_label("DAY_OF_WEEK wednesday"), "星期三")
        self.assertEqual(condition_label("!TRUE"), "不开放")
        self.assertEqual(
            condition_label("PLAYER_HAS_MAIL Current HiddenMailId"),
            "当前玩家：需达成相应的游戏进度",
        )
        self.assertEqual(
            condition_label("!PLAYER_HAS_MAIL Current HiddenMailId"),
            "当前玩家：仅在相应游戏进度尚未达成时提供",
        )
        self.assertEqual(
            condition_label(
                "PLAYER_HAS_MAIL Current HiddenMailId",
                mail_titles={"HiddenMailId": "已配置标题"},
            ),
            "当前玩家：信件《已配置标题》寄出或收取后可用",
        )
        self.assertEqual(
            condition_label(
                "PLAYER_HAS_MAIL Current OlgaSOLetter Received",
                mail_titles={"OlgaSOLetter": "咖啡还是茶？"},
            ),
            "当前玩家：收取信件《咖啡还是茶？》后可用",
        )
        self.assertEqual(
            condition_label(
                '!PLAYER_HAS_COOKING_RECIPE Current "Matcha Latte"',
                recipe_names={"Matcha Latte": "配置中的抹茶拿铁"},
            ),
            "当前玩家：仅向尚未学会「配置中的抹茶拿铁」配方的玩家提供",
        )
        self.assertEqual(
            condition_label(
                "PLAYER_HAS_COOKING_RECIPE Current Rosa's Baklava",
                recipe_names={"Rosa's Baklava": "配置中的前置料理"},
            ),
            "当前玩家：需先学会「配置中的前置料理」配方",
        )
        self.assertEqual(
            condition_label("!PLAYER_HAS_COOKING_RECIPE Current Unknown Recipe"),
            "当前玩家：仅向尚未学会此配方的玩家提供",
        )
        self.assertEqual(
            condition_label("PLAYER_HAS_SEEN_EVENT Current Native.Event.Id"),
            "当前玩家：已看过指定剧情",
        )
        crafted = [
            row
            for row in self.vanilla["acquisition"]
            if row["kind"] == "crafting" and row["itemId"] == "(O)773"
        ]
        self.assertEqual(len(crafted), 1)
        self.assertIn("战斗等级至少 2", crafted[0]["conditionLabel"])
        self.assertEqual(crafted[0]["condition"]["unlock"], "s Combat 2")

    def test_bottle_learning_uses_real_actions_without_internal_mail_progress(self):
        sources = load(WORK, "modded")
        native = sources["assets"]["Data/TriggerActions"]
        actions = (
            native if isinstance(native, dict) else {row["Id"]: row for row in native}
        )
        reset_id = "Cornucopia.CookingRecipes_RecipeinaBottle_Reset"
        first_id = "Cornucopia.CookingRecipes_RecipeinaBottle_SaltGrilledFish"
        flag = "Cornucopia.CookingRecipes_RecipeinaBottle_RunOnce"
        self.assertNotIn(flag, sources["assets"]["Data/mail"])
        self.assertGreater(list(actions).index(reset_id), list(actions).index(first_id))
        self.assertIn(
            "RemoveMail Current " + flag + " all", actions[reset_id]["Actions"]
        )
        self.assertFalse(actions[reset_id]["MarkActionApplied"])
        first = actions[first_id]
        self.assertEqual(first["Trigger"], "spacechase0.SpaceCore_OnItemUsed")
        self.assertEqual(
            first["Condition"],
            (
                "!PLAYER_HAS_COOKING_RECIPE Current Cornucopia_SaltGrilledFish, "
                "!PLAYER_HAS_MAIL Current "
            )
            + flag
            + ", ITEM_ID Input Cornucopia_RecipeinaBottle",
        )
        self.assertIn("AddMail Current " + flag + " received", first["Actions"])
        self.assertIn(
            "MarkCookingRecipeKnown Current Cornucopia_SaltGrilledFish true",
            first["Actions"],
        )
        rows = [
            row
            for row in self.modded["unlocks"]
            if row["condition"]
            .get("entryId", "")
            .startswith("Cornucopia.CookingRecipes_RecipeinaBottle_")
        ]
        self.assertEqual(len(rows), 45)
        self.assertEqual(len({row["recipeId"] for row in rows}), 45)
        for row in rows:
            self.assertEqual(row["label"], "使用「瓶中秘方」学习")
            self.assertEqual(
                row["conditionLabel"], "每次使用最多学习一份尚未学会的料理配方。"
            )
            self.assertEqual(
                row["condition"]["query"],
                actions[row["condition"]["entryId"]]["Condition"],
            )
            self.assertTrue(
                any(
                    reference.endswith("#" + reset_id)
                    for reference in row["sourceRefs"]
                )
            )
        matcha = next(
            row
            for row in self.modded["unlocks"]
            if row["condition"].get("entryId") == "Rafseazz.RSVCP_MatchaRecipe"
        )
        self.assertIn("收取信件《咖啡还是茶？》后可用", matcha["conditionLabel"])
        self.assertIn("仅向尚未学会", matcha["conditionLabel"])
        self.assertNotIn("不满足：", matcha["conditionLabel"])

    def test_item_use_learning_follows_exact_native_trigger_and_recipe(self):
        from copy import deepcopy

        query = (
            "ITEM_ID Input Book.Native, PLAYER_HAS_MAIL Current Letter "
            'Received, !PLAYER_HAS_COOKING_RECIPE Current "Fried Egg"'
        )
        entry = dict(
            Id="native-action",
            Trigger="spacechase0.SpaceCore_OnItemUsed",
            Condition=query,
            Actions=['MarkCookingRecipeKnown Current "Fried Egg" true'],
        )
        condition = dict(
            asset="Data/TriggerActions", entryId="native-action", query=query
        )
        source = {"native-action": entry}
        before = deepcopy(source)
        context = used_item_learning_context(source, condition, "Fried Egg")
        self.assertEqual(
            context,
            dict(
                ruleId="game.TriggerAction.item-used-cooking-recipe",
                itemId="(O)Book.Native",
            ),
        )
        label = condition_label(
            query,
            mail_titles={"Letter": "配置中的真实信件"},
            item_names={"(O)Book.Native": "任意本地化书名"},
            recipe_names={"Fried Egg": "煎蛋"},
            context=context,
        )
        self.assertEqual(
            label,
            "当前玩家：收取信件《配置中的真实信件》后可用；当前玩家：仅向尚未学会「煎蛋」配方的玩家提供",
        )
        self.assertEqual(source, before)
        for changed in [
            dict(condition, asset="Data/mail"),
            dict(condition, entryId="another-action"),
            dict(condition, query="true"),
        ]:
            self.assertIsNone(used_item_learning_context(source, changed, "Fried Egg"))
        self.assertIsNone(
            used_item_learning_context(source, condition, "Another Recipe")
        )
        for changed in [
            dict(entry, Trigger="DayStarted"),
            dict(entry, Condition="ITEM_ID Target Book.Native"),
            dict(entry, Condition="!ITEM_ID Input Book.Native"),
            dict(
                entry, Condition="ITEM_ID Input Book.Native, ITEM_ID Input Other.Native"
            ),
        ]:
            self.assertIsNone(
                used_item_learning_context(
                    {"native-action": changed},
                    dict(condition, query=changed["Condition"]),
                    "Fried Egg",
                )
            )

    def test_learning_patch_sources_are_authored_alternatives(self):
        from copy import deepcopy

        unconditional = dict(modId="Cornucopia.CookingRecipes", when={})
        interface = dict(
            modId="Cornucopia.CookingRecipes", when={"Recipe Book Accessibility": True}
        )
        sve = dict(
            modId="Cornucopia.CookingRecipes",
            when={"HasMod|contains=FlashShifter.StardewValleyExpandedCP": True},
        )
        for alternatives in [
            [interface, unconditional],
            [unconditional, interface],
            [sve, unconditional],
        ]:
            before = deepcopy(alternatives)
            self.assertEqual(learning_patch_condition_label(alternatives), "")
            self.assertEqual(alternatives, before)
        extended = dict(
            modId="Cornucopia.CookingRecipes", when={"WorldTraveler_Extended": True}
        )
        expected = "需开启料理配方的「环球美食家」，启用更多作物的扩展作物包、扩展树包和草药包，并安装更多花卉、工匠设备。"
        self.assertEqual(learning_patch_condition_label([extended]), expected)
        self.assertEqual(learning_patch_condition_label([extended, extended]), expected)
        for unsupported in [
            interface,
            sve,
            dict(extended, when={"WorldTraveler_Extended": False}),
            dict(extended, when={"FutureCondition": True}),
        ]:
            with self.assertRaisesRegex(
                ValueError, "Unadapted conditional cooking learning source"
            ):
                learning_patch_condition_label([unsupported])

    def test_all_learning_interface_gates_and_real_course_prerequisites(self):
        interface = []
        courses = []
        sve = []
        names = {item["id"]: item["name"] for item in self.modded["ingredientItems"]}
        for record in self.modded["unlocks"]:
            patches = record["condition"].get("contentPatches", [])
            if any(
                patch.get("when") == {"Recipe Book Accessibility": True}
                for patch in patches
            ):
                interface.append(record)
            if any(
                patch.get("when") == {"WorldTraveler_Extended": True}
                for patch in patches
            ):
                courses.append(record)
            if any(
                patch.get("when")
                == {"HasMod|contains=FlashShifter.StardewValleyExpandedCP": True}
                for patch in patches
            ):
                sve.append(record)
        self.assertEqual((len(interface), len(courses), len(sve)), (245, 21, 1))
        for record in interface:
            self.assertTrue(
                any(
                    not patch.get("when")
                    for patch in record["condition"]["contentPatches"]
                )
            )
            native = record["condition"]["query"].split()[-1]
            self.assertEqual(
                record["label"],
                "使用「"
                + names[native if native.startswith("(O)") else "(O)" + native]
                + "」学习",
            )
            self.assertEqual(record["conditionLabel"], "")
        self.assertEqual(sve[0]["conditionLabel"], "")
        for record in courses:
            self.assertEqual(
                record["conditionLabel"],
                "需开启料理配方的「环球美食家」，启用更多作物的扩展作物包、扩展树包和草药包，并安装更多花卉、工匠设备。",
            )
        nigiri = [
            record
            for record in interface
            if record["recipeId"] == "Cornucopia_NigiriSushi"
        ]
        self.assertEqual(len(nigiri), 1)
        self.assertEqual(
            nigiri[0]["condition"]["entryId"],
            "Cornucopia.CookingRecipes_RecipeBook_Mountain",
        )

    def test_query_offer_order_uses_stable_native_ids(self):
        from stardew_guide.data.cooking_acquisition import shop_offers

        objects = {
            key: dict(
                Name="same display-independent name",
                Price=10,
                Category=-7,
                ContextTags=[],
            )
            for key in ("194", "195")
        }
        shops = {
            "source": dict(
                Items=[dict(Id="random", ItemId="RANDOM_ITEMS (O) 194 195", Price=20)]
            )
        }
        tags = {"(O)194": set(), "(O)195": set()}
        for selected in (
            ["(O)195", "(O)194"],
            ["(O)194", "(O)195"],
            {"(O)194", "(O)195"},
        ):
            self.assertEqual(
                [row[3] for row in shop_offers(shops, objects, selected, tags)],
                ["(O)194", "(O)195"],
            )

    def test_all_43_audited_medicines_use_the_actual_effect_identity(self):
        bf = "MadDog.HashtagBearFam_"
        regen = bf + "RegenPotions_"
        sve = "FlashShifter.StardewValleyExpandedCP_"
        sns = "DN.SnS_"
        drink = [
            sve + x
            for x in [
                "Haste_Elixir",
                "Marsh_Tonic",
                "Bombardier_Elixir",
                "Gravity_Elixir",
                "Lightning_Elixir",
            ]
        ]
        drink += [
            bf + x
            for x in [
                "GunnarBadPotion",
                "GunnarFirstPotion",
                "GunnarMysteryPotion",
                "GunnarPerfectPotion",
                "GunnarSecondPotion",
                "GunnarThirdPotion",
                "GunnarWeirdPotion",
            ]
        ]
        drink += [
            regen + x
            for x in [
                "GreatGospelPotion",
                "AngelWingPotion",
                "TidesofFatePotion",
                "FreeEnergyPotion",
                "FantasiaPotion",
                "DigitalMindWavePotion",
                "GlaiveArtsPotion",
                "NordswainsGlowPotion",
            ]
        ]
        drink += [
            sns + x
            for x in [
                "verdantpotion",
                "scarletpotion",
                "heatherpotion",
                "zydratepotion",
                "pistachiopotion",
                "dahliapotion",
                "slushiepotion",
                "matrixpotion",
                "mcdougalpotion",
                "toirneachpotion",
            ]
        ]
        food = [
            sve + x
            for x in ["Armor_Elixir", "Hero_Elixir", "Aegis_Elixir", "Barbarian_Elixir"]
        ] + [bf + x for x in ["GunnarPhoenixDown", "GunnarRemedyAll", "NineHerbsCharm"]]
        none = ["349", "351", "773", sns + "ReturnPotion"]
        cases = {
            **{native: ["drink"] for native in drink},
            **{native: ["food"] for native in food},
            **{native: [] for native in none},
            "772": ["23"],
            "879": ["24"],
        }
        self.assertEqual((len(drink), len(food), len(none), len(cases)), (30, 7, 4, 43))
        self.assertEqual(
            set(cases),
            {
                item["id"][3:]
                for item in self.modded["items"]
                if item["kindId"] == "medicine"
            },
        )
        for native, expected in cases.items():
            with self.subTest(native=native):
                self.assertEqual(
                    [buff["id"] for buff in self.normal(native)["buffs"]], expected
                )
        self.assertEqual(
            self.normal(bf + "GunnarThirdPotion")["buffs"][0]["attributes"],
            dict(MagneticRadius=32, Speed=2, Defense=2, Attack=2),
        )
        self.assertEqual(
            self.normal(bf + "GunnarRemedyAll")["buffs"][0]["attributes"],
            dict(LuckLevel=6),
        )

    def test_machine_and_crafting_are_native_material_sources(self):
        coffee = next(
            a
            for a in self.modded["acquisition"]
            if a["itemId"] == "(O)395"
            and a["kind"] == "machine"
            and a["machineId"] == "(BC)12"
        )
        self.assertEqual((coffee["count"], coffee["minutes"]), (1, 120))
        self.assertEqual(coffee["ingredients"][0]["candidateItemIds"], ["(O)433"])
        self.assertEqual(coffee["ingredients"][0]["count"], 5)
        elixir = next(
            a
            for a in self.modded["acquisition"]
            if a["itemId"] == "(O)773" and a["kind"] == "crafting"
        )
        self.assertEqual(
            {x["candidateItemIds"][0] for x in elixir["ingredients"]},
            {"(O)420", "(O)422", "(O)257", "(O)281"},
        )
        self.assertFalse(
            any(
                a["kind"] == "crafting" and a["craftingRecipeId"] == "Stone Chest"
                for a in self.modded["acquisition"]
            )
        )
        self.assertTrue(
            any(
                v["qualityId"] == "2"
                and v["qualitySource"]["ruleId"] == "game.Object.obtainable-quality"
                for v in self.items["(O)348"]["variants"]
            )
        )
        self.assertTrue(
            any(
                a["itemId"] == "(O)348"
                and any(
                    case.get("locationRuleId") == "game.cask.Cellar-or-CanCaskHere"
                    for case in a["condition"].get("machineCases", [])
                )
                for a in self.modded["acquisition"]
            )
        )

    def test_native_flavored_queries_have_exact_shop_and_machine_variants(self):
        wine = self.items["(O)348"]
        juice = self.items["(O)350"]
        mango = next(
            v
            for v in wine["variants"]
            if v.get("flavorType") == "wine"
            and v["preservedItemId"] == "(O)834"
            and v["qualityId"] == "0"
        )
        offer = next(
            a
            for a in self.modded["acquisition"]
            if a.get("shopId") == "ResortBar"
            and a["condition"]["itemQuery"] == "FLAVORED_ITEM Wine (O)834"
        )
        mango_gold = next(
            v
            for v in wine["variants"]
            if v.get("flavorType") == "wine"
            and v["preservedItemId"] == "(O)834"
            and v["qualityId"] == "2"
        )
        self.assertEqual(offer["condition"]["outputQualityId"], "2")
        self.assertEqual(offer["variantIds"], [mango_gold["id"]])
        self.assertEqual(offer["price"], 5000)
        self.assertTrue(
            any(
                a["kind"] == "machine"
                and a["machineId"] == "(BC)12"
                and a["minutes"] == 10000
                and mango["id"] in a.get("variantIds", [])
                for a in self.modded["acquisition"]
            )
        )
        self.assertTrue(
            all(
                v["qualityId"] == "0"
                for v in juice["variants"]
                if v.get("flavorType") == "juice"
            )
        )
        generic = [
            a
            for a in self.modded["acquisition"]
            if a["itemId"] == "(O)348"
            and a["kind"] == "shop"
            and not a["condition"].get("nativeFlavor")
        ]
        self.assertTrue(generic)
        self.assertTrue(all(a["variantIds"] == ["(O)348|quality:0"] for a in generic))

    def test_all_native_machine_auxiliary_slots_include_material_and_quality(self):
        rows = [
            a
            for a in self.modded["acquisition"]
            if a["kind"] == "machine" and a["condition"]["extraInputRequirements"]
        ]
        native_branches = {
            (row["machineId"], row["condition"]["ruleId"]) for row in rows
        }
        self.assertTrue(native_branches)
        self.assertTrue(all(row["condition"]["machineCases"] for row in rows))
        for row in rows:
            for native in row["condition"]["extraInputRequirements"]:
                self.assertTrue(
                    any(
                        slot["candidateItemIds"] == native["candidateItemIds"]
                        and slot["count"] == native["count"]
                        and slot.get("qualityIds") == native["qualityIds"]
                        for slot in row["ingredients"]
                    )
                )
        chocolate = next(
            row
            for row in rows
            if row["condition"]["ruleId"] == "Cornucopia_ChocolateYogurt"
            and row["condition"]["extraInputRequirements"][0]["qualityIds"] == [2]
        )
        self.assertTrue(
            any(
                slot["candidateItemIds"] == ["(O)Cornucopia_PlainYogurt"]
                and slot["qualityIds"] == [2]
                and slot["count"] == 1
                for slot in chocolate["ingredients"]
            )
        )

    def test_shop_trade_and_money_are_independent_and_sprites_are_real(self):
        offers = [
            a
            for a in self.modded["acquisition"]
            if a["kind"] in {"shop", "recipe-shop"}
        ]
        self.assertTrue(any(a["tradeItemCount"] is not None for a in offers))
        for offer in offers:
            self.assertEqual(
                offer["tradeItemCount"] is not None, offer["tradeItemId"] is not None
            )
            self.assertTrue(offer["priceCurrencyLabel"])
        for item in self.modded["items"]:
            self.assertTrue(item["iconDataUrl"].startswith("data:image/png;base64,"))
        flavors = [
            v
            for item in self.modded["items"]
            for v in item["variants"]
            if v.get("ruleId")
        ]
        self.assertTrue(
            all(v["iconDataUrl"].startswith("data:image/png;base64,") for v in flavors)
        )

    def test_conditional_susan_rules_have_one_canonical_base_and_real_evidence(self):
        self.assertEqual(self.vanilla["itemEventRules"], {})
        rule = self.modded["itemEventRules"]["susan"]
        self.assertEqual((rule["eventId"], rule["contentPack"]), ("5407917", "SVE"))
        self.assertTrue(
            all(
                reference.startswith("public-data:") for reference in rule["sourceRefs"]
            )
        )
        self.assertEqual(set(rule["prices"]), {"303", "346", "459"})
        self.assertNotIn("eventPriceRules", self.modded)
        self.assertEqual(rule["playerScope"], "any-player")
        self.assertEqual(len(rule["consumption"]), 1)
        consumption = rule["consumption"][0]
        self.assertEqual(
            (
                consumption["itemId"],
                consumption["preserve"],
                consumption["baseEdibility"],
                consumption["activeEdibility"],
            ),
            ("(O)348", None, 20, 60),
        )
        expected = {
            "0": ((50, 22), (150, 67)),
            "1": ((70, 31), (210, 94)),
            "2": ((90, 40), (270, 121)),
            "4": ((130, 58), (390, 175)),
        }
        self.assertEqual(
            {entry["qualityId"] for entry in consumption["variants"]}, set(expected)
        )
        wine = next(item for item in self.modded["items"] if item["id"] == "(O)348")
        for entry in consumption["variants"]:
            base, active = expected[entry["qualityId"]]
            self.assertEqual((entry["base"]["energy"], entry["base"]["health"]), base)
            self.assertEqual(
                (entry["active"]["energy"], entry["active"]["health"]), active
            )
            variant = next(
                value for value in wine["variants"] if value["id"] == entry["variantId"]
            )
            self.assertIsNone(variant.get("preservedItemId"))
            self.assertEqual((variant["energy"], variant["health"]), base)
        self.assertTrue(
            any(
                ref.endswith("#Changes/13/Entries/Edibility")
                for ref in consumption["sourceRefs"]
            )
        )
        flavored = next(
            value
            for value in wine["variants"]
            if value.get("preservedItemId") == "(O)454" and value["qualityId"] == "0"
        )
        self.assertEqual((flavored["energy"], flavored["health"]), (138, 62))

        for native, base, bonus in [
            ("303", 300, 450),
            ("346", 200, 300),
            ("459", 300, 450),
        ]:
            normal = self.normal(native)
            self.assertEqual(normal["price"], base)
            self.assertEqual(rule["prices"][native], dict(base=base, active=bonus))
            self.assertEqual(
                normal["priceInput"],
                dict(
                    kind="object-sale",
                    itemId="(O)" + native,
                    category=-26,
                    qualityId="0",
                    rancherEligible=False,
                ),
            )
        with self.assertRaises(ValueError):
            build(
                WORK,
                "modded_susan",
                animals={"animals": []},
                crops={"visiblePlants": []},
                fish=[],
                ponds={"fish": []},
            )
        for profile in [self.modded, self.vanilla]:
            for item in profile["items"]:
                for variant in item["variants"]:
                    self.assertEqual(
                        set(variant["salePrices"]),
                        {"none", "nonartisan", "artisan", "rancher"},
                    )
                    self.assertTrue(
                        all(
                            set(row) == {"0", "1"}
                            for row in variant["salePrices"].values()
                        )
                    )

    def test_all_record_identities_are_unique(self):
        for field in [
            "items",
            "recipes",
            "acquisition",
            "unlocks",
            "ingredientConditions",
        ]:
            ids = [row["id"] for row in self.modded[field]]
            self.assertEqual(len(ids), len(set(ids)), field)
        origins = [
            (
                u["recipeId"],
                u["kind"],
                str(
                    u["condition"].get("asset") or u["condition"].get("target")
                ).casefold(),
                u["condition"].get("entryId"),
            )
            for u in self.modded["unlocks"]
            if u["condition"].get("asset") or u["condition"].get("target")
        ]
        self.assertEqual(len(origins), len(set(origins)))

    def test_all_eight_regeneration_rates_and_real_times(self):
        cases = {
            "GreatGospelPotion": (7, 7, 490000),
            "AngelWingPotion": (15, 0, 245000),
            "TidesofFatePotion": (0, 5, 420000),
            "FreeEnergyPotion": (0, 15, 245000),
            "FantasiaPotion": (25, 25, 42000),
            "DigitalMindWavePotion": (15, 6, 280000),
            "GlaiveArtsPotion": (8, 12, 280000),
            "NordswainsGlowPotion": (15, 15, 233100),
        }
        for suffix, (hp, sp, milliseconds) in cases.items():
            effect = self.normal("MadDog.HashtagBearFam_RegenPotions_" + suffix)[
                "buffs"
            ][0]
            self.assertEqual(
                effect["regen"], dict(healthPerSecond=hp, energyPerSecond=sp)
            )
            self.assertEqual(
                effect["duration"], dict(kind="timed", milliseconds=milliseconds)
            )

    def test_negative_recovery_special_actions_coffee_and_multi_effect_food(self):
        for suffix, energy, health in [
            ("GunnarBadPotion", -30, -30),
            ("GunnarWeirdPotion", 3, -25),
            ("GunnarMysteryPotion", -16, 337),
        ]:
            facts = self.normal("MadDog.HashtagBearFam_" + suffix)
            self.assertEqual((facts["energy"], facts["health"]), (energy, health))
        self.assertEqual(self.normal("773")["actions"][0]["kind"], "restore-full")
        self.assertEqual(self.normal("351")["actions"][0]["statusId"], "exhausted")
        self.assertEqual(
            self.normal("DN.SnS_ReturnPotion")["actions"][0]["destinationId"], "Farm"
        )
        self.assertEqual(self.normal("395")["buffs"][0]["id"], "drink")
        self.assertEqual(
            self.normal("395")["buffs"][0]["duration"]["milliseconds"], 84000
        )
        self.assertEqual([b["id"] for b in self.normal("921")["buffs"]], ["food", "28"])

    def test_actual_translation_scope_and_unchanged_english_configuration(self):
        self.assertEqual(self.items["(O)Cornucopia_Jjigae"]["name"], "Jjigae")
        vanilla = load(WORK, "vanilla")
        self.assertNotIn(
            "trees.cherry-pluot-sapling.name",
            vanilla["localizer"].strings["Strings/Objects"],
        )
        self.assertEqual(
            vanilla["localizer"].asset_label("Strings/NPCNames", "Caroline"), "卡洛琳"
        )
        self.assertTrue(self.modded["labels"]["healthRegen"])
        self.assertTrue(self.vanilla["labels"]["healthRegen"])
        for condition in self.modded["ingredientConditions"]:
            self.assertTrue(condition["labelSourceRefs"])

    def test_native_ladyfingers_case_mismatch_is_not_repaired(self):
        recipes = {row["id"]: row for row in self.modded["recipes"]}
        self.assertIn("Cornucopia_Ladyfingers", recipes)
        self.assertNotIn("Cornucopia_LadyFingers", recipes)
        self.assertEqual(
            recipes["Cornucopia_Ladyfingers"]["outputItemId"],
            "(O)Cornucopia_Ladyfingers",
        )
        self.assertTrue(
            any(
                row["id"] == "orphan-recipe-override:Cornucopia_LadyFingers"
                for row in self.modded["issues"]
            )
        )

    def test_source_missing_quantity_remains_explicit_and_searchable(self):
        row = next(r for r in self.modded["recipes"] if r["id"] == "Cornucopia_LukChup")
        self.assertFalse(row["isValid"])
        self.assertEqual(
            row["missingIngredients"][0]["itemId"], "(O)Cornucopia_GellingPowder"
        )
        self.assertIsNone(row["missingIngredients"][0]["count"])

    def test_flavors_keep_native_output_and_ingredient_identity_with_actual_price(self):
        record = self.items["(O)Cornucopia_FruitSmoothie"]
        variant = next(
            v
            for v in record["variants"]
            if v.get("preservedItemId") == "(O)400" and v["qualityId"] == "0"
        )
        base = self.normal("Cornucopia_FruitSmoothie")
        self.assertIn("草莓", variant["name"])
        self.assertEqual(variant["price"] - base["price"], 144)
        self.assertEqual(
            (variant["energy"], variant["health"]), (base["energy"], base["health"])
        )
        self.assertEqual(variant["contentPacks"], ["CR", "V"])
        self.assertEqual(len(self.modded["flavorRules"]), 8)

    def test_recipes_do_not_use_names_or_numeric_positions_as_ingredient_ids(self):
        conditions = {row["id"]: row for row in self.modded["ingredientConditions"]}
        items = {row["id"] for row in self.modded["ingredientItems"]}
        for recipe in self.modded["recipes"]:
            for slot in recipe["ingredients"]:
                self.assertGreater(slot["count"], 0)
                self.assertIn(slot["predicateId"], conditions)
                self.assertTrue(set(slot["candidateItemIds"]) <= items)
        unrestricted = next(
            row
            for row in conditions.values()
            if row["values"] == ["category_vegetable"]
        )
        excluded = next(
            row
            for row in conditions.values()
            if set(row["values"]) == {"category_vegetable", "!bean_item"}
        )
        self.assertNotEqual(unrestricted["id"], excluded["id"])
        self.assertTrue(
            set(excluded["candidateItemIds"]) < set(unrestricted["candidateItemIds"])
        )

    def test_space_containing_native_recipe_ids_in_mail_and_action(self):
        known = {"Gingerbread Man", "Fried Egg"}
        self.assertEqual(
            teaching_recipes("%item cookingRecipe Gingerbread Man %%", known),
            ["Gingerbread Man"],
        )
        self.assertEqual(
            teaching_recipes('MarkCookingRecipeKnown Current "Fried Egg" true', known),
            ["Fried Egg"],
        )

    def test_current_nonfood_machine_templates_keep_all_native_flavored_details(self):
        details = {item["id"]: item for item in self.modded["detailItems"]}
        targets = [
            "Candles",
            "DriedFlower",
            "DriedHerb",
            "DriedVegetable",
            "EssentialOil",
            "PickledEggs",
            "WaxMelts",
            "NutButter",
            "PickledFish",
        ]
        for target in targets:
            item = details["(O)Cornucopia_" + target]
            self.assertTrue(item["variants"], target)
            self.assertTrue(
                all(variant["isEdible"] is False for variant in item["variants"]),
                target,
            )
            if target == "PickledEggs":
                self.assertEqual(
                    [
                        variant["qualityId"]
                        for variant in item["variants"]
                        if variant.get("preservedItemId") is None
                    ],
                    ["0", "1", "2", "4"],
                )
            else:
                self.assertTrue(
                    all(variant.get("preservedItemId") for variant in item["variants"]),
                    target,
                )
            self.assertTrue(
                all(
                    variant["qualityId"] in {"0", "1", "2", "4"}
                    for variant in item["variants"]
                )
            )
            self.assertTrue(
                all(
                    any("Data/Machines" in ref for ref in variant["sourceRefs"])
                    for variant in item["variants"]
                )
            )
            for variant in item["variants"]:
                if variant.get("preservedItemId"):
                    self.assertEqual(variant["flavorType"], "machine")
                if variant["price"] is None:
                    self.assertTrue(
                        variant.get("priceCases"),
                        "An ambiguous native flavor keeps its actual price cases",
                    )
        self.assertTrue(
            any(
                variant["preservedItemId"] == "(O)Cornucopia_Oats"
                for variant in details["(O)Cornucopia_NutButter"]["variants"]
            )
        )
        self.assertTrue(
            any(
                variant["preservedItemId"] == "(O)128"
                for variant in details["(O)Cornucopia_PickledFish"]["variants"]
            )
        )
        vanilla_ids = {item["id"] for item in self.vanilla["detailItems"]}
        self.assertFalse(
            any("(O)Cornucopia_" + target in vanilla_ids for target in targets)
        )

    def test_generic_machine_variants_reference_the_real_native_output_member(self):
        from stardew_guide.data.semantic_evidence import read_semantic_text

        source = read_semantic_text(WORK, "game.object")
        self.assertIn("public virtual bool OutputMachine(", source)
        for catalogue in (self.vanilla, self.modded):
            variants = [
                variant
                for item in [*catalogue["items"], *catalogue["detailItems"]]
                for variant in item["variants"]
            ]
            for variant in variants:
                self.assertFalse(
                    any("CreateFlavoredMachine" in ref for ref in variant["sourceRefs"])
                )
                if variant.get("flavorType") == "machine":
                    self.assertEqual(variant["ruleId"], "game.Object.OutputMachine")
                    self.assertIn(
                        "evidence:game.object#game.Object.OutputMachine",
                        variant["sourceRefs"],
                    )
            wine = [
                variant for variant in variants if variant.get("flavorType") == "wine"
            ]
            self.assertTrue(wine)
            self.assertTrue(
                all(
                    variant["ruleId"] == "game.ObjectDataDefinition.CreateFlavoredWine"
                    for variant in wine
                )
            )

    def test_native_detail_slot_semantics_and_real_factory_members(self):
        from stardew_guide.data.semantic_evidence import read_semantic_text

        evidence = read_semantic_text(WORK, "game.object-data-definition")
        for catalogue in (self.vanilla, self.modded):
            for output in [*catalogue["items"], *catalogue["detailItems"]]:
                for variant in output["variants"]:
                    rule = variant.get("ruleId", "")
                    if rule.startswith("game.ObjectDataDefinition.CreateFlavored"):
                        self.assertIn(rule.rsplit(".", 1)[1] + "(", evidence)
            for production in [*catalogue["recipes"], *catalogue["acquisition"]]:
                for slot in production.get("ingredients", []):
                    self.assertIn("requiredItemId", slot)
                    if slot["requiredItemId"] is not None:
                        self.assertTrue(
                            all(
                                item == slot["requiredItemId"]
                                for item in slot["candidateItemIds"]
                            )
                        )
                if production.get("kind") == "machine":
                    self.assertEqual(
                        set(production["condition"]["inputRequirement"]),
                        {"itemId", "tags"},
                    )
        exact = [
            slot
            for source in self.modded["acquisition"]
            for slot in source.get("ingredients", [])
            if slot.get("qualityIds") == [4]
            and slot["candidateItemIds"] == ["(O)Cornucopia_PlainYogurt"]
        ]
        self.assertTrue(exact)
        self.assertTrue(
            all(slot["requiredItemId"] == "(O)Cornucopia_PlainYogurt" for slot in exact)
        )

    def test_stardrop_labels_follow_native_maximum_and_full_recovery_actions(self):
        for catalogue in (self.vanilla, self.modded):
            stardrop = next(
                item
                for item in [*catalogue["items"], *catalogue["detailItems"]]
                if item["id"] == "(O)434"
            )
            for variant in stardrop["variants"]:
                self.assertIsNone(variant["energy"])
                self.assertEqual(
                    [action["label"] for action in variant["actions"]],
                    ["永久增加最大体力34点", "当前体力恢复至新的最大值"],
                )
                self.assertTrue(
                    all(
                        any(
                            ref.endswith("#StardewValley.Farmer.doneEating")
                            for ref in action["sourceRefs"]
                        )
                        for action in variant["actions"]
                    )
                )

    def test_shop_progress_name_comes_from_the_native_order_grant(self):
        from stardew_guide.data.cooking_acquisition import (
            condition_progress_refs,
            progress_flag_labels,
        )

        source = load(WORK, "modded")
        progress = progress_flag_labels(source)
        self.assertEqual(set(progress), {"SophiaFairyGarden"})
        label = progress["SophiaFairyGarden"]["label"]
        self.assertIn("完成特别订单", label)
        self.assertNotIn("Sophia_Name", label)
        refs = condition_progress_refs(
            "PLAYER_HAS_MAIL Any SophiaFairyGarden", progress
        )
        self.assertTrue(any(ref.endswith("#Changes/29/Entries/Sophia") for ref in refs))
        self.assertEqual(
            condition_label(
                "PLAYER_HAS_MAIL Any SophiaFairyGarden", progress_names=progress
            ),
            "任意一位玩家满足：" + label,
        )
        self.assertEqual(progress_flag_labels(load(WORK, "vanilla")), {})


if __name__ == "__main__":
    unittest.main()
