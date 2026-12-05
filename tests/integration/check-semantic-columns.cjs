"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const W = path.resolve(__dirname, "../..");
const C = require("../../web/pc/ui/semantic-columns.js");
for (const [raw, unit, display] of [
  [1234.6, "g", "1,235"],
  [-1.6, "g/item", "-2"],
  [1.26, "item/batch", "1.3"],
  [2, null, "2"],
  [-0.001, "g", "0"],
]) {
  assert.equal(C.formatNumber(raw, unit), display);
}
assert.equal(C.formatDeviceDays(6000 / 1600), "3.8 天");
assert.equal(C.formatDeviceDays(3000 / 1600), "1.9 天");
assert.equal(C.formatDeviceDays(50 / 1600), "<0.1 天");
const defs = [
  {
    id: "name",
    label: "名称",
    kind: "text",
    unit: null,
    fixed: true,
    defaultOrder: 0,
  },
  {
    id: "value",
    label: "收益",
    kind: "number",
    unit: "g/item",
    defaultOrder: 1,
  },
  {
    id: "time",
    label: "耗时",
    kind: "number",
    unit: "minute",
    defaultOrder: 2,
  },
];
assert.deepEqual(C.normalizeOrder(defs, ["time", "retired", "name"]), [
  "name",
  "time",
  "value",
]);
assert.deepEqual(C.normalizeOrder(defs, ["time", "time"]), [
  "name",
  "value",
  "time",
]);
assert.deepEqual(C.normalizeOrder(defs, null), ["name", "value", "time"]);
assert.deepEqual(
  C.normalizeOrder(
    defs.map((d) => ({ ...d, label: "任意新标题" })),
    ["time", "name", "value"],
  ),
  ["name", "time", "value"],
);
assert.deepEqual(
  C.moveOrder(defs, ["name", "time", "value"], "value", "name"),
  ["name", "value", "time"],
);
assert.deepEqual(
  C.moveOrder(defs, ["name", "time", "value"], "name", "value"),
  ["name", "time", "value"],
);
assert.deepEqual(
  C.projectVisible(defs, ["name", "time", "value"], ["name", "value"]),
  ["name", "value"],
);
assert.throws(
  () => C.normalizeOrder([{ id: "x" }, { id: "x" }], []),
  /Invalid semantic/,
);
// Static native-ID defaults annotate presentation without changing the source
// directory, current legal choices, fixed identity or newly introduced IDs.
const nativeDefs = Object.freeze(
  [
    ...defs,
    {
      id: "native:new",
      label: "新增原生列",
      kind: "number",
      unit: null,
      defaultOrder: 3,
    },
  ].map((definition) => Object.freeze({ ...definition })),
);
const nativeBefore = JSON.stringify(nativeDefs);
const annotated = C.applyDefaults(nativeDefs, {
  order: ["time", "name", "retired", "value"],
  hidden: ["name", "value", "retired"],
});
assert.deepEqual(
  annotated.map((column) => column.id),
  ["name", "value", "time", "native:new"],
  "Physical schema order is unchanged",
);
assert.deepEqual(
  C.normalizeOrder(annotated, null),
  ["name", "time", "value", "native:new"],
  "Captured IDs precede a genuinely new native column",
);
assert.deepEqual(
  C.defaultVisible(annotated),
  ["name", "time", "native:new"],
  "Only explicitly hidden native IDs are hidden; fixed/new remain visible",
);
assert.equal(
  annotated.find((column) => column.id === "name").defaultVisible,
  true,
);
assert.equal(
  annotated.find((column) => column.id === "value").defaultVisible,
  false,
);
assert.equal(
  annotated.find((column) => column.id === "native:new").defaultVisible,
  true,
);
assert.deepEqual(
  C.normalizeOrder(annotated, ["name", "value", "native:new", "time"]),
  ["name", "value", "native:new", "time"],
  "A current legal saved order overrides the default metadata",
);
assert.deepEqual(C.normalizeOrder(C.applyDefaults(nativeDefs), null), [
  "name",
  "value",
  "time",
  "native:new",
]);
assert.deepEqual(C.defaultVisible(C.applyDefaults(nativeDefs)), [
  "name",
  "value",
  "time",
  "native:new",
]);
assert.equal(
  JSON.stringify(nativeDefs),
  nativeBefore,
  "Default metadata never mutates the original definitions",
);
assert(
  annotated.every((column, index) => column !== nativeDefs[index]),
  "The small helper returns distinct annotated records",
);
const { environment } = require("../helpers/dom-environment.cjs");
const script = (relative) =>
  "<script>" + fs.readFileSync(path.join(W, relative), "utf8") + "</script>";
const html =
  '<html><body><main class="app-ready"><div class="scroll">' +
  '<table class="fixed-table"><colgroup><col data-column-id="name">' +
  '<col data-column-id="value"><col data-column-id="time"></colgroup>' +
  "<thead><tr>" +
  defs
    .map(
      (d) =>
        '<th data-column-id="' +
        d.id +
        '" data-sort-kind="' +
        d.kind +
        '"><button class="sort-button">' +
        d.label +
        '<span class="sort-icon"></span></button></th>',
    )
    .join("") +
  "</tr></thead><tbody>" +
  [
    ["a", 1.001, 30],
    ["b", 1.002, 10],
  ]
    .map(
      (values) =>
        "<tr>" +
        defs
          .map(
            (d, i) =>
              '<td data-column-id="' +
              d.id +
              '" data-sort-value="' +
              values[i] +
              '">' +
              (i === 1 ? "1.00" : values[i]) +
              "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div></main>" +
  script("web/pc/ui/semantic-columns.js") +
  script("web/pc/ui/device-picker.js") +
  script("web/pc/ui/presentation.js") +
  script("web/pc/ui/column-order.js") +
  script("web/pc/ui/table-sort.js") +
  "</body></html>";
const {
  doc,
  context: { window: w },
} = environment(html, new Map(), { bubbleClicks: true });
const table = doc.querySelector("table");
Object.getPrototypeOf(doc.createElement("div")).getBoundingClientRect = () => ({
  left: 24,
  right: 120,
  top: 24,
  bottom: 52,
  width: 96,
  height: 28,
});
let order = ["name", "value", "time"];
let changes = 0;
const binding = w.initSemanticTableColumns({
  tables: [table],
  definitions: defs,
  getOrder: () => order,
  onSettings: (change) => {
    assert.deepEqual(Object.keys(change), ["order"]);
    order = change.order;
    changes++;
  },
});
binding.refresh();
assert.equal(
  w.GuideSemanticColumns.bindReorder,
  undefined,
  "The retired drag/Alt binding is absent from the current public API",
);
assert.equal(
  table.querySelector(".column-drag-handle"),
  null,
  "Headers contain only their real sorting controls",
);
const trigger = doc.querySelector(
  '[data-guide-table-settings="' + table.id + '"]',
);
trigger.click();
const picker = trigger.parentElement;
const fixedRow = picker.querySelector('[data-guide-column-id="name"]');
assert(
  fixedRow.querySelector("[data-guide-column-visible]").disabled,
  "Fixed identity columns remain visible",
);
assert(fixedRow.querySelector('[data-guide-column-move="up"]').disabled);
assert(fixedRow.querySelector('[data-guide-column-move="down"]').disabled);
const moveControl = picker.querySelector(
  '[data-guide-column-move="up"][data-guide-column-id="time"]',
);
moveControl.click();
assert.deepEqual(
  [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId),
  ["name", "time", "value"],
);
const header = table.querySelector('th[data-column-id="value"]');
header.querySelector(".sort-button").innerHTML =
  '标题改变<span class="sort-icon"></span>';
w.sortReportTable(table, header, "descending");
assert.equal(
  table.tBodies[0].rows[0].querySelector('[data-column-id="name"]').textContent,
  "b",
  "semantic sorting uses unrounded numeric field after moving columns",
);
const currentOrder = [...order];
for (const head of table.tHead.rows[0].cells) {
  for (const type of ["dragstart", "dragover", "drop", "dragend"]) {
    assert.equal(
      (head._events?.[type] || []).length,
      0,
      "No header drag listeners are registered",
    );
    head.dispatchEvent({
      type,
      dataTransfer: {
        setData() {
          throw new Error("Retired drag path ran");
        },
      },
      preventDefault() {},
    });
  }
}
header.querySelector(".sort-button").dispatchEvent({
  type: "keydown",
  altKey: true,
  key: "ArrowLeft",
  preventDefault() {},
});
assert.deepEqual(
  Array.from(order),
  currentOrder,
  "Header drag and Alt actions do not change column order",
);
binding.dispose();
moveControl.click();
assert.equal(changes, 1, "disposed column bindings cannot write preferences");
const broken = table.tBodies[0].rows[0];
broken.cells[0].removeAttribute("data-column-id");
assert.throws(() => w.GuideSemanticColumns.cellMap(broken), /semantic cell ID/);

function sortable(values) {
  const headings = defs
    .map(
      (d) =>
        '<th data-column-id="' +
        d.id +
        '" data-sort-kind="' +
        d.kind +
        '"><button class="sort-button">' +
        d.label +
        '<span class="sort-icon"></span></button></th>',
    )
    .join("");
  const rows = values
    .map(
      ([name, value]) =>
        '<tr><td data-column-id="name" data-sort-value="' +
        name +
        '">' +
        name +
        '</td><td data-column-id="value" data-sort-value="' +
        value +
        '">同一格式化显示</td><td data-column-id="time" data-sort-value="0">0</td></tr>',
    )
    .join("");
  const app = environment(
    '<html><body><table class="fixed-table"><thead><tr>' +
      headings +
      "</tr></thead><tbody>" +
      rows +
      "</tbody></table>" +
      script("web/pc/ui/table-sort.js") +
      "</body></html>",
  );
  const table = app.doc.querySelector("table");
  const body = table.tBodies[0];
  const originalRows = [...body.rows];
  const reads = new Map();
  for (const row of originalRows) {
    const cells = [...row.cells];
    Object.defineProperty(row, "cells", {
      configurable: true,
      get() {
        reads.set(row, (reads.get(row) || 0) + 1);
        return cells;
      },
    });
  }
  return {
    ...app,
    table,
    body,
    originalRows,
    reads,
    header: (id) => table.querySelector('th[data-column-id="' + id + '"]'),
    names: () =>
      [...body.rows].map(
        (row) => row.querySelector('[data-column-id="name"]').textContent,
      ),
  };
}
function directSort(fixture, id, direction, expected) {
  fixture.reads.clear();
  assert(
    fixture.context.sortReportTable(
      fixture.table,
      fixture.header(id),
      direction,
    ),
  );
  assert.deepEqual(fixture.names(), expected);
  for (const row of fixture.originalRows) {
    assert.equal(
      fixture.reads.get(row),
      1,
      "Each current semantic row value is extracted once per sort",
    );
  }
}
const numeric = sortable([
  ["blank-first", ""],
  ["tie-first", "2"],
  ["negative", "-1"],
  ["tie-second", "2"],
  ["blank-second", ""],
  ["zero", "0"],
]);
directSort(numeric, "value", "descending", [
  "tie-first",
  "tie-second",
  "zero",
  "negative",
  "blank-first",
  "blank-second",
]);
directSort(numeric, "value", "ascending", [
  "negative",
  "zero",
  "tie-first",
  "tie-second",
  "blank-first",
  "blank-second",
]);
numeric.originalRows[1].querySelector(
  '[data-column-id="value"]',
).dataset.sortValue = "-2";
numeric.originalRows[2].querySelector(
  '[data-column-id="value"]',
).dataset.sortValue = "3";
directSort(numeric, "value", "descending", [
  "negative",
  "tie-second",
  "zero",
  "tie-first",
  "blank-first",
  "blank-second",
]);
const text = sortable([
  ["物品10", "0"],
  ["物品2", "0"],
  ["阿", "0"],
  ["张", "0"],
]);
directSort(text, "name", "ascending", ["阿", "物品2", "物品10", "张"]);

const sorter = numeric.context;
const sortHeader = numeric.header("value");
const requests = [];
const owned = [];
let appends = 0;
const append = numeric.body.append.bind(numeric.body);
numeric.body.append = (...rows) => {
  appends++;
  append(...rows);
};
sorter.initReportTableSort(numeric.table, {
  onSort: (header, direction) => requests.push({ header, direction }),
});
sorter.initReportTableSort(numeric.table);
const initialOrder = numeric.names();
sortHeader.querySelector(".sort-button").click();
assert.equal(requests.length, 1);
assert.equal(requests[0].header, sortHeader);
assert.equal(requests[0].direction, "ascending");
assert.equal(
  appends,
  0,
  "An owned user request does not sort before its preference owner",
);
assert.deepEqual(numeric.names(), initialOrder);
const owner = (header, direction) => {
  owned.push({ header, direction });
  sorter.sortReportTable(numeric.table, header, direction);
};
sorter.initReportTableSort(numeric.table, { onSort: owner });
sorter.initReportTableSort(numeric.table, { onSort: owner });
sorter.sortReportTable(numeric.table, sortHeader, "descending");
appends = 0;
numeric.reads.clear();
sortHeader.querySelector(".sort-button").click();
assert.equal(
  owned.length,
  1,
  "Updating an initialized handler does not duplicate listeners",
);
assert.equal(
  requests.length,
  1,
  "The latest owner replaces the prior callback",
);
assert.equal(appends, 1, "A user request has one owner-driven physical sort");
assert.equal(sortHeader.getAttribute("aria-sort"), "ascending");
for (const row of numeric.originalRows) {
  assert.equal(
    numeric.reads.get(row),
    1,
    "Programmatic rendering keeps the owner and reads current values only once",
  );
}
sorter.GuidePage = { isActive: () => false };
sortHeader.querySelector(".sort-button").click();
assert.equal(owned.length, 1, "Inactive user actions do not reach the owner");
sorter.GuidePage = { isActive: () => true };
sorter.ReportTableSort.dispose(numeric.table);
appends = 0;
sortHeader.querySelector(".sort-button").click();
assert.equal(owned.length, 1);
assert.equal(appends, 0, "Disposed buttons cannot request or apply sorting");
sorter.initReportTableSort(numeric.table);
sortHeader.querySelector(".sort-button").click();
assert.equal(
  owned.length,
  1,
  "Disposal clears the handler before generic reinitialization",
);
assert.equal(appends, 1, "An unowned reinitialized table sorts directly");
assert.throws(
  () => sorter.initReportTableSort(numeric.table, { onSort: false }),
  /Table onSort must be a function/,
);
sorter.ReportTableSort.disposeAll();
text.context.ReportTableSort.disposeAll();
const observerSetup = `<script>
    window.fixtureObservers = [];
    window.MutationObserver = class {
      constructor(callback) {
        this.callback = callback;
        this.records = [];
        this.disconnected = false;
        window.fixtureObservers.push(this);
      }
      observe() {}
      takeRecords() {
        return this.records.splice(0);
      }
      disconnect() {
        this.disconnected = true;
      }
    };
  </script>`;
const cached = environment(html.replace("<body>", "<body>" + observerSetup));
const cw = cached.context;
const ct = cached.doc.querySelector("table");
const cb = ct.tBodies[0];
let cachedOrder = ["name", "time", "value"];
let cellReads = 0;
for (const row of ct.rows) {
  Object.defineProperty(row, "cells", {
    configurable: true,
    get() {
      cellReads++;
      return [...row.children].filter((cell) =>
        ["TD", "TH"].includes(cell.tagName),
      );
    },
  });
}
const cacheBinding = cw.initSemanticTableColumns({
  tables: [ct],
  definitions: defs,
  getOrder: () => cachedOrder,
  onSettings: (change) => {
    assert.deepEqual(Object.keys(change), ["order"]);
    cachedOrder = change.order;
  },
});
const observer = cw.fixtureObservers[0];
cacheBinding.refresh();
assert(cellReads > 0);
cellReads = 0;
cacheBinding.refresh();
assert.equal(
  cellReads,
  0,
  "An unchanged observed table does not rescan physical cells",
);
const changedRow = cb.rows[0];
changedRow.cells[1].textContent = "A new formatted value";
cellReads = 0;
observer.records.push({
  type: "childList",
  target: changedRow.children[1],
  addedNodes: [],
  removedNodes: [],
});
cacheBinding.refresh();
assert.equal(
  cellReads,
  0,
  "Text inside a cell does not invalidate physical column structure",
);
const added = cached.doc.createElement("tr");
for (const id of ["value", "name", "time"]) {
  const cell = cached.doc.createElement("td");
  cell.dataset.columnId = id;
  added.append(cell);
}
cb.append(added);
observer.records.push({
  type: "childList",
  target: cb,
  addedNodes: [added],
  removedNodes: [],
});
cacheBinding.refresh();
assert.deepEqual(
  [...added.cells].map((cell) => cell.dataset.columnId),
  cachedOrder,
  "A new row is validated and ordered even without a preference change",
);
const replaced = added.children[1];
const replacement = cached.doc.createElement("td");
replacement.dataset.columnId = "name";
added.insertBefore(replacement, replaced);
replaced.remove();
observer.records.push({
  type: "childList",
  target: added,
  addedNodes: [replacement],
  removedNodes: [replaced],
});
assert.throws(
  () => cacheBinding.refresh(),
  /semantic cell ID/,
  "Same-count cell replacement cannot reuse the old structure cache",
);
replacement.dataset.columnId = "time";
observer.records.push({
  type: "attributes",
  target: replacement,
  attributeName: "data-column-id",
});
cacheBinding.refresh();
const departed = cb.rows[0];
departed.remove();
observer.callback([
  { type: "childList", target: cb, addedNodes: [], removedNodes: [departed] },
]);
departed.children[0].dataset.columnId = "invalid";
cb.append(departed);
observer.records.push({
  type: "childList",
  target: cb,
  addedNodes: [departed],
  removedNodes: [],
});
assert.throws(
  () => cacheBinding.refresh(),
  /column mismatch/,
  "A detached changed row is revalidated on return",
);
departed.children[0].dataset.columnId = "name";
observer.records.push({
  type: "attributes",
  target: departed.children[0],
  attributeName: "data-column-id",
});
cacheBinding.refresh();
cacheBinding.dispose();
assert(observer.disconnected, "Disposal releases the structure observer");
console.log(
  "PASS semantic columns: exact current-value extraction, " +
    "empty-last/stable numeric and Chinese sorting, one explicit owner, " +
    "handler updates/release, settings-only semantic movement, retired " +
    "drag API/listeners, and disposal",
);
