/* Actual H5 cooking journeys at the approved iPhone 16 dimensions. */
"use strict";
const { h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { selectMods } = require("../helpers/mobile-settings.cjs");
const {
  selectCatalogueChoice,
} = require("../helpers/mobile-catalogue-controls.cjs");
const {
  readSortCycle,
  sortControl,
} = require("../helpers/mobile-list-controls.cjs");

const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
  options[process.argv[index]] = process.argv[index + 1];
}
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const facts = require(
  path.join(root, ".build/mobile/inputs/current/data/cooking.json"),
);
const viewport = { width: 393, height: 852 };
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  viewport,
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
};
const carrier = h5DataRequest("cooking.packed.json");
const search = (page, name = "搜索料理") =>
  visible(page.getByLabel(name, { exact: true }))
    .first()
    .locator("input");
const visible = (locator) => locator.filter({ visible: true });
const label = (page, name) => visible(page.getByLabel(name, { exact: true }));
const cards = (page) => visible(page.locator("[data-cooking-id]"));
const row = (page, id) =>
  visible(page.locator(`[data-cooking-id=${JSON.stringify(id)}]`));
const detail = (page, id) =>
  visible(page.locator(`[data-cooking-detail-id=${JSON.stringify(id)}]`));
const ingredient = (page, id) =>
  visible(
    page.locator(`[data-cooking-ingredient-detail-id=${JSON.stringify(id)}]`),
  );
const listRoute = "#/cooking/pages/list/index";
const itemRoute = (id) =>
  "#/cooking/pages/item/index?id=" + encodeURIComponent(id);
const egg = "(O)194";
const spicyEel = "(O)226";
const oatmeal = "(O)FlashShifter.StardewValleyExpandedCP_Baked_Berry_Oatmeal";
const seasoning = "(O)917";
const paths = [];
let failCarrier = false;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  paths.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  if (failCarrier && url.pathname === carrier) {
    response.writeHead(503).end("Expected test failure");
    return;
  }
  const file = path.resolve(
    product,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (!file.startsWith(product + path.sep) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
  };
  response.setHeader(
    "Content-Type",
    mime[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(response);
});

async function revealCards(page, rows, count) {
  await visible(page.locator("[data-list-continuation]"))
    .last()
    .scrollIntoViewIfNeeded();
  await rows.nth(count - 1).waitFor();
  assert.equal(await rows.count(), count);
}

async function waitForCardCount(page, selector, count) {
  await page.waitForFunction(
    ({ selector, count }) =>
      [...document.querySelectorAll(selector)].filter(
        (element) => element.getBoundingClientRect().height > 0,
      ).length === count,
    { selector, count },
  );
}

async function centerCard(row) {
  return row.evaluate(async (element) => {
    element.scrollIntoView({ block: "center" });
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    return element.closest(".taro_page").scrollTop;
  });
}

async function waitForReturnScroll(page, id, top) {
  await page.waitForFunction(
    ({ id, top }) => {
      const row = [...document.querySelectorAll("[data-cooking-id]")].find(
        (element) =>
          element.dataset.cookingId === id &&
          element.getBoundingClientRect().height > 0,
      );
      return row && Math.abs(row.closest(".taro_page").scrollTop - top) < 5;
    },
    { id, top },
  );
}

async function main() {
  const port = await listenHttp(server, { startPort: 20130 });
  const base = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
  });
  report.chrome = browser.version();
  async function check(name, action) {
    const context = await browser.newContext({
      ...devices["iPhone 16"],
      viewport,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => report.errors.push(error.message));
    try {
      const result = await action(page);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      report.checks.push({ name, status: "passed", result });
    } finally {
      failCarrier = false;
      await context.close();
    }
  }
  try {
    await check("cold-home-count-and-lazy-catalogue", async (page) => {
      const before = paths.filter((item) => item === carrier).length;
      await page.goto(base);
      const button = label(page, "打开料理图鉴");
      await button.waitFor();
      const firstCount = facts.profiles.vanilla.items.length;
      assert.match(await button.innerText(), new RegExp(`${firstCount} 种`));
      assert.equal(paths.filter((item) => item === carrier).length, before);
      await button.click();
      const card = visible(page.locator("[data-cooking-id]")).first();
      await card.waitFor();
      const icon = card.locator("img").first();
      assert(
        await icon.evaluate(async (image) => {
          await image.decode();
          return image.naturalWidth > 0;
        }),
      );
      assert.equal(paths.filter((item) => item === carrier).length, before + 1);
      return { count: firstCount, lazyRequests: 1, nativeIconLoaded: true };
    });
    await check(
      "scroll-reveals-dishes-and-restores-list-session",
      async (page) => {
        await page.goto(base + "#/pages/settings/index");
        const packs = facts.profiles.modded.contentPacks.filter(
          (pack) => pack.id !== "V",
        );
        await selectMods(
          page,
          packs,
          packs.map((pack) => pack.id),
        );
        await page.goto(base);
        const entry = label(page, "打开料理图鉴");
        assert.match(
          await entry.innerText(),
          new RegExp(`${facts.profiles.modded.items.length} 种`),
        );
        await entry.click();
        const results = label(page, "料理查询结果").locator(
          "[data-cooking-id]",
        );
        await results.first().waitFor();
        assert.equal(await results.count(), 36);
        await visible(page.locator("[data-planning-result-count]")).waitFor();
        assert.equal(await visible(page.getByText(/^查看更多料理/)).count(), 0);
        const tools = label(page, "料理工具");
        const searchBox = await search(page).boundingBox();
        const filters = await visible(
          page.locator("#catalogue-condition-cooking"),
        ).boundingBox();
        const links = await tools.boundingBox();
        assert(searchBox && filters && links);
        assert(searchBox.y < filters.y && filters.y < links.y);
        const sort = sortControl(page, "料理结果排序");
        assert.deepEqual(await readSortCycle(sort), [
          "售价降序",
          "能量降序",
          "生命降序",
        ]);
        for (const label of ["能量", "生命"]) {
          await sort.click();
          await results
            .first()
            .getByText(new RegExp(`^最高${label} `))
            .waitFor();
          const ranks = await results
            .getByText(new RegExp(`^最高${label} `))
            .allTextContents();
          const amounts = ranks.map((rank) => {
            const value = rank.replace(`最高${label} `, "").replaceAll(",", "");
            return value === "-" ? -Infinity : Number(value);
          });
          assert.equal(amounts.length, await results.count());
          assert.ok(amounts.every((value) => !Number.isNaN(value)));
          assert.deepEqual(
            amounts,
            [...amounts].sort((a, b) => b - a),
          );
        }
        await sort.click();

        const pin = results.first().getByLabel(/^置顶/);
        const pinId = await results.first().getAttribute("data-cooking-id");
        await pin.click();
        const pinned = label(page, "置顶料理").locator("[data-cooking-id]");
        assert.equal(
          await pinned.first().getAttribute("data-cooking-id"),
          pinId,
        );
        assert.equal(
          await visible(page.getByText("其他料理", { exact: true })).count(),
          0,
        );
        assert.equal(await results.count(), 36);
        await revealCards(page, results, 72);
        await revealCards(page, results, 108);
        const ids = await cards(page).evaluateAll((rows) =>
          rows.map((element) => element.dataset.cookingId),
        );
        assert.equal(new Set(ids).size, 109);
        const target = results.nth(90);
        const id = await target.getAttribute("data-cooking-id");
        const top = await centerCard(target);
        assert(top > 1000);
        await target.getByLabel(/^查看.*料理详情$/).click();
        await detail(page, id).waitFor();
        await label(page, "返回上页").click();
        await waitForReturnScroll(page, id, top);
        assert.equal(await results.count(), 108);

        await search(page).fill(id);
        await page.waitForFunction(() => {
          const nodes = [...document.querySelectorAll("[data-cooking-id]")];
          const visibleRecipes = nodes.filter(
            (node) => node.getBoundingClientRect().height > 0,
          );
          return visibleRecipes.length > 0 && visibleRecipes.length < 36;
        });
        await row(page, id).waitFor();
        await label(page, "清除料理搜索").click();
        await results.nth(35).waitFor();
        assert.equal(await results.count(), 36);
        await label(page, "返回上页").click();
        await entry.waitFor();
        await entry.click();
        await results.nth(35).waitFor();
        assert.equal(await results.count(), 36);
        assert.equal(await search(page).inputValue(), "");
        assert.equal(
          await pinned.first().getAttribute("data-cooking-id"),
          pinId,
        );
        return {
          counts: [36, 72, 108],
          retainedScroll: Math.round(top),
          pinKept: true,
        };
      },
    );
    await check("search-quality-recipe-and-retained-list", async (page) => {
      await page.goto(base + listRoute);
      await search(page).fill("Fried Egg");
      const card = row(page, egg);
      await card.waitFor();
      await label(page, "置顶煎鸡蛋").click();
      await card.getByLabel("查看煎鸡蛋料理详情", { exact: true }).click();
      await detail(page, egg).waitFor();
      const energy = visible(page.locator('[data-cooking-metric="energy"]'));
      const health = visible(page.locator('[data-cooking-metric="health"]'));
      assert.match(await energy.innerText(), /50/);
      assert.match(await health.innerText(), /22/);
      const recipe = visible(page.locator("[data-cooking-recipe-id]")).first();
      assert.match(await recipe.innerText(), /蛋/);
      await label(page, "料理获取渠道").waitFor();
      await label(page, "金星（齐氏调味料）").click();
      await visible(
        page.locator('[data-cooking-variant-id="(O)194|quality:2"]'),
      ).waitFor();
      assert.match(await energy.innerText(), /90/);
      assert.match(await health.innerText(), /40/);
      await label(page, "返回上页").click();
      await card.waitFor();
      assert.equal(await search(page).inputValue(), "Fried Egg");
      await label(page, "取消置顶煎鸡蛋").waitFor();
      await page.goto(base);
      await label(page, "打开料理图鉴").click();
      await visible(page.locator("[data-cooking-id]")).first().waitFor();
      assert.equal(await search(page).inputValue(), "");
      return { normal: [50, 22], gold: [90, 40], retainedAndReset: true };
    });
    await check("ingredient-reverse-and-associated-recipe", async (page) => {
      await page.goto(base + listRoute);
      await visible(page.getByText("原料反查 →", { exact: true })).click();
      await search(page, "搜索原料").fill("(O)176");
      const eggIngredient = visible(
        page.locator('[data-cooking-ingredient-id="(O)176"]'),
      );
      await eggIngredient.getByLabel(/查看.*的料理用途/).click();
      await ingredient(page, "(O)176").waitFor();
      const related = label(page, "使用该原料的料理");
      const acquisitionRect = await label(page, "原料获取渠道").boundingBox();
      const relatedRect = await related.boundingBox();
      assert(
        acquisitionRect && relatedRect && acquisitionRect.y < relatedRect.y,
      );
      const recipe = related.locator('[data-cooking-id="(O)194"]');
      assert.match(await recipe.innerText(), /备选原料/);
      await recipe.getByLabel("查看煎鸡蛋料理详情", { exact: true }).click();
      await detail(page, egg).waitFor();
      await label(page, "返回上页").click();
      await ingredient(page, "(O)176").waitFor();
      return {
        ingredient: "(O)176",
        recipe: egg,
        acquisitionBeforeRecipes: true,
      };
    });
    await check(
      "scroll-reveals-ingredients-and-related-dishes",
      async (page) => {
        await page.goto(base + listRoute);
        await visible(page.getByText("原料反查 →", { exact: true })).click();
        const ingredients = label(page, "原料查询结果").locator(
          "[data-cooking-ingredient-id]",
        );
        await ingredients.first().waitFor();
        assert.equal(await ingredients.count(), 30);
        assert.equal(await visible(page.getByText(/^查看更多原料/)).count(), 0);
        await revealCards(page, ingredients, 60);
        await revealCards(page, ingredients, 90);
        await search(page, "搜索原料").fill(seasoning);
        await waitForCardCount(page, "[data-cooking-ingredient-id]", 1);
        await ingredients
          .first()
          .getByLabel(/查看.*的料理用途/)
          .click();
        await ingredient(page, seasoning).waitFor();
        const related = label(page, "使用该原料的料理").locator(
          "[data-cooking-id]",
        );
        assert.equal(await related.count(), 30);
        assert.equal(await visible(page.getByText(/^查看更多料理/)).count(), 0);
        await revealCards(page, related, 60);
        await revealCards(page, related, 81);
        const target = related.nth(45);
        const id = await target.getAttribute("data-cooking-id");
        const top = await centerCard(target);
        await target.getByLabel(/^查看.*料理详情$/).click();
        await detail(page, id).waitFor();
        await label(page, "返回上页").click();
        await waitForReturnScroll(page, id, top);
        assert.equal(await related.count(), 81);
        assert.equal(
          await related.evaluateAll(
            (rows) =>
              new Set(rows.map((element) => element.dataset.cookingId)).size,
          ),
          81,
        );
        await related.nth(45).getByLabel(/^置顶/).click();
        const pinned = label(page, "置顶的相关料理").locator(
          "[data-cooking-id]",
        );
        assert.equal(await pinned.first().getAttribute("data-cooking-id"), id);
        assert.equal(await related.count(), 80);
        await label(page, "返回上页").click();
        await ingredients.first().waitFor();
        assert.equal(await search(page, "搜索原料").inputValue(), seasoning);
        await label(page, "清除原料搜索").click();
        await ingredients.nth(29).waitFor();
        assert.equal(await ingredients.count(), 30);
        return {
          ingredients: [30, 60, 90],
          related: [30, 60, 81],
          pinKept: true,
        };
      },
    );
    await check(
      "searchable-flavor-keeps-native-quality-details",
      async (page) => {
        await page.goto(base + itemRoute("(O)348"));
        await detail(page, "(O)348").waitFor();
        await label(page, "切换料理口味").click();
        await search(page, "搜索口味").fill("杨桃");
        await label(page, "可选料理口味")
          .getByText("杨桃果酒", { exact: true })
          .click();
        const selected = visible(page.locator("[data-cooking-variant-id]"));
        assert.match(
          await selected.getAttribute("data-cooking-variant-id"),
          /\(O\)268/,
        );
        assert.match(
          await visible(
            page.locator('[data-cooking-metric="price"]'),
          ).innerText(),
          /2,250/,
        );
        await label(page, "料理品质与口味").waitFor();
        return { flavor: "(O)268", price: 2250 };
      },
    );
    await check("medicine-effects-and-drink-filter", async (page) => {
      await page.goto(base + itemRoute("(O)773"));
      await detail(page, "(O)773").waitFor();
      await visible(page.getByText(/恢复.*生命|生命.*恢复/))
        .first()
        .waitFor();
      await page.goto(base);
      await label(page, "打开料理图鉴").click();
      await selectCatalogueChoice(page, "料理分类", 2);
      assert.match(await label(page, "料理分类").innerText(), /饮品/);
      await search(page).fill("咖啡");
      const coffee = row(page, "(O)395");
      await coffee.waitFor();
      await coffee.getByLabel("查看咖啡料理详情", { exact: true }).click();
      await detail(page, "(O)395").waitFor();
      const acquisition = label(page, "料理获取渠道");
      assert.match(await acquisition.innerText(), /咖啡机/);
      return { potion: true, drink: true, processingChannel: true };
    });
    await check("independent-mod-scope-and-buff-detail", async (page) => {
      await page.goto(base + "#/pages/settings/index");
      await label(page, "选择 Mod").last().waitFor();
      const packs = facts.profiles.modded.contentPacks.filter(
        (pack) => pack.id !== "V",
      );
      await selectMods(page, packs, ["SVE"]);
      await page.goto(base + listRoute);
      await search(page).fill("烤浆果麦片");
      await row(page, oatmeal)
        .getByLabel("查看烤浆果麦片料理详情", { exact: true })
        .click();
      await detail(page, oatmeal).waitFor();
      await label(page, "返回上页").click();
      await search(page).fill("香辣鳗鱼");
      await row(page, spicyEel)
        .getByLabel("查看香辣鳗鱼料理详情", { exact: true })
        .click();
      await detail(page, spicyEel).waitFor();
      assert.match(await page.locator("body").innerText(), /速度/);
      assert.match(await page.locator("body").innerText(), /运气/);
      return { selectedMod: "SVE", linkedItem: oatmeal, buffItem: spicyEel };
    });
    await check("lazy-load-error-and-manual-retry", async (page) => {
      failCarrier = true;
      await page.goto(base + listRoute);
      const retry = visible(page.getByText("重新加载", { exact: true }));
      await retry.waitFor();
      failCarrier = false;
      await retry.click();
      await visible(page.locator("[data-cooking-id]")).first().waitFor();
      assert.equal(await retry.count(), 0);
      return { retried: true };
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } finally {
    await browser.close();
  }
}

main()
  .catch((error) => {
    report.status = "failed";
    report.errors.push(error.stack ?? String(error));
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      options["--output"] ||
        path.join(
          root,
          ".build/mobile/h5/validation/mobile-cooking-browser.json",
        ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  });
