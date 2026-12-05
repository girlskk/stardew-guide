/* First reference for the real catalogue entry; never substitutes a facet/API timer. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
const legal = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
];
for (let n = 2; n < process.argv.length; n += 2) {
  const key = process.argv[n]?.slice(2);
  assert(
    process.argv[n]?.startsWith("--") &&
      legal.includes(key) &&
      process.argv[n + 1] &&
      !Object.hasOwn(args, key),
  );
  args[key] = process.argv[n + 1];
}
for (const key of legal) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.mkdirSync(temporary, { recursive: true });
const {
  describeBundle,
} = require("../../tools/checks/entity_descriptions.cjs");
const expected = Object.fromEntries(
  ["vanilla", "modded"].map((profile) => {
    const bundle = JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work/profile-bundle.json"),
        "utf8",
      ),
    );
    const all = describeBundle(bundle)
      .records.map((row) => row.combined)
      .filter(
        (row) =>
          row.nativeReference.kind !== "plant" && row.detailReference !== null,
      );
    return [profile, all.length];
  }),
);
const operations = ["first-catalogue", "cached-catalogue"];
const limits = {
  "first-catalogue": { medianMilliseconds: 2000, maxMilliseconds: 4000 },
  "cached-catalogue": { medianMilliseconds: 300, maxMilliseconds: 750 },
};
const report = {
  schemaVersion: 1,
  batch: "comprehensive-catalogue-2026-11-06",
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length },
  buildRoot: build,
  expectedNativeRows: expected,
  environment: {
    platform: process.platform,
    os: os.release(),
    cpu: os.cpus()[0]?.model,
    logicalCpus: os.cpus().length,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    headless: true,
  },
  methodology: {
    methodId: "catalogue-home-first-cached-v1",
    protocols: ["file", "http"],
    profiles: ["vanilla", "modded"],
    operations,
    repetitions: 5,
    context:
      "Fresh browser context per repetition. Prepare the six real provider " +
      "pages on the real home screen before timing; never call entries, " +
      "query a facet, navigate to the catalogue or prebuild its directory " +
      "before the first click. One Chrome process, no OS-cache flushing.",
    timer:
      "Top-level performance.now immediately before a real " +
      '[data-home-domain="catalogue"] click, through visible canonical ' +
      "catalogue route, exact native count, five visible columns, first " +
      "forty native rows and pagination count, then exactly two top-level " +
      "animation frames. Includes automation dispatch, directory " +
      "construction, projection, sorting, controls and painting.",
    firstCatalogue:
      "Home reports all six provider pages ready, public catalogue snapshot " +
      "is null and catalogue table does not exist.",
    cachedCatalogue:
      "Click the actual home link after the first measurement, then click " +
      "the same home catalogue entry. Existing directory/view and six " +
      "provider frames remain; no query or selection changes.",
    expectedNativeCounts: expected,
    limits,
    comparability:
      "New operation with budgets recorded before measurement. No historical " +
      "before or relation to shared-item first/cached timings is invented.",
  },
  runs: [],
  summaries: [],
  errors: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
async function homeReady(page) {
  await page.waitForFunction(
    () =>
      document.body.classList.contains("app-at-home") &&
      document.querySelectorAll("#app-content iframe[data-guide-frame-kind]")
        .length === 6 &&
      [...document.querySelectorAll("[data-home-domain]")].every(
        (button) => button.dataset.loadState === "ready" && !button.disabled,
      ),
    null,
    { timeout: 120000 },
  );
}
async function catalogueReady(page, count) {
  await page.waitForFunction(
    (count) => {
      const host = document.getElementById("app-catalogue");
      const table = document.getElementById("catalogue-table");
      const snapshot = window.GuideCatalogueService?.current();
      if (
        location.hash !== "#/catalogue/all" ||
        !document.body.classList.contains("app-at-catalogue") ||
        !host ||
        host.hidden ||
        !table ||
        table.getBoundingClientRect().width <= 0 ||
        snapshot?.catalogue.rows.length !== count
      ) {
        return false;
      }
      const headers = [...table.querySelectorAll("thead th")];
      const rows = [...table.querySelectorAll("tbody tr")];
      return (
        headers.length === 5 &&
        headers.map((h) => h.dataset.columnId).join("|") ===
          "name|type|source|acquisition|brief" &&
        headers.every(
          (h) => !h.hidden && getComputedStyle(h).display !== "none",
        ) &&
        rows.length === 40 &&
        rows.every(
          (row) =>
            row.dataset.catalogueRow &&
            row.dataset.catalogueNativeKind &&
            row.dataset.catalogueNativeId &&
            row.children.length === 5,
        ) &&
        new Set(rows.map((row) => row.dataset.catalogueRow)).size === 40 &&
        document.querySelector('[data-guide-table-result="catalogue-table"]')
          ?.textContent ===
          "共 " + count + " 条，当前显示 1–40 条"
      );
    },
    count,
    { timeout: 60000 },
  );
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else {
      response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
      response.end();
    }
  });
  await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temporary, TMP: temporary },
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      for (const profile of ["vanilla", "modded"]) {
        for (let repetition = 1; repetition <= 5; repetition++) {
          const context = await browser.newContext({
            viewport: report.environment.viewport,
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          const identity = { protocol, profile, repetition };
          await context.addInitScript(
            (selected) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({ contentPacks: selected }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (error) =>
            report.errors.push({
              ...identity,
              type: "page",
              message: error.message,
            }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.errors.push({
                ...identity,
                type: "console",
                message: message.text(),
              });
            }
          });
          page.on("requestfailed", (request) =>
            report.errors.push({
              ...identity,
              type: "request",
              message: request.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/",
              { waitUntil: "domcontentloaded", timeout: 120000 },
            );
            await homeReady(page);
            assert.equal(
              await page.evaluate(() => window.GuideCatalogueService.current()),
              null,
              "Fresh home has no constructed catalogue snapshot",
            );
            assert.equal(
              await page.locator("#catalogue-table").count(),
              0,
              "First entry cannot be pre-rendered",
            );
            const frames = await page
              .locator("#app-content iframe[data-guide-frame-kind]")
              .evaluateAll((nodes) =>
                nodes
                  .map((node) => ({
                    id: node.id,
                    kind: node.dataset.guideFrameKind,
                  }))
                  .sort((a, b) => a.id.localeCompare(b.id)),
              );
            assert.equal(new Set(frames.map((frame) => frame.kind)).size, 6);
            let firstRows = null;
            for (const operation of operations) {
              const started = await page.evaluate(() => performance.now());
              try {
                await page.locator('[data-home-domain="catalogue"]').click();
                await catalogueReady(page, expected[profile]);
                const milliseconds = await page.evaluate(
                  (start) => performance.now() - start,
                  started,
                );
                const current = await page
                  .locator("#app-content iframe[data-guide-frame-kind]")
                  .evaluateAll((nodes) =>
                    nodes
                      .map((node) => ({
                        id: node.id,
                        kind: node.dataset.guideFrameKind,
                      }))
                      .sort((a, b) => a.id.localeCompare(b.id)),
                  );
                const rows = await page
                  .locator("#catalogue-table tbody tr")
                  .evaluateAll((nodes) =>
                    nodes.map((node) => node.dataset.catalogueRow),
                  );
                assert.deepEqual(
                  current,
                  frames,
                  "First/cached catalogue keeps the ready provider frames",
                );
                if (firstRows) {
                  assert.deepEqual(
                    rows,
                    firstRows,
                    "Cached entry retains the exact first forty native identities",
                  );
                }
                firstRows = rows;
                report.runs.push({
                  ...identity,
                  operation,
                  status: "passed",
                  milliseconds,
                  nativeCount: expected[profile],
                  columns: 5,
                  renderedRows: 40,
                  preparedFrames: 6,
                });
              } catch (error) {
                report.runs.push({
                  ...identity,
                  operation,
                  status: "failed",
                  milliseconds: await page.evaluate(
                    (start) => performance.now() - start,
                    started,
                  ),
                  error: error.stack,
                });
                throw error;
              }
              save();
              console.log(
                JSON.stringify({ ...identity, operation, status: "passed" }),
              );
              await page.locator("#app-home-link").click();
              await homeReady(page);
            }
          } catch (error) {
            report.errors.push({
              ...identity,
              type: "sample",
              message: error.stack,
            });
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
    report.chromeAndHttpClosed = true;
  }
  for (const protocol of ["file", "http"]) {
    for (const profile of ["vanilla", "modded"]) {
      for (const operation of operations) {
        const rows = report.runs.filter(
          (row) =>
            row.protocol === protocol &&
            row.profile === profile &&
            row.operation === operation,
        );
        const values = rows
          .filter((row) => row.status === "passed")
          .map((row) => row.milliseconds)
          .sort((a, b) => a - b);
        const limit = limits[operation];
        const group = {
          protocol,
          profile,
          operation,
          samples: rows.length,
          failedSamples: rows.length - values.length,
          minMilliseconds: values[0] ?? null,
          medianMilliseconds: values.length === 5 ? values[2] : null,
          maxMilliseconds: values.at(-1) ?? null,
          medianLimit: limit.medianMilliseconds,
          maxLimit: limit.maxMilliseconds,
        };
        group.passed =
          group.samples === 5 &&
          !group.failedSamples &&
          group.medianMilliseconds <= group.medianLimit &&
          group.maxMilliseconds <= group.maxLimit;
        report.summaries.push(group);
      }
    }
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    expectedGroups: 8,
    expectedSamples: 40,
    actualSamples: report.runs.length,
    failedSamples: report.runs.filter((row) => row.status !== "passed").length,
    errors: report.errors.length,
  };
  report.passed =
    report.counts.actualSamples === 40 &&
    !report.counts.failedSamples &&
    !report.counts.errors &&
    report.summaries.every((row) => row.passed);
  report.status = report.passed ? "passed" : "failed";
  save();
  console.log(
    JSON.stringify({ status: report.status, counts: report.counts, output }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.errors.push({ type: "fatal", message: error.stack });
  report.status = "failed";
  report.passed = false;
  save();
  console.error(error);
  process.exitCode = 1;
});
