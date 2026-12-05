const Fixtures = require("../helpers/effective-domain-inputs.cjs");
// Independent rule examples and explicit product expectations; no DOM or storage in Model.
("use strict");
const assert = require("node:assert/strict");
const M = require("../../web/pc/features/cooking/model.js");
const S = require("../../web/pc/features/cooking/state.js");
const Storage = require("../../web/pc/features/cooking/storage.js");
const Contract = require("../../web/pc/contracts/cooking.js");
const GlobalConditions = require("../../web/pc/contracts/global-conditions.js");
const Medication = require("../helpers/cooking-medications.cjs");
const copy = (value) => JSON.parse(JSON.stringify(value));
const sourceMap = (data) => (
  (data.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
    data,
  ).itemFacts),
  (data.ingredientSourcePacks = ["V", "CR"]),
  (data.ingredientSources = Object.fromEntries(
    Contract.ingredientIds(data).map((id) => [
      id,
      data.ingredientSources?.[id] || [],
    ]),
  )),
  data
);
const b = (
  id,
  attributes,
  duration = 1000,
  regen = { healthPerSecond: 0, energyPerSecond: 0 },
  kind = "ordinary",
) => ({
  id,
  effectInstanceId: JSON.stringify(["fixture-rule", id, attributes, duration]),
  label: "配置文本 " + id,
  kind,
  attributes,
  duration: { kind: "timed", milliseconds: duration },
  regen,
  sourceRefs: ["independent-game-rule"],
});
const prices = (value) =>
  Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { 0: value, 1: value },
    ]),
  );
const item = (id, buffs = [], extra = {}) => ({
  id,
  name: "相同中文",
  description: "来源原文",
  contentPack: "V",
  kindId: "food",
  isDrink: false,
  searchText: "相同中文 " + id,
  variants: [
    {
      id: id + "|quality:0",
      qualityId: "0",
      qualitySource: null,
      label: "普通",
      contentPacks: ["V"],
      price: 10,
      salePrices: prices(10),
      priceInput: null,
      energy: 5,
      health: 2,
      buffs,
      actions: [],
      sourceRefs: ["fixture"],
    },
  ],
  recipeIds: [],
  acquisitionIds: [],
  sourceRefs: ["fixture"],
  ...extra,
});
const food = item("(O)food", [b("food", { Attack: 5, Speed: 2 }, 600000)]);
const weak = item("(O)weak", [b("food", { Attack: 1 }, 10000)]);
const drink = item("(O)drink", [b("drink", { Speed: 1 }, 300000)], {
  kindId: "drink",
  isDrink: true,
});
const regen = item(
  "(O)regen",
  [
    b("drink", { Attack: 3 }, 120000, {
      healthPerSecond: 2,
      energyPerSecond: 1,
    }),
  ],
  { kindId: "medicine", isDrink: true },
);
const coffee = item("(O)coffee", [b("drink", { Speed: 1 }, 90000)], {
  kindId: "drink",
  isDrink: true,
});
const ink = item("(O)ink", [
  b("food", { Attack: 3 }, 120000),
  b("28", {}, 240000, undefined, "special"),
]);
const negative = item("(O)negative", [
  b("17", { Speed: -1 }, 5000, undefined, "special"),
]);
const independent = item("(O)custom", [
  b("custom-skill", { Attack: 2 }, 20000),
]);
const empty = item("(O)empty");
const double = item("(O)double", [
  b("food", { Attack: 9 }, 100000),
  b("food", { Speed: 3 }, 40000),
]);
const garlic = item("(O)772", [b("23", {}, 600000, undefined, "special")]);
const musk = item("(O)879", [b("24", {}, 600000, undefined, "special")]);
const warp = item("(O)return", [], {
  kindId: "medicine",
  variants: [
    {
      ...empty.variants[0],
      id: "(O)return|quality:0",
      actions: [
        {
          id: "sns:return",
          kind: "warp",
          destinationId: "Farm",
          label: "配置传送文字",
          condition: null,
          sourceRefs: ["fixture"],
        },
      ],
    },
  ],
});
const full = item("(O)773", [], {
  variants: [
    {
      ...empty.variants[0],
      id: "(O)773|quality:0",
      health: null,
      actions: [
        {
          id: "base:full-health",
          kind: "restore-full",
          resource: "health",
          label: "游戏原文",
          condition: null,
          sourceRefs: ["fixture"],
        },
      ],
    },
  ],
});
const ginger = item("(O)ginger", [], {
  variants: [
    {
      ...empty.variants[0],
      id: "(O)ginger|quality:0",
      actions: [
        {
          id: "base:ginger",
          kind: "remove-buff",
          buffId: "25",
          label: "游戏原文",
          condition: null,
          sourceRefs: ["fixture"],
        },
      ],
    },
  ],
});
const sick = item("(O)sick", [b("25", {}, 10000, undefined, "special")]);
const hidden = item("(O)hidden", [b("food", { Speed: 7 }, 6000)], {
  contentPack: "CR",
});
const a = item("(O)a");
const c = item("(O)c");
const recipe = (id, output, ingredients, extra = {}) => ({
  id,
  outputItemId: output.id,
  variantIds: output.variants.map((facts) => facts.id),
  outputCount: 3,
  ingredients,
  isValid: true,
  missingIngredients: [],
  unlockIds: [],
  sourceRefs: ["fixture"],
  ...extra,
});
const egg = {
  predicateId: "category:-5",
  count: 2,
  label: "配置规范蛋",
  requiredItemId: null,
  candidateItemIds: ["(O)egg"],
};
const data = {
  itemFacts: { items: [] },
  internalItems: [],
  detailItems: [],
  detailEventRules: { events: [], items: [] },
  itemEventRules: {},
  profile: "modded",
  source: { version: "fixture" },
  labels: {
    healthRegen: "配置中的每秒生命",
    energyRegen: "配置中的每秒体力",
    qualities: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" },
  },
  sources: [
    { id: "V", label: "原版" },
    { id: "CR", label: "配置来源" },
  ],
  kinds: [
    { id: "food", label: "食物" },
    { id: "drink", label: "饮品" },
    { id: "medicine", label: "药剂" },
  ],
  attributes: [
    { id: "Attack", label: "攻击", unit: "point" },
    { id: "Speed", label: "速度", unit: "point" },
  ],
  items: [
    food,
    weak,
    drink,
    regen,
    coffee,
    ink,
    negative,
    independent,
    empty,
    double,
    garlic,
    musk,
    warp,
    full,
    ginger,
    sick,
    hidden,
    a,
    c,
  ],
  ingredientItems: [
    { id: "(O)egg", name: "鸡蛋", contentPack: "V" },
    { id: "(O)917", name: "配置调味料中文", contentPack: "V" },
    { id: "(O)unused", name: "不可作原料", contentPack: "V" },
    ...["a", "c"].map((id) => ({
      id: "(O)" + id,
      name: "相同中文",
      contentPack: "V",
    })),
  ],
  recipes: [
    recipe(
      "recipe:a",
      a,
      [
        egg,
        {
          predicateId: "object:c",
          count: 1,
          label: "相同中文",
          requiredItemId: c.id,
          candidateItemIds: [c.id],
        },
      ],
      { unlockIds: ["unlock:a"] },
    ),
    recipe("recipe:c", c, [
      {
        predicateId: "object:a",
        count: 1,
        label: "相同中文",
        requiredItemId: a.id,
        candidateItemIds: [a.id],
      },
    ]),
  ],
  unlocks: [
    {
      id: "unlock:a",
      kind: "skill",
      label: "配置解锁原文",
      condition: null,
      acquisitionIds: [],
      sourceRefs: ["fixture"],
    },
  ],
  acquisition: [],
  issues: [],
};
data.ingredientItems = data.ingredientItems.map((item) => ({
  ...item,
  nativeType: null,
  nativeCategory: null,
  sceneObject: null,
  description: "配置说明 " + item.id,
  sourceRefs: ["independent-config:" + item.id],
}));
a.recipeIds = ["recipe:a"];
c.recipeIds = ["recipe:c"];
data.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
  data,
).itemFacts;
sourceMap(data);
Contract.validate(data);
for (const mutate of [
  (value) => {
    value.profile = "unknown";
  },
  ...["nativeType", "nativeCategory"].map((key) => (value) => {
    delete value.ingredientItems[0][key];
  }),
  (value) => {
    value.ingredientItems[0].nativeType = 1;
  },
  (value) => {
    value.ingredientItems[0].nativeCategory = "-5";
  },
  (value) => {
    value.ingredientItems[0].nativeCategory = 1.5;
  },
  (value) => {
    value.ingredientItems[0].nativeCategory = true;
  },
]) {
  const invalid = copy(data);
  mutate(invalid);
  assert.throws(
    () => Contract.validate(invalid),
    "Cooking facts require current typed native metadata",
  );
}
{
  const typed = copy(data);
  typed.ingredientItems[0].nativeType = "Basic";
  typed.ingredientItems[0].nativeCategory = -5;
  assert.doesNotThrow(() => Contract.validate(typed));
}
const internal = copy(data);
internal.internalItems = [
  {
    id: "(O)selph.ExtraMachineConfig.Holder",
    contentPack: "EMC",
    kind: "technical-placeholder",
    sourceRefs: ["native-runtime:Holder", "native-framework:HolderDescription"],
  },
];
assert.doesNotThrow(() => Contract.validate(internal));
for (const change of [
  (value) => value.internalItems.push(copy(value.internalItems[0])),
  (value) => (value.internalItems[0].id = value.ingredientItems[0].id),
  (value) => (value.internalItems[0].contentPack = ""),
  (value) => (value.internalItems[0].contentPack = "框架"),
  (value) => (value.internalItems[0].kind = "player-item"),
  (value) => (value.internalItems[0].sourceRefs = []),
]) {
  const value = copy(internal);
  change(value);
  assert.throws(() => Contract.validate(value), /internal/);
}
const missingInternal = copy(data);
delete missingInternal.internalItems;
assert.throws(() => Contract.validate(missingInternal), /internalItems/);
const sourceContract = copy(data);
sourceContract.ingredientSources["(O)egg"] = [
  {
    id: "native-shop-source",
    kind: "shop",
    tradeItemId: null,
    tradeItemCount: null,
    supplyKind: "fixed",
    shopId: "native-shop",
    offerId: "native-offer",
    itemVariant: { quality: 0, preserve: null },
    contentPacks: ["V"],
    label: "相同配置店名",
    details: [],
    sourceRefs: ["native-source"],
  },
];
assert.doesNotThrow(() => Contract.validate(sourceContract));
for (const value of [undefined, null, "", " native-shop", 3]) {
  const fixture = copy(sourceContract);
  fixture.ingredientSources["(O)egg"][0].shopId = value;
  if (value === undefined) {
    delete fixture.ingredientSources["(O)egg"][0].shopId;
  }
  assert.throws(
    () => Contract.validate(fixture),
    /ingredient source (?:fields|shop ID)/,
  );
}
for (const scope of [
  { quality: 3, preserve: null },
  { quality: "2", preserve: null },
  { quality: 0, preserve: "128" },
  { quality: 0, preserve: null, extra: true },
]) {
  const invalid = copy(sourceContract);
  invalid.ingredientSources["(O)egg"][0].itemVariant = scope;
  assert.throws(() => Contract.validate(invalid), /source item variant/);
}
const unknownScope = copy(sourceContract);
unknownScope.ingredientSources["(O)egg"][0].itemVariant = null;
assert.doesNotThrow(() => Contract.validate(unknownScope));
const nonshop = copy(sourceContract);
nonshop.ingredientSources["(O)egg"][0].kind = "animal";
delete nonshop.ingredientSources["(O)egg"][0].offerId;
delete nonshop.ingredientSources["(O)egg"][0].itemVariant;
delete nonshop.ingredientSources["(O)egg"][0].supplyKind;
delete nonshop.ingredientSources["(O)egg"][0].tradeItemId;
delete nonshop.ingredientSources["(O)egg"][0].tradeItemCount;
Object.assign(nonshop.ingredientSources["(O)egg"][0], {
  animalId: "native-hen",
  productItemId: "(O)egg",
});
nonshop.ingredientSources["(O)egg"][0].shopId = null;
assert.doesNotThrow(() => Contract.validate(nonshop));
nonshop.ingredientSources["(O)egg"][0].shopId = "native-shop";
assert.throws(() => Contract.validate(nonshop), /nonshop ingredient source/);
const missingLabels = copy(data);
delete missingLabels.labels;
assert.throws(() => Contract.validate(missingLabels), /current labels/);
for (const value of [undefined, null, 0, {}, []]) {
  const fixture = copy(data);
  fixture.ingredientItems[0].description = value;
  assert.throws(
    () => Contract.validate(fixture),
    /ingredient name\/description/,
  );
}
const missingItemDescription = copy(data);
delete missingItemDescription.items[0].description;
assert.throws(
  () => Contract.validate(missingItemDescription),
  /invalid item metadata/,
);
const emptyDescription = copy(data);
emptyDescription.ingredientItems[0].description = "";
assert.doesNotThrow(() => Contract.validate(emptyDescription));
const wrongProfile = copy(data);
delete wrongProfile.profile;
assert.throws(() => Contract.validate(wrongProfile), /current cooking profile/);
const Reader = require("../helpers/read-cooking-data.cjs");
const zlib = require("node:zlib");
const wrapped = (value) => {
  const bytes = Buffer.from(JSON.stringify(value));
  return JSON.stringify({
    format: "stardew-cooking-data-gzip",
    bytes: bytes.length,
    data: zlib.gzipSync(bytes).toString("base64"),
  });
};
assert.deepEqual(Reader.decodeCookingPayload(wrapped({ profile: "vanilla" })), {
  profile: "vanilla",
});
assert.throws(() => Reader.decodeCookingPayload(wrapped([])), /facts object/);
{
  const sample = copy(data);
  sample.sources.push({ id: "SVE", label: "SVE" });
  const target = sample.items[0];
  sample.ingredientItems.push({
    id: target.id,
    name: target.name,
    description: target.description,
    contentPack: target.contentPack,
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native:local-event-object"],
  });
  const event = {
    id: "morganAnimalGoods",
    nativeEventId: "5978939",
    playerScope: "any-player",
    label: "明确原生事件",
    description: "仅详情试算",
    itemIds: [target.id],
    sourceRefs: ["native:event"],
  };
  const entry = (enabled) => ({
    when: { morganAnimalGoods: enabled },
    name: enabled ? "事件后名称" : target.name,
    description: "原生对象说明",
    variants: copy(target.variants).map((variant) => ({
      ...variant,
      isEdible: true,
    })),
    sourceRefs: ["native:object-case"],
  });
  sample.detailEventRules = {
    events: [event],
    items: [
      {
        id: target.id,
        eventIds: [event.id],
        variantOverrides: [entry(false), entry(true)],
      },
    ],
  };
  sample.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
    sample,
  ).itemFacts;
  assert.doesNotThrow(() => Contract.validate(sample));
  const original = JSON.stringify(sample);
  const local = M.detailEvents(
    sample,
    { id: target.id },
    { events: { morganAnimalGoods: true } },
  );
  assert.equal(M.index(local.data).items.get(target.id).name, "事件后名称");
  assert.equal(JSON.stringify(sample), original);
  const scoped = require("../helpers/effective-domain-inputs.cjs").cooking(
    sample,
    [],
  ).facts.visibleData;
  assert.deepEqual(scoped.detailEventRules, { events: [], items: [] });
  assert.deepEqual(
    M.detailEvents(
      scoped,
      { id: target.id },
      { events: { morganAnimalGoods: true } },
    ).controls,
    [],
  );
  for (const mutate of [
    (value) => {
      delete value.detailEventRules;
    },
    (value) => {
      value.detailEventRules.events[0].playerScope = "current-player";
    },
    (value) => {
      value.detailEventRules.items[0].variantOverrides.pop();
    },
    (value) => {
      value.detailEventRules.items[0].variantOverrides[1].when.morganAnimalGoods = false;
    },
    (value) => {
      value.detailEventRules.items[0].variantOverrides[1].variants.pop();
    },
    (value) => {
      value.detailEventRules.items[0].variantOverrides[1].variants[0].price =
        -1;
    },
  ]) {
    const invalid = copy(sample);
    mutate(invalid);
    assert.throws(
      () => Contract.validate(invalid),
      "Local event cases are complete, typed and source-scoped",
    );
  }
}
const step = (id) => ({
  itemId: "(O)" + id,
  variantId: "(O)" + id + "|quality:0",
});
const consume = (ids) => M.evaluateSequence(data, ids.map(step));
let result = consume(["food", "drink"]);
assert.deepEqual(result.attributes, { Attack: 5, Speed: 3 });
assert.deepEqual(
  result.activeBuffs.map((x) => x.id),
  ["food", "drink"],
);
assert.equal(result.durationStatus, "multiple");
assert.equal(result.ordinaryDuration, null);
assert.deepEqual(
  result.ordinaryDurations.map((x) => x.duration.milliseconds),
  [600000, 300000],
);
result = consume(["food", "weak"]);
assert.deepEqual(result.attributes, { Attack: 1, Speed: 0 });
assert.equal(result.ordinaryDuration, 10000);
assert.equal(result.steps[1].changes[0].kind, "replaced");
result = consume(["regen", "coffee"]);
assert.deepEqual(result.regen, { healthPerSecond: 0, energyPerSecond: 0 });
assert.deepEqual(result.attributes, { Attack: 0, Speed: 1 });
assert.equal(result.ordinaryDuration, 90000);
result = consume(["regen", "regen"]);
assert.deepEqual(result.regen, { healthPerSecond: 2, energyPerSecond: 1 });
assert.equal(result.ordinaryDuration, 120000);
assert.equal(result.steps[1].changes[0].kind, "refreshed");
result = consume(["food", "drink", "empty"]);
assert.deepEqual(result.attributes, { Attack: 5, Speed: 3 });
assert.equal(result.steps[2].changes.length, 0);
assert.equal(result.steps[2].retained.length, 2);
result = consume(["ink", "weak"]);
assert.deepEqual(
  result.activeBuffs.map((x) => x.id),
  ["28", "food"],
);
assert.deepEqual(
  result.specialEffects.map((x) => x.id),
  ["28"],
);
assert.equal(result.ordinaryDuration, 10000);
result = consume(["food", "custom", "negative"]);
assert.deepEqual(result.attributes, { Attack: 7, Speed: 1 });
assert.equal(result.specialEffects[0].id, "17");
assert.equal(result.durationStatus, "multiple");
result = consume(["double"]);
assert.deepEqual(result.attributes, { Attack: 0, Speed: 3 });
assert.equal(result.ordinaryDuration, 40000);
assert.deepEqual(
  result.steps[0].changes.map((x) => x.kind),
  ["added", "refreshed"],
);
result = consume(["return", "773"]);
assert.equal(result.actions[0].destinationId, "Farm");
assert.equal(result.nominalRecovery.healthFull, true);
assert.equal(result.nominalRecovery.healthUnknown, false);
assert.equal(result.nominalRecovery.health, 2);
const healthColumn = S.columnDefinitions(data, "catalogue").find(
  (column) => column.id === "health",
);
assert.equal(healthColumn.format(null, M.row(data, full)), "恢复至上限");
result = consume(["sick", "food", "ginger"]);
assert.deepEqual(
  result.activeBuffs.map((x) => x.id),
  ["food"],
);
assert.equal(result.steps[2].changes[0].kind, "removed");
const both = consume(["772", "879"]).activeBuffs;
assert.equal(
  M.scenarioEffects(both, { location: "mine", dangerous: false })[0]
    .spawnMultiplier,
  1,
);
assert.equal(
  M.scenarioEffects(both, { location: "mine", dangerous: true })[0]
    .spawnMultiplier,
  2,
);
assert.equal(
  M.scenarioEffects(both, { location: "skull-cavern", dangerous: false })[0]
    .spawnMultiplier,
  2,
);
assert.equal(
  M.scenarioEffects(both, { location: "volcano", dangerous: false })[0]
    .spawnMultiplier,
  2,
);
assert.equal(
  M.scenarioEffects(consume(["772"]).activeBuffs, {
    location: "mine",
    dangerous: false,
  })[0].spawnMultiplier,
  0,
);
assert.equal(
  M.recipeTree,
  undefined,
  "Unused recipe tree is retired; ingredient reachability remains cycle-safe",
);
assert.deepEqual(
  M.ingredientUses(data, "(O)egg").map((row) => [row.recipe.id, row.direct]),
  [
    ["recipe:a", true],
    ["recipe:c", false],
  ],
);
assert(!Contract.ingredientIds(data).includes("(O)unused"));
assert(!Contract.ingredientIds(data).includes("(O)917"));
const relations = M.ingredientUses(data, "(O)egg");
assert.deepEqual(
  relations.map((row) => row.relation),
  ["配方直接需要此原料", "需先做成其他原料"],
);
assert.equal(relations[1].matchedIngredient, "相同中文 ×1");
const malformed = copy(data);
malformed.recipes[0].isValid = false;
malformed.recipes[0].ingredients = malformed.recipes[0].ingredients.slice(1);
malformed.recipes[0].missingIngredients = [
  { itemId: "(O)egg", count: null, label: "配置规范蛋" },
];
assert(
  M.recipeRow(malformed, malformed.recipes[0]).ingredients.includes(
    "原始配方未提供数量",
  ),
);
assert.equal(M.recipeRow(malformed, malformed.recipes[0]).notCountable, true);
assert.equal(M.ingredientUses(malformed, "(O)egg")[0].direct, true);
const crossPackMissing = copy(malformed);
crossPackMissing.ingredientItems.find(
  (item) => item.id === "(O)egg",
).contentPack = "CR";
assert(
  !M.project(
    Fixtures.cooking(crossPackMissing, []).facts.visibleData,
    S.defaults(crossPackMissing),
    null,
  ).data.recipes.some((row) => row.id === "recipe:a"),
);
const production = copy(data);
const productionFact = (id, output, kind, ingredients = []) => ({
  id,
  itemId: output.id,
  variantIds: output.variants.map((value) => value.id),
  kind,
  ...(kind === "machine" ? { machineId: "(BC)12" } : {}),
  condition:
    kind === "machine"
      ? {
          inputRequirement: { itemId: null, tags: [] },
          output: { PreserveId: null },
          machineCases: output.variants.flatMap((variant) =>
            (ingredients[0]?.candidateItemIds || [null]).map((inputItemId) => ({
              status: "exact",
              inputItemId,
              inputQualityId: 0,
              inputPreserve: null,
              outputQualityId: Number(variant.qualityId),
              outputPreserve: variant.preservedItemId ?? null,
            })),
          ),
        }
      : {},
  ...(kind === "shop"
    ? { shopId: "native-fixture-shop", offerId: id, priceInput: null }
    : {}),
  label: "配置获取原文 " + id,
  count: 1,
  maxCount: 1,
  ingredients,
  sourceRefs: ["fixture"],
});
const coffeeMachine = productionFact("machine:coffee", coffee, "machine", [
  egg,
]);
const medicineCraft = productionFact("craft:medicine", garlic, "crafting", [
  {
    label: "配置咖啡名",
    count: 3,
    requiredItemId: coffee.id,
    candidateItemIds: [coffee.id],
  },
]);
const bought = productionFact("shop:bought", empty, "shop");
production.acquisition.push(coffeeMachine, medicineCraft, bought);
for (const fact of production.acquisition) {
  production.items
    .find((item) => item.id === fact.itemId)
    .acquisitionIds.push(fact.id);
}
sourceMap(production);
const productionUses = M.ingredientUses(production, "(O)egg");
assert.equal(
  productionUses.find((row) => row.acquisitionFact?.id === coffeeMachine.id)
    .direct,
  true,
);
assert.equal(
  productionUses.find((row) => row.acquisitionFact?.id === medicineCraft.id)
    .direct,
  false,
);
assert(!productionUses.some((row) => row.acquisitionFact?.id === bought.id));
assert.equal(M.acquisitionRow(production, bought).ingredients, null);
assert.equal(
  Object.hasOwn(M.project(production, S.defaults(production)), "recipeRows"),
  false,
  "Deleted independent page is not projected",
);
const gold = copy(data);
const goldItem = gold.items.find((item) => item.id === food.id);
const goldFacts = {
  ...copy(goldItem.variants[0]),
  id: "gold:food",
  qualityId: "2",
  qualitySource: {
    ruleId: "game.CraftingPage.qi-seasoning",
    ingredientItemId: "(O)917",
    ingredientCount: 1,
    countUnit: "craft",
  },
  price: 15,
  salePrices: prices(15),
};
goldItem.variants.push(goldFacts);
goldItem.recipeIds.push("recipe:food");
gold.recipes.push(recipe("recipe:food", goldItem, [egg], { outputCount: 5 }));
sourceMap(gold);
const normalRecipe = M.recipeRow(
  gold,
  gold.recipes.at(-1),
  goldItem.variants[0].id,
);
const goldRecipe = M.recipeRow(gold, gold.recipes.at(-1), goldFacts.id);
assert.equal(normalRecipe.ingredients, "配置规范蛋 ×2");
assert.equal(goldRecipe.ingredients, "配置规范蛋 ×2、配置调味料中文 ×1");
assert.equal(goldRecipe.outputCount, 5);
assert.notEqual(normalRecipe.id, goldRecipe.id);
assert.equal(goldRecipe.name, "相同中文（金星）");
assert(Contract.ingredientIds(gold).includes("(O)917"));
assert.deepEqual(
  M.ingredientUses(gold, "(O)917").map((row) => row.variant.id),
  ["gold:food"],
);
assert.equal(M.query(gold).filter((row) => row.item.id === food.id).length, 2);
assert.equal(M.row(gold, goldItem, goldFacts.id).price, 15);
assert(
  M.project(gold, S.defaults(gold)).catalogue.ingredientItems.some(
    (item) => item.id === "(O)917",
  ),
);
assert(
  !M.project(gold, S.defaults(gold)).catalogue.ingredientItems.some(
    (item) => item.id === "(O)unused",
  ),
);
const flavor = copy(gold);
flavor.ingredientItems.push({
  id: "(O)pear",
  name: "配置梨中文",
  description: "配置梨说明",
  contentPack: "V",
  nativeType: null,
  nativeCategory: null,
  sceneObject: null,
  sourceRefs: ["independent-config:pear"],
});
const flavoredItem = flavor.items.find((item) => item.id === food.id);
const flavorFacts = {
  ...copy(flavoredItem.variants[0]),
  id: "flavor:pear",
  name: "配置梨口味",
  ingredientItemIds: ["(O)pear"],
  price: 999,
  salePrices: prices(999),
  contentPacks: ["CR"],
};
flavoredItem.variants.push(flavorFacts);
flavor.recipes.at(-1).variantIds.push(flavorFacts.id);
flavor.recipes.at(-1).ingredients.push({
  predicateId: "fruit-category",
  label: "配置任意水果",
  count: 1,
  requiredItemId: null,
  candidateItemIds: ["(O)pear", "(O)egg"],
});
sourceMap(flavor);
const flavorRecipe = M.recipeRow(flavor, flavor.recipes.at(-1), flavorFacts.id);
assert.equal(flavorRecipe.ingredientFacts.at(-1).label, "配置梨中文");
assert.deepEqual(flavorRecipe.ingredientFacts.at(-1).candidateItemIds, [
  "(O)pear",
]);
assert(
  !Fixtures.cooking(flavor, [])
    .facts.visibleData.items.find((item) => item.id === food.id)
    .variants.some((facts) => facts.id === "flavor:pear"),
);
assert(
  !Fixtures.cooking(flavor, [])
    .facts.visibleData.recipes.at(-1)
    .variantIds.includes("flavor:pear"),
);
const flavorResult = M.evaluateSequence(flavor, [
  { itemId: food.id, variantId: "flavor:pear" },
  step("empty"),
]);
assert.equal(flavorResult.steps[0].name, "配置梨口味");
assert.equal(flavorResult.activeBuffs[0].sourceName, "配置梨口味");
const goldAcq = copy(gold);
const normalShop = {
  ...productionFact("shop:normal", food, "shop"),
  variantIds: [food.variants[0].id],
};
const goldMachine = {
  ...productionFact("machine:gold", food, "machine", [
    egg,
    {
      label: "配置辅助原料",
      count: 1,
      requiredItemId: "(O)egg",
      candidateItemIds: ["(O)egg"],
    },
  ]),
  variantIds: ["gold:food"],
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
};
goldAcq.acquisition.push(normalShop, goldMachine);
goldAcq.items
  .find((item) => item.id === food.id)
  .acquisitionIds.push(normalShop.id, goldMachine.id);
assert.deepEqual(
  M.row(
    goldAcq,
    goldAcq.items.find((item) => item.id === food.id),
    "gold:food",
  ).acquisitionIds,
  [goldMachine.id],
);
assert.throws(
  () => M.acquisitionRow(goldAcq, normalShop, "gold:food"),
  /does not produce/,
);
const copied = M.acquisitionRow(goldAcq, goldMachine, "gold:food");
assert.deepEqual(copied.ingredientFacts[0].qualityIds, ["2"]);
assert.equal(copied.ingredientFacts[1].qualityIds, undefined);
assert(!copied.ingredients.includes("配置调味料中文"));
const restricted = copy(goldAcq);
restricted.acquisition.at(-1).ingredients[1] = {
  label: "配置规范辅料",
  count: 1,
  requiredItemId: "(O)egg",
  candidateItemIds: ["(O)egg"],
  qualityIds: ["1"],
};
assert.equal(
  M.acquisitionRow(restricted, restricted.acquisition.at(-1), "gold:food")
    .ingredients,
  "配置规范蛋 ×2（金星）、配置规范辅料（银星） ×1",
);
restricted.acquisition.at(-1).ingredients[1].qualityIds = [];
assert.equal(
  M.acquisitionRow(restricted, restricted.acquisition.at(-1), "gold:food")
    .ingredientFacts[1].copyQualityInput,
  undefined,
);
const silverAcq = copy(goldAcq);
const silverOutput = silverAcq.items.find((item) => item.id === food.id);
const silverVariant = {
  ...copy(silverOutput.variants[0]),
  id: "native:silver-copy",
  qualityId: "1",
  qualitySource: {
    ruleId: "game.Object.obtainable-quality",
    qualityId: "1",
    sourceRefs: ["fixture:native-copy-quality"],
  },
};
silverOutput.variants.push(silverVariant);
silverAcq.acquisition.at(-1).variantIds = [silverVariant.id];
silverAcq.acquisition.at(-1).condition.machineCases = [
  {
    status: "exact",
    inputItemId: "(O)egg",
    inputQualityId: 1,
    inputPreserve: null,
    outputQualityId: 1,
    outputPreserve: null,
  },
];
const silverCopy = M.acquisitionRow(
  silverAcq,
  silverAcq.acquisition.at(-1),
  silverVariant.id,
);
assert.deepEqual(silverCopy.ingredientFacts[0].qualityIds, ["1"]);
assert(silverCopy.ingredients.includes("银星"));
assert(
  !silverCopy.ingredients.includes("金星"),
  "Native quality-copy rules cannot inherit a hard-coded gold label",
);
const expired = copy(data);
expired.items[0].variants[0].buffs[0].duration = {
  kind: "none",
  milliseconds: null,
};
assert.equal(M.evaluateSequence(expired, [step("food")]).activeBuffs.length, 0);
assert(
  !M.query(expired, { buffMode: "any" }).some((row) => row.item.id === food.id),
);
assert(
  M.query(expired, { buffMode: "none" }).some((row) => row.item.id === food.id),
);
assert(
  M.query(data, { buffMode: "none" }).some((row) => row.item.id === warp.id),
);
// Effect replacement identities come from the already evaluated active buffs,
// independently from the display type, item name, duration and recovery actions.
for (const [entry, expected] of [
  [food, [{ id: "food", label: "食物增益" }]],
  [drink, [{ id: "drink", label: "饮品增益" }]],
  [regen, [{ id: "drink", label: "饮品增益" }]],
  [
    ink,
    [
      { id: "food", label: "食物增益" },
      { id: "28", label: "配置文本 28" },
    ],
  ],
  [double, [{ id: "food", label: "食物增益" }]],
  [independent, [{ id: "custom-skill", label: "配置文本 custom-skill" }]],
  [empty, []],
  [full, []],
  [warp, []],
  [ginger, []],
]) {
  const value = M.row(data, entry);
  assert.deepEqual(value.effectGroups, expected);
  assert.equal(
    value.effectSummary,
    expected.length
      ? expected.map((group) => group.label).join("；")
      : "无持续效果",
  );
  assert.equal(value.hasBuff, !!expected.length);
}
assert.deepEqual(M.row(expired, expired.items[0]).effectGroups, []);
assert.equal(M.row(data, ginger).actions[0].kind, "remove-buff");
assert(
  M.row(data, ginger).notes.includes("游戏原文"),
  "Removing an effect remains an action even without a new persistent effect",
);
const renamedEffect = copy(data);
renamedEffect.items.find((item) => item.id === regen.id).kindId = "food";
renamedEffect.items.find((item) => item.id === regen.id).isDrink = false;
assert.deepEqual(
  M.row(
    renamedEffect,
    renamedEffect.items.find((item) => item.id === regen.id),
  ).effectGroups,
  [{ id: "drink", label: "饮品增益" }],
  "Neither a category nor IsDrink replaces the explicit active native buff identity",
);
const unnamedEffect = copy(data);
unnamedEffect.items.find(
  (item) => item.id === ink.id,
).variants[0].buffs[1].label = " ";
assert.equal(
  M.row(
    unnamedEffect,
    unnamedEffect.items.find((item) => item.id === ink.id),
  ).effectGroups[1].label,
  "未命名效果（ID：28）",
);
for (const [search, expectedIds] of [
  ["食物增益", [food.id]],
  ["饮品增益", [regen.id, drink.id]],
  ["配置文本 28", [ink.id]],
  ["无持续效果", [empty.id, warp.id, full.id]],
]) {
  const rows = M.query(data, { search });
  assert(rows.length && rows.every((row) => row.searchText.includes(search)));
  for (const id of expectedIds) {
    assert(
      rows.some((row) => row.item.id === id),
      "Search includes native effect display " + search + "/" + id,
    );
  }
}
for (const direction of [-1, 1]) {
  const rows = M.query(data, {}, ["effects", direction]);
  for (let index = 1; index < rows.length; index++) {
    assert(
      rows[index - 1].effectSummary.localeCompare(
        rows[index].effectSummary,
        "zh-CN",
      ) *
        direction <=
        0,
    );
  }
}
for (const kind of ["day", "unknown"]) {
  const fixture = copy(data);
  fixture.items[0].variants[0].buffs[0].duration = { kind, milliseconds: null };
  assert.equal(
    M.evaluateSequence(fixture, [step("food")]).durationStatus,
    kind,
  );
  assert.equal(
    M.evaluateSequence(fixture, [step("food")]).ordinaryDuration,
    null,
  );
}
for (const direction of [-1, 1]) {
  assert.deepEqual(
    M.sortRows(
      data,
      [
        { id: "unknown-a", price: null },
        { id: "zero", price: 0 },
        { id: "known", price: 10 },
        { id: "unknown-b", price: null },
      ],
      "catalogue",
      ["price", direction],
    )
      .slice(-2)
      .map((row) => row.id),
    ["unknown-a", "unknown-b"],
  );
}
assert.equal(M.query(data, { attributeIds: [] }).length, 0);
assert(
  M.query(data, { attributeIds: ["Attack"] }).every(
    (row) => row.attributes.Attack !== 0,
  ),
);
assert.equal(
  M.query(data, {
    attributeIds: Contract.targetAttributes(data).map(
      (attribute) => attribute.id,
    ),
  }).length,
  M.query(data).length,
);
assert.equal(M.query(data, { sources: [] }).length, 0);
assert.equal(M.row(data, negative).notes, "配置文本 17（0:05）");
assert(M.row(data, ink).notes.includes("配置文本 28（4:00）"));
assert(
  !S.columnDefinitions(data, "catalogue").some((column) =>
    column.id.startsWith("special:"),
  ),
);
const before = JSON.stringify(data);
const defaults = S.defaults(data);
assert.equal(defaults.schemaVersion, 8);
assert.equal(Object.hasOwn(defaults, "qualityId"), false);
assert.deepEqual(defaults.filters.sources, ["V", "CR"]);
assert.deepEqual(defaults.filters.attributeIds, [
  "Attack",
  "Speed",
  "regenHealth",
  "regenEnergy",
]);
assert.deepEqual(
  S.normalize(data, { schemaVersion: 5, filters: { sources: [] } }),
  defaults,
);
const prefs = S.patch(data, defaults, {
  filters: { sources: ["CR"] },
  pairing: {
    attributeIds: ["Speed"],
    attributeWeights: { Speed: 7 },
    excludedItemIds: [hidden.id],
  },
  recipe: { ingredientId: "(O)egg" },
  columns: { catalogue: ["price", "name"] },
  visibleColumns: { catalogue: ["price"] },
});
assert.deepEqual(prefs.visibleColumns.catalogue, [
  "comparison",
  "name",
  "price",
]);
assert.deepEqual(prefs.columns.catalogue.slice(0, 3), [
  "comparison",
  "name",
  "price",
]);
assert.equal(prefs.recipe.ingredientId, "(O)egg");
assert.equal(
  S.patch(data, defaults, { recipe: { ingredientId: "(O)unused" } }).recipe
    .ingredientId,
  "",
);
assert(
  !M.project(Fixtures.cooking(data, []).facts.visibleData, prefs, null).rows
    .length,
);
assert.deepEqual(prefs.pairing.excludedItemIds, [hidden.id]);
assert.equal(Object.hasOwn(prefs.pairing, "alternativeDepth"), false);
assert.deepEqual(defaults.pairing, {
  attributeIds: [],
  attributeWeights: {},
  minimumDurationHours: 0,
  excludedItemIds: [],
  excludedVariantIds: [],
});
assert.deepEqual(defaults.sorts.pairingCandidates, ["weightedScore", -1]);
assert.deepEqual(prefs.pairing.attributeWeights, { Speed: 7 });
assert.deepEqual(Object.keys(prefs.pairing), [
  "attributeIds",
  "attributeWeights",
  "minimumDurationHours",
  "excludedItemIds",
  "excludedVariantIds",
]);
for (const value of [
  0,
  -1,
  1.2,
  NaN,
  Infinity,
  Number.MAX_SAFE_INTEGER + 1,
  "2",
  null,
  undefined,
]) {
  const normalized = S.patch(data, defaults, {
    pairing: {
      attributeIds: ["Speed", "Attack"],
      attributeWeights: {
        Speed: value,
        Attack: 5,
        Unknown: 99,
        regenHealth: 7,
      },
    },
  });
  assert.deepEqual(normalized.pairing.attributeWeights, {
    Attack: 5,
    Speed: 1,
  });
}
const maximumWeight = S.patch(data, defaults, {
  pairing: {
    attributeIds: ["Speed"],
    attributeWeights: { Speed: Number.MAX_SAFE_INTEGER },
  },
});
assert.equal(
  maximumWeight.pairing.attributeWeights.Speed,
  Number.MAX_SAFE_INTEGER,
);
const unselected = S.patch(data, prefs, { pairing: { attributeIds: [] } });
assert.deepEqual(unselected.pairing.attributeWeights, {});
assert.deepEqual(
  S.patch(data, unselected, { pairing: { attributeIds: ["Speed"] } }).pairing
    .attributeWeights,
  { Speed: 1 },
);
assert.deepEqual(
  S.normalize(data, { ...prefs, schemaVersion: 5 }),
  defaults,
  "Old preferences are discarded without a migration branch",
);
assert.deepEqual(
  S.patch(data, defaults, {
    sorts: { pairingCandidates: ["rank", 1] },
    columns: { pairingCandidates: ["rank", "primaryGap", "name"] },
  }).sorts.pairingCandidates,
  ["weightedScore", -1],
);
const described = copy(data);
const extraIngredients = [
  {
    id: "(O)same-a",
    name: "配置同名",
    description: "配置相同描述",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native-config:same-a"],
  },
  {
    id: "(O)same-b",
    name: "配置同名",
    description: "配置相同描述",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native-config:same-b"],
  },
  {
    id: "(O)different-description",
    name: "配置同名",
    description: "配置另一描述",
    contentPack: "V",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native-config:other"],
  },
  {
    id: "(O)different-pack",
    name: "配置同名",
    description: "配置相同描述",
    contentPack: "CR",
    nativeType: null,
    nativeCategory: null,
    sceneObject: null,
    sourceRefs: ["native-config:pack"],
  },
];
described.ingredientItems.push(...extraIngredients);
described.recipes[0].ingredients[0].candidateItemIds.push(
  ...extraIngredients.map((item) => item.id),
);
sourceMap(described);
const selection = M.project(described, S.defaults(described)).catalogue;
const selectedById = new Map(
  selection.ingredientItems.map((row) => [row.id, row]),
);
assert.equal(selectedById.size, Contract.ingredientIds(described).length);
for (const row of selection.ingredientItems) {
  assert.deepEqual(Object.keys(row), [
    "id",
    "label",
    "description",
    "sourceLabel",
    "disambiguationId",
  ]);
}
assert.equal(selectedById.get("(O)same-a").disambiguationId, "(O)same-a");
assert.equal(selectedById.get("(O)same-b").disambiguationId, "(O)same-b");
assert.equal(
  selectedById.get("(O)different-description").disambiguationId,
  null,
);
assert.equal(selectedById.get("(O)different-pack").disambiguationId, null);
assert.equal(selectedById.get("(O)different-pack").sourceLabel, "配置来源");
assert.equal(selectedById.get("(O)same-a").label, "配置同名");
assert.equal(selectedById.get("(O)same-a").description, "配置相同描述");
assert.equal(Object.hasOwn(selection, "items"), false);
assert.deepEqual(
  selection.exclusionItems.map((row) => row.id),
  described.items
    .filter((item) =>
      item.variants.some((variant) =>
        variant.buffs.some((buff) => buff.duration.kind !== "none"),
      ),
    )
    .map((item) => item.id),
);
assert.equal(
  JSON.stringify(described.ingredientItems.slice(-4)),
  JSON.stringify(extraIngredients),
  "Display disambiguation never edits source records or combines native IDs",
);
for (const tableId of S.tableIds) {
  const definitions = S.columnDefinitions(data, tableId);
  assert.equal(
    definitions.length,
    new Set(definitions.map((column) => column.id)).size,
  );
  assert.deepEqual(
    definitions.filter((column) => column.fixed).map((column) => column.id),
    tableId === "catalogue" ? ["comparison", "name"] : ["name"],
  );
}
assert.deepEqual(
  S.columnDefinitions(data, "catalogue")
    .slice(0, 9)
    .map((column) => column.id),
  [
    "comparison",
    "name",
    "recipes",
    "kind",
    "effects",
    "price",
    "health",
    "energy",
    "ordinaryDuration",
  ],
);
assert.deepEqual(S.tableIds, ["catalogue", "ingredients", "pairingCandidates"]);
assert.throws(
  () => S.columnDefinitions(data, "recipes"),
  /Unknown cooking semantic table/,
);
assert.deepEqual(
  S.columnDefinitions(data, "ingredients")
    .slice(0, 6)
    .map((column) => column.id),
  [
    "name",
    "ingredients",
    "outputCount",
    "kind",
    "productionKindLabel",
    "source",
  ],
);
assert.equal(
  S.columnDefinitions(data, "ingredients").find(
    (column) => column.id === "relation",
  ).label,
  "原料用法",
);
assert.equal(
  S.columnDefinitions(data, "ingredients").find(
    (column) => column.id === "matchedIngredient",
  ).label,
  "配方中使用的原料",
);
for (const key of ["sorts", "columns", "visibleColumns"]) {
  assert.deepEqual(Object.keys(defaults[key]), S.tableIds);
}
const pairingColumns = S.columnDefinitions(data, "pairingCandidates");
assert.deepEqual(
  pairingColumns.slice(0, 2).map((column) => column.id),
  ["name", "weightedScore"],
);
assert.equal(pairingColumns[1].label, "加权得分");
assert.equal(pairingColumns[1].unit, "score");
assert(
  !pairingColumns.some((column) => ["rank", "primaryGap"].includes(column.id)),
);
let stored = null;
let readFail = false;
let writeFail = false;
const reads = [];
const io = Storage.create({
  data,
  state: S,
  storage: {
    getItem(key) {
      reads.push(key);
      if (readFail) {
        throw Error("denied");
      }
      return stored;
    },
    setItem(key, value) {
      if (writeFail) {
        throw Error("denied");
      }
      stored = value;
    },
  },
});
assert.deepEqual(io.read(), defaults);
assert.deepEqual(reads, ["stardew-guide-cooking-v8:modded"]);
assert(io.write(prefs));
assert.deepEqual(io.read(), prefs);
assert.equal(JSON.parse(stored).schemaVersion, 8);
readFail = true;
assert.deepEqual(io.read(), prefs);
assert(io.isReadFailed());
writeFail = true;
const next = S.patch(data, prefs, { recipe: { ingredientId: "(O)a" } });
assert.equal(io.write(next), false);
assert.deepEqual(io.read(), next);
readFail = false;
assert.deepEqual(io.read(), next);
writeFail = false;
assert(io.write(next));
stored = "{invalid";
assert.deepEqual(io.read(), defaults);
assert(reads.every((key) => key === "stardew-guide-cooking-v8:modded"));
const oldReads = [];
const fresh = Storage.create({
  data,
  state: S,
  storage: {
    getItem(key) {
      oldReads.push(key);
      return key === "stardew-guide-cooking-v6:modded"
        ? JSON.stringify(prefs)
        : null;
    },
    setItem() {},
  },
});
assert.deepEqual(fresh.read(), defaults);
assert.deepEqual(oldReads, ["stardew-guide-cooking-v8:modded"]);
const bad = copy(data);
bad.items[0].variants[0].buffs[0].attributes.NotARealAttribute = 2;
assert.throws(() => Contract.validate(bad), /unknown\/nonfinite attribute/);
for (const mutate of [
  (d) => delete d.itemFacts,
  (d) => delete d.items[0].variants[0].qualitySource,
  (d) => delete d.recipes[0].variantIds,
  (d) => (d.items[0].variants[0].qualityId = "4"),
]) {
  const fixture = copy(data);
  mutate(fixture);
  assert.throws(() => Contract.validate(fixture));
}
assert.throws(
  () => M.evaluateSequence(data, [step("missing")]),
  /Unknown cooking item/,
);
assert.throws(
  () =>
    M.evaluateSequence(data, [
      { itemId: food.id, variantId: drink.variants[0].id },
    ]),
  /Unknown cooking variant/,
);
const renamed = copy(data);
for (const entry of renamed.items) {
  entry.name = "其他配置文字";
}
assert.deepEqual(
  M.evaluateSequence(renamed, [step("food"), step("drink")]).attributes,
  { Attack: 5, Speed: 3 },
);
// Every simultaneous positive target is a match; weights only order the full set.
const optimization = copy(data);
optimization.recipes = [];
optimization.unlocks = [];
optimization.acquisition = [];
optimization.attributes.push({ id: "Defense", label: "防御", unit: "point" });
optimization.items = [
  item("(O)heavy", [b("food", { Attack: 10, Speed: 0, Defense: 1 })]),
  item("(O)balanced", [b("food", { Attack: 8, Speed: 4, Defense: 2 })]),
  item("(O)fast", [b("food", { Attack: 4, Speed: 8 })]),
  item("(O)tieA", [b("food", { Attack: 10, Speed: 1, Defense: 1 })]),
  item("(O)tieB", [b("food", { Attack: 10, Speed: 1, Defense: 1 })]),
  item("(O)power", [b("drink", { Attack: 2, Speed: -1 })], {
    isDrink: true,
    kindId: "drink",
  }),
  item("(O)trade", [b("drink", { Attack: 2, Speed: 2 })], {
    isDrink: true,
    kindId: "drink",
  }),
  item("(O)quick", [b("drink", { Speed: 3, Defense: 3 })], {
    isDrink: true,
    kindId: "drink",
  }),
  copy(empty),
  copy(warp),
];
const tie = optimization.items.find((item) => item.id === "(O)tieA");
tie.variants.push({
  ...copy(tie.variants[0]),
  id: "gold:tieA",
  qualityId: "2",
  qualitySource: {
    ruleId: "game.CraftingPage.qi-seasoning",
    ingredientItemId: "(O)917",
    ingredientCount: 1,
    countUnit: "craft",
  },
  buffs: [b("food", { Attack: 11, Speed: 1, Defense: 2 })],
});
sourceMap(optimization);
const baseOptions = { attributeIds: ["Attack"] };
const combos = M.findCombinations(optimization, baseOptions);
assert.deepEqual(Object.keys(combos), ["rows"]);
assert.equal(combos.rows[0].weightedScore, 13);
assert.equal(combos.rows.length, 20);
assert.equal(combos.rows.filter((row) => row.weightedScore === 13).length, 2);
assert(
  combos.rows
    .filter((row) => row.weightedScore === 13)
    .every(
      (row) =>
        row.sourceSteps.some((step) => step.variantId === "gold:tieA") &&
        row.name.includes("（金星）"),
    ),
);
assert(
  combos.rows.some(
    (row) => row.attributes.Attack === 2 && row.sourceSteps.length === 1,
  ),
  "Lower values remain directly queryable",
);
assert(
  combos.rows.every(
    (row) =>
      !row.sourceSteps.some((step) =>
        [empty.id, warp.id].includes(step.itemId),
      ),
  ),
);
assert(
  combos.rows.every(
    (row) =>
      Object.keys(row).length === 11 &&
      !Object.hasOwn(row, "activeBuffs") &&
      !Object.hasOwn(row, "steps"),
  ),
  "Complete result arrays keep only the 11 current table facts",
);
assert.deepEqual(
  combos,
  M.findCombinations(optimization, {
    ...baseOptions,
    attributeWeights: { Attack: 1 },
  }),
  "Omitted weights are exactly one",
);
const multi = M.findCombinations(optimization, {
  ...baseOptions,
  attributeIds: ["Attack", "Speed"],
});
assert(
  multi.rows.every(
    (row) => row.attributes.Attack > 0 && row.attributes.Speed > 0,
  ),
);
assert(
  multi.rows.some(
    (row) => row.attributes.Attack === 12 && row.attributes.Speed === 2,
  ),
  "A dominated vector remains a valid complete match",
);
assert(
  multi.rows.some(
    (row) => row.attributes.Attack === 4 && row.attributes.Speed === 11,
  ),
  "A lower attack / higher speed combination is not pruned",
);
assert.equal(
  M.findCombinations(optimization, {
    ...baseOptions,
    excludedVariantIds: ["gold:tieA"],
  }).rows[0].weightedScore,
  12,
);
assert.equal(
  M.findCombinations(optimization, {
    ...baseOptions,
    excludedItemIds: ["(O)tieA"],
  }).rows[0].weightedScore,
  12,
);
assert.deepEqual(
  M.findCombinations(optimization, {
    ...baseOptions,
    filters: { sources: [] },
  }),
  { rows: [] },
);
assert.deepEqual(
  M.findCombinations(optimization, {
    ...baseOptions,
    excludedItemIds: optimization.items.map((item) => item.id),
  }).rows,
  [],
);
for (const attributeIds of [undefined, [], ["Unknown"], ["Speed", "Speed"]]) {
  assert.throws(
    () => M.findCombinations(optimization, { attributeIds }),
    /selected attributes/,
  );
}
for (const invalid of [
  null,
  [],
  0,
  "1",
  { Speed: 2 },
  { Unknown: 1 },
  { Attack: 0 },
  { Attack: -1 },
  { Attack: 1.5 },
  { Attack: "2" },
  { Attack: NaN },
  { Attack: Infinity },
  { Attack: Number.MAX_SAFE_INTEGER + 1 },
  { Attack: undefined },
]) {
  assert.throws(
    () =>
      M.findCombinations(optimization, {
        ...baseOptions,
        attributeWeights: invalid,
      }),
    /positive safe integers/,
  );
}
assert.equal(
  M.findCombinations(optimization, {
    ...baseOptions,
    attributeWeights: { Attack: Number.MAX_SAFE_INTEGER },
  }).rows.length,
  20,
);
assert.equal(
  M.findCombinations(optimization, { ...baseOptions, attributeWeights: {} })
    .rows[0].weightedScore,
  13,
);
// Independent exhaustive food/drink oracle: native variants, all positive targets,
// every member contributes positively; neither score nor dominance restricts membership.
for (const selected of [
  ["Attack"],
  ["Speed"],
  ["Attack", "Speed"],
  ["Attack", "Speed", "Defense"],
]) {
  for (const missing of ["none", "gold", "item"]) {
    const excludedItemIds = missing === "item" ? ["(O)tieA"] : [];
    const excludedVariantIds = missing === "gold" ? ["gold:tieA"] : [];
    const pool = optimization.items
      .filter((item) => !excludedItemIds.includes(item.id))
      .flatMap((item) =>
        item.variants
          .filter(
            (facts) =>
              !excludedVariantIds.includes(facts.id) && facts.buffs.length,
          )
          .map((facts) => ({
            id: facts.id,
            group: facts.buffs[0].id,
            attributes: facts.buffs[0].attributes,
          })),
      )
      .filter((facts) =>
        selected.some((id) => (facts.attributes[id] || 0) > 0),
      );
    const all = [];
    for (const food of [
      null,
      ...pool.filter((facts) => facts.group === "food"),
    ]) {
      for (const drink of [
        null,
        ...pool.filter((facts) => facts.group === "drink"),
      ]) {
        const parts = [food, drink].filter(Boolean);
        if (!parts.length) {
          continue;
        }
        const attributes = Object.fromEntries(
          selected.map((id) => [
            id,
            parts.reduce((sum, part) => sum + (part.attributes[id] || 0), 0),
          ]),
        );
        if (selected.every((id) => attributes[id] > 0)) {
          all.push({
            ids: parts
              .map((part) => part.id)
              .sort()
              .join("|"),
            attributes,
          });
        }
      }
    }
    const expectedSet = all.map((row) => row.ids).sort();
    let firstSet = null;
    for (const preferred of selected) {
      const attributeWeights = Object.fromEntries(
        selected.map((id) => [id, id === preferred ? 9 : 1]),
      );
      const actual = M.findCombinations(optimization, {
        attributeIds: selected,
        attributeWeights,
        excludedItemIds,
        excludedVariantIds,
      });
      const actualSet = actual.rows
        .map((row) =>
          row.sourceSteps
            .map((step) => step.variantId)
            .sort()
            .join("|"),
        )
        .sort();
      assert.deepEqual(
        actualSet,
        expectedSet,
        "All complete native source identities agree with independent exhaustive enumeration",
      );
      assert(
        actual.rows.every(
          (row) =>
            row.weightedScore ===
            selected.reduce(
              (sum, id) => sum + row.attributes[id] * attributeWeights[id],
              0,
            ),
        ),
      );
      assert(
        actual.rows.every(
          (row, index) =>
            index === 0 ||
            actual.rows[index - 1].weightedScore > row.weightedScore ||
            (actual.rows[index - 1].weightedScore === row.weightedScore &&
              actual.rows[index - 1].id < row.id),
        ),
      );
      if (firstSet) {
        assert.deepEqual(
          actualSet,
          firstSet,
          "Changing weights only changes ordering, never the matching set",
        );
      }
      firstSet = actualSet;
    }
  }
}
const attackWeighted = M.findCombinations(optimization, {
  attributeIds: ["Attack", "Speed"],
  attributeWeights: { Attack: 10, Speed: 1 },
});
const speedWeighted = M.findCombinations(optimization, {
  attributeIds: ["Attack", "Speed"],
  attributeWeights: { Attack: 1, Speed: 10 },
});
assert.notEqual(
  attackWeighted.rows[0].id,
  speedWeighted.rows[0].id,
  "A larger weight changes the leading combination",
);
assert.deepEqual(
  attackWeighted.rows.map((row) => row.id).sort(),
  speedWeighted.rows.map((row) => row.id).sort(),
);
const ties = M.sortRows(
  optimization,
  [
    { id: "z-native", name: "中文甲", weightedScore: 3 },
    { id: "a-native", name: "中文乙", weightedScore: 3 },
    { id: "m-native", name: "更低分", weightedScore: 1 },
  ],
  "pairingCandidates",
  ["weightedScore", -1],
);
assert.deepEqual(
  ties.map((row) => row.id),
  ["a-native", "z-native", "m-native"],
);
assert.deepEqual(
  M.sortRows(optimization, [...ties].reverse(), "pairingCandidates", [
    "weightedScore",
    -1,
  ]),
  ties,
  "Ties depend on native row identity, not input position or display text",
);
assert.deepEqual(
  M.sortRows(optimization, ties, "pairingCandidates", ["weightedScore", 1]).map(
    (row) => row.id,
  ),
  ["m-native", "a-native", "z-native"],
);
const crossing = copy(optimization);
crossing.items = [
  item("(O)first", [
    b("food", { Attack: 8 }),
    b("special-benefit", { Speed: 2 }, 2000, undefined, "special"),
  ]),
  item("(O)last", [b("food", { Attack: 10 })]),
  item("(O)drink", [b("drink", { Speed: 3 })]),
];
const crossingResult = M.findCombinations(crossing, {
  attributeIds: ["Attack", "Speed"],
});
const crossingBest = crossingResult.rows.find(
  (row) => row.attributes.Attack === 10 && row.attributes.Speed === 5,
);
assert(crossingBest);
const crossingSteps = crossingBest.sourceSteps;
assert.equal(crossingSteps.length, 3);
assert(
  crossingSteps.findIndex((step) => step.itemId === "(O)first") <
    crossingSteps.findIndex((step) => step.itemId === "(O)last"),
);
assert(
  M.evaluateSequence(crossing, crossingSteps).specialEffects.some(
    (buff) => buff.id === "special-benefit",
  ),
);
assert.equal(
  crossingResult.rows.filter(
    (row) => row.attributes.Attack === 10 && row.attributes.Speed === 5,
  ).length,
  1,
  "Disjoint commuting orders do not duplicate the same final source ownership",
);
// A separate exhaustive oracle applies native Buff replacement itself, including
// all source permutations. Equivalent final Buff ownership is counted only once.
const overlap = copy(optimization);
overlap.items = [
  item("(O)mix", [b("food", { Attack: 3 }), b("independent", { Speed: 2 })]),
  item("(O)attack", [b("food", { Attack: 5 })]),
  item("(O)speed", [b("drink", { Speed: 3, Defense: 1 })]),
  item("(O)other", [b("independent", { Speed: 1, Defense: 2 })]),
];
const permutations = (values) =>
  values.length < 2
    ? [values]
    : values.flatMap((value, index) =>
        permutations(values.filter((_, at) => at !== index)).map((rest) => [
          value,
          ...rest,
        ]),
      );
for (const targets of [
  ["Attack", "Speed"],
  ["Attack", "Speed", "Defense"],
]) {
  const expected = new Map();
  const ownership = (steps) => {
    const active = new Map();
    for (const step of steps) {
      const source = overlap.items.find((item) => item.id === step.itemId);
      const facts = source.variants.find(
        (facts) => facts.id === step.variantId,
      );
      for (const buff of facts.buffs) {
        active.set(buff.id, { buff, source });
      }
    }
    return active;
  };
  for (let mask = 1; mask < 1 << overlap.items.length; mask++) {
    for (const order of permutations(
      overlap.items.filter((_, at) => (mask >> at) & 1),
    )) {
      const steps = order.map((source) => ({
        itemId: source.id,
        variantId: source.variants[0].id,
      }));
      const active = ownership(steps);
      const attributes = Object.fromEntries(targets.map((id) => [id, 0]));
      const contributions = new Map(
        order.map((source) => [
          source.id,
          Object.fromEntries(targets.map((id) => [id, 0])),
        ]),
      );
      for (const { buff, source } of active.values()) {
        for (const id of targets) {
          attributes[id] += buff.attributes[id] || 0;
          contributions.get(source.id)[id] += buff.attributes[id] || 0;
        }
      }
      if (
        targets.every((id) => attributes[id] > 0) &&
        [...contributions.values()].every((values) =>
          targets.some((id) => values[id] > 0),
        )
      ) {
        expected.set(
          JSON.stringify(
            [...active]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([id, value]) => [id, value.source.id]),
          ),
          attributes,
        );
      }
    }
  }
  const actual = M.findCombinations(overlap, { attributeIds: targets });
  const actualKeys = actual.rows.map((row) => {
    const key = JSON.stringify(
      [...ownership(row.sourceSteps)]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([id, value]) => [id, value.source.id]),
    );
    assert(expected.has(key));
    for (const id of targets) {
      assert.equal(row.attributes[id], expected.get(key)[id]);
    }
    return key;
  });
  assert.equal(actualKeys.length, new Set(actualKeys).size);
  assert.deepEqual(
    actualKeys.sort(),
    [...expected.keys()].sort(),
    "Every nonredundant source / final Buff ownership survives, independent of the search order",
  );
}
const sourceNet = copy(optimization);
sourceNet.items = [
  item("(O)net-negative", [b("plus", { Speed: 1 }), b("minus", { Speed: -2 })]),
  item("(O)other-positive", [b("extra", { Speed: 5 })]),
];
const sourceNetRows = M.findCombinations(sourceNet, {
  attributeIds: ["Speed"],
}).rows;
assert.equal(sourceNetRows.length, 1);
assert.deepEqual(
  sourceNetRows[0].sourceSteps.map((step) => step.itemId),
  ["(O)other-positive"],
  "A member must contribute a positive retained total, not merely contain one positive Buff",
);
const recoveryGoals = copy(optimization);
recoveryGoals.items = [
  item("(O)regen-food", [
    b("food", { Speed: 1 }, 10000, { healthPerSecond: 2, energyPerSecond: 0 }),
  ]),
  item("(O)regen-food-2", [
    b("food", { Speed: 2 }, 10000, { healthPerSecond: 2, energyPerSecond: 0 }),
  ]),
  item("(O)regen-drink", [
    b("drink", { Speed: 3 }, 10000, { healthPerSecond: 7, energyPerSecond: 4 }),
  ]),
  item("(O)fast-regen-drink", [
    b("drink", { Speed: 100 }, 10000, {
      healthPerSecond: 5,
      energyPerSecond: 6,
    }),
  ]),
];
const recoveryResult = M.findCombinations(recoveryGoals, {
  attributeIds: ["regenHealth", "Speed"],
  attributeWeights: { regenHealth: 100 },
});
assert.equal(recoveryResult.rows[0].regen.healthPerSecond, 9);
assert(
  recoveryResult.rows.some(
    (row) => row.regen.healthPerSecond === 7 && row.attributes.Speed === 102,
  ),
);
const speedWeightedRecovery = M.findCombinations(recoveryGoals, {
  attributeIds: ["regenHealth", "Speed"],
  attributeWeights: { Speed: 100 },
});
assert.equal(speedWeightedRecovery.rows[0].attributes.Speed, 102);
assert.deepEqual(
  speedWeightedRecovery.rows.map((row) => row.id).sort(),
  recoveryResult.rows.map((row) => row.id).sort(),
);
const energyGoal = M.findCombinations(recoveryGoals, {
  attributeIds: ["regenEnergy", "regenHealth"],
});
assert(
  energyGoal.rows.every(
    (row) => row.regen.energyPerSecond > 0 && row.regen.healthPerSecond > 0,
  ),
);
assert(!Object.hasOwn(energyGoal.rows[0].attributes, "regenEnergy"));
assert.equal(
  M.query(recoveryGoals, { attributeIds: ["regenHealth"] }).length,
  4,
);
assert.deepEqual(
  Contract.targetAttributes(data)
    .slice(-2)
    .map((attribute) => [attribute.id, attribute.unit]),
  [
    ["regenHealth", "health/s"],
    ["regenEnergy", "energy/s"],
  ],
);
const smallUnits = copy(optimization);
smallUnits.items = [
  item("(O)fraction", [
    b("food", { AttackMultiplier: 0.05 }, 10000, {
      healthPerSecond: 0.2,
      energyPerSecond: 0,
    }),
  ]),
];
smallUnits.attributes.push({
  id: "AttackMultiplier",
  label: "攻击倍率",
  unit: "ratio",
});
const smallResult = M.findCombinations(smallUnits, {
  attributeIds: ["AttackMultiplier", "regenHealth"],
  attributeWeights: { AttackMultiplier: 10, regenHealth: 2 },
});
assert.equal(
  smallResult.rows.length,
  1,
  "Positive ratios and per-second recovery do not need to reach an integer point",
);
assert.equal(
  smallResult.rows[0].weightedScore,
  0.9,
  "Ratio additions and per-second recovery use raw values without scaling or normalization",
);
const overflow = copy(optimization);
overflow.items = [item("(O)huge", [b("food", { Attack: Number.MAX_VALUE })])];
assert.throws(
  () =>
    M.findCombinations(overflow, {
      attributeIds: ["Attack"],
      attributeWeights: { Attack: 2 },
    }),
  /weighted score must be finite/,
);
const partial = copy(optimization);
partial.items = [
  item("(O)partial", [b("food", { Speed: 1 }), b("drink", { Speed: -1 })]),
  item("(O)replace", [b("drink", { Speed: 1 })]),
];
const partialResult = M.findCombinations(partial, { attributeIds: ["Speed"] });
assert(
  partialResult.rows.some(
    (row) => row.attributes.Speed === 2 && row.sourceSteps.length === 2,
  ),
  "A zero-sum source may provide a positive retained Buff after its negative Buff is replaced",
);
assert(partialResult.rows.every((row) => row.attributes.Speed > 0));
const aged = copy(data);
const wine = item("(O)348");
wine.variants = [
  { ...copy(wine.variants[0]), id: "wine-base:0" },
  {
    ...copy(wine.variants[0]),
    id: "wine-pear:0",
    name: "配置梨果酒",
    flavorType: "wine",
    preservedItemId: "(O)pear",
  },
  {
    ...copy(wine.variants[0]),
    id: "wine-pear:2",
    name: "配置梨果酒",
    qualityId: "2",
    qualitySource: {
      ruleId: "game.Object.obtainable-quality",
      qualityId: "2",
      sourceRefs: ["fixture:native-cask-quality"],
    },
    flavorType: "wine",
    preservedItemId: "(O)pear",
  },
];
const cask = {
  id: "native-cask",
  machineId: "(BC)163",
  itemId: wine.id,
  variantIds: ["wine-pear:2"],
  kind: "machine",
  label: "配置熟成桶",
  count: 1,
  maxCount: 1,
  ingredients: [
    {
      label: "通用果酒",
      count: 1,
      requiredItemId: wine.id,
      candidateItemIds: [wine.id],
    },
  ],
  condition: {
    inputRequirement: { itemId: null, tags: [] },
    output: { PreserveId: null },
    locationRuleId: "game.cask.Cellar-or-CanCaskHere",
    machineCases: [
      {
        status: "exact",
        inputItemId: wine.id,
        inputQualityId: 0,
        inputPreserve: "(O)pear",
        outputQualityId: 2,
        outputPreserve: "(O)pear",
      },
    ],
  },
  sourceRefs: ["fixture"],
};
wine.acquisitionIds = [cask.id];
aged.items.push(wine);
aged.ingredientItems.push({
  id: wine.id,
  name: wine.name,
  description: wine.description,
  contentPack: "V",
  nativeType: null,
  nativeCategory: null,
  sceneObject: null,
  sourceRefs: ["fixture:native-cask-input"],
});
aged.acquisition.push(cask);
sourceMap(aged);
const aging = M.acquisitionRow(aged, cask, "wine-pear:2");
assert.equal(aging.ingredients, "通用果酒 ×1");
assert.deepEqual(aging.ingredientFacts[0].candidateItemIds, [wine.id]);
assert.deepEqual(aging.ingredientFacts[0].candidateReferences, [
  { id: wine.id, quality: 0, preserve: "(O)pear" },
]);
assert.deepEqual(aging.ingredientFacts[0].qualityIds, ["0"]);
assert(!aging.ingredients.includes("配置调味料中文"));
const missingAgingCase = copy(aged);
missingAgingCase.acquisition.at(-1).condition.machineCases = [];
assert.throws(() => Contract.validate(missingAgingCase), /machine.*cases/);
const negativeOnly = copy(optimization);
negativeOnly.items = [copy(negative)];
const onlyNegative = M.findCombinations(negativeOnly, {
  attributeIds: ["Speed"],
});
assert.deepEqual(
  onlyNegative,
  { rows: [] },
  "Purely negative speed sources provide no selected positive target",
);
assert.equal(
  M.row(negativeOnly, negativeOnly.items[0]).attributes.Speed,
  -1,
  "Negative facts stay visible in the catalogue",
);
assert(
  M.row(negativeOnly, negativeOnly.items[0]).notes.includes("配置文本 17"),
);
for (const attributes of [
  { Speed: -1 },
  {},
  { Attack: 2 },
  { Speed: -1, Attack: 2 },
]) {
  const fixture = copy(optimization);
  fixture.items = [item("(O)incomplete", [b("food", attributes)])];
  assert.deepEqual(
    M.findCombinations(fixture, { attributeIds: ["Speed", "Attack"] }),
    { rows: [] },
    "Missing or negative targets never qualify as complete matches",
  );
}
const contribution = copy(optimization);
contribution.items = [
  item("(O)positive", [b("food", { Speed: 2, Attack: 1 })]),
  item("(O)harmful", [b("17", { Speed: -1 }, 5000, undefined, "special")]),
  item("(O)irrelevant", [b("other", { Defense: 3 })]),
];
const contributorResults = M.findCombinations(contribution, {
  attributeIds: ["Speed", "Attack"],
});
assert.equal(contributorResults.rows.length, 1);
assert.deepEqual(
  contributorResults.rows[0].sourceSteps.map((step) => step.itemId),
  ["(O)positive"],
  "Members that only lower or do not affect chosen targets never pad a combination",
);
const customResult = M.findCombinations(data, { attributeIds: ["Attack"] });
assert.equal(customResult.rows[0].weightedScore, 10);
const customBest = customResult.rows.filter((row) => row.weightedScore === 10);
assert(
  customBest.every((row) =>
    row.sourceSteps.some((step) => step.itemId === independent.id),
  ),
);
assert(customBest.every((row) => row.attributes.Attack === 10));
assert(customBest.every((row) => row.regen.healthPerSecond === 2));
assert(
  customResult.rows.every(
    (row) => !row.sourceSteps.some((step) => step.itemId === coffee.id),
  ),
  "A drink without positive selected contribution never adds a slot",
);
assert.equal(
  JSON.stringify(data),
  before,
  "Pure model and state APIs never mutate source facts",
);
assert.equal(Medication.drink.length, 30);
assert.equal(Medication.food.length, 7);
assert.equal(new Set(Medication.all).size, 43);
const medicines = JSON.parse(JSON.stringify(data));
medicines.items = medicines.items.filter(
  (item) => !Medication.all.includes(item.id),
);
for (const id of Medication.all) {
  const group = Medication.drink.includes(id)
    ? "drink"
    : Medication.food.includes(id)
      ? "food"
      : Medication.independent.find((row) => row.id === id)?.buffId || null;
  const rate = Medication.regeneration.find((row) => row.id === id);
  const facts = item(
    id,
    group
      ? [
          b(
            group,
            group === "food"
              ? { Attack: 2 }
              : group === "drink"
                ? { Speed: 1 }
                : {},
            rate?.milliseconds || 10000,
            {
              healthPerSecond: rate?.healthPerSecond || 0,
              energyPerSecond: rate?.energyPerSecond || 0,
            },
            ["23", "24"].includes(group) ? "special" : "ordinary",
          ),
        ]
      : [],
    { kindId: "medicine", isDrink: group === "drink" },
  );
  medicines.items.push(facts);
}
for (const id of Medication.drink) {
  const value = M.evaluateSequence(medicines, [{ itemId: id }, step("coffee")]);
  assert.equal(
    value.activeBuffs.find((buff) => buff.id === "drink").sourceItemId,
    coffee.id,
  );
  assert.deepEqual(value.regen, { healthPerSecond: 0, energyPerSecond: 0 });
}
for (const id of Medication.food) {
  const value = M.evaluateSequence(medicines, [{ itemId: id }, step("weak")]);
  assert.equal(
    value.activeBuffs.find((buff) => buff.id === "food").sourceItemId,
    weak.id,
  );
}
for (const { id, buffId } of Medication.independent) {
  const value = M.evaluateSequence(medicines, [
    { itemId: id },
    step("weak"),
    step("coffee"),
  ]);
  assert(value.activeBuffs.some((buff) => buff.id === buffId));
}
for (const id of Medication.noBuff) {
  const value = M.evaluateSequence(medicines, [
    step("food"),
    step("drink"),
    { itemId: id },
  ]);
  assert.deepEqual(value.attributes, { Attack: 5, Speed: 3 });
}
for (const first of Medication.regeneration) {
  for (const second of Medication.regeneration) {
    const value = M.evaluateSequence(medicines, [
      { itemId: first.id },
      { itemId: second.id },
    ]);
    assert.deepEqual(value.regen, {
      healthPerSecond: second.healthPerSecond,
      energyPerSecond: second.energyPerSecond,
    });
    assert.equal(value.ordinaryDuration, second.milliseconds);
  }
}

// Name ordering is a presentation of final native Buff ownership. The source
// sequence and its identity remain the executable consumption contract.
{
  const fields = [
    "id",
    "name",
    "sourceSteps",
    "sourceLabel",
    "kindLabel",
    "attributes",
    "regen",
    "ordinaryDuration",
    "durationStatus",
    "notes",
    "weightedScore",
  ].sort();
  const facts = (items) => {
    const value = copy(optimization);
    value.items = items;
    return sourceMap(value);
  };
  function assertCompact(value, fixture, expectedName, expectedAttributes) {
    assert(value, "The complete native combination is still present");
    assert.equal(value.name, expectedName);
    assert.deepEqual(Object.keys(value).sort(), fields);
    assert.equal(
      value.id,
      "pair:" + JSON.stringify(value.sourceSteps),
      "Display order never becomes combination identity",
    );
    const evaluated = M.evaluateSequence(fixture, value.sourceSteps);
    assert.deepEqual(value.attributes, expectedAttributes);
    assert.deepEqual(evaluated.attributes, expectedAttributes);
    assert.deepEqual(value.regen, evaluated.regen);
    assert.equal(
      value.weightedScore,
      expectedAttributes.Attack + expectedAttributes.Speed,
    );
  }
  const displayFood = item("(O)display-food", [b("food", { Attack: 2 })], {
    name: "饮品字样但占食物效果",
    kindId: "drink",
    isDrink: true,
  });
  const displayDrink = item("(O)display-drink", [b("drink", { Speed: 3 })], {
    name: "食物字样但占饮品效果",
    kindId: "food",
    isDrink: false,
  });
  const ordinary = facts([displayDrink, displayFood]);
  const ordinaryBefore = JSON.stringify(ordinary);
  const ordinaryRow = M.findCombinations(ordinary, {
    attributeIds: ["Attack", "Speed"],
  }).rows[0];
  assertCompact(
    ordinaryRow,
    ordinary,
    "饮品字样但占食物效果 ＋ 食物字样但占饮品效果",
    { Attack: 2, Speed: 3, Defense: 0 },
  );
  assert.deepEqual(
    ordinaryRow.sourceSteps.map((step) => step.itemId),
    [displayDrink.id, displayFood.id],
    "Commuting drink-first domain order remains unchanged even when the name is food-first",
  );
  assert.equal(
    JSON.stringify(ordinary),
    ordinaryBefore,
    "Building display names does not sort or edit source facts",
  );
  assert.equal(
    M.findCombinations(ordinary, { attributeIds: ["Attack"] }).rows[0].name,
    displayFood.name,
    "A food-only match remains a complete row without an invented drink",
  );
  assert.equal(
    M.findCombinations(ordinary, { attributeIds: ["Speed"] }).rows[0].name,
    displayDrink.name,
    "A drink-only match remains a complete row without an invented food",
  );

  const early = item(
    "(O)display-early",
    [
      b("food", { Attack: 8 }),
      b("28", { Speed: 2 }, 2000, undefined, "special"),
    ],
    { name: "先用且保留独立效果", kindId: "food" },
  );
  const last = item("(O)display-last", [b("food", { Attack: 10 })], {
    name: "最终食物",
    kindId: "medicine",
  });
  const lastDrink = item("(O)display-last-drink", [b("drink", { Speed: 3 })], {
    name: "最终饮品",
    kindId: "food",
  });
  const crossed = facts([early, last, lastDrink]);
  const crossedRow = M.findCombinations(crossed, {
    attributeIds: ["Attack", "Speed"],
  }).rows.find(
    (row) =>
      row.sourceSteps.length === 3 &&
      row.attributes.Attack === 10 &&
      row.attributes.Speed === 5,
  );
  assertCompact(
    crossedRow,
    crossed,
    "最终食物 ＋ 最终饮品 ＋ 先用且保留独立效果",
    { Attack: 10, Speed: 5, Defense: 0 },
  );
  assert(
    crossedRow.sourceSteps.findIndex((step) => step.itemId === early.id) <
      crossedRow.sourceSteps.findIndex((step) => step.itemId === last.id),
    "The overwritten food must still be consumed before its replacement",
  );
  assert.equal(
    M.evaluateSequence(crossed, crossedRow.sourceSteps).activeBuffs.find(
      (buff) => buff.id === "28",
    ).sourceItemId,
    early.id,
    "The supplementary member is retained rather than clipped to a two-item display",
  );

  const sharedItem = item(
    "(O)display-same-item",
    [
      b("food", { Attack: 8 }),
      b("28", { Speed: 2 }, 2000, undefined, "special"),
    ],
    { name: "同一料理" },
  );
  const normalVariant = sharedItem.variants[0];
  sharedItem.variants.push({
    ...copy(normalVariant),
    id: sharedItem.id + "|quality:2",
    qualityId: "2",
    qualitySource: {
      ruleId: "game.CraftingPage.qi-seasoning",
      ingredientItemId: "(O)917",
      ingredientCount: 1,
      countUnit: "craft",
    },
    buffs: [b("food", { Attack: 10 })],
  });
  const variantOwners = facts([sharedItem, lastDrink]);
  const variantRow = M.findCombinations(variantOwners, {
    attributeIds: ["Attack", "Speed"],
  }).rows.find(
    (row) =>
      row.sourceSteps.length === 3 &&
      row.attributes.Attack === 10 &&
      row.attributes.Speed === 5,
  );
  assertCompact(
    variantRow,
    variantOwners,
    "同一料理（金星） ＋ 最终饮品 ＋ 同一料理",
    { Attack: 10, Speed: 5, Defense: 0 },
  );
  assert.equal(
    new Set(
      variantRow.sourceSteps
        .filter((step) => step.itemId === sharedItem.id)
        .map((step) => step.variantId),
    ).size,
    2,
    "Final ownership is matched by both item and variant ID, never item ID alone",
  );
  assert(
    variantRow.sourceSteps.findIndex(
      (step) => step.variantId === normalVariant.id,
    ) <
      variantRow.sourceSteps.findIndex(
        (step) => step.variantId === sharedItem.variants[1].id,
      ),
  );

  const both = item(
    "(O)display-both",
    [b("food", { Attack: 2 }), b("drink", { Speed: 3 })],
    { name: "同时占两槽的料理", kindId: "medicine", isDrink: true },
  );
  const extra = item(
    "(O)display-extra",
    [b("28", { Speed: 1 }, 2000, undefined, "special")],
    { name: "独立效果成员", kindId: "drink" },
  );
  const mixed = facts([extra, both]);
  const mixedRow = M.findCombinations(mixed, {
    attributeIds: ["Attack", "Speed"],
  }).rows.find((row) => row.sourceSteps.length === 2);
  assertCompact(mixedRow, mixed, "同时占两槽的料理 ＋ 独立效果成员", {
    Attack: 2,
    Speed: 4,
    Defense: 0,
  });
  assert.equal(
    mixedRow.sourceSteps.filter((step) => step.itemId === both.id).length,
    1,
    "A member owning food and drink is displayed once",
  );
  assert.equal(mixedRow.name.split(both.name).length - 1, 1);
  const specialRow = M.findCombinations(facts([extra]), {
    attributeIds: ["Speed"],
  }).rows[0];
  assert.equal(specialRow.name, extra.name);
  assert.equal(
    specialRow.sourceSteps.length,
    1,
    "Independent-effect-only matches are not discarded or padded",
  );

  const removal = item("(O)display-removal", [b("drink", { Attack: 3 })], {
    name: "移除食物效果的饮品",
    kindId: "food",
  });
  removal.variants[0].actions = [
    {
      id: "fixture:remove-food",
      kind: "remove-buff",
      buffId: "food",
      label: "明确移除食物效果",
      condition: null,
      sourceRefs: ["independent-game-rule"],
    },
  ];
  const removed = facts([early, removal]);
  const removedRow = M.findCombinations(removed, {
    attributeIds: ["Attack", "Speed"],
  }).rows.find(
    (row) => row.sourceSteps.length === 2 && row.attributes.Attack === 3,
  );
  assertCompact(
    removedRow,
    removed,
    "移除食物效果的饮品 ＋ 先用且保留独立效果",
    { Attack: 3, Speed: 2, Defense: 0 },
  );
  assert(
    removedRow.sourceSteps.findIndex((step) => step.itemId === early.id) <
      removedRow.sourceSteps.findIndex((step) => step.itemId === removal.id),
    "A removal action is not reordered to suit the display",
  );
  assert(
    !M.evaluateSequence(removed, removedRow.sourceSteps).activeBuffs.some(
      (buff) => buff.id === "food",
    ),
  );
  assert.equal(
    S.columnDefinitions(data, "pairingCandidates").find(
      (column) => column.id === "name",
    ).label,
    "名称（食物+饮品）",
  );
  for (const table of ["catalogue", "ingredients"]) {
    assert.equal(
      S.columnDefinitions(data, table).find((column) => column.id === "name")
        .label,
      "名称",
      "The pairing-only heading does not rename other tables",
    );
  }
}
// Positive ingredient lookup promotes matching native slots only in the overview.
{
  const preview = copy(data);
  const slot = (
    predicateId,
    label,
    count,
    requiredItemId,
    candidateItemIds,
  ) => ({ predicateId, label, count, requiredItemId, candidateItemIds });
  preview.recipes[0].ingredients = [
    slot("unrelated:first", "同名原料", 1, "(O)unused", ["(O)unused"]),
    slot("category:-5", "任意蛋", 2, null, ["(O)egg", "(O)unused"]),
    slot("unrelated:second", "任意蛋", 3, "(O)unused", ["(O)unused"]),
    slot("object:egg", "指定配方原料", 4, "(O)egg", ["(O)egg"]),
  ];
  preview.recipes[1].ingredients = [
    slot("unrelated:indirect:first", "其他原料", 5, "(O)unused", ["(O)unused"]),
    slot("object:a", "配置中间原料", 6, a.id, [a.id]),
    slot("unrelated:indirect:last", "另外原料", 7, "(O)unused", ["(O)unused"]),
  ];
  sourceMap(preview);
  const factsBefore = JSON.stringify(preview);
  const productions = M.productionRows(preview);
  const productionsBefore = JSON.stringify(productions);
  const uses = M.ingredientUses(preview, "(O)egg", productions);
  const direct = uses.find((value) => value.recipe.id === "recipe:a");
  const indirect = uses.find((value) => value.recipe.id === "recipe:c");
  assert.equal(
    direct.ingredients,
    "任意蛋 ×2、指定配方原料 ×4、同名原料 ×1、任意蛋 ×3",
    "Matching slots move first with stable relative order; identical labels do not create a match",
  );
  const searched = M.searchPresentation(preview, direct, "同名原料");
  assert.equal(
    searched.ingredients,
    "同名原料 ×1、任意蛋 ×2、指定配方原料 ×4、任意蛋 ×3",
  );
  assert.equal(searched.ingredientFacts, direct.ingredientFacts);
  assert.equal(searched.recipe, direct.recipe);
  assert.equal(searched.outputCount, direct.outputCount);
  assert.equal(
    direct.ingredients,
    "任意蛋 ×2、指定配方原料 ×4、同名原料 ×1、任意蛋 ×3",
  );
  assert.equal(M.searchPresentation(preview, direct, " "), direct);
  assert.equal(
    direct.matchedIngredient,
    "任意蛋 ×2、指定配方原料 ×4",
    "A category keeps its source label rather than becoming the selected concrete ingredient",
  );
  assert.equal(direct.direct, true);
  assert.equal(
    indirect.ingredients,
    "配置中间原料 ×6、其他原料 ×5、另外原料 ×7",
  );
  assert.equal(indirect.matchedIngredient, "配置中间原料 ×6");
  assert.equal(
    indirect.direct,
    false,
    "Indirect lookup promotes the actual intermediate input, without inventing the queried raw ingredient",
  );
  assert.deepEqual(
    uses.map((value) => value.id),
    productions.map((value) => value.id),
    "A preview does not reorder production rows",
  );
  for (const value of uses) {
    const original = productions.find((row) => row.id === value.id);
    assert.equal(value.ingredientFacts, original.ingredientFacts);
    assert.equal(value.recipe, original.recipe);
    assert.equal(value.outputCount, original.outputCount);
  }
  assert.equal(JSON.stringify(preview), factsBefore);
  assert.equal(
    JSON.stringify(productions),
    productionsBefore,
    "Recipe slots and production facts retain their original order and values",
  );
  const missing = M.ingredientUses(malformed, "(O)egg").find(
    (value) => value.recipe.id === "recipe:a",
  );
  assert.equal(
    missing.ingredients,
    "配置规范蛋（原始配方未提供数量）、相同中文 ×1",
  );
  assert.equal(missing.notCountable, true);
  const machinePreview = copy(goldAcq);
  const machineFact = machinePreview.acquisition.find(
    (value) => value.id === goldMachine.id,
  );
  machineFact.ingredients[1] = {
    label: "辅助原料",
    count: 1,
    requiredItemId: c.id,
    candidateItemIds: [c.id],
  };
  sourceMap(machinePreview);
  const machineProductions = M.productionRows(machinePreview);
  const machineOriginal = machineProductions.find(
    (value) => value.acquisitionFact?.id === machineFact.id,
  );
  const machine = M.ingredientUses(
    machinePreview,
    c.id,
    machineProductions,
  ).find((value) => value.id === machineOriginal.id);
  assert.equal(
    machine.ingredients,
    "辅助原料 ×1、配置规范蛋 ×2（金星）",
    "Legal acquisition slots need no predicateId and retain copied input quality after display promotion",
  );
  assert.equal(machine.matchedIngredient, "辅助原料 ×1");
  assert.equal(machine.ingredientFacts, machineOriginal.ingredientFacts);
  assert.equal(
    machineOriginal.ingredients,
    "配置规范蛋 ×2（金星）、辅助原料 ×1",
  );
  for (const [qualityIds, label] of [
    [[], "辅助原料"],
    [[0], "辅助原料（普通）"],
    [[1], "辅助原料（银星）"],
    [[2], "辅助原料（金星）"],
    [[4], "辅助原料（铱星）"],
    [[1, 2], "辅助原料（银星／金星）"],
  ]) {
    const input = copy(machinePreview);
    const fact = input.acquisition.find((value) => value.id === machineFact.id);
    fact.ingredients[1].qualityIds = qualityIds;
    const row = M.ingredientUses(input, c.id).find(
      (value) => value.id === machineOriginal.id,
    );
    assert.equal(row.matchedIngredient, label + " ×1");
    assert.equal(row.ingredients, label + " ×1、配置规范蛋 ×2（金星）");
    assert.equal(row.ingredientFacts[1].label, "辅助原料");
    const displayed = M.searchPresentation(
      input,
      row,
      "辅助原料",
      ["ingredients"],
      "ingredients",
    );
    assert.equal(displayed.ingredients, row.ingredients);
  }
}
// Human-readable match excerpts precede the complete literal search index.
{
  const snippets = copy(data);
  for (const id of [food.id, drink.id]) {
    const candidate = snippets.items.find((value) => value.id === id);
    candidate.description =
      id === food.id
        ? "每一粒糖霜的味道都不一样！"
        : "哇！这么多糖，能让你精力十足。";
    candidate.searchText = candidate.name + " " + candidate.description;
  }
  const before = JSON.stringify(snippets);
  for (const [id, slot] of [
    [food.id, "food"],
    [drink.id, "drink"],
  ]) {
    const row = M.row(
      snippets,
      snippets.items.find((value) => value.id === id),
    );
    const display = M.searchPresentation(
      snippets,
      row,
      "糖",
      ["name"],
      "catalogue",
    );
    assert.equal(M.filterRows(snippets, [row], { search: "糖" }).length, 1);
    assert(display.searchMatchText.includes("糖"));
    assert(
      !/\b(?:food|drink)\b/.test(display.searchMatchText),
      "A Chinese description match does not leak unrelated internal effect IDs",
    );
    assert.equal(
      row.searchText.endsWith(slot),
      true,
      "The original complete literal search index is unchanged",
    );
    assert.equal(
      M.filterRows(snippets, [row], { search: slot }).length,
      1,
      "Existing literal index queries keep their original membership",
    );
    assert(
      M.searchPresentation(
        snippets,
        row,
        slot,
        ["name"],
        "catalogue",
      ).searchMatchText.includes(slot),
      "An explicitly queried index term retains a truthful fallback excerpt",
    );
  }
  assert.equal(JSON.stringify(snippets), before);
}
// Minimum time is measured in normal-flow game hours, independently from the
// ordinary-duration display and after actual variant ownership is resolved.
{
  assert.equal(S.durationMillisecondsPerHour, 42000);
  const facts = (items) => {
    const value = copy(optimization);
    value.items = items;
    return sourceMap(value);
  };
  const run = (fixture, hours, attributeIds = ["Attack"]) =>
    M.findCombinations(fixture, {
      attributeIds,
      ...(hours === undefined ? {} : { minimumDurationHours: hours }),
    });
  const short = item("(O)duration-short", [b("food", { Attack: 2 }, 41999)]);
  const long = item("(O)duration-long", [b("food", { Attack: 2 }, 42000)]);
  short.variants.push({
    ...copy(short.variants[0]),
    id: "(O)duration-short|quality:2",
    qualityId: "2",
    qualitySource: {
      ruleId: "game.CraftingPage.qi-seasoning",
      ingredientItemId: "(O)917",
      ingredientCount: 1,
      countUnit: "craft",
    },
    buffs: [b("food", { Attack: 2 }, 84000)],
  });
  const sameSignature = facts([short, long]);
  const unchanged = JSON.stringify(sameSignature);
  const all = run(sameSignature);
  assert.equal(all.rows.length, 3);
  assert.deepEqual(
    run(sameSignature, 0),
    all,
    "Zero retains the complete existing result schema, identity, values and order",
  );
  assert.equal(run(sameSignature, 0.5).rows.length, 3);
  assert.deepEqual(
    run(sameSignature, 1)
      .rows.map((row) => row.sourceSteps[0].variantId)
      .sort(),
    [short.variants[1].id, long.variants[0].id].sort(),
    "Same target-value buckets must filter each actual item and quality duration",
  );
  assert.deepEqual(
    run(sameSignature, 2).rows.map((row) => row.sourceSteps[0].variantId),
    [short.variants[1].id],
  );
  assert.equal(run(sameSignature, 1.0000001).rows.length, 1);
  assert.equal(run(sameSignature, 2.0000001).rows.length, 0);
  assert.equal(JSON.stringify(sameSignature), unchanged);
  const foodTime = item("(O)duration-food", [b("food", { Attack: 2 }, 84000)]);
  const drinkTime = item("(O)duration-drink", [
    b("drink", { Speed: 1 }, 42000),
  ]);
  const mixed = facts([foodTime, drinkTime]);
  const mixedRow = run(mixed, 1, ["Attack", "Speed"]).rows[0];
  assert(mixedRow);
  assert.equal(mixedRow.ordinaryDuration, null);
  assert.equal(
    mixedRow.durationStatus,
    "multiple",
    "Filtering does not redefine the ordinary-time display",
  );
  assert.deepEqual(
    run(mixed, 2, ["Attack", "Speed"]),
    { rows: [] },
    "Every target-contributing final Buff covers the requested window",
  );
  const early = item("(O)duration-early", [
    b("food", { Attack: 9 }, 1000),
    b("28", { Speed: 2 }, 84000, undefined, "special"),
  ]);
  const last = item("(O)duration-last", [b("food", { Attack: 1 }, 84000)]);
  const covered = facts([early, last]);
  const coveredRow = run(covered, 2, ["Attack", "Speed"]).rows.find(
    (row) => row.sourceSteps.length === 2,
  );
  assert(
    coveredRow,
    "A short overridden target Buff cannot reject a valid final combination",
  );
  assert(
    coveredRow.sourceSteps.findIndex((step) => step.itemId === early.id) <
      coveredRow.sourceSteps.findIndex((step) => step.itemId === last.id),
  );
  const reverse = copy(covered);
  reverse.items[0].variants[0].buffs[0].duration.milliseconds = 84000;
  reverse.items[1].variants[0].buffs[0].duration.milliseconds = 1000;
  assert(
    !run(reverse, 2, ["Attack", "Speed"]).rows.some(
      (row) => row.sourceSteps.length === 2 && row.attributes.Attack === 1,
    ),
    "A surviving short replacement is still rejected",
  );
  const removing = item("(O)duration-remover", [
    b("drink", { Attack: 3 }, 84000),
  ]);
  removing.variants[0].actions = [
    {
      id: "duration:remove-food",
      kind: "remove-buff",
      buffId: "food",
      label: "移除食物",
      condition: null,
      sourceRefs: ["fixture"],
    },
  ];
  assert(
    run(facts([early, removing]), 2, ["Attack", "Speed"]).rows.some(
      (row) => row.sourceSteps.length === 2 && row.attributes.Attack === 3,
    ),
    "Removed short Buffs do not constrain a surviving independent target",
  );
  const regenerating = item("(O)duration-regen", [
    b(
      "regen",
      { Speed: 0 },
      21000,
      { healthPerSecond: 2, energyPerSecond: 1 },
      "special",
    ),
  ]);
  const withRegen = facts([foodTime, regenerating]);
  assert.equal(
    run(withRegen, 0.5, ["Attack", "regenHealth", "regenEnergy"]).rows.length,
    1,
  );
  assert.deepEqual(
    run(withRegen, 1, ["Attack", "regenHealth", "regenEnergy"]),
    { rows: [] },
    "Selected independent regeneration uses its own effective duration",
  );
  const unrelated = facts([
    item("(O)duration-unrelated", [
      b("food", { Attack: 2 }, 84000),
      b("28", { Speed: 3 }, 1, undefined, "special"),
    ]),
  ]);
  assert.equal(
    run(unrelated, 2).rows.length,
    1,
    "A short non-target Buff does not truncate selected gains",
  );
  assert.deepEqual(run(unrelated, 2, ["Attack", "Speed"]), { rows: [] });
  const negative = facts([
    item("(O)duration-negative", [
      b("food", { Attack: 2 }, 84000),
      b("17", { Attack: -1 }, 1, undefined, "special"),
    ]),
  ]);
  assert.equal(
    run(negative, 2).rows[0].attributes.Attack,
    1,
    "A negative-only effect expires without weakening the selected positive gain",
  );
  for (const kind of ["day", "unknown"]) {
    const fixture = facts([copy(foodTime)]);
    fixture.items[0].variants[0].buffs[0].duration = {
      kind,
      milliseconds: null,
    };
    assert.equal(run(fixture, 0).rows.length, 1);
    assert.deepEqual(
      run(fixture, 0.01),
      { rows: [] },
      kind + " does not establish a numeric game-hour guarantee",
    );
    const irrelevant = copy(unrelated);
    irrelevant.items[0].variants[0].buffs[1].duration = {
      kind,
      milliseconds: null,
    };
    assert.equal(run(irrelevant, 2).rows.length, 1);
  }
  const maximum = Number.MAX_SAFE_INTEGER / 42000;
  assert.equal(run(sameSignature, maximum).rows.length, 0);
  for (const hours of [
    null,
    "1",
    true,
    -1,
    NaN,
    Infinity,
    -Infinity,
    maximum + 1,
    {},
    [],
  ]) {
    assert.throws(
      () => run(sameSignature, hours),
      /finite nonnegative game hours/,
    );
  }
  const initial = S.defaults(data);
  assert.equal(initial.pairing.minimumDurationHours, 0);
  for (const hours of [0, 0.5, 1.25, maximum]) {
    assert.equal(
      S.patch(data, initial, { pairing: { minimumDurationHours: hours } })
        .pairing.minimumDurationHours,
      hours,
    );
  }
  for (const hours of [
    undefined,
    null,
    "1",
    true,
    -1,
    NaN,
    Infinity,
    -Infinity,
    maximum + 1,
    {},
    [],
  ]) {
    assert.equal(
      S.patch(data, initial, { pairing: { minimumDurationHours: hours } })
        .pairing.minimumDurationHours,
      0,
    );
  }
  const chosen = S.patch(data, initial, {
    filters: { search: "保留" },
    pairing: { attributeIds: ["Attack"], minimumDurationHours: 2.5 },
  });
  assert.deepEqual(
    S.normalize(data, { ...chosen, schemaVersion: 6 }),
    initial,
    "Schema6 preferences are discarded directly",
  );
  const written = [];
  const read = [];
  const values = new Map([
    ["stardew-guide-cooking-v6:modded", JSON.stringify(chosen)],
  ]);
  const store = Storage.create({
    data,
    state: S,
    storage: {
      getItem(key) {
        read.push(key);
        return values.get(key) || null;
      },
      setItem(key, value) {
        written.push(key);
        values.set(key, value);
      },
    },
  });
  assert.deepEqual(store.read(), initial);
  assert.deepEqual(read, ["stardew-guide-cooking-v8:modded"]);
  assert(store.write(chosen));
  assert.deepEqual(written, ["stardew-guide-cooking-v8:modded"]);
  assert.equal(store.read().pairing.minimumDurationHours, 2.5);
  values.set(store.key, JSON.stringify({ ...chosen, schemaVersion: 6 }));
  assert.deepEqual(
    store.read(),
    initial,
    "An obsolete value placed at the new key is not migrated",
  );
}
console.log(
  "PASS: current cooking facts, schema8 native-ID state/storage, " +
    "complete weighted matching and final effective target duration in " +
    "normal-flow game hours.",
);
// Validation indexes belong to one invocation, even for an already valid object.
{
  for (const [mutate, expected] of [
    [
      (sample) => {
        sample.items[0].variants[0].price = -1;
      },
      /invalid sale price/,
    ],
    [
      (sample) => {
        sample.recipes[0].variantIds[0] = "native:missing-recipe-variant";
      },
      /unknown recipe output variant/,
    ],
    [
      (sample) => {
        sample.acquisition.find(
          (value) => value.id === goldMachine.id,
        ).variantIds[0] = "native:missing-machine-variant";
      },
      /unknown acquisition output variant/,
    ],
    [
      (sample) => {
        sample.unlocks[0].acquisitionIds.push(normalShop.id);
      },
      /learning costs require an explicit recipe purchase/,
    ],
  ]) {
    const sample = copy(goldAcq);
    sample.itemFacts = require("../helpers/current-cooking-facts.cjs").build(
      sample,
    ).itemFacts;
    assert.doesNotThrow(() => Contract.validate(sample));
    mutate(sample);
    assert.throws(() => Contract.validate(sample), expected);
  }
}
// Missing an instance price cannot turn a usable effect into a zero-price fact.
{
  const sample = copy(data);
  const target = sample.items[0];
  const unknown = target.variants[0];
  unknown.price = null;
  unknown.salePrices = prices(null);
  unknown.priceCases = [
    {
      basePrice: 10,
      inputItemId: "(O)egg",
      inputPreserve: null,
      sourceRefs: ["fixture:price-one"],
    },
    {
      basePrice: 20,
      inputItemId: "(O)egg",
      inputPreserve: null,
      sourceRefs: ["fixture:price-two"],
    },
  ];
  const rows = M.catalogueRows(sample);
  assert.equal(rows.find((row) => row.variant.id === unknown.id).price, null);
  assert(
    M.findCombinations(sample, { attributeIds: ["Attack"] }).rows.some((row) =>
      row.sourceSteps.some((step) => step.variantId === unknown.id),
    ),
    "An unresolved sale price does not remove known usable food effects",
  );
  const known = {
    ...rows.find((row) => row.variant.id === unknown.id),
    price: 10,
  };
  assert(
    M.comparisonDifferences(
      [rows.find((row) => row.variant.id === unknown.id), known],
      S.columnDefinitions(sample, "catalogue"),
    ).includes("price"),
    "Comparison keeps unknown and known prices distinct",
  );
}
