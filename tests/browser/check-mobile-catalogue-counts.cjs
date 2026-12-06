/* 在 iPhone 16 尺寸的 Windows Chrome 中核对实际首次进入的图鉴数量。 */
"use strict";
const {
  h5DataRequest,
  readH5BuildId,
} = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const { loadCatalogueRows } = require("../helpers/mobile-list-controls.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  options[process.argv[i]] = process.argv[i + 1];
}
const focus = options["--focus"];
assert(focus === undefined || focus === "continuation");
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const artifact = path.join(root, ".build/mobile/h5/current");
const index = JSON.parse(
  fs.readFileSync(
    path.join(root, ".build/mobile/inputs/current/data/catalogue-counts.json"),
    "utf8",
  ),
);
const fish = JSON.parse(
  fs.readFileSync(
    path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
    "utf8",
  ),
);
const packs = fish.profiles.modded.contentPacks.filter(
  (pack) => pack.id !== "V",
);
const modIds = index.contentPacks
  .filter(({ id }) => id !== "V")
  .map(({ id }) => id);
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
  cooking: "料理",
  monsters: "怪物",
  "artisan-goods": "工匠物品",
  devices: "设备",
  sites: "钓点",
  equipment: "装备",
  trinkets: "饰品",
};
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  dataRelease: readH5BuildId(),
  viewport: { width: 393, height: 852 },
  startedAt: new Date().toISOString(),
  scope: focus
    ? "All-Mod home counts and seed/crop catalogue continuation with isolated forage failure"
    : "Home counts across Mod sets, actual catalogues, failure isolation and preference restoration",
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
let failFish = false;
const fishCarrier = h5DataRequest("catalogue.packed.json");
const lazyPaths = new Set([
  fishCarrier,
  h5DataRequest("crops.json"),
  h5DataRequest("plants.json"),
  h5DataRequest("forage.json"),
  h5DataRequest("equipment.json"),
  h5DataRequest("artisan-index.packed.json"),
  h5DataRequest("honey-index.packed.json"),
  h5DataRequest("devices.json"),
  h5DataRequest("animals.json"),
  h5DataRequest("cooking.packed.json"),
  h5DataRequest("monsters.packed.json"),
  h5DataRequest("monster-rewards.packed.json"),
]);
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  requests.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (failForage && url.pathname === h5DataRequest("forage.json")) {
    response.writeHead(503);
    response.end("Expected isolated forage failure");
    return;
  }
  if (failFish && url.pathname === fishCarrier) {
    response.writeHead(503).end("Expected isolated fish failure");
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
  const mask = modIds.reduce(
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
    executablePath: chrome,
    headless: true,
  });
  report.chrome = browser.version();
  async function check(name, action) {
    if (
      focus &&
      name !== "real-lists-and-failed-domain-return-preserve-counts"
    ) {
      return;
    }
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
      failFish = false;
      await context.close();
    }
  }
  async function home(page) {
    await page.goto(base);
    await label(page, "打开鱼类图鉴").waitFor();
  }
  async function selectMods(page, selected) {
    await page.goto(base + "#/pages/settings/index");
    await label(page, "耕种5级职业").waitFor();
    await label(page, "打开鱼类图鉴").waitFor({ state: "hidden" });
    await label(page, "选择 Mod").last().scrollIntoViewIfNeeded();
    await selectSettingsMods(page, packs, selected);
    await home(page);
  }
  try {
    assert.deepEqual(Object.keys(index).sort(), [
      "categoryIds",
      "contentPacks",
      "rows",
    ]);
    assert.equal(modIds.length, 9);
    assert.deepEqual(index.contentPacks, fish.profiles.modded.contentPacks);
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
      assert.equal(actual.cooking, 110);
      assert.equal(actual.monsters, 49);
      assert.equal(actual.herbs, undefined);
      assert.equal(await card(page, "herbs").count(), 0);
      const lazy = requests
        .slice(before)
        .filter((request) => lazyPaths.has(request));
      assert.deepEqual(lazy, []);
      return {
        activeCategories: 17,
        pendingCategories: 0,
        lazyRequests: 0,
        counts: actual,
      };
    });
    await check(
      "all-and-each-independent-mod-update-cold-counts",
      async (page) => {
        const before = requests.length;
        await selectMods(page, modIds);
        const all = await counts(page, modIds);
        assert.equal(all.honey, 54);
        assert.equal(all.animals, 21);
        assert.equal(all["animal-products"], 27);
        assert.equal(all.crops, 153);
        assert.equal(all.monsters, 67);
        assert.equal(all.seeds, 202);
        const singles = {};
        for (const native of modIds) {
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
        const selected = focus ? modIds : [];
        if (selected.length) {
          await selectMods(page, selected);
        }
        const before = await counts(page, selected);
        await label(page, "打开花蜜图鉴").click();
        await rows(page, "honey").first().waitFor();
        assert.equal(await rows(page, "honey").count(), before.honey);
        await label(page, "返回上页").click();
        await counts(page, selected);
        await label(page, "打开种子图鉴").click();
        await label(page, "搜索种子").waitFor();
        await visible(
          page.getByText(`找到 ${before.seeds} 种`, { exact: true }),
        ).waitFor();
        assert.equal(
          await rows(page, "seed").count(),
          Math.min(36, before.seeds),
        );
        await loadCatalogueRows(page, rows(page, "seed"), before.seeds);
        assert.equal(await rows(page, "seed").count(), before.seeds);
        await label(page, "返回上页").click();
        await counts(page, selected);
        await label(page, "打开作物图鉴").click();
        await label(page, "搜索作物").waitFor();
        await visible(
          page.getByText(`找到 ${before.crops} 种`, { exact: true }),
        ).waitFor();
        assert.equal(
          await rows(page, "crop").count(),
          Math.min(36, before.crops),
        );
        await loadCatalogueRows(page, rows(page, "crop"), before.crops);
        assert.equal(await rows(page, "crop").count(), before.crops);
        await label(page, "返回上页").click();
        await counts(page, selected);
        failForage = true;
        await label(page, "打开采集品图鉴").click();
        await visible(
          page.getByText("采集品资料加载失败", { exact: true }),
        ).waitFor();
        await label(page, "返回上页").click();
        failForage = false;
        assert.deepEqual(await counts(page, selected), before);
        return {
          honeyList: before.honey,
          seedList: before.seeds,
          cropList: before.crops,
          selectedMods: selected,
          isolated503Return: true,
        };
      },
    );
    await check(
      "cold-fish-load-failure-isolated-and-shared-retry",
      async (page) => {
        const start = requests.length;
        const fishRequests = () =>
          requests.slice(start).filter((request) => request === fishCarrier)
            .length;
        await home(page);
        const initial = await counts(page, []);
        assert.equal(fishRequests(), 0);

        failFish = true;
        await label(page, "打开鱼类图鉴").click();
        const failure = visible(
          page.getByText("资料加载失败", { exact: true }),
        );
        await failure.waitFor();
        assert.equal(fishRequests(), 1);
        await label(page, "返回上页").click();
        assert.deepEqual(await counts(page, []), initial);
        await label(page, "打开作物图鉴").click();
        await rows(page, "crop").first().waitFor();
        assert.equal(fishRequests(), 1);
        await label(page, "返回上页").click();
        await counts(page, []);

        failFish = false;
        await label(page, "打开鱼类图鉴").click();
        await failure.waitFor();
        await visible(page.getByText("重新加载", { exact: true })).click();
        await rows(page, "fish").first().waitFor();
        await visible(
          page.getByText(`找到 ${initial.fish} 种`, { exact: true }),
        ).waitFor();
        assert.equal(fishRequests(), 2);
        await label(page, "返回上页").click();
        await counts(page, []);
        await label(page, "打开钓点图鉴").click();
        await visible(page.getByRole("list", { name: "钓点查询结果" }))
          .getByRole("listitem")
          .first()
          .waitFor();
        assert.equal(fishRequests(), 2);
        return {
          failedRequests: 1,
          successfulRetry: 1,
          independentCrop: true,
          sitesReusedFishData: true,
        };
      },
    );
    await check(
      "fresh-query-pins-and-current-mod-cold-restore",
      async (page, context) => {
        await home(page);
        await label(page, "打开花蜜图鉴").click();
        await rows(page, "honey").first().waitFor();
        await label(page, "搜索花蜜").locator("input").fill("玫瑰");
        assert.equal(await rows(page, "honey").count(), 1);
        await label(page, "置顶玫瑰仙子蜂蜜").click();
        await label(page, "返回上页").click();
        assert.equal((await counts(page, [])).honey, 7);
        await selectMods(page, modIds);
        const all = await counts(page, modIds);
        await page.close();
        const restored = await context.newPage();
        restored.on("pageerror", (error) => report.errors.push(error.message));
        const before = requests.length;
        await home(restored);
        assert.deepEqual(await counts(restored, modIds), all);
        assert.deepEqual(
          requests.slice(before).filter((request) => lazyPaths.has(request)),
          [],
        );
        const saved = await restored.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
              .data,
        );
        assert.equal(saved.schemaVersion, 19);
        assert(!Object.keys(saved).some((key) => /query/i.test(key)));
        assert(
          saved.pinnedIds.includes(
            JSON.stringify(["honey", "(O)340", "(O)595"]),
          ),
        );
        assert.equal(saved.selectedMods.length, 9);
        return {
          queryNotPersisted: true,
          flavorPinPreserved: true,
          restoredModCount: 9,
          lazyRequests: 0,
        };
      },
    );
    assert.equal(report.checks.length, focus ? 1 : 5);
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
          focus
            ? ".build/mobile/h5/validation/mobile-catalogue-counts-continuation-browser.json"
            : ".build/mobile/h5/validation/mobile-catalogue-counts-browser.json",
        ),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
