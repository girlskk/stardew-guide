// Focused current shared atlas View contract. Real product scripts execute whole.
// Layout and real shared column settings are accepted separately in Chrome.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const source = (name) =>
  "<script>" +
  fs.readFileSync(path.resolve(__dirname, "../../web/pc/ui", name), "utf8") +
  "</script>";
const app = environment(
  '<html><body><section id="host"></section>' +
    [
      "dialog-chrome.js",
      "table-toolbar.js",
      "table-pagination.js",
      "search-text.js",
      "semantic-columns.js",
      "processing-atlas-state.js",
      "device-picker.js",
      "processing-atlas-view.js",
    ]
      .map(source)
      .join("") +
    "</body></html>",
  new Map(),
  { bubbleClicks: true },
);
const w = app.context;
const doc = app.doc;
const plain = (value) => JSON.parse(JSON.stringify(value));
w.GuidePcPresentation = {
  controlGroups: ({ host }) => ({
    elements: { filters: host },
    refresh() {},
    dispose() {},
  }),
  create: () => ({ refresh() {}, deactivate() {}, dispose() {} }),
};
let columnOptions;
w.initSemanticTableColumns = (options) => (
  (columnOptions = options),
  {
    refresh() {
      const shown = new Set(options.getVisible());
      for (const node of options.tables[0].querySelectorAll(
        "[data-column-id]",
      )) {
        node.hidden = !shown.has(node.dataset.columnId);
      }
    },
    close() {},
    dispose() {},
  }
);
vm.runInContext(
  `
    const catalogue = {
      sources: [{ id: "V", label: "原版" }],
      devices: [
        { id: "15", label: "罐头瓶", chain: false },
        { id: "12", label: "酒桶", chain: false },
      ],
      kinds: [{ id: "roe", label: "鱼卵" }],
      defaultScope: {
        environmentKey: "effective-env",
        defaultDeviceIdsByKind: { all: ["15"], roe: ["15"] },
        supportedDeviceIdsByKind: { all: ["15", "12"], roe: ["15"] },
      },
    };
    const full = {
      ...catalogue,
      sources: [
        ...catalogue.sources,
        { id: "AM", label: "当前环境隐藏的合法来源" },
      ],
      defaultScope: { ...catalogue.defaultScope, environmentKey: null },
    };
    let preferences = GuideProcessingAtlasState.normalize(full, {
      view: "compare",
    });
    let commits = 0;
    const row = {
      id: "native:row",
      inputIdentity: "native:input",
      inputId: "812",
      products: [
        {
          itemId: "447",
          label: "腌鱼籽",
          quality: 0,
          count: 1,
          role: "final",
          preserve: null,
        },
        {
          itemId: "447",
          label: "腌鱼籽",
          quality: 1,
          count: 0.5,
          role: "coproduct",
          preserve: "146",
        },
        {
          itemId: "447",
          label: "腌鱼籽",
          quality: 2,
          count: 2,
          role: "final",
          preserve: null,
        },
        {
          itemId: "447",
          label: "腌鱼籽",
          quality: 4,
          count: 3,
          role: "direct",
          preserve: null,
        },
      ],
      inputDetail: { kind: "source-item", itemId: "812", quality: 0 },
      kindIds: ["roe"],
      quality: 0,
      qualityLabel: "普通",
      contentPack: "V",
      name: "鱼卵",
      sourceText: "原版",
      deviceId: "15",
      device: "罐头瓶",
      raw: 30,
      sale: 60,
      gain: 30,
      efficiency: 1,
      recipe: "鱼卵→腌鱼籽",
      auxiliaries: "无",
      searchText: "鱼卵 罐头瓶",
      duration: "1天",
      work: 1,
      steps: [
        {
          machineLabel: "罐头瓶",
          inputLabel: "鱼卵",
          inputCount: 1,
          outputLabel: "腌鱼籽",
          outputCount: 1,
          outputMin: 1,
          outputMax: 1,
          quality: 4,
          durationText: "1天",
          ruleId: "native:rule",
        },
      ],
      sourceRefs: [],
    };
    let active = true;
    let atlasRows = [row];
    let inputCalls = [];
    const controller = GuideProcessingAtlas.mount({
      host: document.getElementById("host"),
      id: "test-atlas",
      title: "图鉴",
      catalogue,
      page: { isActive: () => active },
      getPreferences: () => preferences,
      getProjection: () =>
        GuideProcessingAtlasState.project(
          catalogue,
          atlasRows,
          preferences,
        ),
      onInputDetail(reference, trigger) {
        inputCalls.push({ reference, trigger });
      },
      commit(next) {
        commits++;
        preferences = GuideProcessingAtlasState.patch(
          full,
          preferences,
          next,
        );
        controller.refresh();
      },
    });
    controller.refresh();
  `,
  w,
);
const state = () => plain(vm.runInContext("preferences", w));
const matrix = () => doc.getElementById("test-atlas-matrix");
assert(
  doc
    .getElementById("test-atlas")
    .firstElementChild.classList.contains("guide-table-intro"),
);
assert(
  doc
    .getElementById("test-atlas")
    .children[1].classList.contains("guide-view-tabs"),
);
assert(
  doc
    .getElementById("test-atlas")
    .children[2].classList.contains("atlas-controls"),
  "The actual tabs precede the actual filter controls in DOM order",
);
const recommended = doc.querySelector("[data-atlas-best]").parentElement;
assert.equal(recommended.textContent.trim(), "仅推荐");
assert.equal(
  recommended.parentElement.lastElementChild,
  recommended,
  "Recommendation is the last actual business filter",
);
assert.equal(matrix().querySelectorAll('th[data-column-id="15"]').length, 1);
assert.equal(
  matrix().querySelectorAll('th[data-column-id="12"]').length,
  0,
  "Only selected device headers are rendered",
);
assert.deepEqual(
  plain(columnOptions.definitions.map((column) => column.id)),
  ["name", "raw", "15", "source"],
  "Unselected devices are absent from usable table settings",
);
const original = state();
assert.equal(
  original.contextId,
  JSON.stringify(["effective-env", "all"]),
  "The active effective scope is committed once even before the first filter action",
);
assert.equal(vm.runInContext("commits", w), 1);
matrix().querySelector('[data-atlas-input-id="812"]').click();
assert.deepEqual(plain(vm.runInContext("inputCalls[0].reference", w)), {
  kind: "source-item",
  itemId: "812",
  quality: 0,
});
assert.deepEqual(
  state(),
  original,
  "The matrix input action does not modify business preferences",
);
doc.querySelector('[data-atlas-view="routes"]').click();
const routeTable = doc.getElementById("test-atlas-routes");
assert(routeTable.querySelector('th[data-column-id="products"]'));
assert.equal(routeTable.querySelector('th[data-column-id="quality"]'), null);
const qualityLabels = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
const nativeProducts = plain(vm.runInContext("row.products", w));
const productNames = [
  ...routeTable.querySelectorAll("[data-atlas-product-id]"),
];
assert.equal(productNames.length, 4);
for (const [index, button] of productNames.entries()) {
  const product = nativeProducts[index];
  const label = product.label + "（" + qualityLabels[product.quality] + "）";
  const meta = button.parentElement.querySelector("small");
  assert.equal(
    button.textContent,
    label,
    "Every native quality follows the product name, including ordinary",
  );
  assert.equal(
    w.GuideProcessingAtlas.productLabel(product),
    label,
    "Crop processing consumes the same explicit display formatter",
  );
  assert.equal(
    meta.textContent,
    "每份原料 " +
      w.GuideSemanticColumns.formatNumber(product.count) +
      " 份" +
      (product.role === "coproduct" ? "；副产物" : ""),
    "Only quantity and coproduct status remain below the product name",
  );
  assert.equal(
    meta.parentElement.tagName,
    "DIV",
    "Product metadata has its own block below the name",
  );
  assert.equal(button.nextElementSibling, meta.parentElement);
  assert.deepEqual(
    {
      atlasProductId: button.dataset.atlasProductId,
      productQuality: button.dataset.productQuality,
      productCount: button.dataset.productCount,
      productPreserve: button.dataset.productPreserve,
      productRole: button.dataset.productRole,
    },
    {
      atlasProductId: product.itemId,
      productQuality: String(product.quality),
      productCount: String(product.count),
      productPreserve: product.preserve || "",
      productRole: product.role,
    },
    "Presentation preserves every native product reference attribute",
  );
}
assert(
  !routeTable
    .querySelector('[data-column-id="products"]')
    .textContent.includes("成品品质："),
);
routeTable.querySelector('[data-atlas-input-id="812"]').click();
assert.equal(
  vm.runInContext("inputCalls.length", w),
  2,
  "Route input names share the explicit owner callback",
);
assert.equal(
  routeTable.querySelector("[data-atlas-route-detail]"),
  null,
  "Equipment sequences are plain text, and products retain recipe details",
);
vm.runInContext("controller.deactivate()", w);
assert(!doc.getElementById("test-atlas-detail").open);
routeTable.querySelector('[data-atlas-product-id="447"]').click();
const productDialog = doc.getElementById("test-atlas-detail");
assert(productDialog.open);
assert(productDialog.querySelector("h2").textContent.includes("腌鱼籽"));
assert(
  productDialog.textContent.includes("原料直售价") &&
    productDialog.textContent.includes("成品售价") &&
    productDialog.textContent.includes("加工增值"),
);
assert.equal(
  productDialog.querySelector('[data-product-id="447"]').dataset.productCount,
  "1",
);
const detailProducts = [...productDialog.querySelectorAll("[data-product-id]")];
assert.equal(detailProducts.length, nativeProducts.length);
for (const [index, item] of detailProducts.entries()) {
  const product = nativeProducts[index];
  assert.equal(
    item.firstElementChild.textContent,
    product.label + "（" + qualityLabels[product.quality] + "）",
  );
  assert.equal(
    item.querySelector("small").textContent,
    "每份原料 " +
      w.GuideSemanticColumns.formatNumber(product.count) +
      " 份" +
      (product.role === "coproduct" ? "；副产物" : ""),
  );
  assert.equal(item.dataset.productQuality, String(product.quality));
  assert.equal(item.dataset.productPreserve, product.preserve || "");
}
assert(
  productDialog.querySelector("ol li").textContent.includes("腌鱼籽（铱星）"),
);
assert(
  !productDialog.textContent.includes("成品品质："),
  "Route product and step descriptions use the same name-adjacent quality",
);
vm.runInContext("controller.deactivate()", w);
doc.querySelector('[data-atlas-view="compare"]').click();
assert.deepEqual(
  original.filters.sources,
  ["V", "AM"],
  "Passive effective scope commit preserves full-catalogue legal hidden native source IDs",
);
assert.equal(
  vm.runInContext(
    `
      GuideProcessingAtlasState.project(
        catalogue,
        [
          row,
          {
            ...row,
            id: "hidden:row",
            inputIdentity: "hidden:input",
            contentPack: "AM",
          },
        ],
        preferences,
      ).matrixRows.length;
    `,
    w,
  ),
  1,
  "Hidden saved sources never broaden the current effective row filter",
);
const input = doc.querySelector("[data-atlas-search]");
input.value = "鱼卵";
input.dispatchEvent({ type: "input" });
assert.equal(
  state().contextId,
  JSON.stringify(["effective-env", "all"]),
  "The first user action commits the effective state rather than the full-catalogue defaults",
);
assert.deepEqual(
  Object.keys(state().devices).filter((id) => state().devices[id]),
  ["15"],
);
assert.deepEqual(
  state().filters.sources,
  ["V", "AM"],
  "Ordinary effective updates also preserve unrelated hidden source choices",
);
const sourcePicker = doc.querySelector(".atlas-source");
sourcePicker.querySelector('[data-device-picker-action="none"]').click();
assert.deepEqual(
  state().filters.sources,
  ["AM"],
  "Source clear only changes the current effective source scope",
);
assert.equal(matrix().tBodies[0].rows.length, 0);
sourcePicker.querySelector('[data-device-picker-action="all"]').click();
assert.deepEqual(state().filters.sources, ["V", "AM"]);
const picker = doc.querySelector(".atlas-devices");
const option = [...picker.querySelectorAll("input")].find(
  (input) => input.value === "12",
);
option.checked = true;
option.dispatchEvent({ type: "change", bubbles: true });
assert.equal(state().devices["12"], true);
assert(state().visibleColumns.matrix.includes("12"));
assert(
  matrix().querySelector('th[data-column-id="12"]'),
  "The current effective projection renders the newly selected device",
);
assert.deepEqual(
  plain(columnOptions.settingsActions.map((value) => [value.id, value.label])),
  [
    ["show-selected-devices", "显示已选设备"],
    ["hide-unused-devices", "隐藏无用设备"],
  ],
);
const hide = columnOptions.settingsActions
  .find((value) => value.id === "hide-unused-devices")
  .getSettings();
assert(!hide.visible.includes("12"));
assert(hide.visible.includes("15"));
columnOptions.onSettings(hide);
assert.equal(
  state().devices["12"],
  true,
  "Hide unused changes only current columns",
);
assert(matrix().querySelector('th[data-column-id="12"]').hidden);
const show = columnOptions.settingsActions
  .find((value) => value.id === "show-selected-devices")
  .getSettings();
columnOptions.onSettings(show);
assert(!matrix().querySelector('th[data-column-id="12"]').hidden);
const saved = state();
vm.runInContext("controller.deactivate();controller.refresh()", w);
assert.deepEqual(
  state(),
  saved,
  "Same-scope lifecycle restoration does not reset selection",
);
assert.equal(doc.querySelectorAll(".atlas-controls").length, 1);
assert.equal(doc.querySelectorAll("#test-atlas-detail").length, 1);
const kind = doc.querySelector("[data-atlas-kind]");
app.change(kind, "roe");
assert.equal(state().contextKind, "roe");
assert.equal(state().devices["12"], false);
assert.equal(matrix().querySelectorAll('th[data-column-id="12"]').length, 0);
const inactiveOrder = state().columns.matrix.indexOf("12");
columnOptions.onSettings({
  order: ["name", "source", "15", "raw"],
  visible: ["name", "15"],
});
assert.equal(
  state().columns.matrix.indexOf("12"),
  inactiveOrder,
  "Current selected-scope reordering preserves inactive native column slots",
);
assert(state().columns.matrix.includes("12"));
assert.deepEqual(plain(columnOptions.definitions.map((column) => column.id)), [
  "name",
  "raw",
  "15",
  "source",
]);
vm.runInContext(
  `
    controller.deactivate();
    const otherHost = document.createElement("section");
    document.body.append(otherHost);
    const otherCatalogue = {
      ...catalogue,
      defaultScope: {
        ...catalogue.defaultScope,
        environmentKey: "partial-env",
      },
    };
    const other = GuideProcessingAtlas.mount({
      host: otherHost,
      id: "other-atlas",
      title: "图鉴",
      catalogue: otherCatalogue,
      page: { isActive: () => active },
      getPreferences: () => preferences,
      getProjection: () =>
        GuideProcessingAtlasState.project(
          otherCatalogue,
          [row],
          preferences,
        ),
      commit(next) {
        preferences = GuideProcessingAtlasState.patch(
          full,
          preferences,
          next,
        );
        other.refresh();
      },
    });
    other.refresh();
  `,
  w,
);
assert.equal(state().contextId, JSON.stringify(["partial-env", "roe"]));
assert.deepEqual(
  state().visibleColumns.matrix,
  ["name", "raw", "15", "source"],
  "A real environment change resets the current matrix without needing a filter action",
);
assert.deepEqual(state().filters.sources, ["V", "AM"]);
vm.runInContext("other.deactivate();controller.refresh()", w);
assert.equal(state().contextId, JSON.stringify(["effective-env", "roe"]));
assert.deepEqual(state().columns.matrix.slice(0, 3), ["name", "raw", "15"]);
assert.deepEqual(state().filters.sources, ["V", "AM"]);
vm.runInContext("other.dispose()", w);
vm.runInContext(
  `
    atlasRows = Array.from({ length: 85 }, (_, index) => ({
      ...row,
      id: "native:row:" + index,
      inputIdentity: "native:input:" + index,
    }));
    preferences = GuideProcessingAtlasState.patch(full, preferences, {
      view: "routes",
      filters: { bestOnly: false, search: "" },
    });
    controller.refresh();
  `,
  w,
);
const pagedTable = doc.getElementById("test-atlas-routes");
const pagedHead = pagedTable.tHead.rows[0];
const pager = doc.querySelector(
  '[data-guide-table-pagination="test-atlas-routes"]',
);
assert.equal(pagedTable.tBodies[0].rows.length, 40);
pager.querySelectorAll("button")[1].click();
assert.equal(pagedTable.tBodies[0].rows.length, 40);
const pageFirst = pagedTable.tBodies[0].rows[0].dataset.recordId;
columnOptions.onSettings({
  visible: state().visibleColumns.routes.filter((id) => id !== "recipe"),
});
assert.equal(doc.getElementById("test-atlas-routes"), pagedTable);
assert.equal(pagedTable.tHead.rows[0], pagedHead);
assert.equal(
  pagedTable.tBodies[0].rows[0].dataset.recordId,
  pageFirst,
  "Changing columns keeps the current result page",
);
vm.runInContext("controller.deactivate();controller.refresh()", w);
assert.equal(
  pagedTable.tBodies[0].rows[0].dataset.recordId,
  pageFirst,
  "A cached atlas retains its current page",
);
const filter = doc.querySelector("[data-atlas-search]");
filter.value = "鱼卵";
filter.dispatchEvent({ type: "input" });
assert.notEqual(
  pagedTable.tBodies[0].rows[0].dataset.recordId,
  pageFirst,
  "Editing the query resets the result page",
);
vm.runInContext(
  `
  active = false;
  controller.refresh();
  controller.dispose();
`,
  w,
);
assert.equal(doc.getElementById("test-atlas").children.length, 0);
assert.equal(doc.getElementById("test-atlas-detail"), null);
console.log(
  "PASS processing device View: effective commits, selected headers, " +
    "shared current visibility actions, same-scope lifecycle and type " +
    "defaults",
);

// Crop comparison has actual selected semantic columns, rather than inactive
// full-catalogue settings which merely toggle invisible headers.
const product = (name) =>
  "<script>" +
  fs.readFileSync(path.resolve(__dirname, "../../web/pc", name), "utf8") +
  "</script>";
const ids = ["name", "raw", "12", "15", "best", "acquisition"];
const cells = (tag) =>
  ids
    .map(
      (id) =>
        "<" + tag + ' data-column-id="' + id + '">' + id + "</" + tag + ">",
    )
    .join("");
const setup = `
  const catalogue = {
    profile: "vanilla",
    sources: [],
    kinds: [],
    produceTypes: [],
    plants: [],
    devices: [
      {
        id: "raw",
        name: "直卖",
        label: "直卖",
        chain: false,
        machines: [],
      },
      {
        id: "12",
        name: "酒桶",
        label: "酒桶",
        chain: false,
        machines: ["12"],
      },
      {
        id: "15",
        name: "罐头瓶",
        label: "罐头瓶",
        chain: false,
        machines: ["15"],
      },
    ],
    fertilizers: [{ id: "none", name: "无" }],
  };
  window.GuideCropInput = GuideEffectiveInput.define(
    GuideEffectiveInput.create({
      environment: "vanilla",
      contentPacks: [],
    }),
    {
      catalogue,
      methods: {
        selectionDevices: catalogue.devices,
        fertilizers: catalogue.fertilizers,
      },
    },
  );
  window.GuideConditionRuntime = {
    embedded: true,
    current: () => GuideConditions.defaults(),
    onChange: () => () => {},
  };
  window.CropApplication = {
    create: () => ({
      query: ({ preferences }) => ({
        selectedDeviceIds: catalogue.devices
          .filter((device) => preferences.devices[device.id])
          .map((device) => device.id),
        usedDeviceIds: ["12"],
      }),
      dispose() {},
    }),
  };
  window.columnMounts = [];
  window.initSemanticTableColumns = (options) => {
    columnMounts.push(options);
    return { refresh() {}, close() {}, dispose() {} };
  };
`;
const cropApp = environment(
  '<html data-app-kind="planting"><body><main>' +
    '<section data-season="spring"><div class="scroll">' +
    '<table id="comparison" data-column-group="comparison"><colgroup>' +
    ids.map((id) => '<col data-column-id="' + id + '">').join("") +
    "</colgroup><thead><tr>" +
    cells("th") +
    '</tr></thead><tbody><tr data-plant-id="native:seed">' +
    cells("td") +
    "</tr></tbody></table></div></section></main>" +
    [
      "ui/semantic-columns.js",
      "../../.build/pc/browser-runtime/professions.js",
      "contracts/global-conditions.js",
      "contracts/effective-input.js",
      "platform/page-lifecycle.js",
      "features/crops/columns.js",
      "features/crops/planting-state.js",
      "features/crops/storage.js",
    ]
      .map(product)
      .join("") +
    "<script>" +
    setup +
    "</script>" +
    product("features/crops/runtime.js") +
    "</body></html>",
  new Map(),
  { bubbleClicks: true },
);
const cw = cropApp.context;
const table = cropApp.doc.getElementById("comparison");
vm.runInContext(
  `
    GuidePageEntry.prepare();
    CropPage.init();
    CropPage.activate({ view: "planting", season: "spring" });
  `,
  cw,
);
const tableIds = () =>
  [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId);
const originalHeader = table.querySelector('th[data-column-id="15"]');
const originalCell = table.querySelector('td[data-column-id="15"]');
assert.deepEqual(tableIds(), ids);
vm.runInContext('CropPage.commit({devices:{"15":false}})', cw);
assert.deepEqual(
  tableIds(),
  ids.filter((id) => id !== "15"),
);
assert.equal(table.querySelector('td[data-column-id="15"]'), null);
assert.deepEqual(
  plain(cw.columnMounts.at(-1).definitions.map((column) => column.id)),
  ids.filter((id) => id !== "15"),
);
assert.equal(
  cw.CropPage.cellMap(table.tBodies[0].rows[0]).get("15"),
  originalCell,
  "View cache keeps the detached native cell",
);
vm.runInContext(
  `
    CropPage.setTableSettings("comparison", {
      order: ["name", "best", "12", "raw", "acquisition"],
      visible: ["name", "12", "best"],
    });
  `,
  cw,
);
assert(
  cw.CropPage.preferences().columns.comparison.includes("15"),
  "A current-scope order change preserves unselected state IDs",
);
vm.runInContext('CropPage.commit({devices:{"15":true}})', cw);
assert.equal(table.querySelector('th[data-column-id="15"]'), originalHeader);
assert.equal(table.querySelector('td[data-column-id="15"]'), originalCell);
assert.equal(new Set(tableIds()).size, ids.length);
assert.deepEqual(new Set(tableIds()), new Set(ids));
assert.equal(table.querySelectorAll("colgroup > col").length, ids.length);
assert(cw.CropPage.preferences().visibleColumns.comparison.includes("15"));
vm.runInContext('CropPage.commit({devices:{"12":false,"15":false}})', cw);
assert.deepEqual(
  new Set(tableIds()),
  new Set(["name", "raw", "best", "acquisition"]),
);
assert.equal(table.tBodies[0].rows[0].cells.length, 4);
assert.equal(table.querySelectorAll("colgroup > col").length, 4);
assert.deepEqual(
  plain(cw.columnMounts.at(-1).settingsActions.map((action) => action.id)),
  ["show-selected-devices", "hide-unused-devices"],
);
vm.runInContext("CropPage.dispose()", cw);
console.log(
  "PASS crop device View: actual selected header/body/colgroup/settings " +
    "scope, stable cached cells, selection restoration and unselected " +
    "preference preservation",
);
