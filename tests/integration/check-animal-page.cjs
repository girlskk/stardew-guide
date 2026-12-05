// Complete unchanged product scripts in public DOM fixtures; browser layout is
// accepted separately against the actual candidate in Windows Chrome.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const root = path.resolve(__dirname, "../..");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");
const args = process.argv.slice(2);
const candidate = args.includes("--candidate")
  ? args[args.indexOf("--candidate") + 1]
  : null;
const egg = { name: "鸡蛋", price: 50, category: -5, rancherEligible: true };
const chicken = {
  id: "White Chicken",
  name: "白鸡",
  pack: "原版",
  House: "Coop",
  DaysToProduce: 1,
  FriendshipForFasterProduce: -1,
  ProfessionForFasterProduce: -1,
  ProduceItemIds: [{ ItemId: "176" }],
  DeluxeProduceItemIds: [],
  GrassEatAmount: 1,
  CanEatGoldenCrackers: true,
  buy: 800,
  DaysToMature: 3,
  building: "鸡舍",
  obtain: "购买",
  acquisition: {
    methodLabel: "购买",
    requiredBuildingId: "Coop",
    buildingLabel: "鸡舍",
  },
};
const fixture = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  profile: "vanilla",
  animals: [chicken],
  products: [{ id: "176", name: "鸡蛋", animalIds: ["White Chicken"] }],
  objects: {
    176: egg,
    306: { name: "蛋黄酱", price: 190, category: -26 },
    766: { name: "史莱姆", price: 5 },
    557: { name: "石化史莱姆", price: 120 },
    680: { name: "绿蛋", price: 1000 },
    413: { name: "蓝蛋", price: 1750 },
    437: { name: "红蛋", price: 2500 },
    439: { name: "紫蛋", price: 5000 },
  },
  machines: { mayo: "蛋黄酱机" },
  routes: {
    176: {
      0: [
        {
          machines: ["mayo"],
          path: "蛋黄酱",
          output: "306",
          price: 190,
          quality: 0,
          preserve: null,
          amount: 1,
          fuels: [],
          work: 0.5,
          steps: [
            {
              machine: "mayo",
              rule: "Egg",
              input: 1,
              count: 1,
              days: 0.5,
              preserve: null,
            },
          ],
        },
      ],
    },
  },
  sources: [],
  provenance: {},
};
chicken.contentPack = "V";
fixture.products[0].contentPack = "V";
fixture.machinePacks = { mayo: "V" };
for (const object of Object.values(fixture.objects)) {
  object.contentPack = "V";
}
fixture.routes["176"]["0"][0].contentPacks = [];
function smallPage(data = fixture) {
  const slots = {
    profile: data.profile,
    theme_style: source("web/pc/ui/tokens.css"),
    animal_style:
      source("web/pc/features/animals/report.css") +
      source("web/pc/ui/processing-atlas.css"),
    head_assets:
      "<script>" +
      source("web/pc/ui/dialog-chrome.js") +
      "</script><script>" +
      source("web/pc/ui/table-toolbar.js") +
      "</script><script>" +
      source("web/pc/ui/table-pagination.js") +
      "</script><script>" +
      source("web/pc/ui/search-text.js") +
      "</script><script>" +
      source("web/pc/contracts/effective-input.js") +
      "</script><script>" +
      source("web/pc/shell/page-startup.js") +
      "</script><script>" +
      source("web/pc/platform/report-visibility.js") +
      "</script><script>" +
      source("web/pc/ui/device-picker.js") +
      "</script><script>" +
      source("web/pc/ui/presentation.js") +
      "</script>",
    global_assets:
      "<script>" +
      source(".build/pc/browser-runtime/professions.js") +
      "\n" +
      source("web/pc/contracts/global-conditions.js") +
      `
        window.GUIDE_CONDITION_CONTEXT = {
          mode: "embedded",
          profile: "vanilla",
          susan: false,
        };
      ` +
      source("web/pc/shell/conditions-runtime.js") +
      "</script>",
    help:
      '<section id="guide-data-info" data-role="guide-help" data-guide-help-domain="animals" aria-label="数据说明">' +
      '<div class="guide-help-intro"><p>Explicit fixture priorities</p></div>' +
      '<details data-help-topic="sources" data-help-section="reference" ' +
      'data-help-label="来源" data-help-description="独立夹具来源">' +
      '<summary>数据来源与核实记录</summary><div id="animal-snapshot" class="card">' +
      '独立动物规则夹具；公共规划，不读取存档。</div><div id="animal-sources"><h3>数据来源</h3><p>' +
      "Explicit one-chicken fixture</p></div></details></section>",
    data: JSON.stringify(data),
    model: [
      source("web/pc/features/items/model.js"),
      source("web/pc/features/items/descriptor.js"),
      source("web/pc/ui/semantic-columns.js"),
      source("web/pc/platform/page-lifecycle.js"),
      source("web/pc/ui/column-order.js"),
      source("web/pc/ui/processing-atlas-state.js"),
      source("web/pc/features/animals/content-model.js"),
      source("web/core/domains/animals/planning.js"),
      ...[
        "presenter",
        "processing-model",
        "state",
        "application",
        "storage",
      ].map((name) => source("web/pc/features/animals/" + name + ".js")),
      source("web/pc/ui/processing-atlas-view.js"),
    ].join("\n"),
    ui: source("web/pc/features/animals/view.js"),
    body_end: "",
  };
  return source(
    "pipeline/src/stardew_guide/render/templates/animals.html",
  ).replace(/\$\{([a-z_]+)\}/g, (_, key) => {
    assert(Object.hasOwn(slots, key), "Declared animal fixture slot " + key);
    return slots[key];
  });
}
const pages = candidate
  ? Object.entries(readHandbook(path.resolve(candidate)).profiles).map(
      ([scenario, bundle]) => [
        scenario,
        bundle.pages?.animals || bundle.animals,
      ],
    )
  : [["fixture", smallPage()]];
for (const [scenario, html] of pages) {
  assert.equal(typeof html, "string", "Actual animal page " + scenario);
  const storage = new Map([
    [
      "stardew-animal-domain-v3-" +
        (scenario === "vanilla" || scenario === "fixture"
          ? "vanilla"
          : "modded"),
      JSON.stringify({ days: 7, devices: [], artisan: true }),
    ],
  ]);
  const stats = { created: 0, storageWrites: 0, writtenKeys: [] };
  const env = environment(html, storage, {
    skipAutowidth: true,
    bubbleClicks: true,
    stats,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  const w = env.context.window;
  const doc = env.doc;
  const api = w.GuidePage;
  assert(api, "Public lifecycle is present");
  assert.equal(api.init(), true);
  assert.equal(api.isActive(), false);
  assert.equal(
    stats.storageWrites,
    0,
    "Initialization does not save or migrate",
  );
  env.route("farming");
  assert.equal(api.isActive(), true);
  assert.equal(doc.getElementById("days").value, "28");
  assert(doc.querySelectorAll("#animal-table tbody tr").length > 0);
  const equipmentHeader = doc.querySelector(
    '#animal-table th[data-column-id="equipment"]',
  );
  assert(equipmentHeader);
  assert(equipmentHeader.textContent.includes("择优设备"));
  assert.equal(equipmentHeader.dataset.sortKind, "text");
  assert.equal(equipmentHeader.hidden, false);
  for (const record of api.query("farming").records) {
    const row = [...doc.querySelectorAll("#animal-table tbody tr")].find(
      (row) => row.dataset.recordId === record.id,
    );
    const cell = row.querySelector('[data-column-id="equipment"]');
    assert.equal(cell.textContent, record.display.equipment);
    assert.equal(cell.dataset.sortValue, record.display.equipment);
    assert(
      Object.hasOwn(record, "equipmentStatus") &&
        Array.isArray(record.equipmentGroups),
    );
  }
  assert.equal(
    doc.getElementById("positive"),
    null,
    "Retired gain-only checkbox is removed rather than hidden",
  );
  assert.equal(
    api.storageKey,
    "stardew-guide-animals-v10:" +
      (scenario === "vanilla" || scenario === "fixture" ? "vanilla" : "modded"),
  );
  const toolbar = doc.getElementById("animal-toolbar");
  const filterGroup = toolbar.querySelector(
    '[data-guide-control-group="filters"]',
  );
  const planningGroup = toolbar.querySelector(
    '[data-guide-control-group="planning"]',
  );
  assert(filterGroup && planningGroup);
  assert.equal(filterGroup.getAttribute("aria-label"), "筛选条件");
  assert.equal(planningGroup.getAttribute("aria-label"), "规划参数");
  for (const id of [
    "farming-source-picker",
    "house",
    "product-quality",
    "animal-search",
    "product-search",
  ]) {
    assert.equal(
      doc.getElementById(id).closest("[data-guide-control-group]"),
      filterGroup,
    );
  }
  for (const id of [
    "animal-device-picker",
    "days",
    "friendship",
    "foragingLevel",
  ]) {
    assert.equal(
      doc.getElementById(id).closest("[data-guide-control-group]"),
      planningGroup,
    );
  }
  assert.equal(doc.getElementById("animal-clear-filter"), null);
  assert.equal(doc.getElementById("slime-clear-filter"), null);
  const plannedDevice = doc.getElementById("animal-device-picker");
  const deviceSummary = plannedDevice.querySelector("summary");
  const deviceValue = deviceSummary.querySelector("[data-device-picker-value]");
  assert(plannedDevice.classList.contains("device-picker-field"));
  assert.equal(
    deviceSummary.querySelector(".device-picker-field-label")?.textContent,
    "设备",
  );
  assert(deviceValue?.classList.contains("device-picker-field-value"));
  assert(
    !deviceValue.textContent.includes("设备"),
    "Planned equipment has an external label and a value-only box",
  );
  assert.equal(deviceSummary.children.length, 2);
  const sourcePicker = doc.getElementById("farming-source-picker");
  const initialAnimalIds = [
    ...doc.querySelectorAll("#animal-table tbody tr"),
  ].map((row) => row.dataset.recordId);
  assert(sourcePicker.classList.contains("device-picker-filter"));
  assert(
    !sourcePicker.classList.contains("device-picker-field"),
    "Existing source picker keeps its explicit filter variation",
  );
  sourcePicker.querySelector('[data-device-picker-action="none"]').click();
  assert.equal(doc.querySelectorAll("#animal-table tbody tr").length, 0);
  assert.equal(doc.getElementById("animal-empty").hidden, false);
  assert.deepEqual(
    JSON.parse(storage.get(api.storageKey)).filters.farmingSources,
    [],
  );
  env.route("products");
  assert(
    doc.querySelectorAll("#product-table tbody tr").length > 0,
    "Each table has its own legal source selection",
  );
  env.route("farming");
  assert.equal(
    doc.querySelectorAll("#animal-table tbody tr").length,
    0,
    "An empty legal source choice survives route restoration",
  );
  sourcePicker.querySelector('[data-device-picker-action="all"]').click();
  assert.deepEqual(
    [...doc.querySelectorAll("#animal-table tbody tr")].map(
      (row) => row.dataset.recordId,
    ),
    initialAnimalIds,
  );
  assert.equal(
    doc.querySelectorAll("#animal-toolbar").length,
    1,
    "Farming and products share one toolbar",
  );
  assert.equal(doc.getElementById("animal-planning-picker").hidden, false);
  assert.equal(doc.getElementById("animal-pig-picker").hidden, false);
  assert.equal(doc.getElementById("foragingLevel").value, "10");
  const created = stats.created;
  env.route("farming");
  assert.equal(
    stats.created,
    created,
    "Same route does not rebuild tables or register twice",
  );
  const farmingTable = doc.getElementById("animal-table");
  const firstRow = farmingTable.tBodies[0].rows[0];
  const netHeader = farmingTable.querySelector('th[data-column-id="net"]');
  const netSorter = netHeader.querySelector(".sort-button");
  assert.equal(
    farmingTable.querySelector(".column-drag-handle"),
    null,
    "Animal tables expose column order only through table settings",
  );
  const originalColumnIds = [...farmingTable.tHead.rows[0].cells].map(
    (cell) => cell.dataset.columnId,
  );
  Object.getPrototypeOf(doc.createElement("div")).getBoundingClientRect =
    () => ({
      left: 24,
      right: 120,
      top: 24,
      bottom: 52,
      width: 96,
      height: 28,
    });
  const settingsTrigger = doc.querySelector(
    '[data-guide-table-settings="animal-table"]',
  );
  settingsTrigger.click();
  const columnPicker = settingsTrigger.parentElement;
  for (let index = 0; index < 2; index++) {
    columnPicker
      .querySelector(
        '[data-guide-column-move="up"][data-guide-column-id="net"]',
      )
      .click();
  }
  const retainedColumnMove = columnPicker.querySelector(
    '[data-guide-column-move="up"][data-guide-column-id="net"]',
  );
  const movedColumns = JSON.parse(storage.get(api.storageKey)).columns.farming;
  assert.notDeepEqual(movedColumns, originalColumnIds);
  assert.equal(movedColumns[0], "name");
  assert.equal(
    farmingTable.tBodies[0].rows[0],
    firstRow,
    "Column movement retains the actual data row",
  );
  assert.equal(
    netHeader.querySelector(".sort-button"),
    netSorter,
    "Consecutive settings moves retain the current sort control",
  );
  columnPicker.open = false;
  for (const row of farmingTable.rows) {
    assert.deepEqual(
      [...row.cells].map((cell) => cell.dataset.columnId),
      movedColumns,
      "Headers and body cells use the same explicit identities",
    );
  }
  netHeader.querySelector(".sort-button").textContent =
    "A translated money title";
  netHeader.querySelector(".sort-button").click();
  assert.equal(
    JSON.parse(storage.get(api.storageKey)).sorts.farming[0],
    "net",
    "Titles never define the sort field",
  );
  assert(
    [...farmingTable.tBodies[0].rows].includes(firstRow),
    "A numeric sort reuses row nodes",
  );
  const sortedRows = [...farmingTable.tBodies[0].rows];
  env.route("products");
  env.route("farming");
  assert.deepEqual(
    [...farmingTable.tBodies[0].rows],
    sortedRows,
    "An unchanged cached view preserves actual rows and order",
  );
  assert.equal(netHeader.querySelector(".sort-button"), netSorter);
  env.change(doc.getElementById("days"), "7.9");
  assert.equal(doc.getElementById("days").value, "7");
  assert.equal(doc.getElementById("hayDays").value, "7");
  assert.equal(doc.getElementById("pigForageDaysPerSeason").value, "17.3");
  assert.equal(doc.getElementById("pigDays"), null);
  assert.equal(doc.getElementById("season"), null);
  const saved = JSON.parse(storage.get(api.storageKey));
  assert.equal(saved.schemaVersion, 10);
  assert.equal(saved.planning.days, 7);
  assert.equal(saved.planning.hayDays, 7);
  assert.equal(saved.artisan, undefined);
  assert.equal(
    saved.professions,
    undefined,
    "Domain storage cannot own global choices",
  );
  if (scenario === "fixture") {
    env.change(doc.getElementById("days"), "28");
    env.change(doc.getElementById("hayDays"), "28");
    env.change(doc.getElementById("quality"), "0");
    const row = doc.querySelector("#animal-table tbody tr");
    assert.equal(
      Number(row.querySelector('[data-animal-field="raw"]').dataset.sortValue),
      0,
      "28 ordinary eggs at 50 g minus 28 hay at 50 g",
    );
    assert.equal(
      Number(row.querySelector('[data-animal-field="net"]').dataset.sortValue),
      3920,
      "28 mayonnaise at 190 g minus hay",
    );
    assert.equal(
      Number(
        row.querySelector('[data-animal-field="daily"]').dataset.sortValue,
      ),
      140,
    );
  }
  const writes = stats.storageWrites;
  api.deactivate();
  env.change(doc.getElementById("days"), "14");
  assert.equal(
    stats.storageWrites,
    writes,
    "Inactive control event cannot write",
  );
  w.frameElement = { hidden: true };
  const inactiveCreated = stats.created;
  env.route("farming");
  assert.equal(
    api.isActive(),
    false,
    "A queued parent route cannot reactivate a hidden iframe",
  );
  assert.equal(api.activate({ view: "products" }), false);
  assert.equal(
    stats.created,
    inactiveCreated,
    "Hidden late activation cannot draw",
  );
  w.frameElement.hidden = false;
  const C = w.GuideConditions;
  const conditions = C.selectProfession(
    C.selectProfession(C.defaults(), "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  conditions.revision = 8;
  api.updateConditions(conditions);
  assert.equal(
    stats.storageWrites,
    writes,
    "Global refresh never saves domain preference",
  );
  const priorCreated = stats.created;
  api.updateConditions({ ...conditions, revision: 9 });
  assert.equal(stats.created, priorCreated, "Inactive update does not render");
  const current = JSON.parse(storage.get(api.storageKey));
  current.planning.days = 21;
  storage.set(api.storageKey, JSON.stringify(current));
  api.activate({ view: "farming", conditions: { ...conditions, revision: 9 } });
  assert.equal(doc.getElementById("days").value, "21");
  // Complete current page scripts must keep known session conditions when I/O
  // starts failing after a successful read, including status-only activations.
  const local = w.localStorage || env.context.localStorage;
  const getItem = local.getItem;
  const setItem = local.setItem;
  const readStatus = doc.getElementById("animal-read-status");
  const saveStatus = doc.getElementById("animal-save-status");
  assert(readStatus && saveStatus);
  assert.equal(readStatus.hidden, true);
  local.getItem = (key) => {
    if (key === api.storageKey) {
      throw Error("later read rejected");
    }
    return getItem(key);
  };
  const beforeStatusOnly = stats.created;
  api.activate({ view: "farming" });
  assert.equal(
    readStatus.hidden,
    false,
    "A same-value activation still reports a new read error",
  );
  assert.equal(
    stats.created,
    beforeStatusOnly,
    "A status-only change does not rebuild tables",
  );
  local.getItem = getItem;
  api.activate({ view: "farming" });
  assert.equal(
    readStatus.hidden,
    true,
    "A recovered same-value activation clears only the read error",
  );
  assert.equal(stats.created, beforeStatusOnly);
  const beforeFailure = JSON.parse(storage.get(api.storageKey));
  beforeFailure.filters.house = "Coop";
  beforeFailure.devices = Object.fromEntries(
    Object.keys(beforeFailure.devices).map((id) => [id, false]),
  );
  storage.set(api.storageKey, JSON.stringify(beforeFailure));
  api.deactivate();
  api.activate({ view: "farming" });
  local.getItem = (key) => {
    if (key === api.storageKey) {
      throw Error("later read rejected");
    }
    return getItem(key);
  };
  api.deactivate();
  api.activate({ view: "farming" });
  assert.equal(doc.getElementById("days").value, "21");
  assert.equal(doc.getElementById("house").value, "Coop");
  assert.equal(
    [...doc.querySelectorAll(".animal-device")].filter((input) => input.checked)
      .length,
    0,
  );
  assert.equal(readStatus.hidden, false);
  env.change(doc.getElementById("friendship"), "500");
  let savedAfterFailure = JSON.parse(storage.get(api.storageKey));
  assert.equal(savedAfterFailure.planning.days, 21);
  assert.equal(savedAfterFailure.filters.house, "Coop");
  assert(
    Object.values(savedAfterFailure.devices).every(
      (checked) => checked === false,
    ),
    "Editing another setting preserves the device choice after failed read",
  );
  assert.equal(saveStatus.hidden, true);
  local.setItem = (key, value) => {
    if (key === api.storageKey) {
      throw Error("write rejected");
    }
    return setItem(key, value);
  };
  env.change(doc.getElementById("hayDays"), "5");
  assert.equal(readStatus.hidden, false);
  assert.equal(
    saveStatus.hidden,
    false,
    "Read and write failure feedback can coexist",
  );
  api.deactivate();
  api.activate({ view: "farming" });
  assert.equal(doc.getElementById("days").value, "21");
  assert.equal(doc.getElementById("hayDays").value, "5");
  assert.equal(doc.getElementById("house").value, "Coop");
  local.getItem = getItem;
  local.setItem = setItem;
  env.change(doc.getElementById("friendship"), "600");
  assert.equal(
    saveStatus.hidden,
    true,
    "A successful write clears the save failure",
  );
  const external = JSON.parse(storage.get(api.storageKey));
  external.planning.days = 14;
  storage.set(api.storageKey, JSON.stringify(external));
  api.deactivate();
  api.activate({ view: "farming" });
  assert.equal(doc.getElementById("days").value, "14");
  assert.equal(
    readStatus.hidden,
    true,
    "Recovered reading consumes a new external value and clears feedback",
  );
  storage.set(api.storageKey, JSON.stringify(current));
  api.deactivate();
  api.activate({ view: "farming" });
  assert.equal(doc.getElementById("days").value, "21");
  env.route("products");
  assert.equal(doc.getElementById("animal-products").hidden, false);
  assert(doc.querySelectorAll("#product-table tbody tr").length > 0);
  assert.equal(doc.getElementById("animal-farming").hidden, true);
  assert.equal(
    doc.getElementById("house").closest("#animal-toolbar") !== null,
    true,
    "Building selection belongs to the shared toolbar",
  );
  assert.equal(
    doc.getElementById("house").closest("#farming-controls"),
    null,
    "Building filter is not scoped to the farming view",
  );
  if (scenario === "fixture") {
    env.change(doc.getElementById("house"), "Barn");
    assert.equal(doc.querySelectorAll("#product-table tbody tr").length, 0);
    assert.equal(doc.getElementById("product-empty").hidden, false);
    env.route("farming");
    assert.equal(doc.getElementById("house").value, "Barn");
    assert.equal(doc.querySelectorAll("#animal-table tbody tr").length, 0);
    env.change(doc.getElementById("house"), "Coop");
    assert.equal(doc.querySelectorAll("#animal-table tbody tr").length, 1);
    env.route("products");
    assert.equal(doc.getElementById("house").value, "Coop");
    assert.equal(doc.querySelectorAll("#product-table tbody tr").length, 2);
    env.change(doc.getElementById("house"), "all");
  }
  assert.equal(doc.getElementById("animal-planning-picker").hidden, true);
  assert.equal(doc.getElementById("animal-pig-picker").hidden, true);
  assert.equal(
    doc.getElementById("animal-toolbar").hidden,
    false,
    "Only relevant animal settings hide on products; the same toolbar and devices stay",
  );
  const selectedRow = doc.querySelector("#product-table tbody tr");
  const selectedId = selectedRow.dataset.recordId;
  selectedRow.click();
  assert(selectedRow.classList.contains("selected"));
  const selectedConditions = { ...conditions, revision: 10 };
  env.message({
    type: "stardew-conditions",
    schemaVersion: 1,
    revision: 10,
    conditions: selectedConditions,
  });
  assert.equal(
    [...doc.querySelectorAll("#product-table tbody tr")]
      .find((row) => row.dataset.recordId === selectedId)
      .classList.contains("selected"),
    true,
    "Selected record survives a price/condition redraw",
  );
  const noMatch = doc.getElementById("product-search");
  noMatch.value = "no-match-record-xyz";
  noMatch.dispatchEvent({ type: "input" });
  assert.equal(doc.getElementById("product-empty").hidden, false);
  noMatch.value = "";
  noMatch.dispatchEvent({ type: "input" });
  assert.equal(
    doc.getElementById("product-empty").hidden,
    true,
    "Empty search restores the current routes",
  );
  assert.equal(
    api.activate({ view: "retired" }),
    false,
    "Unknown route cannot blank the animal view",
  );
  assert.equal(
    doc.getElementById("animal-reset"),
    null,
    "The whole-domain reset entry is removed",
  );
  const reset = doc.getElementById("animal-reset-filters");
  assert.equal(reset.closest("[data-guide-control-group]"), filterGroup);
  assert.equal(reset.textContent, "重置");
  assert.equal(reset.dataset.guideFilterReset, "animals:query");
  const beforeClear = JSON.parse(JSON.stringify(api.current().preferences));
  api.change({
    filters: { house: "Coop", productSearch: "no-match-before-clear" },
  });
  reset.click();
  const afterClear = JSON.parse(JSON.stringify(api.current().preferences));
  assert.equal(afterClear.filters.house, "all");
  assert.equal(afterClear.filters.productSearch, "");
  for (const field of ["planning", "sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(
      afterClear[field],
      beforeClear[field],
      "Resetting current filters preserves " + field,
    );
  }
  assert.deepEqual(
    afterClear.devices,
    beforeClear.devices,
    "Filtering preserves shared planned devices",
  );
  assert.equal(
    w.GuideConditionRuntime.current().professions.farming.level10,
    "4",
    "Clearing filters preserves the current global profession",
  );
  env.route("slime");
  const slime = doc.getElementById("slime-eggs");
  const slimeRows = [...slime.tBodies[0].rows];
  assert.equal(slimeRows.length, 5);
  assert.equal(
    new Set(slimeRows.map((row) => row.dataset.recordId)).size,
    5,
    "Slime rows use explicit item identities plus one expected-value identity",
  );
  assert.equal(slimeRows.at(-1).dataset.recordId, "slime-egg:expected");
  const slimeSources = doc.getElementById("slime-source-picker");
  const slimeSearch = doc.getElementById("slime-search");
  const slimeControls = doc.getElementById("animal-slime-toolbar");
  const slimeFilterGroup = slimeControls.querySelector(
    '[data-guide-control-group="filters"]',
  );
  const slimePlanningGroup = slimeControls.querySelector(
    '[data-guide-control-group="planning"]',
  );
  assert.equal(
    slimeSources.closest("[data-guide-control-group]"),
    slimeFilterGroup,
  );
  assert.equal(
    slimeSearch.closest("[data-guide-control-group]"),
    slimeFilterGroup,
  );
  for (const id of ["slimes", "water", "slime-days"]) {
    assert.equal(
      doc.getElementById(id).closest("[data-guide-control-group]"),
      slimePlanningGroup,
    );
  }
  const slimeReset = doc.getElementById("slime-reset-filters");
  assert.equal(
    slimeReset.closest("[data-guide-control-group]"),
    slimeFilterGroup,
  );
  assert.equal(slimeReset.textContent, "重置");
  assert.equal(slimeReset.dataset.guideFilterReset, "animals:slime");
  const originalEggValues = slimeRows.map((row) => row.textContent);
  slimeSources.querySelector('[data-device-picker-action="none"]').click();
  assert.equal(slime.tBodies[0].rows.length, 0);
  assert.equal(doc.getElementById("slime-empty").hidden, false);
  slimeSources.querySelector('[data-device-picker-action="all"]').click();
  assert.deepEqual(
    [...slime.tBodies[0].rows].map((row) => row.textContent),
    originalEggValues,
  );
  slimeSearch.value = "__no_such_egg__";
  slimeSearch.dispatchEvent({ type: "input" });
  assert.equal(slime.tBodies[0].rows.length, 0);
  slimeSearch.value = "";
  slimeSearch.dispatchEvent({ type: "input" });
  assert.deepEqual(
    [...slime.tBodies[0].rows],
    slimeRows,
    "Source/text filtering preserves cached current egg row nodes and values",
  );
  const probability = slime.querySelector(
    'th[data-column-id="probability"] .sort-button',
  );
  probability.click();
  assert.equal(
    slime.tBodies[0].rows[4].dataset.recordId,
    "slime-egg:expected",
    "The weighted summary stays after individual outcomes in either sort direction",
  );
  assert(
    slime.tBodies[0].rows[0]
      .querySelector('[data-column-id="probability"]')
      .textContent.endsWith("%"),
  );
  const slimeFirst = slime.tBodies[0].rows[0];
  env.route("farming");
  env.route("slime");
  assert.equal(
    slime.tBodies[0].rows[0],
    slimeFirst,
    "Slime cached rows are reused too",
  );
  const cards = () =>
    [...doc.querySelectorAll("#slime-cards .card")].map((card) => [
      card.querySelector("strong").textContent,
      card.querySelector("small").textContent,
    ]);
  const initialCards = cards();
  env.change(doc.getElementById("slime-days"), "7");
  const sevenDayCards = cards();
  assert.equal(
    sevenDayCards[1][0],
    initialCards[1][0],
    "Changing the period preserves daily income",
  );
  assert.match(sevenDayCards[1][1], /^7天 /);
  assert.notEqual(
    sevenDayCards[5][0],
    initialCards[5][0],
    "The same cached slime view recalculates its period total",
  );
  assert.equal(
    slime.tBodies[0].rows[0],
    slimeFirst,
    "Period changes preserve stable outcome row nodes",
  );
  env.route("products");
  env.route("slime");
  assert.deepEqual(
    cards(),
    sevenDayCards,
    "Returning to slime preserves the valid current period",
  );
  env.change(doc.getElementById("slime-days"), "28");
  assert.deepEqual(
    cards(),
    initialCards,
    "Restoring the original period consumes the matching numerical projection",
  );
  api.dispose();
  assert.equal(api.isDisposed(), true);
  const endedWrites = stats.storageWrites;
  const endedCreated = stats.created;
  env.change(doc.getElementById("days"), "10");
  env.route("farming");
  api.updateConditions({ ...conditions, revision: 10 });
  assert.equal(stats.storageWrites, endedWrites);
  assert.equal(
    stats.created,
    endedCreated,
    "Disposed DOM callbacks and delayed messages do not work",
  );
  retainedColumnMove.click();
  probability.click();
  slimeFirst.click();
  reset.click();
  assert.equal(
    stats.storageWrites,
    endedWrites,
    "Released sort/column/row/reset references cannot save or reactivate",
  );
  assert.equal(stats.created, endedCreated);
  assert.deepEqual(
    stats.writtenKeys
      .filter((key) => key !== api.storageKey)
      .filter((key) => key.includes("animal-domain-v3")),
    [],
    "Old key is never written",
  );
}
if (!candidate) {
  const storage = new Map();
  const env = environment(smallPage(), storage, {
    skipAutowidth: true,
    bubbleClicks: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  const doc = env.doc;
  const api = env.context.window.GuidePage;
  env.route("farming");
  env.change(doc.getElementById("days"), "7");
  assert.equal(api.current().preferences.planning.days, 7);
  assert.equal(api.current().preferences.planning.hayDays, 7);
  assert.equal(
    doc
      .getElementById("animal-reset-filters")
      .closest("[data-guide-control-group]").dataset.guideControlGroup,
    "filters",
  );
  doc.getElementById("devices-none").click();
  assert(
    [...doc.querySelectorAll(".animal-device")].every(
      (input) => !input.checked,
    ),
    "Device selection updates immediately",
  );
  assert(
    Object.values(api.current().preferences.devices).every((value) => !value),
  );
  assert(
    api.query("products").records.every((record) => record.route === null),
  );
  const record = api.query("farming").records[0];
  assert(Array.isArray(record.products));
  assert.equal(typeof record.display.products, "string");
  doc.querySelector("#animal-table .animal-detail-link").click();
  assert(doc.getElementById("animal-detail-dialog").open);
  assert.equal(
    doc.getElementById("animal-detail-title").textContent,
    "白鸡 · 动物详情",
  );
  assert.equal(
    doc.getElementById("animal-detail-dialog").dataset.detailKind,
    "animal",
  );
  assert.equal(
    doc.querySelectorAll(
      '[data-animal-detail-section="products"] [data-product-kind="normal"]',
    ).length,
    1,
  );
  assert.equal(api.lookup("farming", record.id), record);
  const entityBefore = JSON.stringify(api.animalDetail(record.id));
  const entityBody = doc.getElementById("animal-detail-body").textContent;
  api.change({
    planning: { days: 14, friendship: 0 },
    devices: { mayo: false },
    filters: { house: "Barn", farmingSources: [], animalSearch: "no match" },
  });
  assert.equal(JSON.stringify(api.animalDetail(record.id)), entityBefore);
  assert.equal(
    doc.getElementById("animal-detail-body").textContent,
    entityBody,
    "Changing planner and table filters does not replace animal facts with a result row",
  );
  let itemRef;
  let itemOptions;
  env.context.window.GuideItemDetails = {
    deactivate() {},
    dispose() {},
    open(reference, options) {
      itemRef = reference;
      itemOptions = options;
      return true;
    },
  };
  doc.getElementById("animal-detail-dialog").scrollTop = 55;
  doc.querySelector("[data-animal-item-id]").click();
  assert.equal(doc.getElementById("animal-detail-dialog").open, false);
  assert.equal(itemRef.id, "(O)176");
  assert.equal(itemOptions.onReturn(), true);
  assert.equal(doc.getElementById("animal-detail-dialog").scrollTop, 55);
  assert.equal(
    itemOptions.resolveTrigger(),
    doc.querySelector("[data-animal-item-id]"),
  );
  doc.getElementById("animal-detail-close").click();
  assert.equal(
    itemOptions.onReturn(),
    false,
    "Closed parent details cannot be revived by a child callback",
  );
  assert.equal(doc.getElementById("animal-detail-dialog").open, false);
  env.route("products");
  api.change({
    filters: { house: "all", productsSources: ["V"], productSearch: "" },
  });
  // The name opens the raw input even when the row describes a processed output.
  api.change({ devices: { mayo: true } });
  for (const quality of [0, 1, 2, 4]) {
    api.change({ filters: { productQuality: String(quality) } });
    const buttons = [
      ...doc.querySelectorAll("#product-table [data-animal-detail]"),
    ];
    assert.equal(buttons.length, quality === 0 ? 2 : 1);
    for (const button of buttons) {
      itemRef = undefined;
      button.click();
      assert.deepEqual(
        { ...itemRef },
        { id: "(O)176", quality, preserve: null },
        "Every raw product link requests the selected quality and unflavored item",
      );
      assert.equal(doc.getElementById("animal-detail-dialog").open, false);
      assert.equal(itemOptions.resolveTrigger(), button);
      const detail = env.context.window.GuideItemFacet.query(itemRef);
      assert.equal(detail.variants.length, 4);
      const selected = detail.variants.find(
        (variant) => variant.id === detail.selectedVariantId,
      );
      assert.equal(selected.quality, quality);
      assert.equal(selected.preserve, null);
    }
  }
  api.change({ devices: { mayo: false }, filters: { productQuality: "0" } });
  env.route("farming");
  env.change(doc.getElementById("days"), "21");
  env.route("products");
  assert.equal(
    api.current().preferences.planning.days,
    21,
    "Leaving a task preserves committed planning",
  );
  assert.equal(doc.querySelectorAll("dialog[open]").length, 0);
  api.change({
    filters: { house: "Barn", productSearch: "missing", productsSources: [] },
  });
  const beforeClear = JSON.stringify(api.current().preferences);
  assert.equal(
    doc.getElementById("product-search").closest("dialog"),
    null,
    "The real search remains outside the configuration panel",
  );
  doc.getElementById("animal-reset-filters").click();
  assert.equal(doc.getElementById("product-search").value, "");
  assert.equal(doc.getElementById("house").value, "all");
  assert(api.query("products").records.length > 0);
  const afterClear = JSON.parse(JSON.stringify(api.current().preferences));
  const prior = JSON.parse(beforeClear);
  for (const field of ["planning", "sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(afterClear[field], prior[field]);
  }
  assert.deepEqual(
    afterClear.devices,
    prior.devices,
    "A filter reset preserves planned devices",
  );
  assert.equal(afterClear.filters.productSearch, "");
  assert.equal(afterClear.filters.house, "all");
  assert.equal(doc.getElementById("product-search").value, "");
  env.route("slime");
  api.change({
    planning: { slimes: 9, water: 2, slimeDays: 7 },
    filters: { slimeSearch: "missing-egg", slimeSources: [] },
  });
  const slimeBefore = JSON.stringify(api.current().preferences);
  assert.equal(
    doc
      .getElementById("slime-reset-filters")
      .closest("[data-guide-control-group]").dataset.guideControlGroup,
    "filters",
  );
  doc.getElementById("slime-reset-filters").click();
  assert.equal(doc.getElementById("slime-search").value, "");
  const slimeAfter = JSON.parse(JSON.stringify(api.current().preferences));
  for (const field of ["devices", "sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(slimeAfter[field], JSON.parse(slimeBefore)[field]);
  }
  const slimePrior = JSON.parse(slimeBefore);
  assert.deepEqual(
    slimeAfter.planning,
    slimePrior.planning,
    "Filtering slime preserves quantity, water and duration",
  );
  assert.equal(slimeAfter.filters.slimeSearch, "");
  assert.deepEqual(slimeAfter.filters.slimeSources, ["V"]);
  const planBefore = JSON.parse(JSON.stringify(api.current().preferences));
  doc.getElementById("slime-reset-planning").click();
  const planAfter = JSON.parse(JSON.stringify(api.current().preferences));
  assert.deepEqual(planAfter.filters, planBefore.filters);
  assert.deepEqual(planAfter.planning, {
    ...planBefore.planning,
    slimes: 20,
    water: 4,
    slimeDays: 28,
  });
  for (const field of ["devices", "sorts", "columns", "visibleColumns"]) {
    assert.deepEqual(planAfter[field], planBefore[field]);
  }
  api.dispose();
}
if (!candidate) {
  const env = environment(smallPage(), new Map(), {
    skipAutowidth: true,
    bubbleClicks: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  const api = env.context.window.GuidePage;
  const calls = { deactivate: 0, dispose: 0 };
  env.context.window.GuideItemDetails = {
    deactivate() {
      calls.deactivate++;
    },
    dispose() {
      calls.dispose++;
    },
  };
  env.route("products");
  api.deactivate();
  api.deactivate();
  assert.equal(
    calls.deactivate,
    1,
    "PC animal page owns one shared-client cancellation",
  );
  api.activate({ view: "products" });
  api.dispose();
  api.dispose();
  assert.equal(calls.deactivate, 2);
  assert.equal(
    calls.dispose,
    1,
    "PC animal page releases the shared client once",
  );
}
if (!candidate) {
  {
    const many = JSON.parse(JSON.stringify(fixture));
    many.profile = "modded";
    many.animals = [];
    many.products = [];
    many.routes = {};
    for (let index = 0; index < 85; index++) {
      const animalId = "fixture-animal:" + index;
      const inputId = "fixture-input:" + index;
      const contentPack = index % 2 ? "AM" : "V";
      many.objects[inputId] = { ...egg, name: "测试原料" + index, contentPack };
      many.animals.push({
        ...chicken,
        id: animalId,
        contentPack,
        name: "测试动物" + index,
        ProduceItemIds: [{ ItemId: inputId }],
      });
      many.products.push({
        id: inputId,
        name: "测试原料" + index,
        animalIds: [animalId],
        contentPack,
      });
      many.routes[inputId] = JSON.parse(JSON.stringify(fixture.routes["176"]));
    }
    const env = environment(smallPage(many), new Map(), {
      skipAutowidth: true,
      bubbleClicks: true,

      pageContext: { schemaVersion: 1, contentPacks: null },
    });
    const doc = env.doc;
    const P = env.context.GuidePage;
    for (const [view, id, searchField] of [
      ["farming", "animal-table", "animalSearch"],
      ["products", "product-table", "productSearch"],
    ]) {
      env.route(view);
      const table = doc.getElementById(id);
      const pager = doc.querySelector(
        "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
      );
      const settings = doc.querySelector(
        "[data-guide-table-settings=" + JSON.stringify(id) + "]",
      );
      const shown = () =>
        [...table.tBodies[0].rows].map((row) => row.dataset.recordId);
      const all = () => [...P.query(view).records].map((row) => row.id);
      assert.equal(shown().length, 40);
      assert.deepEqual(shown(), all().slice(0, 40));
      pager.querySelectorAll("button")[1].click();
      assert.deepEqual(shown(), all().slice(40, 80));
      P.change({ filters: { [view + "Sources"]: ["V"] } });
      assert.deepEqual(
        shown(),
        all().slice(0, 40),
        "A nonempty source subset resets the page in " + view,
      );
      P.change({ filters: { [view + "Sources"]: ["V", "AM"] } });
      pager.querySelectorAll("button")[1].click();
      const row = table.tBodies[0].rows[0];
      const first = shown()[0];
      const visible = P.current().preferences.visibleColumns[view];
      P.change({
        visibleColumns: {
          [view]: visible.filter((column) => column !== "pack"),
        },
      });
      assert.equal(table.tBodies[0].rows[0], row);
      assert.equal(
        doc.querySelector(
          "[data-guide-table-settings=" + JSON.stringify(id) + "]",
        ),
        settings,
      );
      assert.equal(shown()[0], first);
      env.route("slime");
      env.route(view);
      assert.equal(shown()[0], first);
      P.change({ filters: { [searchField]: "测试" } });
      assert.deepEqual(
        shown(),
        all().slice(0, 40),
        "An actual query resets page1 in " + view,
      );
      const pageInput = pager.querySelector("input");
      pageInput.value = String(Math.ceil(all().length / 40));
      pager.querySelectorAll("button")[2].click();
      assert.deepEqual(shown(), all().slice(-(((all().length - 1) % 40) + 1)));
    }
    P.dispose();
    assert.equal(doc.querySelector(".guide-table-pagination"), null);
  }
}
console.log(
  "PASS: complete animal page defaults, current-only persistence, " +
    "normalization, global/inactive/cache transitions, idempotent routes, " +
    "scoped default reset/disposal, shared query/detail and explicit " +
    "immediate PC controls (" +
    pages.length +
    " page inputs; DOM interface coverage only).",
);
