"use strict";
const {
  selectCatalogueSource,
  selectCatalogueChoice,
} = require("../helpers/mobile-catalogue-controls.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
/* Read actual shared equipment H5 payload and dedicated trinket journeys. */
const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { sortControl } = require("../helpers/mobile-list-controls.cjs");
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
for (let i = 2; i < process.argv.length; i += 2) {
  assert(
    [
      "--chrome",
      "--playwright",
      "--output",
      "--run-id",
      "--resume",
      "--focus",
    ].includes(process.argv[i]),
  );
  assert(process.argv[i + 1]);
  args[process.argv[i]] = process.argv[i + 1];
}
const focus = args["--focus"];
assert(focus === undefined || focus === "readability");
assert(
  !(focus && args["--resume"]),
  "A focused run verifies the current build independently",
);
const focusedChecks = new Set([
  "trinket-directory-eight-native-items-and-shared-lazy-payload",
  "trinket-complete-native-reforge-tables-and-explicit-inapplicability",
  "trinket-parrot-coin-effect-is-distinct-from-reforge-and-real-acquisition",
  "trinket-mod-keychains-native-qualifier-source-and-hidden-pin",
]);
const { chromium } = require(args["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const output =
  args["--output"] ||
  path.join(root, ".build/mobile/h5/validation/mobile-trinkets-browser.json");
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/current/index.html",
  scope: focus
    ? "Focused H5 trinket readability: complete reforge tables, " +
      "player-facing acquisition and equip mechanics for the native and Mod " +
      "entries."
    : "dedicated trinket list, shared native equipment detail, complete " +
      "random branches, effects, v19 global ownership and shared loader",
  node: process.version,
  checks: [],
  errors: [],
  expectedFailures: [],
  status: "running",
  ...(focus ? { skippedChecks: [] } : {}),
};
const retained = new Map();
if (args["--resume"]) {
  const prior = JSON.parse(fs.readFileSync(args["--resume"], "utf8"));
  assert(["passed", "failed"].includes(prior.status));
  const failedAt =
    prior.status === "passed"
      ? prior.checks.length
      : prior.checks.findIndex((row) => row.status === "failed");
  assert(failedAt >= 0);
  for (const row of prior.checks.slice(0, failedAt)) {
    retained.set(row.id, {
      ...row,
      retainedFromRun: row.retainedFromRun || prior.runId,
      originalInputs: row.originalInputs || prior.inputs,
    });
  }
  report.previousAttempts = [
    ...(prior.previousAttempts || []),
    {
      runId: prior.runId,
      status: prior.status,
      failedCheck: prior.checks[failedAt]?.id,
      message: prior.checks[failedAt]?.message?.split("\n")[0],
      completedAt: prior.completedAt,
      httpErrorCount: prior.errors.filter((error) => error.type === "http")
        .length,
      httpExamples: prior.errors
        .filter((error) => error.type === "http")
        .slice(0, 3),
    },
  ];
  report.expectedFailures = (prior.expectedFailures || []).map((entry) => ({
    ...entry,
    retainedFromRun: entry.retainedFromRun || prior.runId,
  }));
}
fs.mkdirSync(path.dirname(output), { recursive: true });
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2));
const visible = (locator) => locator.filter({ visible: true });
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const inputFor = (page, label) =>
  visible(page.getByLabel(label, { exact: true })).locator("input");
const entries = (page) =>
  visible(page.locator('[role="listitem"][data-trinket-id]'));
const row = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-trinket-id=' + JSON.stringify(id) + "]",
    ),
  );
const detail = (page) => visible(page.getByLabel("饰品详情", { exact: true }));
const stored = (page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))?.data,
  );
function assertGlobalPreferences(value) {
  assert.equal(value.schemaVersion, 19);
  for (const key of Object.keys(value)) {
    assert(!/query/i.test(key), `List query must not be persisted: ${key}`);
  }
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  try {
    const url = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (url === "/favicon.ico") {
      return void response.writeHead(204).end();
    }
    const file = path.resolve(
      product,
      "." + (url === "/" ? "/index.html" : url),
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
  if (focus && !focusedChecks.has(id)) {
    report.skippedChecks.push(id);
    return;
  }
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
    elements.map((element) => element.getAttribute("data-trinket-id")),
  );
}
async function waitIds(page, expected) {
  await page.waitForFunction((expected) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-trinket-id]'),
    ]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.getAttribute("data-trinket-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...expected].sort());
  }, expected);
}
async function back(page) {
  const before = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((before) => location.href !== before, before);
  const label = {
    "/pages/catalogue/index": "搜索图鉴分类",
    "/equipment/pages/trinkets/index": "搜索饰品",
    "/equipment/pages/list/index": "搜索装备",
    "/equipment/pages/item/index": "装备详情",
    "/pages/fish-list/index": "搜索鱼类",
    "/crop/pages/crops/index": "搜索作物",
    "/crop/pages/seeds/index": "搜索种子",
    "/forage/pages/list/index": "搜索采集品",
  }[route(page)];
  assert(label, route(page));
  await visible(page.getByLabel(label, { exact: true }))
    .last()
    .waitFor();
}
async function home(page) {
  for (let depth = 0; depth < 8; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(page.getByLabel("打开饰品图鉴", { exact: true })).waitFor();
      return;
    }
    if (
      ["/pages/settings/index", "/pages/planning/index"].includes(route(page))
    ) {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
    } else {
      await back(page);
    }
  }
  throw Error("Cannot restore catalogue through visible navigation");
}
async function openList(page) {
  if (route(page) !== "/equipment/pages/trinkets/index") {
    await home(page);
    await visible(page.getByLabel("打开饰品图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索饰品", { exact: true })).waitFor();
}
async function search(page, text) {
  await inputFor(page, "搜索饰品").fill(text);
}
async function choose(page, label, index) {
  if (label.includes("内容来源")) {
    return selectCatalogueSource(page, index);
  }
  const control = visible(page.getByLabel(label, { exact: true }));
  if (!(await control.count())) {
    const expand = page
      .locator('[aria-label^="展开"][aria-label$="筛选"]')
      .filter({ visible: true });
    if (await expand.count()) {
      await expand.first().click();
    }
  }
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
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
async function reset(page) {
  await openList(page);
  await search(page, "");
  await entries(page).first().waitFor();
  if (await visible(page.getByLabel("其他筛选", { exact: true })).count()) {
    await choose(page, "饰品内容来源", 0);
  }
  assert.equal(await sortControl(page, "饰品结果排序").count(), 0);
}
async function openItem(page, item) {
  await reset(page);
  await search(page, item.id);
  await row(page, item.id)
    .getByLabel(`查看${item.name}饰品详情`, { exact: true })
    .click();
  await detail(page).waitFor();
  assert.equal(route(page), "/equipment/pages/item/index");
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    item.id,
  );
  assert.equal(await detail(page).getAttribute("data-trinket-id"), item.id);
}
async function my(page) {
  await home(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await visible(page.getByLabel("战斗5级职业", { exact: true })).waitFor();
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
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
  for (const label of ["熊的知识", "里维拉鱼价事件"]) {
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
  }
}
async function tableOverflows(table) {
  return table.evaluate((element) => {
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (
        node.scrollWidth > node.clientWidth + 1 &&
        /auto|scroll/.test(getComputedStyle(node).overflowX)
      ) {
        return true;
      }
    }
    return false;
  });
}

async function noOverflow(page) {
  const value = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
  }));
  assert(value.scrollWidth <= value.width + 1, JSON.stringify(value));
  return value;
}
function universe(data, selected = []) {
  if (!selected.length) {
    return data.profiles.vanilla.items.filter(
      (item) => item.kind === "trinket",
    );
  }
  const allowed = new Set(["V", ...selected]);
  return data.profiles.modded.items.filter(
    (item) =>
      item.kind === "trinket" &&
      allowed.has(item.contentPack) &&
      item.requires.every((pack) => allowed.has(pack)),
  );
}
async function pin(page, item, pinned = true) {
  await detail(page)
    .getByLabel(`${pinned ? "置顶" : "取消置顶"}${item.name}`, { exact: true })
    .click();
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
    if (response.status() >= 400) {
      report.errors.push({
        type: "http",
        status: response.status(),
        url: response.url(),
      });
    }
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") {
      report.errors.push({
        type: "requestfailed",
        message: request.failure()?.errorText,
        url: request.url(),
      });
    }
  });
}
const nativeIds = [
  "MagicHairDye",
  "FrogEgg",
  "MagicQuiver",
  "FairyBox",
  "ParrotEgg",
  "IceRod",
  "IridiumSpur",
  "BasiliskPaw",
].map((id) => "(TR)" + id);
const branch = (outcome) => JSON.parse(outcome.id).slice(3);
const percent = (value) =>
  new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 4 }).format(
    value * 100,
  ) + "%";
function close(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
}
async function expectUsage(host, item) {
  assert(item.trinket.usage.length > 0, item.id);
  const section = host.getByRole("region", {
    name: "饰品详细信息",
    exact: true,
  });
  await section.waitFor();
  const paragraphs = await section
    .locator("[data-trinket-usage-id]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.trinketUsageId,
        text: node.textContent,
      })),
    );
  assert.deepEqual(
    paragraphs,
    item.trinket.usage.map(({ id, text }) => ({ id, text })),
  );
  const shown = paragraphs.map(({ text }) => text).join("\n");
  assert.doesNotMatch(shown, /3个铱锭|10游戏分钟|矿井宝箱|掉落率/);
  if (item.id === "(TR)FrogEgg") {
    for (const expected of [
      /吞|吃/,
      /约 ?(?:4[–—~-]5|5) ?格/,
      /2 ?秒/,
      /12 ?秒/,
      /战利品/,
      /消灭怪物目标/,
      /松露蟹/,
      /史莱姆屋/,
    ]) {
      assert.match(shown, expected);
    }
    assert.doesNotMatch(shown, /41\.3|颜色变体|重铸概率/);
  }
}
function nativeExpectations(items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  assert.deepEqual([...byId.keys()].sort(), [...nativeIds].sort());
  const get = (id) => byId.get("(TR)" + id).trinket.reforge;
  for (const id of ["MagicHairDye", "BasiliskPaw"]) {
    assert.equal(get(id).status, "ineligible");
    assert.equal(get(id).outcomes.length, 0);
  }
  const frog = get("FrogEgg");
  assert.equal(frog.outcomes.length, 8);
  for (const [index, p] of [
    31 / 75,
    16 / 75,
    16 / 75,
    16 / 375,
    16 / 375,
    16 / 375,
    2 / 125,
    2 / 125,
  ].entries()) {
    const o = frog.outcomes.find(
      (o) => JSON.stringify(branch(o)) === JSON.stringify(["Variant", index]),
    );
    assert(o);
    close(o.probability, p);
  }
  const quiver = get("MagicQuiver");
  assert.equal(quiver.outcomes.length, 4);
  for (const [key, p] of [
    ["Perfect", 0.04],
    ["Rapid", 0.048],
    ["Heavy", 0.048],
    ["Normal", 0.864],
  ]) {
    const o = quiver.outcomes.find((o) => branch(o)[0] === key);
    assert(o);
    close(o.probability, p);
  }
  const fairy = get("FairyBox");
  assert.equal(fairy.outcomes.length, 5);
  for (const [index, p] of [
    86163 / 256000,
    9 / 20,
    11 / 80,
    33 / 640,
    6237 / 256000,
  ].entries()) {
    const level = index + 1;
    const o = fairy.outcomes.find(
      (o) => JSON.stringify(branch(o)) === JSON.stringify(["Level", level]),
    );
    assert(o);
    close(o.probability, p);
    assert.equal(
      o.parameters.healInterval,
      `${[4.7, 4.4, 4.1, 3.8, 3.5][index]}秒`,
    );
    assert.equal(
      Number(o.parameters.healStrength),
      Number(((7 + level) / 10).toFixed(1)),
    );
  }
  const ice = get("IceRod");
  assert.equal(ice.outcomes.length, 2);
  close(ice.outcomes.find((o) => branch(o)[0] === "Perfect").probability, 0.05);
  close(ice.outcomes.find((o) => branch(o)[0] === "Normal").probability, 0.95);
  const spur = get("IridiumSpur");
  assert.equal(spur.outcomes.length, 6);
  for (let s = 5; s <= 10; s++) {
    const o = spur.outcomes.find(
      (o) => JSON.stringify(branch(o)) === JSON.stringify(["GeneralStat", s]),
    );
    assert(o);
    close(o.probability, 1 / 6);
  }
  const parrot = get("ParrotEgg");
  assert.equal(parrot.status, "conditional");
  assert.equal(parrot.outcomes.length, 9);
  assert.equal(parrot.groups.length, 3);
  for (let max = 2; max <= 4; max++) {
    const os = parrot.outcomes.filter(
      (o) => branch(o)[0] === "IncomeMaximum" && branch(o)[1] === max,
    );
    assert.equal(os.length, max);
    for (const o of os) {
      close(o.probability, 1 / max);
    }
    close(
      os.reduce((sum, o) => sum + o.probability, 0),
      1,
    );
  }
  for (const id of [
    "FrogEgg",
    "MagicQuiver",
    "FairyBox",
    "IceRod",
    "IridiumSpur",
  ]) {
    close(
      get(id).outcomes.reduce((sum, o) => sum + o.probability, 0),
      1,
    );
  }
  return byId;
}
async function main() {
  let browser;
  let context;
  let page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const dataPath = path.join(product, h5DataPath("equipment.json"));
    const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    const catalogue = JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
        "utf8",
      ),
    );
    const vanilla = universe(data);
    const byId = nativeExpectations(vanilla);
    const quiver = byId.get("(TR)MagicQuiver");
    const fairy = byId.get("(TR)FairyBox");
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    report.inputs = [path.join(product, "index.html"), dataPath].map(
      (file) => ({
        path: path.relative(root, file).split(path.sep).join("/"),
        bytes: fs.statSync(file).size,
        modifiedAt: fs.statSync(file).mtime.toISOString(),
      }),
    );
    report.provenance = data.profiles.vanilla.provenance;
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 24940 })}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    context = await browser.newContext({
      viewport: { width: 393, height: 852 },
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
      "trinket-directory-eight-native-items-and-shared-lazy-payload",
      async () => {
        assert(!requested.some((url) => url.endsWith("/equipment.json")));
        await openList(page);
        await waitIds(page, nativeIds);
        assert.equal(new Set(await ids(page)).size, 8);
        assert.equal(
          requested.filter((url) => url.endsWith("/equipment.json")).length,
          1,
        );
        assert(!requested.some((url) => url.endsWith("/trinkets.json")));
        await search(page, quiver.en.toUpperCase());
        await waitIds(page, [quiver.id]);
        await search(page, fairy.id);
        await waitIds(page, [fairy.id]);
        await search(page, "不存在的饰品000");
        await waitIds(page, []);
        await reset(page);
        await waitIds(page, nativeIds);
        const shownIds = await ids(page);
        const ranked = [...vanilla].sort(
          (a, b) =>
            a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id),
        );
        assert.deepEqual(
          shownIds,
          ranked.map(({ id }) => id),
        );
        await readonly(page);
        for (const item of vanilla) {
          assert(item.en?.trim());
          assert.equal(item.sale.price, 1000);
          assert.equal(item.trinket.slot, "trinket");
        }
        return {
          nativeIds,
          total: 8,
          englishNames: vanilla.map((item) => ({ id: item.id, en: item.en })),
          oneSharedEquipmentRequest: true,
        };
      },
    );
    await check(
      "trinket-complete-native-reforge-tables-and-explicit-inapplicability",
      async () => {
        const evidence = [];
        for (const item of vanilla) {
          await openItem(page, item);
          const host = detail(page);
          await readonly(page);
          assert.equal(
            await host.getByText("基础攻击力", { exact: true }).count(),
            0,
          );
          assert.equal(
            await host.getByText("装备等级", { exact: true }).count(),
            0,
          );
          const r = item.trinket.reforge;
          const section = host.getByLabel("饰品重铸", { exact: true });
          await section.waitFor();
          assert.equal(
            await host.locator("[data-trinket-outcome-detail-id]").count(),
            0,
          );
          assert.equal(
            await host.getByLabel("收起获取条件", { exact: true }).count(),
            0,
          );
          const texts = await section
            .locator("[data-trinket-outcome-id]")
            .evaluateAll((elements) =>
              elements.map((element) => ({
                id: element.getAttribute("data-trinket-outcome-id"),
                text: element.textContent,
              })),
            );
          assert.deepEqual(
            texts.map((row) => row.id).sort(),
            r.outcomes.map((o) => o.id).sort(),
          );
          for (const outcome of r.outcomes) {
            const rendered = texts.find((row) => row.id === outcome.id).text;
            assert(rendered.includes(outcome.name));
            for (const parameter of Object.values(outcome.parameters)) {
              assert(rendered.includes(parameter));
            }
            assert(rendered.includes(percent(outcome.probability)));
          }
          const reforgeText = await section.innerText();
          assert.doesNotMatch(reforgeText, /3个铱锭|10游戏分钟/);
          assert.equal(
            await host.getByLabel("展开重铸详细说明", { exact: true }).count(),
            0,
          );
          if (r.status === "ineligible") {
            assert.equal(r.outcomes.length, 0);
            assert(reforgeText.includes(r.reasonText));
          }
          if (item.id === "(TR)ParrotEgg") {
            assert.deepEqual(
              await section
                .locator("[data-trinket-group-id]")
                .evaluateAll((elements) =>
                  elements
                    .map((element) =>
                      element.getAttribute("data-trinket-group-id"),
                    )
                    .sort(),
                ),
              r.groups.map((group) => group.id).sort(),
            );
            assert((await section.innerText()).includes("不消耗"));
          }
          await expectUsage(host, item);
          if (["(TR)FrogEgg", "(TR)MagicQuiver"].includes(item.id)) {
            await page.setViewportSize({ width: 393, height: 852 });
            await noOverflow(page);
            await page.setViewportSize({ width: 393, height: 852 });
          }
          evidence.push({
            id: item.id,
            status: r.status,
            outcomes: texts.length,
          });
          await back(page);
        }
        assert.equal(
          evidence.reduce((sum, item) => sum + item.outcomes, 0),
          34,
        );
        return evidence;
      },
    );
    await check(
      "trinket-parrot-coin-effect-is-distinct-from-reforge-and-real-acquisition",
      async () => {
        const parrot = byId.get("(TR)ParrotEgg");
        const effect = parrot.trinket.levelEffects;
        assert(effect);
        assert.equal(effect.kind, "parrot");
        assert.equal(effect.coinValueGold, 250);
        assert.equal(effect.rows.length, 4);
        await openItem(page, parrot);
        const host = detail(page);
        const section = host.getByLabel("饰品等级效果", { exact: true });
        const rendered = await section
          .locator("[data-trinket-level-effect-id]")
          .evaluateAll((elements) =>
            elements.map((element) => ({
              id: element.getAttribute("data-trinket-level-effect-id"),
              cells: [...element.querySelectorAll('[role="cell"]')].map(
                (cell) => cell.textContent,
              ),
            })),
          );
        assert.equal(rendered.length, 4);
        const fmt = (value) =>
          new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 4 }).format(
            value,
          );
        for (let level = 1; level <= 4; level++) {
          const r = effect.rows.find((row) => row.level === level);
          const p = level / 10;
          assert(r);
          close(r.coinContinuationProbability, p);
          close(r.expectedCoins, p / (1 - p));
          close(r.expectedGold, (250 * p) / (1 - p));
          assert.deepEqual(JSON.parse(r.id), [
            "trinket-level-effect",
            parrot.id,
            "TrinketEffect.OnDamageMonster",
            level,
          ]);
          assert.deepEqual(rendered.find((row) => row.id === r.id).cells, [
            String(level),
            percent(p),
            fmt(p / (1 - p)),
            fmt((250 * p) / (1 - p)) + " g",
          ]);
        }
        const effectText = await section.innerText();
        assert(effectText.includes("250"));
        assert(effectText.includes("25"));
        assert(effectText.includes("17"));
        assert(!effectText.includes("重铸概率"));
        assert(
          (
            await detail(page)
              .getByLabel("饰品重铸", { exact: true })
              .innerText()
          ).includes("重铸概率"),
        );
        for (const item of vanilla) {
          await openItem(page, item);
          const summary = detail(page).getByLabel("饰品来源", { exact: true });
          for (const entry of item.acquisition.entries) {
            assert((await summary.innerText()).includes(entry.label));
          }
          assert.equal(
            await detail(page)
              .locator("[data-equipment-acquisition-id]")
              .count(),
            0,
          );
          await detail(page)
            .getByLabel("展开获取条件", { exact: true })
            .click();
          const sources = detail(page).getByLabel("饰品获取条件", {
            exact: true,
          });
          const actual = await sources
            .locator("[data-equipment-acquisition-id]")
            .evaluateAll((elements) =>
              elements.map((element) => ({
                id: element.getAttribute("data-equipment-acquisition-id"),
                text: element.textContent,
              })),
            );
          for (const entry of item.acquisition.entries) {
            const found = actual.find((row) => row.id === entry.id);
            assert(found);
            for (const text of [
              entry.label,
              entry.costText,
              entry.quantityText,
              entry.conditionText,
            ]) {
              if (text) {
                assert(found.text.includes(text));
              }
            }
          }
          const acquisitionText = await sources.innerText();
          assert.doesNotMatch(
            acquisitionText,
            /TrySpawnTrinket|getTreasureRoomItem|releaseContents|isHardMode|DailyLuck|LuckLevel|NextDouble/,
          );
          if (item.id === "(TR)MagicHairDye") {
            assert.equal(item.acquisition.entries.length, 1);
            assert(item.acquisition.entries[0].costText.includes("100"));
            assert(item.acquisition.entries[0].costText.includes("三花蛋"));
            assert.equal(item.acquisition.entries[0].priceGold, null);
            assert.doesNotMatch(acquisitionText, /骷髅洞穴.*宝箱/);
          } else {
            assert.deepEqual(
              item.acquisition.entries.map((entry) => entry.label),
              ["怪物掉落", "矿井宝箱", "矿井箱桶"],
            );
            assert.match(acquisitionText, /战斗精通/);
            assert.match(acquisitionText, /每日运气/);
            assert.match(acquisitionText, /骷髅洞穴[^。]*宝箱/);
            assert.match(acquisitionText, /0\.6\s*%/);
            for (const nativeRule of [
              "Trinket:TrySpawnTrinket:monsterDrop",
              "MineShaft.getTreasureRoomItem",
              "BreakableContainer.releaseContents",
            ]) {
              assert(
                item.acquisition.entries.some(
                  (entry) =>
                    entry.id ===
                    "natural-trinket:" + nativeRule + ":" + item.id,
                ),
              );
            }
          }
          await detail(page)
            .getByLabel("收起获取条件", { exact: true })
            .click();
          assert.equal(
            await detail(page)
              .locator("[data-equipment-acquisition-id]")
              .count(),
            0,
          );
          await back(page);
        }
        return {
          parrotRows: effect.rows,
          naturalSevenHaveThreeProvedPaths: true,
          hairDyeTrade: 100,
          specialGoldReceipt: effect.noteText,
        };
      },
    );
    await check(
      "trinket-list-and-equipment-link-use-identical-detail-and-pin",
      async () => {
        await openItem(page, quiver);
        const dedicated = new URL(page.url()).hash;
        await pin(page, quiver);
        await back(page);
        await reset(page);
        assert.equal(
          await visible(
            page.getByRole("list", { name: "置顶饰品", exact: true }),
          )
            .locator("[data-trinket-id=" + JSON.stringify(quiver.id) + "]")
            .count(),
          1,
        );
        await home(page);
        await visible(page.getByLabel("打开装备图鉴", { exact: true })).click();
        await visible(page.getByLabel("搜索装备", { exact: true })).waitFor();
        await selectCatalogueChoice(page, "装备分类", "饰品");
        await inputFor(page, "搜索装备").fill(quiver.id);
        const generic = visible(
          page.locator(
            '[role="listitem"][data-equipment-id=' +
              JSON.stringify(quiver.id) +
              "]",
          ),
        );
        await generic
          .getByLabel(`查看${quiver.name}装备详情`, { exact: true })
          .click();
        await detail(page).waitFor();
        assert.equal(new URL(page.url()).hash, dedicated);
        await detail(page)
          .getByLabel(`取消置顶${quiver.name}`, { exact: true })
          .waitFor();
        await pin(page, quiver, false);
        await back(page);
        await openList(page);
        await row(page, quiver.id)
          .getByLabel(`置顶${quiver.name}`, { exact: true })
          .waitFor();
        assert.equal(
          requested.filter((url) => url.endsWith("/equipment.json")).length,
          1,
        );
        return {
          dedicated,
          generic: dedicated,
          sameQualifiedPin: quiver.id,
          oneSharedEquipmentRequest: true,
        };
      },
    );
    await check(
      "trinket-mod-keychains-native-qualifier-source-and-hidden-pin",
      async () => {
        const keychains = data.profiles.modded.items.filter(
          (item) =>
            item.kind === "trinket" && item.trinket.slot === "weapon-keychain",
        );
        const selected = [
          ...new Set(
            keychains.flatMap((item) => [item.contentPack, ...item.requires]),
          ),
        ];
        const expected = universe(data, selected);
        assert.equal(keychains.length, 2);
        await mods(page, packs, ["SNS", "BF"]);
        await reset(page);
        await waitIds(
          page,
          universe(data, ["SNS", "BF"]).map((item) => item.id),
        );
        assert.equal(
          await row(page, "(O)DN.SnS_destykeychain").count(),
          0,
          "East Scarp dependency remains explicit",
        );
        const eligible = expected.filter(
          (item) => item.trinket.slot === "weapon-keychain",
        );
        assert.equal(eligible.length, 2);
        await mods(page, packs, selected);
        await reset(page);
        await waitIds(
          page,
          expected.map((item) => item.id),
        );
        const visiblePacks = data.profiles.modded.contentPacks.filter((pack) =>
          expected.some((item) => item.contentPack === pack.id),
        );
        const pack = keychains[0].contentPack;
        await choose(
          page,
          "饰品内容来源",
          1 + visiblePacks.findIndex((item) => item.id === pack),
        );
        await waitIds(
          page,
          expected
            .filter((item) => item.contentPack === pack)
            .map((item) => item.id),
        );
        await choose(page, "饰品内容来源", 0);
        for (const item of keychains) {
          assert(item.id.startsWith("(O)"));
          assert.equal(item.trinket.reforge.status, "ineligible");
          assert.equal(item.trinket.reforge.outcomes.length, 0);
          await openItem(page, item);
          assert((await detail(page).innerText()).includes("武器钥饰"));
          const source = item.acquisition.entries[0];
          assert(source, "Selected mods supply the authored keychain reward");
          await detail(page)
            .getByLabel("展开获取条件", { exact: true })
            .click();
          await detail(page)
            .getByLabel("饰品获取条件", { exact: true })
            .getByText(source.label, { exact: true })
            .waitFor();
          await expectUsage(detail(page), item);
          await readonly(page);
          await back(page);
        }
        const saved = keychains[0];
        await openItem(page, saved);
        await pin(page, saved);
        await mods(page, packs, []);
        await reset(page);
        await waitIds(page, nativeIds);
        assert((await stored(page)).pinnedIds.includes(saved.id));
        assert.equal(await row(page, saved.id).count(), 0);
        await mods(page, packs, selected);
        await reset(page);
        await openItem(page, saved);
        await detail(page)
          .getByLabel(`取消置顶${saved.name}`, { exact: true })
          .waitFor();
        await mods(page, packs, []);
        await reset(page);
        return {
          keychains: keychains.map((item) => ({
            id: item.id,
            pack: item.contentPack,
            requires: item.requires,
          })),
          hiddenPin: saved.id,
        };
      },
    );
    await check(
      "trinket-v19-actual-writer-independent-query-partial-domains-cold-refresh",
      async () => {
        const crops = JSON.parse(
          fs.readFileSync(path.join(product, h5DataPath("crops.json")), "utf8"),
        ).profiles.vanilla.crops;
        const forage = JSON.parse(
          fs.readFileSync(
            path.join(product, h5DataPath("forage.json")),
            "utf8",
          ),
        ).profiles.vanilla.items;
        const crop = crops.find((item) => item.id === "24");
        const seed = crop.plantings[0].seed;
        const actualPins = [];
        for (const [category, label, item] of [
          [
            "鱼类",
            "搜索鱼类",
            catalogue.profiles.vanilla.fish.find((item) => item.id === "163"),
          ],
          ["作物", "搜索作物", crop],
          ["种子", "搜索种子", seed],
          ["采集品", "搜索采集品", forage.find((item) => item.id === "16")],
        ]) {
          await home(page);
          await visible(
            page.getByLabel(`打开${category}图鉴`, { exact: true }),
          ).click();
          await visible(page.getByLabel(label, { exact: true })).waitFor();
          await inputFor(page, label).fill(item.name);
          await visible(
            page.getByRole("listitem").filter({
              has: page.getByLabel(`置顶${item.name}`, { exact: true }),
            }),
          )
            .getByLabel(`置顶${item.name}`, { exact: true })
            .click();
          await visible(
            page.getByLabel(`取消置顶${item.name}`, { exact: true }),
          ).waitFor();
          actualPins.push("(O)" + item.id);
        }
        await openItem(page, fairy);
        await pin(page, fairy);
        await back(page);
        actualPins.push(fairy.id);
        await my(page);
        await choose(page, "战斗5级职业", 2);
        await choose(page, "战斗10级职业", 1);
        await home(page);
        await visible(page.getByLabel("打开装备图鉴", { exact: true })).click();
        await selectCatalogueChoice(page, "装备分类", "剑");
        await inputFor(page, "搜索装备").fill("Meowmere");
        await reset(page);
        await search(page, "Fairy Box");
        const before = await stored(page);
        assertGlobalPreferences(before);
        for (const id of actualPins) {
          assert(before.pinnedIds.includes(id));
        }
        await page.reload({ waitUntil: "networkidle" });
        await row(page, fairy.id).waitFor();
        assert.equal(await inputFor(page, "搜索饰品").inputValue(), "");
        let after = await stored(page);
        assertGlobalPreferences(after);
        for (const field of [
          "schemaVersion",
          "plantingSettings",
          "processingWaySelections",
          "dryingRackIndoors",
          "selectedMods",
          "pinnedIds",
          "professions",
        ]) {
          assert.deepEqual(after[field], before[field]);
        }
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
        after = await stored(page);
        assert.deepEqual(after.pinnedIds, before.pinnedIds);
        await openItem(page, fairy);
        await readonly(page);
        assert.equal(
          await detail(page).locator("[data-trinket-outcome-id]").count(),
          5,
        );
        await my(page);
        await choose(page, "战斗5级职业", 0);
        await reset(page);
        return {
          currentSchema: 16,
          actualUIWrittenPins: before.pinnedIds,
          professions: before.professions,
          queryFieldsAbsent: true,
          coldPartialDomainRetention: true,
        };
      },
    );
    await check(
      "trinket-actual-taro-return-table-scroll-iphone16-and-ordinary-equipment",
      async () => {
        await reset(page);
        await waitIds(page, nativeIds);
        const scrolling = visible(
          page
            .locator(".taro_page")
            .filter({ has: page.getByLabel("搜索饰品", { exact: true }) }),
        );
        await page.mouse.move(180, 550);
        await page.mouse.wheel(0, 550);
        await page.waitForFunction(() =>
          [...document.querySelectorAll(".taro_page")].some(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索饰品"]') &&
              element.scrollTop > 250,
          ),
        );
        const target = await entries(page).evaluateAll((elements) =>
          elements
            .find((element) => {
              const r = element.getBoundingClientRect();
              return r.top > 30 && r.top < innerHeight / 2;
            })
            ?.getAttribute("data-trinket-id"),
        );
        assert(target);
        const item = byId.get(target);
        const opener = row(page, target).getByLabel(
          `查看${item.name}饰品详情`,
          { exact: true },
        );
        await opener.scrollIntoViewIfNeeded();
        const openerBox = await opener.boundingBox();
        assert(openerBox);
        const readQuery = () =>
          scrolling
            .locator("input")
            .evaluateAll((inputs) => inputs.map((input) => input.value));
        const queryBefore = await readQuery();
        const idsBefore = await ids(page);
        const before = await scrolling.evaluate((element) => element.scrollTop);
        await page.mouse.click(
          openerBox.x + openerBox.width / 2,
          openerBox.y + openerBox.height / 2,
        );
        await detail(page).waitFor();
        await back(page);
        await page.waitForFunction((value) => {
          const element = [...document.querySelectorAll(".taro_page")].find(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索饰品"]'),
          );
          return element && Math.abs(element.scrollTop - value) < 5;
        }, before);
        assert.deepEqual(await readQuery(), queryBefore);
        assert.deepEqual(await ids(page), idsBefore);
        const after = await scrolling.evaluate((element) => element.scrollTop);

        const layouts = [];
        for (const viewport of [{ width: 393, height: 852 }]) {
          await page.setViewportSize(viewport);
          await scrolling.evaluate((element) => element.scrollTo(0, 0));
          layouts.push(await noOverflow(page));
        }
        let horizontalScroll;
        for (const native of [
          "MagicQuiver",
          "FairyBox",
          "ParrotEgg",
          "FrogEgg",
          "IceRod",
        ]) {
          await openItem(page, byId.get("(TR)" + native));
          for (const viewport of [{ width: 393, height: 852 }]) {
            await page.setViewportSize(viewport);
            await noOverflow(page);
            await detail(page)
              .locator("img")
              .evaluateAll(async (images) => {
                await Promise.all(images.map((image) => image.decode()));
              });
            const table = detail(page)
              .getByRole("table", {
                name:
                  native === "ParrotEgg" ? "鹦鹉等级效果表" : "饰品重铸效果表",
                exact: true,
              })
              .first();
            await table.scrollIntoViewIfNeeded();
            await noOverflow(page);
            if (native === "MagicQuiver" && (await tableOverflows(table))) {
              const geometry = await table.evaluate((table) => {
                let el = table.parentElement;
                while (el) {
                  if (
                    el.scrollWidth > el.clientWidth + 1 &&
                    /(auto|scroll)/.test(getComputedStyle(el).overflowX)
                  ) {
                    const r = el.getBoundingClientRect();
                    return {
                      x: r.x + r.width / 2,
                      y: Math.max(1, r.top + Math.min(60, r.height / 2)),
                      width: el.clientWidth,
                      scrollWidth: el.scrollWidth,
                    };
                  }
                  el = el.parentElement;
                }
                return null;
              });
              assert(
                geometry,
                "Wide trinket table needs a local horizontal scroller",
              );
              await page.mouse.move(geometry.x, geometry.y);
              await page.mouse.wheel(400, 0);
              await table.evaluate(
                (table) =>
                  new Promise((resolve, reject) => {
                    let el = table.parentElement;
                    while (
                      el &&
                      !(
                        el.scrollWidth > el.clientWidth + 1 &&
                        /(auto|scroll)/.test(getComputedStyle(el).overflowX)
                      )
                    ) {
                      el = el.parentElement;
                    }
                    if (el.scrollLeft > 10) {
                      return resolve();
                    }
                    const timer = setTimeout(() => {
                      el.removeEventListener("scroll", check);
                      reject(
                        Error("Actual local table did not scroll horizontally"),
                      );
                    }, 15000);
                    const check = () => {
                      if (el.scrollLeft > 10) {
                        clearTimeout(timer);
                        el.removeEventListener("scroll", check);
                        resolve();
                      }
                    };
                    el.addEventListener("scroll", check);
                  }),
              );
              horizontalScroll = await table.evaluate((table) => {
                let el = table.parentElement;
                while (
                  el &&
                  !(
                    el.scrollWidth > el.clientWidth + 1 &&
                    /(auto|scroll)/.test(getComputedStyle(el).overflowX)
                  )
                ) {
                  el = el.parentElement;
                }
                return el.scrollLeft;
              });
              await noOverflow(page);
            }
          }
        }
        await home(page);
        await visible(page.getByLabel("打开装备图鉴", { exact: true })).click();
        await selectCatalogueChoice(page, "装备分类", "剑");
        await inputFor(page, "搜索装备").fill("(W)65");
        const weapon = visible(
          page.locator('[role="listitem"][data-equipment-id="(W)65"]'),
        );
        await weapon
          .getByLabel("查看彩虹猫之刃装备详情", { exact: true })
          .click();
        const generic = visible(page.getByLabel("装备详情", { exact: true }));
        await generic.waitFor();
        assert.equal(
          await visible(page.getByLabel("饰品详情", { exact: true })).count(),
          0,
        );
        assert((await generic.innerText()).includes("20–20"));
        assert(
          (
            await generic
              .getByLabel("装备基础出售参考", { exact: true })
              .innerText()
          ).includes("200 g"),
        );
        return {
          before,
          after,
          target,
          layouts,
          horizontalScroll,
          ordinaryMeowmere: true,
        };
      },
    );
    await check(
      "trinket-cold-shared-detail-and-equipment-json-503-isolation-retry",
      async () => {
        const cold = await browser.newContext({
          viewport: { width: 393, height: 852 },
          isMobile: true,
          hasTouch: true,
        });
        try {
          const p = await cold.newPage();
          p.setDefaultTimeout(15000);
          await p.goto(
            report.url +
              "#/equipment/pages/item/index?id=" +
              encodeURIComponent(quiver.id),
            { waitUntil: "networkidle" },
          );
          await detail(p).waitFor();
          assert.equal(
            await detail(p).locator("[data-trinket-outcome-id]").count(),
            4,
          );
          await readonly(p);
        } finally {
          await cold.close();
        }
        const failed = await browser.newContext({
          viewport: { width: 393, height: 852 },
          isMobile: true,
          hasTouch: true,
        });
        let attempts = 0;
        try {
          const p = await failed.newPage();
          p.setDefaultTimeout(15000);
          await p.route(
            `**${h5DataRequest("equipment.json")}`,
            async (request) => {
              attempts++;
              if (attempts === 1) {
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned shared equipment payload failure",
                });
              } else {
                await request.continue();
              }
            },
          );
          await p.goto(report.url, { waitUntil: "networkidle" });
          await openList(p);
          await visible(
            p.getByText("饰品资料加载失败", { exact: true }),
          ).waitFor();
          await home(p);
          await visible(p.getByLabel("打开装备图鉴", { exact: true })).click();
          await visible(
            p.getByText("装备资料加载失败", { exact: true }),
          ).waitFor();
          assert.equal(attempts, 1);
          await home(p);
          await visible(p.getByLabel("打开鱼类图鉴", { exact: true })).click();
          await visible(p.getByLabel("搜索鱼类", { exact: true })).waitFor();
          await my(p);
          await openList(p);
          await visible(p.getByText("重新加载", { exact: true })).click();
          await waitIds(p, nativeIds);
          assert.equal(attempts, 2);
          await home(p);
          await visible(p.getByLabel("打开装备图鉴", { exact: true })).click();
          await visible(p.locator('[role="listitem"][data-equipment-id]'))
            .first()
            .waitFor();
          assert.equal(attempts, 2);
        } finally {
          await failed.close();
        }
        report.expectedFailures.push({
          path: h5DataRequest("equipment.json"),
          status: 503,
          recovered: true,
        });
        return {
          coldQualifiedId: quiver.id,
          sameDetailRoute: "/equipment/pages/item/index",
          attempts,
          ordinaryEquipmentSharesFailureAndRecovery: true,
          fishAndMyAvailable: true,
        };
      },
    );
    await check(
      "trinket-final-narrow-label-table-hint-and-scroll-followup",
      async () => {
        const layouts = [];
        for (const native of ["MagicQuiver", "ParrotEgg"]) {
          await openItem(page, byId.get("(TR)" + native));
          if (native === "ParrotEgg") {
            const source = byId.get("(TR)ParrotEgg").trinket.levelEffects;
            const shown = await detail(page)
              .getByLabel("饰品等级效果", { exact: true })
              .textContent();
            assert(shown.includes(source.conditionText));
            assert(shown.includes(source.noteText));
          }
          for (const viewport of [{ width: 393, height: 852 }]) {
            await page.setViewportSize(viewport);
            await noOverflow(page);
            const labelLines = await detail(page)
              .getByText("出售参考", { exact: true })
              .evaluate((element) => {
                const walker = document.createTreeWalker(
                  element,
                  NodeFilter.SHOW_TEXT,
                );
                const lines = new Map();
                let text;
                while ((text = walker.nextNode())) {
                  for (let i = 0; i < text.textContent.length; i++) {
                    if (!text.textContent[i].trim()) {
                      continue;
                    }
                    const range = document.createRange();
                    range.setStart(text, i);
                    range.setEnd(text, i + 1);
                    const r = range.getBoundingClientRect();
                    const key = Math.round(r.top);
                    lines.set(key, (lines.get(key) || 0) + 1);
                  }
                }
                return [...lines.values()];
              });
            assert(
              labelLines.length > 0 && labelLines.every((count) => count >= 2),
              "No orphan character in the basic sale label",
            );
            layouts.push({ native, width: viewport.width, labelLines });
            await detail(page)
              .locator("img")
              .evaluateAll(async (images) => {
                await Promise.all(images.map((image) => image.decode()));
              });
            const table = detail(page)
              .getByRole("table", {
                name:
                  native === "ParrotEgg" ? "鹦鹉等级效果表" : "饰品重铸效果表",
                exact: true,
              })
              .first();
            assert.equal(
              await detail(page)
                .getByLabel("表格滑动提示", { exact: true })
                .count(),
              0,
            );
            await table.scrollIntoViewIfNeeded();
            await noOverflow(page);
            if (await tableOverflows(table)) {
              const geometry = await table.evaluate((table) => {
                let el = table.parentElement;
                while (el) {
                  if (
                    el.scrollWidth > el.clientWidth + 1 &&
                    /(auto|scroll)/.test(getComputedStyle(el).overflowX)
                  ) {
                    const r = el.getBoundingClientRect();
                    return {
                      x: r.x + r.width / 2,
                      y: Math.max(1, r.top + Math.min(50, r.height / 2)),
                    };
                  }
                  el = el.parentElement;
                }
                return null;
              });
              assert(geometry);
              await page.mouse.move(geometry.x, geometry.y);
              await page.mouse.wheel(400, 0);
              await table.evaluate(
                (table) =>
                  new Promise((resolve, reject) => {
                    let el = table.parentElement;
                    while (
                      el &&
                      !(
                        el.scrollWidth > el.clientWidth + 1 &&
                        /(auto|scroll)/.test(getComputedStyle(el).overflowX)
                      )
                    ) {
                      el = el.parentElement;
                    }
                    if (el.scrollLeft > 10) {
                      return resolve();
                    }
                    const timer = setTimeout(() => {
                      el.removeEventListener("scroll", check);
                      reject(Error("Final narrow table did not scroll"));
                    }, 15000);
                    const check = () => {
                      if (el.scrollLeft > 10) {
                        clearTimeout(timer);
                        el.removeEventListener("scroll", check);
                        resolve();
                      }
                    };
                    el.addEventListener("scroll", check);
                  }),
              );
              await noOverflow(page);
            }
          }
        }
        await reset(page);
        const scrolling = visible(
          page
            .locator(".taro_page")
            .filter({ has: page.getByLabel("搜索饰品", { exact: true }) }),
        );
        await page.mouse.move(180, 550);
        await page.mouse.wheel(0, 500);
        await page.waitForFunction(() =>
          [...document.querySelectorAll(".taro_page")].some(
            (el) =>
              el.getBoundingClientRect().width > 0 &&
              el.querySelector('[aria-label="搜索饰品"]') &&
              el.scrollTop > 50,
          ),
        );
        const target = await entries(page).evaluateAll((elements) =>
          elements
            .find((el) => {
              const r = el.getBoundingClientRect();
              return r.top > 30 && r.top < innerHeight / 2;
            })
            ?.getAttribute("data-trinket-id"),
        );
        assert(target);
        const item = byId.get(target);
        const opener = row(page, target).getByLabel(
          `查看${item.name}饰品详情`,
          { exact: true },
        );
        await opener.scrollIntoViewIfNeeded();
        const openerBox = await opener.boundingBox();
        assert(openerBox);
        const readQuery = () =>
          scrolling
            .locator("input")
            .evaluateAll((inputs) => inputs.map((input) => input.value));
        const queryBefore = await readQuery();
        const idsBefore = await ids(page);
        const before = await scrolling.evaluate((el) => el.scrollTop);
        await page.mouse.click(
          openerBox.x + openerBox.width / 2,
          openerBox.y + openerBox.height / 2,
        );
        await detail(page).waitFor();
        await back(page);
        await page.waitForFunction((value) => {
          const el = [...document.querySelectorAll(".taro_page")].find(
            (el) =>
              el.getBoundingClientRect().width > 0 &&
              el.querySelector('[aria-label="搜索饰品"]'),
          );
          return el && Math.abs(el.scrollTop - value) < 5;
        }, before);
        assert.deepEqual(await readQuery(), queryBefore);
        assert.deepEqual(await ids(page), idsBefore);
        return {
          layouts,
          localOverflowUsesScrollableContainer: true,
          before,
          after: await scrolling.evaluate((el) => el.scrollTop),
        };
      },
    );
    assert.equal(report.checks.length, focus ? focusedChecks.size : 9);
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
      ).slice(0, 7000);
    }
  } finally {
    await context?.close();
    await browser?.close();
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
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
