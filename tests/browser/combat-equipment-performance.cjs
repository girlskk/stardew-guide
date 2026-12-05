/* Only affected equipment interactions; actual candidate and unchanged budgets. */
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
const packs = readHandbook(candidate).profiles.modded.contentPacks.map(
  (x) => x.id,
);
const temporary = path.resolve(args.temp);
const output = path.resolve(args.output);
const knownOperations = [
  "equipment-activation",
  "equipment-effect",
  "equipment-detail",
];
const operations = (args.operations || knownOperations.join(",")).split(",");
assert(
  operations.every((value) => knownOperations.includes(value)) &&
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
  scope:
    "Equipment activation, actual ring effect selection, and same native " +
    "weapon detail only. Route/event to actual result and two paints; " +
    "automation actionability excluded. Five fresh contexts per " +
    "protocol/profile; no source overlays.",
  budget: {
    samples: 5,
    median: "before + max(50 ms, 25%)",
    maximum: "before + max(100 ms, 50%)",
  },
  selection: { operations },
  summaries: [],
  errors: [],
};
async function frameFor(page, category) {
  await page.waitForFunction(
    (category) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const a = f?.contentWindow.GuidePage;
      const c = a?.current().context;
      return (
        a?.isActive() &&
        c.view === "equipment" &&
        c.category === category &&
        f.contentDocument.querySelector(
          "#combat-tables>section:not([hidden]) tbody tr",
        )
      );
    },
    category,
    { timeout: 120000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  return frame;
}
async function route(page, category) {
  await page.evaluate(
    (category) => (location.hash = "#/combat/equipment/" + category),
    category,
  );
  const frame = await frameFor(page, category);
  await frame.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  return frame;
}
async function timedEvent(frame, selector, event, ready, action) {
  await frame.locator(selector).evaluate(
    (element, { event, ready }) => {
      element.addEventListener(
        event,
        () => {
          const start = performance.now();
          window.__equipmentTiming = { done: false };
          function check() {
            const category = GuidePage.current().context.category;
            const dialog = document.querySelector("#combat-detail-dialog");
            const effect = document.querySelector("#combat-effect").value;
            const done =
              ready === "effect"
                ? category === "rings" &&
                  effect !== "all" &&
                  document.querySelector(
                    "#combat-tables>section:not([hidden]) tbody tr",
                  )
                : dialog.open &&
                  document.querySelector("#combat-detail-body").textContent
                    .length > 0;
            if (done) {
              requestAnimationFrame(() =>
                requestAnimationFrame(
                  () =>
                    (window.__equipmentTiming = {
                      done: true,
                      duration: performance.now() - start,
                    }),
                ),
              );
            } else {
              requestAnimationFrame(check);
            }
          }
          requestAnimationFrame(check);
        },
        { capture: true, once: true },
      );
    },
    { event, ready },
  );
  await action();
  await frame.waitForFunction(() => window.__equipmentTiming?.done, null, {
    timeout: 120000,
  });
  return frame.evaluate(() => window.__equipmentTiming.duration);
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
            await frameFor(page, "melee");
            await page.evaluate(
              () => (location.hash = "#/combat/monsters/catalogue"),
            );
            await page.waitForFunction(
              () =>
                document
                  .querySelector("#app-content iframe:not([hidden])")
                  ?.contentWindow.GuidePage?.current().context.view ===
                "monsters",
            );
            const timings = {};
            const start = await page.evaluate(() => performance.now());
            await route(page, "melee");
            if (operations.includes("equipment-activation")) {
              timings["equipment-activation"] =
                (await page.evaluate(() => performance.now())) - start;
            }
            let frame = await route(page, "rings");
            const effectId = await frame.evaluate(
              () =>
                GuidePage.application()
                  .query({
                    role: "equipment",
                    category: "rings",
                    preferences: GuidePage.current().preferences,
                  })
                  .rows.find((r) => r.entityId === "(O)516").effectIds[0],
            );
            if (operations.includes("equipment-effect")) {
              timings["equipment-effect"] = await timedEvent(
                frame,
                "#combat-effect",
                "change",
                "effect",
                () => frame.locator("#combat-effect").selectOption(effectId),
              );
            } else {
              await frame.locator("#combat-effect").selectOption(effectId);
              await frame.evaluate(
                () =>
                  new Promise((r) =>
                    requestAnimationFrame(() => requestAnimationFrame(r)),
                  ),
              );
            }
            frame = await route(page, "melee");
            const name = await frame.evaluate(
              () => GuidePage.application().item("(W)14").record.name,
            );
            await frame.locator("#combat-search").fill(name);
            await frame.waitForFunction(() =>
              document.querySelector(
                '#combat-tables>section:not([hidden]) tr[data-record-id="(W)14"]',
              ),
            );
            const selector =
              '#combat-tables>section:not([hidden]) tr[data-record-id="(W)14"] [data-combat-open]';
            if (operations.includes("equipment-detail")) {
              timings["equipment-detail"] = await timedEvent(
                frame,
                selector,
                "click",
                "detail",
                () => frame.locator(selector).click(),
              );
            } else {
              await frame.locator(selector).click();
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
    report.comparison = before.summaries
      .filter((old) => operations.includes(old.operation))
      .map((old) => {
        const current = report.summaries.find(
          (x) =>
            x.protocol === old.protocol &&
            x.profile === old.profile &&
            x.operation === old.operation,
        );
        const medianLimit =
          old.medianMilliseconds + Math.max(50, 0.25 * old.medianMilliseconds);
        const maximumLimit =
          old.maximumMilliseconds +
          Math.max(100, 0.5 * old.maximumMilliseconds);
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
  report.passed = false;
  report.errors.push({ type: "fatal", message: error.stack });
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  console.error(error);
  process.exitCode = 1;
});
