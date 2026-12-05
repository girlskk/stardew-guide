// Actual candidate, Windows Chrome, file/HTTP, two base profiles and three explicit event scenarios.
// No product-source overlay. Fault injection changes Storage I/O only.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Medication = require("../helpers/cooking-medications.cjs");
const SearchChoice = require("../helpers/cooking-search-choice.cjs");
const Groups = require("../helpers/cooking-control-groups.cjs");
const {
  assertIngredientSources,
  directRecipeIngredient: recipeIngredient,
  recipeSection,
  ingredientLink,
} = require("../helpers/cooking-detail-source.cjs");
const Item = require("../helpers/item-detail-browser.cjs");
const {
  assertIndependentQualityExclusion,
} = require("../helpers/cooking-combination-details.cjs");
const {
  openSettings,
  closeSettings,
  resetSettings,
  assertDefaultColumns,
  moveColumn,
  assertNoColumnDragging,
  press,
} = require("../helpers/table-settings.cjs");
const {
  advancedIds,
  targetDraft,
  setWeight,
  value: weightValue,
  resetPairing,
  assertResetDraft,
} = require("../helpers/cooking-target-picker.cjs");
const args = {};
for (let n = 2; n < process.argv.length; n += 2) {
  assert(process.argv[n]?.startsWith("--") && process.argv[n + 1]);
  args[process.argv[n].slice(2)] = process.argv[n + 1];
}
for (const name of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[name], "string", "--" + name + " required");
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
const focus = args.focus || "all";
assert(["all", "learning", "controls", "effects"].includes(focus));
if (focus === "learning" && args.cases) {
  assert.equal(args.cases, "learning");
}
const selectedCases =
  focus === "learning"
    ? ["learning"]
    : focus === "controls"
      ? ["control-groups"]
      : focus === "effects"
        ? ["effects"]
        : args.cases
          ? args.cases.split(",")
          : null;
const selectedProfiles = args.profiles
  ? args.profiles.split(",")
  : focus === "learning"
    ? ["modded"]
    : ["vanilla", "modded", "modded_susan"];
const selectedProtocols = args.protocols
  ? args.protocols.split(",")
  : ["file", "http"];
const selectedDevices = (args.devices || "pc").split(",");
assert(
  selectedDevices.length &&
    new Set(selectedDevices).size === selectedDevices.length &&
    selectedDevices.every((device) => ["pc"].includes(device)),
);
if (focus === "learning") {
  assert(
    selectedProfiles.every((profile) => profile !== "vanilla"),
    "Focused learning examples are supplied by the Mod profile; all profiles receive artifact audit",
  );
}
for (const id of selectedProfiles) {
  assert(["vanilla", "modded", "modded_susan"].includes(id));
}
for (const id of selectedProtocols) {
  assert(["file", "http"].includes(id));
}
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temp, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "cooking",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
  },
  buildRoot: path.resolve(args["build-root"]),
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: {
      width: 1366,
      height: 768,
    },
    learningViewports: {
      pc: {
        width: 1366,
        height: 768,
      },
    },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  selection: {
    focus,
    cases: selectedCases,
    profiles: selectedProfiles,
    protocols: selectedProtocols,
    devices: selectedDevices,
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
if (focus === "learning") {
  report.methodology = {
    scope:
      "Three current native recipe details only: exact Turretfish-flavored " +
      "NigiriSushi and its book, one extended-content event, and " +
      "RoyalHoneyToast with its non-gating SVE alternative.",
    identity:
      "Recipe ID, output item ID, quality and preserved ingredient ID locate " +
      "each variant; display names serve only the public text search.",
    excluded:
      "No pairing, column settings, performance measurement or online publication.",
  };
}
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-cooking.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
async function check(identity, id, action) {
  if (selectedCases && !selectedCases.includes(id)) {
    return;
  }
  try {
    report.checks.push({
      ...identity,
      id,
      status: "passed",
      evidence: await action(),
    });
    save();
  } catch (error) {
    report.checks.push({
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    });
    save();
    throw error;
  }
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const [domain, view, season] = location.hash
        .split("?")[0]
        .replace(/^#\//, "")
        .split("/");
      const kind =
        domain === "crops"
          ? "planting"
          : domain === "processing"
            ? view === "animals"
              ? "animals"
              : "processing"
            : domain;
      const pageView =
        domain === "processing"
          ? view === "info"
            ? "info"
            : view === "animals"
              ? "products"
              : "processing"
          : view;
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      const api = iframe?.contentWindow?.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading").hidden ||
        iframe.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const context = api.current().context;
      const entity = window.GuidePageContext.entityFromHash(
        location.hash,
        domain,
        view,
      );
      return (
        context.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          context.season === (season || "spring")) &&
        JSON.stringify(context.entity || null) ===
          JSON.stringify(entity || null)
      );
    },
    null,
    {
      timeout: 60000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  return frame;
}
async function route(page, view) {
  await page.evaluate(
    (hash) => (location.hash = hash),
    view.startsWith("#") ? view : "#/cooking/" + view,
  );
  return settled(page);
}
async function state(frame) {
  return frame.evaluate(() => window.GuidePage.current().preferences);
}
async function reset(page) {
  let frame = await route(page, "catalogue");
  let saved = await state(frame);
  if (saved.recipe.ingredientId) {
    frame = await route(page, "ingredients");
    await SearchChoice.clearIngredient(frame);
  }
  if (
    saved.pairing.attributeIds.length ||
    saved.pairing.excludedItemIds.length ||
    saved.pairing.excludedVariantIds.length ||
    saved.pairing.minimumDurationHours
  ) {
    frame = await route(page, "pairing");
    await resetPairing(frame);
    await Groups.restoreExclusions(frame);
    if (saved.pairing.minimumDurationHours) {
      await Groups.reset(frame, "filters");
    }
  }
  frame = await route(page, "catalogue");
  await frame.locator("#cooking-reset").click();
  await resetSettings(frame, "cooking-catalogue-table");
  if (
    JSON.stringify((await state(frame)).sorts.catalogue) !==
    JSON.stringify(["name", 1])
  ) {
    await frame
      .locator("#cooking-catalogue-table th[data-column-id=name] .sort-button")
      .click();
  }
  assert.deepEqual((await state(frame)).sorts.catalogue, ["name", 1]);
  return frame;
}
async function sourceAction(frame, action) {
  const picker = frame.locator("#cooking-source-picker details");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  await picker.locator('[data-device-picker-action="' + action + '"]').click();
  if (await picker.evaluate((node) => node.open)) {
    await picker.locator("summary").click();
  }
}
async function pageToRow(frame, tableId, row) {
  const pager = frame.locator(
    '[data-guide-table-pagination="cooking-' + tableId + '-table"]',
  );
  const next = pager.getByRole("button", {
    name: "下一页",
    exact: true,
  });
  const previous = pager.getByRole("button", {
    name: "上一页",
    exact: true,
  });
  while (
    (await row.count()) === 0 &&
    (await previous.isVisible()) &&
    (await previous.isEnabled())
  ) {
    await previous.click();
  }
  while ((await row.count()) === 0) {
    assert(
      (await pager.isVisible()) && (await next.isEnabled()),
      "Required native record is absent from the remaining real table pages",
    );
    const before = await pager.locator('input[type="number"]').inputValue();
    await next.click();
    assert.notEqual(
      await pager.locator('input[type="number"]').inputValue(),
      before,
      "The real pagination control advances",
    );
  }
  return row;
}
async function pickerAction(frame, id, action) {
  const picker = frame.locator("#" + id + " details");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  await picker
    .locator("[data-device-picker-action=" + JSON.stringify(action) + "]")
    .click();
  if (await picker.evaluate((node) => node.open)) {
    await picker.locator("summary").click();
  }
}
async function pickOnly(frame, id, values) {
  await pickerAction(frame, id, "none");
  const picker = frame.locator("#" + id + " details");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  for (const value of values) {
    await picker
      .locator(
        "[data-device-picker-option][value=" + JSON.stringify(value) + "]",
      )
      .check();
  }
  if (await picker.evaluate((node) => node.open)) {
    await picker.locator("summary").click();
  }
}
async function productionRow(frame, table, nativeId, itemId, quality = "0") {
  assert.equal(table, "ingredients");
  const record = await frame.evaluate(
    ({ nativeId, itemId, quality }) => {
      const current = window.GuidePage.current();
      const view = window.GuidePage.application().project(
        current.preferences,
        current.conditions,
      );
      const row = view.ingredientRows.find(
        (row) =>
          (row.recipe?.id === nativeId ||
            row.acquisitionFact?.id === nativeId) &&
          row.item.id === itemId &&
          row.variant.qualityId === quality,
      );
      if (!row) {
        throw Error(
          "Required actual reverse production record missing " + nativeId,
        );
      }
      return {
        id: row.id,
        variantId: row.variant.id,
      };
    },
    {
      nativeId,
      itemId,
      quality,
    },
  );
  const row = frame.locator(
    "#cooking-ingredients-table tr[data-record-id=" +
      JSON.stringify(record.id) +
      "]",
  );
  await pageToRow(frame, table, row);
  return row;
}
async function catalogueRow(frame, itemId, quality = "0") {
  await frame.locator("#cooking-search").fill("");
  const record = await frame.evaluate(
    ({ itemId, quality }) => {
      const current = window.GuidePage.current();
      const view = window.GuidePage.application().project(
        current.preferences,
        current.conditions,
      );
      const row = view.rows.find(
        (row) => row.item.id === itemId && row.variant.qualityId === quality,
      );
      if (!row) {
        throw Error("Required native catalogue variant missing " + itemId);
      }
      return {
        id: row.id,
        name: row.variant.name || row.item.name,
      };
    },
    {
      itemId,
      quality,
    },
  );
  await frame.locator("#cooking-search").fill(record.name);
  const row = frame.locator(
    "#cooking-catalogue-table tr[data-record-id=" +
      JSON.stringify(record.id) +
      "]",
  );
  await pageToRow(frame, "catalogue", row);
  return row;
}
async function queryResult(frame, { allowCached = false } = {}) {
  await frame.waitForFunction(
    (allowCached) => {
      const status = window.GuidePage.queries.current("combinations").status;
      return (
        ["complete", "empty"].includes(status) ||
        (allowCached &&
          status !== "running" &&
          document.querySelector("#cooking-pairingCandidates-table tbody tr"))
      );
    },
    allowCached,
    {
      timeout: 90000,
    },
  );
  const rows = frame.locator("#cooking-pairingCandidates-table tbody tr");
  if (allowCached) {
    const expected = await frame.evaluate(() => {
      const c = window.GuidePage.current();
      const app = window.GuidePage.application();
      return app
        .sort(
          "pairingCandidates",
          app.combinations(c.preferences, c.conditions).rows,
          c.preferences,
          c.conditions,
        )
        .slice(0, 40)
        .map((row) => row.id);
    });
    assert.deepEqual(
      await rows.evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.recordId),
      ),
      expected,
      "A valid cached return exposes the current application ordering without requiring a new query",
    );
  }
  return rows;
}
async function applyTargets(frame, ids, weights = {}) {
  const modal = await targetDraft(frame, ids, weights);
  await modal.locator("#cooking-pair-config-apply").click();
  await modal.waitFor({
    state: "hidden",
  });
  if (ids.length) {
    await queryResult(frame);
  } else {
    assert.equal(
      await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
      0,
    );
  }
  return frame.locator("#cooking-pairingCandidates-table tbody tr");
}
async function controlGroups(page, identity) {
  let frame = await route(page, "catalogue");
  assert.equal(
    await frame
      .locator("[data-guide-control-group=filters]")
      .getAttribute("aria-label"),
    "筛选条件",
  );
  assert(await frame.locator("[data-guide-control-group=planning]").isHidden());
  frame = await route(page, "pairing");
  let target = await targetDraft(frame, ["Speed"], {
    Speed: 3,
  });
  await require("../helpers/cooking-target-picker.cjs").applyTarget(
    frame,
    target,
  );
  await queryResult(frame);
  const choice = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const v = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    );
    return {
      exclusion: v.catalogue.exclusionItems.find((item) => item.id !== "(O)395")
        .id,
      ingredient: v.catalogue.ingredientItems[0].id,
    };
  });
  await SearchChoice.choose(frame, "exclusion", choice.exclusion);
  await queryResult(frame);
  let before = await state(frame);
  assert.deepEqual(before.pairing.attributeWeights, {
    Speed: 3,
  });
  await Groups.reset(frame, "filters");
  await queryResult(frame);
  let changed = await state(frame);
  assert.deepEqual(changed.pairing.attributeIds, before.pairing.attributeIds);
  assert.deepEqual(
    changed.pairing.attributeWeights,
    before.pairing.attributeWeights,
  );
  assert.deepEqual(changed.pairing.excludedItemIds, []);
  assert.deepEqual(changed.pairing.excludedVariantIds, []);
  assert.equal(changed.pairing.minimumDurationHours, 0);
  assert.deepEqual(changed.sorts, before.sorts);
  assert.deepEqual(changed.columns, before.columns);
  assert.deepEqual(changed.visibleColumns, before.visibleColumns);
  await SearchChoice.choose(frame, "exclusion", choice.exclusion);
  await queryResult(frame);
  before = await state(frame);
  await Groups.reset(frame, "planning");
  changed = await state(frame);
  assert.deepEqual(changed.pairing, {
    ...before.pairing,
    attributeIds: [],
    attributeWeights: {},
  });
  assert.deepEqual(changed.filters, before.filters);
  assert.deepEqual(changed.sorts, before.sorts);
  assert.deepEqual(changed.columns, before.columns);
  assert.deepEqual(changed.visibleColumns, before.visibleColumns);
  target = await targetDraft(frame, ["Speed"], {
    Speed: 2,
  });
  await require("../helpers/cooking-target-picker.cjs").cancelTarget(
    frame,
    target,
  );
  assert.deepEqual(
    await state(frame),
    changed,
    "Cancelling the target popup preserves the applied planning and exclusions",
  );
  frame = await route(page, "ingredients");
  assert(await frame.locator("[data-guide-control-group=planning]").isHidden());
  await SearchChoice.choose(frame, "ingredient", choice.ingredient);
  const ingredientBefore = await state(frame);
  await Groups.reset(frame, "filters");
  assert.equal((await state(frame)).recipe.ingredientId, "");
  assert.deepEqual((await state(frame)).pairing, ingredientBefore.pairing);
  assert.deepEqual((await state(frame)).sorts, ingredientBefore.sorts);
  frame = await route(page, "info");
  assert(await frame.locator("[data-guide-control-group=filters]").isHidden());
  assert(await frame.locator("[data-guide-control-group=planning]").isHidden());
  return {
    filterResetKeepsGoalsAndWeights: true,
    planningResetKeepsExclusions: true,
    ingredientSelectionBelongsToFilters: true,
    emptyPlanningHidden: true,
    tableSettingsPreserved: true,
    sharedCurrentFilterState: true,
  };
}
async function catalogue(page, identity) {
  const frame = await reset(page);
  assert(await frame.locator("#cooking-catalogue").isVisible());
  const saved = await state(frame);
  assert.equal(saved.schemaVersion, 8);
  assert(!Object.hasOwn(saved, "qualityId"));
  assert.deepEqual(Object.keys(saved.filters).sort(), [
    "attributeIds",
    "buffMode",
    "kinds",
    "search",
    "sources",
  ]);
  assert.equal(
    await frame
      .locator(
        "#cooking-quality,#cooking-exclude-negative,#cooking-special-picker,#cooking-filter-target-editor",
      )
      .count(),
    0,
  );
  const initial = await frame
    .locator("#cooking-catalogue-table tbody tr")
    .count();
  assert(initial > 0);
  await assertDefaultColumns(
    frame.locator("#cooking-catalogue-table"),
    "catalogue",
    identity.profile !== "vanilla",
  );
  assert.equal(
    await frame
      .locator('#cooking-catalogue-table th[data-column-id^="special:"]')
      .count(),
    0,
  );
  const controls = await frame
    .locator("#cooking-toolbar")
    .evaluate((node) => [...node.children].map((child) => child.id));
  assert.equal(controls[0], "cooking-source-picker");
  assert.equal(controls[1], "cooking-kind-picker");
  assert.equal(
    await frame.locator("#cooking-search-bar > #cooking-search").count(),
    1,
  );
  await sourceAction(frame, "none");
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr").count(),
    0,
  );
  assert.deepEqual((await state(frame)).filters.sources, []);
  await sourceAction(frame, "all");
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr").count(),
    initial,
  );
  await frame.locator("#cooking-search").fill("__no_cooking_record__");
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr").count(),
    0,
  );
  await frame.locator("#cooking-search").fill("");
  for (const column of ["energy", "health", "price", "attr:Speed"]) {
    const header = frame.locator(
      "#cooking-catalogue-table th[data-column-id=" +
        JSON.stringify(column) +
        "] .sort-button",
    );
    await header.click();
    for (const direction of [-1, 1]) {
      if ((await state(frame)).sorts.catalogue[1] !== direction) {
        await header.click();
      }
      const values = await frame
        .locator(
          "#cooking-catalogue-table tbody tr [data-column-id=" +
            JSON.stringify(column) +
            "]",
        )
        .evaluateAll((nodes) =>
          nodes.map((node) =>
            node.dataset.sortValue === ""
              ? null
              : Number(node.dataset.sortValue),
          ),
        );
      for (let n = 1; n < values.length; n++) {
        if (values[n] !== null) {
          assert(
            values[n - 1] !== null &&
              (values[n] - values[n - 1]) * direction >= 0,
            column + " raw numeric sort",
          );
        }
      }
    }
  }
  const egg = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const item = data.items.find((item) => item.id === "(O)194");
    return {
      item,
      gold: data.labels.qualities["2"],
    };
  });
  await frame.locator("#cooking-search").fill(egg.item.name);
  for (const variant of egg.item.variants) {
    const row = frame.locator(
      '#cooking-catalogue-table tr[data-item-id="(O)194"][data-variant-id=' +
        JSON.stringify(variant.id) +
        "]",
    );
    await pageToRow(frame, "catalogue", row);
    assert.equal(await row.count(), 1);
    assert.equal(
      await row.locator(".cooking-item-button").textContent(),
      (variant.name || egg.item.name) +
        (variant.qualityId === "2" ? "（" + egg.gold + "）" : ""),
    );
    assert.equal(
      Number(
        await row
          .locator('[data-column-id="energy"]')
          .getAttribute("data-sort-value"),
      ),
      variant.energy,
    );
    await row.locator(".cooking-item-button").click();
    await Item.ready(frame, egg.item.id, variant.id);
    assert.equal(
      await Item.modal(frame).getAttribute("data-variant-id"),
      variant.id,
    );
    assert.equal(
      await Item.modal(frame).locator("[data-item-variant]").count(),
      0,
    );
    await Item.close(frame);
  }
  await frame.locator("#cooking-search").fill("");
  await pickerAction(frame, "cooking-attribute-picker", "none");
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr").count(),
    0,
  );
  assert.deepEqual((await state(frame)).filters.attributeIds, []);
  await pickOnly(frame, "cooking-attribute-picker", ["Speed"]);
  assert.deepEqual((await state(frame)).filters.attributeIds, ["Speed"]);
  const speed = await frame
    .locator('#cooking-catalogue-table [data-column-id="attr:Speed"]')
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => node.tagName === "TD")
        .map((node) => Number(node.dataset.sortValue)),
    );
  assert(speed.length && speed.every((value) => value !== 0));
  await pickerAction(frame, "cooking-attribute-picker", "all");
  const specials = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    return ["17", "23", "24", "28"]
      .map((id) => {
        for (const item of data.items) {
          const variant = item.variants.find(
            (variant) =>
              variant.qualityId === "0" &&
              variant.buffs.some((buff) => buff.id === id),
          );
          if (variant) {
            return {
              id,
              item,
              variant,
            };
          }
        }
        return null;
      })
      .filter(Boolean);
  });
  for (const sample of specials) {
    await frame.locator("#cooking-search").fill(sample.item.name);
    const row = frame.locator(
      "#cooking-catalogue-table tr[data-item-id=" +
        JSON.stringify(sample.item.id) +
        "][data-variant-id=" +
        JSON.stringify(sample.variant.id) +
        "]",
    );
    await pageToRow(frame, "catalogue", row);
    assert.equal(await row.locator('[data-column-id^="special:"]').count(), 0);
    assert(
      (await row.locator('[data-column-id="notes"]').textContent()).includes(
        sample.variant.buffs.find((buff) => buff.id === sample.id).label,
      ),
    );
  }
  await frame.locator("#cooking-search").fill("");
  return {
    independentDefaultColumns: true,
    ordinaryAndGoldTogether: true,
    goldDetailVariant: true,
    noSpecialColumns: specials.length,
    attributePicker: true,
    removedControls: true,
    numericSorts: 4,
    sourceAndSearch: true,
  };
}
async function columnsAndCache(page) {
  let frame = await reset(page);
  let table = frame.locator("#cooking-catalogue-table");
  await frame.evaluate(
    () =>
      (window.__cookingRow = document.querySelector(
        "#cooking-catalogue-table tbody tr",
      )),
  );
  const settings = await openSettings(frame, "cooking-catalogue-table");
  const price = settings.panel.locator("[data-guide-column-visible=price]");
  assert.equal(await frame.locator(".cooking-columns").count(), 0);
  await price.uncheck();
  assert(!(await state(frame)).visibleColumns.catalogue.includes("price"));
  assert(await table.locator('th[data-column-id="price"]').isHidden());
  await price.check();
  assert(await settings.details.evaluate((node) => node.open));
  await closeSettings(settings);
  await assertNoColumnDragging(table);
  const before = (await state(frame)).columns.catalogue;
  await moveColumn(frame, table, "price");
  const after = (await state(frame)).columns.catalogue;
  assert.notDeepEqual(after, before);
  assert.deepEqual(after.slice(0, 2), ["comparison", "name"]);
  assert.deepEqual(
    await table
      .locator("thead th")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId)),
    after,
  );
  await route(page, "#/fish/prices");
  frame = await route(page, "catalogue");
  assert(
    await frame.evaluate(
      () =>
        document.querySelector("#cooking-catalogue-table tbody tr") ===
        window.__cookingRow,
    ),
    "Cache return reuses the actual row",
  );
  assert.deepEqual((await state(frame)).columns.catalogue, after);
  await route(page, "ingredients");
  await page.goBack();
  frame = await settled(page);
  assert.equal(await page.evaluate(() => location.hash), "#/cooking/catalogue");
  assert(await frame.locator("#cooking-catalogue").isVisible());
  await page.goForward();
  frame = await settled(page);
  assert(await frame.locator("#cooking-ingredient-query").isVisible());
  assert.equal(
    await frame.locator("#cooking-ingredients").evaluate((node) => node.hidden),
    false,
  );
  return {
    visibility: true,
    columnOrder: true,
    currentCacheRow: true,
    historyBothDirections: true,
  };
}
async function searchChoices(page, identity) {
  let frame = await reset(page);
  frame = await route(page, "ingredients");
  const before = await state(frame);
  const disk = await frame.evaluate(() =>
    localStorage.getItem(window.GuidePage.storageKey),
  );
  const directory = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    return window.GuidePage.application().project(c.preferences, c.conditions)
      .catalogue.ingredientItems;
  });
  assert(directory.length > 0);
  let control = await SearchChoice.openChoice(frame, "ingredient");
  assert.deepEqual(
    await control.list
      .locator("[data-cooking-choice-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.cookingChoiceId),
      ),
    directory.map((entry) => entry.id),
    "Focus exposes the entire native ingredient directory without truncation",
  );
  await control.input.press("Enter");
  assert.deepEqual(
    await state(frame),
    before,
    "Typing/focus does not auto-select the first match",
  );
  await control.input.fill("__cooking_choice_no_match__");
  assert.equal(await control.list.locator("[role=option]").count(), 0);
  assert(await frame.locator("#cooking-ingredient-choice-empty").isVisible());
  assert.deepEqual(await state(frame), before);
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    disk,
  );
  await control.input.fill("");
  assert.equal(
    await control.list.locator("[role=option]").count(),
    directory.length,
    "Clearing query restores every candidate",
  );
  await control.input.press("ArrowDown");
  await control.input.press("Enter");
  assert.equal((await state(frame)).recipe.ingredientId, directory[0].id);
  assert.equal(
    await frame
      .locator("#cooking-ingredient-selected")
      .getAttribute("data-cooking-selected-ingredient-id"),
    directory[0].id,
  );
  assert(await control.popup.isHidden());
  assert.equal(await control.input.inputValue(), "");
  const chosen = await state(frame);
  control = await SearchChoice.openChoice(frame, "ingredient", {
    query: "__draft_only__",
  });
  await control.input.fill("");
  assert.equal(
    await control.list.locator("[role=option]").count(),
    directory.length,
  );
  await control.input.press("Escape");
  assert.deepEqual(await state(frame), chosen);
  assert.equal(await control.input.inputValue(), "");
  control = await SearchChoice.openChoice(frame, "ingredient");
  await control.input.fill("__tab_draft__");
  await control.input.press("Tab");
  assert(await control.popup.isHidden());
  assert.equal(await control.input.inputValue(), "");
  assert.deepEqual(await state(frame), chosen);
  control = await SearchChoice.openChoice(frame, "ingredient");
  await control.input.fill("__outside_draft__");
  await frame
    .locator("#cooking-ingredient-query .cooking-required-heading")
    .click();
  assert(await control.popup.isHidden());
  assert.deepEqual(await state(frame), chosen);
  const eggs = ["(O)176", "(O)180"].map((id) =>
    directory.find((entry) => entry.id === id),
  );
  assert(eggs.every(Boolean));
  assert.equal(eggs[0].label, eggs[1].label);
  assert.notEqual(eggs[0].description, eggs[1].description);
  control = await SearchChoice.openChoice(frame, "ingredient", {
    query: eggs[0].label,
  });
  for (const entry of eggs) {
    const option = control.list.locator(
      "[data-cooking-choice-id=" + JSON.stringify(entry.id) + "]",
    );
    assert.equal(
      await option.count(),
      1,
      "Same-name native egg remains independently selectable",
    );
    assert.equal(await option.locator("strong").textContent(), entry.label);
    assert((await option.textContent()).includes(entry.description));
    assert((await option.textContent()).includes(entry.sourceLabel));
  }
  assert.deepEqual(await state(frame), chosen);
  await SearchChoice.choose(frame, "ingredient", eggs[1].id, {
    query: eggs[1].description,
  });
  assert.equal(
    await frame
      .locator("#cooking-ingredient-selected")
      .getAttribute("data-cooking-selected-ingredient-id"),
    eggs[1].id,
  );
  assert(
    (
      await frame.locator("#cooking-ingredient-selected").textContent()
    ).includes(eggs[1].description),
  );
  const residual = directory.filter((entry) => entry.disambiguationId !== null);
  if (identity.profile === "vanilla") {
    assert.equal(residual.length, 0);
  } else {
    assert.equal(
      residual.length,
      4,
      "Only four remaining More Crops name/source/description collisions need IDs",
    );
  }
  for (const entry of residual) {
    control = await SearchChoice.openChoice(frame, "ingredient", {
      query: entry.disambiguationId,
    });
    const option = control.list.locator(
      "[data-cooking-choice-id=" + JSON.stringify(entry.id) + "]",
    );
    assert.equal(await option.count(), 1);
    assert.equal(await option.locator("strong").textContent(), entry.label);
    assert(
      (await option.locator(".guide-choice-identity").textContent()).includes(
        entry.disambiguationId,
      ),
    );
  }
  control = await SearchChoice.openChoice(frame, "ingredient");
  await control.input.press("ArrowUp");
  await control.input.press("Enter");
  assert.equal(
    (await state(frame)).recipe.ingredientId,
    directory.at(-1).id,
    "ArrowUp then Enter commits the intentionally highlighted final candidate",
  );
  await SearchChoice.clearIngredient(frame);
  assert(await frame.locator("#cooking-ingredient-prompt").isVisible());
  assert(await frame.locator("#cooking-ingredient-results").isHidden());
  assert.deepEqual(
    await state(frame),
    before,
    "Explicit clear restores the initial unselected state",
  );
  frame = await route(page, "pairing");
  const exclusions = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    return window.GuidePage.application().project(c.preferences, c.conditions)
      .catalogue.exclusionItems;
  });
  const pairBefore = await state(frame);
  assert(exclusions.length);
  control = await SearchChoice.openChoice(frame, "exclusion");
  assert.deepEqual(
    await control.list
      .locator("[data-cooking-choice-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.cookingChoiceId),
      ),
    exclusions.map((entry) => entry.id),
  );
  await control.input.fill("__exclude_draft_only__");
  assert.deepEqual(await state(frame), pairBefore);
  await control.input.fill("");
  assert.equal(
    await control.list.locator("[role=option]").count(),
    exclusions.length,
  );
  await SearchChoice.choose(frame, "exclusion", exclusions[0].id);
  assert.equal(
    await frame
      .locator(
        "#cooking-pair-exclusions [data-excluded-item-id=" +
          JSON.stringify(exclusions[0].id) +
          "]",
      )
      .count(),
    1,
  );
  control = await SearchChoice.openChoice(frame, "exclusion");
  assert.equal(
    await control.list.locator("[role=option]").count(),
    exclusions.length - 1,
  );
  await control.input.press("Escape");
  await frame
    .locator("#cooking-pair-exclusions")
    .getByRole("button", {
      name: "恢复全部",
      exact: true,
    })
    .click();
  assert.deepEqual(await state(frame), pairBefore);
  assert.equal(
    (await SearchChoice.optionIds(frame, "exclusion")).length,
    exclusions.length,
  );
  await control.input.press("Escape");
  return {
    fullIngredientCandidates: directory.length,
    fullExclusionCandidates: exclusions.length,
    focusAll: true,
    queryNoWrite: true,
    noResults: true,
    clearQueryRestoresAll: true,
    noImplicitEnter: true,
    keyboardDownAndUp: true,
    choiceCommitsNativeId: true,
    explicitIngredientClear: true,
    escapeTabOutsideDiscard: true,
    sameNameEggIds: eggs.map((entry) => entry.id),
    configuredDescriptions: true,
    residualNativeIdLabels: residual.map((entry) => entry.id),
    exclusionChipsAndRestore: true,
  };
}
async function globalPrices(page, identity) {
  let frame = await reset(page);
  const originalFrame = frame;
  const sample = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const data = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    ).data;
    return Object.fromEntries(
      [
        "(O)346",
        "(O)184",
        "(O)724",
        "(O)206",
        "(O)348",
        "(O)303",
        "(O)459",
      ].map((id) => {
        const item = data.items.find((item) => item.id === id);
        const variant = item.variants.find((value) => value.qualityId === "0");
        return [
          id,
          {
            name: item.name,
            variantId: variant.id,
            base: variant.price,
          },
        ];
      }),
    );
  });
  const beerBase = identity.profile === "modded_susan" ? 300 : 200;
  const evidence = [];
  const show = async (id, expected) => {
    frame = await route(page, "catalogue");
    await frame.locator("#cooking-search").fill(sample[id].name);
    const row = frame.locator(
      "#cooking-catalogue-table tr[data-item-id=" +
        JSON.stringify(id) +
        "][data-variant-id=" +
        JSON.stringify(sample[id].variantId) +
        "]",
    );
    await pageToRow(frame, "catalogue", row);
    await frame.waitForFunction(
      ({ id, variantId, expected }) => {
        const row = [
          ...document.querySelectorAll("#cooking-catalogue-table tbody tr"),
        ].find(
          (node) =>
            node.dataset.itemId === id && node.dataset.variantId === variantId,
        );
        return (
          row?.querySelector('[data-column-id="price"]')?.dataset.sortValue ===
          String(expected)
        );
      },
      {
        id,
        variantId: sample[id].variantId,
        expected,
      },
    );
    assert.equal(
      Number(
        await row
          .locator('[data-column-id="price"]')
          .getAttribute("data-sort-value"),
      ),
      expected,
    );
    return row;
  };
  const profession = async (skill, tier, value) => {
    const before = await frame.evaluate(
      () => window.GuidePage.current().conditions.revision,
    );
    const picker = page.locator("#app-profession-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker
      .locator(
        "select[data-skill=" +
          JSON.stringify(skill) +
          "][data-tier=" +
          JSON.stringify(String(tier)) +
          "]",
      )
      .selectOption(value);
    frame = await settled(page);
    await frame.waitForFunction(
      (revision) => window.GuidePage.current().conditions.revision > revision,
      before,
    );
    const revision = await frame.evaluate(
      () => window.GuidePage.current().conditions.revision,
    );
    evidence.push({
      skill,
      tier,
      value,
      revision,
    });
    return revision;
  };
  await show("(O)346", beerBase);
  await frame
    .locator('#cooking-catalogue-table th[data-column-id="price"] .sort-button')
    .click();
  const preserved = await state(frame);
  await profession("farming", 5, "1");
  await profession("farming", 10, "4");
  assert.deepEqual(await state(frame), preserved);
  const beer = await show(
    "(O)346",
    identity.profile === "modded_susan" ? 420 : 280,
  );
  await beer.locator(".cooking-item-button").click();
  await Item.ready(frame, "(O)346", sample["(O)346"].variantId);
  const consumption = Item.section(frame, "cooking:cooking-consumption");
  assert.deepEqual(await consumption.locator("thead th").allTextContents(), [
    "品质",
    "恢复体力",
    "恢复生命",
    "售价（g）",
  ]);
  const ordinary = consumption
    .locator("tbody tr")
    .filter({ has: page.getByRole("cell", { name: "普通", exact: true }) });
  assert.equal(await ordinary.count(), 1);
  assert.deepEqual(await ordinary.locator("td").allTextContents(), [
    "普通",
    "50",
    "22",
    String(identity.profile === "modded_susan" ? 420 : 280),
  ]);
  await Item.close(frame);
  await profession("foraging", 5, "12");
  await profession("foraging", 10, "15");
  await show("(O)724", 250);
  await show("(O)206", sample["(O)206"].base);
  await profession("farming", 5, "0");
  await show("(O)184", 150);
  await profession("farming", 5, "1");
  await show("(O)184", 125);
  assert.deepEqual((await state(frame)).sorts.catalogue, ["price", -1]);
  if (identity.profile !== "vanilla") {
    await profession("farming", 5, "");
    await profession("foraging", 5, "");
    await show("(O)346", beerBase);
    const saved = await state(frame);
    const wineBefore = sample["(O)348"].base;
    const picker = page.locator("#app-event-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker
      .locator('[data-guide-event="susan"]')
      .setChecked(identity.profile !== "modded_susan");
    frame = await settled(page);
    await frame.waitForFunction(
      (expected) =>
        window.GuidePage.current().conditions.events.susan === expected,
      identity.profile !== "modded_susan",
    );
    await show("(O)346", identity.profile === "modded_susan" ? 200 : 300);
    assert.deepEqual(await state(frame), saved);
    assert.strictEqual(
      frame,
      originalFrame,
      "Susan toggles recompute in the same base frame",
    );
    const facts = await frame.evaluate(() => {
      const c = window.GuidePage.current();
      const app = window.GuidePage.application();
      return Object.fromEntries(
        ["(O)303", "(O)459", "(O)348"].map((id) => [
          id,
          app.item(id, null, c.preferences, c.conditions).price,
        ]),
      );
    });
    assert.equal(
      facts["(O)303"],
      identity.profile === "modded_susan" ? 300 : 450,
    );
    assert.equal(
      facts["(O)459"],
      identity.profile === "modded_susan" ? 300 : 450,
    );
    assert.equal(facts["(O)348"], wineBefore);
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker
      .locator('[data-guide-event="susan"]')
      .setChecked(identity.profile === "modded_susan");
    frame = await settled(page);
    await frame.waitForFunction(
      (expected) =>
        window.GuidePage.current().conditions.events.susan === expected,
      identity.profile === "modded_susan",
    );
    await show("(O)346", beerBase);
  } else {
    await profession("farming", 5, "");
    await profession("foraging", 5, "");
  }
  await frame.locator("#cooking-search").fill("");
  return {
    professionChanges: evidence,
    artisanBeer: true,
    rancherMilk: true,
    tapperMaple: true,
    ordinaryDishUnaffected: true,
    detailPriceCurrent: true,
    sortAndPreferencesPreserved: true,
    susanEventRecompute: identity.profile !== "vanilla",
    sameBaseFrame: true,
    wineUnaffected: identity.profile !== "vanilla",
  };
}
async function ingredientsAndAcquisition(page, identity) {
  let frame = await reset(page);
  assert.equal(
    await frame.locator("#cooking-recipes,#cooking-recipes-table").count(),
    0,
  );
  assert.equal(
    await page.locator('[data-guide-route="#/cooking/recipes"]').count(),
    0,
  );
  assert(
    !Object.hasOwn(
      await frame.evaluate(() =>
        window.GuidePage.application().project(
          window.GuidePage.current().preferences,
          window.GuidePage.current().conditions,
        ),
      ),
      "recipeRows",
    ),
  );
  const sample = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const recipe =
      data.recipes.find(
        (recipe) =>
          recipe.isValid &&
          recipe.outputCount > 1 &&
          recipe.ingredients.some(
            (ingredient) => ingredient.candidateItemIds.length > 1,
          ),
      ) ||
      data.recipes.find(
        (recipe) =>
          recipe.isValid &&
          recipe.ingredients.some(
            (ingredient) => ingredient.candidateItemIds.length > 1,
          ),
      );
    return {
      recipe,
      item: data.items.find((item) => item.id === recipe.outputItemId),
      index: recipe.ingredients.findIndex(
        (ingredient) => ingredient.candidateItemIds.length > 1,
      ),
      ingredient: recipe.ingredients.find(
        (ingredient) => ingredient.candidateItemIds.length > 1,
      ),
    };
  });
  const itemRow = await catalogueRow(frame, sample.item.id);
  await itemRow.locator(".cooking-item-button").click();
  await Item.ready(frame, sample.item.id);
  const nativeRecipe = recipeSection(frame, sample.recipe.id);
  assert.equal(
    await nativeRecipe
      .getByText("每次产出（份）", { exact: true })
      .locator("+ dd")
      .textContent(),
    String(sample.recipe.outputCount),
  );
  const nested = await recipeIngredient(frame, sample.recipe.id, sample.index);
  assert.equal(sample.ingredient.requiredItemId, null);
  assert.equal(
    await nested.locator("td").nth(1).textContent(),
    sample.ingredient.label,
  );
  assert.equal(
    await nested.locator("td").nth(2).textContent(),
    String(sample.ingredient.count),
  );
  assert.equal(
    await nested.locator("[data-item-link-kind=item]").count(),
    0,
    "A category accepts multiple substitutes and does not point to one arbitrary item",
  );
  await Item.close(frame);
  await frame.locator("#cooking-search").fill("");
  frame = await route(page, "ingredients");
  assert(await frame.locator("#cooking-ingredient-query").isVisible());
  assert(await frame.locator("#cooking-ingredient-prompt").isVisible());
  assert(await frame.locator("#cooking-ingredient-results").isHidden());
  assert.equal(
    await frame.locator("#cooking-ingredient-item").inputValue(),
    "",
  );
  assert(
    await frame
      .locator("#cooking-ingredient-query")
      .evaluate(
        (node) =>
          node.closest("[data-guide-control-group]")?.dataset
            .guideControlGroup === "filters",
      ),
  );
  assert(
    await frame
      .locator("#cooking-ingredient-item")
      .evaluate((node) => !node.closest("dialog")),
  );
  const catalogue = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const data = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    ).data;
    const ids = new Set();
    for (const recipe of data.recipes) {
      for (const slot of recipe.ingredients) {
        for (const id of slot.candidateItemIds) {
          ids.add(id);
        }
      }
      for (const slot of recipe.missingIngredients) {
        ids.add(slot.itemId);
      }
      const item = data.items.find((item) => item.id === recipe.outputItemId);
      if (
        item.variants.some(
          (variant) =>
            recipe.variantIds.includes(variant.id) &&
            variant.qualitySource?.ruleId === "game.CraftingPage.qi-seasoning",
        )
      ) {
        ids.add("(O)917");
      }
    }
    for (const fact of data.acquisition.filter((fact) =>
      ["machine", "crafting"].includes(fact.kind),
    )) {
      for (const slot of fact.ingredients || []) {
        for (const id of slot.candidateItemIds) {
          ids.add(id);
        }
      }
    }
    return [...ids].sort();
  });
  assert.deepEqual(
    (await SearchChoice.optionIds(frame, "ingredient")).sort(),
    catalogue,
  );
  await SearchChoice.choose(
    frame,
    "ingredient",
    sample.ingredient.candidateItemIds[0],
  );
  await assertDefaultColumns(
    frame.locator("#cooking-ingredients-table"),
    "ingredients",
    identity.profile !== "vanilla",
  );
  assert(await frame.locator("#cooking-ingredients-table tbody tr").count());
  assert(
    (
      await frame
        .locator('#cooking-ingredients-table [data-column-id="relation"]')
        .allInnerTexts()
    ).includes("配方直接需要此原料"),
  );
  await SearchChoice.choose(frame, "ingredient", "(O)917");
  const seasoning = await frame
    .locator("#cooking-ingredients-table tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => ({
        id: row.dataset.recordId,
        variantId: row.dataset.variantId,
        relation: row.querySelector("[data-column-id=relation]").innerText,
      })),
    );
  assert(seasoning.length);
  const directSeasoning = seasoning.filter(
    (row) => row.relation === "配方直接需要此原料",
  );
  assert(
    directSeasoning.length,
    "Qi seasoning has a real direct production use",
  );
  const actualDirect = await frame.evaluate((rows) => {
    const c = window.GuidePage.current();
    const view = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    );
    return rows.every((shown) => {
      const row = view.ingredientRows.find((row) => row.id === shown.id);
      return (
        row?.direct &&
        row.variant.qualityId === "2" &&
        row.variant.qualitySource?.ruleId ===
          "game.CraftingPage.qi-seasoning" &&
        row.ingredientFacts.some(
          (slot) =>
            slot.candidateItemIds.includes("(O)917") &&
            slot.count === 1 &&
            slot.countUnit === "craft",
        )
      );
    });
  }, directSeasoning);
  assert(
    actualDirect,
    "Every direct 917 use is a real Qi-seasoning gold craft with one seasoning per craft",
  );
  assert(
    seasoning.every((row) =>
      ["配方直接需要此原料", "需先做成其他原料"].includes(row.relation),
    ),
    "Indirect downstream dishes keep their real production relationship and can have normal quality",
  );
  const production = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    return {
      coffee: data.acquisition.find(
        (fact) => fact.itemId === "(O)395" && fact.kind === "machine",
      ),
      garlic: data.acquisition.find(
        (fact) => fact.itemId === "(O)772" && fact.kind === "crafting",
      ),
    };
  });
  frame = await route(page, "catalogue");
  const coffee = await catalogueRow(frame, "(O)395");
  await coffee.locator(".cooking-item-button").click();
  await Item.ready(frame, "(O)395");
  const coffeeSource = Item.section(
    frame,
    "cooking:cooking-acquisition:" + production.coffee.id,
  );
  const machine = coffeeSource.locator(
    "[data-item-link-id=" + JSON.stringify(production.coffee.machineId) + "]",
  );
  assert.equal(await machine.textContent(), production.coffee.machineLabel);
  assert.equal(
    await coffeeSource
      .getByText("每次获得（份）", { exact: true })
      .locator("+ dd")
      .textContent(),
    String(production.coffee.count),
  );
  await Item.close(frame);
  await frame.locator("#cooking-search").fill("");
  frame = await route(page, "ingredients");
  await SearchChoice.choose(frame, "ingredient", "(O)248");
  const garlic = await productionRow(
    frame,
    "ingredients",
    production.garlic.id,
    "(O)772",
  );
  assert.equal(
    await garlic.locator('[data-column-id="relation"]').innerText(),
    "配方直接需要此原料",
  );
  assert.equal(
    await garlic
      .locator('[data-column-id="productionKindLabel"]')
      .textContent(),
    "制作配方",
  );
  if (identity.profile !== "vanilla") {
    await SearchChoice.choose(frame, "ingredient", "(O)Cornucopia_PlainYogurt");
    const id = await frame.evaluate(() => {
      const data = JSON.parse(
        document.getElementById("cooking-data").textContent,
      );
      const matches = data.acquisition.filter(
        (source) =>
          source.kind === "machine" &&
          source.machineId === "(BC)Cornucopia_YogurtJar" &&
          source.condition.ruleId === "Cornucopia_ChocolateYogurt" &&
          source.condition.outputId === "Cornucopia_FlavoredYogurtGold",
      );
      if (matches.length !== 1) {
        throw Error("Expected one native gold chocolate yogurt rule");
      }
      return matches[0].id;
    });
    const row = await productionRow(
      frame,
      "ingredients",
      id,
      "(O)Cornucopia_FlavoredYogurt",
      "2",
    );
    const expected = "原味酸奶（金星） ×1";
    assert.equal(
      await row.locator('[data-column-id="matchedIngredient"]').textContent(),
      expected,
    );
    assert(
      (
        await row.locator('[data-column-id="ingredients"]').textContent()
      ).includes(expected),
    );
  }
  return {
    recipe: sample.recipe.id,
    outputCount: sample.recipe.outputCount,
    substitutes: sample.ingredient.candidateItemIds.length,
    ingredientExactSet: catalogue.length,
    qiSeasoningDirectGold: true,
    indirectQualityPreserved: true,
    nonCookingCoffee: true,
    garlicCraftingReverse: true,
    qualityAuxiliaryReverse: identity.profile !== "vanilla",
    removedLocalQuery: true,
  };
}
async function pairing(page, identity) {
  const frame = await reset(page);
  await route(page, "pairing");
  assert.equal(
    await frame
      .locator(
        [
          "#cooking-step-item",
          "#cooking-pair-food",
          "#cooking-pair-drink",
          "#cooking-supplies-table",
          "#cooking-supply-find",
          "#cooking-pair-sequence",
          "#cooking-pair-find",
          "#cooking-query-cancel",
          "#cooking-pair-primary",
          "#cooking-pair-target-picker",
        ].join(","),
      )
      .count(),
    0,
  );
  assert.deepEqual((await state(frame)).pairing.attributeIds, []);
  assert.deepEqual((await state(frame)).pairing.attributeWeights, {});
  assert.equal(
    await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
    0,
  );
  assert(await frame.locator("#cooking-pair-required-prompt").isVisible());
  assert(await frame.locator("#cooking-pairing-results").isHidden());
  assert(
    await frame
      .locator("#cooking-pair-target-panel")
      .evaluate(
        (node) =>
          node.closest("[data-guide-control-group]")?.dataset
            .guideControlGroup === "planning",
      ),
  );
  const rows = await applyTargets(frame, ["Speed"]);
  assert.deepEqual((await state(frame)).pairing.attributeWeights, {
    Speed: 1,
  });
  assert(await rows.count());
  const values = await rows.evaluateAll((rows) =>
    rows.map((row) =>
      Object.fromEntries(
        [...row.cells].map((cell) => [
          cell.dataset.columnId,
          cell.dataset.sortValue,
        ]),
      ),
    ),
  );
  assert.equal(
    await frame
      .locator(
        [
          "#cooking-pairingCandidates-table th[data-column-id=rank]",
          "#cooking-pairingCandidates-table th[data-column-id=primaryGap]",
        ].join(","),
      )
      .count(),
    0,
  );
  for (const row of values) {
    assert(Number(row["attr:Speed"]) > 0);
    assert.equal(Number(row.weightedScore), Number(row["attr:Speed"]));
  }
  const result = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const result = window.GuidePage.application().combinations(
      c.preferences,
      c.conditions,
    );
    const sources = new Map();
    for (const row of result.rows) {
      for (const step of row.sourceSteps) {
        sources.set(step.variantId, step);
      }
    }
    return {
      observedMaximum: result.rows.reduce(
        (value, row) => Math.max(value, row.attributes.Speed),
        -Infinity,
      ),
      total: result.rows.length,
      singleCoffee: result.rows.some(
        (row) =>
          row.sourceSteps.length === 1 &&
          row.sourceSteps[0].itemId === "(O)395",
      ),
      allSourcesHaveBuff: [...sources.values()].every(
        (step) =>
          window.GuideCookingModel.evaluateSequence(data, [step]).activeBuffs
            .length > 0,
      ),
    };
  });
  assert.equal(
    result.observedMaximum,
    identity.profile === "vanilla" ? 2 : 11,
    "Independent native Buff facts: food 1 + drink 1 in vanilla; food 3 + lightning elixir 8 with Mods",
  );
  assert(result.allSourcesHaveBuff);
  assert(
    result.singleCoffee,
    "A lower, dominated positive source is still in the complete result",
  );
  assert.equal(await frame.locator("#cooking-pair-more").count(), 0);
  const regeneration = [];
  for (const [id, field, foodIds] of [
    ["regenHealth", "healthPerSecond", ["(O)Cornucopia_Colcannon"]],
    [
      "regenEnergy",
      "energyPerSecond",
      ["(O)Cornucopia_Koshary", "(O)Cornucopia_PantaBhat"],
    ],
  ]) {
    const actualRows = await applyTargets(frame, [id], {
      [id]: 3,
    });
    if (identity.profile === "vanilla") {
      assert.equal(await actualRows.count(), 0);
      assert(
        (
          await frame.locator("#cooking-candidates-status").textContent()
        ).includes("没有匹配组合，请调整目标、持续时间或筛选"),
      );
      regeneration.push({
        target: id,
        rows: 0,
        noSource: true,
      });
      continue;
    }
    const expected =
      Math.max(...Medication.regeneration.map((source) => source[field])) + 2;
    assert.equal(
      expected,
      27,
      "Independent eight-potion facts max 25 plus native food Buff max 2",
    );
    const maximum = await actualRows.evaluateAll(
      (rows, id) =>
        Math.max(
          ...rows.map((row) =>
            Number(
              [...row.cells].find((cell) => cell.dataset.columnId === id)
                .dataset.sortValue,
            ),
          ),
        ),
      id,
    );
    assert.equal(maximum, expected);
    const best = actualRows.first();
    assert.equal(
      Number(
        await best
          .locator("[data-column-id=" + JSON.stringify(id) + "]")
          .getAttribute("data-sort-value"),
      ),
      expected,
    );
    assert.equal(
      Number(
        await best
          .locator("[data-column-id=weightedScore]")
          .getAttribute("data-sort-value"),
      ),
      expected * 3,
    );
    await best.locator(".cooking-item-button").click();
    const sources = await frame
      .locator("#cooking-detail-body [data-combination-item-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combinationItemId),
      );
    assert(
      sources.includes("(O)MadDog.HashtagBearFam_RegenPotions_FantasiaPotion"),
    );
    assert(foodIds.some((id) => sources.includes(id)));
    await frame.locator("#cooking-detail-close").click();
    regeneration.push({
      target: id,
      maximum: expected,
      weight: 3,
      potionMaximum: 25,
      foodMaximum: 2,
      sourceIds: sources,
    });
  }
  return {
    targetDriven: true,
    defaultWeight: 1,
    weightedScore: true,
    noBuffExcluded: true,
    regeneration,
    oldSimulationAndSupplyRemoved: true,
    queryButtonsRemoved: true,
  };
}
async function targets(page, identity) {
  const frame = await reset(page);
  await route(page, "pairing");
  assert.equal(
    await frame
      .locator(
        "#cooking-pair-more,#cooking-pair-find,#cooking-query-cancel,#cooking-pair-primary",
      )
      .count(),
    0,
  );
  assert.deepEqual(
    Object.keys((await state(frame)).pairing).sort(),
    [
      "attributeIds",
      "attributeWeights",
      "excludedItemIds",
      "excludedVariantIds",
      "minimumDurationHours",
    ].sort(),
  );
  async function facts(selected, remember = false) {
    return frame.evaluate(
      ({ selected, remember }) => {
        const c = window.GuidePage.current();
        const result = window.GuidePage.application().combinations(
          c.preferences,
          c.conditions,
        );
        const ids = new Set(result.rows.map((row) => row.id));
        const previous = window.__cookingAllMatchIds;
        const sameMembership =
          !previous ||
          (previous.size === ids.size &&
            [...previous].every((id) => ids.has(id)));
        if (remember) {
          window.__cookingAllMatchIds = ids;
        }
        const hasSources = (expected) =>
          result.rows.some(
            (row) =>
              row.sourceSteps.length === expected.length &&
              expected.every(([itemId, quality]) =>
                row.sourceSteps.some(
                  (step) =>
                    step.itemId === itemId &&
                    step.variantId === itemId + "|quality:" + quality,
                ),
              ),
          );
        return {
          total: result.rows.length,
          allPositive: result.rows.every((row) =>
            selected.every((id) => row.attributes[id] > 0),
          ),
          rawWeightedScore: result.rows.every(
            (row) =>
              row.weightedScore ===
              selected.reduce(
                (sum, id) =>
                  sum +
                  (id === "regenHealth"
                    ? row.regen.healthPerSecond
                    : id === "regenEnergy"
                      ? row.regen.energyPerSecond
                      : row.attributes[id]) *
                    c.preferences.pairing.attributeWeights[id],
                0,
              ),
          ),
          sameMembership,
          spicyNormal: hasSources([["(O)226", "0"]]),
          spicyCoffee: hasSources([
            ["(O)226", "0"],
            ["(O)395", "0"],
          ]),
          magicCoffee: hasSources([
            ["(O)279", "0"],
            ["(O)395", "0"],
          ]),
          nativeScores: Object.fromEntries(
            result.rows
              .filter(
                (row) =>
                  (row.sourceSteps.length === 1 &&
                    row.sourceSteps[0].variantId === "(O)279|quality:0") ||
                  (row.sourceSteps.length === 2 &&
                    ["(O)226|quality:2", "(O)395|quality:0"].every((id) =>
                      row.sourceSteps.some((step) => step.variantId === id),
                    )),
              )
              .map((row) => [
                JSON.stringify(
                  row.sourceSteps.map((step) => step.variantId).sort(),
                ),
                row.weightedScore,
              ]),
          ),
        };
      },
      {
        selected,
        remember,
      },
    );
  }
  await applyTargets(frame, ["LuckLevel", "Speed"], {
    LuckLevel: 1,
    Speed: 1,
  });
  const two = await facts(["LuckLevel", "Speed"], true);
  assert(
    two.allPositive &&
      two.rawWeightedScore &&
      two.spicyNormal &&
      two.spicyCoffee,
    "Both goals remain positive, and dominated native matches are retained",
  );
  assert.deepEqual((await state(frame)).pairing.attributeWeights, {
    LuckLevel: 1,
    Speed: 1,
  });
  const independentQuality = await assertIndependentQualityExclusion(frame, {
    waitQuery: queryResult,
  });
  const beforeDraft = await state(frame);
  const disk = await frame.evaluate(() =>
    localStorage.getItem(window.GuidePage.storageKey),
  );
  const firstBefore = await frame
    .locator("#cooking-pairingCandidates-table tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
  let modal = await targetDraft(frame, ["LuckLevel", "Speed"], {
    LuckLevel: 4,
    Speed: 9,
  });
  assert.deepEqual(await state(frame), beforeDraft);
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    disk,
  );
  await modal.locator("#cooking-pair-config-cancel").click();
  assert.deepEqual(await state(frame), beforeDraft);
  assert.deepEqual(
    await frame
      .locator("#cooking-pairingCandidates-table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
    firstBefore,
  );
  modal = await targetDraft(frame, ["LuckLevel", "Speed"], {
    LuckLevel: 4,
    Speed: 9,
  });
  await modal.locator("#cooking-pair-config-cancel").press("Escape");
  await modal.waitFor({
    state: "hidden",
  });
  assert.deepEqual(await state(frame), beforeDraft);
  modal = await targetDraft(frame, ["LuckLevel", "Speed"], {
    LuckLevel: 1,
    Speed: 1,
  });
  assert(
    await modal.locator("[data-cooking-weight-decrease=Speed]").isDisabled(),
  );
  assert.equal(
    await modal
      .locator("[data-cooking-weight-id=Speed]")
      .evaluate((node) => node.tagName),
    "OUTPUT",
  );
  await setWeight(modal, "Speed", 2);
  assert.equal(await weightValue(modal, "Speed"), 2);
  assert(
    await modal.locator("[data-cooking-weight-decrease=Speed]").isEnabled(),
  );
  await setWeight(modal, "Speed", 1);
  assert(
    await modal.locator("[data-cooking-weight-decrease=Speed]").isDisabled(),
  );
  const unselected = modal.locator("[data-cooking-target-row=Attack]");
  assert(
    await unselected.locator("[data-cooking-weight-increase]").isDisabled(),
  );
  assert(
    await unselected.locator("[data-cooking-weight-decrease]").isDisabled(),
  );
  assert.equal(
    await modal
      .locator("#cooking-pair-config-advanced")
      .evaluate((node) => node.hidden),
    true,
  );
  assert.deepEqual(
    await modal
      .locator("#cooking-pair-config-advanced [data-cooking-target-id]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.cookingTargetId))
      .then((ids) => ids.sort()),
    (
      await frame.evaluate((ids) => {
        const data = JSON.parse(
          document.getElementById("cooking-data").textContent,
        );
        return ids.filter(
          (id) =>
            ["regenHealth", "regenEnergy"].includes(id) ||
            data.attributes.some((attribute) => attribute.id === id),
        );
      }, advancedIds)
    ).sort(),
  );
  await modal.locator("#cooking-pair-config-more").click();
  await modal.locator("[data-cooking-target-id=regenHealth]").check();
  await setWeight(modal, "regenHealth", 3);
  await modal.locator("#cooking-pair-config-more").click();
  assert(
    await modal.locator("[data-cooking-target-row=regenHealth]").isHidden(),
  );
  await modal.locator("#cooking-pair-config-more").click();
  assert(
    await modal.locator("[data-cooking-target-id=regenHealth]").isChecked(),
  );
  assert.equal(await weightValue(modal, "regenHealth"), 3);
  assert.deepEqual(await state(frame), beforeDraft);
  await frame.locator("#cooking-pair-target-summary").click();
  await modal.waitFor({
    state: "hidden",
  });
  assert.deepEqual(await state(frame), beforeDraft);
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    disk,
  );
  const pager = frame.locator(
    '[data-guide-table-pagination="cooking-pairingCandidates-table"]',
  );
  const firstIds = await frame
    .locator("#cooking-pairingCandidates-table tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
  assert.equal(firstIds.length, Math.min(40, two.total));
  if (two.total > 40) {
    assert(await pager.isVisible());
    assert.equal(
      await frame
        .locator('[data-guide-table-result="cooking-pairingCandidates-table"]')
        .textContent(),
      "共 " + two.total + " 条，当前显示 1–40 条",
    );
    await pager
      .getByRole("button", {
        name: "下一页",
        exact: true,
      })
      .click();
    assert.notDeepEqual(
      await frame
        .locator("#cooking-pairingCandidates-table tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      firstIds,
    );
    assert(
      await frame
        .locator("#cooking-pairingCandidates-table tbody tr")
        .evaluateAll((rows) =>
          rows.every((row) =>
            ["LuckLevel", "Speed"].every(
              (id) =>
                Number(
                  row.querySelector('[data-column-id="attr:' + id + '"]')
                    .dataset.sortValue,
                ) > 0,
            ),
          ),
        ),
    );
  }
  if (two.total > 40) {
    const beforePaging = await state(frame);
    const expected = await frame.evaluate(() => {
      const c = window.GuidePage.current();
      const app = window.GuidePage.application();
      const result = app.combinations(c.preferences, c.conditions);
      const sorted = app.sort(
        "pairingCandidates",
        result.rows,
        c.preferences,
        c.conditions,
      );
      const pageCount = Math.ceil(sorted.length / 40);
      return {
        pageCount,
        lastIds: sorted.slice((pageCount - 1) * 40).map((row) => row.id),
      };
    });
    const pageInput = pager.locator('input[type="number"]');
    await pageInput.scrollIntoViewIfNeeded();
    assert.equal(await pageInput.getAttribute("type"), "number");
    assert.equal(await pageInput.getAttribute("min"), "1");
    assert.equal(
      await pageInput.getAttribute("max"),
      String(expected.pageCount),
    );
    await pageInput.fill(String(expected.pageCount));
    await pageInput.press("Enter");
    assert.equal(await pageInput.inputValue(), String(expected.pageCount));
    assert.deepEqual(
      await frame
        .locator("#cooking-pairingCandidates-table tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      expected.lastIds,
      "The final page exposes the exact native records at the end of the actual application ordering",
    );
    assert(
      await pager
        .getByRole("button", {
          name: "下一页",
          exact: true,
        })
        .isDisabled(),
    );
    await pageInput.fill("1");
    await pager.getByRole("button", { name: "跳转", exact: true }).click();
    assert.equal(await pageInput.inputValue(), "1");
    assert.deepEqual(
      await frame
        .locator("#cooking-pairingCandidates-table tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      firstIds,
    );
    await pageInput.fill(String(expected.pageCount + 1));
    await pager.getByRole("button", { name: "跳转", exact: true }).click();
    assert.equal(
      await pageInput.inputValue(),
      "1",
      "An out-of-range page restores the current page",
    );
    assert.deepEqual(
      await frame
        .locator("#cooking-pairingCandidates-table tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      firstIds,
    );
    assert.deepEqual(
      await state(frame),
      beforePaging,
      "Page navigation does not change business preferences",
    );
  }
  await applyTargets(frame, ["LuckLevel", "Speed"], {
    LuckLevel: 1,
    Speed: 10,
  });
  const reordered = await facts(["LuckLevel", "Speed"]);
  assert(
    reordered.sameMembership &&
      reordered.allPositive &&
      reordered.rawWeightedScore,
    "Weights keep the entire matching set and change only ordering",
  );
  assert.equal(reordered.total, two.total);
  assert.deepEqual((await state(frame)).sorts.pairingCandidates, [
    "weightedScore",
    -1,
  ]);
  const nativeKey = (ids) => JSON.stringify(ids.sort());
  const candy = nativeKey(["(O)279|quality:0"]);
  const goldCoffee = nativeKey(["(O)226|quality:2", "(O)395|quality:0"]);
  assert.equal(two.nativeScores[candy], 6);
  assert.equal(two.nativeScores[goldCoffee], 4);
  assert.equal(reordered.nativeScores[candy], 15);
  assert.equal(reordered.nativeScores[goldCoffee], 22);
  const scored = await frame
    .locator(
      "#cooking-pairingCandidates-table tbody tr [data-column-id=weightedScore]",
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => Number(node.dataset.sortValue)),
    );
  for (let index = 1; index < scored.length; index++) {
    assert(scored[index - 1] >= scored[index]);
  }
  await applyTargets(frame, ["LuckLevel", "Speed", "Attack"], {
    LuckLevel: 1,
    Speed: 10,
    Attack: 2,
  });
  const three = await facts(["LuckLevel", "Speed", "Attack"]);
  assert(
    three.allPositive && three.rawWeightedScore && three.magicCoffee,
    "Every one of three goals remains present, including a lower native combination",
  );
  assert(three.total > 0 && three.total < two.total);
  await frame
    .locator("#cooking-pairingCandidates-table .cooking-item-button")
    .first()
    .click();
  const source = frame
    .locator("#cooking-detail-body [data-combination-item-id]")
    .first();
  const excluded = {
    itemId: await source.getAttribute("data-combination-item-id"),
    variantId: await source.getAttribute("data-combination-variant-id"),
  };
  await source.locator("[data-exclude-variant-id]").click();
  await queryResult(frame);
  assert(
    (await state(frame)).pairing.excludedVariantIds.includes(
      excluded.variantId,
    ),
  );
  assert.equal(
    await frame
      .locator(
        "#cooking-pair-exclusions [data-excluded-variant-id=" +
          JSON.stringify(excluded.variantId) +
          "]",
      )
      .count(),
    1,
  );
  assert(
    await frame.evaluate((id) => {
      const c = window.GuidePage.current();
      return window.GuidePage.application()
        .combinations(c.preferences, c.conditions)
        .rows.every((row) =>
          row.sourceSteps.every((step) => step.variantId !== id),
        );
    }, excluded.variantId),
  );
  await frame
    .locator(
      "#cooking-pair-exclusions [data-excluded-variant-id=" +
        JSON.stringify(excluded.variantId) +
        "] button",
    )
    .click();
  await queryResult(frame);
  await SearchChoice.choose(frame, "exclusion", excluded.itemId);
  await queryResult(frame);
  assert(
    (await state(frame)).pairing.excludedItemIds.includes(excluded.itemId),
  );
  assert(
    await frame.evaluate((id) => {
      const c = window.GuidePage.current();
      return window.GuidePage.application()
        .combinations(c.preferences, c.conditions)
        .rows.every((row) =>
          row.sourceSteps.every((step) => step.itemId !== id),
        );
    }, excluded.itemId),
  );
  await frame
    .locator("#cooking-pair-exclusions")
    .getByRole("button", {
      name: "恢复全部",
      exact: true,
    })
    .click();
  await queryResult(frame);
  assert.deepEqual((await state(frame)).pairing.excludedItemIds, []);
  assert.equal(
    (await facts(["LuckLevel", "Speed", "Attack"])).total,
    three.total,
  );
  const saved = await state(frame);
  const savedFirst = await frame
    .locator("#cooking-pairingCandidates-table tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
  await route(page, "#/fish/prices");
  await route(page, "pairing");
  await queryResult(frame, {
    allowCached: true,
  });
  assert.deepEqual(await state(frame), saved);
  assert.deepEqual(
    await frame
      .locator("#cooking-pairingCandidates-table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
    savedFirst,
  );
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  const restored = await settled(page);
  await queryResult(restored);
  assert.deepEqual(await state(restored), saved);
  assert.deepEqual(
    await restored
      .locator("#cooking-pairingCandidates-table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
    savedFirst,
  );
  const resetDraft = await assertResetDraft(restored, {
    waitQuery: queryResult,
    leaveAndReturn: async () => {
      await route(page, "#/fish/prices");
      await route(page, "pairing");
    },
  });
  await applyTargets(restored, []);
  assert.deepEqual((await state(restored)).pairing.attributeWeights, {});
  await restored.evaluate(() => delete window.__cookingAllMatchIds);
  return {
    allSelectedPositive: true,
    twoTargets: two,
    threeTargets: three,
    resetDraft,
    weightsOnlySort: true,
    integerValidation: ["0", "-1", "1.5", "empty", "above-safe-integer"],
    draftCancelAndEscape: true,
    defaultWeightsOne: true,
    realNativeOrderReversal: true,
    weightedScoreRaw: true,
    allMatchesPaginated: true,
    pageJump: {
      applicable: two.total > 40,
      lastPageAndReturn: two.total > 40,
      invalidPageRestored: two.total > 40,
    },
    alternativeLimitRetired: true,
    independentQuality,
    variantExclusion: true,
    itemExclusion: true,
    restoration: true,
    validCachedReturn: true,
    reloadSavedTargetAutoQuery: true,
    reloadRestore: true,
    clearingTargetsClearsResults: true,
  };
}
async function queryLifecycle(page) {
  const frame = await reset(page);
  await route(page, "pairing");
  let modal = await targetDraft(frame, ["Speed"]);
  const cancel = await frame.evaluate(() => {
    document.getElementById("cooking-pair-config-apply").click();
    const running = window.GuidePage.queries.current("combinations");
    window.GuidePage.deactivate();
    return {
      running,
      after: window.GuidePage.queries.current("combinations"),
    };
  });
  assert.equal(cancel.running.status, "running");
  assert.equal(cancel.after.status, "cancelled");
  const before = await state(frame);
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  assert.deepEqual(await state(frame), before);
  assert.equal(
    await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
    0,
  );
  await frame.evaluate(() =>
    window.GuidePage.activate({
      view: "pairing",
    }),
  );
  await queryResult(frame);
  await pickerAction(frame, "cooking-source-picker", "none");
  await queryResult(frame);
  assert.equal(
    await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
    0,
  );
  assert.deepEqual((await state(frame)).pairing.attributeIds, ["Speed"]);
  await pickerAction(frame, "cooking-source-picker", "all");
  await queryResult(frame);
  assert(
    await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
  );
  modal = await targetDraft(frame, ["LuckLevel", "Speed"], {
    Speed: 10,
  });
  await route(page, "catalogue");
  assert.equal(
    await frame.locator("#cooking-pair-config-picker[open]").count(),
    0,
  );
  assert.deepEqual(await state(frame), before);
  await route(page, "pairing");
  await queryResult(frame, {
    allowCached: true,
  });
  modal = await targetDraft(frame, ["Speed"]);
  assert.equal(String(await weightValue(modal, "Speed")), "1");
  await modal.locator("#cooking-pair-config-cancel").click();
  return {
    queuedDeactivationCancellation: true,
    noLateResults: true,
    sourceChangeAutomaticallyRequeries: true,
    targetStatePreserved: true,
    leaveDiscardsDraft: true,
    freshReactivationAutomaticallyQueries: true,
    validCachedReturn: true,
  };
}
async function entityLinks(page) {
  let frame = await reset(page);
  const evidence = [];
  // A category such as any egg has no single item link. The dinosaur
  // mayonnaise machine rule requires one specific egg in both profiles.
  const machineId = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const matches = data.acquisition.filter(
      (source) =>
        source.kind === "machine" &&
        source.machineId === "(BC)24" &&
        source.itemId === "(O)807" &&
        source.ingredients.some((slot) => slot.requiredItemId === "(O)107"),
    );
    if (matches.length !== 1) {
      throw Error("Expected one native dinosaur mayonnaise rule");
    }
    return matches[0].id;
  });
  for (const sample of [
    {
      kind: "planting",
      outputItemId: "(O)207",
      ingredientId: "(O)188",
      section: "cooking:cooking-recipe:Bean Hotpot",
      sourceId: "planting:crop-plant:473",
    },
    {
      kind: "fish",
      outputItemId: "(O)209",
      ingredientId: "(O)142",
      section: "cooking:cooking-recipe:Carp Surprise",
      sourceId: "Mountain|",
    },
    {
      kind: "animal",
      outputItemId: "(O)807",
      ingredientId: "(O)107",
      section: "cooking:cooking-acquisition:" + machineId,
      sourceId: "Dinosaur",
    },
  ]) {
    const { kind } = sample;
    frame = await route(page, "catalogue");
    const source = await catalogueRow(frame, sample.outputItemId);
    const saved = await state(frame);
    const hash = await page.evaluate(() => location.hash);
    const disk = await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    );
    await source.locator(".cooking-item-button").click();
    await Item.ready(frame, sample.outputItemId);
    const title = await Item.modal(frame)
      .locator("#item-detail-title")
      .textContent();
    const button = Item.section(frame, sample.section).locator(
      '[data-item-link-kind="item"][data-item-link-id=' +
        JSON.stringify(sample.ingredientId) +
        "]",
    );
    assert.equal(await button.count(), 1);
    await button.evaluate((node) => (node.textContent = "临时文字"));
    await button.scrollIntoViewIfNeeded();
    const snapshot = await Item.modal(frame).evaluate((modal) => ({
      scrollTop: GuideDialogChrome.scroller(modal).scrollTop,
    }));
    await button.click();
    const actual = await assertIngredientSources(frame, sample.ingredientId);
    const target =
      kind === "planting"
        ? Item.section(frame, sample.sourceId)
        : Item.section(
            frame,
            kind === "fish" ? "fish:fish-habitats" : "acquisitions",
          ).locator(
            "[data-item-link-kind=" +
              JSON.stringify(kind === "fish" ? "fishing-site" : "animal") +
              "][data-item-link-id=" +
              JSON.stringify(sample.sourceId) +
              "]",
          );
    assert(
      await target.first().isVisible(),
      "The ingredient opens its native " + kind + " source",
    );
    assert.equal(
      await page.evaluate(() => location.hash),
      hash,
      "Ingredient source opens in the current page",
    );
    assert.deepEqual(await state(frame), saved);
    assert.equal(
      await frame.evaluate(() =>
        localStorage.getItem(window.GuidePage.storageKey),
      ),
      disk,
    );
    await Item.back(frame, sample.outputItemId);
    assert.equal(
      await Item.modal(frame).locator("#item-detail-title").textContent(),
      title,
    );
    assert.deepEqual(
      await Item.modal(frame).evaluate((modal) => ({
        scrollTop: GuideDialogChrome.scroller(modal).scrollTop,
      })),
      snapshot,
      "Back restores the original production details and modal scroll",
    );
    await Item.close(frame);
    evidence.push({
      kind,
      targetId: sample.sourceId,
      ...actual,
      displayIndependent: true,
      samePage: true,
      historyReturn: true,
      preferencesAndStoragePreserved: true,
    });
  }
  evidence.push(await sourceLifecycles(page));
  evidence.push(await partialFishEntity(page));
  return evidence;
}
async function sourceLifecycles(page) {
  let frame = await route(page, "catalogue");
  await frame.locator("#cooking-search").fill("");
  const sample = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const view = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    );
    for (const recipe of view.data.recipes.filter(
      (recipe) => recipe.isValid && recipe.ingredients.length >= 2,
    )) {
      const row = view.rows.find(
        (row) =>
          row.item.id === recipe.outputItemId &&
          row.variant.qualityId === "0" &&
          row.item.variants.some(
            (variant) =>
              variant.id !== row.variant.id &&
              recipe.variantIds.includes(variant.id),
          ),
      );
      if (!row) {
        continue;
      }
      for (const [index, ingredient] of recipe.ingredients.entries()) {
        const id = ingredient.requiredItemId;
        if (id === null || !ingredient.candidateItemIds.includes(id)) {
          continue;
        }
        if (view.data.ingredientSources[id]?.length) {
          return {
            itemId: recipe.outputItemId,
            recipeId: recipe.id,
            ingredientIndex: index,
            ingredientId: id,
            variantId: row.variant.id,
            otherVariantId: row.item.variants.find(
              (variant) =>
                variant.id !== row.variant.id &&
                recipe.variantIds.includes(variant.id),
            ).id,
          };
        }
      }
    }
    throw Error(
      "No actual multi-ingredient recipe supports snapshot regression",
    );
  });
  let row = await catalogueRow(frame, sample.itemId);
  await row.locator(".cooking-item-button").click();
  const modal = await Item.ready(frame, sample.itemId);
  assert.equal(await modal.locator("[data-item-variant]").count(), 0);
  await Item.close(frame);
  const other = frame.locator(
    "#cooking-catalogue-table tr[data-item-id=" +
      JSON.stringify(sample.itemId) +
      "][data-variant-id=" +
      JSON.stringify(sample.otherVariantId) +
      "]",
  );
  await pageToRow(frame, "catalogue", other);
  await other.locator(".cooking-item-button").click();
  await Item.ready(frame, sample.itemId, sample.otherVariantId);
  await recipeIngredient(frame, sample.recipeId, sample.ingredientIndex);
  await Item.close(frame);
  row = frame.locator(
    "#cooking-catalogue-table tr[data-item-id=" +
      JSON.stringify(sample.itemId) +
      "][data-variant-id=" +
      JSON.stringify(sample.variantId) +
      "]",
  );
  await pageToRow(frame, "catalogue", row);
  await row.locator(".cooking-item-button").click();
  await Item.ready(frame, sample.itemId, sample.variantId);
  const source = await ingredientLink(
    frame,
    sample.recipeId,
    sample.ingredientId,
  );
  await source.scrollIntoViewIfNeeded();
  const before = await state(frame);
  const disk = await frame.evaluate(() =>
    localStorage.getItem(window.GuidePage.storageKey),
  );
  const hash = await page.evaluate(() => location.hash);
  const snapshot = await modal.evaluate((node) => ({
    scrollTop: GuideDialogChrome.scroller(node).scrollTop,
  }));
  await source.click();
  await assertIngredientSources(frame, sample.ingredientId);
  const prior = await frame.evaluate(() => ({
    revision: window.GuidePage.current().conditions.revision,
    value: window.GuidePage.current().conditions.assumptions.dailyLuck,
  }));
  // A real current global-control event represents an external condition update
  // while the single top-level item modal owns pointer interaction.
  await page.evaluate(
    (value) => {
      const input = document.querySelector("[data-guide-assumption=dailyLuck]");
      input.value = String(value);
      input.dispatchEvent(
        new Event("input", {
          bubbles: true,
        }),
      );
    },
    prior.value === 0.01 ? 0 : 0.01,
  );
  await frame.waitForFunction(
    (revision) => window.GuidePage.current().conditions.revision > revision,
    prior.revision,
  );
  await assertIngredientSources(frame, sample.ingredientId);
  await page.evaluate((value) => {
    const input = document.querySelector("[data-guide-assumption=dailyLuck]");
    input.value = String(value);
    input.dispatchEvent(
      new Event("input", {
        bubbles: true,
      }),
    );
  }, prior.value);
  await frame.waitForFunction(
    (value) =>
      window.GuidePage.current().conditions.assumptions.dailyLuck === value,
    prior.value,
  );
  await assertIngredientSources(frame, sample.ingredientId);
  await Item.back(frame, sample.itemId);
  assert.deepEqual(
    await modal.evaluate((node) => ({
      scrollTop: GuideDialogChrome.scroller(node).scrollTop,
    })),
    snapshot,
  );
  await recipeIngredient(frame, sample.recipeId, sample.ingredientIndex);
  assert.deepEqual(await state(frame), before);
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    disk,
  );
  assert.equal(await page.evaluate(() => location.hash), hash);
  const retained = await (
    await ingredientLink(frame, sample.recipeId, sample.ingredientId)
  ).elementHandle();
  await retained.click();
  await assertIngredientSources(frame, sample.ingredientId);
  await route(page, "#/fish/prices");
  assert.equal(await modal.evaluate((node) => node.open), false);
  const inactiveHash = await page.evaluate(() => location.hash);
  await retained.evaluate((node) => node.click());
  assert.equal(await page.evaluate(() => location.hash), inactiveHash);
  assert.equal(await modal.evaluate((node) => node.open), false);
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    disk,
  );
  frame = await route(page, "catalogue");
  row = await catalogueRow(frame, sample.itemId);
  await row.locator(".cooking-item-button").click();
  await Item.ready(frame, sample.itemId);
  assert(await modal.locator("[data-item-detail-back]").isHidden());
  await retained.evaluate((node) => node.click());
  assert.equal(
    await modal.getAttribute("data-item-id"),
    sample.itemId,
    "A detached link cannot replace the current item",
  );
  assert(await modal.locator("[data-item-detail-back]").isHidden());
  await retained.dispose();
  const closedLink = await (
    await ingredientLink(frame, sample.recipeId, sample.ingredientId)
  ).elementHandle();
  await Item.close(frame);
  await closedLink.evaluate((node) => node.click());
  assert.equal(
    await modal.evaluate((node) => node.open),
    false,
    "A retained link cannot reopen a closed item dialog",
  );
  await closedLink.dispose();
  await frame.locator("#cooking-search").fill("");
  const empty = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    const view = window.GuidePage.application().project(
      c.preferences,
      c.conditions,
    );
    for (const recipe of view.data.recipes.filter((recipe) => recipe.isValid)) {
      for (const [index, ingredient] of recipe.ingredients.entries()) {
        const id = ingredient.requiredItemId;
        if (id === null || !ingredient.candidateItemIds.includes(id)) {
          continue;
        }
        if (
          Object.hasOwn(view.data.ingredientSources, id) &&
          view.data.ingredientSources[id].length === 0 &&
          view.rows.some(
            (row) =>
              row.item.id === recipe.outputItemId &&
              row.variant.qualityId === "0",
          )
        ) {
          return {
            itemId: recipe.outputItemId,
            recipeId: recipe.id,
            ingredientIndex: index,
            ingredientId: id,
          };
        }
      }
    }
    return null;
  });
  let emptyEvidence = {
    applicable: false,
  };
  if (empty) {
    row = await catalogueRow(frame, empty.itemId);
    await row.locator(".cooking-item-button").click();
    await Item.ready(frame, empty.itemId);
    await (
      await ingredientLink(frame, empty.recipeId, empty.ingredientId)
    ).click();
    emptyEvidence = {
      applicable: true,
      ...(await assertIngredientSources(frame, empty.ingredientId)),
    };
    assert(emptyEvidence.empty);
    await Item.close(frame);
  }
  return {
    sourceLifecycle: true,
    directIngredients: true,
    variantRefreshDirect: true,
    historyScroll: true,
    globalSnapshotReceived: true,
    sourceFactsPreserved: true,
    sourcePreferencesAndStoragePreserved: true,
    leaveClosesAndResetsHistory: true,
    inactiveOldButtonNoWriteOrNavigation: true,
    emptySource: emptyEvidence,
  };
}
async function partialFishEntity(page) {
  let frame = await route(page, "catalogue");
  const candidates = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const items = new Map(data.items.map((item) => [item.id, item]));
    const ingredients = new Map(
      data.ingredientItems.map((item) => [item.id, item]),
    );
    const allowed = new Set(["V", "SVE"]);
    const result = [];
    for (const recipe of data.recipes.filter(
      (recipe) =>
        recipe.isValid &&
        allowed.has(items.get(recipe.outputItemId).contentPack),
    )) {
      for (const [
        ingredientIndex,
        ingredient,
      ] of recipe.ingredients.entries()) {
        const id = ingredient.requiredItemId;
        if (id === null || !ingredient.candidateItemIds.includes(id)) {
          continue;
        }
        const item = ingredients.get(id);
        if (!item || !allowed.has(item.contentPack)) {
          continue;
        }
        const source = data.ingredientSources[id]?.find(
          (source) => source.kind === "fish",
        );
        if (source) {
          result.push({
            recipeId: recipe.id,
            outputItemId: recipe.outputItemId,
            ingredientIndex,
            ingredientId: id,
          });
        }
      }
    }
    return result;
  });
  const profile = await frame.evaluate(
    () =>
      JSON.parse(document.getElementById("cooking-data").textContent).profile,
  );
  if (profile === "vanilla") {
    return {
      partialFishApplicable: false,
    };
  }
  frame = await route(page, "#/fish/prices");
  const chosen = await frame.evaluate((candidates) => {
    const allowed = new Set(["V", "SVE"]);
    const rows = window.GuideFishContent.allFish;
    for (const candidate of candidates) {
      const fish = rows.find(
        (fish) =>
          (fish.id.startsWith("(O)") ? fish.id : "(O)" + fish.id) ===
          candidate.ingredientId,
      );
      if (
        fish &&
        allowed.has(fish.contentPack) &&
        fish.habitats.some((habitat) => !allowed.has(habitat.contentPack))
      ) {
        return {
          ...candidate,
          nativeFishId: fish.id,
          rawHabitats: fish.habitats,
        };
      }
    }
    throw Error(
      "No native cooking ingredient fish with excluded habitat owners for the partial-content regression",
    );
  }, candidates);
  const content = async (selected) => {
    const picker = page.locator("#app-mod-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker.locator("#app-mod-none").click();
    for (const id of selected) {
      await picker
        .locator("[data-content-pack=" + JSON.stringify(id) + "]")
        .check();
    }
    await picker.locator("#app-mod-apply").click();
    return settled(page);
  };
  await content(["SVE", "CR"]);
  frame = await route(page, "catalogue");
  const source = await catalogueRow(frame, chosen.outputItemId);
  const saved = await state(frame);
  const hash = await page.evaluate(() => location.hash);
  await source.locator(".cooking-item-button").click();
  await Item.ready(frame, chosen.outputItemId);
  await recipeIngredient(frame, chosen.recipeId, chosen.ingredientIndex);
  await (
    await ingredientLink(frame, chosen.recipeId, chosen.ingredientId)
  ).click();
  const actual = await assertIngredientSources(frame, chosen.ingredientId);
  assert.equal(await page.evaluate(() => location.hash), hash);
  assert.deepEqual(
    (await frame.evaluate(() => window.GUIDE_CONTENT_PACKS)).sort(),
    ["CR", "SVE"],
  );
  const facts = await frame.evaluate((id) => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const current = window.GuidePage.current();
    return {
      raw: data.ingredientSources[id],
      projected: window.GuidePage.application().ingredientSources(
        id,
        current.preferences,
        current.conditions,
      ).sources,
    };
  }, chosen.ingredientId);
  const expected = facts.raw.filter((source) =>
    source.contentPacks.every((pack) => ["V", "SVE", "CR"].includes(pack)),
  );
  assert.deepEqual(
    facts.projected,
    expected,
    "The current ingredient popup contains exactly the original sources allowed by all content dependencies",
  );
  assert(
    facts.raw.length > facts.projected.length,
    "At least one source from another content pack is actually excluded",
  );
  await Item.back(frame, chosen.outputItemId);
  await Item.close(frame);
  assert.deepEqual(await state(frame), saved);
  frame = await route(page, "#/animals/products");
  assert(await frame.evaluate(() => window.GuidePage.isActive()));
  assert.deepEqual(
    (await frame.evaluate(() => window.GUIDE_CONTENT_PACKS)).sort(),
    ["CR", "SVE"],
  );
  frame = await route(page, "catalogue");
  assert.deepEqual(await state(frame), saved);
  await content(packs);
  frame = await route(page, "catalogue");
  assert.deepEqual(await state(frame), saved);
  return {
    partialFishApplicable: true,
    selectedPacks: ["SVE", "CR"],
    allowedOwners: ["V", "SVE", "CR"],
    nativeFishId: chosen.nativeFishId,
    excludedSources: facts.raw.length - facts.projected.length,
    publicSourceProjectionExact: true,
    dialogFactsExact: true,
    samePage: true,
    animalsAcceptsCR: true,
    preferencesPreserved: true,
    ...actual,
  };
}
async function partialContent(page, identity) {
  if (identity.profile !== "modded") {
    return {
      applicable: false,
    };
  }
  let frame = await reset(page);
  assert(packs.includes("CR"));
  const picker = frame.locator("#cooking-source-picker details");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  await picker.locator('[data-device-picker-action="none"]').click();
  await picker.locator('[data-device-picker-option][value="CR"]').check();
  assert.deepEqual((await state(frame)).filters.sources, ["CR"]);
  const chosen = await frame.evaluate(
    () =>
      JSON.parse(
        document.getElementById("cooking-data").textContent,
      ).items.find((item) => item.contentPack === "CR").id,
  );
  await frame.locator("#cooking-search").fill("");
  const changePacks = async (selected) => {
    const outer = page.locator("#app-mod-picker");
    if (!(await outer.evaluate((node) => node.open))) {
      await outer.locator("summary").click();
    }
    await outer.locator("#app-mod-none").click();
    for (const id of selected) {
      await outer
        .locator("[data-content-pack=" + JSON.stringify(id) + "]")
        .check();
    }
    await outer.locator("#app-mod-apply").click();
    return settled(page);
  };
  frame = await changePacks(["SVE"]);
  assert.equal(
    await frame
      .locator('#cooking-source-picker [data-device-picker-option][value="CR"]')
      .count(),
    0,
  );
  assert.deepEqual((await state(frame)).filters.sources, ["CR"]);
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr").count(),
    0,
  );
  await frame.locator("#cooking-buff-mode").selectOption("any");
  assert.deepEqual((await state(frame)).filters.sources, ["CR"]);
  frame = await changePacks(packs);
  assert.deepEqual((await state(frame)).filters.sources, ["CR"]);
  assert(
    await frame
      .locator('#cooking-source-picker [data-device-picker-option][value="CR"]')
      .isChecked(),
  );
  return {
    applicable: true,
    newCRPack: true,
    hiddenLegalSourceKept: true,
    restored: true,
    example: chosen,
  };
}
async function storageRecovery(page, identity) {
  let frame = await reset(page);
  await frame.locator("#cooking-search").fill("配置外部测试");
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  assert.equal(
    key,
    "stardew-guide-cooking-v8:" +
      (identity.profile === "vanilla" ? "vanilla" : "modded"),
  );
  await frame.evaluate(() => {
    const key = window.GuidePage.storageKey;
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.__cookingIO = {
      key,
      get,
      set,
      denyRead: false,
      denyWrite: false,
    };
    Storage.prototype.getItem = function (name) {
      if (name === key && window.__cookingIO.denyRead) {
        throw Error("Expected cooking read rejection");
      }
      return get.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key && window.__cookingIO.denyWrite) {
        throw Error("Expected cooking write rejection");
      }
      return set.call(this, name, value);
    };
  });
  await frame.evaluate(() => (window.__cookingIO.denyRead = true));
  await route(page, "#/fish/prices");
  frame = await route(page, "catalogue");
  assert.equal(
    await frame.locator("#cooking-search").inputValue(),
    "配置外部测试",
  );
  assert(await frame.locator("#cooking-read-status").isVisible());
  await frame.locator("#cooking-buff-mode").selectOption("none");
  assert.equal(
    (
      await frame.evaluate(() =>
        JSON.parse(
          window.__cookingIO.get.call(localStorage, window.__cookingIO.key),
        ),
      )
    ).filters.search,
    "配置外部测试",
  );
  await frame.evaluate(() => (window.__cookingIO.denyWrite = true));
  await frame.locator("#cooking-search").fill("当前未保存条件");
  assert(await frame.locator("#cooking-save-status").isVisible());
  await route(page, "#/fish/prices");
  frame = await route(page, "catalogue");
  assert.equal(
    await frame.locator("#cooking-search").inputValue(),
    "当前未保存条件",
  );
  await frame.evaluate(() => {
    window.__cookingIO.denyRead = false;
    window.__cookingIO.denyWrite = false;
  });
  await frame.locator("#cooking-search").fill("");
  assert(await frame.locator("#cooking-save-status").isHidden());
  await frame.evaluate(() => {
    window.GuidePage.deactivate();
    window.GuidePage.activate();
  });
  assert(await frame.locator("#cooking-read-status").isHidden());
  for (const raw of [
    null,
    "{invalid",
    JSON.stringify({
      schemaVersion: 999,
      filters: {
        search: "discarded",
      },
    }),
  ]) {
    await frame.evaluate((raw) => {
      const io = window.__cookingIO;
      if (raw === null) {
        localStorage.removeItem(io.key);
      } else {
        io.set.call(localStorage, io.key, raw);
      }
      window.GuidePage.deactivate();
      window.GuidePage.activate();
    }, raw);
    assert.equal(await frame.locator("#cooking-search").inputValue(), "");
    assert.equal((await state(frame)).filters.buffMode, "all");
  }
  return {
    key,
    currentOnly: true,
    readMemory: true,
    writeMemory: true,
    cacheRestore: true,
    recovered: true,
    invalidAndMissingDefaults: true,
  };
}
async function lifecycle(page) {
  let frame = await reset(page);
  const before = await frame.evaluate(() => {
    window.__cookingLife = {
      row: document.querySelector("#cooking-catalogue-table tbody tr"),
      key: window.GuidePage.storageKey,
      saved: localStorage.getItem(window.GuidePage.storageKey),
    };
    window.GuidePage.deactivate();
    return window.__cookingLife.saved;
  });
  await frame.locator("#cooking-search").evaluate((input) => {
    input.value = "inactive-write";
    input.dispatchEvent(
      new Event("input", {
        bubbles: true,
      }),
    );
  });
  assert.equal(
    await frame.evaluate(() => localStorage.getItem(window.__cookingLife.key)),
    before,
  );
  const inactive = await frame.evaluate(() => {
    const api = window.GuidePage;
    const c = api.current().conditions;
    api.updateConditions({
      ...c,
      revision: c.revision + 1,
    });
    return {
      active: api.isActive(),
      sameRow:
        document.querySelector("#cooking-catalogue-table tbody tr") ===
        window.__cookingLife.row,
    };
  });
  assert(!inactive.active && inactive.sameRow);
  await frame.evaluate(() =>
    window.GuidePage.activate({
      view: "catalogue",
    }),
  );
  assert.equal(await frame.locator("#cooking-search").inputValue(), "");
  await frame.evaluate(() => {
    window.GuidePage.dispose();
    window.GuidePage.dispose();
  });
  assert(await frame.evaluate(() => window.GuidePage.isDisposed()));
  await frame.locator("#cooking-search").evaluate((input) => {
    input.value = "disposed-write";
    input.dispatchEvent(
      new Event("input", {
        bubbles: true,
      }),
    );
  });
  assert.equal(
    await frame.evaluate(() => localStorage.getItem(window.__cookingLife.key)),
    before,
  );
  assert.equal(
    await frame.evaluate(() =>
      window.GuidePage.activate({
        view: "catalogue",
      }),
    ),
    false,
  );
  return {
    inactiveNoWrite: true,
    inactiveNoDraw: true,
    restoredControls: true,
    idempotentDispose: true,
    disposedNoWriteOrReactivate: true,
  };
}
async function eventHelp(page) {
  let frame = await reset(page);
  const saved = await state(frame);
  const picker = page.locator("#app-event-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  await picker.locator("[data-event-help]").click();
  frame = await settled(page);
  await page.waitForFunction(
    () => location.hash === "#/cooking/info/spring/events",
  );
  assert(await frame.locator("#guide-data-info").isVisible());
  const topic = frame.locator('#guide-topic-events[data-help-topic="events"]');
  assert.equal(await topic.count(), 1);
  assert(await topic.evaluate((node) => node.open));
  assert(await topic.isVisible());
  assert.deepEqual(await state(frame), saved);
  frame = await route(page, "catalogue");
  assert.deepEqual(await state(frame), saved);
  return {
    publicHash: "#/cooking/info/spring/events",
    eventsTopicOpen: true,
    currentPreferencesPreserved: true,
    cacheReturn: true,
  };
}
async function learning(page, identity) {
  const frame = await route(page, "catalogue");
  const extended =
    "需开启料理配方的「环球美食家」，启用更多作物的扩展作物包、扩展树包和草药包，并安装更多花卉、工匠设备。";
  const forbidden =
    /Recipe Book Accessibility|WorldTraveler_Extended|HasMod\||\{\{|\b(?:True|False)\b/;
  const evidence = [];
  const samples = [
    {
      recipeId: "Cornucopia_NigiriSushi",
      preservedItemId: "(O)FlashShifter.StardewValleyExpandedCP_Turretfish",
      bookItemId: "(O)Cornucopia_RecipeBook_Mountain",
      expectedBook: "使用「食谱书：山峦秘语」学习",
    },
    {
      recipeId: "Cornucopia_GarlicBread",
      extended: true,
    },
    {
      recipeId: "Cornucopia_RoyalHoneyToast",
      sveAlternative: true,
    },
  ];
  for (const sample of samples) {
    const native = await frame.evaluate((sample) => {
      const data = JSON.parse(
        document.getElementById("cooking-data").textContent,
      );
      const recipe = data.recipes.find(
        (recipe) => recipe.id === sample.recipeId,
      );
      if (!recipe) {
        throw Error("Missing native recipe " + sample.recipeId);
      }
      const item = data.items.find((item) => item.id === recipe.outputItemId);
      const variant = item.variants.find(
        (variant) =>
          variant.qualityId === "0" &&
          (!sample.preservedItemId ||
            variant.preservedItemId === sample.preservedItemId),
      );
      if (!variant) {
        throw Error("Missing exact native flavor " + sample.recipeId);
      }
      const unlocks = recipe.unlockIds.map((id) =>
        data.unlocks.find((unlock) => unlock.id === id),
      );
      return {
        recipeId: recipe.id,
        itemId: item.id,
        variantId: variant.id,
        displayName: variant.name || item.name,
        preservedItemId: variant.preservedItemId || null,
        unlocks: unlocks.map(
          ({ recipeId, condition, label, conditionLabel }) => ({
            recipeId,
            condition,
            label,
            conditionLabel,
          }),
        ),
      };
    }, sample);
    await frame.locator("#cooking-search").fill(native.displayName);
    const row = frame.locator(
      "#cooking-catalogue-table tr[data-item-id=" +
        JSON.stringify(native.itemId) +
        "][data-variant-id=" +
        JSON.stringify(native.variantId) +
        "]",
    );
    await pageToRow(frame, "catalogue", row);
    const before = await state(frame);
    await press(row.locator(".cooking-item-button").first());
    const modal = await Item.ready(frame, native.itemId, native.variantId);
    assert.equal(await modal.getAttribute("data-variant-id"), native.variantId);
    assert.equal(await modal.locator("[data-item-variant]").count(), 0);
    const block = recipeSection(frame, sample.recipeId);
    assert.equal(await block.count(), 1);
    const labels = await block.locator(":scope > p").allTextContents();
    assert(labels.length);
    assert(
      labels.every((label) => !forbidden.test(label)),
      "Actual learning paragraphs contain no raw configuration, boolean or CP tokens",
    );
    for (const unlock of native.unlocks) {
      assert(
        labels.some((label) => label.includes(unlock.label)),
        "The actual native learning source is displayed",
      );
      if (unlock.conditionLabel) {
        assert(labels.some((label) => label.includes(unlock.conditionLabel)));
      }
    }
    if (sample.bookItemId) {
      assert.equal(native.preservedItemId, sample.preservedItemId);
      assert(labels.includes(sample.expectedBook));
      const book = native.unlocks.find((unlock) =>
        String(unlock.condition.query).includes(
          "ITEM_ID Input Cornucopia_RecipeBook_Mountain",
        ),
      );
      assert(book);
      assert.equal(book.label, sample.expectedBook);
      assert.equal(book.conditionLabel, "");
      assert(
        !labels.some(
          (label) => label.includes("投入物为") || label.includes("无障碍"),
        ),
      );
    }
    if (sample.extended) {
      assert(
        labels.some((label) => label.includes(extended)),
        "The real expanded-content prerequisite remains visible",
      );
    }
    if (sample.sveAlternative) {
      assert(
        !labels.some((label) =>
          /必须.*SVE|需.*SVE|安装.*星露谷扩展/.test(label),
        ),
        "The portrait alternative does not become a learning prerequisite",
      );
    }
    assert.deepEqual(
      await state(frame),
      before,
      "Opening recipe learning does not change applied conditions",
    );
    await Item.close(frame);
    evidence.push({
      recipeId: native.recipeId,
      itemId: native.itemId,
      variantId: native.variantId,
      preservedItemId: native.preservedItemId,
      bookItemId: sample.bookItemId || null,
      learningParagraphs: labels,
    });
  }
  return {
    samples: evidence,
    onlyLearningDetailScope: true,
    sourceIdentity:
      "Native recipe/output/variant/preserved ingredient IDs; display name is used only for the public text search.",
    noColumnOrPairingCases: true,
  };
}
async function pairingPresentation(page, identity) {
  let frame = await route(page, "pairing");
  const target = await targetDraft(frame, ["Speed"]);
  await require("../helpers/cooking-target-picker.cjs").applyTarget(
    frame,
    target,
  );
  await queryResult(frame);
  const table = frame.locator("#cooking-pairingCandidates-table");
  assert.equal(
    await table.locator('th[data-column-id="name"] .sort-button').textContent(),
    "名称（食物+饮品） ↕",
  );
  const expected = await frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("cooking-data").textContent,
    );
    const current = window.GuidePage.current();
    const rows = window.GuidePage.application().combinations(
      current.preferences,
      current.conditions,
    ).rows;
    const shown = [
      ...document.querySelectorAll("#cooking-pairingCandidates-table tbody tr"),
    ].map((node) => node.dataset.recordId);
    const items = new Map(data.items.map((item) => [item.id, item]));
    const member = (step) => {
      const item = items.get(step.itemId);
      const variant = item.variants.find(
        (variant) => variant.id === step.variantId,
      );
      const active = new Map();
      for (const buff of variant.buffs) {
        if (buff.duration.kind !== "none") {
          active.set(buff.id, buff);
        }
      }
      const attributes = Object.fromEntries(
        data.attributes.map((a) => [a.id, 0]),
      );
      const regen = {
        healthPerSecond: 0,
        energyPerSecond: 0,
      };
      for (const buff of active.values()) {
        for (const [id, value] of Object.entries(buff.attributes)) {
          attributes[id] += value;
        }
        regen.healthPerSecond += buff.regen.healthPerSecond;
        regen.energyPerSecond += buff.regen.energyPerSecond;
      }
      return {
        itemId: item.id,
        variantId: variant.id,
        name:
          (variant.name || item.name) +
          (variant.qualityId === "0"
            ? ""
            : "（" + data.labels.qualities[variant.qualityId] + "）"),
        attributes: Object.fromEntries(
          Object.entries(attributes).filter(([, value]) => value !== 0),
        ),
        regen,
        effectSummary:
          [...active.values()]
            .map((buff) =>
              buff.id === "food"
                ? "食物增益"
                : buff.id === "drink"
                  ? "饮品增益"
                  : buff.label.trim() || "未命名效果（ID：" + buff.id + "）",
            )
            .join("；") || "无持续效果",
        buffs: [...active.keys()],
      };
    };
    return shown.map((id) => {
      const row = rows.find((row) => row.id === id);
      const active = new Map();
      for (const step of row.sourceSteps) {
        const variant = items
          .get(step.itemId)
          .variants.find((v) => v.id === step.variantId);
        for (const action of variant.actions) {
          if (action.kind === "remove-buff") {
            active.delete(action.buffId);
          }
        }
        for (const buff of variant.buffs) {
          if (buff.duration.kind !== "none") {
            active.set(buff.id, step.variantId);
          }
        }
      }
      const members = row.sourceSteps.map(member);
      const rank = (m) =>
        active.get("food") === m.variantId
          ? 0
          : active.get("drink") === m.variantId
            ? 1
            : 2;
      return {
        id: row.id,
        sourceSteps: row.sourceSteps,
        members,
        expectedName: [...members]
          .sort((a, b) => rank(a) - rank(b))
          .map((m) => m.name)
          .join(" ＋ "),
        hasFoodAndDrink:
          active.has("food") &&
          active.has("drink") &&
          active.get("food") !== active.get("drink"),
      };
    });
  });
  assert(expected.length);
  for (const row of expected) {
    assert.equal(
      await table
        .locator(
          "tbody tr[data-record-id=" +
            JSON.stringify(row.id) +
            '] [data-column-id="name"]',
        )
        .textContent(),
      row.expectedName,
    );
  }
  const chosen = expected.find((row) => row.hasFoodAndDrink);
  assert(
    chosen,
    "The actual first result page includes a food/drink pair for the chosen real goal",
  );
  await press(
    table.locator(
      "tr[data-record-id=" +
        JSON.stringify(chosen.id) +
        "] .cooking-item-button",
    ),
  );
  const modal = frame.locator("#cooking-detail-dialog");
  await modal.waitFor({
    state: "visible",
  });
  assert.deepEqual(
    await modal.locator("[data-combination-variant-id]").evaluateAll((nodes) =>
      nodes.map((node) => ({
        itemId: node.dataset.combinationItemId,
        variantId: node.dataset.combinationVariantId,
      })),
    ),
    chosen.sourceSteps,
    "Detail retains actual consumption order",
  );
  const samples = [];
  for (const member of chosen.members) {
    const block = modal.locator(
      "[data-combination-item-id=" +
        JSON.stringify(member.itemId) +
        "][data-combination-variant-id=" +
        JSON.stringify(member.variantId) +
        "]",
    );
    assert.equal(
      await block.locator("[data-combination-effects]").textContent(),
      "效果：" + member.effectSummary,
    );
    assert.deepEqual(
      await block
        .locator("[data-cooking-attribute]")
        .evaluateAll((nodes) =>
          Object.fromEntries(
            nodes.map((node) => [
              node.dataset.cookingAttribute,
              Number(node.dataset.sortValue),
            ]),
          ),
        ),
      member.attributes,
    );
    assert.equal(await block.locator("[data-exclude-variant-id]").count(), 1);
    assert.equal(await block.locator("[data-cooking-open-item-id]").count(), 1);
    samples.push(member);
  }
  const screenshots = [];
  if (identity.protocol === "http" && identity.profile === "modded") {
    const imagePath = path.join(
      temp,
      "pairing-detail-" + identity.device + ".png",
    );
    await page.screenshot({
      path: imagePath,
      fullPage: false,
    });
    screenshots.push({
      view: "pairing-detail",
      device: identity.device,
      path: imagePath,
      inspection: "pending",
    });
  }
  const first = chosen.members[0];
  await press(
    modal.locator(
      "[data-combination-variant-id=" +
        JSON.stringify(first.variantId) +
        "] [data-cooking-open-item-id]",
    ),
  );
  await Item.ready(frame, first.itemId, first.variantId);
  assert.equal(await modal.evaluate((node) => node.open), false);
  await Item.close(frame);
  await modal.waitFor({
    state: "visible",
  });
  assert.equal(
    await modal.locator("[data-combination-variant-id]").count(),
    chosen.members.length,
  );
  await press(modal.locator("#cooking-detail-close"));
  await modal.waitFor({
    state: "hidden",
  });
  const exclusion = await assertIndependentQualityExclusion(frame, {
    waitQuery: queryResult,
  });
  return {
    displayedNamesChecked: expected.length,
    header: "名称（食物+饮品）",
    memberSamples: samples,
    sourceStepsUnchanged: true,
    nestedDetailAndReturn: true,
    exclusion,
    screenshots,
  };
}
async function effects(page, identity) {
  let frame = await route(page, "catalogue");
  const table = () => frame.locator("#cooking-catalogue-table");
  const header = () => table().locator('thead th[data-column-id="effects"]');
  const initial = await state(frame);
  const nativeColumns = await table()
    .locator("thead th")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
  assert.equal(initial.schemaVersion, 8);
  assert.equal(nativeColumns[nativeColumns.indexOf("kind") + 1], "effects");
  assert(initial.visibleColumns.catalogue.includes("effects"));
  assert.equal(await header().evaluate((node) => node.hidden), false);
  assert.equal(await header().locator(".sort-button").textContent(), "效果 ↕");
  const samples = [
    {
      id: "(O)395",
      groups: ["drink"],
      labels: ["饮品增益"],
    },
    {
      id: "(O)279",
      groups: ["food"],
      labels: ["食物增益"],
    },
    {
      id: "(O)772",
      groups: ["23"],
      labels: ["蒜油"],
    },
    {
      id: "(O)773",
      groups: [],
      labels: [],
    },
    {
      id: "(O)921",
      groups: ["food", "28"],
      labels: ["食物增益", "墨汁意大利饺"],
    },
  ];
  const medicine = [];
  if (identity.profile !== "vanilla") {
    const actual = await frame.evaluate(() =>
      JSON.parse(document.getElementById("cooking-data").textContent)
        .items.filter((item) => item.kindId === "medicine")
        .map((item) => item.id)
        .sort(),
    );
    assert.deepEqual(actual, [...Medication.all].sort());
    medicine.push(...actual);
    samples.push(
      {
        id: Medication.drink[0],
        groups: ["drink"],
        labels: ["饮品增益"],
      },
      {
        id: Medication.food[0],
        groups: ["food"],
        labels: ["食物增益"],
      },
    );
  }
  const checked = [];
  for (const sample of samples) {
    const native = await frame.evaluate((id) => {
      const data = JSON.parse(
        document.getElementById("cooking-data").textContent,
      );
      const item = data.items.find((item) => item.id === id);
      const variant = item?.variants.find(
        (variant) => variant.qualityId === "0",
      );
      if (!variant) {
        throw Error("Missing independent native effect sample " + id);
      }
      return {
        itemId: id,
        variantId: variant.id,
        name: variant.name || item.name,
        kindId: item.kindId,
      };
    }, sample.id);
    await frame.locator("#cooking-search").fill(native.name);
    const row = table().locator(
      "tbody tr[data-item-id=" +
        JSON.stringify(native.itemId) +
        "][data-variant-id=" +
        JSON.stringify(native.variantId) +
        "]",
    );
    await pageToRow(frame, "catalogue", row);
    const cell = row.locator('[data-column-id="effects"]');
    const groups = await cell
      .locator("[data-cooking-effect-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          id: node.dataset.cookingEffectId,
          label: node.textContent,
        })),
      );
    assert.deepEqual(
      groups.map((group) => group.id),
      sample.groups,
    );
    assert.deepEqual(
      groups.map((group) => group.label),
      sample.labels,
    );
    assert.equal(
      await cell.textContent(),
      sample.labels.length ? sample.labels.join("；") : "无持续效果",
    );
    assert.equal(
      await cell.getAttribute("data-sort-value"),
      sample.labels.length ? sample.labels.join("；") : "无持续效果",
    );
    checked.push({
      ...native,
      groups,
    });
  }
  const searches = [];
  for (const text of ["食物增益", "饮品增益", "无持续效果"]) {
    await frame.locator("#cooking-search").fill(text);
    const cells = await table()
      .locator('tbody tr [data-column-id="effects"]')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent));
    assert(cells.length && cells.every((value) => value.includes(text)));
    searches.push({
      text,
      displayedRows: cells.length,
    });
  }
  await frame.locator("#cooking-search").fill("");
  const sorts = [];
  for (const direction of [1, -1]) {
    await header().locator(".sort-button").click();
    assert.deepEqual((await state(frame)).sorts.catalogue, [
      "effects",
      direction,
    ]);
    const values = await table()
      .locator('tbody tr [data-column-id="effects"]')
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.sortValue));
    assert(values.length);
    for (let index = 1; index < values.length; index++) {
      assert(
        values[index - 1].localeCompare(values[index], "zh-CN") * direction <=
          0,
      );
    }
    sorts.push({
      direction,
      displayedRows: values.length,
    });
  }
  let settings = await openSettings(frame, table());
  const visible = settings.panel.locator(
    '[data-guide-column-visible="effects"]',
  );
  assert(await visible.isChecked());
  await press(visible);
  await closeSettings(settings);
  assert.equal(await header().evaluate((node) => node.hidden), true);
  const saved = await state(frame);
  const stored = await frame.evaluate(() => ({
    key: window.GuidePage.storageKey,
    value: JSON.parse(localStorage.getItem(window.GuidePage.storageKey)),
  }));
  assert.equal(
    stored.key,
    "stardew-guide-cooking-v8:" +
      (identity.profile === "vanilla" ? "vanilla" : "modded"),
  );
  assert.deepEqual(stored.value, saved);
  assert.equal(saved.visibleColumns.catalogue.includes("effects"), false);
  await page.reload({
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  frame = await settled(page);
  assert.deepEqual(await state(frame), saved);
  assert.equal(await header().evaluate((node) => node.hidden), true);
  settings = await openSettings(frame, table());
  const restored = settings.panel.locator(
    '[data-guide-column-visible="effects"]',
  );
  assert.equal(await restored.isChecked(), false);
  await press(restored);
  await closeSettings(settings);
  assert.equal(await header().evaluate((node) => node.hidden), false);
  assert((await state(frame)).visibleColumns.catalogue.includes("effects"));
  assert.deepEqual((await state(frame)).sorts.catalogue, ["effects", -1]);
  return {
    defaultAfterKind: true,
    defaultVisible: true,
    nativeSamples: checked,
    medicineOracleIds: medicine,
    medicineTypes:
      identity.profile === "vanilla"
        ? ["none", "special"]
        : ["food", "drink", "none", "special"],
    searches,
    sorts,
    settingsVisibility: true,
    currentV8ReloadRestoration: true,
    sourceIdentity:
      "Native item and variant IDs locate records; their names are only supplied to the public search.",
  };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.learningViewports[identity.device],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: profile === "vanilla" ? [] : packs,
        }),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions: {},
          events: {
            susan: profile === "modded_susan",
          },
          assumptions: {
            coalPrice: 250,
            hayPrice: 50,
            dailyLuck: 0,
          },
        }),
      );
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url + "#/cooking/catalogue", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const initialFrame = await settled(page);
    assert.equal(
      await initialFrame.evaluate(() => window.frameElement.id),
      "frame-" +
        (identity.profile === "vanilla" ? "vanilla" : "modded") +
        "-cooking",
    );
    for (const [id, run] of [
      ...(focus === "learning" ? [["learning", learning]] : []),
      ["control-groups", controlGroups],
      ["effects", effects],
      ["pairing-presentation", pairingPresentation],
      ["catalogue", catalogue],
      ["global-prices", globalPrices],
      ["columns-cache-history", columnsAndCache],
      ["search-choices", searchChoices],
      ["ingredients-acquisition", ingredientsAndAcquisition],
      ["entity-links", entityLinks],
      ["pairing", pairing],
      ["targets", targets],
      ["query-lifecycle", queryLifecycle],
      ["partial-content", partialContent],
      ["storage", storageRecovery],
      ["event-help", eventHelp],
      ["lifecycle", lifecycle],
    ]) {
      await check(identity, id, () => run(page, identity));
    }
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((req, res) => {
    const pathname = req.url?.split("?")[0];
    if (pathname === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (pathname === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temp,
        TMP: temp,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of selectedProtocols) {
      for (const profile of selectedProfiles) {
        for (const device of selectedDevices) {
          await scenario(
            browser,
            protocol === "file"
              ? pathToFileURL(candidate).href
              : "http://127.0.0.1:" + server.address().port + "/index.html",
            {
              protocol,
              profile,
              device,
            },
          );
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) => key !== "passed" && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
