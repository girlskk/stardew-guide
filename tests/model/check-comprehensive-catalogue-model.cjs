// 核对综合图鉴的目录投影、查询和状态。
"use strict";
const assert = require("node:assert/strict");
const Model = require("../../web/pc/features/catalogue/model.js");
const State = require("../../web/pc/features/catalogue/state.js");
const Storage = require("../../web/pc/features/catalogue/storage.js");
const D = require("../../web/pc/features/items/descriptor.js");
const {
  description: make,
  descriptions,
  sources,
} = require("../fixtures/pc-catalogue.cjs");
const input = descriptions();
const before = JSON.stringify(input);
const catalogue = Model.prepare({ descriptors: input, sources });
const defaults = State.defaults(catalogue);
assert.equal(catalogue.rows.length, 85);
assert.equal(JSON.stringify(input), before);
assert.deepEqual(Model.columnIds, [
  "name",
  "type",
  "source",
  "acquisition",
  "brief",
]);
assert(
  catalogue.rows.every(
    (row) =>
      row.key ===
      JSON.stringify([row.nativeReference.kind, row.nativeReference.id]),
  ),
);
assert(
  catalogue.rows.every(
    (row) =>
      row.sourceLabel ===
      sources.find((source) => source.id === row.sourceId).label,
  ),
  "Source labels come from the full registry, never an owner abbreviation",
);
assert.equal(
  catalogue.rows[1].acquisition,
  D.methodSummary(["purchase", "planting"]),
);
assert.equal(
  catalogue.rows[0].acquisition,
  "出现地点暂未收录",
  "No positive method retains the explicit descriptor summary",
);
assert(!catalogue.types.some((row) => row.id === "plant"));
for (const key of Model.columnIds) {
  for (const direction of [1, -1]) {
    const preferences = State.patch(catalogue, defaults, {
      sort: { key, direction },
    });
    const rows = Model.query(catalogue, preferences);
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    assert.equal(rows.length, 85);
    for (let n = 1; n < rows.length; n++) {
      assert(
        collator.compare(
          Model.value(rows[n - 1], key),
          Model.value(rows[n], key),
        ) *
          direction <=
          0,
      );
    }
  }
}
const sourceOnly = State.patch(catalogue, defaults, {
  filters: { sources: ["AM"] },
});
assert(
  Model.query(catalogue, sourceOnly).every((row) => row.sourceId === "AM"),
);
const typeOnly = State.patch(catalogue, sourceOnly, {
  filters: { types: ["fruit"] },
});
assert(
  Model.query(catalogue, typeOnly).every(
    (row) => row.typeId === "fruit" && row.sourceId === "AM",
  ),
);
assert.equal(
  Model.query(
    catalogue,
    State.patch(catalogue, defaults, { filters: { sources: [] } }),
  ).length,
  0,
);
assert.equal(
  Model.query(
    catalogue,
    State.patch(catalogue, defaults, { filters: { search: "独立简介84" } }),
  )[0].nativeReference.id,
  "(O)native-84",
);
assert.equal(
  Model.query(
    catalogue,
    State.patch(catalogue, defaults, { filters: { search: "完全不存在" } }),
  ).length,
  0,
);
const same = Model.prepare({
  descriptors: [make("(O)A"), make("(O)B")],
  sources,
});
for (const direction of [1, -1]) {
  assert.deepEqual(
    Model.query(
      same,
      State.patch(same, State.defaults(same), {
        sort: { key: "name", direction },
      }),
    ).map((row) => row.nativeReference.id),
    ["(O)A", "(O)B"],
    "Native keys break same-name ties in both sort directions",
  );
}
for (const invalid of [
  [input[0], input[0]],
  [make("(O)missing", { source: "ZZ" })],
  [make("(O)null", { target: null })],
  [D.unavailable()],
]) {
  assert.throws(() => Model.prepare({ descriptors: invalid, sources }));
}
assert.throws(() =>
  Model.prepare({ descriptors: input, sources: [sources[0], sources[0]] }),
);
assert.deepEqual(
  State.normalize(catalogue, {
    schemaVersion: 0,
    filters: { search: "retired" },
    columns: ["brief"],
  }),
  defaults,
  "Unknown preference versions use current defaults with no migration",
);
assert.equal(State.schemaVersion, 1);
const columns = State.patch(catalogue, defaults, {
  columns: ["brief", "source", "name"],
  visibleColumns: ["brief"],
  sort: { key: "source", direction: -1 },
  filters: { search: "原生", sources: ["AM"], types: ["fruit"] },
});
assert.equal(columns.columns[0], "name");
assert(columns.visibleColumns.includes("name"));
const reset = State.resetFilters(catalogue, columns);
assert.deepEqual(reset.filters, defaults.filters);
assert.deepEqual(reset.sort, columns.sort);
assert.deepEqual(reset.columns, columns.columns);
assert.deepEqual(reset.visibleColumns, columns.visibleColumns);
const narrow = Model.prepare({
  descriptors: input.filter((value) => value.item.contentPack === "V"),
  sources,
});
assert.deepEqual(
  State.normalize(narrow, sourceOnly).filters.sources,
  ["AM"],
  "A legal but temporarily absent pack selection is retained against the full source registry",
);
const memory = new Map();
const access = [];
const io = {
  getItem(key) {
    access.push(["read", key]);
    return memory.get(key) || null;
  },
  setItem(key, value) {
    access.push(["write", key]);
    memory.set(key, value);
  },
};
const store = Storage.create({
  storage: io,
  profile: "vanilla",
  catalogue,
  state: State,
});
assert.deepEqual(store.read(), defaults);
assert(store.write(columns));
assert.deepEqual(store.read(), columns);
assert(access.every(([, key]) => key === "stardew-guide-catalogue-v1:vanilla"));
assert.equal(
  Storage.create({
    storage: io,
    profile: "modded",
    catalogue,
    state: State,
  }).read().filters.search,
  "",
  "Profiles use distinct current keys",
);
let readFail = true;
let writeFail = false;
let stored = null;
const badIO = {
  getItem() {
    if (readFail) {
      throw Error("read denied");
    }
    return stored;
  },
  setItem(key, value) {
    if (writeFail) {
      throw Error("write denied");
    }
    stored = value;
  },
};
const failed = Storage.create({
  storage: badIO,
  profile: "modded",
  catalogue,
  state: State,
});
assert.deepEqual(failed.read(), defaults);
assert(failed.isReadFailed());
assert(failed.write(columns));
assert(
  !failed.isReadFailed(),
  "A successful write clears a prior read warning",
);
writeFail = true;
assert(!failed.write(sourceOnly));
assert(failed.isUnsaved());
assert.deepEqual(
  failed.read(),
  sourceOnly,
  "Failed writes retain current session choices instead of re-reading stale storage",
);
readFail = false;
writeFail = false;
assert(failed.write(reset));
assert(!failed.isUnsaved());
assert(!failed.isReadFailed());
assert.deepEqual(failed.read(), reset);
console.log(
  "PASS catalogue five-column projection, native search/sort/filter, " +
    "state/column isolation, exact current keys, partial content " +
    "selections and failed/read-recovered I/O.",
);
