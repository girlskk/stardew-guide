/* Actual independent H5 device journeys at the approved iPhone 16 dimensions. */
"use strict";
const { h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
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

const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const {
  selectCatalogueChoice,
} = require("../helpers/mobile-catalogue-controls.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
  options[process.argv[index]] = process.argv[index + 1];
}
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const facts = JSON.parse(
  fs.readFileSync(
    path.join(root, ".build/mobile/inputs/current/data/devices.json"),
    "utf8",
  ),
);
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  viewport: { width: 393, height: 852 },
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
  status: "running",
};
const visible = (locator) => locator.filter({ visible: true });
const retained = options["--resume"]
  ? JSON.parse(fs.readFileSync(options["--resume"], "utf8"))
  : null;
const rows = (page) =>
  visible(page.locator('[role="listitem"][data-device-id]'));
const entry = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-device-id=' + JSON.stringify(id) + "]",
    ),
  );
let failDevices = false;
const requests = [];
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  requests.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (failDevices && url.pathname === h5DataRequest("devices.json")) {
    response.writeHead(503);
    response.end("Expected isolated loading failure");
    return;
  }
  const file = path.resolve(
    product,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (!file.startsWith(product + path.sep) || !fs.existsSync(file)) {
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
async function check(name, action) {
  const previous = retained?.checks.find(
    (check) => check.name === name && check.status === "passed",
  );
  if (previous) {
    report.checks.push({ ...previous, retainedFrom: retained.runId });
    return;
  }
  const result = await action();
  report.checks.push({ name, status: "passed", result });
}
async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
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
  try {
    await check("cold-directory-and-native-device-list", async () => {
      await page.goto(base);
      await visible(page.getByLabel("打开设备图鉴", { exact: true })).waitFor();
      assert(!requests.includes(h5DataRequest("devices.json")));
      await visible(page.getByLabel("打开设备图鉴", { exact: true })).click();
      await rows(page).first().waitFor();
      assert.equal(
        await rows(page).count(),
        facts.profiles.vanilla.devices.length,
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll("[data-device-id] img")].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
      assert(await rows(page).first().locator('[class*="footer"]').count());
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      return {
        devices: await rows(page).count(),
        lazyRequests: requests.filter(
          (value) => value === h5DataRequest("devices.json"),
        ).length,
      };
    });
    await check(
      "native-recipe-unlock-filter-and-fixed-name-order",
      async () => {
        const label = "配方解锁职业";
        assert.equal(await page.getByLabel("设备结果排序").count(), 0);
        assert.equal(await page.getByLabel("设备类型").count(), 0);
        const vanilla = facts.profiles.vanilla.devices;
        const expectedOrder = vanilla.toSorted(
          (a, b) =>
            a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id),
        );
        const readIds = () =>
          rows(page).evaluateAll((cards) =>
            cards.map((card) => card.getAttribute("data-device-id")),
          );
        assert.deepEqual(
          await readIds(),
          expectedOrder.map(({ id }) => id),
        );

        await selectCatalogueChoice(page, label, "耕种");
        await entry(page, "(BC)12").waitFor();
        assert.deepEqual(
          await readIds(),
          expectedOrder
            .filter(({ recipes }) =>
              recipes.some(({ unlockSkill }) => unlockSkill === "farming"),
            )
            .map(({ id }) => id),
        );
        await selectCatalogueChoice(page, label, "其他");
        await entry(page, "Mill").waitFor();
        assert.deepEqual(
          await readIds(),
          expectedOrder
            .filter(({ recipes }) =>
              recipes.every(({ unlockSkill }) => unlockSkill === null),
            )
            .map(({ id }) => id),
        );
        await selectCatalogueChoice(page, label, "全部职业");
        await entry(page, "(BC)12").waitFor();
        assert.deepEqual(
          await readIds(),
          expectedOrder.map(({ id }) => id),
        );
        return { farming: 8, other: 21, nameAscending: true };
      },
    );
    await check("native-crafting-building-pins-and-return", async () => {
      const keg = entry(page, "(BC)12");
      await keg.getByLabel("置顶小桶", { exact: true }).click();
      assert(page.url().includes("/devices/pages/list/index"));
      await entry(page, "(BC)12")
        .getByLabel("查看小桶设备详情", { exact: true })
        .click();
      await visible(
        page.getByRole("region", { name: "设备核心信息" }),
      ).waitFor();
      const acquisition = visible(
        page.getByRole("list", { name: "设备获取渠道" }),
      );
      assert.match(await acquisition.innerText(), /耕种8级/);
      const recipe = visible(page.locator("[data-device-recipe-id]")).first();
      const recipeText = await recipe.innerText();
      assert.match(recipeText, /木材 × 30/);
      assert.doesNotMatch(recipeText, /耕种8级|每次制作/);
      const rulesTitle = visible(
        page.getByText("已收录加工规则", { exact: true }),
      );
      const recipeBox = await visible(page.locator("[data-device-recipe-id]"))
        .last()
        .boundingBox();
      const ruleBox = await rulesTitle.boundingBox();
      assert(recipeBox && ruleBox && ruleBox.y > recipeBox.y);
      const processing = await visible(
        page.locator("[data-device-rule-id]"),
      ).allTextContents();
      assert(processing.some((text) => text.includes("作物-水果")));
      assert(processing.some((text) => text.includes("作物-蔬菜")));
      assert(
        processing.every(
          (text) =>
            !text.includes("包含原料、品质或环境") &&
            !text.includes("依原料类别或设备触发条件"),
        ),
      );
      await visible(page.getByLabel("返回上页", { exact: true })).click();
      await entry(page, "Mill")
        .getByLabel("查看磨坊设备详情", { exact: true })
        .click();
      await visible(
        page.getByRole("region", { name: "设备核心信息" }),
      ).waitFor();
      assert(
        (await visible(page.getByText("2,500 g", { exact: true })).count()) > 0,
      );
      await visible(page.getByLabel("返回上页", { exact: true })).click();
      return { crafting: true, construction: true, qualifiedPin: true };
    });
    await check("shop-recipes-and-separate-equipment-rewards", async () => {
      for (const [id, shop, reward] of [
        ["(BC)Dehydrator", "皮埃尔杂货店", "农场蘑菇洞赠送"],
        ["(BC)FishSmoker", "威利的鱼店", "河边农场初始设备"],
      ]) {
        await page.goto(
          base + "#/devices/pages/item/index?id=" + encodeURIComponent(id),
        );
        const acquisition = visible(
          page.getByRole("list", { name: "设备获取渠道" }),
        );
        await acquisition.waitFor();
        const acquisitionText = await acquisition.innerText();
        assert.equal(acquisitionText.split(shop).length, 2);
        assert.equal(acquisitionText.split("10,000 g").length, 2);
        assert(acquisitionText.includes(reward));
        assert.doesNotMatch(acquisitionText, /获取条件/);
        const recipe = visible(page.locator("[data-device-recipe-id]")).first();
        assert(!(await recipe.innerText()).includes(shop));
      }
      return { devices: 2 };
    });
    await check("native-output-delegates-are-readable-rules", async () => {
      const evidence = [];
      for (const [id, words] of [
        [
          "(BC)127",
          ["生日人物最爱的礼物", "钻石", "铱锭", "万象晶球", "金锭", "等概率"],
        ],
        ["(BC)265", ["总售价最高", "铜锭 ×2", "不会返还全部材料"]],
        ["(BC)20", ["煤炭 ×1–3", "木材 ×1–3"]],
        ["(BC)19", ["松露 ×1", "松露油"]],
        ["(BC)24", ["蛋黄酱（金星）", "蛋黄酱（同投入品质） ×10"]],
        ["(BC)16", ["奶酪（金星）"]],
        ["(BC)FishSmoker", ["熏鱼（同投入品质）"]],
      ]) {
        await page.goto(
          base + "#/devices/pages/item/index?id=" + encodeURIComponent(id),
        );
        const rules = visible(page.locator("[data-device-rule-id]"));
        await rules.first().waitFor();
        const text = (await rules.allTextContents()).join("\n");
        for (const word of words) {
          assert(text.includes(word), `${id} missing ${word}`);
        }
        assert(!text.includes("依原料与生产条件变化"));
        if (id === "(BC)19" || id === "(BC)24") {
          assert.equal(
            await visible(
              page.getByText("运行与使用", { exact: true }),
            ).count(),
            0,
          );
        }
        evidence.push({ id, rules: await rules.count() });
      }
      return evidence;
    });
    await check("coffee-morning-and-bee-house-season-rules", async () => {
      await page.goto(
        base + "#/devices/pages/item/index?id=" + encodeURIComponent("(BC)246"),
      );
      await visible(
        page.locator('[data-device-detail-id="(BC)246"]'),
      ).waitFor();
      const coffeeRule = visible(page.locator("[data-device-rule-id]")).first();
      await coffeeRule.waitFor();
      const coffeeText = await coffeeRule.innerText();
      assert.match(coffeeText, /每天早上自动产出 1 杯咖啡/);
      assert.doesNotMatch(coffeeText, /0 分钟/);

      await page.goto(
        base + "#/devices/pages/item/index?id=" + encodeURIComponent("(BC)10"),
      );
      await visible(page.locator('[data-device-detail-id="(BC)10"]')).waitFor();
      const beeRule = visible(page.locator("[data-device-rule-id]")).first();
      await beeRule.waitFor();
      const beeText = await beeRule.innerText();
      assert.match(beeText, /室内、冬季不产生蜂蜜/);
      assert.match(beeText, /4 天/);
      assert.doesNotMatch(beeText, /不满足/);
      assert.equal(
        await visible(page.getByText("运行与使用", { exact: true })).count(),
        0,
      );
      await page.goto(
        base +
          "#/devices/pages/item/index?id=" +
          encodeURIComponent("(BC)Anvil"),
      );
      await visible(
        page.locator('[data-device-detail-id="(BC)Anvil"]'),
      ).waitFor();
      const anvilRule = visible(page.locator("[data-device-rule-id]")).first();
      await anvilRule.waitFor();
      const anvilText = await anvilRule.innerText();
      assert.equal(anvilText.match(/\b10 分钟/g)?.length, 1);
      assert.doesNotMatch(anvilText, /\b0 分钟/);
      return { coffeeText, beeText, anvilText };
    });
    await check("mushroom-log-weather-yields-and-tree-rules", async () => {
      await page.goto(
        base +
          "#/devices/pages/item/index?id=" +
          encodeURIComponent("(BC)MushroomLog"),
      );
      const rule = visible(page.locator("[data-device-rule-id]")).first();
      await rule.waitFor();
      const text = await rule.innerText();
      for (const word of [
        "通常每 4 天一批",
        "每遇一个当地雨天额外推进 1 天",
        "7×7",
        "至少有 10 棵树",
        "成熟树候选",
        "带苔藓",
      ]) {
        assert(text.includes(word), word);
      }
      return { weather: true, quantity: true, species: true, quality: true };
    });
    await check("quality-steps-and-shared-processing-time", async () => {
      await page.goto(
        base + "#/devices/pages/item/index?id=" + encodeURIComponent("(BC)17"),
      );
      const rule = visible(page.locator("[data-device-rule-id]")).first();
      await rule.waitFor();
      const steps = await rule
        .locator("[data-device-rule-step-id]")
        .allTextContents();
      assert.deepEqual(steps, [
        "动物毛（普通） ×1 → 布料 ×1",
        "动物毛（银星） ×1 → 布料（15% 概率，数量 ×2，其余 ×1）",
        "动物毛（金星） ×1 → 布料（50% 概率，数量 ×2，其余 ×1）",
        "动物毛（铱星） ×1 → 布料（100% 概率，数量 ×2）",
      ]);
      assert.equal(
        await rule.getByText("240 分钟", { exact: true }).count(),
        1,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.goto(
        base + "#/devices/pages/item/index?id=" + encodeURIComponent("(BC)90"),
      );
      const boneRule = visible(page.locator("[data-device-rule-id]")).first();
      await boneRule.waitFor();
      const boneSteps = await boneRule
        .locator("[data-device-rule-step-id]")
        .allTextContents();
      assert.equal(boneSteps.length, 4);
      for (const step of boneSteps) {
        assert(step.includes("10% 概率，数量 ×2"));
      }
      assert(boneSteps.some((step) => step.includes("其余 ×3")));
      return {
        loomRows: steps,
        sharedMinutes: 240,
        boneOutputs: boneSteps.length,
      };
    });
    await check("artisan-to-device-and-back", async () => {
      await page.goto(
        base + "#/artisan/pages/item/index?id=" + encodeURIComponent("(O)340"),
      );
      await visible(page.getByLabel("查看蜂房设备详情", { exact: true }))
        .first()
        .waitFor();
      await visible(page.getByLabel("查看蜂房设备详情", { exact: true }))
        .first()
        .click();
      await visible(
        page.getByRole("region", { name: "设备核心信息" }),
      ).waitFor();
      assert.equal(
        await visible(page.locator("[data-device-detail-id]")).getAttribute(
          "data-device-detail-id",
        ),
        "(BC)10",
      );
      await visible(
        page.getByLabel("查看蜂蜜工匠物品详情", { exact: true }),
      ).click();
      await visible(page.locator("[data-artisan-id]")).first().waitFor();
      return { device: "(BC)10", product: "(O)340" };
    });
    await check(
      "local-native-recipe-switches-and-useful-operation-facts",
      async () => {
        const packs = facts.profiles.modded.contentPacks.filter(
          (pack) => pack.id !== "V",
        );
        await page.goto(base + "#/pages/settings/index");
        await selectSettingsMods(page, packs, ["SVE"]);
        const saved = () =>
          page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
                .data,
          );
        const globalBefore = await saved();
        await page.goto(
          base +
            "#/devices/pages/item/index?id=" +
            encodeURIComponent("(BC)12"),
        );
        const susan = visible(page.getByLabel("苏珊制作技巧", { exact: true }));
        const balanced = visible(
          page.getByLabel("SVE平衡工艺品", { exact: true }),
        );
        await susan.waitFor();
        assert(
          !(await page.locator("[data-device-detail-id]").innerText()).includes(
            "制作材料：",
          ),
        );
        const checks = [];
        for (const [s, b, wood] of [
          [false, false, 30],
          [true, false, 20],
          [true, true, 30],
          [false, true, 65],
        ]) {
          if ((await susan.getAttribute("aria-pressed")) !== String(s)) {
            await susan.click();
          }
          if ((await balanced.getAttribute("aria-pressed")) !== String(b)) {
            await balanced.click();
          }
          const recipe = visible(page.locator("[data-device-recipe-id]"));
          assert.equal(await recipe.count(), 1);
          assert((await recipe.innerText()).includes("木材 × " + wood));
          checks.push({ susan: s, balanced: b, wood });
        }
        const title = visible(page.getByText("制作配方", { exact: true }));
        const bounds = await title.boundingBox();
        const sBounds = await susan.boundingBox();
        const bBounds = await balanced.boundingBox();
        assert(
          Math.abs(
            bounds.y + bounds.height / 2 - sBounds.y - sBounds.height / 2,
          ) < 2,
        );
        assert(bBounds.x > sBounds.x && sBounds.x > bounds.x);
        assert.equal(
          await visible(page.getByText("操作方式", { exact: true })).count(),
          0,
        );
        await visible(
          page.getByLabel("查看果酒工匠物品详情", { exact: true }),
        ).click();
        await visible(page.locator("[data-artisan-id]")).waitFor();
        await visible(page.getByLabel("返回上页", { exact: true })).click();
        await balanced.waitFor();
        assert.equal(await balanced.getAttribute("aria-pressed"), "true");
        assert.deepEqual(
          (await saved()).artisanEvents,
          globalBefore.artisanEvents,
        );
        assert.deepEqual(
          (await saved()).selectedMods,
          globalBefore.selectedMods,
        );
        await page.goto(
          base +
            "#/devices/pages/item/index?id=" +
            encodeURIComponent("(BC)10"),
        );
        await visible(
          page.locator("[data-device-detail-id='(BC)10']"),
        ).waitFor();
        assert.equal(
          await visible(
            page.getByLabel("苏珊制作技巧", { exact: true }),
          ).count(),
          0,
        );
        assert.equal(
          await visible(
            page.getByLabel("SVE平衡工艺品", { exact: true }),
          ).getAttribute("aria-pressed"),
          "false",
        );
        await page.goto(base + "#/devices/pages/item/index?id=Mill");
        await visible(page.getByText("投料与收取", { exact: true })).waitFor();
        await visible(
          page.getByText(
            "将原料放入左侧投料箱，次日从右侧成品箱收取；可整批投料。",
            { exact: true },
          ),
        ).waitFor();
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        return {
          cases: checks,
          localOnly: true,
          historyRestored: true,
          millInstructionsPreserved: true,
        };
      },
    );
    await check("source-switch-transient-query-and-hidden-pins", async () => {
      await page.goto(base + "#/pages/settings/index");
      const packs = facts.profiles.modded.contentPacks.filter(
        (pack) => pack.id !== "V",
      );
      await selectSettingsMods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await page.goto(base + "#/devices/pages/list/index");
      await rows(page).first().waitFor();
      assert.equal(
        await rows(page).count(),
        facts.profiles.modded.devices.length,
      );
      for (const [id, words] of [
        ["(BC)24", ["大蒜蛋黄酱（金星）", "大鸡蛋", "鸡蛋", " ＋ "]],
        [
          "(BC)17",
          ["虚空山羊毛（银星）", "7.5% 概率", "25% 概率", "棉铃（铱星） ×3"],
        ],
        ["(BC)DN.SnS_oldfashionedfermenter", ["橙子姜汁啤酒"]],
        ["(BC)Cornucopia_VinegarKeg", ["醋"]],
        ["(BC)Cornucopia_DeluxeSmoker", ["熏鱼（同投入品质）"]],
        [
          "(BC)Cornucopia_YogurtJar",
          ["原味酸奶（铱星） ×1", "原味酸奶（金星） ×1", "原味酸奶（银星） ×1"],
        ],
      ]) {
        await page.goto(
          base + "#/devices/pages/item/index?id=" + encodeURIComponent(id),
        );
        const rules = visible(page.locator("[data-device-rule-id]"));
        await rules.first().waitFor();
        const text = (await rules.allTextContents()).join("\n");
        for (const word of words) {
          assert(text.includes(word), `${id} missing ${word}`);
        }
        if (
          id !== "(BC)Cornucopia_YogurtJar" &&
          id !== "(BC)Cornucopia_DeluxeSmoker"
        ) {
          assert.equal(
            await visible(
              page.getByText("运行与使用", { exact: true }),
            ).count(),
            0,
          );
        }
        if (id === "(BC)DN.SnS_oldfashionedfermenter") {
          await visible(
            page.getByText("每批额外耗材", { exact: true }),
          ).waitFor();
          await visible(page.getByText("姜 × 1", { exact: true })).waitFor();
        }
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      await page.goto(base + "#/devices/pages/list/index");
      await rows(page).first().waitFor();
      const mod = facts.profiles.modded.devices.find(
        (device) => device.contentPack !== "V",
      );
      await entry(page, mod.id)
        .getByLabel("置顶" + mod.name, { exact: true })
        .click();
      await visible(page.getByLabel("搜索设备", { exact: true }))
        .locator("input")
        .fill(mod.name);
      assert(await entry(page, mod.id).count());
      await page.reload();
      await entry(page, mod.id).waitFor();
      assert.equal(
        await visible(page.getByLabel("搜索设备", { exact: true }))
          .locator("input")
          .inputValue(),
        "",
      );
      assert.equal(
        await rows(page).count(),
        facts.profiles.modded.devices.length,
      );
      const saved = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            .data,
      );
      assert(saved.pinnedIds.includes(mod.id));
      assert.equal(saved.schemaVersion, 19);
      assertNoStoredQueries(saved);
      await page.goto(base + "#/pages/settings/index");
      await selectSettingsMods(page, packs, []);
      await page.goto(base + "#/devices/pages/list/index");
      await visible(page.getByLabel("搜索设备", { exact: true })).waitFor();
      await visible(page.getByLabel("搜索设备", { exact: true }))
        .locator("input")
        .fill("");
      await rows(page).first().waitFor();
      assert.equal(
        await rows(page).count(),
        facts.profiles.vanilla.devices.length,
      );
      const final = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            .data,
      );
      assert(final.pinnedIds.includes(mod.id));
      return {
        modDevice: mod.id,
        fullCount: facts.profiles.modded.devices.length,
        globalPersistence: true,
        queryClearedAfterReload: true,
      };
    });
    await check("failed-lazy-request-manual-retry-and-unknown-id", async () => {
      const requestsBefore = requests.filter(
        (value) => value === h5DataRequest("devices.json"),
      ).length;
      const cold = await browser.newContext({
        ...devices["iPhone 16"],
        viewport: report.viewport,
      });
      const retry = await cold.newPage();
      retry.on("pageerror", (error) => report.errors.push(error.message));
      failDevices = true;
      await retry.goto(base + "#/devices/pages/list/index");
      await visible(
        retry.getByText("设备图鉴加载失败", { exact: true }),
      ).waitFor();
      failDevices = false;
      await visible(retry.getByText("重新加载", { exact: true })).click();
      await rows(retry).first().waitFor();
      assert.equal(
        await rows(retry).count(),
        facts.profiles.vanilla.devices.length,
      );
      assert.equal(
        requests.filter((value) => value === h5DataRequest("devices.json"))
          .length - requestsBefore,
        2,
      );
      await retry.goto(
        base +
          "#/devices/pages/item/index?id=" +
          encodeURIComponent("(BC)missing"),
      );
      await visible(
        retry.getByText("当前资料中没有这个设备", { exact: true }),
      ).waitFor();
      await cold.close();
      return { manualRetry: true, unknownId: true };
    });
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
    const output =
      options["--output"] ||
      path.join(
        root,
        ".build/mobile/h5/validation/mobile-devices-browser.json",
      );
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
