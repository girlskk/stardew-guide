"""原生物品本体证据的回归检查，独立于报告构建。"""

import json
import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.data import cooking_inputs
from pipeline.data.content_patcher import expand_mod_id
from pipeline.data.cooking_acquisition import progress_flag_labels, reward_items
from pipeline.data.cooking_catalogue import scene_object_metadata
from pipeline.data.cooking_content_packs import cooking_owner_pack
from pipeline.data.cooking_sources import load
from pipeline.data.item_acquisition import (
    crafting_dependencies,
    crafting_learning,
    shop_dependencies,
)
from pipeline.data.item_details import (
    TRIGGER_USE_ITEMS,
    adventurer_cache_contents,
    build,
    golden_key_context,
    validate_festival_and_tea_uses,
    validate_stardrop_consumption,
)
from pipeline.data.semantic_evidence import read_semantic_text

WORK = Path(__file__).resolve().parents[2]


class RewardQuantityParsing(unittest.TestCase):
    def test_explicit_fixed_mail_and_native_omitted_quantities(self):
        selected = {"(O)0", "(O)24"}
        self.assertEqual(reward_items("AddItem (O)0 3", selected), [("(O)0", (3,))])
        self.assertEqual(reward_items("AddItem (O)24", selected), [("(O)24", (1,))])
        self.assertEqual(
            reward_items("%item object 0 2 24 4 %%", selected),
            [("(O)0", (2,)), ("(O)24", (4,))],
        )
        self.assertEqual(
            reward_items(
                'spacechase0.SpaceCore_ShowHudMessage "AddItem (O)0 99"', selected
            ),
            [],
        )

    def test_random_quantity_keeps_zero_and_repeated_weights(self):
        self.assertEqual(
            reward_items("AddItem (O)0 {{Random: 0, 0, 0, 1, 2, 3}}", {"(O)0"}),
            [("(O)0", (0, 0, 0, 1, 2, 3))],
        )
        self.assertEqual(
            reward_items("addItem 24 {{Random: 3, 1, 3}}", {"(O)24"}),
            [("(O)24", (3, 1, 3))],
        )
        self.assertEqual(reward_items("AddItem 24 0", {"(O)24"}), [])
        self.assertEqual(reward_items("AddItem 24 {{Random: 0, 0}}", {"(O)24"}), [])

    def test_supplied_unresolved_quantity_is_never_default_one(self):
        for amount in [
            "{{Unknown}}",
            "{{Random:}}",
            "{{Random: 0, bad, 1}}",
            "{{Random: -1, 2}}",
            "-1",
            "1.5",
            "1 trailing",
            "{{Random: 1, 2}} trailing",
        ]:
            with self.subTest(amount=amount), self.assertRaises(ValueError):
                reward_items("AddItem (O)0 " + amount, {"(O)0"})

    def test_three_native_bramble_weeds_rules_match_complete_authored_options(self):
        from pipeline.data.public_assets import read_asset
        from pipeline.data.source_json import read_source_json

        public = {
            row["Id"]: row
            for row in read_asset(
                WORK / "data_sources/assets", "Data/TriggerActions", content=True
            )
        }
        authored = read_source_json(
            WORK / "data_sources/assets/mods/Bear Family Custom NPCs/Data/Triggers.json"
        )
        source = {
            row["Id"]: row
            for change in authored["Changes"]
            if change.get("Target") == "Data/TriggerActions"
            for row in (change.get("Entries") or {}).values()
            if isinstance(row, dict) and row.get("Id")
        }
        for suffix in ["", "1", "2"]:
            identity = "MadDog.Bearfam_BrambleAttackNoBerries" + suffix
            expected = [("(O)0", (0, 0, 0, 1, 2, 3))]
            self.assertEqual(reward_items(source[identity], {"(O)0"}), expected)
            self.assertEqual(reward_items(public[identity], {"(O)0"}), expected)
        for suffix in ["", "1", "2"]:
            identity = "MadDog.Bearfam_BrambleAttackGetBerries" + suffix
            selected = {"(O)MadDog.HashtagBearFam_StoneBrambleBerry"}
            expected = [("(O)MadDog.HashtagBearFam_StoneBrambleBerry", (0, 0, 1, 2, 3))]
            self.assertEqual(reward_items(source[identity], selected), expected)
            self.assertEqual(reward_items(public[identity], selected), expected)

    def test_projection_retains_weights_and_rejects_invalid_count(self):
        script = r"""
const assert = require("node:assert/strict");
const F = require("./web/pc/features/items/facts.js");

const id = "(O)0";
const reward = (key, options) => ({
  id: key,
  label: "原生动作奖励",
  quantityOptions: options,
  condition: "原生触发条件",
  contentPacks: ["V"],
  sourceRefs: ["native:grant"],
});
const item = {
  id,
  contentPack: "V",
  baseSalePrice: 0,
  effects: [],
  crafting: [],
  shops: [],
  rewards: [
    reward("native:random", [0, 0, 0, 1, 2, 3]),
    reward("native:fixed", [2]),
  ],
  scene: null,
  sourceRefs: ["native:0"],
};
const data = { items: [item] };
const scope = {
  itemIds: new Set([id]),
  sourceIds: new Set(["V"]),
  requiredItems: [{ id, scene: false, contentPack: "V" }],
};

const before = structuredClone(data);
F.validate(data, scope);
const projection = F.project(data, id, {
  lookup: () => null,
  number: String,
  reference: { id },
});
assert.equal(projection.acquisitions[0].quantity, "0～3 份");
assert(projection.acquisitions[0].condition.includes("可能没有奖励"));
assert.equal(projection.acquisitions[1].quantity, "2 份");
assert(!projection.acquisitions[1].condition.includes("可能没有奖励"));
assert.deepEqual(data, before);

for (const options of [[], null, [0], [0, 0], [false], [1.5], [-1], ["1"]]) {
  const bad = structuredClone(data);
  bad.items[0].rewards[0].quantityOptions = options;
  assert.throws(() => F.validate(bad, scope), /quantity options/);
}

for (const includeNew of [false, true]) {
  const bad = structuredClone(data);
  bad.items[0].rewards[0].count = 1;
  if (!includeNew) {
    delete bad.items[0].rewards[0].quantityOptions;
  }
  assert.throws(() => F.validate(bad, scope), /quantity options/);
}

assert.throws(
  () => F.validate({ ...data, obsolete: true }, scope),
  /current unique items required/,
);
"""
        result = subprocess.run(
            ["node", "-e", script], cwd=WORK, text=True, capture_output=True
        )
        self.assertEqual(result.returncode, 0, result.stderr)


class NativeItemDetails(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.facts = {}
        cls.sources = {}
        for profile in ("vanilla", "modded"):
            sources = load(WORK, profile)
            internal = {entry["id"][3:] for entry in sources["internalItems"]}
            objects = {
                native: value
                for native, value in sources["assets"]["Data/Objects"].items()
                if native not in internal
            }
            names = {
                "(O)" + native: sources["localizer"].resolve(
                    value.get("DisplayName") or value["Name"]
                )
                for native, value in objects.items()
            }
            facts = build(
                sources,
                owners=cooking_inputs.object_owners(sources),
                names=names,
                tags={
                    "(O)" + native: cooking_inputs.object_tags(
                        native, value, sources["assets"]["Data/Fish"]
                    )
                    for native, value in objects.items()
                },
                scene_objects={
                    "(O)" + native: scene_object_metadata(sources, native, value)
                    for native, value in objects.items()
                },
                shop_dependencies=shop_dependencies(
                    sources, owner_pack=cooking_owner_pack, expand=expand_mod_id
                ),
                recipe_dependencies=crafting_dependencies(
                    sources, owner_pack=cooking_owner_pack, expand=expand_mod_id
                ),
            )
            cls.facts[profile] = {item["id"]: item for item in facts["items"]}
            cls.sources[profile] = sources

    def test_native_scope_and_current_contract(self):
        for profile, facts in self.facts.items():
            source = self.sources[profile]
            internal = {entry["id"] for entry in source["internalItems"]}
            self.assertEqual(
                set(facts),
                {"(O)" + native for native in source["assets"]["Data/Objects"]}
                - internal,
            )
            script = r"""
const fs = require("fs");
const F = require("./web/pc/features/items/facts.js");
const d = JSON.parse(fs.readFileSync(0, "utf8"));
F.validate(d, {
  itemIds: new Set(d.items.map((v) => v.id)),
  sourceIds: new Set([
    ...d.items.map((v) => v.contentPack),
    ...d.items.flatMap((v) =>
      v.effects.flatMap((e) => [...e.scope.requires, ...e.scope.excludes]),
    ),
  ]),
  requiredItems: d.items.map((v) => ({
    id: v.id,
    scene: v.scene !== null,
    contentPack: v.contentPack,
  })),
});
"""
            result = subprocess.run(
                ["node", "-e", script],
                cwd=WORK,
                input=json.dumps({"items": list(facts.values())}),
                text=True,
                capture_output=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_desert_pendant_keeps_all_four_trade_conditions(self):
        for profile, facts in self.facts.items():
            with self.subTest(profile=profile):
                offers = [
                    offer
                    for offer in facts["(O)808"]["shops"]
                    if offer["shopId"] == "DesertTrade" and offer["offerId"] == "(O)808"
                ]
                self.assertEqual(len(offers), 1)
                offer = offers[0]
                self.assertEqual(offer["tradeItemId"], "(O)769")
                self.assertEqual(offer["tradeItemCount"], 200)
                self.assertEqual(
                    offer["condition"],
                    "当前玩家：与科罗布斯的友谊达到10心；"
                    "当前玩家：农舍至少升级至第1阶段；"
                    "当前玩家：未与任何人物处于订婚或结婚状态；"
                    "当前玩家：不满足「持有虚空幽灵吊坠」时可用",
                )

    def test_magic_bait_item_bundle_and_recipe_are_distinct(self):
        for facts in self.facts.values():
            bait = facts["(O)908"]
            self.assertEqual(bait["baseSalePrice"], 1)
            self.assertEqual(
                [
                    (value["tradeItemId"], value["tradeItemCount"], value["minCount"])
                    for value in bait["shops"]
                    if value["shopId"] == "QiGemShop" and not value["isRecipe"]
                ],
                [("(O)858", 5, 20)],
            )
            self.assertEqual(
                [
                    value["tradeItemCount"]
                    for value in bait["shops"]
                    if value["shopId"] == "QiGemShop" and value["isRecipe"]
                ],
                [20],
            )
            recipe = bait["crafting"][0]
            self.assertEqual(recipe["nativeRecipeId"], "Magic Bait")
            self.assertEqual(recipe["outputCount"], 5)
            self.assertEqual(
                [(value["itemIds"], value["count"]) for value in recipe["ingredients"]],
                [(["(O)909"], 1), (["(O)684"], 3)],
            )
            self.assertEqual(recipe["learning"], [])
            self.assertTrue(
                any(
                    effect["id"] == "game.GameLocation.magic-bait"
                    for effect in bait["effects"]
                )
            )

    def test_null_learning_never_means_initial(self):
        localizer = self.sources["vanilla"]["localizer"]
        self.assertIsNone(crafting_learning("null", localizer=localizer))
        self.assertIsNone(crafting_learning("", localizer=localizer))
        self.assertEqual(crafting_learning("default", localizer=localizer), "初始配方")
        self.assertEqual(
            crafting_learning("s Fishing 2", localizer=localizer), "钓鱼 2级"
        )
        self.assertEqual(
            crafting_learning("Farming 1", localizer=localizer), "耕种 1级"
        )

    def test_quality_retention_and_skill_books_are_different_rules(self):
        facts = self.facts["vanilla"]
        self.assertEqual(facts["(O)368"]["effects"][0]["facts"][0]["value"], 1)
        self.assertEqual(facts["(O)920"]["effects"][0]["facts"][0]["value"], 100)
        skill = facts["(O)SkillBook_2"]["effects"][0]["facts"][1]
        self.assertEqual((skill["label"], skill["value"]), ("采集经验", 250))
        repeat = facts["(O)Book_Bombs"]["effects"][0]["facts"][-1]
        self.assertEqual(repeat["value"], "采矿经验 +100")

    def test_native_quest_context_and_scene_appearance_are_not_shop_acquisition(self):
        for profile, facts in self.facts.items():
            axe = facts["(O)788"]
            quest = next(
                effect for effect in axe["effects"] if effect["id"] == "game.Quest:100"
            )
            self.assertEqual(quest["title"], "任务资料")
            self.assertEqual(
                next(
                    fact["value"]
                    for fact in quest["facts"]
                    if fact["id"] == "recipient"
                ),
                "罗宾",
            )
            self.assertIsNone(axe["baseSalePrice"])
            twig = facts["(O)294"]["scene"]
            self.assertEqual(twig["toolIds"], ["Axe"])
            self.assertEqual(twig["appearance"]["coverage"], "known")
            self.assertEqual(twig["appearance"]["methodIds"], ["spawn"])
            mineral = facts["(O)380"]
            self.assertTrue(
                any(
                    effect["id"] == "game.GameLocation.breakStone"
                    for effect in mineral["effects"]
                )
            )

    def test_quest_current_full_and_partial_scopes_select_one_position(self):
        script = r"""
const fs = require("fs");
const assert = require("assert/strict");
const Input = require("./web/pc/contracts/effective-input.js");
const Content = require("./web/pc/features/cooking/content-model.js");
const rows = JSON.parse(fs.readFileSync(0, "utf8"));

function fixture(profile, row) {
  return {
    profile,
    source: {},
    labels: {
      healthRegen: "生命",
      energyRegen: "体力",
      qualities: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" },
    },
    attributes: [],
    kinds: [],
    sources: [
      { id: "V", label: "原版" },
      ...(profile === "modded" ? [{ id: "SVE", label: "SVE" }] : []),
    ],
    items: [],
    detailItems: [],
    internalItems: [],
    recipes: [],
    unlocks: [],
    acquisition: [],
    ingredientConditions: [],
    flavorRules: [],
    issues: [],
    detailEventRules: { events: [], items: [] },
    itemEventRules: {},
    ingredientItems: [
      {
        id: row.id,
        name: "遗失的斧头",
        description: "任务物品",
        contentPack: "V",
        nativeType: "Quest",
        nativeCategory: 0,
        sceneObject: null,
        sourceRefs: ["native:788"],
      },
    ],
    ingredientSources: {},
    ingredientSourcePacks: profile === "modded" ? ["V", "SVE"] : ["V"],
    itemFacts: { items: [row] },
  };
}

for (const [profile, packs, x, y] of [
  ["vanilla", null, 110, 81],
  ["modded", null, 109, 83],
  ["modded", [], 110, 81],
  ["modded", ["SVE"], 109, 83],
]) {
  const data = fixture(profile, rows[profile]);
  const resolved = Content.resolve(
    data,
    Input.create({ environment: profile, contentPacks: packs }),
  ).facts.visibleData;
  const quests = resolved.itemFacts.items[0].effects.filter((effect) =>
    effect.id.startsWith("game.Quest:"),
  );
  assert.equal(quests.length, 1);
  const tile = quests[0].facts.find((fact) => fact.id === "tile").value;
  assert(tile.includes("X=" + x) && tile.includes("Y=" + y), tile);
}
"""
        result = subprocess.run(
            ["node", "-e", script],
            cwd=WORK,
            input=json.dumps(
                {profile: facts["(O)788"] for profile, facts in self.facts.items()}
            ),
            text=True,
            capture_output=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_current_common_scene_rules_and_mod_spawn_chain(self):
        for facts in self.facts.values():
            for native in ("2", "95", "843", "25", "816", "817", "818", "PotOfGold"):
                self.assertEqual(
                    facts["(O)" + native]["scene"]["appearance"]["coverage"],
                    "known",
                    native,
                )
            for native in ("0", "75", "76", "77", "452", "750", "792", "793", "794"):
                self.assertEqual(
                    facts["(O)" + native]["scene"]["appearance"]["coverage"],
                    "not-assessed",
                    native,
                )
        self.assertEqual(
            self.facts["modded"]["(O)DN.SnS_StygiumOreStone"]["scene"]["appearance"][
                "coverage"
            ],
            "known",
        )

    def test_existing_quest_objects_have_specific_native_purposes(self):
        for facts in self.facts.values():
            for native in (
                "71",
                "742",
                "864",
                "865",
                "866",
                "867",
                "868",
                "869",
                "870",
                "875",
                "876",
                "791",
                "897",
                "GoldenBobber",
            ):
                self.assertTrue(facts["(O)" + native]["effects"], native)
            shorts = facts["(O)71"]["effects"][0]
            self.assertEqual(shorts["id"], "game.NPC.trimmed-shorts")
            self.assertEqual(shorts["facts"][0]["value"], "刘易斯")
            bracelet = facts["(O)742"]["effects"][0]
            self.assertTrue(
                any("普通背包赠礼" in line for line in bracelet["paragraphs"])
            )
            for native in range(864, 870):
                effect = facts["(O)" + str(native)]["effects"][0]
                output = next(
                    fact for fact in effect["facts"] if fact["id"] == "output"
                )
                self.assertEqual(output["itemId"], "(O)" + str(native + 1))
                self.assertTrue(
                    any("#Characters/Dialogue/" in ref for ref in effect["sourceRefs"])
                )
            self.assertTrue(
                any(
                    "不能放入晶球粉碎机" in fact["value"]
                    for effect in facts["(O)791"]["effects"]
                    for fact in effect["facts"]
                    if isinstance(fact["value"], str)
                )
            )
            for native, order, reward in [
                ("875", "Wizard", 2500),
                ("876", "Wizard2", 5000),
            ]:
                effect = next(
                    row
                    for row in facts["(O)" + native]["effects"]
                    if row["id"] == "game.SpecialOrder:" + order
                )
                self.assertEqual(
                    next(
                        fact["value"]
                        for fact in effect["facts"]
                        if fact["id"] == "money"
                    ),
                    reward,
                )
                self.assertFalse(
                    any(
                        "结束" in text or "清理" in text
                        for text in effect["paragraphs"]
                    )
                )
            bobber = facts["(O)GoldenBobber"]["effects"][0]
            self.assertEqual(
                next(fact["value"] for fact in bobber["facts"] if fact["id"] == "time"),
                "沙漠节第3天",
            )
            reward = next(fact for fact in bobber["facts"] if fact["id"] == "reward")
            self.assertEqual(reward["itemId"], "(O)CalicoEgg")
            self.assertTrue(reward["value"].startswith("30 × "))
            self.assertFalse(any("永久" in text for text in bobber["paragraphs"]))

    def test_mod_context_uses_real_tailoring_and_native_gift_allow_lists(self):
        facts = self.facts["modded"]
        hat = facts["(O)EastScarp_Tristan_Oversized_Woolly_Hat"]["effects"][0]
        self.assertEqual(hat["id"], "eastscarp.Tailoring:Lemurkat.TristanWoollyHat")
        self.assertEqual(
            next(fact["itemId"] for fact in hat["facts"] if fact["id"] == "material"),
            "(O)440",
        )
        self.assertEqual(
            next(fact["value"] for fact in hat["facts"] if fact["id"] == "result"),
            "特里斯坦的羊毛帽",
        )
        self.assertFalse(
            any("赠送" in text or "获得" in text for text in hat["paragraphs"])
        )
        ring = facts["(O)EastScarp_Vintage_Ruby_Ring"]["effects"][0]
        self.assertEqual(ring["id"], "eastscarp.Quest:5787_VintageRubyRing")
        self.assertEqual(
            next(fact["value"] for fact in ring["facts"] if fact["id"] == "recipient"),
            "罗莎",
        )
        for native, target in [
            ("MadDog.HashtagBearFam_Teren_Book", "特伦"),
            ("MadDog.HashtagBearFam_KingoftheForest_Whiskey", "西格"),
        ]:
            effect = facts["(O)" + native]["effects"][0]
            self.assertEqual(effect["facts"][0]["value"], target)
            self.assertTrue(
                all(
                    "ObjectExtensionData" in ref or "Data/Characters" in ref
                    for ref in effect["sourceRefs"]
                )
            )
            self.assertFalse(any("出货" in text for text in effect["paragraphs"]))

    def test_fact_item_links_are_explicit_strict_and_render_once(self):
        script = r"""
const fs = require("fs");
const assert = require("assert/strict");
const F = require("./web/pc/features/items/facts.js");
const data = JSON.parse(fs.readFileSync(0, "utf8"));
const options = {
  itemIds: new Set(data.items.map((item) => item.id)),
  sourceIds: new Set(data.items.map((item) => item.contentPack)),
  requiredItems: data.items.map((item) => ({
    id: item.id,
    scene: false,
    contentPack: item.contentPack,
  })),
};

F.validate(data, options);
const projected = F.project(data, "(O)864", {
  lookup: (id) => ({ name: id }),
  number: String,
  reference: { id: "(O)864" },
});
const fact = projected.sections[0].facts.find(
  (fact) => fact.label === "换得物品",
);
assert.deepEqual(fact.value, {
  type: "inline",
  tokens: [
    { type: "link", label: "下一件交换物", reference: { id: "(O)865" } },
  ],
});

const invalid = structuredClone(data);
delete invalid.items[0].effects[0].facts[0].itemId;
assert.throws(() => F.validate(invalid, options), /explicit effect value/);
const bad = structuredClone(data);
bad.items[0].effects[0].facts[0].itemId = "(O)missing";
assert.throws(() => F.validate(bad, options), /known own-fact item/);
"""
        item = dict(
            id="(O)864",
            contentPack="V",
            baseSalePrice=None,
            effects=[
                dict(
                    id="native-exchange",
                    title="任务交换",
                    facts=[
                        dict(
                            id="output",
                            label="换得物品",
                            value="下一件交换物",
                            unit=None,
                            itemId="(O)865",
                        )
                    ],
                    paragraphs=[],
                    sourceRefs=["native:864"],
                    scope=dict(requires=["V"], excludes=[]),
                )
            ],
            crafting=[],
            shops=[],
            rewards=[],
            scene=None,
            sourceRefs=["native:864"],
        )
        target = dict(item, id="(O)865", effects=[], sourceRefs=["native:865"])
        result = subprocess.run(
            ["node", "-e", script],
            cwd=WORK,
            input=json.dumps({"items": [item, target]}),
            text=True,
            capture_output=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_current_native_special_item_use_and_duration(self):
        for profile, facts in self.facts.items():
            validate_stardrop_consumption(self.sources[profile])
            for native, rule in [
                ("842", "game.Object.journal-scrap"),
                ("915", "game.Object.pressure-nozzle"),
                ("879", "game.Object.monster-musk"),
            ]:
                self.assertTrue(
                    any(row["id"] == rule for row in facts["(O)" + native]["effects"])
                )
            nozzle = next(
                row
                for row in facts["(O)915"]["effects"]
                if row["id"] == "game.Object.pressure-nozzle"
            )
            radius = next(row for row in nozzle["facts"] if row["id"] == "radius")
            self.assertEqual((radius["value"], radius["unit"]), (1, "tiles"))
            musk = next(
                row
                for row in facts["(O)879"]["effects"]
                if row["id"] == "game.Object.monster-musk"
            )
            self.assertEqual(
                next(row["value"] for row in musk["facts"] if row["id"] == "duration"),
                600,
            )
            self.assertTrue(any("Data/Buffs#24" in ref for ref in musk["sourceRefs"]))
            for native in ("MysteryBox", "GoldenMysteryBox"):
                row = next(
                    row
                    for row in facts["(O)" + native]["effects"]
                    if row["id"] == "game.Utility.open-mystery-box:" + native
                )
                self.assertTrue(
                    any(
                        "克林特" in fact["value"]
                        for fact in row["facts"]
                        if isinstance(fact["value"], str)
                    )
                )
                self.assertTrue(
                    any(
                        "不能放入" in fact["value"]
                        for fact in row["facts"]
                        if isinstance(fact["value"], str)
                    )
                )

    def test_stardrop_evidence_guard_rejects_a_different_native_increment(self):
        evidence = deepcopy(self.sources["vanilla"]["assets"]["rules/consumption"])
        method = next(
            method
            for assembly in evidence["assemblies"]
            if assembly["id"] == "game"
            for method in assembly["methods"]
            if method["declaringType"] == "StardewValley.Farmer"
            and method["name"] == "doneEating"
        )
        method["instructions"] = [
            line.replace("ldc.i4.s 34", "ldc.i4.s 35")
            for line in method["instructions"]
        ]
        with self.assertRaisesRegex(ValueError, "maximum \\+34"):
            validate_stardrop_consumption({"assets": {"rules/consumption": evidence}})

    def test_twenty_one_trigger_use_items_have_short_native_effects(self):
        self.assertEqual(len(TRIGGER_USE_ITEMS), 21)
        native = self.facts["modded"]
        effects = {}
        for item_id in TRIGGER_USE_ITEMS:
            own = [
                row
                for row in native["(O)" + item_id]["effects"]
                if row["id"].startswith('["native-item-use",')
            ]
            self.assertEqual(len(own), 1, item_id)
            effect = effects[item_id] = own[0]
            self.assertLessEqual(len(effect["facts"]), 4)
            self.assertFalse(
                any(key in effect for key in ("rows", "links", "recipes", "rewards"))
            )
            self.assertTrue(
                any(
                    "ObjectExtensionData#" + item_id in ref
                    for ref in effect["sourceRefs"]
                )
            )
            self.assertTrue(
                any("Data/TriggerActions#" in ref for ref in effect["sourceRefs"])
            )
            self.assertTrue(all(fact["itemId"] is None for fact in effect["facts"]))
        for native, count in [
            ("TerenRecipes", 7),
            ("BearRecipes", 6),
            ("SondraRecipes", 5),
            ("GunnarRecipes", 6),
        ]:
            self.assertEqual(
                next(
                    row["value"]
                    for row in effects["MadDog.HashtagBearFam_" + native]["facts"]
                    if row["id"] == "recipe-count"
                ),
                count,
            )
        self.assertEqual(
            next(
                row["value"]
                for row in effects["Cornucopia_RecipeinaBottle"]["facts"]
                if row["id"] == "recipe-count"
            ),
            45,
        )
        self.assertTrue(
            any(
                "返还" in text
                for text in effects["Cornucopia_RecipeinaBottle"]["paragraphs"]
            )
        )
        self.assertTrue(
            any(
                "移除" in row["value"]
                for row in effects["Cornucopia_PaperHat"]["facts"]
                if row["id"] == "consumption"
            )
        )
        self.assertTrue(
            any(
                "共4～6件" in row["value"]
                for row in effects["MadDog.HashtagBearFam_Adventurer_Cache"]["facts"]
                if row["id"] == "contents"
            )
        )
        for suffix in ("SweetSensations", "AroundTheWorld"):
            self.assertTrue(
                any(
                    "首次" in row["value"]
                    for row in effects["Cornucopia_RecipeBook_" + suffix]["facts"]
                    if row["id"] == "consumption"
                )
            )
        self.assertFalse(
            any(
                row["id"].startswith('["native-item-use",')
                for item in self.facts["vanilla"].values()
                for row in item["effects"]
            )
        )

    def test_cache_random_grants_keep_complete_candidates_and_both_native_potion_conditions(
        self,
    ):
        sources = self.sources["modded"]
        objects = sources["assets"]["Data/Objects"]
        trigger = next(
            row
            for row in sources["assets"]["Data/TriggerActions"]
            if row["Id"] == "MadDog.Bearfam_AdventurerCacheOpened"
        )
        result = adventurer_cache_contents(sources, objects, trigger)
        self.assertEqual((result["minCount"], result["maxCount"]), (4, 6))
        groups = {row["ruleId"]: row for row in result["groups"]}
        self.assertEqual(set(groups), {"bombs", "potions", "food", "provisions"})
        self.assertEqual(
            groups["bombs"]["cases"][0]["itemIds"], ["(O)286", "(O)287", "(O)288"]
        )
        self.assertEqual(groups["bombs"]["quantities"], [1, 2, 3])
        self.assertEqual(
            [case["when"] for case in groups["potions"]["cases"]],
            [None, {"HasFlag": "GunnarCopsDandelionStyle"}],
        )
        self.assertEqual(
            [len(case["itemIds"]) for case in groups["potions"]["cases"]], [12, 18]
        )
        self.assertEqual(len(groups["food"]["cases"][0]["itemIds"]), 6)
        self.assertEqual(len(groups["provisions"]["cases"][0]["itemIds"]), 5)
        damaged = deepcopy(trigger)
        damaged["Actions"][0] = "AddItem (O)288 3"
        with self.assertRaisesRegex(ValueError, "complete native expressions"):
            adventurer_cache_contents(sources, objects, damaged)

    def test_own_shop_progress_uses_the_same_proved_order_and_sources(self):
        progress = progress_flag_labels(self.sources["modded"])["SophiaFairyGarden"]
        shops = [
            shop
            for item in self.facts["modded"].values()
            for shop in item["shops"]
            if progress["label"] in shop["condition"]
        ]
        self.assertTrue(shops)
        for shop in shops:
            self.assertTrue(set(progress["sourceRefs"]).issubset(shop["sourceRefs"]))
            self.assertNotIn("SophiaFairyGarden", shop["condition"])

    def test_festival_currency_tag_and_tea_have_bounded_native_own_facts(self):
        rules = {
            "CalicoEgg": "game.Shop.calico-egg-currency",
            "TroutDerbyTag": "game.FishingRod.trout-derby-tag",
            "StardropTea": "game.NPC.stardrop-tea-gift-limits",
        }
        for profile, facts in self.facts.items():
            effects = {}
            for native, rule in rules.items():
                matches = [
                    effect
                    for effect in facts["(O)" + native]["effects"]
                    if effect["id"] == rule
                ]
                self.assertEqual(len(matches), 1, (profile, native))
                effect = effects[native] = matches[0]
                self.assertLessEqual(len(effect["facts"]), 4)
                self.assertFalse(
                    any(key in effect for key in ("rows", "rewards", "recipes"))
                )
                self.assertEqual(
                    len({fact["id"] for fact in effect["facts"]}), len(effect["facts"])
                )
            currency = effects["CalicoEgg"]
            self.assertEqual(len(currency["sourceRefs"]), 1)
            self.assertTrue(
                currency["sourceRefs"][0].endswith("Data/Shops#DesertFestival_EggShop")
            )
            self.assertIn("沙漠节", currency["facts"][0]["value"])
            tag = effects["TroutDerbyTag"]
            fields = {fact["id"]: fact for fact in tag["facts"]}
            self.assertEqual(fields["fish"]["itemId"], "(O)138")
            self.assertEqual(fields["period"]["value"], "夏季20—21日")
            self.assertEqual(fields["consumption"]["value"], 1)
            self.assertTrue(any("鱼塘捕获不适用" in text for text in tag["paragraphs"]))
            self.assertTrue(any("#doneHoldingFish" in ref for ref in tag["sourceRefs"]))
            self.assertTrue(
                any(
                    "#answerDialogueAction:TroutDerbyBooth_Rewards" in ref
                    for ref in tag["sourceRefs"]
                )
            )
            self.assertFalse(
                any(fact["id"] in {"probability", "reward"} for fact in tag["facts"])
            )
            tea = effects["StardropTea"]
            fields = {fact["id"]: fact for fact in tea["facts"]}
            self.assertEqual(fields["consumption"]["value"], 1)
            self.assertIn("不计入", fields["gift-limit"]["value"])
            self.assertIn("每日／每周", fields["gift-limit"]["value"])
            self.assertFalse(any(fact["id"] == "friendship" for fact in tea["facts"]))
            self.assertTrue(
                any(
                    "#tryToReceiveActiveObject:StardropTea" in ref
                    for ref in tea["sourceRefs"]
                )
            )

    def test_festival_and_tea_guards_reject_changed_native_rules(self):
        source = self.sources["vanilla"]
        semantics = {
            identity: read_semantic_text(WORK, identity)
            for identity in (
                "game.fishing-rod",
                "game.game-location",
                "game.npc-item-exchange",
            )
        }
        validate_festival_and_tea_uses(semantics, source["assets"])
        changes = [
            ("game.fishing-rod", "!fromFishPond && ", ""),
            ("game.fishing-rod", "Game1.dayOfMonth <= 21", "Game1.dayOfMonth <= 22"),
            (
                "game.fishing-rod",
                'whichFish.QualifiedItemId == "(O)138"',
                'whichFish.QualifiedItemId == "(O)139"',
            ),
            (
                "game.game-location",
                'ReduceId("TroutDerbyTag", 1)',
                'ReduceId("TroutDerbyTag", 2)',
            ),
            (
                "game.npc-item-exchange",
                '|| who.ActiveObject.QualifiedItemId == "(O)StardropTea"',
                "|| false",
            ),
            (
                "game.npc-item-exchange",
                "who.reduceActiveItemByOne()",
                "keepActiveItem()",
            ),
        ]
        for identity, before, after in changes:
            with self.subTest(identity=identity, before=before):
                self.assertIn(before, semantics[identity])
                changed = dict(
                    semantics, **{identity: semantics[identity].replace(before, after)}
                )
                with self.assertRaises(ValueError):
                    validate_festival_and_tea_uses(changed, source["assets"])
        shops = deepcopy(source["assets"]["Data/Shops"])
        for row in shops["DesertFestival_EggShop"]["Items"]:
            if row.get("TradeItemId") in ("CalicoEgg", "(O)CalicoEgg"):
                row["TradeItemId"] = "TroutDerbyTag"
        with self.assertRaisesRegex(ValueError, "festival trade currency"):
            validate_festival_and_tea_uses(semantics, {"Data/Shops": shops})

    def test_golden_key_uses_only_two_current_native_rescue_branches(self):
        native = "FlashShifter.StardewValleyExpandedCP_Golden_Key"
        self.assertNotIn("(O)" + native, self.facts["vanilla"])
        key = self.facts["modded"]["(O)" + native]
        effect = next(
            row for row in key["effects"] if row["id"] == "sve.Event:55134259"
        )
        self.assertEqual(effect["scope"], {"requires": ["SVE"], "excludes": []})
        self.assertEqual(
            effect["sourceRefs"], golden_key_context(self.sources["modded"])
        )
        self.assertEqual(len(effect["sourceRefs"]), 2)
        self.assertTrue(
            all(
                "/Entries/55134259/" in ref
                and "n HasDwarvishTranslationGuide" in ref
                and "i " + native in ref
                for ref in effect["sourceRefs"]
            )
        )
        self.assertIn(
            "钥匙",
            next(
                fact["value"] for fact in effect["facts"] if fact["id"] == "consumption"
            ),
        )
        self.assertFalse(
            any(field in effect for field in ("rows", "rewards", "recipes"))
        )
        source = next(
            row
            for row in self.sources["modded"]["mods"]
            if row["modId"] == "FlashShifter.StardewValleyExpandedCP"
            and row["path"].endswith("/code/NPCs/asNPCs.json")
        )
        for remove in ("n HasDwarvishTranslationGuide", "removeItem " + native):
            changed = deepcopy(source)
            for change in changed["data"]["Changes"]:
                entries = change.get("Entries") or {}
                for identity, script in list(entries.items()):
                    if identity.startswith("55134259/"):
                        del entries[identity]
                        entries[identity.replace("/" + remove, "")] = script.replace(
                            remove, "keepKey"
                        )
            with (
                self.subTest(remove=remove),
                self.assertRaisesRegex(ValueError, "rescue prerequisites/consumption"),
            ):
                golden_key_context({"mods": [changed]})


if __name__ == "__main__":
    unittest.main()
