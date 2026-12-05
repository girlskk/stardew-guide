"use strict";
const {
  selectCatalogueSource,
} = require("../helpers/mobile-catalogue-controls.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
/* Actual H5 animal and animal-product journeys at the approved iPhone 16 size. */
const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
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
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  options[process.argv[i]] = process.argv[i + 1];
}
const focusedChecks = {
  "product-copy": "product-detail-food-values-without-redundant-copy",
  acquisition: "animal-acquisition-and-native-deluxe-friendship",
};
assert(!options["--focus"] || Object.hasOwn(focusedChecks, options["--focus"]));
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const artifact = path.join(root, ".build/mobile/h5/current");
const facts = JSON.parse(
  fs.readFileSync(path.join(artifact, h5DataPath("animals.json")), "utf8"),
);
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  artifactModifiedAt: fs
    .statSync(path.join(artifact, "index.html"))
    .mtime.toISOString(),
  dataModifiedAt: fs
    .statSync(path.join(artifact, h5DataPath("animals.json")))
    .mtime.toISOString(),
  viewport: { width: 393, height: 852 },
  scope:
    options["--focus"] === "product-copy"
      ? "Animal-product detail copy with preserved native prices and restoration at iPhone 16 size."
      : options["--focus"] === "acquisition"
        ? "Animal acquisition card and effective deluxe produce threshold at iPhone 16 size."
        : "Animal and animal-product H5 journeys at iPhone 16 size.",
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
  status: "running",
};
const retained = options["--resume"]
  ? JSON.parse(fs.readFileSync(options["--resume"], "utf8"))
  : null;
const visible = (locator) => locator.filter({ visible: true });
const ar = (page) => visible(page.locator('[role="listitem"][data-animal-id]'));
const pr = (page) =>
  visible(page.locator('[role="listitem"][data-animal-product-id]'));
const animal = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-animal-id=' + JSON.stringify(id) + "]",
    ),
  );
const product = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-animal-product-id=' + JSON.stringify(id) + "]",
    ),
  );
const label = (page, name) => visible(page.getByLabel(name, { exact: true }));
const detail = (page, name) =>
  visible(page.getByRole("region", { name, exact: true }));
const routes = {
  animals: "#/animals/pages/list/index",
  products: "#/animals/pages/products/index",
  settings: "#/pages/settings/index",
};
const requests = [];
let failAnimals = false;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  requests.push(url.pathname);
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (failAnimals && url.pathname === h5DataRequest("animals.json")) {
    response.writeHead(503);
    response.end("Expected isolated animal loading failure");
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
const requestCount = () =>
  requests.filter((url) => url === h5DataRequest("animals.json")).length;
async function choose(page, name, index) {
  if (name.includes("内容来源")) {
    return selectCatalogueSource(page, index);
  }
  const control = visible(page.getByLabel(name, { exact: true }));
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  if (!(await control.count())) {
    const expand = visible(page.getByLabel(/^展开.+筛选$/));
    if (await expand.count()) {
      await expand.first().click();
    }
  }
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
        ].find((node) => node.getBoundingClientRect().width > 0);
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
async function switchSetting(page, section, name, checked) {
  await setSettingsSwitch(page, section, name, checked);
}
async function quartet(page, values) {
  const table = visible(
    page.getByRole("table", { name: "售价与食用", exact: true }),
  );
  await table.waitFor();
  for (const [index, quality] of [
    "普通品质",
    "银星品质",
    "金星品质",
    "铱星品质",
  ].entries()) {
    await table
      .getByRole("cell", {
        name: `${quality}售价 ${values[index]} g`,
        exact: true,
      })
      .waitFor();
  }
}
async function assertImages(page, selector, ratio) {
  await page.waitForFunction(
    (selection) =>
      [...document.querySelectorAll(selection)].every(
        (image) => image.complete && image.naturalWidth > 0,
      ),
    selector,
  );
  const images = await visible(page.locator(selector)).evaluateAll((nodes) =>
    nodes.map((image) => ({
      native: [image.naturalWidth, image.naturalHeight],
      box: [image.clientWidth, image.clientHeight],
      mode: image.closest("taro-image-core")?.getAttribute("mode"),
      fit: getComputedStyle(image).objectFit,
    })),
  );
  assert(images.length > 0);
  if (ratio) {
    assert(
      images.every(
        (image) => image.mode === "aspectFit" || image.fit === "contain",
      ),
    );
  }
  return images;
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
    if (options["--focus"] && name !== focusedChecks[options["--focus"]]) {
      return;
    }
    const previous =
      retained?.artifact === report.artifact &&
      retained?.artifactModifiedAt === report.artifactModifiedAt &&
      retained?.dataModifiedAt === report.dataModifiedAt &&
      retained?.viewport.width === 393 &&
      retained?.viewport.height === 852 &&
      retained.checks.find(
        (item) => item.name === name && item.status === "passed",
      );
    if (previous) {
      report.checks.push({ ...previous, retainedFrom: retained.runId });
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
      console.log(JSON.stringify({ name, status: "passed" }));
    } finally {
      await context.close();
    }
  }
  try {
    await check("cold-directory-shared-lazy-native-lists", async (page) => {
      const before = requestCount();
      await page.goto(base);
      await label(page, "打开动物图鉴").waitFor();
      await label(page, "打开畜产品图鉴").waitFor();
      assert.equal(requestCount(), before);
      await label(page, "打开动物图鉴").click();
      await ar(page).first().waitFor();
      assert.equal(await ar(page).count(), 14);
      const nativeImages = await assertImages(
        page,
        "[data-animal-id] img",
        true,
      );
      assert.equal(await ar(page).locator('[class*="footer"]').count(), 14);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await label(page, "返回上页").click();
      await label(page, "打开畜产品图鉴").click();
      await pr(page).first().waitFor();
      assert.equal(await pr(page).count(), 17);
      await assertImages(page, "[data-animal-product-id] img", false);
      assert.equal(await pr(page).locator('[class*="footer"]').count(), 17);
      assert.equal(
        await pr(page)
          .getByText(/普通品质售价/)
          .count(),
        0,
      );
      await product(page, "(O)184")
        .getByLabel("售价 125-250 g", { exact: true })
        .waitFor();
      assert.equal(requestCount() - before, 1);
      return {
        animals: 14,
        products: 17,
        sharedRequests: 1,
        nativeImageSizes: [
          ...new Set(nativeImages.map((image) => image.native.join("x"))),
        ],
        standardFooters: 31,
      };
    });
    await check(
      "animal-acquisition-and-native-deluxe-friendship",
      async (page) => {
        await page.goto(base + routes.animals);
        await animal(page, "White Chicken").locator('[class*="main"]').click();
        await detail(page, "动物核心信息").waitFor();
        assert(
          !(await detail(page, "动物核心信息").innerText()).includes(
            "玛妮购买",
          ),
        );
        const acquisition = visible(
          page.getByLabel("动物获取方式", { exact: true }),
        );
        assert.match(await acquisition.innerText(), /^玛妮牧场\s+800 g$/);
        const largeEgg = visible(
          page.locator("[data-animal-produce-id]"),
        ).filter({ hasText: "大鸡蛋" });
        assert.match(await largeEgg.innerText(), /最低友谊\s+200 点/);
        return { purchaseGold: 800, largeEggMinimumFriendship: 200 };
      },
    );
    await check("native-animal-product-artisan-round-trips", async (page) => {
      await page.goto(base + routes.animals);
      await animal(page, "White Cow")
        .getByLabel("查看白牛动物详情", { exact: true })
        .click();
      await detail(page, "动物核心信息").waitFor();
      assert.equal(
        await detail(page, "动物核心信息").getAttribute(
          "data-animal-detail-id",
        ),
        "White Cow",
      );
      await label(page, "查看牛奶畜产品详情").click();
      await detail(page, "畜产品核心信息").waitFor();
      assert.equal(
        await detail(page, "畜产品核心信息").getAttribute(
          "data-animal-product-detail-id",
        ),
        "(O)184",
      );
      await quartet(page, [125, 156, 187, 250]);
      await label(page, "查看白牛动物详情").click();
      await detail(page, "动物核心信息").waitFor();
      await label(page, "返回上页").click();
      await label(page, "查看奶酪工匠物品详情").click();
      await visible(page.locator('[data-artisan-id="(O)424"]')).waitFor();
      await label(page, "查看原料牛奶详情").first().click();
      await detail(page, "畜产品核心信息").waitFor();
      assert.equal(
        await detail(page, "畜产品核心信息").getAttribute(
          "data-animal-product-detail-id",
        ),
        "(O)184",
      );
      await quartet(page, [125, 156, 187, 250]);
      return {
        animal: "White Cow",
        product: "(O)184",
        artisan: "(O)424",
        nativeQualifiedBackLink: true,
      };
    });
    await check(
      "product-detail-food-values-without-redundant-copy",
      async (page) => {
        const specimens = facts.profiles.vanilla.products.filter(
          (item) => item.id === "(O)444" || item.id === "(O)430",
        );
        assert.equal(specimens.length, 2);
        const checked = [];
        for (const item of specimens) {
          await page.goto(
            base +
              "#/animals/pages/product/index?id=" +
              encodeURIComponent(item.id),
          );
          await detail(page, "畜产品核心信息").waitFor();
          await quartet(page, item.prices.none);
          const table = visible(
            page.getByRole("table", { name: "售价与食用", exact: true }),
          );
          for (const [index, quality] of [
            "普通品质",
            "银星品质",
            "金星品质",
            "铱星品质",
          ].entries()) {
            for (const [metric, key] of [
              ["能量", "energy"],
              ["生命", "health"],
            ]) {
              const expected = item.restoration?.[key][index] ?? "-";
              const cell = table.getByRole("cell", {
                name: quality + metric + " " + expected,
                exact: true,
              });
              await cell.waitFor();
              assert.equal(
                (await cell.innerText()).trim(),
                item.restoration === null ? "—" : String(expected),
              );
            }
          }
          assert.equal(await visible(page.getByText(/不可食用/)).count(), 0);
          checked.push({
            id: item.id,
            prices: item.prices.none,
            restoration: item.restoration,
          });
        }
        return { products: checked, redundantInedibleCopy: false };
      },
    );
    await check("global-rancher-and-artifact-book-ui", async (page) => {
      await page.goto(base + routes.settings);
      await choose(page, "耕种5级职业", 1);
      await page.goto(
        base +
          "#/animals/pages/product/index?id=" +
          encodeURIComponent("(O)184"),
      );
      await quartet(page, [150, 187, 224, 300]);
      await page.goto(base + routes.settings);
      await choose(page, "耕种5级职业", 0);
      await switchSetting(page, "events", "古物鉴定指南", true);
      await page.goto(
        base +
          "#/animals/pages/product/index?id=" +
          encodeURIComponent("(O)107"),
      );
      await quartet(page, [1050, 1311, 1575, 2100]);
      await label(page, "古物鉴定指南：已选择").waitFor();
      return {
        rancher: [150, 187, 224, 300],
        artifactBook: [1050, 1311, 1575, 2100],
        settingsViaUI: true,
      };
    });
    await check("mod-selection-morgan-and-disabled-sve", async (page) => {
      await page.goto(base + routes.settings);
      const packs = facts.profiles.modded.contentPacks.filter(
        (pack) => pack.id !== "V",
      );
      await selectSettingsMods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await page.goto(base + routes.animals);
      await ar(page).first().waitFor();
      assert.equal(await ar(page).count(), 21);
      await page.goto(base + routes.products);
      await pr(page).first().waitFor();
      assert.equal(await pr(page).count(), 27);
      await product(page, "(O)184")
        .getByLabel("售价 125-250 g", { exact: true })
        .waitFor();
      await page.goto(base + routes.settings);
      await switchSetting(page, "events", "摩根畜产品奖励（任意玩家）", true);
      await page.goto(
        base +
          "#/animals/pages/product/index?id=" +
          encodeURIComponent("(O)184"),
      );
      await quartet(page, [138, 172, 207, 276]);
      await page.goto(base + routes.settings);
      const sve = packs.find((pack) => pack.id === "SVE");
      assert(sve);
      await switchSetting(page, "mods", "Mod：" + sve.label, false);
      await page.goto(
        base +
          "#/animals/pages/product/index?id=" +
          encodeURIComponent("(O)184"),
      );
      await quartet(page, [125, 156, 187, 250]);
      const saved = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            .data,
      );
      assert.equal(saved.artisanEvents.morganAnimalGoods, true);
      return {
        allModAnimals: 21,
        allModProducts: 27,
        morgan: 138,
        disabledSve: 125,
        eventPreserved: true,
      };
    });
    await check(
      "transient-queries-and-durable-pins-after-cold-entry",
      async (page, context) => {
        await page.goto(base + routes.animals);
        await animal(page, "White Cow")
          .getByLabel("置顶白牛", { exact: true })
          .click();
        await label(page, "搜索动物").locator("input").fill("White Cow");
        await animal(page, "White Cow").waitFor();
        assert.equal(await ar(page).count(), 1);
        await page.goto(base + routes.products);
        await product(page, "(O)184")
          .getByLabel("置顶牛奶", { exact: true })
          .click();
        await label(page, "搜索畜产品").locator("input").fill("(O)184");
        await product(page, "(O)184").waitFor();
        assert.equal(await pr(page).count(), 1);
        await page.close();
        const restored = await context.newPage();
        restored.on("pageerror", (error) => report.errors.push(error.message));
        await restored.goto(base + routes.animals);
        await animal(restored, "White Cow").waitFor();
        assert.equal(
          await label(restored, "搜索动物").locator("input").inputValue(),
          "",
        );
        await animal(restored, "White Cow")
          .getByLabel("取消置顶白牛", { exact: true })
          .waitFor();
        await restored.goto(base + routes.products);
        await product(restored, "(O)184").waitFor();
        assert.equal(
          await label(restored, "搜索畜产品").locator("input").inputValue(),
          "",
        );
        await product(restored, "(O)184")
          .getByLabel("取消置顶牛奶", { exact: true })
          .waitFor();
        const saved = await restored.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
              .data,
        );
        assert.equal(saved.schemaVersion, 19);
        assertNoStoredQueries(saved);
        assert(
          saved.pinnedIds.includes(JSON.stringify(["animal", "White Cow"])),
        );
        assert(saved.pinnedIds.includes("(O)184"));
        return {
          animalPin: JSON.stringify(["animal", "White Cow"]),
          productPin: "(O)184",
          independentQueries: true,
          coldPageQueriesCleared: true,
        };
      },
    );
    await check("actual-list-scroll-and-detail-return", async (page) => {
      await page.goto(base + routes.animals);
      await ar(page).first().waitFor();
      const scroller = visible(
        page
          .locator(".taro_page")
          .filter({ has: page.getByLabel("搜索动物", { exact: true }) }),
      );
      const box = await scroller.boundingBox();
      assert(box);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, 900);
      await page.waitForFunction(() =>
        [...document.querySelectorAll(".taro_page")].some(
          (node) =>
            node.getBoundingClientRect().width > 0 && node.scrollTop > 200,
        ),
      );
      const index = await ar(page).evaluateAll((nodes) =>
        nodes.findIndex((node) => {
          const box = node.getBoundingClientRect();
          return box.top > 100 && box.bottom < 760;
        }),
      );
      assert(index >= 0);
      const id = await ar(page).nth(index).getAttribute("data-animal-id");
      const opener = ar(page)
        .nth(index)
        .getByLabel(/^查看.+动物详情$/);
      await opener.scrollIntoViewIfNeeded();
      const openerBox = await opener.boundingBox();
      assert(openerBox);
      const before = await scroller.evaluate((node) => node.scrollTop);
      assert(before > 200);
      await page.mouse.click(
        openerBox.x + openerBox.width / 2,
        openerBox.y + openerBox.height / 2,
      );
      await detail(page, "动物核心信息").waitFor();
      await label(page, "返回上页").click();
      await scroller.waitFor();
      await page.waitForFunction(
        (target) =>
          [...document.querySelectorAll(".taro_page")].some(
            (node) =>
              node.getBoundingClientRect().width > 0 &&
              node.querySelector('[aria-label="搜索动物"]') &&
              Math.abs(node.scrollTop - target) <= 2,
          ),
        before,
      );
      const after = await scroller.evaluate((node) => node.scrollTop);
      return { nativeId: id, before, after, restoredScrollPosition: true };
    });
    await check(
      "isolated-503-manual-retry-and-unknown-identities",
      async (page) => {
        const before = requestCount();
        failAnimals = true;
        await page.goto(base + routes.animals);
        await visible(
          page.getByText("动物资料加载失败", { exact: true }),
        ).waitFor();
        assert.equal(requestCount() - before, 1);
        failAnimals = false;
        await visible(page.getByText("重新加载", { exact: true })).click();
        await ar(page).first().waitFor();
        assert.equal(await ar(page).count(), 14);
        assert.equal(requestCount() - before, 2);
        await page.goto(
          base +
            "#/animals/pages/animal/index?id=" +
            encodeURIComponent("Unknown Animal"),
        );
        await visible(
          page.getByText("当前资料中没有这种动物", { exact: true }),
        ).waitFor();
        await page.goto(
          base +
            "#/animals/pages/product/index?id=" +
            encodeURIComponent("(O)unknown"),
        );
        await visible(
          page.getByText("当前资料中没有这种畜产品", { exact: true }),
        ).waitFor();
        return {
          expectedFailure: 503,
          manualRetryRequests: 2,
          unknownAnimal: true,
          unknownProduct: true,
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
    failAnimals = false;
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      options["--output"] ||
        path.join(
          root,
          ".build/mobile/h5/validation/mobile-animals-browser.json",
        ),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
