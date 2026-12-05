// Actual candidate: shared immediate table settings. Group resets have dedicated suites.
// Uses public UI, current lifecycle snapshots and native semantic IDs; no overlays.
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
  assertDefaultColumns,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  args[process.argv[i].slice(2)] = process.argv[i + 1];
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
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
const devices = (args.devices || "pc").split(",");
const cases = (args.cases || "table-settings").split(",");
assert(
  profiles.every((id) => ["vanilla", "modded", "modded_susan"].includes(id)),
);
assert(protocols.every((id) => ["file", "http"].includes(id)));
assert(devices.every((id) => ["pc"].includes(id)));
assert(cases.every((id) => ["table-settings"].includes(id)));
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temp, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "ingredient-search-and-table-controls",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot: path.resolve(args["build-root"]),
  },
  selection: {
    profiles,
    protocols,
    devices,
    cases,
  },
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
    viewports: {
      pc: {
        width: 1920,
        height: 1080,
      },
    },
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-query-controls.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const stored = (frame) =>
  frame.evaluate(() => localStorage.getItem(window.GuidePage.storageKey));
const click = (control) => control.click();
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
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      const api = iframe?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading").hidden ||
        iframe.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const context = api.current().context;
      return (
        context.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          context.season === (season || "spring"))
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
async function outside(page, frame) {
  await frame.locator("body").click({
    position: {
      x: 1,
      y: 1,
    },
  });
  await frame
    .locator("body")
    .evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}
const tableSpecs = [
  [
    "seasonal",
    "#/crops/planting/spring",
    "#season-spring table[data-planting-table-role=seasonal]",
  ],
  ["matrix", "#/processing/crops/spring", "#priority-spring-matrix"],
  ["fish", "#/fish/prices", "#raw-fish-table"],
  ["sites", "#/fish/sites", "#fishing-sites-table"],
  ["farming", "#/animals/farming", "#animal-table"],
  ["catalogue", "#/cooking/catalogue", "#cooking-catalogue-table"],
];
async function tableSettings(page, identity) {
  const evidence = [];
  const styles = [];
  for (const [key, hash, selector] of tableSpecs) {
    const frame = await route(page, hash);
    if (key === "matrix") {
      await click(
        frame.locator('#priority-spring [data-processing-view="compare"]'),
      );
    }
    const table = frame.locator(selector);
    const id = await table.getAttribute("id");
    assert(await table.isVisible());
    const defaults = await assertDefaultColumns(
      table,
      key,
      identity.profile !== "vanilla",
    );
    const original = await state(frame);
    let settings = await openSettings(frame, id);
    assert.equal(
      await frame
        .getByRole("button", {
          name: "显示列",
          exact: true,
        })
        .count(),
      0,
    );
    assert.equal(
      await frame
        .locator("summary")
        .filter({
          hasText: /^显示列$/,
        })
        .count(),
      0,
    );
    const onlyDefault = frame.locator(
      "[data-guide-columns-reset=" + JSON.stringify(id) + "]",
    );
    assert.equal(await onlyDefault.count(), 1);
    assert(
      await onlyDefault.evaluate(
        (node) => !!node.closest("details.guide-table-settings"),
      ),
    );
    assert.deepEqual(
      await settings.panel
        .locator("[data-guide-column-visible]:disabled")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.guideColumnVisible),
        ),
      key === "catalogue" ? ["comparison", "name"] : ["name"],
      "Only the fixed columns are mandatory",
    );
    const check = settings.panel
      .locator("[data-guide-column-visible]:not(:disabled):checked")
      .first();
    const column = await check.getAttribute("data-guide-column-visible");
    await click(check);
    const hiddenState = await state(frame);
    assert.notDeepEqual(hiddenState.visibleColumns, original.visibleColumns);
    assert(
      await settings.details.evaluate((node) => node.open),
      "Internal visibility stays open",
    );
    assert(
      await table
        .locator("thead [data-column-id=" + JSON.stringify(column) + "]")
        .isHidden(),
      "Current rendered column hides immediately",
    );
    assert.equal(
      await stored(frame),
      JSON.stringify(hiddenState),
      "Immediate setting is saved",
    );
    await outside(page, frame);
    assert.equal(
      await settings.details.evaluate((node) => node.open),
      false,
      "Blank content closes settings",
    );
    assert(await settings.panel.isHidden());
    assert.deepEqual(await state(frame), hiddenState);
    settings = await openSettings(frame, id);
    const move = settings.panel
      .locator("[data-guide-column-move=up]:not(:disabled)")
      .first();
    const moving = await move.getAttribute("data-guide-column-id");
    await click(move);
    assert(
      await settings.details.evaluate((node) => node.open),
      "Internal order stays open",
    );
    assert.notDeepEqual(
      (await state(frame)).columns || [
        (await state(frame)).matrixOrder,
        (await state(frame)).routeOrder,
      ],
      original.columns || [original.matrixOrder, original.routeOrder],
    );
    await closeSettings(settings);
    const changed = await state(frame);
    await route(page, "#/animals/products");
    await route(page, hash);
    assert.deepEqual(
      await state(frame),
      changed,
      "Domain/cache return keeps immediate settings",
    );
    assert.equal(
      await frame
        .locator("[data-guide-table-settings=" + JSON.stringify(id) + "]")
        .getAttribute("aria-expanded"),
      "false",
    );
    settings = await openSettings(frame, id);
    const geometry = await settings.panel.evaluate((node) => {
      const r = node.getBoundingClientRect();
      const w = document.documentElement.clientWidth;
      return {
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
        viewport: w,
      };
    });
    assert(
      geometry.left >= -1 &&
        geometry.right <= geometry.viewport + 1 &&
        geometry.width <= 361,
      "Compact settings fit viewport: " + JSON.stringify(geometry),
    );
    const style = await settings.trigger.evaluate((node) => {
      const s = getComputedStyle(node);
      return {
        height: node.getBoundingClientRect().height,
        font: s.fontSize,
        padding: s.padding,
        border: s.border,
        radius: s.borderRadius,
        background: s.backgroundColor,
        color: s.color,
      };
    });
    styles.push({
      kind: hash.split("/")[1],
      style,
    });
    await click(
      settings.panel.locator(
        "[data-guide-columns-reset=" + JSON.stringify(id) + "]",
      ),
    );
    assert(
      await settings.details.evaluate((node) => node.open),
      "Default columns reset stays open",
    );
    assert.deepEqual(
      await state(frame),
      original,
      "Default columns restores order/visibility and preserves all other preferences",
    );
    await closeSettings(settings);
    await assertDefaultColumns(table, key, identity.profile !== "vanilla");
    if (key === "sites") {
      // Column settings own visibility and order. The PC header owns sorting.
      const { sort, direction } = original.groups.sites;
      const header = table.locator(
        "thead th[data-column-id=" + JSON.stringify(sort) + "]",
      );
      const sortButton = header.locator("button.sort-button");
      assert.equal(
        await header.getAttribute("aria-sort"),
        direction < 0 ? "descending" : "ascending",
      );
      await click(sortButton);
      const reversed = structuredClone(original);
      reversed.groups.sites.direction = -direction;
      assert.deepEqual(await state(frame), reversed);
      assert.equal(await stored(frame), JSON.stringify(reversed));
      assert.equal(
        await header.getAttribute("aria-sort"),
        direction < 0 ? "ascending" : "descending",
      );
      settings = await openSettings(frame, id);
      assert(await settings.details.evaluate((node) => node.open));
      await closeSettings(settings);
      await click(sortButton);
      assert.deepEqual(await state(frame), original);
      assert.equal(await stored(frame), JSON.stringify(original));
    }
    evidence.push({
      hash,
      tableId: id,
      defaults,
      column,
      moving,
      immediateSave: true,
      internalOpen: true,
      outsideClose: true,
      escapeClose: true,
      cacheReturn: true,
      resetInside: true,
      geometry,
    });
  }
  // Shared summary CSS must be identical for every domain at the same device size.
  const signatures = styles.map(({ style }) => JSON.stringify(style));
  assert.equal(
    new Set(signatures).size,
    1,
    "All domains use the same actual settings style: " + JSON.stringify(styles),
  );
  return {
    tables: evidence,
    commonStyle: styles[0].style,
  };
}
// Independent group resets are covered by crop-planning-clarity, control-groups, and cooking --focus controls.
async function runCase(browser, url, identity, id) {
  const context = await browser.newContext({
    viewport: report.environment.viewports[identity.device],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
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
  };
  save();
  let result;
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await settled(page);
    result = {
      ...identity,
      id,
      status: "passed",
      evidence: await tableSettings(page, identity),
    };
  } catch (error) {
    result = {
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    };
    try {
      result.dom = await page.evaluate(() => {
        const iframe = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        const doc = iframe?.contentDocument;
        return {
          hash: location.hash,
          state: iframe?.contentWindow.GuidePage?.current().preferences,
          reset: [...doc.querySelectorAll("[data-guide-filter-reset]")]
            .filter((node) => node.getClientRects().length)
            .map((node) => ({
              id: node.dataset.guideFilterReset,
              parent: node.parentElement.id,
            })),
          open: [
            ...doc.querySelectorAll(
              "dialog[open],details.guide-table-settings[open]",
            ),
          ].map((node) => ({
            id: node.id,
            text: node.textContent.slice(0, 1000),
          })),
        };
      });
    } catch {}
  } finally {
    await context.close();
  }
  report.checks.push(result);
  delete report.running;
  save();
  console.log(
    JSON.stringify({
      ...identity,
      id,
      status: result.status,
      error: result.error?.split("\n")[0],
    }),
  );
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (req.url === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temp,
        TMP: temp,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const device of devices) {
          for (const id of cases) {
            await runCase(
              browser,
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html",
              {
                protocol,
                profile,
                device,
              },
              id,
            );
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
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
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
  report.status = "error";
  report.error = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
