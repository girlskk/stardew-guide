/* Read back the built seed catalogue and its single shared native detail route. */
"use strict";
const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const {
  loadCatalogueRows,
  revealNextListBatch,
  sortTo,
  sortControl,
} = require("../helpers/mobile-list-controls.cjs");
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");

const assert = require("node:assert/strict");
const {
  selectCatalogueChoice,
  selectCatalogueFilter,
} = require("../helpers/mobile-catalogue-controls.cjs");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index];
  assert(
    ["--chrome", "--playwright", "--output", "--run-id", "--focus"].includes(
      key,
    ),
  );
  assert(process.argv[index + 1], `Missing ${key}`);
  args[key] = process.argv[index + 1];
}
const focus = args["--focus"];
const focusedChecks = {
  "detail-layout": ["seed-crop-and-flower-growth-summary-layout"],
  acquisition: [
    "seed-shop-exchange-and-non-shop-channels",
    "sword-and-sorcery-seed-material-costs",
    "flower-visible-acquisition-filter",
  ],
  continuation: [
    "seed-directory-lazy-data-native-count-and-four-columns",
    "seed-search-harvest-season-sort-and-unknown-purchase",
    "seed-list-return-scroll-and-iphone16-layout",
  ],
};
assert(focus === undefined || Object.hasOwn(focusedChecks, focus));
const { chromium, devices } = require(args["--playwright"] || "playwright");
const iphone16 = {
  ...devices["iPhone 16"],
  viewport: { width: 393, height: 852 },
  locale: "zh-CN",
  timezoneId: "Asia/Shanghai",
};
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const output =
  args["--output"] ||
  path.join(
    root,
    focus === "continuation"
      ? ".build/mobile/h5/validation/mobile-seeds-continuation-browser.json"
      : ".build/mobile/h5/validation/mobile-seeds-browser.json",
  );
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/current/index.html",
  viewport: iphone16.viewport,
  scope:
    {
      "detail-layout": "iPhone 16 seed/crop/flower growth-summary layout",
      acquisition:
        "iPhone 16 seed channels, material costs and flower acquisition filter",
      continuation:
        "iPhone 16 seed-list membership, search, filters, sorting and full-Mod continuation with detail return",
    }[focus] ||
    "seed list, shared crop/seed detail route, native identity, global conditions and isolated loading",
  node: process.version,
  checks: [],
  errors: [],
  expectedFailures: [],
  status: "running",
};
fs.mkdirSync(path.dirname(output), { recursive: true });
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2));
const visible = (locator) => locator.filter({ visible: true });
function assertNoStoredQueries(value) {
  for (const key of [
    "query",
    "cropQuery",
    "seedQuery",
    "forageQuery",
    "equipmentQuery",
    "trinketQuery",
    "artisanQuery",
    "honeyQuery",
    "deviceQuery",
    "animalQuery",
    "animalProductQuery",
    "plantQueries",
  ]) {
    assert(
      !Object.hasOwn(value, key),
      `Transient query leaked into preferences: ${key}`,
    );
  }
}

const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const entries = (page) =>
  visible(page.locator('[role="listitem"][data-seed-id]'));
const inputFor = (page, label) =>
  visible(page.getByLabel(label, { exact: true })).locator("input");
const seedView = (page) =>
  visible(page.getByLabel("种子详情", { exact: true }));
const seedRow = (page, id) =>
  visible(page.locator(`[role="listitem"][data-seed-id="${id}"]`));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (pathname === "/favicon.ico") {
      return void response.writeHead(204).end();
    }
    const file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      return void response.writeHead(404).end("Not found");
    }
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400).end("Invalid path");
  }
});

async function check(id, action) {
  if (focus && !focusedChecks[focus].includes(id)) {
    return;
  }
  try {
    report.checks.push({ id, status: "passed", evidence: await action() });
  } catch (error) {
    report.checks.push({ id, status: "failed", message: error.stack });
    throw error;
  } finally {
    save();
  }
}
async function waitIds(page, expected) {
  await visible(
    page.getByText(`共 ${expected.length} 条结果`, { exact: true }),
  ).waitFor();
  await loadCatalogueRows(page, entries(page), expected.length);
  await page.waitForFunction((values) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-seed-id]'),
    ]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.getAttribute("data-seed-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...values].sort());
  }, expected);
}
async function ids(page) {
  return entries(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-seed-id")),
  );
}
async function back(page) {
  const previous = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, previous);
  const ready = {
    "/pages/catalogue/index": page.getByLabel("搜索图鉴分类", { exact: true }),
    "/crop/pages/seeds/index": page.getByLabel("搜索种子", { exact: true }),
    "/crop/pages/crops/index": page.getByLabel("搜索作物", { exact: true }),
    "/crop/pages/seed/index": page.getByLabel("种子详情", { exact: true }),
    "/crop/pages/crop/index": page.getByRole("table", {
      name: "售价与食用",
      exact: true,
    }),
    "/pages/fish-list/index": page.getByLabel("搜索鱼类", { exact: true }),
  }[route(page)];
  assert(ready, `Unexpected back destination: ${route(page)}`);
  await visible(ready).last().waitFor();
}
async function home(page) {
  for (let depth = 0; depth < 7; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(page.getByLabel("打开种子图鉴", { exact: true })).waitFor();
      return;
    }
    if (
      ["/pages/settings/index", "/pages/planning/index"].includes(route(page))
    ) {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
    } else {
      await back(page);
    }
  }
  throw new Error("Visible navigation did not restore the catalogue");
}
async function openList(page) {
  if (route(page) !== "/crop/pages/seeds/index") {
    await home(page);
    await visible(page.getByLabel("打开种子图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索种子", { exact: true })).waitFor();
}
async function search(page, text) {
  await inputFor(page, "搜索种子").fill(text);
}
async function filters(page) {
  await sortControl(page, "种子结果排序").waitFor();
}
async function choose(page, label, index) {
  if (label.endsWith("内容来源")) {
    return selectCatalogueFilter(page, "来源", index);
  }
  if (label === "花获取方式") {
    return selectCatalogueFilter(page, "获取方式", index);
  }
  const control = visible(page.getByLabel(label, { exact: true }));
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  await control.click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  while (selected !== index) {
    const difference = Math.max(-2, Math.min(2, index - selected));
    selected += difference;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - difference * 34, {
      steps: Math.max(2, Math.abs(difference) * 3),
    });
    await page.mouse.up();
    await page.waitForFunction(
      (target) => {
        const active = [
          ...document.querySelectorAll(".weui-picker__content"),
        ].find((element) => element.getBoundingClientRect().width > 0);
        return (
          active &&
          Math.abs(
            new DOMMatrix(getComputedStyle(active).transform).m42 - target,
          ) < 1
        );
      },
      102 - selected * 34,
    );
  }
  await visible(page.getByText("确定", { exact: true })).click();
  await group.waitFor({ state: "hidden" });
  assert.equal(
    await picker.locator('input[type="hidden"]').first().inputValue(),
    String(index),
  );
}
async function reset(page) {
  await openList(page);
  await search(page, "");
  await selectCatalogueChoice(page, "季节筛选", 0);
  await filters(page);
  await choose(page, "种子内容来源", 0);
  await sortTo(page, "种子结果排序", "售价降序");
}
async function openSeed(page, seed) {
  await openList(page);
  await search(page, seed.id);
  await seedRow(page, seed.id).waitFor();
  await seedRow(page, seed.id)
    .getByLabel(`查看${seed.name}种子详情`, { exact: true })
    .click();
  await seedView(page).waitFor();
  assert.equal(route(page), "/crop/pages/seed/index");
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    seed.id,
  );
}
async function my(page) {
  await home(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await visible(page.getByLabel("耕种5级职业", { exact: true })).waitFor();
}
async function mods(page, packs, active) {
  await my(page);
  await selectSettingsMods(page, packs, active);
}
async function readonly(page) {
  for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"]) {
    for (const level of [5, 10]) {
      assert.equal(
        await visible(
          page.getByLabel(`${skill}${level}级职业`, { exact: true }),
        ).count(),
        0,
      );
    }
  }
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
  for (const label of ["熊的知识", "里维拉鱼价事件"]) {
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
  }
}
async function noOverflow(page) {
  const result = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
  }));
  assert(result.scrollWidth <= result.width + 1, JSON.stringify(result));
  return result;
}
function nativeSeeds(data, active = []) {
  const allowed = new Set(["V", ...active]);
  const result = new Map();
  const crops = active.length
    ? [
        ...data.profiles.modded.crops,
        ...data.cropAlternatives
          .filter(({ withoutPack }) => !allowed.has(withoutPack))
          .map(({ crop }) => crop),
      ]
    : data.profiles.vanilla.crops;
  for (const crop of crops) {
    if (allowed.has(crop.contentPack)) {
      for (const planting of crop.plantings) {
        if (allowed.has(planting.seed.contentPack)) {
          const item = result.get(planting.seed.id) || {
            seed: planting.seed,
            links: [],
          };
          item.links.push({ crop, planting });
          result.set(planting.seed.id, item);
        }
      }
    }
  }
  return [...result.values()];
}
function costExpectation(seed) {
  const { offers, methods } = seed.acquisition;
  const gold = offers.filter((offer) => offer.kind === "gold");
  const fixed = gold.flatMap((offer) =>
    !offer.limited && offer.price !== null ? [offer.price] : [],
  );
  if (fixed.length) {
    return { tier: 0, minimum: Math.min(...fixed) };
  }
  if (
    offers.some((offer) => offer.trade) ||
    methods.some((method) => method.materialCost)
  ) {
    return { tier: 1 };
  }
  const limited = gold.flatMap(
    (offer) => offer.priceRange ?? (offer.price === null ? [] : [offer.price]),
  );
  return limited.length
    ? { tier: 0, minimum: Math.min(...limited) }
    : { tier: 2 };
}
async function observe(page) {
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (response.status() >= 400) {
      report.errors.push({
        type: "http",
        status: response.status(),
        url: response.url(),
      });
    }
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") {
      report.errors.push({
        type: "requestfailed",
        message: request.failure()?.errorText,
        url: request.url(),
      });
    }
  });
}

async function main() {
  let browser;
  let context;
  let page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const dataPath = path.join(product, h5DataPath("crops.json"));
    const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
        "utf8",
      ),
    );
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const vanilla = nativeSeeds(data);
    const all = nativeSeeds(
      data,
      packs.map((pack) => pack.id),
    );
    const parsnip = vanilla.find(({ seed }) => seed.id === "472");
    const ancient = vanilla.find(({ seed }) => seed.id === "499");
    const flower = vanilla.find(({ seed }) => seed.id === "431");
    assert(parsnip && ancient && flower);
    report.inputs = [path.join(product, "index.html"), dataPath].map(
      (file) => ({
        path: path.relative(root, file).split(path.sep).join("/"),
        bytes: fs.statSync(file).size,
        modifiedAt: fs.statSync(file).mtime.toISOString(),
      }),
    );
    report.provenance = {
      vanilla: data.profiles.vanilla.provenance,
      modded: data.profiles.modded.provenance,
    };
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 24840 })}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    context = await browser.newContext(iphone16);
    page = await context.newPage();
    await observe(page);
    const requested = [];
    page.on("request", (request) =>
      requested.push(new URL(request.url()).pathname),
    );
    await page.goto(report.url, { waitUntil: "networkidle" });

    await check(
      "seed-directory-lazy-data-native-count-and-four-columns",
      async () => {
        assert(!requested.some((url) => url.endsWith("/crops.json")));
        const cards = visible(
          page.getByRole("list", { name: "生产分类", exact: true }),
        ).getByRole("listitem");
        await cards.nth(3).waitFor();
        const firstRow = await cards.evaluateAll((elements) =>
          elements.slice(0, 4).map((element) => {
            const { x, y, width } = element.getBoundingClientRect();
            return { x, y, width };
          }),
        );
        assert.equal(firstRow.length, 4);
        assert(firstRow.every((box) => Math.abs(box.y - firstRow[0].y) < 1));
        await noOverflow(page);
        await openList(page);
        await waitIds(
          page,
          vanilla.map(({ seed }) => seed.id),
        );
        assert.equal(new Set(await ids(page)).size, vanilla.length);
        assert.equal(
          await seedRow(page, flower.seed.id).count(),
          1,
          "Flower seeds are not removed by the crop-list flower exclusion",
        );
        assert.equal(
          requested.filter((url) => url.endsWith("/crops.json")).length,
          1,
        );
        await readonly(page);
        const parsnipFooter = seedRow(page, parsnip.seed.id)
          .getByLabel("生长加成状态", { exact: true })
          .locator("..");
        const footerText = await parsnipFooter.innerText();
        assert.match(footerText, /4 天成熟 · 单次收获/);
        assert(!footerText.includes(parsnip.links[0].crop.name));
        const ancientFooter = seedRow(page, ancient.seed.id)
          .getByLabel("生长加成状态", { exact: true })
          .locator("..");
        assert.match(
          await ancientFooter.innerText(),
          /28 天成熟 · 每 7 天复收/,
        );
        for (const obsolete of ["未选择耕种职业", "当前职业生长周期"]) {
          assert.equal(await visible(page.getByText(obsolete)).count(), 0);
        }
        return {
          nativeSeedCount: vanilla.length,
          flowerSeed: flower.seed.id,
          lazyRequests: 1,
          firstRow,
          seedGrowthFooter: footerText,
        };
      },
    );

    await check(
      "seed-search-harvest-season-sort-and-unknown-purchase",
      async () => {
        await search(page, parsnip.seed.en.toUpperCase());
        await waitIds(page, [parsnip.seed.id]);
        await search(page, `(O)${parsnip.seed.id}`);
        await waitIds(page, [parsnip.seed.id]);
        await search(page, ancient.links[0].crop.name);
        await waitIds(page, [ancient.seed.id]);
        await search(page, "不存在的种子00");
        await waitIds(page, []);
        await visible(
          page.getByText("没有符合条件的种子", { exact: true }),
        ).waitFor();
        await search(page, "");
        await selectCatalogueChoice(page, "季节筛选", 1);
        const spring = vanilla
          .filter(({ links }) =>
            links.some(({ planting }) => planting.seasons.includes("spring")),
          )
          .map(({ seed }) => seed.id);
        await waitIds(page, spring);
        await selectCatalogueFilter(page, "收获类型", 2);
        const springRepeat = vanilla
          .filter(({ links }) =>
            links.some(
              ({ planting }) =>
                planting.seasons.includes("spring") &&
                (planting.regrowDays ?? 0) > 0,
            ),
          )
          .map(({ seed }) => seed.id);
        await waitIds(page, springRepeat);
        await selectCatalogueFilter(page, "收获类型", 1);
        const springSingle = vanilla
          .filter(({ links }) =>
            links.some(
              ({ planting }) =>
                planting.seasons.includes("spring") &&
                (planting.regrowDays ?? 0) <= 0,
            ),
          )
          .map(({ seed }) => seed.id);
        await waitIds(page, springSingle);
        await selectCatalogueFilter(page, "收获类型", 0);
        await selectCatalogueChoice(page, "季节筛选", 0);
        await filters(page);
        await sortTo(page, "种子结果排序", "售价降序");
        await loadCatalogueRows(page, entries(page), vanilla.length);
        const sortedIds = await ids(page);
        const byId = new Map(vanilla.map(({ seed }) => [seed.id, seed]));
        const salePrices = sortedIds.map((id) => byId.get(id).salePrice ?? -1);
        assert.deepEqual(
          salePrices,
          [...salePrices].sort((a, b) => b - a),
        );
        const seedSale = seedRow(page, parsnip.seed.id).getByLabel(
          "种子列表直卖售价",
        );
        assert.match(
          await seedSale.innerText(),
          new RegExp(`\\b${parsnip.seed.salePrice}\\s*g\\b`),
        );
        await search(page, ancient.seed.id);
        await waitIds(page, [ancient.seed.id]);
        assert.equal(costExpectation(ancient.seed).tier, 2);
        assert(
          !/\b0\s*g\b/.test(
            await seedRow(page, ancient.seed.id)
              .getByLabel("种子列表购买参考")
              .innerText(),
          ),
          "Unknown acquisition is not a zero gold purchase",
        );
        await reset(page);
        await sortTo(page, "种子结果排序", "生长天数升序");
        await loadCatalogueRows(page, entries(page), vanilla.length);
        const current = await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
              .data,
        );
        const fertilizer = data.profiles.vanilla.fertilizers.find(
          (row) => row.id === current.plantingSettings.fertilizerId,
        );
        const agriculturist = current.professions.farming.level10 === "5";
        const growthById = new Map(
          vanilla.map(({ seed, links }) => [
            seed.id,
            Math.min(
              ...links.map(
                ({ planting }) =>
                  planting.growth.cells[
                    planting.growth.axes.fertilizer.indexOf(
                      fertilizer.speedScenarioId,
                    ) *
                      4 +
                      Number(agriculturist) * 2 +
                      Number(current.plantingSettings.paddyWatered)
                  ][0],
              ),
            ),
          ]),
        );
        const growth = (await ids(page)).map((id) => growthById.get(id));
        for (let at = 1; at < growth.length; at++) {
          assert(growth[at] >= growth[at - 1]);
        }
        await reset(page);
        return {
          searchByNativeIdAndHarvest: true,
          springCount: spring.length,
          harvestCounts: {
            single: springSingle.length,
            repeat: springRepeat.length,
          },
          sortEvidence: { salePrices, growth },
          unknownSeed: ancient.seed.id,
        };
      },
    );

    await check(
      "seed-list-and-crop-reference-share-one-native-detail-and-pin",
      async () => {
        await openSeed(page, parsnip.seed);
        const fromList = new URL(page.url()).hash;
        const detailText = await seedView(page).innerText();
        assert(detailText.includes("20–25 g"));
        for (const obsolete of [
          "种子价格参考已收录",
          "生长周期按当前职业",
          "未选择耕种职业",
          "单次收获，成熟后不再复收",
        ]) {
          assert(!detailText.includes(obsolete));
        }
        assert.equal(
          await seedView(page)
            .getByLabel("种子生长概览", { exact: true })
            .getByLabel("生长季节", { exact: true })
            .count(),
          1,
        );
        await seedView(page)
          .getByLabel(`置顶${parsnip.seed.name}`, { exact: true })
          .click();
        await seedView(page)
          .getByLabel(`取消置顶${parsnip.seed.name}`, { exact: true })
          .waitFor();
        const crop = parsnip.links[0].crop;
        await seedView(page)
          .getByLabel(`查看${crop.name}作物详情`, { exact: true })
          .click();
        await visible(
          page.getByRole("table", { name: "售价与食用", exact: true }),
        ).waitFor();
        const cropSummary = visible(
          page.getByLabel("作物生长概览", { exact: true }),
        );
        assert.equal(
          await cropSummary.getByLabel("生长季节", { exact: true }).count(),
          1,
        );
        assert(
          !(
            await visible(
              page.locator(".taro_page").filter({ has: cropSummary }),
            ).innerText()
          ).includes("收获经验为手动收获"),
        );
        await visible(
          page.getByLabel(`查看${parsnip.seed.name}种子详情`, { exact: true }),
        ).click();
        await seedView(page).waitFor();
        const fromCrop = new URL(page.url()).hash;
        assert.equal(fromCrop, fromList);
        await seedView(page)
          .getByLabel(`取消置顶${parsnip.seed.name}`, { exact: true })
          .waitFor();
        await readonly(page);
        await back(page);
        await back(page);
        await back(page);
        await seedRow(page, parsnip.seed.id).waitFor();
        assert.equal(await seedRow(page, parsnip.seed.id).count(), 1);
        const pinned = visible(
          page.getByRole("list", { name: "置顶种子", exact: true }),
        );
        assert.equal(
          await pinned.locator(`[data-seed-id="${parsnip.seed.id}"]`).count(),
          1,
        );
        await seedRow(page, parsnip.seed.id)
          .getByLabel(`取消置顶${parsnip.seed.name}`, { exact: true })
          .click();
        await seedRow(page, parsnip.seed.id)
          .getByLabel(`置顶${parsnip.seed.name}`, { exact: true })
          .waitFor();
        return {
          nativeSeedId: parsnip.seed.id,
          cropId: crop.id,
          fromList,
          fromCrop,
          sameDetailAndSharedPin: true,
        };
      },
    );

    await check(
      "seed-mod-projection-sve-prices-and-multiple-native-harvests",
      async () => {
        await mods(page, packs, ["SVE"]);
        await reset(page);
        const sve = nativeSeeds(data, ["SVE"]);
        await waitIds(
          page,
          sve.map(({ seed }) => seed.id),
        );
        const special = sve.find(({ seed }) => seed.contentPack === "SVE");
        assert(special);
        await filters(page);
        await choose(page, "种子内容来源", 2);
        await waitIds(
          page,
          sve
            .filter(({ seed }) => seed.contentPack === "SVE")
            .map(({ seed }) => seed.id),
        );
        await choose(page, "种子内容来源", 0);
        await openSeed(page, parsnip.seed);
        const current = sve
          .find(({ seed }) => seed.id === "472")
          .seed.acquisition.offers.filter((offer) => offer.shopId === "Joja");
        assert.deepEqual(
          current.map((offer) => offer.price).sort((a, b) => a - b),
          [14, 18, 18],
        );
        const jojaGroup = seedView(page).locator('[data-shop-id="Joja"]');
        assert.equal(await jojaGroup.count(), 1);
        assert.equal(await jojaGroup.locator("[data-offer-id]").count(), 3);
        assert.equal(
          await jojaGroup.getByText(current[0].shop, { exact: true }).count(),
          1,
        );
        for (const offer of current) {
          const text = await seedView(page)
            .locator("[data-offer-id]")
            .evaluateAll(
              (elements, id) =>
                elements.find(
                  (element) => element.getAttribute("data-offer-id") === id,
                )?.textContent,
              offer.id,
            );
          assert(text && text.includes(`${offer.price} g`));
        }
        assert.equal(
          await seedView(page)
            .getByText("原生 ID · (O)472", { exact: true })
            .count(),
          0,
        );
        await seedView(page)
          .getByText("资料信息", { exact: true })
          .locator("xpath=ancestor::taro-button-core[1]")
          .click();
        await seedView(page)
          .getByText("原生 ID · (O)472", { exact: true })
          .waitFor();
        await seedView(page)
          .getByText("资料信息", { exact: true })
          .locator("xpath=ancestor::taro-button-core[1]")
          .click();
        assert.equal(
          await seedView(page)
            .getByText("原生 ID · (O)472", { exact: true })
            .count(),
          0,
        );
        await mods(
          page,
          packs,
          packs.map((pack) => pack.id),
        );
        await reset(page);
        await waitIds(
          page,
          all.map(({ seed }) => seed.id),
        );
        const violet = all.find(
          ({ seed }) => seed.id === "Cornucopia_VioletSeeds",
        );
        assert(violet);
        await openSeed(page, violet.seed);
        const pierre = seedView(page).locator('[data-shop-id="SeedShop"]');
        assert.equal(await pierre.locator("[data-offer-id]").count(), 1);
        assert((await pierre.innerText()).includes("20 g"));
        assert(!(await pierre.innerText()).includes("第1"));
        const violetJoja = seedView(page).locator('[data-shop-id="Joja"]');
        assert.equal(await violetJoja.locator("[data-offer-id]").count(), 2);
        assert((await violetJoja.innerText()).includes("18 g"));
        assert((await violetJoja.innerText()).includes("14 g"));
        assert(!(await violetJoja.innerText()).includes("报价未明确"));
        const cabbage = all.find(({ seed }) => seed.id === "485");
        await openSeed(page, cabbage.seed);
        assert.match(
          await seedView(page).locator('[data-shop-id="Traveler"]').innerText(),
          /150–1,000 g/,
        );
        const rare = all.find(({ seed }) => seed.id === "347");
        await openSeed(page, rare.seed);
        await seedView(page)
          .getByText("佐伊的种子商店", { exact: true })
          .waitFor();
        for (const obsolete of [
          "具体店名待补充",
          "另有解锁或购买条件",
          "该渠道价格尚未核实",
        ]) {
          assert(!(await seedView(page).innerText()).includes(obsolete));
        }
        const multi = all.find(
          ({ seed }) => seed.id === "Cornucopia_MungBeans",
        );
        assert(multi && multi.links.length >= 2);
        await openSeed(page, multi.seed);
        assert((await seedView(page).innerText()).includes("提前收获"));
        assert((await seedView(page).innerText()).includes("成熟收获"));
        await mods(page, packs, []);
        await reset(page);
        await waitIds(
          page,
          vanilla.map(({ seed }) => seed.id),
        );
        return {
          sveCount: sve.length,
          fullModCount: all.length,
          nativeJojaPrices: [14, 18, 18],
          multiRuleSeed: multi.seed.id,
        };
      },
    );

    await check(
      "seed-agriculturist-my-only-and-transient-queries",
      async () => {
        await mods(page, packs, ["SVE"]);
        const savedModSeed = nativeSeeds(data, ["SVE"]).find(
          ({ seed }) => seed.contentPack === "SVE",
        );
        assert(savedModSeed);
        await reset(page);
        await openSeed(page, savedModSeed.seed);
        await seedView(page)
          .getByLabel(`置顶${savedModSeed.seed.name}`, { exact: true })
          .click();
        await seedView(page)
          .getByLabel(`取消置顶${savedModSeed.seed.name}`, { exact: true })
          .waitFor();
        // Complete all currently loaded identity domains before checking pins.
        await home(page);
        await visible(
          page.getByLabel("打开采集品图鉴", { exact: true }),
        ).click();
        await visible(page.locator("[data-forage-id]")).first().waitFor();
        await my(page);
        await choose(page, "耕种5级职业", 2);
        await choose(page, "耕种10级职业", 2);
        await openSeed(page, parsnip.seed);
        assert.equal(
          (
            await seedView(page)
              .getByLabel("种子生长周期", { exact: true })
              .innerText()
          ).trim(),
          "3 天",
        );
        await readonly(page);
        await back(page);
        const currentCard = seedRow(page, parsnip.seed.id);
        assert.match(await currentCard.innerText(), /3 天成熟 · 单次收获/);
        await currentCard
          .getByLabel("农业学家：已生效", { exact: true })
          .waitFor();
        assert.equal(await visible(page.getByText(/→ 农业学家/)).count(), 0);
        await search(page, "防风草");
        await selectCatalogueChoice(page, "季节筛选", 1);
        await filters(page);
        await sortTo(page, "种子结果排序", "生长天数升序");
        const savedBefore = await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
              .data,
        );
        assert.equal(
          savedBefore.schemaVersion,
          19,
          "Read the actual writer, not manually initialized preferences",
        );
        assertNoStoredQueries(savedBefore);
        assert.equal(await inputFor(page, "搜索种子").inputValue(), "防风草");
        assert.deepEqual(savedBefore.selectedMods, ["SVE"]);
        assert.equal(savedBefore.professions.farming.level10, "5");
        assert(savedBefore.pinnedIds.includes(`(O)${savedModSeed.seed.id}`));
        await home(page);
        await visible(page.getByLabel("打开作物图鉴", { exact: true })).click();
        await inputFor(page, "搜索作物").fill("玉米");
        assert.equal(await inputFor(page, "搜索作物").inputValue(), "玉米");
        assertNoStoredQueries(
          await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
                .data,
          ),
        );
        await home(page);
        await openList(page);
        assert.equal(await inputFor(page, "搜索种子").inputValue(), "");
        await page.waitForFunction(
          () => localStorage.getItem("stardew-mobile-preferences-v19") !== null,
        );
        await page.reload({ waitUntil: "networkidle" });
        await seedRow(page, parsnip.seed.id).waitFor();
        const restored = await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
              .data,
        );
        assert.equal(restored.schemaVersion, 19);
        assert.deepEqual(restored.selectedMods, savedBefore.selectedMods);
        assert.deepEqual(restored.professions, savedBefore.professions);
        assert.deepEqual(restored.pinnedIds, savedBefore.pinnedIds);
        assertNoStoredQueries(restored);
        assert.equal(await inputFor(page, "搜索种子").inputValue(), "");
        await openSeed(page, parsnip.seed);
        assert.equal(
          (
            await seedView(page)
              .getByLabel("种子生长周期", { exact: true })
              .innerText()
          ).trim(),
          "3 天",
        );
        await home(page);
        await visible(page.getByLabel("打开作物图鉴", { exact: true })).click();
        await visible(page.getByLabel("搜索作物", { exact: true })).waitFor();
        assert.equal(await inputFor(page, "搜索作物").inputValue(), "");
        assert.equal(await visible(page.getByText(/→ 农业学家/)).count(), 0);
        await my(page);
        await choose(page, "耕种5级职业", 0);
        await mods(page, packs, []);
        await reset(page);
        return {
          ordinaryGrowthDays: 4,
          agriculturistScenarioDays: 3,
          transientSeedSearchVerified: "防风草",
          transientCropSearchVerified: "玉米",
          queriesClearedOnReentry: true,
          currentPreferenceSchema: savedBefore.schemaVersion,
          actualStoredMods: restored.selectedMods,
          actualStoredPins: restored.pinnedIds,
          writerAndReloadVerified: true,
        };
      },
    );

    await check("seed-list-return-scroll-and-iphone16-layout", async () => {
      await mods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await openList(page);
      await visible(
        page.getByText(`共 ${all.length} 条结果`, { exact: true }),
      ).waitFor();
      const rows = entries(page);
      await rows.nth(35).waitFor();
      assert.equal(await rows.count(), 36);
      const scrolling = visible(
        page
          .locator(".taro_page")
          .filter({ has: page.getByLabel("搜索种子", { exact: true }) }),
      );
      assert.equal(await scrolling.count(), 1);
      await page.mouse.move(200, 500);
      await page.mouse.wheel(0, 1100);
      await scrolling.evaluate(
        (element) =>
          new Promise((resolve, reject) => {
            if (element.scrollTop > 900) {
              return resolve();
            }
            const timer = setTimeout(() => {
              element.removeEventListener("scroll", check);
              reject(
                new Error("Actual Taro seed page did not scroll past 900px"),
              );
            }, 15000);
            const check = () => {
              if (element.scrollTop > 900) {
                clearTimeout(timer);
                element.removeEventListener("scroll", check);
                resolve();
              }
            };
            element.addEventListener("scroll", check);
          }),
      );
      await revealNextListBatch(page, rows);
      const targetRow = rows.nth(36);
      const target = await targetRow.getAttribute("data-seed-id");
      assert(target);
      const item = all.find(({ seed }) => seed.id === target);
      assert(item);
      const opener = targetRow.getByLabel(`查看${item.seed.name}种子详情`, {
        exact: true,
      });
      await opener.scrollIntoViewIfNeeded();
      const before = await scrolling.evaluate((element) => element.scrollTop);
      const mountedBefore = await ids(page);
      assert.equal(mountedBefore.length, 72);
      await opener.click();
      await seedView(page).waitFor();
      await back(page);
      await page.waitForFunction((value) => {
        const element = [...document.querySelectorAll(".taro_page")].find(
          (page) =>
            page.getBoundingClientRect().width > 0 &&
            page.querySelector('[aria-label="搜索种子"]'),
        );
        return element && Math.abs(element.scrollTop - value) < 5;
      }, before);
      const after = await scrolling.evaluate((element) => element.scrollTop);
      assert.deepEqual(await ids(page), mountedBefore);
      await scrolling.evaluate((element) => element.scrollTo(0, 0));
      const listLayout = await noOverflow(page);
      await home(page);
      await openList(page);
      await rows.nth(35).waitFor();
      assert.equal(await rows.count(), 36);
      await waitIds(
        page,
        all.map(({ seed }) => seed.id),
      );
      await mods(page, packs, []);
      await reset(page);
      await openSeed(page, ancient.seed);
      const detailLayout = await noOverflow(page);
      return {
        before,
        after,
        initialMounted: 36,
        mountedAfterReturn: mountedBefore.length,
        fullModCount: all.length,
        nativeSeedId: target,
        listLayout,
        detailLayout,
      };
    });

    await check(
      "seed-cold-native-detail-and-crop-payload-failure-isolation",
      async () => {
        const cold = await browser.newContext(iphone16);
        try {
          const coldPage = await cold.newPage();
          coldPage.setDefaultTimeout(15000);
          await coldPage.goto(report.url + "#/crop/pages/seed/index?id=472", {
            waitUntil: "networkidle",
          });
          await seedView(coldPage).waitFor();
          assert.equal(
            (
              await seedView(coldPage)
                .getByLabel("种子生长周期", { exact: true })
                .innerText()
            ).trim(),
            "4 天",
          );
          await readonly(coldPage);
        } finally {
          await cold.close();
        }
        const failed = await browser.newContext(iphone16);
        let attempts = 0;
        try {
          const failurePage = await failed.newPage();
          failurePage.setDefaultTimeout(15000);
          await failurePage.route(
            `**${h5DataRequest("crops.json")}`,
            async (request) => {
              attempts++;
              if (attempts === 1) {
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned crop payload failure",
                });
              } else {
                await request.continue();
              }
            },
          );
          await failurePage.goto(report.url, { waitUntil: "networkidle" });
          await openList(failurePage);
          await visible(
            failurePage.getByText("种子资料加载失败", { exact: true }),
          ).waitFor();
          await home(failurePage);
          await visible(
            failurePage.getByLabel("打开鱼类图鉴", { exact: true }),
          ).click();
          await visible(
            failurePage.getByLabel("搜索鱼类", { exact: true }),
          ).waitFor();
          await openList(failurePage);
          await visible(
            failurePage.getByText("重新加载", { exact: true }),
          ).click();
          await waitIds(
            failurePage,
            vanilla.map(({ seed }) => seed.id),
          );
          assert.equal(attempts, 2);
        } finally {
          await failed.close();
        }
        report.expectedFailures.push({
          path: h5DataRequest("crops.json"),
          status: 503,
          recovered: true,
        });
        return {
          coldNativeId: "472",
          sameDetailRoute: "/crop/pages/seed/index",
          attempts,
          fishAvailable: true,
        };
      },
    );
    await check("seed-crop-and-flower-growth-summary-layout", async () => {
      const evidence = [];
      for (const record of [parsnip, ancient, flower]) {
        await openSeed(page, record.seed);
        const seedSummary = seedView(page).getByLabel("种子生长概览", {
          exact: true,
        });
        assert.equal(
          await seedSummary.getByLabel("生长季节", { exact: true }).count(),
          1,
        );
        assert(
          !(await seedView(page).innerText()).includes(
            "单次收获，成熟后不再复收",
          ),
        );
        await noOverflow(page);
        const crop = record.links[0].crop;
        await seedView(page)
          .getByLabel(`查看${crop.name}作物详情`, { exact: true })
          .click();
        const summary = visible(
          page.getByLabel("作物生长概览", { exact: true }),
        );
        await summary.waitFor();
        assert.equal(
          await summary.getByLabel("生长季节", { exact: true }).count(),
          1,
        );
        assert.equal(
          await visible(page.getByText("作物类型", { exact: true })).count(),
          1,
        );
        const body = await visible(
          page.locator(".taro_page").filter({ has: summary }),
        ).innerText();
        assert(body.includes(crop.categoryLabel));
        assert(!body.includes("收获经验为手动收获"));
        assert(!body.includes("农耕人 → 工匠"));
        await noOverflow(page);
        evidence.push({
          seedId: record.seed.id,
          cropId: crop.id,
          category: crop.categoryLabel,
          seasonsInGrowthSummary: true,
        });
      }
      return evidence;
    });
    await check("seed-shop-exchange-and-non-shop-channels", async () => {
      await mods(page, packs, ["SVE", "RSV", "MC", "MF"]);
      const reviewed = [
        ["433", "Traveler", /2,500\s*g/, /灰尘精灵.*1%/],
        ["472", "Traveler", /100–1,000\s*g/, /偶尔增至5份/],
        ["472", "RSVJericShop", /12\s*g/, /友好度达到8心/],
        [
          "499",
          "FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor",
          /8,000\s*g/,
          /博物馆捐赠/,
        ],
        [
          "Cornucopia_GinsengSeeds",
          "Traveler",
          /1,200–3,500\s*g/,
          /每位玩家限购1份/,
        ],
        [
          "Cornucopia_MungBeans",
          "Traveler",
          /300–1,000\s*g/,
          /更多作物的稀有种子货位/,
        ],
        ["SummerSquashSeeds", "Raccoon", /树液 × 15/, /挖掘地面的种子点/],
        [
          "FlashShifter.StardewValleyExpandedCP_Gold_Carrot_Seed",
          "DesertTrade",
          /金锭 × 3/,
          /限购2份/,
        ],
        [
          "FlashShifter.StardewValleyExpandedCP_Stalk_Seed",
          null,
          null,
          /高地探索.*荒野石魔/,
        ],
      ];
      const evidence = [];
      for (const [id, shop, cost, text] of reviewed) {
        const record = all.find(({ seed }) => seed.id === id);
        assert(record);
        await openList(page);
        await search(page, id);
        await seedRow(page, id).waitFor();
        assert.equal(
          await seedRow(page, id)
            .getByText("购买参考", { exact: true })
            .count(),
          0,
        );
        await openSeed(page, record.seed);
        const acquisition = seedView(page).getByRole("list", {
          name: "种子获取方式",
        });
        assert.match(await acquisition.innerText(), text);
        if (shop) {
          const channel = acquisition.locator(`[data-shop-id="${shop}"]`);
          assert.equal(await channel.count(), 1);
          assert.match(await channel.innerText(), cost);
          if (id === "472" && shop === "Traveler") {
            assert.match(await channel.innerText(), /货品按日随机。/);
          }
          if (id === "433") {
            assert.equal(await channel.locator("[data-offer-id]").count(), 2);
            assert.equal(
              await channel
                .getByText("咖啡豆可播种，收获后可留豆扩种。")
                .count(),
              1,
            );
            assert.equal(
              await acquisition.locator("[data-method-id]").count(),
              1,
            );
          }
        }
        assert.equal(
          await acquisition.getByText("购买", { exact: true }).count(),
          0,
        );
        await noOverflow(page);
        evidence.push({
          id,
          shop,
          offers: await acquisition.locator("[data-offer-id]").count(),
          methods: await acquisition.locator("[data-method-id]").count(),
        });
      }
      return evidence;
    });

    await check("sword-and-sorcery-seed-material-costs", async () => {
      await mods(page, packs, ["SNS"]);
      const expected = new Map([
        ["DN.SnS_ancientamaranth.seed", 4],
        ["DN.SnS_ancientazuredetura.seed", 4],
        ["DN.SnS_ancientbottlegourd.seed", 4],
        ["DN.SnS_ancientelderberry.seed", 6],
        ["DN.SnS_ancientepiphyticfern.seed", 6],
        ["DN.SnS_ancientgiantappleberry.seed", 6],
        ["DN.SnS_ancientwildfairyrose.seed", 6],
        ["DN.SnS_glowingpolyporemushrooms.seed", 6],
        ["DN.SnS_ancientsweettealeaves.seed", 10],
      ]);
      const evidence = [];
      for (const [id, amount] of expected) {
        const record = all.find(({ seed }) => seed.id === id);
        assert(record);
        await openList(page);
        await search(page, id);
        await seedRow(page, id).waitFor();
        const costText = `德鲁伊精华 × ${amount}`;
        assert.equal(
          (
            await seedRow(page, id).getByLabel("种子列表购买参考").innerText()
          ).trim(),
          costText,
        );
        await openSeed(page, record.seed);
        const panel = seedView(page);
        assert.equal(
          (await panel.getByLabel("种子购买参考").innerText()).trim(),
          costText,
        );
        assert.equal(
          await panel.getByText("制作成本", { exact: true }).count(),
          1,
        );
        const method = panel
          .getByRole("list", { name: "种子获取方式" })
          .locator("[data-method-id]");
        const notes = method.locator('[data-acquisition-column="notes"]');
        const cost = method.locator('[data-acquisition-column="cost"]');
        assert.equal((await cost.innerText()).trim(), costText);
        assert(
          (await notes.innerText()).includes(
            `选择“上古农业学家”后，每粒需 ${amount - 1} 份。`,
          ),
        );
        const entryBox = await method.boundingBox();
        const noteBox = await notes.boundingBox();
        const costBox = await cost.boundingBox();
        assert(entryBox && noteBox && costBox);
        assert(
          noteBox.x + noteBox.width <= costBox.x + 1,
          "Cost and notes are not adjacent",
        );
        assert(
          Math.abs(noteBox.y - costBox.y) <= 2,
          "Cost and notes do not begin on the same row",
        );
        assert(
          costBox.width <= entryBox.width * 0.35 + 1,
          "Cost column exceeds a third of the card",
        );
        await noOverflow(page);
        evidence.push({
          id,
          material: "DN.SnS_druidicessence",
          amount,
          discounted: amount - 1,
        });
      }
      return evidence;
    });
    await check("flower-visible-acquisition-filter", async () => {
      await mods(page, packs, []);
      await home(page);
      await visible(page.getByLabel("打开花图鉴", { exact: true })).click();
      const flowers = visible(page.locator("[data-plant-id]"));
      const tulip = flowers.filter({
        has: page.getByText("郁金香", { exact: true }),
      });
      const crocus = flowers.filter({
        has: page.getByText("番红花", { exact: true }),
      });
      await tulip.waitFor();
      await crocus.waitFor();
      await choose(page, "花获取方式", 1);
      await crocus.waitFor({ state: "hidden" });
      assert.equal(await tulip.count(), 1);
      await choose(page, "花获取方式", 2);
      await tulip.waitFor({ state: "hidden" });
      await crocus.getByLabel("查看番红花花详情", { exact: true }).click();
      await visible(
        page.getByLabel("采集品核心信息", { exact: true }),
      ).waitFor();
      assert.equal(route(page), "/forage/pages/item/index");
      await noOverflow(page);
      return { planted: "591", foraged: "418", details: route(page) };
    });
    if (focus) {
      assert.equal(report.checks.length, focusedChecks[focus].length);
    }
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    process.exitCode = 1;
    console.error(error);
    if (page && !page.isClosed()) {
      report.failureUrl = page.url();
      report.visibleText = (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 5000);
    }
  } finally {
    await context?.close();
    await browser?.close();
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    report.completedAt = new Date().toISOString();
    save();
  }
  console.log(
    JSON.stringify(
      {
        runId: report.runId,
        status: report.status,
        checks: report.checks.map(({ id, status }) => ({ id, status })),
        output,
      },
      null,
      2,
    ),
  );
}
void main();
