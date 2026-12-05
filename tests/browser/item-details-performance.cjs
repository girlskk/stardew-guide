// New shared-item latency reference. Historical local recipe-dialog timings do not apply.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { settledRoute } = require("../helpers/route-target.cjs");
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
const report = {
  schemaVersion: 1,
  batch: "entity-details-item-reference",
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length },
  buildRoot: build,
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
    methodId: "shared-item-first-cached-v1",
    protocols: ["file", "http"],
    profiles: ["vanilla", "modded"],
    operations: ["first-item", "cached-item"],
    nativeFishId: "698",
    repetitions: 5,
    context:
      "Fresh browser context per repetition; only the fish page is prepared " +
      "before timing. Search the independently captured native fish name " +
      "outside timing. Same browser process, OS caches are not flushed.",
    timer:
      "Top-level performance.now immediately before the actual child " +
      "name-button click, through exact shared item identity and complete " +
      "fish section assertions, then exactly two top-level animation frames. " +
      "Includes automation dispatch and asynchronous provider preparation.",
    firstItem:
      "First use of the shared item service; other providers have not been prepared.",
    cachedItem:
      "Close and reopen the same native name after all five providers are " +
      "prepared; no navigation or selection changes.",
    comparability:
      "Initial reference for the shared cross-domain item host. Historical " +
      "local cooking recipe-dialog measurements and their timings are not " +
      "equivalent.",
    budget:
      "No historic latency budget is invented for this new operation; report " +
      "min/median/max for complete five-sample groups. Functional success " +
      "and runtime errors are checked independently.",
  },
  runs: [],
  summaries: [],
  errors: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
async function itemReady(page) {
  await page.waitForFunction(
    () => {
      const dialog = document.getElementById("item-detail-dialog");
      return (
        dialog?.open &&
        dialog.dataset.itemId === "(O)698" &&
        document
          .getElementById("item-detail-title")
          .textContent.endsWith(" · 物品详情") &&
        dialog.querySelector('[data-item-section="fish:fish-habitats"]') &&
        dialog.querySelectorAll(
          '[data-item-section="fish:fish-prices"] tbody tr',
        ).length === 4
      );
    },
    null,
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
      env: { ...process.env, TEMP: temporary, TMP: temporary },
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      for (const profile of ["vanilla", "modded"]) {
        const fish = JSON.parse(
          fs.readFileSync(
            path.join(build, profile, "work/fish-prices.json"),
            "utf8",
          ),
        ).find((fish) => fish.id === "698");
        assert(fish, "Exact native fish fixture");
        for (let repetition = 1; repetition <= 5; repetition++) {
          const context = await browser.newContext({
            viewport: report.environment.viewport,
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (packs) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({ contentPacks: packs }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          const identity = { protocol, profile, repetition };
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
                "#/fish/prices",
              { waitUntil: "domcontentloaded", timeout: 120000 },
            );
            const frame = await settledRoute(page);
            await frame.locator("#search").fill(fish.name);
            const button = frame.locator(
              '#raw-fish-table button[data-fish-detail="698"]',
            );
            await button.waitFor({ state: "visible" });
            assert.equal(
              await page
                .locator(
                  '#app-content iframe:not([data-guide-frame-kind="fish"])',
                )
                .count(),
              0,
              "First operation has no other prepared providers",
            );
            let previousFrames = null;
            for (const operation of ["first-item", "cached-item"]) {
              const started = await page.evaluate(() => performance.now());
              try {
                await button.click();
                await itemReady(page);
                const milliseconds = await page.evaluate(
                  (start) => performance.now() - start,
                  started,
                );
                const frames = await page
                  .locator("#app-content iframe")
                  .evaluateAll((nodes) => nodes.map((node) => node.id).sort());
                assert.equal(
                  await page.evaluate(() => location.hash),
                  "#/fish/prices",
                );
                if (previousFrames) {
                  assert.deepEqual(
                    frames,
                    previousFrames,
                    "Cached item keeps the same provider hosts",
                  );
                }
                previousFrames = frames;
                report.runs.push({
                  ...identity,
                  operation,
                  status: "passed",
                  milliseconds,
                  nativeItemId: "(O)698",
                  preparedFrames: frames.length,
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
              await page
                .locator("#item-detail-dialog [data-item-detail-close]")
                .click();
              await page
                .locator("#item-detail-dialog")
                .waitFor({ state: "hidden" });
              await frame.waitForFunction(
                () => document.activeElement?.dataset.fishDetail === "698",
              );
              console.log(
                JSON.stringify({ ...identity, operation, status: "passed" }),
              );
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
  }
  for (const protocol of ["file", "http"]) {
    for (const profile of ["vanilla", "modded"]) {
      for (const operation of ["first-item", "cached-item"]) {
        const rows = report.runs.filter(
          (row) =>
            row.protocol === protocol &&
            row.profile === profile &&
            row.operation === operation,
        );
        const valid = rows
          .filter((row) => row.status === "passed")
          .map((row) => row.milliseconds)
          .sort((a, b) => a - b);
        report.summaries.push({
          protocol,
          profile,
          operation,
          samples: rows.length,
          failedSamples: rows.length - valid.length,
          minMilliseconds: valid[0] ?? null,
          medianMilliseconds: valid.length === 5 ? valid[2] : null,
          maxMilliseconds: valid.at(-1) ?? null,
        });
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
    report.summaries.every((row) => row.samples === 5);
  report.status = report.passed ? "reference-recorded" : "failed";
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
