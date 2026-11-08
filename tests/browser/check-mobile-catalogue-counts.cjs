/* Actual first-entry catalogue counts; Windows Chrome at iPhone 16 dimensions. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let i = 2; i < process.argv.length; i += 2)
  options[process.argv[i]] = process.argv[i + 1];
const { chromium, devices } = require(options["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const artifact = path.join(root, ".build/mobile/h5");
const index = JSON.parse(
  fs.readFileSync(
    path.join(root, ".build/mobile/data/catalogue-counts.json"),
    "utf8",
  ),
);
const fish = JSON.parse(
  fs.readFileSync(path.join(root, ".build/mobile/data/catalogue.json"), "utf8"),
);
const packs = fish.profiles.modded.contentPacks.filter(
  (pack) => pack.id !== "V",
);
const labels = {
  seeds: "种子",
  crops: "作物",
  flowers: "花",
  honey: "花蜜",
  trees: "树",
  shrubs: "灌木",
  fish: "鱼类",
  animals: "动物",
  "animal-products": "畜产品",
  forage: "采集品",
  "artisan-goods": "工匠物品",
  devices: "设备",
  sites: "钓点",
  equipment: "装备",
  trinkets: "饰品",
};
const report = {
  runId: randomUUID(),
  artifact: ".build/mobile/h5/index.html",
  viewport: { width: 393, height: 852 },
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
  status: "running",
};
const visible = (locator) => locator.filter({ visible: true });
const label = (page, value) => visible(page.getByLabel(value, { exact: true }));
const cards = (page) =>
  visible(page.locator('[role="listitem"][data-category-id]'));
const card = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-category-id=' + JSON.stringify(id) + "]",
    ),
  );
const rows = (page, key) =>
  visible(page.locator('[role="listitem"][data-' + key + "-id]"));
const requests = [];
let failForage = false;
const lazyPaths = new Set([
  "/static/data/crops.json",
  "/static/data/plants.json",
  "/static/data/forage.json",
  "/static/data/equipment.json",
  "/static/data/artisan.packed.json",
  "/static/data/devices.json",
  "/static/data/animals.json",
]);
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  requests.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (failForage && url.pathname === "/static/data/forage.json") {
    response.writeHead(503);
    response.end("Expected isolated forage failure");
    return;
  }
  const file = path.resolve(
    artifact,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (!file.startsWith(artifact + path.sep) || !fs.existsSync(file)) {
    response.writeHead(404);
    response.end();
    return;
  }
  response.setHeader(
    "Content-Type",
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".png": "image/png",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(response);
});
function expected(selected) {
  const mask = index.modIds.reduce(
    (mask, native, bit) => (selected.includes(native) ? mask + 2 ** bit : mask),
    0,
  );
  const row = index.rows[mask];
  assert(row);
  return Object.fromEntries(
    index.categoryIds.map((id, position) => [id, row[position]]),
  );
}
async function counts(page, selected) {
  const values = expected(selected);
  await label(page, "打开鱼类图鉴").waitFor();
  assert.equal(await cards(page).count(), 17);
  for (const id of index.categoryIds) {
    assert(labels[id]);
    const current = card(page, id);
    assert.equal(
      await current.getAttribute("data-category-count"),
      String(values[id]),
      id + " native count",
    );
    const unit = id === "sites" ? "处" : "种";
    const text = await current.innerText();
    assert(
      text.includes(`${values[id]} ${unit}`),
      id + " visible count: " + text,
    );
    assert(!text.includes("可查询"), id + " must count before domain load");
  }
  for (const id of ["cooking", "monsters"]) {
    assert.equal(
      await card(page, id).getAttribute("data-category-count"),
      null,
    );
    assert((await card(page, id).innerText()).includes("尚未开放"));
  }
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  return values;
}
async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({
    executablePath:
      options["--chrome"] ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  report.chrome = browser.version();
  async function check(name, action) {
    const context = await browser.newContext({
      ...devices["iPhone 16"],
      viewport: report.viewport,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => report.errors.push(error.message));
    try {
      const result = await action(page, context);
      report.checks.push({ name, status: "passed", result });
    } finally {
      failForage = false;
      await context.close();
    }
  }
  async function home(page) {
    await page.goto(base);
    await label(page, "打开鱼类图鉴").waitFor();
  }
  async function selectMods(page, selected) {
    await page.goto(base + "#/pages/settings/index");
    await selectSettingsMods(page, packs, selected);
    await home(page);
  }
  try {
    assert.equal(index.schemaVersion, 1);
    assert.equal(index.modIds.length, 9);
    assert.deepEqual(new Set(index.categoryIds), new Set(Object.keys(labels)));
    await check("cold-home-counts-without-lazy-domains", async (page) => {
      const before = requests.length;
      await home(page);
      const actual = await counts(page, []);
      assert.equal(actual.honey, 7);
      assert.equal(actual.animals, 14);
      assert.equal(actual["animal-products"], 17);
      assert.equal(actual.crops, 40);
      assert.equal(actual.seeds, 46);
      assert.equal(actual.herbs, undefined);
      assert.equal(await card(page, "herbs").count(), 0);
      const lazy = requests
        .slice(before)
        .filter((request) => lazyPaths.has(request));
      assert.deepEqual(lazy, []);
      return {
        activeCategories: 15,
        pendingCategories: 2,
        lazyRequests: 0,
        counts: actual,
      };
    });
    await check(
      "all-and-each-independent-mod-update-cold-counts",
      async (page) => {
        const before = requests.length;
        await selectMods(page, index.modIds);
        const all = await counts(page, index.modIds);
        assert.equal(all.honey, 54);
        assert.equal(all.animals, 21);
        assert.equal(all["animal-products"], 27);
        assert.equal(all.crops, 153);
        assert.equal(all.seeds, 202);
        const singles = {};
        for (const native of index.modIds) {
          await selectMods(page, [native]);
          singles[native] = await counts(page, [native]);
        }
        await selectMods(page, []);
        await counts(page, []);
        assert.deepEqual(
          requests.slice(before).filter((request) => lazyPaths.has(request)),
          [],
        );
        return {
          full: all,
          singleModSelections: Object.keys(singles),
          lazyRequests: 0,
        };
      },
    );
    await check(
      "real-lists-and-failed-domain-return-preserve-counts",
      async (page) => {
        await home(page);
        const before = await counts(page, []);
        await label(page, "打开花蜜图鉴").click();
        await rows(page, "honey").first().waitFor();
        assert.equal(await rows(page, "honey").count(), before.honey);
        await label(page, "返回上页").click();
        await counts(page, []);
        await label(page, "打开种子图鉴").click();
        await rows(page, "seed").first().waitFor();
        assert.equal(await rows(page, "seed").count(), before.seeds);
        await label(page, "返回上页").click();
        await counts(page, []);
        await label(page, "打开作物图鉴").click();
        await rows(page, "crop").first().waitFor();
        assert.equal(await rows(page, "crop").count(), before.crops);
        await label(page, "返回上页").click();
        await counts(page, []);
        failForage = true;
        await label(page, "打开采集品图鉴").click();
        await visible(
          page.getByText("采集品资料加载失败", { exact: true }),
        ).waitFor();
        await label(page, "返回上页").click();
        failForage = false;
        assert.deepEqual(await counts(page, []), before);
        return {
          honeyList: before.honey,
          seedList: before.seeds,
          cropList: before.crops,
          isolated503Return: true,
        };
      },
    );
    await check(
      "saved-query-pins-and-current-mod-cold-restore",
      async (page, context) => {
        await home(page);
        await label(page, "打开花蜜图鉴").click();
        await rows(page, "honey").first().waitFor();
        await label(page, "搜索花蜜").locator("input").fill("玫瑰");
        assert.equal(await rows(page, "honey").count(), 1);
        await label(page, "置顶玫瑰仙子蜂蜜").click();
        await label(page, "返回上页").click();
        assert.equal((await counts(page, [])).honey, 7);
        await selectMods(page, index.modIds);
        const all = await counts(page, index.modIds);
        await page.close();
        const restored = await context.newPage();
        restored.on("pageerror", (error) => report.errors.push(error.message));
        const before = requests.length;
        await home(restored);
        assert.deepEqual(await counts(restored, index.modIds), all);
        assert.deepEqual(
          requests.slice(before).filter((request) => lazyPaths.has(request)),
          [],
        );
        const saved = await restored.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
              .data,
        );
        assert.equal(saved.honeyQuery.search, "玫瑰");
        assert(
          saved.pinnedIds.includes(
            JSON.stringify(["honey", "(O)340", "(O)595"]),
          ),
        );
        assert.equal(saved.selectedMods.length, 9);
        return {
          hiddenQueryIgnored: true,
          flavorPinPreserved: true,
          restoredModCount: 9,
          lazyRequests: 0,
        };
      },
    );
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    throw error;
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      options["--output"] ||
        path.join(
          root,
          "outputs/checks/current/mobile-catalogue-counts-browser.json",
        ),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
