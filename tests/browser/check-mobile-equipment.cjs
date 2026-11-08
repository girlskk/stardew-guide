/* Actual built-H5 equipment journeys: qualified identity, native facts and lifecycle. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index];
  assert(
    ["--chrome", "--playwright", "--output", "--run-id", "--resume"].includes(
      key,
    ),
  );
  assert(process.argv[index + 1], `Missing ${key}`);
  args[key] = process.argv[index + 1];
}
const { chromium } = require(args["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const output =
  args["--output"] ||
  path.join(root, "outputs/checks/current/mobile-equipment-browser.json");
const visual = path.join(root, ".build/mobile/visual");
const chrome =
  args["--chrome"] ||
  process.env.CHROME_PATH ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/index.html",
  node: process.version,
  scope:
    "independent equipment list/detail, native values, qualified pins, current preferences, actual Taro scroll and isolated lazy loading",
  checks: [],
  errors: [],
  expectedFailures: [],
  status: "running",
};
// Explicitly resume only after reviewing the failed run and establishing which
// earlier assertions the fix cannot affect. Retained rows name their real run
// and artifact; they are never represented as freshly executed browser checks.
const retained = new Map();
if (args["--resume"]) {
  const previous = JSON.parse(fs.readFileSync(args["--resume"], "utf8"));
  assert.equal(
    previous.status,
    "failed",
    "Resume requires a failed actual run",
  );
  const failedAt = previous.checks.findIndex(
    (check) => check.status === "failed",
  );
  assert(failedAt >= 0);
  for (const row of previous.checks.slice(0, failedAt)) {
    assert.equal(row.status, "passed");
    retained.set(row.id, {
      ...row,
      retainedFromRun: row.retainedFromRun || previous.runId,
      originalInputs: row.originalInputs || previous.inputs,
    });
  }
  report.previousAttempts = [
    ...(previous.previousAttempts || []),
    {
      runId: previous.runId,
      completedAt: previous.completedAt,
      failedCheck: previous.checks[failedAt].id,
      message: previous.checks[failedAt].message?.split("\n")[0],
      httpErrorCount: previous.errors.filter((error) => error.type === "http")
        .length,
      httpExamples: previous.errors
        .filter((error) => error.type === "http")
        .slice(0, 3),
      retainedChecks: [...retained.keys()],
    },
  ];
}
fs.mkdirSync(path.dirname(output), { recursive: true });
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2));
const visible = (locator) => locator.filter({ visible: true });
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const inputFor = (page, label) =>
  visible(page.getByLabel(label, { exact: true })).locator("input");
const entries = (page) =>
  visible(page.locator('[role="listitem"][data-equipment-id]'));
const row = (page, id) =>
  visible(page.locator(`[role="listitem"][data-equipment-id="${id}"]`));
const detail = (page) => visible(page.getByLabel("装备详情", { exact: true }));
const preferences = (page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))?.data,
  );
const kinds = [
  ["sword", "剑"],
  ["dagger", "匕首"],
  ["club", "棍棒"],
  ["slingshot", "弹弓"],
  ["boots", "鞋子"],
  ["ring", "戒指"],
  ["shield", "盾牌"],
  ["armor", "护甲"],
  ["clothing", "衣物"],
  ["hat", "帽子"],
  ["trinket", "饰品"],
  ["other", "其它"],
];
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
  if (retained.has(id)) {
    report.checks.push(retained.get(id));
    save();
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
async function ids(page) {
  return entries(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-equipment-id")),
  );
}
async function waitIds(page, expected) {
  await page.waitForFunction((values) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-equipment-id]'),
    ]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.getAttribute("data-equipment-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...values].sort());
  }, expected);
}
async function back(page) {
  const previous = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, previous);
  const label = {
    "/pages/catalogue/index": "搜索图鉴分类",
    "/equipment/pages/list/index": "搜索装备",
    "/equipment/pages/item/index": "装备详情",
    "/pages/fish-list/index": "搜索鱼类",
    "/crop/pages/crops/index": "搜索作物",
    "/crop/pages/seeds/index": "搜索种子",
    "/forage/pages/list/index": "搜索采集品",
  }[route(page)];
  assert(label, `Unexpected back destination: ${route(page)}`);
  await visible(page.getByLabel(label, { exact: true }))
    .last()
    .waitFor();
}
async function home(page) {
  for (let depth = 0; depth < 8; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(page.getByLabel("打开装备图鉴", { exact: true })).waitFor();
      return;
    }
    if (
      ["/pages/settings/index", "/pages/planning/index"].includes(route(page))
    ) {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
    } else await back(page);
  }
  throw new Error("Visible navigation did not restore catalogue");
}
async function openList(page) {
  if (route(page) !== "/equipment/pages/list/index") {
    await home(page);
    await visible(page.getByLabel("打开装备图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索装备", { exact: true })).waitFor();
}
async function search(page, text) {
  await inputFor(page, "搜索装备").fill(text);
}
async function filters(page) {
  const expand = visible(page.getByLabel("展开装备筛选", { exact: true }));
  if (await expand.count()) await expand.click();
  await visible(page.getByLabel("装备结果排序", { exact: true })).waitFor();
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
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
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
async function reset(page, kind = "all") {
  await openList(page);
  await search(page, "");
  await visible(
    page.getByLabel(
      `筛选${kind === "all" ? "全部" : kinds.find(([value]) => value === kind)[1]}装备`,
      { exact: true },
    ),
  ).click();
  await filters(page);
  await choose(page, "装备内容来源", 0);
  await choose(page, "装备结果排序", 0);
}
async function openItem(page, item) {
  await reset(page);
  await search(page, item.id);
  await row(page, item.id).waitFor();
  await row(page, item.id)
    .getByLabel(`查看${item.name}装备详情`, { exact: true })
    .click();
  await detail(page).waitFor();
  assert.equal(route(page), "/equipment/pages/item/index");
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    item.id,
  );
  assert.equal(await detail(page).getAttribute("data-equipment-id"), item.id);
}
async function my(page) {
  await home(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await visible(page.getByLabel("战斗5级职业", { exact: true })).waitFor();
}
async function mods(page, packs, active) {
  await my(page);
  await selectSettingsMods(page, packs, active);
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
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
  for (const label of ["熊的知识", "里维拉鱼价事件"])
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
}
async function noOverflow(page) {
  const result = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
  }));
  assert(result.scrollWidth <= result.width + 1, JSON.stringify(result));
  return result;
}
function universe(data, selected = []) {
  if (!selected.length) return data.profiles.vanilla.items;
  const allowed = new Set(["V", ...selected]);
  return data.profiles.modded.items.filter(
    (item) =>
      allowed.has(item.contentPack) &&
      item.requires.every((id) => allowed.has(id)),
  );
}
async function pinDetail(page, item, pinned = true) {
  const requested = `${pinned ? "置顶" : "取消置顶"}${item.name}`;
  await detail(page).getByLabel(requested, { exact: true }).click();
  await detail(page)
    .getByLabel(`${pinned ? "取消置顶" : "置顶"}${item.name}`, { exact: true })
    .waitFor();
}
async function observe(page) {
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (response.status() >= 400)
      report.errors.push({
        type: "http",
        status: response.status(),
        url: response.url(),
      });
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED")
      report.errors.push({
        type: "requestfailed",
        message: request.failure()?.errorText,
        url: request.url(),
      });
  });
}
async function main() {
  let browser, context, page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const dataPath = path.join(product, "static/data/equipment.json");
    const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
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
    const byId = new Map(vanilla.map((item) => [item.id, item]));
    const meow = byId.get("(W)65"),
      infinity = byId.get("(W)62");
    assert(meow && infinity);
    report.inputs = [path.join(product, "index.html"), dataPath].map(
      (file) => ({
        path: path.relative(root, file).split(path.sep).join("/"),
        bytes: fs.statSync(file).size,
        modifiedAt: fs.statSync(file).mtime.toISOString(),
      }),
    );
    report.provenance = {
      vanilla: data.profiles.vanilla.provenance,
      modded: data.profiles.modded.provenance,
    };
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 24900 })}/`;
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
    await observe(page);
    const requested = [];
    page.on("request", (request) =>
      requested.push(new URL(request.url()).pathname),
    );
    await page.goto(report.url, { waitUntil: "networkidle" });
    await check(
      "equipment-lazy-directory-default-six-and-all-supported-kinds",
      async () => {
        assert(!requested.some((url) => url.endsWith("/equipment.json")));
        await openList(page);
        await waitIds(
          page,
          vanilla
            .filter((item) => item.kind === "sword")
            .map((item) => item.id),
        );
        assert.equal(
          requested.filter((url) => url.endsWith("/equipment.json")).length,
          1,
        );
        const counts = {};
        for (const [kind, label] of kinds) {
          await visible(
            page.getByLabel(`筛选${label}装备`, { exact: true }),
          ).click();
          const expected = vanilla
            .filter((item) => item.kind === kind)
            .map((item) => item.id);
          await waitIds(page, expected);
          counts[kind] = expected.length;
        }
        for (const kind of [
          "sword",
          "dagger",
          "club",
          "slingshot",
          "boots",
          "ring",
        ])
          assert(counts[kind] > 0, `${kind} is a required supported category`);
        await reset(page);
        await waitIds(
          page,
          vanilla.map((item) => item.id),
        );
        assert.equal(new Set(await ids(page)).size, vanilla.length);
        await readonly(page);
        return {
          defaultKind: "sword",
          nativeCounts: counts,
          total: vanilla.length,
          independentLazyRequests: 1,
        };
      },
    );
    await check(
      "equipment-search-source-sorts-and-unknown-stay-explicit",
      async () => {
        await reset(page);
        await search(page, meow.en.toUpperCase());
        await waitIds(page, [meow.id]);
        await search(page, infinity.id);
        await waitIds(page, [infinity.id]);
        await search(page, infinity.name);
        await waitIds(
          page,
          vanilla
            .filter((item) =>
              [item.name, item.en ?? "", item.id].some((value) =>
                value.toLowerCase().includes(infinity.name.toLowerCase()),
              ),
            )
            .map((item) => item.id),
        );
        await search(page, "不存在的装备000");
        await waitIds(page, []);
        await visible(
          page.getByText("没有符合条件的装备", { exact: true }),
        ).waitFor();
        await search(page, "");
        await filters(page);
        const sortEvidence = [];
        for (const [index, field, descending] of [
          [0, (item) => item.level, false],
          [2, (item) => item.stats.maxDamage, true],
          [3, (item) => item.sale.price, true],
        ]) {
          await choose(page, "装备结果排序", index);
          const actual = await ids(page),
            values = actual.map((id) => field(byId.get(id)));
          const firstUnknown = values.indexOf(null);
          if (firstUnknown !== -1)
            assert(values.slice(firstUnknown).every((value) => value === null));
          const known = values.filter((value) => value !== null);
          for (let at = 1; at < known.length; at++)
            assert(
              descending
                ? known[at] <= known[at - 1]
                : known[at] >= known[at - 1],
            );
          sortEvidence.push({
            index,
            knownCount: known.length,
            unknownLast: firstUnknown,
          });
        }
        await choose(page, "装备结果排序", 1);
        const names = (await ids(page)).map((id) => byId.get(id));
        for (let at = 1; at < names.length; at++)
          assert(
            names[at - 1].name.localeCompare(names[at].name, "zh-CN") <= 0,
          );
        const unknown = vanilla.find((item) => item.sale.status === "unknown");
        assert(unknown, "Unknown native sale coverage needs a real witness");
        await openItem(page, unknown);
        assert.equal(
          (
            await detail(page)
              .getByLabel("装备基础出售参考", { exact: true })
              .innerText()
          ).trim(),
          "尚未明确",
        );
        assert(
          !(
            await detail(page)
              .getByLabel("装备购买价格", { exact: true })
              .innerText()
          ).includes("不可购买"),
        );
        await back(page);
        await reset(page);
        return {
          sorts: sortEvidence,
          unknownNativeId: unknown.id,
          unknownPurchaseNotImpossible: true,
        };
      },
    );
    await check("equipment-built-native-icons-after-url-fix", async () => {
      const samples = new Map();
      for (const [kind] of kinds) {
        const item = vanilla.find((item) => item.kind === kind && item.icon);
        if (item) samples.set(item.id, item);
      }
      for (const qualifier of ["W", "B", "O", "H", "S", "P", "TR"]) {
        const item = vanilla.find(
          (item) => item.id.startsWith(`(${qualifier})`) && item.icon,
        );
        assert(item, `Native ${qualifier} icon witness`);
        samples.set(item.id, item);
      }
      const icons = [];
      for (const item of samples.values()) {
        await reset(page, item.kind);
        await search(page, item.id);
        await row(page, item.id).waitFor();
        const image = await row(page, item.id)
          .locator("img")
          .evaluate(async (image) => {
            await image.decode();
            return {
              src: image.currentSrc,
              width: image.naturalWidth,
              height: image.naturalHeight,
            };
          });
        const size = item.id.startsWith("(H)")
          ? 20
          : item.id.startsWith("(S)")
            ? 8
            : 16;
        assert.equal(image.width, size);
        assert.equal(image.height, size);
        icons.push({ id: item.id, kind: item.kind, ...image });
      }
      await reset(page, "sword");
      await noOverflow(page);
      fs.mkdirSync(visual, { recursive: true });
      await page.screenshot({
        path: path.join(visual, "equipment-fixed-first-screen-390.png"),
      });
      return { icons, fixedFirstScreenDecoded: true };
    });
    await check(
      "equipment-six-tabs-visible-and-natural-horizontal-scroll",
      async () => {
        await reset(page, "sword");
        const collapse = visible(
          page.getByLabel("收起装备筛选", { exact: true }),
        );
        if (await collapse.count()) await collapse.click();
        const group = visible(
          page.getByRole("group", { name: "装备分类", exact: true }),
        );
        const boxes = [];
        fs.mkdirSync(visual, { recursive: true });
        for (const viewport of [
          { width: 390, height: 844 },
          { width: 320, height: 740 },
        ]) {
          await page.setViewportSize(viewport);
          const layout = await group.evaluate((element) => {
            const group = element.getBoundingClientRect();
            return {
              group: {
                left: group.left,
                right: group.right,
                width: group.width,
              },
              tabs: [...element.querySelectorAll('[aria-label^="筛选"]')]
                .slice(0, 6)
                .map((element) => {
                  const r = element.getBoundingClientRect();
                  return {
                    label: element.getAttribute("aria-label"),
                    x: r.x,
                    y: r.y,
                    right: r.right,
                    width: r.width,
                  };
                }),
            };
          });
          assert.equal(layout.tabs.length, 6);
          assert(
            layout.tabs.every((tab) => tab.width < layout.group.width / 3),
          );
          assert(
            layout.tabs.every((tab) => Math.abs(tab.y - layout.tabs[0].y) < 1),
          );
          if (viewport.width === 390)
            assert(
              layout.tabs[5].right <= layout.group.right + 1,
              "Six reference categories must share the 390px first row",
            );
          boxes.push({ width: viewport.width, ...layout });
          await noOverflow(page);
          await entries(page)
            .first()
            .locator("img")
            .evaluate((image) => image.decode());
          await page.screenshot({
            path: path.join(visual, `equipment-tabs-${viewport.width}.png`),
          });
        }
        await group.hover();
        await page.mouse.wheel(450, 0);
        await group.evaluate(
          (element) =>
            new Promise((resolve, reject) => {
              if (element.scrollLeft > 50) return resolve();
              const timer = setTimeout(() => {
                element.removeEventListener("scroll", check);
                reject(
                  new Error("Equipment tab strip did not scroll horizontally"),
                );
              }, 15000);
              const check = () => {
                if (element.scrollLeft > 50) {
                  clearTimeout(timer);
                  element.removeEventListener("scroll", check);
                  resolve();
                }
              };
              element.addEventListener("scroll", check);
            }),
        );
        const horizontalScroll = await group.evaluate(
          (element) => element.scrollLeft,
        );
        await visible(page.getByLabel("筛选剑装备", { exact: true })).click();
        return { boxes, horizontalScroll, nativeFirstRowDecoded: true };
      },
    );
    await check(
      "equipment-native-weapons-price-and-tooltip-values",
      async () => {
        const anchors = [
          [
            meow,
            { level: 4, min: 20, max: 20, speed: 4, weight: 2, sale: 200 },
          ],
          [
            infinity,
            { level: 17, min: 80, max: 100, speed: 4, weight: null, sale: 850 },
          ],
        ];
        for (const [item, expected] of anchors) {
          assert.equal(item.level, expected.level);
          assert.equal(item.stats.minDamage, expected.min);
          assert.equal(item.stats.maxDamage, expected.max);
          assert.equal(item.stats.critChance, 0.02);
          assert.equal(item.displayStats.speed, expected.speed);
          assert.equal(item.displayStats.weight, expected.weight);
          assert.equal(item.sale.price, expected.sale);
          assert.equal(item.sale.status, "known");
          await openItem(page, item);
          const text = await detail(page).innerText();
          assert(text.includes(`${expected.min}–${expected.max}`));
          assert(text.includes("2%"));
          assert(text.includes("速度") && text.includes("+4"));
          assert.equal(
            (
              await detail(page)
                .getByLabel("装备基础出售参考", { exact: true })
                .innerText()
            ).trim(),
            `${expected.sale} g`,
          );
          assert(text.includes(item.id));
          for (const acquisition of item.acquisition.entries) {
            const rendered = await detail(page)
              .locator("[data-equipment-acquisition-id]")
              .evaluateAll(
                (elements, id) =>
                  elements.find(
                    (element) =>
                      element.getAttribute("data-equipment-acquisition-id") ===
                      id,
                  )?.textContent,
                acquisition.id,
              );
            assert(rendered, `Missing real acquisition ${acquisition.id}`);
            for (const value of [
              acquisition.label,
              acquisition.costText,
              acquisition.quantityText,
              acquisition.conditionText,
            ])
              if (value) assert(rendered.includes(value));
          }
          if (item.id === "(W)65") {
            assert(
              item.acquisition.entries.some(
                (entry) => entry.id === "hidden:ForestPylon",
              ),
            );
            assert(text.includes("4心并非所有通路的必要条件"));
          } else {
            assert(
              item.acquisition.entries.some(
                (entry) =>
                  entry.id ===
                  "operation:StardewValley.Tool.Forge:(W)4:GalaxySoul:charge",
              ),
            );
            assert(text.includes("总计3银河之魂＋60火山晶石"));
            assert(text.includes("迷你锻造台"));
          }
          await readonly(page);
          const images = await detail(page)
            .locator("img")
            .evaluateAll(async (images) => {
              await Promise.all(images.map((image) => image.decode()));
              return images.map((image) => ({
                width: image.naturalWidth,
                height: image.naturalHeight,
              }));
            });
          assert(
            images.length > 0 &&
              images.every((image) => image.width > 0 && image.height > 0),
          );
          if (item.id === "(W)65")
            assert(
              images.some((image) => image.width === 16 && image.height === 16),
            );
          await back(page);
        }
        return {
          sourceVersion: data.profiles.vanilla.provenance.gameVersion,
          Meowmere: anchors[0][1],
          InfinityBlade: anchors[1][1],
          rawProbability: 0.02,
        };
      },
    );
    await check(
      "equipment-boots-rings-slingshot-do-not-borrow-melee-values",
      async () => {
        const witnesses = [];
        for (const kind of ["boots", "ring", "slingshot"]) {
          const item = vanilla.find((item) => item.kind === kind);
          assert(item);
          assert.equal(item.stats.minDamage, null);
          assert.equal(item.stats.maxDamage, null);
          assert.equal(item.stats.critChance, null);
          await openItem(page, item);
          const attack = await detail(page)
            .getByText("基础攻击力", { exact: true })
            .locator("..")
            .innerText();
          assert(
            attack
              .trim()
              .endsWith(kind === "slingshot" ? "依弹药与倍率" : "不适用"),
          );
          const critical = await detail(page)
            .getByText("原始暴击率", { exact: true })
            .locator("..")
            .innerText();
          assert(critical.trim().endsWith("不适用"));
          witnesses.push({
            id: item.id,
            kind,
            effects: item.effects.length,
            sale: item.sale,
          });
          await back(page);
        }
        return witnesses;
      },
    );
    await check(
      "equipment-qualified-pins-same-number-different-native-type",
      async () => {
        let pair;
        for (const item of vanilla) {
          const tail = item.id.replace(/^\([^)]*\)/, "");
          const other = vanilla.find(
            (candidate) =>
              candidate.id !== item.id &&
              candidate.id.replace(/^\([^)]*\)/, "") === tail,
          );
          if (other) {
            pair = [item, other];
            break;
          }
        }
        assert(pair, "Need actual native cross-type identity witness");
        for (const item of pair) {
          await openItem(page, item);
          await pinDetail(page, item);
          await back(page);
        }
        const stored = await preferences(page);
        for (const item of pair) assert(stored.pinnedIds.includes(item.id));
        await reset(page);
        const pinned = visible(
          page.getByRole("list", { name: "置顶装备", exact: true }),
        );
        for (const item of pair)
          assert.equal(
            await pinned.locator(`[data-equipment-id="${item.id}"]`).count(),
            1,
          );
        await openItem(page, pair[0]);
        await pinDetail(page, pair[0], false);
        await back(page);
        const after = await preferences(page);
        assert(!after.pinnedIds.includes(pair[0].id));
        assert(after.pinnedIds.includes(pair[1].id));
        await openItem(page, pair[1]);
        await pinDetail(page, pair[1], false);
        await back(page);
        return {
          nativePair: pair.map((item) => item.id),
          onePinDoesNotToggleOther: true,
        };
      },
    );
    await check(
      "equipment-sve-rsv-projection-source-and-hidden-shared-pins",
      async () => {
        const counts = {},
          nativeProjection = [];
        let modPinned;
        for (const selected of [["SVE"], ["RSV"], ["SVE", "RSV"]]) {
          assert(selected.every((id) => packs.some((pack) => pack.id === id)));
          await mods(page, packs, selected);
          await reset(page);
          const expected = universe(data, selected);
          await waitIds(
            page,
            expected.map((item) => item.id),
          );
          counts[selected.join("+")] = expected.length;
          const activePack = selected[0],
            packItems = expected.filter(
              (item) => item.contentPack === activePack,
            );
          assert(packItems.length > 0, `${activePack} needs real equipment`);
          const visiblePacks = data.profiles.modded.contentPacks.filter(
            (pack) => pack.id === "V" || selected.includes(pack.id),
          );
          await choose(
            page,
            "装备内容来源",
            1 + visiblePacks.findIndex((pack) => pack.id === activePack),
          );
          await waitIds(
            page,
            packItems.map((item) => item.id),
          );
          await choose(page, "装备内容来源", 0);
          const sourceInfinity = selected.includes("SVE")
            ? data.profiles.modded.items.find((item) => item.id === infinity.id)
            : infinity;
          await openItem(page, sourceInfinity);
          assert(
            (
              await detail(page)
                .getByText("装备等级", { exact: true })
                .locator("..")
                .innerText()
            )
              .trim()
              .endsWith(String(sourceInfinity.level)),
          );
          assert.equal(
            (
              await detail(page)
                .getByLabel("装备基础出售参考", { exact: true })
                .innerText()
            ).trim(),
            sourceInfinity.sale.price.toLocaleString("zh-CN") + " g",
          );
          nativeProjection.push({
            selected,
            id: sourceInfinity.id,
            level: sourceInfinity.level,
            sale: sourceInfinity.sale.price,
          });
          await back(page);
          if (!modPinned) {
            modPinned = packItems[0];
            await openItem(page, modPinned);
            await pinDetail(page, modPinned);
            await back(page);
          }
        }
        await mods(page, packs, []);
        await reset(page);
        await waitIds(
          page,
          vanilla.map((item) => item.id),
        );
        assert((await preferences(page)).pinnedIds.includes(modPinned.id));
        assert.equal(await row(page, modPinned.id).count(), 0);
        await mods(page, packs, ["SVE"]);
        await reset(page);
        await openItem(page, modPinned);
        await detail(page)
          .getByLabel(`取消置顶${modPinned.name}`, { exact: true })
          .waitFor();
        await pinDetail(page, modPinned, false);
        await back(page);
        await mods(page, packs, []);
        await reset(page);
        return {
          counts,
          nativeProjection,
          modPinned: modPinned.id,
          hiddenPinPreserved: true,
        };
      },
    );
    await check(
      "equipment-v10-partially-loaded-domains-real-writer-cold-refresh-and-my-only",
      async () => {
        const pins = [];
        const crops = JSON.parse(
          fs.readFileSync(path.join(product, "static/data/crops.json"), "utf8"),
        ).profiles.vanilla.crops;
        const forage = JSON.parse(
          fs.readFileSync(
            path.join(product, "static/data/forage.json"),
            "utf8",
          ),
        ).profiles.vanilla.items;
        const crop = crops.find((item) => item.id === "24"),
          seed = crop.plantings[0].seed;
        const witnesses = [
          ["鱼类", "搜索鱼类", catalogue.profiles.vanilla.fish[0]],
          ["作物", "搜索作物", crop],
          ["种子", "搜索种子", seed],
          ["采集品", "搜索采集品", forage[0]],
        ];
        for (const [category, label, item] of witnesses) {
          await home(page);
          await visible(
            page.getByLabel(`打开${category}图鉴`, { exact: true }),
          ).click();
          await visible(page.getByLabel(label, { exact: true })).waitFor();
          // Other domains retain their current search contract. Select their
          // real labeled control, then verify its native identity in storage.
          await inputFor(page, label).fill(item.name);
          const candidate = visible(
            page.getByRole("listitem").filter({
              has: page.getByLabel(`置顶${item.name}`, { exact: true }),
            }),
          );
          await candidate.waitFor();
          await candidate
            .getByLabel(`置顶${item.name}`, { exact: true })
            .click();
          await visible(
            page.getByLabel(`取消置顶${item.name}`, { exact: true }),
          ).waitFor();
          pins.push(`(O)${item.id}`);
        }
        await openItem(page, infinity);
        await pinDetail(page, infinity);
        await back(page);
        pins.push(infinity.id);
        await my(page);
        await choose(page, "战斗5级职业", 2);
        await choose(page, "战斗10级职业", 1);
        await reset(page);
        await search(page, infinity.en);
        await choose(page, "装备结果排序", 2);
        const before = await preferences(page);
        assert.equal(before.schemaVersion, 14);
        assert.equal(before.equipmentQuery.search, infinity.en);
        assert.equal(before.equipmentQuery.kind, "all");
        assert.equal(before.equipmentQuery.sort, "damage-desc");
        for (const id of pins)
          assert(before.pinnedIds.includes(id), `Actual writer lost ${id}`);
        await page.reload({ waitUntil: "networkidle" });
        await row(page, infinity.id).waitFor();
        const after = await preferences(page);
        for (const field of [
          "schemaVersion",
          "plantingSettings",
          "plantQueries",
          "selectedMods",
          "professions",
          "pinnedIds",
          "equipmentQuery",
          "query",
          "cropQuery",
          "seedQuery",
          "forageQuery",
        ])
          assert.deepEqual(
            after[field],
            before[field],
            `Cold equipment writer changed ${field}`,
          );
        // Already loaded domains retain their pins while artisan remains unloaded.
        for (const [category, label] of [
          ["作物", "搜索作物"],
          ["采集品", "搜索采集品"],
        ]) {
          await home(page);
          await visible(
            page.getByLabel(`打开${category}图鉴`, { exact: true }),
          ).click();
          await visible(page.getByLabel(label, { exact: true })).waitFor();
          await visible(page.getByRole("listitem")).first().waitFor();
        }
        for (const id of pins)
          assert(
            (await preferences(page)).pinnedIds.includes(id),
            `Loaded validation lost ${id}`,
          );
        await openItem(page, infinity);
        await readonly(page);
        assert((await detail(page).innerText()).includes("80–100"));
        await my(page);
        await choose(page, "战斗5级职业", 0);
        await reset(page);
        return {
          currentSchema: 10,
          actualUIWrittenPins: pins,
          equipmentQuery: before.equipmentQuery,
          professions: before.professions,
          coldPartialDomainRetention: true,
        };
      },
    );
    await check(
      "equipment-real-taro-list-return-scroll-and-320-390-layout",
      async () => {
        await reset(page, "sword");
        await waitIds(
          page,
          vanilla
            .filter((item) => item.kind === "sword")
            .map((item) => item.id),
        );
        const scrolling = visible(
          page
            .locator(".taro_page")
            .filter({ has: page.getByLabel("搜索装备", { exact: true }) }),
        );
        assert.equal(await scrolling.count(), 1);
        await page.mouse.move(200, 500);
        await page.mouse.wheel(0, 1400);
        await page.waitForFunction(() =>
          [...document.querySelectorAll(".taro_page")].some(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索装备"]') &&
              element.scrollTop > 900,
          ),
        );
        const before = await scrolling.evaluate((element) => element.scrollTop);
        const target = await entries(page).evaluateAll((elements) =>
          elements
            .find((element) => {
              const r = element.getBoundingClientRect();
              return r.top >= 100 && r.top < innerHeight / 2;
            })
            ?.getAttribute("data-equipment-id"),
        );
        assert(target);
        const item = byId.get(target);
        assert(item);
        await row(page, target)
          .getByLabel(`查看${item.name}装备详情`, { exact: true })
          .click();
        await detail(page).waitFor();
        await back(page);
        await page.waitForFunction((value) => {
          const element = [...document.querySelectorAll(".taro_page")].find(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索装备"]'),
          );
          return element && Math.abs(element.scrollTop - value) < 5;
        }, before);
        const after = await scrolling.evaluate((element) => element.scrollTop),
          layouts = [];
        fs.mkdirSync(visual, { recursive: true });
        for (const viewport of [
          { width: 320, height: 740 },
          { width: 390, height: 844 },
        ]) {
          await page.setViewportSize(viewport);
          await scrolling.evaluate((element) => element.scrollTo(0, 0));
          layouts.push(await noOverflow(page));
          await page.screenshot({
            path: path.join(visual, `equipment-list-${viewport.width}.png`),
          });
        }
        for (const item of [meow, infinity]) {
          await openItem(page, item);
          for (const viewport of [
            { width: 320, height: 740 },
            { width: 390, height: 844 },
          ]) {
            await page.setViewportSize(viewport);
            await noOverflow(page);
            await page.screenshot({
              path: path.join(
                visual,
                `equipment-detail-${item.id === meow.id ? "meowmere" : "infinity"}-${viewport.width}.png`,
              ),
            });
          }
        }
        await mods(page, packs, ["RSV"]);
        await reset(page);
        const long = universe(data, ["RSV"])
          .filter((item) => item.contentPack === "RSV")
          .sort((left, right) => right.name.length - left.name.length)[0];
        assert(long);
        await openItem(page, long);
        for (const viewport of [
          { width: 320, height: 740 },
          { width: 390, height: 844 },
        ]) {
          await page.setViewportSize(viewport);
          await noOverflow(page);
          await page.screenshot({
            path: path.join(
              visual,
              `equipment-mod-detail-${viewport.width}.png`,
            ),
          });
        }
        return { before, after, target, layouts, longModId: long.id };
      },
    );
    await check(
      "equipment-cold-qualified-deep-link-unknown-and-payload-failure-isolation",
      async () => {
        const cold = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        try {
          const coldPage = await cold.newPage();
          coldPage.setDefaultTimeout(15000);
          await coldPage.goto(
            report.url +
              "#/equipment/pages/item/index?id=" +
              encodeURIComponent(meow.id),
            { waitUntil: "networkidle" },
          );
          await detail(coldPage).waitFor();
          assert.equal(
            await detail(coldPage).getAttribute("data-equipment-id"),
            meow.id,
          );
          await readonly(coldPage);
          await coldPage.goto(
            report.url +
              "#/equipment/pages/item/index?id=" +
              encodeURIComponent("(W)unknown-native-id"),
            { waitUntil: "networkidle" },
          );
          await coldPage.reload({ waitUntil: "networkidle" });
          await visible(
            coldPage.getByText("当前资料中没有这件装备", { exact: true }),
          ).waitFor();
        } finally {
          await cold.close();
        }
        const failed = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        let attempts = 0;
        try {
          const failurePage = await failed.newPage();
          failurePage.setDefaultTimeout(15000);
          await failurePage.route(
            "**/static/data/equipment.json",
            async (request) => {
              attempts++;
              if (attempts === 1)
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned equipment payload failure",
                });
              else await request.continue();
            },
          );
          await failurePage.goto(report.url, { waitUntil: "networkidle" });
          await openList(failurePage);
          await visible(
            failurePage.getByText("装备资料加载失败", { exact: true }),
          ).waitFor();
          await home(failurePage);
          await visible(
            failurePage.getByLabel("打开鱼类图鉴", { exact: true }),
          ).click();
          await visible(
            failurePage.getByLabel("搜索鱼类", { exact: true }),
          ).waitFor();
          await my(failurePage);
          await visible(
            failurePage.getByLabel("战斗5级职业", { exact: true }),
          ).waitFor();
          await openList(failurePage);
          await visible(
            failurePage.getByText("重新加载", { exact: true }),
          ).click();
          await waitIds(
            failurePage,
            vanilla
              .filter((item) => item.kind === "sword")
              .map((item) => item.id),
          );
          assert.equal(attempts, 2);
        } finally {
          await failed.close();
        }
        report.expectedFailures.push({
          path: "/static/data/equipment.json",
          status: 503,
          recovered: true,
        });
        return {
          coldNativeId: meow.id,
          unknownNativeId: "(W)unknown-native-id",
          attempts,
          fishAndMyAvailable: true,
        };
      },
    );
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    process.exitCode = 1;
    console.error(error);
    if (page && !page.isClosed()) {
      report.failureUrl = page.url();
      report.visibleText = (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 6000);
    }
  } finally {
    await context?.close();
    await browser?.close();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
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
