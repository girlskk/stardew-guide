// Independent literal expectations for the new domain atlas values and common
// query/state. No DOM, storage, game capture, generated page or source rewriting.
"use strict";
const assert = require("node:assert/strict");
const Fish = require("../../web/pc/features/fish/processing-model.js");
const Atlas = require("../../web/pc/ui/processing-atlas-state.js");
const Animals = require("../../web/pc/features/animals/processing-model.js");
const p = [
  [200, 250, 300, 400],
  [250, 312, 375, 500],
  [300, 375, 450, 600],
];
const smoked = [
  [
    [400, 500, 600, 800],
    [500, 625, 750, 1000],
    [600, 750, 900, 1200],
  ],
  [
    [560, 700, 840, 1120],
    [700, 875, 1050, 1400],
    [840, 1050, 1260, 1680],
  ],
];
const fish = {
  id: "128",
  name: "河豚",
  contentPack: "V",
  prices: p,
  smoked,
  riveraPrices: p,
  riveraSmoked: smoked,
};
const unconditional = {
  basis: "unconditional",
  indoorMultiplier: 1,
  pausedDuring: [],
  sourceRefs: [],
};
function step(machine, output, minutes, outputCount = 1) {
  return {
    machineId: machine,
    ruleId: "native:" + machine,
    inputId: "128",
    inputCount: 1,
    outputId: output,
    outputCount,
    outputMin: outputCount,
    outputMax: outputCount,
    quality: 0,
    minutes,
    calendarDays: null,
    inputPreserve: null,
    inputQuality: 0,
    preserve: "128",
    sourceRef: "Data/Machines:" + machine,
  };
}
function route(id, output, price, quality, amount, fuels, minutes) {
  const s = { ...step(id, output, minutes, amount), quality };
  return {
    deviceId: id,
    outputId: output,
    price,
    quality,
    preserve: "128",
    amount,
    fuelDetails: fuels,
    work: minutes / 1600,
    steps: [s],
    contentPacks: [],
  };
}
const inputs = [0, 1, 2, 4].map((quality) => ({
  id: JSON.stringify(["fish", "128", quality]),
  item: "128",
  price: 200,
  quality,
  preserve: null,
  kind: "fish",
  fishId: "128",
  contentPack: "V",
  label: "河豚",
  routes: [
    route(
      "FishSmoker",
      "SmokedFish",
      400,
      quality,
      1,
      [{ item: "382", quantity: 1, quality: 0 }],
      50,
    ),
    route("BaitMaker", "SpecificBait", 20, 0, 7.5, [], 10),
    route("pickler", "pickle", 650, 0, 1, [], 4000),
  ].map((route) => ({
    ...route,
    steps: route.steps.map((step) => ({ ...step, inputQuality: quality })),
  })),
}));
const object = (price, category, name = "材料") => ({
  price,
  category,
  type: "Basic",
  rancherEligible: false,
  isBar: false,
  name,
  flavorName: null,
});
const machine = (id) => ({
  id,
  name: id,
  contentPack: "V",
  timing: unconditional,
});
const data = {
  profile: "vanilla",
  priceEvents: {},
  inputs,
  devices: ["FishSmoker", "BaitMaker", "pickler"].map((id) => ({
    id,
    label: id,
    chain: false,
    machineIds: [id],
  })),
  objects: {
    128: object(200, -4, "河豚"),
    382: object(15, -15),
    SmokedFish: object(25, -26, "熏鱼"),
    SpecificBait: object(5, -21, "鱼饵"),
    pickle: object(100, -26, "腌鱼"),
    447: object(100, -26),
    445: object(500, -26),
    812: object(30, -23),
  },
  machines: Object.fromEntries(
    ["FishSmoker", "BaitMaker", "pickler"].map((id) => [id, machine(id)]),
  ),
};
data.objects.SmokedFish.flavorName = {
  sourceKey: "SmokedFish_Flavored_Name",
  template: "烟熏{0}",
  overrides: {},
  trimFishSuffix: false,
};
data.objects.SpecificBait.flavorName = {
  sourceKey: "SpecificBait_Flavored_Name",
  template: "{0}鱼饵",
  overrides: {},
  trimFishSuffix: false,
};
data.objects["447"].flavorName = {
  sourceKey: "AgedRoe_Flavored_Name",
  template: "腌制的{0}鱼籽",
  overrides: {},
  trimFishSuffix: true,
};
const base = {
  susan: false,
  price: { profession: 0, artisan: false, rivera: false },
  pond: { artisan: false, fishingProfession: 0 },
  coalPrice: 250,
};
const values = Fish.rows(data, [fish], base, () => true);
const get = (rows, q, id) =>
  rows.find((row) => row.quality === q && row.deviceId === id);
assert.deepEqual(get(values, 0, "FishSmoker").inputDetail, {
  kind: "fish",
  itemId: "128",
  quality: 0,
  preserve: null,
  label: "河豚",
  fishIds: ["128"],
});
assert.deepEqual(get(values, 0, "FishSmoker").products, [
  {
    itemId: "SmokedFish",
    quality: 0,
    label: "烟熏河豚",
    count: 1,
    role: "final",
    preserve: "128",
  },
]);
assert(
  Atlas.routeDefinitions().some(
    (column) => column.id === "products" && column.defaultVisible,
  ),
);
assert(!Atlas.routeDefinitions().some((column) => column.id === "quality"));
assert.equal(
  Atlas.routeDefinitions()
    .find((column) => column.id === "products")
    .getValue({
      products: [
        { itemId: "second", label: "乙" },
        { itemId: "first", label: "甲" },
      ],
    }),
  "乙、甲",
  "Product sorting consumes only the explicit display labels",
);
assert.equal(Fish.objectName(data, "SmokedFish", "128"), "烟熏河豚");
assert.equal(Fish.objectName(data, "SpecificBait", "128"), "河豚鱼饵");
const roeNames = {
  ...data,
  objects: {
    ...data.objects,
    154: { ...object(75, -4, "鲑鱼") },
    812: {
      ...data.objects["812"],
      flavorName: {
        sourceKey: "Roe_Flavored_Name",
        template: "{0}鱼籽",
        overrides: {},
        trimFishSuffix: true,
      },
    },
  },
};
assert.equal(Fish.objectName(roeNames, "812", "154"), "鲑鱼籽");
assert.equal(Fish.objectName(roeNames, "447", "154"), "腌制的鲑鱼籽");
assert.equal(
  Fish.objectName(
    {
      ...roeNames,
      objects: {
        ...roeNames.objects,
        812: {
          ...roeNames.objects["812"],
          flavorName: {
            ...roeNames.objects["812"].flavorName,
            overrides: { 154: "特别{0}" },
          },
        },
      },
    },
    "812",
    "154",
  ),
  "特别鲑鱼",
  "Native per-item overrides preserve their own complete name rule",
);
const first = step("FishSmoker", "SmokedFish", 50);
const second = {
  ...step("pickler", "447", 4000),
  inputId: "SmokedFish",
  inputPreserve: "128",
  inputQuality: 0,
  preserve: "128",
};
const chain = {
  ...route("chain-native", "447", 260, 0, 1, [], 4050),
  steps: [first, second],
};
const chainData = { ...data, inputs: [{ ...inputs[0], routes: [chain] }] };
assert.equal(
  Fish.rows(chainData, [fish], base, () => true).find((row) => row.deviceId)
    .recipe,
  "河豚 → 烟熏河豚 → 腌制的河豚鱼籽",
);
assert.throws(
  () =>
    Fish.rows(
      {
        ...chainData,
        inputs: [
          {
            ...chainData.inputs[0],
            routes: [
              { ...chain, steps: [first, { ...second, inputId: "128" }] },
            ],
          },
        ],
      },
      [fish],
      base,
      () => true,
    ),
  /continuous native state/,
);
assert.equal(
  get(values, 0, "FishSmoker").id,
  String.raw`["[\"fish\",\"128\",0]",[["FishSmoker","native:FishSmoker","SmokedFish",0]],[{"item":"382","quantity":1.0,"quality":0}]]`,
);
assert.equal(get(values, 0, "FishSmoker").recipe, "河豚 → 烟熏河豚");
assert.equal(get(values, 0, "FishSmoker").steps[0].machineLabel, "FishSmoker");
assert.deepEqual(get(values, 0, "FishSmoker").steps[0].timing, unconditional);
for (const unsupported of [
  { ...data, objects: undefined },
  { ...data, machines: undefined },
]) {
  assert.throws(
    () => Fish.catalogue(unsupported),
    /current native object and machine facts/,
  );
  assert.throws(
    () => Fish.rows(unsupported, [fish], base, () => true),
    /current native object and machine facts/,
  );
}
assert.deepEqual(
  [
    get(values, 0, "FishSmoker").raw,
    get(values, 0, "FishSmoker").sale,
    get(values, 0, "FishSmoker").net,
    get(values, 0, "FishSmoker").gain,
  ],
  [200, 400, 150, -50],
);
assert.deepEqual(
  [get(values, 0, "BaitMaker").sale, get(values, 0, "BaitMaker").gain],
  [150, -50],
);
for (const [q, expected] of [
  [0, [200, 400]],
  [1, [250, 500]],
  [2, [300, 600]],
  [4, [400, 800]],
]) {
  assert.deepEqual(
    [get(values, q, "FishSmoker").raw, get(values, q, "FishSmoker").sale],
    expected,
  );
}
const boosted = Fish.rows(
  data,
  [fish],
  {
    ...base,
    price: { profession: 2, artisan: true, rivera: false },
    pond: { artisan: true, fishingProfession: 2 },
  },
  () => true,
);
assert.deepEqual(
  [get(boosted, 0, "FishSmoker").raw, get(boosted, 0, "FishSmoker").sale],
  [300, 840],
);
assert.equal(
  get(boosted, 0, "pickler").sale,
  910,
  "Flavored recipe base650 gets artisan only, never raw-fish profession bonus",
);
assert.equal(get(boosted, 0, "BaitMaker").sale, 150);
const free = Fish.rows(data, [fish], { ...base, coalPrice: 0 }, () => true);
assert.equal(get(free, 0, "FishSmoker").gain, 200);
const riveraFish = {
  ...fish,
  contentPack: "RSV",
  riveraPrices: p.map((row) => row.map((value) => value * 2)),
  riveraSmoked: smoked.map((mode) =>
    mode.map((row) => row.map((value) => value * 1.5)),
  ),
};
const rivera = Fish.rows(
  data,
  [riveraFish],
  { ...base, price: { profession: 0, artisan: false, rivera: true } },
  () => true,
);
assert.deepEqual(
  [
    get(rivera, 0, "FishSmoker").raw,
    get(rivera, 0, "FishSmoker").sale,
    get(rivera, 0, "BaitMaker").sale,
    get(rivera, 0, "pickler").sale,
  ],
  [400, 600, 150, 650],
);
const roe = {
  id: '["roe","128"]',
  item: "812",
  price: 130,
  roePrice: 130,
  agedPrice: 260,
  artisanAgedPrice: 364,
  quality: 0,
  preserve: "128",
  kind: "roe",
  fishId: "128",
  contentPack: "V",
  label: "河豚鱼卵",
  routes: [route("15", "447", 260, 0, 1, [], 4000)],
};
roe.routes[0].steps[0].inputId = "812";
roe.routes[0].steps[0].inputPreserve = "128";
const roeValues = Fish.rows(
  { ...data, inputs: [roe], machines: { ...data.machines, 15: machine("15") } },
  [fish],
  base,
  () => true,
);
assert.deepEqual(
  [
    get(roeValues, 0, "15").raw,
    get(roeValues, 0, "15").sale,
    get(roeValues, 0, "15").gain,
  ],
  [130, 260, 130],
);
const catalogue = Fish.catalogue(data);
const initial = Atlas.normalize(catalogue, null);
assert.equal(initial.filters.quality, "0");
assert(initial.devices.BaitMaker);
assert.equal(initial.view, "routes");
assert.equal(
  Atlas.normalize(catalogue, { ...initial, view: "compare" }).view,
  "compare",
  "Current legal comparison view choices still restore",
);
let projection = Atlas.project(catalogue, values, initial);
assert.equal(projection.matrixRows.length, 1);
assert.equal(projection.routes.length, 2);
assert.equal(new Set(projection.allRows.map((row) => row.id)).size, 16);
assert.deepEqual(
  projection.matrixRows[0].inputDetail,
  {
    kind: "fish",
    itemId: "128",
    quality: 0,
    preserve: null,
    label: "河豚",
    fishIds: ["128"],
  },
  "Matrix grouping preserves the explicit domain input reference",
);
const only = Atlas.patch(catalogue, initial, {
  devices: { FishSmoker: false, BaitMaker: false, pickler: true },
  filters: { bestOnly: true },
});
projection = Atlas.project(catalogue, values, only);
assert.equal(projection.routes.length, 1);
assert.equal(projection.routes[0].deviceId, "pickler");
assert(projection.routes[0].recommended);
const empty = Atlas.patch(catalogue, initial, { filters: { sources: [] } });
assert.equal(Atlas.project(catalogue, values, empty).matrixRows.length, 0);
assert.equal(
  initial.filters.sources.length,
  1,
  "New independent filter state does not mutate existing state",
);

const rackStep = {
  ...step("Cornucopia_DryingRack", "dried", 1600),
  timing: {
    basis: "outdoors-dry",
    indoorMultiplier: 2,
    pausedDuring: ["rain"],
    sourceRefs: [
      "Data/Machines:rack/ReadyTimeModifiers/0",
      "Data/Machines:rack/PreventTimePass",
    ],
  },
};
const rack = Fish.timingProjection([rackStep]);
assert.equal(rack.indoorWork, 2);
assert.equal(rack.steps[0].baseDays, 1);
assert.equal(rack.steps[0].indoorDays, 2);
assert.equal(rack.timingBasis, "outdoors-dry");
assert.match(rack.duration, /室外无雨基准.*室内.*×2.*室外雨天暂停/);
assert.match(rack.timingNote, /每设备日增值采用室外无雨运行时间/);
const chainTime = Fish.timingProjection([
  { ...rackStep, inputCount: 2, outputCount: 3 },
  { ...step("jar", "finished", 800, 2), timing: unconditional, inputCount: 3 },
]);
assert.equal(
  chainTime.indoorWork,
  1.25,
  "Indoor work uses explicit intermediate quantities, not a blanket route multiplier",
);
const translated = {
  ...data,
  objects: {
    ...data.objects,
    128: { ...data.objects["128"], name: "原料翻译" },
    SmokedFish: {
      ...data.objects.SmokedFish,
      name: "产物翻译",
      flavorName: {
        sourceKey: "SmokedFish_Flavored_Name",
        template: "改译{0}",
        overrides: {},
        trimFishSuffix: false,
      },
    },
  },
  machines: {
    ...data.machines,
    FishSmoker: { ...data.machines.FishSmoker, name: "设备翻译" },
  },
};
const translatedRow = get(
  Fish.rows(translated, [fish], base, () => true),
  0,
  "FishSmoker",
);
assert.equal(translatedRow.id, get(values, 0, "FishSmoker").id);
assert.equal(translatedRow.device, "设备翻译");
assert.equal(translatedRow.recipe, "原料翻译 → 改译原料翻译");
const without = (values, id) =>
  Object.fromEntries(Object.entries(values).filter(([key]) => key !== id));
assert.throws(() =>
  Fish.rows(
    { ...data, machines: without(data.machines, "FishSmoker") },
    [fish],
    base,
    () => true,
  ),
);
assert.throws(
  () =>
    Fish.rows(
      { ...data, objects: without(data.objects, "SmokedFish") },
      [fish],
      base,
      () => true,
    ),
  /native entity/,
);
assert.equal(Object.hasOwn(data.inputs[0].routes[0], "id"), false);
assert.equal(Object.hasOwn(data.inputs[0].routes[0], "fuels"), false);
assert.equal(
  Object.hasOwn(data.inputs[0].routes[0].steps[0], "timing"),
  false,
  "Domain projection does not mutate native facts",
);
const fuelIdentity = (quantity) =>
  Fish.recipeIdentity(
    '["pond-product","91"]',
    [
      {
        machineId: "yogurt",
        ruleId: "flavor",
        outputId: "yogurt-item",
        quality: 0,
      },
    ],
    [{ item: "176", quantity, quality: 0 }],
  );
assert.equal(
  fuelIdentity(0.2),
  '["[\\"pond-product\\",\\"91\\"]",[["yogurt","flavor","yogurt-item",0]],[{"item":"176","quantity":0.2,"quality":0}]]',
);
assert(fuelIdentity(1).includes('"quantity":1.0'));
assert.notEqual(fuelIdentity(0.2), fuelIdentity(1 / 3));
for (const quantity of [0, -1, Infinity, NaN, "1"]) {
  assert.throws(() => fuelIdentity(quantity), /finite positive/);
}
const rabbit = { id: "Rabbit", name: "兔子", House: "Coop" };
const sheep = { id: "Sheep", name: "绵羊", House: "Barn" };
const loom = {
  machines: ["17"],
  path: "布料",
  output: "428",
  price: 470,
  quality: 0,
  amount: 1,
  fuels: [],
  work: 1,
  contentPacks: [],
  steps: [
    {
      machine: "17",
      rule: "Default_Wool",
      inputItemId: "440",
      outputItemId: "428",
      outputQuality: 0,
      input: 1,
      count: 1,
      days: 1,
      minutes: 1600,
      calendarDays: null,
      source: "Data/Machines:(BC)17",
    },
  ],
};
const woolData = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  animals: [rabbit, sheep],
  products: [
    {
      id: "440",
      name: "羊毛",
      contentPack: "V",
      animalIds: ["Rabbit", "Sheep"],
    },
  ],
  objects: {
    440: { ...object(340, -18), name: "羊毛" },
    428: { ...object(470, -26), name: "布料" },
  },
  machines: { 17: "织布机" },
  routes: { 440: { 0: [loom], 1: [], 2: [], 4: [] } },
};
const woolRows = Animals.rows(woolData, { devices: ["17"], coal: 0 });
const woolCatalogue = Animals.catalogue(woolData);
const woolState = Atlas.normalize(woolCatalogue, null);
const coop = Atlas.project(
  woolCatalogue,
  woolRows,
  Atlas.patch(woolCatalogue, woolState, { filters: { kind: "Coop" } }),
);
const barn = Atlas.project(
  woolCatalogue,
  woolRows,
  Atlas.patch(woolCatalogue, woolState, { filters: { kind: "Barn" } }),
);
assert.equal(coop.routes.length, 1);
assert.equal(barn.routes.length, 1);
assert.equal(coop.routes[0].id, barn.routes[0].id);
assert.deepEqual(coop.routes[0].kindIds, ["Coop", "Barn"]);
assert(!Object.hasOwn(coop.routes[0], "kind"));
assert.equal(new Set(woolRows.map((row) => row.id)).size, woolRows.length);
assert.throws(
  () =>
    Atlas.project(
      woolCatalogue,
      woolRows.map(({ kindIds, ...row }) => ({ ...row, kind: "Coop" })),
      woolState,
    ),
  /kindIds/,
  "Retired single-kind rows are never accepted, even with all kinds selected",
);
console.log(
  "PASS processing atlases: literal fish qualities, angler/artisan, " +
    "coal, Rivera boundaries, flavored base, bait expectation, roe prices, " +
    "stable IDs independent atlas filters/device recommendation, explicit " +
    "rack basis/indoor work/rain pause and one wool identity in both " +
    "native houses",
);
