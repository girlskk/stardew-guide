// Independent current-content projection contracts, with no browser or game I/O.
"use strict";
const assert = require("node:assert/strict");
const Model = require("../../web/pc/features/animals/content-model.js");
const packs = ["MC", "MF", "AM", "SVE", "RSV", "ES", "SNS", "BF"];
const route = (machines, output, contentPacks = [], fuels = []) => ({
  machines,
  output,
  contentPacks,
  fuels,
  amount: 2,
  work: 1,
  quality: 0,
  price: 100,
  preserve: null,
  steps: machines.map((machine) => ({
    machine,
    rule: "fixture",
    input: 1,
    count: 2,
    days: 1,
    preserve: null,
  })),
  path: "arbitrary route label",
});
function fixture() {
  return {
    profile: "modded",
    pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
    animals: [
      {
        id: "base:animal",
        contentPack: "V",
        pack: "renamed SVE display",
        name: "相同译名",
        House: "Coop",
      },
      {
        id: "sve:animal",
        contentPack: "SVE",
        pack: "renamed base display",
        name: "相同译名",
        House: "Barn",
      },
      {
        id: "es:animal",
        contentPack: "ES",
        pack: "not a known label",
        name: "East display",
        House: "Coop",
      },
    ],
    products: [
      {
        id: "raw",
        contentPack: "V",
        animalIds: ["base:animal", "sve:animal"],
        name: "Raw",
      },
      {
        id: "sve-raw",
        contentPack: "SVE",
        animalIds: ["sve:animal"],
        name: "SVE raw",
      },
      {
        id: "es-raw",
        contentPack: "ES",
        animalIds: ["es:animal"],
        name: "ES raw",
      },
    ],
    objects: {
      raw: { contentPack: "V", name: "raw" },
      "sve-raw": { contentPack: "SVE", name: "sve-raw" },
      "es-raw": { contentPack: "ES", name: "es-raw" },
      output: { contentPack: "V", name: "Output" },
      "am-output": { contentPack: "AM", name: "AM output" },
      coal: { contentPack: "V", name: "Coal" },
      680: { contentPack: "V" },
      413: { contentPack: "V" },
      437: { contentPack: "V" },
      439: { contentPack: "V" },
    },
    machines: {
      jar: "renamed machine",
      smoker: "another machine",
      sve: "SVE machine",
    },
    machinePacks: { jar: "V", smoker: "AM", sve: "SVE" },
    routes: {
      raw: {
        0: [
          route(["jar"], "output"),
          route(["smoker"], "am-output", ["AM"], [["coal", 1]]),
        ],
      },
      "sve-raw": { 0: [route(["sve"], "output", ["SVE"])] },
      "es-raw": { 0: [route(["jar"], "output", ["ES"])] },
    },
    provenance: { sourceId: "explicit fixture" },
    sources: ["current source"],
  };
}
const source = fixture();
const before = JSON.stringify(source);
assert.deepEqual(
  Model.sourceCatalogues(source),
  { farming: ["V", "SVE", "ES"], products: ["V", "SVE", "ES"], slime: ["V"] },
  "Source choices come from the complete explicit catalogue, not a table projection",
);
const farmingRows = [
  {
    id: "base:animal",
    contentPack: "V",
    house: "Coop",
    display: { name: "相同译名", products: "鸡蛋" },
  },
  {
    id: "sve:animal",
    contentPack: "SVE",
    house: "Barn",
    display: { name: "相同译名", products: "鸡蛋" },
  },
  {
    id: "es:animal",
    contentPack: "ES",
    house: "Coop",
    display: { name: "East display", products: "牛奶" },
  },
];
const rowsBefore = JSON.stringify(farmingRows);
assert.deepEqual(
  Model.filterRows("farming", farmingRows, {
    sources: ["SVE"],
    search: "相同译名",
  }).map((row) => row.id),
  ["sve:animal"],
);
assert.deepEqual(
  Model.filterRows("farming", farmingRows, {
    sources: ["V", "SVE"],
    house: "Coop",
    search: "鸡蛋",
  }).map((row) => row.id),
  ["base:animal"],
);
assert.deepEqual(
  Model.filterRows("farming", farmingRows, { sources: [], search: "" }),
  [],
);
assert.deepEqual(
  Model.filterRows("farming", farmingRows, {
    sources: ["V", "ES"],
    search: "牛奶",
  }).map((row) => row.id),
  ["es:animal"],
);
assert.equal(JSON.stringify(farmingRows), rowsBefore);
const productRows = [
  {
    id: "native:route",
    contentPack: "V",
    display: { searchText: "鸡蛋 负增值路线" },
    gain: -30,
  },
  {
    id: "mod:route",
    contentPack: "ES",
    display: { searchText: "鸡蛋 另一条路线" },
    gain: 0,
  },
];
assert.deepEqual(
  Model.filterRows("products", productRows, {
    sources: ["V", "ES"],
    search: "鸡蛋",
  }),
  productRows,
  "Source and simple text filters retain negative and zero gain routes",
);
const eggRows = [
  {
    id: "slime-egg:680",
    contentPack: "V",
    display: { name: "绿色蛋" },
    probability: 0.7,
  },
  {
    id: "slime-egg:413",
    contentPack: "SVE",
    display: { name: "蓝色蛋" },
    probability: 0.3,
  },
  {
    id: "slime-egg:expected",
    summary: true,
    display: { name: "期望" },
    probability: 1,
  },
];
assert.deepEqual(
  Model.filterRows("slime", eggRows, { sources: ["V"], search: "" }),
  [eggRows[0], eggRows[2]],
  "Query filtering does not renormalize the full-pool probability or expectation",
);
assert.deepEqual(
  Model.filterRows("slime", eggRows, { sources: ["V", "SVE"], search: "蓝" }),
  [eggRows[1], eggRows[2]],
);
assert.deepEqual(
  Model.filterRows("slime", eggRows, { sources: [], search: "" }),
  [],
);
assert.deepEqual(
  Model.filterRows("slime", eggRows, { sources: ["V"], search: "蓝" }),
  [],
);
assert.throws(
  () =>
    Model.filterRows(
      "farming",
      [{ name: "误导名称", contentPack: "unknown" }],
      { sources: ["V"], search: "" },
    ),
  /current contentPack/,
);
assert.equal(
  Model.project(source, null),
  source,
  "Full current data retains identity after validation",
);
assert.equal(
  Model.project(source, packs),
  source,
  "All legal selections retain full current data",
);
assert.equal(
  Model.project(source, [...packs, "CR"]),
  source,
  "A cooking-only pack preserves the full animal projection",
);
assert.deepEqual(
  Model.project(source, ["CR"]),
  Model.project(source, []),
  "A cooking-only pack contributes no animal entities",
);
assert.equal(
  Model.project(source, [...packs].reverse()),
  source,
  "Selection order does not change the full projection",
);
for (let mask = 0; mask < 1 << packs.length; mask++) {
  const selected = packs.filter((_, index) => mask & (1 << index));
  const enabled = new Set(["V", ...selected]);
  const projected = Model.project(source, selected);
  const animalIds = source.animals
    .filter((value) => enabled.has(value.contentPack))
    .map((value) => value.id);
  assert.deepEqual(
    projected.animals.map((value) => value.id),
    animalIds,
    "Stable owner IDs, not arbitrary labels, select animals",
  );
  assert.deepEqual(
    projected.products.map((value) => value.id),
    [
      "raw",
      ...(selected.includes("SVE") ? ["sve-raw"] : []),
      ...(selected.includes("ES") ? ["es-raw"] : []),
    ],
  );
  assert.deepEqual(projected.products[0].animalIds, [
    "base:animal",
    ...(selected.includes("SVE") ? ["sve:animal"] : []),
  ]);
  assert(
    projected.products.every((product) => !Object.hasOwn(product, "animals")),
    "Unused name-only owner inventory stays absent",
  );
  assert.equal(
    projected.animals[0],
    source.animals[0],
    "Retained leaf records keep current values and identity",
  );
  assert.deepEqual(Object.keys(projected.machines), [
    "jar",
    ...(selected.includes("AM") ? ["smoker"] : []),
    ...(selected.includes("SVE") ? ["sve"] : []),
  ]);
  assert.equal(
    projected.routes.raw["0"].length,
    selected.includes("AM") ? 2 : 1,
  );
  for (const [raw, qualities] of Object.entries(projected.routes)) {
    assert(projected.objects[raw]);
    for (const routes of Object.values(qualities)) {
      for (const value of routes) {
        assert(
          value.machines.every((key) => Object.hasOwn(projected.machines, key)),
        );
        assert(projected.objects[value.output]);
        assert(value.fuels.every(([key]) => projected.objects[key]));
      }
    }
  }
  assert.equal(
    JSON.stringify(source),
    before,
    "Every projection leaves captured data unchanged",
  );
}
const renamed = fixture();
renamed.animals.forEach((value) => {
  value.pack = "完全任意";
  value.name = "全部相同";
});
renamed.products.forEach((value) => {
  value.name = "different";
});
assert.deepEqual(
  Model.project(renamed, ["SVE"]).animals.map((value) => value.id),
  ["base:animal", "sve:animal"],
);
assert.deepEqual(
  Model.project(renamed, ["ES"]).animals.map((value) => value.id),
  ["base:animal", "es:animal"],
);
for (const selected of [
  undefined,
  "SVE",
  {},
  ["V"],
  ["SVE", "SVE"],
  ["unknown"],
  [null],
  [undefined],
  new Array(1),
  Object.assign(new Array(2), { 0: "SVE" }),
]) {
  assert.throws(
    () => Model.project(source, selected),
    /current content pack IDs/,
  );
}
const ownerLocations = [
  (data) => data.animals[0],
  (data) => data.products[0],
  (data) => data.objects.raw,
];
for (const location of ownerLocations) {
  for (const value of [undefined, null, "", " ", "unknown", "sve", 1]) {
    for (const selected of [null, packs, [], ["ES"]]) {
      const data = fixture();
      location(data).contentPack = value;
      assert.throws(
        () => Model.project(data, selected),
        /current contentPack/,
        "Invalid ownership is rejected even if full or filtered out",
      );
    }
  }
}
for (const value of [undefined, null, "", "unknown", 1]) {
  for (const selected of [null, packs, []]) {
    const data = fixture();
    data.machinePacks.jar = value;
    assert.throws(() => Model.project(data, selected), /current contentPack/);
  }
}
for (const value of [
  undefined,
  null,
  [],
  ["unknown"],
  ["base:animal", "base:animal"],
  new Array(1),
]) {
  const data = fixture();
  data.products[0].animalIds = value;
  assert.throws(() => Model.project(data, null), /current animalIds/);
}
for (const value of [undefined, null, "", [], 1]) {
  const data = fixture();
  data.animals[0].id = value;
  assert.throws(
    () => Model.project(data, null),
    /stable animal ID|current animalIds/,
  );
}
for (const value of [undefined, null, ["unknown"], new Array(1)]) {
  const data = fixture();
  data.routes.raw["0"][0].contentPacks = value;
  assert.throws(
    () => Model.project(data, null),
    /route contentPacks|current contentPack/,
  );
}
for (const change of [
  (value) => {
    value.machines = new Array(1);
  },
  (value) => {
    value.machines = ["unknown"];
  },
  (value) => {
    value.output = undefined;
  },
  (value) => {
    value.output = "unknown";
  },
  (value) => {
    value.fuels = new Array(1);
  },
  (value) => {
    value.fuels = [["unknown", 1]];
  },
]) {
  const data = fixture();
  change(data.routes.raw["0"][0]);
  assert.throws(
    () => Model.project(data, null),
    /references unavailable current data/,
  );
}
const hiddenInvalid = fixture();
hiddenInvalid.animals[2].contentPack = "unknown";
assert.throws(
  () => Model.project(hiddenInvalid, []),
  /current contentPack/,
  "Hidden records cannot bypass validation",
);
console.log(
  "PASS animal content: pure stable IDs, 256 selections, immutable " +
    "inputs, source-label independence, owner/route closure, full " +
    "validation and sparse/duplicate/unknown rejection",
);
