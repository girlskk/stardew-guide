/* Read back the built seed catalogue and its single shared native detail route. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index];
  assert(["--chrome", "--playwright", "--output", "--run-id"].includes(key));
  assert(process.argv[index + 1], `Missing ${key}`);
  args[key] = process.argv[index + 1];
}
const { chromium } = require(args["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const output =
  args["--output"] ||
  path.join(root, "outputs/checks/current/mobile-seeds-browser.json");
const visual = path.join(root, ".build/mobile/visual");
const chrome =
  args["--chrome"] ||
  process.env.CHROME_PATH ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/index.html",
  scope:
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
    if (pathname === "/favicon.ico") return void response.writeHead(204).end();
    const file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    )
      return void response.writeHead(404).end("Not found");
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400).end("Invalid path");
  }
});

async function check(id, action) {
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
    } else await back(page);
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
  const expand = visible(page.getByLabel("展开种子筛选", { exact: true }));
  if (await expand.count()) await expand.click();
  await visible(page.getByLabel("种子结果排序", { exact: true })).waitFor();
}
async function choose(page, label, index) {
  const picker = visible(
    page
      .locator("taro-picker-core")
      .filter({ has: page.getByLabel(label, { exact: true }) }),
  );
  await picker.getByLabel(label, { exact: true }).click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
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
  await visible(page.getByLabel("筛选全部种子", { exact: true })).click();
  await filters(page);
  await choose(page, "种子内容来源", 0);
  await choose(page, "种子结果排序", 0);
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
  for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"])
    for (const level of [5, 10])
      assert.equal(
        await visible(
          page.getByLabel(`${skill}${level}级职业`, { exact: true }),
        ).count(),
        0,
      );
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
  for (const label of ["熊的知识", "里维拉鱼价事件"])
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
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
function nativeSeeds(profile, active = []) {
  const allowed = new Set(["V", ...active]),
    result = new Map();
  for (const crop of profile.crops)
    if (allowed.has(crop.contentPack))
      for (const planting of crop.plantings)
        if (allowed.has(planting.seed.contentPack)) {
          const item = result.get(planting.seed.id) || {
            seed: planting.seed,
            links: [],
          };
          item.links.push({ crop, planting });
          result.set(planting.seed.id, item);
        }
  return [...result.values()];
}
function quote(seed) {
  const prices = seed.acquisition.offers
    .filter(
      (offer) =>
        offer.kind === "gold" && !offer.limited && offer.price !== null,
    )
    .map((offer) => offer.price);
  return prices.length ? Math.min(...prices) : null;
}
async function observe(page) {
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (response.status() >= 400)
      report.errors.push({
        type: "http",
        status: response.status(),
        url: response.url(),
      });
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED")
      report.errors.push({
        type: "requestfailed",
        message: request.failure()?.errorText,
        url: request.url(),
      });
  });
}

async function main() {
  let browser, context, page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const dataPath = path.join(product, "static/data/crops.json");
    const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/data/catalogue.json"),
        "utf8",
      ),
    );
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const vanilla = nativeSeeds(data.profiles.vanilla),
      all = nativeSeeds(
        data.profiles.modded,
        packs.map((pack) => pack.id),
      );
    const parsnip = vanilla.find(({ seed }) => seed.id === "472"),
      ancient = vanilla.find(({ seed }) => seed.id === "499"),
      flower = vanilla.find(({ seed }) => seed.id === "431");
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
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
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
        const layouts = [];
        for (const viewport of [
          { width: 320, height: 740 },
          { width: 390, height: 844 },
        ]) {
          await page.setViewportSize(viewport);
          const cards = visible(
            page.getByRole("list", { name: "生产分类", exact: true }),
          ).getByRole("listitem");
          await page.waitForFunction(() => {
            const group = [
              ...document.querySelectorAll(
                '[role="list"][aria-label="生产分类"]',
              ),
            ].find((element) => element.getBoundingClientRect().width > 0);
            if (!group) return false;
            const boxes = [...group.querySelectorAll('[role="listitem"]')]
              .slice(0, 4)
              .map((element) => element.getBoundingClientRect());
            return (
              boxes.length === 4 &&
              boxes.every((box) => Math.abs(box.y - boxes[0].y) < 1)
            );
          });
          layouts.push(
            await cards.evaluateAll((elements) =>
              elements.slice(0, 5).map((element) => {
                const r = element.getBoundingClientRect();
                return { x: r.x, y: r.y, width: r.width };
              }),
            ),
          );
          await noOverflow(page);
        }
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
        fs.mkdirSync(visual, { recursive: true });
        await page.screenshot({ path: path.join(visual, "seed-list-390.png") });
        return {
          nativeSeedCount: vanilla.length,
          flowerSeed: flower.seed.id,
          lazyRequests: 1,
          layouts,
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
        await visible(page.getByLabel("筛选春季种子", { exact: true })).click();
        const spring = vanilla
          .filter(({ links }) =>
            links.some(({ planting }) => planting.seasons.includes("spring")),
          )
          .map(({ seed }) => seed.id);
        await waitIds(page, spring);
        await visible(page.getByLabel("筛选全部种子", { exact: true })).click();
        await filters(page);
        const sortEvidence = [];
        for (const [index, direction] of [
          [1, 1],
          [2, -1],
        ]) {
          await choose(page, "种子结果排序", index);
          const values = await ids(page);
          const byId = new Map(vanilla.map(({ seed }) => [seed.id, seed]));
          const prices = values.map((id) => quote(byId.get(id)));
          const firstUnknown = prices.indexOf(null);
          if (firstUnknown !== -1)
            assert(prices.slice(firstUnknown).every((price) => price === null));
          const known = prices.filter((price) => price !== null);
          for (let at = 1; at < known.length; at++)
            assert((known[at] - known[at - 1]) * direction >= 0);
          sortEvidence.push({
            direction,
            knownPrices: known,
            unknownLast: firstUnknown,
          });
        }
        await search(page, ancient.seed.id);
        await waitIds(page, [ancient.seed.id]);
        assert.equal(quote(ancient.seed), null);
        assert(
          !/\b0\s*g\b/.test(await seedRow(page, ancient.seed.id).innerText()),
          "Unknown acquisition is not a zero gold purchase",
        );
        await reset(page);
        await choose(page, "种子结果排序", 3);
        const growthById = new Map(
          vanilla.map(({ seed, links }) => [
            seed.id,
            Math.min(...links.map(({ planting }) => planting.growthDays)),
          ]),
        );
        const growth = (await ids(page)).map((id) => growthById.get(id));
        for (let at = 1; at < growth.length; at++)
          assert(growth[at] >= growth[at - 1]);
        await reset(page);
        return {
          searchByNativeIdAndHarvest: true,
          springCount: spring.length,
          sortEvidence,
          unknownSeed: ancient.seed.id,
        };
      },
    );

    await check(
      "seed-list-and-crop-reference-share-one-native-detail-and-pin",
      async () => {
        await openSeed(page, parsnip.seed);
        const fromList = new URL(page.url()).hash;
        assert((await seedView(page).innerText()).includes("20–25 g"));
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
        const sve = nativeSeeds(data.profiles.modded, ["SVE"]);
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
      "seed-agriculturist-my-only-and-independent-query-persistence",
      async () => {
        await mods(page, packs, ["SVE"]);
        const savedModSeed = nativeSeeds(data.profiles.modded, ["SVE"]).find(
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
        await search(page, "防风草");
        await visible(page.getByLabel("筛选春季种子", { exact: true })).click();
        await filters(page);
        await choose(page, "种子结果排序", 3);
        const savedBefore = await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
              .data,
        );
        assert.equal(
          savedBefore.schemaVersion,
          10,
          "Read the actual writer, not manually initialized preferences",
        );
        assert.equal(savedBefore.seedQuery.search, "防风草");
        assert.deepEqual(savedBefore.selectedMods, ["SVE"]);
        assert.equal(savedBefore.professions.farming.level10, "5");
        assert(savedBefore.pinnedIds.includes(`(O)${savedModSeed.seed.id}`));
        await home(page);
        await visible(page.getByLabel("打开作物图鉴", { exact: true })).click();
        await inputFor(page, "搜索作物").fill("玉米");
        await page.waitForFunction(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
              .data.cropQuery.search === "玉米",
        );
        await home(page);
        await openList(page);
        assert.equal(await inputFor(page, "搜索种子").inputValue(), "防风草");
        await page.waitForFunction(
          () => localStorage.getItem("stardew-mobile-preferences-v14") !== null,
        );
        await page.reload({ waitUntil: "networkidle" });
        await seedRow(page, parsnip.seed.id).waitFor();
        const restored = await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
              .data,
        );
        assert.equal(restored.schemaVersion, 14);
        assert.deepEqual(restored.selectedMods, savedBefore.selectedMods);
        assert.deepEqual(restored.professions, savedBefore.professions);
        assert.deepEqual(restored.pinnedIds, savedBefore.pinnedIds);
        assert.deepEqual(restored.seedQuery, savedBefore.seedQuery);
        assert.equal(restored.cropQuery.search, "玉米");
        assert.equal(await inputFor(page, "搜索种子").inputValue(), "防风草");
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
        assert.equal(await inputFor(page, "搜索作物").inputValue(), "玉米");
        await my(page);
        await choose(page, "耕种5级职业", 0);
        await mods(page, packs, []);
        await reset(page);
        return {
          ordinaryGrowthDays: 4,
          agriculturistScenarioDays: 3,
          seedQuery: "防风草",
          cropQuery: "玉米",
          currentPreferenceSchema: 10,
          actualStoredMods: restored.selectedMods,
          actualStoredPins: restored.pinnedIds,
          writerAndReloadVerified: true,
        };
      },
    );

    await check("seed-list-return-scroll-and-320-390-layout", async () => {
      await reset(page);
      await waitIds(
        page,
        vanilla.map(({ seed }) => seed.id),
      );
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
            if (element.scrollTop > 900) return resolve();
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
      const before = await scrolling.evaluate((element) => element.scrollTop);
      const target = await entries(page).evaluateAll((elements) =>
        elements
          .find((element) => {
            const r = element.getBoundingClientRect();
            return r.top >= 0 && r.top < innerHeight / 2;
          })
          ?.getAttribute("data-seed-id"),
      );
      assert(target);
      const item = vanilla.find(({ seed }) => seed.id === target);
      assert(item);
      await seedRow(page, target)
        .getByLabel(`查看${item.seed.name}种子详情`, { exact: true })
        .click();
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
      const layouts = [];
      for (const viewport of [
        { width: 320, height: 740 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await scrolling.evaluate((element) => element.scrollTo(0, 0));
        layouts.push(await noOverflow(page));
        await page.screenshot({
          path: path.join(visual, `seed-list-${viewport.width}.png`),
        });
      }
      await openSeed(page, ancient.seed);
      for (const viewport of [
        { width: 320, height: 740 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await noOverflow(page);
        await page.screenshot({
          path: path.join(
            visual,
            `seed-list-shared-detail-${viewport.width}.png`,
          ),
        });
      }
      return { before, after, nativeSeedId: target, layouts };
    });

    await check(
      "seed-cold-native-detail-and-crop-payload-failure-isolation",
      async () => {
        const cold = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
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
        const failed = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        let attempts = 0;
        try {
          const failurePage = await failed.newPage();
          failurePage.setDefaultTimeout(15000);
          await failurePage.route(
            "**/static/data/crops.json",
            async (request) => {
              attempts++;
              if (attempts === 1)
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned crop payload failure",
                });
              else await request.continue();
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
          path: "/static/data/crops.json",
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
    if (server.listening) await new Promise((resolve) => server.close(resolve));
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
