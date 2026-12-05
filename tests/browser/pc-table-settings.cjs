// Desktop table settings on the generated handbook.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  openSettings,
  closeSettings,
  assertNoColumnDragging,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const option = process.argv[index];
  const name = option?.slice(2);
  assert(
    option?.startsWith("--") && process.argv[index + 1],
    "Explicit --name value required",
  );
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "profiles",
      "protocols",
      "cases",
    ].includes(name),
    "Unknown argument " + name,
  );
  assert(!Object.hasOwn(args, name), "Duplicate argument " + name);
  args[name] = process.argv[index + 1];
}
for (const name of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[name], "--" + name + " required");
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((value) => value.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
assert(fs.statSync(path.resolve(args["build-root"])).isDirectory());
const actions = {
  "pc-columns": pcColumns,
};
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
const cases = (args.cases || Object.keys(actions).join(",")).split(",");
for (const [values, allowed] of [
  [profiles, ["vanilla", "modded", "modded_susan"]],
  [protocols, ["file", "http"]],
  [cases, Object.keys(actions)],
]) {
  assert(
    values.length &&
      new Set(values).size === values.length &&
      values.every((value) => allowed.includes(value)),
    "Invalid or duplicate selection",
  );
}
const viewports = {
  pc: {
    width: 1920,
    height: 1080,
  },
};
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "pc-table-settings",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: path.resolve(args["build-root"]),
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    deviceScaleFactor: 1,
    viewports,
  },
  methodology: {
    artifact:
      "Actual declared candidate only; no source replacement, product function wrapping or application re-query.",
    columns:
      "Five page kinds including processing matrix and routes. " +
      "No drag or keyboard reorder controls; public " +
      "immediate UI settings/sort and canonical storage.",
  },
  selection: {
    profiles,
    protocols,
    cases,
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-pc-table-settings.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const stored = (frame) =>
  frame.evaluate(() => localStorage.getItem(window.GuidePage.storageKey));
async function contextFor(browser, profile) {
  const context = await browser.newContext({
    viewport: viewports.pc,
    deviceScaleFactor: 1,
    locale: report.environment.locale,
    timezoneId: report.environment.timezoneId,
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (
        window !== top ||
        !["file:", "http:", "https:"].includes(location.protocol)
      ) {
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
      profile,
      packs,
    },
  );
  return context;
}
function watchErrors(page, identity, id, context = "main") {
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      id,
      context,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        id,
        context,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      id,
      context,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
}
const paint = (scope) =>
  scope.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function settled(page) {
  await page.waitForFunction(
    () => {
      const parts = location.hash.split("?")[0].replace(/^#\//, "").split("/");
      const [domain, view] = parts;
      const season = ["spring", "summer", "fall", "winter", "all"].includes(
        parts[2],
      )
        ? parts[2]
        : "spring";
      const pageView =
        domain === "processing"
          ? view === "info"
            ? "info"
            : view === "animals"
              ? "catalogue"
              : view === "devices"
                ? "devices"
                : "processing"
          : view;
      const kind =
        domain === "crops"
          ? "planting"
          : domain === "processing"
            ? view === "animals"
              ? "animals"
              : view === "fish"
                ? "fish"
                : "processing"
            : domain;
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading")?.hidden ||
        frame.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const context = api.current().context;
      return (
        context.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          context.season === season) &&
        JSON.stringify(context.entity || null) ===
          JSON.stringify(
            window.GuidePageContext.entityFromHash(
              location.hash,
              domain,
              view,
            ) || null,
          )
      );
    },
    null,
    {
      timeout: 90000,
    },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await host.contentFrame();
  await host.dispose();
  await paint(frame);
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settled(page);
}
const specs = [
  {
    hash: "#/crops/planting/spring",
    selector:
      "#season-spring-panel-all table[data-planting-table-role=seasonal]",
    sort: "net",
  },
  {
    hash: "#/processing/crops/spring",
    selector: "#priority-spring-matrix",
    sort: "raw",
    view: "compare",
  },
  {
    hash: "#/processing/crops/spring",
    selector: "#priority-spring table:not(.processing-matrix)",
    sort: "sale",
    view: "routes",
  },
  {
    hash: "#/fish/prices",
    selector: "#raw-fish-table",
    sort: "price-normal",
  },
  {
    hash: "#/animals/farming",
    selector: "#animal-table",
    sort: "daily",
  },
  {
    hash: "#/cooking/catalogue",
    selector: "#cooking-catalogue-table",
    sort: "price",
  },
];
async function tableFor(page, spec) {
  const frame = await route(page, spec.hash);
  if (spec.view) {
    const button = frame.locator(
      "#priority-spring [data-processing-view=" +
        JSON.stringify(spec.view) +
        "]",
    );
    await button.click();
    await paint(frame);
  }
  const table = frame.locator(spec.selector);
  assert.equal(await table.count(), 1);
  assert(await table.isVisible());
  return {
    frame,
    table,
  };
}
const order = (table) =>
  table
    .locator("thead tr")
    .first()
    .locator("th")
    .evaluateAll((headers) => headers.map((header) => header.dataset.columnId));
async function inspectColumnSettings(table) {
  await assertNoColumnDragging(table);
  const info = await table.evaluate((table) => ({
    id: table.id,
    kind: document.documentElement.dataset.appKind,
    columns: table.tHead.rows[0].cells.length,
  }));
  assert(info.columns > 2);
  return {
    ...info,
    settingsOnly: true,
  };
}
async function aligned(table) {
  return table.evaluate((table) => {
    const ids = [...table.tHead.rows[0].cells].map(
      (cell) => cell.dataset.columnId,
    );
    return {
      order: ids,
      fixedFirst:
        table.id === "cooking-catalogue-table"
          ? ids[0] === "comparison" && ids[1] === "name"
          : ids[0] === "name",
      aligned: [...table.tBodies[0].rows].every(
        (row) =>
          JSON.stringify(
            [...row.cells].map((cell) => cell.dataset.columnId),
          ) === JSON.stringify(ids),
      ),
    };
  });
}
async function assertSaved(frame) {
  const current = await state(frame);
  const raw = await stored(frame);
  assert.notEqual(
    raw,
    null,
    "An actual column operation saves current preferences",
  );
  assert.deepEqual(
    JSON.parse(raw),
    current,
    "Saved preferences match the canonical current snapshot",
  );
  return current;
}
async function settingsExercise(frame, table) {
  const original = await order(table);
  const settings = await openSettings(frame, table);
  const movable = settings.panel
    .locator(".guide-column-setting")
    .filter({
      has: frame.locator("[data-guide-column-visible]:checked:enabled"),
    })
    .filter({
      has: frame.locator("[data-guide-column-move=up]:enabled"),
    })
    .first();
  const selected = await movable.getAttribute("data-guide-column-id");
  assert(
    selected,
    "A visible column can move above its preceding nonfixed neighbor",
  );
  const row = settings.panel.locator(
    ".guide-column-setting[data-guide-column-id=" +
      JSON.stringify(selected) +
      "]",
  );
  const up = row.locator("[data-guide-column-move=up]");
  const down = row.locator("[data-guide-column-move=down]");
  assert(!(await up.isDisabled()));
  const press = (control) => control.click();
  await press(up);
  await paint(frame);
  assert.equal(
    (await order(table)).indexOf(selected),
    original.indexOf(selected) - 1,
  );
  await assertSaved(frame);
  await press(down);
  await paint(frame);
  assert.deepEqual(
    await order(table),
    original,
    "Reverse settings move restores full order",
  );
  const check = row.locator(
    "[data-guide-column-visible=" + JSON.stringify(selected) + "]",
  );
  assert(await check.isChecked());
  await press(check);
  await paint(frame);
  assert(
    await table
      .locator("thead th[data-column-id=" + JSON.stringify(selected) + "]")
      .evaluate((header) => header.hidden),
  );
  await assertSaved(frame);
  await press(check);
  await paint(frame);
  assert(
    !(await table
      .locator("thead th[data-column-id=" + JSON.stringify(selected) + "]")
      .evaluate((header) => header.hidden)),
  );
  assert.deepEqual(await order(table), original);
  await closeSettings(settings);
  await assertSaved(frame);
  const alignment = await aligned(table);
  assert(alignment.fixedFirst && alignment.aligned);
  return {
    column: selected,
    immediateOrderAndVisibility: true,
    saved: true,
    aligned: true,
  };
}
async function sortExercise(frame, table, spec) {
  const header = table.locator(
    "thead th[data-column-id=" + JSON.stringify(spec.sort) + "]",
  );
  const before = await header.getAttribute("aria-sort");
  const preferences = await state(frame);
  const disk = await stored(frame);
  await header.locator("button.sort-button,button[data-key]").click();
  await paint(frame);
  const direction = await table
    .locator("thead th[data-column-id=" + JSON.stringify(spec.sort) + "]")
    .getAttribute("aria-sort");
  assert(
    ["ascending", "descending"].includes(direction) && direction !== before,
    "The real sort entry changes direction",
  );
  if (spec.detail) {
    assert.deepEqual(
      await state(frame),
      preferences,
      "Detail sorting is temporary presentation state",
    );
    assert.equal(await stored(frame), disk);
  } else {
    await assertSaved(frame);
  }
  const alignment = await aligned(table);
  assert(alignment.fixedFirst && alignment.aligned);
  return {
    column: spec.sort,
    direction,
    temporaryDetail: !!spec.detail,
  };
}
async function pcColumns(page) {
  const tables = [];
  for (const spec of specs) {
    const { frame, table } = await tableFor(page, spec);
    const columns = await inspectColumnSettings(table);
    const settings = await settingsExercise(frame, table);
    const sort = await sortExercise(frame, table, spec);
    tables.push({
      ...columns,
      settings,
      sort,
    });
  }
  return {
    tables,
    internalKinds: 5,
    realFishDetail: true,
    settingsOnly: true,
  };
}
async function runCase(browser, url, identity, id) {
  const context = await contextFor(browser, identity.profile);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  watchErrors(page, identity, id);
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
    check = {
      ...identity,
      id,
      status: "passed",
      evidence: await actions[id](page, identity),
    };
  } catch (error) {
    check = {
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    };
    try {
      check.diagnostic = await page.evaluate(() => {
        const frame = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        return {
          hash: location.hash,
          loading: !document.getElementById("app-loading")?.hidden,
          kind: frame?.contentDocument.documentElement.dataset.appKind,
          context: frame?.contentWindow.GuidePage?.current().context,
          dialogs: [
            ...(frame?.contentDocument.querySelectorAll("dialog[open]") || []),
          ].map((dialog) => dialog.id),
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
  assert.equal(process.platform, "win32", "Windows Chrome acceptance only");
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
  report.entryPoints = urls;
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
  report.expectedChecks = profiles.length * protocols.length * cases.length;
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([name, value]) => name !== "passed" && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      expectedChecks: report.expectedChecks,
      counts: report.counts,
    }),
  );
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.error = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
