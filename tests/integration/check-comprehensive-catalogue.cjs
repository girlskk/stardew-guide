// Real current catalogue model/state/view and shared controllers; no geometry claim.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { environment } = require("../helpers/dom-environment.cjs");
const { descriptions, sources } = require("../helpers/catalogue-fixtures.cjs");
const work = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(work, "web/pc", file), "utf8");

const plain = (value) => JSON.parse(JSON.stringify(value));
const scripts = [
  "ui/dialog-chrome.js",
  "ui/table-toolbar.js",
  "ui/table-pagination.js",
  "ui/table-sort.js",
  "ui/search-text.js",
  "ui/semantic-columns.js",
  "ui/device-picker.js",
  "ui/presentation.js",
  "ui/column-order.js",
  "features/items/model.js",
  "features/items/descriptor.js",
  "features/catalogue/model.js",
  "features/catalogue/state.js",
  "features/catalogue/storage.js",
  "features/catalogue/view.js",
  "features/catalogue/runtime.js",
];
(async () => {
  {
    const e = environment(
      '<html><body><main id="catalogue"></main>' +
        scripts.map((file) => "<script>" + read(file) + "</script>").join("") +
        "</body></html>",
      new Map(),
      { bubbleClicks: true },
    );
    const w = e.context;
    const d = e.doc;
    w.__descriptions = descriptions();
    w.__sources = sources;
    vm.runInContext(
      `
        const catalogue = GuideCatalogueModel.prepare({
          descriptors: __descriptions,
          sources: __sources,
        });
        let preferences = GuideCatalogueState.defaults(catalogue);
        let revision = 0;
        let contextKey = "native-profile";
        let active = true;
        let opened = [];
        const page = { isActive: () => active };
        const snapshot = () => ({
          catalogue,
          preferences,
          revision,
          contextKey,
        });
        const commit = (change) => {
          preferences = GuideCatalogueState.patch(
            catalogue,
            preferences,
            change,
          );
          revision++;
          return true;
        };
        const view = GuideCatalogueView.create({
          host: document.getElementById("catalogue"),
          page,
          getSnapshot: snapshot,
          commit,
          onOpen: (reference, options) =>
            opened.push({ reference, trigger: options.trigger }),
        });
        view.refresh();
      `,
      w,
    );
    const table = d.getElementById("catalogue-table");
    const body = table.tBodies[0];
    const rows = () => [...body.rows];
    const keys = () => rows().map((row) => row.dataset.catalogueRow);
    const expected = () =>
      plain(
        vm.runInContext(
          "GuideCatalogueModel.query(catalogue,preferences).map(row=>row.key)",
          w,
        ),
      );
    const pager = d.querySelector(
      '[data-guide-table-pagination="catalogue-table"]',
    );
    const search = d.getElementById("catalogue-search");
    assert.equal(rows().length, 40);
    assert.deepEqual(keys(), expected().slice(0, 40));
    assert.deepEqual(
      [...rows()[0].cells].map((cell) => cell.dataset.columnId),
      ["name", "type", "source", "acquisition", "brief"],
    );
    assert.equal(d.querySelectorAll("table").length, 1);
    pager.querySelectorAll("button")[1].click();
    assert.deepEqual(keys(), expected().slice(40, 80));
    const trigger = rows()[0].querySelector("[data-catalogue-open]");
    trigger.focus();
    trigger.click();
    assert.equal(vm.runInContext("opened.length", w), 1);
    assert.strictEqual(vm.runInContext("opened[0].trigger", w), trigger);
    assert.deepEqual(
      plain(vm.runInContext("opened[0].reference", w)),
      JSON.parse(trigger.dataset.catalogueDetailReference),
    );
    vm.runInContext("view.refresh()", w);
    assert.strictEqual(
      rows()[0].querySelector("[data-catalogue-open]"),
      trigger,
      "Unchanged refresh retains the exact current row trigger and page",
    );
    search.value = "独立简介84";
    search.dispatchEvent({ type: "input" });
    assert.equal(rows().length, 1);
    assert.equal(rows()[0].dataset.catalogueNativeId, "(O)native-84");
    assert(
      d.querySelector("mark"),
      "The same search text is highlighted in an actual result",
    );
    search.value = "完全不存在";
    search.dispatchEvent({ type: "input" });
    assert.equal(rows().length, 0);
    assert(!d.querySelector(".catalogue-empty").hidden);
    search.value = "";
    search.dispatchEvent({ type: "input" });
    assert.deepEqual(keys(), expected().slice(0, 40));
    const header = table.querySelector('th[data-column-id="source"] button');
    header.click();
    assert.equal(vm.runInContext("preferences.sort.key", w), "source");
    assert.deepEqual(keys(), expected().slice(0, 40));

    vm.runInContext("active=false;view.deactivate()", w);
    const old = vm.runInContext("JSON.stringify(preferences)", w);
    search.value = "释放前不能提交";
    search.dispatchEvent({ type: "input" });
    assert.equal(vm.runInContext("JSON.stringify(preferences)", w), old);
    vm.runInContext("view.dispose()", w);
    assert.equal(d.getElementById("catalogue").children.length, 0);
    assert.equal(
      d.querySelector('[data-guide-table-pagination="catalogue-table"]'),
      null,
    );
    trigger.click();
    assert.equal(
      vm.runInContext("opened.length", w),
      1,
      "Detached stale controls cannot open another entity",
    );
    // The actual runtime rejects stale loads and recovers without replaying old data.
    const host = d.getElementById("catalogue");
    const pending = [];
    let current = true;
    let profile = "vanilla";
    let key = "v";
    const packedRows = w.GuideCatalogueModel.pack(
      w.GuideCatalogueModel.prepare({ descriptors: descriptions(), sources }),
    );
    const backing = new Map();
    const runtime = w.GuideCatalogueRuntime.create({
      host,
      load: () =>
        new Promise((resolve, reject) => pending.push({ resolve, reject })),
      profile: () => profile,
      contextKey: () => key,
      sources: () => sources,
      isCurrent: () => current,
      onOpen() {},
      storage: {
        getItem: (name) => backing.get(name) || null,
        setItem: (name, value) => backing.set(name, value),
      },
    });
    let first = runtime.activate();
    assert.equal(pending.length, 1);
    runtime.deactivate();
    pending.shift().resolve({ packedRows });
    assert.equal(await first, false);
    assert.equal(
      runtime.current(),
      null,
      "A cancelled load never creates a hidden view",
    );
    first = runtime.activate();
    pending.shift().reject(Error("controlled directory failure"));
    assert.equal(await first, false);
    assert(d.getElementById("catalogue-load-retry"));
    first = runtime.activate();
    pending.shift().resolve({ packedRows });
    assert.equal(await first, true);
    assert.equal(runtime.current().catalogue.rows.length, 85);
    assert.equal(d.querySelectorAll("#catalogue-table").length, 1);
    runtime.deactivate();
    profile = "modded";
    key = "m";
    first = runtime.activate();
    pending.shift().resolve({ descriptors: descriptions(4) });
    assert.equal(await first, true);
    assert.equal(runtime.current().catalogue.rows.length, 4);
    runtime.dispose();
    assert.equal(host.children.length, 0);
    assert.equal(await runtime.activate(), false);
  }
  console.log(
    "PASS actual catalogue DOM PC, complete five-column " +
      "pagination/search/sort, native detail triggers, " +
      "inactive/disposed actions and cancellable/error-recovered runtime.",
  );
})().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
