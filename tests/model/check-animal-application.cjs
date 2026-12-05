const Fixtures = require("../helpers/effective-domain-inputs.cjs");
// Independent shared PC/mobile application contracts; no DOM or file inputs.
("use strict");
const assert = require("node:assert/strict");
const Application = require("../../web/pc/features/animals/application.js");
const State = require("../../web/pc/features/animals/state.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const object = (name, price, category = 0) => ({
  name,
  price,
  category,
  rancherEligible: false,
  contentPack: "V",
});
const hen = {
  id: "White Chicken",
  contentPack: "V",
  name: "相同译名",
  pack: "原版",
  House: "Coop",
  HarvestType: 0,
  DaysToProduce: 1,
  FriendshipForFasterProduce: -1,
  ProfessionForFasterProduce: -1,
  ProduceItemIds: [{ ItemId: "176" }],
  DeluxeProduceItemIds: [],
  GrassEatAmount: 1,
  CanEatGoldenCrackers: true,
  buy: 800,
  DaysToMature: 3,
  building: "鸡舍",
  obtain: "购买",
  acquisition: {
    methodLabel: "购买",
    requiredBuildingId: "Coop",
    buildingLabel: "鸡舍",
  },
};
const pig = {
  ...hen,
  id: "Pig",
  House: "Barn",
  HarvestType: 2,
  ProduceItemIds: [{ ItemId: "430" }],
  buy: null,
};
const route = {
  contentPacks: [],
  machines: ["mayo"],
  path: "相同路线",
  output: "306",
  price: 190,
  quality: 0,
  amount: 1,
  fuels: [["382", 1]],
  work: 2,
  steps: [
    {
      machine: "mayo",
      rule: "long",
      input: 1,
      count: 1,
      days: 2,
      minutes: null,
      calendarDays: 2,
    },
  ],
};
const fast = {
  ...route,
  work: 1,
  steps: [
    {
      machine: "mayo",
      rule: "short",
      input: 1,
      count: 1,
      days: 1,
      minutes: null,
      calendarDays: 1,
    },
  ],
};
const data = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  profile: "vanilla",
  animals: [hen, pig],
  products: [
    { id: "176", name: "鸡蛋", animalIds: [hen.id], contentPack: "V" },
    { id: "430", name: "松露", animalIds: [pig.id], contentPack: "V" },
  ],
  objects: {
    176: object("鸡蛋", 50, -5),
    430: object("松露", 625, -17),
    306: object("蛋黄酱", 190, -26),
    382: object("煤", 15),
    766: object("史莱姆", 5),
    557: object("石化史莱姆", 120),
    680: object("绿蛋", 1000),
    413: object("蓝蛋", 1750),
    437: object("红蛋", 2500),
    439: object("紫蛋", 5000),
  },
  machines: { mayo: "蛋黄酱机" },
  machinePacks: { mayo: "V" },
  routes: { 176: { 0: [route, fast] }, 430: { 0: [] } },
};
const freeze = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const part of Object.values(value)) {
      freeze(part);
    }
  }
  return value;
};
freeze(data);
const before = JSON.stringify(data);
const animalInput = Fixtures.animals(data);
const app = Application.create({ input: animalInput });
const preferences = State.patch(data, State.defaults(data), {
  planning: {
    days: 2,
    hayDays: 1,
    pigForageDaysPerSeason: 28,
    truffles: 1,
    foragingLevel: 0,
    quality: "0",
  },
});
let conditions = Conditions.selectAssumption(
  Conditions.selectAssumption(Conditions.defaults(), "coalPrice", 25),
  "hayPrice",
  5,
);
const request = { preferences, conditions };
const farming = app.query("farming", request);
const chicken = farming.allRecords.find((row) => row.id === hen.id);
for (const [reference, nativeReference, primary, methods] of [
  [
    { kind: "animal", id: hen.id },
    { kind: "animal", id: hen.id },
    "animal",
    ["purchase"],
  ],
  [
    { id: "(O)176" },
    { kind: "item", id: "(O)176" },
    "animal-product",
    ["animal"],
  ],
  [
    { id: "(O)306" },
    { kind: "item", id: "(O)306" },
    "artisan-good",
    ["machine"],
  ],
]) {
  const value = app.describe(reference);
  assert.equal(value.status, "ready");
  assert.equal(value.owner, "animals");
  assert.deepEqual(value.nativeReference, nativeReference);
  assert.equal(value.item.id, nativeReference.id);
  assert.equal(value.item.contentPack, "V");
  assert(value.brief);
  assert(value.acquisition.summary);
  assert.equal(value.classification.primaryId, primary);
  assert.deepEqual(value.acquisition.methodIds, methods);
  assert.equal(value.acquisition.factsStatus, "positive");
  assert.equal(value.coreFacts, "domain");
}
assert.deepEqual(app.describe({ id: "(O)missing" }), {
  status: "unavailable",
});
assert.deepEqual(app.describe({ kind: "animal", id: "相同译名" }), {
  status: "unavailable",
});
assert.equal(chicken.raw, 95);
assert.equal(chicken.net, 325);
assert.equal(chicken.daily, 162.5);
assert.equal(chicken.work, 2);
assert.deepEqual(chicken.products, [{ itemId: "176", probability: 1 }]);
assert.equal(chicken.display.products, "鸡蛋 100%");
assert.equal(
  chicken.choices[0].route,
  animalInput.facts.data.routes["176"]["0"][1],
);
assert.deepEqual(chicken.equipmentGroups, [
  { id: '["equipment-route","mayo"]', machineIds: ["mayo"] },
]);
assert.equal(chicken.display.equipment, "蛋黄酱机");
assert.equal(
  app.query("farming", request),
  farming,
  "Identical queries reuse their application snapshot",
);
assert.equal(
  app.query("farming", {
    ...request,
    conditions: { ...conditions, revision: 50 },
  }),
  farming,
  "Revision-only updates are not business changes",
);
const columnsOnly = State.patch(data, preferences, {
  columns: { farming: ["name", "net"] },
  visibleColumns: { farming: ["name", "net"] },
});
assert.equal(
  app.query("farming", { ...request, preferences: columnsOnly }),
  farming,
  "Presentation changes do not recompute or reorder business results",
);
const searched = app.query("farming", {
  ...request,
  preferences: State.patch(data, preferences, {
    filters: { animalSearch: "松露" },
  }),
});
assert.equal(searched.allRecords, farming.allRecords);
assert.deepEqual(
  searched.records.map((row) => row.id),
  ["Pig"],
);
const empty = app.query("farming", {
  ...request,
  preferences: State.patch(data, preferences, {
    filters: { farmingSources: [] },
  }),
});
assert.deepEqual(empty.records, []);
assert.equal(empty.allRecords, farming.allRecords);
const winter = app
  .query("farming", {
    ...request,
    preferences: State.patch(data, preferences, {
      planning: { pigForageDaysPerSeason: 0 },
    }),
  })
  .allRecords.find((row) => row.id === "Pig");
assert.equal(winter.units, 0);
assert.equal(winter.raw, -5);
assert.equal(winter.choices[0].quantity, 0);
assert.equal(winter.choices[0].route, null);
assert.equal(winter.buy, null);
const annualRequest = {
  ...request,
  preferences: State.patch(data, preferences, {
    planning: { days: 28, pigForageDaysPerSeason: 17.3, truffles: 3 },
  }),
};
const animalNumbers = (row) => [
  row.units,
  row.raw,
  row.net,
  row.daily,
  row.work,
  row.feed,
];
const referenceOther = app
  .query("farming", annualRequest)
  .allRecords.find((row) => row.id === hen.id);
for (const avg of [0, 12.75, 17.3, 28]) {
  const current = {
    ...annualRequest,
    preferences: State.patch(data, annualRequest.preferences, {
      planning: { pigForageDaysPerSeason: avg },
    }),
  };
  const rows = app.query("farming", current).allRecords;
  assert(Math.abs(rows.find((row) => row.id === "Pig").units - avg * 3) < 1e-9);
  assert.deepEqual(
    animalNumbers(rows.find((row) => row.id === hen.id)),
    animalNumbers(referenceOther),
    "Pig inputs do not change another animal",
  );
  for (const days of [14, 112]) {
    const scaled = {
      ...current,
      preferences: State.patch(data, current.preferences, {
        planning: { days },
      }),
    };
    assert(
      Math.abs(
        app.query("farming", scaled).allRecords.find((row) => row.id === "Pig")
          .units -
          (days / 28) * avg * 3,
      ) < 1e-9,
    );
  }
}
const manual = State.patch(data, annualRequest.preferences, {
  planning: { truffles: 2.125, friendship: 500 },
});
assert.equal(manual.planning.truffles, 2.125);
assert(
  Math.abs(
    app.planning({ preferences: manual, conditions }).pigPlanning
      .friendshipReferenceTruffles - 1.5,
  ) < 1e-9,
);
const products = app.query("products", request);
const eggs = products.allRecords.filter((row) => row.itemId === "176");
assert.deepEqual(
  eggs.map((row) => row.preferred),
  [false, true, true],
);
assert(eggs.every((row) => typeof row.preferred === "boolean"));
assert.equal(eggs[1].display.preferred, "加工增值最高");
assert.equal(eggs[1].route, animalInput.facts.data.routes["176"]["0"][0]);
assert.equal(eggs[0].batchMinutes, null);
assert.deepEqual(
  eggs.map((row) => [row.raw, row.gross, row.net, row.gain]),
  [
    [50, 50, 50, 0],
    [50, 190, 165, 115],
    [50, 190, 165, 115],
  ],
  "The shared PC/mobile application exposes final sales separately from auxiliary-adjusted net and gain",
);
for (const direction of [1, -1]) {
  const sorted = app.query("products", {
    ...request,
    preferences: State.patch(data, preferences, {
      sorts: { products: ["batch", direction] },
    }),
  }).records;
  assert.equal(sorted.at(-1).batchMinutes, null);
  const real = sorted
    .filter((row) => row.batchMinutes !== null)
    .map((row) => row.batchMinutes);
  assert.deepEqual(real, direction === 1 ? [1600, 3200] : [3200, 1600]);
}
const equalReturns = app
  .query("products", {
    ...request,
    preferences: State.patch(data, preferences, {
      sorts: { products: ["gross", -1] },
    }),
  })
  .records.filter((row) => row.itemId === "176" && row.route);
assert.deepEqual(
  equalReturns.map((row) => row.id),
  eggs.slice(1).map((row) => row.id),
  "Equal gross values retain declared source order",
);
assert.equal(
  app.query("products", {
    ...request,
    preferences: State.patch(data, preferences, {
      planning: { pigForageDaysPerSeason: 0, truffles: 99 },
    }),
  }).allRecords,
  products.allRecords,
  "Pig planning does not invalidate per-input products",
);
const productPeriod = app.query("products", {
  ...request,
  preferences: State.patch(data, preferences, {
    planning: { days: 112, hayDays: 112 },
  }),
});
assert.equal(
  productPeriod.allRecords,
  products.allRecords,
  "Farming period does not change per-input processing",
);
const noDevices = {
  ...request,
  preferences: State.updateDevices(data, preferences, [["mayo", false]]),
};
const direct = app.query("products", noDevices);
assert(direct.records.every((row) => row.route === null));
assert.equal(
  app.lookup("products", eggs[1].id, noDevices),
  null,
  "Removed routes cannot return stale detail",
);
assert.equal(app.lookup("products", eggs[0].id, noDevices).work, 0);
const isolatedRequest = {
  ...noDevices,
  preferences: State.patch(data, noDevices.preferences, {
    filters: {
      productsSources: [],
      productSearch: "no match",
      house: "Barn",
      productQuality: "4",
    },
  }),
};
const isolatedBefore = JSON.stringify(isolatedRequest.preferences);
assert.equal(
  app.inputDetail,
  undefined,
  "The name-only full-processing input detail API is retired",
);
const unfilteredRoute = app.routeDetail(
  {
    input: { kind: "animal-product", itemId: "176", quality: 0 },
    id: eggs[1].id,
  },
  isolatedRequest,
);
assert.equal(unfilteredRoute.id, eggs[1].id);
assert.equal(unfilteredRoute.route.output, "306");
assert.equal(unfilteredRoute.gross, 190);
assert.equal(JSON.stringify(isolatedRequest.preferences), isolatedBefore);
const entity = app.animalDetail(hen.id, { conditions: request.conditions });
const entityNoPrefs = app.animalDetail(hen.id, {
  conditions: request.conditions,
  preferences: new Proxy(
    {},
    {
      get() {
        throw new Error("Entity must not access planner preferences");
      },
    },
  ),
});
assert.deepEqual(entityNoPrefs, entity);
assert.equal(entity.animal.id, hen.id);
assert.equal(entity.animal.matureDays, 3);
assert.deepEqual(
  entity.products.map((row) => [row.kind, row.itemId, row.minFriendship]),
  [["normal", "176", 0]],
);
assert.deepEqual(
  entity.products[0].prices.map((row) => [row.quality, row.sale]),
  [
    [0, 50],
    [1, 62],
    [2, 75],
    [4, 100],
  ],
);
assert(!Object.hasOwn(entity.animal, "net"));
assert.deepEqual(
  app.animalDetail("missing", { conditions: request.conditions }),
  { status: "unavailable" },
);
assert.throws(
  () =>
    app.animalDetail("相同译名", { conditions: request.conditions }).animal.id,
);
assert.throws(
  () => app.animalDetail(" White Chicken", { conditions: request.conditions }),
  /native ID/,
);
const completeData = structuredClone(data);
completeData.animals[0].ProduceItemIds.push({
  Id: "rare",
  ItemId: "174",
  MinimumFriendship: 999,
  Condition: "RANDOM 0.01",
  conditionProbability: 0.01,
});
completeData.animals[0].DeluxeProduceItemIds = [
  { Id: "deluxe", ItemId: "174", MinimumFriendship: 500 },
];
completeData.animals[0].DeluxeProduceMinimumFriendship = 200;
completeData.objects["174"] = object("同名鸡蛋", 95, -5);
const completeApp = Application.create({
  input: Fixtures.animals(completeData),
});
const complete = completeApp.animalDetail(hen.id, {
  conditions: request.conditions,
});
assert.deepEqual(
  complete.products.map((row) => [
    row.kind,
    row.itemId,
    row.minFriendship,
    row.conditionProbability,
  ]),
  [
    ["normal", "176", 0, 1],
    ["normal", "174", 999, 0.01],
    ["deluxe", "174", 500, 1],
  ],
  "All normal, conditional and deluxe products remain visible regardless of current friendship",
);
assert.equal(new Set(complete.products.map((row) => row.ruleId)).size, 3);
assert.equal(complete.deluxe.minFriendship, 200);
completeApp.dispose();
assert.throws(() => completeApp.animalDetail(hen.id), /disposed/);
const rawFacet = app.itemFacet(
  { id: "(O)176", quality: 4, preserve: null },
  request.conditions,
);
assert.equal(rawFacet.status, "ready");
assert.equal(
  rawFacet.selectedVariantId,
  JSON.stringify(["item-variant", "(O)176", 4, null]),
);
assert.deepEqual(
  rawFacet.variants.map((variant) => variant.quality),
  [0, 1, 2, 4],
);
assert(rawFacet.variants.every((variant) => variant.flavorLabel === "原味"));
assert.deepEqual(
  rawFacet.sections.find((section) => section.id === "animal-product-prices")
    .rows.values,
  [
    ["普通", 50],
    ["银星", 62],
    ["金星", 75],
    ["铱星", 100],
  ],
);
assert.equal(
  rawFacet.acquisitions[0].id,
  JSON.stringify(["animal-source", "White Chicken", "(O)176"]),
);
assert(
  !rawFacet.sections.some((section) => section.id === "animal-product-sources"),
);
assert(
  !rawFacet.sections.some((section) =>
    ["animal-product-processing", "animal-processed-sources"].includes(
      section.id,
    ),
  ),
);
assert.deepEqual(
  app.itemFacet(
    { id: "(O)176", quality: 4, preserve: null },
    request.conditions,
  ),
  rawFacet,
  "Entity facets do not consume table snapshots",
);
const mayoFacet = app.itemFacet(
  { id: "(O)306", quality: 0, preserve: null },
  request.conditions,
);
assert.equal(mayoFacet.status, "ready");
assert.deepEqual(
  mayoFacet.sections.map((section) => section.id),
  ["processing-product-price"],
  "Public item output keeps its own price without retired route tables",
);
assert.equal(
  mayoFacet.selectedVariantId,
  JSON.stringify(["item-variant", "(O)306", 0, null]),
);
assert.equal(
  app.itemFacet({ id: "(O)306", quality: 4 }, request.conditions)
    .selectedVariantId,
  null,
);
for (const ref of [
  { id: "(O)176", quality: 3 },
  { id: "(O)176", quality: 0, preserve: "(O)176" },
  { id: "(O)176", variantId: "unknown-current" },
]) {
  const result = app.itemFacet(ref, request.conditions);
  assert.equal(result.selectedVariantId, null);
  assert.deepEqual(
    result.sections,
    [],
    "Unmatched explicit variants never show another quality or source",
  );
}
assert.deepEqual(app.itemFacet({ id: "(O)missing" }, request.conditions), {
  status: "unavailable",
});
assert.deepEqual(
  app
    .itemFacet({ id: "(O)176" }, request.conditions)
    .sections.find((section) => section.id === "animal-product-prices").rows
    .values,
  [
    ["普通", 50],
    ["银星", 62],
    ["金星", 75],
    ["铱星", 100],
  ],
);
assert.equal(JSON.stringify(isolatedRequest.preferences), isolatedBefore);
// The item provider only reads native states/prices; a full route producer is forbidden here.
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const RealModel = require("../../web/core/domains/animals/planning.js");
const RealProcessing = require("../../web/pc/features/animals/processing-model.js");
const itemContext = vm.createContext({
  GuideEntityDescriptor: require("../../web/pc/features/items/descriptor.js"),
  AnimalModel: {
    ...RealModel,
    create(...args) {
      const owner = RealModel.create(...args);
      return {
        ...owner,
        productRows() {
          throw new Error(
            "Item provider must not build full product route results",
          );
        },
      };
    },
  },
  AnimalPresenter: require("../../web/pc/features/animals/presenter.js"),
  AnimalState: State,
  GuideAnimalContentModel: require("../../web/pc/features/animals/content-model.js"),
  GuideEffectiveInput: Fixtures.Input,
  AnimalProcessingModel: {
    ...RealProcessing,
    rows() {
      throw new Error("Item provider must not build processing atlas rows");
    },
  },
  GuideProcessingAtlasState: require("../../web/pc/ui/processing-atlas-state.js"),
  GuideSearchText: require("../../web/pc/ui/search-text.js"),
  GuideConditions: Conditions,
  GuideSemanticColumns: require("../../web/pc/ui/semantic-columns.js"),
});
vm.runInContext(
  fs.readFileSync(
    path.resolve(__dirname, "../../web/pc/features/animals/application.js"),
    "utf8",
  ),
  itemContext,
);
const itemOnly = itemContext.AnimalApplication.create({
  input: Fixtures.animals(data),
});
assert.equal(
  itemOnly
    .itemFacet({ id: "(O)176", quality: 4, preserve: null }, request.conditions)
    .sections.find((section) => section.id === "animal-product-prices").rows
    .values[3][1],
  100,
);
assert.equal(
  itemOnly.itemFacet(
    { id: "(O)306", quality: 0, preserve: null },
    request.conditions,
  ).selectedVariantId,
  JSON.stringify(["item-variant", "(O)306", 0, null]),
);
itemOnly.dispose();
const directAnimal = app.lookup("farming", hen.id, noDevices);
assert.deepEqual(directAnimal.equipmentGroups, [
  { id: '["equipment-route"]', machineIds: [] },
]);
assert.equal(directAnimal.display.equipment, "直接出售（无需设备）");
assert.equal(
  app.lookup("farming", hen.id, request).display.equipment,
  "蛋黄酱机",
  "Restoring devices invalidates the adopted equipment projection",
);
for (const direction of [1, -1]) {
  const sorted = app.query("farming", {
    ...request,
    preferences: State.patch(data, preferences, {
      sorts: { farming: ["equipment", direction] },
    }),
  }).records;
  assert.deepEqual(
    sorted.map((row) => row.id),
    [...farming.records]
      .sort(
        (a, b) =>
          a.display.equipment.localeCompare(b.display.equipment, "zh-CN") *
          direction,
      )
      .map((row) => row.id),
    "Equipment sorting consumes the explicit display field and preserves record identity",
  );
}
const target = app.query("products", {
  ...request,
  entity: { kind: "product", id: "306" },
  preferences: State.patch(data, preferences, {
    filters: { productsSources: [], productSearch: "no match" },
  }),
});
assert.equal(target.records.length, 2);
assert(
  target.records.every((row) => row.route.output === "306"),
  "Public entity targeting uses current IDs without overwriting saved filters",
);
assert.equal(preferences.filters.productSearch, "");
conditions = Conditions.selectAssumption(conditions, "coalPrice", 200);
const expensive = app
  .query("products", { preferences, conditions })
  .allRecords.filter((row) => row.itemId === "176");
assert.deepEqual(
  expensive.map((row) => [row.gain, row.preferred]),
  [
    [0, true],
    [-60, false],
    [-60, false],
  ],
);
assert.deepEqual(
  expensive.map((row) => row.gross),
  [50, 190, 190],
  "A new coal assumption invalidates economics without subtracting fuel from final-product sales",
);
const slime = app.query("slime", request);
const weekly = app.query("slime", {
  ...request,
  preferences: State.patch(data, preferences, { planning: { slimeDays: 7 } }),
});
assert.equal(weekly.slime.raw, slime.slime.raw);
assert.equal(weekly.slime.periodTotals.raw, slime.slime.raw * 7);
assert.equal(weekly.slime.eggGain, 1002.8125);
assert.equal(weekly.records.at(-1).id, "slime-egg:expected");
const onlyGreen = app.query("slime", {
  ...request,
  preferences: State.patch(data, preferences, {
    filters: { slimeSearch: "绿" },
  }),
});
assert.deepEqual(
  onlyGreen.records.map((row) => row.id),
  ["slime-egg:680", "slime-egg:expected"],
);
assert.equal(onlyGreen.records[0].probability, 0.64125);
assert.equal(onlyGreen.records.at(-1).price, 1502.8125);
for (const [slimes, water, balls] of [
  [0, 4, 0],
  [4, 4, 0],
  [5, 4, 1],
  [9, 4, 1],
  [10, 4, 2],
  [20, 0, 0],
  [20, 3, 3],
  [20, 4, 4],
]) {
  const result = app.query("slime", {
    ...request,
    preferences: State.patch(data, preferences, {
      planning: { slimes, water },
    }),
  });
  assert.equal(result.slime.balls, balls);
}
const translated = structuredClone(data);
translated.animals.forEach((animal) => (animal.name = "全部相同"));
translated.routes["176"]["0"].forEach((value) => (value.path = "Translated"));
const translatedApp = Application.create({
  input: Fixtures.animals(translated),
});
assert.deepEqual(
  translatedApp
    .query("products", request)
    .allRecords.map((row) => [row.id, row.net, row.preferred]),
  products.allRecords.map((row) => [row.id, row.net, row.preferred]),
);
translatedApp.dispose();
assert.equal(JSON.stringify(data), before);
assert.equal(app.dispose(), true);
assert.equal(app.dispose(), false);
assert.throws(() => app.query("farming", request), /disposed/);
assert.throws(() => app.lookup("farming", hen.id, request), /disposed/);
{
  const current = Application.create({ input: Fixtures.animals(data) });
  const animalRef = { kind: "animal", id: hen.id };
  const facet = current.entityFacet(animalRef, request.conditions);
  const truffle = current.itemFacet({ id: "(O)430" }, request.conditions);
  assert.equal(facet.status, "ready");
  assert.equal(facet.item.id, hen.id);
  assert.equal(facet.item.sourceLabel, "原版");
  assert.deepEqual(facet.variants, []);
  assert.equal(facet.selectedVariantId, null);
  assert.deepEqual(
    facet.sections.find((section) => section.id.startsWith("animal-product:"))
      .rows.values,
    [
      ["普通", 50],
      ["银星", 62],
      ["金星", 75],
      ["铱星", 100],
    ],
  );
  assert.deepEqual(
    facet.sections.find((section) => section.id.startsWith("animal-product:"))
      .facts[0].value.tokens,
    [{ type: "link", label: "鸡蛋", reference: { id: "(O)176" } }],
  );
  assert(
    !facet.sections.find((section) => section.id.startsWith("animal-product:"))
      .links,
  );
  assert.deepEqual(
    current.itemFacet({ id: "(O)176" }, request.conditions).acquisitions[0]
      .reference,
    animalRef,
    "Animal sources navigate by native animal ID",
  );
  assert.deepEqual(truffle.acquisitions[0].reference, {
    kind: "animal",
    id: "Pig",
  });
  assert.match(truffle.acquisitions[0].condition, /室外/);
  assert.match(truffle.acquisitions[0].condition, /非冬季、非雨天/);
  assert.match(truffle.acquisitions[0].condition, /空地/);
  const pigFacet = current.entityFacet(
    { kind: "animal", id: "Pig" },
    request.conditions,
  );
  assert(
    pigFacet.sections[0].paragraphs.some((value) =>
      value.includes("采集品质规则"),
    ),
  );
  assert.deepEqual(current.entityFacet({ kind: "animal", id: "missing" }), {
    status: "unavailable",
  });
  assert.throws(
    () => current.entityFacet({ kind: "item", id: "(O)176" }),
    /animal entity/,
  );
  assert.throws(
    () => current.entityFacet({ kind: "animal", id: " White Chicken" }),
    /native ID/,
  );
  assert.throws(
    () => current.entityFacet({ kind: "animal", id: hen.id, quality: 0 }),
    /animal entity/,
  );
  current.dispose();
  assert.throws(() => current.entityFacet(animalRef), /disposed/);
  const varied = structuredClone(data);
  varied.objects["174"] = object("同名鸡蛋", 95, -5);
  varied.animals[0].ProduceItemIds.push(
    {
      Id: "rare",
      ItemId: "174",
      MinimumFriendship: 999,
      Condition: "RANDOM 0.01",
      conditionProbability: 0.01,
    },
    {
      Id: "pending",
      ItemId: "174",
      MinimumFriendship: 0,
      Condition: "PLAYER_NATIVE_UNRESOLVED",
      conditionProbability: null,
    },
  );
  varied.animals[0].DeluxeProduceItemIds = [
    { Id: "deluxe", ItemId: "174", MinimumFriendship: 500 },
  ];
  varied.animals[0].DeluxeProduceMinimumFriendship = 200;
  varied.products.push({
    id: "174",
    name: "同名鸡蛋",
    animalIds: [hen.id],
    contentPack: "V",
  });
  const variedBefore = JSON.stringify(varied);
  const complete = Application.create({ input: Fixtures.animals(varied) });
  const result = complete.entityFacet(animalRef, request.conditions);
  const productSections = result.sections.filter((section) =>
    section.id.startsWith("animal-product:"),
  );
  assert.equal(
    productSections.length,
    4,
    "All normal, rare, unresolved and deluxe rules remain separately identified",
  );
  assert.equal(new Set(productSections.map((section) => section.id)).size, 4);
  assert(
    productSections.some((section) =>
      section.paragraphs.some((value) =>
        value.includes("候选判定概率 1%（不是最终产出率）"),
      ),
    ),
  );
  assert(
    productSections.some((section) =>
      section.paragraphs.some((value) => value.includes("具体要求待核实")),
    ),
  );
  assert(
    !JSON.stringify(
      result.sections.map(({ title, paragraphs, facts, rows }) => ({
        title,
        paragraphs,
        facts,
        rows,
      })),
    ).includes("PLAYER_NATIVE_UNRESOLVED"),
  );
  assert(productSections.every((section) => section.rows.values.length === 4));
  const shared = complete.itemFacet({ id: "(O)174" }, request.conditions)
    .acquisitions[0].condition;
  assert.match(shared, /好感度至少 999/);
  assert.match(shared, /好感度至少 500/);
  assert.match(
    shared,
    /；或：/,
    "Alternative native rules are not collapsed to the highest minimum friendship",
  );
  assert.match(shared, /候选判定概率 1%/);
  assert.match(shared, /具体要求待核实/);
  assert.equal(JSON.stringify(varied), variedBefore);
  complete.dispose();
  const incomplete = structuredClone(data);
  delete incomplete.animals[0].HarvestType;
  const uncertain = Application.create({ input: Fixtures.animals(incomplete) });
  const unknown = uncertain.entityFacet(animalRef, request.conditions);
  assert(
    unknown.sections[0].paragraphs.some((value) =>
      value.includes("额外限制待核实"),
    ),
  );
  assert.equal(
    unknown.sections[0].facts.find((fact) => fact.label === "收集方式").value,
    "采集方式待核实",
  );
  const broken = structuredClone(data);
  broken.animals[0].ProduceItemIds.push({
    Id: "missing-object",
    ItemId: "native.missing",
  });
  const invalid = Application.create({ input: Fixtures.animals(broken) });
  assert.throws(
    () => invalid.entityFacet(animalRef),
    /Missing animal entity product/,
  );
  invalid.dispose();
  const scoped = structuredClone(data);
  scoped.profile = "modded";
  scoped.animals.push({
    ...structuredClone(hen),
    id: "ES.NativeBird",
    contentPack: "ES",
    ProduceItemIds: [{ ItemId: "ES.NativeEgg" }],
  });
  scoped.objects["ES.NativeEgg"] = {
    ...object("同名鸡蛋", 60),
    contentPack: "ES",
  };
  scoped.products.push({
    id: "ES.NativeEgg",
    name: "同名鸡蛋",
    animalIds: ["ES.NativeBird"],
    contentPack: "ES",
  });
  const partial = Application.create({ input: Fixtures.animals(scoped, []) });
  const full = Application.create({ input: Fixtures.animals(scoped) });
  assert.deepEqual(
    partial.entityFacet({ kind: "animal", id: "ES.NativeBird" }),
    { status: "unavailable" },
  );
  assert.equal(
    full.entityFacet({ kind: "animal", id: "ES.NativeBird" }).item.sourceLabel,
    "东斯卡普（ES）",
  );
  partial.dispose();
  full.dispose();
}
console.log(
  "PASS: shared animal application queries, cache dependencies, " +
    "raw/display separation, stable sort/detail/target, null/zero, " +
    "visibility independence, slime units, native public animal facets, " +
    "all-quality products, rare/pending candidate conditions and outdoor " +
    "DigUp restrictions.",
);

{
  const sample = structuredClone(data);
  const sheep = {
    ...structuredClone(hen),
    id: "Sheep",
    name: "绵羊",
    House: "Barn",
    ProduceItemIds: [{ ItemId: "440" }],
  };
  sample.animals.push(sheep);
  sample.products.push({
    id: "440",
    name: "羊毛",
    animalIds: ["Sheep"],
    contentPack: "V",
  });
  sample.objects["440"] = { ...object("羊毛", 340, -18), type: "Basic" };
  sample.objects["428"] = {
    ...object("布料", 470, -26),
    type: "Basic",
    rancherEligible: true,
  };
  sample.machines["17"] = "织布机";
  sample.machinePacks["17"] = "V";
  sample.routes["440"] = {
    0: [
      {
        ...structuredClone(fast),
        machines: ["17"],
        output: "428",
        price: 470,
        quality: 0,
        fuels: [],
        steps: [
          {
            machine: "17",
            rule: "Default",
            inputItemId: "440",
            outputItemId: "428",
            outputQuality: 0,
            input: 1,
            count: 1,
            days: 0.15,
            minutes: 240,
            calendarDays: null,
            source: "Data/Machines:(BC)17",
          },
        ],
      },
    ],
  };
  const local = Application.create({
    input: require("../helpers/effective-domain-inputs.cjs").animals(sample),
  });
  const base = Conditions.defaults();
  const reference = { id: "(O)428", quality: 0, preserve: null };
  const priceOf = (conditions) =>
    local
      .itemFacet(reference, conditions)
      .sections.find((section) => section.id === "animal-product-prices");
  const rancher = Conditions.selectProfession(base, "farming", 5, "0");
  const artisan = Conditions.selectProfession(
    Conditions.selectProfession(base, "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  for (const [condition, expected] of [
    [base, 470],
    [rancher, 564],
    [artisan, 658],
  ]) {
    const section = priceOf(condition);
    assert.deepEqual(section.rows.values, [["普通", expected]]);
    assert.equal(local.itemFacet(reference, condition).variants.length, 1);
  }
  assert(
    !local
      .itemFacet({ ...reference, quality: 1 }, base)
      .sections.some((section) => section.id === "animal-product-prices"),
  );
  assert(
    !local
      .itemFacet({ ...reference, preserve: "(O)440" }, base)
      .sections.some((section) => section.id === "animal-product-prices"),
  );
  const nativeFacet = local.itemFacet(reference, base);
  const ItemModel = require("../../web/pc/features/items/model.js");
  const combined = ItemModel.combine(reference, [
    { owner: "animals", value: nativeFacet },
    {
      owner: "cooking",
      value: {
        ...nativeFacet,
        sections: [
          {
            id: "cooking-detail-event-prices",
            priceItemIds: ["(O)428"],
            title: "售价",
            rows: { columns: ["品质", "售价（g）"], values: [["普通", 517]] },
          },
        ],
      },
    },
  ]);
  assert.equal(
    combined.sections.filter(
      (section) =>
        section.id.endsWith("animal-product-prices") ||
        section.id.endsWith("cooking-detail-event-prices"),
    ).length,
    1,
  );
  assert(
    combined.sections.some((section) =>
      section.id.endsWith("cooking-detail-event-prices"),
    ),
  );
  const entries = local.entries();
  assert(entries.some((entry) => entry.nativeReference.id === "(O)428"));
  assert(
    entries.some(
      (entry) =>
        entry.nativeReference.kind === "animal" &&
        entry.nativeReference.id === "Sheep",
    ),
  );
  assert.equal(
    new Set(entries.map((entry) => JSON.stringify(entry.nativeReference))).size,
    entries.length,
  );
  assert(
    entries.every(
      (entry) => entry.status === "ready" && entry.owner === "animals",
    ),
  );
  local.dispose();
  console.log(
    "PASS: native cloth route price owner, legal ordinary quality, " +
      "profession pricing, complete cooking priority and preference-free " +
      "animal entries.",
  );
}

{
  const sample = structuredClone(data);
  const routes = [0, 2].map((quality) => ({
    ...structuredClone(route),
    quality,
    preserve: "176",
    steps: [{ ...structuredClone(route.steps[0]), preserve: "176" }],
  }));
  sample.routes["176"] = { 0: routes };
  const frozen = JSON.stringify(sample);
  const local = Application.create({ input: Fixtures.animals(sample) });
  const ref = { id: "(O)306", quality: 2, preserve: "(O)176" };
  const facet = local.itemFacet(ref, Conditions.defaults());
  const section = facet.sections.find(
    (section) => section.id === "processing-product-price",
  );
  assert.deepEqual(section.priceItemIds, ["(O)306"]);
  assert.deepEqual(section.facts, [{ label: "口味", value: "鸡蛋" }]);
  assert.deepEqual(section.rows.columnKinds, ["enum", "number"]);
  assert.deepEqual(section.rows.values, [
    [
      "普通",
      {
        type: "item-price",
        itemId: "(O)306",
        quality: 0,
        preserve: "(O)176",
        amount: 190,
      },
    ],
    [
      "金星",
      {
        type: "item-price",
        itemId: "(O)306",
        quality: 2,
        preserve: "(O)176",
        amount: 285,
      },
    ],
  ]);
  assert(
    !local
      .itemFacet({ ...ref, preserve: "(O)430" }, Conditions.defaults())
      .sections.some((section) => section.id === "processing-product-price"),
  );
  const atlas =
    require("../../web/pc/features/animals/processing-model.js").rows(
      Fixtures.animals(sample).facts.visibleData,
      {
        ...Conditions.derive(Conditions.defaults()),
        coal: 15,
        devices: ["mayo"],
      },
    );
  assert(
    atlas
      .filter((row) => row.outputId === "306")
      .every((row) => row.products[0].preserve === "176"),
    "Existing atlas product references retain the same native flavor as the detail",
  );
  const strict = structuredClone(Fixtures.animals(sample).facts.data);
  delete strict.routes["176"]["0"][0].preserve;
  assert.throws(
    () =>
      require("../../web/pc/features/animals/content-model.js").resolve(
        strict,
        Fixtures.context("vanilla"),
      ),
    /preserve/,
  );
  assert.equal(JSON.stringify(sample), frozen);
  local.dispose();
  console.log(
    "PASS: native animal processing flavor, all legal qualities in one " +
      "price section, strict current preserve and unchanged atlas references.",
  );
}
