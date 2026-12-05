// Complete cooking/semantic presentation sources in an offline DOM. These are
// event, identity, batching and lifecycle contracts, not native layout claims.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const WORK = path.resolve(__dirname, "../..");
const source = (name) =>
  "<script>" +
  fs.readFileSync(path.join(WORK, "web/pc", name), "utf8") +
  "</script>";
const app = environment(
  '<html><body><main class="app-ready"><section id="current">' +
    '<div class="scroll"><table id="pair-table"></table></div>' +
    '<output id="pair-empty"></output></section>' +
    '<section id="hidden" hidden><div class="scroll">' +
    '<table id="hidden-table"></table></div><output id="hidden-empty">' +
    "</output></section></main>" +
    [
      "ui/search-text.js",
      "platform/report-visibility.js",
      "ui/semantic-columns.js",
      "ui/device-picker.js",
      "ui/dialog-chrome.js",
      "ui/presentation.js",
      "ui/column-order.js",
      "ui/table-toolbar.js",
      "ui/table-pagination.js",
      "features/cooking/columns.js",
    ]
      .map(source)
      .join("") +
    "</body></html>",
  new Map(),
  { bubbleClicks: true },
);
const { doc, context: w } = app;
Object.getPrototypeOf(doc.createElement("div")).getBoundingClientRect = () => ({
  left: 24,
  right: 120,
  top: 24,
  bottom: 52,
  width: 96,
  height: 28,
});
let active = true;
let fullFits = 0;
let widthChecks = 0;
let commits = 0;
let memberScans = 0;
let opened = [];
w.GuidePage = { isActive: () => active };
w.fitReportTable = () => fullFits++;
w.checkReportTable = () => widthChecks++;
const definitions = [
  {
    id: "name",
    label: "名称",
    kind: "text",
    fixed: true,
    width: 120,
    defaultOrder: 0,
    getValue: (r) => r.name,
  },
  {
    id: "weightedScore",
    label: "加权得分",
    kind: "number",
    width: 80,
    defaultOrder: 1,
    getValue: (r) => r.weightedScore,
  },
  {
    id: "notes",
    label: "备注",
    kind: "text",
    width: 120,
    defaultOrder: 2,
    getValue: (r) => r.notes,
  },
];
const preferences = {
  sort: ["weightedScore", -1],
  order: definitions.map((c) => c.id),
  visible: definitions.map((c) => c.id),
};
const settings = [];
const records = Array.from({ length: 145 }, (_, index) => ({
  id: "native:" + index,
  name: "料理" + index,
  weightedScore: 145 - index,
  notes: "真实说明" + index,
}));
Object.defineProperty(records, "map", {
  value: function (...args) {
    memberScans++;
    return Array.prototype.map.apply(this, args);
  },
});
const table = doc.getElementById("pair-table");
const hiddenTable = doc.getElementById("hidden-table");
const ids = () => [...table.tBodies[0].rows].map((row) => row.dataset.recordId);
const page = () =>
  doc.querySelector("[data-guide-table-pagination=pair-table] input").value;
let controller;
controller = w.GuideCookingColumns.create({
  table,
  definitions,
  getPreferences: () => preferences,
  getQueryKey: () => "cooking-query",
  onSort: (sort) => {
    preferences.sort = sort;
    controller.render([...records].reverse());
  },
  onSettings: (change) => {
    commits++;
    settings.push(change);
    if (Object.hasOwn(change, "order")) {
      preferences.order = change.order;
    }
    if (Object.hasOwn(change, "visible")) {
      preferences.visible = change.visible;
    }
    controller.render(records);
  },
  onOpen: (record) => opened.push(record.id),
  isActive: () => active,
  empty: doc.getElementById("pair-empty"),
});
controller.render(records);
assert.equal(page(), "1");
assert.deepEqual(
  ids(),
  records.slice(0, 40).map((record) => record.id),
);
assert.equal(memberScans, 0);
const initialFits = fullFits;
controller.render(records);
assert.equal(
  fullFits,
  initialFits,
  "Repeating an unchanged render avoids a second content-fit request",
);
assert.equal(widthChecks, 1);
assert.equal(memberScans, 0);
const firstRows = [...table.tBodies[0].rows];
const pager = table.closest(".scroll").nextElementSibling;
const next = pager.querySelectorAll("button")[1];
next.click();
assert.equal(page(), "2");
assert.deepEqual(
  ids(),
  records.slice(40, 80).map((record) => record.id),
);
assert.equal(
  memberScans,
  0,
  "Pagination only owns current-page IDs and never scans the complete result",
);
const secondRows = [...table.tBodies[0].rows];
const summary = doc.querySelector('[data-guide-table-settings="pair-table"]');
summary.click();
let picker = summary.parentElement;
const note = picker.querySelector('[data-guide-column-visible="notes"]');
note.checked = false;
note.dispatchEvent({ type: "change" });
assert.equal(commits, 1);
assert.equal(page(), "2");
assert.deepEqual(
  ids(),
  records.slice(40, 80).map((record) => record.id),
);
assert.equal(
  table.tBodies[0].rows[0],
  secondRows[0],
  "A visibility operation keeps the actual current-page row",
);
assert.equal(memberScans, 0);
picker
  .querySelector(
    '[data-guide-column-move="down"][data-guide-column-id="weightedScore"]',
  )
  .click();
assert.equal(commits, 2);
assert.equal(page(), "2");
assert.deepEqual(
  [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId),
  ["name", "notes", "weightedScore"],
);
assert.equal(memberScans, 0);
const beforeReset = commits;
picker.querySelector("[data-guide-columns-reset]").click();
assert.equal(
  commits,
  beforeReset + 1,
  "Restore-defaults submits one atomic operation",
);
assert.deepEqual(Object.keys(settings.at(-1)).sort(), ["order", "visible"]);
assert.equal(page(), "2");
assert.deepEqual(Array.from(preferences.order), [
  "name",
  "weightedScore",
  "notes",
]);
assert.deepEqual(Array.from(preferences.visible), [
  "name",
  "weightedScore",
  "notes",
]);
assert.equal(memberScans, 0);
controller.close();
doc.getElementById("current").hidden = true;
const beforeHidden = fullFits;
const hiddenBody = table.tBodies[0].innerHTML;
controller.refresh();
controller.render(records);
assert.equal(
  fullFits,
  beforeHidden,
  "A hidden table does not render or request sizing",
);
assert.equal(table.tBodies[0].innerHTML, hiddenBody);
active = false;
controller.refresh();
assert.equal(fullFits, beforeHidden);
active = true;
doc.getElementById("current").hidden = false;
controller.render(records);
assert.equal(
  page(),
  "2",
  "Leaving and returning the same result retains its presentation page",
);
assert.equal(table.tBodies[0].rows[0], secondRows[0]);
assert.equal(memberScans, 0);
// Visit remote and previous pages without retaining their row DOM. The full
// ordered result, raw values, detail dispatch and current-page reuse survive.
const pageInput = doc.querySelector(
  "[data-guide-table-pagination=pair-table] input",
);
const savedRecords = JSON.stringify(records);
for (const target of [3, 4, 1, 2]) {
  pageInput.value = String(target);
  pager.querySelectorAll("button")[2].click();
  assert.equal(page(), String(target));
  const selected = records.slice((target - 1) * 40, target * 40);
  assert.deepEqual(
    ids(),
    selected.map((record) => record.id),
  );
  assert(table.tBodies[0].rows.length <= 40);
  for (const row of table.tBodies[0].rows) {
    const record = selected.find(
      (record) => record.id === row.dataset.recordId,
    );
    assert.equal(
      Number(
        row.querySelector("[data-column-id=weightedScore]").dataset.sortValue,
      ),
      record.weightedScore,
    );
  }
  if (target === 1) {
    assert.notEqual(
      table.tBodies[0].rows[0],
      firstRows[0],
      "Returning to a historical page rebuilds its released DOM",
    );
  }
}
assert.notEqual(
  table.tBodies[0].rows[0],
  secondRows[0],
  "Historical second-page nodes are released too",
);
const currentRows = [...table.tBodies[0].rows];
controller.render(records);
assert.equal(
  table.tBodies[0].rows[0],
  currentRows[0],
  "An unchanged current page still reuses its own nodes",
);
currentRows[0].querySelector(".cooking-item-button").click();
assert.deepEqual(
  opened,
  ["native:40"],
  "Recreated page dispatches details for the actual current record",
);
assert.equal(
  JSON.stringify(records),
  savedRecords,
  "DOM ownership does not edit or truncate complete results",
);
assert.equal(
  memberScans,
  0,
  "No full-result member scan is needed for any visited page",
);
const hidden = w.GuideCookingColumns.create({
  table: hiddenTable,
  definitions,
  getPreferences: () => preferences,
  getQueryKey: () => "cooking-query",
  onSort() {},
  onSettings() {},
  onOpen() {},
  isActive: () => active,
  empty: doc.getElementById("hidden-empty"),
});
const fitsBeforeHidden = fullFits;
hidden.render(records);
hidden.refresh();
assert.equal(
  hiddenTable.tBodies[0].rows.length,
  0,
  "An already created inactive view never draws data rows",
);
assert.equal(fullFits, fitsBeforeHidden);
assert.equal(memberScans, 0);
preferences.sort = ["weightedScore", 1];
controller.render([...records].reverse());
assert.equal(
  page(),
  "1",
  "A changed result/sort version starts from its first page",
);
assert.deepEqual(
  ids(),
  [...records]
    .reverse()
    .slice(0, 40)
    .map((record) => record.id),
);
controller.render([records[1]]);
assert.equal(page(), "1");
assert.deepEqual(ids(), ["native:1"]);
assert(
  !table.contains(secondRows[0]),
  "Removed records are absent after a new membership result",
);
const invalidatedRow = table.tBodies[0].rows[0];
const clearFits = fullFits;
const clearWidths = widthChecks;
doc.getElementById("current").hidden = true;
controller.render([]);
assert.equal(
  table.tBodies[0].rows.length,
  0,
  "An explicit empty result releases old hidden DOM members immediately",
);
assert.equal(invalidatedRow.isConnected, false);
assert(pager.hidden);
assert.equal(page(), "1");
assert.equal(
  doc.querySelector("[data-guide-table-pagination=pair-table] input").max,
  "1",
);
assert(next.disabled);
assert.equal(
  fullFits,
  clearFits,
  "Hidden empty invalidation never requests fitting",
);
assert.equal(
  widthChecks,
  clearWidths,
  "Hidden empty invalidation never refreshes semantic measurement",
);
controller.render([records[1]]);
assert.equal(
  table.tBodies[0].rows.length,
  0,
  "A subsequent nonempty hidden result remains pending",
);
doc.getElementById("current").hidden = false;
controller.render([records[1]]);
assert.deepEqual(ids(), ["native:1"]);
assert.notEqual(
  table.tBodies[0].rows[0],
  invalidatedRow,
  "An invalidated cached member is rebuilt rather than reviving its old record node",
);
assert.equal(page(), "1");
const saved = JSON.stringify(preferences);
const retainedSort = table.querySelector(
  'th[data-column-id="weightedScore"] button.sort-button',
);
controller.dispose();
hidden.dispose();
retainedSort.click();
assert.equal(JSON.stringify(preferences), saved);
assert.equal(table.tBodies[0].rows.length, 0);
assert.equal(
  doc.querySelector('[data-guide-table-settings="pair-table"]'),
  null,
);
assert.equal(
  (doc._events.click || []).length,
  0,
  "The final shared picker listener is released",
);
console.log(
  "PASS cooking table: stable later-page columns/defaults/cache return, " +
    "one atomic settings operation, visible-only/idempotent rendering, " +
    "current-page-only row DOM without full-result member scans, " +
    "historical-page recreation, hidden empty-result release without " +
    "fitting, actual row reuse and disposal (no layout claims).",
);
