"use strict";
const assert = require("node:assert/strict");
const State = require("../../web/pc/features/crops/planting-state.js");
const Storage = require("../../web/pc/features/crops/storage.js");
const Columns = require("../../web/pc/features/crops/columns.js");
const Lifecycle = require("../../web/pc/platform/page-lifecycle.js");
const catalogue = {
  profile: "modded",
  sources: [
    { id: "V", label: "同名来源" },
    { id: "MC", label: "同名来源" },
  ],
  kinds: [
    { id: "crop", label: "植物" },
    { id: "fruit-tree", label: "果树" },
    { id: "bush", label: "其他" },
  ],
  produceTypes: [
    { id: "category:-75", label: "蔬菜" },
    { id: "category:-79", label: "水果" },
    { id: "tag:herb_item", label: "草药" },
  ],
  plants: [
    {
      id: "cropSeed",
      label: "相同译名",
      pack: "V",
      kindId: "crop",
      produceTypeIds: ["category:-75", "tag:herb_item"],
    },
    {
      id: "treeSeed",
      label: "相同译名",
      pack: "V",
      kindId: "fruit-tree",
      produceTypeIds: ["category:-79"],
    },
    {
      id: "bushSeed",
      label: "相同译名",
      pack: "MC",
      kindId: "bush",
      produceTypeIds: ["category:-79"],
    },
  ],
  devices: [
    { id: "raw", label: "直接出售", chain: false, machines: [] },
    { id: "12", label: "酒桶", chain: false, machines: ["12"] },
    { id: "hidden", label: "另一设备", chain: false, machines: ["hidden"] },
    {
      id: "chain:12|hidden",
      label: "组合",
      chain: true,
      machines: ["12", "hidden"],
    },
  ],
  fertilizers: [{ id: "none" }, { id: "465" }],
};
const defaults = State.defaults(catalogue);
assert.equal(defaults.schemaVersion, 10);
assert.deepEqual(defaults.planning, {
  plantingMode: "continuous-regrowth",
  startDay: 1,
  fertilizer: "none",
});
assert.equal(defaults.panel, "all");
assert(!Object.hasOwn(defaults.groups.crops, "method"));
assert.deepEqual(defaults.devices, {
  raw: true,
  12: true,
  hidden: true,
  "chain:12|hidden": true,
});
assert.equal(defaults.groups.honey.sort, null);
assert(!Object.hasOwn(defaults.groups, "growth"));
assert(!Object.hasOwn(defaults.columns, "growth"));
assert(!Object.hasOwn(defaults.objectSeasons, "growth"));
assert.throws(() => Columns.definitions("growth"), /Unknown crop/);
assert(!defaults.columns.seasonal.includes("rank"));
assert(!defaults.visibleColumns.seasonal.includes("rank"));
assert.deepEqual(defaults.groups.crops.sort, {
  key: "net",
  direction: "descending",
});
assert(!Columns.definitions("seasonal").some((column) => column.id === "rank"));
assert.deepEqual(
  State.normalize(catalogue, {
    schemaVersion: 0,
    panel: "transition",
    planning: { startDay: 20 },
    devices: { 12: false },
  }),
  defaults,
  "An obsolete schema is discarded in full",
);
assert.deepEqual(
  State.normalize(catalogue, {
    schemaVersion: 9,
    panel: "transition",
    visibleColumns: { honey: ["name"] },
  }),
  defaults,
  "The previous crop preferences are discarded so the new honey-name column starts visible",
);
assert(defaults.visibleColumns.honey.includes("honey-name"));
const changed = State.patch(catalogue, defaults, {
  planning: {
    plantingMode: "new-each-season",
    startDay: 20.9,
    fertilizer: "465",
  },
  groups: {
    crops: { search: "莓", sort: { key: "net", direction: "ascending" } },
    woody: { kinds: ["bush"], search: "橡" },
    aging: { kinds: ["fruit-tree", "bush"] },
  },
  devices: { 12: false },
  panel: "transition",
  transition: { search: "葡萄", sources: ["MC"] },
  objectSeasons: { honey: "winter", aging: "summer" },
  columns: { seasonal: ["name", "daily", "net"] },
});
assert.deepEqual(changed.planning, {
  plantingMode: "new-each-season",
  startDay: 20,
  fertilizer: "465",
});
assert.equal(changed.groups.crops.search, "莓");
assert(!Object.hasOwn(changed.groups.crops, "method"));
assert.deepEqual(changed.groups.crops.sort, {
  key: "net",
  direction: "ascending",
});
assert.deepEqual(changed.groups.woody.kinds, ["bush"]);
assert.equal(changed.groups.woody.search, "橡");
assert.deepEqual(changed.groups.aging.kinds, ["fruit-tree", "bush"]);
assert.equal(changed.transition.search, "葡萄");
assert.equal(changed.objectSeasons.aging, "summer");
assert.equal(changed.objectSeasons.honey, "winter");
assert.equal(changed.objectSeasons["year-round"], "all");
assert.deepEqual(changed.columns.seasonal.slice(0, 3), [
  "name",
  "daily",
  "net",
]);
assert.equal(
  changed.columns.seasonal.length,
  Columns.definitions("seasonal").length,
);
assert.deepEqual(State.plantingModes, [
  "new-each-season",
  "continuous-regrowth",
]);
for (const plantingMode of ["new-each-season", "continuous-regrowth"]) {
  assert.equal(
    State.patch(catalogue, changed, { planning: { plantingMode } }).planning
      .plantingMode,
    plantingMode,
  );
}
for (const plantingMode of [null, "", true, "same-as-last-year"]) {
  assert.equal(
    State.patch(catalogue, changed, { planning: { plantingMode } }).planning
      .plantingMode,
    "continuous-regrowth",
  );
}
assert.equal(
  State.patch(catalogue, changed, { planning: { startDay: 3 } }).planning
    .plantingMode,
  "new-each-season",
  "Other current planning fields preserve the explicit mode",
);
assert.deepEqual(
  State.normalize(catalogue, { ...changed, schemaVersion: 8 }),
  defaults,
  "The retired complete preference shape is discarded, never migrated",
);
assert.deepEqual([...State.selectedDevices(changed, new Set(["12"]))], []);
assert.deepEqual(
  [...State.selectedDevices(changed, new Set(["hidden"]))],
  ["hidden"],
  "Hidden devices retain their current-version preference",
);
const bad = State.normalize(catalogue, {
  schemaVersion: 10,
  planning: { startDay: Infinity, fertilizer: "bad" },
  groups: {
    crops: { sort: { key: "不存在", direction: "ascending" } },
    honey: { sort: { key: "growth", direction: "descending" } },
  },
  devices: { 12: "false", unknown: true },
  panel: "bad",
  objectSeasons: { honey: "bad" },
  columns: { comparison: ["name", "12", "12"] },
});
assert.deepEqual(bad.planning, defaults.planning);
assert.deepEqual(bad.groups.crops, defaults.groups.crops);
assert.deepEqual(bad.devices, defaults.devices);
assert.equal(bad.objectSeasons.honey, "all");
assert.deepEqual(bad.groups.honey.sort, {
  key: "growth",
  direction: "descending",
});
assert.deepEqual(bad.columns.comparison, defaults.columns.comparison);
assert.equal(State.startDay(-1), 1);
assert.equal(State.startDay(100), 28);
assert.equal(State.startDay(""), 1);
assert.deepEqual(
  defaults,
  State.defaults(catalogue),
  "Patching does not mutate source state",
);
assert.deepEqual(State.queryFields, ["sources", "kinds", "produceTypes"]);
for (const group of [...Object.values(defaults.groups), defaults.transition]) {
  assert.deepEqual(group.sources, ["V", "MC"]);
  assert.equal(Object.hasOwn(group, "seeds"), false);
  assert(catalogue.plants.every((plant) => State.matchesPlant(plant, group)));
}
const query = (changes) =>
  State.patch(catalogue, defaults, { groups: { honey: changes } }).groups.honey;
const match = (changes) =>
  catalogue.plants
    .filter((plant) => State.matchesPlant(plant, query(changes)))
    .map((plant) => plant.id);
assert.deepEqual(match({ sources: [] }), []);
assert.deepEqual(match({ kinds: [] }), []);
assert.deepEqual(match({ kinds: ["fruit-tree", "bush"] }), [
  "treeSeed",
  "bushSeed",
]);
assert.deepEqual(match({ produceTypes: ["tag:herb_item"] }), ["cropSeed"]);
assert.deepEqual(match({ produceTypes: ["tag:herb_item", "category:-79"] }), [
  "cropSeed",
  "treeSeed",
  "bushSeed",
]);
assert.deepEqual(match({ sources: ["MC"], kinds: ["bush"] }), ["bushSeed"]);
const hidden = State.patch(catalogue, defaults, {
  groups: { honey: { sources: ["MC", "unknown", "MC"], kinds: ["bush"] } },
});
assert.deepEqual(hidden.groups.honey.sources, ["MC"]);
assert.deepEqual(
  State.patch(catalogue, hidden, { planning: { startDay: 3 } }).groups.honey
    .kinds,
  ["bush"],
  "An unrelated current preference change retains full-catalogue hidden IDs",
);
const removed = State.patch(catalogue, defaults, {
  groups: { aging: { seeds: [] } },
  transition: { seeds: [] },
});
assert.equal(Object.hasOwn(removed.groups.aging, "seeds"), false);
assert.equal(Object.hasOwn(removed.transition, "seeds"), false);
assert(
  catalogue.plants.every((plant) =>
    State.matchesPlant(plant, removed.groups.aging),
  ),
  "No retired seed selection restricts current aging results",
);
assert(
  State.matchesPlant(
    { ...catalogue.plants[0], label: "完全不同译名" },
    defaults.groups.honey,
  ),
  "Display translation does not identify a planting",
);
assert.throws(
  () => State.matchesPlant(undefined, defaults.groups.honey),
  /identity/,
);
const renamed = Columns.definitions("comparison", {
  devices: [{ id: "12", label: "改名" }],
}).find((column) => column.id === "12");
assert.equal(renamed.getValue({ valuesByMethod: { 12: 123.5 } }), 123.5);
assert.equal(renamed.unit, "g/plot-season");
assert.equal(renamed.format(123.5), "124");
assert.equal(
  Columns.definitions("seasonal")
    .find((column) => column.id === "growth")
    .format(7, { growthText: "7/4" }),
  "7/4",
);
let stored = null;
let denyRead = false;
let denyWrite = false;
const reads = [];
const storage = {
  getItem(key) {
    reads.push(key);
    if (denyRead) {
      throw Error("read denied");
    }
    return stored;
  },
  setItem(key, value) {
    if (denyWrite) {
      throw Error("write denied");
    }
    stored = value;
  },
};
const preferences = Storage.create({ storage, data: catalogue, state: State });
assert.equal(preferences.key, "stardew-guide-crops-v10:modded");
assert.deepEqual(preferences.read(), defaults);
assert(preferences.write(changed));
denyRead = true;
assert.deepEqual(preferences.read(), changed);
assert(preferences.isReadFailed());
denyRead = false;
stored = "{";
assert.deepEqual(preferences.read(), defaults);
assert(!preferences.isReadFailed());
preferences.write(changed);
denyWrite = true;
const unsaved = State.patch(catalogue, changed, { panel: "machines" });
assert.equal(preferences.write(unsaved), false);
stored = JSON.stringify(defaults);
assert.deepEqual(
  preferences.read(),
  unsaved,
  "Failed writes retain memory, even when storage later contains different data",
);
assert(preferences.isUnsaved());
denyWrite = false;
assert(preferences.write(unsaved));
assert(!preferences.isUnsaved());
assert(
  reads.every((key) => key === "stardew-guide-crops-v10:modded"),
  "No retired storage keys are read",
);
assert.equal(
  Storage.create({
    storage,
    data: { ...catalogue, profile: "vanilla" },
    state: State,
  }).key,
  "stardew-guide-crops-v10:vanilla",
);
assert.throws(
  () =>
    Storage.create({
      storage,
      data: { ...catalogue, profile: "susan" },
      state: State,
    }),
  /profile/,
  "Susan shares the modded catalogue profile, not a third preference key",
);
let listener;
let subscriptions = 0;
let released = 0;
let draws = 0;
let deactivations = 0;
let disposed = 0;
let condition = { revision: 1, value: 10 };
let persisted = defaults;
const lifecycle = Lifecycle.create({
  readPreferences: () => persisted,
  savePreferences: (value) => {
    persisted = value;
    return true;
  },
  readConditions: () => condition,
  normalizeConditions: (value) => ({ ...value }),
  subscribeConditions: (callback) => {
    subscriptions++;
    listener = callback;
    return () => released++;
  },
  render: () => draws++,
  onDeactivate: () => deactivations++,
});
lifecycle.register({ dispose: () => disposed++ });
assert(lifecycle.init());
lifecycle.init();
assert.equal(subscriptions, 1);
assert.equal(draws, 0);
assert(lifecycle.activate({ view: "planting", season: "spring" }));
assert.equal(draws, 1);
lifecycle.activate({ view: "planting", season: "spring" });
assert.equal(draws, 1);
lifecycle.deactivate();
condition = { revision: 2, value: 20 };
listener(condition);
assert.equal(draws, 1, "An inactive condition update does not paint");
persisted = changed;
lifecycle.activate({ view: "honey" });
assert.equal(draws, 2);
assert(!Object.hasOwn(lifecycle.current().preferences.groups.crops, "method"));
assert.equal(lifecycle.current().conditions.value, 20);
assert.equal(lifecycle.updateConditions({ revision: 1, value: 1 }), false);
lifecycle.dispose();
lifecycle.dispose();
assert.equal(released, 1);
assert.equal(disposed, 1);
assert.equal(deactivations, 2);
assert.equal(
  lifecycle.updatePreferences(() => defaults),
  false,
);
assert.equal(lifecycle.activate(), false);
listener({ revision: 9, value: 9 });
assert.equal(draws, 2);
console.log(
  "PASS crop current schema, full catalogue preservation, stable " +
    "semantic sorting, storage failure recovery and page lifecycle",
);
const visible = State.patch(catalogue, defaults, {
  visibleColumns: { seasonal: [] },
});
assert.deepEqual(
  visible.visibleColumns.seasonal,
  ["name"],
  "The stable identity column cannot be hidden",
);

for (const [action, expected] of [
  ["all", { raw: true, 12: true, "chain:12|hidden": true }],
  ["none", { raw: false, 12: false, "chain:12|hidden": false }],
  ["single", { raw: false, 12: true, "chain:12|hidden": false }],
  ["multi", { raw: false, 12: false, "chain:12|hidden": true }],
]) {
  const patch = State.deviceSelection(
    catalogue,
    ["raw", "12", "chain:12|hidden"],
    action,
  );
  assert.deepEqual(patch, expected);
  assert.equal(
    State.patch(catalogue, defaults, { devices: patch }).devices.hidden,
    true,
    "Scope actions preserve a current hidden selection",
  );
}
assert.throws(
  () => State.deviceSelection(catalogue, [], "unknown"),
  /Unknown planting device action/,
);
