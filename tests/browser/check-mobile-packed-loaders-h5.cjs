/* Open real packed-data consumers in the generated H5 product. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { gzipSync } = require("node:zlib");
const { chromium, devices } = require("playwright");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const { selectMods } = require("../helpers/mobile-settings.cjs");
const { h5DataRequest } = require("../helpers/mobile-h5-data.cjs");

const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const artifact = path.join(product, "index.html");
const output = path.join(
  root,
  ".build/mobile/h5/validation/mobile-trusted-payloads-h5.json",
);
const plans = "data-planning-row";
const rewardId = "(Monster)Mummy";
const routes = [
  ["catalogue", "/pages/fish-list/index", "鱼类图鉴", "data-fish-id"],
  ["artisan", "/artisan/pages/honey-list/index", "花蜜图鉴", "data-honey-id"],
  ["artisan", "/artisan/pages/list/index", "工匠物品图鉴", "data-artisan-id"],
  ["cooking", "/cooking/pages/list/index", "料理图鉴", "data-cooking-id"],
  ["monsters", "/monsters/pages/list/index", "怪物图鉴", "data-monster-id"],
  [
    "monster-rewards",
    `/monsterrewards/pages/item/index?id=${encodeURIComponent(rewardId)}`,
    "通用掉落奖励",
    "data-monster-reward-id",
  ],
  ["planting-planning", "/planting/pages/calendar/index", "种植规划", plans],
  ["planning-settings", "/planting/pages/settings/index", "规划设置"],
  [
    "processing-planning",
    "/processingplan/pages/routes/index",
    "作物加工路线",
    plans,
  ],
  ["waters-planning", "/waters/pages/sites/index", "钓点收益", plans],
  ["livestock-planning", "/livestock/pages/farm/index", "动物饲养", plans],
  ["meals-planning", "/meals/pages/pairing/index", "料理搭配", plans],
  ["recovery-planning", "/meals/pages/recovery/index", "恢复性价比", plans],
  ["equipment-comparison", "/equipment/pages/compare/index", "装备比较", plans],
];
const required = [...new Set(routes.map(([name]) => name))];

const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  artifact: path.relative(root, artifact),
  artifactModifiedAt: fs.statSync(artifact).mtime.toISOString(),
  scope: "Generated H5 packed-data loaders, full Mod selection",
  selectedMods: [],
  responses: [],
  checks: [],
  errors: [],
};
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const visible = (locator) => locator.filter({ visible: true });
const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const file = path.resolve(
    product,
    "." + decodeURIComponent(pathname === "/" ? "/index.html" : pathname),
  );
  if (
    !file.startsWith(product + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    response.writeHead(pathname === "/favicon.ico" ? 204 : 404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    mime[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(response);
});

async function checkRoute(page, base, [name, route, title, id]) {
  const hash = `#${route}`;
  await page.goto(base + hash, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.hash === hash);
  await visible(page.getByText(title, { exact: true }))
    .first()
    .waitFor();
  if (name === "planning-settings") {
    const control = visible(
      page.getByLabel(/^加工方式，.+，已选 \d+／[1-9]\d*$/),
    );
    await control.waitFor();
    return { options: await control.getAttribute("aria-label") };
  }
  if (name === "meals-planning") {
    await visible(page.getByText("采矿", { exact: true })).click();
  }
  const rows = visible(page.locator(`[${id}]`));
  await rows.first().waitFor();
  const firstId = await rows.first().getAttribute(id);
  assert(firstId, `${route} has a rendered native record identity`);
  if (name === "monster-rewards") {
    assert.equal(firstId, rewardId);
    const content = await rows.first().innerText();
    assert.match(content, /木乃伊/);
    assert.doesNotMatch(content, /当前没有可查看|加载失败|正在读取/);
    const groups = visible(
      rows.first().locator("[data-monster-drop-group-id]"),
    );
    await groups.first().waitFor();
    return { firstId, rewardGroups: await groups.count() };
  }
  return { renderedRows: await rows.count(), firstId };
}

async function main() {
  const port = await listenHttp(server);
  const base = `http://127.0.0.1:${port}/`;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: resolveChromeExecutable(),
      headless: true,
    });
    report.chrome = browser.version();
    const context = await browser.newContext(
      devices["iPhone 16"] ?? devices["iPhone 15"],
    );
    const page = await context.newPage();
    const dataDirectory = h5DataRequest();
    page.setDefaultTimeout(12000);
    page.on("pageerror", (error) => report.errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        report.errors.push(message.text());
      }
    });
    page.on("requestfailed", (request) => {
      report.errors.push(`${request.failure()?.errorText} ${request.url()}`);
    });
    page.on("response", (response) => {
      const { pathname } = new URL(response.url());
      const packed = pathname.startsWith(dataDirectory)
        ? pathname
            .slice(dataDirectory.length)
            .match(/^([a-z-]+)\.packed\.json$/)
        : null;
      if (packed) {
        report.responses.push({
          name: packed[1],
          status: response.status(),
        });
      }
      if (response.status() >= 400) {
        report.errors.push(`${response.status()} ${pathname}`);
      }
    });
    await page.goto(base + "#/pages/catalogue/index");
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
        "utf8",
      ),
    );
    const packs = catalogue.profiles.modded.contentPacks.filter(
      ({ id }) => id !== "V",
    );
    report.selectedMods = packs.map(({ id }) => id);
    await selectMods(page, packs, report.selectedMods);
    assert(
      !report.responses.some(({ name }) => name === "catalogue"),
      "The home and Mod picker leave the fish dataset unloaded",
    );
    report.fishDeferredAtHome = true;

    const incompatibleFacts = Buffer.from(
      JSON.stringify({ profiles: { vanilla: {} } }),
    );
    await page.route(
      "**" + h5DataRequest("catalogue.packed.json"),
      (route) =>
        route.fulfill({
          status: 200,
          json: {
            encoding: "gzip-base64",
            jsonBytes: incompatibleFacts.length,
            data: gzipSync(incompatibleFacts).toString("base64"),
          },
        }),
      { times: 1 },
    );
    await page.goto(base + "#/pages/fish-list/index");
    await visible(page.getByText("资料加载失败", { exact: true })).waitFor();
    await visible(page.getByText("重新加载", { exact: true })).click();
    await visible(page.locator("[data-fish-id]")).first().waitFor();
    report.incompleteFishProfilesRejectedAndRetried = true;

    for (const spec of routes) {
      const [name, route] = spec;
      try {
        const evidence = await checkRoute(page, base, spec);
        assert(
          report.responses.some(
            (row) => row.name === name && row.status === 200,
          ),
          `No HTTP 200 response from the ${name} packed data carrier`,
        );
        report.checks.push({ name, route, status: "passed", ...evidence });
        console.log("PASS", route, JSON.stringify(evidence));
      } catch (error) {
        report.checks.push({
          name,
          route,
          status: "failed",
          error: error.stack,
        });
        console.error("FAIL", route, error.message);
      }
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main()
  .catch((error) => report.errors.push(error.stack))
  .finally(() => {
    report.completedAt = new Date().toISOString();
    report.status =
      report.checks.length === routes.length &&
      report.checks.every(({ status }) => status === "passed") &&
      required.every((name) =>
        report.responses.some((row) => row.name === name && row.status === 200),
      ) &&
      !report.errors.length
        ? "passed"
        : "failed";
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
    console.log(report.status, output);
    process.exitCode = Number(report.status !== "passed");
  });
