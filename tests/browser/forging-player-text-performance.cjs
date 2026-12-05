/* Bounded affected-entry benchmark against actual before/after artifacts. */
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
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
  );
  args[key] = process.argv[i + 1];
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
      "profiles",
      "protocols",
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
  (pack) => pack.id,
);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
for (const folder of [path.dirname(output), temporary]) {
  fs.mkdirSync(folder, { recursive: true });
}
const catalogue = [
  {
    id: "forge",
    hash: "#/combat/forging/forge",
    kind: "combat",
    view: "forging",
    table: "#combat-forging-forge-table",
  },
  {
    id: "enchant",
    hash: "#/combat/forging/enchant",
    kind: "combat",
    view: "forging",
    table: "#combat-forging-enchant-table",
  },
  {
    id: "rings",
    hash: "#/combat/forging/rings",
    kind: "combat",
    view: "forging",
    table: "#combat-forging-rings-table",
  },
  {
    id: "reforge",
    hash: "#/combat/forging/reforge",
    kind: "combat",
    view: "forging",
    table: "#combat-forging-reforge-table",
  },
  {
    id: "workshop",
    hash: "#/combat/forging/workshop",
    kind: "combat",
    view: "forging",
    profiles: ["modded"],
    table: "#combat-workshop [data-combat-workshop-group=alloyingSlot] table",
  },
  {
    id: "skills",
    hash: "#/combat/skills/catalogue",
    kind: "combat",
    view: "skills",
    profiles: ["modded"],
    table: "#combat-skills-catalogue-table",
  },
];
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  operations: (args.operations || catalogue.map((op) => op.id).join(",")).split(
    ",",
  ),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  operations: catalogue.map((op) => op.id),
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((id) => allowed.includes(id)),
  );
}
const operations = catalogue.filter((op) =>
  selection.operations.includes(op.id),
);
const report = {
  schemaVersion: 1,
  batch: "forging-player-text",
  phase: args.phase,
  candidate: { path: candidate, bytes: bytes.length },
  startedAt: new Date().toISOString(),
  selection,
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
  methodology: {
    samplesPerGroup: 5,
    start:
      "Actual parent hash navigation after the unchanged cooking catalogue has settled.",
    completion:
      "Exact active domain/view and a visible nonempty target table, " +
      "followed by two child animation frames; unsupported vanilla " +
      "independent skills are explicitly inapplicable.",
    setup:
      "Every selected entry is preceded by untimed cooking-catalogue " +
      "navigation. Declared selected order is identical before/after within " +
      "each fresh browser context. No source overlays, preference mutation " +
      "or unrelated performance samples.",
    executionOrder: operations.map((op) => op.id),
    presentation: "Windows Chrome desktop.",
  },
  budget: {
    median: "before + max(50 ms, 25%)",
    maximum: "before + max(100 ms, 50%)",
  },
  summaries: [],
  errors: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
async function currentFrame(page, spec) {
  await page.waitForFunction(
    ({ kind, view }) => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        frame?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === view &&
        frame.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    { kind: spec.kind, view: spec.view },
    { timeout: 120000 },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    return await host.contentFrame();
  } finally {
    await host.dispose();
  }
}
async function neutral(page) {
  await page.evaluate(() => (location.hash = "#/cooking/catalogue"));
  const frame = await currentFrame(page, {
    kind: "cooking",
    view: "catalogue",
  });
  await frame
    .locator("#cooking-catalogue-table tbody tr")
    .first()
    .waitFor({ state: "visible" });
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function measure(page, spec) {
  await neutral(page);
  await page.evaluate((hash) => {
    window.__forgingPlayerTextStart = performance.now();
    location.hash = hash;
  }, spec.hash);
  const frame = await currentFrame(page, spec);
  if (spec.panel) {
    await frame.locator(spec.panel).click();
  }
  await frame.locator(spec.table).waitFor({ state: "visible" });
  await frame
    .locator(spec.table + " tbody tr")
    .first()
    .waitFor({ state: "visible" });
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const duration = await page.evaluate(
    () => performance.now() - window.__forgingPlayerTextStart,
  );
  const rows = await frame.locator(spec.table + " tbody tr").count();
  assert(Number.isFinite(duration) && duration > 0 && rows > 0);
  return { duration, rows };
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
  const browser = await chromium.launch({
    headless: true,
    executablePath: path.resolve(args.chrome),
    env: { ...process.env, TEMP: temporary, TMP: temporary },
  });
  report.environment.chrome = browser.version();
  const measurements = [];
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (let repetition = 1; repetition <= 5; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport: report.environment.viewport,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (ids) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({ contentPacks: ids }),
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
          try {
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/cooking/catalogue",
              { waitUntil: "domcontentloaded" },
            );
            for (const spec of operations.filter(
              (spec) => !spec.profiles || spec.profiles.includes(profile),
            )) {
              const measured = await measure(page, spec);
              measurements.push({
                ...identity,
                operation: spec.id,
                ...measured,
              });
            }
          } catch (error) {
            report.errors.push({
              ...identity,
              type: "flow",
              message: error.stack,
            });
            throw error;
          } finally {
            await context.close();
            save();
          }
          console.log(JSON.stringify(identity));
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  for (const protocol of selection.protocols) {
    for (const profile of selection.profiles) {
      for (const spec of operations.filter(
        (spec) => !spec.profiles || spec.profiles.includes(profile),
      )) {
        const samples = measurements.filter(
          (row) =>
            row.protocol === protocol &&
            row.profile === profile &&
            row.operation === spec.id,
        );
        assert.equal(samples.length, 5);
        const values = samples.map((row) => row.duration).sort((a, b) => a - b);
        report.summaries.push({
          protocol,
          profile,
          operation: spec.id,
          samples: 5,
          medianMilliseconds: values[2],
          maximumMilliseconds: values[4],
          nonemptyRows: samples.map((row) => row.rows),
        });
      }
    }
  }
  if (args.phase === "after") {
    assert(args.baseline);
    const baseline = JSON.parse(
      fs.readFileSync(path.resolve(args.baseline), "utf8"),
    );
    const key = (row) =>
      JSON.stringify([row.protocol, row.profile, row.operation]);
    assert.equal(baseline.passed, true);
    assert.deepEqual(baseline.environment, report.environment);
    assert.deepEqual(baseline.selection, selection);
    assert.deepEqual(baseline.methodology, report.methodology);
    const before = new Map(baseline.summaries.map((row) => [key(row), row]));
    report.comparison = report.summaries.map((row) => {
      const old = before.get(key(row));
      assert(old);
      const medianLimit =
        old.medianMilliseconds + Math.max(50, old.medianMilliseconds * 0.25);
      const maximumLimit =
        old.maximumMilliseconds + Math.max(100, old.maximumMilliseconds * 0.5);
      return {
        ...row,
        beforeMedian: old.medianMilliseconds,
        beforeMaximum: old.maximumMilliseconds,
        medianLimit,
        maximumLimit,
        passed:
          row.medianMilliseconds <= medianLimit &&
          row.maximumMilliseconds <= maximumLimit,
      };
    });
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    (!report.comparison || report.comparison.every((row) => row.passed));
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      groups: report.summaries.length,
      errors: report.errors.length,
      failedBudgets:
        report.comparison?.filter((row) => !row.passed).length || 0,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.passed = false;
  report.errors.push({ type: "fatal", message: error.stack });
  save();
  console.error(error);
  process.exitCode = 1;
});
