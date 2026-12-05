// Same-batch flower-honey names, semantic interactions and current state in real Chrome.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  press,
  openSettings,
  closeSettings,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      [
        "candidate",
        "build-root",
        "output",
        "temp",
        "playwright",
        "chrome",
        "visual-output",
      ].includes(key) &&
      process.argv[i + 1] &&
      !args[key],
    "Explicit unique --name value arguments required",
  );
  args[key] = path.resolve(process.argv[i + 1]);
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const bytes = fs.readFileSync(args.candidate);
const book = readHandbook(args.candidate);
const { chromium } = require(args.playwright);
const root = path.resolve(__dirname, "../..");
const strings = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/assets/game/Strings_Objects.zh-CN.json"),
    "utf8",
  ),
);
const profiles = ["vanilla", "modded"];
const protocols = ["file", "http"];
const devices = ["pc"];
const viewports = {
  pc: {
    width: 1366,
    height: 900,
  },
};
const models = Object.fromEntries(
  profiles.map((profile) => {
    const work = path.join(args["build-root"], profile, "work");
    return [
      profile,
      {
        page: JSON.parse(
          fs.readFileSync(path.join(work, "crop-page-model.json"), "utf8"),
        ),
        raw: JSON.parse(
          fs.readFileSync(
            path.join(
              root,
              "data_sources/assets",
              profile === "vanilla" ? "game" : "content",
              "Data_Objects.json",
            ),
            "utf8",
          ),
        ),
      },
    ];
  }),
);
const report = {
  schemaVersion: 1,
  batch: "crop-honey-names",
  startedAt: new Date().toISOString(),
  artifact: {
    path: args.candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: args["build-root"],
  scope:
    "Actual candidate without source overlays; file/HTTP × vanilla/modded " +
    "× PC. Every rendered honey name is checked against native item " +
    "ID/localization and same-batch facts. No performance claim.",
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(path.join(args.playwright, "package.json")).version,
    chromeExecutable: args.chrome,
    headless: true,
    viewports,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  screenshots: [],
};
fs.mkdirSync(path.dirname(args.output), {
  recursive: true,
});
fs.mkdirSync(args.temp, {
  recursive: true,
});
if (args["visual-output"]) {
  fs.mkdirSync(args["visual-output"], {
    recursive: true,
  });
}
const save = () =>
  fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + "\n");
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function settled(page, view = "honey") {
  await page.waitForFunction(
    (view) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading")?.hidden &&
        host?.dataset.guideFrameKind === "planting" &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup?.current().phase === "ready" &&
        api.current().context.view === view
      );
    },
    view,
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
async function route(page, view) {
  await page.evaluate((view) => {
    location.hash = "#/crops/" + view + "/spring";
  }, view);
  return settled(page, view);
}
const tableFor = (frame) =>
  frame.locator('#honey table[data-planting-table-role="honey"]');
const rows = (table) =>
  table.locator("tbody tr").evaluateAll((nodes) =>
    nodes
      .filter((row) => !row.hidden)
      .map((row) => ({
        id: row.dataset.plantId,
        name: row.querySelector('[data-column-id="honey-name"]').textContent,
        sort: row.querySelector('[data-column-id="honey-name"]').dataset
          .sortValue,
        sale: Number(
          row.querySelector('[data-column-id="sale"]').dataset.sortValue,
        ),
      })),
  );
const current = (frame) => frame.evaluate(() => window.CropPage.preferences());
async function allRows(frame, table) {
  const id = await table.getAttribute("id");
  const pager = frame.locator(`[data-guide-table-pagination="${id}"]`);
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  const result = [];
  for (let page = 1; page <= pages; page++) {
    assert.equal(await position.inputValue(), String(page));
    result.push(...(await rows(table)));
    if (page < pages) {
      await press(
        pager.getByRole("button", {
          name: "下一页",
        }),
      );
      await paint(frame);
    }
  }
  if (pages > 1) {
    await position.fill("1");
    await press(
      pager.getByRole("button", {
        name: "跳转",
      }),
    );
    await paint(frame);
    assert.equal(await position.inputValue(), "1");
  }
  return result;
}
function expectedName(profile, seed) {
  const { page, raw } = models[profile];
  const item = page.views.plants[seed].itemId;
  const record = raw[item];
  assert(record, "Native flower object " + item);
  const localized = record.DisplayName || record.Name;
  const token = localized.match(
    /^\[LocalizedText Strings[\\/]Objects:([^\]]+)\]$/,
  );
  const name = token ? strings[token[1]] : localized;
  assert(
    name && !name.includes("[LocalizedText"),
    "Resolved native flower name " + item,
  );
  const format =
    strings["Honey_Flavored_(O)" + item + "_Name"] ??
    strings.Honey_Flavored_Name;
  return format.replaceAll("{0}", name).replaceAll("{1}", name.toLowerCase());
}
async function verifyNames(frame, profile) {
  const table = tableFor(frame);
  assert.equal(await table.count(), 1);
  assert(await table.isVisible());
  const header = table.locator('thead th[data-column-id="honey-name"]');
  assert.equal(await header.count(), 1);
  assert.equal(
    await header.evaluate((node) => node.hidden),
    false,
    "The new name is shown by default",
  );
  assert.equal(
    (await header.locator("button").textContent()).replace(/[↕▲▼]/g, ""),
    "花蜜名称",
  );
  const actual = await allRows(frame, table);
  const model = models[profile].page;
  const expectedIds = model.views.memberships.honey.filter(
    (seed) =>
      model.unlocks.find((row) => row.seed === seed).unlock !== "disabled",
  );
  assert.deepEqual(
    actual.map((row) => row.id).sort(),
    expectedIds.slice().sort(),
    "Complete current honey coverage",
  );
  for (const row of actual) {
    assert.equal(
      row.name,
      expectedName(profile, row.id),
      row.id + " native display name",
    );
    assert.equal(row.name, model.views.honey[row.id].honeyName);
    assert.equal(row.sort, row.name);
  }
  return {
    table,
    actual,
  };
}
async function sortNames(frame, table, expected) {
  const header = table.locator('thead th[data-column-id="honey-name"]');
  const directions = [];
  for (let i = 0; i < 2; i++) {
    await header.locator("button").click();
    await paint(frame);
    const direction = await header.getAttribute("aria-sort");
    assert(["ascending", "descending"].includes(direction));
    directions.push(direction);
    const actual = await allRows(frame, table);
    assert.deepEqual(
      actual.map((row) => row.id).sort(),
      expected.map((row) => row.id).sort(),
    );
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    for (let j = 1; j < actual.length; j++) {
      const delta = collator.compare(actual[j - 1].name, actual[j].name);
      assert(
        direction === "ascending" ? delta <= 0 : delta >= 0,
        "Actual honey names follow " + direction,
      );
    }
  }
  assert.deepEqual(directions, ["ascending", "descending"]);
  return directions;
}
async function setVisible(frame, table, visible) {
  const settings = await openSettings(frame, table);
  const toggle = settings.panel.locator(
    '[data-guide-column-visible="honey-name"]',
  );
  if ((await toggle.isChecked()) !== visible) {
    await press(toggle);
  }
  assert.equal(await toggle.isChecked(), visible);
  await closeSettings(settings);
  assert.equal(
    await table
      .locator('thead th[data-column-id="honey-name"]')
      .evaluate((node) => node.hidden),
    !visible,
  );
}
async function professionSmoke(page, frame, table) {
  const original = await rows(table);
  const edit = async (parent, child = "") => {
    const picker = page.locator("#app-profession-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker
      .locator('[data-skill="farming"][data-tier="5"]')
      .selectOption(parent);
    if (parent) {
      await picker
        .locator('[data-skill="farming"][data-tier="10"]')
        .selectOption(child);
    }
    await page.keyboard.press("Escape");
    await frame.waitForFunction(
      (child) =>
        window.GuidePage.current().conditions.professions.farming.level10 ===
        child,
      child || null,
    );
    await paint(frame);
  };
  await edit("1", "4");
  const changed = await rows(table);
  assert.deepEqual(
    changed.map((row) => [row.id, row.name]),
    original.map((row) => [row.id, row.name]),
    "Professions do not change honey names",
  );
  for (const row of changed) {
    assert.equal(
      row.sale,
      models.vanilla.page.views.honey[row.id].values.artisan.sale,
    );
  }
  assert(
    changed.some(
      (row) => row.sale !== original.find((value) => value.id === row.id).sale,
    ),
  );
  await edit("");
  assert.deepEqual(await rows(table), original);
  return {
    artisanNamesPreserved: true,
    artisanSalesChecked: changed.length,
    restored: true,
  };
}
async function run(browser, url, identity) {
  const context = await browser.newContext({
    viewport: viewports[identity.device],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-crops-v9:" + profile,
        JSON.stringify({
          schemaVersion: 9,
          visibleColumns: {
            honey: ["name"],
          },
          groups: {
            honey: {
              search: "__retired_honey_search__",
            },
          },
        }),
      );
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
            susan: false,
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
      profile: identity.profile,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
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
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  let result;
  try {
    await page.goto(url + "#/crops/honey/spring", {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    let frame = await settled(page);
    assert.equal(
      await frame.evaluate(() => window.CropPage.storageKey),
      "stardew-guide-crops-v10:" + identity.profile,
    );
    const defaults = await current(frame);
    assert.equal(defaults.schemaVersion, 10);
    assert.equal(defaults.groups.honey.search, "");
    assert(
      defaults.visibleColumns.honey.includes("honey-name"),
      "Retired settings cannot hide the new default column",
    );
    let { table, actual } = await verifyNames(frame, identity.profile);
    const count = actual.length;
    const directions = await sortNames(frame, table, actual);
    const search = frame.locator(
      "#honey input.filter:visible,#honey input.planting-search:visible",
    );
    const term = actual.find((row) => row.id === "427")?.name || actual[0].name;
    assert.equal(await search.count(), 1);
    await search.fill(term);
    await paint(frame);
    const matching = await allRows(frame, table);
    assert(
      matching.length && matching.every((row) => row.name.includes(term)),
      "Full honey name searches the actual table",
    );
    await search.fill("");
    await paint(frame);
    assert.equal((await allRows(frame, table)).length, count);
    await setVisible(frame, table, false);
    await search.fill(term);
    await paint(frame);
    assert.deepEqual(
      await allRows(frame, table),
      matching,
      "Hidden honey-name column remains searchable",
    );
    await search.fill("");
    const saved = await current(frame);
    await frame.evaluate(() => {
      window.__honeyRuntime = window.GuidePage;
      window.__honeyTable = document.querySelector(
        '#honey table[data-planting-table-role="honey"]',
      );
    });
    await route(page, "aging");
    frame = await route(page, "honey");
    assert.equal(
      await frame.evaluate(
        () =>
          window.GuidePage === window.__honeyRuntime &&
          document.querySelector(
            '#honey table[data-planting-table-role="honey"]',
          ) === window.__honeyTable,
      ),
      true,
      "Cached return keeps the same current runtime and table",
    );
    assert.deepEqual(await current(frame), saved);
    assert.equal(
      await table.locator('thead th[data-column-id="honey-name"]').count(),
      1,
      "Cache activation never duplicates the new column",
    );
    await page.reload({
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    frame = await settled(page);
    table = tableFor(frame);
    assert.deepEqual(
      await current(frame),
      saved,
      "Current-version search/sort/visibility restore after reload",
    );
    assert.equal(
      await table
        .locator('thead th[data-column-id="honey-name"]')
        .evaluate((node) => node.hidden),
      true,
    );
    await setVisible(frame, table, true);
    assert.equal((await allRows(frame, table)).length, count);
    const profession =
      identity.protocol === "file" && identity.profile === "vanilla"
        ? await professionSmoke(page, frame, table)
        : null;
    if (
      args["visual-output"] &&
      identity.protocol === "file" &&
      identity.profile === "vanilla"
    ) {
      await table
        .locator(
          'xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," scroll ")][1]',
        )
        .evaluate((node) => {
          node.scrollLeft = 0;
        });
      await page.evaluate(() => scrollTo(0, 0));
      await frame.evaluate(() => scrollTo(0, 0));
      await paint(frame);
      const filename = path.join(
        args["visual-output"],
        identity.profile + "-" + identity.device + ".png",
      );
      await page.screenshot({
        path: filename,
        fullPage: false,
      });
      report.screenshots.push({
        ...identity,
        path: filename,
        inspection: "pending",
      });
    }
    result = {
      ...identity,
      status: "passed",
      rows: count,
      nativeNameChecks: count,
      fullNameSearch: term,
      hiddenColumnSearch: true,
      sortDirections: directions,
      currentVisibilityRestored: true,
      retiredV9Ignored: true,
      cachedRuntimeAndTableReused: true,
      profession,
    };
  } catch (error) {
    result = {
      ...identity,
      status: "failed",
      error: error.stack,
    };
    try {
      result.diagnostic = await page.evaluate(() => {
        const host = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        return {
          hash: location.hash,
          loading: document.getElementById("app-loading")?.textContent,
          current: host?.contentWindow.GuidePage?.current(),
        };
      });
    } catch {}
  } finally {
    await context.close();
  }
  report.checks.push(result);
  save();
  console.log(JSON.stringify(result));
  if (result.status !== "passed") {
    throw new Error(
      "Flower-honey browser case failed " + JSON.stringify(identity),
    );
  }
}
async function main() {
  assert.equal(process.platform, "win32", "Acceptance scope is Windows Chrome");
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
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: args.chrome,
      headless: true,
      env: {
        ...process.env,
        TEMP: args.temp,
        TMP: args.temp,
      },
    });
    report.environment.chromeVersion = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const device of devices) {
          await run(
            browser,
            protocol === "file"
              ? pathToFileURL(args.candidate).href
              : "http://127.0.0.1:" + server.address().port + "/index.html",
            {
              protocol,
              profile,
              device,
            },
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
    expected: protocols.length * profiles.length * devices.length,
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    nativeNameChecks: report.checks.reduce(
      (sum, row) => sum + (row.nativeNameChecks || 0),
      0,
    ),
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status =
    report.counts.passed === report.counts.expected &&
    !report.counts.failed &&
    !report.counts.pageErrors &&
    !report.counts.consoleErrors &&
    !report.counts.failedRequests
      ? "passed"
      : "failed";
  save();
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
}
main().catch((error) => {
  report.status = "failed";
  report.error = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
