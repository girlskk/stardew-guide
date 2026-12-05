/* Verify the shipped H5 monster journeys on the iPhone 16 viewport. */
"use strict";
const { h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");

const {
  loadCatalogueRows,
  sortControl,
} = require("../helpers/mobile-list-controls.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { selectMods } = require("../helpers/mobile-settings.cjs");
const {
  selectCatalogueFilter,
} = require("../helpers/mobile-catalogue-controls.cjs");

const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index];
  assert(["--chrome", "--playwright", "--output", "--run-id"].includes(key));
  assert(process.argv[index + 1], `Missing value for ${key}`);
  options[key] = process.argv[index + 1];
}
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const facts = require(
  path.join(root, ".build/mobile/inputs/current/data/monsters.json"),
);
const baseRules = ({ requires }) => requires.every((pack) => pack === "V");
const baseMonsters = facts.items
  .filter((monster) => monster.contentPack === "V" && baseRules(monster))
  .map((monster) => ({
    ...monster,
    spawns: monster.spawns.filter(baseRules),
    drops: monster.drops.filter(baseRules).map((group) => ({
      ...group,
      rolls: group.rolls.filter(baseRules),
    })),
  }));
const baseIds = new Set(baseMonsters.map(({ id }) => id));
const baseCommonDrops = facts.commonDropIndex
  .filter(baseRules)
  .map((roll) => ({
    ...roll,
    monsterIds: roll.monsterIds.filter((id) => baseIds.has(id)),
  }))
  .filter((roll) => roll.monsterIds.length > 0);
const viewport = { width: 393, height: 852 };
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  device: "iPhone 16",
  viewport,
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
};

const route = "#/monsters/pages/list/index";
const detailRoute = (id) =>
  `#/monsters/pages/item/index?id=${encodeURIComponent(id)}`;
const carrier = h5DataRequest("monsters.packed.json");
const rewardCarrier = h5DataRequest("monster-rewards.packed.json");
const mummy = "(Monster)Mummy";
const slime = "(Monster)Green Slime";
const crab = "(Monster)Stygium Crab";
const visible = (locator) => locator.filter({ visible: true });
const label = (page, name) => visible(page.getByLabel(name, { exact: true }));
const named = (page, text) => visible(page.getByText(text, { exact: true }));
const search = (page) => label(page, "搜索怪物").locator("input");
const back = (page) => label(page, "返回上页").last().click();
const cards = (page) => visible(page.locator("[data-monster-id]"));
const card = (page, id) =>
  visible(page.locator(`[data-monster-id=${JSON.stringify(id)}]`));
const detail = (page, id) =>
  visible(page.locator(`[data-monster-detail-id=${JSON.stringify(id)}]`));
const homeButton = (page) => label(page, "打开怪物图鉴");

const requests = [];
let failCarrier = false;
let failRewardCarrier = false;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  requests.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  if (
    (url.pathname === carrier && failCarrier) ||
    (url.pathname === rewardCarrier && failRewardCarrier)
  ) {
    response.writeHead(503).end("Fixture response");
    return;
  }
  const pathname =
    url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const file = path.resolve(product, "." + pathname);
  if (
    !file.startsWith(product + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    response.writeHead(404).end();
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
      ".webp": "image/webp",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(response);
});

async function choose(page, name, index) {
  const control = label(page, name);
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  const value = picker.locator('input[type="hidden"]').first();
  await control.click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  const bounds = await group.boundingBox();
  assert(bounds, name);
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  let selected = Number(await value.inputValue());
  while (selected !== index) {
    const movement = Math.max(-2, Math.min(2, index - selected));
    selected += movement;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - movement * 34, {
      steps: Math.max(2, Math.abs(movement) * 3),
    });
    await page.mouse.up();
    await page.waitForFunction(
      (target) => {
        const content = [
          ...document.querySelectorAll(".weui-picker__content"),
        ].find((element) => element.getBoundingClientRect().width > 0);
        return (
          content &&
          Math.abs(
            new DOMMatrix(getComputedStyle(content).transform).m42 - target,
          ) < 1
        );
      },
      102 - selected * 34,
    );
  }
  await named(page, "确定").click();
  await group.waitFor({ state: "hidden" });
  assert.equal(await value.inputValue(), String(index), name);
}

async function verifyImages(selection) {
  const images = selection.locator("img");
  const count = await images.count();
  for (const image of await images.all()) {
    assert(
      await image.evaluate(async (element) => {
        await element.decode();
        return element.naturalWidth > 0 && element.naturalHeight > 0;
      }),
      `Broken image ${await image.getAttribute("src")}`,
    );
  }
  return count;
}

async function revealRemainingMonsters(page, count) {
  await visible(page.locator("[data-list-continuation]"))
    .last()
    .scrollIntoViewIfNeeded();
  await cards(page)
    .nth(count - 1)
    .waitFor();
  assert.equal(await cards(page).count(), count);
  assert.equal(await visible(page.getByText(/^查看更多怪物/)).count(), 0);
}

async function noOverflow(page) {
  const overflows = await page.evaluate(() => {
    const containers = [...document.querySelectorAll(".taro_page")].filter(
      (element) => element.getBoundingClientRect().width > 0,
    );
    return [document.documentElement, ...containers]
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => ({
        width: element.scrollWidth,
        client: element.clientWidth,
      }));
  });
  assert.deepEqual(overflows, [], "Unexpected horizontal scrolling");
}

async function main() {
  const port = await listenHttp(server, { startPort: 20150 });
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
    page.on("pageerror", (error) =>
      report.errors.push(`${name}: ${error.message}`),
    );
    try {
      const result = await action(page);
      await noOverflow(page);
      report.checks.push({ name, status: "passed", result });
    } catch (error) {
      report.checks.push({ name, status: "failed" });
      report.errors.push(`${name}: ${error.stack ?? String(error)}`);
    } finally {
      failCarrier = false;
      await context.close();
    }
  }

  try {
    await check("cold-home-count-lazy-load-and-sprites", async (page) => {
      const before = requests.filter((item) => item === carrier).length;
      await page.goto(base);
      const button = homeButton(page);
      await button.waitFor();
      assert.match(
        await button.innerText(),
        new RegExp(`${baseMonsters.length} 种`),
      );
      assert.equal(requests.filter((item) => item === carrier).length, before);
      const category = visible(page.locator('[data-category-id="monsters"]'));
      await category.scrollIntoViewIfNeeded();
      const categoryImage = category.locator("img");
      await categoryImage.waitFor({ state: "attached" });
      assert.match(
        await categoryImage.getAttribute("src"),
        /\/ui\/catalogue\/monsters\.png$/,
      );
      assert.equal(await verifyImages(category), 1);
      const cropEntry = label(page, "打开作物图鉴");
      const cropTotal = Number(
        (await cropEntry.innerText()).match(/(\d+) 种/)?.[1],
      );
      assert(cropTotal > 0);
      await cropEntry.click();
      const cropCards = visible(page.locator("[data-crop-id]"));
      await loadCatalogueRows(page, cropCards, cropTotal);
      assert.equal(await cropCards.count(), cropTotal);
      await cropCards.last().scrollIntoViewIfNeeded();
      assert.equal(await visible(page.getByText(/^查看更多作物/)).count(), 0);
      await back(page);
      await button.waitFor();
      await button.click();
      await cards(page).first().waitFor();
      await visible(page.locator("[data-planning-result-count]")).waitFor();
      assert.equal(
        requests.filter((item) => item === carrier).length,
        before + 1,
      );
      assert.equal(
        await cards(page).count(),
        Math.min(36, baseMonsters.length),
      );
      if (baseMonsters.length > 36) {
        await revealRemainingMonsters(page, baseMonsters.length);
      }
      const images = await verifyImages(cards(page));
      assert.equal(images, baseMonsters.filter((item) => item.icon).length);
      const row = cards(page).nth(40);
      const id = await row.getAttribute("data-monster-id");
      const open = row.getByLabel(/^查看.*怪物详情$/);
      await open.evaluate(async (element) => {
        element.scrollIntoView({ block: "center" });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      });
      const top = await row.evaluate(
        (element) => element.closest(".taro_page").scrollTop,
      );
      assert(top > 0);
      await open.click();
      await detail(page, id).waitFor();
      await back(page);
      await page.waitForFunction(
        ({ id, top }) => {
          const row = [...document.querySelectorAll("[data-monster-id]")].find(
            (element) =>
              element.dataset.monsterId === id &&
              element.getBoundingClientRect().height > 0,
          );
          return row && Math.abs(row.closest(".taro_page").scrollTop - top) < 5;
        },
        { id, top },
      );
      assert.equal(await cards(page).count(), baseMonsters.length);
      await back(page);
      await button.waitFor();
      await button.click();
      await cards(page).first().waitFor();
      assert.equal(await cards(page).count(), 36);
      return {
        monsters: baseMonsters.length,
        cropReference: cropTotal,
        lazyRequests: 1,
        images,
        retainedExpandedScroll: Math.round(top),
        freshBatch: 36,
      };
    });

    await check(
      "search-sort-location-filters-and-page-session",
      async (page) => {
        await page.goto(base);
        await homeButton(page).click();
        await cards(page).first().waitFor();
        const locations = [
          ...new Map(
            baseMonsters.flatMap((item) =>
              item.spawns.map((spawn) => [spawn.locationId, spawn.location]),
            ),
          ),
        ].sort(
          (a, b) =>
            a[1].localeCompare(b[1], "zh-CN") || a[0].localeCompare(b[0]),
        );
        const [place] = locations.reduce((largest, current) => {
          const count = ([id]) =>
            baseMonsters.filter((item) =>
              item.spawns.some((spawn) => spawn.locationId === id),
            ).length;
          return count(current) > count(largest) ? current : largest;
        });
        const locationIndex = locations.findIndex(([id]) => id === place);
        const placeName = locations[locationIndex][1];
        await choose(page, "怪物出现地点", locationIndex + 1);
        await search(page).fill(placeName);
        assert.equal(await sortControl(page, "怪物结果排序").count(), 0);
        const ids = await cards(page).evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.monsterId),
        );
        const records = ids.map((id) =>
          baseMonsters.find((item) => item.id === id),
        );
        assert(records.length > 5);
        assert(
          records.every((item) =>
            item.spawns.some((spawn) => spawn.locationId === place),
          ),
        );
        assert(
          records.every(
            (item, index) =>
              index === 0 ||
              (records[index - 1].stats.damage ?? -Infinity) >=
                (item.stats.damage ?? -Infinity),
          ),
        );

        const target = records[Math.min(9, records.length - 1)];
        const open = card(page, target.id).getByLabel(
          `查看${target.name}怪物详情`,
          { exact: true },
        );
        await open.evaluate((element) =>
          element.scrollIntoView({ block: "center" }),
        );
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const top = await open.evaluate(
          (element) => element.closest(".taro_page").scrollTop,
        );
        assert(top > 150);
        await open.click();
        await detail(page, target.id).waitFor();
        await card(page, target.id).waitFor({ state: "hidden" });
        await back(page);
        await detail(page, target.id).waitFor({ state: "hidden" });
        await open.waitFor();
        await page.waitForFunction(
          ({ id, top }) => {
            const row = [
              ...document.querySelectorAll("[data-monster-id]"),
            ].find(
              (item) =>
                item.dataset.monsterId === id &&
                item.getBoundingClientRect().height > 0,
            );
            return (
              row && Math.abs(row.closest(".taro_page").scrollTop - top) < 5
            );
          },
          { id: target.id, top },
        );
        assert.equal(await search(page).inputValue(), placeName);
        assert.match(
          await label(page, "怪物出现地点").innerText(),
          new RegExp(placeName),
        );
        assert.deepEqual(
          await cards(page).evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.monsterId),
          ),
          ids,
        );
        await search(page).fill("没有此怪物");
        await named(page, "没有符合条件的怪物").waitFor();
        await label(page, "清空怪物搜索与筛选").click();
        await cards(page).first().waitFor();
        assert.equal(await search(page).inputValue(), "");
        assert.equal(await sortControl(page, "怪物结果排序").count(), 0);
        await back(page);
        await homeButton(page).waitFor();
        await homeButton(page).click();
        await cards(page).first().waitFor();
        assert.equal(await search(page).inputValue(), "");
        assert.match(await label(page, "怪物出现地点").innerText(), /全部地点/);
        assert.equal(
          await visible(
            page.locator("#catalogue-condition-monsters-panel"),
          ).count(),
          0,
        );
        assert.equal(await sortControl(page, "怪物结果排序").count(), 0);
        const resetTop = await cards(page)
          .first()
          .evaluate((element) => element.closest(".taro_page").scrollTop);
        assert(resetTop < 5);
        return {
          matched: records.length,
          retainedScroll: Math.round(top),
          resetTop,
        };
      },
    );

    await check(
      "verified-stats-drops-behavior-goals-and-pins",
      async (page) => {
        await page.goto(base + route);
        await search(page).fill("Mummy");
        const target = card(page, mummy);
        await target.waitFor();
        await label(page, "置顶木乃伊").click();
        await named(page, "★ 置顶").waitFor();
        await target.getByLabel("查看木乃伊怪物详情", { exact: true }).click();
        await detail(page, mummy).waitFor();
        await label(page, "取消置顶木乃伊").waitFor();
        const places = label(page, "怪物出现地点");
        assert.match(await places.innerText(), /骷髅洞穴/);
        assert.match(await places.innerText(), /第 1 层起/);
        assert.doesNotMatch(await places.innerText(), /null/);
        const drops = label(page, "怪物掉落物");
        const ordinary = await drops.innerText();
        for (const text of [/太阳精华/, /99%/, /布料/, /20%/]) {
          assert.match(ordinary, text);
        }
        assert.match(
          await visible(page.locator("[data-monster-behavior-id]"))
            .allInnerTexts()
            .then((texts) => texts.join("\n")),
          /十字军/,
        );
        assert.match(
          await visible(page.locator("[data-monster-slayer-id]"))
            .first()
            .innerText(),
          /累计击杀 100 只/,
        );
        assert.doesNotMatch(ordinary, /通用击杀加成|金色谜之盒/);
        await label(page, "查看通用掉落奖励").waitFor();
        await noOverflow(page);
        await back(page);
        await detail(page, mummy).waitFor({ state: "hidden" });
        assert.equal(await search(page).inputValue(), "Mummy");
        await page.goto(base + detailRoute(slime));
        await detail(page, slime).waitFor();
        for (const [key, value] of Object.entries({
          health: 24,
          damage: 5,
          defense: 1,
          speed: 2,
          experience: 3,
        })) {
          assert.match(
            await visible(
              page.locator(`[data-monster-stat=${JSON.stringify(key)}]`),
            ).innerText(),
            new RegExp(`\\b${value}\\b`),
          );
        }
        const slimeDrops = await label(page, "怪物掉落物").innerText();
        assert.match(slimeDrops, /史莱姆泥/);
        assert.match(slimeDrops, /独立概率 75%/);
        assert.match(slimeDrops, /独立概率 5%/);
        assert.match(
          await visible(page.locator("[data-monster-slayer-id]"))
            .first()
            .innerText(),
          /1,000 只/,
        );
        return { mummy, slime, pin: true, independentRolls: [0.75, 0.05] };
      },
    );

    await check("common-rewards-load-only-on-entry-and-reuse", async (page) => {
      const requestsBefore = requests.filter(
        (url) => url === rewardCarrier,
      ).length;
      const requestCount = () =>
        requests.filter((url) => url === rewardCarrier).length - requestsBefore;
      await page.goto(base);
      await homeButton(page).click();
      await search(page).fill("金色谜之盒");
      const mummyCard = card(page, mummy);
      await mummyCard.waitFor();
      const allowed = new Set(
        baseCommonDrops.find((roll) => roll.itemId === "(O)GoldenMysteryBox")
          .monsterIds,
      );
      const hits = await cards(page).evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.monsterId),
      );
      assert(hits.length && hits.every((id) => allowed.has(id)));
      await mummyCard.getByLabel("查看木乃伊怪物详情", { exact: true }).click();
      await detail(page, mummy).waitFor();
      assert.equal(requestCount(), 0);
      assert.equal(await named(page, "通用击杀加成").count(), 0);
      const entry = label(page, "查看通用掉落奖励");
      failRewardCarrier = true;
      try {
        await entry.click();
        await named(page, "通用掉落奖励加载失败").waitFor();
        assert.equal(requestCount(), 1);
      } finally {
        failRewardCarrier = false;
      }
      await named(page, "重新加载").click();
      const rewardPage = (id) =>
        visible(page.locator(`[data-monster-reward-id=${JSON.stringify(id)}]`));
      await rewardPage(mummy).waitFor();
      assert.match(await rewardPage(mummy).innerText(), /木乃伊/);
      assert.match(
        await label(page, "通用掉落规则").innerText(),
        /通用击杀加成[\s\S]*金色谜之盒/,
      );
      assert.equal(requestCount(), 2);
      await noOverflow(page);
      await back(page);
      await detail(page, mummy).waitFor();
      await back(page);
      await search(page).fill("Green Slime");
      await card(page, slime)
        .getByLabel("查看绿色史莱姆怪物详情", { exact: true })
        .click();
      await entry.click();
      await rewardPage(slime).waitFor();
      assert.match(await rewardPage(slime).innerText(), /绿色史莱姆/);
      assert.equal(requestCount(), 2);
      return {
        firstEntryRequests: 0,
        retryRequests: 2,
        anotherMonsterRequests: 0,
      };
    });

    await check("verified-drop-item-filter", async (page) => {
      await page.goto(base + route);
      await cards(page).first().waitFor();
      await visible(page.locator("#catalogue-condition-monsters")).click();
      const names = new Map();
      for (const item of baseMonsters) {
        for (const group of item.drops) {
          for (const roll of group.rolls) {
            if (roll.itemId && !names.has(roll.itemId)) {
              names.set(roll.itemId, roll.name);
            }
          }
        }
      }
      for (const roll of baseCommonDrops) {
        if (roll.itemId && !names.has(roll.itemId)) {
          names.set(roll.itemId, roll.name);
        }
      }
      const [[id, name]] = [...names].sort(
        (a, b) => a[1].localeCompare(b[1], "zh-CN") || a[0].localeCompare(b[0]),
      );
      const expected = baseMonsters.filter(
        (monster) =>
          monster.drops.some((group) =>
            group.rolls.some((roll) => roll.itemId === id),
          ) ||
          baseCommonDrops.some(
            (roll) =>
              roll.itemId === id && roll.monsterIds.includes(monster.id),
          ),
      );
      const panel = visible(
        page.locator("#catalogue-condition-monsters-panel"),
      );
      await panel
        .getByRole("group", { name: "掉落物筛选", exact: true })
        .getByLabel(name, { exact: true })
        .click();
      await panel.getByText("应用", { exact: true }).click();
      await panel.waitFor({ state: "hidden" });
      assert.equal(await cards(page).count(), Math.min(expected.length, 36));
      const keys = await cards(page).evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.monsterId),
      );
      assert(
        keys.every((key) => expected.some((monster) => monster.id === key)),
      );
      return { item: id, matched: expected.length };
    });

    await check(
      "independent-mods-with-mandatory-dependency-and-variant",
      async (page) => {
        const settings = base + "#/pages/settings/index";
        const packs = facts.contentPacks.filter((pack) => pack.id !== "V");
        const frostJelly = "(Monster)Frost Jelly";
        const sludge = "(Monster)Sludge";
        const woods = visible(
          page.locator('[data-monster-location-id="Woods"]'),
        );
        const winterRoot = visible(
          page.locator("[data-monster-drop-id]"),
        ).filter({
          hasText: /冬根/,
        });
        const pearl = visible(page.locator("[data-monster-drop-id]")).filter({
          hasText: /珍珠/,
        });
        await page.goto(base + detailRoute(frostJelly));
        await detail(page, frostJelly).waitFor();
        assert.match(await woods.innerText(), /钢斧/);
        assert.doesNotMatch(await woods.innerText(), /西边煤矿森林/);
        assert.match(await winterRoot.innerText(), /独立概率 8%/);
        assert.equal(await label(page, "查看冬根详情").count(), 0);
        await page.goto(base + detailRoute(sludge));
        await detail(page, sludge).waitFor();
        assert.match(await pearl.innerText(), /判定概率 1%/);
        assert.equal(await label(page, "查看珍珠详情").count(), 0);
        await page.goto(settings);
        await selectMods(page, packs, ["ES"]);
        await page.goto(base + detailRoute(sludge));
        await detail(page, sludge).waitFor();
        await pearl.getByLabel("查看珍珠详情", { exact: true }).waitFor();
        assert.match(await pearl.innerText(), /判定概率 1%/);
        await page.goto(base + detailRoute(frostJelly));
        await detail(page, frostJelly).waitFor();
        assert.doesNotMatch(await woods.innerText(), /西边煤矿森林/);
        assert.equal(await label(page, "查看冬根详情").count(), 0);
        await page.goto(base + route);
        await cards(page).first().waitFor();
        await search(page).fill(crab);
        await named(page, "没有符合条件的怪物").waitFor();
        await page.goto(settings);
        await selectMods(page, packs, ["ES", "SNS"]);
        await page.goto(base + route);
        await cards(page).first().waitFor();
        const allowed = new Set(["V", "ES", "SNS"]);
        const included = facts.items.filter(
          (monster) =>
            allowed.has(monster.contentPack) &&
            monster.requires.every((mod) => allowed.has(mod)),
        );
        if (included.length > 36) {
          await revealRemainingMonsters(page, included.length);
        }
        const images = await verifyImages(cards(page));
        assert.equal(
          images,
          included.length,
          "Verified sprites for every ES+SNS card",
        );
        await search(page).fill(crab);
        const result = card(page, crab);
        await result.waitFor();
        await result.locator('[data-content-pack="SNS"]').waitFor();
        assert.equal(await cards(page).count(), 1);
        await result.getByLabel(/^查看.*怪物详情$/).click();
        await detail(page, crab).waitFor();
        await detail(page, crab).locator('[data-content-pack="SNS"]').waitFor();
        await verifyImages(detail(page, crab));
        await noOverflow(page);
        await page.goto(settings);
        await selectMods(page, packs, ["SVE"]);
        await page.goto(base + detailRoute(frostJelly));
        await detail(page, frostJelly).waitFor();
        assert.match(await woods.innerText(), /钢斧.*西边煤矿森林/s);
        await winterRoot.getByLabel("查看冬根详情", { exact: true }).waitFor();
        assert.match(await winterRoot.innerText(), /独立概率 8%/);
        await page.goto(base + detailRoute(slime));
        await detail(page, slime).waitFor();
        const spring = visible(
          page.locator("[data-monster-variant-id]"),
        ).filter({ hasText: /春季/ });
        await spring.first().waitFor();
        assert.match(await spring.first().innerText(), /生命 50/);
        assert.match(await spring.first().innerText(), /伤害 10/);
        const golem = "(Monster)Wilderness Golem";
        await page.goto(base + detailRoute(golem));
        await detail(page, golem).waitFor();
        const highlands = visible(
          page.locator('[data-monster-location-id="Custom_Highlands"]'),
        );
        const ambushes = highlands.locator(
          '[data-monster-spawn-id*="Ruins Ambush"], [data-monster-spawn-id*="Mountain Peek Ambush"]',
        );
        assert.equal(await ambushes.count(), 4);
        const conditions = (await ambushes.allInnerTexts()).join("\n");
        for (const season of ["春季", "夏季", "秋季", "冬季"]) {
          assert.match(conditions, new RegExp(season));
        }
        assert.doesNotMatch(
          await highlands.innerText(),
          /指定生成范围|排除范围|\d+,\d+\s*至\s*\d+,\d+/,
        );
        assert.equal(
          (await highlands.innerText()).split("完成马龙修船后的剧情").length -
            1,
          1,
        );
        const rockCrab = "(Monster)Rock Crab";
        await page.goto(base + detailRoute(rockCrab));
        await detail(page, rockCrab).waitFor();
        const cavern = visible(
          page.locator('[data-monster-location-id="Custom_HighlandsCavern"]'),
        );
        assert.equal(
          await cavern.locator("[data-monster-spawn-id]").count(),
          1,
        );
        assert.match(await cavern.innerText(), /各区域每天尝试生成 10 次/);
        return {
          required: ["ES", "SNS"],
          crab,
          images,
          variant: [50, 10],
          highlandsAmbushes: 4,
          cavernCrabRules: 1,
          baseDropsAndScopedLinks: true,
          scopedWoodsEntrance: true,
        };
      },
    );

    await check("fetch-error-and-manual-retry", async (page) => {
      failCarrier = true;
      await page.goto(base + route);
      const retry = named(page, "重新加载");
      await retry.waitFor();
      failCarrier = false;
      await retry.click();
      await cards(page).first().waitFor();
      assert.equal(await retry.count(), 0);
      return { retried: true };
    });
    report.status = report.errors.length ? "failed" : "passed";
    if (report.status === "failed") {
      process.exitCode = 1;
    }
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
          ".build/mobile/h5/validation/mobile-monsters-browser.json",
        ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  });
