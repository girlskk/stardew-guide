/* 在已运行的微信开发者工具模拟器中计时。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const { readResultCount } = require("./result-count.cjs");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../../..");
const sdk = require(
  path.join(
    root,
    ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
  ),
);
const [endpoint, phase] = process.argv.slice(2);
assert.match(endpoint ?? "", /^ws:\/\/127\.0\.0\.1:\d+$/);
assert(["baseline", "after", "continuation"].includes(phase));
const directory = currentWeappDirectory(root);
const artifact = path.join(directory, "app.json");
const home = "/pages/catalogue/index";
const equipment = "/equipment/pages/list/index";
const card = "button[class*=catalogue-card-module__main]";
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  artifact: path.relative(root, artifact).split(path.sep).join("/"),
  artifactBuildId: readWeappBuildId(directory),
  artifactModifiedAt: fs.statSync(artifact).mtime.toISOString(),
  phase,
  scope:
    "Windows WeChat DevTools simulator, all nine Mods; already launched session",
  method:
    "Wall time at host from real navigateTo or input RPC until WXML " +
    "card/query is observed. Polling, DevTools/SDK and local package work " +
    "are included. Native firstRender can mark a loading state before " +
    "these checks.",
  samples: {},
  errors: [],
};

async function waitFor(label, read) {
  const deadline = Date.now() + 20000;
  do {
    try {
      const value = await read();
      if (value) {
        return value;
      }
    } catch (error) {
      if (
        !/page metadata|getPageMetaByWebviewId|page is not on top|node not found/i.test(
          String(error),
        )
      ) {
        throw error;
      }
    }
    await pause(60);
  } while (Date.now() < deadline);
  throw Error(`Timed out awaiting ${label}`);
}

const ms = (since) => Math.round(performance.now() - since);
async function bodyText(page) {
  const body = await page.$("view[class*=mobile-module__page]");
  return (await body?.text()) ?? "";
}

async function readPlatformEntries(app) {
  return app.evaluate(() =>
    (wx.getPerformance?.().getEntries?.() ?? []).map((entry) => ({
      name: entry.name,
      type: entry.entryType,
      path: entry.path,
      startTime: entry.startTime,
      duration: entry.duration,
    })),
  );
}

async function open(app, route, ready) {
  await app.reLaunch(home);
  const start = performance.now();
  const nativeStart = Date.now();
  const response = await app.callWxMethod("navigateTo", { url: route });
  assert.match(response.errMsg, /:ok$/);
  const page = await waitFor(`first usable content in ${route}`, async () => {
    const current = await app.currentPage();
    return current?.path === route.slice(1) && (await ready(current))
      ? current
      : null;
  });
  const openMs = ms(start);
  const [cards, images, entries] = await Promise.all([
    page.$$(card),
    page.$$("image"),
    readPlatformEntries(app),
  ]);
  const nativeEntries = entries.filter(
    (entry) => entry.path === route.slice(1) && entry.startTime >= nativeStart,
  );
  return {
    page,
    openMs,
    mountedCards: cards.length,
    mountedImages: images.length,
    nativeEntries,
  };
}

async function timedInput(page, input, value, ready) {
  const start = performance.now();
  await input.input(value);
  await waitFor(`${page.path} refreshed search ${value}`, () => ready(page));
  return ms(start);
}

async function verifyEquipmentContinuation(app) {
  report.continuationStage = "open";
  const { page } = await open(app, equipment, (item) => item.$(card));
  assert.equal(readResultCount(await bodyText(page))?.count, 769);
  assert.equal((await page.$$(card)).length, 36);
  report.continuationStage = "scroll to append";
  await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
  const continued = await waitFor("equipment continuation", async () => {
    const cards = await page.$$(card);
    return cards.length >= 72 && cards;
  });
  report.continuationStage = "read first card viewport position";
  const firstCardTop = (await continued[0].offset()).top;
  assert(firstCardTop < 0);
  const detailName = await continued[36].text();
  report.continuationStage = "open second-batch detail";
  await continued[36].tap();
  await waitFor("detail beyond first batch", async () => {
    const detail = await app.currentPage();
    return (
      detail.path === "equipment/pages/item/index" && (await detail.$("image"))
    );
  });
  report.continuationStage = "return and verify position";
  await app.navigateBack();
  const restored = await waitFor(
    "retained equipment batch and position",
    async () => {
      const list = await app.currentPage();
      if (list.path !== equipment.slice(1)) {
        return null;
      }
      const cards = await list.$$(card);
      const count = cards.length;
      const position = (await cards[0]?.offset())?.top;
      return (
        count === continued.length &&
        Math.abs(position - firstCardTop) <= 2 && {
          count,
          firstCardTop: position,
        }
      );
    },
  );
  delete report.continuationStage;
  return {
    initial: 36,
    appended: continued.length,
    detailName,
    firstCardTop,
    restored,
  };
}

async function main() {
  const app = await sdk.connect({ wsEndpoint: endpoint });
  const system = await app.systemInfo();
  report.simulator = {
    model: system.model,
    windowWidth: system.windowWidth,
    windowHeight: system.windowHeight,
    SDKVersion: system.SDKVersion,
  };
  app.on("exception", (error) => report.errors.push({ exception: error }));
  try {
    const prefs = await app.evaluate(() =>
      wx.getStorageSync("stardew-mobile-preferences-v19"),
    );
    assert.equal(prefs.selectedMods.length, 9);
    report.selectedMods = prefs.selectedMods;
    if (phase === "continuation") {
      report.continuation = await verifyEquipmentContinuation(app);
      await app.reLaunch(home);
      return;
    }
    report.initialPlatformEntries = (await readPlatformEntries(app)).filter(
      (event) => /launch|firstRender/.test(event.name),
    );
    report.samples.equipment = [];
    for (let index = 0; index < 5; index++) {
      const { page, ...sample } = await open(app, equipment, (item) =>
        item.$(card),
      );
      assert.equal(readResultCount(await bodyText(page))?.count, 769);
      const input = await page.$("input");
      assert(input);
      sample.searchMs = await timedInput(
        page,
        input,
        "(W)11",
        async (item) => readResultCount(await bodyText(item))?.count === 1,
      );
      sample.clearMs = await timedInput(
        page,
        input,
        "不存在的装备性能检查",
        async (item) => readResultCount(await bodyText(item))?.count === 0,
      );
      sample.restore769Ms = await timedInput(
        page,
        input,
        "",
        async (item) => readResultCount(await bodyText(item))?.count === 769,
      );
      report.samples.equipment.push(sample);
      console.log(
        "equipment",
        index + 1,
        sample.openMs,
        sample.mountedCards,
        sample.restore769Ms,
      );
    }
    if (phase === "baseline") {
      for (const [name, route, ready] of [
        ["crop", "/crop/pages/crops/index", (page) => page.$(card)],
        ["cooking", "/cooking/pages/list/index", (page) => page.$(card)],
        [
          "planting",
          "/planting/pages/calendar/index",
          async (page) => /共\s*[1-9]\d*\s*条结果/.test(await bodyText(page)),
        ],
        [
          "equipmentComparison",
          "/equipment/pages/compare/index",
          async (page) => /开始对比|候选装备/.test(await bodyText(page)),
        ],
      ]) {
        report.samples[name] = [];
        for (let index = 0; index < 3; index++) {
          const { page, ...sample } = await open(app, route, ready);
          assert(page.path === route.slice(1));
          report.samples[name].push(sample);
          console.log(name, index + 1, sample.openMs, sample.mountedCards);
        }
      }
    }
    await app.reLaunch(home);
  } finally {
    await app.disconnect();
  }
}

main()
  .catch((error) => {
    report.errors.push({ message: error.stack || String(error) });
  })
  .finally(() => {
    report.completedAt = new Date().toISOString();
    report.status = report.errors.length ? "failed" : "passed";
    fs.writeFileSync(
      path.join(
        root,
        ".build/mobile/weapp/validation",
        `mobile-wechat-performance-${phase}.json`,
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    if (report.errors.length) {
      console.error(report.errors);
      process.exitCode = 1;
    }
  });
