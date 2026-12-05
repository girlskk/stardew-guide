/* Actual-artifact home timing for the current six-domain handbook.
 * The completed former-cohort measurement remains a numeric reference only. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((a, x, i, v) => {
    if (x.startsWith("--")) {
      a.push([x.slice(2), v[i + 1]]);
    }
    return a;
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
  assert(args[key], "--" + key + " required");
}
assert(["before", "after"].includes(args.phase));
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
const domains = ["crops", "processing", "fish", "animals", "cooking", "combat"];
const profiles = ["vanilla", "modded"];
const protocols = ["file", "http"];
const viewport = { width: 1366, height: 768 };
const packs = payload.profiles.modded.contentPacks.map((x) => x.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args["temporary-root"]);
const report = {
  schemaVersion: 1,
  phase: args.phase,
  startedAt: new Date().toISOString(),
  candidate: { path: candidate, bytes: bytes.length },
  scope:
    "Actual default home, two environments, file/HTTP, five fresh contexts " +
    "per group; shared browser and OS cache; no source overlays.",
  environment: {
    platform: process.platform,
    os: os.release(),
    cpu: os.cpus()[0].model,
    node: process.version,
    chromeExecutable: path.resolve(args.chrome),
    viewport,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  budget: {
    samples: 5,
    median: "before + max(50 ms, 25%)",
    maximum: "before + max(100 ms, 50%)",
  },
  summaries: [],
  errors: [],
};
if (args.previous) {
  const previous = JSON.parse(
    fs.readFileSync(path.resolve(args.previous), "utf8"),
  );
  assert(
    previous.finishedAt && previous.passed === false,
    "Only a completed failed attempt may be retained",
  );
  report.priorAttempts = [
    ...(previous.priorAttempts || []),
    {
      candidate: previous.candidate,
      startedAt: previous.startedAt,
      finishedAt: previous.finishedAt,
      passed: previous.passed,
      samples: 20,
      groups: previous.summaries.length,
      errors: previous.errors,
      failedComparisons: previous.comparison.filter((row) => !row.passed),
    },
  ];
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.mkdirSync(temporary, { recursive: true });
async function main() {
  const server = http.createServer((req, res) => {
    if (["/", "/index.html"].includes(req.url)) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(bytes);
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
      res.end();
    }
  });
  await listenHttp(server, { startPort: 21000 });
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  const samples = [];
  const { chromium } = require(path.resolve(args.playwright));
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: { ...process.env, TEMP: temporary, TMP: temporary },
    args: ["--force-device-scale-factor=1"],
  });
  report.environment.chrome = browser.version();
  try {
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (let repetition = 1; repetition <= 5; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport,
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (selected) => {
              if (window !== top) {
                return;
              }
              localStorage.setItem(
                "stardew-guide-environment-v3",
                JSON.stringify({ contentPacks: selected }),
              );
              window.__combatHomeTiming = {};
              new MutationObserver(() => {
                for (const node of document.querySelectorAll(
                  "[data-home-domain]",
                )) {
                  if (
                    node.dataset.loadState === "ready" &&
                    window.__combatHomeTiming[node.dataset.homeDomain] ===
                      undefined
                  ) {
                    window.__combatHomeTiming[node.dataset.homeDomain] =
                      performance.now();
                  }
                }
              }).observe(document, {
                subtree: true,
                childList: true,
                attributes: true,
                attributeFilter: ["data-load-state"],
              });
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.on("pageerror", (e) =>
            report.errors.push({
              ...identity,
              type: "page",
              message: e.message,
            }),
          );
          page.on("console", (m) => {
            if (m.type() === "error") {
              report.errors.push({
                ...identity,
                type: "console",
                message: m.text(),
              });
            }
          });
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
                new Promise((r) =>
                  requestAnimationFrame(() => requestAnimationFrame(r)),
                ),
            );
            const timing = await page.evaluate(() => ({
              ...window.__combatHomeTiming,
              "all-ready": performance.now(),
            }));
            assert.equal(
              await page.locator("[data-home-domain]").count(),
              domains.length,
            );
            samples.push({ ...identity, timing });
          } catch (error) {
            report.errors.push({
              ...identity,
              type: "flow",
              message: error.stack,
            });
          } finally {
            await context.close();
          }
          console.log(JSON.stringify(identity));
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
  for (const protocol of protocols) {
    for (const profile of profiles) {
      for (const operation of [...domains, "all-ready"]) {
        const values = samples
          .filter((s) => s.protocol === protocol && s.profile === profile)
          .map((s) => s.timing[operation])
          .sort((a, b) => a - b);
        assert.equal(values.length, 5);
        assert(values.every(Number.isFinite));
        report.summaries.push({
          protocol,
          profile,
          operation,
          samples: 5,
          medianMilliseconds: values[2],
          maximumMilliseconds: values[4],
        });
      }
    }
  }
  if (args.phase === "after") {
    assert(args.baseline, "--baseline required after");
    const baseline = JSON.parse(fs.readFileSync(args.baseline, "utf8"));
    assert.deepEqual(report.environment, baseline.environment);
    report.comparison = baseline.summaries.map((old) => {
      const current = report.summaries.find(
        (x) =>
          x.protocol === old.protocol &&
          x.profile === old.profile &&
          x.operation === old.operation,
      );
      const medianLimit =
        old.medianMilliseconds + Math.max(50, old.medianMilliseconds * 0.25);
      const maximumLimit =
        old.maximumMilliseconds + Math.max(100, old.maximumMilliseconds * 0.5);
      assert(current);
      return {
        ...current,
        beforeMedian: old.medianMilliseconds,
        beforeMaximum: old.maximumMilliseconds,
        medianLimit,
        maximumLimit,
        passed:
          current.medianMilliseconds <= medianLimit &&
          current.maximumMilliseconds <= maximumLimit,
      };
    });
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    (!report.comparison || report.comparison.every((x) => x.passed));
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify({
      passed: report.passed,
      groups: report.summaries.length,
      errors: report.errors.length,
      failedBudgets: report.comparison?.filter((x) => !x.passed).length || 0,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.errors.push({ type: "fatal", message: error.stack });
  report.passed = false;
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.error(error);
  process.exitCode = 1;
});
