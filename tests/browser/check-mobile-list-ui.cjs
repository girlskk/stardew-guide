/* Shipped H5 list controls and whole-card journeys at the approved iPhone 16 viewport. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const { selectMods } = require("../helpers/mobile-settings.cjs");
const {
  catalogueSortModes,
} = require("../helpers/mobile-catalogue-controls.cjs");
const {
  readSortCycle,
  sortControl,
  sortMode,
} = require("../helpers/mobile-list-controls.cjs");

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
const output =
  options["--output"] ||
  path.join(root, ".build/mobile/h5/validation/mobile-list-ui-browser.json");
const visible = (locator) => locator.filter({ visible: true });
const route = (page) => new URL(page.url()).hash.slice(1);
const storageKey = "stardew-mobile-preferences-v19";
const queryKeys = [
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
];
const globalFixture = {
  schemaVersion: 19,
  selectedMods: [],
  pinnedIds: [],
  professions: { farming: { level5: "1", level10: "5" } },
  rivera: true,
  bearKnowledge: true,
  artifactBook: true,
  artisanEvents: { susan: true, marnieCheese: true },
  plantingSettings: { fertilizerId: "465", paddyWatered: false },
  processingWaySelections: {},
  dryingRackIndoors: true,
};
const lists = [
  ["鱼类", "/pages/fish-list/index", "fish"],
  ["种子", "/crop/pages/seeds/index", "seed"],
  ["作物", "/crop/pages/crops/index", "crop"],
  ["花", "/plants/pages/list/index?kind=flower", "plant"],
  ["树", "/plants/pages/list/index?kind=tree", "plant"],
  ["灌木", "/plants/pages/list/index?kind=bush", "plant"],
  ["采集品", "/forage/pages/list/index", "forage"],
  ["装备", "/equipment/pages/list/index", "equipment"],
  ["饰品", "/equipment/pages/trinkets/index", "trinket"],
  ["工匠物品", "/artisan/pages/list/index", "artisan"],
  ["花蜜", "/artisan/pages/honey-list/index", "honey"],
  ["设备", "/devices/pages/list/index", "device"],
  ["动物", "/animals/pages/list/index", "animal"],
  ["畜产品", "/animals/pages/products/index", "animal-product"],
  ["钓点", "/pages/sites/index", "site"],
  ["料理", "/cooking/pages/list/index", "cooking"],
  ["怪物", "/monsters/pages/list/index", "monster"],
];
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  viewport: { width: 393, height: 852 },
  device: "iPhone 16",
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
  status: "running",
};
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }
  const file = path.resolve(
    product,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (
    !file.startsWith(product + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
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

async function settle(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

const entries = (page, domain) =>
  visible(page.locator(`[role="listitem"][data-${domain}-id]`));
const searchInput = (page) =>
  visible(page.locator('input:not([type="hidden"]):not([type="checkbox"])'));
async function entryIds(page, domain) {
  return entries(page, domain).evaluateAll(
    (elements, key) =>
      elements.map((element) => element.getAttribute(`data-${key}-id`)).sort(),
    domain,
  );
}
async function readPreferences(page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key))?.data,
    storageKey,
  );
}
async function assertGlobalOnly(page, expected) {
  const saved = await readPreferences(page);
  assert.equal(saved.schemaVersion, 19);
  assert.equal(saved.dryingRackIndoors, globalFixture.dryingRackIndoors);
  for (const key of queryKeys) {
    assert(!Object.hasOwn(saved, key), `Query ${key} must never be persisted`);
  }
  if (expected) {
    assert.deepEqual(
      saved,
      expected,
      "List queries must not change persistent global preferences",
    );
  }
  return saved;
}
async function openCategory(page, base, name, domain) {
  await page.goto(base + "#/pages/catalogue/index");
  await visible(
    page.getByLabel("打开" + name + "图鉴", { exact: true }),
  ).click();
  await entries(page, domain).first().waitFor();
  await settle(page);
}
async function assertFresh(page, domain, expectedIds, expectedSort) {
  await entries(page, domain).first().waitFor();
  await page.waitForFunction(
    ({ key, ids }) => {
      const actual = [
        ...document.querySelectorAll(`[role="listitem"][data-${key}-id]`),
      ]
        .filter((element) => element.getBoundingClientRect().height > 0)
        .map((element) => element.getAttribute(`data-${key}-id`))
        .sort();
      return JSON.stringify(actual) === JSON.stringify(ids);
    },
    { key: domain, ids: expectedIds },
  );
  assert.equal(
    await searchInput(page).inputValue(),
    "",
    "Entering a list starts with empty search",
  );
  if (expectedSort) {
    assert.equal(
      await sortMode(sortControl(page, expectedSort.label)),
      expectedSort.text,
    );
  }
  assert.equal(
    await visible(
      page.locator('[aria-label^="收起"][aria-label$="筛选"]'),
    ).count(),
    0,
  );
}
async function returnToList(page, domain, listRoute) {
  // The URL changes before Taro finishes hiding the departing list. Wait for
  // that real transition, otherwise its own Back button can still be selected.
  await entries(page, domain).first().waitFor({ state: "hidden" });
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction(
    (value) => location.hash.slice(1) === value,
    listRoute,
  );
}
async function freshJourneys(page, base, name, listRoute, domain) {
  const baselineIds = await entryIds(page, domain);
  const scrolling = visible(page.locator(".taro_page"))
    .filter({ has: page.locator(`[data-${domain}-id]`) })
    .last();
  const target = entries(page, domain).nth(Math.min(8, baselineIds.length - 1));
  const targetButton = target.locator('[class*="main"]');
  await targetButton.evaluate((element) =>
    element.scrollIntoView({ block: "center" }),
  );
  await settle(page);
  await targetButton.evaluate((element) => {
    element.addEventListener(
      "click",
      () => {
        window.catalogueAuditScrollTop =
          element.closest(".taro_page")?.scrollTop;
      },
      { capture: true, once: true },
    );
  });
  await targetButton.click();
  const beforeScroll = await page.evaluate(
    () => window.catalogueAuditScrollTop,
  );
  assert.equal(typeof beforeScroll, "number");
  await returnToList(page, domain, listRoute);
  await entries(page, domain).first().waitFor();
  await page.waitForFunction(
    ({ key, top }) => {
      const list = [...document.querySelectorAll(".taro_page")].findLast(
        (element) =>
          element.getBoundingClientRect().width > 0 &&
          element.querySelector(`[data-${key}-id]`),
      );
      return list && Math.abs(list.scrollTop - top) < 5;
    },
    { key: domain, top: beforeScroll },
  );
  const afterScroll = await scrolling.evaluate((element) => element.scrollTop);
  await scrolling.evaluate((element) => element.scrollTo(0, 0));
  const first = entries(page, domain).first();
  const needle = await first.locator('[class*="fishName"]').innerText();
  const sortButton = visible(
    page.locator('taro-button-core[aria-label*="排序"]'),
  );
  const modes = catalogueSortModes[name];
  const sortable = Boolean(modes) || domain === "equipment";
  assert.equal(
    await sortButton.count(),
    sortable ? 1 : 0,
    `${name} sort control`,
  );
  const expectedSort = sortable
    ? {
        label: (await sortButton.getAttribute("aria-label")).split("：")[0],
        text: await sortMode(sortButton),
      }
    : null;
  const before = await assertGlobalOnly(page);
  const sortCycle = expectedSort ? await readSortCycle(sortButton) : [];
  if (modes) {
    assert.deepEqual(sortCycle, modes, `${name} exact sort modes`);
  }
  if (expectedSort) {
    await sortButton.click();
    assert.equal(await sortMode(sortButton), sortCycle[1]);
  }
  await searchInput(page).fill(needle);
  await entries(page, domain).first().waitFor();
  assert.equal(await searchInput(page).inputValue(), needle);
  await assertGlobalOnly(page, before);
  await entries(page, domain).first().locator('[class*="main"]').click();
  await page.waitForFunction(
    (value) => location.hash.slice(1) !== value,
    listRoute,
  );
  await returnToList(page, domain, listRoute);
  await entries(page, domain).first().waitFor();
  assert.equal(
    await searchInput(page).inputValue(),
    needle,
    "Detail return preserves search",
  );
  if (expectedSort) {
    assert.equal(
      await sortMode(sortButton),
      sortCycle[1],
      "Detail return preserves selected sort",
    );
  }
  await assertGlobalOnly(page, before);

  await searchInput(page).fill(needle);
  await openCategory(page, base, name, domain);
  await assertFresh(page, domain, baselineIds, expectedSort);
  await searchInput(page).fill(needle);
  await page.reload();
  await assertFresh(page, domain, baselineIds, expectedSort);
  await assertGlobalOnly(page, before);
  return {
    defaultCount: baselineIds.length,
    detailReturnPreserved: true,
    scroll: { before: beforeScroll, after: afterScroll },
    catalogueReentryCleared: true,
    reloadCleared: true,
    sortReset: !!expectedSort,
    sortCycle,
    globalsPreserved: true,
  };
}

async function inspectHeader(page, domain, name) {
  const toolbar = visible(page.locator("[data-catalogue-results]")).first();
  const count = toolbar.locator("[data-planning-result-count]");
  await count.waitFor();
  const text = await count.innerText();
  assert.match(text, /^共 [1-9][\d,]* 条结果$/);
  const total = Number(text.match(/[\d,]+/)[0].replaceAll(",", ""));
  assert(total >= (await entries(page, domain).count()));
  const sort = toolbar.locator('[aria-label*="排序"]');
  if (await sort.count()) {
    const [countBox, sortBox] = await Promise.all([
      count.boundingBox(),
      sort.boundingBox(),
    ]);
    assert(sortBox.x > countBox.x + countBox.width);
    assert(
      Math.abs(
        sortBox.y + sortBox.height / 2 - countBox.y - countBox.height / 2,
      ) < 3,
    );
  }
  assert.equal(await visible(page.getByLabel(/切换为.*展示/)).count(), 0);
  assert.equal(
    await visible(
      page.getByText(
        /^全部(?:鱼类|作物|种子|料理|花卉|树木|灌木|采集品|怪物|装备|饰品|设备|动物|畜产品|工匠物品|花蜜)$/,
      ),
    )
      .filter({ hasNot: page.locator("input") })
      .evaluateAll(
        (nodes) =>
          nodes.filter(
            (node) =>
              node.getAttribute("role") === "heading" ||
              node.closest('[class*="sectionTitle"]'),
          ).length,
      ),
    0,
  );
  const pageFits = await page.evaluate(
    () => document.documentElement.scrollWidth <= innerWidth,
  );
  assert(pageFits, "The list must not overflow horizontally");
  const trigger = visible(
    page.locator('taro-button-core[id^="catalogue-condition-"]'),
  ).first();
  if (
    [
      "树",
      "灌木",
      "花蜜",
      "装备",
      "饰品",
      "工匠物品",
      "设备",
      "动物",
      "畜产品",
    ].includes(name)
  ) {
    assert.equal(
      await trigger.count(),
      0,
      `${name} has only the original source`,
    );
    return {
      total,
      sortAligned: (await sort.count()) > 0,
      stagedFilters: false,
      pageFits,
    };
  }
  await trigger.waitFor();
  assert.equal(await trigger.getAttribute("aria-label"), "其他筛选");
  const selector = await trigger.getAttribute("id");
  await trigger.click();
  const panel = visible(page.locator(`#${selector}-panel`));
  await panel.waitFor();
  assert.equal(await panel.locator('[data-planning-option="V"]').count(), 0);
  const actions = await Promise.all(
    ["重置", "取消", "应用"].map((label) =>
      panel.getByText(label, { exact: true }).boundingBox(),
    ),
  );
  assert(
    actions.every(
      (box) =>
        box &&
        box.y >= 0 &&
        box.y + box.height <= page.viewportSize().height + 1,
    ),
  );
  await panel.getByText("取消", { exact: true }).click();
  await panel.waitFor({ state: "hidden" });
  return {
    total,
    sortAligned: (await sort.count()) > 0,
    stagedFilters: true,
    pageFits,
  };
}

async function main() {
  const port = await listenHttp(server, { startPort: 22900 });
  const base = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
  });
  report.chrome = browser.version();
  const context = await browser.newContext({
    ...devices["iPhone 16"],
    viewport: report.viewport,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  await page.addInitScript(
    ({ key, fixture, fields }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(
          key,
          JSON.stringify({
            data: {
              ...fixture,
              ...Object.fromEntries(
                fields.map((field) => [field, { search: "must-not-restore" }]),
              ),
            },
          }),
        );
      }
      window.__listUiNavigations = [];
      const push = history.pushState;
      history.pushState = function (...args) {
        const result = push.apply(this, args);
        window.__listUiNavigations.push({ type: "push", hash: location.hash });
        return result;
      };
      addEventListener("hashchange", () =>
        window.__listUiNavigations.push({ type: "hash", hash: location.hash }),
      );
    },
    { key: storageKey, fixture: globalFixture, fields: queryKeys },
  );
  try {
    for (const [name, listRoute, domain] of lists) {
      await page.goto(base + "#" + listRoute);
      const rows = visible(
        page.locator(`[role="listitem"][data-${domain}-id]`),
      );
      await rows.first().waitFor();
      await settle(page);
      const identity = await rows.first().getAttribute(`data-${domain}-id`);
      const row = () =>
        visible(
          page.locator(
            `[role="listitem"][data-${domain}-id=${JSON.stringify(identity)}]`,
          ),
        );
      const initialRoute = route(page);
      const header = await inspectHeader(page, domain, name);
      const seasonChips = await rows
        .locator("[data-season]")
        .evaluateAll((elements) =>
          elements.map((element) => ({
            id: element.getAttribute("data-season"),
            text: element.textContent,
            color: getComputedStyle(element).backgroundColor,
          })),
        );
      const seasonColors = {
        spring: "rgb(63, 122, 66)",
        summer: "rgb(198, 63, 77)",
        fall: "rgb(158, 98, 10)",
        winter: "rgb(40, 111, 159)",
      };
      for (const chip of seasonChips) {
        assert.match(chip.text, /^[春夏秋冬]$/);
        assert.equal(chip.color, seasonColors[chip.id]);
      }
      if (domain === "crop") {
        assert.equal(await sortControl(page, "作物结果排序").count(), 1);
        assert.equal(
          await visible(page.getByLabel("规划设置", { exact: true })).count(),
          1,
        );
        assert.equal(
          await visible(page.getByLabel("其他筛选", { exact: true })).count(),
          1,
        );
      }
      const pin = row().getByLabel(/^置顶/);
      let pinChecked = false;
      if (await pin.count()) {
        const pinLabel = await pin.getAttribute("aria-label");
        const before = await page.evaluate(
          () => window.__listUiNavigations.length,
        );
        await pin.click();
        await row()
          .getByLabel(pinLabel.replace(/^置顶/, "取消置顶"), { exact: true })
          .waitFor();
        await settle(page);
        assert.equal(route(page), initialRoute, "Pin must not navigate");
        assert.equal(
          await page.evaluate(() => window.__listUiNavigations.length),
          before,
        );
        assert.equal(
          await row().count(),
          1,
          "Pin must not duplicate the record",
        );
        await row()
          .getByLabel(pinLabel.replace(/^置顶/, "取消置顶"), { exact: true })
          .click();
        await row().getByLabel(pinLabel, { exact: true }).waitFor();
        pinChecked = true;
      }
      let detailRoute;
      const targets = ["name", "metric", "blank", "footer"];
      if (await row().locator('[class*="iconFrame"]').count()) {
        targets.unshift("icon");
      }
      const hits = [];
      for (const target of targets) {
        await row().scrollIntoViewIfNeeded();
        await settle(page);
        const before = await page.evaluate(
          () => window.__listUiNavigations.length,
        );
        if (target === "blank") {
          const box = await row().boundingBox();
          assert(box);
          await page.mouse.click(box.x + box.width / 2, box.y + 4);
        } else {
          const selector =
            target === "icon"
              ? '[class*="iconFrame"]'
              : target === "name"
                ? '[class*="fishName"]'
                : target === "footer"
                  ? '[class*="footer"]'
                  : '[aria-label^="售价 "], [class*="price"], [data-content-pack], [class*="navigation"]';
          let hit = row().locator(selector).first();
          // A vanilla equipment card can legitimately have no price or Mod
          // badge. Its right-hand empty area still belongs to the whole card.
          if (target === "metric" && !(await hit.count())) {
            hit = row().locator('[class*="end"]').first();
            const box = await hit.boundingBox();
            assert(box);
            await page.mouse.click(
              box.x + box.width / 2,
              box.y + box.height - 4,
            );
          } else {
            await hit.waitFor();
            // Native image/text children may deliberately pass pointer events to
            // their card button. Tap their painted coordinates as a user does.
            const box = await hit.boundingBox();
            assert(box);
            await page.mouse.click(
              box.x + box.width / 2,
              box.y + box.height / 2,
            );
          }
        }
        await page.waitForFunction(
          (previous) => location.hash.slice(1) !== previous,
          initialRoute,
        );
        await settle(page);
        const actualDetailRoute = route(page);
        detailRoute ??= actualDetailRoute;
        assert.equal(
          actualDetailRoute,
          detailRoute,
          `${name} ${target} opens the same entity`,
        );
        const navigation = await page.evaluate(
          (start) => window.__listUiNavigations.slice(start),
          before,
        );
        const pushes = navigation.filter((event) => event.type === "push");
        assert.equal(
          (pushes.length
            ? pushes
            : navigation.filter((event) => event.type === "hash")
          ).length,
          1,
          `${name} ${target} navigates once`,
        );
        assert(
          new URLSearchParams(actualDetailRoute.split("?")[1]).get("id"),
          "Detail navigation retains an explicit entity identity",
        );
        hits.push({ target, detailRoute: actualDetailRoute, navigations: 1 });
        await returnToList(page, domain, initialRoute);
        await row().waitFor();
      }
      const freshEntry = await freshJourneys(
        page,
        base,
        name,
        initialRoute,
        domain,
      );
      report.checks.push({
        name,
        status: "passed",
        result: { nativeId: identity, header, pinChecked, hits, freshEntry },
      });
    }

    await page.goto(base + "#/pages/settings/index");
    await visible(page.getByLabel("耕种5级职业", { exact: true })).waitFor();
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
        "utf8",
      ),
    );
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    await selectMods(page, packs, ["AM"]);
    await openCategory(page, base, "鱼类", "fish");
    await inspectHeader(page, "fish", "鱼类");
    await page.goto(base + "#/pages/settings/index");
    await selectMods(page, packs, ["SVE"]);
    await openCategory(page, base, "作物", "crop");
    const sveBaseline = await entryIds(page, "crop");
    await visible(page.getByLabel("其他筛选", { exact: true })).click();
    const panel = visible(page.locator("#catalogue-condition-crops-panel"));
    await panel.locator('[data-planning-option="SVE"]').click();
    assert.deepEqual(
      await entryIds(page, "crop"),
      sveBaseline,
      "Draft does not change results",
    );
    await panel.getByText("应用", { exact: true }).click();
    await panel.waitFor({ state: "hidden" });
    await entries(page, "crop")
      .filter({ has: page.locator('[data-content-pack="SVE"]') })
      .first()
      .waitFor();
    const filteredCount = await entries(page, "crop").count();
    assert(filteredCount > 0 && filteredCount < sveBaseline.length);
    const modPin = entries(page, "crop").first().getByLabel(/^置顶/);
    const modId = await entries(page, "crop")
      .first()
      .getAttribute("data-crop-id");
    await modPin.click();
    await page.waitForFunction(
      ({ key, id }) =>
        JSON.parse(localStorage.getItem(key))?.data.pinnedIds.includes(id),
      { key: storageKey, id: "(O)" + modId },
    );
    const withPin = await assertGlobalOnly(page);
    assert(withPin.pinnedIds.includes("(O)" + modId));
    await entries(page, "crop").first().locator('[class*="main"]').click();
    await page.waitForFunction(() =>
      location.hash.includes("/crop/pages/crop/index"),
    );
    await returnToList(page, "crop", "/crop/pages/crops/index");
    await entries(page, "crop").first().waitFor();
    assert.equal(
      await entries(page, "crop").count(),
      filteredCount,
      "Detail return retains source filter",
    );
    const modRow = entries(page, "crop").first();
    const nameLine = modRow.locator('[class*="nameLine"]');
    assert.equal(
      await nameLine.locator('[data-content-pack="SVE"]').count(),
      1,
      "Mod badge immediately follows name",
    );
    await page.reload();
    await assertFresh(page, "crop", sveBaseline);
    await assertGlobalOnly(page, withPin);
    report.checks.push({
      name: "SVE详情返回保留来源与刷新清空",
      status: "passed",
      result: {
        filteredCount,
        defaultCount: sveBaseline.length,
        pinnedId: "(O)" + modId,
        noQueriesOnDisk: true,
        unrelatedFishModKeepsSourcesHidden: true,
      },
    });

    await page.goto(base + "#/pages/settings/index");
    await visible(page.getByLabel("耕种5级职业", { exact: true })).waitFor();
    await selectMods(page, packs, ["RSV"]);
    await openCategory(page, base, "鱼类", "fish");
    const eligible = catalogue.profiles.modded.fish.find(
      (item) =>
        item.contentPack === "RSV" &&
        item.prices[0].some(
          (value, index) => value !== item.riveraPrices[0][index],
        ),
    );
    assert(eligible);
    await searchInput(page).fill(eligible.name);
    const eventRow = entries(page, "fish")
      .filter({ has: page.locator(`[data-price-event="rivera"]`) })
      .first();
    await eventRow.waitFor();
    assert.equal(
      await eventRow.locator('[data-price-event="rivera"]').innerText(),
      "里维拉",
    );
    await eventRow.locator('[class*="main"]').click();
    await visible(page.getByLabel("售价职业状态", { exact: true })).waitFor();
    assert.equal(
      await visible(page.getByLabel("里维拉：已选择", { exact: true })).count(),
      1,
    );
    assert.equal(
      await visible(page.getByText("里维拉事件", { exact: true })).count(),
      0,
    );
    await page.goto(base + "#/pages/fish/index?id=128");
    await visible(page.getByLabel("售价职业状态", { exact: true })).waitFor();
    assert.equal(
      await visible(page.getByLabel("里维拉：已选择", { exact: true })).count(),
      0,
    );
    report.checks.push({
      name: "里维拉只标识实际受影响鱼价",
      status: "passed",
      result: { eligibleId: eligible.id, unaffectedId: "128" },
    });

    const hero = async (url) => {
      await page.goto(base + "#" + url);
      const icon = visible(
        page.locator('[class*="heroIcon"] taro-image-core'),
      ).first();
      await icon.waitFor();
      const box = await icon.boundingBox();
      assert(box);
      const sprite = icon.locator("img");
      await sprite.waitFor();
      await sprite.evaluate((element) => {
        if (element.complete && element.naturalWidth > 0) {
          return;
        }
        return new Promise((resolve, reject) => {
          element.addEventListener("load", resolve, { once: true });
          element.addEventListener("error", reject, { once: true });
        });
      });
      const painted = await sprite.boundingBox();
      assert(painted);
      assert(
        Math.abs(painted.width - box.width) < 1 &&
          Math.abs(painted.height - box.height) < 1,
        "The rendered sprite must fill its declared compact size",
      );
      return {
        width: box.width,
        height: box.height,
        spriteWidth: painted.width,
        spriteHeight: painted.height,
      };
    };
    const cropHero = await hero("/crop/pages/crop/index?id=454");
    const fishHero = await hero("/pages/fish/index?id=130");
    assert(fishHero.width >= 43.5 && fishHero.width <= 44.5);
    assert(
      fishHero.width <= cropHero.width && fishHero.height <= cropHero.height,
    );
    for (const id of ["(TR)MagicQuiver", "(TR)FairyBox"]) {
      await page.goto(
        base + "#/equipment/pages/item/index?id=" + encodeURIComponent(id),
      );
      await visible(page.getByText("重铸效果", { exact: true })).waitFor();
      assert.equal(
        await visible(page.getByLabel("表格滑动提示", { exact: true })).count(),
        0,
      );
      assert.equal(
        await visible(
          page.getByText("左右滑动查看完整表格", { exact: true }),
        ).count(),
        0,
      );
    }
    report.checks.push({
      name: "鱼类图标与饰品提示",
      status: "passed",
      result: { cropHero, fishHero, trinketHintsRemoved: true },
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    report.route = route(page);
    report.visibleText = (await page.locator("body").innerText()).slice(
      0,
      2500,
    );
    process.exitCode = 1;
  } finally {
    report.completedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
    await context.close();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  console.log(JSON.stringify(report, null, 2));
}
void main();
