/* Actual independent H5 device journeys at the approved iPhone 16 dimensions. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let index = 2; index < process.argv.length; index += 2)
  options[process.argv[index]] = process.argv[index + 1];
const { chromium, devices } = require(options["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const facts = JSON.parse(
  fs.readFileSync(path.join(root, ".build/mobile/data/devices.json"), "utf8"),
);
const report = {
  runId: randomUUID(),
  artifact: ".build/mobile/h5/index.html",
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
  if (failDevices && url.pathname === "/static/data/devices.json") {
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
    executablePath:
      options["--chrome"] ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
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
      assert(!requests.includes("/static/data/devices.json"));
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
          (value) => value === "/static/data/devices.json",
        ).length,
      };
    });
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
      assert(
        (
          await visible(page.locator("[data-device-recipe-id]"))
            .first()
            .innerText()
        ).includes("耕种8级"),
      );
      assert(
        (
          await visible(page.locator("[data-device-recipe-id]"))
            .first()
            .innerText()
        ).includes("木材 × 30"),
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
    await check("source-switch-query-persistence-and-hidden-pins", async () => {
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
        mod.name,
      );
      const saved = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
            .data,
      );
      assert(saved.pinnedIds.includes(mod.id));
      assert.equal(saved.schemaVersion, 14);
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
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
            .data,
      );
      assert(final.pinnedIds.includes(mod.id));
      return {
        modDevice: mod.id,
        fullCount: facts.profiles.modded.devices.length,
        persistence: true,
      };
    });
    await check("failed-lazy-request-manual-retry-and-unknown-id", async () => {
      const requestsBefore = requests.filter(
        (value) => value === "/static/data/devices.json",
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
        requests.filter((value) => value === "/static/data/devices.json")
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
      path.join(root, "outputs/checks/current/mobile-devices-browser.json");
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
