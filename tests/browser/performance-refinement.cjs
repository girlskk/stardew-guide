// Actual candidate only. Diagnostic UI latency/long tasks; never a p95 or an
// old five-sample budget baseline. Public UI/state and same-batch raw facts.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { performance: nodeClock } = require("node:perf_hooks");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Settings = require("../helpers/table-settings.cjs");
const Targets = require("../helpers/cooking-target-picker.cjs");
const Sites = require("../../web/core/domains/fish/sites.mjs");
const CookingState = require("../../web/pc/features/cooking/state.js");
const args = {};
const allowed = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
  "phase",
  "cases",
  "profiles",
  "protocols",
  "modes",
  "repetitions",
];
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(allowed.includes(key), "Unknown argument " + key);
  args[key] = process.argv[i + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
  "phase",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
assert(["functional", "measure"].includes(args.phase));
assert.equal(process.platform, "win32");
const phase = args.phase;
const caseIds =
  phase === "functional"
    ? [
        "cooking-pagination",
        "processing-columns",
        "atomic-resets",
        "site-detail",
      ]
    : [
        "cooking-luck",
        "cooking-multi",
        "sites-range",
        "site-display",
        "cold-navigation",
      ];
const selected = args.cases ? args.cases.split(",") : caseIds;
const profiles = args.profiles
  ? args.profiles.split(",")
  : ["vanilla", "modded"];
const protocols = args.protocols ? args.protocols.split(",") : ["file", "http"];
const modes = args.modes ? args.modes.split(",") : ["pc"];
const repetitions = phase === "functional" ? 1 : Number(args.repetitions || 3);
assert(selected.every((id) => caseIds.includes(id)));
assert(
  profiles.every((id) => ["vanilla", "modded", "modded_susan"].includes(id)),
);
assert(protocols.every((id) => ["file", "http"].includes(id)));
assert(modes.every((id) => ["pc"].includes(id)));
assert(
  Number.isSafeInteger(repetitions) && repetitions > 0 && repetitions <= 5,
);
const candidate = path.resolve(args.candidate);
const buildRoot = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
const dataCache = new Map();
const timeoutMs = 90000;
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "performance-refinement",
  phase,
  status: "running",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
  },
  buildRoot,
  environment: {
    platform: process.platform,
    node: process.version,
    os: os.release(),
    cpu: os.cpus()[0]?.model,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    mode: "headless",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports: {
      pc: {
        width: 1366,
        height: 768,
      },
    },
  },
  methodology: {
    profiles,
    protocols,
    modes,
    cases: selected,
    repetitions,
    diagnosticOnly: true,
    percentiles:
      "No p95 or budget conclusion from three diagnostic samples; report " +
      "minimum, median and maximum of complete all-passed groups only.",
    timer:
      "Top-level performance.now before the final real UI action through " +
      "exact state/DOM completion assertions and two child animation frames. " +
      "Includes automation dispatch; not model CPU. Preparation outside " +
      "timing. OS caches not flushed.",
    longTasks:
      "Unmodified PerformanceObserver in each frame; absolute " +
      "timeOrigin+startTime filters each action window. Unsupported/missing " +
      "records remain explicit. No function wrapping or source overlay.",
    memory:
      "Optional Chromium performance.memory observations; approximate " +
      "JavaScript heap only, not process or DOM heap.",
    watchdog:
      "Node-side 90-second watchdog for preparation and each action. Timeout " +
      "force-kills only this sample BrowserServer; failed/timeout samples " +
      "remain in the report, and later samples use a fresh browser.",
    scope:
      "Windows Chrome desktop. Each identity/repetition starts a fresh " +
      "browser/context; no application query is rerun to decide UI " +
      "completion.",
  },
  runs: [],
  summaries: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const filename = path.join(output, "performance-refinement-" + phase + ".json");
const save = () =>
  fs.writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
report.methodology.siteDetailComparability =
  "Current site-display measures only capture-record text search and " +
  "restore. Earlier same-named probability sorting and detail " +
  "coal-repricing diagnostics are not directly comparable; no new " +
  "performance samples were collected for this change.";
report.methodology.longTaskAggregation =
  "Root and iframe observers can report the same main-thread task. Keep " +
  "per-frame raw observations, take only the maximum across frames, and " +
  "do not sum frame counts or durations as independent tasks.";
function facts(profile) {
  if (!dataCache.has(profile)) {
    const root = path.join(buildRoot, profile, "work");
    const read = (name) =>
      JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
    const source = book.profiles[profile].pages.fish;
    const fishMatches = [
      ...source.matchAll(
        /<script id="fish-data" type="application\/json">([\s\S]*?)<\/script>/g,
      ),
    ];
    assert.equal(
      fishMatches.length,
      1,
      "Same-candidate explicit fish page data includes real price matrices",
    );
    dataCache.set(profile, {
      sites: read("fishing-sites-data.json"),
      fish: JSON.parse(fishMatches[0][1]),
      cooking: read("cooking-data.json"),
    });
  }
  return dataCache.get(profile);
}
async function painted(frame) {
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function settled(page, hash) {
  await page.waitForFunction(
    (hash) => {
      const parts = hash.slice(2).split("/");
      const kind =
        parts[0] === "crops"
          ? "planting"
          : parts[0] === "processing"
            ? parts[1] === "animals"
              ? "animals"
              : "processing"
            : parts[0];
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow?.GuidePage;
      return (
        location.hash === hash &&
        document.getElementById("app-loading")?.hidden &&
        frame?.contentDocument?.documentElement.dataset.appKind === kind &&
        api?.isActive() &&
        api.current().context.view === parts[1] &&
        (parts[0] !== "crops" ||
          api.current().context.season === (parts[2] || "spring"))
      );
    },
    hash,
    {
      timeout: timeoutMs,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => (location.hash = hash), hash);
  const frame = await settled(page, hash);
  await painted(frame);
  return frame;
}
const press = (locator) => Settings.press(locator);
const snapshot = (frame) => frame.evaluate(() => window.GuidePage.current());
const state = async (frame) => (await snapshot(frame)).preferences;
const business = (value) => {
  const { columns, visibleColumns, routeOrder, matrixOrder, ...result } = value;
  return result;
};
async function rowIds(table) {
  return table
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows
        .filter((row) => !row.hidden)
        .map(
          (row) =>
            row.dataset.recordId || row.dataset.plantId || row.dataset.entityId,
        ),
    );
}
async function toggleOne(settings) {
  const id = await settings.panel
    .locator("[data-guide-column-visible]")
    .evaluateAll(
      (nodes) =>
        nodes.find((node) => !node.disabled)?.dataset.guideColumnVisible,
    );
  assert(id);
  await press(
    settings.panel.locator(
      "[data-guide-column-visible=" + JSON.stringify(id) + "]",
    ),
  );
  return id;
}
async function resetOne(frame, table) {
  const settings = await Settings.openSettings(frame, table);
  await toggleOne(settings);
  const before = await snapshot(frame);
  const values = business(before.preferences);
  await press(settings.panel.locator("[data-guide-columns-reset]"));
  const after = await snapshot(frame);
  assert.equal(
    after.revision,
    before.revision + 1,
    "One reset has one domain revision",
  );
  assert.deepEqual(
    business(after.preferences),
    values,
    "Reset preserves calculations, filters, planning and sort",
  );
  await Settings.closeSettings(settings);
  await painted(frame);
  return {
    tableId: settings.tableId,
    revisionDelta: 1,
    businessPreserved: true,
  };
}
async function prepareCooking(page, ids, weights = {}) {
  const frame = await route(page, "#/cooking/pairing");
  await Targets.resetPairing(frame);
  const before = await state(frame);
  const data = facts(page.__identity.profile).cooking;
  assert.deepEqual(
    before.filters.sources,
    data.sources.map((row) => row.id),
  );
  assert.deepEqual(
    before.filters.kinds,
    data.kinds.map((row) => row.id),
  );
  assert.deepEqual(before.pairing.excludedItemIds, []);
  assert.deepEqual(before.pairing.excludedVariantIds, []);
  const panel = await Targets.targetDraft(frame, ids, weights);
  assert.deepEqual(
    (await state(frame)).pairing.attributeIds,
    [],
    "Targets remain unapplied during preparation",
  );
  return {
    frame,
    panel,
    ids,
    weights,
  };
}
async function finishCooking(prepared, expectedTotal = null) {
  const { frame, panel, ids, weights } = prepared;
  await press(panel.locator("#cooking-pair-config-apply"));
  await frame.waitForFunction(
    (ids) => {
      const p = window.GuidePage.current().preferences;
      const query = window.GuidePage.queries.current("combinations");
      const table = document.getElementById("cooking-pairingCandidates-table");
      return (
        JSON.stringify(p.pairing.attributeIds) === JSON.stringify(ids) &&
        ["complete", "empty"].includes(query.status) &&
        (query.status === "empty" || table?.tBodies[0].rows.length > 0)
      );
    },
    ids,
    {
      timeout: timeoutMs,
    },
  );
  const current = await state(frame);
  assert.deepEqual(current.pairing.attributeIds, ids);
  assert.deepEqual(
    current.pairing.attributeWeights,
    Object.fromEntries(ids.map((id) => [id, weights[id] || 1])),
  );
  assert.deepEqual(current.pairing.excludedItemIds, []);
  assert.deepEqual(current.pairing.excludedVariantIds, []);
  const actual = await frame
    .locator("#cooking-pairingCandidates-table tbody tr")
    .evaluateAll(
      (rows, ids) =>
        rows.map((row) => {
          const value = (id) => {
            const cell = row.querySelector(
              "[data-column-id=" + CSS.escape(id) + "]",
            );
            return cell?.dataset.sortValue === ""
              ? null
              : Number(cell?.dataset.sortValue);
          };
          return {
            id: row.dataset.recordId,
            score: value("weightedScore"),
            attributes: Object.fromEntries(
              ids.map((id) => [id, value("attr:" + id)]),
            ),
          };
        }),
      ids,
    );
  assert(actual.length && actual.length <= 40);
  assert.equal(new Set(actual.map((row) => row.id)).size, actual.length);
  for (const row of actual) {
    assert(row.id.startsWith("pair:"));
    assert(ids.every((id) => row.attributes[id] > 0));
    assert.equal(
      row.score,
      ids.reduce((sum, id) => sum + row.attributes[id] * (weights[id] || 1), 0),
    );
  }
  for (let i = 1; i < actual.length; i++) {
    assert(actual[i - 1].score >= actual[i].score);
  }
  if (expectedTotal !== null) {
    assert.equal(actual.length, Math.min(40, expectedTotal));
    const result = frame.locator(
      '[data-guide-table-result="cooking-pairingCandidates-table"]',
    );
    assert(
      (await result.textContent()).startsWith("共 " + expectedTotal + " 条，"),
    );
  }
  return {
    frame,
    evidence: {
      targets: ids,
      weights: current.pairing.attributeWeights,
      expectedTotal,
      visibleRows: actual.length,
      first: actual[0],
      fullScope: true,
    },
  };
}
async function measureCooking(prepared, expectedTotal, allowEmpty) {
  const { frame, panel, ids, weights } = prepared;
  const apply = panel.locator("#cooking-pair-config-apply");
  await apply.click({
    timeout: timeoutMs,
  });
  await frame.waitForFunction(
    ({ ids, allowEmpty }) => {
      const p = window.GuidePage.current().preferences;
      const query = window.GuidePage.queries.current("combinations");
      const table = document.getElementById("cooking-pairingCandidates-table");
      const empty = document.getElementById("cooking-pairingCandidates-empty");
      const status = document.getElementById("cooking-candidates-status");
      if (query.status === "error") {
        throw new Error(query.error);
      }
      if (
        JSON.stringify(p.pairing.attributeIds) !== JSON.stringify(ids) ||
        !table?.tBodies[0] ||
        document.getElementById("cooking-pairing-results").hidden ||
        !document.getElementById("cooking-pair-required-prompt").hidden
      ) {
        return false;
      }
      if (query.status === "empty") {
        return (
          allowEmpty &&
          table.tBodies[0].rows.length === 0 &&
          empty &&
          !empty.hidden &&
          empty.textContent.trim().length > 0 &&
          status.textContent.includes("没有同时提供全部所选目标属性")
        );
      }
      return (
        query.status === "complete" &&
        table.tBodies[0].rows.length > 0 &&
        empty.hidden
      );
    },
    {
      ids,
      allowEmpty,
    },
    {
      timeout: timeoutMs,
    },
  );
  const current = await state(frame);
  const data = facts(frame.page().__identity.profile).cooking;
  assert.deepEqual(current.pairing.attributeIds, ids);
  assert.deepEqual(
    current.pairing.attributeWeights,
    Object.fromEntries(ids.map((id) => [id, weights[id] || 1])),
  );
  assert.deepEqual(current.pairing.excludedItemIds, []);
  assert.deepEqual(current.pairing.excludedVariantIds, []);
  assert.deepEqual(
    current.filters.sources,
    data.sources.map((row) => row.id),
  );
  assert.deepEqual(
    current.filters.kinds,
    data.kinds.map((row) => row.id),
  );
  const observed = await frame.evaluate((ids) => {
    const table = document.getElementById("cooking-pairingCandidates-table");
    const pager = table.closest(".scroll").nextElementSibling;
    const empty = document.getElementById("cooking-pairingCandidates-empty");
    const query = window.GuidePage.queries.current("combinations");
    return {
      queryStatus: query.status,
      pagerText: pager.querySelector("output").textContent,
      statusText: document.getElementById("cooking-candidates-status")
        .textContent,
      emptyPrompt: {
        visible: !empty.hidden,
        text: empty.textContent,
      },
      rows: [...table.tBodies[0].rows].map((row) => {
        const value = (id) => {
          const cell = row.querySelector(
            "[data-column-id=" + JSON.stringify(id) + "]",
          );
          return cell?.dataset.sortValue === ""
            ? null
            : Number(cell?.dataset.sortValue);
        };
        return {
          id: row.dataset.recordId,
          score: value("weightedScore"),
          attributes: Object.fromEntries(
            ids.map((id) => [
              id,
              value(
                ["regenHealth", "regenEnergy"].includes(id) ? id : "attr:" + id,
              ),
            ]),
          ),
        };
      }),
    };
  }, ids);
  const match = observed.pagerText.match(/共 ([\d,]+) 条/);
  assert(match, "The actual result pager reports its complete count");
  const totalRows = Number(match[1].replaceAll(",", ""));
  assert(Number.isSafeInteger(totalRows) && totalRows >= 0);
  assert.equal(observed.rows.length, Math.min(40, totalRows));
  assert.equal(observed.queryStatus, totalRows ? "complete" : "empty");
  if (expectedTotal !== null) {
    assert.equal(totalRows, expectedTotal);
  }
  if (!allowEmpty) {
    assert(totalRows > 0);
  }
  return {
    frame,
    evidence: {
      targets: ids,
      targetCount: ids.length,
      weights: current.pairing.attributeWeights,
      scope: {
        sources: current.filters.sources,
        kinds: current.filters.kinds,
        qualities: [
          ...new Set(
            data.items.flatMap((item) =>
              item.variants.map((variant) => variant.qualityId),
            ),
          ),
        ],
        excludedItemIds: [],
        excludedVariantIds: [],
      },
      expectedTotal,
      totalRows,
      totalSource:
        "Actual current result pager, checked against completed/empty public " +
        "query state and actual DOM; no application query or pure enumeration " +
        "rerun.",
      queryStatus: observed.queryStatus,
      visibleRows: observed.rows.length,
      first: observed.rows[0] || null,
      emptyPrompt: observed.emptyPrompt,
      statusText: observed.statusText,
      fullScope: true,
    },
    verify: async () => {
      assert.equal(
        new Set(observed.rows.map((row) => row.id)).size,
        observed.rows.length,
      );
      for (const row of observed.rows) {
        assert(row.id.startsWith("pair:"));
        assert(ids.every((id) => row.attributes[id] > 0));
        assert.equal(
          row.score,
          ids.reduce(
            (sum, id) => sum + row.attributes[id] * (weights[id] || 1),
            0,
          ),
        );
      }
      for (let i = 1; i < observed.rows.length; i++) {
        assert(observed.rows[i - 1].score >= observed.rows[i].score);
      }
      return {
        rawRowsVerified: observed.rows.length,
        weightedValuesVerified: true,
        independentEnumeration: false,
        completionOracle:
          "Canonical applied targets, complete/empty query state, actual " +
          "semantic raw row values and empty prompt; arithmetic validation after " +
          "timing",
      };
    },
  };
}
async function cookingPagination(page) {
  const prepared = await prepareCooking(page, ["Speed"], {
    Speed: 1,
  });
  const { frame } = await finishCooking(prepared);
  const table = frame.locator("#cooking-pairingCandidates-table");
  const pager = frame.locator(
    '[data-guide-table-pagination="cooking-pairingCandidates-table"]',
  );
  assert(await pager.isVisible());
  await press(
    pager.getByRole("button", {
      name: "下一页",
      exact: true,
    }),
  );
  const second = await rowIds(table);
  assert(second.length);
  const pageInput = pager.locator('input[type="number"]');
  assert.equal(await pageInput.inputValue(), "2");
  await frame.evaluate(
    () =>
      (window.__refinementRows = [
        ...document.querySelector("#cooking-pairingCandidates-table").tBodies[0]
          .rows,
      ]),
  );
  const settings = await Settings.openSettings(frame, table);
  for (const action of [
    async () => toggleOne(settings),
    async () =>
      press(
        settings.panel.locator(
          "[data-guide-column-move=down][data-guide-column-id=weightedScore]",
        ),
      ),
    async () => press(settings.panel.locator("[data-guide-columns-reset]")),
  ]) {
    const before = await snapshot(frame);
    await action();
    assert.equal((await snapshot(frame)).revision, before.revision + 1);
    assert.equal(await pageInput.inputValue(), "2");
    assert.deepEqual(await rowIds(table), second);
  }
  await Settings.closeSettings(settings);
  await route(page, "#/fish/prices");
  const back = await route(page, "#/cooking/pairing");
  assert.equal(back, frame);
  assert.equal(await pageInput.inputValue(), "2");
  assert.deepEqual(await rowIds(table), second);
  assert(
    await frame.evaluate(() =>
      [
        ...document.querySelector("#cooking-pairingCandidates-table").tBodies[0]
          .rows,
      ].every((row, index) => row === window.__refinementRows[index]),
    ),
  );
  const header = await Settings.showColumn(frame, table, "weightedScore");
  await header.locator(".sort-button").click();
  assert.equal(await pageInput.inputValue(), "1");
  assert.deepEqual((await state(frame)).sorts.pairingCandidates, [
    "weightedScore",
    1,
  ]);
  const panel = await Targets.targetDraft(frame, ["Attack"], {
    Attack: 1,
  });
  await finishCooking({
    frame,
    panel,
    ids: ["Attack"],
    weights: {
      Attack: 1,
    },
  });
  assert.equal(await pageInput.inputValue(), "1");
  await frame.evaluate(
    () =>
      (window.__refinementClearedRows = [
        ...document.querySelector("#cooking-pairingCandidates-table").tBodies[0]
          .rows,
      ]),
  );
  await Targets.resetPairing(frame);
  assert(
    await frame.evaluate(() =>
      window.__refinementClearedRows.every((row) => !row.isConnected),
    ),
  );
  assert.equal(await table.locator("tbody tr").count(), 0);
  assert.equal(await pageInput.inputValue(), "1");
  return {
    frame,
    evidence: {
      secondPageRows: second.length,
      settingsPreservePage: true,
      cachePreservesPageAndNodes: true,
      realSortAndTargetsResetPage: true,
      emptyAppliedTargetReleasesHiddenResults: true,
    },
  };
}
async function processingColumns(page) {
  const frame = await route(page, "#/processing/crops/spring");
  await press(frame.locator("#priority-spring [data-processing-view=routes]"));
  const table = frame.locator("#priority-spring table:visible").first();
  assert(await table.locator("tbody tr:visible").count());
  await table.evaluate((table) => {
    const ids = ["raw", "return", "gain", "efficiency"];
    window.__refinementNumeric = {
      nodes: [
        ...table.querySelectorAll(
          "tbody tr:not([hidden]) [data-guide-number-primary]",
        ),
      ].filter((node) => ids.includes(node.closest("td").dataset.columnId)),
      changes: 0,
    };
    const check = (records) => {
      for (const record of records) {
        if (
          ids.includes(
            (record.target.nodeType === 1
              ? record.target
              : record.target.parentElement
            )?.closest("td")?.dataset.columnId,
          )
        ) {
          window.__refinementNumeric.changes++;
        }
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(table, {
      subtree: true,
      childList: true,
    });
    window.__refinementNumeric.observer = observer;
    window.__refinementNumeric.check = check;
  });
  const reset = await resetOne(frame, table);
  const result = await frame.evaluate(() => {
    const v = window.__refinementNumeric;
    v.check(v.observer.takeRecords());
    v.observer.disconnect();
    return {
      nodes: v.nodes.length,
      changes: v.changes,
      same: v.nodes.every(
        (node) =>
          node.isConnected &&
          node.closest("td").querySelector("[data-guide-number-primary]") ===
            node,
      ),
    };
  });
  assert(result.nodes > 0);
  assert.equal(result.changes, 0);
  assert(result.same);
  return {
    frame,
    evidence: {
      ...result,
      reset,
    },
  };
}
async function atomicResets(page) {
  const evidence = [];
  let frame;
  for (const [hash, selector] of [
    [
      "#/crops/planting/spring",
      "table[data-planting-table-role=seasonal]:visible",
    ],
    ["#/fish/smoking", "#smoking-table"],
    ["#/animals/farming", "#animal-table"],
    ["#/cooking/catalogue", "#cooking-catalogue-table"],
  ]) {
    frame = await route(page, hash);
    evidence.push({
      hash,
      ...(await resetOne(frame, frame.locator(selector).first())),
    });
  }
  return {
    frame,
    evidence,
  };
}
function siteExpected(profile, reference) {
  const data = facts(profile);
  const site = data.sites.sites.find((row) => row.id === reference.siteId);
  assert(site);
  return data.fish.flatMap((fish) =>
    fish.habitats
      .filter(
        (h) =>
          h.capture.method === "rod" &&
          h.locationId === site.locationId &&
          (h.locationAreaId === null ||
            h.locationAreaId === site.locationAreaId),
      )
      .map((h) => ({
        id: JSON.stringify(["site-habitat", site.id, fish.id, h.habitatId]),
        fishId: fish.id,
        habitatId: h.habitatId,
        name: fish.name,
        season: h.season,
        time: h.time,
        weather: h.weather,
        method: h.method,
        notes: [h.magic ? "魔法鱼饵专属" : "", h.notes]
          .filter(Boolean)
          .join("；"),
      })),
  );
}
async function openSite(page) {
  const frame = await route(page, "#/fish/sites");
  const first = frame.locator("#fishing-sites-table tbody tr").first();
  const reference = {
    siteId: await first.getAttribute("data-site-id"),
  };
  assert(reference.siteId);
  await press(first.locator(".site-open"));
  await frame.locator("#site-dialog").waitFor({
    state: "visible",
  });
  return {
    frame,
    reference,
  };
}
async function verifySite(page, frame, reference) {
  const expected = siteExpected(page.__identity.profile, reference);
  const byId = new Map(expected.map((row) => [row.id, row]));
  const actual = await frame
    .locator("#site-detail-table tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => ({
        id: row.dataset.recordId,
        fishId: row.dataset.fishId,
        habitatId: row.dataset.habitatId,
        cells: Object.fromEntries(
          [...row.cells].map((cell) => [
            cell.dataset.siteField,
            cell.textContent,
          ]),
        ),
      })),
    );
  assert.equal(actual.length, expected.length);
  assert.deepEqual(
    actual.map((row) => row.id).sort(),
    expected.map((row) => row.id).sort(),
  );
  for (const shown of actual) {
    const source = byId.get(shown.id);
    assert(source);
    assert.equal(shown.fishId, source.fishId);
    assert.equal(shown.habitatId, source.habitatId);
    assert(shown.cells.name.startsWith(source.name));
    for (const key of ["season", "time", "weather", "method"]) {
      assert.equal(shown.cells[key], source[key]);
    }
    if (source.notes.includes("魔法鱼饵专属")) {
      assert(shown.cells.notes.includes("魔法鱼饵专属"));
    }
  }
  assert.equal(
    await frame
      .locator(
        "#site-detail-table th button,[data-guide-table-settings=site-detail-table]",
      )
      .count(),
    0,
  );
  return {
    rows: actual.length,
    recordIds: actual.map((row) => row.id),
    fishIds: [...new Set(actual.map((row) => row.fishId))],
    captureRows: actual,
  };
}
async function siteDetail(page) {
  const { frame, reference } = await openSite(page);
  const before = await verifySite(page, frame, reference);
  await frame
    .locator("#site-detail-search")
    .fill("__no_matching_native_fish__");
  assert.equal(await frame.locator("#site-detail-table tbody tr").count(), 0);
  await frame.locator("#site-detail-search").fill("");
  assert.deepEqual(
    (await verifySite(page, frame, reference)).recordIds,
    before.recordIds,
  );
  const note = await frame.locator("#site-dialog-note").textContent();
  await page.evaluate(() => {
    const R = window.GuideConditionRuntime;
    const C = window.GuideConditions;
    R.update(C.selectAssumption(R.selection(), "coalPrice", 1));
  });
  await page.waitForFunction(() => {
    const frame = document.querySelector("#app-content iframe:not([hidden])");
    return (
      frame.contentWindow.GuidePage.current().conditions.revision ===
      window.GuideConditionRuntime.current().revision
    );
  });
  const after = await verifySite(page, frame, reference);
  assert.deepEqual(after.captureRows, before.captureRows);
  assert.equal(await frame.locator("#site-dialog-note").textContent(), note);
  return {
    frame,
    evidence: {
      siteId: reference.siteId,
      rows: after.rows,
      searchRestoresExactCaptureFacts: true,
      coalChangePreservesCaptureFacts: true,
      oracle:
        "Same-batch native fish habitats and location scope; independent of " +
        "product application and economic scenarios",
    },
  };
}
async function siteDisplay(page) {
  const { frame, reference } = await openSite(page);
  return {
    frame,
    reference,
  };
}
async function siteDisplayAction(page, prepared) {
  const { frame, reference } = prepared;
  await frame
    .locator("#site-detail-search")
    .fill("__no_matching_native_fish__");
  assert.equal(await frame.locator("#site-detail-table tbody tr").count(), 0);
  await frame.locator("#site-detail-search").fill("");
  assert(await frame.locator("#site-detail-table tbody tr").count());
  return {
    frame,
    evidence: {
      siteId: reference.siteId,
      actions:
        "zero-result capture text filter and restore; no retired probability sorting",
    },
    verify: async () => verifySite(page, frame, reference),
  };
}
async function setSite(frame, id, value) {
  const input = frame.locator("#site-" + id);
  if (!(await input.isVisible())) {
    const more = frame.locator("#site-more-conditions");
    if (!(await more.evaluate((node) => node.open))) {
      await press(more.locator(":scope > summary"));
    }
  }
  await input.selectOption(String(value));
}
async function siteRangePrepare(page) {
  const frame = await route(page, "#/fish/sites");
  for (const [id, value] of [
    ["season", "all"],
    ["weather", "all"],
  ]) {
    await setSite(frame, id, value);
  }
  for (const [id, value] of [
    ["start", 600],
    ["end", 2600],
  ]) {
    await setSite(frame, id, value);
  }
  const query = {
    ...(await state(frame)).groups.sites,
    season: "all",
    weather: "all",
    depth: "all",
    start: 600,
    end: 2600,
  };
  const data = facts(page.__identity.profile);
  const fishIds = new Set(data.fish.map((row) => row.id));
  const expected = data.sites.sites.reduce(
    (total, site) =>
      total +
      Sites.combinations(site, query).filter((s) =>
        site.entries.some(
          (entry) =>
            entry.seasons.includes(s.season) && fishIds.has(entry.fish),
        ),
      ).length,
    0,
  );
  return {
    frame,
    expected,
  };
}
async function siteRangeAction(page, { frame, expected }) {
  await setSite(frame, "depth", "all");
  await frame.waitForFunction(() => {
    const p = window.GuidePage.current().preferences.groups.sites;
    return (
      p.season === "all" &&
      p.weather === "all" &&
      p.depth === "all" &&
      p.start === 600 &&
      p.end === 2600 &&
      document.querySelector("#fishing-sites-table tbody tr")
    );
  });
  const query = (await state(frame)).groups.sites;
  const rows = await frame.locator("#fishing-sites-table tbody tr").count();
  assert.equal(rows, Math.min(40, expected));
  assert(
    (
      await frame
        .locator('[data-guide-table-pagination="fishing-sites-table"]>span')
        .textContent()
    ).startsWith("第 1 / " + Math.ceil(expected / 40) + " 页"),
  );
  return {
    frame,
    evidence: {
      query: {
        season: query.season,
        weather: query.weather,
        depth: query.depth,
        start: query.start,
        end: query.end,
      },
      expectedScenarioRows: expected,
      firstPageRows: rows,
      completion:
        "Actual canonical query and first-page rows/pagination; expected " +
        "native scenario count prepared before timing; no application requery",
    },
  };
}
async function coldPrepare(page) {
  const points = {};
  for (const kind of ["fish", "animals", "cooking"]) {
    assert.equal(
      await page.locator("iframe[data-guide-frame-kind=" + kind + "]").count(),
      0,
    );
    {
      const box = await page
        .locator("[data-domain=" + kind + "]")
        .boundingBox();
      assert(box && box.width > 0 && box.height > 0);
      points[kind] = {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      };
    }
  }
  await page.evaluate(() => {
    window.__refinementNavigation = [];
    let priorRequestedKind = null;
    const allFrames = () => [
      ...document.querySelectorAll("#app-content iframe"),
    ];
    const ready = new Set(
      allFrames()
        .filter((frame) => frame.contentWindow.GuidePage?.isActive())
        .map((frame) => frame.dataset.guideFrameKind),
    );
    const frameState = (frame) => ({
      kind: frame.dataset.guideFrameKind,
      hidden: frame.hidden,
      hasPageAPI: !!frame.contentWindow.GuidePage,
      ready: ready.has(frame.dataset.guideFrameKind),
      active: frame.contentWindow.GuidePage?.isActive(),
    });
    const capture = (event, detail = {}) =>
      window.__refinementNavigation.push({
        event,
        ...detail,
        currentHash: location.hash,
        at: performance.now(),
        loading: !document.getElementById("app-loading").hidden,
        frames: allFrames().map(frameState),
      });
    window.addEventListener("hashchange", (event) =>
      capture("hashchange", {
        oldURL: event.oldURL,
        newURL: event.newURL,
        oldHash: new URL(event.oldURL).hash,
        newHash: new URL(event.newURL).hash,
      }),
    );
    window.addEventListener("message", (event) => {
      if (
        event.data?.type === "stardew-ready" &&
        event.data.protocolVersion === 1 &&
        allFrames().some(
          (frame) =>
            frame.contentWindow === event.source &&
            frame.dataset.guideFrameKind === event.data.kind,
        )
      ) {
        ready.add(event.data.kind);
        capture("ready", {
          kind: event.data.kind,
        });
      }
    });
    document.addEventListener("click", (event) => {
      const button = event.target.closest(
        "[data-domain],[data-guide-route],[data-home-domain]",
      );
      if (!button) {
        return;
      }
      const kind =
        button.dataset.domain ||
        button.dataset.homeDomain ||
        button.dataset.guideRoute.slice(2).split("/")[0];
      const priorFrame = priorRequestedKind
        ? allFrames().find(
            (frame) => frame.dataset.guideFrameKind === priorRequestedKind,
          )
        : null;
      capture("click", {
        kind,
        trusted: event.isTrusted,
        requestedRoute: button.dataset.guideRoute || location.hash,
        priorNavigation: priorRequestedKind
          ? {
              kind: priorRequestedKind,
              frameCreated: !!priorFrame,
              readySignalReceived: ready.has(priorRequestedKind),
              hasPageAPI: !!priorFrame?.contentWindow.GuidePage,
              active: priorFrame?.contentWindow.GuidePage?.isActive(),
              startedButNotReady:
                !!priorFrame && !ready.has(priorRequestedKind),
            }
          : null,
      });
      priorRequestedKind = kind;
    });
  });
  return {
    points,
    client: await page.context().newCDPSession(page),
  };
}
async function coldAction(page, { points, client }) {
  const sequence = ["fish", "animals", "cooking"];
  const routes = {
    fish: "#/fish/prices",
    animals: "#/animals/farming",
    cooking: "#/cooking/catalogue",
  };
  try {
    for (const kind of sequence) {
      let point = points[kind];
      const { x, y } = point;
      await client.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        button: "left",
        clickCount: 1,
      });
      await client.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y,
        button: "left",
        clickCount: 1,
      });
    }
  } finally {
    await client.detach();
  }
  const frame = await settled(page, routes.cooking);
  assert(await frame.locator("#cooking-catalogue-table tbody tr").count());
  const events = await page.evaluate(() => window.__refinementNavigation);
  const clicks = events.filter((event) => event.event === "click");
  assert.deepEqual(
    clicks.map((event) => event.kind),
    sequence,
    "Each requested native module receives the actual pointer click",
  );
  assert(
    clicks.every((event) => event.trusted),
    "All recorded module clicks are trusted browser input",
  );
  const priorNavigationAtNextClick = clicks.slice(1).map((event) => ({
    nextKind: event.kind,
    ...event.priorNavigation,
  }));
  const initializationObserved = sequence.map((kind) => ({
    kind,
    frameCreationObserved: events.some((event) =>
      event.frames.some((frame) => frame.kind === kind),
    ),
    readySignalObserved: events.some(
      (event) => event.event === "ready" && event.kind === kind,
    ),
    hashchangeNewURLs: events
      .filter(
        (event) =>
          event.event === "hashchange" && event.newHash === routes[kind],
      )
      .map((event) => event.newURL),
  }));
  return {
    frame,
    evidence: {
      sequence,
      dispatch:
        "Trusted CDP pointer events at visible PC module coordinates prepared " +
        "before timing; no DOM reads or ready waits between dispatches",
      lastTarget: "cooking/catalogue",
      events,
      initializationObserved,
      priorNavigationAtNextClick,
      priorStartedButNotReadyObserved: priorNavigationAtNextClick.some(
        (value) => value.startedButNotReady,
      ),
      intermediateRouting:
        "Hashchange oldURL/newURL and currentHash are recorded separately. An " +
        "intermediate route may be superseded before creating its iframe; " +
        "completion requires the trusted clicks and final target, without " +
        "manufacturing initialization.",
    },
  };
}
function observe() {
  const log = {
    supported:
      typeof PerformanceObserver === "function" &&
      PerformanceObserver.supportedEntryTypes.includes("longtask"),
    entries: [],
    observer: null,
  };
  if (log.supported) {
    log.observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        log.entries.push({
          start: performance.timeOrigin + entry.startTime,
          duration: entry.duration,
          name: entry.name,
        });
      }
    });
    log.observer.observe({
      type: "longtask",
      buffered: true,
    });
  }
  window.__performanceRefinementObservation = log;
}
async function observation(page, start, end) {
  const frames = [];
  for (const frame of page.frames()) {
    try {
      frames.push(
        await frame.evaluate(
          ({ start, end }) => {
            const log = window.__performanceRefinementObservation;
            if (!log) {
              return {
                supported: false,
                reason: "observer not installed",
              };
            }
            if (log.observer) {
              for (const entry of log.observer.takeRecords()) {
                log.entries.push({
                  start: performance.timeOrigin + entry.startTime,
                  duration: entry.duration,
                  name: entry.name,
                });
              }
            }
            const values = log.entries.filter(
              (entry) =>
                entry.start < end && entry.start + entry.duration > start,
            );
            return {
              url: location.href,
              frameKind:
                document.documentElement.dataset.appKind ||
                (window === top ? "shell" : "uninitialized"),
              supported: log.supported,
              count: values.length,
              totalMilliseconds: values.reduce(
                (sum, value) => sum + value.duration,
                0,
              ),
              maximumMilliseconds: values.length
                ? Math.max(...values.map((value) => value.duration))
                : 0,
              entries: values,
              memory: performance.memory
                ? {
                    usedJSHeapSize: performance.memory.usedJSHeapSize,
                    totalJSHeapSize: performance.memory.totalJSHeapSize,
                    jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
                    scope:
                      "Approximate Chromium JavaScript heap; no process/DOM heap claim",
                  }
                : null,
            };
          },
          {
            start,
            end,
          },
        ),
      );
    } catch (error) {
      frames.push({
        supported: null,
        error: String(error.message || error),
      });
    }
  }
  return frames;
}
function summarizeLongTasks(frames) {
  const supported = frames.filter((frame) => frame.supported === true);
  return {
    observedFrames: frames.length,
    supportedFrames: supported.length,
    maximumMilliseconds: supported.length
      ? Math.max(...supported.map((frame) => frame.maximumMilliseconds))
      : null,
    uniqueTaskCount: null,
    globalTotalMilliseconds: null,
    aggregation:
      "Maximum only. Frame observations may describe the same task; counts " +
      "and durations are deliberately not added.",
  };
}
async function bounded(action, server, stage) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(action),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          void server.kill().catch(() => {});
          const error = new Error(
            stage + " exceeded the independent " + timeoutMs + "ms deadline",
          );
          error.code = "SAMPLE_TIMEOUT";
          reject(error);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function run(identity, url) {
  const row = {
    ...identity,
    status: "running",
    startedAt: new Date().toISOString(),
  };
  report.runs.push(row);
  save();
  let server;
  let browser;
  let context;
  let page;
  let start = null;
  const nodeStarted = nodeClock.now();
  try {
    server = await chromium.launchServer({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    row.browserProcessId = server.process().pid;
    browser = await chromium.connect(server.wsEndpoint());
    report.environment.chrome = browser.version();
    context = await browser.newContext({
      viewport: report.environment.viewports[identity.mode],
      deviceScaleFactor: 1,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
    await context.addInitScript(observe);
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
    page = await context.newPage();
    page.__identity = identity;
    page.setDefaultTimeout(25000);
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
    await bounded(
      async () => {
        await page.goto(url + "#/crops/planting/spring", {
          waitUntil: "domcontentloaded",
          timeout: timeoutMs,
        });
        await settled(page, "#/crops/planting/spring");
      },
      server,
      "entry",
    );
    let prepare;
    let action;
    if (phase === "functional") {
      action = () =>
        ({
          "cooking-pagination": cookingPagination,
          "processing-columns": processingColumns,
          "atomic-resets": atomicResets,
          "site-detail": siteDetail,
        })[identity.case](page, false);
    } else if (identity.case.startsWith("cooking-")) {
      const data = facts(identity.profile).cooking;
      const allTargets = CookingState.targetAttributes(data).map(
        (attribute) => attribute.id,
      );
      const ids =
        identity.case === "cooking-luck"
          ? ["LuckLevel"]
          : CookingState.patch(data, CookingState.defaults(data), {
              pairing: {
                attributeIds: allTargets,
              },
            }).pairing.attributeIds;
      if (identity.case === "cooking-multi") {
        assert.equal(
          ids.length,
          identity.profile === "vanilla" ? 12 : 18,
          "All legal targets come from the current profile normative data (18 Mod, 12 vanilla)",
        );
      }
      prepare = () =>
        prepareCooking(page, ids, Object.fromEntries(ids.map((id) => [id, 1])));
      action = (prepared) =>
        measureCooking(
          prepared,
          identity.case === "cooking-luck"
            ? identity.profile === "vanilla"
              ? 41
              : 58607
            : null,
          identity.case === "cooking-multi",
        );
    } else if (identity.case === "sites-range") {
      prepare = () => siteRangePrepare(page);
      action = (prepared) => siteRangeAction(page, prepared);
    } else if (identity.case === "site-display") {
      prepare = () => siteDisplay(page);
      action = (prepared) => siteDisplayAction(page, prepared);
    } else {
      prepare = () => coldPrepare(page);
      action = (prepared) => coldAction(page, prepared);
    }
    const prepared = prepare
      ? await bounded(prepare, server, "preparation")
      : null;
    start = await bounded(
      () =>
        page.evaluate(() => {
          const time = performance.now();
          return {
            time,
            absolute: performance.timeOrigin + time,
          };
        }),
      server,
      "timer-start",
    );
    const result = await bounded(
      async () => {
        const result = await action(prepared);
        await painted(result.frame);
        return result;
      },
      server,
      "action",
    );
    const end = await bounded(
      () =>
        page.evaluate(() => {
          const time = performance.now();
          return {
            time,
            absolute: performance.timeOrigin + time,
          };
        }),
      server,
      "timer-end",
    );
    row.timerStart = start;
    row.timerEnd = end;
    row.milliseconds = end.time - start.time;
    assert(Number.isFinite(row.milliseconds) && row.milliseconds >= 0);
    row.evidence = result.evidence;
    row.longTasks = await bounded(
      () => observation(page, start.absolute, end.absolute),
      server,
      "observation",
    );
    row.longTaskSummary = summarizeLongTasks(row.longTasks);
    if (result.verify) {
      row.postTimingValidation = await bounded(
        result.verify,
        server,
        "post-timing-validation",
      );
    }
    row.status = "passed";
  } catch (error) {
    row.status = error.code === "SAMPLE_TIMEOUT" ? "timed-out" : "failed";
    row.error = error.stack;
    row.nodeElapsedMilliseconds = nodeClock.now() - nodeStarted;
    if (start) {
      row.timerStart = start;
    }
    row.milliseconds = null;
    row.normalErrorsCountedSeparately = true;
  } finally {
    if (server) {
      const cleanup = await Promise.race([
        server.kill().then(
          () => true,
          () => true,
        ),
        sleep(5000).then(() => false),
      ]);
      row.browserCleanupCompleted = cleanup;
    }
    row.finishedAt = new Date().toISOString();
    save();
  }
}
function summarize() {
  const groups = new Map();
  for (const row of report.runs) {
    const key = [row.protocol, row.profile, row.mode, row.case].join("|");
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(row);
  }
  return [...groups.values()].map((rows) => {
    const valid =
      rows.length === repetitions &&
      rows.every((row) => row.status === "passed");
    const times = valid
      ? rows.map((row) => row.milliseconds).sort((a, b) => a - b)
      : [];
    const n = times.length;
    return {
      protocol: rows[0].protocol,
      profile: rows[0].profile,
      mode: rows[0].mode,
      case: rows[0].case,
      diagnosticOnly: true,
      samples: rows.length,
      passed: rows.filter((row) => row.status === "passed").length,
      failed: rows.filter((row) => row.status !== "passed").length,
      minimumMilliseconds: n ? times[0] : null,
      medianMilliseconds: n
        ? n % 2
          ? times[(n - 1) / 2]
          : (times[n / 2 - 1] + times[n / 2]) / 2
        : null,
      maximumMilliseconds: n ? times.at(-1) : null,
      allSamplesRetained: true,
    };
  });
}
async function main() {
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (req.url === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await listenHttp(server);
  try {
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const mode of modes) {
          for (const id of selected) {
            for (let repetition = 1; repetition <= repetitions; repetition++) {
              await run(
                {
                  protocol,
                  profile,
                  mode,
                  case: id,
                  repetition,
                },
                protocol === "file"
                  ? pathToFileURL(candidate).href
                  : "http://127.0.0.1:" + server.address().port + "/index.html",
              );
            }
          }
        }
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  report.summaries = summarize();
  report.counts = {
    expected:
      protocols.length *
      profiles.length *
      modes.length *
      selected.length *
      repetitions,
    attempted: report.runs.length,
    passed: report.runs.filter((row) => row.status === "passed").length,
    failed: report.runs.filter((row) => row.status === "failed").length,
    timedOut: report.runs.filter((row) => row.status === "timed-out").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status =
    report.counts.attempted !== report.counts.expected ||
    Object.entries(report.counts).some(
      ([key, value]) =>
        !["expected", "attempted", "passed"].includes(key) && value,
    )
      ? "failed"
      : "passed";
  report.finishedAt = new Date().toISOString();
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      output: filename,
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
