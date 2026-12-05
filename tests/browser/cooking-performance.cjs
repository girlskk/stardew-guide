// Current cooking-only PC sampling. Historical measurements keep their recorded operation contracts.
"use strict";
const Item = require("../helpers/item-detail-browser.cjs");
const assert = require("node:assert/strict");
const {
  targetDraft,
  resetPairing,
} = require("../helpers/cooking-target-picker.cjs");
const { resetSettings } = require("../helpers/table-settings.cjs");
const operations = Object.freeze(
  [
    [
      "first-entry",
      "Click the cooking domain button from a settled fish page; no cooking iframe has been created",
      "Cooking catalogue is active, has actual variant rows and has painted two child frames",
      1500,
      3000,
    ],
    [
      "cached-return",
      "Click the cooking domain button after a settled return to fish in the same context",
      "The same cached cooking iframe and original row object are active and painted twice",
      300,
      750,
    ],
    [
      "filter-restore",
      "Clear the catalogue search after a verified impossible search has produced zero rows",
      "Current search is empty and the entire original first-page variant-ID sequence is restored",
      500,
      1000,
    ],
    [
      "raw-sort",
      "Click the price semantic header from name-ascending catalogue defaults",
      "Current sort is price descending; visible raw prices are monotonic " +
        "and the first is the maximum actual legal-variant price",
      500,
      1000,
    ],
    [
      "recipe-detail",
      "Click the normal-quality native Spicy Eel catalogue record after its real catalogue table is visible",
      "The top-level shared item host has the exact native variant, complete " +
        "cross-domain facets, native recipe and every ingredient candidate " +
        "group; completion includes two top-level paint frames " +
        "(shared-item-facets-v2)",
      500,
      1000,
    ],
    [
      "goal-combination",
      "Click Apply in the target picker after selecting Speed with weight 1 " +
        "and default sources, kinds, availability and search",
      "Complete matching query finishes and renders the first table page " +
        "with positive raw Speed and equal weighted scores; independent " +
        "maximum is 2 in vanilla or 11 with Mods, and all later matches remain " +
        "available",
      750,
      1500,
    ],
  ].map(([id, start, completion, medianMilliseconds, maximumMilliseconds]) =>
    Object.freeze({
      id,
      start,
      completion,
      budget: Object.freeze({ medianMilliseconds, maximumMilliseconds }),
    }),
  ),
);
const viewport = Object.freeze({ width: 1366, height: 768 });
const profiles = Object.freeze(["vanilla", "modded", "modded_susan"]);
const protocols = Object.freeze(["file", "http"]);
const repetitions = 5;
function select(value) {
  const selected =
    value === undefined ? operations.map((row) => row.id) : value.split(",");
  assert(
    selected.length > 0 &&
      selected.length === new Set(selected).size &&
      selected.every((id) => operations.some((row) => row.id === id)),
    "Explicit unique current cooking operation IDs required",
  );
  return operations
    .filter((row) => selected.includes(row.id))
    .map((row) => row.id);
}
function plan(selected) {
  const last = operations.findLastIndex((row) => selected.includes(row.id));
  return operations
    .slice(0, last + 1)
    .map((row) => ({ id: row.id, measured: selected.includes(row.id) }));
}
function summarize(runs) {
  const grouped = new Map();
  for (const run of runs) {
    const key = [run.protocol, run.profile, run.operation].join("|");
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(run);
  }
  return [...grouped.values()].map((values) => {
    const first = values[0];
    const times = values.map((row) => row.milliseconds);
    const valid = times.every(Number.isFinite);
    const sorted = valid ? [...times].sort((a, b) => a - b) : [];
    const budget = operations.find((row) => row.id === first.operation).budget;
    const failedSamples = values.filter(
      (row) => row.status !== "passed",
    ).length;
    const medianMilliseconds = valid ? sorted[(sorted.length - 1) / 2] : null;
    const maxMilliseconds = valid ? sorted.at(-1) : null;
    return {
      protocol: first.protocol,
      profile: first.profile,
      operation: first.operation,
      samples: values.length,
      failedSamples,
      medianMilliseconds,
      maxMilliseconds,
      budget: { ...budget },
      withinBudget:
        values.length === repetitions &&
        !failedSamples &&
        valid &&
        medianMilliseconds <= budget.medianMilliseconds &&
        maxMilliseconds <= budget.maximumMilliseconds,
    };
  });
}
function coverage(report) {
  const expected = new Set(
    protocols.flatMap((protocol) =>
      profiles.flatMap((profile) =>
        report.methodology.measuredOperations.map((operation) =>
          [protocol, profile, operation].join("|"),
        ),
      ),
    ),
  );
  const seen = new Map();
  assert.equal(
    report.runs.length,
    expected.size * repetitions,
    "All attempted samples are retained",
  );
  for (const run of report.runs) {
    const key = [run.protocol, run.profile, run.operation].join("|");
    assert(expected.has(key));
    assert(
      Number.isInteger(run.repetition) &&
        run.repetition >= 1 &&
        run.repetition <= repetitions,
    );
    assert(["passed", "failed"].includes(run.status));
    if (!seen.has(key)) {
      seen.set(key, new Set());
    }
    assert(!seen.get(key).has(run.repetition));
    seen.get(key).add(run.repetition);
    if (run.status === "passed") {
      assert(Number.isFinite(run.milliseconds) && run.milliseconds > 0);
      assert.equal(run.activeKind, "cooking");
      assert.deepEqual(run.observedViewport, {
        ...viewport,
        devicePixelRatio: 1,
        visualScale: 1,
      });
    }
  }
  assert.equal(seen.size, expected.size);
  for (const values of seen.values()) {
    assert.equal(values.size, repetitions);
  }
  assert.deepEqual(
    report.summaries,
    summarize(report.runs),
    "No failed attempts are removed or replaced while summarizing",
  );
  return {
    groups: expected.size,
    samples: report.runs.length,
    repetitions,
    failedSamples: report.runs.filter((row) => row.status === "failed").length,
    budgetGroupsPassed: report.summaries.filter((row) => row.withinBudget)
      .length,
  };
}
function parseArgs(argv) {
  const args = {};
  for (let n = 0; n < argv.length; n += 2) {
    assert(
      argv[n]?.startsWith("--") && argv[n + 1] && !argv[n + 1].startsWith("--"),
    );
    const key = argv[n].slice(2);
    assert(
      [
        "candidate",
        "output",
        "temp",
        "playwright",
        "chrome",
        "operations",
        "batch",
      ].includes(key),
      "Unknown performance argument " + key,
    );
    assert(!Object.hasOwn(args, key));
    args[key] = argv[n + 1];
  }
  for (const key of ["candidate", "output", "temp", "playwright", "chrome"]) {
    assert.equal(typeof args[key], "string", "--" + key + " required");
  }
  select(args.operations);
  return args;
}
async function painted(frame) {
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
}
async function settled(page, expected) {
  assert(
    expected &&
      ["fish", "cooking"].includes(expected.kind) &&
      typeof expected.view === "string" &&
      expected.hash === "#/" + expected.kind + "/" + expected.view,
    "A precise current page kind and route/view are required",
  );
  await page.waitForFunction(
    (expected) => {
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      const api = iframe?.contentWindow?.GuidePage;
      return (
        location.hash === expected.hash &&
        iframe?.dataset.guideFrameKind === expected.kind &&
        iframe.contentDocument?.documentElement.dataset.appKind ===
          expected.kind &&
        document.getElementById("app-loading")?.hidden &&
        api?.isActive() &&
        api.current().context.view === expected.view
      );
    },
    expected,
    { timeout: 60000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await frame.evaluate(() => document.fonts.ready);
  return frame;
}
async function route(page, hash) {
  const [kind, view] = hash.slice(2).split("/");
  await page.evaluate((hash) => (location.hash = hash), hash);
  return settled(page, { kind, view, hash });
}
function handlers(page, profile) {
  let firstFrame = null;
  let catalogueRows = null;
  const reset = async () => {
    let frame = await route(page, "#/cooking/pairing");
    await resetPairing(frame);
    frame = await route(page, "#/cooking/catalogue");
    await frame.locator("#cooking-reset").click();
    await resetSettings(frame, "cooking-catalogue-table");
    if (
      JSON.stringify(
        await frame.evaluate(
          () => window.GuidePage.current().preferences.sorts.catalogue,
        ),
      ) !== JSON.stringify(["name", 1])
    ) {
      await frame
        .locator(
          "#cooking-catalogue-table th[data-column-id=name] .sort-button",
        )
        .click();
    }
    await painted(frame);
    return frame;
  };
  return {
    "first-entry": {
      async prepare() {
        assert.equal(
          await page.locator('iframe[data-guide-frame-kind="cooking"]').count(),
          0,
        );
        return {};
      },
      async action() {
        await page.locator('[data-domain="cooking"]').click();
        const frame = await settled(page, {
          kind: "cooking",
          view: "catalogue",
          hash: "#/cooking/catalogue",
        });
        assert(await frame.locator("#cooking-catalogue").isVisible());
        assert(
          (await frame.locator("#cooking-catalogue-table tbody tr").count()) >
            0,
        );
        await frame.evaluate(
          () =>
            (window.__cookingPerformanceFirstRow = document.querySelector(
              "#cooking-catalogue-table tbody tr",
            )),
        );
        firstFrame = frame;
        return { frame, evidence: { newCookingFrame: true } };
      },
    },
    "cached-return": {
      async prepare() {
        await route(page, "#/fish/prices");
        return {};
      },
      async action() {
        await page.locator('[data-domain="cooking"]').click();
        const frame = await settled(page, {
          kind: "cooking",
          view: "catalogue",
          hash: "#/cooking/catalogue",
        });
        assert.equal(frame, firstFrame);
        assert(
          await frame.evaluate(
            () =>
              document.querySelector("#cooking-catalogue-table tbody tr") ===
              window.__cookingPerformanceFirstRow,
          ),
        );
        return { frame, evidence: { sameFrame: true, sameRow: true } };
      },
    },
    "filter-restore": {
      async prepare() {
        const frame = await reset();
        catalogueRows = await frame
          .locator("#cooking-catalogue-table tbody tr")
          .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
        await frame
          .locator("#cooking-search")
          .fill("__cooking_performance_empty__");
        assert.equal(
          await frame.locator("#cooking-catalogue-table tbody tr").count(),
          0,
        );
        return { frame };
      },
      async action({ frame }) {
        await frame.locator("#cooking-search").fill("");
        await frame.waitForFunction(
          () => window.GuidePage.current().preferences.filters.search === "",
        );
        assert.deepEqual(
          await frame
            .locator("#cooking-catalogue-table tbody tr")
            .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
          catalogueRows,
        );
        return {
          frame,
          evidence: { restoredFirstPageRows: catalogueRows.length },
        };
      },
    },
    "raw-sort": {
      async prepare() {
        const frame = await reset();
        const maximum = await frame.evaluate(() => {
          const c = window.GuidePage.current();
          const rows = window.GuidePage.application().project(
            c.preferences,
            c.conditions,
          ).rows;
          return Math.max(
            ...rows.map((row) => row.price).filter((value) => value !== null),
          );
        });
        return { frame, maximum };
      },
      async action({ frame, maximum }) {
        await frame
          .locator(
            '#cooking-catalogue-table th[data-column-id="price"] .sort-button',
          )
          .click();
        assert.deepEqual(
          await frame.evaluate(
            () => window.GuidePage.current().preferences.sorts.catalogue,
          ),
          ["price", -1],
        );
        const values = await frame
          .locator('#cooking-catalogue-table tbody tr [data-column-id="price"]')
          .evaluateAll((cells) =>
            cells.map((cell) =>
              cell.dataset.sortValue === ""
                ? null
                : Number(cell.dataset.sortValue),
            ),
          );
        assert.equal(values[0], maximum);
        for (let n = 1; n < values.length; n++) {
          if (values[n] !== null) {
            assert(values[n - 1] !== null && values[n] <= values[n - 1]);
          }
        }
        return {
          frame,
          evidence: { firstRawPrice: values[0], visibleRows: values.length },
        };
      },
    },
    "recipe-detail": {
      async prepare() {
        await reset();
        const frame = await route(page, "#/cooking/catalogue");
        const expected = await frame.evaluate(() => {
          const data = JSON.parse(
            document.getElementById("cooking-data").textContent,
          );
          const recipe = data.recipes.find(
            (recipe) => recipe.outputItemId === "(O)226",
          );
          const item = data.items.find((item) => item.id === "(O)226");
          const variant = item.variants.find(
            (variant) =>
              variant.qualityId === "0" &&
              recipe.variantIds.includes(variant.id),
          );
          if (!variant) {
            throw Error(
              "Native Spicy Eel normal production variant is required",
            );
          }
          return {
            recipeId: recipe.id,
            itemId: item.id,
            variantId: variant.id,
            recordId:
              "cooking-variant:" + JSON.stringify([item.id, variant.id]),
            name: variant.name || item.name,
            ingredients: recipe.ingredients.map((row) => ({
              label: row.label,
              count: row.count,
              candidateIds: row.candidateItemIds,
            })),
          };
        });
        await frame.locator("#cooking-search").fill(expected.name);
        const row = frame.locator(
          "#cooking-catalogue-table tr[data-record-id=" +
            JSON.stringify(expected.recordId) +
            "]",
        );
        assert.equal(await row.count(), 1);
        assert.equal(await row.getAttribute("data-item-id"), expected.itemId);
        assert.equal(
          await row.getAttribute("data-variant-id"),
          expected.variantId,
        );
        return { frame, expected };
      },
      async action({ frame, expected }) {
        await frame
          .locator(
            "#cooking-catalogue-table tr[data-record-id=" +
              JSON.stringify(expected.recordId) +
              "] .cooking-item-button",
          )
          .click();
        await Item.ready(frame, expected.itemId, expected.variantId);
        assert.equal(
          await Item.modal(frame).locator("[data-item-variant]").inputValue(),
          expected.variantId,
        );
        const recipe = Item.section(
          frame,
          "cooking:cooking-recipe:" + expected.recipeId,
        );
        assert.equal(await recipe.count(), 1);
        assert.equal(await recipe.locator("details,summary").count(), 0);
        const ingredients = recipe.locator("tbody tr");
        assert.equal(await ingredients.count(), expected.ingredients.length);
        for (let index = 0; index < expected.ingredients.length; index++) {
          const ingredient = ingredients.nth(index);
          const native = expected.ingredients[index];
          assert(await ingredient.isVisible());
          assert.equal(
            await ingredient.locator("td").nth(0).textContent(),
            native.label,
          );
          assert.equal(
            await ingredient.locator("td").nth(2).textContent(),
            String(native.count),
          );
          for (const id of native.candidateIds) {
            assert(
              await recipe
                .locator(
                  "[data-item-link-kind=item][data-item-link-id=" +
                    JSON.stringify(id) +
                    "]",
                )
                .count(),
            );
          }
        }
        return {
          frame: frame.page(),
          evidence: {
            methodId: "shared-item-facets-v2",
            recipeId: expected.recipeId,
            itemId: expected.itemId,
            variantId: expected.variantId,
            recordId: expected.recordId,
            configuredIngredientLabels: expected.ingredients.length,
            directlyVisibleIngredients: expected.ingredients.length,
          },
        };
      },
    },
    "goal-combination": {
      async prepare() {
        await reset();
        const frame = await route(page, "#/cooking/pairing");
        await targetDraft(frame, ["Speed"], { Speed: 1 });
        const preferences = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        assert.deepEqual(
          preferences.pairing.attributeIds,
          [],
          "Preparation leaves the target selection as an unapplied dialog draft",
        );
        assert.deepEqual(preferences.pairing.attributeWeights, {});
        assert.deepEqual(preferences.pairing.excludedItemIds, []);
        assert.deepEqual(preferences.pairing.excludedVariantIds, []);
        return { frame, maximum: profile === "vanilla" ? 2 : 11 };
      },
      async action({ frame, maximum }) {
        await frame.locator("#cooking-pair-config-apply").click();
        await frame.waitForFunction(
          () =>
            window.GuidePage.queries.current("combinations").status ===
              "complete" &&
            document.querySelector("#cooking-pairingCandidates-table tbody tr"),
        );
        const preferences = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        assert.deepEqual(preferences.pairing.attributeIds, ["Speed"]);
        assert.deepEqual(preferences.pairing.attributeWeights, { Speed: 1 });
        const candidates = await frame
          .locator("#cooking-pairingCandidates-table tbody tr")
          .evaluateAll((rows) =>
            rows.map((row) => {
              const value = (id) =>
                Number(
                  [...row.cells].find((cell) => cell.dataset.columnId === id)
                    .dataset.sortValue,
                );
              return {
                speed: value("attr:Speed"),
                score: value("weightedScore"),
              };
            }),
          );
        assert(
          candidates.length &&
            candidates.every((row) => row.speed > 0 && row.score === row.speed),
        );
        assert.equal(Math.max(...candidates.map((row) => row.speed)), maximum);
        for (let index = 1; index < candidates.length; index++) {
          assert(candidates[index - 1].score >= candidates[index].score);
        }
        return {
          frame,
          evidence: {
            attributeIds: ["Speed"],
            attributeWeights: { Speed: 1 },
            maximum,
            firstPageCandidates: candidates.length,
            weightedScoreRaw: true,
            matchingScope: "all positive Speed matches; real table pagination",
            applyStartsCalculation: true,
          },
        };
      },
    },
  };
}
async function main(argv = process.argv.slice(2)) {
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const http = require("node:http");
  const { pathToFileURL } = require("node:url");
  const { readHandbook } = require("../helpers/read-handbook.cjs");
  const { listenHttp } = require("../helpers/listen-http.cjs");
  const args = parseArgs(argv);
  const selected = select(args.operations);
  const execution = plan(selected);
  assert.equal(process.platform, "win32");
  const candidate = path.resolve(args.candidate);
  const output = path.resolve(args.output);
  const temp = path.resolve(args.temp);
  const bytes = fs.readFileSync(candidate);
  const book = readHandbook(candidate);
  const packs = book.profiles.modded.contentPacks.map((row) => row.id);
  const { chromium } = require(path.resolve(args.playwright));
  fs.mkdirSync(output, { recursive: true });
  fs.mkdirSync(temp, { recursive: true });
  const report = {
    schemaVersion: 1,
    batch: args.batch || "cooking-initial",
    status: "running",
    startedAt: new Date().toISOString(),
    artifact: { path: candidate, bytes: bytes.length },
    environment: {
      platform: process.platform,
      os: os.release(),
      cpu: os.cpus()[0]?.model,
      logicalCpus: os.cpus().length,
      totalMemoryBytes: os.totalmem(),
      node: process.version,
      playwright: require(
        path.join(path.resolve(args.playwright), "package.json"),
      ).version,
      chromeExecutable: path.resolve(args.chrome),
      mode: "headless",
      deviceScaleFactor: 1,
      pageScaleFactor: 1,
      viewport: { ...viewport },
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    },
    methodology: {
      operationMethodIds: { "recipe-detail": "shared-item-facets-v2" },
      changedMethod:
        "Recipe detail now waits for the shared cross-domain item host and " +
        "top-level paint; historical local-dialog recipe timings are not " +
        "equivalent.",
      profiles,
      protocols,
      repetitions,
      operations,
      measuredOperations: selected,
      executionPlan: execution,
      context:
        "Fresh isolated browser context per profile/protocol/repetition; same " +
        "canonical operation sequence. Shell fish entry and every operation " +
        "preparation are outside timing; OS caches are not flushed.",
      timer:
        "Top-level performance.now immediately before the real UI click/fill; " +
        "includes automation dispatch and structured completion wait, then two " +
        "child animation frames. This measures end-to-end UI latency, not " +
        "model CPU.",
      completion:
        "Actual candidate only. Before treating navigation as complete, " +
        "require the requested outer hash, visible iframe page kind, active " +
        "GuidePage and exact context.view; an old active fish page cannot " +
        "settle a cooking click. Check precise operation contracts, native IDs " +
        "and current preferences; no product wrapping, source overlay, omitted " +
        "failures or sleep-based completion.",
      budgetIdentity:
        "Initial cooking-only budgets fixed before the first measurement. " +
        "Existing domain baselines and budgets stay unchanged.",
    },
    runs: [],
    preparations: [],
    summaries: [],
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  const save = () =>
    fs.writeFileSync(
      path.join(output, "cooking-performance.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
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
  let browser;
  try {
    await listenHttp(server);
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
      args: ["--force-device-scale-factor=1"],
    });
    report.environment.chrome = browser.version();
    const urls = {
      file: pathToFileURL(candidate).href,
      http: "http://127.0.0.1:" + server.address().port + "/index.html",
    };
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (let repetition = 1; repetition <= repetitions; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport: { ...viewport },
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
                  events: { susan: profile === "modded_susan" },
                  assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
                }),
              );
            },
            { profile, packs },
          );
          const page = await context.newPage();
          page.setDefaultTimeout(20000);
          page.on("pageerror", (error) =>
            report.pageErrors.push({ ...identity, error: error.message }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.consoleErrors.push({ ...identity, text: message.text() });
            }
          });
          page.on("requestfailed", (request) =>
            report.failedRequests.push({
              ...identity,
              url: request.url(),
              error: request.failure()?.errorText,
            }),
          );
          let prerequisite = null;
          const completed = new Set();
          function failed(operation, error, milliseconds = null) {
            const run = {
              ...identity,
              operation: operation.id,
              status: "failed",
              error,
            };
            (operation.measured ? report.runs : report.preparations).push(
              operation.measured ? { ...run, milliseconds } : run,
            );
            completed.add(operation.id);
          }
          try {
            await page.goto(urls[protocol] + "#/fish/prices", {
              waitUntil: "domcontentloaded",
              timeout: 60000,
            });
            await settled(page, {
              kind: "fish",
              view: "prices",
              hash: "#/fish/prices",
            });
            assert.equal(
              await page
                .locator("#app-content iframe:not([hidden])")
                .getAttribute("id"),
              "frame-" +
                (profile === "vanilla" ? "vanilla" : "modded") +
                "-fish",
            );
            const actions = handlers(page, profile);
            for (const operation of execution) {
              if (prerequisite) {
                failed(
                  operation,
                  "A prior required operation failed: " + prerequisite,
                );
                continue;
              }
              let start = null;
              try {
                const prepared = await actions[operation.id].prepare();
                if (operation.measured) {
                  start = await page.evaluate(() => performance.now());
                }
                const result = await actions[operation.id].action(prepared);
                await painted(result.frame);
                if (operation.measured) {
                  const observed = await page.evaluate((start) => {
                    const frame = document.querySelector(
                      "#app-content iframe:not([hidden])",
                    );
                    return {
                      milliseconds: performance.now() - start,
                      activeKind:
                        frame?.contentDocument?.documentElement.dataset.appKind,
                      activeView:
                        frame?.contentWindow?.GuidePage?.current().context.view,
                      activeHash: location.hash,
                      observedViewport: {
                        width: innerWidth,
                        height: innerHeight,
                        devicePixelRatio,
                        visualScale: visualViewport.scale,
                      },
                    };
                  }, start);
                  assert.equal(observed.activeKind, "cooking");
                  const expectedView =
                    operation.id === "goal-combination"
                      ? "pairing"
                      : "catalogue";
                  assert.equal(observed.activeView, expectedView);
                  assert.equal(
                    observed.activeHash,
                    "#/cooking/" + expectedView,
                  );
                  assert.deepEqual(observed.observedViewport, {
                    ...viewport,
                    devicePixelRatio: 1,
                    visualScale: 1,
                  });
                  report.runs.push({
                    ...identity,
                    operation: operation.id,
                    status: "passed",
                    ...observed,
                    evidence: result.evidence,
                  });
                } else {
                  report.preparations.push({
                    ...identity,
                    operation: operation.id,
                    status: "passed",
                  });
                }
                completed.add(operation.id);
              } catch (error) {
                const elapsed =
                  start === null
                    ? null
                    : await page
                        .evaluate((start) => performance.now() - start, start)
                        .catch(() => null);
                failed(operation, error.stack, elapsed);
                prerequisite = operation.id;
              }
            }
          } catch (error) {
            for (const operation of execution) {
              if (!completed.has(operation.id)) {
                failed(operation, error.stack);
              }
            }
          } finally {
            await context.close();
            save();
          }
        }
      }
    }
  } catch (error) {
    report.fatalError = error.stack;
  } finally {
    if (browser) {
      await browser.close();
    }
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
  report.summaries = summarize(report.runs);
  try {
    report.coverage = coverage(report);
  } catch (error) {
    report.coverageError = error.stack;
  }
  report.finishedAt = new Date().toISOString();
  report.status =
    report.fatalError ||
    report.coverageError ||
    report.runs.some((row) => row.status !== "passed") ||
    report.preparations.some((row) => row.status !== "passed") ||
    report.summaries.some((row) => !row.withinBudget) ||
    report.pageErrors.length ||
    report.consoleErrors.length ||
    report.failedRequests.length
      ? "failed"
      : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      coverage: report.coverage,
      budgetFailures: report.summaries.filter((row) => !row.withinBudget)
        .length,
    }),
  );
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
  return report;
}
module.exports = { operations, select, plan, summarize, coverage, parseArgs };
if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
