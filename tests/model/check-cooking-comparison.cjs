// Independent native-variant examples for the public cooking comparison API.
const susanItemEvents = require("../fixtures/cooking-item-events.cjs");
("use strict");
const assert = require("node:assert/strict");
const Fixtures = require("../helpers/effective-domain-inputs.cjs");
const Application = require("../../web/pc/features/cooking/application.js");
const State = require("../../web/pc/features/cooking/state.js");
const Model = require("../../web/pc/features/cooking/model.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const copy = (value) => JSON.parse(JSON.stringify(value));
const buff = (
  id,
  attributes,
  duration = 42000,
  kind = "ordinary",
  regen = { healthPerSecond: 0, energyPerSecond: 0 },
) => ({
  id,
  effectInstanceId: JSON.stringify([
    "comparison-fixture",
    id,
    attributes,
    duration,
  ]),
  label: "显示效果",
  kind,
  attributes,
  duration: { kind: "timed", milliseconds: duration },
  regen,
  sourceRefs: ["independent-comparison-fixture"],
});
const salePrices = (price) =>
  Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { 0: price, 1: price },
    ]),
  );
const variant = (id, buffs, price = 10) => ({
  id,
  qualityId: "0",
  qualitySource: null,
  label: "普通",
  contentPacks: ["V"],
  price,
  salePrices: salePrices(price),
  priceInput: null,
  energy: 5,
  health: 2,
  buffs,
  actions: [],
  sourceRefs: ["independent-comparison-fixture"],
});
const item = (id, variants, contentPack = "V") => ({
  id,
  name: "同名料理",
  description: "明确来源描述",
  contentPack,
  kindId: "food",
  isDrink: false,
  searchText: "同名料理",
  variants,
  recipeIds: [],
  acquisitionIds: [],
  sourceRefs: ["independent-comparison-fixture"],
});
const alpha = item("(O)fixture-alpha", [
  variant("(O)fixture-alpha|q0", [buff("food", { Attack: 1 })]),
  {
    ...variant("(O)fixture-alpha|q2", [buff("food", { Attack: 2 }, 84000)], 20),
    qualityId: "2",
    qualitySource: {
      ruleId: "game.CraftingPage.qi-seasoning",
      ingredientItemId: "(O)917",
      ingredientCount: 1,
      countUnit: "craft",
    },
    label: "金星",
  },
  {
    ...variant(
      "(O)fixture-alpha|native-flavor",
      [buff("food", { Attack: 3 })],
      15,
    ),
    name: "同名料理",
  },
]);
const beta = item("(O)fixture-beta", [
  variant("(O)fixture-beta|q0", [buff("food", { Attack: 4 })], 30),
]);
const hidden = item(
  "(O)fixture-hidden",
  [variant("(O)fixture-hidden|q0", [buff("food", { Attack: 5 })], 40)],
  "CR",
);
const beer = item("(O)346", [variant("(O)346|q0", [], 200)]);
beer.kindId = "drink";
beer.isDrink = true;
beer.variants[0].priceInput = {
  kind: "object-sale",
  itemId: beer.id,
  category: -26,
  qualityId: "0",
  rancherEligible: false,
};
alpha.recipeIds = ["native:alpha-recipe"];
const data = {
  itemFacts: { items: [] },
  internalItems: [],
  detailItems: [],
  detailEventRules: { events: [], items: [] },
  itemEventRules: { susan: susanItemEvents() },
  profile: "modded",
  source: { version: "independent-comparison-fixture" },
  sources: [
    { id: "V", label: "原版" },
    { id: "CR", label: "料理来源" },
    { id: "SVE", label: "事件来源" },
  ],
  kinds: [
    { id: "food", label: "食物" },
    { id: "drink", label: "饮品" },
  ],
  attributes: [
    { id: "Attack", label: "攻击", unit: "point" },
    { id: "Speed", label: "速度", unit: "point" },
    {
      id: "AttackMultiplier",
      label: "伤害倍率加成",
      unit: "multiplier-addition",
    },
  ],
  labels: {
    healthRegen: "每秒生命",
    energyRegen: "每秒体力",
    qualities: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" },
  },
  items: [alpha, beta, hidden, beer],
  ingredientItems: [
    {
      id: "(O)egg",
      name: "同名原料",
      description: "原生蛋原料",
      contentPack: "V",
      nativeType: null,
      nativeCategory: null,
      sceneObject: null,
      sourceRefs: ["independent-native-ingredient"],
    },
    {
      id: "(O)917",
      name: "调味料",
      description: "原生调味料",
      contentPack: "V",
      nativeType: null,
      nativeCategory: null,
      sceneObject: null,
      sourceRefs: ["independent-native-ingredient"],
    },
  ],
  ingredientSourcePacks: ["V", "CR", "SVE"],
  ingredientSources: { "(O)egg": [], "(O)917": [] },
  recipes: [
    {
      id: alpha.recipeIds[0],
      outputItemId: alpha.id,
      variantIds: alpha.variants.map((value) => value.id),
      outputCount: 1,
      isValid: true,
      missingIngredients: [],
      ingredients: [
        {
          predicateId: "native:egg",
          label: "同名原料",
          count: 1,
          requiredItemId: "(O)egg",
          candidateItemIds: ["(O)egg"],
        },
      ],
      unlockIds: [],
      sourceRefs: ["independent-native-recipe"],
    },
  ],
  unlocks: [],
  acquisition: [],
  issues: [],
};
data.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
  data,
).itemFacts;
const canonical = JSON.stringify(data);
const global = Conditions.defaults();
const input = Fixtures.cooking(data);
const app = Application.create({ input });
const defaults = State.defaults(data);
const preferences = State.patch(data, defaults, {
  recipe: { ingredientId: "(O)egg" },
  sorts: { catalogue: ["price", -1] },
  columns: { catalogue: ["price", "name"] },
  visibleColumns: { catalogue: ["name", "price"] },
});
const saved = JSON.stringify(preferences);
const selection = () => app.comparison(preferences, global);
const action = (action, variantId, enabled) =>
  app.changeComparison({
    action,
    ...(variantId !== undefined ? { variantId } : {}),
    ...(enabled !== undefined ? { enabled } : {}),
  });
const selectedIds = [
  ...alpha.variants.map((value) => value.id),
  beta.variants[0].id,
];

assert.equal(defaults.schemaVersion, 8);
assert.equal(Object.hasOwn(defaults, "comparison"), false);
assert.equal(selection().selectedIds.length, 0);
assert.equal(selection().limit, 4);
assert.equal(selection().canCompare, false);
assert.deepEqual(action("start"), { status: "not-enough" });
assert.deepEqual(action("add", "同名料理"), { status: "not-found" });
assert.deepEqual(
  action("add", alpha.id),
  { status: "not-found" },
  "An item ID does not substitute for a variant ID",
);
for (const id of selectedIds) {
  assert.deepEqual(action("add", id), { status: "success" });
}
assert.deepEqual(selection().selectedIds, selectedIds);
assert.equal(
  selection().items.filter((value) => value.name === "同名料理").length,
  3,
  "Same display names, qualities and native flavors retain independent identities",
);
assert.deepEqual(action("add", selectedIds[0]), { status: "already-selected" });
assert.deepEqual(action("add", hidden.variants[0].id), { status: "limit" });
assert.equal(selection().selectedIds.length, 4);
for (const value of [undefined, null, "", 0]) {
  assert.throws(
    () => app.changeComparison({ action: "add", variantId: value }),
    /Native cooking variant ID/,
  );
}
assert.throws(() => action("invented"), /comparison action/);
assert.throws(() => action("highlight", undefined, "true"), /boolean/);
const frozen = selection();
assert(
  Object.isFrozen(frozen) &&
    Object.isFrozen(frozen.selectedIds) &&
    Object.isFrozen(frozen.items) &&
    frozen.items.every(Object.isFrozen),
);
assert.equal(Object.hasOwn(preferences, "comparison"), false);
const browsing = app.project(preferences, global);
assert.equal(browsing.rows.length, 6);
assert.equal(browsing.ingredientRows.length, 3);
action("start");
const comparing = app.project(preferences, global);
assert.deepEqual(
  comparing.rows.map((row) => row.variant.id),
  [selectedIds[3], selectedIds[1], selectedIds[2], selectedIds[0]],
  "Comparison retains numeric table ordering",
);
assert.strictEqual(
  comparing.ingredientRows,
  browsing.ingredientRows,
  "Catalogue comparison does not replace ingredient results",
);
assert.equal(JSON.stringify(preferences), saved);
const blocked = State.patch(data, preferences, {
  filters: {
    sources: [],
    kinds: [],
    buffMode: "none",
    attributeIds: [],
    search: "绝无匹配",
  },
});
const blockedSaved = JSON.stringify(blocked);
assert.equal(
  app.project(blocked, global).rows.length,
  4,
  "Active catalogue comparison uses complete current facts despite browse filters",
);
assert.deepEqual(
  app.project(blocked, global).ingredientRows,
  [],
  "Ingredient lookup continues using the real browse filters",
);
action("highlight", undefined, true);
const different = app.comparison(blocked, global);
assert(different.highlightDifferences);
assert(
  different.differingColumnIds.includes("price") &&
    different.differingColumnIds.includes("attr:Attack"),
);
assert(!different.differingColumnIds.includes("name"));
action("stop");
assert.deepEqual(app.project(blocked, global).rows, []);
assert.deepEqual(app.comparison(blocked, global).differingColumnIds, []);
assert.equal(JSON.stringify(blocked), blockedSaved);
action("start");
app.endComparison();
assert.equal(selection().active, false);
assert.deepEqual(selection().selectedIds, selectedIds);
assert.equal(selection().highlightDifferences, true);
action("start");
for (const id of selectedIds.slice(0, 3)) {
  action("remove", id);
}
assert.equal(selection().active, false);
assert.deepEqual(selection().selectedIds, [selectedIds[3]]);
assert.equal(selection().canCompare, false);
assert.deepEqual(action("start"), { status: "not-enough" });
action("remove", selectedIds[3]);
assert.deepEqual(selection().items, []);
action("clear");
assert.equal(selection().highlightDifferences, false);
assert.deepEqual(selection().selectedIds, []);

// Global conditions still recalculate the selected variants from native facts.
for (const id of [alpha.variants[0].id, beer.variants[0].id]) {
  action("add", id);
}
action("start");
action("highlight", undefined, true);
const susan = Conditions.selectEvent(global, "susan", true);
const artisan = Conditions.selectProfession(
  Conditions.selectProfession(susan, "farming", 5, "1"),
  "farming",
  10,
  "4",
);
const price = (conditions, id) =>
  app.project(preferences, conditions).rows.find((row) => row.variant.id === id)
    .price;
assert.equal(price(global, beer.variants[0].id), 200);
assert.equal(price(susan, beer.variants[0].id), 300);
assert.equal(price(artisan, beer.variants[0].id), 420);
assert(
  app.comparison(preferences, artisan).differingColumnIds.includes("price"),
);
assert.equal(price(global, beer.variants[0].id), 200);
assert.deepEqual(selection().selectedIds, [
  alpha.variants[0].id,
  beer.variants[0].id,
]);
assert.equal(JSON.stringify(preferences), saved);
const partial = Application.create({ input: Fixtures.cooking(data, []) });
assert.equal(
  partial.changeComparison({ action: "add", variantId: hidden.variants[0].id })
    .status,
  "not-found",
);
assert.deepEqual(partial.comparison(defaults, global).selectedIds, []);
for (const id of [alpha.variants[0].id, beer.variants[0].id]) {
  partial.changeComparison({ action: "add", variantId: id });
}
partial.changeComparison({ action: "start" });
assert.equal(
  partial
    .project(preferences, susan)
    .rows.find((row) => row.variant.id === beer.variants[0].id).price,
  200,
  "A hidden event source does not change selected base facts",
);
partial.dispose();
const fresh = Application.create({ input });
assert.deepEqual(
  fresh.comparison(preferences, global).selectedIds,
  [],
  "Comparison never leaks into another application or saved preferences",
);
fresh.dispose();

// Difference signatures consume raw structured facts, never rendered names.
const definitions = State.columnDefinitions(data, "catalogue");
const base = Model.row(data, alpha, alpha.variants[0].id);
const same = copy(base);
same.id = "different native row";
same.variant.id = "different native variant";
same.name = "改名";
same.sourceLabel = "改来源";
same.recipes = "改配方";
same.acquisition = "改获取";
same.notes = "改备注";
same.effectSummary = "改翻译";
same.effectGroups[0].label = "改效果翻译";
assert.deepEqual(
  Model.comparisonDifferences([base, same], definitions),
  [],
  "Presentation changes alone are not property differences",
);
assert.deepEqual(Model.comparisonDifferences([base], definitions), []);
const change = (update, expected) => {
  const other = copy(base);
  update(other);
  assert.deepEqual(
    Model.comparisonDifferences([base, other], definitions),
    expected,
  );
};
assert.equal(
  definitions.find((column) => column.id === "attr:Attack").unit,
  "point",
);
assert.equal(
  definitions.find((column) => column.id === "regenHealth").unit,
  "health/s",
);
assert.equal(
  definitions.find((column) => column.id === "ordinaryDuration").unit,
  "ms",
);
assert.equal(
  definitions.find((column) => column.id === "attr:AttackMultiplier").unit,
  "multiplier-addition",
);
change((row) => (row.attributes.Attack = 1.00001), ["attr:Attack"]);
change(
  (row) => (row.attributes.AttackMultiplier = 0.05),
  ["attr:AttackMultiplier"],
);
change((row) => (row.regen.healthPerSecond = 0.005), ["regenHealth"]);
change((row) => (row.kindLabel = "改类型显示"), []);
change((row) => (row.kindId = "drink"), ["kind"]);
change(
  (row) => (row.effectGroups[0].id = "native-special-effect"),
  ["effects"],
);
change(
  (row) =>
    (row.actions = [{ kind: "remove-buff", buffId: "25", label: "仅显示" }]),
  ["effects"],
);
change(
  (row) => (row.actions = [{ kind: "restore-full", resource: "health" }]),
  ["effects", "health"],
);
const specialRow = copy(base);
specialRow.specialEffects = [
  {
    id: "native:regeneration",
    attributes: { Attack: 1 },
    regen: { healthPerSecond: 1, energyPerSecond: 0 },
    duration: { kind: "timed", milliseconds: 42000 },
    label: "原名",
  },
];
const specialSame = copy(specialRow);
specialSame.specialEffects[0].label = "另一种翻译";
assert.deepEqual(
  Model.comparisonDifferences([specialRow, specialSame], definitions),
  [],
);
specialSame.specialEffects[0].duration.milliseconds = 84000;
assert.deepEqual(
  Model.comparisonDifferences([specialRow, specialSame], definitions),
  ["effects"],
);
specialSame.specialEffects[0].duration = copy(
  specialRow.specialEffects[0].duration,
);
specialSame.specialEffects[0].id = "native:other-effect";
assert.deepEqual(
  Model.comparisonDifferences([specialRow, specialSame], definitions),
  ["effects"],
);
const maximumRow = copy(base);
maximumRow.actions = [
  { kind: "increase-maximum", resource: "energy", amount: 34, permanent: true },
];
for (const field of ["amount", "permanent"]) {
  const other = copy(maximumRow);
  other.actions[0][field] = field === "amount" ? 35 : false;
  assert.deepEqual(
    Model.comparisonDifferences([maximumRow, other], definitions),
    ["effects"],
    "Permanent maximum changes compare by native amount and persistence",
  );
}
const multi = copy(base);
multi.ordinaryDuration = null;
multi.durationStatus = "multiple";
multi.ordinaryDurations = [
  {
    buffId: "food",
    sourceName: "甲",
    duration: { kind: "timed", milliseconds: 42000 },
  },
  {
    buffId: "drink",
    sourceName: "乙",
    duration: { kind: "timed", milliseconds: 84000 },
  },
];
const otherMulti = copy(multi);
otherMulti.ordinaryDurations.reverse();
otherMulti.ordinaryDurations.forEach(
  (value) => (value.sourceName = "另一个显示名"),
);
assert.deepEqual(
  Model.comparisonDifferences([multi, otherMulti], definitions),
  [],
);
otherMulti.ordinaryDurations[0].duration.milliseconds = 126000;
assert.deepEqual(
  Model.comparisonDifferences([multi, otherMulti], definitions),
  ["ordinaryDuration"],
  "Distinct multiple durations compare even when both scalar durations are null",
);
assert.equal(
  JSON.stringify(data),
  canonical,
  "Comparison actions, projection and difference checks never mutate canonical data",
);
assert.equal(JSON.stringify(preferences), saved);
app.dispose();
for (const callback of [
  () => app.project(preferences, global),
  () => app.comparison(preferences, global),
  () => app.changeComparison({ action: "clear" }),
  () => app.endComparison(),
]) {
  assert.throws(callback, /disposed/);
}
console.log(
  "PASS: cooking native-variant comparison limits, independent " +
    "quality/flavor identity, temporary lifecycle, unchanged ingredient " +
    "filters/preferences, complete current facts and global repricing, raw " +
    "typed differences and multiple-duration signatures.",
);
