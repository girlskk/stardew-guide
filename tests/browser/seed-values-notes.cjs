/* Actual-artifact Windows Chrome crop profit and note lifecycle checks.
 * No source overlays or user profiles.
 * --candidate --build-root --output --temp --playwright --chrome are required.
 * Standalone reports come from each profile's outputs in the same build.
 * This suite checks explicit new values and column/dialog identity, not timing.
 * --focus acquisition-details uses only Mod file/HTTP by PC source details and natural-note probes.
 * --focus crop-profit-notes skips unrelated fish checks; --width selects one PC viewport.
 */
"use strict";

const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  openSettings,
  closeSettings,
  resetSettings,
  moveColumn,
  press,
} = require("../helpers/table-settings.cjs");
const { selectCropDevices } = require("../helpers/crop-devices.cjs");
const {
  reportHandbookPaths,
  reportPath,
  reportRequestPath,
  reportUrl,
} = require("../helpers/pc-report-path.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--"));
  assert(process.argv[i + 1] && !process.argv[i + 1].startsWith("--"));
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
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
const focus = args.focus || "all";
assert(
  ["all", "crop-profit-notes", "acquisition-details"].includes(focus),
  "Unknown --focus",
);
if (args.width) {
  assert(["1366", "1920"].includes(args.width), "--width must be 1366 or 1920");
}
const acquisitionFocus = focus === "acquisition-details";
const cropFocus = focus === "crop-profit-notes";
const viewports = [
  {
    width: 1366,
    height: 768,
  },
  {
    width: 1920,
    height: 1080,
  },
].filter((viewport) => !args.width || viewport.width === Number(args.width));
const focusedChecks = new Set([
  "owned non-purchase seed costs zero and real unknown quotes stay unknown",
  "matrix source column sorts moves resets and survives device selection and cache",
  "modal blocks panel changes and real route changes close source details on cached pages",
  "independent report confirms crop costs and source details",
]);
const acquisitionProfiles = (args.profiles || "modded").split(",");
const acquisitionProtocols = (args.protocols || "file,http").split(",");
const acquisitionDevices = (args.devices || "pc").split(",");
const acquisitionIdentities = args.identities
  ? args.identities.split(",").map((value) => {
      const [protocol, device, ...rest] = value.split(":");
      assert(!rest.length);
      return {
        protocol,
        device,
      };
    })
  : acquisitionProtocols.flatMap((protocol) =>
      acquisitionDevices.map((device) => ({
        protocol,
        device,
      })),
    );
if (acquisitionFocus) {
  assert(
    acquisitionProfiles.length &&
      acquisitionProfiles.every((profile) => profile === "modded"),
  );
  assert(
    acquisitionIdentities.length &&
      acquisitionIdentities.every(
        (identity) =>
          ["file", "http"].includes(identity.protocol) &&
          ["pc"].includes(identity.device),
      ),
  );
  assert.equal(
    new Set(
      acquisitionIdentities.map((value) => value.protocol + ":" + value.device),
    ).size,
    acquisitionIdentities.length,
  );
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const buildRoot = path.resolve(args["build-root"]);
const bytes = fs.readFileSync(candidate);
const payload = JSON.parse(
  bytes
    .toString("utf8")
    .match(
      /<script id="app-payload" type="application\/json">([\s\S]*?)<\/script>/,
    )[1],
);
const profiles = ["vanilla", "modded"];
const scenes = [
  {
    profile: "vanilla",
    susan: false,
  },
  {
    profile: "modded",
    susan: false,
  },
  {
    profile: "modded",
    susan: true,
  },
];
const packs = payload.profiles.modded.contentPacks.map((pack) => pack.id);
for (const profile of profiles) {
  for (const file of [
    "星露谷Mod收益全表.html",
    "星露谷四季加工优先级.html",
    "星露谷Mod鱼类价格.html",
  ]) {
    assert(fs.statSync(reportPath(buildRoot, profile, file)).isFile());
  }
}
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temp, {
  recursive: true,
});
const { chromium } = require(path.resolve(args.playwright));
const report = {
  schemaVersion: 1,
  batch: "B10-crop-profit-notes",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot,
  },
  environment: {
    platform: process.platform,
    os: os.release(),
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports,
  },
  methodology: {
    inputs:
      "Actual same-batch generated index and independent reports; no source overlays",
    values:
      "Published numeric data attributes and independent seed/price cases; " +
      "never derive numeric business inputs from formatted labels",
    browserState:
      "Isolated current-schema contexts per protocol, viewport and scene",
    focus,
    performance: "Not measured",
    visualInspection: "Screenshots require separate inspection",
  },
  checks: [],
  skippedChecks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  screenshots: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-seed-values-notes.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const near = (value, expected) =>
  assert(Math.abs(value - expected) < 1e-8, `${value} != ${expected}`);
const paint = (subject) =>
  subject
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
async function frameFor(page) {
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
      const node = document.querySelector("#app-content iframe:not([hidden])");
      const api = node?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading")?.hidden ||
        node.contentDocument.documentElement.dataset.appKind !== kind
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
  try {
    const frame = await host.contentFrame();
    await paint(frame);
    return frame;
  } finally {
    await host.dispose();
  }
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  const frame = await frameFor(page);
  await frame.waitForFunction(
    () => document.querySelector("main")?.classList.contains("app-ready"),
    null,
    {
      timeout: 60000,
    },
  );
  return frame;
}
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
        text: message.text(),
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
async function check(page, identity, name, action) {
  if (cropFocus && !focusedChecks.has(name)) {
    report.skippedChecks.push({
      ...identity,
      name,
      status: "skipped",
      reason: "Outside selected crop-profit-notes scope",
    });
    return;
  }
  try {
    const evidence = await action();
    report.checks.push({
      ...identity,
      name,
      status: "passed",
      evidence,
    });
    console.log(
      "PASS " +
        identity.protocol +
        " " +
        identity.width +
        " " +
        identity.profile +
        " " +
        name,
    );
  } catch (error) {
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      error: error.stack,
    });
    console.error(
      "FAIL " +
        identity.protocol +
        " " +
        identity.width +
        " " +
        identity.profile +
        " " +
        name +
        ": " +
        error.message,
    );
    const file = [
      identity.protocol,
      identity.width,
      identity.profile,
      report.checks.length,
      "failure.png",
    ].join("-");
    if (!acquisitionFocus) {
      await page
        .screenshot({
          path: path.join(output, file),
        })
        .then(() =>
          report.screenshots.push({
            ...identity,
            file,
            visualInspection: "pending",
          }),
        )
        .catch(() => {});
    }
    save();
    throw error;
  }
  save();
}
async function screenshot(page, identity, purpose) {
  const file = [
    identity.protocol,
    identity.width,
    identity.profile,
    purpose + ".png",
  ].join("-");
  await page.screenshot({
    path: path.join(output, file),
  });
  report.screenshots.push({
    ...identity,
    file,
    purpose,
    visualInspection: "pending",
  });
  return file;
}
async function contextFor(browser, identity) {
  const context = await browser.newContext({
    viewport: {
      width: identity.width,
      height: identity.height,
    },
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs, susan }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: profile === "vanilla" ? [] : packs,
        }),
      );
      const professions = Object.fromEntries(
        ["farming", "foraging", "fishing", "mining", "combat"].map((skill) => [
          skill,
          {
            level5: null,
            level10: null,
          },
        ]),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions,
          events: {
            susan,
            bearKnowledge: false,
            rivera: false,
            artifactGuide: false,
            goldenCracker: false,
            fishingEvents: [],
          },
          assumptions: {
            coalPrice: 250,
            hayPrice: 50,
            dailyLuck: 0,
          },
        }),
      );
      localStorage.setItem(
        "stardew-guide-fish-v9:" +
          (profile === "vanilla" ? "vanilla" : "modded"),
        JSON.stringify({
          schemaVersion: 9,
          columns: {
            "smoking-table": [
              "name",
              "quality",
              "pack",
              "habitatSeasonText",
              "habitatTimeText",
              "habitatLocationText",
              "raw",
              "smoked",
              "gain",
            ],
          },
        }),
      );
    },
    {
      profile: identity.profile,
      packs,
      susan: identity.susan ?? false,
    },
  );
  return context;
}
async function schema(frame, selector, count) {
  const value = await frame.locator(selector).evaluate((table) => ({
    headers: [...table.tHead.rows[0].cells].map((h) =>
      h.textContent.replace(/[↕▲▼⠿▣]/g, "").trim(),
    ),
    columns: table.querySelectorAll("colgroup > col").length,
    rows: [...table.tBodies[0].rows].map((row) => row.cells.length),
  }));
  assert.equal(value.headers.length, count);
  assert.equal(value.columns, count);
  assert(value.rows.length && value.rows.every((length) => length === count));
  assert.equal(value.headers.at(-1), "种苗获取与备注");
  assert(
    !value.headers.includes("种植与成本备注") &&
      !value.headers.includes("获取条件") &&
      !value.headers.includes("种植与成本说明"),
  );
  return {
    columns: count,
    rows: value.rows.length,
  };
}
function noteParagraphs(entry, extras = []) {
  const planting = new Set(entry.plantingNotes);
  return [
    ...new Set(
      [
        entry.summary,
        ...entry.notes,
        ...entry.inlineNotes.filter((note) => !planting.has(note)),
        ...entry.plantingNotes,
        ...extras,
      ].filter(Boolean),
    ),
  ];
}
async function sourceCell(frame, selector, seed) {
  const cell = frame.locator(selector).first();
  const value = await cell.evaluate((cell, seed) => {
    const entry = JSON.parse(
      document.querySelector("#plant-acquisition-data").textContent,
    )[seed];
    const source = cell.matches(".plant-acquisition-cell")
      ? cell
      : cell.querySelector(".plant-acquisition-cell");
    return {
      buttonSeed: source.querySelector(".plant-acquisition-link")?.dataset.seed,
      summary: source.querySelector(".plant-acquisition-link")?.textContent,
      children: [...source.children].map((node) => node.tagName),
      retired: source.querySelectorAll("details,summary,small").length,
      singleAction:
        source.closest("td").querySelectorAll("button").length === 1,
      entry,
    };
  }, seed);
  assert.equal(value.buttonSeed, seed);
  assert.equal(value.summary, value.entry.summary);
  assert.deepEqual(value.children, ["BUTTON"]);
  assert.equal(value.retired, 0, "Source cell has no inline notes control");
  assert.equal(
    value.singleAction,
    true,
    "Source action has no secondary text expansion",
  );
  assert(
    await cell.locator(".plant-acquisition-link").isVisible(),
    "The source details action remains visible",
  );
  return value.entry;
}
async function sourceDetails(frame, selector, seed) {
  const entry = await sourceCell(frame, selector, seed);
  await dialog(frame, selector + " .plant-acquisition-link", seed);
  return {
    seed,
    notes: noteParagraphs(entry).length - 1,
    onlySourceAction: true,
  };
}
async function representativeDetails(frame, tableSelector) {
  const seed = await frame.locator(tableSelector).evaluate((table) => {
    const registry = JSON.parse(
      document.querySelector("#plant-acquisition-data").textContent,
    );
    return [...table.querySelectorAll("tbody .plant-acquisition-link")]
      .map((button) => button.dataset.seed)
      .find((seed) => registry[seed]?.inlineNotes.length);
  });
  assert(seed, "A real verified note must exist in " + tableSelector);
  return sourceDetails(
    frame,
    tableSelector +
      " .plant-acquisition-cell:has(> .plant-acquisition-link[data-seed=" +
      JSON.stringify(seed) +
      "])",
    seed,
  );
}
async function dialog(frame, selector, seed, onOpen, extras = []) {
  const before = await frame.evaluate(
    (seed) => ({
      entry: JSON.parse(
        document.querySelector("#plant-acquisition-data").textContent,
      )[seed],
      preferences: window.GuidePage.current().preferences,
    }),
    seed,
  );
  await press(frame.locator(selector).first());
  const modal = frame.locator("#plant-acquisition-dialog");
  assert(await modal.isVisible());
  assert.equal(
    await modal.locator("h2").textContent(),
    before.entry.name + "：获取与种植",
  );
  const paragraphs = await modal.locator("p").allTextContents();
  assert.deepEqual(paragraphs, noteParagraphs(before.entry, extras));
  assert.equal(await modal.getAttribute("data-planting-id"), seed);
  assert.equal(await modal.count(), 1);
  if (onOpen) {
    await onOpen();
  }
  await press(
    modal.getByRole("button", {
      name: "关闭种植获取说明",
      exact: true,
    }),
  );
  assert.equal(await modal.isVisible(), false);
  const after = await frame.evaluate(
    (seed) => ({
      entry: JSON.parse(
        document.querySelector("#plant-acquisition-data").textContent,
      )[seed],
      preferences: window.GuidePage.current().preferences,
    }),
    seed,
  );
  assert.deepEqual(
    after,
    before,
    "Source details do not change canonical facts or preferences",
  );
  return {
    seed,
    detailParagraphs: paragraphs.length,
  };
}
// Off-page crop rows can retain the static reference prices until displayed.
async function showRow(frame, table, selector) {
  const row = table.locator(selector);
  if (await row.isVisible()) {
    return row;
  }
  const id = await table.getAttribute("id");
  const pager = frame.locator(`[data-guide-table-pagination="${id}"]`);
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  for (let page = 1; page <= pages; page++) {
    if ((await position.inputValue()) !== String(page)) {
      await position.fill(String(page));
      await pager
        .getByRole("button", {
          name: "跳转",
        })
        .click();
      await paint(frame);
    }
    if (await row.isVisible()) {
      return row;
    }
  }
  assert.fail(`Missing visible row ${selector} across ${pages} pages of ${id}`);
}
async function seedNumeric(frame, seed, key, season = "spring") {
  const table = frame.locator(`#season-${season} .season-list table`);
  const row = await showRow(frame, table, `tr[data-plant-id="${seed}"]`);
  const value = await row
    .locator(`td[data-column-id="${key}"]`)
    .getAttribute("data-sort-value");
  assert.notEqual(value, null);
  return value === "" ? null : Number(value);
}
async function plantingDefaults(frame, season = "spring") {
  const host = frame.locator("#season-" + season);
  await host.locator('button[data-panel="all"]').click();
  await host.locator(".planting-start-day:visible").first().selectOption("1");
  await host
    .locator(".planting-fertilizer:visible")
    .first()
    .selectOption("none");
  await selectCropDevices(frame, ["raw"], {
    season,
  });
  await paint(frame);
}
let selectedSiteId;
async function setSite(frame, { siteId, season = "spring", weather = "dry" }) {
  selectedSiteId = siteId;
  await frame.locator("#site-season").selectOption(season);
  await frame.locator("#site-weather").selectOption(weather);
  await frame.locator("#site-day").fill("1");
  await frame.locator("#site-day").press("Tab");
  await frame.locator("#site-full-day").click();
  await frame.locator("#site-search").fill("");
  await paint(frame);
  const target = frame.locator(
    `#fishing-sites-table tbody tr[data-site-id="${siteId}"]`,
  );
  const previous = frame
    .locator('[data-guide-table-pagination="fishing-sites-table"] button')
    .nth(0);
  const next = frame
    .locator('[data-guide-table-pagination="fishing-sites-table"] button')
    .nth(1);
  while (await previous.isEnabled()) {
    await previous.click();
  }
  const visited = new Set();
  while ((await target.count()) === 0 && (await next.isEnabled())) {
    const ids = await frame
      .locator("#fishing-sites-table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.siteId).join("\n"));
    assert(!visited.has(ids), "Site pagination must advance stable row IDs");
    visited.add(ids);
    await next.click();
  }
  assert.equal(
    await target.count(),
    1,
    "The calculation case is selected by its native site ID",
  );
}
async function siteCell(frame, key) {
  return frame
    .locator(
      `#fishing-sites-table tbody tr[data-site-id="${selectedSiteId}"] td[data-site-column="${key}"]`,
    )
    .textContent();
}
async function openSite(frame) {
  await frame
    .locator(
      `#fishing-sites-table tbody tr[data-site-id="${selectedSiteId}"] .site-open`,
    )
    .click();
  assert(await frame.locator("#site-dialog").isVisible());
  assert.deepEqual(
    await frame.locator("#site-detail-table th").allTextContents(),
    ["鱼类", "季节", "时间", "天气", "获取方式", "附加条件"],
  );
  assert.equal(
    await frame
      .locator(
        [
          "#site-detail-table th button",
          "#site-detail-table [data-site-column]",
          "[data-guide-table-settings=site-detail-table]",
        ].join(","),
      )
      .count(),
    0,
  );
}
async function closeSite(frame) {
  await frame.locator("#site-dialog form button").click();
}
async function popupFish(frame, id) {
  return frame.locator(`#site-detail-table tbody tr[data-fish-id="${id}"]`);
}
async function fishCases(page, identity) {
  let frame = await route(page, "#/fish/sites");
  await frame.locator("#site-more-conditions summary").click();
  await frame.locator("#site-level").fill("10");
  await frame.locator("#site-level").press("Tab");
  await frame.locator("#site-depth").selectOption("5");
  await page.keyboard.press("Escape");
  await check(
    page,
    identity,
    "normal full-range site has no repeated calculation prose",
    async () => {
      await setSite(frame, {
        siteId: "Backwoods|",
      });
      assert.equal(await siteCell(frame, "notes"), "");
      assert.notEqual(await siteCell(frame, "raw"), "暂不可算");
      return {
        site: "Backwoods|",
        remarks: "",
        numericExpectationAvailable: true,
      };
    },
  );
  await check(
    page,
    identity,
    "legendary capture prerequisites remain available outside income eligibility",
    async () => {
      await setSite(frame, {
        siteId: "Mountain|",
      });
      assert.match(await siteCell(frame, "notes"), /限钓|大家族/);
      assert(!/完整时间范围/.test(await siteCell(frame, "notes")));
      await openSite(frame);
      for (const id of ["163", "900", "136", "142"]) {
        const row = await popupFish(frame, id);
        assert(await row.count());
        assert(
          (
            await row.locator('[data-site-field="method"]').allTextContents()
          ).every((value) => value === "鱼竿"),
        );
      }
      assert.equal(
        await frame.locator('#site-detail-table [data-site-field="p"]').count(),
        0,
      );
      await closeSite(frame);
      return {
        site: "Mountain|",
        prerequisiteFish: ["163", "900"],
        ordinary: ["136", "142"],
        probabilityUIRemoved: true,
      };
    },
  );
  await check(
    page,
    identity,
    "rain capture conditions remain visible in dry site queries",
    async () => {
      await setSite(frame, {
        siteId: "Beach|",
      });
      await openSite(frame);
      const row = await popupFish(frame, "148");
      assert(await row.count());
      assert(
        (
          await row.locator('[data-site-field="weather"]').allTextContents()
        ).some((value) => /雨/.test(value)),
      );
      assert(
        !(await row.allTextContents()).some((value) =>
          value.includes("未计入：天气不符"),
        ),
      );
      await closeSite(frame);
      return {
        fish: "148",
        queryWeather: "dry",
        captureWeather: "rain",
        captureFactsIndependent: true,
      };
    },
  );
  await check(
    page,
    identity,
    "unmodeled submarine keeps external disclosure and complete capture facts",
    async () => {
      await setSite(frame, {
        siteId: "Submarine|",
        season: "winter",
      });
      assert.equal(await siteCell(frame, "raw"), "暂不可算");
      const notes = await siteCell(frame, "notes");
      assert.match(notes, /20小时/);
      assert.match(notes, /特殊地点|未完整建模/);
      await openSite(frame);
      assert(await frame.locator("#site-detail-table tbody tr").count());
      assert(
        !/未覆盖|收益|概率|品质/.test(
          await frame.locator("#site-dialog-note").textContent(),
        ),
      );
      const blobfish = await popupFish(frame, "800");
      assert(
        (
          await blobfish.locator('[data-site-field="time"]').allTextContents()
        ).some((value) => value.includes("17:00")),
      );
      assert.equal(
        await frame
          .locator('#site-detail-table [data-site-column="p"]')
          .count(),
        0,
      );
      await closeSite(frame);
      return {
        site: "Submarine|",
        mainComplete: false,
        mainMissingHours: 20,
        captureFactsAvailable: true,
      };
    },
  );
}
async function handbook(browser, url, identity) {
  const context = await contextFor(browser, identity);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  observe(page, identity);
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    let frame = await frameFor(page);
    assert.equal(
      await frame.evaluate(
        () => window.GuidePage.current().conditions.events.susan,
      ),
      identity.susan,
    );
    assert.equal(
      await page
        .locator("#app-content iframe:not([hidden])")
        .getAttribute("id"),
      "frame-" + identity.profile + "-planting",
    );
    await check(
      page,
      identity,
      "source actions open complete details on six actual crop source tables",
      async () => {
        await plantingDefaults(frame);
        const evidence = {
          all: await schema(frame, "#season-spring .season-list table", 11),
          details: [],
        };
        evidence.details.push(
          await sourceDetails(
            frame,
            '#season-spring .season-list tr[data-plant-id="CarrotSeeds"] td[data-column-id="acquisition"]',
            "CarrotSeeds",
          ),
        );
        evidence.withoutNotes = await sourceDetails(
          frame,
          '#season-spring .season-list tr[data-plant-id="472"] td[data-column-id="acquisition"]',
          "472",
        );
        await frame
          .locator('#season-spring button[data-panel="machines"]')
          .click();
        evidence.comparison = await schema(
          frame,
          "#season-spring .season-machines table",
          identity.profile === "vanilla" ? 7 : 11,
        );
        evidence.details.push(
          await sourceDetails(
            frame,
            '#season-spring .season-machines tr[data-plant-id="CarrotSeeds"] td:last-child',
            "CarrotSeeds",
          ),
        );
        await frame
          .locator('#season-spring button[data-panel="transition"]')
          .click();
        evidence.transition = await schema(
          frame,
          "#season-spring .transition-table",
          7,
        );
        evidence.details.push(
          await sourceDetails(
            frame,
            '#season-spring .transition-table tr[data-plant-id="885"] td:last-child',
            "885",
          ),
        );
        evidence.detail = await dialog(
          frame,
          '#season-spring .transition-table tr[data-plant-id="885"] .plant-acquisition-link',
          "885",
        );
        for (const [key, hash, table, count] of [
          ["year", "#/crops/year/spring", "#year-round table", 6],
          ["honey", "#/crops/honey/spring", "#honey table", 8],
        ]) {
          frame = await route(page, hash);
          evidence[key] = await schema(frame, table, count);
          evidence.details.push(await representativeDetails(frame, table));
        }
        assert.equal(evidence.details.length, 6);
        return evidence;
      },
    );
    await check(
      page,
      identity,
      "owned non-purchase seed costs zero and real unknown quotes stay unknown",
      async () => {
        frame = await route(page, "#/crops/planting/spring");
        await plantingDefaults(frame);
        const metadata = await frame.evaluate(() =>
          JSON.parse(
            document.querySelector("#planting-method-data").textContent,
          ),
        );
        const vanilla = identity.profile === "vanilla";
        const ancientCost = 0;
        assert.equal(metadata.growth.CarrotSeeds.none.cost, 5);
        assert.equal(metadata.growth.CarrotSeeds.none.seedCost, 0);
        assert.equal(
          metadata.growth.CarrotSeeds.none.seedPurchaseAvailable,
          false,
        );
        near(await seedNumeric(frame, "CarrotSeeds", "seed-cost"), 0);
        near(await seedNumeric(frame, "CarrotSeeds", "harvests"), 9);
        near(await seedNumeric(frame, "CarrotSeeds", "raw"), 315);
        near(await seedNumeric(frame, "472", "seed-cost"), 20);
        near(await seedNumeric(frame, "472", "raw"), 90);
        near(await seedNumeric(frame, "433", "seed-cost"), 2500);
        near(await seedNumeric(frame, "433", "raw"), -1957.2448979591836);
        near(await seedNumeric(frame, "499", "seed-cost"), ancientCost);
        near(await seedNumeric(frame, "499", "harvests"), 0);
        near(await seedNumeric(frame, "499", "raw"), -ancientCost);
        assert.equal(metadata.growth["499"].none.seedCost, ancientCost);
        const evidence = {
          carrot: {
            reference: 5,
            profitCost: 0,
            harvests: 9,
            rawNet: 315,
          },
          parsnip: {
            cost: 20,
            rawNet: 90,
          },
          coffee: {
            purchase: true,
            quotedCost: 2500,
            rawNet: -1957.2448979591836,
          },
          ancientFruit: {
            profitCost: ancientCost,
            withoutFertilizer: {
              harvests: 0,
              rawNet: -ancientCost,
            },
          },
        };
        await frame
          .locator("#season-spring .planting-fertilizer:visible")
          .first()
          .selectOption("465");
        near(await seedNumeric(frame, "499", "seed-cost"), ancientCost);
        near(await seedNumeric(frame, "499", "harvests"), 1);
        near(await seedNumeric(frame, "499", "raw"), 550 - ancientCost);
        evidence.ancientFruit.fertilizer465 = {
          harvests: 1,
          rawNet: 550 - ancientCost,
        };
        await frame
          .locator("#season-spring .planting-fertilizer:visible")
          .first()
          .selectOption("none");
        if (!vanilla) {
          const seed = "MadDog.HashtagBearFam_StoneBrambleSeed";
          near(await seedNumeric(frame, seed, "seed-cost"), 2);
          near(await seedNumeric(frame, seed, "harvests"), 4);
          near(await seedNumeric(frame, seed, "raw"), 118.81632653061223);
          evidence.stoneBramble = {
            cost: 2,
            harvests: 4,
            rawNet: 118.81632653061223,
          };
        }
        frame = await route(page, "#/crops/planting/fall");
        await plantingDefaults(frame, "fall");
        near(await seedNumeric(frame, "347", "seed-cost", "fall"), 1000);
        near(await seedNumeric(frame, "347", "harvests", "fall"), 1);
        near(await seedNumeric(frame, "347", "raw", "fall"), 2000);
        evidence.rareSeed = {
          cost: 1000,
          harvests: 1,
          rawNet: 2000,
        };
        if (!vanilla) {
          assert.equal(
            await seedNumeric(
              frame,
              "Cornucopia_Soybeans",
              "seed-cost",
              "fall",
            ),
            null,
          );
          assert.equal(
            await seedNumeric(frame, "Cornucopia_Soybeans", "raw", "fall"),
            null,
          );
          evidence.unknownSoybeans = {
            cost: null,
            rawNet: null,
          };
        }
        return evidence;
      },
    );
    await check(
      page,
      identity,
      "woody source details preserve complete acquisition facts",
      async () => {
        frame = await route(page, "#/crops/woody/all");
        const evidence = {
          schema: await schema(frame, "#woody-all table", 10),
          entries: [],
          details: [],
        };
        for (const seed of identity.profile === "vanilla"
          ? ["251"]
          : [
              "251",
              "DN.SnS_ancientglowinghuckleberry.seed",
              "FlashShifter.StardewValleyExpandedCP_Tree_Coin",
            ]) {
          const cell = `#woody-all tr[data-plant-id="${seed}"] td:last-child`;
          const entry = await sourceCell(frame, cell, seed);
          assert(
            entry.inlineNotes.join("").length < entry.notes.join("").length,
          );
          evidence.details.push(await sourceDetails(frame, cell, seed));
          const capture =
            identity.protocol === "file" &&
            identity.width === 1920 &&
            identity.profile === "modded" &&
            seed === "DN.SnS_ancientglowinghuckleberry.seed"
              ? () => screenshot(page, identity, "woody-acquisition-details")
              : undefined;
          evidence.entries.push(
            await dialog(
              frame,
              cell + " .plant-acquisition-link",
              seed,
              capture,
            ),
          );
        }
        assert.equal(
          await frame.locator("#woody-acquisition-dialog").count(),
          0,
        );
        return evidence;
      },
    );
    await check(
      page,
      identity,
      "processing matrix and routes share complete source details",
      async () => {
        frame = await route(page, "#/processing/crops/spring");
        const row = frame.locator(
          '#priority-spring .processing-matrix tr[data-crop-key="CarrotSeeds:Carrot"]',
        );
        await row.waitFor({
          state: "attached",
        });
        const cell =
          '#priority-spring .processing-matrix tr[data-crop-key="CarrotSeeds:Carrot"] td[data-device="acquisition"]';
        const entry = await sourceCell(frame, cell, "CarrotSeeds");
        assert(entry.inlineNotes.some((note) => note.includes("0g")));
        const sourceAction = await sourceDetails(frame, cell, "CarrotSeeds");
        assert.equal(
          await row
            .locator(
              'td[data-device="name"] .plant-acquisition-link,td[data-device="name"] ' +
                '.plant-acquisition-note,td[data-device="name"] details',
            )
            .count(),
          0,
        );
        assert.equal(
          await frame
            .locator(
              '#priority-spring .processing-matrix th[data-column-id="acquisition"]',
            )
            .count(),
          1,
        );
        assert.equal(
          (
            await frame
              .locator("#priority-spring .processing-matrix th")
              .evaluateAll((headers) =>
                headers.map((header) => header.dataset.columnId),
              )
          ).at(-1),
          "acquisition",
        );
        await dialog(frame, cell + " .plant-acquisition-link", "CarrotSeeds");
        await frame
          .locator('#priority-spring [data-processing-view="routes"]')
          .click();
        assert(
          await frame.locator("#priority-spring > .scroll table").isVisible(),
        );
        assert.equal(
          await frame.locator("#priority-spring > .scroll table th").count(),
          12,
        );
        const routeCell =
          "#priority-spring > .scroll .plant-acquisition-cell" +
          ':has(> .plant-acquisition-link[data-seed="CarrotSeeds"]):visible';
        const routeDetails = await sourceDetails(
          frame,
          routeCell,
          "CarrotSeeds",
        );
        await dialog(
          frame,
          routeCell + " .plant-acquisition-link",
          "CarrotSeeds",
        );
        const count = await frame
          .locator("#priority-spring > .scroll tbody tr")
          .count();
        assert(count > 0);
        await frame
          .locator('#priority-spring [data-processing-view="compare"]')
          .click();
        return {
          seed: "CarrotSeeds",
          lazyRoutes: count,
          detailReusable: true,
          nameOnly: true,
          matrixSource: sourceAction,
          routeDetails: routeDetails,
        };
      },
    );
    await check(
      page,
      identity,
      "matrix source column sorts moves resets and survives device selection and cache",
      async () => {
        frame = await route(page, "#/processing/crops/spring");
        await frame
          .locator('#priority-spring [data-processing-view="compare"]')
          .click();
        const matrix = frame.locator("#priority-spring .processing-matrix");
        const carrot = 'tr[data-crop-key="CarrotSeeds:Carrot"]';
        await showRow(frame, matrix, carrot);
        const order = () =>
          matrix
            .locator("th")
            .evaluateAll((headers) =>
              headers.map((header) => header.dataset.columnId),
            );
        const original = await order();
        const cell =
          '#priority-spring .processing-matrix tr[data-crop-key="CarrotSeeds:Carrot"] td[data-device="acquisition"]';
        const source = await frame
          .locator(cell + " .plant-acquisition-link")
          .elementHandle();
        assert.equal(original[0], "name");
        assert.equal(original.at(-1), "acquisition");
        // Settings include devices outside this season. Move through those
        // entries until the action passes exactly one rendered column.
        const settings = await openSettings(frame, matrix);
        const entries = settings.panel.locator(
          ".guide-column-setting[data-guide-column-id]",
        );
        const directory = () =>
          entries.evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.guideColumnId),
          );
        const expected = await directory();
        const defaults = expected.slice();
        const target = expected.indexOf(original.at(-2));
        assert(target > 0);
        assert.deepEqual(
          expected.filter((id) => original.includes(id)),
          original,
        );
        while (expected.indexOf("acquisition") > target) {
          const index = expected.indexOf("acquisition");
          await settings.panel
            .locator(
              '.guide-column-setting[data-guide-column-id="acquisition"] [data-guide-column-move="up"]',
            )
            .click();
          expected.splice(index, 1);
          expected.splice(index - 1, 0, "acquisition");
          assert.deepEqual(await directory(), expected);
        }
        await closeSettings(settings);
        assert.deepEqual(
          await order(),
          expected.filter((id) => original.includes(id)),
        );
        assert.equal(
          (await order()).indexOf("acquisition"),
          original.length - 2,
        );
        assert(await source.evaluate((node) => node.isConnected));
        await matrix
          .locator('th[data-column-id="acquisition"] .sort-button')
          .click();
        await showRow(frame, matrix, carrot);
        assert(
          await source.evaluate((node) => node.isConnected),
          "Sorting retains the source action",
        );
        await route(page, "#/crops/woody/all");
        frame = await route(page, "#/processing/crops/spring");
        assert(
          await source.evaluate((node) => node.isConnected),
          "Cached return retains source action",
        );
        await source.dispose();
        const picker = frame.locator("#priority-spring .machine-picker");
        await picker.locator("summary").click();
        await picker.locator('[data-device-picker-action="none"]').click();
        await page.keyboard.press("Escape");
        assert.deepEqual(await order(), ["name", "raw", "acquisition"]);
        await showRow(frame, matrix, carrot);
        await sourceCell(frame, cell, "CarrotSeeds");
        await dialog(
          frame,
          cell + " .plant-acquisition-link",
          "CarrotSeeds",
          undefined,
          ["未选设备，展示直卖"],
        );
        await picker.locator("summary").click();
        const selectedDevice = await picker
          .locator(".priority-machine-option")
          .evaluateAll((options) =>
            options
              .map((option) => option.value)
              .find((id) => !id.startsWith("chain:")),
          );
        assert(selectedDevice);
        await picker
          .locator(
            ".priority-machine-option[value=" +
              JSON.stringify(selectedDevice) +
              "]",
          )
          .check();
        await page.keyboard.press("Escape");
        assert.equal((await order()).length, 4);
        await picker.locator("summary").click();
        await picker.locator('[data-device-picker-action="all"]').click();
        await page.keyboard.press("Escape");
        await resetSettings(frame, "priority-spring-matrix");
        const restored = await order();
        assert.equal(restored.at(-1), "acquisition");
        assert.deepEqual(
          restored,
          defaults.filter((id) => restored.includes(id)),
        );
        await showRow(frame, matrix, carrot);
        await sourceCell(frame, cell, "CarrotSeeds");
        await dialog(frame, cell + " .plant-acquisition-link", "CarrotSeeds");
        return {
          movedAndSorted: true,
          sourceActionRetained: true,
          cached: true,
          emptyDeviceContextInDialog: true,
          selectedDevice,
          resetLast: true,
        };
      },
    );
    await check(
      page,
      identity,
      "modal blocks panel changes and real route changes close source details on cached pages",
      async () => {
        const plantingSelector =
          '#season-spring .season-list tr[data-plant-id="CarrotSeeds"] .plant-acquisition-link';
        const matrixSelector =
          '#priority-spring .processing-matrix tr[data-crop-key="CarrotSeeds:Carrot"] .plant-acquisition-link';
        const open = async (subject, selector) => {
          if (selector === plantingSelector) {
            await showRow(
              subject,
              subject.locator("#season-spring .season-list table"),
              'tr[data-plant-id="CarrotSeeds"]',
            );
          } else {
            await showRow(
              subject,
              subject.locator("#priority-spring .processing-matrix"),
              'tr[data-crop-key="CarrotSeeds:Carrot"]',
            );
          }
          await subject.locator(selector).first().click();
          assert(
            await subject.locator("#plant-acquisition-dialog").isVisible(),
          );
          return subject.locator("#plant-acquisition-dialog");
        };
        const closed = async (modal) =>
          assert.equal(
            await modal.evaluate((node) => node.open),
            false,
            "Leaving closes temporary source details",
          );
        // A synthetic DOM click bypasses native modal hit testing in both
        // builds. Local tabs are preferences. Only a route change deactivates
        // the page and closes its temporary dialogs automatically.
        const switchPanel = async (modal, tab, selectedAttribute) => {
          assert(await modal.evaluate((node) => node.matches(":modal")));
          assert.equal(await tab.getAttribute(selectedAttribute), "false");
          assert(
            await tab.evaluate((node) => {
              node.scrollIntoView({
                block: "center",
              });
              const bounds = node.getBoundingClientRect();
              const hit = document.elementFromPoint(
                bounds.left + bounds.width / 2,
                bounds.top + bounds.height / 2,
              );
              return (
                hit?.closest("dialog:modal")?.id === "plant-acquisition-dialog"
              );
            }),
            "The open acquisition dialog intercepts pointer input to the tab",
          );
          await page.keyboard.press("Escape");
          await modal.waitFor({
            state: "hidden",
          });
          await closed(modal);
          await tab.click();
          assert.equal(await tab.getAttribute(selectedAttribute), "true");
          await closed(modal);
        };
        frame = await route(page, "#/crops/planting/spring");
        await plantingDefaults(frame);
        const plantingFrame = frame;
        let modal = await open(frame, plantingSelector);
        await switchPanel(
          modal,
          frame.locator('#season-spring button[data-panel="machines"]'),
          "aria-selected",
        );
        await frame.locator('#season-spring button[data-panel="all"]').click();
        modal = await open(frame, plantingSelector);
        frame = await route(page, "#/crops/woody/all");
        assert.equal(frame, plantingFrame);
        await closed(modal);
        frame = await route(page, "#/processing/crops/spring");
        const processingFrame = frame;
        modal = await open(frame, matrixSelector);
        await switchPanel(
          modal,
          frame.locator('#priority-spring [data-processing-view="routes"]'),
          "aria-pressed",
        );
        await frame
          .locator('#priority-spring [data-processing-view="compare"]')
          .click();
        modal = await open(frame, matrixSelector);
        frame = await route(page, "#/processing/crops/summer");
        assert.equal(frame, processingFrame);
        await closed(modal);
        frame = await route(page, "#/processing/crops/spring");
        for (const hash of ["#/fish/prices", "#/animals/farming"]) {
          modal = await open(frame, matrixSelector);
          const other = await route(page, hash);
          assert.notEqual(other, processingFrame);
          await closed(modal);
          frame = await route(page, "#/processing/crops/spring");
          assert.equal(frame, processingFrame);
        }
        return {
          plantingPanels: true,
          modalBlocksBackgroundTabs: true,
          escapeBeforePanelSwitch: true,
          sameIframeRoutes: true,
          processingViews: true,
          processingSeasons: true,
          fishAndAnimalEntryPoints: true,
          cachedIframeRetained: true,
          sourceDetailsClosed: true,
        };
      },
    );
    await check(
      page,
      identity,
      "merged source column moves sorts restores and survives cached navigation",
      async () => {
        frame = await route(page, "#/crops/planting/spring");
        await plantingDefaults(frame);
        const table = frame.locator("#season-spring .season-list table");
        const header = table.locator('th[data-column-id="acquisition"]');
        const before = await header.evaluate((h) => h.cellIndex);
        const cell =
          '#season-spring .season-list tr[data-plant-id="CarrotSeeds"] td[data-column-id="acquisition"]';
        await moveColumn(frame, table, "acquisition");
        assert.equal(await header.evaluate((h) => h.cellIndex), before - 1);
        await sourceCell(frame, cell, "CarrotSeeds");
        await header.locator(".sort-button").click();
        assert.equal(await header.getAttribute("aria-sort"), "ascending");
        await route(page, "#/fish/smoking");
        frame = await route(page, "#/crops/planting/spring");
        assert.equal(
          await frame
            .locator('#season-spring th[data-column-id="acquisition"]')
            .evaluate((h) => h.cellIndex),
          before - 1,
        );
        await resetSettings(
          frame,
          await frame
            .locator("#season-spring th[data-column-id=acquisition]")
            .evaluate((header) => header.closest("table").id),
        );
        assert.equal(
          await frame
            .locator('#season-spring th[data-column-id="acquisition"]')
            .evaluate((h) => h.cellIndex),
          before,
        );
        await dialog(frame, cell + " .plant-acquisition-link", "CarrotSeeds");
        return {
          defaultPosition: before,
          movedPosition: before - 1,
          restored: true,
          cached: true,
          detailAvailable: true,
        };
      },
    );
    await check(
      page,
      identity,
      "smoking recommendation column is absent while numbers sort and columns restore",
      async () => {
        frame = await route(page, "#/fish/smoking");
        const table = frame.locator("#smoking table");
        const expected = [
          "name",
          "quality",
          "pack",
          "habitatSeasonText",
          "habitatTimeText",
          "habitatLocationText",
          "raw",
          "smoked",
          "net",
          "gain",
        ];
        const order = () =>
          table
            .locator("th")
            .evaluateAll((headers) => headers.map((h) => h.dataset.columnId));
        assert.deepEqual(await order(), expected);
        assert.equal(
          await frame
            .locator(
              '#smoking [data-key="recommend"],#smoking [data-column-id="recommend"]',
            )
            .count(),
          0,
        );
        const gain = table.locator('th[data-column-id="gain"]');
        assert.equal(await gain.getAttribute("aria-sort"), "descending");
        await gain.locator('button[data-key="gain"]').click();
        assert.equal(await gain.getAttribute("aria-sort"), "ascending");
        const values = await table
          .locator('tbody td[data-key="gain"]')
          .evaluateAll((cells) =>
            cells.map((cell) => Number(cell.dataset.value)),
          );
        assert(
          values.length &&
            values.every(
              (value, index) => !index || value >= values[index - 1],
            ),
        );
        await moveColumn(frame, table, "gain");
        assert.equal((await order()).indexOf("gain"), 8);
        assert.equal((await order())[0], "name");
        await route(page, "#/crops/honey/spring");
        frame = await route(page, "#/fish/smoking");
        assert.equal(
          (
            await frame
              .locator("#smoking table th")
              .evaluateAll((headers) => headers.map((h) => h.dataset.columnId))
          ).indexOf("gain"),
          8,
        );
        await resetSettings(
          frame,
          await frame.locator("#smoking table").getAttribute("id"),
        );
        assert.deepEqual(
          await frame
            .locator("#smoking table th")
            .evaluateAll((headers) => headers.map((h) => h.dataset.columnId)),
          expected,
        );
        return {
          columns: 10,
          retiredRecommendation: false,
          gainAscending: true,
          columnOrderRestored: true,
        };
      },
    );
    if (identity.profile === "vanilla") {
      if (!cropFocus) {
        await fishCases(page, identity);
      } else {
        for (const name of [
          "normal full-range site has no repeated calculation prose",
          "legendary prerequisite exclusion and ordinary fish participation",
          "weather rejection is not misreported as missing time",
          "unmodeled submarine preserves missing-range disclosure",
        ]) {
          report.skippedChecks.push({
            ...identity,
            name,
            status: "skipped",
            reason: "Outside selected crop-profit-notes scope",
          });
        }
      }
    }
  } finally {
    await context.close();
    save();
  }
}
async function standalone(browser, url, identity) {
  const context = await contextFor(browser, identity);
  const page = await context.newPage();
  observe(page, identity);
  page.setDefaultTimeout(20000);
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.waitForFunction(
      () =>
        window.GuideConditionsPanel &&
        window.GuidePlantAcquisition &&
        document.querySelector("[data-guide-global-controls]")?.dataset
          .guideMounted === "1",
    );
    await check(
      page,
      identity,
      "independent report confirms crop costs and source details",
      async () => {
        assert.equal(
          await page.evaluate(
            () => window.GuidePage.current().conditions.events.susan,
          ),
          identity.susan,
        );
        const metadata = await page.evaluate(() =>
          JSON.parse(
            document.querySelector("#planting-method-data").textContent,
          ),
        );
        const ancientCost = 0;
        assert.equal(metadata.growth.CarrotSeeds.none.seedCost, 0);
        assert.equal(metadata.growth.CarrotSeeds.none.cost, 5);
        assert.equal(metadata.growth["433"].none.seedCost, 2500);
        assert.equal(metadata.growth["499"].none.seedCost, ancientCost);
        assert.equal(metadata.growth["347"].none.seedCost, 1000);
        if (cropFocus) {
          const list = page.locator("#season-spring .season-list");
          await list.locator(":scope > summary").click();
          await list.locator(".planting-start-day").selectOption("1");
          await list.locator(".planting-fertilizer").selectOption("465");
          await selectCropDevices(page, ["raw"]);
          near(await seedNumeric(page, "499", "seed-cost"), ancientCost);
          near(await seedNumeric(page, "499", "harvests"), 1);
          near(await seedNumeric(page, "499", "raw"), 550 - ancientCost);
          const selector =
            '#season-spring .season-list tr[data-plant-id="CarrotSeeds"] td[data-column-id="acquisition"]';
          await showRow(
            page,
            list.locator("table"),
            'tr[data-plant-id="CarrotSeeds"]',
          );
          await sourceCell(page, selector, "CarrotSeeds");
          await dialog(
            page,
            selector + " .plant-acquisition-link",
            "CarrotSeeds",
          );
          await page.reload({
            waitUntil: "domcontentloaded",
          });
          assert.equal(
            await page.locator("#plant-acquisition-dialog[open]").count(),
            0,
          );
          assert.equal(
            await page.locator(".plant-acquisition-notes").count(),
            0,
          );
          return {
            ancientFruit: {
              cost: ancientCost,
              harvests: 1,
              rawNet: 550 - ancientCost,
            },
            coffeeCost: 2500,
            rareSeedCost: 1000,
            sourceOnly: true,
            reloadClosed: true,
          };
        }
        const evidence = {
          schema: await schema(page, "#honey table", 8),
        };
        evidence.details = await sourceDetails(
          page,
          '#honey tr[data-plant-id="CarrotSeeds"] td:last-child',
          "CarrotSeeds",
        );
        evidence.withoutNotes = await sourceDetails(
          page,
          '#honey tr[data-plant-id="472"] td:last-child',
          "472",
        );
        evidence.detail = await dialog(
          page,
          '#honey tr[data-plant-id="CarrotSeeds"] .plant-acquisition-link',
          "CarrotSeeds",
        );
        return evidence;
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function naturalNotesProbe(page) {
  let frame = await route(page, "#/fish/sites");
  const sites = frame.locator("#fishing-sites-table");
  const sample = await sites.locator("tbody tr").evaluateAll((rows) => {
    const row = rows.find((row) =>
      row.querySelector('[data-site-column="notes"]')?.textContent.trim(),
    );
    return row
      ? {
          id: row.dataset.siteId,
          recordId: row.dataset.recordId,
          text: row.querySelector('[data-site-column="notes"]').textContent,
        }
      : null;
  });
  assert(sample, "An actual native site has substantive notes");
  const row = sites.locator(
    "tr[data-record-id=" + JSON.stringify(sample.recordId) + "]",
  );
  const cell = row.locator('[data-site-column="notes"]');
  assert.equal(await cell.textContent(), sample.text);
  assert.equal(await cell.locator("button,details").count(), 0);
  await press(row.locator(".site-open"));
  await frame.locator("#site-dialog").waitFor({
    state: "visible",
  });
  assert.equal(
    await frame
      .locator(
        '#site-detail-table [data-site-field="notes"] :is(button,details)',
      )
      .count(),
    0,
  );
  await press(frame.locator("#site-dialog form button"));
  frame = await route(page, "#/cooking/catalogue");
  const cooking = await frame.evaluate(() => {
    const current = window.GuidePage.current();
    const record = window.GuidePage.application()
      .project(current.preferences, current.conditions)
      .rows.find((row) => row.notes);
    if (!record) {
      return null;
    }
    return {
      id: record.id,
      itemId: record.item.id,
      variantId: record.variant.id,
      name: record.variant.name || record.item.name,
      text: record.notes,
    };
  });
  assert(cooking, "An actual native cooking variant has substantive notes");
  await frame.locator("#cooking-search").fill(cooking.name);
  const cookingRow = frame.locator(
    "#cooking-catalogue-table tr[data-record-id=" +
      JSON.stringify(cooking.id) +
      "]",
  );
  await cookingRow.waitFor({
    state: "attached",
  });
  const cookingCell = cookingRow.locator('[data-column-id="notes"]');
  assert.equal(await cookingCell.textContent(), cooking.text);
  assert.equal(await cookingCell.locator("button,details").count(), 0);
  await press(cookingRow.locator(".cooking-item-button"));
  await frame.locator("#cooking-detail-dialog").waitFor({
    state: "visible",
  });
  assert.equal(
    await frame.locator("#cooking-detail-variant").inputValue(),
    cooking.variantId,
  );
  await press(frame.locator("#cooking-detail-close"));
  return {
    site: {
      id: sample.id,
      recordId: sample.recordId,
      notes: sample.text,
      natural: true,
      detail: true,
    },
    cooking: {
      id: cooking.id,
      itemId: cooking.itemId,
      variantId: cooking.variantId,
      notes: cooking.text,
      natural: true,
      detail: true,
    },
  };
}
async function acquisitionDetails(browser, url, identity) {
  const context = await contextFor(browser, identity);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  observe(page, identity);
  report.activeIdentity = identity;
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await check(
      page,
      identity,
      "complete acquisition details and natural notes",
      async () => {
        let frame = await route(page, "#/crops/planting/spring");
        const evidence = {
          sourceViews: [],
          details: [],
        };
        const noInline = async (owner, selector) => {
          const host = owner.locator(selector);
          assert.equal(
            await host
              .locator(
                ".plant-acquisition-notes,.plant-acquisition-note,.plant-acquisition-context-note",
              )
              .count(),
            0,
          );
          const facts = await host
            .locator(".plant-acquisition-cell")
            .evaluateAll((cells) =>
              cells.map((cell) => ({
                seed: cell.querySelector(".plant-acquisition-link")?.dataset
                  .seed,
                onlyButton:
                  cell.children.length === 1 &&
                  cell.firstElementChild.matches(
                    "button.plant-acquisition-link",
                  ),
                singleAction:
                  cell.closest("td").querySelectorAll("button").length === 1,
              })),
            );
          assert(
            facts.length &&
              facts.every(
                (fact) => fact.seed && fact.onlyButton && fact.singleAction,
              ),
            "Each source cell has its sole native-ID detail action",
          );
          return {
            cells: facts.length,
            sourceOnly: true,
          };
        };
        evidence.sourceViews.push({
          view: "planting",
          ...(await noInline(frame, "#season-spring .season-list")),
        });
        evidence.details.push(
          await sourceDetails(
            frame,
            '#season-spring .season-list tr[data-plant-id="CarrotSeeds"] td[data-column-id="acquisition"]',
            "CarrotSeeds",
          ),
        );
        for (const panel of ["machines", "transition"]) {
          await press(
            frame.locator(
              "#season-spring button[data-panel=" + JSON.stringify(panel) + "]",
            ),
          );
          const selector =
            panel === "machines"
              ? "#season-spring .season-machines"
              : "#season-spring .season-transition";
          evidence.sourceViews.push({
            view: panel,
            ...(await noInline(frame, selector)),
          });
        }
        for (const [view, selector] of [
          ["woody", "#woody-all"],
          ["year", "#year-round"],
          ["honey", "#honey"],
        ]) {
          frame = await route(page, "#/crops/" + view + "/all");
          evidence.sourceViews.push({
            view,
            ...(await noInline(frame, selector)),
          });
          if (view === "woody") {
            const entry = await frame.evaluate(() =>
              window.GuidePlantAcquisition.readEntry("251"),
            );
            assert(
              entry.inlineNotes.some(
                (note) =>
                  !entry.notes.includes(note) &&
                  !entry.plantingNotes.includes(note),
              ),
              "Native tea entry exercises inline-only authored facts",
            );
            evidence.details.push(
              await sourceDetails(
                frame,
                '#woody-all tr[data-plant-id="251"] td[data-column-id="acquisition"]',
                "251",
              ),
            );
            evidence.inlineOnlyPreserved = true;
          }
        }
        frame = await route(page, "#/processing/crops/all");
        const section = frame.locator("#priority-all");
        const selectProcessing = async (action) => {
          const owner = section;
          const picker = owner.locator(".machine-picker");
          if (!(await picker.evaluate((node) => node.open))) {
            await press(picker.locator(":scope>summary"));
          }
          await press(
            picker.locator(
              "[data-device-picker-action=" + JSON.stringify(action) + "]",
            ),
          );
          await picker.locator(":scope>summary").press("Escape");
          await paint(frame);
        };
        await selectProcessing("none");
        const matrixCell =
          '#priority-all .processing-matrix tr[data-crop-key="CarrotSeeds:Carrot"] td[data-device="acquisition"]';
        evidence.sourceViews.push({
          view: "processing-matrix",
          ...(await noInline(frame, "#priority-all .processing-matrix")),
        });
        await sourceCell(frame, matrixCell, "CarrotSeeds");
        evidence.extraNotes = await dialog(
          frame,
          matrixCell + " .plant-acquisition-link",
          "CarrotSeeds",
          undefined,
          ["季节：春", "未选设备，展示直卖"],
        );
        const facts = await frame.evaluate(() =>
          window.GuidePlantAcquisition.readEntry("CarrotSeeds"),
        );
        await frame.evaluate(() =>
          window.GuidePlantAcquisition.open("CarrotSeeds"),
        );
        assert.deepEqual(
          await frame.locator("#plant-acquisition-dialog p").allTextContents(),
          noteParagraphs(facts),
          "Programmatic open does not inherit a real button context",
        );
        await press(frame.locator("#plant-acquisition-dialog > button"));
        await selectProcessing("all");
        await press(section.locator('[data-processing-view="routes"]'));
        evidence.sourceViews.push({
          view: "processing-routes",
          ...(await noInline(frame, "#priority-all > .scroll")),
        });
        const routeCell =
          '#priority-all > .scroll .plant-acquisition-cell:has(> .plant-acquisition-link[data-seed="CarrotSeeds"])';
        evidence.details.push(
          await sourceDetails(frame, routeCell, "CarrotSeeds"),
        );
        evidence.sameSeedContextsIndependent = true;
        await press(section.locator('[data-processing-view="compare"]'));
        const source = frame.locator(matrixCell + " .plant-acquisition-link");
        const button = await source.elementHandle();
        const before = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        await press(source);
        await route(page, "#/crops/honey/all");
        assert.equal(
          await frame
            .locator("#plant-acquisition-dialog")
            .evaluate((node) => node.open),
          false,
          "Leaving processing closes temporary details",
        );
        const processingFrame = await route(page, "#/processing/crops/all");
        assert.equal(processingFrame, frame);
        assert(
          await button.evaluate((node) => node.isConnected),
          "Returning retains the real cached source button",
        );
        assert.deepEqual(
          await frame.evaluate(() => window.GuidePage.current().preferences),
          before,
        );
        evidence.naturalNotes = await naturalNotesProbe(page);
        frame = await route(page, "#/processing/crops/all");
        await press(frame.locator(matrixCell + " .plant-acquisition-link"));
        const currentContext = await frame.evaluate(
          () => window.GuidePage.current().context,
        );
        await frame.evaluate(() => window.GuidePage.deactivate());
        assert.equal(
          await frame
            .locator("#plant-acquisition-dialog")
            .evaluate((node) => node.open),
          false,
          "Lifecycle deactivation closes details without shell assistance",
        );
        await frame.evaluate(
          (context) => window.GuidePage.activate(context),
          currentContext,
        );
        await press(frame.locator(matrixCell + " .plant-acquisition-link"));
        const stable = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        await frame.evaluate(() => {
          window.GuidePage.dispose();
          window.GuidePage.dispose();
        });
        await button.evaluate((node) => node.click());
        assert.equal(
          await frame.locator("#plant-acquisition-dialog").count(),
          0,
          "Disposal releases the dialog and delegated source action",
        );
        assert.deepEqual(
          await frame.evaluate(() => window.GuidePage.current().preferences),
          stable,
        );
        await button.dispose();
        evidence.lifecycle = {
          cached: true,
          closeOnLeave: true,
          directDeactivateCloses: true,
          releasedLateClick: true,
        };
        return evidence;
      },
    );
  } finally {
    delete report.activeIdentity;
    await context.close();
    save();
  }
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "This suite is scoped to Windows Chrome",
  );
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((request, response) => {
    try {
      const name = new URL(request.url, "http://localhost").pathname;
      if (name === "/" || handbookPaths.has(name)) {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(bytes);
      } else if (name === "/favicon.ico") {
        response.statusCode = 204;
        response.end();
      } else if (name.startsWith("/reports/")) {
        const file = reportRequestPath(buildRoot, name);
        if (!file) {
          throw new Error("Unknown standalone report URL");
        }
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(fs.readFileSync(file));
      } else {
        response.statusCode = 404;
        response.end();
      }
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await listenHttp(server);
  const origin = "http://127.0.0.1:" + server.address().port;
  const urls = {
    file: pathToFileURL(candidate).href,
    http: origin + "/index.html",
  };
  report.entryPoints = urls;
  report.methodology.selectedCaseNames = acquisitionFocus
    ? ["complete acquisition details and natural notes"]
    : cropFocus
      ? [...focusedChecks]
      : "All existing cases";
  if (acquisitionFocus) {
    report.batch = "notes-detail-entry";
    report.methodology = {
      inputs:
        "Actual same-batch candidate and reports for the two base profiles",
      scope:
        "Crop source-only cells, complete native-ID details including " +
        "inline-only facts and row-local context, close/cache/release " +
        "lifecycle; fish site and cooking catalogue natural notes retain " +
        "entity details",
      browserState: "Two isolated Mod contexts: file/HTTP by PC",
      performance: "Not measured",
    };
    report.environment.viewports = [
      {
        device: "pc",
        width: 1366,
        height: 768,
      },
    ];
  }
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
    if (acquisitionFocus) {
      let aborted = false;
      report.selection = {
        profiles: acquisitionProfiles,
        identities: acquisitionIdentities,
      };
      for (const profile of acquisitionProfiles) {
        for (const selected of acquisitionIdentities) {
          if (aborted) {
            (report.unattemptedIdentities ??= []).push({
              profile,
              ...selected,
              reason:
                "Earlier identity failed; fail-fast protects against repeating the same harness error",
            });
            continue;
          }
          const viewport = report.environment.viewports.find(
            (viewport) => viewport.device === selected.device,
          );
          const identity = {
            profile,
            ...viewport,
            ...selected,
            scope: "acquisition-details",
          };
          try {
            await acquisitionDetails(
              browser,
              urls[selected.protocol],
              identity,
            );
          } catch (error) {
            aborted = true;
            console.error("Acquisition context failed: " + error.message);
          }
        }
      }
    } else {
      for (const protocol of ["file", "http"]) {
        for (const viewport of viewports) {
          for (const scene of scenes) {
            const identity = {
              protocol,
              ...scene,
              width: viewport.width,
              height: viewport.height,
              scope: "handbook",
            };
            try {
              await handbook(browser, urls[protocol], identity);
            } catch (error) {
              console.error("Context failed: " + error.message);
            }
          }
        }
        for (const scene of scenes) {
          const { profile } = scene;
          const viewport = args.width
            ? viewports[0]
            : {
                width: 1920,
                height: 1080,
              };
          const identity = {
            protocol,
            ...scene,
            ...viewport,
            scope: "standalone-planting",
          };
          const url = reportUrl(
            buildRoot,
            profile,
            "星露谷Mod收益全表.html",
            urls[protocol],
          ).href;
          try {
            await standalone(browser, url, identity);
          } catch (error) {
            console.error("Standalone failed: " + error.message);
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
    passed: report.checks.filter((c) => c.status === "passed").length,
    failed: report.checks.filter((c) => c.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.expectedChecks = acquisitionFocus
    ? acquisitionProfiles.length * acquisitionIdentities.length
    : 2 *
        viewports.length *
        (scenes.length * (cropFocus ? 3 : 8) + (cropFocus ? 0 : 4)) +
      2 * scenes.length;
  report.skippedCount = report.skippedChecks.length;
  report.status =
    Object.values(report.counts).slice(1).some(Boolean) ||
    report.counts.passed !== report.expectedChecks
      ? "failed"
      : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      expectedChecks: report.expectedChecks,
      skipped: report.skippedCount,
      output,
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
  console.error(error.stack);
  process.exitCode = 1;
});
