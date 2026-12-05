const Cells = require("../../web/pc/features/items/model.js");
const cellLinks = (value) =>
  value && typeof value === "object"
    ? value.tokens.filter(
        (token) => typeof token === "object" && token.type === "link",
      )
    : [];
const rowLinks = (section) =>
  section.rows.values.flatMap((row) => row.flatMap(cellLinks));
const susanItemEvents = require("../fixtures/cooking-item-events.cjs");
{
  const assert = require("node:assert/strict");
  const Facts = require("../../web/pc/features/items/facts.js");
  const id = "(O)TroutDerbyTag";
  const effect = {
    id: "game.FishingRod.trout-derby-tag",
    title: "原生获取规则",
    facts: [],
    paragraphs: ["标题和文字不决定获取类别。"],
    scope: { requires: ["V"], excludes: [] },
    sourceRefs: ["native:FishingRod.doneHoldingFish"],
  };
  const data = {
    items: [
      {
        id,
        contentPack: "V",
        baseSalePrice: 0,
        effects: [effect],
        crafting: [],
        shops: [],
        rewards: [],
        scene: null,
        sourceRefs: ["native:Objects/TroutDerbyTag"],
      },
    ],
  };
  Facts.validate(data, {
    itemIds: new Set([id]),
    sourceIds: new Set(["V"]),
    requiredItems: [{ id, scene: false, contentPack: "V" }],
  });
  assert.deepEqual(Facts.describe(data, id).methodIds, ["fishing"]);
  const projection = Facts.project(data, id, {
    lookup: () => null,
    number: String,
    reference: { id },
  });
  assert.equal(
    projection.sections.find((value) => value.id === "item-use:" + effect.id)
      .acquisitionStatus,
    "known",
  );
}
const Fixtures = require("../helpers/effective-domain-inputs.cjs");
// Public application behavior shared by desktop and touch presentation.
("use strict");
const assert = require("node:assert/strict");
const Application = require("../../web/pc/features/cooking/application.js");
const State = require("../../web/pc/features/cooking/state.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const effect = (id, speed, attack = 0) => ({
  id,
  effectInstanceId: JSON.stringify(["independent-fixture", id, speed]),
  label: id,
  kind: "ordinary",
  attributes: { Speed: speed, Attack: attack },
  regen: { healthPerSecond: 0, energyPerSecond: 0 },
  duration: { kind: "timed", milliseconds: 60000 },
  sourceRefs: ["independent-fixture"],
});
const item = (id, name, buffs, isDrink = false) => ({
  id,
  name,
  description: "原始描述",
  contentPack: "V",
  kindId: isDrink ? "drink" : "food",
  isDrink,
  searchText: name,
  variants: [
    {
      id: id + "|q0",
      qualityId: "0",
      qualitySource: null,
      label: "普通",
      contentPacks: ["V"],
      price: 10,
      salePrices: Object.fromEntries(
        ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
          mode,
          { 0: 10, 1: 10 },
        ]),
      ),
      priceInput: null,
      energy: 5,
      health: 2,
      buffs,
      actions: [],
      sourceRefs: ["independent-fixture"],
    },
  ],
  recipeIds: [],
  acquisitionIds: [],
  sourceRefs: ["independent-fixture"],
});
const a = item("(O)a", "同名", [effect("food", 2, 1)]);
const b = item("(O)b", "同名", [effect("food", 1, 5)]);
const c = item("(O)c", "饮品", [effect("drink", 3)], true);
const empty = item("(O)empty", "无效果料理", []);
const gold = {
  ...JSON.parse(JSON.stringify(a.variants[0])),
  id: "(O)a|q2",
  qualityId: "2",
  qualitySource: {
    ruleId: "game.CraftingPage.qi-seasoning",
    ingredientItemId: "(O)917",
    ingredientCount: 1,
    countUnit: "craft",
  },
  buffs: [effect("food", 3, 2)],
};
a.variants.push(gold);
a.recipeIds = ["native-recipe-a"];
const data = {
  ingredientConditions: [
    { id: "native-egg", type: "Item", values: ["(O)egg"] },
  ],
  itemFacts: { items: [] },
  internalItems: [],
  detailItems: [],
  detailEventRules: { events: [], items: [] },
  itemEventRules: {},
  profile: "modded",
  source: { version: "independent-fixture" },
  sources: [{ id: "V", label: "原版" }],
  kinds: [
    { id: "food", label: "食物" },
    { id: "drink", label: "饮品" },
  ],
  attributes: [
    { id: "Speed", label: "速度", unit: "point" },
    { id: "Attack", label: "攻击", unit: "point" },
  ],
  labels: {
    healthRegen: "每秒生命",
    energyRegen: "每秒体力",
    qualities: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" },
  },
  items: [a, b, c, empty],
  ingredientItems: [
    { id: "(O)917", name: "配置调味料中文", contentPack: "V" },
    { id: "(O)egg", name: "配置蛋中文", contentPack: "V" },
    { id: "(O)unused", name: "非料理原料", contentPack: "V" },
  ],
  recipes: [
    {
      id: "native-recipe-a",
      outputItemId: a.id,
      variantIds: a.variants.map((facts) => facts.id),
      outputCount: 4,
      isValid: true,
      missingIngredients: [],
      ingredients: [
        {
          predicateId: "native-egg",
          label: "配置蛋中文",
          count: 2,
          requiredItemId: "(O)egg",
          candidateItemIds: ["(O)egg"],
        },
      ],
      unlockIds: [],
      sourceRefs: ["independent-fixture"],
    },
  ],
  unlocks: [],
  acquisition: [],
  issues: [],
};
data.ingredientItems = data.ingredientItems.map((item) => ({
  ...item,
  nativeType: null,
  nativeCategory: null,
  sceneObject: null,
  description: "配置原料说明 " + item.id,
  sourceRefs: ["independent-config:" + item.id],
}));
data.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
  data,
).itemFacts;
data.acquisition.push({
  id: "native-machine",
  itemId: a.id,
  variantIds: [gold.id],
  kind: "machine",
  machineId: "(BC)24",
  machineLabel: "配置机器原文",
  label: "配置机器原文",
  count: 1,
  maxCount: 1,
  ingredients: [
    {
      label: "配置蛋中文",
      count: 2,
      requiredItemId: "(O)egg",
      candidateItemIds: ["(O)egg"],
    },
  ],
  condition: {
    inputRequirement: { itemId: null, tags: [] },
    output: { CopyQuality: true },
    machineCases: [
      {
        status: "exact",
        inputItemId: "(O)egg",
        inputQualityId: 2,
        inputPreserve: null,
        outputQualityId: 2,
        outputPreserve: null,
      },
    ],
  },
  sourceRefs: ["independent-fixture"],
});
a.acquisitionIds.push("native-machine");
data.ingredientSourcePacks = ["V", "CR"];
data.ingredientSources = {
  "(O)egg": [
    {
      id: "source:egg",
      kind: "animal",
      animalId: "native-hen",
      productItemId: "(O)egg",
      shopId: null,
      contentPacks: ["V"],
      label: "配置养殖来源",
      details: [{ id: "obtain", label: "获取", value: "配置来源事实" }],
      sourceRefs: ["independent-config:egg"],
    },
  ],
  "(O)917": [],
};
data.ingredientSources["(O)egg"].push({
  id: "source:egg-cr",
  kind: "shop",
  tradeItemId: null,
  tradeItemCount: null,
  supplyKind: "fixed",
  shopId: "native-configured-shop",
  offerId: "native-offer",
  itemVariant: { quality: 0, preserve: null },
  contentPacks: ["V", "CR"],
  label: "另一配置来源",
  details: [],
  sourceRefs: ["independent-config:CR"],
});
const original = JSON.stringify(data);
const conditions = Conditions.defaults();
const app = Application.create({ input: Fixtures.cooking(data) });
let preferences = State.defaults(data);
let view = app.project(preferences, conditions);
assert.equal(view.rows.length, 5);
assert.equal(new Set(view.rows.map((row) => row.id)).size, 5);
assert.strictEqual(app.project(preferences, conditions), view);
assert.deepEqual(
  view.catalogue.ingredientItems.map((item) => item.id),
  ["(O)egg", "(O)917"],
);
assert.equal(Object.hasOwn(view.catalogue, "items"), false);
assert.deepEqual(view.catalogue.ingredientItems[0], {
  id: "(O)egg",
  label: "配置蛋中文",
  description: "配置原料说明 (O)egg",
  sourceLabel: "原版",
  disambiguationId: null,
});
assert(view.catalogue.exclusionItems.length);
assert(
  view.catalogue.exclusionItems.every(
    (row) =>
      typeof row.label === "string" &&
      typeof row.description === "string" &&
      row.sourceLabel === "原版",
  ),
);
assert(!view.catalogue.exclusionItems.some((row) => row.id === empty.id));
assert.equal(
  view.pairing,
  undefined,
  "Retired manual consumption projection is absent",
);
assert.deepEqual(Object.keys(view), [
  "data",
  "rows",
  "ingredientRows",
  "catalogue",
]);
assert.deepEqual(
  view.ingredientRows,
  [],
  "Ingredient reverse lookup requires an explicit ingredient",
);
assert.equal(app.editStep, undefined);
assert.equal(app.supplies, undefined);
const hiddenMatchState = State.patch(data, preferences, {
  filters: { search: "普通" },
  visibleColumns: { catalogue: ["name"] },
});
const hiddenMatchRows = app.project(hiddenMatchState, conditions).rows;
assert(hiddenMatchRows.length);
assert(
  hiddenMatchRows.every((row) => row.searchMatchText.includes("普通")),
  "A hidden quality-label hit gets an explicit original-text context",
);
assert.deepEqual(
  hiddenMatchRows.map((row) => row.variant.id),
  require("../../web/pc/features/cooking/model.js")
    .project(data, hiddenMatchState, Conditions.derive(conditions))
    .rows.map((row) => row.variant.id),
);
assert.deepEqual(app.ingredientSources("(O)egg", preferences, conditions), {
  itemId: "(O)egg",
  name: "配置蛋中文",
  description: "配置原料说明 (O)egg",
  sources: data.ingredientSources["(O)egg"],
});
assert.deepEqual(
  app.ingredientSources("(O)917", preferences, conditions).sources,
  [],
);
assert.equal(app.ingredientSources("(O)unused", preferences, conditions), null);
const noSourceFilter = State.patch(data, preferences, {
  filters: { sources: [], search: "不存在" },
});
assert.equal(
  app.ingredientSources("(O)egg", noSourceFilter, conditions).sources.length,
  2,
);
const partialSourceApp = Application.create({
  input: Fixtures.cooking(data, []),
});
assert.deepEqual(
  partialSourceApp
    .ingredientSources("(O)egg", preferences, conditions)
    .sources.map((source) => source.id),
  ["source:egg"],
);
partialSourceApp.dispose();
preferences = State.patch(data, preferences, {
  pairing: { attributeIds: ["Speed"] },
});
let result = app.combinations(preferences, conditions);
assert.deepEqual(Object.keys(result), ["rows"]);
assert.equal(result.rows[0].weightedScore, 6);
assert.equal(result.rows.filter((row) => row.weightedScore === 6).length, 1);
assert.deepEqual(
  result.rows[0].sourceSteps.map((step) => step.variantId).sort(),
  ["(O)a|q2", "(O)c|q0"],
);
assert(
  result.rows.every(
    (row) => !row.sourceSteps.some((step) => step.itemId === empty.id),
  ),
);
assert(
  result.rows.some(
    (row) => row.weightedScore === 5 && row.attributes.Speed === 5,
  ),
);
assert.equal(result.rows.length, 7);
assert.equal(Object.hasOwn(result, "hasMore"), false);
assert(
  result.rows.some((row) => row.attributes.Speed === 1),
  "Application retains the lowest complete match as well as the maximum",
);
const excluded = State.patch(data, preferences, {
  pairing: { excludedVariantIds: ["(O)a|q2"] },
});
assert.equal(app.combinations(excluded, conditions).rows[0].weightedScore, 5);
const absentItem = State.patch(data, preferences, {
  pairing: { excludedItemIds: ["(O)a"] },
});
assert.equal(app.combinations(absentItem, conditions).rows[0].weightedScore, 4);
const filtered = State.patch(data, preferences, {
  filters: { search: "文字不存在", buffMode: "none", attributeIds: [] },
});
assert.equal(app.project(filtered, conditions).rows.length, 0);
assert.deepEqual(
  app.combinations(filtered, conditions),
  result,
  "Pair goals are independent from the catalogue-only text, attribute and Buff selectors",
);
const goals = State.patch(data, preferences, {
  pairing: {
    attributeIds: ["Speed", "Attack"],
    attributeWeights: { Speed: 10, Attack: 1 },
  },
});
const speedFirst = app.combinations(goals, conditions);
const attackGoals = State.patch(data, goals, {
  pairing: { attributeWeights: { Speed: 1, Attack: 10 } },
});
const attackFirst = app.combinations(attackGoals, conditions);
assert.notEqual(speedFirst.rows[0].id, attackFirst.rows[0].id);
assert.deepEqual(
  speedFirst.rows.map((row) => row.id).sort(),
  attackFirst.rows.map((row) => row.id).sort(),
);
assert(
  speedFirst.rows.every(
    (row) =>
      row.attributes.Speed > 0 &&
      row.attributes.Attack > 0 &&
      row.weightedScore === row.attributes.Speed * 10 + row.attributes.Attack,
  ),
);
assert(
  attackFirst.rows.every(
    (row) =>
      row.weightedScore === row.attributes.Speed + row.attributes.Attack * 10,
  ),
);
assert.deepEqual(
  app.sort(
    "pairingCandidates",
    [...attackFirst.rows].reverse(),
    attackGoals,
    conditions,
  ),
  attackFirst.rows,
);
const normalizedBad = State.patch(data, goals, {
  pairing: { attributeWeights: { Speed: -1, Attack: 2, Unknown: 9 } },
});
assert.deepEqual(normalizedBad.pairing.attributeWeights, {
  Speed: 1,
  Attack: 2,
});
assert.doesNotThrow(() => app.combinations(normalizedBad, conditions));
assert.equal(
  app.item(a.id, "(O)a|q2", preferences, conditions).name,
  "同名（金星）",
);
assert.equal(app.item("(O)missing", null, preferences, conditions), null);
const recipe = app.recipe(
  "native-recipe-a",
  "(O)a|q2",
  preferences,
  conditions,
);
assert.equal(recipe.outputCount, 4);
assert.deepEqual(
  recipe.ingredientFacts.map((slot) => [slot.candidateItemIds[0], slot.count]),
  [
    ["(O)egg", 2],
    ["(O)917", 1],
  ],
);
assert.equal(
  app.recipe("native-recipe-a", "not-produced", preferences, conditions),
  null,
);
assert.equal(app.recipe("missing", null, preferences, conditions), null);
assert.equal(
  app.recipe("native-recipe-a", null, preferences, conditions).variant
    .qualityId,
  "0",
);
const acquired = app.acquisition(
  "native-machine",
  "(O)a|q2",
  preferences,
  conditions,
);
assert.deepEqual(acquired.ingredientFacts[0].qualityIds, ["2"]);
assert.equal(acquired.ingredientFacts.length, 1);
const ingredientPreferences = State.patch(data, preferences, {
  recipe: { ingredientId: "(O)egg" },
});
const ingredientView = app.project(ingredientPreferences, conditions);
assert.equal(ingredientView.ingredientRows.length, 3);
assert(
  ingredientView.ingredientRows.every(
    (row) =>
      row.direct &&
      row.ingredientFacts.some((slot) =>
        slot.candidateItemIds.includes("(O)egg"),
      ),
  ),
);
assert.equal(
  ingredientView.ingredientRows.filter((row) => row.recipe).length,
  2,
);
assert.equal(
  ingredientView.ingredientRows.filter((row) => row.acquisitionFact).length,
  1,
);
assert.equal(app.project(preferences, conditions).ingredientRows.length, 0);
assert.equal(
  app.acquisition("native-machine", "(O)a|q0", preferences, conditions),
  null,
);
assert.equal(app.acquisition("missing", null, preferences, conditions), null);
const before = app.project(preferences, conditions);
const columnOnly = State.patch(data, preferences, {
  columns: { catalogue: [...preferences.columns.catalogue].reverse() },
  visibleColumns: { catalogue: ["name"] },
});
assert.strictEqual(app.project(columnOnly, conditions), before);
const zero = State.patch(data, preferences, { filters: { sources: [] } });
assert.equal(app.project(zero, conditions).rows.length, 0);
assert.deepEqual(app.combinations(zero, conditions), { rows: [] });
const noGainData = JSON.parse(JSON.stringify(data));
noGainData.items = [
  item(
    "(O)wine",
    "仅有负速度",
    [{ ...effect("17", -1), kind: "special" }],
    true,
  ),
];
noGainData.recipes = [];
noGainData.acquisition = [];
noGainData.ingredientSources = {};
const noGainApp = Application.create({ input: Fixtures.cooking(noGainData) });
const noGainPreferences = State.patch(noGainData, State.defaults(noGainData), {
  pairing: { attributeIds: ["Speed"] },
});
assert.deepEqual(noGainApp.combinations(noGainPreferences, conditions), {
  rows: [],
});
assert.equal(
  noGainApp.project(noGainPreferences, conditions).rows[0].attributes.Speed,
  -1,
  "The zero optimization baseline does not delete negative catalogue facts",
);
noGainApp.dispose();
// Instrument only explicit application dependencies; every calculation still
// executes the complete real model. No diagnostic API enters the product.
{
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const Model = require("../../web/pc/features/cooking/model.js");
  const tracked = [
    "catalogue",
    "catalogueRows",
    "filterRows",
    "productionRows",
    "ingredientUses",
    "sortRows",
    "findCombinations",
  ];
  const calls = Object.fromEntries(tracked.map((id) => [id, 0]));
  const counted = { ...Model };
  for (const id of tracked) {
    counted[id] = (...args) => {
      calls[id]++;
      return Model[id](...args);
    };
  }
  const module = { exports: {} };
  const source = fs.readFileSync(
    path.resolve(__dirname, "../../web/pc/features/cooking/application.js"),
    "utf8",
  );
  vm.runInNewContext(
    source,
    {
      module,
      require: (id) =>
        id === "./model.js"
          ? counted
          : id === "./state.js"
            ? State
            : id === "../../contracts/effective-input.js"
              ? Fixtures.Input
              : id === "../../shared/semantic-columns.js"
                ? require("../../web/pc/ui/semantic-columns.js")
                : Conditions,
    },
    { filename: "cooking/application.js" },
  );
  const facts = JSON.parse(JSON.stringify(data));
  facts.items[0].variants.forEach((variant) => {
    variant.salePrices.artisan["0"] = 25;
    variant.salePrices.artisan["1"] = 31;
    variant.salePrices.rancher["0"] = 17;
  });
  const cached = module.exports.create({ input: Fixtures.cooking(facts, []) });
  const base = State.patch(facts, State.defaults(facts), {
    recipe: { ingredientId: "(O)egg" },
    pairing: { attributeIds: ["Speed"] },
  });
  const global = Conditions.defaults();
  const first = cached.project(base, global);
  const initial = { ...calls };
  assert.deepEqual(initial, {
    catalogue: 1,
    catalogueRows: 1,
    filterRows: 1,
    productionRows: 1,
    ingredientUses: 1,
    sortRows: 2,
    findCombinations: 0,
  });
  const equal = (current) => JSON.parse(JSON.stringify(current));
  assert.equal(
    cached.project(equal(base), equal(global)),
    first,
    "Equal values reuse the same result, independently of input object identity",
  );
  const layout = State.patch(facts, base, {
    columns: { catalogue: ["name"] },
    visibleColumns: { catalogue: ["name"] },
  });
  const weight = State.patch(facts, layout, {
    pairing: { attributeWeights: { Speed: 8 } },
  });
  assert.equal(cached.project(layout, global), first);
  assert.equal(
    cached.project(weight, global),
    first,
    "Pairing weights do not rebuild catalogue or ingredient facts",
  );
  const unrelated = Conditions.selectAssumption(
    Conditions.selectEvent(global, "goldenCracker", true),
    "coalPrice",
    1,
  );
  assert.equal(
    cached.project(weight, unrelated),
    first,
    "Unrelated global prices/events do not invalidate cooking projection",
  );
  assert.deepEqual(calls, initial);
  const catalogueSort = State.patch(facts, base, {
    sorts: { catalogue: ["name", -1] },
  });
  const sorted = cached.project(catalogueSort, global);
  assert.notEqual(sorted.rows, first.rows);
  assert.equal(sorted.ingredientRows, first.ingredientRows);
  assert.equal(sorted.catalogue, first.catalogue);
  assert.equal(sorted.data, first.data);
  assert.equal(calls.sortRows, initial.sortRows + 1);
  assert.equal(calls.catalogueRows, 1);
  assert.equal(calls.ingredientUses, 1);
  const reverseSort = State.patch(facts, catalogueSort, {
    sorts: { ingredients: ["outputCount", -1] },
  });
  const reversed = cached.project(reverseSort, global);
  assert.equal(reversed.rows, sorted.rows);
  assert.notEqual(reversed.ingredientRows, sorted.ingredientRows);
  assert.equal(calls.sortRows, initial.sortRows + 2);
  assert.equal(calls.productionRows, 1);
  assert.equal(calls.ingredientUses, 1);
  const artisan = Conditions.selectProfession(
    Conditions.selectProfession(global, "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  const priced = cached.project(reverseSort, artisan);
  assert.equal(calls.catalogueRows, 2);
  assert.equal(priced.rows.find((row) => row.item.id === "(O)a").price, 25);
  assert.equal(
    priced.ingredientRows,
    reversed.ingredientRows,
    "Sale price changes do not rebuild the same production relationships",
  );
  assert.equal(calls.ingredientUses, 1);
  const tapper = Conditions.selectProfession(
    Conditions.selectProfession(artisan, "foraging", 5, "12"),
    "foraging",
    10,
    "15",
  );
  const tapped = cached.project(reverseSort, tapper);
  assert.equal(tapped.rows.find((row) => row.item.id === "(O)a").price, 31);
  assert.equal(calls.catalogueRows, 3);
  assert.equal(calls.productionRows, 1);
  const searched = State.patch(facts, reverseSort, {
    filters: { search: "同名" },
  });
  const query = cached.project(searched, tapper);
  assert(query.rows.every((row) => row.name.includes("同名")));
  assert.equal(
    calls.catalogueRows,
    3,
    "Text filtering reuses complete calculated variants",
  );
  assert.equal(calls.ingredientUses, 1);
  assert.equal(
    calls.filterRows,
    4,
    "Only changed filters or actual pricing replace the filtered row projection",
  );
  const otherIngredient = State.patch(facts, searched, {
    recipe: { ingredientId: "(O)917" },
  });
  const reverse = cached.project(otherIngredient, tapper);
  assert(
    reverse.ingredientRows.every((row) =>
      row.ingredientFacts.some((slot) => slot.qualityInput),
    ),
  );
  assert.equal(calls.productionRows, 1);
  assert.equal(calls.ingredientUses, 2);
  const beforeCombinations = { ...calls };
  const combination = cached.combinations(base, global);
  assert.equal(calls.findCombinations, beforeCombinations.findCombinations + 1);
  assert.equal(
    cached.combinations(layout, unrelated),
    combination,
    "Layout and irrelevant global changes reuse the complete combination result",
  );
  assert.equal(calls.findCombinations, beforeCombinations.findCombinations + 1);
  const combinationSort = State.patch(facts, base, {
    sorts: { pairingCandidates: ["weightedScore", 1] },
  });
  const asc = cached.combinations(combinationSort, global);
  assert.notEqual(asc.rows, combination.rows);
  assert.equal(
    calls.findCombinations,
    beforeCombinations.findCombinations + 1,
    "A pairing sort never reruns enumeration",
  );
  assert.equal(
    cached.sort("pairingCandidates", asc.rows, combinationSort, unrelated),
    asc.rows,
  );
  assert.equal(
    cached.sort("pairingCandidates", combination.rows, base, global),
    combination.rows,
    "Already ordered results keep their array version across presentation redraws",
  );
  const removed = State.patch(facts, base, {
    pairing: { excludedItemIds: ["(O)a"] },
  });
  assert(
    cached
      .combinations(removed, global)
      .rows.every((row) =>
        row.sourceSteps.every((step) => step.itemId !== "(O)a"),
      ),
  );
  assert.equal(
    calls.findCombinations,
    beforeCombinations.findCombinations + 2,
    "A changed native exclusion does invalidate enumeration",
  );
  const durationProjection = cached.project(base, global);
  const durationCalls = calls.findCombinations;
  const longWindow = State.patch(facts, base, {
    pairing: { minimumDurationHours: 2 },
  });
  const longResult = cached.combinations(longWindow, global);
  assert.deepEqual(equal(longResult), { rows: [] });
  assert.equal(
    calls.findCombinations,
    durationCalls + 1,
    "Changing duration invalidates the pairing calculation",
  );
  assert.strictEqual(
    cached.project(longWindow, global),
    durationProjection,
    "Duration-only filtering does not rebuild catalogue or ingredient facts",
  );
  assert.strictEqual(
    cached.combinations(equal(longWindow), unrelated),
    longResult,
    "Equal hours reuse their complete pairing result",
  );
  assert.equal(calls.findCombinations, durationCalls + 1);
  const shortWindow = State.patch(facts, longWindow, {
    pairing: { minimumDurationHours: 0.5 },
  });
  const shortResult = cached.combinations(shortWindow, global);
  assert(shortResult.rows.length);
  assert.equal(calls.findCombinations, durationCalls + 2);
  assert.deepEqual(
    equal(shortResult),
    Model.findCombinations(Fixtures.cooking(facts, []).facts.visibleData, {
      ...shortWindow.pairing,
      filters: {
        sources: shortWindow.filters.sources,
        kinds: shortWindow.filters.kinds,
      },
      sort: shortWindow.sorts.pairingCandidates,
    }),
  );
  assert.deepEqual(
    cached.combinations(
      State.patch(facts, shortWindow, { pairing: { minimumDurationHours: 0 } }),
      global,
    ),
    combination,
    "Clearing duration restores complete matches",
  );
  for (const request of [base, searched, otherIngredient, reverseSort]) {
    const actual = cached.project(request, tapper);
    const expected = Model.project(
      Fixtures.cooking(facts, []).facts.visibleData,
      request,
      Conditions.derive(tapper),
    );
    assert.deepEqual(
      equal(actual),
      equal(expected),
      "Layered application equals the independent public pure projection",
    );
  }
  const beforeRancher = calls.catalogueRows;
  const rancher = Conditions.selectProfession(global, "farming", 5, "0");
  const rancherView = cached.project(base, rancher);
  assert.equal(
    rancherView.rows.find((row) => row.item.id === "(O)a").price,
    17,
  );
  assert.equal(
    calls.catalogueRows,
    beforeRancher + 1,
    "The rancher price branch has its own actual model dependency",
  );
  cached.dispose();
  assert.throws(() => cached.project(base, global), /disposed/);
  assert.throws(
    () => cached.sort("catalogue", first.rows, base, global),
    /disposed/,
  );
  assert.equal(
    JSON.stringify(data),
    original,
    "Caching and counted dependencies do not mutate canonical inputs",
  );
}
// Reset membership is explicit: shared query fields keep their real owner,
// while hidden purposes, other control groups and table settings are preserved.
{
  const initial = State.defaults(data);
  const selected = State.patch(data, initial, {
    filters: {
      sources: [],
      kinds: ["food"],
      buffMode: "none",
      attributeIds: [],
      search: "保留查询",
    },
    recipe: { ingredientId: "(O)egg" },
    pairing: {
      attributeIds: ["Speed"],
      attributeWeights: { Speed: 9 },
      minimumDurationHours: 4.5,
      excludedItemIds: ["(O)b"],
      excludedVariantIds: ["(O)a|q2"],
    },
    sorts: { pairingCandidates: ["name", -1] },
    visibleColumns: { catalogue: ["name"] },
  });
  const saved = JSON.stringify(selected);
  const filters = State.resetGroup(data, selected, "pairing", "filters");
  assert.deepEqual(filters.filters, {
    ...selected.filters,
    sources: initial.filters.sources,
    kinds: initial.filters.kinds,
  });
  assert.deepEqual(filters.pairing, {
    ...selected.pairing,
    minimumDurationHours: 0,
    excludedItemIds: [],
    excludedVariantIds: [],
  });
  assert.deepEqual(filters.recipe, selected.recipe);
  const planning = State.resetGroup(data, selected, "pairing", "planning");
  assert.deepEqual(planning.pairing, {
    ...selected.pairing,
    attributeIds: [],
    attributeWeights: {},
  });
  assert.deepEqual(planning.filters, selected.filters);
  assert.deepEqual(planning.recipe, selected.recipe);
  const catalogue = State.resetGroup(data, selected, "catalogue", "filters");
  assert.deepEqual(catalogue.filters, initial.filters);
  assert.deepEqual(catalogue.recipe, selected.recipe);
  assert.deepEqual(catalogue.pairing, selected.pairing);
  const ingredients = State.resetGroup(
    data,
    selected,
    "ingredients",
    "filters",
  );
  assert.deepEqual(ingredients.filters, initial.filters);
  assert.deepEqual(ingredients.recipe, initial.recipe);
  assert.deepEqual(ingredients.pairing, selected.pairing);
  for (const result of [filters, planning, catalogue, ingredients]) {
    assert.deepEqual(result.sorts, selected.sorts);
    assert.deepEqual(result.columns, selected.columns);
    assert.deepEqual(result.visibleColumns, selected.visibleColumns);
    assert.equal(result.schemaVersion, 8);
  }
  for (const [view, group] of [
    ["catalogue", "planning"],
    ["ingredients", "planning"],
    ["info", "filters"],
    ["pairing", "unknown"],
  ]) {
    assert.throws(
      () => State.resetGroup(data, selected, view, group),
      /Unknown/,
    );
  }
  assert.equal(JSON.stringify(selected), saved, "Every scoped reset is pure");
}
// Entity facts survive empty table filters, hidden columns, sorting and comparison.
{
  const Detail = require("../../web/pc/features/items/model.js");
  const reference = { id: a.id, variantId: gold.id };
  const baseline = app.itemFacet(reference, conditions);
  Detail.facet(baseline, a.id);
  assert.equal(baseline.status, "ready");
  const consumption = baseline.sections.find(
    (section) => section.id === "cooking-consumption",
  );
  assert.deepEqual(consumption.rows.columns, [
    "品质",
    "恢复体力",
    "恢复生命",
    "售价（g）",
    "速度",
    "攻击",
  ]);
  assert.deepEqual(consumption.rows.values, [
    ["普通", 5, 2, 10, 2, 1],
    ["金星", 5, 2, 10, 3, 2],
  ]);
  assert.equal(
    consumption.paragraphs.length,
    1,
    "Shared effect duration is shown once across qualities",
  );
  assert(baseline.variants.every((value) => value.flavorLabel === "原味"));
  assert(!JSON.stringify(consumption).includes("（number）"));
  assert(consumption.paragraphs.some((text) => text.endsWith("1:00")));
  assert(!consumption.paragraphs.some((text) => text.includes("毫秒")));
  assert.equal(baseline.selectedVariantId, gold.id);
  assert.deepEqual(
    baseline.variants.map((value) => value.id),
    a.variants.map((value) => value.id),
  );
  assert(
    baseline.sections.some(
      (section) => section.id === "cooking-recipe:native-recipe-a",
    ),
  );
  assert(
    rowLinks(
      baseline.sections.find(
        (section) => section.id === "cooking-recipe:native-recipe-a",
      ),
    ).some((link) => link.reference.id === "(O)917"),
    "Gold seasoning keeps its native item identity",
  );
  const recipe = baseline.sections.find(
    (section) => section.id === "cooking-recipe:native-recipe-a",
  );
  assert.equal(
    baseline.sections.filter(
      (section) => section.id === "cooking-recipe:native-recipe-a",
    ).length,
    1,
  );
  assert.deepEqual(
    recipe.rows.values.map((row) => [row[0], Cells.cellText(row[1]), row[2]]),
    [
      ["普通／金星", "配置蛋中文", 2],
      ["金星", "配置调味料中文", 1],
    ],
    "A single native recipe retains shared base materials and gold-only " +
      "seasoning without multiplying the per-craft requirement",
  );
  const copiedInput = baseline.sections.find(
    (section) => section.id === "cooking-acquisition:native-machine",
  );
  assert.deepEqual(copiedInput.rows.columns, [
    "成品品质",
    "原料",
    "数量",
    "原料品质与说明",
  ]);
  assert(
    copiedInput.rows.values.some(
      (row) => row[3].includes("复制主投入品质") && row[3].includes("金星"),
    ),
  );
  app.project(
    State.patch(data, preferences, {
      filters: { sources: [], search: "no match" },
      visibleColumns: { catalogue: ["name"] },
      columns: { catalogue: ["name"] },
      sorts: { catalogue: ["name", -1] },
    }),
    conditions,
  );
  app.changeComparison({ action: "add", variantId: b.variants[0].id });
  app.changeComparison({ action: "add", variantId: c.variants[0].id });
  app.changeComparison({ action: "start" });
  assert.deepEqual(app.itemFacet(reference, conditions), baseline);
  app.endComparison();
  const conflicting = app.itemFacet(
    { id: a.id, variantId: gold.id, quality: 0 },
    conditions,
  );
  assert.equal(conflicting.selectedVariantId, null);
  assert(
    !conflicting.sections.some(
      (section) => section.id === "cooking-consumption",
    ),
  );
  const unmatched = app.itemFacet({ id: a.id, quality: 4 }, conditions);
  Detail.facet(unmatched, a.id);
  assert.equal(unmatched.status, "ready");
  assert.equal(unmatched.selectedVariantId, null);
  assert.equal(unmatched.variants.length, 2);
  assert(
    unmatched.sections.some(
      (section) => section.id === "cooking-unavailable-variant",
    ),
  );
  assert(
    !unmatched.sections.some((section) => section.id === "cooking-consumption"),
  );
  const ingredient = app.itemFacet({ id: "(O)egg" }, conditions);
  Detail.facet(ingredient, "(O)egg");
  assert(!ingredient.sections.some((section) => section.id === "cooking-uses"));
  assert.equal(ingredient.acquisitions.length, 2);
  assert.deepEqual(
    ingredient.acquisitions.flatMap((row) => row.identities || []),
    [
      {
        kind: "shop",
        shopId: "native-configured-shop",
        offerId: "native-offer",
      },
    ],
  );
  assert.equal(
    ingredient.acquisitions[0].id,
    JSON.stringify(["animal-source", "native-hen", "(O)egg"]),
  );
  assert(
    app
      .itemFacet({ id: "(O)egg", quality: 2, preserve: null }, conditions)
      .acquisitions.some((row) => row.kind === "shop"),
    "Same-flavor legal qualities retain the actual ordinary shop offer",
  );
  for (const ref of [
    { id: "(O)egg", quality: 0, preserve: "(O)other" },
    {
      id: "(O)egg",
      variantId: "unregistered-native-variant",
      quality: 0,
      preserve: null,
    },
  ]) {
    assert(
      !app
        .itemFacet(ref, conditions)
        .acquisitions.some((row) => row.kind === "shop"),
    );
  }
  assert(
    app
      .itemFacet(
        {
          id: "(O)egg",
          variantId: JSON.stringify(["item-variant", "(O)egg", 0, null]),
          quality: 0,
          preserve: null,
        },
        conditions,
      )
      .acquisitions.some((row) => row.kind === "shop"),
  );
  assert(
    app
      .ingredientSources("(O)egg", preferences, conditions)
      .sources.some((source) => source.id === "source:egg-cr"),
  );
  assert.equal(
    app.itemFacet({ id: "(O)unknown" }, conditions).status,
    "unavailable",
  );
  assert.equal(
    app.itemFacet(
      { id: a.id, variantId: "unregistered-current-variant" },
      conditions,
    ).selectedVariantId,
    null,
  );
  const partial = Application.create({ input: Fixtures.cooking(data, []) });
  assert.equal(
    partial.itemFacet({ id: "(O)egg" }, conditions).acquisitions.length,
    1,
  );
  partial.dispose();
}
assert.equal(JSON.stringify(data), original);
app.dispose();
app.dispose();
assert.throws(() => app.project(preferences, conditions), /disposed/);
assert.throws(() => app.combinations(preferences, conditions), /disposed/);
console.log(
  "PASS: cooking application shared weighted goal query, complete " +
    "membership and availability, exact variant/recipe facts, pure cache " +
    "and lifecycle.",
);

// Common properties are shown once; true duration differences retain quality scope.
{
  const sample = structuredClone(data);
  const food = sample.items.find((value) => value.id === a.id);
  food.variants[1].buffs[0].attributes = structuredClone(
    food.variants[0].buffs[0].attributes,
  );
  food.variants[1].buffs[0].duration.milliseconds = 120000;
  const before = JSON.stringify(sample);
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet(
    { id: a.id, quality: 2, preserve: null },
    conditions,
  );
  const consumption = facet.sections.find(
    (section) => section.id === "cooking-consumption",
  );
  assert.deepEqual(consumption.rows.columns, [
    "品质",
    "恢复体力",
    "恢复生命",
    "售价（g）",
  ]);
  assert.equal(
    consumption.facts.filter((fact) => fact.label === "速度").length,
    1,
  );
  assert.equal(
    consumption.facts.find((fact) => fact.label === "速度").value,
    2,
  );
  assert(
    consumption.paragraphs.some(
      (text) => text.startsWith("普通：") && text.endsWith("1:00"),
    ),
  );
  assert(
    consumption.paragraphs.some(
      (text) => text.startsWith("金星：") && text.endsWith("2:00"),
    ),
  );
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
}
// Unified source records group native shops and retain independent offer conditions.
{
  const sample = structuredClone(data);
  const shop = (shopId, offerId, condition, price = null, random = true) => ({
    id: "source:" + shopId + ":" + offerId,
    kind: "shop",
    tradeItemId: null,
    tradeItemCount: null,
    supplyKind: random ? "random" : "fixed",
    shopId,
    offerId,
    itemVariant: { quality: 0, preserve: null },
    contentPacks: ["V"],
    label: "相同商店译名",
    details: [
      {
        id: "price",
        label: "报价",
        amount: price,
        currency: "gold",
        currencyLabel: "g",
        priceInput: null,
      },
      { id: "stock", label: "库存", value: "库存 1 份" },
      { id: "conditions", label: "获取条件", value: condition },
    ],
    sourceRefs: ["native-shop:" + shopId + "/" + offerId],
  });
  const travelers = [
    ["a", "每日固定随机（概率 70%）"],
    ["b", "每日固定随机（概率 30%）"],
    ["c", "每日固定随机（概率 20%）"],
  ].map(([id, condition]) => shop("Traveler", id, condition));
  const other = shop("DifferentNativeShop", "other", "第2年后", 0, false);
  sample.ingredientSources["(O)egg"] = [...travelers, other];
  const before = JSON.stringify(sample);
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet({ id: "(O)egg" }, conditions);
  assert.equal(
    facet.acquisitions.length,
    2,
    "Identical labels never merge different native shops",
  );
  const traveler = facet.acquisitions[0];
  assert.equal(Cells.cellText(traveler.cost), "按商店实际报价");
  assert.equal(Cells.cellText(traveler.quantity), "库存 1 份");
  assert.equal(traveler.identities.length, 3);
  for (const value of ["70%", "30%", "20%"]) {
    assert(Cells.cellText(traveler.condition).includes(value));
  }
  assert(!Cells.cellText(traveler.condition).includes("120%"));
  assert(
    facet.acquisitionNotes.some(
      (note) =>
        note.id === "shop-random-supply" &&
        note.text.includes("不是本物品的出现率"),
    ),
  );
  assert(
    !Cells.cellText(traveler.condition).includes("随机售卖，不保证每次出现"),
  );
  assert.equal(facet.acquisitionNotes.length, 1);
  assert(!JSON.stringify(facet).includes("货位"));
  assert.equal(
    application.ingredientSources("(O)egg", preferences, conditions).sources
      .length,
    4,
  );
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
  const fixed = structuredClone(sample);
  fixed.ingredientSources["(O)egg"] = [
    shop("Fixed", "a", "冬季", 0, false),
    shop("Fixed", "b", "第2年后", 42, false),
  ];
  fixed.ingredientItems.push({
    id: "(O)390",
    name: "石头",
    description: "原生兑换材料",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["fixture:object:390"],
  });
  Object.assign(fixed.ingredientSources["(O)egg"][0], {
    tradeItemId: "(O)390",
    tradeItemCount: 5,
  });
  fixed.ingredientSources["(O)egg"][0].details.push({
    id: "trade",
    label: "另需兑换材料",
    value: "5 × 石头",
  });
  const fixedApp = Application.create({ input: Fixtures.cooking(fixed) });
  const record = fixedApp.itemFacet({ id: "(O)egg" }, conditions)
    .acquisitions[0];
  assert(
    Cells.cellText(record.cost).includes("5 × 石头") &&
      Cells.cellText(record.cost).includes("42 g"),
  );
  assert(
    !Cells.cellText(record.cost).includes("0 g"),
    "Pure barter is not presented as free gold",
  );
  assert(!Cells.cellText(record.condition).includes("随机售卖"));
  assert(
    cellLinks(record.cost).some(
      (link) => link.reference.id === "(O)390" && link.label === "石头",
    ),
  );
  fixedApp.dispose();
}
// Equivalent native processing rules share a row; output quality differences remain explicit.
{
  const sample = structuredClone(data);
  const production = (identity, outputQualityId, inputQualityIds) => ({
    identity,
    machineId: "(BC)fixture-machine",
    ruleId: identity,
    triggerId: "fixture-trigger",
    outputId: "fixture-output",
    inputItemId: "(O)egg",
    outputItemId: "(O)egg",
    inputPreserve: null,
    outputPreserve: null,
    minCount: 1,
    maxCount: 1,
    status: "exact",
    inputName: "同名原料",
    outputName: "同名产物",
    inputCount: 1,
    outputCount: 1,
    outputQualityId,
    inputQualityIds,
  });
  const source = (id, p) => ({
    id,
    kind: "machine",
    machineId: "(BC)fixture-machine",
    production: p,
    outputVariants: [
      { quality: Number(p.outputQualityId), preserve: p.outputPreserve },
    ],
    shopId: null,
    contentPacks: ["V"],
    label: "同名设备",
    details: [
      { id: "input", label: "投入", value: "来源自己的原始说明" },
      { id: "time", label: "时间", value: "1 天" },
    ],
    sourceRefs: ["native-machine:" + id],
  });
  sample.ingredientSources["(O)egg"] = [
    source(
      "native-direct",
      production("native-rule:normal", "0", ["0", "1", "2", "4"]),
    ),
    source("native-route", production("native-rule:normal", "0", ["1"])),
    source("native-gold", production("native-rule:gold", "2", ["0"])),
  ];
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet({ id: "(O)egg" }, conditions);
  assert.equal(facet.acquisitions.length, 2);
  assert(
    Cells.cellText(facet.acquisitions[0].condition).includes(
      "普通／银星／金星／铱星",
    ),
  );
  assert(Cells.cellText(facet.acquisitions[0].quantity).includes("普通"));
  assert(Cells.cellText(facet.acquisitions[1].quantity).includes("金星"));
  assert.equal(
    application.ingredientSources("(O)egg", preferences, conditions).sources
      .length,
    3,
    "Presentation grouping retains all original source records and provenance",
  );
  application.dispose();
}
// Current flavored output keeps only its native input, without mirrored all-flavor sources.
{
  const Contract = require("../../web/pc/contracts/cooking.js");
  const Model = require("../../web/pc/features/cooking/model.js");
  const sample = structuredClone(data);
  const juice = item("(O)350", "果汁", [], true);
  const ids = ["(O)native:a", "(O)native:b"];
  for (const [index, id] of ids.entries()) {
    sample.ingredientItems.push({
      id,
      name: ["甲蔬菜", "乙蔬菜"][index],
      description: "原生原料说明",
      contentPack: "V",
      nativeType: null,
      nativeCategory: null,
      sceneObject: null,
      sourceRefs: ["fixture:object:" + id],
    });
  }
  juice.variants = ids.flatMap((id, index) =>
    ["0", "2"].map((quality) => ({
      ...structuredClone(juice.variants[0]),
      id: "native:juice:" + index + ":" + quality,
      name: ["甲果汁", "乙果汁"][index],
      label: ["甲口味", "乙口味"][index],
      qualityId: quality,
      preservedItemId: id,
      flavorType: "juice",
      qualitySource:
        quality === "2"
          ? {
              ruleId: "game.Object.obtainable-quality",
              qualityId: "2",
              sourceRefs: ["fixture:native-cask-quality"],
            }
          : null,
    })),
  );
  juice.acquisitionIds = ["native:juice-machine", "native:juice-cask"];
  sample.items.push(juice);
  sample.ingredientItems.push({
    id: juice.id,
    name: juice.name,
    description: juice.description,
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["fixture:juice"],
  });
  sample.acquisition.push(
    {
      id: "native:juice-machine",
      itemId: juice.id,
      variantIds: juice.variants
        .filter((variant) => variant.qualityId === "0")
        .map((variant) => variant.id),
      kind: "machine",
      machineId: "(BC)12",
      machineLabel: "原生小桶",
      label: "当前机器来源",
      count: 1,
      maxCount: 1,
      conditionLabel: "冬季也可制作",
      condition: {
        inputRequirement: { itemId: null, tags: [] },
        output: { PreserveId: null },
        machineCases: ids.map((inputItemId) => ({
          status: "exact",
          inputItemId,
          inputQualityId: 0,
          inputPreserve: null,
          outputQualityId: 0,
          outputPreserve: inputItemId,
        })),
        nativeFlavor: {
          flavorType: "juice",
          outputItemId: juice.id,
          ingredientItemId: "DROP_IN_ID",
          candidateItemIds: ids,
        },
      },
      ingredients: [
        {
          label: "所有蔬菜",
          count: 1,
          requiredItemId: null,
          candidateItemIds: ids,
        },
      ],
      sourceRefs: ["fixture:native-machine"],
    },
    {
      id: "native:juice-cask",
      itemId: juice.id,
      variantIds: juice.variants
        .filter((variant) => variant.qualityId === "2")
        .map((variant) => variant.id),
      kind: "machine",
      machineId: "(BC)163",
      machineLabel: "原生木桶",
      label: "当前熟成来源",
      count: 1,
      maxCount: 1,
      conditionLabel: "需要合法熟成地点",
      condition: {
        inputRequirement: { itemId: null, tags: [] },
        output: { PreserveId: null },
        locationRuleId: "game.cask.Cellar-or-CanCaskHere",
        machineCases: ids.map((preserve) => ({
          status: "exact",
          inputItemId: juice.id,
          inputQualityId: 0,
          inputPreserve: preserve,
          outputQualityId: 2,
          outputPreserve: preserve,
        })),
      },
      ingredients: [
        {
          label: "所有果汁",
          count: 1,
          requiredItemId: juice.id,
          candidateItemIds: [juice.id],
        },
      ],
      sourceRefs: ["fixture:native-cask"],
    },
  );
  sample.ingredientSources = Object.fromEntries(
    Contract.ingredientIds(sample).map((id) => [
      id,
      sample.ingredientSources[id] || [],
    ]),
  );
  sample.ingredientSources[juice.id] = [
    {
      id: "native:mirrored-all-flavors",
      kind: "machine",
      machineId: "(BC)fixture-machine",
      production: null,
      outputVariants: null,
      shopId: null,
      contentPacks: ["V"],
      label: "所有口味镜像来源",
      details: [{ id: "input", label: "原料", value: "甲蔬菜、乙蔬菜" }],
      sourceRefs: ["fixture:mirrored"],
    },
  ];
  sample.ingredientSources["(O)egg"].push({
    id: "native:fish-summary",
    kind: "fish",
    shopId: null,
    contentPacks: ["V"],
    label: "捕获摘要",
    details: [],
    sourceRefs: ["fixture:fish"],
  });
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const before = JSON.stringify(sample);
  const ref = { id: juice.id, quality: 0, preserve: ids[0] };
  const facet = application.itemFacet(ref, conditions);
  assert.equal(facet.variants.length, 4);
  assert.equal(facet.selectedVariantId, "native:juice:0:0");
  assert(
    !facet.sections.some((section) =>
      section.id.startsWith("cooking-ingredient-source:"),
    ),
  );
  const source = facet.sections.find(
    (section) => section.id === "cooking-acquisition:native:juice-machine",
  );
  assert.equal(source.acquisitionStatus, "known");
  assert.deepEqual(
    rowLinks(source).map((link) => link.reference.id),
    [ids[0]],
  );
  assert(!JSON.stringify(facet.sections).includes("乙蔬菜"));
  assert(!JSON.stringify(facet.sections).includes("所有口味镜像来源"));
  const gold = application.itemFacet(
    { id: juice.id, quality: 2, preserve: ids[0] },
    conditions,
  );
  const aging = gold.sections.find(
    (section) => section.id === "cooking-acquisition:native:juice-cask",
  );
  assert.deepEqual(rowLinks(aging)[0].reference, {
    id: juice.id,
    quality: 0,
    preserve: ids[0],
  });
  assert(aging.paragraphs.some((text) => text.includes("需要合法熟成地点")));
  assert(
    gold.sections.some(
      (section) => section.id === "cooking-acquisition:native:juice-machine",
    ),
  );
  assert.deepEqual(
    gold.sections.find((section) => section.id === "cooking-consumption").rows
      .values,
    facet.sections.find((section) => section.id === "cooking-consumption").rows
      .values,
    "Quality references keep the same complete current-flavor comparison",
  );
  assert.deepEqual(
    facet.variants.map((value) => value.flavorLabel),
    ["甲蔬菜", "甲蔬菜", "乙蔬菜", "乙蔬菜"],
  );
  const unknown = application.itemFacet(
    { id: juice.id, quality: 1, preserve: ids[0] },
    conditions,
  );
  assert.equal(unknown.selectedVariantId, null);
  assert.equal(unknown.variants.length, 4);
  assert(
    !unknown.sections.some((section) =>
      section.id.startsWith("cooking-acquisition:"),
    ),
  );
  const raw = application.ingredientSources("(O)egg", preferences, conditions);
  assert(raw.sources.some((source) => source.kind === "fish"));
  const egg = application.itemFacet({ id: "(O)egg" }, conditions);
  assert(
    !egg.sections.some(
      (section) =>
        section.id === "cooking-ingredient-source:native:fish-summary",
    ),
  );
  assert(egg.acquisitions.length > 0);
  assert(
    !egg.sections.some(
      (section) => section.id === "cooking-ingredient-sources",
    ),
  );
  assert.equal(
    application
      .itemFacet({ id: "(O)917" }, conditions)
      .sections.find(
        (section) => section.id === "cooking-ingredient-source-status",
      ).acquisitionStatus,
    "unknown",
  );
  assert.equal(
    application
      .project(State.defaults(sample), conditions)
      .rows.filter((row) => row.item.id === juice.id).length,
    4,
  );
  assert.equal(
    Model.productionRows(
      require("../helpers/current-cooking-facts.cjs").build(sample),
    ).filter((row) => row.item.id === juice.id).length,
    4,
  );
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
}

// Scenario shortcuts replace the complete selected-goal vector while retaining
// the user's independent query, availability and table presentation settings.
{
  const expected = [
    ["fishing", "钓鱼", { FishingLevel: 5 }],
    ["combat", "战斗", { Attack: 5, Speed: 2 }],
    ["mining", "采矿", { LuckLevel: 5, Speed: 3 }],
    ["farming", "耕种", { FarmingLevel: 5, Speed: 2 }],
    ["foraging", "采集", { ForagingLevel: 2, Speed: 5 }],
  ];
  const facts = JSON.parse(JSON.stringify(data));
  for (const id of [
    "FishingLevel",
    "MiningLevel",
    "FarmingLevel",
    "ForagingLevel",
    "LuckLevel",
  ]) {
    facts.attributes.push({ id, label: "同名属性", unit: "point" });
  }
  assert.deepEqual(
    State.pairingPresets.map((preset) => [
      preset.id,
      preset.label,
      preset.attributeWeights,
    ]),
    expected,
  );
  assert(Object.isFrozen(State.pairingPresets));
  const initial = State.defaults(facts);
  const selected = State.patch(facts, initial, {
    filters: {
      sources: [],
      kinds: ["food"],
      buffMode: "none",
      attributeIds: ["Attack"],
      search: "保留查询",
    },
    recipe: { ingredientId: "(O)egg" },
    pairing: {
      attributeIds: ["Attack", "regenHealth"],
      attributeWeights: { Attack: 9, regenHealth: 3 },
      minimumDurationHours: 2.5,
      excludedItemIds: ["(O)b"],
      excludedVariantIds: ["(O)a|q2"],
    },
    sorts: { catalogue: ["price", -1], pairingCandidates: ["name", 1] },
    columns: {
      pairingCandidates: [...initial.columns.pairingCandidates].reverse(),
    },
    visibleColumns: { pairingCandidates: ["name", "weightedScore"] },
  });
  const saved = JSON.stringify(selected);
  for (const [id, label, weights] of expected) {
    const preset = State.pairingPresets.find((value) => value.id === id);
    const change = State.pairingPresetChange(id);
    const before = JSON.stringify(preset);
    assert(Object.isFrozen(preset));
    assert(Object.isFrozen(preset.attributeWeights));
    assert.deepEqual(change, {
      pairing: {
        attributeIds: Object.keys(weights),
        attributeWeights: weights,
      },
      sorts: { pairingCandidates: ["weightedScore", -1] },
    });
    const result = State.patch(facts, selected, change);
    assert.deepEqual(
      result.pairing.attributeIds,
      facts.attributes
        .filter((attribute) => Object.hasOwn(weights, attribute.id))
        .map((attribute) => attribute.id),
    );
    assert.deepEqual(result.pairing.attributeWeights, weights);
    assert.equal(
      Object.hasOwn(result.pairing.attributeWeights, "regenHealth"),
      false,
      "An old goal is replaced, not merged",
    );
    assert.equal(result.pairing.minimumDurationHours, 2.5);
    assert.deepEqual(
      result.pairing.excludedItemIds,
      selected.pairing.excludedItemIds,
    );
    assert.deepEqual(
      result.pairing.excludedVariantIds,
      selected.pairing.excludedVariantIds,
    );
    assert.deepEqual(result.sorts, {
      ...selected.sorts,
      pairingCandidates: ["weightedScore", -1],
    });
    assert.deepEqual(result.filters, selected.filters);
    assert.deepEqual(result.recipe, selected.recipe);
    assert.deepEqual(result.columns, selected.columns);
    assert.deepEqual(result.visibleColumns, selected.visibleColumns);
    assert.equal(result.schemaVersion, 8);
    change.pairing.attributeIds.length = 0;
    change.pairing.attributeWeights.Speed = 999;
    change.sorts.pairingCandidates[1] = 1;
    assert.equal(
      JSON.stringify(preset),
      before,
      "The caller cannot alter a preset through its returned change",
    );
    assert.deepEqual(
      State.pairingPresetChange(id).pairing.attributeWeights,
      weights,
    );
  }
  for (const id of [
    "钓鱼",
    "unknown",
    "",
    null,
    undefined,
    "__proto__",
    "toString",
  ]) {
    assert.throws(() => State.pairingPresetChange(id), /Unknown/);
  }
  assert.equal(
    JSON.stringify(selected),
    saved,
    "Applying scenario presets does not mutate current preferences",
  );
}
console.log(
  "PASS: cooking native-ID scenario goal presets, replacement, independent settings and immutable definitions.",
);

// Explicit native event facts are consumed by the same application and caches.
{
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const facts = copy(data);
  facts.profile = "modded";
  facts.sources.push({ id: "SVE", label: "事件来源" });
  facts.ingredientSourcePacks.push("SVE");
  facts.itemEventRules = { susan: susanItemEvents() };
  const beer = item("(O)346", "同名", [], true);
  const normal = beer.variants[0];
  normal.price = 200;
  normal.salePrices = {
    none: { 0: 200, 1: 200 },
    nonartisan: { 0: 200, 1: 200 },
    artisan: { 0: 280, 1: 280 },
    rancher: { 0: 200, 1: 200 },
  };
  normal.priceInput = {
    kind: "object-sale",
    itemId: beer.id,
    category: -26,
    qualityId: "0",
    rancherEligible: false,
  };
  const goldBeer = {
    ...copy(normal),
    id: beer.id + "|q2",
    qualityId: "2",
    qualitySource: {
      ruleId: "game.Object.obtainable-quality",
      qualityId: "2",
      sourceRefs: ["fixture:native-cask-quality"],
    },
    price: 300,
    salePrices: {
      none: { 0: 300, 1: 300 },
      nonartisan: { 0: 300, 1: 300 },
      artisan: { 0: 420, 1: 420 },
      rancher: { 0: 300, 1: 300 },
    },
    priceInput: { ...normal.priceInput, qualityId: "2" },
  };
  beer.variants.push(goldBeer);
  facts.items.push(beer);
  const quoteInput = {
    kind: "object-offer",
    itemId: beer.id,
    multiplier: 2,
    entry: {
      PriceModifiers: [
        { Modification: "Multiply", Amount: 1.15, Condition: null },
      ],
      PriceModifierMode: "Stack",
      IgnoreShopPriceModifiers: false,
    },
    shop: {
      PriceModifiers: [{ Modification: "Add", Amount: 3, Condition: null }],
      PriceModifierMode: "Stack",
    },
    currency: "gold",
    currencyLabel: "g",
  };
  const shop = {
    id: JSON.stringify(["shop-offer", "native-shop", "native-beer", beer.id]),
    itemId: beer.id,
    kind: "shop",
    tradeItemId: null,
    supplyKind: "fixed",
    shopId: "native-shop",
    offerId: "native-offer",
    label: "同名",
    price: 463,
    priceInput: quoteInput,
    priceCurrency: "gold",
    priceCurrencyLabel: "g",
    count: 1,
    maxCount: 1,
    tradeItemCount: null,
    variantIds: [normal.id],
    sourceRefs: ["native-offer"],
    condition: {},
  };
  facts.acquisition.push(shop);
  beer.acquisitionIds.push(shop.id);
  facts.ingredientItems.push({
    id: beer.id,
    name: "同名",
    description: "原料",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native-beer"],
  });
  facts.recipes[0].ingredients.push({
    predicateId: "native-beer-input",
    count: 1,
    label: "同名",
    requiredItemId: beer.id,
    candidateItemIds: [beer.id],
  });
  facts.ingredientSources[beer.id] = [
    {
      id: "source:beer-offer",
      kind: "shop",
      tradeItemId: null,
      tradeItemCount: null,
      supplyKind: "fixed",
      shopId: shop.shopId,
      offerId: shop.offerId,
      itemVariant: { quality: 0, preserve: null },
      contentPacks: ["V"],
      label: "同名",
      sourceRefs: ["native-offer"],
      details: [
        {
          id: "price",
          label: "报价",
          amount: 463,
          currency: "gold",
          currencyLabel: "g",
          priceInput: copy(quoteInput),
        },
      ],
    },
  ];
  const initial = JSON.stringify(facts);
  const prefs = State.patch(facts, State.defaults(facts), {
    sorts: { catalogue: ["price", -1] },
  });
  const off = Conditions.defaults();
  const on = Conditions.selectEvent(off, "susan", true);
  const artisan = Conditions.selectProfession(
    Conditions.selectProfession(on, "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  const application = Application.create({ input: Fixtures.cooking(facts) });
  const before = application.project(prefs, off);
  const after = application.project(prefs, on);
  assert.equal(application.item(beer.id, normal.id, prefs, off).price, 200);
  assert.equal(application.item(beer.id, normal.id, prefs, on).price, 300);
  assert.equal(application.item(beer.id, goldBeer.id, prefs, on).price, 450);
  assert.equal(application.item(beer.id, normal.id, prefs, artisan).price, 420);
  assert.equal(
    application.item(beer.id, goldBeer.id, prefs, artisan).price,
    630,
  );
  assert.notStrictEqual(before, after);
  assert.strictEqual(application.project(prefs, on), after);
  assert.equal(
    application.acquisition(shop.id, normal.id, prefs, on).acquisitionFact
      .price,
    693,
  );
  assert.equal(
    application.ingredientSources(beer.id, prefs, on).sources[0].details[0]
      .amount,
    693,
  );
  assert.equal(
    application.acquisition(shop.id, normal.id, prefs, off).acquisitionFact
      .price,
    463,
  );
  assert.equal(
    application.ingredientSources(beer.id, prefs, off).sources[0].details[0]
      .amount,
    463,
  );
  assert.equal(application.item(beer.id, normal.id, prefs, off).price, 200);
  assert(
    after.rows.every(
      (row, index) => !index || after.rows[index - 1].price >= row.price,
    ),
  );
  assert.equal(
    JSON.stringify(facts),
    initial,
    "Event computations never alter canonical facts",
  );
  const noSVE = Application.create({ input: Fixtures.cooking(facts, []) });
  assert.equal(noSVE.item(beer.id, normal.id, prefs, on).price, 200);
  assert.equal(
    noSVE.acquisition(shop.id, normal.id, prefs, on).acquisitionFact.price,
    463,
  );
  assert.equal(
    noSVE.ingredientSources(beer.id, prefs, on).sources[0].details[0].amount,
    463,
  );
  noSVE.dispose();
  application.dispose();
  const Model = require("../../web/pc/features/cooking/model.js");
  const Contract = require("../../web/pc/contracts/cooking.js");
  for (const mutate of [
    (value) => (value.itemEventRules.susan.eventId = "wrong"),
    (value) => delete value.items.at(-1).variants[0].priceInput,
    (value) => (value.items.at(-1).variants[0].priceInput.itemId = "(O)303"),
    (value) =>
      (value.ingredientSources[beer.id][0].details[0] = {
        id: "price",
        label: "报价",
        value: "旧格式",
      }),
  ]) {
    const invalid = copy(facts);
    mutate(invalid);
    assert.throws(() => Contract.validate(invalid));
  }
  for (const [modifiers, mode, expected] of [
    [
      [
        { Modification: "Add", Amount: 7 },
        { Modification: "Multiply", Amount: 0.5 },
      ],
      "Stack",
      303,
    ],
    [
      [
        { Modification: "Add", Amount: 7 },
        { Modification: "Multiply", Amount: 0.5 },
      ],
      "Minimum",
      300,
    ],
    [
      [
        { Modification: "Add", Amount: 7 },
        { Modification: "Multiply", Amount: 0.5 },
      ],
      "Maximum",
      607,
    ],
    [
      [
        { Modification: "Subtract", Amount: 7 },
        { Modification: "Divide", Amount: 2 },
      ],
      "Stack",
      296,
    ],
    [[{ Modification: "Set", Amount: 81 }], null, 81],
    [[{ Modification: "Divide", Amount: 0 }], null, null],
    [
      [
        {
          Modification: "Add",
          Amount: 7,
          Condition: "PLAYER_HAS_MAIL Current unknown",
        },
      ],
      null,
      null,
    ],
    [[{ Modification: "Add", Amount: 7, Condition: "false" }], null, 600],
    [[{ Modification: "Add", Amount: 7, RandomAmount: [1, 2] }], null, null],
  ]) {
    const example = copy(facts);
    const input = example.acquisition.at(-1).priceInput;
    input.entry.PriceModifiers = modifiers;
    input.entry.PriceModifierMode = mode;
    input.entry.IgnoreShopPriceModifiers = true;
    assert.equal(
      Model.withEvents(
        require("../helpers/current-cooking-facts.cjs").build(example),
        { susan: true },
      ).acquisition.at(-1).price,
      expected,
      "Event quotes retain native ordered modifiers and unresolved conditions",
    );
  }
}
// A recipe purchase pays for learning, without claiming a serving or quality.
{
  const sample = structuredClone(data);
  const source = {
    id: "native:recipe-purchase",
    itemId: a.id,
    variantIds: [a.variants[0].id],
    kind: "recipe-shop",
    shopId: "native:learning-shop",
    offerId: "native:learning-offer",
    label: "中文商店：购买配方",
    shopLabel: "中文商店",
    price: 100,
    priceInput: null,
    priceCurrency: "gold",
    priceCurrencyLabel: "g",
    tradeItemId: null,
    tradeItemCount: null,
    tradeItemLabel: null,
    stockLabel: "不限量",
    count: 1,
    maxCount: 1,
    condition: { randomSelection: false },
    conditionLabel: "星期三",
    ingredients: [],
    sourceRefs: ["fixture:native-recipe-purchase"],
  };
  sample.acquisition.push(source);
  sample.items[0].acquisitionIds.push(source.id);
  sample.unlocks = [
    {
      id: "native:learning",
      kind: "recipe-shop",
      label: "购买配方后学会",
      condition: null,
      conditionLabel: "星期三",
      acquisitionIds: [source.id],
      sourceRefs: ["fixture:native-learning"],
    },
  ];
  sample.recipes[0].unlockIds = ["native:learning"];
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet({ id: a.id }, Conditions.defaults());
  const recipe = facet.sections.find(
    (section) => section.id === "cooking-recipe:native-recipe-a",
  );
  assert(
    recipe.paragraphs.some((value) => {
      const text = Cells.cellText(value);
      return text.includes("配方费用：100 g") && text.includes("星期三");
    }),
  );
  assert(
    !facet.sections.some(
      (section) => section.id === "cooking-acquisition:" + source.id,
    ),
  );
  assert(
    !facet.acquisitions.some((row) =>
      row.identities?.some((identity) => identity.offerId === source.offerId),
    ),
  );
  assert.equal(
    recipe.facts.find((fact) => fact.label === "每次产出（份）").value,
    4,
    "The cooked recipe quantity remains independent of the purchased learning record",
  );
  assert(
    !require("../../web/pc/features/cooking/model.js")
      .row(sample, sample.items[0])
      .acquisitionIds.includes(source.id),
  );
  application.dispose();
  const model = require("../../web/pc/features/cooking/model.js");
  assert(
    !model
      .recipeRow(sample, sample.recipes[0])
      .acquisition.includes(source.label),
  );
  assert(
    !model
      .productionRows(sample)
      .some((row) => row.acquisitionFact?.id === source.id),
  );
  assert(
    sample.items[0].acquisitionIds.includes(source.id),
    "The captured native learning relation remains in raw facts",
  );
  assert(
    sample.unlocks[0].acquisitionIds.includes(source.id),
    "Learning retains its canonical purchase evidence",
  );
}
// Edible ingredient qualities are detail facts and never expand the main menu.
{
  const sample = structuredClone(data);
  const raw = item("(O)native:edible", "原生可食用原料", []);
  const qualities = [0, 1, 2, 4];
  const energies = [5, 7, 9, 13];
  const health = [2, 3, 4, 5];
  const prices = [10, 12, 15, 20];
  raw.variants = qualities.map((quality, index) => ({
    ...structuredClone(raw.variants[0]),
    id: "native:edible-quality:" + quality,
    qualityId: String(quality),
    qualitySource: quality
      ? {
          ruleId: "game.Object.obtainable-quality",
          qualityId: String(quality),
          sourceRefs: ["fixture:native-quality:" + quality],
        }
      : null,
    label: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" }[quality],
    energy: energies[index],
    health: health[index],
    price: prices[index],
    salePrices: Object.fromEntries(
      ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
        mode,
        { 0: prices[index], 1: prices[index] },
      ]),
    ),
  }));
  sample.detailItems.push(raw);
  sample.ingredientItems.push({
    id: raw.id,
    name: raw.name,
    description: raw.description,
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["fixture:native-edible"],
  });
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet(
    { id: raw.id, quality: 1 },
    Conditions.defaults(),
  );
  const consumption = facet.sections.find(
    (section) => section.id === "cooking-consumption",
  );
  assert.equal(facet.selectedVariantId, "native:edible-quality:1");
  assert.deepEqual(
    facet.variants.map((variant) => variant.quality),
    qualities,
  );
  assert.deepEqual(consumption.rows.values, [
    ["普通", 5, 2, 10],
    ["银星", 7, 3, 12],
    ["金星", 9, 4, 15],
    ["铱星", 13, 5, 20],
  ]);
  assert(
    !application
      .project(State.defaults(sample), Conditions.defaults())
      .rows.some((row) => row.item.id === raw.id),
    "Detail-only food does not enter catalogue or combination candidates",
  );
  assert(
    !facet.sections.some((section) => section.id.startsWith("cooking-recipe:")),
  );
  application.dispose();
}
console.log(
  "PASS: cooking explicit Susan price/quality/profession/quote " +
    "conditions, cache invalidation, content-pack applicability, " +
    "recipe-learning costs and independent all-quality edible detail facts.",
);
// Independent domain pricing ownership and unresolved native-instance prices.
{
  const sample = structuredClone(data);
  const raw = item("(O)native:fish", "原生鱼", []);
  const berry = item("(O)native:berry", "原生浆果", []);
  const ambiguous = item("(O)native:ambiguous", "投入属性不唯一", []);
  raw.priceSource = "fish";
  raw.variants[0].price = null;
  raw.variants[0].salePrices = Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { 0: null, 1: null },
    ]),
  );
  berry.variants[0].bearSalePrices = Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { 0: 30, 1: 30 },
    ]),
  );
  ambiguous.variants[0].price = null;
  ambiguous.variants[0].salePrices = structuredClone(
    raw.variants[0].salePrices,
  );
  ambiguous.variants[0].priceCases = [
    {
      basePrice: 10,
      inputItemId: "(O)egg",
      inputPreserve: null,
      sourceRefs: ["fixture:native-case-one"],
    },
    {
      basePrice: 20,
      inputItemId: "(O)egg",
      inputPreserve: null,
      sourceRefs: ["fixture:native-case-two"],
    },
  ];
  sample.detailItems.push(raw, berry);
  sample.items.push(ambiguous);
  sample.ingredientItems.push(
    ...[raw, berry].map((value) => ({
      id: value.id,
      name: value.name,
      description: value.description,
      contentPack: "V",
      nativeType: null,
      nativeCategory: null,
      sceneObject: null,
      sourceRefs: ["fixture:native-edible"],
    })),
  );
  const app = Application.create({ input: Fixtures.cooking(sample) });
  const off = Conditions.defaults();
  const on = Conditions.selectEvent(off, "bearKnowledge", true);
  const section = (id, conditions = off) =>
    app
      .itemFacet({ id }, conditions)
      .sections.find((value) => value.id === "cooking-consumption");
  assert.deepEqual(section(raw.id).rows.columns, [
    "品质",
    "恢复体力",
    "恢复生命",
  ]);
  assert(
    section(raw.id).paragraphs.some((text) => text.includes("售价由鱼类")),
  );
  assert.equal(section(berry.id, off).rows.values[0][3], 10);
  assert.equal(section(berry.id, on).rows.values[0][3], 30);
  assert.equal(
    section(berry.id, off).rows.values[0][3],
    10,
    "Restoring current event conditions invalidates the displayed berry price",
  );
  const unknown = section(ambiguous.id);
  assert.equal(unknown.rows.values[0][3], null);
  assert(unknown.paragraphs.some((text) => text.includes("无法确定唯一售价")));
  const model = require("../../web/pc/features/cooking/model.js");
  const rows = app.project(State.defaults(sample), off).rows;
  assert.equal(rows.find((row) => row.item.id === ambiguous.id).price, null);
  for (const direction of [1, -1]) {
    assert.equal(
      model.sortRows(sample, rows, "catalogue", ["price", direction]).at(-1)
        .item.id,
      ambiguous.id,
      "Unknown price stays last and is never coerced to zero",
    );
  }
  app.dispose();
}
// Partial content projects ordered machine cases and learning references together.
{
  const sample = structuredClone(data);
  sample.sources.push({ id: "CR", label: "额外内容" });
  sample.ingredientItems.push({
    id: "(O)native:excluded-input",
    name: "同名",
    description: "额外原料",
    contentPack: "CR",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["fixture:excluded-input"],
  });
  sample.ingredientSources["(O)native:excluded-input"] = [];
  const machine = sample.acquisition.find(
    (value) => value.id === "native-machine",
  );
  machine.ingredients[0].requiredItemId = null;
  machine.ingredients[0].candidateItemIds.push("(O)native:excluded-input");
  machine.condition.machineCases[0].contentPacks = ["V"];
  machine.condition.machineCases.push({
    ...structuredClone(machine.condition.machineCases[0]),
    inputItemId: "(O)native:excluded-input",
    contentPacks: ["CR"],
  });
  sample.unlocks.push({
    id: "native:unused-learning",
    kind: "skill",
    label: "未在当前配方中使用",
    condition: null,
    acquisitionIds: [],
    sourceRefs: ["fixture:unused-learning"],
  });
  const original = JSON.stringify(sample);
  const input = Fixtures.cooking(sample, []);
  const visible = input.facts.visibleData;
  assert.doesNotThrow(() =>
    require("../../web/pc/contracts/cooking.js").validate(visible),
  );
  assert.deepEqual(
    visible.acquisition
      .find((value) => value.id === machine.id)
      .condition.machineCases.map((value) => value.inputItemId),
    ["(O)egg"],
  );
  assert(
    !visible.unlocks.some((value) => value.id === "native:unused-learning"),
  );
  assert.equal(
    JSON.stringify(sample),
    original,
    "Evidence projection does not change the complete native facts",
  );
}

// Facet5 material cells use native requirement kinds, never a one-candidate or translated-label shortcut.
{
  const directApp = Application.create({ input: Fixtures.cooking(data) });
  const exact = directApp
    .itemFacet({ id: a.id }, conditions)
    .sections.find(
      (section) => section.id === "cooking-recipe:native-recipe-a",
    );
  directApp.dispose();
  assert.deepEqual(exact.rows.columns, [
    "成品品质",
    "原料",
    "数量",
    "原料品质与说明",
  ]);
  assert(!exact.links);
  assert.deepEqual(
    rowLinks(exact).map((link) => link.reference.id),
    ["(O)egg", "(O)917"],
  );
  const sample = structuredClone(data);
  sample.ingredientConditions[0] = {
    id: "native-egg",
    type: "ContextTag",
    values: ["category_egg"],
    label: "任意蛋",
  };
  sample.recipes[0].ingredients[0].requiredItemId = null;
  sample.recipes[0].ingredients[0].label = "任意蛋";
  const categoryApp = Application.create({ input: Fixtures.cooking(sample) });
  const category = categoryApp
    .itemFacet({ id: a.id }, conditions)
    .sections.find(
      (section) => section.id === "cooking-recipe:native-recipe-a",
    );
  assert.equal(category.rows.columns.length, 4);
  assert.equal(category.rows.values[0][1], "任意蛋");
  assert.equal(
    cellLinks(category.rows.values[0][1]).length,
    0,
    "A single visible candidate is still a category, not an exact native item",
  );
  assert(!category.links);
  categoryApp.dispose();
  const same = structuredClone(sample);
  same.recipes[0].ingredients[0].candidateItemIds = ["(O)egg", "(O)unused"];
  same.ingredientSources["(O)unused"] = [];
  for (const item of same.ingredientItems.filter((item) =>
    ["(O)egg", "(O)unused"].includes(item.id),
  )) {
    item.name = "同名材料";
  }
  const sameApp = Application.create({ input: Fixtures.cooking(same) });
  const rule = sameApp
    .itemFacet({ id: a.id }, conditions)
    .sections.find(
      (section) => section.id === "cooking-recipe:native-recipe-a",
    );
  assert.equal(rule.rows.columns.length, 4);
  assert.equal(rule.rows.values[0][1], "任意蛋");
  assert.equal(
    cellLinks(rule.rows.values[0][1]).length,
    0,
    "Generic slots do not enumerate candidate clouds",
  );
  sameApp.dispose();
  const trade = structuredClone(data);
  trade.ingredientItems.push({
    id: "(O)858",
    name: "齐钻",
    description: "原生兑换物",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["fixture:native:858"],
  });
  trade.ingredientSources["(O)egg"] = [
    {
      id: "native:gold-egg-offer",
      kind: "shop",
      shopId: "QiGemShop",
      offerId: "native:egg:858",
      itemVariant: { quality: 0, preserve: null },
      supplyKind: "fixed",
      tradeItemId: "(O)858",
      tradeItemCount: 100,
      contentPacks: ["V"],
      label: "齐先生商店",
      sourceRefs: ["native:shop"],
      details: [
        {
          id: "price",
          label: "报价",
          amount: 0,
          currency: "gold",
          currencyLabel: "g",
          priceInput: null,
        },
        { id: "trade", label: "兑换", value: "100 × 齐钻" },
      ],
    },
  ];
  const tradeApp = Application.create({ input: Fixtures.cooking(trade) });
  const cost = tradeApp.itemFacet({ id: "(O)egg" }, conditions).acquisitions[0];
  assert.equal(Cells.cellText(cost.cost), "100 × 齐钻");
  assert.deepEqual(
    cellLinks(cost.cost).map((token) => token.reference),
    [{ id: "(O)858" }],
  );
  assert(!cost.links.some((token) => token.kind === "item"));
  tradeApp.dispose();
}
// Existing event facts become intrinsic item facts without reading current toggles.
{
  const sample = structuredClone(data);
  const native = [
    ["Book_Artifact", "原生鉴定书", null],
    ["GoldenAnimalCracker", "原生动物饼干", null],
    ["Book_AnimalCatalogue", "原生动物目录", null],
    ["685", "原生鱼饵", -21],
  ];
  for (const [id, name, category] of native) {
    sample.ingredientItems.push({
      id: "(O)" + id,
      name,
      description: "清楚的原生说明",
      contentPack: "V",
      nativeType: "Basic",
      nativeCategory: category,
      sceneObject: null,
      sourceRefs: ["fixture:object:" + id],
    });
  }
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const off = Conditions.defaults();
  const on = Conditions.selectEvent(
    Conditions.selectEvent(off, "artifactGuide", true),
    "goldenCracker",
    true,
  );
  for (const [nativeId, eventId] of [
    ["Book_Artifact", "artifactGuide"],
    ["GoldenAnimalCracker", "goldenCracker"],
  ]) {
    const id = "(O)" + nativeId;
    const event = Conditions.events.find((row) => row.id === eventId);
    const description = application.describe({ id });
    const before = application.itemFacet({ id }, off);
    const after = application.itemFacet({ id }, on);
    assert.equal(description.status, "ready");
    assert.equal(description.coreFacts, "domain");
    assert.deepEqual(
      before.item,
      description.item,
      "The real detail consumes its lightweight metadata",
    );
    assert.deepEqual(
      after,
      before,
      "Intrinsic use effects are not hidden by the current event toggle",
    );
    assert.deepEqual(
      before.sections.find((row) => row.id === "item-effect:" + eventId)
        .paragraphs,
      [event.description],
    );
    const actual = event.description;
    try {
      event.description = "独立公共事件说明";
      assert.deepEqual(
        application
          .itemFacet({ id }, off)
          .sections.find((row) => row.id === "item-effect:" + eventId)
          .paragraphs,
        ["独立公共事件说明"],
        "The domain consumes current public effect facts rather than a copied multiplier or paragraph",
      );
    } finally {
      event.description = actual;
    }
  }
  assert(
    application
      .itemFacet({ id: "(O)Book_Artifact" }, off)
      .sections[0].paragraphs[0].includes("×3"),
  );
  assert(
    application
      .itemFacet({ id: "(O)Book_Artifact" }, off)
      .sections[0].paragraphs[0].includes("鸵鸟蛋及蛋黄酱不适用"),
  );
  for (const id of ["(O)Book_AnimalCatalogue", "(O)685"]) {
    const value = application.itemFacet({ id }, off);
    assert.equal(
      value.sections.length,
      0,
      "No duplicate empty effect block is manufactured from a clear native description",
    );
    assert.equal(application.describe({ id }).coreFacts, "basic");
  }
  assert.equal(
    application.describe({ id: "(O)685" }).classification.primaryId,
    "bait",
  );
  application.dispose();
  assert.throws(
    () => application.describe({ id: "(O)Book_Artifact" }),
    /disposed/,
  );
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const model = require("../../web/pc/features/cooking/model.js");
  const lightModel = { ...model };
  const sourcePath = path.resolve(
    __dirname,
    "../../web/pc/features/cooking/application.js",
  );
  for (const name of [
    "row",
    "catalogue",
    "catalogueRows",
    "recipeRow",
    "acquisitionRow",
    "findCombinations",
    "withEvents",
  ]) {
    lightModel[name] = () => {
      throw new Error("Describe must not evaluate " + name);
    };
  }
  const loaded = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(sourcePath, "utf8"),
    {
      module: loaded,
      require: (id) =>
        id === "./model.js"
          ? lightModel
          : require(path.resolve(path.dirname(sourcePath), id)),
    },
    { filename: sourcePath },
  );
  const light = loaded.exports.create({
    input: Fixtures.cooking(structuredClone(sample)),
  });
  assert.equal(light.describe({ id: sample.items[0].id }).status, "ready");
  assert.equal(light.describe({ id: "(O)Book_Artifact" }).status, "ready");
  light.dispose();
}
console.log(
  "PASS: lightweight cooking descriptions, native classification and " +
    "shared book/cracker facts independent of toggles and pricing.",
);
// Machine acquisition IDs keep their actual native namespace at every link site.
{
  const Contract = require("../../web/pc/contracts/cooking.js");
  for (const machineId of ["(BC)24", "(BC)19", "(BC)117", "Mill"]) {
    const sample = structuredClone(data);
    sample.ingredientSources["(O)egg"] = [
      {
        id: "native:machine:" + machineId,
        kind: "machine",
        machineId,
        outputVariants: null,
        production: null,
        shopId: null,
        contentPacks: ["V"],
        label: "原生设备",
        details: [],
        sourceRefs: ["fixture:native-machine:" + machineId],
      },
    ];
    const application = Application.create({ input: Fixtures.cooking(sample) });
    const facet = application.itemFacet({ id: "(O)egg" }, conditions);
    const pending = facet.sections.find((section) =>
      section.id.startsWith("cooking-pending-source:"),
    );
    const expected =
      machineId === "Mill"
        ? { kind: "processing-device", id: "Mill" }
        : { id: machineId };
    assert.deepEqual(
      cellLinks(pending.paragraphs[0]).map((token) => token.reference),
      [expected],
    );
    application.dispose();
  }
  const own = Application.create({
    input: Fixtures.cooking(structuredClone(data)),
  });
  const source = own
    .itemFacet({ id: a.id }, conditions)
    .sections.find(
      (section) => section.id === "cooking-acquisition:native-machine",
    );
  assert.deepEqual(
    cellLinks(source.facts.find((fact) => fact.label === "设备").value)[0]
      .reference,
    { id: "(BC)24" },
  );
  own.dispose();
  const unresolved = structuredClone(data);
  unresolved.acquisition[0].variantIds = [];
  unresolved.acquisition[0].condition.machineCases[0].status = "unresolved";
  const pendingApp = Application.create({
    input: Fixtures.cooking(unresolved),
  });
  const pending = pendingApp
    .itemFacet({ id: a.id }, conditions)
    .sections.find((section) =>
      section.id.startsWith("cooking-pending-machine:"),
    );
  assert.deepEqual(cellLinks(pending.facts[0].value)[0].reference, {
    id: "(BC)24",
  });
  pendingApp.dispose();
  for (const machineId of ["24", "native:machine", "(O)24", "(BC)Mill", null]) {
    const invalid = structuredClone(data);
    invalid.acquisition[0].machineId = machineId;
    assert.throws(() => Contract.validate(invalid), /machine identity/);
  }
}
console.log(
  "PASS: strict native BC/Mill machine identities and acquisition, pending, ingredient-source link targets.",
);
{
  const sample = structuredClone(data);
  const production = {
    identity: "native-mill:wheat:flour",
    machineId: "Mill",
    ruleId: "Default_Wheat",
    triggerId: null,
    outputId: null,
    inputItemId: "(O)unused",
    inputPreserve: null,
    outputItemId: "(O)egg",
    outputPreserve: null,
    inputName: "原生小麦",
    outputName: "原生面粉",
    inputCount: 1,
    outputCount: 1,
    outputQualityId: "0",
    inputQualityIds: ["0"],
    minCount: 1,
    maxCount: 1,
    status: "exact",
  };
  sample.ingredientSources["(O)egg"] = [
    {
      id: "native-source:mill",
      kind: "machine",
      machineId: "Mill",
      production,
      outputVariants: [{ quality: 0, preserve: null }],
      shopId: null,
      contentPacks: ["V"],
      label: "原生磨坊",
      details: [{ id: "input", label: "投入", value: "原生小麦 × 1" }],
      sourceRefs: ["native:mill:Default_Wheat"],
    },
  ];
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const facet = application.itemFacet({ id: "(O)egg" }, conditions);
  const source = facet.acquisitions.find((value) => value.kind === "machine");
  assert.deepEqual(source.reference, { kind: "processing-device", id: "Mill" });
  assert.deepEqual(source.links, [
    { kind: "processing-device", id: "Mill", label: "原生磨坊" },
  ]);
  assert.doesNotThrow(
    () => Cells.facet(facet, "(O)egg"),
    "Related Mill links carry their identity directly, without an item-only reference override",
  );
  assert.doesNotThrow(() =>
    Cells.combine({ id: "(O)egg" }, [{ owner: "cooking", value: facet }]),
  );
  application.dispose();
}
console.log(
  "PASS: native Mill primary/source relation is valid under the strict public facet contract.",
);
// Explicit scene metadata supplies a role, not a claim of inventory eligibility
// or an inferred spawn route. Ordinary resources keep their own native ID.
{
  const sceneData = structuredClone(data);
  const scene = {
    kind: "stone-node",
    ruleId: "game.Object.IsBreakableStone",
    brief: "可用镐破坏的场景石头节点。",
    appearance: {
      methodIds: [],
      coverage: "not-assessed",
      summary: "出现地点和条件暂未收录。",
    },
    sourceRefs: ["evidence:game.object#IsBreakableStone"],
  };
  sceneData.ingredientItems.push(
    {
      id: "(O)343",
      name: "石头",
      description: "原生节点说明",
      contentPack: "V",
      nativeType: "Litter",
      nativeCategory: -999,
      sceneObject: scene,
      sourceRefs: ["native:343"],
    },
    {
      id: "(O)390",
      name: "石头",
      description: "背包资源说明",
      contentPack: "V",
      nativeType: "Basic",
      nativeCategory: -16,
      sceneObject: null,
      sourceRefs: ["native:390"],
    },
  );
  const application = Application.create({
    input: Fixtures.cooking(sceneData),
  });
  const description = application.describe({ id: "(O)343" });
  const facet = application.itemFacet({ id: "(O)343" }, Conditions.defaults());
  assert.equal(description.classification.primaryId, "world-object");
  assert.equal(description.brief, scene.brief);
  assert.equal(description.acquisition.semantic, "appear");
  assert.deepEqual(description.acquisition.methodIds, []);
  assert.equal(description.acquisition.coverage, "not-assessed");
  assert.equal(facet.item.id, "(O)343");
  assert.deepEqual(
    facet.sections.map((value) => value.id),
    ["scene-object", "scene-object-appearance"],
  );
  assert.equal(facet.sections[1].acquisitionStatus, "unknown");
  assert.equal(
    application.describe({ id: "(O)390" }).classification.primaryId,
    "resource",
  );
  assert.equal(
    application.describe({ id: "(O)390" }).acquisition.semantic,
    "acquire",
  );
  application.dispose();
  const Contract = require("../../web/pc/contracts/cooking.js");
  for (const mutate of [
    (value) => {
      delete value.ingredientItems[0].sceneObject;
    },
    (value) => {
      value.ingredientItems[0].sceneObject = { ...scene, kind: "trash" };
    },
    (value) => {
      value.ingredientItems[0].sceneObject = {
        ...scene,
        appearance: { ...scene.appearance, coverage: "known" },
      };
    },
    (value) => {
      value.ingredientItems[0].sceneObject = { ...scene, sourceRefs: [] };
    },
  ]) {
    const invalid = structuredClone(sceneData);
    mutate(invalid);
    assert.throws(() => Contract.validate(invalid), /scene/);
  }
  const missing = require("../helpers/current-cooking-facts.cjs").build(
    sceneData,
  );
  missing.itemFacts.items = missing.itemFacts.items.filter(
    (item) => item.id !== "(O)343",
  );
  assert.throws(() => Contract.validate(missing), /missing own facts/);
  const missingScene = require("../helpers/current-cooking-facts.cjs").build(
    sceneData,
  );
  missingScene.itemFacts.items.find((item) => item.id === "(O)343").scene =
    null;
  assert.throws(
    () => Contract.validate(missingScene),
    /scene\/own facts mismatch/,
  );
}
console.log(
  "PASS: C12 scene roles, appearance semantics, resource separation and strict current metadata.",
);
{
  const sample = structuredClone(data);
  const berry = sample.items[0];
  berry.variants[0].bearSalePrices = Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { 0: 30, 1: 30 },
    ]),
  );
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const off = Conditions.defaults();
  const on = Conditions.selectEvent(off, "bearKnowledge", true);
  const before = application.itemFacet({ id: berry.id }, off);
  const after = application.itemFacet({ id: berry.id }, on);
  assert.equal(
    before.sections
      .flatMap((section) => section.controls || [])
      .find((value) => value.id === "event:bearKnowledge").checked,
    false,
  );
  assert.equal(
    after.sections
      .flatMap((section) => section.controls || [])
      .find((value) => value.id === "event:bearKnowledge").checked,
    true,
  );
  assert.equal(
    before.sections.find((value) => value.id === "cooking-consumption").rows
      .values[0][3],
    10,
  );
  assert.equal(
    after.sections.find((value) => value.id === "cooking-consumption").rows
      .values[0][3],
    30,
  );
  assert(
    !application
      .itemFacet({ id: "(O)egg" }, off)
      .sections.flatMap((section) => section.controls || []).length,
  );
  application.dispose();
  const susan = structuredClone(data);
  const beer = structuredClone(susan.items[0]);
  beer.id = "(O)346";
  beer.recipeIds = [];
  beer.acquisitionIds = [];
  beer.variants = beer.variants.map((value, index) => ({
    ...value,
    id: "susan:variant:" + index,
  }));
  susan.items.push(beer);
  beer.variants[0].priceInput = {
    kind: "object-sale",
    itemId: beer.id,
    qualityId: "0",
    category: -26,
    rancherEligible: false,
  };
  susan.sources.push({ id: "SVE", label: "SVE" });
  susan.itemEventRules = { susan: susanItemEvents() };
  const prices = Application.create({ input: Fixtures.cooking(susan) });
  assert.equal(
    prices
      .itemFacet({ id: beer.id }, off)
      .sections.flatMap((section) => section.controls || [])
      .find((value) => value.id === "event:susan").checked,
    false,
  );
  assert.equal(
    prices
      .itemFacet({ id: beer.id }, Conditions.selectEvent(off, "susan", true))
      .sections.flatMap((section) => section.controls || [])
      .find((value) => value.id === "event:susan").checked,
    true,
  );
  assert(
    !prices
      .itemFacet({ id: "(O)b" }, off)
      .sections.flatMap((section) => section.controls || [])
      .some((value) => value.id === "event:susan"),
  );
  prices.dispose();
}
console.log(
  "PASS: event controls require native Susan price rules or explicit bear-price facts.",
);

{
  const sample = structuredClone(data);
  const native = (id, name, category) => ({
    id,
    name,
    description: "原生本体资料",
    contentPack: "V",
    nativeType: "Basic",
    nativeCategory: category,
    sceneObject: null,
    sourceRefs: ["fixture:object:" + id],
  });
  sample.ingredientItems.push(
    native("(O)908", "魔法鱼饵", -21),
    native("(O)909", "放射性矿石", -15),
    native("(O)684", "虫肉", -28),
    native("(O)858", "齐钻", 0),
  );
  const shop = (id, isRecipe, count, amount) => ({
    id,
    shopId: "QiGemShop",
    offerId: id,
    isRecipe,
    label: "齐先生商店",
    price: 0,
    currency: 4,
    currencyLabel: "齐钻",
    tradeItemId: "(O)858",
    tradeItemCount: amount,
    minCount: count,
    maxCount: count,
    stock: -1,
    quality: 0,
    preserve: null,
    supplyKind: "fixed",
    condition: "",
    contentPacks: ["V"],
    sourceRefs: ["fixture:shop:" + id],
  });
  sample.itemFacts.items.push({
    id: "(O)908",
    contentPack: "V",
    baseSalePrice: 1,
    effects: [
      {
        id: "native:magic-bait",
        title: "适用范围",
        facts: [
          {
            id: "ignore",
            label: "忽略常规限制",
            value: "季节、时间、天气",
            unit: null,
            itemId: null,
          },
        ],
        paragraphs: ["仍受地点和水深等条件限制。"],
        sourceRefs: ["fixture:effect"],
        scope: { requires: ["V"], excludes: [] },
      },
    ],
    crafting: [
      {
        id: "native:magic-bait:recipe",
        nativeRecipeId: "Magic Bait",
        outputCount: 5,
        ingredients: [
          {
            id: "native:material:909",
            itemIds: ["(O)909"],
            label: "放射性矿石",
            count: 1,
          },
          {
            id: "native:material:684",
            itemIds: ["(O)684"],
            label: "虫肉",
            count: 3,
          },
        ],
        learning: [],
        contentPacks: ["V"],
        sourceRefs: ["fixture:recipe"],
      },
    ],
    shops: [
      shop("native:magic-bait:offer", false, 20, 5),
      shop("native:magic-bait:recipe:offer", true, 1, 20),
    ],
    rewards: [],
    scene: null,
    sourceRefs: ["fixture:object:908"],
  });
  const app = Application.create({ input: Fixtures.cooking(sample) });
  const description = app.describe({ id: "(O)908" });
  const facet = app.itemFacet({ id: "(O)908" }, conditions);
  const recipe = facet.sections.find(
    (section) => section.nativeRecipeId === "Magic Bait",
  );
  const purchase = facet.acquisitions.find((source) => source.kind === "shop");
  assert.deepEqual(description.acquisition.methodIds.toSorted(), [
    "crafting",
    "purchase",
  ]);
  assert.equal(description.coreFacts, "domain");
  assert.equal(recipe.rows.values.length, 2);
  assert.deepEqual(recipe.rows.columnKinds, ["text", "number"]);
  assert.deepEqual(
    rowLinks(recipe).map((token) => token.reference.id),
    ["(O)909", "(O)684"],
  );
  assert.equal(Cells.cellText(purchase.cost), "5 × 齐钻");
  assert.equal(cellLinks(purchase.cost).length, 1);
  assert(Cells.cellText(purchase.quantity).includes("20"));
  assert(
    recipe.paragraphs.some((value) =>
      Cells.cellText(value).includes("20 × 齐钻"),
    ),
  );
  assert(
    !facet.sections.some((section) => section.id === "cooking-consumption"),
  );
  assert.equal(
    facet.sections.find((section) => section.id === "item-base-sale-price")
      .facts[0].value,
    1,
  );
  assert(
    !app
      .project(State.defaults(sample), conditions)
      .catalogue.ingredientItems.some((item) => item.id === "(O)908"),
    "Ordinary detail coverage is independent of cooking ingredient membership",
  );
  const invalid = structuredClone(sample);
  invalid.itemFacts.items = null;
  assert.throws(
    () => require("../../web/pc/contracts/cooking.js").validate(invalid),
    /Item facts/,
  );
  app.dispose();
}
console.log(
  "PASS: ordinary own facts, acquisition description, native " +
    "materials/recipe barter inline once, and coverage independent of " +
    "cooking ingredients.",
);

{
  const sample = structuredClone(data);
  const id = "(O)103";
  sample.ingredientItems.push({
    id,
    name: "原生古物",
    description: "古物说明",
    contentPack: "V",
    nativeType: "Arch",
    nativeCategory: 0,
    sceneObject: null,
    sourceRefs: ["native:artifact:103"],
  });
  sample.itemFacts.items.push({
    id,
    contentPack: "V",
    baseSalePrice: 11,
    effects: [],
    crafting: [],
    shops: [],
    rewards: [],
    scene: null,
    sourceRefs: ["native:artifact:103"],
  });
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const before = JSON.stringify(sample);
  const off = application.itemFacet({ id }, conditions, {
    events: { artifactGuide: false },
  });
  const on = application.itemFacet({ id }, conditions, {
    events: { artifactGuide: true },
  });
  const price = (result) =>
    result.sections.find((section) => section.id === "item-base-sale-price");
  assert.equal(price(off).facts[0].value, 11);
  assert.equal(price(on).facts[0].value, 33);
  assert.equal(price(off).controls[0].id, "event:artifactGuide");
  assert.equal(price(on).controls[0].checked, true);
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
}
console.log(
  "PASS: native Arch base price uses the existing public sale rule with " +
    "one local artifactGuide control and no input mutation.",
);
{
  const sample = structuredClone(data);
  const id = "(O)Cornucopia_Candles";
  const template = structuredClone(sample.items[0].variants[0]);
  sample.sources.push({ id: "AM", label: "工匠设备" });
  sample.ingredientItems.push(
    {
      id,
      name: "蜡烛模板",
      description: "当前原生加工物",
      contentPack: "AM",
      nativeType: "Basic",
      nativeCategory: -26,
      sceneObject: null,
      sourceRefs: ["native:candles"],
    },
    {
      id: "(O)309",
      name: "橡子",
      description: "原料",
      contentPack: "V",
      nativeType: "Basic",
      nativeCategory: -81,
      sceneObject: null,
      sourceRefs: ["native:309"],
    },
  );
  const variants = [
    ["(O)egg", 12],
    ["(O)309", 310],
  ].map(([preserve, price]) => ({
    ...structuredClone(template),
    id: JSON.stringify([id, "game-flavor", "machine", preserve, 0]),
    name: "蜡烛口味",
    label: "普通",
    qualityId: "0",
    qualitySource: null,
    contentPacks: ["AM", "V"],
    preservedItemId: preserve,
    flavorType: "machine",
    ruleId: "native:candles",
    ingredientItemIds: [preserve],
    sourceRefs: ["native:candles"],
    isEdible: false,
    energy: 0,
    health: 0,
    buffs: [],
    actions: [],
    price,
    priceInput: null,
    salePrices: Object.fromEntries(
      ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
        mode,
        { 0: price, 1: price },
      ]),
    ),
  }));
  sample.detailItems.push({
    id,
    name: "蜡烛模板",
    description: "当前原生加工物",
    isDrink: false,
    contentPack: "AM",
    kindId: "food",
    priceSource: "cooking",
    searchText: "蜡烛",
    variants,
    recipeIds: [],
    acquisitionIds: [],
    sourceRefs: ["native:candles"],
    labelSourceRefs: ["native:candles"],
  });
  sample.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
    sample,
  ).itemFacts;
  const app = Application.create({ input: Fixtures.cooking(sample) });
  for (const [preserve, price] of [
    ["(O)egg", 12],
    ["(O)309", 310],
  ]) {
    const result = app.itemFacet(
      { id, quality: 0, preserve },
      Conditions.defaults(),
    );
    const sale = result.sections.find(
      (value) => value.id === "cooking-detail-event-prices",
    );
    assert(
      sale,
      "Nonfood flavor has a price section without requiring an event control",
    );
    assert(
      !result.sections.some((value) => value.id === "cooking-consumption"),
    );
    assert.deepEqual(sale.priceItemIds, [id]);
    assert.deepEqual(sale.rows.columns, ["品质", "售价（g）"]);
    assert.deepEqual(sale.rows.columnKinds, ["enum", "number"]);
    assert.deepEqual(sale.rows.values, [["普通", price]]);
    assert.equal(
      sale.facts[0].value,
      preserve === "(O)309" ? "橡子" : "配置蛋中文",
    );
    assert.equal(sale.controls.length, 0);
  }
  app.dispose();
}
console.log(
  "PASS: nonfood machine flavors show one selected native price family, " +
    "without edible recovery fields or an artificial event requirement.",
);
// Native slot ownership and machine display grouping retain raw evidence while
// keeping one current material reference and one unresolved device region.
{
  const Contract = require("../../web/pc/contracts/cooking.js");
  for (const mutate of [
    (value) => {
      delete value.recipes[0].ingredients[0].requiredItemId;
    },
    (value) => {
      value.recipes[0].ingredients[0].requiredItemId = "(O)unused";
    },
    (value) => {
      delete value.acquisition[0].condition.inputRequirement;
    },
    (value) => {
      value.acquisition[0].condition.inputRequirement = {
        itemId: null,
        tags: [1],
      };
    },
  ]) {
    const invalid = structuredClone(data);
    mutate(invalid);
    assert.throws(() => Contract.validate(invalid));
  }
  const sample = structuredClone(data);
  const source = sample.acquisition[0];
  const duplicate = structuredClone(source);
  duplicate.id = "native-machine-alias";
  duplicate.label = "另一显示名称";
  duplicate.ingredients[0].label = "翻译别名";
  sample.acquisition.push(duplicate);
  sample.items[0].acquisitionIds.push(duplicate.id);
  const first = Application.create({ input: Fixtures.cooking(sample) });
  const same = first.itemFacet({ id: a.id }, conditions);
  assert.equal(
    same.sections.filter((section) =>
      section.id.startsWith("cooking-acquisition:"),
    ).length,
    1,
    "Equal resolved native cases share one device chapter despite differing record and display identities",
  );
  assert.equal(sample.acquisition.length, 2);
  first.dispose();
  duplicate.condition.machineCases[0].conditions = ["SEASON winter"];
  const conditional = Application.create({ input: Fixtures.cooking(sample) });
  const different = conditional.itemFacet({ id: a.id }, conditions);
  assert.equal(
    different.sections.filter((section) =>
      section.id.startsWith("cooking-acquisition:"),
    ).length,
    2,
    "Different native conditions are never collapsed by equal paragraphs",
  );
  conditional.dispose();
  const pendingData = structuredClone(data);
  pendingData.acquisition = [];
  pendingData.items[0].acquisitionIds = [];
  for (const [id, quality] of [
    ["native:pending-a", 4],
    ["native:pending-alias", 4],
    ["native:pending-b", 2],
  ]) {
    const pending = structuredClone(source);
    pending.id = id;
    pending.variantIds = [];
    pending.condition.inputRequirement = { itemId: "(O)egg", tags: [] };
    pending.condition.output = {
      CopyQuality: false,
      Quality: 2,
      PreserveId: null,
    };
    pending.condition.machineCases[0].status = "unresolved";
    pending.ingredients[0].qualityIds = [quality];
    pending.condition.extraInputRequirements = [];
    pendingData.acquisition.push(pending);
    pendingData.items[0].acquisitionIds.push(id);
  }
  const application = Application.create({
    input: Fixtures.cooking(pendingData),
  });
  const facet = application.itemFacet({ id: a.id }, conditions);
  const pending = facet.sections.filter((section) =>
    section.id.startsWith("cooking-pending-machine:"),
  );
  assert.equal(pending.length, 1);
  assert.equal(
    pending[0].rows.values.length,
    2,
    "Different native input quality requirements remain separate concise rows",
  );
  assert.equal(
    rowLinks(pending[0]).length,
    2,
    "Each exact native material appears only once per distinct requirement row",
  );
  assert.equal(pendingData.acquisition.length, 3);
  application.dispose();
  const spray = structuredClone(data);
  const musk = item("(O)879", "怪兽香水", [effect("24", 0)]);
  spray.items.push(musk);
  const sprayed = Application.create({ input: Fixtures.cooking(spray) });
  const sprayFacet = sprayed.itemFacet({ id: musk.id }, conditions);
  assert(
    !sprayFacet.sections.some(
      (section) => section.id === "cooking-consumption",
    ),
  );
  assert.deepEqual(
    sprayFacet.sections.find(
      (section) => section.id === "cooking-detail-event-prices",
    ).rows.columns,
    ["品质", "售价（g）"],
  );
  sprayed.dispose();
}
console.log(
  "PASS: current native slot contract, no category candidate cloud, " +
    "semantic ready/pending machine grouping and sprayed-item price-only " +
    "presentation.",
);
// Development-source regression for the C1 actual-bundle failure. The same
// native generic variant is shared with animal and fish owners; its display
// label follows the common quality/flavor convention, never the item title.
{
  const sample = structuredClone(data);
  const id = "(O)107";
  const qualityIds = [0, 1, 2, 4];
  const labels = ["普通", "银星", "金星", "铱星"];
  const native = {
    id,
    name: "恐龙蛋",
    description: "原生恐龙蛋说明",
    contentPack: "V",
    nativeType: "Basic",
    nativeCategory: -18,
    sceneObject: null,
    sourceRefs: ["native:object:107"],
  };
  sample.sources.push({ id: "SVE", label: "SVE" });
  sample.ingredientItems.push(native);
  const variants = qualityIds.map((quality, index) => ({
    id: JSON.stringify(["item-variant", id, quality, null]),
    qualityId: String(quality),
    qualitySource:
      quality === 0
        ? null
        : {
            ruleId: "game.Object.obtainable-quality",
            qualityId: String(quality),
            sourceRefs: ["native:animal:quality"],
          },
    label: labels[index],
    name: native.name,
    contentPacks: ["V", "SVE"],
    sourceRefs: ["native:107"],
    isEdible: false,
    priceInput: null,
    price: [350, 437, 525, 700][index],
    salePrices: Object.fromEntries(
      ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
        mode,
        { 0: [350, 437, 525, 700][index], 1: [350, 437, 525, 700][index] },
      ]),
    ),
    energy: 0,
    health: 0,
    buffs: [],
    actions: [],
  }));
  sample.detailEventRules = {
    events: [
      {
        id: "morganAnimalGoods",
        nativeEventId: "5978939",
        playerScope: "any-player",
        label: "摩根畜产品奖励",
        description: "独立身份回归",
        itemIds: [id],
        sourceRefs: ["native:morgan:24"],
      },
    ],
    items: [
      {
        id,
        eventIds: ["morganAnimalGoods"],
        variantOverrides: [false, true].map((enabled) => ({
          when: { morganAnimalGoods: enabled },
          name: native.name,
          description: native.description,
          variants: structuredClone(variants),
          sourceRefs: ["native:object:107"],
        })),
      },
    ],
  };
  const application = Application.create({ input: Fixtures.cooking(sample) });
  const cooking = application.itemFacet(
    { id, quality: 0, preserve: null },
    Conditions.defaults(),
  );
  const common = {
    id,
    name: native.name,
    description: native.description,
    contentPack: "V",
    sourceLabel: "原版",
  };
  const catalogue = qualityIds.map((quality, index) => ({
    id: variants[index].id,
    label: labels[index],
    flavorLabel: "原味",
    quality,
    preserve: null,
  }));
  const animals = {
    status: "ready",
    item: common,
    variants: catalogue,
    selectedVariantId: catalogue[0].id,
    sections: [],
  };
  const fish = { ...animals, variants: catalogue.slice(0, 1) };
  const result = Cells.combine({ id, quality: 0, preserve: null }, [
    { owner: "cooking", value: cooking },
    { owner: "animals", value: animals },
    { owner: "fish", value: fish },
  ]);
  assert.equal(result.status, "ready");
  assert.deepEqual(cooking.variants, catalogue);
  assert.equal(result.variants.length, 4);
  assert.equal(result.selectedVariantId, catalogue[0].id);
  assert(
    result.sections.some(
      (section) => section.id === "cooking:cooking-detail-event-prices",
    ),
  );
  application.dispose();
}
console.log(
  "PASS: development-source C1 dinosaur-egg generic variant labels merge with animal and fish owners.",
);

{
  const facts = structuredClone(data);
  const rule = susanItemEvents();
  const template = structuredClone(facts.items[0].variants[0]);
  const prices = { 0: 400, 1: 500, 2: 600, 4: 800 };
  const wine = {
    ...structuredClone(facts.items[0]),
    id: "(O)348",
    name: "果酒",
    description: "原味果酒",
    isDrink: true,
    kindId: "drink",
    contentPack: "V",
    recipeIds: [],
    acquisitionIds: [],
    variants: rule.consumption[0].variants.map((entry) => ({
      ...structuredClone(template),
      id: entry.variantId,
      name: "果酒",
      qualityId: entry.qualityId,
      qualitySource:
        entry.qualityId === "0"
          ? null
          : {
              ruleId: "game.Object.obtainable-quality",
              qualityId: entry.qualityId,
              sourceRefs: ["native:Cask-qualities"],
            },
      ...entry.base,
      price: prices[entry.qualityId],
      priceInput: null,
      salePrices: Object.fromEntries(
        ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
          mode,
          { 0: prices[entry.qualityId], 1: prices[entry.qualityId] },
        ]),
      ),
    })),
  };
  wine.variants.push({
    ...structuredClone(wine.variants[0]),
    id: "native:ancient-fruit-wine",
    name: "上古水果果酒",
    preservedItemId: "(O)454",
    energy: 138,
    health: 62,
  });
  facts.items.push(wine);
  if (!facts.sources.some((source) => source.id === "SVE")) {
    facts.sources.push({ id: "SVE", label: "SVE" });
  }
  facts.itemEventRules = { susan: rule };
  for (const [id, name] of [
    ["(O)348", "果酒"],
    ["(O)454", "上古水果"],
  ]) {
    if (!facts.ingredientItems.some((item) => item.id === id)) {
      facts.ingredientItems.push({
        id,
        name,
        description: name,
        contentPack: "V",
        nativeType: "Basic",
        nativeCategory: -26,
        sceneObject: null,
        sourceRefs: ["native:Data/Objects/" + id],
      });
    }
  }
  const app = Application.create({ input: Fixtures.cooking(facts) });
  const global = Conditions.defaults();
  const snapshot = JSON.stringify({ facts, global });
  const EventModel = require("../../web/pc/features/cooking/model.js");
  const preview = require("../../web/pc/features/items/model.js").preview;
  for (const active of [false, true]) {
    for (const entry of rule.consumption[0].variants) {
      const local = { ...preview(), events: { susan: active } };
      const reference = {
        id: wine.id,
        quality: Number(entry.qualityId),
        preserve: null,
      };
      const facet = app.itemFacet(reference, global, local);
      const consumption = facet.sections.find(
        (section) => section.id === "cooking-consumption",
      );
      assert.deepEqual(
        consumption.rows.values.map((row) => row.slice(1, 3)),
        rule.consumption[0].variants.map((value) => [
          value[active ? "active" : "base"].energy,
          value[active ? "active" : "base"].health,
        ]),
      );
      assert.equal(
        consumption.controls.find((control) => control.id === "event:susan")
          .checked,
        active,
      );
      assert.equal(consumption.controls[0].label, "苏珊发酵法");
      assert.equal(Object.hasOwn(facet, "controls"), false);
      const eventData = EventModel.withEvents(
        require("../helpers/current-cooking-facts.cjs").build(facts),
        { susan: active },
      );
      const eventVariant = eventData.items
        .find((item) => item.id === wine.id)
        .variants.find((value) => value.id === entry.variantId);
      assert.equal(
        eventVariant.energy,
        entry[active ? "active" : "base"].energy,
      );
    }
  }
  assert.equal(
    app
      .itemFacet({ id: wine.id, quality: 0, preserve: null }, undefined, {
        ...preview(),
        events: { susan: true },
      })
      .sections.find((section) => section.id === "cooking-consumption").rows
      .values[0][1],
    150,
    "Local event also applies with the explicit input context default snapshot",
  );
  const flavored = app.itemFacet(
    { id: wine.id, quality: 0, preserve: "(O)454" },
    global,
    { ...preview(), events: { susan: true } },
  );
  const consumption = flavored.sections.find(
    (section) => section.id === "cooking-consumption",
  );
  assert.deepEqual(consumption.rows.values[0].slice(1, 3), [138, 62]);
  assert.equal(consumption.controls.length, 0);
  assert.throws(
    () => app.itemFacet({ id: wine.id, quality: 3, preserve: null }, global),
    /Invalid explicit item variant/,
  );
  assert.equal(
    app
      .itemFacet({ id: wine.id, variantId: "unrecorded" }, global)
      .sections.flatMap((section) => section.controls || []).length,
    0,
  );
  const entries = app.entries();
  assert.equal(
    new Set(entries.map((entry) => JSON.stringify(entry.nativeReference))).size,
    entries.length,
  );
  assert(entries.some((entry) => entry.nativeReference.id === wine.id));
  assert(
    entries.every(
      (entry) => entry.owner === "cooking" && entry.status === "ready",
    ),
  );
  assert.equal(JSON.stringify({ facts, global }), snapshot);
  for (const mutate of [
    (value) => delete value.profile,
    (value) => (value.itemEventRules.susan.playerScope = "current-player"),
    (value) => (value.itemEventRules.susan.consumption[0].preserve = "(O)454"),
    (value) => value.itemEventRules.susan.consumption[0].variants.pop(),
    (value) =>
      (value.itemEventRules.susan.consumption[0].variants[0].variantId =
        "wrong"),
    (value) =>
      (value.itemEventRules.susan.consumption[0].variants[0].active.energy = 1.5),
    (value) => (value.eventPriceRules = {}),
  ]) {
    const bad = structuredClone(facts);
    mutate(bad);
    assert.throws(() => Contract.validate(bad));
  }
  app.dispose();
  console.log(
    "PASS: C12 native plain-wine four-quality event states, separate " +
      "preserved flavor, direct local preview, strict obsolete/scope " +
      "rejection and current cooking entries.",
  );
}
