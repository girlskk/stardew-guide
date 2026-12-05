// Independent component contract: current complete modules, explicit small data.
// This does not substitute source into candidate or browser acceptance.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const work = path.resolve(__dirname, "../..");
const read = (relative) => fs.readFileSync(path.join(work, relative), "utf8");
const template = (name) =>
  read("pipeline/src/stardew_guide/render/templates/" + name);
const sources = [
  "web/pc/ui/dialog-chrome.js",
  "web/pc/ui/table-toolbar.js",
  "web/pc/ui/table-pagination.js",
  "web/pc/ui/search-text.js",
  "web/pc/ui/search-choice.js",
  ".build/pc/browser-runtime/professions.js",
  "web/pc/contracts/global-conditions.js",
  "web/pc/contracts/effective-input.js",
  "web/pc/ui/device-picker.js",
  "web/pc/ui/semantic-columns.js",
  "web/pc/platform/page-lifecycle.js",
  "web/pc/ui/presentation.js",
  "web/pc/ui/column-order.js",
  "web/pc/ui/processing-atlas-state.js",
  "web/pc/features/fish/state.js",
  "web/pc/features/fish/storage.js",
  "web/pc/features/fish/runtime.js",
  "web/pc/features/fish/content-model.js",
  ".build/pc/browser-runtime/fish-smoking.js",
  ".build/pc/browser-runtime/fish-pond.js",
  "web/pc/features/fish/processing-model.js",
  "web/pc/features/fish/season-query.js",
  ".build/pc/browser-runtime/fish-sites.js",
  "web/pc/features/fish/sites-presenter.js",
  "web/pc/features/items/model.js",
  "web/pc/features/items/descriptor.js",
  ".build/pc/browser-runtime/fish-prices.js",
  "web/pc/features/fish/application.js",
  "web/pc/features/fish/content-view.js",
  "web/pc/features/fish/habitats.js",
  "web/pc/features/fish/prices.js",
  "web/pc/features/fish/smoking.js",
  "web/pc/features/fish/ponds.js",
];
const selections = [
  ["pack", "raw", "raw-fish-table"],
  ["smoke-pack", "smoking", "smoking-table"],
  ["pond-pack", "pond-economy", "pond-table"],
  ["pond-material-pack", "pond-materials", "pond-material-table"],
];
function fixture(
  storage,
  {
    selection = null,
    label = "同名来源",
    habitatCollision = false,
    mixedDetails = false,

    replicas = 1,
    embedded = true,
    realVisibility = false,
  } = {},
) {
  const records = [
    ["local", "V"],
    ["foreign", "RSV"],
  ].map(([id, contentPack]) => ({
    id,
    contentPack,
    pack: label,
    name: id,
    en: id,
    legendary: id === "foreign",
    base: 10,
    habitatSeasons: ["spring"],
    habitatSeasonText: "春",
    habitatTimeText: "全天",
    habitatLocationText: "explicit place",
    habitatVaries: false,
    habitats: (habitatCollision
      ? [
          ["Town", null, "相同地点"],
          ["Town", null, "另一译名"],
          ["Town", "River", "相同地点"],
          ["Forest", null, "相同地点"],
        ]
      : [["Town", null, "explicit place"]]
    ).map(([locationId, locationAreaId, location]) => ({
      habitatId: JSON.stringify([id, locationId, locationAreaId]),
      contentPack,
      magic: false,
      seasons: ["spring"],
      season: "spring",
      time: "全天",
      location,
      locationId,
      locationAreaId,
      capture: { times: [[600, 2600]] },
      weather: "all",
      method: "rod",
      notes: "",
      sources: [],
    })),
    catchProfile: {
      methodId: "rod",
      difficulty: 20,
      motionId: "mixed",
      minLengthInches: 1,
      maxLengthInches: 10,
      sourceRefs: ["fixture:current-fish"],
    },
    prices: [
      [10, 12, 15, 20],
      [12, 15, 18, 25],
      [15, 18, 22, 30],
    ],
    riveraPrices: [
      [10, 12, 15, 20],
      [12, 15, 18, 25],
      [15, 18, 22, 30],
    ],
    smoked: [
      [
        [20, 24, 30, 40],
        [24, 30, 36, 50],
        [30, 36, 44, 60],
      ],
      [
        [28, 33, 42, 56],
        [33, 42, 50, 70],
        [42, 50, 61, 84],
      ],
    ],
    riveraSmoked: [
      [
        [20, 24, 30, 40],
        [24, 30, 36, 50],
        [30, 36, 44, 60],
      ],
      [
        [28, 33, 42, 56],
        [33, 42, 50, 70],
        [42, 50, 61, 84],
      ],
    ],
  }));
  if (replicas > 1) {
    const originals = [...records];
    records.splice(
      0,
      records.length,
      ...Array.from({ length: replicas }, (_, index) => {
        const fish = originals[index % originals.length];
        const id = "native-fixture:" + index;
        return {
          ...fish,
          id,
          name: "测试鱼" + index,
          en: "fixture fish " + index,
          habitats: fish.habitats.map((habitat) => ({
            ...habitat,
            habitatId: JSON.stringify([
              id,
              habitat.locationId,
              habitat.locationAreaId,
            ]),
          })),
        };
      }),
    );
  }
  if (mixedDetails) {
    for (const fish of records) {
      fish.habitats.push({
        ...fish.habitats[0],
        habitatId: "mixed:" + fish.id,
        contentPack: "RSV",
        location: "跨来源地点",
        locationId: "RSVLocation",
      });
    }
  }
  const ponds = {
    snapshot: { profile: "modded" },
    fish: records.map((fish) => ({
      id: fish.id,
      contentPack: fish.contentPack,
      pack: fish.pack,
      name: fish.name,
      en: fish.en,
      notes: [],
      canPond: true,
      maxPopulation: 1,
      initialPopulation: 1,
      gates: [],
      ruleId: "fixture-rule",
      source: "fixture-source",
      breeds: false,
      spawnDays: 0,
      roePrice: 0,
      agedPrice: 0,
      artisanAgedPrice: 0,
      agedMinutes: 0,
      rewards: [
        {
          id: "382",
          rewardRuleId: "reward:382",
          contentPack: "V",
          name: "煤炭",
          roe: false,
          reachable: true,
          min: 1,
          max: 1,
          population: 1,
          salePrice: 10,
          category: 0,
          type: "Basic",
        },
        ...(mixedDetails
          ? [
              {
                id: "535",
                rewardRuleId: "reward:535",
                contentPack: "RSV",
                name: "跨来源晶球",
                roe: false,
                reachable: true,
                min: 1,
                max: 1,
                population: 1,
                salePrice: 20,
                category: 0,
                type: "Basic",
              },
            ]
          : []),
      ],
      byPopulation: {
        1: {
          roeMean: 0,
          probabilities: mixedDetails ? [0.1, 0.2] : [0.1],
          anyChance: mixedDetails ? 0.3 : 0.1,
        },
      },
    })),
  };
  const raw =
    '<section id="app-fish-raw"' +
    template("fish-page.html")
      .split('<section id="app-fish-raw"')[1]
      .split("</section>")[0] +
    "</section>";
  const markup =
    raw + template("fish-smoking.html") + template("fish-ponds.html");
  const block = (id, value) =>
    '<script id="' +
    id +
    '" type="application/json">' +
    JSON.stringify(value) +
    "</script>";
  const boot =
    "<script>window.GUIDE_CONTENT_PACKS=" +
    JSON.stringify(selection) +
    ';window.GUIDE_CONDITION_CONTEXT={profile:"modded"};</script>';
  const runtime =
    "<script>window.GuideConditionRuntime={embedded:" +
    embedded +
    ",current:()=>GuideConditions.defaults(),onChange:()=>()=>{}};</script>";
  const html =
    '<html data-app-kind="fish" data-guide-profile="modded"><head><script>' +
    read("web/pc/shell/page-startup.js") +
    '</script></head><body><main class="app-ready">' +
    markup +
    "</main>" +
    template("fish-habitat-dialog.html") +
    template("fish-pond-dialog.html") +
    template("fishing-site-dialog.html") +
    block("fish-processing-data", {
      profile: "modded",
      priceEvents: {},
      inputs: [],
      devices: [],
      objects: {},
      equipmentIds: [],
      machines: {},
      scope: "Explicit empty fish processing fixture",
    }) +
    block("fish-data", records) +
    block("pond-data", ponds) +
    block("fishing-sites-data", {
      profile: "modded",
      sites: [],
    }) +
    block("fish-source-data", [
      { id: "V", label },
      { id: "RSV", label },
    ]) +
    boot +
    (realVisibility
      ? "<script>" + read("web/pc/platform/report-visibility.js") + "</script>"
      : "") +
    sources
      .map(
        (relative, index) =>
          "<script>" +
          read(relative) +
          "</script>" +
          (index === 0 ? runtime : ""),
      )
      .join("") +
    "<script>" +
    read("web/pc/shell/embedded-page.js") +
    "</script></body></html>";
  const app = environment(html, storage, { bubbleClicks: true });
  assert.equal(app.context.GuidePageStartup.current().phase, "ready");
  app.context.GuidePage.activate({ view: "prices" });
  return app;
}
const $ = (app, id) => app.doc.getElementById(id);
const ids = (app, id) =>
  [...$(app, id).tBodies[0].rows].map((row) => row.dataset.fishId);
function input(app, id, value) {
  const control = $(app, id);
  control.value = value;
  control.dispatchEvent({ type: "input" });
}
const options = (app, id) => [
  ...$(app, id).querySelectorAll("[data-device-picker-option]"),
];
function choose(app, id, selected) {
  const picker = $(app, id).querySelector("details");
  for (const option of options(app, id)) {
    const checked = selected.includes(option.value);
    if (option.checked !== checked) {
      option.checked = checked;
      for (const listener of picker._events.change) {
        listener({ target: option });
      }
    }
  }
}
const sourceSelection = (app, group) =>
  JSON.parse(
    JSON.stringify(
      app.context.GuidePage.current().preferences.groups[group].contentPacks,
    ),
  );
const oldKey = "stardew-guide-fish-v2:modded";
const currentKey = "stardew-guide-fish-v9:modded";
const oldValue = JSON.stringify({
  schemaVersion: 2,
  groups: { raw: { contentPack: "RSV", search: "old-query" } },
});
const storage = new Map([[oldKey, oldValue]]);
const app = fixture(storage);
assert.equal(app.context.GuidePage.storageKey, currentKey);
assert.equal($(app, "search").value, "");
assert.equal(storage.has(currentKey), false);
assert.equal(storage.get(oldKey), oldValue);
const siteGroup = app.context.GuidePage.group("sites", {});
siteGroup.update({ weather: "rain" });
assert.equal(siteGroup.read().weather, "rain");
app.context.GuidePage.setTableSettings("raw-fish-table", {
  visible: ["name", "pack"],
});
siteGroup.update({ weather: "dry" });
assert.deepEqual(
  JSON.parse(
    JSON.stringify(
      app.context.GuidePage.current().preferences.visibleColumns[
        "raw-fish-table"
      ],
    ),
  ),
  ["name", "pack"],
  "A field change preserves table preferences",
);
assert.equal(
  app.context.GuidePage.current().preferences.groups.sites.weather,
  "dry",
);
assert.equal($(app, "smoke-profit"), null);
assert.equal($(app, "pond-material-state"), null);
assert.equal($(app, "habitat-sources"), null);
for (const id of ["habitat-pack", "site-detail-pack", "pond-detail-pack"]) {
  assert.equal(
    $(app, id),
    null,
    "Popup source controls are removed, not hidden",
  );
}
assert.equal(
  app.context.GuidePage.sourceIds,
  undefined,
  "Popup-only source catalogue API has no current consumer",
);
for (const [select, group, table] of selections) {
  assert.deepEqual(
    options(app, select).map((option) => option.value),
    ["V", "RSV"],
  );
  assert.deepEqual(
    options(app, select).map(
      (option) => option.parentElement.querySelector("span").textContent,
    ),
    ["原版", "山脊村（RSV）"],
  );
  assert(
    ids(app, table).includes("local") && ids(app, table).includes("foreign"),
  );
  choose(app, select, []);
  assert.equal(
    ids(app, table).length,
    0,
    "Empty multi-selection returns no records",
  );
  assert.deepEqual(sourceSelection(app, group), []);
  choose(app, select, ["RSV"]);
  assert(ids(app, table).length > 0);
  assert(ids(app, table).every((id) => id === "foreign"));
  assert.deepEqual(sourceSelection(app, group), ["RSV"]);
  const sourceCells = [...$(app, table).tBodies[0].rows].map(
    (row) => row.querySelector('[data-column-id="pack"]').textContent,
  );
  assert(sourceCells.every((text) => text === "同名来源"));
  choose(app, select, ["V", "RSV"]);
  assert(
    ids(app, table).includes("local") && ids(app, table).includes("foreign"),
  );
  choose(app, select, ["RSV"]);
}
const saved = JSON.parse(storage.get(currentKey));
assert.equal(saved.schemaVersion, 9);
for (const [, group] of selections) {
  assert.deepEqual(saved.groups[group].contentPacks, ["RSV"]);
  assert(!Object.hasOwn(saved.groups[group], "contentPack"));
}
const first = $(app, "raw-fish-table").tBodies[0].rows[0];
app.context.GuidePage.deactivate();
app.context.GuidePage.activate({ view: "prices" });
assert.equal(
  $(app, "raw-fish-table").tBodies[0].rows[0],
  first,
  "Unchanged cached activation keeps the selected raw row",
);
const retained = $(app, "pack").querySelector(
  '[data-device-picker-action="all"]',
);
app.context.GuidePage.dispose();
const afterDispose = storage.get(currentKey);
retained.click();
assert.equal(
  storage.get(currentKey),
  afterDispose,
  "Released controls cannot change preferences",
);
const renamed = fixture(storage, { label: "译名已变化" });
for (const [select, group, table] of selections) {
  assert.deepEqual(
    options(renamed, select)
      .filter((option) => option.checked)
      .map((option) => option.value),
    ["RSV"],
  );
  assert(ids(renamed, table).every((id) => id === "foreign"));
  assert.deepEqual(sourceSelection(renamed, group), ["RSV"]);
  assert.deepEqual(
    options(renamed, select).map(
      (option) => option.parentElement.querySelector("span").textContent,
    ),
    ["原版", "山脊村（RSV）"],
    "Source controls use the canonical native owner catalogue",
  );
}
renamed.context.GuidePage.dispose();
const partial = fixture(storage, { selection: [] });
assert.equal(
  partial.context.GuideFishContent.allFish.length,
  2,
  "Local source queries preserve the full competition pool",
);
for (const [select, group, table] of selections) {
  assert.deepEqual(sourceSelection(partial, group), ["RSV"]);
  assert.deepEqual(
    options(partial, select).map((option) => option.value),
    ["V"],
  );
  assert.equal(
    ids(partial, table).length,
    0,
    "Hidden selected source cannot fall back to a different owner",
  );
}
partial.change($(partial, "smoke-quality"), "0");
for (const [, group] of selections) {
  assert.deepEqual(
    JSON.parse(storage.get(currentKey)).groups[group].contentPacks,
    ["RSV"],
    "An unrelated edit must preserve hidden legal source IDs",
  );
}
partial.context.GuidePage.dispose();
const restored = fixture(storage);
for (const [select, , table] of selections) {
  assert.deepEqual(
    options(restored, select)
      .filter((option) => option.checked)
      .map((option) => option.value),
    ["RSV"],
  );
  assert(ids(restored, table).length > 0);
  assert(ids(restored, table).every((id) => id === "foreign"));
}
assert.equal(
  storage.get(oldKey),
  oldValue,
  "The retired key is never rewritten",
);
restored.context.GuidePage.dispose();
const collision = fixture(new Map(), { selection: [], habitatCollision: true });
const placeCell = $(
  collision,
  "raw-fish-table",
).tBodies[0].rows[0].querySelector('[data-column-id="habitatLocationText"]');
assert.equal(
  placeCell.querySelector(".habitat-open").textContent,
  "查看钓点／获取方式",
);
assert.equal(
  placeCell.querySelector("div").textContent,
  "相同地点；相同地点 等",
  "Native location and area IDs retain same-label distinct places",
);
collision.context.GuidePage.dispose();
const details = fixture(new Map(), { mixedDetails: true });
choose(details, "pack", ["V"]);
$(details, "raw-fish-table").querySelector(".habitat-open").click();
assert.equal(
  $(details, "habitat-body").rows.length,
  2,
  "Main-table source selection does not filter habitat details",
);
input(details, "habitat-search", "跨来源");
assert.equal($(details, "habitat-body").rows.length, 1);
$(details, "raw-fish-table").querySelector(".habitat-open").click();
assert.equal($(details, "habitat-search").value, "");
assert.equal(
  $(details, "habitat-body").rows.length,
  2,
  "Reopening restores all globally available habitats",
);
choose(details, "pond-pack", ["V"]);
$(details, "pond-table").querySelector("tbody button").click();
assert.equal(
  $(details, "pond-detail-body").rows.length,
  2,
  "Pond details show globally available rewards regardless of main fish-owner query",
);
input(details, "pond-detail-search", "晶球");
assert.deepEqual(
  [...$(details, "pond-detail-body").rows].map((row) => row.dataset.rewardId),
  ["535"],
);
$(details, "pond-table").querySelector("tbody button").click();
assert.equal($(details, "pond-detail-search").value, "");
assert.equal($(details, "pond-detail-body").rows.length, 2);
details.context.GuidePage.dispose();
const globalDetails = fixture(new Map(), { selection: [], mixedDetails: true });
$(globalDetails, "raw-fish-table").querySelector(".habitat-open").click();
assert.equal(
  $(globalDetails, "habitat-body").rows.length,
  1,
  "Global Mod selection still projects habitat details",
);
$(globalDetails, "pond-table").querySelector("tbody button").click();
assert.deepEqual(
  [...$(globalDetails, "pond-detail-body").rows].map(
    (row) => row.dataset.rewardId,
  ),
  ["382"],
  "Global Mod selection still projects reward details",
);
globalDetails.context.GuidePage.dispose();
// Actual dialog-chrome moves the owned close control out of its old form.
// Exercise both independent and embedded startup contexts with the real gate.
{
  for (const embedded of [false, true]) {
    const framed = fixture(new Map(), {
      embedded,
      realVisibility: true,
      mixedDetails: true,
    });
    const page = framed.context.GuidePage;
    const api = framed.context.GuideFishHabitats;
    const dialog = $(framed, "habitat-dialog");
    const close = $(framed, "habitat-detail-close");
    const raw = $(framed, "app-fish-raw");
    const button = $(framed, "raw-fish-table").querySelector(
      'tr[data-fish-id="local"] .habitat-open',
    );
    assert.equal(close.parentElement, dialog);
    assert.equal(
      dialog.querySelector("form[method=dialog] button"),
      null,
      "The retired form location is absent",
    );
    raw.hidden = true;
    button.click();
    assert.equal(dialog.open, false, "Hidden buttons cannot open a topic");
    raw.hidden = false;
    button.click();
    assert.equal(dialog.open, true);
    assert.equal(dialog.dataset.fishId, "local");
    assert.equal($(framed, "habitat-body").rows.length, 2);
    assert.equal(
      close.querySelector(".guide-dialog-close-caption").textContent,
      "关闭 ×",
    );
    assert.equal(
      close.querySelector(".guide-dialog-close-symbol").textContent,
      "×",
    );
    assert.equal(close.getAttribute("aria-label"), "关闭钓点详情");
    close.click();
    dialog.dispatchEvent({ type: "close" });
    assert.equal(
      dialog.open,
      false,
      "The actual shared close binding still closes the habitat dialog",
    );
    let returned = 0;
    assert.equal(
      api.open("local", {
        season: "spring",
        onReturn: () => returned++,
        returnLabel: "返回鱼塘详情",
      }),
      true,
    );
    assert.equal($(framed, "habitat-season").value, "spring");
    assert.equal(
      close.querySelector(".guide-dialog-close-caption").textContent,
      "返回鱼塘详情",
    );
    assert.equal(close.getAttribute("aria-label"), "返回鱼塘详情");
    assert.equal(
      close.querySelector(".guide-dialog-close-symbol").textContent,
      "×",
    );
    close.click();
    dialog.dispatchEvent({ type: "close" });
    dialog.dispatchEvent({ type: "close" });
    assert.equal(
      returned,
      1,
      "Returning is owned by one close event, not by a second frame handler",
    );
    assert.equal(api.open("missing"), false);
    assert.equal(api.open("local", { onReturn: () => returned++ }), true);
    page.deactivate();
    dialog.dispatchEvent({ type: "close" });
    assert.equal(returned, 1, "Deactivation clears a stale parent return");
    assert.equal(api.open("local"), false);
    page.activate({ view: "prices" });
    assert.equal(api.open("local"), true);
    close.click();
    dialog.dispatchEvent({ type: "close" });
    page.dispose();
    assert.equal(
      api.open("local"),
      false,
      "A released public topic entry does not query a disposed application",
    );
  }
}
const searchApp = fixture(new Map(), { mixedDetails: true });
const searchPage = searchApp.context.GuidePage;
for (const [group, id] of [
  ["raw", "search"],
  ["smoking", "smoke-search"],
  ["pond-economy", "pond-search"],
  ["pond-materials", "pond-material-search"],
]) {
  if (group === "pond-materials") {
    $(searchApp, "pond-materials-tab").click();
  }
  input(searchApp, id, "foreign");
  assert.equal(
    searchPage.current().preferences.groups[group].search,
    "foreign",
  );
  input(searchApp, id, "");
}
$(searchApp, "raw-fish-table").querySelector(".habitat-open").click();
const beforeHabitat = JSON.stringify(searchPage.current().preferences);
assert.equal($(searchApp, "habitat-body").rows.length, 2);
searchApp.change($(searchApp, "habitat-season"), "winter");
assert.equal(JSON.stringify(searchPage.current().preferences), beforeHabitat);
searchPage.deactivate();
searchPage.dispose();
{
  const scoped = fixture(new Map(), {});
  const page = scoped.context.GuidePage;
  const doc = scoped.doc;
  const state = () => JSON.parse(JSON.stringify(page.current().preferences));
  for (const root of ["app-fish-raw", "smoking"]) {
    assert.equal(
      $(scoped, root).querySelector('[data-guide-control-group="planning"]'),
      null,
      "A pure catalogue has no planning group",
    );
  }
  scoped.change($(scoped, "pond-pop"), "1");
  input(scoped, "pond-search", "foreign");
  scoped.change($(scoped, "pond-season"), "winter");
  const before = state();
  const reset = (section) => {
    doc
      .querySelector(
        "[data-guide-" +
          (section === "planning" ? "plan" : "filter") +
          '-reset="fish:pond-economy"]',
      )
      .click();
  };

  reset("filters");
  const filtered = state();
  assert.equal(filtered.pondSeason, "all");
  assert.equal(filtered.groups["pond-economy"].population, "1");
  assert.equal(filtered.groups["pond-economy"].search, "");
  assert.deepEqual(
    filtered.groups["pond-materials"],
    before.groups["pond-materials"],
  );
  assert.deepEqual(filtered.columns, before.columns);
  input(scoped, "pond-search", "foreign");
  scoped.change($(scoped, "pond-season"), "winter");

  reset("planning");
  const planned = state();
  assert.equal(planned.groups["pond-economy"].population, "0");
  assert.equal(planned.groups["pond-economy"].search, "foreign");
  assert.equal(planned.pondSeason, "winter");
  assert.deepEqual(
    planned.groups["pond-materials"],
    before.groups["pond-materials"],
  );
  assert.deepEqual(planned.columns, before.columns);
  page.dispose();
}

// Current single choices keep native IDs separate from temporary matching text.
{
  const scoped = fixture(new Map(), { mixedDetails: true });
  const page = scoped.context.GuidePage;
  const doc = scoped.doc;
  const query = () => JSON.parse(JSON.stringify(page.current().preferences));
  const pick = (id) => {
    $(scoped, "pond-material-item").click();
    const choice = $(scoped, "pond-material-item-options").querySelector(
      "[data-guide-choice-id=" + JSON.stringify(id) + "]",
    );
    assert(choice);
    choice.click();
  };
  page.activate({ view: "smoking" });

  scoped.change($(scoped, "smoke-kind"), "legendary");

  assert.equal(page.preferences().groups.smoking.kind, "legendary");
  assert(ids(scoped, "smoking-table").every((id) => id === "foreign"));
  scoped.change($(scoped, "smoke-kind"), "normal");
  assert(ids(scoped, "smoking-table").every((id) => id === "local"));
  page.activate({ view: "ponds" });
  $(scoped, "pond-materials-tab").click();
  const before = query();
  $(scoped, "pond-material-item").click();
  assert.equal(
    $(scoped, "pond-material-item-options").querySelectorAll(
      "[data-guide-choice-id]",
    ).length,
    5,
  );
  input(scoped, "pond-material-item", "煤");
  assert.equal(
    $(scoped, "pond-material-item-options").querySelectorAll(
      "[data-guide-choice-id]",
    ).length,
    1,
  );
  assert.deepEqual(
    query(),
    before,
    "Typing only matches choices and never stores search text",
  );
  pick("382");

  assert.equal(page.preferences().groups["pond-materials"].item, "382");
  assert.equal($(scoped, "pond-material-item").value, "煤炭");
  assert(
    [...$(scoped, "pond-material-body").rows].every(
      (row) => row.dataset.materialId === "382",
    ),
  );
  input(scoped, "pond-material-item", "");
  assert.equal(page.preferences().groups["pond-materials"].item, "special");
  $(scoped, "pond-economy-tab").click();
  const row = [...$(scoped, "pond-body").rows].find(
    (row) => row.dataset.fishId === "local",
  );
  row.querySelector("button").click();
  input(scoped, "pond-detail-search", "煤");
  assert($(scoped, "pond-acquisition").textContent.includes("explicit place"));
  assert.equal($(scoped, "pond-source"), null);
  assert($(scoped, "pond-note").textContent.includes("每日概率按当前鱼群计算"));
  const detailBefore = $(scoped, "pond-detail-body").textContent;
  $(scoped, "pond-acquisition-open").click();
  assert.equal($(scoped, "pond-dialog").open, false);
  assert.equal($(scoped, "habitat-dialog").open, true);
  assert.equal($(scoped, "habitat-dialog").dataset.fishId, "local");
  assert.equal(doc.querySelectorAll("dialog[open]").length, 1);
  $(scoped, "habitat-dialog").close();
  $(scoped, "habitat-dialog").dispatchEvent({ type: "close" });
  assert.equal($(scoped, "pond-dialog").open, true);
  assert.equal($(scoped, "pond-detail-search").value, "煤");
  assert.equal($(scoped, "pond-detail-body").textContent, detailBefore);
  assert.equal(doc.querySelectorAll("dialog[open]").length, 1);
  $(scoped, "pond-acquisition-open").click();
  page.deactivate();
  assert.equal($(scoped, "pond-dialog").open, false);
  assert.equal($(scoped, "habitat-dialog").open, false);
  page.dispose();
}
const materialStorage = new Map();
const materialFull = fixture(materialStorage, { mixedDetails: true });
materialFull.context.GuidePage.activate({ view: "ponds" });
$(materialFull, "pond-materials-tab").click();
$(materialFull, "pond-material-item").click();
$(materialFull, "pond-material-item-options")
  .querySelector('[data-guide-choice-id="535"]')
  .click();
materialFull.context.GuidePage.dispose();
const materialPartial = fixture(materialStorage, {
  mixedDetails: true,
  selection: [],
});
materialPartial.context.GuidePage.activate({ view: "ponds" });
$(materialPartial, "pond-materials-tab").click();
assert.equal(
  materialPartial.context.GuidePage.preferences().groups["pond-materials"].item,
  "535",
);
assert.equal($(materialPartial, "pond-material-item").value, "跨来源晶球");
$(materialPartial, "pond-material-item").click();
const unavailable = $(
  materialPartial,
  "pond-material-item-options",
).querySelector('[data-guide-choice-id="535"]');
assert(unavailable);
assert(unavailable.textContent.includes("所选内容未包含此产出"));
assert.equal($(materialPartial, "pond-material-body").rows.length, 0);
materialPartial.context.GuidePage.dispose();
// The same actual owners page complete sorted application results, with no DOM-derived collection.
{
  const scoped = fixture(new Map(), { replicas: 85 });
  const P = scoped.context.GuideFishPage;
  const doc = scoped.doc;
  for (const [view, mode, tableId, queryId, applicationMethod] of [
    ["prices", null, "raw-fish-table", "raw", "prices"],
    ["smoking", null, "smoking-table", "smoking", "smoking"],
    ["ponds", "economy", "pond-table", "pond-economy", "pondEconomy"],
    [
      "ponds",
      "materials",
      "pond-material-table",
      "pond-materials",
      "pondMaterials",
    ],
  ]) {
    P.activate({ view });
    if (mode) {
      $(scoped, "pond-" + mode + "-tab").click();
    }
    const table = $(scoped, tableId);
    const pager = doc.querySelector(
      "[data-guide-table-pagination=" + JSON.stringify(tableId) + "]",
    );
    const shown = () =>
      [...table.tBodies[0].rows].map((row) => row.dataset.recordId);
    const all = () =>
      [
        ...P.application()[applicationMethod](P.preferences(), P.conditions()),
      ].map((row) => row.rowId);
    assert.equal(shown().length, 40);
    assert.deepEqual(shown(), all().slice(0, 40));
    pager.querySelectorAll("button")[1].click();
    assert.deepEqual(shown(), all().slice(40, 80));
    const first = shown()[0];
    P.setTableSettings(tableId, {
      visible: P.visibleColumns(tableId).filter((id) => id !== "pack"),
    });
    assert.equal(
      shown()[0],
      first,
      "Column visibility keeps page2 for " + tableId,
    );
    const pageInput = pager.querySelector("input");
    pageInput.value = String(Math.ceil(all().length / 40));
    pager.querySelectorAll("button")[2].click();
    assert.deepEqual(shown(), all().slice(-(((all().length - 1) % 40) + 1)));
    P.deactivate();
    P.activate({ view });
    if (mode) {
      $(scoped, "pond-" + mode + "-tab").click();
    }
    assert.deepEqual(
      shown(),
      all().slice(-(((all().length - 1) % 40) + 1)),
      "Cached activation retains the page for " + tableId,
    );
    input(
      scoped,
      {
        raw: "search",
        smoking: "smoke-search",
        "pond-economy": "pond-search",
        "pond-materials": "pond-material-search",
      }[queryId],
      "测试鱼",
    );
    assert.deepEqual(
      shown(),
      all().slice(0, 40),
      "A business search resets the page for " + tableId,
    );
  }
  const retained = doc.querySelector(".guide-table-pagination button");
  P.dispose();
  retained.click();
  assert.equal(doc.querySelector(".guide-table-pagination"), null);
}
console.log(
  "PASS fish multiple source identity: four filters, empty and combined " +
    "selections, same-label distinct IDs, translated labels, current-only " +
    "storage, cache/dispose, immediate search and " +
    "temporary habitat filters",
);
