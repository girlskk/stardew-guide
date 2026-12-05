// Independent state and I/O contracts. No DOM, generated HTML or old settings.
"use strict";
const assert = require("node:assert/strict");
const S = require("../../web/pc/features/animals/state.js");
const Storage = require("../../web/pc/features/animals/storage.js");
const Life = require("../../web/pc/platform/page-lifecycle.js");
const C = require("../../web/pc/contracts/global-conditions.js");
const Animals = require("../../web/core/domains/animals/planning.js");
function checkPigPlanningGuards() {
  const fixture = require("../helpers/pig-planning-fixture.cjs");
  const failures = [];
  const reject = (id, change) => {
    const facts = structuredClone(fixture);
    change(facts);
    failures.push(id);
    assert.throws(
      () => Animals.create({ pigPlanning: facts }),
      /Current explicit pig planning facts/,
      id,
    );
  };
  for (const key of Object.keys(fixture)) {
    reject("missing:" + key, (facts) => delete facts[key]);
  }
  const bad = {
    seasonDays: [0, -1, 1.5, NaN, Infinity],
    seasonsPerYear: [0, -1, 1.5, NaN, Infinity],
    defaultForageDaysPerSeason: [-1, 29, NaN, Infinity],
    defaultTrufflesPerForageDay: [-1, NaN, Infinity],
    continuationFriendshipDivisor: [1000, -1, NaN, Infinity],
    referenceAnnualWeatherDays: [-1, 113, NaN, Infinity],
    firstYearAnnualWeatherDays: [-1, 113, NaN, Infinity],
  };
  for (const [key, values] of Object.entries(bad)) {
    for (const value of values) {
      reject(key + ":" + String(value), (facts) => (facts[key] = value));
    }
  }
  for (const value of [-1, 29, NaN, Infinity]) {
    reject(
      "seasonReference:" + String(value),
      (facts) => (facts.referenceWeatherDaysBySeason.spring = value),
    );
  }
  for (const value of [[], [""], ["duplicate", "duplicate"], [1]]) {
    reject(
      "sourceRefs:" + JSON.stringify(value),
      (facts) => (facts.sourceRefs = value),
    );
  }
  const model = Animals.create({ pigPlanning: structuredClone(fixture) });
  assert(model);
  return failures.length;
}
const pigGuardCases = checkPigPlanningGuards();
if (process.argv.includes("--pig-planning-guards-only")) {
  console.log(
    JSON.stringify({
      status: "passed",
      scope:
        "Current D.pigPlanning missing fields, illegal numbers and native source identity",
      rejectedCases: pigGuardCases,
    }),
  );
  process.exit(0);
}
require("./check-animal-presentation.cjs");
// Deliberately equal translated names: identity/House cannot be inferred from
// the display label. A shared product has both owners and must match either.
const ownerData = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  animals: [
    { id: "stable:coop", name: "相同译名", House: "Coop" },
    { id: "stable:barn", name: "相同译名", House: "Barn" },
  ],
};
const ownerModel = Animals.create(ownerData);
const sharedProduct = {
  id: "stable:product",
  animals: ["untrusted display"],
  animalIds: ["stable:coop", "stable:barn"],
};
assert.deepEqual(
  ownerModel.productOwners(sharedProduct, "Coop").map((animal) => animal.id),
  ["stable:coop"],
);
assert.deepEqual(
  ownerModel.productOwners(sharedProduct, "Barn").map((animal) => animal.id),
  ["stable:barn"],
);
assert.deepEqual(
  ownerModel.productOwners(sharedProduct).map((animal) => animal.id),
  ["stable:coop", "stable:barn"],
);
assert.throws(
  () => ownerModel.productOwners({ ...sharedProduct, animalIds: ["unknown"] }),
  /Unknown animal owner/,
);
assert.throws(
  () => ownerModel.productOwners({ ...sharedProduct, animalIds: [] }),
  /invalid explicit animal owners/,
);
assert.throws(
  () =>
    ownerModel.productOwners({
      ...sharedProduct,
      animalIds: ["stable:coop", "stable:coop"],
    }),
  /invalid explicit animal owners/,
);
assert.throws(
  () => ownerModel.productOwners(sharedProduct, "translated Barn"),
  /Invalid animal building/,
);
const route = {
  machines: ["mayo"],
  output: "306",
  quality: 0,
  amount: 1,
  fuels: [],
  path: "蛋黄酱",
  steps: [{ machine: "mayo", rule: "egg", input: 1, count: 1, days: 0.5 }],
};
const data = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  profile: "modded",
  animals: [
    { id: "base:animal", contentPack: "V", House: "Coop" },
    { id: "mod:animal", contentPack: "SVE", House: "Barn" },
  ],
  products: [
    { id: "176", contentPack: "V", animalIds: ["base:animal"] },
    { id: "mod:product", contentPack: "SVE", animalIds: ["mod:animal"] },
  ],
  objects: Object.fromEntries(
    ["680", "413", "437", "439"].map((id) => [id, { contentPack: "V" }]),
  ),
  routes: { 176: { 0: [route, { ...route, machines: ["hidden"] }] } },
  machines: { mayo: "蛋黄酱机", hidden: "隐藏设备" },
};
const visible = { ...data, routes: { 176: { 0: [route] } } };
const defaults = S.defaults(data);
assert.deepEqual(defaults.devices, { mayo: true, hidden: true });
assert.equal(defaults.schemaVersion, 10);
for (const [kind, definitions] of Object.entries(S.tableColumns)) {
  assert.equal(
    definitions.length,
    new Set(definitions.map((column) => column.id)).size,
  );
  assert(
    definitions.every(
      (column) =>
        typeof column.getValue === "function" &&
        typeof column.format === "function" &&
        Object.hasOwn(column, "unit") &&
        ["text", "number"].includes(column.kind),
    ),
  );
  assert.equal(
    definitions
      .filter((column) => column.fixed)
      .map((column) => column.id)
      .join(","),
    "name",
  );
  assert.deepEqual(
    defaults.columns[kind],
    kind === "products"
      ? [
          "name",
          "animals",
          "equipment",
          "path",
          "raw",
          "gross",
          "gain",
          "batch",
          "work",
          "input",
          "preferred",
        ]
      : definitions.map((column) => column.id),
  );
}
for (const [kind, definitions] of Object.entries(S.tableColumns)) {
  assert.deepEqual(
    defaults.visibleColumns[kind],
    kind === "products"
      ? [
          "name",
          "animals",
          "equipment",
          "path",
          "raw",
          "gross",
          "gain",
          "batch",
        ]
      : definitions.map((column) => column.id),
  );
}
assert.deepEqual(
  S.patch(data, defaults, { visibleColumns: { farming: [] } }).visibleColumns
    .farming,
  ["name"],
  "Fixed identity is always visible",
);
const equipmentColumn = S.tableColumns.farming.find(
  (column) => column.id === "equipment",
);
assert.equal(equipmentColumn.label, "择优设备");
assert.equal(equipmentColumn.kind, "text");
assert.equal(equipmentColumn.unit, null);
assert.equal(
  equipmentColumn.getValue({
    display: { equipment: "设备 A + 设备 B" },
    equipmentGroups: [],
  }),
  "设备 A + 设备 B",
);
assert(defaults.visibleColumns.farming.includes("equipment"));
assert.equal(
  defaults.columns.farming[defaults.columns.farming.indexOf("paths") + 1],
  "equipment",
);
assert.deepEqual(
  S.patch(data, defaults, { sorts: { farming: ["equipment", 1] } }).sorts
    .farming,
  ["equipment", 1],
);
assert.deepEqual(
  S.patch(data, defaults, { visibleColumns: { products: ["gain", "unknown"] } })
    .visibleColumns.products,
  ["name", "gain"],
  "Unknown visible IDs are removed",
);
assert.deepEqual(
  S.patch(data, defaults, { visibleColumns: { slime: ["price", "price"] } })
    .visibleColumns.slime,
  defaults.visibleColumns.slime,
  "Invalid visibility has explicit defaults",
);
const moved = S.patch(data, defaults, {
  columns: {
    farming: ["net", "name", "unknown", "raw"],
    products: ["name", "name"],
  },
});
assert.deepEqual(moved.columns.farming.slice(0, 3), ["name", "net", "raw"]);
assert(!moved.columns.farming.includes("unknown"));
assert.deepEqual(moved.columns.products, defaults.columns.products);
assert.deepEqual(
  S.normalize(data, { ...defaults, columns: { farming: ["0", "1", "2"] } })
    .columns.farming,
  defaults.columns.farming,
  "Numeric column identities are not restored",
);
const timeColumn = S.tableColumns.products.find(
  (column) => column.id === "batch",
);
assert.equal(
  timeColumn.getValue({ batchMinutes: 10000, display: { batch: "6.3 天" } }),
  10000,
);
assert.equal(
  timeColumn.format(10000, { display: { batch: "6.3 天" } }),
  "6.3 天",
);
assert.equal(timeColumn.unit, "game-minute/route-batch");
const workColumn = S.tableColumns.products.find(
  (column) => column.id === "work",
);
assert.equal(workColumn.getValue({ work: 0.0001 }), 0.0001);
assert.equal(workColumn.format(0.0001), "<0.1");
assert.equal(
  { ...workColumn, label: "Translated work" }.getValue({ work: 0.0001 }),
  0.0001,
);
assert.deepEqual(defaults.planning, {
  days: 28,
  friendship: 1000,
  hayDays: 28,
  pigForageDaysPerSeason: 17.3,
  truffles: 3,
  foragingLevel: 10,
  slimes: 20,
  water: 4,
  slimeDays: 28,
  quality: "expected",
});
assert.deepEqual(defaults.filters, {
  house: "all",
  animalSearch: "",
  productQuality: "0",
  productSearch: "",
  slimeSearch: "",
  farmingSources: ["V", "SVE"],
  productsSources: ["V", "SVE"],
  slimeSources: ["V"],
});
const invalid = {
  schemaVersion: 10,
  planning: {
    days: "7.9",
    friendship: 3000,
    hayDays: 99,
    pigForageDaysPerSeason: -5,
    truffles: "bad",
    foragingLevel: 99,
    slimes: 25,
    water: -1,
    quality: "3",
  },
  filters: {
    house: "Castle",
    productQuality: "3",
    positive: "true",
    slimeDays: "",
    animalSearch: 42,
  },
  devices: { mayo: true, hidden: false, unknown: true },
  sorts: { farming: ["coal", 2], products: ["gross", 1] },
};
const before = JSON.stringify(invalid);
const normalized = S.normalize(data, invalid);
assert.deepEqual(normalized.planning, {
  days: 7,
  friendship: 1000,
  hayDays: 7,
  pigForageDaysPerSeason: 0,
  truffles: 3,
  foragingLevel: 30,
  slimes: 20,
  water: 0,
  slimeDays: 28,
  quality: "expected",
});
assert.deepEqual(normalized.filters, defaults.filters);
assert.deepEqual(normalized.devices, { mayo: true, hidden: false });
assert.deepEqual(normalized.sorts, {
  farming: ["daily", -1],
  products: ["gross", 1],
  slime: ["probability", -1],
});
assert.equal(JSON.stringify(invalid), before);
assert.deepEqual(
  S.normalize(data, { ...invalid, schemaVersion: 0 }),
  defaults,
  "Unknown/old schema is discarded wholesale",
);
assert.deepEqual(
  S.normalize(data, { days: 7, devices: [] }),
  defaults,
  "Old flat fields are discarded, not migrated",
);
assert.deepEqual(
  S.normalize(data, {
    ...defaults,
    schemaVersion: 2,
    filters: { house: "Barn" },
  }),
  defaults,
  "Previous schema is discarded without a compatibility path",
);
assert.deepEqual(
  S.normalize(data, {
    ...defaults,
    schemaVersion: 3,
    filters: { house: "Barn" },
  }),
  defaults,
  "An older v3 structure is discarded without migration",
);
assert.deepEqual(
  S.normalize(data, {
    ...defaults,
    schemaVersion: 4,
    filters: { house: "Barn" },
    sorts: { products: ["net", 1] },
    columns: { products: ["name", "net"] },
  }),
  defaults,
  "The predecessor v4 structure is discarded without migrating the former net-sales column",
);
const grossColumn = S.tableColumns.products.find(
  (column) => column.id === "gross",
);
assert.equal(grossColumn.label, "加工后收益 g/原料");
assert.equal(grossColumn.unit, "g/input");
assert.equal(
  grossColumn.getValue({ gross: 700, net: 450, gain: 200 }),
  700,
  "The displayed value is explicit final sales, never net or gain",
);
assert(!S.sortKeys.products.includes("net"));
assert.deepEqual(
  S.patch(data, defaults, { sorts: { products: ["gross", 1] } }).sorts.products,
  ["gross", 1],
);
assert.equal(grossColumn.format(1851.2), "1,851");
assert.equal(
  grossColumn.getValue({ gross: 1851.2 }),
  1851.2,
  "Coin display rounding preserves the full source and sorting value",
);
assert.equal(
  S.tableColumns.farming.find((column) => column.id === "units").format(1.234),
  "1.2",
);
assert.equal(
  S.tableColumns.slime
    .find((column) => column.id === "probability")
    .format(0.64125),
  "64.1%",
);
assert.equal(
  S.tableColumns.farming.find((column) => column.id === "daily").format(87.5),
  "88",
);
const sourceChoice = S.patch(data, defaults, {
  filters: {
    farmingSources: ["SVE", "V", "SVE", "unknown"],
    productsSources: [],
    slimeSources: [],
    slimeSearch: "绿",
  },
});
assert.deepEqual(sourceChoice.filters.farmingSources, ["V", "SVE"]);
assert.deepEqual(sourceChoice.filters.productsSources, []);
assert.deepEqual(sourceChoice.filters.slimeSources, []);
assert.equal(sourceChoice.filters.slimeSearch, "绿");
assert(
  !Object.hasOwn(sourceChoice.filters, "positive"),
  "Retired gain-only state is absent",
);
assert.deepEqual(
  S.patch(data, sourceChoice, { filters: { house: "Barn" } }).filters
    .farmingSources,
  ["V", "SVE"],
  "Unrelated changes preserve full-catalogue source selection",
);
assert.equal(
  S.patch(data, defaults, { planning: { days: 5 } }).planning.hayDays,
  5,
  "Dependent values obey the same normalized bound",
);
assert.equal(
  S.patch(data, defaults, { planning: { truffles: "0.125" } }).planning
    .truffles,
  0.125,
);
assert.equal(
  S.patch(data, defaults, { planning: { pigForageDaysPerSeason: "12.75" } })
    .planning.pigForageDaysPerSeason,
  12.75,
);
assert.equal(
  S.patch(data, defaults, { planning: { pigForageDaysPerSeason: 99 } }).planning
    .pigForageDaysPerSeason,
  28,
);
assert.equal(
  S.patch(data, defaults, { planning: { pigForageDaysPerSeason: "" } }).planning
    .pigForageDaysPerSeason,
  17.3,
);
assert.equal(
  S.patch(data, defaults, { planning: { days: 1 } }).planning
    .pigForageDaysPerSeason,
  17.3,
  "Average seasonal days is independent of the calculation period",
);
assert(!Object.hasOwn(defaults.planning, "season"));
assert(!Object.hasOwn(defaults.planning, "pigDays"));
assert.deepEqual(
  S.normalize(data, {
    ...defaults,
    schemaVersion: 8,
    planning: { pigForageDaysPerSeason: 1 },
  }),
  defaults,
  "No former preference version is restored",
);
const explicitDefaults = {
  ...data,
  pigPlanning: {
    ...data.pigPlanning,
    defaultForageDaysPerSeason: 12.5,
    defaultTrufflesPerForageDay: 1.75,
  },
};
assert.equal(
  S.defaults(explicitDefaults).planning.pigForageDaysPerSeason,
  12.5,
);
assert.equal(S.defaults(explicitDefaults).planning.truffles, 1.75);
assert.equal(
  S.patch(data, defaults, { planning: { friendship: "Infinity" } }).planning
    .friendship,
  1000,
);
const selected = S.updateDevices(data, defaults, [
  ["mayo", false],
  ["unknown", true],
]);
const grown = S.normalize(
  {
    ...data,
    products: [
      ...data.products,
      { id: "new", contentPack: "V", animalIds: ["base:animal"] },
    ],
    machines: { ...data.machines, "new-device": "新设备" },
    routes: {
      ...data.routes,
      new: { 0: [{ ...route, machines: ["new-device"] }] },
    },
  },
  selected,
);
assert.equal(
  grown.devices["new-device"],
  true,
  "A genuinely new device has its explicit default without changing saved legal choices",
);
assert.equal(grown.devices.mayo, false);
assert.equal(grown.devices.hidden, true);
assert.equal(Object.hasOwn(grown.devices, "unknown"), false);
assert.deepEqual(selected.devices, { mayo: false, hidden: true });
assert.deepEqual(
  S.modelConditions(visible, selected, C.defaults()).devices,
  [],
);
assert.deepEqual(
  S.updateDevices(data, selected, [["mayo", true]]).devices,
  { mayo: true, hidden: true },
  "Visible local action preserves currently hidden preference",
);
const filtered = S.patch(data, selected, {
  planning: { days: 14, slimes: 9, water: 2, slimeDays: 7 },
  filters: {
    house: "Barn",
    animalSearch: "animal-query",
    farmingSources: [],
    productQuality: "4",
    productSearch: "product-query",
    productsSources: [],
    slimeSearch: "slime-query",
    slimeSources: [],
  },
  sorts: { farming: ["raw", 1], products: ["gross", 1], slime: ["price", 1] },
  columns: moved.columns,
  visibleColumns: {
    farming: ["name", "raw"],
    products: ["name", "gross"],
    slime: ["name", "price"],
  },
});
const filterCopy = JSON.stringify(filtered);
for (const [kind, fields] of Object.entries({
  farming: ["house", "animalSearch", "farmingSources"],
  products: ["house", "productQuality", "productSearch", "productsSources"],
  slime: ["slimeSearch", "slimeSources"],
})) {
  const reset = S.resetFilters(data, filtered, kind);
  for (const field of ["sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(
      reset[field],
      filtered[field],
      "A " + kind + " filter reset preserves " + field,
    );
  }
  assert.deepEqual(
    reset.devices,
    filtered.devices,
    "Filtering never resets planned devices",
  );
  assert.deepEqual(
    reset.planning,
    filtered.planning,
    "Filtering preserves all independent planning values",
  );
  for (const field of Object.keys(filtered.filters)) {
    assert.deepEqual(
      reset.filters[field],
      fields.includes(field)
        ? defaults.filters[field]
        : filtered.filters[field],
      "Only " + kind + " filter fields reset: " + field,
    );
  }
}
assert.equal(
  JSON.stringify(filtered),
  filterCopy,
  "Reset never mutates the current snapshot",
);
assert.throws(
  () => S.resetFilters(data, filtered, "all"),
  /Unknown animal filter group/,
);
assert.equal(S.clearFilters, undefined);
for (const [kind, fields] of Object.entries(S.planningFields)) {
  const reset = S.resetPlanning(data, filtered, kind);
  for (const key of ["filters", "sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(
      reset[key],
      filtered[key],
      kind + " planning reset preserves " + key,
    );
  }
  for (const key of Object.keys(filtered.planning)) {
    assert.deepEqual(
      reset.planning[key],
      fields.includes(key) ? defaults.planning[key] : filtered.planning[key],
      kind + " only restores its explicit planning keys " + key,
    );
  }
  assert.deepEqual(
    reset.devices,
    kind === "slime" ? filtered.devices : defaults.devices,
  );
}
assert(!Object.hasOwn(defaults.filters, "slimeDays"));
assert.equal(defaults.planning.slimeDays, 28);
assert.deepEqual(
  S.normalize(data, { ...filtered, schemaVersion: 5 }),
  defaults,
  "The former misplaced slime duration is discarded without migration",
);
let global = C.selectProfession(C.defaults(), "farming", 5, "1");
global = C.selectProfession(global, "farming", 10, "4");
global = C.selectEvent(global, "goldenCracker", true);
global = C.selectAssumption(global, "coalPrice", 25);
global = C.selectAssumption(global, "hayPrice", 0);
global = C.selectAssumption(global, "dailyLuck", 0.05);
const calculation = S.modelConditions(visible, defaults, global);
assert.equal(calculation.artisan, true);
assert.equal(calculation.rancher, false);
assert.equal(calculation.cracker, true);
assert.equal(calculation.coal, 25);
assert.equal(calculation.hayPrice, 0);
assert.equal(calculation.luck, 0.05);
assert.deepEqual(calculation.devices, ["mayo"]);
// Current GameLocation.GetHarvestSpawnedObjectQuality: gold trial precedes
// silver. Level-10 constants below are the C# float32 values, independent of
// the JS implementation; salePrice quality rounding happens before weighting.
const forage = Animals.create({
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  objects: {
    430: { name: "松露", price: 625, category: -17, rancherEligible: false },
  },
  routes: {},
});
assert.deepEqual(forage.forageQualities({ foragingLevel: 0 }), [
  [0, 1],
  [1, 0],
  [2, 0],
]);
assert.deepEqual(forage.forageQualities({ foragingLevel: 15 }), [
  [0, 0],
  [1, 0.5],
  [2, 0.5],
]);
assert.deepEqual(forage.forageQualities({ foragingLevel: 30 }), [
  [0, 0],
  [1, 0],
  [2, 1],
]);
const levelTen = [
  [0, 0.22222220566537666],
  [1, 0.44444445106718256],
  [2, 0.3333333432674408],
];
assert.deepEqual(forage.forageQualities({ foragingLevel: 10 }), levelTen);
assert.deepEqual(forage.forageQualities({ foragingLevel: 0, botanist: true }), [
  [4, 1],
]);
assert.deepEqual(
  forage.forageQualities({ foragingLevel: 30, botanist: true }),
  [[4, 1]],
  "Botanist makes all valid levels iridium",
);
for (let level = 0; level <= 30; level++) {
  const probabilities = forage.forageQualities({ foragingLevel: level });
  assert(
    probabilities.every(
      ([quality, p]) => [0, 1, 2].includes(quality) && p >= 0 && p <= 1,
    ),
  );
  assert(
    Math.abs(probabilities.reduce((sum, [quality, p]) => sum + p, 0) - 1) <
      1e-12,
  );
}
const pig = {
  id: "Pig",
  name: "猪",
  pack: "原版",
  DaysToProduce: 1,
  FriendshipForFasterProduce: -1,
  ProduceItemIds: [{ ItemId: "430" }],
  DeluxeProduceItemIds: [],
  GrassEatAmount: 1,
};
const pigConditions = {
  ...calculation,
  days: 1,
  hayDays: 0,
  pigForageDaysPerSeason: 28,
  truffles: 1,
  foragingLevel: 10,
  devices: [],
  friendship: 1000,
  botanist: false,
  gatherer: false,
};
const tenValue =
  625 * 0.22222220566537666 +
  781 * 0.44444445106718256 +
  937 * 0.3333333432674408;
assert.equal(forage.animal(pig, pigConditions).raw, tenValue);
assert.equal(
  forage.animal(pig, { ...pigConditions, luck: -0.1 }).raw,
  tenValue,
);
assert.equal(
  forage.animal(pig, { ...pigConditions, luck: 0.125 }).raw,
  tenValue,
  "Daily luck cannot change forage quality",
);
assert.equal(
  forage.animal(pig, { ...pigConditions, cracker: true }).raw,
  tenValue,
  "Golden cracker still excludes pigs",
);
assert(
  Math.abs(
    forage.animal(pig, { ...pigConditions, gatherer: true }).raw -
      tenValue * 1.2,
  ) < 1e-9,
);
assert.equal(
  forage.animal(pig, { ...pigConditions, botanist: true }).raw,
  1250,
);
assert.equal(
  forage.animal(pig, { ...pigConditions, botanist: true, gatherer: true }).raw,
  1500,
);
assert.equal(
  forage.animal(pig, { ...pigConditions, pigForageDaysPerSeason: 0 }).units,
  0,
);
assert.equal(
  Object.hasOwn(S, "productId"),
  false,
  "Recipe identity belongs to the domain model without a state alias",
);
assert.equal(
  ownerModel.productId("176", 0, route),
  ownerModel.productId("176", 0, { ...route, path: "Translated mayo" }),
  "Translated route label does not become identity",
);
assert.notEqual(
  ownerModel.productId("176", 0, route),
  ownerModel.productId("176", 0, {
    ...route,
    steps: [{ ...route.steps[0], rule: "another" }],
  }),
  "Stable rule identity distinguishes routes",
);
const values = new Map([
  ["stardew-animal-domain-v3-modded", JSON.stringify({ days: 7, devices: [] })],
]);
const reads = [];
const writes = [];
const io = Storage.create({
  data,
  state: S,
  storage: {
    getItem: (key) => (reads.push(key), values.get(key) || null),
    setItem: (key, value) => (writes.push(key), values.set(key, value)),
  },
});
assert.deepEqual(io.read(), defaults);
assert.deepEqual(
  reads,
  ["stardew-guide-animals-v10:modded"],
  "No old key is read",
);
values.set(io.key, "{invalid");
assert.deepEqual(io.read(), defaults);
values.set(io.key, JSON.stringify({ ...invalid, schemaVersion: 77 }));
assert.deepEqual(io.read(), defaults);
assert.equal(io.write(selected), true);
assert.equal(io.isUnsaved(), false);
assert.deepEqual(io.read(), selected);
assert.deepEqual(writes, [io.key]);
const denied = Storage.create({
  data,
  state: S,
  storage: {
    getItem() {
      throw Error("read rejected");
    },
    setItem() {
      throw Error("write rejected");
    },
  },
});
assert.deepEqual(denied.read(), defaults);
assert.equal(denied.write(selected), false);
assert.equal(denied.isUnsaved(), true);
assert.equal(denied.isReadFailed(), true);
assert.deepEqual(
  denied.read(),
  selected,
  "Both read and write failures retain the most recent normalized choice",
);
// Storage I/O failure is not an absent/invalid current-version preference.
let readRejected = false;
let writeRejected = false;
let stored = null;
const changingIo = Storage.create({
  data,
  state: S,
  storage: {
    getItem() {
      if (readRejected) {
        throw Error("read rejected");
      }
      return stored;
    },
    setItem(key, value) {
      if (writeRejected) {
        throw Error("write rejected");
      }
      stored = value;
    },
  },
});
const planned = S.patch(data, selected, {
  planning: { days: 21, friendship: 500 },
  filters: { house: "Barn", productSearch: "egg" },
});
changingIo.write(planned);
const ownValue = changingIo.read();
ownValue.planning.days = 2;
ownValue.devices.mayo = true;
ownValue.sorts.farming[0] = "name";
readRejected = true;
assert.deepEqual(
  changingIo.read(),
  planned,
  "A caller cannot mutate the storage-owned memory",
);
assert.equal(changingIo.isReadFailed(), true);
let drawsAfterReadFailure = 0;
const ioPage = Life.create({
  readPreferences: changingIo.read,
  savePreferences: changingIo.write,
  readConditions: C.defaults,
  normalizeConditions: C.normalize,
  subscribeConditions: () => () => {},
  render() {
    drawsAfterReadFailure++;
  },
});
ioPage.activate({ view: "farming" });
assert.deepEqual(ioPage.current().preferences, planned);
ioPage.deactivate();
ioPage.activate({ view: "products" });
assert.deepEqual(
  ioPage.current().preferences,
  planned,
  "Cache return preserves days, devices, building and other filters after a read exception",
);
ioPage.updatePreferences((value) =>
  S.patch(data, value, { planning: { friendship: 600 } }),
);
let expected = S.patch(data, planned, { planning: { friendship: 600 } });
assert.deepEqual(ioPage.current().preferences, expected);
assert.deepEqual(
  JSON.parse(stored),
  expected,
  "Editing another field must not save reset defaults",
);
writeRejected = true;
ioPage.updatePreferences((value) =>
  S.patch(data, value, { planning: { hayDays: 5 } }),
);
expected = S.patch(data, expected, { planning: { hayDays: 5 } });
assert.equal(changingIo.isUnsaved(), true);
assert.equal(changingIo.isReadFailed(), true);
ioPage.deactivate();
ioPage.activate();
assert.deepEqual(
  ioPage.current().preferences,
  expected,
  "The lifecycle keeps the full current session when both operations fail",
);
readRejected = false;
assert.deepEqual(
  changingIo.read(),
  expected,
  "An unsaved edit remains authoritative until it can be saved",
);
assert.equal(changingIo.isUnsaved(), true);
writeRejected = false;
assert.equal(changingIo.write(expected), true);
assert.deepEqual(changingIo.read(), expected);
assert.equal(changingIo.isReadFailed(), false);
assert.equal(changingIo.isUnsaved(), false);
const external = S.patch(data, defaults, {
  planning: { days: 14 },
  filters: { house: "Coop" },
});
stored = JSON.stringify(external);
assert.deepEqual(
  changingIo.read(),
  external,
  "Recovered I/O accepts another current-version write",
);
for (const invalidStored of [
  null,
  "{broken",
  JSON.stringify({ ...external, schemaVersion: 77 }),
]) {
  stored = invalidStored;
  assert.deepEqual(
    changingIo.read(),
    defaults,
    "Missing, malformed and unknown-version values explicitly reset defaults",
  );
  assert.equal(changingIo.isReadFailed(), false);
  readRejected = true;
  assert.deepEqual(
    changingIo.read(),
    defaults,
    "A true reset becomes the next known session value",
  );
  readRejected = false;
}
writeRejected = false;
const mutableWrite = S.patch(data, selected, { planning: { days: 9 } });
changingIo.write(mutableWrite);
mutableWrite.planning.days = 3;
mutableWrite.devices.mayo = true;
readRejected = true;
assert.equal(changingIo.read().planning.days, 9);
assert.deepEqual(
  changingIo.read().devices,
  selected.devices,
  "Write input references cannot corrupt known memory",
);
ioPage.dispose();
assert(drawsAfterReadFailure > 0);
let saved = defaults;
let current = C.defaults();
let subscribes = 0;
let unsubscribes = 0;
let draws = 0;
let saves = 0;
let callback;
let deactivations = 0;
let disposals = 0;
let lastTicket;
const page = Life.create({
  readPreferences: () => saved,
  savePreferences: (value) => ((saved = value), saves++, true),
  readConditions: () => current,
  normalizeConditions: C.normalize,
  subscribeConditions: (fn) => (
    subscribes++,
    (callback = fn),
    () => unsubscribes++
  ),
  render: (prefs, conditions, context, ticket) => {
    draws++;
    lastTicket = ticket;
    assert(ticket.isCurrent());
    assert.equal(prefs.schemaVersion, 10);
  },
  onDeactivate: () => deactivations++,
  onDispose: () => disposals++,
});
assert.equal(page.init(), true);
assert.equal(page.init(), true);
assert.equal(subscribes, 1);
assert.equal(draws, 0);
page.activate({ view: "farming", conditions: current });
assert.equal(draws, 1);
const initialTicket = lastTicket;
page.activate({ view: "farming", conditions: C.normalize(current) });
assert.equal(draws, 1, "Same activation is idempotent");
page.updatePreferences((value) =>
  S.patch(data, value, { planning: { days: 7 } }),
);
assert.equal(saves, 1);
assert.equal(page.current().preferences.planning.days, 7);
assert.equal(
  initialTicket.isCurrent(),
  false,
  "Old delayed view work is rejected after state changed",
);
page.deactivate();
page.deactivate();
assert.equal(deactivations, 1);
const inactiveDraws = draws;
assert.equal(
  page.updatePreferences(() => defaults),
  false,
);
assert.equal(saves, 1, "Inactive page cannot save its stale preference");
current = { ...global, revision: 2 };
callback(current);
assert.equal(draws, inactiveDraws, "Inactive global update does no DOM work");
assert.equal(page.updateConditions({ ...current, revision: 1 }), false);
assert.equal(
  page.current().conditions.revision,
  2,
  "Older revision cannot overwrite current condition",
);
saved = S.patch(data, defaults, { planning: { days: 14 } });
page.activate({ view: "products", conditions: current });
assert.equal(
  page.current().preferences.planning.days,
  14,
  "Cache activation consumes latest current preference",
);
const disposalTicket = lastTicket;
page.dispose();
page.dispose();
assert.equal(unsubscribes, 1);
assert.equal(disposals, 1);
assert.equal(disposalTicket.isCurrent(), false);
const afterDispose = draws;
callback({ ...current, revision: 3 });
assert.equal(draws, afterDispose);
assert.equal(page.activate(), false);
assert.equal(
  page.updatePreferences(() => defaults),
  false,
);
const memoryPage = Life.create({
  readPreferences: () => defaults,
  savePreferences: () => false,
  readConditions: C.defaults,
  normalizeConditions: C.normalize,
  subscribeConditions: () => () => {},
  render() {},
});
memoryPage.activate();
memoryPage.updatePreferences((value) =>
  S.patch(data, value, { planning: { days: 7 } }),
);
memoryPage.updatePreferences((value) =>
  S.patch(data, value, { planning: { friendship: 100 } }),
);
memoryPage.deactivate();
memoryPage.activate();
assert.equal(memoryPage.current().preferences.planning.days, 7);
assert.equal(
  memoryPage.current().preferences.planning.friendship,
  100,
  "Write failure retains full in-memory preference across actions/cache returns",
);
memoryPage.dispose();
console.log(
  "PASS: animal defaults/normalization, stable identity, hidden devices, " +
    "explicit global inputs, current-only storage and complete lifecycle " +
    "contracts.",
);
