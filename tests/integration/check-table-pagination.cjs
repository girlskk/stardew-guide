"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Pagination = require("../../web/pc/ui/table-pagination.js");
const { environment } = require("../helpers/dom-environment.cjs");
const records = Array.from({ length: 103 }, (_, index) => ({
  id: "native:" + index,
  value: 103 - index,
}));
const pager = Pagination.create();
assert.equal(
  pager.update({ records, queryKey: "query:all", sort: ["value", -1] }).rows
    .length,
  40,
);
assert.equal(pager.select(3).rows[0].id, "native:80");
assert.equal(
  pager.update({
    records: records.map((row) => ({ ...row })),
    queryKey: "query:all",
    sort: ["value", -1],
  }).page,
  3,
  "Display projections keep their page when their complete record array changes",
);
assert.equal(
  pager.update({
    records: records.slice(0, 45),
    queryKey: "query:all",
    sort: ["value", -1],
  }).page,
  2,
  "A shrinking collection clamps the current page",
);
assert.equal(
  pager.update({ records, queryKey: "query:filtered", sort: ["value", -1] })
    .page,
  1,
);
pager.select(2);
assert.equal(
  pager.update({
    records: [...records].reverse(),
    queryKey: "query:filtered",
    sort: ["value", 1],
  }).rows[0].id,
  "native:102",
  "The complete collection is sorted by its owner before pagination",
);
assert.throws(() => pager.update({ records, sort: null }), /opaque query key/);
assert.deepEqual(pager.update({ records: [], queryKey: "empty", sort: null }), {
  rows: [],
  total: 0,
  page: 1,
  pages: 1,
  start: 0,
  end: 0,
  pageSize: 40,
});
pager.dispose();
assert.throws(() => pager.select(1), /disposed/);
const source = (name) =>
  "<script>" +
  fs.readFileSync(path.resolve(__dirname, "../../web/pc/ui", name), "utf8") +
  "</script>";
const app = environment(
  '<html><body><div class="scroll"><table id="native-table"></table>' +
    '</div><output id="empty"></output><details id="actual-settings">' +
    "</details>" +
    ["table-toolbar.js", "table-pagination.js"].map(source).join("") +
    "</body></html>",
);
const w = app.context;
const doc = app.doc;
vm.runInContext(
  `
    let active = true;
    let moves = 0;
    const table = document.getElementById("native-table");
    const settings = document.getElementById("actual-settings");
    mountTableToolbar(table, document.getElementById("empty"));
    mountTablePresentationTools(table, settings);
    const controller = GuideTablePagination.mount({
      table,
      isActive: () => active,
      onPage() {
        moves++;
      },
    });
    const rows = Array.from({ length: 81 }, (_, id) => ({ id }));
    controller.update({ records: rows, queryKey: "same", sort: null });
  `,
  w,
);
const toolbar = doc.querySelector(".table-toolbar");
const settings = doc.getElementById("actual-settings");
const pagination = doc.querySelector(".guide-table-pagination");
const buttons = () => pagination.querySelectorAll("button");
assert.equal(toolbar.children.length, 2);
assert.equal(
  settings.parentElement,
  toolbar.querySelector(".table-toolbar-right"),
);
assert.equal(
  doc.getElementById("empty").parentElement,
  toolbar.querySelector(".table-toolbar-left"),
);
assert.equal(pagination.previousSibling.className, "scroll guide-table-scroll");
buttons()[1].click();
assert.equal(vm.runInContext("controller.current().page", w), 2);
assert.equal(vm.runInContext("moves", w), 1);
vm.runInContext(
  'controller.update({records:[...rows],queryKey:"same",sort:null})',
  w,
);
assert.equal(vm.runInContext("controller.current().page", w), 2);
assert.equal(doc.getElementById("actual-settings"), settings);
const input = pagination.querySelector("input");
input.value = "3";
input.dispatchEvent({ type: "keydown", key: "Enter", preventDefault() {} });
assert.equal(vm.runInContext("controller.current().page", w), 3);
input.value = "99";
buttons()[2].click();
assert.equal(input.value, "3");
const beforeRestore = vm.runInContext("moves", w);
vm.runInContext("controller.restorePage(2)", w);
assert.equal(input.value, "2");
assert.equal(
  vm.runInContext("moves", w),
  beforeRestore,
  "Explicit detail-history restoration does not replay a user page event",
);
vm.runInContext("controller.restorePage(3);active=false", w);
buttons()[0].click();
assert.equal(vm.runInContext("controller.current().page", w), 3);
input.value = "88";
vm.runInContext("controller.deactivate()", w);
assert.equal(input.value, "3");
vm.runInContext("controller.dispose()", w);
assert.equal(doc.querySelector(".guide-table-pagination"), null);
assert.equal(doc.querySelector("[data-guide-table-result]"), null);
assert.equal(
  doc.getElementById("actual-settings"),
  settings,
  "Releasing pagination does not replace or remove the actual settings node",
);
console.log(
  "PASS shared table pagination: complete records, opaque query/sort, " +
    "page preservation, real left/right slots, navigation and lifecycle",
);
