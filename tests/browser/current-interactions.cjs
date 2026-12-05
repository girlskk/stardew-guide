// Actual current animal UI, foraging quality and public lifecycle in Windows Chrome.
// One PC viewport; no source injection, browser installation or timing claims.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const SCENARIOS = ["vanilla", "modded"];
const KINDS = [
  "planting",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
];
const CHECK_NAMES = Object.freeze({
  carriers:
    "native readable carriers retain all page bytes without activating them",
  toolbar: "one shared toolbar and two native configuration popovers",
  planning:
    "annual average pig planning scales explicit days and preserves zero and fractional inputs",
  foraging:
    "foraging levels price actual pig rows with independent game probabilities",
  cached:
    "cached activation closes popovers and current domain preferences restore",
  dispose:
    "disposing an actual page rejects late events and reload reconstructs it",
});
const INACTIVE_DATA = [
  "animal-data",
  "fish-data",
  "planting-method-data",
  "priority-record-data",
  "cooking-data",
  "combat-data",
];
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !process.argv[i + 1].startsWith("--"),
  );
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const name of ["candidate", "output", "temp", "playwright", "chrome"]) {
  assert.equal(typeof args[name], "string", "--" + name + " required");
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const profiles = readHandbook(candidate).profiles;
const packs = profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
assert.deepEqual(
  Object.keys(profiles).sort(),
  [...SCENARIOS].sort(),
  "Current reader exposes exactly two base profiles",
);
for (const scene of SCENARIOS) {
  assert.deepEqual(
    Object.keys(profiles[scene].pages).sort(),
    [...KINDS].sort(),
    scene + " exposes exactly six current domains",
  );
}
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const scope = args.scope || "all";
assert(["all", "carriers"].includes(scope));
const report = {
  scope,
  schemaVersion: 1,
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: { width: 1920, height: 1080 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const expected = ["file", "http"].flatMap((protocol) =>
  (scope === "carriers" ? ["vanilla"] : SCENARIOS).flatMap((profile) =>
    Object.entries(CHECK_NAMES)
      .filter(([key]) =>
        scope === "carriers"
          ? key === "carriers"
          : key !== "carriers" || profile === "vanilla",
      )
      .map(([, name]) => ({ protocol, profile, name })),
  ),
);
const identityKey = (row) =>
  JSON.stringify([row.protocol, row.profile, row.name]);
function save() {
  const seen = report.checks.map(identityKey);
  const expectedKeys = new Set(expected.map(identityKey));
  report.coverage = {
    expected: expected.length,
    notRun: expected.filter((row) => !seen.includes(identityKey(row))),
    duplicates: seen.filter((key, index) => seen.indexOf(key) !== index),
    unexpected: report.checks.filter(
      (row) => !expectedKeys.has(identityKey(row)),
    ),
  };
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    notRun: report.coverage.notRun.length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  fs.writeFileSync(
    path.join(output, "chrome-current-interactions.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
}
function finish(error) {
  report.finishedAt = new Date().toISOString();
  if (error) {
    report.fatalError = error.stack;
  }
  save();
  report.status =
    error ||
    Object.entries(report.counts).some(
      ([key, value]) => key !== "passed" && value,
    ) ||
    report.coverage.duplicates.length ||
    report.coverage.unexpected.length
      ? "failed"
      : "passed";
  save();
  return report.status;
}
const near = (actual, expected) =>
  assert(
    Math.abs(actual - expected) < 1e-7 * Math.max(1, Math.abs(expected)),
    actual + " != " + expected,
  );
async function settled(page) {
  await page.waitForFunction(
    () => {
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      return (
        iframe &&
        document.querySelector("#app-loading")?.hidden &&
        iframe.contentWindow?.GuideConditionRuntime &&
        iframe.contentDocument?.documentElement?.dataset.appKind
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
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => (location.hash = hash), hash);
  return settled(page);
}
async function control(frame, id, value) {
  const node = frame.locator("#" + id);
  const pickerId = await node.evaluate((node) => node.closest("details")?.id);
  if (pickerId && !(await node.isVisible())) {
    await frame.locator("#" + pickerId + " > summary").click();
  }
  if (await node.evaluate((node) => node.tagName === "SELECT")) {
    await node.selectOption(String(value));
  } else {
    await node.fill(String(value));
    await node.press("Tab");
  }
  if (pickerId) {
    await node.press("Escape");
  }
}
async function profession(page, parent, child = "") {
  const picker = page.locator("#app-profession-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  await picker
    .locator('[data-skill="foraging"][data-tier="5"]')
    .selectOption(parent);
  if (parent) {
    await picker
      .locator('[data-skill="foraging"][data-tier="10"]')
      .selectOption(child);
  }
  await page.keyboard.press("Escape");
  await settled(page);
}
const pig = (frame) => frame.locator('#animal-table tr[data-record-id="Pig"]');
const field = (frame, name) =>
  pig(frame)
    .locator('[data-animal-field="' + name + '"]')
    .getAttribute("data-sort-value")
    .then((value) => {
      assert.equal(
        typeof value,
        "string",
        "A numeric pig cell must expose its raw value",
      );
      assert.notEqual(value.trim(), "", "Missing raw values are not zero");
      const result = Number(value);
      assert(Number.isFinite(result), "A numeric pig cell must be finite");
      return result;
    });
function expectedGross(level, botanist = false, gatherer = false) {
  const gold = botanist ? 0 : Math.min(1, Math.fround(level / 30));
  const silver = botanist
    ? 0
    : (1 - gold) * Math.min(1, Math.fround(level / 15));
  const average = botanist
    ? 1250
    : (1 - gold - silver) * 625 + silver * 781 + gold * 937;
  return 84 * (gatherer ? 1.2 : 1) * average;
}
async function check(identity, name, action) {
  if (scope === "carriers" && name !== CHECK_NAMES.carriers) {
    return;
  }
  assert(Object.values(CHECK_NAMES).includes(name));
  try {
    const evidence = await action();
    report.checks.push({ ...identity, name, status: "passed", evidence });
    save();
  } catch (error) {
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      error: error.stack,
    });
    save();
    throw error;
  }
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    deviceScaleFactor: 1,
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({ contentPacks: profile === "vanilla" ? [] : packs }),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions: {},
          events: { susan: false },
          assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
        }),
      );
    },
    { ...identity, packs },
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
  try {
    await page.goto(url + "#/animals/farming", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    let frame = await settled(page);
    if (identity.profile === "vanilla") {
      await check(identity, CHECK_NAMES.carriers, async () => {
        const before = await page.evaluate(
          (ids) => ({
            frames: document.querySelectorAll("#app-content iframe").length,
            hosts: [
              ...document.querySelectorAll("template[data-guide-piece]"),
            ].map((node) => ({
              id: node.id,
              children: node.content.children.length,
              tag: node.content.children[0]?.tagName,
              hasSource:
                node.content.children[0]?.hasAttribute("data-guide-source"),
              nestedElements: node.content.children[0]?.children.length,
              scripts: node.content.querySelectorAll("script").length,
            })),
            inactiveData: ids.every(
              (id) => document.getElementById(id) === null,
            ),
          }),
          INACTIVE_DATA,
        );
        const expectedHosts = Object.keys(
          readHandbook(candidate).rawPayload.pieces,
        );
        assert.equal(before.hosts.length, expectedHosts.length);
        assert.deepEqual(
          before.hosts.map((host) => host.id).sort(),
          expectedHosts.sort(),
        );
        assert(before.inactiveData);
        assert(
          before.hosts.every(
            (host) =>
              host.children === 1 &&
              host.tag === "NOSCRIPT" &&
              host.hasSource &&
              host.nestedElements === 0 &&
              host.scripts === 0,
          ),
          "Native carriers hold raw text, not preactivated page DOM/scripts",
        );
        for (const [scene, bundle] of Object.entries(profiles)) {
          for (const [kind, expected] of Object.entries(bundle.pages)) {
            const result = await page.evaluate(
              ({ scene, kind, expected }) => {
                const manifest = JSON.parse(
                  document.querySelector("#app-payload").textContent,
                );
                const source = window.readGuidePage(
                  kind,
                  manifest.profiles[scene].inputs[kind],
                );
                return {
                  equal: source === expected,
                  bytes: new TextEncoder().encode(source).length,
                };
              },
              { scene, kind, expected },
            );
            assert(
              result.equal,
              scene +
                "/" +
                kind +
                " native source exactly equals the explicit actual reader",
            );
            assert.equal(result.bytes, Buffer.byteLength(expected));
          }
        }
        assert.equal(
          await page.locator("#app-content iframe").count(),
          before.frames,
          "Reading all twelve sources cannot mount extra frames",
        );
        assert.equal(
          await page
            .locator(INACTIVE_DATA.map((id) => "#" + id).join(","))
            .count(),
          0,
        );
        return {
          hosts: expectedHosts.length,
          pages: 12,
          allBytesEqual: true,
          activeFramesUnchanged: before.frames,
          inertScripts: 0,
        };
      });
    }
    await check(identity, CHECK_NAMES.toolbar, async () => {
      const contract = await frame.evaluate(() => {
        const state = window.GuidePage.current().preferences;
        const result = window.GuidePage.query("farming");
        return {
          version: state.schemaVersion,
          key: window.GuidePage.storageKey,
          application: typeof window.AnimalApplication?.create,
          visible: state.visibleColumns,
          records: result.records.map((record) => ({
            id: record.id,
            displayKeys: Object.keys(record.display),
            hasTopLevelName: Object.hasOwn(record, "name"),
          })),
        };
      });
      assert.equal(contract.version, 10);
      assert.match(contract.key, /^stardew-guide-animals-v10:/);
      assert.equal(contract.application, "function");
      assert(
        contract.records.length &&
          contract.records.every(
            (record) =>
              record.id &&
              record.displayKeys.includes("name") &&
              !record.hasTopLevelName,
          ),
      );
      for (const kind of ["farming", "products", "slime"]) {
        assert(contract.visible[kind].includes("name"));
      }
      assert.equal(await frame.locator("#animal-toolbar").count(), 1);
      assert(await frame.locator("#animal-toolbar").isVisible());
      for (const id of ["animal-planning-picker", "animal-pig-picker"]) {
        const popup = frame.locator("#" + id);
        assert(await popup.isVisible());
        assert.equal(await popup.evaluate((node) => node.open), false);
        await popup.locator("summary").click();
        assert.equal(await popup.evaluate((node) => node.open), true);
        await popup.locator("summary").press("Escape");
        assert.equal(await popup.evaluate((node) => node.open), false);
        assert(
          await popup
            .locator("summary")
            .evaluate((node) => node === document.activeElement),
        );
        await popup.locator("summary").click();
        await frame.locator("main").click({ position: { x: 4, y: 4 } });
        assert.equal(await popup.evaluate((node) => node.open), false);
      }
      assert.equal(
        await frame
          .locator("#pigQuality,#pigDays,#season,#coal,#hayPrice,#luck")
          .count(),
        0,
        "Retired local or manual-quality controls are absent",
      );
      return { toolbar: 1, popovers: 2, escapeFocus: true, outsideClose: true };
    });
    await check(identity, CHECK_NAMES.planning, async () => {
      const defaults = await frame.evaluate(
        () => window.GuidePage.current().preferences.planning,
      );
      assert.equal(defaults.days, 28);
      assert.equal(defaults.pigForageDaysPerSeason, 17.3);
      assert.equal(defaults.truffles, 3);
      assert.equal(Object.hasOwn(defaults, "pigDays"), false);
      assert.equal(Object.hasOwn(defaults, "season"), false);
      await control(frame, "hayDays", 0);
      await control(frame, "foragingLevel", 0);
      await profession(page, "");
      const picker = frame.locator("#animal-device-picker");
      await picker.locator("summary").click();
      await picker.locator('[data-device-picker-action="none"]').click();
      await page.keyboard.press("Escape");
      // Independently specified units: period / 28 * annual-average days per season * explicit truffles.
      // Native truffle 430 at level 0 is ordinary quality, 625 g each; no model/application oracle.
      const cases = [
        { days: 28, average: 17.3, truffles: 3, units: 51.9 },
        { days: 56, average: 17.3, truffles: 3, units: 103.8 },
        { days: 112, average: 28, truffles: 3, units: 336 },
        { days: 1, average: 28, truffles: 3, units: 3 },
        { days: 28, average: 0, truffles: 3, units: 0 },
        { days: 21, average: 13.25, truffles: 2.5, units: 24.84375 },
        { days: 28, average: 17.3, truffles: 0, units: 0 },
      ];
      for (const sample of cases) {
        await control(frame, "days", sample.days);
        await control(frame, "pigForageDaysPerSeason", sample.average);
        await control(frame, "truffles", sample.truffles);
        near(await field(frame, "units"), sample.units);
        near(await field(frame, "raw"), sample.units * 625);
        near(await field(frame, "net"), sample.units * 625);
        near(await field(frame, "daily"), (sample.units * 625) / sample.days);
      }
      await control(frame, "truffles", 3);
      await control(frame, "hayDays", 7);
      near(await field(frame, "feed"), 350);
      near(await field(frame, "units"), 51.9);
      near(await field(frame, "raw"), 32087.5);
      near(await field(frame, "net"), 32087.5);
      await control(frame, "hayDays", 0);
      return {
        cases,
        defaultAverageDaysPerSeason: 17.3,
        zeroOutputIsZero: true,
        feed: { days: 7, cost: 350, net: 32087.5 },
        unit: "g per explicit calculation period; native Pig / 430; independent expected quantities",
      };
    });
    await check(identity, CHECK_NAMES.foraging, async () => {
      await control(frame, "days", 28);
      await control(frame, "hayDays", 0);
      await control(frame, "pigForageDaysPerSeason", 28);
      await control(frame, "truffles", 3);
      await profession(page, "");
      const values = [];
      for (const level of [0, 10, 15, 30]) {
        await control(frame, "foragingLevel", level);
        const expected = expectedGross(level);
        near(await field(frame, "units"), 84);
        near(await field(frame, "raw"), expected);
        near(await field(frame, "net"), expected);
        near(await field(frame, "daily"), expected / 28);
        values.push({ level, gross: expected });
      }
      await profession(page, "13", "16");
      near(await field(frame, "units"), 100.8);
      near(await field(frame, "raw"), 126000);
      await control(frame, "foragingLevel", 0);
      near(await field(frame, "raw"), 126000);
      assert(
        (
          await frame.locator("#truffle-quality-summary").textContent()
        ).includes("植物学家"),
      );
      await profession(page, "13", "17");
      await control(frame, "foragingLevel", 10);
      near(await field(frame, "raw"), expectedGross(10, false, true));
      assert(
        !(
          await frame.locator("#truffle-quality-summary").textContent()
        ).includes("植物学家"),
      );
      for (const child of ["14", "15"]) {
        await profession(page, "12", child);
        near(await field(frame, "units"), 84);
        near(await field(frame, "raw"), expectedGross(10));
      }
      await profession(page, "");
      near(await field(frame, "raw"), expectedGross(10));
      await control(frame, "pigForageDaysPerSeason", 0);
      near(await field(frame, "units"), 0);
      near(await field(frame, "raw"), 0);
      await control(frame, "pigForageDaysPerSeason", 28);
      return {
        levels: values,
        botanistWithGatherer: 126000,
        foresterChildrenNoForagePriceEffect: ["14", "15"],
        units: 84,
        unit: "g / 28 days, 28 average forage days per season, zero hay, direct sale",
      };
    });
    await check(identity, CHECK_NAMES.cached, async () => {
      await control(frame, "days", 21);
      await control(frame, "pigForageDaysPerSeason", 13.25);
      await control(frame, "truffles", 2.5);
      await frame.locator("#animal-pig-picker > summary").click();
      const handle = await page
        .locator("#app-content iframe:not([hidden])")
        .elementHandle();
      await handle.evaluate(
        (node) => (node.__currentInteractionIdentity = "retained"),
      );
      await route(page, "#/fish/prices");
      assert.equal(
        await frame.locator("#animal-pig-picker").evaluate((node) => node.open),
        false,
      );
      assert.equal(
        await frame.evaluate(() => window.GuidePage.isActive()),
        false,
      );
      await handle.evaluate((node) =>
        node.contentWindow.postMessage(
          { type: "stardew-route", protocolVersion: 1, view: "farming" },
          "*",
        ),
      );
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      assert.equal(
        await frame.evaluate(() => window.GuidePage.isActive()),
        false,
        "A late valid parent route cannot activate a hidden iframe",
      );
      frame = await route(page, "#/animals/products");
      assert.equal(
        await page
          .locator("#app-content iframe:not([hidden])")
          .evaluate((node) => node.__currentInteractionIdentity),
        "retained",
      );
      assert(await frame.locator("#animal-toolbar").isVisible());
      assert.equal(
        await frame.locator("#animal-planning-picker").isVisible(),
        false,
      );
      assert.equal(
        await frame.locator("#animal-pig-picker").isVisible(),
        false,
      );
      frame = await route(page, "#/animals/farming");
      assert.equal(await frame.locator("#days").inputValue(), "21");
      assert.equal(
        await frame.locator("#pigForageDaysPerSeason").inputValue(),
        "13.25",
      );
      assert.equal(await frame.locator("#truffles").inputValue(), "2.5");
      assert.equal(
        await frame.locator("#animal-pig-picker").evaluate((node) => node.open),
        false,
      );
      await handle.dispose();
      return {
        cachedIdentity: true,
        planningDays: 21,
        averageForageDaysPerSeason: 13.25,
        truffles: 2.5,
        hiddenOwnerInactive: true,
        lateValidRouteIgnored: true,
      };
    });
    await check(identity, CHECK_NAMES.dispose, async () => {
      const before = await frame.evaluate(() =>
        localStorage.getItem(window.GuidePage.storageKey),
      );
      const result = await frame.evaluate(() => {
        const days = document.querySelector("#days");
        window.GuidePage.dispose();
        const table = document.querySelector("#animal-table");
        const afterDispose = table.innerHTML;
        const clearedRows = table.querySelectorAll("tbody tr").length;
        const clearedSettings = table
          .closest(".scroll")
          .querySelectorAll("[data-guide-table-settings]").length;
        days.value = "1";
        days.dispatchEvent(new Event("change", { bubbles: true }));
        window.GuidePage.updateConditions(
          window.GuideConditionRuntime.current(),
        );
        const reactivated = window.GuidePage.activate();
        return {
          disposed: window.GuidePage.isDisposed(),
          active: window.GuidePage.isActive(),
          reactivated,
          clearedRows,
          clearedSettings,
          storage: localStorage.getItem(window.GuidePage.storageKey),
          afterDispose,
          afterLate: table.innerHTML,
        };
      });
      assert.equal(result.disposed, true);
      assert.equal(result.active, false);
      assert.equal(result.reactivated, false);
      assert.equal(result.clearedRows, 0, "Disposal releases rendered rows");
      assert.equal(
        result.clearedSettings,
        0,
        "Disposal releases table settings",
      );
      assert.equal(result.storage, before);
      assert.equal(
        result.afterLate,
        result.afterDispose,
        "Late events cannot repaint after the cleanup boundary",
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      frame = await settled(page);
      assert.equal(
        await frame.evaluate(() => window.GuidePage.isDisposed()),
        false,
      );
      assert.equal(
        await frame.evaluate(() => window.GuidePage.isActive()),
        true,
      );
      assert.equal(await frame.locator("#days").inputValue(), "21");
      assert.equal(
        await frame.locator("#pigForageDaysPerSeason").inputValue(),
        "13.25",
      );
      assert.equal(await frame.locator("#truffles").inputValue(), "2.5");
      return { lateChangesIgnored: true, currentPreferenceRestored: true };
    });
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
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
  await listenHttp(server);
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      for (const profile of scope === "carriers" ? ["vanilla"] : SCENARIOS) {
        await scenario(browser, urls[protocol], { protocol, profile });
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  finish();
  console.log(JSON.stringify({ status: report.status, counts: report.counts }));
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  finish(error);
  console.error(error);
  process.exitCode = 1;
});
