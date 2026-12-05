/* Focused readback of the actual built forage package. No source overlays. */
"use strict";
const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const {
  loadCatalogueRows,
  revealNextListBatch,
} = require("../helpers/mobile-list-controls.cjs");
const {
  selectMods: selectSettingsMods,
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");

const assert = require("node:assert/strict");
const {
  selectCatalogueChoice,
  selectCatalogueFilter,
} = require("../helpers/mobile-catalogue-controls.cjs");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  assert(
    ["--chrome", "--playwright", "--output", "--run-id", "--focus"].includes(
      name,
    ),
  );
  assert(process.argv[index + 1], `Missing value for ${name}`);
  args[name] = process.argv[index + 1];
}
const { chromium, devices } = require(args["--playwright"] || "playwright");
const focus = args["--focus"];
assert([undefined, "locations"].includes(focus));
const handset = {
  ...devices["iPhone 16"],
  viewport: { width: 393, height: 852 },
};
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const output =
  args["--output"] ||
  path.join(root, ".build/mobile/h5/validation/mobile-forage-browser.json");
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/current/index.html",
  scope:
    focus === "locations"
      ? "iPhone 16 (393×852) targeted FTM condition translation and native " +
        "location grouping; other list, price and lifecycle scenarios not " +
        "rerun."
      : "iPhone 16 forage list, effects only when present, concise details, " +
        "actual data, shared pins, global conditions and isolated loading",
  viewport: handset.viewport,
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
const foragePageSize = 36;
const viewport = (page) =>
  visible(
    page.locator(".taro_page").filter({
      has: page.getByLabel("搜索采集品", { exact: true }),
    }),
  );
const waitTotal = (page, count) =>
  visible(page.getByText("共 " + count + " 条结果", { exact: true })).waitFor();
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
    if (pathname === "/favicon.ico") {
      return void response.writeHead(204).end();
    }
    const file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      return void response.writeHead(404).end("Not found");
    }
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400).end("Invalid path");
  }
});

async function check(id, action) {
  if (
    focus === "locations" &&
    id !== "forage-readable-ftm-conditions-and-native-location-grouping"
  ) {
    return;
  }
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
  await waitTotal(page, ids.length);
  await loadCatalogueRows(page, entries(page), ids.length, viewport(page));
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
    } else {
      await back(page);
    }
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
  if (label.endsWith("内容来源")) {
    return selectCatalogueFilter(page, "来源", index);
  }
  if (label === "花获取方式") {
    return selectCatalogueFilter(page, "获取方式", index);
  }
  const control = visible(page.getByLabel(label, { exact: true }));
  if (!(await control.count())) {
    const expand = visible(page.getByLabel("展开采集品筛选", { exact: true }));
    if (await expand.count()) {
      await expand.click();
    }
  }
  const picker = page.locator("taro-picker-core").filter({ has: control });
  await control.click();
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
  for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"]) {
    for (const level of [5, 10]) {
      assert.equal(
        await visible(
          page.getByLabel(`${skill}${level}级职业`, { exact: true }),
        ).count(),
        0,
      );
    }
  }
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
  ]) {
    for (const [index, quality] of qualities.entries()) {
      assert.equal(
        await table
          .getByRole("cell", {
            name: `${quality}${label} ${values?.[index] ?? "-"}${label === "售价" ? " g" : ""}`,
            exact: true,
          })
          .count(),
        1,
      );
    }
  }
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
  let browser;
  let context;
  let page;
  try {
    assert.equal(
      process.platform,
      "win32",
      "Acceptance target is Windows Chrome",
    );
    assert(fs.existsSync(chrome), `Chrome executable: ${chrome}`);
    const dataFile = path.join(product, h5DataPath("forage.json"));
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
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
      ...handset,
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
      if (response.status() >= 400) {
        report.errors.push({
          type: "http",
          url: response.url(),
          status: response.status(),
        });
      }
    });
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED") {
        report.errors.push({
          type: "requestfailed",
          url: request.url(),
          message: request.failure()?.errorText,
        });
      }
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
      assert(
        !/未选择采集职业/.test(await visible(page.locator("body")).innerText()),
      );
      await mods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await openList(page);
      await waitTotal(page, modded.length);
      const firstBatch = await entries(page).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-forage-id")),
      );
      assert.equal(firstBatch.length, foragePageSize);
      const later = modded.find((item) => !firstBatch.includes(item.id));
      assert(later, "A native forage item exists after the first batch");
      await search(page, later.id);
      await visible(
        page.getByLabel("查看" + later.name + "采集品详情", { exact: true }),
      ).waitFor();
      await search(page, "");
      await waitTotal(page, modded.length);
      assert.equal(await entries(page).count(), foragePageSize);
      await revealNextListBatch(page, entries(page));
      const appended = entries(page).nth(foragePageSize);
      const opener = appended.getByLabel(/^查看.+采集品详情$/);
      await opener.scrollIntoViewIfNeeded();
      const top = await viewport(page).evaluate((element) => element.scrollTop);
      const before = await entries(page).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-forage-id")),
      );
      assert.equal(before.length, foragePageSize * 2);
      assert.deepEqual(before.slice(0, foragePageSize), firstBatch);
      await opener.click();
      await activeTable(page).waitFor();
      await back(page);
      await waitTotal(page, modded.length);
      await page.waitForFunction((position) => {
        const scrolling = [...document.querySelectorAll(".taro_page")].find(
          (element) =>
            element.getBoundingClientRect().height > 0 &&
            element.querySelector('[aria-label="搜索采集品"]'),
        );
        return scrolling && Math.abs(scrolling.scrollTop - position) < 4;
      }, top);
      assert.deepEqual(
        await entries(page).evaluateAll((rows) =>
          rows.map((row) => row.getAttribute("data-forage-id")),
        ),
        before,
      );
      // Route visibility can precede Taro's deferred return-scroll restoration.
      await page.waitForFunction((previousCount) => {
        const page = [...document.querySelectorAll(".taro_page")].find(
          (element) =>
            element.getBoundingClientRect().height > 0 &&
            element.querySelector('[aria-label="搜索采集品"]'),
        );
        if (!page) {
          return false;
        }
        if (page.querySelectorAll("[data-forage-id]").length > previousCount) {
          return true;
        }
        const marker = page.querySelector("[data-list-continuation]");
        if (
          marker &&
          marker.getBoundingClientRect().bottom > page.clientHeight
        ) {
          marker.scrollIntoView({ block: "end" });
        }
        return false;
      }, before.length);
      await waitEntries(
        page,
        modded.map((item) => item.id),
      );
      await mods(page, packs, []);
      await openList(page);
      await waitTotal(page, vanilla.length);
      return {
        vanillaItems: vanilla.length,
        fullModItems: modded.length,
        initiallyMounted: firstBatch.length,
        retainedAfterDetail: before.length,
        continuedAfterDetail: modded.length,
        laterNativeSearch: later.id,
        initialPayloadRequests: 0,
        afterEntryPayloadRequests: 1,
      };
    });
    await check(
      "forage-readable-ftm-conditions-and-native-location-grouping",
      async () => {
        await mods(
          page,
          packs,
          packs.filter((pack) => pack.id !== "V").map((pack) => pack.id),
        );
        const candidates = [
          modded.find((item) =>
            item.sources.some(
              (source) => source.locationId === "Custom_Ridgeside_AguarCave",
            ),
          ),
          modded.find((item) =>
            item.sources.some(
              (source) => source.locationId === "Custom_Ridgeside_SummitFarm",
            ),
          ),
          modded.find((item) =>
            item.sources.some((source) =>
              source.conditions.some((text) => text.includes("暗影人")),
            ),
          ),
          modded.find(
            (item) =>
              item.sources.filter(
                (source) =>
                  source.locationId === "Custom_SpriteSpring2" &&
                  source.conditions.some((text) => /第[34]年起/.test(text)),
              ).length === 2,
          ),
          modded.find((item) => item.id === "418"),
          modded.find((item) => item.id === "402"),
        ];
        const evidence = [];
        for (const item of candidates) {
          assert(item);
          await openItem(page, item);
          const group = visible(
            page.getByLabel("采集品出现来源", { exact: true }),
          );
          assert.equal(
            await group.locator("[data-forage-location-id]").count(),
            new Set(item.sources.map((source) => source.locationId)).size,
          );
          const text = await group.innerText();
          assert(
            !/PLAYER_|RANDOM|HasDialogueAnswer|HasSeenEvent|CPConditions|Rain|Storm|Winter|Summer|Spring|Fall/.test(
              text,
            ),
          );
          for (const source of item.sources) {
            const node = group.locator(
              "[data-forage-source-id=" + JSON.stringify(source.id) + "]",
            );
            await node.waitFor();
            for (const condition of source.conditions) {
              assert((await node.innerText()).includes(condition));
            }
          }
          if (item === candidates[3]) {
            const spring = group.locator(
              '[data-forage-location-id="Custom_SpriteSpring2"]',
            );
            assert.equal(await spring.count(), 1);
            assert(
              (await spring.innerText()).includes("第3年起") &&
                (await spring.innerText()).includes("第4年起"),
            );
            assert(
              (await spring.innerText()).includes("0–2份") &&
                (await spring.innerText()).includes("1–2份"),
            );
          }
          if (item.id === "418" || item.id === "402") {
            const forest = group.locator(
              '[data-forage-location-id="Custom_ForestWest"]',
            );
            assert.equal(await forest.count(), 1);
            assert.match(await forest.innerText(), /有额外规则/);
            const differences = forest.locator('[class*="ruleDifference"]');
            const highlighted = (await differences.allTextContents()).join(
              "\n",
            );
            assert.match(
              highlighted,
              /横 8–149 格、纵 35–132 格；横 76–152 格、纵 5–35 格/,
            );
            assert.match(highlighted, /横 80–151 格、纵 9–37 格/);
            assert.match(highlighted, /横 57–65 格、纵 144–150 格/);
            assert.match(text, /金苹果峰/);
            assert.match(text, /深山岔路口/);
            assert(!/地点名称尚未收录|no translation:/.test(text));
          }
          evidence.push({
            id: item.id,
            locationCards: new Set(
              item.sources.map((source) => source.locationId),
            ).size,
            rules: item.sources.length,
            conditions: item.sources.flatMap((source) => source.conditions),
          });
        }
        await mods(page, packs, []);
        await openList(page);
        await search(page, "");
        return evidence;
      },
    );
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
      await selectCatalogueChoice(page, "季节筛选", 4);
      const expected = vanilla
        .filter((item) =>
          item.sources.some((source) => source.seasons.includes("winter")),
        )
        .map((item) => item.id);
      await waitEntries(page, expected);
      const locations = new Map(
        vanilla.flatMap((item) =>
          item.sources.map((source) => [source.locationId, source.location]),
        ),
      );
      const orderedLocations = [...locations].sort(
        (a, b) => a[1].localeCompare(b[1], "zh-CN") || a[0].localeCompare(b[0]),
      );
      const selectedLocation = orderedLocations.find(([id]) =>
        vanilla.some((item) =>
          item.sources.some(
            (source) =>
              source.locationId === id && source.seasons.includes("winter"),
          ),
        ),
      );
      assert(selectedLocation);
      await selectCatalogueFilter(
        page,
        "采集地点",
        orderedLocations.findIndex(([id]) => id === selectedLocation[0]) + 1,
      );
      const winterLocal = vanilla
        .filter((item) =>
          item.sources.some(
            (source) =>
              source.locationId === selectedLocation[0] &&
              source.seasons.includes("winter"),
          ),
        )
        .map((item) => item.id);
      await waitEntries(page, winterLocal);
      await selectCatalogueFilter(page, "采集地点", 0);
      assert.equal(await page.getByLabel(/采集品结果排序/).count(), 0);
      await waitEntries(page, expected);
      const ordered = await entries(page).evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-forage-id")),
      );
      const values = ordered.map(
        (id) => vanilla.find((item) => item.id === id).prices.none[0],
      );
      for (let index = 1; index < values.length; index++) {
        assert(values[index] <= values[index - 1]);
      }
      await selectCatalogueChoice(page, "季节筛选", 0);
      return {
        caseInsensitiveEnglish: true,
        nativeIdSearch: true,
        emptyResult: true,
        winterItems: expected.length,
        locationId: selectedLocation[0],
        winterLocationItems: winterLocal.length,
        descendingPrices: values,
      };
    });
    await check(
      "forage-unbuffed-details-have-no-empty-effects-or-redundant-notes",
      async () => {
        const plain = vanilla.find((item) => item.id === "18");
        assert(plain);
        assert.equal(plain.buffs.length, 0);
        await openItem(page, plain);
        await activeTable(page).waitFor();
        const facts = visible(
          page.getByRole("region", { name: "采集品地点", exact: true }),
        );
        const factsText = await facts.innerText();
        assert(factsText.includes("出现地点"));
        for (const label of [
          "增益效果",
          "增益时长",
          "无增益",
          "以下增益按普通品质显示",
        ]) {
          assert(!factsText.includes(label), label);
        }
        const text = await visible(page.locator("body")).innerText();
        for (const note of [
          "未选择采集职业",
          "上方增益以普通品质为准",
          "采集品质规则 ·",
          "不可食用，能量",
        ]) {
          assert(!text.includes(note), note);
        }
        return {
          nativeId: plain.id,
          buffCount: 0,
          emptyEffectFactsAbsent: true,
          redundantNotesAbsent: true,
        };
      },
    );
    await check("dewdrop-actual-source-values-and-matrix", async () => {
      await mods(page, packs, ["SVE"]);
      await openList(page);
      await search(page, "");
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
      assert(factsText.includes("增益效果"));
      assert(factsText.includes("增益时长"));
      assert(factsText.includes("增益时长（普通品质）"));
      assert(!factsText.includes("以下增益按普通品质显示"));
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
      ]) {
        assert(factsText.includes(text));
      }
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
        await selectCatalogueChoice(page, "季节筛选", 1);
        const target = entries(page).last();
        const targetId = await target.getAttribute("data-forage-id");
        const targetItem = modded.find((item) => item.id === targetId);
        assert(targetItem);
        const scrolling = viewport(page);
        const opener = target.getByLabel(`查看${targetItem.name}采集品详情`, {
          exact: true,
        });
        await opener.scrollIntoViewIfNeeded();
        const openerBox = await opener.boundingBox();
        assert(openerBox);
        const readQuery = () =>
          scrolling
            .locator("input")
            .evaluateAll((inputs) => inputs.map((input) => input.value));
        const queryBefore = await readQuery();
        const idsBefore = await entries(page).evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("data-forage-id")),
        );
        const before = await scrolling.evaluate((element) => element.scrollTop);
        await page.mouse.click(
          openerBox.x + openerBox.width / 2,
          openerBox.y + openerBox.height / 2,
        );
        await activeTable(page).waitFor();
        await back(page);
        await entries(page).last().waitFor();
        assert.match(
          await visible(
            page.getByLabel("季节筛选", { exact: true }),
          ).innerText(),
          /春季/,
        );
        await page.waitForFunction((value) => {
          const element = [...document.querySelectorAll(".taro_page")].find(
            (element) =>
              element.getBoundingClientRect().height > 0 &&
              element.querySelector('[aria-label="搜索采集品"]'),
          );
          return element && Math.abs(element.scrollTop - value) < 4;
        }, before);
        assert.deepEqual(await readQuery(), queryBefore);
        const idsAfter = await entries(page).evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("data-forage-id")),
        );
        assert.deepEqual(idsAfter.slice(0, idsBefore.length), idsBefore);
        assert.equal(new Set(idsAfter).size, idsAfter.length);
        const after = await scrolling.evaluate((element) => element.scrollTop);
        await selectCatalogueChoice(page, "季节筛选", 0);
        await mods(page, packs, []);
        await openList(page);
        await search(page, dewdrop.id);
        await waitEntries(page, []);
        await mods(page, packs, ["SVE"]);
        await openList(page);
        const defaultSveIds = modded
          .filter(
            (item) =>
              ["V", "SVE"].includes(item.contentPack) &&
              item.sources.some((source) =>
                source.contentPacks.every((pack) =>
                  ["V", "SVE"].includes(pack),
                ),
              ),
          )
          .map((item) => item.id);
        await waitEntries(page, defaultSveIds);
        assert.equal(
          await visible(
            page.getByLabel(`取消置顶${dewdrop.name}`, { exact: true }),
          ).count(),
          1,
        );
        await page.reload({ waitUntil: "networkidle" });
        await waitEntries(page, defaultSveIds);
        await page.waitForFunction(() => {
          const element = [...document.querySelectorAll(".taro_page")].find(
            (element) =>
              element.getBoundingClientRect().height > 0 &&
              element.querySelector('[aria-label="搜索采集品"]'),
          );
          return element && element.scrollTop < 4;
        });
        assert.equal(
          await visible(page.locator("input")).first().inputValue(),
          "",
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
          defaultQueryRestored: true,
          detailQueryPreserved: true,
          targetId,
          previousScrollTop: before,
          scrollTop: after,
          reloadScrollTop: await scrolling.evaluate(
            (element) => element.scrollTop,
          ),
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
      const text = await visible(page.locator("body")).innerText();
      assert(!text.includes("采集品质规则 ·"));
      assert(!text.includes("未选择采集职业"));
      await readonly(page);
      await my(page);
      await setSettingsSwitch(page, "events", "熊的知识", false);
      await choose(page, "采集5级职业", 0);
      await openItem(page, blackberry);
      await matrix(page, [20, 25, 30, 40], blackberry.restoration);
      return {
        nativeId: "410",
        ...values,
        botanistNarrativeAbsent: true,
        eventOnlyInMy: true,
        globalStateRestored: true,
      };
    });
    await check("forage-iphone16-and-long-source-layout", async () => {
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
      for (const viewport of [handset.viewport]) {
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
        ...handset,
        isMobile: true,
        hasTouch: true,
      });
      try {
        const failurePage = await failureContext.newPage();
        failurePage.setDefaultTimeout(15000);
        let attempts = 0;
        await failurePage.route(
          `**${h5DataRequest("forage.json")}`,
          async (request) => {
            attempts++;
            if (attempts === 1) {
              await request.fulfill({
                status: 503,
                contentType: "text/plain",
                body: "Planned forage failure",
              });
            } else {
              await request.continue();
            }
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
          path: h5DataRequest("forage.json"),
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
      if (server.listening) {
        await new Promise((resolve) => server.close(resolve));
      }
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
