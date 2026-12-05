/* Actual handbook cooking presets: native attributes, draft ownership and ranking. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { readCookingData } = require("../helpers/read-cooking-data.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Groups = require("../helpers/cooking-control-groups.cjs");
const Targets = require("../helpers/cooking-target-picker.cjs");
const Search = require("../helpers/cooking-search-choice.cjs");
const expected = {
  fishing: {
    FishingLevel: 5,
  },
  combat: {
    Attack: 5,
    Speed: 2,
  },
  mining: {
    LuckLevel: 5,
    Speed: 3,
  },
  farming: {
    FarmingLevel: 5,
    Speed: 2,
  },
  foraging: {
    ForagingLevel: 2,
    Speed: 5,
  },
};
const facts = new Map();
const millisecondsPerGameHour = 42000;
const labels = {
  fishing: "钓鱼",
  combat: "战斗",
  mining: "采矿",
  farming: "耕种",
  foraging: "采集",
};
const args = {};
for (let n = 2; n < process.argv.length; n += 2) {
  assert(process.argv[n]?.startsWith("--") && process.argv[n + 1]);
  const key = process.argv[n].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[n + 1];
}
const required = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
];
const legal = [...required, "profiles", "protocols", "presentations", "cases"];
for (const name of required) {
  assert(args[name], "--" + name + " required");
}
for (const name of Object.keys(args)) {
  assert(legal.includes(name), "Unknown option " + name);
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const selection = {
  profiles: (args.profiles || "vanilla,modded").split(","),
  protocols: (args.protocols || "file,http").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases ? args.cases.split(",") : null,
};
for (const [name, known] of Object.entries({
  profiles: ["vanilla", "modded"],
  protocols: ["file", "http"],
  presentations: ["pc"],
})) {
  assert(
    selection[name].length &&
      new Set(selection[name]).size === selection[name].length &&
      selection[name].every((value) => known.includes(value)),
  );
}
const report = {
  schemaVersion: 1,
  batch: "cooking-duration-presets",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: build,
  selection,
  expected,
  checks: [],
  errors: [],
  visuals: [],
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewports: {
      pc: {
        width: 1366,
        height: 900,
      },
    },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodology:
    "Same-batch actual artifact only; Windows Chrome file/HTTP, " +
    "vanilla/Mod, desktop. " +
    "Fixed independent preset vectors, score arithmetic and final native " +
    "Buff duration oracle. No source overlays or performance measurements.",
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const options = (i) => ({});
const preset = (f, id) =>
  f.locator("[data-cooking-pair-preset=" + JSON.stringify(id) + "]");
const state = (f) => f.evaluate(() => GuidePage.current().preferences);

const query = (f) =>
  f.evaluate(() => GuidePage.queries.current("combinations"));
async function paint(f) {
  await f.page().bringToFront();
  await f.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () =>
            reject(
              Error("Visible cooking frame did not paint within five seconds"),
            ),
          5000,
        );
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(timer);
            resolve();
          }),
        );
      }),
  );
}
async function settled(page, view = "pairing") {
  await page.waitForFunction(
    (view) => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow?.GuideCookingPage;
      return (
        api?.isActive() &&
        api.current().context.view === view &&
        document.getElementById("app-loading").hidden
      );
    },
    view,
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await paint(frame);
  return frame;
}
async function route(page, view) {
  await page.evaluate((view) => (location.hash = "#/cooking/" + view), view);
  return settled(page, view);
}
async function ready(f, { allowCached = false } = {}) {
  await f.waitForFunction(
    (allowCached) =>
      ["complete", "empty"].includes(
        GuidePage.queries.current("combinations").status,
      ) ||
      (allowCached &&
        GuidePage.queries.current("combinations").status !== "running" &&
        document.querySelector("#cooking-pairingCandidates-table tbody tr")),
    allowCached,
    {
      timeout: 90000,
    },
  );
  await paint(f);
}
function goals(p, weights) {
  assert.deepEqual(p.pairing.attributeWeights, weights);
  assert.deepEqual(
    [...p.pairing.attributeIds].sort(),
    Object.keys(weights).sort(),
  );
  assert.deepEqual(p.sorts.pairingCandidates, ["weightedScore", -1]);
}
function scope(before, after) {
  assert.deepEqual(
    {
      ...after,
      pairing: before.pairing,
      sorts: {
        ...after.sorts,
        pairingCandidates: before.sorts.pairingCandidates,
      },
    },
    before,
    "Preset preserves filters, all other sorts, columns and other query preferences",
  );
  assert.equal(
    after.pairing.minimumDurationHours,
    before.pairing.minimumDurationHours,
  );
  assert.deepEqual(
    after.pairing.excludedItemIds,
    before.pairing.excludedItemIds,
  );
  assert.deepEqual(
    after.pairing.excludedVariantIds,
    before.pairing.excludedVariantIds,
  );
}
async function pressed(f, id) {
  const active = await f
    .locator("[data-cooking-pair-preset][aria-pressed=true]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.cookingPairPreset),
    );
  assert.deepEqual(active, id ? [id] : []);
}
async function choosePreset(f, i, id) {
  await Targets.press(preset(f, id));
  await ready(f);
  goals(await state(f), expected[id]);
  await pressed(f, id);
}
async function score(f, weights, { empty = false } = {}) {
  const result = await f.evaluate(() => {
    const c = GuidePage.current();
    const rows = GuidePage.application().combinations(
      c.preferences,
      c.conditions,
    ).rows;
    return {
      rows: rows.map((row) => ({
        id: row.id,
        attributes: row.attributes,
        score: row.weightedScore,
      })),
      dom: [
        ...document.querySelectorAll(
          "#cooking-pairingCandidates-table tbody tr",
        ),
      ].map((row) => ({
        id: row.dataset.recordId,
        score: Number(
          row.querySelector("[data-column-id=weightedScore]").dataset.sortValue,
        ),
      })),
    };
  });
  if (empty) {
    assert.equal(result.rows.length, 0);
    assert.equal(result.dom.length, 0);
    return {
      rows: 0,
    };
  }
  assert(
    result.rows.length > 0,
    "Every preset has actual matching combinations in both environments",
  );
  const byId = new Map();
  for (const row of result.rows) {
    for (const id of Object.keys(weights)) {
      assert(
        row.attributes[id] > 0,
        "All required native attributes are present",
      );
    }
    const calculated = Object.entries(weights).reduce(
      (sum, [id, weight]) => sum + row.attributes[id] * weight,
      0,
    );
    assert.equal(
      row.score,
      calculated,
      "Score independently follows the fixed preset vector",
    );
    byId.set(row.id, row);
  }
  assert.equal(byId.size, result.rows.length, "Combination IDs are unique");
  for (let n = 1; n < result.rows.length; n++) {
    assert(
      result.rows[n - 1].score >= result.rows[n].score,
      "All results use descending weighted ranking",
    );
  }
  assert(result.dom.length > 0 && result.dom.length <= 40);
  assert.deepEqual(
    result.dom.map((row) => row.id),
    result.rows.slice(0, 40).map((row) => row.id),
    "Displayed first page follows the current ranked result",
  );
  for (const row of result.dom) {
    assert.equal(row.score, byId.get(row.id).score);
  }
  return {
    rows: result.rows.length,
    rendered: result.dom.length,
    firstScore: result.rows[0].score,
    allScoresRecomputed: true,
  };
}
async function openTarget(f, i, weights) {
  await Targets.press(f.locator("#cooking-pair-configure"));
  const panel = f.locator("#cooking-pair-config-panel");
  await panel.waitFor({
    state: "visible",
  });
  const checked = await panel
    .locator("[data-cooking-target-id]:checked")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.cookingTargetId));
  assert.deepEqual(
    checked.sort(),
    Object.keys(weights).sort(),
    "Manual editor opens the current planning draft, including a just-chosen preset",
  );
  for (const [id, weight] of Object.entries(weights)) {
    assert.equal(await Targets.value(panel, id), weight);
  }
  return panel;
}
async function catalogue(f, i) {
  const directory = await f.evaluate(() => CookingState.pairingPresets);
  assert.equal(directory.length, 5);
  assert.deepEqual(
    Object.fromEntries(directory.map((row) => [row.id, row.attributeWeights])),
    expected,
  );
  assert.deepEqual(
    Object.fromEntries(directory.map((row) => [row.id, row.label])),
    labels,
  );
  assert.equal(await f.locator("[data-cooking-pair-preset]").count(), 5);
  assert.equal(
    await f
      .locator(
        '#cooking-pair-preset-help,[aria-describedby="cooking-pair-preset-help"]',
      )
      .count(),
    0,
    "Retired preset explanation and its reference are absent",
  );
  const geometry = await f
    .locator("[data-cooking-pair-preset]")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return {
          id: node.dataset.cookingPairPreset,
          width: r.width,
          height: r.height,
          left: r.left,
          right: r.right,
        };
      }),
    );
  const overflow = await f.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert(
    overflow.scroll <= overflow.width + 1 &&
      overflow.body <= overflow.width + 1,
    "Preset layout does not create page overflow",
  );
  for (const row of geometry) {
    assert(row.left >= 0 && row.right <= overflow.width + 1);
  }
  if (i.protocol === "file") {
    const filename = path.join(
      visual,
      [i.profile, i.presentation, "planning-presets"].join("-") + ".png",
    );
    await f.page().screenshot({
      path: filename,
    });
    report.visuals.push({
      ...i,
      path: filename,
      topic: "planning-presets",
    });
  }
  return {
    catalogue: directory,
    geometry,
    noPageOverflow: true,
  };
}
async function vectors(page, i) {
  const f = await route(page, "pairing");
  const directory = await catalogue(f, i);
  const observations = [];
  for (const id of Object.keys(expected)) {
    const before = await state(f);
    await choosePreset(f, i, id);
    scope(before, await state(f));
    observations.push({
      id,
      ...(await score(f, expected[id])),
    });
  }
  const beforeRepeat = await state(f);
  await choosePreset(f, i, "foraging");
  assert.deepEqual(
    await state(f),
    beforeRepeat,
    "Repeated preset does not accumulate or duplicate targets",
  );
  return {
    ...directory,
    observations,
    repeatedPreset: true,
  };
}
async function editing(page, i) {
  const f = await route(page, "pairing");
  await choosePreset(f, i, "fishing");
  {
    const panel = await openTarget(f, i, expected.fishing);
    await Targets.setWeight(panel, "FishingLevel", 6);
    await Targets.applyTarget(f, panel);
    await ready(f);
    goals(await state(f), {
      FishingLevel: 6,
    });
    await pressed(f, null);
    await score(f, {
      FishingLevel: 6,
    });
  }
  return {
    manualEditorUsesCurrentDraft: true,
    customWeightClearsPresetHighlight: true,
  };
}
async function preservation(page, i) {
  const f = await route(page, "pairing");
  await choosePreset(f, i, "fishing");
  await Search.choose(f, "exclusion", "(O)346", options(i));
  await ready(f);
  const row = f.locator("#cooking-pairingCandidates-table tbody tr").first();
  await Targets.press(row.locator(".cooking-item-button"));
  const excluded = await f
    .locator("#cooking-detail-body [data-exclude-variant-id]")
    .first()
    .getAttribute("data-exclude-variant-id");
  await Targets.press(
    f.locator("#cooking-detail-body [data-exclude-variant-id]").first(),
  );
  await ready(f);
  await Targets.press(
    f.locator(
      "#cooking-pairingCandidates-table th[data-column-id=name] .sort-button",
    ),
  );
  const before = await state(f);
  const conditions = await f.evaluate(() => GuidePage.current().conditions);
  assert(before.pairing.excludedItemIds.includes("(O)346"));
  assert(before.pairing.excludedVariantIds.includes(excluded));
  await choosePreset(f, i, "mining");
  const after = await state(f);
  scope(before, after);
  assert.deepEqual(
    await f.evaluate(() => GuidePage.current().conditions),
    conditions,
  );
  await score(f, expected.mining);
  await route(page, "catalogue");
  const returned = await route(page, "pairing");
  await ready(returned, {
    allowCached: true,
  });
  assert.deepEqual(await state(returned), after);
  await pressed(returned, "mining");
  await choosePreset(returned, i, "farming");
  const saved = await state(returned);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  const reloaded = await settled(page);
  await ready(reloaded);
  assert.deepEqual(await state(reloaded), saved);
  await pressed(reloaded, "farming");
  return {
    excludedItemId: "(O)346",
    excludedVariantId: excluded,
    filtersAndColumnsPreserved: true,
    globalConditionsPreserved: true,
    sortResetToScore: true,
    cacheReturnAndReload: true,
  };
}
async function sourceAction(f, i, action) {
  const picker = f.locator("#cooking-source-picker details");
  if (!(await picker.evaluate((node) => node.open))) {
    await Targets.press(picker.locator("summary"));
  }
  await Targets.press(
    picker.locator(
      "[data-device-picker-action=" + JSON.stringify(action) + "]",
    ),
  );
  if (await picker.evaluate((node) => node.open)) {
    await Targets.press(picker.locator("summary"));
  }
  await ready(f);
}
async function empty(page, i) {
  const f = await route(page, "pairing");
  await choosePreset(f, i, "fishing");
  await sourceAction(f, i, "none");
  const before = await state(f);
  assert.deepEqual(before.filters.sources, []);
  await choosePreset(f, i, "mining");
  assert.deepEqual((await state(f)).filters, before.filters);
  await score(f, expected.mining, {
    empty: true,
  });
  assert(await f.locator("#cooking-pairingCandidates-empty").isVisible());
  await sourceAction(f, i, "all");
  await score(f, expected.mining);
  await pressed(f, "mining");
  return {
    emptySourceSelectionPreserved: true,
    presetRetainedWithoutMatches: true,
    restoreSourcesRecalculates: true,
  };
}
async function setDuration(f, i, value, { apply = true } = {}) {
  const input = f.locator("#cooking-pair-min-duration");
  await input.fill(String(value));
  await Targets.press(f.locator("#cooking-pair-duration-help"));
  if ((await state(f)).pairing.attributeIds.length) {
    await ready(f);
  } else {
    await paint(f);
  }
}
async function captureRows(f) {
  return f.evaluate(() => {
    const c = GuidePage.current();
    return GuidePage.application()
      .combinations(c.preferences, c.conditions)
      .rows.map((row) => ({
        id: row.id,
        sourceSteps: row.sourceSteps,
        ordinaryDuration: row.ordinaryDuration,
        durationStatus: row.durationStatus,
      }));
  });
}
function durationOf(profile, steps, ids) {
  const active = new Map();
  for (const step of steps) {
    const variant = facts.get(profile).get(step.itemId)?.get(step.variantId);
    assert(
      variant,
      "Native source variant exists in the declared actual facts",
    );
    for (const action of variant.actions) {
      if (action.kind === "remove-buff") {
        active.delete(action.buffId);
      }
    }
    for (const buff of variant.buffs) {
      if (buff.duration.kind !== "none") {
        active.delete(buff.id);
        active.set(buff.id, buff);
      }
    }
  }
  const relevant = [...active.values()].filter((buff) =>
    ids.some(
      (id) =>
        (id === "regenHealth"
          ? buff.regen.healthPerSecond
          : id === "regenEnergy"
            ? buff.regen.energyPerSecond
            : buff.attributes[id] || 0) > 0,
    ),
  );
  assert(
    relevant.length,
    "Each real matching row has a final Buff with positive target contribution",
  );
  return relevant.every((buff) => buff.duration.kind === "timed")
    ? Math.min(...relevant.map((buff) => buff.duration.milliseconds))
    : null;
}
function sameSteps(row, variants) {
  return (
    row.sourceSteps.length === variants.length &&
    variants.every((id) =>
      row.sourceSteps.some((step) => step.variantId === id),
    )
  );
}
async function durationThresholds(page, i) {
  const f = await route(page, "pairing");
  await Groups.reset(f, "filters", options(i));
  const targets = {
    FishingLevel: 5,
    Speed: 2,
  };
  const panel = await Targets.targetDraft(
    f,
    Object.keys(targets),
    targets,
    options(i),
  );
  await Targets.applyTarget(f, panel, options(i));
  await ready(f);
  const control = f.locator("#cooking-pair-min-duration");
  assert.equal(await control.getAttribute("type"), "number");
  assert.equal(await control.getAttribute("min"), "0");
  assert.equal(await control.getAttribute("step"), "any");
  assert.equal(await control.getAttribute("inputmode"), "decimal");
  assert.equal(
    await control.getAttribute("aria-label"),
    "最短持续时间（游戏小时）",
  );
  assert(
    await control.evaluate(
      (node) =>
        node.closest("[data-guide-control-group]")?.dataset
          .guideControlGroup === "filters",
    ),
    "Duration belongs to filters",
  );
  const baseline = await captureRows(f);
  const baselineById = new Map(baseline.map((row) => [row.id, row]));
  const durations = new Map(
    baseline.map((row) => [
      row.id,
      durationOf(i.profile, row.sourceSteps, Object.keys(targets)),
    ]),
  );
  const sample = baseline.find((row) =>
    sameSteps(row, ["(O)242|quality:0", "(O)253|quality:0"]),
  );
  assert(
    sample,
    "Actual Dish o the Sea and Triple Shot Espresso combination is present",
  );
  assert.equal(durations.get(sample.id), 6 * millisecondsPerGameHour);
  assert.equal(
    sample.ordinaryDuration,
    null,
    "Different food/drink durations retain their existing multiple-duration display contract",
  );
  assert.equal(sample.durationStatus, "multiple");
  const observations = [];
  for (const hours of [5.5, 6, 6.001, 8, 9]) {
    await setDuration(f, i, hours);
    assert.equal((await state(f)).pairing.minimumDurationHours, hours);
    const actual = await captureRows(f);
    const expectedIds = baseline
      .filter(
        (row) =>
          durations.get(row.id) !== null &&
          durations.get(row.id) >= hours * millisecondsPerGameHour,
      )
      .map((row) => row.id);
    assert.deepEqual(
      actual.map((row) => row.id),
      expectedIds,
      "All actual rows match the independently reconstructed final target-Buff duration threshold",
    );
    assert.equal(
      actual.some((row) => row.id === sample.id),
      hours <= 6,
      "The shortest relevant 6-hour drink keeps equality and rejects a higher threshold",
    );
    for (const row of actual) {
      const original = baselineById.get(row.id);
      assert.equal(row.ordinaryDuration, original.ordinaryDuration);
      assert.equal(row.durationStatus, original.durationStatus);
    }
    observations.push({
      hours,
      rows: actual.length,
      samplePresent: actual.some((row) => row.id === sample.id),
    });
  }
  await setDuration(f, i, "");
  assert.equal((await state(f)).pairing.minimumDurationHours, 0);
  assert.deepEqual(
    (await captureRows(f)).map((row) => row.id),
    baseline.map((row) => row.id),
    "Clearing the field restores the full unfiltered combination collection",
  );
  await choosePreset(f, i, "fishing");
  const fishing = await captureRows(f);
  const single = fishing.find((row) => sameSteps(row, ["(O)242|quality:0"]));
  assert(single);
  assert.equal(
    durationOf(i.profile, single.sourceSteps, ["FishingLevel"]),
    8 * millisecondsPerGameHour,
  );
  for (const hours of [8, 8.001]) {
    await setDuration(f, i, hours);
    const rows = await captureRows(f);
    assert.equal(
      rows.some((row) => row.id === single.id),
      hours === 8,
      "Single native fishing Buff keeps exact equality and rejects just above it",
    );
  }
  await setDuration(f, i, "");
  return {
    conversionMillisecondsPerGameHour: millisecondsPerGameHour,
    baselineRows: baseline.length,
    oracle:
      "Explicit native source variants, ordered remove/replace by Buff ID, " +
      "all final positive target contributors; no product duration helper or " +
      "formatted text",
    shortestTargetSample: sample.sourceSteps,
    observations,
    ordinaryDurationPresentationPreserved: true,
    singleTargetExactEightHours: true,
    clearRestoresAllRows: true,
  };
}
async function durationState(page, i) {
  let f = await route(page, "pairing");
  await Groups.reset(f, "filters", options(i));
  await choosePreset(f, i, "mining");
  await setDuration(f, i, 6);
  const before = await state(f);
  assert.equal(before.schemaVersion, 8);
  assert.equal(
    await f.evaluate(() => GuidePage.storageKey),
    "stardew-guide-cooking-v8:" + i.profile,
  );
  const input = f.locator("#cooking-pair-min-duration");
  const rect = await input.boundingBox();
  if (i.protocol === "file") {
    const filename = path.join(
      visual,
      [i.profile, i.presentation, "duration-filter"].join("-") + ".png",
    );
    await page.screenshot({
      path: filename,
    });
    report.visuals.push({
      ...i,
      path: filename,
      topic: "duration-filter",
    });
  }
  await input.fill("9.5");
  await Targets.press(f.locator("#cooking-pair-duration-help"));
  await ready(f);
  const appliedHours = 9.5;
  assert.equal((await state(f)).pairing.minimumDurationHours, appliedHours);
  const withDuration = await state(f);
  await choosePreset(f, i, "fishing");
  assert.equal(
    (await state(f)).pairing.minimumDurationHours,
    appliedHours,
    "Changing activity preserves duration",
  );
  assert.deepEqual((await state(f)).filters, withDuration.filters);
  await choosePreset(f, i, "mining");
  assert.equal((await state(f)).pairing.minimumDurationHours, appliedHours);
  const applied = await state(f);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  f = await settled(page);
  await ready(f);
  assert.deepEqual(await state(f), applied);
  assert.equal(
    Number(await f.locator("#cooking-pair-min-duration").inputValue()),
    appliedHours,
  );
  await Targets.resetPairing(f, options(i));
  assert.equal(
    (await state(f)).pairing.minimumDurationHours,
    appliedHours,
    "Planning reset preserves the duration filter",
  );
  await setDuration(f, i, 2.5);
  assert.equal((await state(f)).pairing.minimumDurationHours, 2.5);
  assert.equal((await state(f)).pairing.attributeIds.length, 0);
  assert.notEqual(
    (await query(f)).status,
    "running",
    "No target selection never starts a combination query",
  );
  assert.equal(
    await f.locator("#cooking-pairingCandidates-table tbody tr").count(),
    0,
  );
  await choosePreset(f, i, "fishing");
  assert.equal((await state(f)).pairing.minimumDurationHours, 2.5);
  await setDuration(f, i, 1000000);
  assert.equal((await state(f)).pairing.minimumDurationHours, 1000000);
  assert.equal((await captureRows(f)).length, 0);
  assert(await f.locator("#cooking-pairingCandidates-empty").isVisible());
  await setDuration(f, i, "");
  assert.equal((await state(f)).pairing.minimumDurationHours, 0);
  assert((await captureRows(f)).length > 0);
  await setDuration(f, i, 3);
  const beforeReset = await state(f);
  await Groups.reset(f, "filters", options(i));
  await ready(f);
  const reset = await state(f);
  assert.equal(reset.pairing.minimumDurationHours, 0);
  assert.deepEqual(
    reset.pairing.attributeIds,
    beforeReset.pairing.attributeIds,
  );
  assert.deepEqual(
    reset.pairing.attributeWeights,
    beforeReset.pairing.attributeWeights,
  );
  assert.deepEqual(reset.sorts, beforeReset.sorts);
  return {
    currentSchema: 8,
    durationInputHeight: rect.height,
    presetPreservesDuration: true,
    reloadRestoresDuration: true,
    planningResetPreservesDuration: true,
    noGoalsDoesNotCompute: true,
    largeLegalThresholdEmpty: true,
    clearRestores: true,
    filterResetClearsDurationPreservesGoals: true,
  };
}
const cases = [
  ["preset-vectors", vectors],
  ["manual-editing", editing],
  ["preservation-and-restore", preservation],
  ["empty-results", empty],
  ["duration-thresholds", durationThresholds],
  ["duration-state", durationState],
];
if (selection.cases) {
  assert(
    selection.cases.length &&
      new Set(selection.cases).size === selection.cases.length &&
      selection.cases.every((id) => cases.some(([known]) => known === id)),
  );
}
async function main() {
  assert.equal(process.platform, "win32");
  for (const profile of selection.profiles) {
    const data = readCookingData(book.profiles[profile].pages.cooking);
    const built = JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work/cooking-data.json"),
        "utf8",
      ),
    );
    assert.deepEqual(
      data,
      built,
      "Actual cooking facts bind the declared build",
    );
    facts.set(
      profile,
      new Map(
        data.items.map((item) => [
          item.id,
          new Map(item.variants.map((variant) => [variant.id, variant])),
        ]),
      ),
    );
    for (const weights of Object.values(expected)) {
      for (const id of Object.keys(weights)) {
        assert(data.attributes.some((attribute) => attribute.id === id));
      }
    }
  }
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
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
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const i = {
            protocol,
            profile,
            presentation,
          };
          const context = await browser.newContext({
            viewport: report.environment.viewports[presentation],
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            ({ profile, packs }) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: profile === "vanilla" ? [] : packs,
                  }),
                );
              }
            },
            {
              profile,
              packs,
            },
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (error) =>
            report.errors.push({
              ...i,
              type: "page",
              message: error.message,
            }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.errors.push({
                ...i,
                type: "console",
                message: message.text(),
              });
            }
          });
          page.on("requestfailed", (request) =>
            report.errors.push({
              ...i,
              type: "request",
              message: request.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/cooking/pairing",
              {
                waitUntil: "domcontentloaded",
                timeout: 120000,
              },
            );
            for (const [id, action] of cases) {
              if (!selection.cases || selection.cases.includes(id)) {
                try {
                  report.checks.push({
                    ...i,
                    id,
                    status: "passed",
                    evidence: await action(page, i),
                  });
                } catch (error) {
                  report.checks.push({
                    ...i,
                    id,
                    status: "failed",
                    error: error.stack,
                  });
                  save();
                  throw error;
                }
                save();
                console.log(
                  JSON.stringify({
                    ...i,
                    id,
                    status: report.checks.at(-1).status,
                  }),
                );
              }
            }
          } finally {
            await context.close();
          }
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
  report.passed =
    !report.errors.length &&
    report.checks.length ===
      selection.profiles.length *
        selection.protocols.length *
        selection.presentations.length *
        (selection.cases?.length || cases.length) &&
    report.checks.every((row) => row.status === "passed");
  report.status = report.passed ? "passed" : "failed";
  report.counts = {
    accepted: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    errors: report.errors.length,
  };
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      passed: report.passed,
      checks: report.checks.length,
      errors: report.errors.length,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.passed = false;
  report.status = "failed";
  report.finishedAt = new Date().toISOString();
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  save();
  console.error(error);
  process.exitCode = 1;
});
