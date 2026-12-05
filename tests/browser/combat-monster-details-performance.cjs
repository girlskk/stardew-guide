/* Affected monster activation plus new relation panels, actual artifacts only. */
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
      "candidate",
      "baseline",
      "output",
      "temp",
      "playwright",
      "chrome",
      "operations",
    ].includes(key),
  );
}
for (const key of [
  "candidate",
  "baseline",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key]);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const packs = readHandbook(candidate).profiles.modded.contentPacks.map(
  (x) => x.id,
);
const temporary = path.resolve(args.temp);
const output = path.resolve(args.output);
const defaultOperations = ["monsters", "monster-locations", "monster-drops"];
const knownOperations = [...defaultOperations, "monster-spawn-rules"];
const operations = (args.operations || defaultOperations.join(",")).split(",");
assert(
  operations.length &&
    operations.every((value) => knownOperations.includes(value)) &&
    new Set(operations).size === operations.length,
);
fs.mkdirSync(temporary, { recursive: true });
fs.mkdirSync(path.dirname(output), { recursive: true });
const report = {
  schemaVersion: 1,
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
  scope:
    "Only affected monster activation and two new relation panels; " +
    "file/HTTP × vanilla/Mod × five fresh contexts. Actual Green Slime, " +
    "unchanged route-to-ready+two paints and click-event-to-table+two " +
    "paints. No source overlays.",
  budget: {
    samples: 5,
    existingMedian: "before + max(50 ms, 25%)",
    existingMaximum: "before + max(100 ms, 50%)",
    newPanelsMedianMilliseconds: 300,
    newPanelsMaximumMilliseconds: 750,
    newPanelsBasis:
      "Existing interactive 300/750 budget, declared for new panels; no invented former same-feature baseline.",
  },
  selection: { operations },
  summaries: [],
  comparison: [],
  errors: [],
};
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
  await frame.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  return frame;
}
async function relation(frame, section) {
  const selector =
    'tr[data-record-id="Green Slime"] [data-combat-relation-section=' +
    JSON.stringify(section) +
    "]";
  const button = frame.locator(selector);
  await button.evaluate(
    (button, section) =>
      button.addEventListener(
        "click",
        () => {
          const start = performance.now();
          window.__monsterDetailTiming = { done: false };
          const check = () => {
            const dialog = document.getElementById("combat-detail-dialog");
            const table = dialog.querySelector(
              'table[data-combat-relation-table="' + section + '"]',
            );
            if (dialog.open && table?.tBodies[0]?.rows.length) {
              requestAnimationFrame(() =>
                requestAnimationFrame(
                  () =>
                    (window.__monsterDetailTiming = {
                      done: true,
                      duration: performance.now() - start,
                    }),
                ),
              );
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        },
        { capture: true, once: true },
      ),
    section,
  );
  await button.click();
  await frame.waitForFunction(() => window.__monsterDetailTiming?.done, null, {
    timeout: 120000,
  });
  const duration = await frame.evaluate(
    () => window.__monsterDetailTiming.duration,
  );
  await frame.locator("#combat-detail-close").click();
  await frame.waitForFunction(
    () => !document.getElementById("combat-detail-dialog").open,
  );
  return duration;
}
async function spawnRuleDetail(frame) {
  await frame
    .locator(
      'tr[data-record-id="Green Slime"] [data-combat-relation-section=monster-locations]',
    )
    .click();
  await frame
    .locator("[data-combat-relation-table=monster-locations]")
    .waitFor({ state: "visible" });
  const button = frame.locator(
    '[data-combat-spawn-rule-open="Green Slime"][data-combat-detail-location-id=Woods]',
  );
  await button.evaluate((button) =>
    button.addEventListener(
      "click",
      () => {
        const start = performance.now();
        window.__monsterRuleTiming = { done: false };
        const check = () => {
          if (
            document.querySelector(
              "[data-combat-spawn-rule-scope] [data-combat-spawn-rule-id]",
            )
          ) {
            requestAnimationFrame(() =>
              requestAnimationFrame(
                () =>
                  (window.__monsterRuleTiming = {
                    done: true,
                    duration: performance.now() - start,
                  }),
              ),
            );
          } else {
            requestAnimationFrame(check);
          }
        };
        requestAnimationFrame(check);
      },
      { capture: true, once: true },
    ),
  );
  await button.click();
  await frame.waitForFunction(() => window.__monsterRuleTiming?.done, null, {
    timeout: 120000,
  });
  const duration = await frame.evaluate(
    () => window.__monsterRuleTiming.duration,
  );
  await frame.locator("#combat-detail-close").click();
  return duration;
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
            (p) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({ contentPacks: p }),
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
            const start = await page.evaluate(() => performance.now());
            await page.evaluate(
              () => (location.hash = "#/combat/monsters/catalogue"),
            );
            const frame = await settled(page, "monsters", "catalogue");
            const timings = {
              monsters: (await page.evaluate(() => performance.now())) - start,
            };
            for (const section of ["monster-locations", "monster-drops"].filter(
              (section) => operations.includes(section),
            )) {
              timings[section] = await relation(frame, section);
            }
            if (operations.includes("monster-spawn-rules")) {
              timings["monster-spawn-rules"] = await spawnRuleDetail(frame);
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
  const before = JSON.parse(
    fs.readFileSync(path.resolve(args.baseline), "utf8"),
  );
  assert.deepEqual(before.environment, report.environment);
  for (const protocol of ["file", "http"]) {
    for (const profile of ["vanilla", "modded"]) {
      for (const operation of operations) {
        const values = samples
          .filter((x) => x.protocol === protocol && x.profile === profile)
          .map((x) => x.timings[operation])
          .sort((a, b) => a - b);
        assert.equal(values.length, 5);
        assert(values.every(Number.isFinite));
        const summary = {
          protocol,
          profile,
          operation,
          samples: 5,
          medianMilliseconds: values[2],
          maximumMilliseconds: values[4],
        };
        report.summaries.push(summary);
        const old = before.summaries.find(
          (x) =>
            x.protocol === protocol &&
            x.profile === profile &&
            x.operation === operation,
        );
        assert(operation !== "monsters" || old);
        const medianLimit = old
          ? old.medianMilliseconds + Math.max(50, 0.25 * old.medianMilliseconds)
          : 300;
        const maximumLimit = old
          ? old.maximumMilliseconds +
            Math.max(100, 0.5 * old.maximumMilliseconds)
          : 750;
        report.comparison.push({
          ...summary,
          basis: old
            ? "actual-existing-operation"
            : "new-panel-fixed-interaction-budget",
          ...(old
            ? {
                beforeMedian: old.medianMilliseconds,
                beforeMaximum: old.maximumMilliseconds,
              }
            : {}),
          medianLimit,
          maximumLimit,
          passed:
            summary.medianMilliseconds <= medianLimit &&
            summary.maximumMilliseconds <= maximumLimit,
        });
      }
    }
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length && report.comparison.every((x) => x.passed);
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify({
      passed: report.passed,
      groups: report.summaries.length,
      errors: report.errors.length,
      failedBudgets: report.comparison.filter((x) => !x.passed).length,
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
