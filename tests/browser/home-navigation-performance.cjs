/* Home navigation batch: actual-artifact P0 navigation before/after.
 * Reuses the unchanged P0 timer, explicit crop deep link and UI navigation.
 * --phase before|after --candidate --output --temporary-root --playwright --chrome
 * Raw execution files stay under .build and are cleanup inputs, not retained evidence.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((all, item, i, items) => {
    if (item.startsWith("--")) {
      all.push([item.slice(2), items[i + 1]]);
    }
    return all;
  }, []),
);
for (const key of [
  "phase",
  "candidate",
  "output",
  "temporary-root",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
assert(["before", "after"].includes(args.phase), "phase is before or after");
assert(
  args.flow === undefined || ["navigation", "home"].includes(args.flow),
  "flow is navigation or home",
);
const output = path.resolve(args.output);
const temporary = path.resolve(args["temporary-root"]);
const rawOutput = path.join(temporary, "raw-" + args.phase);
fs.mkdirSync(output, { recursive: true });
function navigation() {
  const childArgs = [
    path.join(__dirname, "p0-baseline.cjs"),
    "--candidate",
    path.resolve(args.candidate),
    "--output",
    rawOutput,
    "--temporary-root",
    path.join(temporary, "chrome-" + args.phase),
    "--playwright",
    path.resolve(args.playwright),
    "--chrome",
    path.resolve(args.chrome),
    "--batch",
    "home-navigation-" + args.phase,
    "--performance-only",
    "--width",
    "1366",
    "--kinds",
    "planting,fish,animals,cooking",
    "--repetitions",
    "5",
  ];
  const executionStartedAt = new Date().toISOString();
  const started = Date.now();
  const child = spawnSync(process.execPath, childArgs, { stdio: "inherit" });
  const raw = JSON.parse(
    fs.readFileSync(path.join(rawOutput, "chrome-baseline.json"), "utf8"),
  );
  const { runs, screenshots, ...report } = raw;
  report.execution = {
    startedAt: executionStartedAt,
    finishedAt: new Date().toISOString(),
    elapsedMilliseconds: Date.now() - started,
    command: { executable: process.execPath, args: childArgs },
    exitCode: child.status,
  };
  report.scope =
    "Actual explicit #/crops/planting/spring deep link, five module " +
    "first/cached navigation; three profiles, file/HTTP, PC 1366x768, five " +
    "repetitions. New home loading is a separate flow and is not compared " +
    "to the former crop default.";
  report.retention =
    "Retain this compact summary and its before/after counterpart until " +
    "the next related accepted navigation batch replaces the pair. Raw " +
    "samples and browser directories under the declared temporary root are " +
    "temporary cleanup inputs.";
  report.budget = {
    source: "tests/performance/navigation-budget.json",
    minimumSamples: 5,
    medianLimit: "baseline median + max(50 ms, 25% of baseline median)",
    maximumLimit: "baseline maximum + max(100 ms, 50% of baseline maximum)",
    onExceed:
      "Investigate measurement conditions and repeat only the affected group " +
      "once; do not weaken thresholds or discard failures.",
  };
  if (args.phase === "after") {
    const baseline = JSON.parse(
      fs.readFileSync(
        path.join(output, "home-navigation-performance-before.json"),
        "utf8",
      ),
    );
    const key = (row) =>
      [row.protocol, row.viewport, row.profile, row.kind, row.operation].join(
        "|",
      );
    const before = new Map(baseline.summaries.map((row) => [key(row), row]));
    assert.deepEqual(
      report.environment,
      baseline.environment,
      "same complete environment",
    );
    assert.deepEqual(
      report.methodology,
      baseline.methodology,
      "same complete methodology",
    );
    assert.equal(
      before.size,
      report.summaries.length,
      "same complete selected coverage",
    );
    report.comparison = {
      before: {
        batch: baseline.batch,
        startedAt: baseline.startedAt,
        artifact: baseline.artifact,
      },
      sameEnvironment: true,
      sameMethodology: true,
      groups: report.summaries.map((row) => {
        const old = before.get(key(row));
        assert(old, "baseline group exists");
        const medianLimit =
          old.medianMilliseconds + Math.max(50, old.medianMilliseconds * 0.25);
        const maximumLimit =
          old.maxMilliseconds + Math.max(100, old.maxMilliseconds * 0.5);
        return {
          identity: key(row),
          beforeMedianMilliseconds: old.medianMilliseconds,
          afterMedianMilliseconds: row.medianMilliseconds,
          medianLimitMilliseconds: medianLimit,
          beforeMaximumMilliseconds: old.maxMilliseconds,
          afterMaximumMilliseconds: row.maxMilliseconds,
          maximumLimitMilliseconds: maximumLimit,
          passed:
            row.medianMilliseconds <= medianLimit &&
            row.maxMilliseconds <= maximumLimit,
        };
      }),
    };
    report.comparison.failedGroups = report.comparison.groups.filter(
      (row) => !row.passed,
    ).length;
  }
  fs.writeFileSync(
    path.join(output, "home-navigation-performance-" + args.phase + ".json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      phase: args.phase,
      status: report.status,
      coverage: report.performanceCoverage,
      elapsedMilliseconds: report.execution.elapsedMilliseconds,
      failedBudgetGroups: report.comparison?.failedGroups || 0,
    }),
  );
  if (child.status !== 0 || report.comparison?.failedGroups) {
    process.exitCode = 1;
  }
}
async function home() {
  assert.equal(
    args.phase,
    "after",
    "new home flow has no former-product baseline",
  );
  const os = require("node:os");
  const http = require("node:http");
  const { pathToFileURL } = require("node:url");
  const { listenHttp } = require("../helpers/listen-http.cjs");
  const candidate = path.resolve(args.candidate);
  const bytes = fs.readFileSync(candidate);
  const payload = JSON.parse(
    bytes
      .toString("utf8")
      .match(
        /<script id="app-payload" type="application\/json">([\s\S]*?)<\/script>/,
      )[1],
  );
  assert.deepEqual(Object.keys(payload).sort(), [
    "definitions",
    "pieces",
    "profiles",
  ]);
  const profiles = ["vanilla", "modded", "modded_susan"];
  const protocols = ["file", "http"];
  const domains = [
    "crops",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ];
  const repetitions = 5;
  const viewport = { width: 1366, height: 768 };
  const packs = payload.profiles.modded.contentPacks.map((pack) => pack.id);
  const report = {
    schemaVersion: 1,
    batch: "home-navigation-home-after",
    status: "running",
    startedAt: new Date().toISOString(),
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
      viewport,
    },
    methodology: {
      profiles,
      protocols,
      repetitions,
      entry: "Empty hash, actual default home",
      context:
        "Fresh isolated context per repetition, shared browser, OS cache not flushed.",
      timer:
        "Read-only MutationObserver records the first actual ready state of " +
        "each home card using top-level performance.now. Total is navigation " +
        "through all six cards ready and two top-level animation frames. " +
        "Automation wait overhead is included; no product function wrapping or " +
        "source overlays.",
      comparison:
        "New home flow only; no former crop-default comparison and no new after-the-fact budget.",
      conditionState:
        "Same current global scenario fixture as P0 navigation; farming 1/4, Susan follows scenario.",
    },
    summaries: [],
    checks: [],
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  const filename = path.join(output, "home-load-performance-after.json");
  const save = () =>
    fs.writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
  const samples = [];
  const server = http.createServer((req, res) => {
    if (req.url === "/" || req.url === "/index.html") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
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
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  const chromeTemp = path.join(temporary, "chrome-home");
  fs.mkdirSync(chromeTemp, { recursive: true });
  const { chromium } = require(path.resolve(args.playwright));
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: { ...process.env, TEMP: chromeTemp, TMP: chromeTemp },
    args: ["--force-device-scale-factor=1"],
  });
  report.environment.chrome = browser.version();
  try {
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (let repetition = 1; repetition <= repetitions; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport,
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
            reducedMotion: "no-preference",
          });
          await context.addInitScript(
            ({ packs, susan }) => {
              if (window !== top) {
                return;
              }
              localStorage.setItem(
                "stardew-guide-environment-v3",
                JSON.stringify({ contentPacks: packs }),
              );
              localStorage.setItem(
                "stardew-guide-conditions-v1",
                JSON.stringify({
                  schemaVersion: 1,
                  revision: 0,
                  professions: {
                    farming: { level5: "1", level10: "4" },
                    foraging: { level5: null, level10: null },
                    fishing: { level5: null, level10: null },
                    mining: { level5: null, level10: null },
                    combat: { level5: null, level10: null },
                  },
                  events: {
                    susan,
                    bearKnowledge: false,
                    rivera: false,
                    artifactGuide: false,
                    goldenCracker: false,
                    fishingEvents: [],
                  },
                }),
              );
              const log = (window.__homePerformance = {
                ready: {},
                transitions: [],
              });
              const states = new Map();
              new MutationObserver(() => {
                for (const card of document.querySelectorAll(
                  "[data-home-domain]",
                )) {
                  const id = card.dataset.homeDomain;
                  const state = card.dataset.loadState;
                  if (!state || states.get(id) === state) {
                    continue;
                  }
                  states.set(id, state);
                  const at = performance.now();
                  log.transitions.push({ id, state, at });
                  if (state === "ready" && log.ready[id] === undefined) {
                    log.ready[id] = at;
                  }
                }
              }).observe(document, {
                subtree: true,
                childList: true,
                attributes: true,
                attributeFilter: ["data-load-state"],
              });
            },
            {
              packs: profile === "vanilla" ? [] : packs,
              susan: profile === "modded_susan",
            },
          );
          const page = await context.newPage();
          page.on("pageerror", (error) =>
            report.pageErrors.push({ ...identity, error: error.message }),
          );
          page.on("console", (msg) => {
            if (msg.type() === "error") {
              report.consoleErrors.push({ ...identity, text: msg.text() });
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
            await page.goto(urls[protocol], {
              waitUntil: "domcontentloaded",
              timeout: 60000,
            });
            await page.waitForFunction(
              (domains) =>
                domains.every(
                  (id) =>
                    document.querySelector('[data-home-domain="' + id + '"]')
                      ?.dataset.loadState === "ready",
                ),
              domains,
              { timeout: 60000 },
            );
            await page.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                ),
            );
            const row = await page.evaluate(() => ({
              ...window.__homePerformance,
              milliseconds: performance.now(),
              hash: location.hash,
              homeVisible: !document.getElementById("app-home").hidden,
              mountedFrames: document.querySelectorAll("#app-content iframe")
                .length,
              visibleFrames: document.querySelectorAll(
                "#app-content iframe:not([hidden])",
              ).length,
              observedViewport: {
                width: innerWidth,
                height: innerHeight,
                devicePixelRatio,
                visualScale: visualViewport.scale,
              },
            }));
            assert.equal(row.hash, "");
            assert.equal(row.homeVisible, true);
            assert.equal(row.mountedFrames, 6);
            assert.equal(row.visibleFrames, 0);
            assert.deepEqual(row.observedViewport, {
              width: 1366,
              height: 768,
              devicePixelRatio: 1,
              visualScale: 1,
            });
            for (const id of domains) {
              assert(Number.isFinite(row.ready[id]) && row.ready[id] > 0);
            }
            assert(!row.transitions.some((item) => item.state === "error"));
            samples.push({ ...identity, ...row });
            console.log("HOME " + JSON.stringify(identity));
          } catch (error) {
            report.checks.push({
              ...identity,
              status: "failed",
              error: error.stack,
            });
          } finally {
            await context.close();
            save();
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  for (const protocol of protocols) {
    for (const profile of profiles) {
      for (const operation of [...domains, "all-ready"]) {
        const rows = samples.filter(
          (row) => row.protocol === protocol && row.profile === profile,
        );
        const values = rows
          .map((row) =>
            operation === "all-ready" ? row.milliseconds : row.ready[operation],
          )
          .sort((a, b) => a - b);
        report.summaries.push({
          protocol,
          profile,
          operation,
          samples: values.length,
          minMilliseconds: values[0] ?? null,
          medianMilliseconds: values.length === 5 ? values[2] : null,
          maxMilliseconds: values.at(-1) ?? null,
        });
      }
    }
  }
  report.counts = {
    contexts: samples.length,
    groups: report.summaries.length,
    samples: samples.length * (domains.length + 1),
    checksFailed: report.checks.length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.finishedAt = new Date().toISOString();
  report.status =
    samples.length === 30 &&
    !report.checks.length &&
    !report.pageErrors.length &&
    !report.consoleErrors.length &&
    !report.failedRequests.length
      ? "recorded"
      : "recorded-with-failures";
  report.retention =
    "New-home compact timing reference. Replace at the next accepted " +
    "change to this flow; no raw browser, image or per-sample files are " +
    "retained.";
  save();
  console.log(JSON.stringify({ status: report.status, counts: report.counts }));
  if (report.status !== "recorded") {
    process.exitCode = 1;
  }
}
if (args.flow === "home") {
  home().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  navigation();
}
