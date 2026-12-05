// Independent component fixture: complete current modules and one actual site.
// The real Chrome suite separately verifies focus and final generated delivery.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const { payload, json } =
  require("../helpers/handbook-fixtures.cjs").loadFixtures();
const work = path.resolve(__dirname, "../..");
const guide = payload.vanilla.pages.fish;
const allFish = json(guide, "fish-data");
const pond = json(guide, "pond-data");
const sites = json(guide, "fishing-sites-data");
const site = sites.sites.find((site) =>
  site.entries.some(
    (entry) =>
      entry.seasons.includes("spring") && entry.issueCodes.length === 0,
  ),
);
assert(site);
const data = { ...sites, sites: [site] };
const ids = new Set(site.entries.map((entry) => entry.fish));
const fish = allFish.filter((fish) => ids.has(fish.id));
pond.fish = pond.fish.filter((fish) => ids.has(fish.id));
const src = (name) =>
  "<script>" + fs.readFileSync(path.join(work, name), "utf8") + "</script>";
const block = (id, data) =>
  '<script id="' +
  id +
  '" type="application/json">' +
  JSON.stringify(data).replaceAll("<", "\\u003c") +
  "</script>";
const boot = `<script>
    window.GUIDE_CONDITION_CONTEXT = { profile: "vanilla" };
    const callbacks = new Set();
    let globalConditions = GuideConditions.defaults();
    window.GuideConditionRuntime = {
      embedded: true,
      current: () => globalConditions,
      onChange(callback) {
        callbacks.add(callback);
        return () => callbacks.delete(callback);
      },
    };
    window.updateTestCoal = (value) => {
      globalConditions = GuideConditions.selectAssumption(
        globalConditions,
        "coalPrice",
        value,
      );
      globalConditions.revision++;
      for (const callback of callbacks) {
        callback(globalConditions);
      }
    };
  </script>`;
const modules = [
  "web/pc/ui/dialog-chrome.js",
  "web/pc/ui/table-toolbar.js",
  "web/pc/ui/table-pagination.js",
  "web/pc/contracts/page-context.js",
  "web/pc/shell/page-bootstrap.js",
  "web/pc/ui/search-text.js",
  "web/pc/ui/presentation.js",
  "web/pc/ui/device-picker.js",
  "web/pc/ui/semantic-columns.js",
  "web/pc/ui/processing-atlas-state.js",
  "web/pc/platform/page-lifecycle.js",
  "web/pc/features/fish/state.js",
  "web/pc/features/fish/storage.js",
  "web/pc/platform/report-visibility.js",
  ".build/pc/browser-runtime/fish-smoking.js",
  ".build/pc/browser-runtime/fish-pond.js",
  "web/pc/features/fish/season-query.js",
  ".build/pc/browser-runtime/fish-sites.js",
  "web/pc/features/fish/sites-presenter.js",
  "web/pc/features/fish/content-model.js",
  "web/pc/features/fish/processing-model.js",
  "web/pc/features/items/model.js",
  "web/pc/features/items/descriptor.js",
  ".build/pc/browser-runtime/fish-prices.js",
  "web/pc/features/fish/application.js",
  "web/pc/features/fish/runtime.js",
  "web/pc/features/fish/content-view.js",
];
const markup = (name) =>
  fs.readFileSync(
    path.join(work, "pipeline/src/stardew_guide/render/templates", name),
    "utf8",
  );
const siteSection = markup("fishing-sites.html");
const siteDialog = markup("fishing-site-dialog.html");
assert(
  !/\$[A-Za-z_{]|__[A-Z][A-Z_]+__/.test(siteSection + siteDialog),
  "Independent site markup must be fully rendered, not an unresolved template",
);
const html =
  '<html data-app-kind="fish" data-guide-profile="vanilla"><head>' +
  src("web/pc/shell/page-startup.js") +
  '</head><body><main class="app-ready">' +
  siteSection +
  "</main>" +
  siteDialog +
  block("fish-data", fish) +
  block("pond-data", pond) +
  block("fishing-sites-data", data) +
  block("fish-source-data", json(guide, "fish-source-data")) +
  block("fish-processing-data", json(guide, "fish-processing-data")) +
  src("web/pc/contracts/effective-input.js") +
  src(".build/pc/browser-runtime/professions.js") +
  "\n" +
  src("web/pc/contracts/global-conditions.js") +
  boot +
  modules.map(src).join("") +
  src("web/pc/features/fish/sites-view.js") +
  src("web/pc/features/fish/columns.js") +
  src("web/pc/shell/embedded-page.js") +
  "</body></html>";
const app = environment(html, new Map(), {
  skipAutowidth: true,
  bubbleClicks: true,
  pageContext: { schemaVersion: 1, contentPacks: null },
});
const $ = (id) => app.doc.getElementById(id);
const order = (table) =>
  [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId);
assert.equal(app.context.GuidePageStartup.current().phase, "ready");
app.route("sites");
function moves(table, id) {
  const header = table.querySelector('th[data-column-id="' + id + '"]');
  const sorter = header.querySelector(".sort-button");
  const before = order(table).indexOf(id);
  const summary = app.doc.querySelector(
    '[data-guide-table-settings="' + table.id + '"]',
  );
  assert(before >= 3);
  assert.equal(table.querySelector(".column-drag-handle"), null);
  if (!summary.parentElement.open) {
    summary.click();
  }
  for (let index = 0; index < 2; index++) {
    summary.parentElement
      .querySelector(
        '[data-guide-column-move="up"][data-guide-column-id="' + id + '"]',
      )
      .click();
    assert.equal(
      $(table.id),
      table,
      "Reordering keeps the actual table instance",
    );
    assert.equal(
      table.querySelector('th[data-column-id="' + id + '"] .sort-button'),
      sorter,
      "The actual sorting control survives consecutive settings moves",
    );
    assert.equal(order(table).indexOf(id), before - index - 1);
  }
  summary.parentElement.open = false;
  for (const row of table.tBodies[0].rows) {
    assert.deepEqual(
      [...row.cells].map((cell) => cell.dataset.columnId),
      order(table),
    );
  }
  return { id, before, after: order(table).indexOf(id) };
}
Object.getPrototypeOf(app.doc.createElement("div")).getBoundingClientRect =
  () => ({ left: 24, right: 120, top: 24, bottom: 52, width: 96, height: 28 });
function shortHeaders(tableId, labels) {
  const table = $(tableId);
  const definitions = app.context.FishState.columnDefinitions(tableId);
  assert.deepEqual(
    Object.fromEntries(
      [...table.tHead.rows[0].cells].map((header) => [
        header.dataset.columnId,
        header
          .querySelector("button[data-key]")
          .textContent.replace(/[↕▼▲]/g, "")
          .trim(),
      ]),
    ),
    labels,
  );
  for (const definition of definitions) {
    const header = table.querySelector(
      'th[data-column-id="' + definition.id + '"]',
    );
    const button = header.querySelector("button[data-key]");
    assert(
      button.title,
      "Every short heading retains its full explicit explanation",
    );
    if (definition.unit) {
      assert(button.title.includes("单位：" + definition.unit));
    }
    assert.equal(button.dataset.key, definition.id);
    const words = {
      raw: ["直卖", "期望收益"],
      smoked: ["加工后", "收益"],
      best: ["择优", "收益"],
    }[definition.id];
    if (words) {
      const lines = [...button.querySelectorAll(".site-column-heading-line")];
      assert.deepEqual(
        lines.map((line) => line.textContent.replace(/[↕▼▲]/g, "")),
        words,
        "Native column ID supplies one explicit readable line boundary without duplicating labels",
      );
      assert(
        lines.every((line) => line.hasAttribute("data-table-measure-nowrap")),
        "Indivisible words keep their actual width through the existing measure contract",
      );
    }
  }
  const smoke = table.querySelector(
    'th[data-column-id="smoked"] button[data-key]',
  );
  assert(smoke.title.includes("扣煤成本"));
  assert(smoke.title.includes("未扣鱼的直卖收益"));
  assert(!smoke.title.includes("加工增值"));
  const raw = table.querySelector('th[data-column-id="raw"] button[data-key]');
  assert(raw.title.includes("按预计品质"));
  assert(raw.title.includes("直卖期望收益"));
  if (tableId === "fishing-sites-table") {
    const best = table.querySelector(
      'th[data-column-id="best"] button[data-key]',
    );
    assert(best.title.includes("每条鱼的每种品质先择优"));
    assert(best.title.includes("捕获占比与持续时长"));
  }
  return definitions.length;
}
const table = $("fishing-sites-table");
assert(table.tBodies[0].rows.length);
const mainHeaders = shortHeaders(table.id, {
  name: "钓点",
  seasonLabel: "季节",
  weatherLabel: "天气",
  raw: "直卖期望收益",
  smoked: "加工后收益",
  best: "择优收益",
  timeLabel: "时段",
  depth: "水深",
  count: "鱼种数",
  fish: "鱼种",
  coverage: "覆盖",
  notes: "备注",
});
app.change($("site-start"), "1200");
app.change($("site-end"), "630");
assert.equal(table.tBodies[0].rows.length, 0);
assert(!$("site-status").hidden);
assert.match($("site-status").textContent, /结束时间必须晚于开始时间/);
$("site-full-day").click();
assert(table.tBodies[0].rows.length);
const main = moves(table, "coverage");
const settings = app.doc.querySelector(
  '[data-guide-table-settings="fishing-sites-table"]',
);
settings.click();
const oldPicker = settings.parentElement;
const showCount = oldPicker.querySelector(
  '[data-guide-column-visible="count"]',
);
showCount.checked = true;
showCount.dispatchEvent({ type: "change" });
settings.click();
const countHeader = table.querySelector('th[data-column-id="count"]');
assert(!countHeader.hidden);
countHeader.querySelector("button").click();
assert.equal(countHeader.getAttribute("aria-sort"), "descending");
assert.equal(
  app.context.GuidePage.current().preferences.groups.sites.sort,
  "count",
);
assert.equal(
  $("fishing-sites-table"),
  table,
  "Changing actual site sorting retains the native table",
);
const replacementPicker = app.doc.querySelector(
  '[data-guide-table-settings="fishing-sites-table"]',
).parentElement;
assert.equal(
  replacementPicker,
  oldPicker,
  "The actual settings node survives sorting",
);
assert.equal(
  app.doc.querySelectorAll('[data-guide-table-settings="fishing-sites-table"]')
    .length,
  1,
);
replacementPicker.open = false;
$("fishing-sites-table").querySelector(".site-open").click();
assert($("site-dialog").open);
const detail = $("site-detail-table");
const detailLabels = ["鱼类", "季节", "时间", "天气", "获取方式", "附加条件"];
assert.deepEqual(
  [...detail.tHead.rows[0].cells].map((cell) => cell.textContent),
  detailLabels,
);
assert.equal(
  detail.querySelectorAll("th button,[data-column-id],th[aria-sort]").length,
  0,
  "Place details keep six fixed display columns without a second economic sort model",
);
assert.equal(
  app.doc.querySelectorAll('[data-guide-table-settings="site-detail-table"]')
    .length,
  0,
);
const detailSnapshot = () =>
  [...$("site-detail-body").rows].map((row) => ({
    id: row.dataset.recordId,
    fishId: row.dataset.fishId,
    habitatId: row.dataset.habitatId,
    cells: [...row.cells].map((cell) => cell.textContent),
  }));
const api = app.context.GuideFishPage;
const expectedDetail = api.application().siteDetail(site.id);
const detailRows = detailSnapshot();
assert(detailRows.length);
assert.equal(detailRows.length, expectedDetail.rows.length);
assert.equal($("site-dialog").dataset.siteId, site.id);
assert.equal($("site-detail-empty").hidden, true);
for (const [index, row] of detailRows.entries()) {
  const expected = expectedDetail.rows[index];
  assert.equal(row.id, expected.rowId);
  assert.equal(row.fishId, expected.fishId);
  assert.equal(row.habitatId, expected.habitatId);
  assert.equal(
    row.id,
    JSON.stringify(["site-habitat", site.id, row.fishId, row.habitatId]),
  );
  assert.equal(row.cells.length, 6);
  assert.deepEqual(
    row.cells.slice(1),
    ["season", "time", "weather", "method", "notes"].map(
      (key) => expected[key],
    ),
  );
  const name = $("site-detail-body").rows[index].cells[0];
  assert(name.textContent.includes(expected.name));
  assert.equal(
    name.querySelector("small").textContent,
    [expected.en, expected.pack].filter(Boolean).join(" · "),
  );
}
const detailNote = $("site-dialog-note").textContent;
assert(detailNote.includes("全部季节"));
assert(!/期望|占比|扣煤|g\/条/.test(detailNote));
$("site-detail-search").value = "__no_capture_record__";
$("site-detail-search").dispatchEvent({ type: "input" });
assert.equal($("site-detail-body").rows.length, 0);
assert.equal($("site-detail-empty").hidden, false);
$("site-detail-search").value = "";
$("site-detail-search").dispatchEvent({ type: "input" });
assert.deepEqual(detailSnapshot(), detailRows);
assert.equal($("site-detail-empty").hidden, true);
const controls = $("site-search");
controls.value = "no-current-query-match";
controls.dispatchEvent({ type: "input" });
assert.equal(
  $("fishing-sites-table").tBodies[0].rows.length,
  0,
  "An edited input already matches its saved value but still invalidates the query",
);
controls.value = "";
controls.dispatchEvent({ type: "input" });
assert($("fishing-sites-table").tBodies[0].rows.length);
const snapshot = () => {
  const state = app.context.GuidePage.current();
  return api.application().sites(state.preferences, state.conditions).rows;
};
const beforePrices = snapshot();
app.context.updateTestCoal(12);
const afterPrices = snapshot();
assert.deepEqual(
  detailSnapshot(),
  detailRows,
  "Coal prices do not change place capture information",
);
assert.equal($("site-dialog-note").textContent, detailNote);
assert.deepEqual(
  afterPrices.map((row) => row.rowId),
  beforePrices.map((row) => row.rowId),
);
let repriced = 0;
for (const row of afterPrices) {
  const before = beforePrices.find((value) => value.rowId === row.rowId);
  assert.equal(row.raw, before.raw);
  if (row.smoked != null) {
    assert(Math.abs(row.smoked - before.smoked - 238) < 1e-8);
    repriced++;
  }
}
assert(
  repriced,
  "External main-table proceeds still consume the real coal condition",
);
// Visibility participates in presentation only while a literal main-table query is active.
const tableId = "fishing-sites-table";
const originalVisible = api.visibleColumns(tableId);
const withoutFish = originalVisible.filter((id) => id !== "fish");
const emptyQueryTable = $(tableId);
api.setTableSettings(tableId, { visible: withoutFish });
assert.equal(
  $(tableId),
  emptyQueryTable,
  "Empty-query visibility preserves the actual table",
);
api.setTableSettings(tableId, { visible: originalVisible });
assert.equal($(tableId), emptyQueryTable);
const example = snapshot().find((row) =>
  row.fishEntries.some((fish) => !row.site.name.includes(fish.name)),
);
const query = example.fishEntries.find(
  (fish) => !example.site.name.includes(fish.name),
).name;
controls.value = query;
controls.dispatchEvent({ type: "input" });
const queriedTable = $(tableId);
const calculated = (rows) =>
  JSON.stringify(
    rows.map(({ rowId, raw, smoked, best }) => ({ rowId, raw, smoked, best })),
  );
const expected = calculated(snapshot());
const beforeContexts = queriedTable.querySelectorAll(
  ".guide-search-match-context",
).length;
assert(queriedTable.tBodies[0].rows.length);
api.setTableSettings(tableId, { visible: withoutFish });
assert.equal(
  $(tableId),
  queriedTable,
  "Nonempty-query visibility refreshes cells while preserving the actual table and settings",
);
assert(
  $(tableId).querySelectorAll(".guide-search-match-context").length >
    beforeContexts,
);
assert.equal(
  calculated(snapshot()),
  expected,
  "Column visibility changes neither row ordering nor modeled values",
);
api.setTableSettings(tableId, { visible: originalVisible });
assert.equal(
  $(tableId).querySelectorAll(".guide-search-match-context").length,
  beforeContexts,
  "Restoring matching text removes redundant excerpts",
);
controls.value = "";
controls.dispatchEvent({ type: "input" });
const retained = [
  $("fishing-sites-table").querySelector(".site-open"),
  ...app.doc
    .querySelector('[data-guide-table-pagination="fishing-sites-table"]')
    .querySelectorAll("button"),
];
const open = $("site-dialog").open;
app.context.GuidePage.deactivate();
assert(open);
assert.equal($("site-dialog").open, false);
for (const button of retained) {
  button.click();
}
assert.equal(
  $("site-dialog").open,
  false,
  "Parked retained buttons cannot reopen the dialog",
);
app.context.GuidePage.dispose();
assert(app.context.GuidePage.isDisposed());
const after = $("site-detail-table").innerHTML;
const stored = JSON.stringify([...app.storage]);
for (const button of retained) {
  button.click();
}
assert.equal($("site-dialog").open, false);
assert.equal($("site-detail-table").innerHTML, after);
assert.equal(JSON.stringify([...app.storage]), stored);
{
  const expanded = {
    ...data,
    sites: Array.from({ length: 25 }, (_, index) => ({
      ...site,
      id: JSON.stringify([site.locationId, "fixture-site", index]),
    })),
  };
  const current = environment(
    html.replace(
      block("fishing-sites-data", data),
      block("fishing-sites-data", expanded),
    ),
    new Map(),
    {
      skipAutowidth: true,
      bubbleClicks: true,

      pageContext: { schemaVersion: 1, contentPacks: null },
    },
  );
  const doc = current.doc;
  const P = current.context.GuideFishPage;
  current.route("sites");
  const table = doc.getElementById("fishing-sites-table");
  const head = table.tHead.rows[0];
  const settings = doc.querySelector(
    '[data-guide-table-settings="fishing-sites-table"]',
  );
  const pager = doc.querySelector(
    '[data-guide-table-pagination="fishing-sites-table"]',
  );
  const shown = () =>
    [...table.tBodies[0].rows].map((row) => row.dataset.recordId);
  const all = () =>
    [...P.application().sites(P.preferences(), P.conditions()).rows].map(
      (row) => row.rowId,
    );
  assert(all().length > 80);
  assert.deepEqual(shown(), all().slice(0, 40));
  pager.querySelectorAll("button")[1].click();
  assert.deepEqual(shown(), all().slice(40, 80));
  const first = shown()[0];
  const row = table.tBodies[0].rows[0];
  P.setTableSettings(table.id, {
    visible: P.visibleColumns(table.id).filter((id) => id !== "fish"),
  });
  assert.equal(shown()[0], first);
  assert.equal(table.tBodies[0].rows[0], row);
  assert.equal(table.tHead.rows[0], head);
  assert.equal(
    doc.querySelector('[data-guide-table-settings="fishing-sites-table"]'),
    settings,
  );
  P.deactivate();
  P.activate({ view: "sites" });
  assert.equal(shown()[0], first);
  table.querySelector('th[data-column-id="name"] button').click();
  assert.deepEqual(
    shown(),
    all().slice(0, 40),
    "Sorting the full site scenarios resets page1",
  );
  const jump = pager.querySelector("input");
  jump.value = String(Math.ceil(all().length / 40));
  pager.querySelectorAll("button")[2].click();
  assert.deepEqual(shown(), all().slice(-(((all().length - 1) % 40) + 1)));
  const input = doc.getElementById("site-search");
  input.value = site.name;
  input.dispatchEvent({ type: "input" });
  assert.deepEqual(
    shown(),
    all().slice(0, 40),
    "A business query resets the current site page",
  );
  P.dispose();
  assert.equal(doc.querySelector(".guide-table-pagination"), null);
}
console.log(
  JSON.stringify({
    status: "passed",
    scope:
      "Independent current component DOM contract, not candidate/browser acceptance",
    main,
    details: {
      fixedColumns: detailLabels,
      captureRecords: detailRows.length,
      nativeFishAndHabitatIds: true,
      searchRestores: true,
      noEconomicColumnsOrSavedSettings: true,
    },
    shortHeaders: {
      main: mainHeaders,
      explicitTitlesAndUnits: true,
      smokeAfterCoalNotGain: true,
    },
    retainedTableAndSortControl: true,
    dynamicSortSettingsPreserved: true,
    inputInvalidation: true,
    externalProceedsRepriced: repriced,
    placeDetailsUnchangedByCoal: true,
    deactivateClosesDetail: true,
    retainedButtonsRejectedAfterDeactivateAndDispose: retained.length,
  }),
);
