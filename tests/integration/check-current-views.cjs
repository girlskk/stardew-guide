// Focused actual-page integration. Product scripts run complete and unchanged.
// Input pruning preserves stable IDs and coherent deferred route/index records.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadFixtures,
  json,
  plantingFixture,
  visible,
} = require("../helpers/handbook-fixtures.cjs");
const {
  createPriorityRecordReader,
  readPriorityRouteRows,
} = require("../helpers/read-priority-records.cjs");
const { payload, input, environment } = loadFixtures(undefined, {
  bubbleClicks: true,
  pageContext: { schemaVersion: 1, contentPacks: null },
});
const Model = require("../../web/core/domains/crops/planting-model.mjs");
const seeds = new Set([
  "472",
  "481",
  "433",
  "499",
  "885",
  "347",
  "613",
  "251",
  "Cornucopia_MungBeans",
  "Cornucopia_MungBeans__early",
]);
const near = (actual, expected) =>
  assert(
    Math.abs(Number(actual) - expected) <
      1e-7 * Math.max(1, Math.abs(expected)),
    actual + " != " + expected,
  );
function change(app, node, value) {
  assert(node, "Expected public control");
  app.change(node, value);
}
function search(node, value) {
  assert(node);
  node.value = value;
  node.dispatchEvent({ type: "input" });
}
function click(node) {
  assert(node);
  node.click();
}
function deviceField(picker) {
  const summary = picker.querySelector("summary");
  const label = summary.querySelector(".device-picker-field-label");
  const value = summary.querySelector("[data-device-picker-value]");
  assert(picker.classList.contains("device-picker-field"));
  assert.equal(label?.textContent, "设备");
  assert(value?.classList.contains("device-picker-field-value"));
  assert(
    !value.textContent.includes("设备"),
    "The bordered value only describes selection",
  );
  assert.equal(
    summary.children.length,
    2,
    "One explicit external label and one selection value survive updates",
  );
}
function selectedWays(panel, ids) {
  const picker = panel.querySelector(".planting-device-picker");
  click(picker.querySelector('[data-device-picker-action="none"]'));
  for (const id of ids) {
    const option = [...picker.querySelectorAll(".planting-device-option")].find(
      (option) => option.value === id,
    );
    assert(option, "Expected explicit processing way " + id);
    option.checked = true;
    option.dispatchEvent({ type: "change", bubbles: true });
  }
  deviceField(picker);
}
function moveColumn(app, table, id) {
  const trigger = app.doc.querySelector(
    "[data-guide-table-settings=" + JSON.stringify(table.id) + "]",
  );
  assert(trigger);
  if (!trigger.parentElement.open) {
    click(trigger);
  }
  const button = trigger.parentElement.querySelector(
    '[data-guide-column-move="up"][data-guide-column-id=' +
      JSON.stringify(id) +
      "]",
  );
  assert(button && !button.disabled);
  click(button);
  click(trigger);
}
function conditions(app, mode, revision = 1) {
  const C = app.context.window.GuideConditions;
  const value = C.defaults();
  value.revision = revision;
  if (mode === "artisan" || mode === "nonartisan") {
    value.professions.farming = {
      level5: "1",
      level10: mode === "artisan" ? "4" : null,
    };
  }
  if (mode === "rancher") {
    value.professions.farming = { level5: "0", level10: null };
  }
  app.message({
    type: "stardew-conditions",
    schemaVersion: 1,
    revision,
    conditions: value,
  });
}
function alignment(table, key) {
  const order = [...table.tHead.rows[0].cells].map((cell) => cell.dataset[key]);
  assert(order.every(Boolean), "Every visible column has a stable key");
  assert.equal(new Set(order).size, order.length);
  for (const row of table.tBodies[0].rows) {
    assert.equal(row.cells.length, order.length);
    assert.deepEqual(
      [...row.cells].map((cell) => cell.dataset[key]),
      order,
      "Header/body semantic identity alignment",
    );
  }
}
function sourceDetails(app, root) {
  assert.equal(
    root.querySelectorAll(
      ".plant-acquisition-notes,.plant-acquisition-note,.plant-acquisition-context-note",
    ).length,
    0,
    "Retired inline note controls are absent",
  );
  const button = root.querySelector(
    '[data-column-id="acquisition"] .plant-acquisition-link[data-seed]',
  );
  const entry = app.context.window.GuidePlantAcquisition.readEntry(
    button.dataset.seed,
  );
  const cell = button.closest("td");
  assert.equal(cell.querySelectorAll("button").length, 1);
  const before = JSON.stringify(
    app.context.window.GuidePage.current().preferences,
  );
  const original = JSON.stringify(entry);
  click(button);
  const dialog = app.doc.getElementById("plant-acquisition-dialog");
  assert(dialog?.open, "Actual delegated acquisition dialog opens");
  const facts = [
    ...new Set(
      [
        entry.summary,
        ...entry.notes,
        ...entry.inlineNotes.filter(
          (text) => !entry.plantingNotes.includes(text),
        ),
        ...entry.plantingNotes,
      ].filter(Boolean),
    ),
  ];
  const actual = dialog.querySelectorAll("p").map((node) => node.textContent);
  assert.deepEqual(
    actual.slice(0, facts.length),
    facts,
    "All source and planting facts, including inline-only facts, reach the real dialog",
  );
  assert.equal(
    JSON.stringify(entry),
    original,
    "Opening does not mutate canonical acquisition facts",
  );
  assert.equal(
    JSON.stringify(app.context.window.GuidePage.current().preferences),
    before,
    "Opening does not write business preferences",
  );
  click(dialog.querySelector("button"));
  assert(!dialog.open, "Dialog closes");
  return button;
}
function routeFixture(page) {
  const read = createPriorityRecordReader(page);
  const index = json(page, "priority-route-index");
  const reduced = {};
  const replace = (id, value) => {
    const expression = new RegExp(
      '(<script\\b[^>]*id="' + id + '"[^>]*>)[\\s\\S]*?(<\\/script>)',
    );
    page = page.replace(
      expression,
      (_, start, end) =>
        start + JSON.stringify(value).replaceAll("<", "\\u003c") + end,
    );
  };
  for (const [key, entries] of Object.entries(index)) {
    const rows = [
      ...readPriorityRouteRows(page, key).matchAll(
        /<tr\b[^>]*>[\s\S]*?<\/tr>/g,
      ),
    ].map((match) => match[0]);
    assert.equal(rows.length, entries.length);
    const keep = rows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => seeds.has(read(row).plantingId));
    assert(keep.length, key + " keeps real route records");
    reduced[key] = keep.map(({ i }) => entries[i]);
    const ids = json(page, "priority-route-" + key);
    replace(
      "priority-route-" + key,
      keep.map(({ i }) => ids[i]),
    );
  }
  replace("priority-route-index", reduced);
  return page;
}
function planting(profile) {
  const source = profile.pages.planting;
  const methods = json(source, "planting-method-data");
  const nativeSeasons = new Map(
    json(source, "planting-unlock-data").map((plant) => [
      plant.seed,
      plant.seasons,
    ]),
  );
  const app = environment(
    plantingFixture(source, null, seeds, { projectViewMemberships: true }),
  );
  const d = app.doc;
  Object.getPrototypeOf(d.createElement("div")).getBoundingClientRect = () => ({
    left: 24,
    right: 120,
    top: 24,
    bottom: 52,
    width: 96,
    height: 28,
  });
  assert.equal(
    d.querySelectorAll(".planting-method").length,
    0,
    "Inactive static seasons have no mounted controls",
  );
  assert.equal(
    d.querySelectorAll(".season-transition").length,
    0,
    "Inactive transition hosts have no generated rows",
  );
  app.route("planting", "all");
  conditions(app, "none");
  assert.equal(
    d.querySelectorAll(".planting-method").length,
    0,
    "Income mode is completely retired",
  );
  assert.equal(
    d.querySelectorAll(".planting-device-picker").length,
    1,
    "Only the selected season mounts its processing chooser",
  );
  const panel = d.querySelector("#season-all .season-list");
  const table = panel.querySelector("table");
  assert(visible(table).length);
  const date = panel.querySelector(".planting-start-day");
  const fertilizer = panel.querySelector(".planting-fertilizer");
  change(app, date, "1");
  change(app, fertilizer, "none");
  selectedWays(panel, ["raw"]);
  function verify(mode, startDay, fertilizerId, expectedMethod = "raw") {
    const priced = Model.professionMethods(methods, {
      farmingMode: mode,
      bearKnowledge: false,
    });
    const selected = new Set(
      expectedMethod === "best"
        ? methods.selectionDevices.map((device) => device.id)
        : [expectedMethod],
    );
    for (const row of table.tBodies[0].rows) {
      const seed = row.dataset.plantId;
      const growth = Model.seasonalCalendar(
        Model.growthCalendar(methods, seed, { fertilizer: fertilizerId }),
        nativeSeasons.get(seed),
        {
          season: "all",
          startDay,
          mode: app.context.window.GuidePage.current().preferences.planning
            .plantingMode,
        },
      );
      const value = Model.seasonalResult(
        Model.evaluateSelected(priced, seed, selected, { coalPrice: 250 }),
        growth,
      );
      const cell = row.querySelector('td[data-column-id="net"]');
      if (value.net === null) {
        assert.equal(cell.dataset.sortValue, "");
      } else {
        near(cell.dataset.sortValue, value.net);
      }
      assert.equal(row.dataset.plantId, seed);
    }
  }
  verify("none", 1, "none");
  change(app, date, "28");
  verify("none", 28, "none");
  change(app, date, "1");
  change(app, fertilizer, "466");
  verify("none", 1, "466");
  for (const [mode, revision] of [
    ["nonartisan", 2],
    ["artisan", 3],
    ["rancher", 4],
  ]) {
    conditions(app, mode, revision);
    verify(mode, 1, "466");
  }
  conditions(app, "none", 5);
  click(
    panel.querySelector(
      '.planting-device-picker [data-device-picker-action="none"]',
    ),
  );
  assert.equal(
    panel
      .querySelectorAll(".planting-device-option")
      .filter((node) => node.checked).length,
    0,
  );
  assert(
    table.tBodies[0].rows.every(
      (row) =>
        row.querySelector('td[data-column-id="net"]').dataset.sortValue === "",
    ),
    "No selected way yields null rather than implicit raw income",
  );
  click(
    panel.querySelector(
      '.planting-device-picker [data-device-picker-action="all"]',
    ),
  );
  assert(
    panel
      .querySelectorAll(".planting-device-option")
      .every((node) => node.checked),
  );
  verify("none", 1, "466", "best");
  selectedWays(panel, ["raw"]);
  const query = panel.querySelector(".filter");
  search(query, "! no crop has this query !");
  assert.equal(visible(table).length, 0);
  assert(
    panel.querySelector(".table-toolbar-status")?.textContent,
    "Empty results have visible feedback",
  );
  search(query, "");
  assert(visible(table).length);
  const w = app.context.window;
  const setItem = w.localStorage.setItem;
  const beforeRevision = w.GuidePage.current().revision;
  let writes = 0;
  w.localStorage.setItem = function (key, value) {
    if (key === w.GuidePage.storageKey) {
      writes++;
    }
    return setItem.call(this, key, value);
  };
  try {
    click(table.querySelector('th[data-column-id="raw"] .sort-button'));
    assert.equal(writes, 1, "One crop sort action saves preferences once");
    assert.equal(
      w.GuidePage.current().revision,
      beforeRevision + 1,
      "One crop sort action commits one state revision",
    );
    const values = visible(table)
      .map(
        (row) =>
          row.querySelector('td[data-column-id="raw"]').dataset.sortValue,
      )
      .filter((value) => value !== "")
      .map(Number);
    for (let i = 1; i < values.length; i++) {
      assert(
        values[i - 1] >= values[i],
        "Application sorting orders the actual full-precision crop values",
      );
    }
  } finally {
    w.localStorage.setItem = setItem;
  }
  const firstQuery = w.CropPage.query("seasonal", "all");
  const again = w.CropPage.query("seasonal", "all");
  const bySeed = new Map(firstQuery.rows.map((row) => [row.plantingId, row]));
  assert.equal(again.rows.length, firstQuery.rows.length);
  for (const row of again.rows) {
    const prior = bySeed.get(row.plantingId);
    assert.equal(row.net, prior.net);
    assert.equal(
      row.profitValues.net?.workPerHarvest,
      prior.profitValues.net?.workPerHarvest,
      "Repeated equal queries reuse cached method evaluation work",
    );
    assert(
      row.selections === prior.selections,
      "Repeated equal queries reuse cached per-output selections",
    );
  }
  const moved = table.tHead.rows[0].cells[3];
  moveColumn(app, table, moved.dataset.columnId);
  alignment(table, "columnId");
  click(moved.querySelector(".sort-button"));
  alignment(table, "columnId");
  change(app, date, "2");
  verify("none", 2, "466");
  const sourceButton = sourceDetails(app, panel);
  click(sourceButton);
  app.route("woody", "all");
  assert(
    !d.getElementById("plant-acquisition-dialog").open,
    "Leaving the view closes temporary source details",
  );
  const woody = d.querySelector("#woody-all table");
  const woodyRows = w.CropPage.query("woody", "all").rows;
  for (const [id, words] of Object.entries({
    growth: ["成熟天"],
    production: ["产出日"],
    yield: ["期望产量", "/次"],
  })) {
    const header = woody.querySelector('th[data-column-id="' + id + '"]');
    const parts = [...header.querySelectorAll(".crop-column-heading-word")];
    assert.deepEqual(
      parts.map((word) => word.textContent.replace(/[↕▲▼]/g, "")),
      words,
    );
    assert(
      parts.every((word) => word.hasAttribute("data-table-measure-nowrap")),
    );
    assert(
      parts.at(-1).querySelector(".sort-icon"),
      "The sort arrow shares the final indivisible word rather than an orphan line",
    );
  }
  for (const record of woodyRows) {
    const cell = woody.querySelector(
      'tr[data-plant-id="' +
        record.plantingId +
        '"] td[data-column-id="production"]',
    );
    assert.equal(cell.dataset.sortValue, record.production);
    assert.equal(
      cell.textContent,
      record.display.production ?? record.production,
    );
  }
  app.route("planting", "all");
  assert(
    panel.querySelector(".plant-acquisition-link[data-seed]") === sourceButton,
    "Cached source button retains identity",
  );
  assert(!d.getElementById("plant-acquisition-dialog").open);
  assert.equal(
    d.querySelector("#season-all .season-transition"),
    null,
    "Unvisited transition host stays empty",
  );
  click(d.querySelector('#season-all button[data-panel="transition"]'));
  const transition = d.querySelector("#season-all .season-transition");
  assert(!transition.hidden);
  assert(visible(transition).length);
  assert.equal(
    d.querySelectorAll(".season-transition").length,
    1,
    "Only the visited transition season mounts",
  );
  assert.equal(
    transition.querySelectorAll(".guide-season-select").length,
    1,
    "Late transition bar receives one seasonal control",
  );
  const transitionTable = transition.querySelector("table");
  const retainedTransition = transitionTable.tBodies[0].rows[0];
  click(d.querySelector('#season-all button[data-panel="all"]'));
  click(d.querySelector('#season-all button[data-panel="transition"]'));
  assert(transition.querySelector("table") === transitionTable);
  assert(
    [...transitionTable.tBodies[0].rows].includes(retainedTransition),
    "Returning to a transition preserves actual rows",
  );
  search(transition.querySelector(".transition-search"), "纤维");
  assert(visible(transition).every((row) => row.dataset.plantId === "885"));
  search(transition.querySelector(".transition-search"), "");
  return {
    focusedSeeds: table.tBodies[0].rows.length,
    checks: [
      "late-day and fertilizer values",
      "four legal global modes",
      "none/all devices",
      "empty/search feedback",
      "column alignment/sort/date recalculation",
      "shared details",
      "source dialog closes on leave",
      "all-season transition",
    ],
  };
}
function processing(profile) {
  const app = environment(routeFixture(profile.pages.processing));
  const d = app.doc;
  const all = d.querySelector("#priority-all");
  const summer = d.querySelector("#priority-summer");
  // Offline DOM geometry only; actual Chrome owns all layout acceptance.
  Object.getPrototypeOf(d.createElement("div")).getBoundingClientRect = () => ({
    left: 24,
    right: 120,
    top: 24,
    bottom: 52,
    width: 96,
    height: 28,
  });
  for (const section of d.querySelectorAll(".priority-section")) {
    assert.equal(
      section.querySelector("table").tBodies[0].rows.length,
      0,
      "Deferred routes start empty",
    );
  }
  app.route("processing", "all");
  assert.equal(
    all.dataset.processingView,
    "routes",
    "The current fresh default is the route view",
  );
  click(all.querySelector('[data-processing-view="compare"]'));
  click(all.querySelector('.machine-picker [data-device-picker-action="all"]'));
  const matrix = all.querySelector(".processing-matrix");
  assert(matrix?.tBodies[0].rows.length);
  const rows = new Map(
    [...matrix.tBodies[0].rows].map((row) => [row.dataset.cropKey, row]),
  );
  app.route("processing", "all");
  assert(
    all.querySelector(".processing-matrix") === matrix,
    "Repeat activation preserves matrix identity",
  );
  const body = matrix.tBodies[0];
  const query = all.querySelector(".priority-search");
  const sourceButton = sourceDetails(app, matrix);
  const selectedRow = sourceButton.closest("tr");
  click(selectedRow.querySelector('td[data-device="name"]'));
  assert(selectedRow.classList.contains("crop-row-selected"));
  const recipes = new Map(
    [...rows].map(([key, row]) => [
      key,
      [...row.querySelectorAll(".processing-matrix-recipe")],
    ]),
  );
  const selectedKey = selectedRow.dataset.cropKey;
  const signature = (recipe) => ({
    id: recipe.dataset.recordId,
    sale: recipe.dataset.sale,
    gain: recipe.dataset.gain,
    efficiency: recipe.dataset.efficiency,
    auxiliaryCost: recipe.dataset.auxiliaryCost,
    title: recipe.title,
  });
  const recipeFacts = new Map(
    [...recipes].map(([key, entries]) => [
      key,
      entries.map(signature).sort((a, b) => a.id.localeCompare(b.id)),
    ]),
  );
  const retained = ({ nodes = true } = {}) => {
    const seen = new Set();
    for (const row of body.rows) {
      const key = row.dataset.cropKey;
      const original = rows.get(key);
      assert(original, "Every current row retains an original native crop key");
      assert(!seen.has(key), "Native matrix members remain unique");
      seen.add(key);
      assert.equal(row.dataset.plantingId, original.dataset.plantingId);
      assert.equal(row.dataset.itemId, original.dataset.itemId);
      assert.equal(
        row.getAttribute("tabindex"),
        "0",
        "Every current member remains keyboard accessible",
      );
      const actual = [...row.querySelectorAll(".processing-matrix-recipe")];
      const expected = recipes.get(key);
      assert.deepEqual(
        actual.map(signature).sort((a, b) => a.id.localeCompare(b.id)),
        recipeFacts.get(key),
        "Search/sort preserves each complete native recipe and all numeric/title fields",
      );
      if (nodes) {
        assert(
          row === original,
          "Pure sorting and column moves retain current row nodes",
        );
        assert.equal(actual.length, expected.length);
        actual.forEach((recipe, i) =>
          assert(
            recipe === expected[i],
            "Pure sorting retains current recipe controls",
          ),
        );
      }
      const button = row.querySelector(".plant-acquisition-link[data-seed]");
      assert(
        button,
        "Every native row retains an available source-detail action",
      );
      assert.equal(
        button.dataset.seed,
        row.dataset.plantingId,
        "Source-detail action uses the native planting ID",
      );
    }
    const selected = [...body.rows].find(
      (row) => row.dataset.cropKey === selectedKey,
    );
    if (selected) {
      assert(
        selected.classList.contains("crop-row-selected"),
        "Selection is restored by native row identity",
      );
      const button = selected.querySelector(
        ".plant-acquisition-link[data-seed]",
      );
      if (nodes) {
        assert(
          button === sourceButton,
          "Pure sorting preserves the current source control",
        );
      }
    }
  };
  const raw = matrix.querySelector('th[data-column-id="raw"] .sort-button');
  const unchanged = matrix.querySelector(
    'th[data-column-id="acquisition"] .sort-button',
  );
  const label = unchanged.textContent;
  const numericOrder = (direction) => {
    const ordered = [...body.rows];
    assert(
      new Set(
        ordered.map(
          (row) => row.querySelector('td[data-device="raw"]').dataset.sortValue,
        ),
      ).size > 1,
      "Actual rows include distinct raw values",
    );
    for (let i = 1; i < ordered.length; i++) {
      const previous = ordered[i - 1];
      const current = ordered[i];
      const a = Number(
        previous.querySelector('td[data-device="raw"]').dataset.sortValue,
      );
      const b = Number(
        current.querySelector('td[data-device="raw"]').dataset.sortValue,
      );
      assert((a - b) * direction <= 0, "Matrix sorts raw numeric values");
      if (a === b) {
        assert(
          previous
            .querySelector('td[data-device="name"] [data-guide-name-primary]')
            .textContent.localeCompare(
              current.querySelector(
                'td[data-device="name"] [data-guide-name-primary]',
              ).textContent,
              "zh-CN",
            ) <= 0,
          "Equal raw values retain name order",
        );
      }
    }
  };
  click(raw);
  numericOrder(-1);
  retained();
  const descending = [...body.rows].map((row) => row.dataset.cropKey);
  assert.equal(raw.closest("th").getAttribute("aria-sort"), "descending");
  assert(
    matrix.querySelector('th[data-column-id="acquisition"] .sort-button') ===
      unchanged,
    "An inactive semantic sort control retains identity",
  );
  assert.equal(
    unchanged.textContent,
    label,
    "An inactive sort label preserves its displayed text",
  );
  assert.equal(unchanged.closest("th").getAttribute("aria-sort"), "none");
  click(raw);
  numericOrder(1);
  retained();
  assert.notDeepEqual(
    [...body.rows].map((row) => row.dataset.cropKey),
    descending,
    "Reverse numeric sorting actually reorders rows",
  );
  assert.equal(raw.closest("th").getAttribute("aria-sort"), "ascending");
  const head = matrix.querySelector('th[data-column-id="12"]');
  assert(head);
  click(head.querySelector(".sort-button"));
  retained();
  moveColumn(app, matrix, "acquisition");
  alignment(matrix, "columnId");
  retained();
  search(query, "! nonexistent !");
  assert.equal(body.rows.length, 0);
  search(query, "");
  assert.equal(body.rows.length, rows.size);
  retained({ nodes: false });
  assert.deepEqual(
    [...body.rows].map((row) => row.dataset.cropKey).sort(),
    [...rows.keys()].sort(),
    "Clearing search restores the exact native member set",
  );
  const firstNativeRow = [...rows.values()].find(
    (row) => row.dataset.plantingId === "472",
  );
  const secondNativeRow = [...rows.values()].find(
    (row) => row.dataset.plantingId === "499",
  );
  assert(
    firstNativeRow && secondNativeRow,
    "Two distinct actual crop identities support equal-count replacement",
  );
  search(
    query,
    firstNativeRow.querySelector(
      'td[data-device="name"] [data-guide-name-primary]',
    ).textContent,
  );
  assert.equal(body.rows.length, 1);
  assert.equal(body.rows[0].dataset.cropKey, firstNativeRow.dataset.cropKey);
  retained({ nodes: false });
  search(
    query,
    secondNativeRow.querySelector(
      'td[data-device="name"] [data-guide-name-primary]',
    ).textContent,
  );
  assert.equal(body.rows.length, 1);
  assert.equal(body.rows[0].dataset.cropKey, secondNativeRow.dataset.cropKey);
  retained({ nodes: false });
  search(query, "");
  retained({ nodes: false });
  const currentSource = [...body.rows]
    .find((row) => row.dataset.cropKey === selectedKey)
    .querySelector(".plant-acquisition-link[data-seed]");
  click(currentSource);
  assert.equal(
    d.getElementById("plant-acquisition-dialog").dataset.plantingId,
    selectedRow.dataset.plantingId,
    "The restored source action opens the same native entity",
  );
  click(d.getElementById("plant-acquisition-dialog").querySelector("button"));
  const columns = () =>
    [...matrix.tHead.rows[0].cells].map((cell) => cell.dataset.columnId);
  assert.equal(columns()[0], "name");
  assert.equal(columns().filter((key) => key === "acquisition").length, 1);
  for (const row of matrix.tBodies[0].rows) {
    assert.equal(row.cells.length, columns().length);
    assert(
      !row.cells[0].querySelector(".plant-acquisition-link[data-seed]"),
      "Name cell contains only identity",
    );
    assert(
      row.querySelector(
        'td[data-device="acquisition"] .plant-acquisition-link[data-seed]',
      ),
      "Acquisition is independent",
    );
  }
  click(
    all.querySelector('.machine-picker [data-device-picker-action="none"]'),
  );
  assert(
    !all.querySelector(".processing-matrix-recipe"),
    "No devices leaves direct-sale rows",
  );
  const hiddenDevice = "12";
  const catalogue = json(profile.pages.processing, "processing-catalogue-data");
  assert(catalogue.devices.some((device) => device.id === hiddenDevice));
  function setMatrixVisibility(shown) {
    const trigger = all.querySelector(
      '[data-guide-table-settings="priority-all-matrix"]',
    );
    click(trigger);
    const settings = trigger.parentElement;
    assert(
      settings.open && settings.classList.contains("guide-table-settings"),
      "Current semantic matrix settings opens as the shared compact details",
    );
    const checkbox = settings.querySelector(
      '[data-guide-column-visible="' + hiddenDevice + '"]',
    );
    const entry = checkbox?.closest("[data-guide-column-id]");
    assert(
      entry,
      "The known semantic ID has a row in the full settings directory even before physical hydration",
    );
    assert(
      entry
        .querySelector("label")
        .textContent.includes(
          catalogue.devices.find((device) => device.id === hiddenDevice).label,
        ),
    );
    checkbox.checked = shown;
    checkbox.dispatchEvent({ type: "change" });
    assert.equal(
      app.context.window.GuidePage.current().preferences.visibleColumns.matrix.includes(
        hiddenDevice,
      ),
      shown,
      "Column visibility commits immediately",
    );
    assert(
      settings.open,
      "Changing a visibility checkbox keeps the settings open",
    );
    click(trigger);
    assert(
      !settings.open,
      "The same summary closes the current settings without an apply step",
    );
  }
  setMatrixVisibility(false);
  assert(
    !app.context.window.GuidePage.current().preferences.visibleColumns.matrix.includes(
      hiddenDevice,
    ),
    "An explicit hidden choice persists even while its device is unselected",
  );
  click(all.querySelector('.machine-picker [data-device-picker-action="all"]'));
  assert(all.querySelector(".processing-matrix-recipe"));
  assert(
    all.querySelector('th[data-column-id="12"]').hidden,
    "Selecting the device later preserves the saved hidden column",
  );
  setMatrixVisibility(true);
  assert(!all.querySelector('th[data-column-id="12"]').hidden);
  assert(
    app.context.window.GuidePage.current().preferences.visibleColumns.matrix.includes(
      hiddenDevice,
    ),
  );
  const sourceRecords = new Map(
    json(profile.pages.processing, "priority-record-data").map((record) => [
      record.id,
      record,
    ]),
  );
  const pricedRecipe = [
    ...all.querySelectorAll(".processing-matrix-recipe"),
  ].find((recipe) => {
    const record = sourceRecords.get(recipe.dataset.recordId);
    return (
      record &&
      !record.none &&
      record.salePrices.artisan !== record.salePrices.none
    );
  });
  assert(
    pricedRecipe,
    "A real profession-priced route supports matrix value refresh",
  );
  const source = sourceRecords.get(pricedRecipe.dataset.recordId);
  const recordId = source.id;
  const currentRecipe = () =>
    [...all.querySelectorAll(".processing-matrix-recipe")].find(
      (recipe) => recipe.dataset.recordId === recordId,
    );
  const oldTitle = pricedRecipe.title;
  assert(oldTitle.includes("成品售价 "));
  assert.equal(
    all.querySelector(".processing-route-detail"),
    null,
    "The retired matrix route button is absent",
  );
  assert.equal(
    d.querySelector('dialog[aria-label="加工路线详情"]'),
    null,
    "The dedicated matrix route dialog is removed",
  );
  const conditionRevision =
    app.context.window.GuidePage.current().conditions.revision;
  conditions(app, "artisan", conditionRevision + 1);
  const updatedRecipe = currentRecipe();
  assert(
    updatedRecipe,
    "The same native route remains in the current matrix after a profession change",
  );
  assert.notEqual(
    updatedRecipe.title,
    oldTitle,
    "The retained route title reflects current prices",
  );
  const expectedAux =
    source.auxiliaryCosts.artisan +
    (source.coalUnits || 0) * (250 - (source.coalReferencePrice || 0));
  const expectedNet = source.salePrices.artisan - expectedAux;
  const format = (value) =>
    value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
  near(updatedRecipe.dataset.sale, source.salePrices.artisan);
  near(updatedRecipe.dataset.gain, expectedNet - source.rawPrices.artisan);
  assert.equal(
    updatedRecipe.hasAttribute("data-return"),
    false,
    "Retired return data attribute is absent",
  );
  assert.equal(
    updatedRecipe.querySelector("strong").textContent,
    format(source.salePrices.artisan) + "g",
  );
  near(updatedRecipe.dataset.auxiliaryCost, expectedAux);
  assert(
    updatedRecipe.title.includes(
      "成品售价 " + format(source.salePrices.artisan) + "g/原料",
    ),
  );
  assert(
    updatedRecipe.title.includes(
      "加工增值 " + format(expectedNet - source.rawPrices.artisan) + "g/原料",
    ),
    "Matrix sale remains gross and gain deducts canonical auxiliary costs",
  );
  search(query, "! source route no longer applicable !");
  assert.equal(
    all.querySelector(".processing-matrix tbody").rows.length,
    0,
    "Filtering can remove every matrix member",
  );
  assert.equal(d.querySelector('dialog[aria-label="加工路线详情"]'), null);
  search(query, "");
  assert(
    currentRecipe(),
    "Clearing the query restores the stable native route",
  );
  conditions(app, "none", conditionRevision + 2);
  near(currentRecipe().dataset.sale, source.salePrices.none);
  assert.equal(
    all.dataset.processingView,
    "compare",
    "The section declares the current comparison presentation",
  );
  click(all.querySelector('[data-processing-view="routes"]'));
  assert.equal(
    all.dataset.processingView,
    "routes",
    "The route presentation has an explicit marker for its own table tools",
  );
  const routeTable = all.querySelector("table");
  assert(
    routeTable.tBodies[0].rows.length,
    "Opening routes hydrates complete actual rows",
  );
  assert.equal(
    summer.querySelector("table").tBodies[0].rows.length,
    0,
    "Hidden routes remain unhydrated",
  );
  const routeColumns = [
    "name",
    "products",
    "source",
    "device",
    "raw",
    "sale",
    "gain",
    "efficiency",
    "recipe",
    "batch-input",
    "batch-output",
    "duration",
    "device-acquisition",
  ];
  const plantsById = new Map(
    catalogue.plants.map((plant) => [plant.id, plant]),
  );
  const sourceLabels = new Map(
    catalogue.sources.map((source) => [source.id, source.label]),
  );
  assert.deepEqual(
    [...routeTable.tHead.rows[0].cells].map((cell) => cell.dataset.columnId),
    routeColumns,
    "Routes use the accepted 13 semantic columns with content source and no seed acquisition",
  );
  const read = app.context.window.processingReportData.readRecord;
  const byId = new Map();
  for (const row of routeTable.tBodies[0].rows) {
    const node = row.querySelector(".priority-record");
    const data = read(node);
    assert(data.plantingId && seeds.has(data.plantingId));
    const plant = plantsById.get(data.plantingId);
    const sourceLabel = sourceLabels.get(plant?.pack);
    const source = row.querySelector('[data-column-id="source"]');
    assert(typeof sourceLabel === "string" && sourceLabel.length);
    assert.equal(row.dataset.plantingId, data.plantingId);
    assert.equal(
      source?.textContent,
      sourceLabel,
      "The source cell displays the label of the native planting content pack",
    );
    assert.equal(source.dataset.sortValue, sourceLabel);
    assert.equal(row.cells.length, 13);
    assert.equal(
      row.querySelector('[data-column-id="acquisition"]'),
      null,
      "Retired route acquisition stays absent",
    );
    assert(
      !Object.hasOwn(data, "sourceLabel"),
      "Source labels belong to application projection, not the native registry",
    );
    assert(read(node) === data, "Repeated accessor reads retain identity");
    if (byId.has(node.dataset.recordId)) {
      assert(
        byId.get(node.dataset.recordId) === data,
        "Duplicate IDs share immutable source records",
      );
    } else {
      byId.set(node.dataset.recordId, data);
    }
  }
  assert.throws(
    () => read({ dataset: { recordId: "-1" } }),
    /Missing processing record/,
  );
  assert.throws(
    () => read({ dataset: { recordId: "999999999" } }),
    /Missing processing record/,
  );
  const w = app.context.window;
  const setItem = w.localStorage.setItem;
  const beforeRevision = w.GuidePage.current().revision;
  let preferenceWrites = 0;
  w.localStorage.setItem = function (key, value) {
    if (key === w.GuidePage.storageKey) {
      preferenceWrites++;
    }
    return setItem.call(this, key, value);
  };
  try {
    const raw = routeTable.querySelector('th[data-column-id="raw"]');
    assert(raw);
    click(raw.querySelector(".sort-button"));
    assert.equal(
      preferenceWrites,
      1,
      "One route sort action commits preferences once",
    );
    assert.equal(
      w.GuidePage.current().revision,
      beforeRevision + 1,
      "One route sort action commits one state revision",
    );
    assert.equal(w.GuidePage.current().preferences.sorts.routes.key, "raw");
    assert.equal(raw.getAttribute("aria-sort"), "descending");
    alignment(routeTable, "columnId");
    const values = visible(routeTable).map((row) =>
      Number(row.querySelector('td[data-column-id="raw"]').dataset.sortValue),
    );
    for (let i = 1; i < values.length; i++) {
      assert(
        values[i - 1] >= values[i],
        "The application sort applies descending numeric values",
      );
    }
  } finally {
    w.localStorage.setItem = setItem;
  }
  const queryApp = w.ProcessingApplication.create({ input: w.GuideCropInput });
  const request = {
    sectionId: "priority-all",
    preferences: w.GuidePage.current().preferences,
    conditions: w.GuidePage.current().conditions,
  };
  const first = queryApp.query(request);
  const again = queryApp.query(request);
  for (const record of first.records) {
    assert.equal(
      record.sourceLabel,
      sourceLabels.get(plantsById.get(record.data.plantingId)?.pack),
      "Application sourceLabel is derived from the explicit native planting pack",
    );
  }
  assert(
    again.records === first.records,
    "An equal application query reuses all priced route records",
  );
  const sorted = queryApp.query({
    ...request,
    preferences: {
      ...request.preferences,
      sorts: {
        ...request.preferences.sorts,
        matrix: { key: "raw", direction: 1 },
      },
    },
  });
  assert(
    sorted.records === first.records,
    "Changing only semantic sort does not reprice route records",
  );
  const groups = new Map(first.matrixRows.map((row) => [row.key, row]));
  for (const row of sorted.matrixRows) {
    assert(
      row === groups.get(row.key),
      "Sorting retains the cached numeric comparison groups",
    );
  }
  queryApp.dispose();
  const routeRow = routeTable.tBodies[0].rows[0];
  app.route("processing", "summer");
  app.route("processing", "all");
  assert(
    routeTable.tBodies[0].rows[0] === routeRow,
    "Cached routes retain identity",
  );
  click(all.querySelector('[data-processing-view="compare"]'));
  const matrixSource = all.querySelector(
    '.processing-matrix [data-column-id="acquisition"] .plant-acquisition-link[data-seed]',
  );
  assert(
    matrixSource,
    "The current matrix retains its real acquisition action",
  );
  click(matrixSource);
  assert(d.getElementById("plant-acquisition-dialog").open);
  assert.equal(
    d.getElementById("plant-acquisition-dialog").dataset.plantingId,
    matrixSource.dataset.seed,
  );
  w.GuidePage.deactivate();
  assert(
    !d.getElementById("plant-acquisition-dialog").open,
    "Processing lifecycle closes matrix source details without shell assistance",
  );
  return {
    focusedRows: rows.size,
    deferredRows: routeTable.tBodies[0].rows.length,
    checks: [
      "deferred route isolation",
      "incremental matrix order/filter membership",
      "unchanged sort-header identity",
      "numeric sort and column alignment",
      "native row/recipe/source identities and selected state across search; DOM retention for pure sort",
      "one route sort and preference commit per click",
      "independent acquisition column",
      "source dialog",
      "none/all devices",
      "unselected-device visibility applies and restores",
      "live stable-ID matrix prices/title and removed route dialog",
      "explicit route/compare presentation marker",
      "stable-ID lazy records",
      "13 route columns and native content-pack source labels without route acquisition",
      "matrix source lifecycle",
      "cached route identity",
    ],
  };
}
function processingGroups(profile) {
  const make = require("../helpers/dom-environment.cjs").createEnvironment({
    skipAutowidth: true,
    bubbleClicks: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  const app = make(routeFixture(profile.pages.processing));
  const d = app.doc;
  const P = app.context.GuidePage;
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const state = () => plain(P.current().preferences);
  Object.getPrototypeOf(d.createElement("div")).getBoundingClientRect = () => ({
    left: 24,
    right: 120,
    top: 24,
    bottom: 52,
    width: 96,
    height: 28,
  });
  app.route("processing", "all");
  const section = d.getElementById("priority-all");
  const catalogue = json(profile.pages.processing, "processing-catalogue-data");
  const defaults = plain(app.context.ProcessingState.defaults(catalogue));
  const filterFields = [
    "sources",
    "kinds",
    "produceTypes",
    "criterion",
    "search",
    "bestOnly",
  ];
  assert.equal(
    section.querySelectorAll('[data-guide-control-group="filters"]').length,
    1,
  );
  assert.equal(
    section.querySelectorAll('[data-guide-control-group="planning"]').length,
    1,
  );
  assert(
    section.querySelector(
      '[data-guide-control-group="planning"] .machine-picker',
    ),
  );
  assert(
    section.querySelector(
      '[data-guide-control-group="planning"] .priority-rack',
    ),
  );
  assert(
    section.querySelector(
      '[data-guide-control-group="filters"] .priority-criterion',
    ),
  );
  const open = (scope) =>
    section.querySelector('[data-guide-control-group="' + scope + '"]');
  let panel = open("planning");
  deviceField(panel.querySelector(".machine-picker"));
  change(app, panel.querySelector(".priority-rack"), "indoors");
  click(panel.querySelector('[data-device-picker-action="none"]'));
  deviceField(panel.querySelector(".machine-picker"));
  panel = open("filters");
  change(app, panel.querySelector(".priority-criterion"), "gain");
  search(section.querySelector(".priority-search"), "keep-query");
  const beforeFilters = state();
  panel = open("filters");
  click(panel.querySelector('[data-guide-filter-reset="processing"]'));

  const filtered = state();
  assert.deepEqual(filtered.devices, beforeFilters.devices);
  assert.equal(filtered.filters.rack, "indoors");
  for (const field of filterFields) {
    assert.deepEqual(filtered.filters[field], defaults.filters[field]);
  }
  for (const field of [
    "sorts",
    "routeOrder",
    "matrixOrder",
    "visibleColumns",
  ]) {
    assert.deepEqual(
      filtered[field],
      beforeFilters[field],
      "Filter reset preserves " + field,
    );
  }
  search(
    section.querySelector(".priority-search"),
    "query-survives-planning-reset",
  );
  const beforePlan = state();
  panel = open("planning");
  click(panel.querySelector('[data-guide-plan-reset="processing"]'));

  const planned = state();
  assert.deepEqual(planned.devices, defaults.devices);
  assert.equal(planned.filters.rack, defaults.filters.rack);
  for (const field of filterFields) {
    assert.deepEqual(planned.filters[field], beforePlan.filters[field]);
  }
  for (const field of [
    "sorts",
    "routeOrder",
    "matrixOrder",
    "visibleColumns",
  ]) {
    assert.deepEqual(
      planned[field],
      beforePlan[field],
      "Planning reset preserves " + field,
    );
  }
  panel = open("planning");
  change(app, panel.querySelector(".priority-rack"), "indoors");
  change(app, panel.querySelector(".priority-rack"), "outdoors");
  const retained = section.querySelector(
    '[data-guide-plan-reset="processing"]',
  );
  const beforeDispose = state();
  P.dispose();
  click(retained);
  assert.deepEqual(
    state(),
    beforeDispose,
    "Disposed reset cannot mutate the domain",
  );
  return {
    independentResets: true,
    filterFields,
    planningFields: ["devices", "rack"],
    sortAndColumnsPreserved: true,
  };
}
const results = {};
for (const [name, profile] of Object.entries(payload)) {
  results[name] = {
    planting: planting(profile),
    processing: processing(profile),
    processingGroups: processingGroups(profile),
  };
}
const output = path.resolve(
  process.env.GUIDE_CHECK_OUTPUT ||
    path.join(__dirname, "../../.build/pc/validation"),
  "current-views-validation.json",
);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(
  output,
  JSON.stringify(
    {
      status: "passed",
      input,
      artifactBytes: fs.statSync(input).size,
      results,
      scope:
        "Focused actual data and complete packaged scripts; DOM contract only, no browser/layout/performance claim",
    },
    null,
    2,
  ),
);
console.log(
  "PASS current two-environment planting/processing view, calculations, " +
    "devices, source notes and delayed route contracts",
);
