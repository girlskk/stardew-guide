// Actual-artifact location/button alignment only; no source overlays or style injection.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const {
  reportHandbookPaths,
  reportPath,
} = require("../helpers/pc-report-path.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press } = require("../helpers/table-settings.cjs");
const args = {};
for (let n = 2; n < process.argv.length; n += 2) {
  assert(process.argv[n]?.startsWith("--") && process.argv[n + 1]);
  const key = process.argv[n].slice(2);
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "entries",
      "protocols",
      "devices",
    ].includes(key),
    "Unknown argument " + key,
  );
  args[key] = process.argv[n + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const buildRoot = path.resolve(args["build-root"]);
const fishReport = reportPath(buildRoot, "modded", "星露谷Mod鱼类价格.html");
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const standalone = fs.readFileSync(fishReport);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
const entries = (args.entries || "embedded,standalone").split(",");
const protocols = (args.protocols || "file,http").split(",");
const devices = (args.devices || "pc").split(",");
const viewports = {
  pc: {
    width: 1366,
    height: 768,
  },
};
for (const [values, allowed] of [
  [entries, ["embedded", "standalone"]],
  [protocols, ["file", "http"]],
  [devices, ["pc"]],
]) {
  assert(
    values.length &&
      new Set(values).size === values.length &&
      values.every((value) => allowed.includes(value)),
  );
}
const identities = entries.flatMap((entry) =>
  protocols.flatMap((protocol) =>
    devices.map((device) => ({
      entry,
      protocol,
      device,
      profile: "modded",
      ...viewports[device],
    })),
  ),
);
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temp, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "fish-location-alignment",
  startedAt: new Date().toISOString(),
  artifact: {
    candidate,
    bytes: bytes.length,
    buildRoot,
    fishReport,
  },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports,
  },
  selection: {
    entries,
    protocols,
    devices,
  },
  methodology: {
    scope:
      "Actual Mod embedded fish prices/smoking and standalone fish report; " +
      "three displayed location cells per table, then one native fish detail " +
      "action.",
    geometry:
      "Button border-box center must match the parent cell content-box " +
      "center and the direct location div content-box center within 1 CSS " +
      "pixel. Content boxes use actual computed border and padding.",
    excluded:
      "No source overlay, CSS injection, screenshots, business calculations, broad flow or performance checks.",
  },
  expected: {
    contexts: identities.length,
    tables: identities.length * 2,
    measuredCells: identities.length * 6,
    dialogs: identities.length * 2,
  },
  contexts: [],
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-fish-location-alignment.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const paint = (subject) =>
  subject
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
function observe(page, identity) {
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        error: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText;
    if (error !== "net::ERR_ABORTED") {
      report.failedRequests.push({
        ...identity,
        url: request.url(),
        error,
      });
    }
  });
}
async function contextFor(browser, identity) {
  const context = await browser.newContext({
    viewport: viewports[identity.device],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript((packs) => {
    if (window === top) {
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: packs,
        }),
      );
    }
  }, packs);
  return context;
}
async function embedded(page, view) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, "#/fish/" + view);
  await page.waitForFunction(
    (view) => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading")?.hidden &&
        frame?.contentDocument.documentElement.dataset.appKind === "fish" &&
        api?.isActive() &&
        api.current().context.view === view
      );
    },
    view,
    {
      timeout: 60000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    const frame = await handle.contentFrame();
    await paint(frame);
    return frame;
  } finally {
    await handle.dispose();
  }
}
async function tableCheck(subject, tableId) {
  const table = subject.locator("#" + tableId);
  await table.waitFor({
    state: "visible",
  });
  await table.locator("tbody .habitat-location-cell").first().waitFor({
    state: "attached",
  });
  const samples = await table
    .locator("tbody .habitat-location-cell")
    .evaluateAll((cells) =>
      cells
        .filter((cell) => {
          const r = cell.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && !cell.closest("tr").hidden;
        })
        .slice(0, 3)
        .map((cell) => ({
          fishId: cell.closest("tr").dataset.fishId,
          recordId: cell.closest("tr").dataset.recordId,
        })),
    );
  assert.equal(
    samples.length,
    3,
    "Three actual displayed native location cells",
  );
  const measured = [];
  for (const sample of samples) {
    const cell = table.locator(
      "tr[data-record-id=" +
        JSON.stringify(sample.recordId) +
        '] > [data-column-id="habitatLocationText"]',
    );
    assert.equal(
      await cell.count(),
      1,
      "Stable composite record ID identifies one calculation row",
    );
    await cell.scrollIntoViewIfNeeded();
    await paint(subject);
    const geometry = await cell.evaluate((cell) => {
      const button = cell.querySelector(":scope > .habitat-open");
      const text = cell.querySelector(":scope > div");
      if (!button || !text) {
        throw Error(
          "Current location cell requires its direct text block and detail action",
        );
      }
      const box = (node) => {
        const r = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        const borderLeft = parseFloat(s.borderLeftWidth) || 0;
        const borderRight = parseFloat(s.borderRightWidth) || 0;
        const paddingLeft = parseFloat(s.paddingLeft) || 0;
        const paddingRight = parseFloat(s.paddingRight) || 0;
        return {
          left: r.left,
          right: r.right,
          width: r.width,
          borderLeft,
          borderRight,
          paddingLeft,
          paddingRight,
          contentCenter:
            (r.left +
              borderLeft +
              paddingLeft +
              r.right -
              borderRight -
              paddingRight) /
            2,
          textAlign: s.textAlign,
        };
      };
      const parent = box(cell);
      const location = box(text);
      const r = button.getBoundingClientRect();
      const buttonCenter = (r.left + r.right) / 2;
      return {
        parent,
        location,
        button: {
          left: r.left,
          right: r.right,
          width: r.width,
          center: buttonCenter,
          display: getComputedStyle(button).display,
          textAlign: getComputedStyle(button).textAlign,
        },
        parentDelta: Math.abs(buttonCenter - parent.contentCenter),
        locationDelta: Math.abs(buttonCenter - location.contentCenter),
        scrollLeft: cell.closest(".scroll")?.scrollLeft || 0,
      };
    });
    measured.push({
      ...sample,
      ...geometry,
    });
    assert(geometry.button.width > 0);
    assert(
      geometry.parentDelta <= 1 && geometry.locationDelta <= 1,
      "Detail action must share the location cell center: " +
        JSON.stringify({
          ...sample,
          ...geometry,
        }),
    );
  }
  const target = table.locator(
    'tbody tr[data-fish-id="698"]' +
      (tableId === "smoking-table" ? '[data-quality="0"]' : ""),
  );
  // Only one page is mounted. Verify the native identity across the full table.
  const pager = subject.locator(
    '[data-guide-table-pagination="' + tableId + '"]',
  );
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  let targetPage;
  let matches = 0;
  for (let number = 1; number <= pages; number++) {
    assert.equal(await position.inputValue(), String(number));
    const count = await target.count();
    if (count > 0) {
      matches += count;
      targetPage = number;
    }
    if (number < pages) {
      await press(pager.getByRole("button", { name: "下一页" }));
    }
  }
  assert.equal(
    matches,
    1,
    "Exactly one native fish/quality match across pages",
  );
  if (targetPage !== pages) {
    await position.fill(String(targetPage));
    await press(pager.getByRole("button", { name: "跳转" }));
  }
  assert.equal(
    await target.count(),
    1,
    "The native fish/quality detail case is unique",
  );
  const fishId = await target.getAttribute("data-fish-id");
  const recordId = await target.getAttribute("data-record-id");
  await press(target.locator(".habitat-open"));
  const dialog = subject.locator("#habitat-dialog");
  await dialog.waitFor({
    state: "visible",
  });
  assert.equal(await dialog.getAttribute("data-fish-id"), fishId);
  const detailRows = await dialog.locator("#habitat-body tr").count();
  assert(detailRows > 0, "Native fish detail exposes actual habitat rows");
  await press(dialog.locator("#habitat-detail-close"));
  await dialog.waitFor({
    state: "hidden",
  });
  return {
    tableId,
    measured,
    dialog: {
      fishId,
      recordId,
      rows: detailRows,
      closed: true,
    },
  };
}
async function runContext(browser, url, identity) {
  const context = await contextFor(browser, identity);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  observe(page, identity);
  const result = {
    ...identity,
    status: "running",
    tables: 0,
  };
  report.contexts.push(result);
  save();
  try {
    await page.goto(
      url + (identity.entry === "embedded" ? "#/fish/prices" : ""),
      {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      },
    );
    if (identity.entry === "standalone") {
      await page.waitForFunction(
        () =>
          window.GuidePage?.isActive() &&
          window.GuidePageStartup?.current().phase === "ready",
        null,
        {
          timeout: 60000,
        },
      );
    }
    for (const [view, id] of [
      ["prices", "raw-fish-table"],
      ["smoking", "smoking-table"],
    ]) {
      const subject =
        identity.entry === "embedded" ? await embedded(page, view) : page;
      try {
        report.checks.push({
          ...identity,
          view,
          status: "passed",
          evidence: await tableCheck(subject, id),
        });
        result.tables++;
        save();
      } catch (error) {
        report.checks.push({
          ...identity,
          view,
          status: "failed",
          error: error.stack,
        });
        throw error;
      }
    }
    result.status = "passed";
  } catch (error) {
    result.status = "failed";
    throw error;
  } finally {
    await context.close();
    save();
  }
}
async function main() {
  assert.equal(process.platform, "win32", "Windows Chrome acceptance only");
  const handbookPaths = reportHandbookPaths(buildRoot, candidate, "/fish.html");
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, "http://localhost").pathname;
    if (handbookPaths.has(name) || name === "/fish.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(handbookPaths.has(name) ? bytes : standalone);
    } else {
      response.statusCode = name === "/favicon.ico" ? 204 : 404;
      response.end();
    }
  });
  await listenHttp(server);
  const origin = "http://127.0.0.1:" + server.address().port;
  const urls = {
    embedded: {
      file: pathToFileURL(candidate).href,
      http: origin + "/index.html",
    },
    standalone: {
      file: pathToFileURL(fishReport).href,
      http: origin + "/fish.html",
    },
  };
  report.entryPoints = urls;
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
      args: ["--force-device-scale-factor=1"],
    });
    report.environment.chrome = browser.version();
    for (const identity of identities) {
      await runContext(
        browser,
        urls[identity.entry][identity.protocol],
        identity,
      );
    }
  } catch (error) {
    report.failure = error.stack;
    report.unattempted = identities.slice(report.contexts.length);
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    contextsPassed: report.contexts.filter((value) => value.status === "passed")
      .length,
    tablesPassed: report.checks.filter((value) => value.status === "passed")
      .length,
    tablesFailed: report.checks.filter((value) => value.status === "failed")
      .length,
    measuredCells: report.checks
      .filter((value) => value.status === "passed")
      .reduce((total, value) => total + value.evidence.measured.length, 0),
    dialogs: report.checks.filter((value) => value.status === "passed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status =
    !report.failure &&
    report.counts.contextsPassed === report.expected.contexts &&
    report.counts.tablesPassed === report.expected.tables &&
    !report.counts.pageErrors &&
    !report.counts.consoleErrors &&
    !report.counts.failedRequests
      ? "passed"
      : "failed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      expected: report.expected,
      counts: report.counts,
      output,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.failure = error.stack;
  save();
  console.error(error.stack);
  process.exitCode = 1;
});
