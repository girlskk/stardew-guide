// Desktop table controls and direct filters on the generated handbook.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const SearchChoice = require("../helpers/cooking-search-choice.cjs");
const {
  openSettings,
  closeSettings,
  resetSettings,
  columnSnapshot,
  assertColumnSnapshot,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "cases",
      "profiles",
      "protocols",
    ].includes(key),
    "Unknown argument " + key,
  );
  args[key] = process.argv[i + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((item) => item.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
const actions = {
  "desktop-columns": desktopColumns,
  "desktop-direct-filters": desktopDirectFilters,
};
const cases = (args.cases || Object.keys(actions).join(",")).split(",");
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
assert(cases.every((id) => Object.hasOwn(actions, id)));
assert(
  profiles.every((id) => ["vanilla", "modded", "modded_susan"].includes(id)),
);
assert(protocols.every((id) => ["file", "http"].includes(id)));
assert(fs.statSync(path.resolve(args["build-root"])).isDirectory());
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "pc-filter-controls",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
    profiles: Object.keys(book.profiles),
  },
  buildRoot: path.resolve(args["build-root"]),
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    mode: "headless",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    desktop: {
      viewport: {
        width: 1440,
        height: 900,
      },
    },
  },
  scope:
    "Windows Chrome desktop filters and columns on the generated candidate.",
  selection: {
    cases,
    profiles,
    protocols,
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const reportFile = path.join(output, "chrome-pc-filter-controls.json");
const save = () =>
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
const snapshot = (frame) => frame.evaluate(() => window.GuidePage.current());
const state = async (frame) => (await snapshot(frame)).preferences;
async function settled(page) {
  await page.waitForFunction(
    () => {
      const [domain, view, season] = location.hash
        .split("?")[0]
        .replace(/^#\//, "")
        .split("/");
      const pageView =
        domain === "processing"
          ? view === "info"
            ? "info"
            : view === "animals"
              ? "products"
              : "processing"
          : view;
      const kind =
        domain === "crops"
          ? "planting"
          : domain === "processing"
            ? view === "animals"
              ? "animals"
              : "processing"
            : domain;
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading").hidden ||
        frame.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const c = api.current().context;
      return (
        c.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          c.season === (season || "spring"))
      );
    },
    null,
    {
      timeout: 90000,
    },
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
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settled(page);
}
async function press(control) {
  await control.click();
}
async function reveal(control) {
  for (let i = 0; i < 8; i++) {
    const closed = control
      .locator("xpath=ancestor::details[not(@open)]")
      .first();
    if (!(await closed.count())) {
      break;
    }
    await press(closed.locator(":scope > summary"));
  }
  await control.scrollIntoViewIfNeeded();
}
async function set(control, value) {
  await reveal(control);
  const type = await control.evaluate((node) =>
    node.tagName === "SELECT" ? "select" : node.type,
  );
  if (type === "select") {
    await control.selectOption(String(value));
  } else if (type === "checkbox") {
    if ((await control.isChecked()) !== value) {
      await press(control);
    }
  } else {
    await control.fill(String(value));
    await control.blur();
  }
}
async function rows(table) {
  return table
    .locator("tbody > tr")
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (node) => !node.hidden && getComputedStyle(node).display !== "none",
        )
        .map(
          (node) =>
            node.dataset.recordId ||
            node.dataset.plantId ||
            node.dataset.entityId ||
            node.dataset.fishId ||
            node.dataset.plantingId ||
            node.dataset.cropKey ||
            node.textContent,
        ),
    );
}
async function columnEdit(frame, table) {
  const id = await table.getAttribute("id");
  const settings = await openSettings(frame, id);
  await press(
    settings.panel
      .locator("[data-guide-column-visible]:not(:disabled):checked")
      .first(),
  );
  await press(
    settings.panel
      .locator("[data-guide-column-move=up]:not(:disabled)")
      .first(),
  );
  assert(await settings.details.evaluate((node) => node.open));
  await closeSettings(settings);
  return id;
}
async function desktopColumns(page) {
  const evidence = [];
  for (const [hash, selector, view] of [
    [
      "#/crops/planting/spring",
      "#season-spring table[data-planting-table-role=seasonal]",
      null,
    ],
    ["#/processing/crops/spring", "#priority-spring-matrix", "compare"],
    [
      "#/processing/crops/spring",
      "#priority-spring table.priority-table",
      "routes",
    ],
    ["#/fish/prices", "#raw-fish-table", null],
    ["#/animals/farming", "#animal-table", null],
    ["#/cooking/catalogue", "#cooking-catalogue-table", null],
  ]) {
    const frame = await route(page, hash);
    if (view) {
      await press(
        frame.locator("#priority-spring [data-processing-view=" + view + "]"),
      );
    }
    let table = frame.locator(selector);
    if (view === "routes" && !(await table.count())) {
      table = frame.locator("#priority-spring table:not(.processing-matrix)");
    }
    assert.equal(await table.count(), 1);
    assert(await table.isVisible());
    const id = await table.getAttribute("id");
    const settings = await openSettings(frame, id);
    const geometry = await settings.trigger.boundingBox();
    assert(geometry && geometry.height > 0);
    assert.equal(
      await settings.details.locator("[data-guide-columns-reset]").count(),
      1,
      "Reset lives inside the sole settings popup",
    );
    const initial = await columnSnapshot(table);
    await closeSettings(settings);
    await columnEdit(frame, table);
    assert.notDeepEqual(await columnSnapshot(table), initial);
    assert((await table.locator("thead th[hidden]").count()) > 0);
    await resetSettings(frame, id);
    await assertColumnSnapshot(table, initial);
    evidence.push({
      hash,
      tableId: id,
      view,
      settingsHeight: geometry.height,
      settingsReorder: true,
      settingsVisibility: true,
      immediate: true,
      oneEntry: true,
      resetInside: true,
    });
  }
  return evidence;
}
async function desktopDirectFilters(page) {
  const evidence = [];
  for (const view of ["planting", "woody", "processing"]) {
    const hash =
      view === "processing"
        ? "#/processing/crops/spring"
        : "#/crops/" + view + "/spring";
    let frame = await route(page, hash);
    const before = await state(frame);
    const control = frame.locator(".guide-season-select:visible");
    assert.equal(await control.count(), 1);
    await set(control, "summer");
    await page.waitForFunction(
      (expected) => location.hash === expected,
      view === "processing"
        ? "#/processing/crops/summer"
        : "#/crops/" + view + "/summer",
    );
    frame = await settled(page);
    assert.equal((await snapshot(frame)).context.season, "summer");
    assert.deepEqual(
      await state(frame),
      before,
      "PC immediate seasonal route preserves business preferences",
    );
    assert.equal(await frame.locator("dialog[open]").count(), 0);
    await set(frame.locator(".guide-season-select:visible"), "spring");
    await page.waitForFunction((expected) => location.hash === expected, hash);
    frame = await settled(page);
    assert.deepEqual(await state(frame), before);
    evidence.push({
      view,
      immediatePublicRoute: true,
      summerAndSpring: true,
      preferencesPreserved: true,
    });
  }
  let frame = await route(page, "#/crops/honey/spring");
  let before = await state(frame);
  let object = frame.locator(".guide-object-season-select:visible");
  assert.equal(await object.count(), 1);
  await set(object, "winter");
  assert.equal((await state(frame)).objectSeasons.honey, "winter");
  assert.equal(
    await page.evaluate(() => location.hash),
    "#/crops/honey/spring",
  );
  await set(object, before.objectSeasons.honey);
  assert.deepEqual(await state(frame), before);
  evidence.push({
    view: "honey",
    immediateObjectSeason: true,
    restored: true,
  });
  frame = await route(page, "#/animals/farming");
  assert.equal(await frame.locator("#animal-reset").count(), 0);
  await set(frame.locator("#days"), 35);
  await set(frame.locator("#hayDays"), 21);
  await set(frame.locator("#house"), "Barn");
  const device = frame
    .locator("#animal-device-picker input[type=checkbox]")
    .first();
  const deviceId = await device.getAttribute("value");
  await set(device, false);
  await set(
    frame.locator("#farming-source-picker input[type=checkbox]").first(),
    false,
  );
  await frame.locator("#animal-search").fill("__desktop_animal_clear__");
  for (const summary of await frame
    .locator("details[open] > summary:visible")
    .all()) {
    if (await summary.isVisible()) {
      await press(summary);
    }
  }
  const table = frame.locator("#animal-table");
  await columnEdit(frame, table);
  await press(
    table.locator("thead th[data-column-id=name] button.sort-button"),
  );
  before = await state(frame);
  const conditions = (await snapshot(frame)).conditions;
  await press(frame.locator("#animal-reset-filters"));
  const after = await state(frame);
  assert.equal(after.filters.house, "all");
  assert.equal(after.filters.animalSearch, "");
  assert.equal(after.devices[deviceId], before.devices[deviceId]);
  assert.equal(after.planning.days, 35);
  for (const key of [
    "planning",
    "devices",
    "columns",
    "visibleColumns",
    "sorts",
  ]) {
    assert.deepEqual(after[key], before[key], "PC clear preserves " + key);
  }
  assert.deepEqual((await snapshot(frame)).conditions, conditions);
  assert.equal(await frame.locator("dialog[open]").count(), 0);
  evidence.push({
    view: "farming",
    immediateScopedClear: true,
    deviceId,
    devicesPreserved: true,
    preserved: [
      "planning",
      "devices",
      "columns",
      "visibleColumns",
      "sorts",
      "conditions",
    ],
  });
  frame = await route(page, "#/cooking/ingredients");
  before = await state(frame);
  const ingredient = frame.locator("#cooking-ingredient-item");
  assert(await ingredient.isVisible());
  assert.equal(
    await ingredient.evaluate((node) => !!node.closest("#cooking-toolbar")),
    false,
  );
  const choice = await frame.evaluate(() => {
    const c = window.GuidePage.current();
    return window.GuidePage.application().project(c.preferences, c.conditions)
      .catalogue.ingredientItems[0].id;
  });
  await SearchChoice.choose(frame, "ingredient", choice);
  const count = (await rows(frame.locator("#cooking-ingredients-table")))
    .length;
  assert(count > 0);
  assert.equal(await frame.locator("dialog[open]").count(), 0);
  if (before.recipe.ingredientId) {
    await SearchChoice.choose(frame, "ingredient", before.recipe.ingredientId);
  } else {
    await SearchChoice.clearIngredient(frame);
  }
  assert.deepEqual(await state(frame), before);
  evidence.push({
    view: "ingredients",
    nativeIngredientId: choice,
    immediateReverseQueryRows: count,
    requiredOutsideToolbar: true,
    restored: true,
  });
  return evidence;
}
async function reviewFrames(page, identity, id) {
  if (
    identity.protocol !== "http" ||
    identity.profile !== "modded" ||
    id !== "desktop-columns"
  ) {
    return;
  }
  report.visualReview ||= [];
  await route(page, "#/crops/planting/spring");
  const desktop = path.join(temporary, "desktop-table-actions.png");
  await page.screenshot({
    path: desktop,
  });
  report.visualReview.push({
    path: desktop,
    profile: identity.profile,
    protocol: identity.protocol,
    viewport: page.viewportSize(),
    scope:
      "desktop planting: sole immediate table settings popup with reset inside",
  });
}
async function runCase(browser, url, identity, id) {
  const context = await browser.newContext({
    ...report.environment.desktop,
    deviceScaleFactor: 1,
    locale: report.environment.locale,
    timezoneId: report.environment.timezoneId,
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: profile === "vanilla" ? [] : packs,
        }),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions: {},
          events: {
            susan: profile === "modded_susan",
          },
          assumptions: {
            coalPrice: 250,
            hayPrice: 50,
            dailyLuck: 0,
          },
        }),
      );
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      id,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        id,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      id,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  report.running = {
    ...identity,
    id,
    startedAt: new Date().toISOString(),
  };
  save();
  let check;
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await settled(page);
    const evidence = await actions[id](page);
    await reviewFrames(page, identity, id);
    check = {
      ...identity,
      id,
      status: "passed",
      evidence,
    };
  } catch (error) {
    check = {
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    };
    try {
      check.dom = await page.evaluate(() => {
        const frame = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        const doc = frame?.contentDocument;
        return {
          hash: location.hash,
          kind: doc?.documentElement.dataset.appKind,
          state: frame?.contentWindow.GuidePage?.current().preferences,
          dialogs: [...doc.querySelectorAll("dialog[open]")].map((node) => ({
            id: node.id,
            text: node.textContent.slice(0, 1000),
          })),
        };
      });
    } catch {}
  } finally {
    await context.close();
  }
  report.checks.push(check);
  report.running = null;
  save();
  console.log(
    JSON.stringify({
      ...identity,
      id,
      status: check.status,
      error: check.error?.split("\n")[0],
    }),
  );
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
  await listenHttp(server, {
    startPort: 20100,
  });
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const id of cases) {
          await runCase(
            browser,
            urls[protocol],
            {
              protocol,
              profile,
            },
            id,
          );
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) => key !== "passed" && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
