/* Focused readback of the actual built forage package. No source overlays. */
"use strict";
const {
  selectMods: selectSettingsMods,
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  assert(["--chrome", "--playwright", "--output", "--run-id"].includes(name));
  assert(process.argv[index + 1], `Missing value for ${name}`);
  args[name] = process.argv[index + 1];
}
const { chromium } = require(args["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const output =
  args["--output"] ||
  path.join(root, "outputs/checks/current/mobile-forage-browser.json");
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
    "forage list, actual data, shared pins, global conditions and isolated loading",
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
const entries = (page) => visible(page.locator("[data-forage-id]"));
const activeTable = (page) =>
  visible(page.getByRole("table", { name: "售价与食用", exact: true }));
const qualities = ["普通品质", "银星品质", "金星品质", "铱星品质"];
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
async function waitEntries(page, ids) {
  await page.waitForFunction((expected) => {
    const actual = [...document.querySelectorAll("[data-forage-id]")]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.getAttribute("data-forage-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...expected].sort());
  }, ids);
  return ids.length;
}
async function back(page) {
  const before = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((value) => location.href !== value, before);
}
async function home(page) {
  for (let depth = 0; depth < 5; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(
        page.getByLabel("打开采集品图鉴", { exact: true }),
      ).waitFor();
      return;
    }
    if (route(page) === "/pages/settings/index") {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
    } else await back(page);
  }
  throw new Error("Catalogue route was not restored");
}
async function openList(page) {
  if (route(page) !== "/forage/pages/list/index") {
    await home(page);
    await visible(page.getByLabel("打开采集品图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索采集品", { exact: true })).waitFor();
}
async function search(page, value) {
  await visible(page.locator("input")).first().fill(value);
}
async function openItem(page, item) {
  await openList(page);
  await search(page, item.id);
  const entry = visible(
    page.getByLabel(`查看${item.name}采集品详情`, { exact: true }),
  );
  await entry.waitFor();
  await entry.click();
  await visible(
    page.getByRole("region", { name: "采集品核心信息", exact: true }),
  ).waitFor();
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    item.id,
  );
}
async function my(page) {
  await home(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await visible(page.getByLabel("采集5级职业", { exact: true })).waitFor();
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
  // Hover waits for the native sheet's opening transition before drag geometry.
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  while (selected !== index) {
    const difference = Math.max(-2, Math.min(2, index - selected));
    selected += difference;
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2 - difference * 34,
      { steps: Math.max(2, Math.abs(difference) * 3) },
    );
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
async function mods(page, packs, selected) {
  await my(page);
  await selectSettingsMods(page, packs, selected);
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
  assert.equal(
    await visible(page.getByLabel("熊的知识", { exact: true })).count(),
    0,
  );
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
}
async function matrix(page, prices, restoration) {
  const table = activeTable(page);
  await table.waitFor();
  assert.equal(await table.count(), 1);
  assert.equal(await table.getByRole("cell").count(), 12);
  for (const [label, values] of [
    ["售价", prices],
    ["能量", restoration?.energy],
    ["生命", restoration?.health],
  ])
    for (const [index, quality] of qualities.entries())
      assert.equal(
        await table
          .getByRole("cell", {
            name: `${quality}${label} ${values?.[index] ?? "-"}${label === "售价" ? " g" : ""}`,
            exact: true,
          })
          .count(),
        1,
      );
  return { prices, restoration };
}
async function noOverflow(page) {
  return page
    .evaluate(() => {
      const width = document.documentElement.clientWidth;
      const scrollWidth = Math.max(
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      );
      return { width, scrollWidth };
    })
    .then((size) => {
      assert(size.scrollWidth <= size.width + 1, JSON.stringify(size));
      return size;
    });
}

async function main() {
  let browser, context, page;
  try {
    assert.equal(
      process.platform,
      "win32",
      "Acceptance target is Windows Chrome",
    );
    assert(fs.existsSync(chrome), `Chrome executable: ${chrome}`);
    const dataFile = path.join(product, "static/data/forage.json");
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/data/catalogue.json"),
        "utf8",
      ),
    );
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const vanilla = data.profiles.vanilla.items;
    const modded = data.profiles.modded.items;
    const dewdrop = modded.find(
      (item) =>
        item.id === "FlashShifter.StardewValleyExpandedCP_Dewdrop_Berry",
    );
    const blackberry = vanilla.find((item) => item.id === "410");
    assert(dewdrop && blackberry);
    report.inputs = [path.join(product, "index.html"), dataFile].map(
      (file) => ({
        path: path.relative(root, file).replaceAll(path.sep, "/"),
        bytes: fs.statSync(file).size,
        modifiedAt: fs.statSync(file).mtime.toISOString(),
      }),
    );
    report.provenance = {
      vanilla: data.profiles.vanilla.provenance,
      modded: data.profiles.modded.provenance,
    };
    const port = await listenHttp(server, { startPort: 24820 });
    report.url = `http://127.0.0.1:${port}/`;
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
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) =>
      report.errors.push({ type: "pageerror", message: error.message }),
    );
    page.on("response", (response) => {
      if (response.status() >= 400)
        report.errors.push({
          type: "http",
          url: response.url(),
          status: response.status(),
        });
    });
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED")
        report.errors.push({
          type: "requestfailed",
          url: request.url(),
          message: request.failure()?.errorText,
        });
    });
    const requested = [];
    page.on("request", (request) =>
      requested.push(new URL(request.url()).pathname),
    );
    await page.goto(report.url, { waitUntil: "networkidle" });
    await check("forage-lazy-payload-and-directory", async () => {
      assert(
        !requested.some((url) => url.endsWith("/forage.json")),
        "Main catalogue does not load the forage payload",
      );
      await openList(page);
      await waitEntries(
        page,
        vanilla.map((item) => item.id),
      );
      assert.equal(
        requested.filter((url) => url.endsWith("/forage.json")).length,
        1,
      );
      await readonly(page);
      return {
        vanillaItems: vanilla.length,
        initialPayloadRequests: 0,
        afterEntryPayloadRequests: 1,
      };
    });
    await check("forage-search-season-sort-and-no-result", async () => {
      await search(page, blackberry.id);
      await waitEntries(page, [blackberry.id]);
      await search(page, blackberry.en.toUpperCase());
      await waitEntries(page, [blackberry.id]);
      await search(page, "不存在的采集品-404");
      await visible(
        page.getByText("没有符合条件的采集品", { exact: true }),
      ).waitFor();
      await visible(
        page.getByLabel("清空采集品搜索与筛选", { exact: true }),
      ).click();
      await visible(page.getByLabel("筛选冬季采集品", { exact: true })).click();
      const expected = vanilla
        .filter((item) =>
          item.sources.some((source) => source.seasons.includes("winter")),
        )
        .map((item) => item.id);
      await waitEntries(page, expected);
      await visible(page.getByLabel("展开采集品筛选", { exact: true })).click();
      await choose(page, "采集品结果排序", 1);
      const ordered = await entries(page).evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-forage-id")),
      );
      const values = ordered.map(
        (id) => vanilla.find((item) => item.id === id).prices.none[0],
      );
      for (let index = 1; index < values.length; index++)
        assert(values[index] <= values[index - 1]);
      await visible(page.getByLabel("筛选全部采集品", { exact: true })).click();
      return {
        caseInsensitiveEnglish: true,
        nativeIdSearch: true,
        emptyResult: true,
        winterItems: expected.length,
        descendingPrices: values,
      };
    });
    await check("dewdrop-actual-source-values-and-matrix", async () => {
      await mods(page, packs, ["SVE"]);
      await openList(page);
      const selectedPacks = new Set(["V", "SVE"]);
      const contentPacks = data.profiles.modded.contentPacks.filter((pack) =>
        selectedPacks.has(pack.id),
      );
      const index = contentPacks.findIndex((pack) => pack.id === "SVE");
      assert(index >= 0);
      await choose(page, "采集品内容来源", index + 1);
      const sveIds = modded
        .filter(
          (item) =>
            item.contentPack === "SVE" &&
            item.sources.some((source) =>
              source.contentPacks.every((pack) => selectedPacks.has(pack)),
            ),
        )
        .map((item) => item.id);
      await waitEntries(page, sveIds);
      await choose(page, "采集品内容来源", 0);
      await openItem(page, dewdrop);
      assert.deepEqual(dewdrop.restoration, {
        energy: [225, 315, 405, 585],
        health: [101, 141, 182, 263],
      });
      const readback = await matrix(page, [45, 56, 67, 90], {
        energy: [225, 315, 405, 585],
        health: [101, 141, 182, 263],
      });
      const facts = visible(
        page.getByRole("region", { name: "采集品地点与增益", exact: true }),
      );
      const factsText = await facts.innerText();
      assert(
        factsText.includes("魔法树林"),
        "The native location resolves to its supported Chinese display name",
      );
      assert(
        !factsText.includes("Custom_EnchantedGrove"),
        "Native map identity is retained in data, not leaked as the location label",
      );
      for (const text of [
        "运气（+2）",
        "最大能量（+50）",
        "磁性（+75）",
        "速度（+2）",
        "60 分 0 秒",
      ])
        assert(factsText.includes(text));
      assert(
        dewdrop.sources.some(
          (source) => source.locationId === "Custom_EnchantedGrove",
        ),
      );
      const sourceIds = await visible(
        page.locator("[data-forage-source-id]"),
      ).evaluateAll((elements) =>
        elements
          .map((element) => element.getAttribute("data-forage-source-id"))
          .sort(),
      );
      assert.deepEqual(
        sourceIds,
        dewdrop.sources.map((source) => source.id).sort(),
      );
      const images = await activeTable(page)
        .locator("img")
        .evaluateAll(async (elements) => {
          await Promise.all(elements.map((element) => element.decode()));
          return elements.map((element) => ({
            width: element.naturalWidth,
            height: element.naturalHeight,
            src: element.currentSrc,
          }));
        });
      assert.equal(images.length, 10);
      assert(images.every((image) => image.width > 0 && image.height > 0));
      await readonly(page);
      return {
        nativeId: dewdrop.id,
        ...readback,
        buffMilliseconds: 3600100,
        locationId: "Custom_EnchantedGrove",
        sources: sourceIds,
        sourceFilterItems: sveIds.length,
        nativeAndSharedImages: images.length,
      };
    });
    await check(
      "forage-pin-shared-across-mod-selection-and-return-context",
      async () => {
        await visible(
          page.getByLabel(`置顶${dewdrop.name}`, { exact: true }),
        ).click();
        await back(page);
        await visible(
          page.getByRole("list", { name: "置顶采集品", exact: true }),
        ).waitFor();
        assert.equal(
          await visible(page.locator("input")).first().inputValue(),
          dewdrop.id,
        );
        await search(page, "");
        await visible(
          page.getByLabel("筛选春季采集品", { exact: true }),
        ).click();
        const target = entries(page).last();
        const targetId = await target.getAttribute("data-forage-id");
        await target.scrollIntoViewIfNeeded();
        const before = await page.evaluate(() => window.scrollY);
        await target
          .getByRole("button", { name: /^查看.*采集品详情$/ })
          .click();
        await activeTable(page).waitFor();
        await back(page);
        await entries(page).last().waitFor();
        assert.equal(
          await visible(
            page.getByLabel("筛选春季采集品", { exact: true }),
          ).getAttribute("aria-pressed"),
          "true",
        );
        await page.waitForFunction(
          (value) => Math.abs(window.scrollY - value) < 4,
          before,
        );
        await visible(
          page.getByLabel("筛选全部采集品", { exact: true }),
        ).click();
        await mods(page, packs, []);
        await openList(page);
        await search(page, dewdrop.id);
        await waitEntries(page, []);
        await mods(page, packs, ["SVE"]);
        await openList(page);
        await waitEntries(page, [dewdrop.id]);
        assert.equal(
          await visible(
            page.getByLabel(`取消置顶${dewdrop.name}`, { exact: true }),
          ).count(),
          1,
        );
        await page.reload({ waitUntil: "networkidle" });
        await waitEntries(page, [dewdrop.id]);
        assert.equal(
          await visible(page.locator("input")).first().inputValue(),
          dewdrop.id,
        );
        assert.equal(
          await visible(
            page.getByLabel(`取消置顶${dewdrop.name}`, { exact: true }),
          ).count(),
          1,
        );
        return {
          nativePin: `(O)${dewdrop.id}`,
          hiddenWithoutMod: true,
          restoredWithMod: true,
          currentVersionPreferencesRestoredAfterReload: true,
          springContextRestored: true,
          targetId,
          scrollTop: before,
        };
      },
    );
    await check("bear-event-and-botanist-are-only-edited-in-my", async () => {
      await my(page);
      await choose(page, "采集5级职业", 2);
      await choose(page, "采集10级职业", 1);
      await setSettingsSwitch(page, "events", "熊的知识", true);
      await openItem(page, blackberry);
      const values = await matrix(
        page,
        [60, 75, 90, 120],
        blackberry.restoration,
      );
      const status = visible(
        page.getByRole("status", { name: "熊的知识：已选择", exact: true }),
      );
      await status.waitFor();
      const before = page.url();
      await status.click();
      assert.equal(page.url(), before);
      assert(
        (await visible(page.locator("body")).innerText()).includes("植物学家"),
      );
      await readonly(page);
      await my(page);
      await setSettingsSwitch(page, "events", "熊的知识", false);
      await choose(page, "采集5级职业", 0);
      await openItem(page, blackberry);
      await matrix(page, [20, 25, 30, 40], blackberry.restoration);
      return {
        nativeId: "410",
        ...values,
        botanistReadonly: true,
        eventOnlyInMy: true,
        globalStateRestored: true,
      };
    });
    await check("forage-narrow-screen-and-long-source-layout", async () => {
      const longest = modded
        .filter((item) => ["V", "SVE"].includes(item.contentPack))
        .sort(
          (a, b) =>
            b.name.length +
            b.sources
              .map(
                (source) =>
                  source.location.length + source.conditions.join("").length,
              )
              .join("").length -
            (a.name.length +
              a.sources
                .map(
                  (source) =>
                    source.location.length + source.conditions.join("").length,
                )
                .join("").length),
        )[0];
      await openItem(page, longest);
      const layouts = [];
      for (const viewport of [
        { width: 320, height: 740 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await activeTable(page).scrollIntoViewIfNeeded();
        const pageSize = await noOverflow(page);
        const bounds = await activeTable(page).boundingBox();
        assert(bounds && bounds.width <= viewport.width && bounds.x >= 0);
        layouts.push({ ...viewport, pageSize, table: bounds });
      }
      return { nativeId: longest.id, layouts };
    });
    await check("forage-failure-isolated-and-retry-recovers", async () => {
      const failureContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      try {
        const failurePage = await failureContext.newPage();
        failurePage.setDefaultTimeout(15000);
        let attempts = 0;
        await failurePage.route(
          "**/static/data/forage.json",
          async (request) => {
            attempts++;
            if (attempts === 1)
              await request.fulfill({
                status: 503,
                contentType: "text/plain",
                body: "Planned forage failure",
              });
            else await request.continue();
          },
        );
        await failurePage.goto(report.url, { waitUntil: "networkidle" });
        await openList(failurePage);
        await visible(
          failurePage.getByText("采集品资料加载失败", { exact: true }),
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
        await waitEntries(
          failurePage,
          vanilla.map((item) => item.id),
        );
        assert.equal(attempts, 2);
        report.expectedFailures.push({
          path: "/static/data/forage.json",
          status: 503,
          recoveries: 1,
        });
        return {
          attempts,
          fishAvailableDuringFailure: true,
          retryRecovered: true,
        };
      } finally {
        await failureContext.close();
      }
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    if (page && !page.isClosed()) {
      report.failureUrl = page.url();
      report.visibleText = (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 5000);
    }
    process.exitCode = 1;
    console.error(error);
  } finally {
    try {
      await context?.close();
      await browser?.close();
      if (server.listening)
        await new Promise((resolve) => server.close(resolve));
    } catch (error) {
      report.errors.push({ type: "release", message: error.message });
      report.status = "failed";
      process.exitCode = 1;
    }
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
