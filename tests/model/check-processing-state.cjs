"use strict";
const assert = require("node:assert/strict");
const State = require("../../web/pc/features/processing/state.js");
const Storage = require("../../web/pc/features/processing/storage.js");
const Model = require("../../web/pc/features/processing/model.js");
const Life = require("../../web/pc/platform/page-lifecycle.js");
const C = require("../../web/pc/contracts/global-conditions.js");
const data = {
  equipmentSources: [{ id: "V", label: "原版" }],
  profile: "modded",
  sources: [
    { id: "V", label: "相同来源名" },
    { id: "MC", label: "相同来源名" },
  ],
  kinds: [
    { id: "crop", label: "植物" },
    { id: "fruit-tree", label: "果树" },
    { id: "bush", label: "其他" },
  ],
  produceTypes: [
    { id: "category:-75", label: "蔬菜" },
    { id: "category:-79", label: "水果" },
    { id: "category:-80", label: "花" },
    { id: "tag:herb_item", label: "草药" },
  ],
  plants: [
    {
      id: "A",
      label: "相同种苗名",
      pack: "V",
      kindId: "crop",
      produceTypeIds: [
        "category:-75",
        "tag:herb_item",
        "category:-79",
        "category:-80",
      ],
      produceTypesByItem: {
        vegetable: ["category:-75", "tag:herb_item"],
        fruit: ["category:-79"],
        flower: ["category:-80"],
      },
    },
    {
      id: "B",
      label: "相同种苗名",
      pack: "MC",
      kindId: "fruit-tree",
      produceTypeIds: ["category:-79"],
      produceTypesByItem: { fruit: ["category:-79"] },
    },
  ],
  devices: [
    { id: "single:A", label: "相同译名", chain: false, machines: ["single:A"] },
    { id: "hidden:B", label: "相同译名", chain: false, machines: ["hidden:B"] },
    {
      id: "chain:single:A|hidden:B",
      label: "组合",
      chain: true,
      machines: ["single:A", "hidden:B"],
    },
  ],
};
const defaults = State.defaults(data);
assert.deepEqual(defaults.devices, {
  "single:A": true,
  "hidden:B": true,
  "chain:single:A|hidden:B": false,
});
assert.equal(defaults.view, "routes");
assert.equal(defaults.schemaVersion, 8);
assert.equal(
  State.normalize(data, { ...defaults, view: "compare" }).view,
  "compare",
);
assert.deepEqual(defaults.filters.sources, ["V", "MC"]);
assert.equal(Object.hasOwn(defaults.filters, "plants"), false);
assert.equal(
  State.routeColumns.find((column) => column.id === "name").label,
  "原料",
);
assert.equal(
  State.routeColumns.find((column) => column.id === "products").label,
  "产物",
);
assert.equal(
  State.routeColumns.find((column) => column.id === "recipe").label,
  "产物明细",
);
assert.deepEqual(defaults.routeOrder, [
  "name",
  "products",
  "source",
  "device",
  "raw",
  "sale",
  "gain",
  "efficiency",
  "recipe",
  "batch-input",
  "batch-output",
  "duration",
  "device-acquisition",
]);
assert.equal(
  State.matrixColumns(data).find((column) => column.id === "name").label,
  "原料",
);
assert.equal(
  State.routeColumns.some((column) => column.id === "acquisition"),
  false,
  "Retired acquisition cannot appear in route settings",
);
assert(
  State.matrixColumns(data).some((column) => column.id === "acquisition"),
  "Matrix retains its real acquisition column",
);
assert.equal(
  defaults.visibleColumns.routes.includes("device-acquisition"),
  false,
);
assert.equal(defaults.visibleColumns.routes.includes("source"), true);
assert.deepEqual(
  State.normalize(data, {
    ...defaults,
    schemaVersion: 7,
    filters: { ...defaults.filters, search: "old-v7" },
  }),
  defaults,
  "Prior processing settings are discarded, not migrated",
);
assert.equal(defaults.sorts.routes.key, "sale");
assert.equal(
  State.routeColumns.some((column) => column.id === "return"),
  false,
);
assert(
  State.routeColumns.find((column) => column.id === "sale").defaultVisible,
);
assert.deepEqual(
  State.normalize(data, {
    ...defaults,
    schemaVersion: 4,
    filters: { ...defaults.filters, search: "old" },
  }),
  defaults,
  "Retired schema is discarded without column aliases or recovery",
);
const matching = (change) =>
  State.createPlantFilter(
    data,
    State.patch(data, defaults, { filters: change }).filters,
  );
assert(matching({})("A", "vegetable"));
assert(matching({})("B", "fruit"));
assert.equal(matching({ sources: [] })("A", "vegetable"), false);
assert.equal(matching({ kinds: [] })("B", "fruit"), false);
assert(
  matching({ sources: ["MC"], produceTypes: ["category:-79"] })("B", "fruit"),
);
assert.equal(matching({ sources: ["MC"] })("A", "vegetable"), false);
assert(matching({ produceTypes: ["tag:herb_item"] })("A", "vegetable"));
assert(
  matching({ produceTypes: ["category:-79", "tag:herb_item"] })("B", "fruit"),
);
assert.equal(matching({ kinds: ["fruit-tree"] })("A", "vegetable"), false);
assert(matching({ produceTypes: ["category:-80"] })("A", "flower"));
assert.equal(
  matching({ produceTypes: ["category:-80"] })("A", "fruit"),
  false,
  "One mixed seed producing flowers and fruit cannot turn fruit processing into a flower route",
);
assert.equal(
  matching({ produceTypes: ["category:-79"] })("A", "flower"),
  false,
);
assert.equal(
  matching({ produceTypes: ["tag:herb_item"] })("A", "fruit"),
  false,
);
const labelsChanged = {
  ...data,
  plants: data.plants.map((plant) => ({ ...plant, label: "完全不同译名" })),
  sources: data.sources.map((source) => ({ ...source, label: "完全不同来源" })),
};
assert.equal(
  State.createPlantFilter(labelsChanged, defaults.filters)("A", "vegetable"),
  true,
);
assert.throws(() => matching({})("missing", "fruit"), /planting identity/);
for (const itemId of [undefined, null, "missing"]) {
  assert.throws(() => matching({})("A", itemId), /input produce types/);
}
assert.deepEqual(
  State.patch(data, defaults, { filters: { sources: ["MC", "MC", "unknown"] } })
    .filters.sources,
  ["MC"],
);
const removed = State.patch(data, defaults, { filters: { plants: [] } });
assert.equal(Object.hasOwn(removed.filters, "plants"), false);
assert(
  State.createPlantFilter(data, removed.filters)("B", "fruit"),
  "No retired seed selection restricts current processing results",
);
const chosen = State.patch(data, defaults, {
  devices: { "single:A": false, "chain:single:A|hidden:B": true },
  filters: { criterion: "gain", search: "咖啡" },
  matrixOrder: [
    "name",
    "acquisition",
    "hidden:B",
    "single:A",
    "raw",
    "chain:single:A|hidden:B",
  ],
  routeOrder: ["name", "raw", "gain"],
  sorts: { matrix: { key: "hidden:B", direction: 1 } },
});
// Explicit available scope and chain facts own batch selection, never labels or DOM.
const deviceScope = ["single:A", "chain:single:A|hidden:B"];
const beforeActions = JSON.stringify({ data, chosen });
assert.deepEqual(State.deviceSelection(data, deviceScope, "all"), {
  "single:A": true,
  "chain:single:A|hidden:B": true,
});
assert.deepEqual(State.deviceSelection(data, deviceScope, "none"), {
  "single:A": false,
  "chain:single:A|hidden:B": false,
});
assert.deepEqual(State.deviceSelection(data, deviceScope, "single"), {
  "single:A": true,
  "chain:single:A|hidden:B": false,
});
assert.deepEqual(State.deviceSelection(data, deviceScope, "multi"), {
  "single:A": false,
  "chain:single:A|hidden:B": true,
});
assert.deepEqual(State.deviceSelection(data, [], "single"), {});
assert.equal(
  Object.hasOwn(State.deviceSelection(data, deviceScope, "none"), "hidden:B"),
  false,
);
const onlySingle = State.patch(data, chosen, {
  devices: State.deviceSelection(data, deviceScope, "single"),
});
assert.equal(onlySingle.devices["hidden:B"], true);
assert.equal(onlySingle.devices["single:A"], true);
assert.equal(onlySingle.devices["chain:single:A|hidden:B"], false);
assert.deepEqual(onlySingle.filters, chosen.filters);
assert.deepEqual(onlySingle.visibleColumns, chosen.visibleColumns);
const opaqueCatalogue = {
  ...data,
  devices: [
    { id: "chain:looks-multi", label: "同名", chain: false },
    { id: "opaque-plain-id", label: "同名", chain: true },
  ],
};
assert.deepEqual(
  State.deviceSelection(
    opaqueCatalogue,
    ["opaque-plain-id", "chain:looks-multi"],
    "single",
  ),
  { "opaque-plain-id": false, "chain:looks-multi": true },
);
for (const scope of [
  null,
  "single:A",
  ["single:A", "single:A"],
  ["missing"],
  ["none"],
]) {
  assert.throws(() => State.deviceSelection(data, scope, "single"), /scope/);
}
assert.throws(
  () => State.deviceSelection(data, deviceScope, "unlocked"),
  /action/,
);
assert.throws(
  () =>
    State.deviceSelection(
      { ...data, devices: [{ id: "A", chain: 0 }] },
      ["A"],
      "single",
    ),
  /catalogue/,
);
const hiddenSelected = State.patch(data, chosen, {
  visibleColumns: { matrix: ["name", "hidden:B"] },
});
const shownSelected = State.matrixVisibility(
  data,
  hiddenSelected,
  deviceScope,
  [],
  "show-selected-devices",
);
assert.deepEqual(shownSelected, [
  "name",
  "single:A",
  "hidden:B",
  "chain:single:A|hidden:B",
]);
const allDeviceColumns = State.patch(data, chosen, {
  visibleColumns: {
    matrix: ["name", ...data.devices.map((device) => device.id)],
  },
});
const keptColumns = State.matrixVisibility(
  data,
  allDeviceColumns,
  deviceScope,
  ["chain:single:A|hidden:B"],
  "hide-unused-devices",
);
assert.deepEqual(keptColumns, ["name", "hidden:B", "chain:single:A|hidden:B"]);
assert(
  !keptColumns.includes("raw") && !keptColumns.includes("acquisition"),
  "Actions do not turn hidden base columns back on",
);
assert.deepEqual(
  State.matrixVisibility(
    data,
    allDeviceColumns,
    deviceScope,
    [],
    "hide-unused-devices",
  ),
  ["name", "hidden:B"],
);
assert.deepEqual(
  State.matrixVisibility(data, allDeviceColumns, [], [], "hide-unused-devices"),
  allDeviceColumns.visibleColumns.matrix,
);
const visibilityOnly = State.patch(data, allDeviceColumns, {
  visibleColumns: { matrix: keptColumns },
});
assert.deepEqual(
  { ...visibilityOnly, visibleColumns: allDeviceColumns.visibleColumns },
  allDeviceColumns,
  "Column action preserves selected devices, route columns, filters, order and sorting",
);
assert.throws(
  () =>
    State.matrixVisibility(
      data,
      chosen,
      deviceScope,
      ["hidden:B"],
      "hide-unused-devices",
    ),
  /outside selected/,
);
assert.throws(
  () => State.matrixVisibility(data, chosen, deviceScope, [], "old-action"),
  /action/,
);
assert.equal(
  JSON.stringify({ data, chosen }),
  beforeActions,
  "Both pure operations preserve their complete inputs",
);
assert.equal(
  chosen.devices["hidden:B"],
  true,
  "A visible selection does not discard hidden content preferences",
);
assert.equal(chosen.filters.search, "咖啡");
assert.equal(chosen.routeOrder[1], "raw");
assert.equal(chosen.sorts.matrix.key, "hidden:B");
const added = State.normalize(
  {
    ...data,
    devices: [
      ...data.devices,
      { id: "new:C", label: "新设备", chain: false },
      { id: "chain:new", label: "新组合", chain: true },
    ],
  },
  chosen,
);
assert.equal(added.devices["new:C"], true);
assert.equal(added.devices["chain:new"], false);
assert(added.matrixOrder.includes("new:C"));
assert.equal(added.devices["single:A"], false);
assert.deepEqual(
  State.normalize(data, { schemaVersion: 0, ...chosen, schemaVersion: 9 }),
  defaults,
);
assert.deepEqual(
  State.normalize(data, { filters: { criterion: "gain" }, devices: [] }),
  defaults,
  "No old flat/array preference format is read",
);
const invalid = State.normalize(data, {
  ...chosen,
  devices: { ...chosen.devices, unknown: true },
  filters: { criterion: "unknown", rack: "roof", search: 9, bestOnly: true },
  matrixOrder: ["name", "raw", "raw"],
  sorts: {
    matrix: { key: "unknown", direction: -1 },
    routes: { key: "sale", direction: 9 },
  },
});
assert(!Object.hasOwn(invalid.devices, "unknown"));
assert.deepEqual(invalid.filters, { ...defaults.filters, bestOnly: true });
assert.deepEqual(invalid.matrixOrder, defaults.matrixOrder);
assert.deepEqual(invalid.sorts, defaults.sorts);
let encoded = JSON.stringify(chosen);
let denyRead = false;
let denyWrite = false;
const reads = [];
const io = Storage.create({
  data,
  state: State,
  storage: {
    getItem: (key) => {
      reads.push(key);
      if (denyRead) {
        throw Error("denied");
      }
      return encoded;
    },
    setItem: (key, value) => {
      if (denyWrite) {
        throw Error("denied");
      }
      encoded = value;
    },
  },
});
assert.deepEqual(io.read(), chosen);
denyRead = true;
assert.deepEqual(io.read(), chosen);
assert.equal(io.isReadFailed(), true);
const changed = State.patch(data, chosen, { filters: { search: "上古水果" } });
denyWrite = true;
assert.equal(io.write(changed), false);
assert.equal(io.isUnsaved(), true);
denyRead = false;
assert.deepEqual(
  io.read(),
  changed,
  "Read must preserve current unsaved edits instead of restoring stale persisted data",
);
denyWrite = false;
assert.equal(io.write(changed), true);
assert.deepEqual(io.read(), changed);
assert.equal(io.isReadFailed(), false);
encoded = "{bad";
assert.deepEqual(io.read(), defaults);
encoded = JSON.stringify({ ...chosen, schemaVersion: 7 });
assert.deepEqual(io.read(), defaults);
assert(reads.every((key) => key === "stardew-guide-processing-v8:modded"));
const source = {
  id: "stable-rule",
  conditionStatus: "unconditional",
  requirements: [],
  conditionLabel: "",
  machine: "single:A",
  rawPrices: { none: 20, artisan: 22 },
  salePrices: { none: 100, artisan: 140 },
  auxiliaryCosts: { none: 15, artisan: 15 },
  coalUnits: 1,
  coalReferencePrice: 15,
  work: 0.25,
  rackWork: 0,
  timings: [{ machine: "single:A", bulk: false }],
  bearValues: {
    rawPrices: { none: 60, artisan: 66 },
    salePrices: { none: 300, artisan: 420 },
  },
};
assert.deepEqual(Model.evaluate(source), {
  data: source,
  id: "stable-rule",
  raw: 20,
  net: 85,
  gain: 65,
  efficiency: 260,
  sale: 100,
  auxiliaryCost: 15,
  work: 0.25,
  timings: [{ machine: "single:A", bulk: false, minutes: null }],
});
const coal = Model.evaluate(source, { coalPrice: 25 });
assert.equal(coal.net, 75);
assert.equal(coal.gain, 55);
assert.equal(coal.efficiency, 220);
const expensiveCoal = Model.evaluate(source, { coalPrice: 250 });
assert.equal(expensiveCoal.sale, 100);
assert.equal(expensiveCoal.net, -150);
assert.equal(expensiveCoal.gain, -170);
assert.equal(
  Model.score(expensiveCoal, "sale"),
  100,
  "Coal changes cost and gain, never gross finished-product sale",
);
const bear = Model.evaluate(source, {
  profession: "artisan",
  bearKnowledge: true,
  coalPrice: 25,
});
assert.equal(bear.raw, 66);
assert.equal(bear.net, 395);
assert.equal(bear.gain, 329);
assert.equal(
  source.salePrices.artisan,
  140,
  "Global condition changes do not mutate the reference record",
);
const allModes = {
  ...source,
  rawPrices: { none: 20, nonartisan: 22, artisan: 22, rancher: 20 },
  salePrices: { none: 100, nonartisan: 100, artisan: 140, rancher: 120 },
  auxiliaryCosts: { none: 15, nonartisan: 15, artisan: 15, rancher: 15 },
};
for (const [profession, raw, net, gain] of [
  ["none", 20, 85, 65],
  ["nonartisan", 22, 85, 63],
  ["artisan", 22, 125, 103],
  ["rancher", 20, 105, 85],
]) {
  const value = Model.evaluate(allModes, { profession });
  assert.deepEqual(
    [value.raw, value.net, value.gain],
    [raw, net, gain],
    profession +
      " uses its explicit source prices, independent of translated profession labels",
  );
}
const rack = Model.evaluate(
  { ...source, machine: "Cornucopia_DryingRack", rackWork: 0.25 },
  { rack: "indoors" },
);
assert.equal(rack.work, 0.5);
assert.equal(rack.efficiency, 130);
const chain = Model.evaluate(
  {
    ...source,
    selectionId: "chain:single:A|hidden:B",
    machineIds: ["single:A", "hidden:B"],
    rackWork: 0.25,
    work: 0.75,
  },
  { rack: "indoors", coalPrice: 25 },
  20,
);
assert.equal(chain.work, 1);
assert.equal(chain.net, coal.net);
assert.equal(chain.gain, 55);
assert.equal(chain.efficiency, 55);
const bulk = Model.evaluate({ ...source, bulk: true });
assert.equal(
  bulk.efficiency,
  null,
  "A whole next-morning batch has no serial per-device-day ranking",
);
assert.equal(bulk.net, 85);
assert.equal(Model.evaluate({ ...source, none: true }).net, null);
assert.equal(Model.score(coal, "sale"), 100);
assert.equal(Model.score(coal, "gain"), 55);
assert.equal(Model.score(coal, "efficiency"), 220);
const mailRequirement = {
  id: "native-mail-rule",
  machineId: "13",
  ruleId: "MadDog.HashtagBearFam_FerskenPeachHoney",
  stage: "trigger",
  query: "PLAYER_HAS_MAIL Current SigMansplainsHoney Any",
  expected: true,
  kind: "player-mail",
  playerId: "Current",
  mailId: "SigMansplainsHoney",
  mailState: "Any",
  sourceRef: ["machine", 0],
};
const conditional = {
  ...source,
  conditionStatus: "conditional",
  requirements: [mailRequirement],
  conditionLabel: "收到西格的蜂蜜秘籍来信后可用",
};
assert.equal(
  Model.evaluate(conditional).gain,
  65,
  "A known conditional route shows its value when the explicit condition holds",
);
assert.equal(Model.automatic(conditional), false);
assert.equal(Model.automatic(source), true);
const unsupported = {
  ...source,
  conditionStatus: "unsupported",
  requirements: [
    {
      ...mailRequirement,
      kind: "native-query",
      playerId: null,
      mailId: null,
      mailState: null,
    },
  ],
  conditionLabel: "附加条件尚未核实",
};
const unknownValue = Model.evaluate(unsupported);
for (const key of [
  "sale",
  "net",
  "gain",
  "efficiency",
  "auxiliaryCost",
  "work",
]) {
  assert.equal(
    unknownValue[key],
    null,
    "Unsupported condition has no reliable " + key,
  );
}
assert.equal(unknownValue.raw, 20);
assert.equal(Model.automatic(unsupported), false);
for (const key of ["conditionStatus", "requirements", "conditionLabel"]) {
  const invalid = { ...source };
  delete invalid[key];
  assert.throws(() => Model.evaluate(invalid), /condition facts/);
}
assert.throws(
  () => Model.conditionFacts({ ...source, requirements: [mailRequirement] }),
  /condition status/,
);
assert.throws(
  () =>
    Model.conditionFacts({
      ...conditional,
      requirements: [mailRequirement, mailRequirement],
    }),
  /requirement/,
);
assert.throws(
  () =>
    Model.conditionFacts({
      ...conditional,
      requirements: [{ ...mailRequirement, sourceRef: ["machine", -1] }],
    }),
  /requirement/,
);
assert.throws(
  () => Model.conditionFacts({ ...conditional, conditionLabel: "" }),
  /condition status/,
);
const routeColumns = new Map(
  State.routeColumns.map((column) => [column.id, column]),
);
const projection = {
  ...coal,
  cropName: "同一作物",
  deviceLabel: "新译名",
  sourceLabel: "原生内容来源",
  deviceAcquisition: "设备来源",
  title: "显示路径",
};
assert.equal(routeColumns.get("sale").getValue(projection), 100);
assert.equal(routeColumns.get("gain").getValue(projection), 55);
assert.equal(routeColumns.get("device").getValue(projection), "新译名");
assert.equal(routeColumns.get("source").getValue(projection), "原生内容来源");
assert.equal(routeColumns.get("sale").unit, "g/item");
assert.equal(routeColumns.get("efficiency").unit, "g/device-day");
assert.equal(routeColumns.get("name").format("作物"), "作物");
assert.equal(routeColumns.get("device").format("设备"), "设备");
assert.equal(routeColumns.get("source").format("来源"), "来源");
assert.equal(routeColumns.get("sale").format(1234.6), "1,235");
assert.equal(routeColumns.get("gain").format(-1.6), "-2");
assert.equal(routeColumns.get("efficiency").format(12.34), "12");
assert.equal(routeColumns.get("batch-input").format(1.26), "1.3");
assert.equal(routeColumns.get("duration").format(10.26), "<0.1 天");
assert.equal(routeColumns.get("duration").format(6000), "3.8 天");
assert.equal(routeColumns.get("duration").format(3000), "1.9 天");
assert.equal(routeColumns.get("duration").format(1600), "1 天");
assert.equal(routeColumns.get("duration").format(0), "0 天");
assert.equal(routeColumns.get("duration").format(null), "—");
assert.equal(routeColumns.get("batch-output").format(2), "2");
assert.equal(routeColumns.get("sale").format(null), "—");
assert.equal(
  routeColumns.get("sale").getValue({ ...projection, sale: 100.24 }),
  100.24,
  "Display rounding never changes source getters",
);
const matrixColumns = new Map(
  State.matrixColumns(data).map((column) => [column.id, column]),
);
const group = {
  name: "作物",
  raw: 20,
  sourceText: "来源",
  byDevice: new Map([["single:A", [coal, Model.evaluate(source)]]]),
};
assert.equal(
  matrixColumns.get("single:A").getValue(group, { criterion: "sale" }),
  100,
);
assert.equal(
  matrixColumns.get("single:A").getValue(group, { criterion: "gain" }),
  65,
);
assert.equal(
  matrixColumns.get("single:A").getValue(group, { criterion: "efficiency" }),
  260,
);
assert.equal(
  matrixColumns.get("hidden:B").getValue(group, { criterion: "gain" }),
  null,
);
let preferences = defaults;
let conditions = C.defaults();
let subscription;
let subscribed = 0;
let unsubscribed = 0;
let renders = 0;
let deactivations = 0;
let disposals = 0;
const life = Life.create({
  readPreferences: () => preferences,
  savePreferences: (value) => ((preferences = value), true),
  readConditions: () => conditions,
  normalizeConditions: C.normalize,
  subscribeConditions: (callback) => (
    (subscription = callback),
    subscribed++,
    () => unsubscribed++
  ),
  render: () => renders++,
  onDeactivate: () => deactivations++,
  onDispose: () => disposals++,
});
assert(life.init());
assert(life.init());
assert.equal(subscribed, 1);
assert.equal(renders, 0);
assert(life.activate({ season: "spring" }));
assert.equal(renders, 1);
assert(life.activate({ season: "spring" }));
assert.equal(renders, 1);
life.deactivate();
conditions = C.selectAssumption(conditions, "coalPrice", 91);
subscription(conditions);
assert.equal(
  renders,
  1,
  "A parked processing page only records newer global conditions",
);
life.activate({ season: "summer" });
assert.equal(life.current().conditions.assumptions.coalPrice, 91);
assert.equal(renders, 2);
life.dispose();
life.dispose();
assert.equal(unsubscribed, 1);
assert.equal(disposals, 1);
assert.equal(deactivations, 2);
assert.equal(life.activate(), false);
assert.equal(
  life.updatePreferences(() => chosen),
  false,
);
console.log(
  "PASS processing pure state, catalogue growth/hidden selections, " +
    "current storage recovery, common route/chain values and lifecycle",
);
const visible = State.patch(data, defaults, { visibleColumns: { routes: [] } });
assert.deepEqual(
  visible.visibleColumns.routes,
  ["name"],
  "The stable identity column cannot be hidden",
);
