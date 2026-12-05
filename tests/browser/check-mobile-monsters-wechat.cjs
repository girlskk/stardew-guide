/* Read the delivered monster catalogue in the iPhone 16 DevTools simulator. */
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
assert(/^ws:\/\/127\.0\.0\.1:\d+$/.test(endpoint || ""));

const home = "/pages/catalogue/index";
const list = "/monsters/pages/list/index";
const detail = (id) =>
  "/monsters/pages/item/index?id=" + encodeURIComponent(id);
const rewards = (id) =>
  "/monsterrewards/pages/item/index?id=" + encodeURIComponent(id);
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

async function textOf(page) {
  const nodes = (await page.$$("text")).slice(0, 96);
  return (await Promise.all(nodes.map((node) => node.text()))).join("\n");
}

async function until(label, action) {
  for (let attempt = 0; attempt < 40; attempt++) {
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
    await wait(200);
  }
  throw new Error("DevTools page did not settle: " + label);
}

async function show(app, route, words) {
  return until(route, async () => {
    const page = await app.currentPage();
    if (page?.path !== route.split("?")[0].slice(1)) {
      return null;
    }
    const body = await textOf(page);
    report.lastText = body.slice(0, 360);
    assert(!body.includes("无法读取怪物资料"), body);
    return words.every((word) => body.includes(word)) ? page : null;
  });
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

    await until(home, () => app.reLaunch(home));
    await show(app, home, ["怪物", "图鉴"]);
    report.checks.push({ name: "home-category" });

    await until(list, () => app.navigateTo(list));
    const listPage = await show(app, list, ["怪物图鉴", "条结果"]);
    const firstBatch = (await listPage.$$("image")).length;
    assert(firstBatch >= 36);
    await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
    const continued = await until("怪物滚动续显", async () => {
      const count = (await listPage.$$("image")).length;
      return count > firstBatch && count;
    });
    report.checks.push({
      name: "monster-scroll-continuation",
      firstBatch,
      continued,
    });
    const search = await listPage.$("input");
    assert(search);
    await search.input("Mummy");
    await show(app, list, ["共 1 条结果", "木乃伊"]);
    report.checks.push({ name: "native-search" });

    const mummy = detail("(Monster)Mummy");
    await until(mummy, () => app.navigateTo(mummy));
    const page = await show(app, mummy, [
      "木乃伊",
      "基础属性",
      "260",
      "出现地点",
      "掉落物",
      "99%",
    ]);
    const img = await page.$("image");
    assert(img);
    const src = await img.attribute("src");
    assert.match(
      src,
      /^\/monsters\/static\/assets\/monsters\/shared\/[\w-]+\.png$/,
    );
    const image = await app.callWxMethod("getImageInfo", { src });
    assert.equal(image.errMsg, "getImageInfo:ok");
    assert.deepEqual([image.width, image.height], [16, 32]);
    report.checks.push({
      name: "native-detail-and-sprite",
      src,
      size: [16, 32],
    });

    assert.doesNotMatch(await textOf(page), /通用击杀加成|金色谜之盒/);
    const common = await until("查看通用掉落奖励", async () => {
      for (const button of await page.$$("button")) {
        if ((await button.text()).trim() === "查看通用掉落奖励") {
          return button;
        }
      }
      return null;
    });
    await common.tap();
    await show(app, rewards("(Monster)Mummy"), [
      "木乃伊",
      "通用掉落奖励",
      "通用击杀加成",
      "金色谜之盒",
    ]);
    await until("return to monster details", () => app.navigateBack());
    await show(app, mummy, ["木乃伊", "基础属性", "99%"]);
    report.checks.push({ name: "on-demand-common-reward-page-and-return" });

    await until("return to list", () => app.navigateBack());
    const retained = await show(app, list, ["木乃伊", "共 1 条结果"]);
    assert.equal(await (await retained.$("input")).value(), "Mummy");
    await until("exit module", () => app.navigateBack());
    await show(app, home, ["怪物"]);
    await until("reenter module", () => app.navigateTo(list));
    const fresh = await show(app, list, ["怪物图鉴", "条结果"]);
    assert.equal(await (await fresh.$("input")).value(), "");
    report.checks.push({ name: "back-restores-exit-resets" });

    await until(home, () => app.reLaunch(home));
    await show(app, home, ["怪物"]);
    delete report.lastText;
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
        ".build/mobile/weapp/validation/mobile-monsters-wechat.json",
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  });
