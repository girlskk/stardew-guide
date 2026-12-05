/* Actual artifact: affected reward/source and location detail interactions only. */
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
for (const dir of [temporary, path.dirname(output)]) {
  fs.mkdirSync(dir, { recursive: true });
}
const knownOperations = [
  {
    id: "ring-sources",
    role: "equipment",
    category: "rings",
    entityId: "(O)516",
    attribute: "data-combat-acquisition-open",
  },
  {
    id: "trinket-sources",
    role: "equipment",
    category: "trinkets",
    entityId: "(TR)FrogEgg",
    attribute: "data-combat-acquisition-open",
  },
  {
    id: "location-detail",
    role: "locations",
    category: "catalogue",
    entityId: "Woods",
    attribute: "data-combat-open",
  },
  {
    id: "monster-rewards",
    role: "monsters",
    category: "catalogue",
    entityId: "Green Slime",
    attribute: "data-combat-relation-open",
    section: "monster-drops",
  },
  {
    id: "skill-branches",
    role: "skills",
    category: "catalogue",
    profiles: ["modded"],
    attribute: "data-combat-relation-open",
    section: "skill-branches",
  },
  {
    id: "enchantment-result",
    role: "forging",
    category: "enchant",
    entityId: "StardewValley.Tool.Forge:PrismaticShard",
    resultId: "StardewValley.Tool.Forge:PrismaticShard:Artful",
    attribute: "data-combat-open",
  },
];
const selected = (
  args.operations ||
  knownOperations
    .slice(0, 4)
    .map((x) => x.id)
    .join(",")
).split(",");
assert(
  selected.length &&
    new Set(selected).size === selected.length &&
    selected.every((id) => knownOperations.some((op) => op.id === id)),
);
const operations = knownOperations.filter((op) => selected.includes(op.id));
const applicable = (op, profile) =>
  !op.profiles || op.profiles.includes(profile);
const report = {
  rowContract:
    "Native Woods/Green Slime pair scopes remain pinned. Skills use the " +
    "first actual native skill; enchantment before uses the original " +
    "operation, after uses its Artful result row. Result scope changes are " +
    "explicit, not an algorithm-speedup claim.",
  selection: {
    operations: selected,
    executionOrder: operations.map((op) => op.id),
    preconditions:
      "Only selected applicable operations execute, in the declared " +
      "catalogue order, within each fresh context. No unselected " +
      "ring/trinket prewarming or measurements.",
  },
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
    "Selected affected actual main-table clicks to nonempty dialog and two " +
    "paints; PC Windows Chrome, file/HTTP × applicable vanilla/Mod × five " +
    "fresh contexts. Identical event/readiness definition before/after, no " +
    "source overlay. Independent Mod skills are not applicable to vanilla.",
  budget: {
    samples: 5,
    median: "before + max(50 ms, 25%)",
    maximum: "before + max(100 ms, 50%)",
  },
  notApplicable: operations.flatMap((op) =>
    ["file", "http"].flatMap((protocol) =>
      ["vanilla", "modded"]
        .filter((profile) => !applicable(op, profile))
        .map((profile) => ({
          protocol,
          profile,
          operation: op.id,
          reason:
            "Current vanilla catalogue has no independent skills; no fabricated timing.",
        })),
    ),
  ),
  summaries: [],
  errors: [],
};
async function frameFor(page, op) {
  await page.waitForFunction(
    (op) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const a = f?.contentWindow.GuidePage;
      const c = a?.current().context;
      return (
        a?.isActive() &&
        c.view === op.role &&
        c.category === op.category &&
        f.contentDocument.querySelector(
          "#combat-tables>section:not([hidden]) tbody tr",
        )
      );
    },
    op,
    { timeout: 120000 },
  );
  const h = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const f = await h.contentFrame();
  await h.dispose();
  return f;
}
async function measure(page, op) {
  await page.evaluate(
    (op) => (location.hash = "#/combat/" + op.role + "/" + op.category),
    op,
  );
  const frame = await frameFor(page, op);
  const target = await frame.evaluate(
    ({ op, phase }) => {
      const a = GuidePage.application();
      const s = GuidePage.current();
      const rows = a.query({
        role: op.role,
        category: op.category,
        preferences: s.preferences,
      }).rows;
      const kind =
        op.role === "equipment"
          ? "item"
          : op.role === "locations"
            ? "location"
            : op.role === "skills"
              ? "skill"
              : op.role === "forging"
                ? "operation"
                : "monster";
      const entityId = op.entityId || rows[0].entityId;
      const entity = a.entity(kind, entityId);
      if (!entity) {
        throw Error("Missing actual native target " + op.id);
      }
      const rowId =
        op.id === "enchantment-result" && phase === "after"
          ? JSON.stringify(["enchantment-result", entityId, op.resultId])
          : entityId;
      const derived =
        op.id === "enchantment-result" && phase === "after"
          ? rows.find((row) => row.id === rowId)
          : null;
      if (op.id === "enchantment-result" && phase === "after" && !derived) {
        throw Error("Missing actual native result row " + op.resultId);
      }
      return { entityId, name: derived?.name || entity.record.name, rowId };
    },
    { op, phase: args.phase },
  );
  await frame.locator("#combat-search").fill(target.name);
  const row = ["equipment", "skills", "forging"].includes(op.role)
    ? frame.locator("tr[data-record-id=" + JSON.stringify(target.rowId) + "]")
    : frame.locator(
        "tr[data-entity-id=" +
          JSON.stringify(target.entityId) +
          "][data-source-kind=monster]" +
          (op.role === "locations"
            ? '[data-monster-id="Green Slime"]'
            : "[data-location-id=Woods]"),
      );
  const button = row
    .locator(
      "[" +
        op.attribute +
        "]" +
        (op.section
          ? "[data-combat-relation-section=" + JSON.stringify(op.section) + "]"
          : ""),
    )
    .first();
  await button.waitFor({ state: "visible" });
  await button.evaluate((button) =>
    button.addEventListener(
      "click",
      () => {
        const start = performance.now();
        window.__unifiedRewardTiming = { done: false };
        function check() {
          const dialog = document.getElementById("combat-detail-dialog");
          if (
            dialog.open &&
            document.getElementById("combat-detail-body").textContent.length
          ) {
            requestAnimationFrame(() =>
              requestAnimationFrame(
                () =>
                  (window.__unifiedRewardTiming = {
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
    ),
  );
  await button.click();
  await frame.waitForFunction(() => window.__unifiedRewardTiming?.done, null, {
    timeout: 120000,
  });
  const duration = await frame.evaluate(
    () => window.__unifiedRewardTiming.duration,
  );
  await frame.locator("#combat-detail-close").click();
  await frame.waitForFunction(
    () => !document.getElementById("combat-detail-dialog").open,
  );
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
      for (const profile of ["vanilla", "modded"].filter((profile) =>
        operations.some((op) => applicable(op, profile)),
      )) {
        for (let repetition = 1; repetition <= 5; repetition++) {
          const identity = { protocol, profile, repetition };
          const context = await browser.newContext({
            viewport: report.environment.viewport,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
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
            const first = operations.find((op) => applicable(op, profile));
            assert(first);
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/combat/" +
                first.role +
                "/" +
                first.category,
              { waitUntil: "domcontentloaded" },
            );
            const timings = {};
            for (const op of operations) {
              if (applicable(op, profile)) {
                timings[op.id] = await measure(page, op);
              }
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
      for (const op of operations) {
        if (applicable(op, profile)) {
          const values = samples
            .filter((x) => x.protocol === protocol && x.profile === profile)
            .map((x) => x.timings[op.id])
            .sort((a, b) => a - b);
          assert.equal(values.length, 5);
          assert(values.every(Number.isFinite));
          report.summaries.push({
            protocol,
            profile,
            operation: op.id,
            samples: 5,
            medianMilliseconds: values[2],
            maximumMilliseconds: values[4],
          });
        }
      }
    }
  }
  if (args.phase === "after") {
    assert(args.baseline);
    const before = JSON.parse(
      fs.readFileSync(path.resolve(args.baseline), "utf8"),
    );
    assert.deepEqual(before.environment, report.environment);
    assert.deepEqual(before.selection, report.selection);
    report.comparison = report.summaries.map((current) => {
      const old = before.summaries.find(
        (x) =>
          x.protocol === current.protocol &&
          x.profile === current.profile &&
          x.operation === current.operation,
      );
      assert(old);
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
