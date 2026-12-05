/* Explicit affected combat operations only. Actual artifacts, no source overlays. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const key of Object.keys(args)) {
  assert(
    [
      "phase",
      "candidate",
      "output",
      "temp",
      "playwright",
      "chrome",
      "baseline",
      "operations",
    ].includes(key),
    "Unknown current measurement option " + key,
  );
}
for (const key of [
  "phase",
  "candidate",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key]);
}
assert(["before", "after"].includes(args.phase));
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((x) => x.id);
const temporary = path.resolve(args.temp);
const output = path.resolve(args.output);
const knownOperations = [
  "monsters",
  "locations",
  "equipment-category",
  "forging-category",
];
const operations = (args.operations || knownOperations.join(",")).split(",");
assert(
  operations.every((x) => knownOperations.includes(x)) &&
    new Set(operations).size === operations.length,
);
fs.mkdirSync(temporary, { recursive: true });
fs.mkdirSync(path.dirname(output), { recursive: true });
const report = {
  schemaVersion: 1,
  phase: args.phase,
  startedAt: new Date().toISOString(),
  candidate: { path: candidate, bytes: bytes.length },
  environment: {
    platform: process.platform,
    os: os.release(),
    cpu: os.cpus()[0].model,
    node: process.version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: { width: 1366, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodologyByOperation: {
    monsters: "Route request through actual table readiness and two paints",
    locations: "Route request through actual table readiness and two paints",
    "equipment-category":
      "Actual selection DOM event to target table readiness and two paints; excludes automation actionability waits",
    "forging-category":
      "Actual selection DOM event to target table readiness and two paints; excludes automation actionability waits",
  },
  scope:
    "Only two affected table activations and two affected category " +
    "interactions; file/HTTP × vanilla/modded × five fresh contexts. Wait " +
    "for actual domain route/table and two animation frames. Shared " +
    "browser/OS cache; no overlays.",
  budget: {
    samples: 5,
    median: "before + max(50 ms, 25%)",
    maximum: "before + max(100 ms, 50%)",
  },
  summaries: [],
  errors: [],
};
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
async function settled(page, role, category) {
  await page.waitForFunction(
    ({ role, category }) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const a = f?.contentWindow.GuidePage;
      const c = a?.current().context;
      return (
        a?.isActive() &&
        c.view === role &&
        c.category === category &&
        f.contentDocument.querySelector(
          "#combat-tables>section:not([hidden]) table tbody tr",
        )
      );
    },
    { role, category },
    { timeout: 120000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await paint(frame);
  return frame;
}
async function route(page, role, category) {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + "/" + category,
  );
  return settled(page, role, category);
}
async function category(page, role, target) {
  const frame = await settled(
    page,
    role,
    role === "equipment" ? "melee" : "forge",
  );
  const selector = "[data-combat-category=" + JSON.stringify(target) + "]";
  const event = "click";
  await frame.locator(selector).evaluate(
    (element, { role, target, event }) => {
      element.addEventListener(
        event,
        () => {
          const start = performance.now();
          window.__combatCategoryTiming = { done: false };
          const check = () => {
            const context = GuidePage.current().context;
            const table = document.querySelector(
              "#combat-tables>section:not([hidden]) table",
            );
            if (
              context.view === role &&
              context.category === target &&
              table?.tBodies[0]?.rows.length
            ) {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  window.__combatCategoryTiming = {
                    done: true,
                    duration: performance.now() - start,
                  };
                }),
              );
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        },
        { once: true, capture: true },
      );
    },
    { role, target, event },
  );
  await frame.locator(selector).click();
  await frame.waitForFunction(() => window.__combatCategoryTiming?.done, null, {
    timeout: 120000,
  });
  return frame.evaluate(() => window.__combatCategoryTiming.duration);
}
async function main() {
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
  const { chromium } = require(path.resolve(args.playwright));
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: { ...process.env, TEMP: temporary, TMP: temporary },
  });
  report.environment.chrome = browser.version();
  const samples = [];
  try {
    for (const protocol of ["file", "http"]) {
      for (const profile of ["vanilla", "modded"]) {
        for (let repetition = 1; repetition <= 5; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport: report.environment.viewport,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
            deviceScaleFactor: 1,
          });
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
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/combat/equipment/melee",
              { waitUntil: "domcontentloaded" },
            );
            await settled(page, "equipment", "melee");
            const timings = {};
            for (const role of ["monsters", "locations"].filter((role) =>
              operations.includes(role),
            )) {
              const start = await page.evaluate(() => performance.now());
              await route(page, role, "catalogue");
              timings[role] =
                (await page.evaluate(() => performance.now())) - start;
            }
            if (operations.includes("equipment-category")) {
              await route(page, "equipment", "melee");
              timings["equipment-category"] = await category(
                page,
                "equipment",
                "trinkets",
              );
            }
            if (operations.includes("forging-category")) {
              await route(page, "forging", "forge");
              timings["forging-category"] = await category(
                page,
                "forging",
                profile === "modded" ? "workshop" : "reforge",
              );
            }
            samples.push({ ...identity, timings });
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
  for (const protocol of ["file", "http"]) {
    for (const profile of ["vanilla", "modded"]) {
      for (const operation of operations) {
        const values = samples
          .filter((x) => x.protocol === protocol && x.profile === profile)
          .map((x) => x.timings[operation])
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
    assert(args.baseline);
    const before = JSON.parse(
      fs.readFileSync(path.resolve(args.baseline), "utf8"),
    );
    assert.deepEqual(before.environment, report.environment);
    report.comparison = before.summaries.map((old) => {
      const current = report.summaries.find(
        (x) =>
          x.protocol === old.protocol &&
          x.profile === old.profile &&
          x.operation === old.operation,
      );
      assert(current);
      const medianLimit =
        old.medianMilliseconds + Math.max(50, 0.25 * old.medianMilliseconds);
      const maximumLimit =
        old.maximumMilliseconds + Math.max(100, 0.5 * old.maximumMilliseconds);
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
  report.passed = false;
  report.errors.push({ type: "fatal", message: error.stack });
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.error(error);
  process.exitCode = 1;
});
