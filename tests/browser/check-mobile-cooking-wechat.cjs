/* Read the built cooking subpackage in the actual iPhone 16 DevTools simulator. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { randomUUID } = require("node:crypto");
const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const sdk = path.join(
  root,
  ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
);
const automator = require(sdk);
const endpoint = process.argv[2];
assert(
  /^ws:\/\/127\.0\.0\.1:\d+$/.test(endpoint || ""),
  "Provide the local DevTools automation endpoint",
);

const directory = currentWeappDirectory(root);
const report = {
  runId: process.argv[3] || randomUUID(),
  artifact: path
    .relative(root, path.join(directory, "app.json"))
    .split(path.sep)
    .join("/"),
  artifactBuildId: readWeappBuildId(directory),
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
};
const listRoute = "/cooking/pages/list/index";
const itemRoute = (id) =>
  "/cooking/pages/item/index?id=" + encodeURIComponent(id);
const ingredientRoute = (id) =>
  "/cooking/pages/ingredients/index?ingredientId=" + encodeURIComponent(id);

async function eventually(action) {
  for (let attempt = 0; attempt < 36; attempt++) {
    try {
      const value = await action();
      if (value) {
        return value;
      }
    } catch (error) {
      if (!/getPageMetaByWebviewId|page node not found/.test(String(error))) {
        throw error;
      }
    }
    await wait(250);
  }
  throw new Error("DevTools page did not settle: " + report.current);
}

async function readPage(app, route, words) {
  report.current = route;
  await eventually(() => app.reLaunch(route));
  return eventually(async () => {
    const current = await app.currentPage();
    if (
      current?.path.replace(/^\//, "") !==
      route.split("?")[0].replace(/^\//, "")
    ) {
      return null;
    }
    const body = await renderedText(current);
    report.currentText = body.slice(0, 240);
    return words.every((word) => body.includes(word)) &&
      !body.includes("无法读取料理资料")
      ? current
      : null;
  });
}

async function renderedText(page) {
  const nodes = (await page.$$("text")).slice(0, 84);
  return (await Promise.all(nodes.map((node) => node.text()))).join("\n");
}

async function main() {
  const app = await automator.connect({ wsEndpoint: endpoint });
  app.on("exception", (error) => report.errors.push(JSON.stringify(error)));
  try {
    const { model, screenWidth, screenHeight, SDKVersion, version } =
      await app.systemInfo();
    report.simulator = {
      model,
      screenWidth,
      screenHeight,
      SDKVersion,
      version,
      automationVersion: require(path.join(sdk, "package.json")).version,
    };
    assert.deepEqual(
      [model, screenWidth, screenHeight],
      ["iPhone 16", 393, 852],
    );
    await readPage(app, "/pages/catalogue/index", ["料理", "图鉴"]);
    report.checks.push({ name: "home-category" });
    const listPage = await readPage(app, listRoute, ["料理图鉴", "条结果"]);
    report.checks.push({ name: "cook-list" });
    const firstBatch = (await listPage.$$("image")).length;
    assert(firstBatch >= 36);
    const batches = [firstBatch];
    for (let i = 0; i < 2; i++) {
      const prior = batches.at(-1);
      await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
      const count = await eventually(async () => {
        const rendered = (await listPage.$$("image")).length;
        return rendered > prior && rendered;
      });
      batches.push(count);
    }
    report.checks.push({ name: "cooking-scroll-continuation", batches });
    const seasoning = await readPage(app, ingredientRoute("(O)917"), [
      "齐氏调味料",
      "相关料理",
    ]);
    const related = (await seasoning.$$("image")).length;
    await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
    const continued = await eventually(async () => {
      const rendered = (await seasoning.$$("image")).length;
      return rendered > related && rendered;
    });
    report.checks.push({
      name: "related-cooking-scroll-continuation",
      firstBatch: related,
      continued,
    });
    const egg = await readPage(app, itemRoute("(O)194"), [
      "煎鸡蛋",
      "制作配方",
      "获取方式",
    ]);
    const icon = await egg.$("image");
    assert(icon);
    const src = await icon.attribute("src");
    const image = await app.callWxMethod("getImageInfo", { src });
    assert.equal(image.errMsg, "getImageInfo:ok");
    const gold = await eventually(async () => {
      for (const button of await egg.$$("button")) {
        if ((await button.text()).trim() === "金星") {
          return button;
        }
      }
      return null;
    });
    await gold.tap();
    await eventually(async () =>
      /能量\n\+90\n生命\n\+40/.test(
        await renderedText(await app.currentPage()),
      ),
    );
    report.checks.push({
      name: "cook-recipe",
      id: "(O)194",
      gold: [90, 40],
      nativeIcon: true,
    });
    await readPage(app, ingredientRoute("(O)176"), [
      "相关料理",
      "煎鸡蛋",
      "备选原料",
    ]);
    report.checks.push({ name: "reverse-category-recipe", id: "(O)176" });
    await readPage(app, itemRoute("(O)773"), ["生命药水", "恢复", "生命"]);
    report.checks.push({ name: "native-medicine", id: "(O)773" });
    await readPage(app, itemRoute("(O)348"), ["果酒", "切换口味"]);
    report.checks.push({ name: "searchable-flavor-entry", id: "(O)348" });
    report.current = "return to cooking list";
    await eventually(() => app.reLaunch(listRoute));
    await eventually(() => app.navigateTo(itemRoute("(O)194")));
    await eventually(() => app.navigateBack());
    await eventually(async () =>
      (await app.currentPage())?.path.endsWith("cooking/pages/list/index"),
    );
    report.checks.push({ name: "native-back" });
    delete report.current;
    delete report.currentText;
    assert.deepEqual(report.errors, []);
  } finally {
    await app.disconnect();
  }
}

main()
  .then(() => {
    report.status = "passed";
  })
  .catch((error) => {
    report.status = "failed";
    report.errors.push(error.stack || String(error));
    process.exitCode = 1;
  })
  .finally(() => {
    report.completedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(
        root,
        ".build/mobile/weapp/validation/mobile-cooking-wechat.json",
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  });
