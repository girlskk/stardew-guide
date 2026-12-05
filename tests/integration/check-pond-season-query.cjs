// Complete current controller from the declared candidate, with small explicit
// actual-data fixtures. This DOM contract check makes no browser/layout claim.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const Fixtures = require("../helpers/handbook-fixtures.cjs").loadFixtures();
const { environment } = require("../helpers/dom-environment.cjs");
const { payload, json, input } = Fixtures;
const independent = process.argv.includes("--fixture");
const work = path.resolve(__dirname, "../..");
const seasons = ["spring", "summer", "fall", "winter"];
const ids = new Set(["136", "145", "151", "698", "707"]);
const replaceJSON = (html, id, value) =>
  html.replace(
    new RegExp('(<script\\b[^>]*id="' + id + '"[^>]*>)[\\s\\S]*?(<\\/script>)'),
    (_, open, close) =>
      open + JSON.stringify(value).replaceAll("<", "\\u003c") + close,
  );
function fixture(profile, { partial = false, unknown = false } = {}) {
  let html = payload[profile].pages.fish;
  const fish = json(html, "fish-data").filter((fish) => ids.has(fish.id));
  const ponds = json(html, "pond-data");
  const sites = json(html, "fishing-sites-data");
  if (unknown) {
    fish.find((fish) => fish.id === "151").habitats = [];
  }
  ponds.fish = ponds.fish.filter((fish) => ids.has(fish.id));
  sites.sites = sites.sites
    .map((site) => ({
      ...site,
      entries: site.entries.filter((entry) => ids.has(entry.fish)),
    }))
    .filter((site) => site.entries.length);
  if (independent) {
    const boot = `
        window.GUIDE_CONDITION_CONTEXT = {
          profile: document.documentElement.dataset.guideProfile,
        };
        window.GuideConditionRuntime = {
          embedded: true,
          current: () => GuideConditions.defaults(),
          onChange: () => () => {},
        };
        window.reportVisibility = {
          isVisible: (node) => !node.closest("[role=tabpanel]")?.hidden,
          register(callback) {
            this.callback = callback;
          },
          refresh() {
            this.callback?.();
          },
        };
      `;
    const sources = [
      "web/pc/ui/dialog-chrome.js",
      "web/pc/ui/table-toolbar.js",
      "web/pc/ui/table-pagination.js",
      "web/pc/ui/search-text.js",
      "web/pc/ui/search-choice.js",
      "web/pc/contracts/page-context.js",
      "web/pc/shell/page-startup.js",
      "web/pc/shell/page-bootstrap.js",
      "web/pc/contracts/effective-input.js",
      ".build/pc/browser-runtime/professions.js",
      "web/pc/contracts/global-conditions.js",
      "web/pc/ui/device-picker.js",
      "web/pc/ui/semantic-columns.js",
      "web/pc/platform/page-lifecycle.js",
      "web/pc/ui/presentation.js",
      "web/pc/ui/column-order.js",
      "web/pc/ui/processing-atlas-state.js",
      "web/pc/features/fish/state.js",
      "web/pc/features/fish/storage.js",
      ".build/pc/browser-runtime/fish-smoking.js",
      ".build/pc/browser-runtime/fish-pond.js",
      "web/pc/features/fish/processing-model.js",
      "web/pc/features/fish/season-query.js",
      ".build/pc/browser-runtime/fish-sites.js",
      "web/pc/features/fish/sites-presenter.js",
      "web/pc/features/fish/content-model.js",
      "web/pc/features/items/model.js",
      "web/pc/features/items/descriptor.js",
      ".build/pc/browser-runtime/fish-prices.js",
      "web/pc/features/fish/application.js",
      "web/pc/features/fish/runtime.js",
      "web/pc/features/fish/content-view.js",
      "web/pc/features/fish/ponds.js",
    ];
    const markup = (name) =>
      fs.readFileSync(
        path.join(work, "pipeline/src/stardew_guide/render/templates", name),
        "utf8",
      );
    const section = markup("fish-ponds.html");
    const dialog = markup("fish-pond-dialog.html");
    assert(
      !/\$[A-Za-z_{]|__[A-Z][A-Z_]+__/.test(section + dialog),
      "Independent pond markup must be fully rendered, not an unresolved template",
    );
    html =
      '<html data-app-kind="fish" data-guide-profile="' +
      ponds.snapshot.profile +
      '"><body><main>' +
      section +
      "</main>" +
      dialog +
      '<script id="fish-data" type="application/json">' +
      JSON.stringify(fish).replaceAll("<", "\\u003c") +
      '</script><script id="pond-data" type="application/json">' +
      JSON.stringify(ponds).replaceAll("<", "\\u003c") +
      '</script><script id="fishing-sites-data" type="application/json">' +
      JSON.stringify(sites) +
      '</script><script id="fish-processing-data" type="application/json">' +
      JSON.stringify(
        json(payload[profile].pages.fish, "fish-processing-data"),
      ).replaceAll("<", "\\u003c") +
      '</script><script id="fish-source-data" type="application/json">' +
      JSON.stringify(json(payload[profile].pages.fish, "fish-source-data")) +
      "</script><script>" +
      boot +
      "</script>" +
      sources
        .map(
          (source) =>
            "<script>" +
            fs.readFileSync(path.join(work, source), "utf8") +
            "</script>",
        )
        .join("") +
      `<script>
        window.GuideEmbeddedRoute = (packet) => {
          window.GuidePage.activate({ view: packet.view });
          window.reportVisibility.refresh();
        };
      </script></body></html>`;
  }
  html = replaceJSON(
    replaceJSON(replaceJSON(html, "fish-data", fish), "pond-data", ponds),
    "fishing-sites-data",
    sites,
  );
  html = html.replace(
    /<option(?![^>]*\bvalue=)([^>]*)>([^<]*)<\/option>/g,
    (_, attributes, text) =>
      "<option" +
      attributes +
      ' value="' +
      text.replaceAll('"', "&quot;") +
      '">' +
      text +
      "</option>",
  );
  return { html, fish, ponds, partial };
}
const $ = (app, id) => app.doc.getElementById("pond-" + id);
const change = (app, id, value) => {
  const control = $(app, id);
  if (id === "material-item") {
    control.click();
    const option = $(app, "material-item-options").querySelector(
      "[data-guide-choice-id=" + JSON.stringify(value) + "]",
    );
    assert(option);
    option.click();
  } else if (control.tagName === "INPUT") {
    control.value = value;
    control.dispatchEvent({ type: "input" });
  } else {
    app.change(control, value);
  }
};
const expectedSeasons = (fish, partial) =>
  seasons.filter((season) =>
    fish.habitats.some(
      (habitat) =>
        !habitat.magic &&
        (!partial || habitat.contentPack === "V") &&
        habitat.seasons.includes(season),
    ),
  );
function values(app, mode) {
  const result = new Map();
  for (const row of $(app, mode === "economy" ? "body" : "material-body")
    .rows) {
    const identity =
      row.dataset.fishId +
      (mode === "materials" ? "|" + row.dataset.materialId : "");
    result.set(
      identity,
      Object.fromEntries(
        [...row.querySelectorAll("td[data-key]")].map((cell) => [
          cell.dataset.key,
          { value: cell.dataset.value, text: cell.textContent },
        ]),
      ),
    );
  }
  return result;
}
function checkRows(app, fixture, mode, selection, baseline) {
  const expected = new Set(
    fixture.ponds.fish
      .filter(
        (fish) =>
          fish.canPond &&
          (!fixture.partial || fish.contentPack === "V") &&
          (selection === "all" ||
            expectedSeasons(
              fixture.fish.find((record) => record.id === fish.id),
              fixture.partial,
            ).includes(selection)),
      )
      .map((fish) => fish.id),
  );
  const actual = values(app, mode);
  if (mode === "economy") {
    assert.deepEqual([...actual.keys()].sort(), [...expected].sort());
  } else {
    assert.deepEqual(
      [...actual.keys()].sort(),
      [...baseline.keys()]
        .filter((key) => expected.has(key.split("|")[0]))
        .sort(),
    );
  }
  for (const [id, record] of actual) {
    assert.deepEqual(
      record,
      baseline.get(id),
      "Query cannot change amount, probability or other cells: " + id,
    );
  }
  assert.equal($(app, "season").value, selection);
  assert.equal($(app, "material-season").value, selection);
  return actual;
}
const summaries = [];
for (const profile of ["vanilla", "modded"]) {
  const source = fixture(profile);
  const storage = new Map();
  const stats = { created: 0, storageWrites: 0, writtenKeys: [] };
  const app = environment(source.html, storage, {
    skipAutowidth: true,
    stats,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  app.route("ponds");
  assert(app.doc.querySelector(".pond-tabs.guide-view-tabs"));
  assert.equal($(app, "season").value, "all");
  assert.equal($(app, "material-season").value, "all");
  const cachedRow = $(app, "body").rows[0];
  assert(cachedRow);
  app.context.GuidePage.deactivate();
  app.context.GuidePage.activate({ view: "ponds" });
  assert.equal(
    $(app, "body").rows[0],
    cachedRow,
    "Same-state cached activation preserves the actual economic row",
  );
  const originalColumns =
    app.context.GuidePage.current().preferences.columns["pond-table"];
  app.context.GuideFishPage.setTableSettings("pond-table", {
    order: [
      originalColumns[0],
      originalColumns[2],
      originalColumns[1],
      ...originalColumns.slice(3),
    ],
  });
  assert.equal(
    $(app, "body").rows[0],
    cachedRow,
    "A column-only state change cannot rebuild economic rows",
  );
  const economy = values(app, "economy");
  $(app, "materials-tab").click();
  change(app, "material-item", "all");
  const materials = values(app, "materials");
  $(app, "economy-tab").click();
  // Current-source component check: only an active literal query makes
  // visibility a row-presentation dependency; model amounts stay untouched.
  if (independent) {
    for (const mode of ["economy", "materials"]) {
      const api = app.context.GuideFishPage;
      const tableId = mode === "economy" ? "pond-table" : "pond-material-table";
      const bodyId = mode === "economy" ? "body" : "material-body";
      const searchId = mode === "economy" ? "search" : "material-search";
      $(app, mode === "economy" ? "economy-tab" : "materials-tab").click();
      const original = api.visibleColumns(tableId);
      const withoutSource = original.filter((id) => id !== "pack");
      const initial = $(app, bodyId).rows[0];
      api.setTableSettings(tableId, { visible: withoutSource });
      assert.equal(
        $(app, bodyId).rows[0],
        initial,
        "Empty-query visibility keeps existing pond rows",
      );
      api.setTableSettings(tableId, { visible: original });
      change(app, searchId, "原版");
      const rowsBefore = [...$(app, bodyId).rows];
      assert(rowsBefore.length);
      const amounts = values(app, mode);
      const contextBefore = $(app, bodyId).querySelectorAll(
        ".guide-search-match-context",
      ).length;
      api.setTableSettings(tableId, { visible: withoutSource });
      assert.notEqual($(app, bodyId).rows[0], rowsBefore[0]);
      assert(
        $(app, bodyId).querySelectorAll(".guide-search-match-context").length >
          contextBefore,
        "Hiding the source supplies the existing model match excerpt",
      );
      assert.deepEqual(
        values(app, mode),
        amounts,
        "Query visibility changes neither native row ordering nor amounts",
      );
      api.setTableSettings(tableId, { visible: original });
      assert.equal(
        $(app, bodyId).querySelectorAll(".guide-search-match-context").length,
        contextBefore,
      );
      change(app, searchId, "");
    }
  }
  $(app, "economy-tab").click();
  const key = "stardew-guide-fish-v9:" + source.ponds.snapshot.profile;
  assert.equal(
    app.context.GuidePage.storageKey,
    key,
    "Shared season uses the current fish preference owner",
  );
  const poolBefore = JSON.stringify(app.context.GuideFishContent.allFish);
  assert(
    poolBefore && JSON.parse(poolBefore).length === source.fish.length,
    "Competition pool has the explicit complete fixture records",
  );
  for (const season of seasons) {
    const before = stats.writtenKeys.filter((value) => value === key).length;
    change(app, "season", season);
    assert.equal(
      stats.writtenKeys.filter((value) => value === key).length,
      before + 1,
      "One shared season selection saves once",
    );
    checkRows(app, source, "economy", season, economy);
    $(app, "materials-tab").click();
    checkRows(app, source, "materials", season, materials);
    $(app, "economy-tab").click();
  }
  assert.equal(
    JSON.stringify(app.context.GuideFishContent.allFish),
    poolBefore,
    "Season query cannot replace the competition fish pool",
  );
  change(app, "season", "winter");
  $(app, "body").querySelector('tr[data-fish-id="151"] button').click();
  const title = $(app, "title").textContent;
  const detail = $(app, "detail-body").innerHTML;
  change(app, "season", "spring");
  assert.equal($(app, "dialog").open, true);
  assert.equal($(app, "title").textContent, title);
  assert.equal(
    $(app, "detail-body").innerHTML,
    detail,
    "Filtering cannot change the open fish or its probabilities",
  );
  $(app, "dialog").close();
  change(app, "search", "Squid");
  assert.equal($(app, "body").rows.length, 0, "Season and search intersect");
  change(app, "season", "winter");
  assert.deepEqual([...values(app, "economy").keys()], ["151"]);
  change(app, "search", "");
  $(app, "materials-tab").click();
  change(app, "material-season", "summer");
  checkRows(app, source, "materials", "summer", materials);
  $(app, "economy-tab").click();
  checkRows(app, source, "economy", "summer", economy);
  const other = environment(fixture(profile).html, storage, {
    skipAutowidth: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  other.route("ponds");
  assert.equal($(other, "season").value, "summer");
  change(other, "season", "fall");
  const writes = stats.storageWrites;
  app.route("ponds");
  assert.equal(stats.storageWrites, writes, "Cache restore does not write");
  checkRows(app, source, "economy", "fall", economy);
  const saved = JSON.parse(storage.get(key));
  assert.equal(saved.schemaVersion, 9);
  assert.equal(saved.pondSeason, "fall");
  for (const group of ["pond-economy", "pond-materials"]) {
    assert(
      !Object.hasOwn(saved.groups[group], "season"),
      "Shared season does not leak into two view preference groups",
    );
  }
  storage.set(key, "{broken");
  app.route("ponds");
  assert.equal(
    $(app, "season").value,
    "all",
    "Malformed current value defaults to all",
  );
  for (const bad of [
    { schemaVersion: 8, pondSeason: "spring" },
    { schemaVersion: 9, pondSeason: "autumn" },
    { schemaVersion: 9, pondSeason: null },
  ]) {
    storage.set(key, JSON.stringify(bad));
    app.route("ponds");
    assert.equal($(app, "season").value, "all");
  }
  const unknownSource = fixture(profile, { unknown: true });
  const unknown = environment(unknownSource.html, new Map(), {
    skipAutowidth: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  unknown.route("ponds");
  assert(
    $(unknown, "body")
      .querySelector('tr[data-fish-id="151"]')
      .textContent.includes("未标注适用季节"),
  );
  change(unknown, "season", "winter");
  assert(!$(unknown, "body").querySelector('tr[data-fish-id="151"]'));
  const denied = {
    get() {
      throw new Error("storage denied");
    },
    set() {
      throw new Error("storage denied");
    },
  };
  const blocked = environment(source.html, denied, {
    skipAutowidth: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  blocked.route("ponds");
  change(blocked, "season", "winter");
  blocked.route("ponds");
  assert.equal($(blocked, "season").value, "winter");
  assert.equal($(blocked, "material-season").value, "winter");
  if (profile === "modded") {
    const partialSource = fixture(profile, { partial: true });
    const partial = environment(partialSource.html, new Map(), {
      skipAutowidth: true,
      pageContext: { schemaVersion: 1, contentPacks: [] },
    });
    partial.route("ponds");
    const base = values(partial, "economy");
    change(partial, "season", "spring");
    checkRows(partial, partialSource, "economy", "spring", base);
    assert(
      !$(partial, "body").querySelector('tr[data-fish-id="698"]'),
      "Disabled East Scarp habitats cannot make base sturgeon a spring fish",
    );
    change(partial, "season", "winter");
    assert($(partial, "body").querySelector('tr[data-fish-id="698"]'));
  }
  summaries.push({
    profile,
    fish: source.fish.length,
    queries: seasons,
    sharedKey: key,
    unknownFixture: "151 habitats=[]",
    storedOncePerChange: true,
    unchangedAmountsAndProbabilities: true,
    sameStateCacheAndColumnChangesPreserveRows: true,
  });
}
const report = {
  status: "passed",
  input,
  mode: independent
    ? "Independent component fixture built from complete current source and " +
      "small explicit actual-data inputs; not candidate/browser acceptance"
    : "Complete candidate scripts with explicit small actual-data/synthetic " +
      "unknown/storage fixtures; no source overlay or browser claim",
  summaries,
};
console.log(JSON.stringify(report));
console.log(
  "PASS pond shared object-season queries: three scenarios, one current " +
    "owner, both views, search, unchanged economics/probabilities, " +
    "details, partial content, cache and rejected storage",
);
