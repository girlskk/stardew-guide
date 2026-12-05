"use strict";
// Real runtime construction precedes lifecycle.init and parser table attachment.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { environment } = require("../helpers/dom-environment.cjs");
const State = require("../../web/pc/features/fish/state.js");
const Storage = require("../../web/pc/features/fish/storage.js");
const Lifecycle = require("../../web/pc/platform/page-lifecycle.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const Input = require("../../web/pc/contracts/effective-input.js");
const Content = require("../../web/pc/features/fish/content-model.js");
const Application = require("../../web/pc/features/fish/application.js");
const script = fs.readFileSync(
  path.resolve(__dirname, "../../web/pc/features/fish/runtime.js"),
  "utf8",
);
const plain = (value) => JSON.parse(JSON.stringify(value));
for (const profile of ["vanilla", "modded"]) {
  const input = Content.resolve(
    {
      processing: {
        profile,
        priceEvents: {},
        inputs: [],
        devices: [],
        objects: {},
        equipmentIds: [],
        machines: {},
        scope: "Explicit empty fish processing fixture",
      },
      fish: [],
      ponds: { snapshot: { profile }, fish: [] },
      sites: { profile, sites: [] },
      sources: [{ id: "V", label: "原版" }],
    },
    Input.create({ environment: profile, contentPacks: null }),
  );
  const app = Application.create({ input });
  const catalogue = app.catalogue();
  app.dispose();
  const defaults = State.defaults(catalogue);
  const saved = State.setColumns(
    catalogue,
    State.setVisibleColumns(catalogue, defaults, "raw-fish-table", [
      "price-gold",
    ]),
    "raw-fish-table",
    ["name", "price-gold"],
  );
  const disk = new Map([
    ["stardew-guide-fish-v9:" + profile, JSON.stringify(saved)],
  ]);
  const { context: w } = environment(
    "<html><body><main></main></body></html>",
    disk,
  );
  let reads = 0;
  let subscriptions = 0;
  let releases = 0;
  const get = w.localStorage.getItem.bind(w.localStorage);
  w.localStorage.getItem = (key) => {
    reads++;
    return get(key);
  };
  Object.assign(w, {
    FishState: State,
    FishStorage: Storage,
    GuidePageLifecycle: Lifecycle,
    GuideConditions: Conditions,
    GuideFishApplication: Application,
    GuideConditionRuntime: {
      current: Conditions.defaults,
      onChange() {
        subscriptions++;
        return () => {
          releases++;
        };
      },
    },
  });
  vm.runInContext(script, w, { filename: "fish/runtime.js" });
  const page = w.GuideFishPage;
  page.configureApplication({ input });
  assert.equal(
    reads,
    0,
    "Binding explicit facts does not read saved preferences",
  );
  assert.equal(
    subscriptions,
    0,
    "Binding does not subscribe or activate the page",
  );
  assert.equal(page.isActive(), false);
  for (const tableId of Object.keys(State.columnKeys)) {
    assert.deepEqual(
      plain(page.columns(tableId)),
      defaults.columns[tableId],
      "Every parser-installed semantic table can attach before init",
    );
    assert.deepEqual(
      plain(page.visibleColumns(tableId)),
      defaults.visibleColumns[tableId],
    );
  }
  const { sort, direction } = page.preferences().groups.raw;
  assert.deepEqual([sort, direction], ["price-normal", -1]);
  assert.equal(page.pondSeason(), "all");
  assert.deepEqual(page.preferences(), defaults);
  assert.equal(page.init(), true);
  assert.equal(page.init(), true);
  assert.equal(reads, 1);
  assert.equal(subscriptions, 1);
  assert.equal(page.isActive(), false);
  assert.deepEqual(
    plain(page.columns("raw-fish-table")),
    saved.columns["raw-fish-table"],
    "Current saved column order is restored before first activation",
  );
  assert.deepEqual(plain(page.visibleColumns("raw-fish-table")), [
    "name",
    "price-gold",
  ]);
  assert.throws(
    () => page.configureApplication({ input }),
    /already configured/,
  );
  page.dispose();
  page.dispose();
  assert.equal(releases, 1);
  assert.equal(page.isDisposed(), true);
}
console.log(
  "PASS fish explicit input runtime: both environments bind complete " +
    "catalogue defaults before parser table attachment, restore saved " +
    "settings at init, subscribe once, remain inactive and release once",
);
