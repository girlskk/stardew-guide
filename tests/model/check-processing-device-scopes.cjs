// Current explicit catalogue policy and preferences. No files, DOM or captures.
"use strict";
const assert = require("node:assert/strict");
const Fish = require("../../web/pc/features/fish/processing-model.js");
const Animal = require("../../web/pc/features/animals/processing-model.js");
const Atlas = require("../../web/pc/ui/processing-atlas-state.js");
const Crop = require("../../web/pc/features/crops/planting-state.js");
const clone = (value) => structuredClone(value);
const fishIds = [
  "BaitMaker",
  "FishSmoker",
  "15",
  "19",
  "Cornucopia_DeluxeSmoker",
  "Cornucopia_CompactMill",
  "extra",
  "chain:native",
];
const nativeInput = (kind, contentPack, item, preserve, deviceIds) => ({
  id: JSON.stringify([kind, item, 0, preserve, contentPack]),
  kind,
  contentPack,
  item,
  quality: 0,
  preserve,
  routes: deviceIds.map((deviceId) => ({
    deviceId,
    outputId: "native-output",
    quality: 0,
    preserve,
    steps: [
      {
        machineId: deviceId,
        ruleId: "native-rule:" + deviceId,
        inputId: item,
        inputQuality: 0,
        inputPreserve: preserve,
        outputId: "native-output",
        quality: 0,
        preserve,
      },
    ],
  })),
});
const fish = {
  devices: fishIds.map((id) => ({
    id,
    label: "同名",
    chain: id === "chain:native",
    machineIds: [id],
  })),
  objects: Object.fromEntries(
    [
      "native-fish-v",
      "native-fish-am",
      "native-roe",
      "native-pond-product",
      "native-output",
    ].map((id) => [id, { name: id, flavorName: null }]),
  ),
  machines: Object.fromEntries(
    fishIds.map((id) => [
      id,
      {
        id,
        name: "同名",
        contentPack: id.startsWith("Cornucopia_") ? "AM" : "V",
      },
    ]),
  ),
  inputs: [
    nativeInput("fish", "V", "native-fish-v", null, [
      "FishSmoker",
      "BaitMaker",
      "15",
      "extra",
      "chain:native",
    ]),
    nativeInput("fish", "AM", "native-fish-am", null, [
      "Cornucopia_DeluxeSmoker",
      "19",
    ]),
    nativeInput("roe", "V", "native-roe", "native-fish-v", ["15"]),
    nativeInput("pond-product", "V", "native-pond-product", null, [
      "15",
      "Cornucopia_CompactMill",
      "Cornucopia_DeluxeSmoker",
    ]),
  ],
};
const env = JSON.stringify(["modded", ["AM"]]);
const full = Fish.catalogue(fish, { environmentKey: null });
const effective = Fish.catalogue(fish, { environmentKey: env });
const scope = effective.defaultScope;
assert.equal(full.defaultScope.environmentKey, null);
assert.equal(scope.environmentKey, env);
assert.equal(effective.kinds.find((value) => value.id === "fish").label, "鱼");
assert.deepEqual(scope.defaultDeviceIdsByKind, {
  fish: ["FishSmoker", "Cornucopia_DeluxeSmoker", "BaitMaker", "19", "15"],
  roe: ["15"],
  "pond-product": ["15", "Cornucopia_DeluxeSmoker", "Cornucopia_CompactMill"],
  all: [
    "FishSmoker",
    "Cornucopia_DeluxeSmoker",
    "BaitMaker",
    "19",
    "15",
    "Cornucopia_CompactMill",
  ],
});
assert(scope.supportedDeviceIdsByKind.fish.includes("extra"));
assert(
  !scope.defaultDeviceIdsByKind.all.includes("extra"),
  "Default all is the ordered union of declared kinds, not every single-step device",
);
const trimmed = Fish.catalogue(
  { ...fish, inputs: fish.inputs.filter((input) => input.contentPack === "V") },
  { environmentKey: "partial" },
);
assert.deepEqual(trimmed.defaultScope.defaultDeviceIdsByKind.fish, [
  "FishSmoker",
  "BaitMaker",
  "15",
]);
assert.equal(
  trimmed.devices.length,
  fishIds.length,
  "Picker candidates belong to the complete effective catalogue, not a source filter",
);
let state = Atlas.normalize(effective, null);
assert.deepEqual(state.columns.matrix.slice(0, 8), [
  "name",
  "raw",
  "FishSmoker",
  "Cornucopia_DeluxeSmoker",
  "BaitMaker",
  "19",
  "15",
  "Cornucopia_CompactMill",
]);
assert.deepEqual(state.contextId, JSON.stringify([env, "all"]));
assert.equal(state.contextKind, "all");
state = Atlas.patch(effective, state, {
  devices: { extra: true, FishSmoker: false },
  columns: {
    matrix: ["name", "extra", "raw"],
    routes: ["name", "source", "sale"],
  },
  visibleColumns: { matrix: ["name", "extra"], routes: ["name", "sale"] },
  sorts: {
    matrix: { key: "extra", direction: -1 },
    routes: { key: "gain", direction: 1 },
  },
});
const custom = clone(state);
assert.deepEqual(
  Atlas.normalize(effective, Atlas.normalize(full, state)),
  state,
  "Current custom settings survive parent/full normalization and same-environment reactivation",
);
for (const filters of [
  { sources: [] },
  { search: "不存在" },
  { quality: "4" },
  { criterion: "gain" },
  { bestOnly: true },
]) {
  const next = Atlas.patch(effective, state, { filters });
  for (const key of [
    "contextId",
    "contextKind",
    "devices",
    "columns",
    "visibleColumns",
    "sorts",
  ]) {
    assert.deepEqual(
      next[key],
      state[key],
      "Filter does not change device context: " + key,
    );
  }
}
let changed = Atlas.patch(effective, state, { filters: { kind: "roe" } });
assert.deepEqual(
  Object.entries(changed.devices)
    .filter(([, value]) => value)
    .map(([id]) => id),
  ["15"],
);
assert.deepEqual(changed.columns.matrix.slice(0, 3), ["name", "raw", "15"]);
assert.deepEqual(changed.visibleColumns.matrix, [
  "name",
  "raw",
  "15",
  "source",
]);
assert.deepEqual(changed.columns.routes, state.columns.routes);
assert.deepEqual(changed.visibleColumns.routes, state.visibleColumns.routes);
assert.deepEqual(
  changed.sorts,
  state.sorts,
  "Kind reset leaves both sort choices intact",
);
const parentKind = Atlas.patch(full, state, { filters: { kind: "roe" } });
assert.equal(parentKind.contextId, null);
assert.deepEqual(
  Atlas.normalize(effective, parentKind).devices,
  changed.devices,
  "A parent cannot guess effective defaults while changing kind",
);
changed = Atlas.normalize(trimmed, state);
assert.deepEqual(
  new Set(
    Object.entries(changed.devices)
      .filter(([, value]) => value)
      .map(([id]) => id),
  ),
  new Set([
    "BaitMaker",
    "FishSmoker",
    "15",
    "Cornucopia_DeluxeSmoker",
    "Cornucopia_CompactMill",
  ]),
);
assert.deepEqual(changed.columns.routes, state.columns.routes);
assert.deepEqual(changed.sorts, state.sorts);
assert.deepEqual(
  state,
  custom,
  "All pure context transitions preserve their inputs",
);
let hidden = Atlas.patch(effective, state, { devices: { extra: false } });
hidden = Atlas.patch(effective, hidden, {
  visibleColumns: { matrix: ["name"] },
});
const selected = Atlas.patch(effective, hidden, { devices: { extra: true } });
assert(
  selected.visibleColumns.matrix.includes("extra"),
  "A newly selected hidden device becomes visible",
);
assert(
  !Atlas.patch(effective, selected, {
    filters: { search: "x" },
  }).visibleColumns.matrix.includes("raw"),
  "An unrelated filter does not show a manually hidden baseline",
);
assert.deepEqual(
  Atlas.visibility(effective, selected, [], "hide-unused-devices"),
  ["name"],
);
assert(
  Atlas.visibility(effective, selected, [], "show-selected-devices").includes(
    "extra",
  ),
);
assert.deepEqual(
  Atlas.deviceSelection(effective, "single")["chain:native"],
  false,
);
assert.deepEqual(
  Atlas.deviceSelection(effective, "multi")["chain:native"],
  true,
);
for (const mutate of [
  (value) => delete value.defaultScope,
  (value) => delete value.defaultScope.environmentKey,
  (value) => (value.defaultScope.environmentKey = ""),
  (value) => (value.defaultScope.defaultDeviceIdsByKind.roe = ["missing"]),
  (value) => (value.defaultScope.defaultDeviceIdsByKind.roe = ["FishSmoker"]),
  (value) => delete value.defaultScope.supportedDeviceIdsByKind.fish,
]) {
  const value = clone(effective);
  mutate(value);
  assert.throws(() => Atlas.normalize(value, null), /Atlas/);
}
const animals = {
  animals: [
    { id: "Rabbit", House: "Coop" },
    { id: "Sheep", House: "Barn" },
    { id: "Cow", House: "Barn" },
  ],
  products: [
    { id: "440", animalIds: ["Rabbit", "Sheep"], contentPack: "V" },
    { id: "184", animalIds: ["Cow"], contentPack: "V" },
  ],
  machines: { 17: "同名", 16: "同名", 15: "同名" },
  routes: {
    440: { 0: [{ machines: ["17"] }, { machines: ["17", "15"] }] },
    184: { 0: [{ machines: ["16"] }] },
  },
};
const animal = Animal.catalogue(animals, { environmentKey: "animal-env" });
assert.deepEqual(animal.defaultScope.defaultDeviceIdsByKind, {
  all: ["16", "17"],
  Coop: ["17"],
  Barn: ["16", "17"],
});
assert.deepEqual(animal.defaultScope.supportedDeviceIdsByKind.Coop, [
  "17",
  'chain:["17","15"]',
]);
assert.equal(
  new Set(animal.devices.map((value) => value.id)).size,
  3,
  "One shared wool input supports both native houses without copying devices",
);
const cropData = {
  sources: [],
  kinds: [],
  produceTypes: [],
  plants: [],
  fertilizers: [{ id: "none" }],
  devices: [
    { id: "raw", machines: [], chain: false },
    { id: "12", machines: ["12"], chain: false },
    { id: "nativeChain", machines: ["12", "15"], chain: true },
  ],
};
const crop = Crop.defaults(cropData);
const none = Crop.patch(cropData, crop, {
  devices: { 12: false },
  visibleColumns: { comparison: ["name", "raw"] },
});
const newSelection = Crop.patch(cropData, none, { devices: { 12: true } });
assert(newSelection.visibleColumns.comparison.includes("12"));
assert.deepEqual(
  Crop.deviceSelection(cropData, ["raw", "12", "nativeChain"], "single"),
  { raw: false, 12: true, nativeChain: false },
);
assert.deepEqual(
  Crop.deviceSelection(cropData, ["raw", "12", "nativeChain"], "multi"),
  { raw: false, 12: false, nativeChain: true },
);
assert.deepEqual(
  Crop.matrixVisibility(
    cropData,
    newSelection,
    ["12"],
    [],
    "hide-unused-devices",
  ),
  ["name", "raw"],
);
assert(
  Crop.matrixVisibility(
    cropData,
    none,
    ["12"],
    [],
    "show-selected-devices",
  ).includes("12"),
);
assert.throws(
  () =>
    Crop.matrixVisibility(
      cropData,
      crop,
      ["12"],
      ["nativeChain"],
      "hide-unused-devices",
    ),
  /explicit selected/,
);
console.log(
  "PASS processing device scopes: explicit effective/full metadata, " +
    "native default order and support, environment/type reset, parent " +
    "roundtrip, source/search isolation, current preference restoration, " +
    "automatic visibility and crop matrix actions",
);
