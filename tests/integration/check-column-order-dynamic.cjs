// Complete shared adapters: delayed hydration, projection and explicit release.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const WORK = path.resolve(__dirname, "../..");
const { environment } = require("../helpers/dom-environment.cjs");
const script = (name) =>
  "<script>" + fs.readFileSync(path.join(WORK, name), "utf8") + "</script>";
const app = environment(
  '<html><body><main class="app-ready"></main>' +
    [
      "web/pc/platform/report-visibility.js",
      "web/pc/ui/semantic-columns.js",
      "web/pc/ui/device-picker.js",
      "web/pc/ui/dialog-chrome.js",
      "web/pc/ui/presentation.js",
      "web/pc/ui/column-order.js",
      "web/pc/ui/table-toolbar.js",
    ]
      .map(script)
      .join("") +
    "</body></html>",
  new Map(),
  { bubbleClicks: true },
);
const {
  doc,
  context: { window: w },
} = app;
Object.getPrototypeOf(doc.createElement("div")).getBoundingClientRect = () => ({
  left: 24,
  right: 120,
  top: 24,
  bottom: 52,
  width: 96,
  height: 28,
});
const definitions = [
  { id: "name", label: "对象", fixed: true, defaultOrder: 0 },
  { id: "hidden", label: "暂未显示的设备", defaultOrder: 1 },
  { id: "price", label: "收益", defaultOrder: 2 },
  { id: "duration", label: "耗时", defaultOrder: 3 },
];
let order = definitions.map((d) => d.id);
let shown = definitions.map((d) => d.id);
let writes = 0;
const bindings = new Set();
const settingsPatches = [];
const presentationScans = new Map();
function refresh() {
  for (const binding of bindings) {
    binding.refresh();
  }
}
function add(ids = ["name", "price", "duration"]) {
  const card = doc.createElement("details");
  card.open = true;
  card.innerHTML =
    '<div class="scroll"><table><colgroup>' +
    ids.map((id) => '<col data-column-id="' + id + '">').join("") +
    "</colgroup><thead><tr>" +
    ids
      .map(
        (id) =>
          '<th data-column-id="' +
          id +
          '"><button class="sort-button">任意标题</button></th>',
      )
      .join("") +
    "</tr></thead><tbody><tr>" +
    ids
      .map((id) => '<td data-column-id="' + id + '">' + id + "</td>")
      .join("") +
    "</tr></tbody></table></div>";
  doc.querySelector("main").append(card);
  const table = card.querySelector("table");
  const binding = w.initSemanticTableColumns({
    tables: [table],
    definitions,
    getOrder: () => order,
    getVisible: () => shown,
    onSettings: (change) => {
      if (Object.hasOwn(change, "order")) {
        order = change.order;
      }
      if (Object.hasOwn(change, "visible")) {
        shown = change.visible;
      }
      settingsPatches.push(JSON.parse(JSON.stringify(change)));
      writes++;
      refresh();
    },
  });
  const query = table.querySelectorAll.bind(table);
  presentationScans.set(table, 0);
  table.querySelectorAll = (selector) => {
    if (selector === "[data-column-id]") {
      presentationScans.set(table, presentationScans.get(table) + 1);
    }
    return query(selector);
  };
  bindings.add(binding);
  binding.refresh();
  return {
    card,
    table,
    binding,
    dispose() {
      bindings.delete(binding);
      binding.dispose();
      card.remove();
    },
  };
}
const ids = (table) =>
  [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId);
const move = (table, id) => {
  const summary = doc.querySelector(
    '[data-guide-table-settings="' + table.id + '"]',
  );
  if (!summary.parentElement.open) {
    summary.click();
  }
  summary.parentElement
    .querySelector(
      '[data-guide-column-move="up"][data-guide-column-id="' + id + '"]',
    )
    .click();
};
const first = add();
const row = first.table.tBodies[0].rows[0];
const sorter = first.table.querySelector(
  'th[data-column-id="duration"] .sort-button',
);
assert.equal(first.table.querySelector(".column-drag-handle"), null);
const firstGroup = first.table.querySelector("colgroup");
const originalColumns = [...firstGroup.children];
const appendColumns = firstGroup.append.bind(firstGroup);
let groupAppends = 0;
firstGroup.append = (...columns) => {
  groupAppends++;
  appendColumns(...columns);
};
first.binding.refresh();
first.binding.refresh();
assert.equal(
  groupAppends,
  0,
  "Equal physical colgroup order does not move existing columns",
);
move(first.table, "duration");
assert.deepEqual(ids(first.table), ["name", "duration", "price"]);
assert(
  order.includes("hidden"),
  "a hidden legal column preference is retained",
);
assert.equal(
  groupAppends,
  1,
  "The changed order moves its colgroup once despite repeated shared refresh",
);
assert.deepEqual(
  [...firstGroup.children],
  ["name", "duration", "price"].map((id) =>
    originalColumns.find((column) => column.dataset.columnId === id),
  ),
);
first.binding.refresh();
assert.equal(groupAppends, 1);
assert.equal(first.table.tBodies[0].rows[0], row);
assert.equal(
  first.table.querySelector('th[data-column-id="duration"] .sort-button'),
  sorter,
  "Moving columns retains current semantic sorting controls",
);
const second = add();
assert.deepEqual(
  ids(second.table),
  ids(first.table),
  "newly hydrated table consumes current domain order",
);
second.card.open = false;
const hiddenOrder = ids(second.table);
move(first.table, "price");
assert.deepEqual(
  ids(second.table),
  hiddenOrder,
  "inactive cards defer DOM writes",
);
second.card.open = true;
refresh();
assert.deepEqual(ids(second.table), ids(first.table));
const complete = add(["name", "hidden", "price", "duration"]);
assert.deepEqual(
  ids(complete.table),
  Array.from(order),
  "showing content restores the retained full schema",
);
const summaryFor = (item) =>
  doc.querySelector('[data-guide-table-settings="' + item.table.id + '"]');
const openSettings = (item) => {
  const summary = summaryFor(item);
  if (!summary.parentElement.open) {
    summary.click();
  }
  return summary.parentElement;
};
const settings = openSettings(second);
assert.equal(settings.querySelector("dialog"), null);
assert.equal(
  (doc._events.click || []).length,
  1,
  "All table pickers share one public outside-click listener",
);
const hidden = settings.querySelector("[data-guide-column-visible=hidden]");
assert(hidden, "Full-schema settings include an unhydrated device");
hidden.checked = false;
hidden.dispatchEvent({ type: "change" });
assert(!shown.includes("hidden"));
assert(settings.open, "Changing a column keeps the settings open");
assert.equal(
  complete.table.querySelector("th[data-column-id=hidden]").hidden,
  true,
);
const fixed = settings.querySelector("[data-guide-column-visible=name]");
assert(fixed.checked && fixed.disabled);
const reset = settings.querySelector("[data-guide-columns-reset]");
assert.equal(reset.textContent, "恢复默认列设置");
assert.equal(
  settings.querySelector(".device-picker-actions"),
  null,
  "Consumers without settings actions do not receive an empty layout container",
);
const resetWrites = writes;
const resetScans = new Map(presentationScans);
reset.click();
assert.equal(
  writes,
  resetWrites + 1,
  "One default reset invokes the canonical settings operation once",
);
assert.deepEqual(
  settingsPatches.at(-1),
  {
    order: definitions.map((d) => d.id),
    visible: definitions.map((d) => d.id),
  },
  "The same settings patch contains the full default order and visibility",
);
for (const item of [first, second, complete]) {
  assert.equal(
    presentationScans.get(item.table),
    resetScans.get(item.table) + 1,
    "Synchronous domain refresh and submit finalization perform one " +
      "semantic synchronization per active table",
  );
}
assert.deepEqual(
  Array.from(shown),
  definitions.map((d) => d.id),
);
assert.deepEqual(
  Array.from(order),
  definitions.map((d) => d.id),
);
const internalMove = settings.querySelector(
  '[data-guide-column-move="up"][data-guide-column-id="duration"]',
);
assert(internalMove && !internalMove.disabled);
let movePath = null;
internalMove.addEventListener("click", (event) => {
  movePath = event.composedPath();
});
internalMove.click();
assert.equal(
  internalMove.isConnected,
  false,
  "An immediate move rebuilds the old settings row during the same click",
);
assert(
  movePath.includes(settings),
  "The native event path retains the original picker after its target detaches",
);
assert.equal(
  settings.open,
  true,
  "An internal move is not mistaken for an outside click after synchronous redraw",
);
settings.querySelector("[data-guide-columns-reset]").click();
assert.deepEqual(
  Array.from(order),
  definitions.map((d) => d.id),
);
for (const item of [first, second, complete]) {
  for (const r of item.table.rows) {
    assert.deepEqual(
      [...r.cells].map((c) => c.dataset.columnId),
      ids(item.table),
      "headers and body remain aligned",
    );
  }
  assert.deepEqual(
    [...item.table.querySelector("colgroup").children].map(
      (column) => column.dataset.columnId,
    ),
    ids(item.table),
    "Physical colgroup objects follow the semantic header order",
  );
}
w.GuidePage = { isActive: () => false };
const inactiveOrder = [...order];
const inactiveWrites = writes;
const inactiveScans = new Map(presentationScans);
move(first.table, "price");
reset.click();
refresh();
assert.deepEqual(Array.from(order), inactiveOrder);
assert.equal(
  writes,
  inactiveWrites,
  "inactive retained controls cannot update preferences",
);
assert.deepEqual(
  presentationScans,
  inactiveScans,
  "Inactive semantic refresh does not enter cell scanning",
);
w.GuidePage = { isActive: () => true };
const cell = first.table.tBodies[0].rows[0].cells[1];
const cellId = cell.dataset.columnId;
cell.removeAttribute("data-column-id");
assert.throws(
  () => first.binding.refresh(),
  /semantic cell ID/,
  "An unchanged colgroup still validates every complete row",
);
cell.dataset.columnId = "unexpected-column";
assert.throws(() => first.binding.refresh(), /Semantic table column mismatch/);
cell.dataset.columnId = cellId;
first.binding.refresh();
const releasedMove = doc
  .querySelector('[data-guide-table-settings="' + first.table.id + '"]')
  .parentElement.querySelector(
    '[data-guide-column-move="up"][data-guide-column-id="duration"]',
  );
const before = writes;
first.dispose();
releasedMove.click();
assert.equal(
  writes,
  before,
  "A retained released settings control cannot write",
);
second.dispose();
complete.dispose();
refresh();
assert.equal(bindings.size, 0);
assert.equal(
  doc.querySelector("[data-guide-table-action]"),
  null,
  "Default empty settings actions add no controls to existing consumers",
);
assert.equal(
  w.initPlantingTableColumns,
  undefined,
  "the retired numeric controller is absent",
);
// Domains supply current settings; the shared adapter presents static labels
// and forwards one fresh patch without owning the meaning of either action.
{
  const actionApp = environment(
    '<html><body><main class="app-ready"><div class="scroll"><table id="action-table"><colgroup>' +
      definitions
        .map((column) => '<col data-column-id="' + column.id + '">')
        .join("") +
      "</colgroup><thead><tr>" +
      definitions
        .map(
          (column) =>
            '<th data-column-id="' + column.id + '">' + column.label + "</th>",
        )
        .join("") +
      "</tr></thead><tbody><tr>" +
      definitions
        .map(
          (column) =>
            '<td data-column-id="' + column.id + '">' + column.id + "</td>",
        )
        .join("") +
      "</tr></tbody></table></div></main>" +
      [
        "web/pc/platform/report-visibility.js",
        "web/pc/ui/semantic-columns.js",
        "web/pc/ui/device-picker.js",
        "web/pc/ui/dialog-chrome.js",
        "web/pc/ui/presentation.js",
        "web/pc/ui/column-order.js",
        "web/pc/ui/table-toolbar.js",
      ]
        .map(script)
        .join("") +
      "</body></html>",
    new Map(),
    { bubbleClicks: true },
  );
  const actionDoc = actionApp.doc;
  const actionWindow = actionApp.context.window;
  const table = actionDoc.getElementById("action-table");
  const row = table.tBodies[0].rows[0];
  const columnOrder = ["name", "duration", "hidden", "price"];
  const patches = [];
  const reads = [0, 0];
  let currentVisible = ["name", "duration"];
  let showResult = ["name", "price"];
  let hideResult = ["name"];
  let binding;
  Object.getPrototypeOf(actionDoc.createElement("div")).getBoundingClientRect =
    () => ({
      left: 24,
      right: 120,
      top: 24,
      bottom: 52,
      width: 96,
      height: 28,
    });
  const settingsActions = [
    {
      id: "show-selected-devices",
      label: "显示已选设备",
      getSettings() {
        reads[0]++;
        return { visible: [...showResult] };
      },
    },
    {
      id: "hide-unused-devices",
      label: "隐藏无用设备",
      getSettings() {
        reads[1]++;
        return { visible: [...hideResult] };
      },
    },
  ];
  binding = actionWindow.initSemanticTableColumns({
    tables: [table],
    definitions,
    getOrder: () => columnOrder,
    getVisible: () => currentVisible,
    settingsActions,
    onSettings(change) {
      patches.push(JSON.parse(JSON.stringify(change)));
      currentVisible = change.visible;
      binding.refresh();
    },
  });
  binding.refresh();
  assert.deepEqual(
    reads,
    [0, 0],
    "Mounting and refreshing do not evaluate domain actions",
  );
  const summary = actionDoc.querySelector(
    '[data-guide-table-settings="action-table"]',
  );
  summary.click();
  const picker = summary.parentElement;
  const actions = [...picker.querySelectorAll("[data-guide-table-action]")];
  assert.deepEqual(
    actions.map((control) => control.textContent),
    ["显示已选设备", "隐藏无用设备"],
  );
  assert.equal(
    picker.querySelectorAll(".device-picker-actions").length,
    1,
    "Declared actions share one existing layout container",
  );
  for (const control of actions) {
    assert.equal(control.getAttribute("title"), null);
    assert.equal(control.getAttribute("aria-description"), null);
    assert.equal(
      control.children.length,
      0,
      "An action only displays its declared button label",
    );
  }
  showResult = ["name", "hidden", "duration"];
  actions[0].click();
  assert.deepEqual(reads, [1, 0]);
  assert.deepEqual(
    patches,
    [{ visible: showResult }],
    "The click reads the current result and invokes the existing settings operation once",
  );
  assert.equal(picker.open, true);
  assert.equal(
    actionDoc.querySelector('[data-guide-table-settings="action-table"]')
      .parentElement,
    picker,
  );
  assert.equal(table.tBodies[0].rows[0], row);
  assert.deepEqual(ids(table), columnOrder);
  assert.deepEqual(
    [...picker.querySelectorAll("[data-guide-table-action]")],
    actions,
    "Redrawing settings retains the same action controls",
  );
  for (const column of definitions) {
    assert.equal(
      table.querySelector('th[data-column-id="' + column.id + '"]').hidden,
      !showResult.includes(column.id),
    );
    assert.equal(
      picker.querySelector('[data-guide-column-visible="' + column.id + '"]')
        .checked,
      showResult.includes(column.id),
    );
  }
  hideResult = ["name", "price"];
  actions[1].click();
  assert.deepEqual(reads, [1, 1]);
  assert.equal(patches.length, 2);
  assert.deepEqual(patches[1], { visible: hideResult });
  assert.equal(picker.open, true);
  for (const column of definitions) {
    assert.equal(
      table.querySelector('th[data-column-id="' + column.id + '"]').hidden,
      !hideResult.includes(column.id),
    );
    assert.equal(
      picker.querySelector('[data-guide-column-visible="' + column.id + '"]')
        .checked,
      hideResult.includes(column.id),
    );
  }
  actionWindow.GuidePage = { isActive: () => false };
  actions[0].click();
  actions[1].click();
  assert.deepEqual(
    reads,
    [1, 1],
    "Inactive actions do not even read domain settings",
  );
  assert.equal(patches.length, 2);
  actionWindow.GuidePage = { isActive: () => true };
  showResult = ["name", "hidden", "price", "duration"];
  actions[0].click();
  assert.deepEqual(reads, [2, 1]);
  assert.equal(patches.length, 3);
  assert.deepEqual(patches[2], { visible: showResult });
  assert.deepEqual(ids(table), columnOrder);
  assert.equal(picker.open, true);
  binding.dispose();
  binding.dispose();
  for (const control of actions) {
    assert.equal(
      (control._events.click || []).length,
      0,
      "Release removes each domain-action click listener",
    );
    control.click();
  }
  assert.deepEqual(reads, [2, 1]);
  assert.equal(
    patches.length,
    3,
    "Retained released buttons cannot submit or read domain operations",
  );
  assert.equal(actionDoc.querySelector("[data-guide-table-action]"), null);
}
// Reset publishes only column settings.
const extra = doc.createElement("div");
extra.className = "scroll";
const sortTable = doc.createElement("table");
sortTable.id = "native-sort-table";
extra.append(sortTable);
doc.querySelector("main").append(extra);
let active = true;
let extraOrder = definitions.map((d) => d.id);
let extraVisible = ["name"];
const extraDefinitions = w.GuideSemanticColumns.applyDefaults(definitions, {
  order: ["name", "duration", "hidden", "price"],
  hidden: ["hidden", "price"],
});
const extraBinding = w.GuidePcPresentation.mountColumns({
  table: sortTable,
  definitions: extraDefinitions,
  getOrder: () => extraOrder,
  getVisible: () => extraVisible,
  onSettings: (change) => {
    assert.deepEqual(Object.keys(change).sort(), ["order", "visible"]);
    if (Object.hasOwn(change, "order")) {
      extraOrder = change.order;
    }
    if (Object.hasOwn(change, "visible")) {
      extraVisible = change.visible;
    }
  },
  isActive: () => active,
});
const trigger = doc.querySelector(
  '[data-guide-table-settings="native-sort-table"]',
);
trigger.click();
const extraPicker = trigger.parentElement;
extraPicker.querySelector("[data-guide-columns-reset]").click();
assert.deepEqual(
  Array.from(extraOrder),
  ["name", "duration", "hidden", "price"],
  "Reset consumes the captured native default order metadata",
);
assert.deepEqual(
  Array.from(extraVisible),
  ["name", "duration"],
  "Reset consumes explicit hidden metadata instead of showing every column",
);
assert.deepEqual(
  definitions.map((column) => column.defaultOrder),
  [0, 1, 2, 3],
  "Annotating one table does not change the original fixture directory",
);
doc.querySelector("main").click();
assert.equal(
  extraPicker.open,
  false,
  "Clicking external blank content closes settings",
);
trigger.click();
extraPicker.dispatchEvent({
  type: "keydown",
  key: "Escape",
  preventDefault() {},
});
assert.equal(
  extraPicker.open,
  false,
  "Escape closes through the shared picker lifecycle",
);
trigger.click();
for (const callback of app.handlers.blur || []) {
  callback();
}
assert.equal(
  extraPicker.open,
  false,
  "Clicking outside the child frame can close through owner blur",
);
trigger.click();
extraBinding.close();
assert.equal(
  extraPicker.open,
  false,
  "Domain deactivation can close the same picker",
);
trigger.click();
const retained = extraPicker.querySelector("[data-guide-columns-reset]");
active = false;
const beforeInactive = JSON.stringify([extraOrder, extraVisible]);
retained.click();
assert.equal(JSON.stringify([extraOrder, extraVisible]), beforeInactive);
extraBinding.refresh();
assert(!extraPicker.open);
active = true;
trigger.click();
extraBinding.dispose();
retained.click();
assert.equal(JSON.stringify([extraOrder, extraVisible]), beforeInactive);
assert.equal(
  (doc._events.click || []).length,
  0,
  "Final release removes the public document listener",
);
// Status is caller-owned: adjacent crop-looking nodes are never inferred.
for (const className of [
  "planting-filter-status",
  "transition-filter-status",
]) {
  const section = doc.createElement("section");
  const neighbor = doc.createElement("output");
  const scroll = doc.createElement("div");
  const table = doc.createElement("table");
  neighbor.className = className;
  scroll.className = "scroll";
  scroll.append(table);
  section.append(neighbor, scroll);
  doc.querySelector("main").append(section);
  const toolbar = w.mountTableToolbar(table);
  assert.equal(neighbor.parentElement, section);
  assert.equal(neighbor.nextElementSibling, toolbar);
  assert.equal(toolbar.querySelector("output"), null);
  const explicit = doc.createElement("output");
  section.append(explicit);
  assert.equal(w.mountTableToolbar(table, explicit), toolbar);
  assert.equal(
    explicit.parentElement,
    toolbar.querySelector(".table-toolbar-left"),
  );
  assert.equal(
    toolbar.querySelector(".table-toolbar-left").firstElementChild,
    explicit,
  );
  assert.equal(neighbor.parentElement, section);
  assert.equal(
    toolbar.querySelector(".column-help"),
    null,
    "No empty action/reset bar remains",
  );
  section.remove();
}
// Keep live cells intact while projecting semantic metadata on active tables.
{
  const section = doc.createElement("section");
  section.innerHTML =
    '<div class="scroll"><table id="semantic-refresh"><thead><tr><th data-column-id="name">对象</th><th data-column-id="notes">说明</th></tr></thead><tbody><tr><td data-column-id="name">对象</td><td data-column-id="notes"><span>完整说明</span></td></tr></tbody></table></div>';
  doc.querySelector("main").append(section);
  const table = section.querySelector("table");
  const cell = table.querySelector("td[data-column-id=notes]");
  const original = cell.firstChild;
  const definitions = [
    { id: "name", label: "对象", kind: "text", fixed: true },
    { id: "notes", label: "说明", kind: "text" },
  ];
  let active = false;
  const presentation = w.GuidePcPresentation;
  const binding = presentation.mountColumns({
    table,
    definitions,
    getOrder: () => ["name", "notes"],
    getVisible: () => ["name", "notes"],
    onSettings() {
      assert.fail("Refresh must not write settings");
    },
    isActive: () => active,
  });
  assert.equal(presentation.columns(table), definitions);
  assert(!cell.hasAttribute("data-guide-cell-kind"));
  active = true;
  section.hidden = true;
  binding.refresh();
  assert(!cell.hasAttribute("data-guide-cell-kind"));
  section.hidden = false;
  binding.refresh();
  assert.equal(cell.dataset.guideCellKind, "text");
  assert.equal(cell.dataset.columnFixed, "0");
  assert.equal(table.querySelector("th").dataset.columnFixed, "1");
  assert.equal(cell.firstChild, original);
  const replacement = original.cloneNode(true);
  cell.replaceChildren(replacement);
  binding.refresh();
  assert.equal(cell.firstChild, replacement);
  binding.dispose();
  binding.dispose();
  assert.equal(presentation.columns(table).length, 0);
  assert.equal(cell.firstChild, replacement);
  section.remove();
}
// Refresh must retain the actual input, its selection and its sibling order.
{
  const host = doc.createElement("div");
  host.innerHTML =
    '<span>前</span><label><input type="search"></label><span>中</span><label>范围</label><span>后</span>';
  doc.querySelector("main").append(host);
  const children = [...host.childNodes];
  const nodes = [...host.querySelectorAll("label")];
  const input = host.querySelector("input");
  let active = true;
  let resets = 0;
  let available = true;
  const binding = w.GuidePcPresentation.controlGroups({
    host,
    page: { isActive: () => active },
    groups: [
      {
        id: "filters",
        nodes,
        reset: () => resets++,
        available: () => available,
      },
    ],
  });
  const reset = binding.buttons.filters;
  input.value = "组合文字";
  input.selectionStart = 2;
  input.selectionEnd = 4;
  const body = binding.elements.filters.querySelector(".guide-control-body");
  const observer = body.append;
  body.append = () => assert.fail("Refresh must not reinsert focused controls");
  binding.refresh();
  binding.refresh();
  body.append = observer;
  assert.deepEqual([...body.children], nodes);
  assert.equal(body.querySelector("input"), input);
  assert.equal(input.value, "组合文字");
  assert.deepEqual([input.selectionStart, input.selectionEnd], [2, 4]);
  reset.click();
  available = false;
  binding.refresh();
  assert(binding.elements.filters.hidden);
  reset.click();
  available = true;
  active = false;
  binding.refresh();
  reset.click();
  active = true;
  binding.dispose();
  binding.dispose();
  reset.click();
  assert.equal(resets, 1);
  assert.deepEqual([...host.childNodes], children);
  host.remove();
}
console.log(
  "PASS desktop semantic settings, dynamic columns, control identity, activation and disposal",
);
