/* Explicit actual-artifact interaction baseline. Navigation remains p0's concern.
 * --candidate --output --temp --playwright --chrome; --diagnostic true is one
 * file/vanilla repetition and can never stand in for the normal 66/330 baseline.
 * --operations id,id selects measured operations, preserving their original
 * preceding actions as untimed setup in the same context and canonical order.
 * Requiring this module exposes only pure coverage/summary contracts.
 */
"use strict";
const assert = require("node:assert/strict");
const operations = Object.freeze(
  [
    [
      "planting-filter-restore",
      "planting",
      "Clear the spring all-crops search after a verified empty result",
      "Current crops search is empty; the complete original visible plant-ID sequence is restored",
      "season-spring;data-plant-id=472",
    ],
    [
      "processing-filter-restore",
      "processing",
      "Clear the spring comparison search after a verified empty result",
      "Current processing search is empty; all original crop keys are restored; route HTML stays inert",
      "priority-spring;processing-matrix;data-planting-id",
    ],
    [
      "sites-weather-recompute",
      "fish",
      "Change the full-range spring site weather from dry to rain",
      "Current sites query is rain; the actual site table is replaced and contains captured site identities",
      "site-weather;fishing-sites-table;data-site-id",
    ],
    [
      "animal-building-restore",
      "animals",
      "Change product building from Coop to all",
      "Current house filter is all; the complete original product-record sequence is restored",
      "house;product-table;data-record-id",
    ],
    [
      "processing-numeric-sort",
      "processing",
      "Click the raw-value comparison header from its registered initial sort",
      "Raw aria-sort is descending; all numeric raw values are monotonic and crop-key membership is unchanged",
      "priority-spring;data-column-id=raw;data-sort-value",
    ],
    [
      "processing-device-detail-first",
      "processing",
      "From a never-loaded spring route body, click routes and the fixed Keg acquisition button",
      "Spring route rows are actually loaded; device 12 dialog contains the captured Keg acquisition paragraphs",
      "priority-route-priority-spring;data-device=12;device-acquisition-dialog",
    ],
    [
      "processing-device-detail-reopen",
      "processing",
      "Reopen the same fixed device dialog after closing it",
      "The same frame, route row and dialog objects are retained; captured device 12 paragraphs are shown",
      "frame-<scene>-processing;data-device=12;device-acquisition-dialog",
    ],
    [
      "planting-profession-recompute",
      "planting",
      "With farming parent 1 selected, select level-10 profession 5",
      "Current shell/child revisions match; seed 472 maturity changes 4 to 3 and harvests 6 to 9",
      "app-profession-picker;farming/10=5;data-plant-id=472",
    ],
    [
      "processing-profession-recompute",
      "processing",
      "With farming parent 1 selected, select level-10 profession 4",
      "Current shell/child revisions match; seed 472 device 15 recipe sale changes 120 to 168",
      "app-profession-picker;farming/10=4;data-planting-id=472;data-machine=15",
    ],
    [
      "fish-profession-recompute",
      "fish",
      "With fishing parent 6 selected, select level-10 profession 8",
      "Current shell/child revisions match; fish 698 normal price changes 250 to 300",
      "app-profession-picker;fishing/10=8;data-fish-id=698",
    ],
    [
      "animal-event-recompute",
      "animals",
      "With 28-day normal-quality public animal conditions, enable goldenCracker",
      "Current shell/child revisions match; White Chicken units change 28 to 56 while Pig remains 84",
      "app-event-picker;goldenCracker;White Chicken;Pig",
    ],
  ].map(([id, kind, start, completion, stableIds]) =>
    Object.freeze({ id, kind, start, completion, stableIds }),
  ),
);
const viewport = Object.freeze({ width: 1366, height: 768 });
function selection(diagnostic = false, operationIds = null) {
  assert.equal(typeof diagnostic, "boolean");
  const result = {
    diagnosticOnly: diagnostic,
    protocols: diagnostic ? ["file"] : ["file", "http"],
    profiles: diagnostic ? ["vanilla"] : ["vanilla", "modded", "modded_susan"],
    viewport: { ...viewport },
    repetitions: diagnostic ? 1 : 5,
  };
  if (operationIds !== null) {
    assert(
      !diagnostic,
      "Diagnostic scope cannot be combined with an operation subset",
    );
    assert(
      Array.isArray(operationIds) && operationIds.length > 0,
      "Explicit nonempty operation IDs required",
    );
    assert.equal(
      new Set(operationIds).size,
      operationIds.length,
      "No duplicate operation IDs",
    );
    assert(
      operationIds.every((id) => operations.some((op) => op.id === id)),
      "Only registered interaction IDs are supported",
    );
    result.operationIds = operations
      .filter((op) => operationIds.includes(op.id))
      .map((op) => op.id);
  }
  return result;
}
function executionPlan(selected) {
  const canonical = selection(
    selected.diagnosticOnly,
    selected.operationIds ?? null,
  );
  assert.deepEqual(
    selected,
    canonical,
    "Only explicit full, affected-operation or diagnostic scope is supported",
  );
  const measured = selected.operationIds ?? operations.map((op) => op.id);
  const last = operations.findLastIndex((op) => measured.includes(op.id));
  return operations
    .slice(0, last + 1)
    .map((op) => ({ operation: op.id, measured: measured.includes(op.id) }));
}
function expectedKeys(selected) {
  const measured = new Set(
    executionPlan(selected)
      .filter((step) => step.measured)
      .map((step) => step.operation),
  );
  return new Set(
    selected.protocols.flatMap((protocol) =>
      selected.profiles.flatMap((profile) =>
        operations
          .filter((op) => measured.has(op.id))
          .map((op) =>
            [protocol, "1366x768", profile, op.kind, op.id].join("|"),
          ),
      ),
    ),
  );
}
const key = (run) =>
  [run.protocol, run.viewport, run.profile, run.kind, run.operation].join("|");
function summarize(runs) {
  const groups = new Map();
  for (const run of runs) {
    const id = key(run);
    if (!groups.has(id)) {
      groups.set(id, []);
    }
    groups.get(id).push(run);
  }
  return [...groups.values()].map((values) => {
    const first = values[0];
    const times = values
      .map((value) => value.milliseconds)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const valid = times.length === values.length;
    return {
      protocol: first.protocol,
      viewport: first.viewport,
      profile: first.profile,
      kind: first.kind,
      operation: first.operation,
      samples: values.length,
      failedSamples: values.filter((value) => value.status !== "passed").length,
      medianMilliseconds: valid
        ? times.length % 2
          ? times[(times.length - 1) / 2]
          : (times[times.length / 2 - 1] + times[times.length / 2]) / 2
        : null,
      maxMilliseconds: valid ? times.at(-1) : null,
      minMilliseconds: valid ? times[0] : null,
    };
  });
}
function validateCoverage(report) {
  const selected = report.methodology.selection;
  const expected = expectedKeys(selected);
  const seen = new Map();
  assert.equal(
    report.methodology.diagnosticOnly,
    selected.diagnosticOnly,
    "Diagnostic identity must be explicit",
  );
  assert.deepEqual(
    report.methodology.operations,
    operations,
    "Every operation keeps its precise recorded starting and completion contract",
  );
  assert.equal(
    report.runs.length,
    expected.size * selected.repetitions,
    "All attempted samples, including failures, must remain in coverage",
  );
  for (const run of report.runs) {
    const identity = key(run);
    assert(expected.has(identity), "Known complete group identity");
    assert(
      Number.isInteger(run.repetition) &&
        run.repetition >= 1 &&
        run.repetition <= selected.repetitions,
      "Declared repetition",
    );
    if (!seen.has(identity)) {
      seen.set(identity, new Set());
    }
    assert(
      !seen.get(identity).has(run.repetition),
      "No repeated group/repetition",
    );
    seen.get(identity).add(run.repetition);
    assert(
      ["passed", "failed"].includes(run.status),
      "Every attempted sample has an explicit outcome",
    );
    if (run.status === "passed") {
      assert(
        Number.isFinite(run.milliseconds) && run.milliseconds > 0,
        "A passed sample has a real positive elapsed time",
      );
      assert.equal(
        run.activeKind,
        run.kind,
        "Observed active domain matches the operation",
      );
      assert.deepEqual(
        run.observedViewport,
        { ...viewport, devicePixelRatio: 1, visualScale: 1 },
        "Real fixed viewport and scale",
      );
    }
  }
  assert.equal(seen.size, expected.size, "Every declared group exists");
  for (const repetitions of seen.values()) {
    assert.equal(repetitions.size, selected.repetitions);
  }
  const plan = executionPlan(selected);
  const preparations = report.preparations || [];
  const expectedPreparations = [];
  const expectedRuns = [];
  for (const protocol of selected.protocols) {
    for (const profile of selected.profiles) {
      for (
        let repetition = 1;
        repetition <= selected.repetitions;
        repetition++
      ) {
        for (const step of plan) {
          const op = operations.find((op) => op.id === step.operation);
          const identity = {
            protocol,
            profile,
            viewport: "1366x768",
            repetition,
            kind: op.kind,
            operation: op.id,
          };
          (step.measured ? expectedRuns : expectedPreparations).push(identity);
        }
      }
    }
  }
  const identity = (run) =>
    Object.fromEntries(
      [
        "protocol",
        "profile",
        "viewport",
        "repetition",
        "kind",
        "operation",
      ].map((field) => [field, run[field]]),
    );
  assert.deepEqual(
    report.runs.map(identity),
    expectedRuns,
    "Measured actions retain their canonical context order",
  );
  assert.deepEqual(
    preparations.map(identity),
    expectedPreparations,
    "Every original predecessor runs as explicit untimed setup",
  );
  for (const setup of preparations) {
    assert(
      ["passed", "failed"].includes(setup.status),
      "Preparation has an explicit outcome",
    );
    assert(
      !Object.hasOwn(setup, "milliseconds"),
      "Preparation is not a timed sample",
    );
  }
  if (selected.operationIds) {
    assert.deepEqual(
      report.operationExecution,
      { measuredOperations: selected.operationIds, sequence: plan },
      "Affected scope records exact measured and preparation order",
    );
  }
  assert.deepEqual(
    report.summaries,
    summarize(report.runs),
    "Summaries cover every attempted sample, without filtering failures or replacing quantiles",
  );
  const failedSamples = report.runs.filter(
    (run) => run.status === "failed",
  ).length;
  const failedPreparations = preparations.filter(
    (run) => run.status === "failed",
  ).length;
  return {
    status: failedSamples || failedPreparations ? "failed" : "passed",
    diagnosticOnly: selected.diagnosticOnly,
    expectedGroups: expected.size,
    samplesPerGroup: selected.repetitions,
    sampleCount: report.runs.length,
    failedSamples,
    preparationCount: preparations.length,
    failedPreparations,
  };
}
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    assert(
      argv[i]?.startsWith("--") && argv[i + 1] && !argv[i + 1].startsWith("--"),
      "Explicit --name value arguments required",
    );
    const name = argv[i].slice(2);
    assert(
      [
        "candidate",
        "output",
        "temp",
        "playwright",
        "chrome",
        "diagnostic",
        "batch",
        "operations",
      ].includes(name),
      "Unknown CLI argument " + name,
    );
    assert(!Object.hasOwn(args, name), "Duplicate CLI argument " + name);
    args[name] = argv[i + 1];
  }
  for (const name of ["candidate", "output", "temp", "playwright", "chrome"]) {
    assert.equal(typeof args[name], "string", "--" + name + " required");
  }
  assert(
    args.diagnostic === undefined ||
      ["true", "false"].includes(args.diagnostic),
    "--diagnostic must be true or false",
  );
  selection(
    args.diagnostic === "true",
    args.operations === undefined ? null : args.operations.split(","),
  );
  return args;
}
async function main(argv = process.argv.slice(2)) {
  const { selectCropDevices } = require("../helpers/crop-devices.cjs");
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const http = require("node:http");
  const { pathToFileURL } = require("node:url");
  const { listenHttp } = require("../helpers/listen-http.cjs");
  const { readHandbook } = require("../helpers/read-handbook.cjs");
  const args = parseArgs(argv);
  const selected = selection(
    args.diagnostic === "true",
    args.operations === undefined ? null : args.operations.split(","),
  );
  const plan = executionPlan(selected);
  assert.equal(process.platform, "win32", "Windows Chrome only");
  const candidate = path.resolve(args.candidate);
  const output = path.resolve(args.output);
  const temp = path.resolve(args.temp);
  const bytes = fs.readFileSync(candidate);
  const book = readHandbook(candidate);
  const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
  const deviceExpected = {};
  for (const profile of selected.profiles) {
    const html = book.profiles[profile].pages.processing;
    const data = (id) => {
      const match = html.match(
        new RegExp(
          '<script id="' +
            id +
            '" type="application/json">([\\s\\S]*?)</script>',
        ),
      );
      assert(match, "Captured " + id + " is required");
      return JSON.parse(match[1]);
    };
    const catalogue = data("processing-catalogue-data");
    const acquisition = data("device-acquisition-data");
    for (const id of ["12", "15"]) {
      assert(
        catalogue.devices.some((device) => device.id === id && !device.chain),
        "Fixed real equipment " + id + " exists",
      );
    }
    assert(acquisition["12"] && typeof acquisition["12"].detail === "string");
    deviceExpected[profile] = {
      name: acquisition["12"].name,
      summary: acquisition["12"].summary,
      paragraphs: acquisition["12"].detail.split("\n").filter(Boolean),
    };
  }
  fs.mkdirSync(output, { recursive: true });
  fs.mkdirSync(temp, { recursive: true });
  const { chromium } = require(path.resolve(args.playwright));
  const report = {
    schemaVersion: 1,
    batch: args.batch || "current-interaction-before",
    startedAt: new Date().toISOString(),
    status: "running",
    artifact: {
      path: candidate,
      bytes: bytes.length,
      modifiedAt: fs.statSync(candidate).mtime.toISOString(),
    },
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
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
      viewport: { ...viewport },
    },
    methodology: {
      selection: selected,
      diagnosticOnly: selected.diagnosticOnly,
      repetitions: selected.repetitions,
      operations,
      conditionState:
        "Current schema only; all professions empty, events off except " +
        "declared Susan; coal=250, hay=50, dailyLuck=0. Explicit operation " +
        "preparation is outside timing.",
      context:
        "New isolated context per scenario repetition; same browser process; " +
        "fixed operation order; OS filesystem cache not flushed.",
      timer:
        "Top-level performance.now immediately before actual final UI action; " +
        "includes automation dispatch and result wait, then two child " +
        "animation frames; not model CPU or a replacement for p0 navigation.",
      completion:
        "Current structured preferences/conditions and actual stable-ID " +
        "rows/raw values must change and agree. No wrapped product functions, " +
        "source overlay, sleeps, inferred display identities or computed-CSS " +
        "dump.",
      scope:
        "Only the eleven recorded interactions; existing navigation, full " +
        "functional coverage, CSS and old cold-budget failures remain separate.",
      futureBudget: {
        minimumSamples: 5,
        medianLimit: "baseline median + max(50 ms, 25% of baseline median)",
        maximumLimit: "baseline maximum + max(100 ms, 50% of baseline maximum)",
      },
      baselineOnly: true,
    },
    runs: [],
    summaries: [],
    checks: [],
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  report.preparations = [];
  if (selected.operationIds) {
    report.operationExecution = {
      measuredOperations: selected.operationIds,
      sequence: plan,
    };
  }
  const save = () =>
    fs.writeFileSync(
      path.join(output, "chrome-interaction-performance.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  let browser;
  try {
    await listenHttp(server);
    const urls = {
      file: pathToFileURL(candidate).href,
      http: "http://127.0.0.1:" + server.address().port + "/index.html",
    };
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
      args: ["--force-device-scale-factor=1"],
    });
    report.environment.chrome = browser.version();
    for (const protocol of selected.protocols) {
      for (const profile of selected.profiles) {
        for (
          let repetition = 1;
          repetition <= selected.repetitions;
          repetition++
        ) {
          const identity = {
            protocol,
            profile,
            viewport: "1366x768",
            repetition,
          };
          const context = await browser.newContext({
            viewport: { ...viewport },
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
            reducedMotion: "no-preference",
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
          const completed = new Set();
          let prerequisiteFailure = null;
          const failedStep = (step, error, milliseconds = null) => {
            const op = operations.find((op) => op.id === step.operation);
            const failure = {
              ...identity,
              kind: op.kind,
              operation: op.id,
              status: "failed",
              error,
            };
            (step.measured ? report.runs : report.preparations).push(
              step.measured ? { ...failure, milliseconds } : failure,
            );
            completed.add(op.id);
          };
          try {
            await page.goto(urls[protocol] + "#/crops/planting/spring", {
              waitUntil: "domcontentloaded",
              timeout: 60000,
            });
            await settled(page);
            const handlers = createHandlers(
              page,
              profile,
              deviceExpected[profile],
            );
            for (const step of plan) {
              const op = operations.find((op) => op.id === step.operation);
              if (prerequisiteFailure) {
                failedStep(
                  step,
                  "Original operation predecessor failed: " +
                    prerequisiteFailure,
                );
                continue;
              }
              let started = null;
              try {
                const prepared = await handlers[op.id].prepare();
                if (step.measured) {
                  started = await page.evaluate(() => performance.now());
                }
                const evidence = await handlers[op.id].action(prepared);
                await paint(prepared.frame);
                if (!step.measured) {
                  report.preparations.push({
                    ...identity,
                    kind: op.kind,
                    operation: op.id,
                    status: "passed",
                  });
                  completed.add(op.id);
                  continue;
                }
                const observed = await page.evaluate((start) => {
                  const frame = document.querySelector(
                    "#app-content iframe:not([hidden])",
                  );
                  return {
                    milliseconds: performance.now() - start,
                    activeKind:
                      frame?.contentDocument?.documentElement.dataset.appKind,
                    observedViewport: {
                      width: innerWidth,
                      height: innerHeight,
                      devicePixelRatio,
                      visualScale: visualViewport.scale,
                    },
                    mountedFrames: document.querySelectorAll(
                      "#app-content iframe",
                    ).length,
                    activeFrameElements:
                      frame?.contentDocument?.querySelectorAll("*").length,
                  };
                }, started);
                assert.equal(observed.activeKind, op.kind);
                report.runs.push({
                  ...identity,
                  kind: op.kind,
                  operation: op.id,
                  status: "passed",
                  ...observed,
                  evidence,
                });
                completed.add(op.id);
              } catch (error) {
                const milliseconds =
                  started === null
                    ? null
                    : await page
                        .evaluate((start) => performance.now() - start, started)
                        .catch(() => null);
                failedStep(step, error.stack, milliseconds);
                prerequisiteFailure = op.id;
              }
            }
          } catch (error) {
            report.checks.push({
              ...identity,
              name: "scenario initialization",
              status: "failed",
              error: error.stack,
            });
            for (const step of plan) {
              if (!completed.has(step.operation)) {
                failedStep(step, error.stack);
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
    report.performanceCoverage = validateCoverage(report);
  } catch (error) {
    report.checks.push({
      name: "complete interaction coverage",
      status: "failed",
      error: error.stack,
    });
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    runs: report.runs.length,
    checksPassed: report.runs.filter((run) => run.status === "passed").length,
    checksFailed:
      report.runs.filter((run) => run.status === "failed").length +
      report.preparations.filter((run) => run.status === "failed").length +
      report.checks.filter((check) => check.status === "failed").length +
      (report.fatalError ? 1 : 0),
    preparations: report.preparations.length,
    preparationsFailed: report.preparations.filter(
      (run) => run.status === "failed",
    ).length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  const failed = [
    "checksFailed",
    "pageErrors",
    "consoleErrors",
    "failedRequests",
  ].some((name) => report.counts[name]);
  report.status = failed
    ? "baseline-recorded-with-failures"
    : selected.diagnosticOnly
      ? "diagnostic-recorded"
      : selected.operationIds
        ? "affected-operations-recorded"
        : "baseline-recorded";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      coverage: report.performanceCoverage,
    }),
  );
  if (failed) {
    process.exitCode = 1;
  }
  return report;
}
async function paint(frame) {
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      return (
        f &&
        document.getElementById("app-loading")?.hidden &&
        f.contentWindow?.GuidePage?.isActive()
      );
    },
    null,
    { timeout: 60000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await frame.evaluate(() => document.fonts.ready);
  await paint(frame);
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  const frame = await settled(page);
  assert.equal(await page.evaluate(() => location.hash), hash);
  return frame;
}
async function synchronized(page, frame) {
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      return (
        frame &&
        JSON.stringify(frame.contentWindow.GuidePage.current().conditions) ===
          JSON.stringify(window.GuideConditionRuntime.current())
      );
    },
    null,
    { timeout: 20000 },
  );
  assert(await frame.evaluate(() => window.GuidePage.isActive()));
}
async function openPicker(page, id) {
  const picker = page.locator("#" + id);
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  return picker;
}
async function profession(page, skill, parent, child = "") {
  const picker = await openPicker(page, "app-profession-picker");
  await picker
    .locator('[data-skill="' + skill + '"][data-tier="5"]')
    .selectOption(parent);
  if (parent) {
    await picker
      .locator('[data-skill="' + skill + '"][data-tier="10"]')
      .selectOption(child);
  }
  await page.keyboard.press("Escape");
  const frame = await settled(page);
  await synchronized(page, frame);
}
async function animalControl(frame, id, value) {
  const input = frame.locator("#" + id);
  const picker = await input.evaluate((node) => node.closest("details")?.id);
  if (picker && !(await input.isVisible())) {
    await frame.locator("#" + picker + " > summary").click();
  }
  if (await input.evaluate((node) => node.tagName === "SELECT")) {
    await input.selectOption(String(value));
  } else {
    await input.fill(String(value));
    await input.press("Tab");
  }
  if (picker) {
    await input.press("Escape");
  }
}
const cropTable = "#season-spring .season-list table";
const matrix = "#priority-spring .processing-matrix";
const plantIds = (frame) =>
  frame
    .locator(cropTable + " tbody tr")
    .evaluateAll((rows) =>
      rows.filter((row) => !row.hidden).map((row) => row.dataset.plantId),
    );
const matrixIds = (frame) =>
  frame
    .locator(matrix + " tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.cropKey));
const productIds = (frame) =>
  frame
    .locator("#product-table tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
const cropField = (frame, id) =>
  frame
    .locator(
      cropTable + ' tr[data-plant-id="472"] [data-column-id="' + id + '"]',
    )
    .getAttribute("data-sort-value")
    .then(Number);
const recipe = (frame) =>
  frame
    .locator(
      matrix +
        ' tr[data-planting-id="472"] td[data-machine="15"] .processing-matrix-recipe',
    )
    .first();
const animalUnits = (frame, id) =>
  frame
    .locator(
      '#animal-table tr[data-record-id="' +
        id +
        '"] [data-animal-field="units"]',
    )
    .getAttribute("data-sort-value")
    .then(Number);
function createHandlers(page, profile, device) {
  let detailFrame;
  let detailRow;
  let detailDialog;
  async function crops() {
    await page.keyboard.press("Escape");
    const frame = await route(page, "#/crops/planting/spring");
    await frame.locator('#season-spring button[data-panel="all"]').click();
    await frame
      .locator("#season-spring .season-list .planting-start-day")
      .selectOption("1");
    await frame
      .locator("#season-spring .season-list .planting-fertilizer")
      .selectOption("none");
    await selectCropDevices(frame, ["raw"]);
    await frame.locator("#season-spring .season-list .filter").fill("");
    return frame;
  }
  async function comparison() {
    await page.keyboard.press("Escape");
    const frame = await route(page, "#/processing/crops/spring");
    await frame
      .locator('#priority-spring [data-processing-view="compare"]')
      .click();
    const picker = frame.locator("#priority-spring .machine-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker.locator('[data-device-picker-action="all"]').click();
    await page.keyboard.press("Escape");
    await frame
      .locator("#priority-spring .priority-criterion")
      .selectOption("sale");
    await frame.locator("#priority-spring .priority-best-only").uncheck();
    await frame.locator("#priority-spring .priority-search").fill("");
    return frame;
  }
  async function deviceEvidence(frame) {
    const dialog = frame.locator("#device-acquisition-dialog");
    assert(await dialog.isVisible());
    assert.equal(
      await dialog.locator("h2").textContent(),
      device.name + "：获取与制作",
    );
    assert.equal(
      await dialog.locator("p.device-acquisition-summary").textContent(),
      device.summary,
    );
    assert.deepEqual(
      await dialog.locator(":scope>div>p").allTextContents(),
      device.paragraphs,
    );
    return { deviceId: "12", detailParagraphs: device.paragraphs.length };
  }
  return {
    "planting-filter-restore": {
      async prepare() {
        const frame = await crops();
        const ids = await plantIds(frame);
        assert(ids.includes("472") && ids.length > 1);
        await frame
          .locator("#season-spring .season-list .filter")
          .fill("__interaction_no_results__");
        assert.deepEqual(await plantIds(frame), []);
        return { frame, ids };
      },
      async action({ frame, ids }) {
        await frame.locator("#season-spring .season-list .filter").fill("");
        assert.equal(
          await frame.evaluate(
            () => window.GuidePage.current().preferences.groups.crops.search,
          ),
          "",
        );
        assert.deepEqual(await plantIds(frame), ids);
        return { rows: ids.length, seed: "472" };
      },
    },
    "processing-filter-restore": {
      async prepare() {
        const frame = await comparison();
        const ids = await matrixIds(frame);
        assert(ids.length > 1);
        await frame
          .locator("#priority-spring .priority-search")
          .fill("__interaction_no_results__");
        assert.deepEqual(await matrixIds(frame), []);
        assert.equal(
          await frame.locator("#priority-route-priority-spring").count(),
          1,
        );
        return { frame, ids };
      },
      async action({ frame, ids }) {
        await frame.locator("#priority-spring .priority-search").fill("");
        assert.equal(
          await frame.evaluate(
            () => window.GuidePage.current().preferences.filters.search,
          ),
          "",
        );
        assert.deepEqual(await matrixIds(frame), ids);
        assert.equal(
          await frame.locator("#priority-route-priority-spring").count(),
          1,
        );
        return { rows: ids.length, lazyRoutesUnparsed: true };
      },
    },
    "sites-weather-recompute": {
      async prepare() {
        const frame = await route(page, "#/fish/sites");
        if (!(await frame.locator("#site-depth").isVisible())) {
          await frame.locator("#site-more-conditions summary").click();
        }
        for (const [id, value] of [
          ["season", "spring"],
          ["day", "1"],
          ["start", "600"],
          ["end", "2600"],
          ["depth", "5"],
          ["weather", "dry"],
        ]) {
          const control = frame.locator("#site-" + id);
          if (await control.evaluate((node) => node.tagName === "SELECT")) {
            await control.selectOption(value);
          } else {
            await control.fill(value);
            await control.press("Tab");
          }
        }
        await page.keyboard.press("Escape");
        await frame.locator("#site-search").fill("");
        assert(
          (await frame
            .locator("#fishing-sites-table tbody tr[data-site-id]")
            .count()) > 0,
        );
        await frame.evaluate(
          () =>
            (window.__interactionDryTable = document.getElementById(
              "fishing-sites-table",
            )),
        );
        return { frame };
      },
      async action({ frame }) {
        await frame.locator("#site-weather").selectOption("rain");
        assert.equal(
          await frame.evaluate(
            () => window.GuidePage.current().preferences.groups.sites.weather,
          ),
          "rain",
        );
        assert(
          await frame.evaluate(
            () =>
              document.getElementById("fishing-sites-table") !==
              window.__interactionDryTable,
          ),
        );
        const rows = await frame
          .locator("#fishing-sites-table tbody tr[data-site-id]")
          .count();
        assert(rows > 0);
        return { weather: "rain", rows };
      },
    },
    "animal-building-restore": {
      async prepare() {
        const frame = await route(page, "#/animals/products");
        await frame.locator("#product-search").fill("");
        await frame.locator("#product-quality").selectOption("0");
        const picker = frame.locator("#animal-device-picker");
        if (!(await picker.evaluate((node) => node.open))) {
          await picker.locator("summary").click();
        }
        await picker.locator('[data-device-picker-action="all"]').click();
        await page.keyboard.press("Escape");
        await frame.locator("#house").selectOption("all");
        const ids = await productIds(frame);
        await frame.locator("#house").selectOption("Coop");
        assert((await productIds(frame)).length < ids.length);
        return { frame, ids };
      },
      async action({ frame, ids }) {
        await frame.locator("#house").selectOption("all");
        assert.equal(
          await frame.evaluate(
            () => window.GuidePage.current().preferences.filters.house,
          ),
          "all",
        );
        assert.deepEqual(await productIds(frame), ids);
        return { rows: ids.length, house: "all" };
      },
    },
    "processing-numeric-sort": {
      async prepare() {
        const frame = await comparison();
        const header = frame.locator(matrix + ' th[data-column-id="raw"]');
        if ((await header.getAttribute("aria-sort")) === "descending") {
          await header.locator(".sort-button").click();
        }
        const ids = await matrixIds(frame);
        return { frame, ids };
      },
      async action({ frame, ids }) {
        await frame
          .locator(matrix + ' th[data-column-id="raw"] .sort-button')
          .click();
        assert.equal(
          await frame
            .locator(matrix + ' th[data-column-id="raw"]')
            .getAttribute("aria-sort"),
          "descending",
        );
        const actual = await frame.locator(matrix).evaluate((table) => {
          const rows = [...table.tBodies[0].rows];
          const values = rows.map((row) =>
            Number(
              row.querySelector('[data-column-id="raw"]').dataset.sortValue,
            ),
          );
          return {
            ids: rows.map((row) => row.dataset.cropKey),
            ordered: values.every(
              (value, index) => index === 0 || values[index - 1] >= value,
            ),
          };
        });
        assert(actual.ordered);
        assert.deepEqual(actual.ids.slice().sort(), ids.slice().sort());
        return { rows: ids.length, rawNumericOrder: true };
      },
    },
    "processing-device-detail-first": {
      async prepare() {
        const frame = await comparison();
        assert.equal(
          await frame.locator("#priority-route-priority-spring").count(),
          1,
        );
        assert.equal(
          await frame
            .locator("#priority-spring table:not(.processing-matrix) tbody tr")
            .count(),
          0,
        );
        detailFrame = await page
          .locator("#frame-" + profile + "-processing")
          .elementHandle();
        return { frame };
      },
      async action({ frame }) {
        await frame
          .locator('#priority-spring [data-processing-view="routes"]')
          .click();
        assert.equal(
          await frame.locator("#priority-route-priority-spring").count(),
          0,
        );
        assert.equal(
          await frame
            .locator("#priority-spring table:not(.processing-matrix)")
            .getAttribute("data-route-rows-loaded"),
          "true",
        );
        const button = frame
          .locator(
            '#priority-spring .device-acquisition-link[data-device="12"]:visible',
          )
          .first();
        detailRow = await button.evaluateHandle((node) => node.closest("tr"));
        await button.click();
        detailDialog = await frame
          .locator("#device-acquisition-dialog")
          .elementHandle();
        return { ...(await deviceEvidence(frame)), firstLazyRoutes: true };
      },
    },
    "processing-device-detail-reopen": {
      async prepare() {
        const frame = await route(page, "#/processing/crops/spring");
        assert(
          detailFrame && detailRow && detailDialog,
          "The measured first visit must have really completed",
        );
        assert(
          await detailFrame.evaluate(
            (node) =>
              node ===
              document.querySelector("#app-content iframe:not([hidden])"),
          ),
        );
        await frame.locator("#device-acquisition-dialog > button").click();
        assert(await frame.locator("#device-acquisition-dialog").isHidden());
        return { frame };
      },
      async action({ frame }) {
        const button = frame
          .locator(
            '#priority-spring .device-acquisition-link[data-device="12"]:visible',
          )
          .first();
        assert(
          await button.evaluate(
            (node, row) => node.closest("tr") === row,
            detailRow,
          ),
        );
        await button.click();
        assert(
          await detailDialog.evaluate(
            (node) =>
              node === document.getElementById("device-acquisition-dialog"),
          ),
        );
        return { ...(await deviceEvidence(frame)), sameIframeAndRow: true };
      },
    },
    "planting-profession-recompute": {
      async prepare() {
        const frame = await crops();
        await profession(page, "farming", "1");
        assert.equal(await cropField(frame, "growth"), 4);
        assert.equal(await cropField(frame, "harvests"), 6);
        const picker = await openPicker(page, "app-profession-picker");
        return { frame, picker };
      },
      async action({ frame, picker }) {
        await picker
          .locator('[data-skill="farming"][data-tier="10"]')
          .selectOption("5");
        await synchronized(page, frame);
        assert.equal(await cropField(frame, "growth"), 3);
        assert.equal(await cropField(frame, "harvests"), 9);
        return { seed: "472", maturity: 3, harvests: 9 };
      },
    },
    "processing-profession-recompute": {
      async prepare() {
        const frame = await comparison();
        await profession(page, "farming", "1");
        assert.equal(
          Number(await recipe(frame).getAttribute("data-sale")),
          120,
        );
        return {
          frame,
          picker: await openPicker(page, "app-profession-picker"),
        };
      },
      async action({ frame, picker }) {
        await picker
          .locator('[data-skill="farming"][data-tier="10"]')
          .selectOption("4");
        await synchronized(page, frame);
        assert.equal(
          Number(await recipe(frame).getAttribute("data-sale")),
          168,
        );
        return { seed: "472", device: "15", sale: 168 };
      },
    },
    "fish-profession-recompute": {
      async prepare() {
        await page.keyboard.press("Escape");
        const frame = await route(page, "#/fish/prices");
        await frame.locator("#search").fill("");
        await profession(page, "fishing", "6");
        assert.equal(
          Number(
            await frame
              .locator(
                '#raw-fish-table tr[data-fish-id="698"] [data-column-id="price-normal"]',
              )
              .getAttribute("data-value"),
          ),
          250,
        );
        return {
          frame,
          picker: await openPicker(page, "app-profession-picker"),
        };
      },
      async action({ frame, picker }) {
        await picker
          .locator('[data-skill="fishing"][data-tier="10"]')
          .selectOption("8");
        await synchronized(page, frame);
        assert.equal(
          Number(
            await frame
              .locator(
                '#raw-fish-table tr[data-fish-id="698"] [data-column-id="price-normal"]',
              )
              .getAttribute("data-value"),
          ),
          300,
        );
        return { fishId: "698", normalPrice: 300 };
      },
    },
    "animal-event-recompute": {
      async prepare() {
        await page.keyboard.press("Escape");
        const frame = await route(page, "#/animals/farming");
        await profession(page, "farming", "");
        for (const [id, value] of [
          ["days", 28],
          ["friendship", 0],
          ["hayDays", 0],
          ["quality", "0"],
          ["season", "spring"],
          ["pigDays", 28],
          ["truffles", 3],
        ]) {
          await animalControl(frame, id, value);
        }
        await frame.locator("#house").selectOption("all");
        await frame.locator("#animal-search").fill("");
        assert.equal(await animalUnits(frame, "White Chicken"), 28);
        assert.equal(await animalUnits(frame, "Pig"), 84);
        const picker = await openPicker(page, "app-event-picker");
        assert.equal(
          await picker
            .locator('[data-guide-event="goldenCracker"]')
            .isChecked(),
          false,
        );
        return { frame, picker };
      },
      async action({ frame, picker }) {
        await picker.locator('[data-guide-event="goldenCracker"]').check();
        await synchronized(page, frame);
        assert.equal(await animalUnits(frame, "White Chicken"), 56);
        assert.equal(await animalUnits(frame, "Pig"), 84);
        return { chickenUnits: 56, pigUnits: 84 };
      },
    },
  };
}
module.exports = {
  operations,
  selection,
  executionPlan,
  summarize,
  validateCoverage,
  parseArgs,
  main,
};
if (require.main === module) {
  main().catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  });
}
