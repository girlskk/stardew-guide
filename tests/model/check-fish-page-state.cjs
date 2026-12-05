// Pure current-version state, storage and lifecycle contracts. No browser or
// source rewriting; independent values expose boundary errors directly.
"use strict";
const assert = require("node:assert/strict");
const S = require("../../web/pc/features/fish/state.js");
const Storage = require("../../web/pc/features/fish/storage.js");
const L = require("../../web/pc/platform/page-lifecycle.js");
const data = {
  profile: "modded",
  contentPacks: ["V", "BF"],
  materialIds: ["382", "74"],
  processing: {
    sources: [],
    devices: [],
    kinds: [],
    defaultScope: {
      environmentKey: null,
      defaultDeviceIdsByKind: { all: [] },
      supportedDeviceIdsByKind: { all: [] },
    },
  },
};
const defaults = S.defaults(data);
assert.equal(defaults.groups.sites.season, "all");
assert.equal(defaults.groups.sites.level, 10);
assert.equal(defaults.pondSeason, "all");
assert.equal(defaults.groups.raw.sort, "price-normal");
assert.deepEqual(
  S.normalize(data, {
    schemaVersion: 99,
    groups: { raw: { search: "ignored" } },
  }),
  defaults,
);
assert.equal(S.schemaVersion, 9);
for (const schemaVersion of [1, 2, 3, 4, 5, 6, 7, 8]) {
  assert.deepEqual(
    S.normalize(data, {
      schemaVersion,
      groups: { raw: { contentPack: "BF", search: "old" } },
    }),
    defaults,
  );
}
assert.deepEqual(
  S.patch(data, defaults, "raw", { contentPack: "BF" }).groups.raw.contentPacks,
  ["V", "BF"],
  "No old single-source query alias",
);
let current = S.patch(data, defaults, "sites", {
  day: 40,
  level: 38,
  depth: -2,
  perfect: 200,
  rod: "iridium",
  bobbers: 2,
  start: 665,
  end: 630,
});
assert.deepEqual(current.groups.sites, {
  ...defaults.groups.sites,
  day: 28,
  level: 30,
  depth: 0,
  perfect: 100,
  bobbers: 1,
  end: 630,
});
current = S.patch(data, current, "sites", {
  rod: "advanced",
  bobbers: 2,
  season: "fall",
  search: "needle",
});
assert.equal(current.groups.sites.bobbers, 2);
assert.equal(current.groups.sites.search, "needle");
current = S.patch(data, current, "raw", {
  contentPacks: ["BF"],
  kind: "bad",
  season: "autumn",
  sort: "0",
});
assert.deepEqual(current.groups.raw.contentPacks, ["BF"]);
assert.equal(current.groups.raw.kind, "");
assert.equal(current.groups.raw.season, "");
assert.equal(current.groups.raw.sort, "price-normal");
current = S.patch(data, current, "smoking", {
  quality: "2",
  profit: "positive",
});
assert.deepEqual(
  current.groups.raw.contentPacks,
  ["BF"],
  "Unrelated updates preserve full-catalogue unavailable selections",
);
assert(!Object.hasOwn(current.groups.smoking, "profit"));
for (const group of Object.keys(S.defaultsByGroup)) {
  assert.deepEqual(defaults.groups[group].contentPacks, ["V", "BF"]);
  assert.deepEqual(
    S.patch(data, defaults, group, {
      contentPacks: ["BF", "V", "BF", "unknown"],
    }).groups[group].contentPacks,
    ["V", "BF"],
  );
  assert.deepEqual(
    S.patch(data, defaults, group, { contentPacks: [] }).groups[group]
      .contentPacks,
    [],
  );
  assert(!Object.hasOwn(defaults.groups[group], "contentPack"));
}
current = S.patch(data, current, "pond-materials", {
  item: "unknown",
  pop: "11",
  state: "mystery",
});
assert.deepEqual(
  current.groups["pond-materials"],
  defaults.groups["pond-materials"],
);
assert(!Object.hasOwn(current.groups["pond-materials"], "state"));
current = S.patch(data, current, "pondSeason", "winter");
assert.equal(current.pondSeason, "winter");
assert(!Object.hasOwn(current.groups["pond-economy"], "season"));
assert(!Object.hasOwn(current.groups["pond-materials"], "season"));
current = S.setColumns(data, current, "raw-fish-table", [
  "pack",
  "price-gold",
  "retired",
  "name",
]);
assert.equal(current.columns["raw-fish-table"][0], "name");
assert.equal(current.columns["raw-fish-table"][1], "pack");
assert(!current.columns["raw-fish-table"].includes("retired"));
assert.equal(current.columns["raw-fish-table"].length, 10);
current = S.setColumns(data, current, "raw-fish-table", ["pack", "pack"]);
assert.deepEqual(
  current.columns["raw-fish-table"],
  defaults.columns["raw-fish-table"],
);
current = S.setVisibleColumns(data, current, "raw-fish-table", [
  "price-gold",
  "unknown",
]);
assert.deepEqual(current.visibleColumns["raw-fish-table"], [
  "name",
  "price-gold",
]);
assert.deepEqual(
  defaults.visibleColumns["raw-fish-table"],
  S.columnKeys["raw-fish-table"],
);
for (const table of Object.keys(S.columnKeys)) {
  const definitions = S.columnDefinitions(table);
  assert.equal(
    new Set(definitions.map((column) => column.id)).size,
    definitions.length,
  );
  assert(
    definitions.every(
      (column) =>
        typeof column.label === "string" &&
        ["text", "number"].includes(column.kind) &&
        Object.hasOwn(column, "unit") &&
        typeof column.getValue === "function" &&
        typeof column.format === "function",
    ),
  );
  assert.equal(definitions.filter((column) => column.fixed).length, 1);
}
const price = S.columnDefinitions("raw-fish-table").find(
  (column) => column.id === "price-gold",
);
const fish = {
  prices: [
    [10, 11, 12, 13],
    [20, 21, 22, 23],
    [30, 31, 32, 33],
  ],
  riveraPrices: [
    [40, 41, 42, 43],
    [50, 51, 52, 53],
    [60, 61, 62, 63],
  ],
};
assert.equal(price.getValue(fish, { profession: 1, rivera: false }), 22);
assert.equal(price.getValue(fish, { profession: 2, rivera: true }), 62);
assert.throws(() => price.getValue(fish), /explicit profession/);
assert.equal(
  { ...price, label: "Translated title" }.getValue(fish, {
    profession: 1,
    rivera: false,
  }),
  22,
);
const smokeColumns = S.columnDefinitions("smoking-table");
assert.deepEqual(
  smokeColumns.map((column) => column.id),
  [
    "name",
    "quality",
    "pack",
    "habitatSeasonText",
    "habitatTimeText",
    "habitatLocationText",
    "raw",
    "smoked",
    "gain",
  ],
);
assert.equal(
  smokeColumns.find((column) => column.id === "raw").label,
  "直卖收益",
);
assert.equal(
  smokeColumns.find((column) => column.id === "smoked").label,
  "加工后收益",
);
assert.equal(
  smokeColumns.find((column) => column.id === "gain").label,
  "加工增值",
);
assert(!defaults.columns["smoking-table"].includes("net"));
assert(!defaults.visibleColumns["smoking-table"].includes("net"));
assert.equal(
  S.columnDefinitions("fishing-sites-table").find(
    (column) => column.id === "smoked",
  ).label,
  "加工后收益",
);
assert.equal(
  S.patch(data, defaults, "smoking", { sort: "net" }).groups.smoking.sort,
  "gain",
);
const siteLabels = {
  name: "钓点",
  seasonLabel: "季节",
  weatherLabel: "天气",
  raw: "直卖期望收益",
  smoked: "加工后收益",
  best: "择优收益",
  timeLabel: "时段",
  depth: "水深",
  count: "鱼种数",
  fish: "鱼种",
  coverage: "覆盖",
  notes: "备注",
};
const siteDefinitions = S.columnDefinitions("fishing-sites-table");
assert.deepEqual(
  Object.fromEntries(
    siteDefinitions.map((column) => [column.id, column.label]),
  ),
  siteLabels,
  "Main site proceeds keep their desktop semantic columns",
);
for (const key of ["raw", "smoked", "best"]) {
  const column = siteDefinitions.find((column) => column.id === key);
  const row = Object.freeze({ raw: 123.45, smoked: -34.56, best: 234.56 });
  assert.equal(column.unit, "g/条");
  assert.equal(column.getValue(row), row[key]);
  assert.equal(
    column.format(row[key], row),
    key === "raw" ? "123" : key === "smoked" ? "-35" : "235",
  );
}
assert.equal(Object.keys(S.columnKeys).length, 5);
assert(!Object.hasOwn(S.columnKeys, "site-detail-table"));
assert(!Object.hasOwn(defaults.columns, "site-detail-table"));
assert(!Object.hasOwn(defaults.visibleColumns, "site-detail-table"));
assert.throws(
  () => S.columnDefinitions("site-detail-table"),
  /Unknown fish semantic table/,
  "Place information is a fixed display table, not a saved sortable economic query",
);
const unknownTable = S.normalize(data, {
  ...defaults,
  columns: { ...defaults.columns, "site-detail-table": ["name", "smoked"] },
  visibleColumns: { ...defaults.visibleColumns, "site-detail-table": ["raw"] },
});
assert.deepEqual(
  unknownTable,
  defaults,
  "Current state does not retain fields for an unregistered display table",
);
// The shorter smoke heading describes proceeds after coal, rather than the
// gain relative to selling the fish. Choosing is per fish and per quality.
const siteModel = require("../../web/core/domains/fish/sites.mjs");
const weighted = siteModel.fishValue(
  { prices: [[100, 200, 300, 400]], smoked: [[[90, 360, 430, 650]]] },
  { profession: 0, artisan: false, rivera: false, coal: 50 },
  [0.5, 0.5, 0, 0],
);
assert.deepEqual(weighted, { raw: 150, smoked: 175, best: 205 });
assert.notEqual(weighted.smoked, weighted.smoked - weighted.raw);
assert.notEqual(
  weighted.best,
  Math.max(weighted.raw, weighted.smoked),
  "The complete existing model keeps choosing before averaging qualities",
);
assert.equal(
  S.columnDefinitions("pond-table").find((column) => column.id === "gain").unit,
  "g/塘/日",
);
assert.equal(
  S.columnDefinitions("fishing-sites-table").find(
    (column) => column.id === "best",
  ).unit,
  "g/条",
);
assert.equal(
  smokeColumns.find((column) => column.id === "smoked").format(266.5, {}),
  "267",
);
assert.equal(
  S.columnDefinitions("fishing-sites-table")
    .find((column) => column.id === "smoked")
    .format(123.45, {}),
  "123",
);
assert.equal(
  S.columnDefinitions("pond-table")
    .find((column) => column.id === "roeMean")
    .format(0.375, {}),
  "0.4",
);
const pondDuration = S.columnDefinitions("pond-table").find(
  (column) => column.id === "processing",
);
assert.equal(pondDuration.getValue({ processing: 2.5 }), 2.5);
assert.equal(pondDuration.format(2.5, { hasRoe: true }), "2.5 天");
assert.equal(pondDuration.format(0.03125, { hasRoe: true }), "<0.1 天");
assert.equal(pondDuration.format(0, { hasRoe: false }), "—");
const coverage = S.columnDefinitions("fishing-sites-table").find(
  (column) => column.id === "coverage",
);
assert.equal(coverage.getValue({ count: 10, coverageCount: 2 }), 0.2);
assert.equal(coverage.format(0.2, { count: 10, coverageCount: 2 }), "2 / 10");
for (const name of Object.keys(S.controlFields)) {
  for (const section of ["filters", "planning"]) {
    const original = S.patch(data, current, name, {
      search: "retained query",
      contentPacks: ["BF"],
      sort: S.sortKeys[name].at(-1),
      direction: 1,
      ...(name === "sites"
        ? {
            day: 12,
            season: "winter",
            weather: "rain",
            level: 22,
            depth: 2,
            start: 900,
            end: 1800,
          }
        : name === "pond-economy"
          ? { population: "3" }
          : name === "pond-materials"
            ? { pop: "2" }
            : {}),
    });
    const before = JSON.stringify(original);
    const reset = S.patch(
      data,
      original,
      name,
      S.resetValues(data, name, section),
    );
    const keys = S.controlFields[name][section];
    for (const key of Object.keys(original.groups[name])) {
      assert.deepEqual(
        reset.groups[name][key],
        keys.includes(key)
          ? defaults.groups[name][key]
          : original.groups[name][key],
        name + "/" + section + " owns only " + keys.join(",") + "; " + key,
      );
    }
    for (const key of ["columns", "visibleColumns", "pondSeason"]) {
      assert.deepEqual(reset[key], original[key]);
    }
    for (const other of Object.keys(original.groups)) {
      if (other !== name) {
        assert.deepEqual(reset.groups[other], original.groups[other]);
      }
    }
    assert.equal(JSON.stringify(original), before);
  }
}
assert.deepEqual(S.controlFields.raw.planning, []);
assert.deepEqual(S.controlFields.smoking.planning, []);
assert.throws(
  () => S.resetValues(data, "sites", "unknown"),
  /Unknown fish control section/,
);
let raw = null;
let failRead = false;
let failWrite = false;
const adapter = Storage.create({
  storage: {
    getItem() {
      if (failRead) {
        throw Error("read");
      }
      return raw;
    },
    setItem(key, value) {
      if (failWrite) {
        throw Error("write");
      }
      raw = value;
    },
  },
  data,
  state: S,
});
assert.equal(adapter.key, "stardew-guide-fish-v9:modded");
assert.deepEqual(adapter.read(), defaults);
adapter.write(current);
assert.deepEqual(adapter.read(), current);
failRead = true;
const known = adapter.read();
assert.deepEqual(known, current);
known.groups.raw.search = "external mutation";
known.groups.raw.contentPacks.push("V");
assert.notEqual(adapter.read().groups.raw.search, "external mutation");
assert.deepEqual(adapter.read().groups.raw.contentPacks, ["BF"]);
assert(adapter.isReadFailed());
failRead = false;
raw = "{broken";
assert.deepEqual(adapter.read(), defaults);
assert(!adapter.isReadFailed());
failWrite = true;
assert.equal(adapter.write(current), false);
raw = JSON.stringify(defaults);
assert.deepEqual(
  adapter.read(),
  current,
  "Unsaved memory survives later reads",
);
failWrite = false;
assert(adapter.write(current));
assert(!adapter.isUnsaved());
raw = null;
assert.deepEqual(
  adapter.read(),
  defaults,
  "Successful missing storage is a real reset",
);
let reads = 0;
let writes = 0;
let subscriptions = 0;
let releases = 0;
let draws = 0;
let participants = 0;
let deactivations = 0;
let disposed = 0;
let conditions = { revision: 1 };
let saved = defaults;
let reject = false;
let notify;
const page = L.create({
  readPreferences() {
    reads++;
    return saved;
  },
  savePreferences(value) {
    writes++;
    if (reject) {
      return false;
    }
    saved = value;
    return true;
  },
  readConditions: () => conditions,
  normalizeConditions: (value) => ({ ...value }),
  subscribeConditions(callback) {
    subscriptions++;
    notify = callback;
    return () => releases++;
  },
  render() {
    draws++;
  },
});
page.register({
  render(snapshot) {
    participants++;
    assert(snapshot.isCurrent());
  },
  deactivate() {
    deactivations++;
  },
  dispose() {
    disposed++;
  },
});
page.init();
page.init();
assert.equal(subscriptions, 1);
assert.equal(draws, 0);
page.activate({ view: "prices" });
assert.equal(draws, 1);
page.activate({ view: "prices" });
assert.equal(draws, 1);
assert.equal(participants, 1);
page.deactivate();
notify({ revision: 2 });
assert.equal(draws, 1);
assert.equal(page.current().conditions.revision, 2);
conditions = { revision: 2 };
page.activate({ view: "smoking" });
assert.equal(draws, 2);
assert.equal(page.current().conditions.revision, 2);
notify({ revision: 1 });
assert.equal(draws, 2, "Late conditions rejected");
reject = true;
page.updatePreferences((value) =>
  S.patch(data, value, "raw", { search: "session" }),
);
saved = defaults;
page.deactivate();
page.activate({ view: "prices" });
assert.equal(page.current().preferences.groups.raw.search, "session");
assert.equal(writes, 1);
let cleanup = 0;
page.registerCleanup(() => cleanup++);
page.dispose();
page.dispose();
assert.equal(releases, 1);
assert.equal(disposed, 1);
assert.equal(cleanup, 1);
assert.equal(page.activate(), false);
notify({ revision: 99 });
assert.equal(page.current().conditions.revision, 2);
assert(deactivations >= 2);
page.registerCleanup(() => cleanup++);
assert.equal(cleanup, 2);
require("./check-fish-pack-filters.cjs");
require("./check-fish-input-runtime.cjs");
// Execute the current PC page owners and fish children unchanged. One common
// client belongs to the page; child disposal must not cancel it a second time.
{
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const sources = path.resolve(__dirname, "../../web/pc");
  for (const domain of ["crops", "fish"]) {
    const calls = { deactivate: 0, dispose: 0, refresh: 0, application: 0 };
    const nodes = new Map();
    const main = {
      before(node) {
        nodes.set("#" + node.id, node);
      },
    };
    const document = {
      querySelector(selector) {
        return selector === "main" ? main : nodes.get(selector) || null;
      },
      querySelectorAll() {
        return [];
      },
      getElementById() {
        return { hidden: false };
      },
      createElement() {
        return { setAttribute() {} };
      },
      addEventListener() {},
      removeEventListener() {},
    };
    const current = { revision: 1 };
    const saved = domain === "fish" ? S.defaults(data) : {};
    const store = {
      read: () => saved,
      write: () => true,
      isReadFailed: () => false,
      isUnsaved: () => false,
    };
    const application = {
      catalogue: () => data,
      datasets: () => ({ projectedFish: [] }),
      processingCatalogue: () => data.processing,
      dispose() {
        calls.application++;
      },
    };
    const context = vm.createContext({
      console,
      Map,
      Set,
      JSON,
      Object,
      structuredClone,
      document,
      localStorage: {},
      GuidePageLifecycle: L,
      GuideConditions: { normalize: (value) => value },
      GuideConditionRuntime: {
        current: () => current,
        onChange: () => () => {},
        embedded: true,
      },
      GuideItemDetails: {
        deactivate() {
          calls.deactivate++;
        },
        dispose() {
          calls.dispose++;
        },
        refresh() {
          calls.refresh++;
        },
      },
      GuideProcessingAtlas: {
        mount: () => ({ refresh() {}, deactivate() {}, dispose() {} }),
      },
    });
    context.window = context;
    if (domain === "fish") {
      context.FishState = S;
      context.FishStorage = { create: () => store };
      context.GuideFishApplication = { create: () => application };
    } else {
      context.GuideCropInput = {
        facts: {
          catalogue: { schemaVersion: 5, profile: "vanilla", devices: [] },
          methods: { selectionDevices: [], fertilizers: [] },
        },
      };
      context.GuideEffectiveInput = { validate: (value) => value };
      context.CropPlantingState = { defaults: () => saved };
      context.CropStorage = { create: () => store };
      context.CropApplication = { create: () => application };
    }
    const run = (file) =>
      vm.runInContext(
        fs.readFileSync(path.join(sources, "features", domain, file), "utf8"),
        context,
        { filename: domain + "/" + file },
      );
    run("runtime.js");
    const api = context.GuidePage;
    if (domain === "fish") {
      api.configureApplication({});
      run("details.js");
      run("processing-view.js");
    }
    api.activate({ view: "prices" });
    api.deactivate();
    api.deactivate();
    assert.equal(
      calls.deactivate,
      1,
      domain + " deactivation belongs to its page once",
    );
    api.activate({ view: "prices" });
    api.dispose();
    api.dispose();
    assert.equal(calls.deactivate, 2);
    assert.equal(calls.dispose, 1, domain + " disposes its shared client once");
    assert.equal(calls.application, 1);
    assert.equal(api.activate(), false);
  }
}
console.log(
  JSON.stringify({
    status: "passed",
    state: {
      schemaVersion: 9,
      groups: 5,
      semanticTables: 5,
      placeDetailExcludedFromPreferences: true,
      explicitPriceColumns: 4,
      sharedPondSeason: true,
      fullCataloguePreference: true,
      stableMultipleContentSelection: true,
      coverageSort: "numeric ratio",
    },
    storage: {
      missing: true,
      broken: true,
      readMemory: true,
      writeMemory: true,
      cloneIsolation: true,
    },
    lifecycle: {
      reads,
      writes,
      subscriptions,
      releases,
      draws,
      participants,
      deactivations,
      disposed,
      lateConditionsRejected: true,
      cleanupIdempotent: true,
      pcItemClientSingleOwner: true,
    },
  }),
);
