/* Actual built H5 plant catalogues and native growth settings; no source overlays. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto"),
  { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  assert(
    [
      "--chrome",
      "--playwright",
      "--output",
      "--run-id",
      "--resume",
      "--focus",
    ].includes(process.argv[index]),
  );
  assert(process.argv[index + 1]);
  args[process.argv[index]] = process.argv[index + 1];
}
const focus = args["--focus"];
assert(focus === undefined || focus === "readability");
assert(
  !(focus && args["--resume"]),
  "A focused run verifies the current build independently",
);
const focusedChecks = new Set([
  "crop-list-current-growth-prefix-removed-and-default-statuses",
  "crop-sixteen-native-rice-cells-and-nonpaddy-seventeenth-setting",
  "crop-overlap-rounding-taro-and-shared-seed-detail-growth",
  "equipment-and-crop-share-distinct-upper-right-mod-badges",
  "shared-quality-title-and-profession-layout-on-actual-details",
]);
const { chromium } = require(args["--playwright"] || "playwright"),
  root = path.resolve(__dirname, "../.."),
  product = path.join(root, ".build/mobile/h5"),
  visual = path.join(root, ".build/mobile/visual"),
  output =
    args["--output"] ||
    path.join(root, "outputs/checks/current/mobile-plants-browser.json"),
  chrome =
    args["--chrome"] ||
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  preferenceKey = "stardew-mobile-preferences-v14",
  labels = { flower: "花", tree: "树", bush: "灌木" };
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/index.html",
  scope: focus
    ? "Focused H5 readability regression: planting defaults and native growth, Mod source badges, and shared quality-table layout at 320/390."
    : "Native sixteen-cell crop growth settings, three plant catalogues, common detail routes, current schema14 UI writer, isolated loader failures, actual Taro scrolling and 320/390 layout. No WeChat runtime or hardware-performance claim.",
  node: process.version,
  status: "running",
  checks: [],
  errors: [],
  expectedFailures: [],
  ...(focus ? { skippedChecks: [] } : {}),
};
const retained = new Map();
if (args["--resume"]) {
  const prior = JSON.parse(fs.readFileSync(args["--resume"], "utf8"));
  assert(["passed", "failed"].includes(prior.status));
  const failedAt =
    prior.status === "passed"
      ? prior.checks.length
      : prior.checks.length === 0
        ? 0
        : prior.checks.findIndex((value) => value.status === "failed");
  assert(failedAt >= 0);
  for (const value of prior.checks.slice(0, failedAt))
    retained.set(value.id, {
      ...value,
      retainedFromRun: value.retainedFromRun || prior.runId,
      originalInputs: value.originalInputs || prior.inputs,
    });
  report.previousAttempts = [
    ...(prior.previousAttempts || []),
    {
      runId: prior.runId,
      status: prior.status,
      completedAt: prior.completedAt,
      failedCheck: prior.checks[failedAt]?.id,
      message: (prior.checks[failedAt]?.message ?? prior.message)?.split(
        "\n",
      )[0],
    },
  ];
  report.expectedFailures = (prior.expectedFailures || []).map((value) => ({
    ...value,
    retainedFromRun: value.retainedFromRun || prior.runId,
  }));
}
fs.mkdirSync(path.dirname(output), { recursive: true });
if (!focus) fs.mkdirSync(visual, { recursive: true });
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2)),
  read = (file) => JSON.parse(fs.readFileSync(file, "utf8")),
  visible = (locator) => locator.filter({ visible: true }),
  route = (page) => new URL(page.url()).hash.replace(/^#/, "").split("?")[0],
  routeParam = (page, key) =>
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get(key),
  inputFor = (page, label) =>
    visible(page.getByLabel(label, { exact: true })).locator("input"),
  plantRows = (page) =>
    visible(page.locator('[role="listitem"][data-plant-id]')),
  plantRow = (page, id) =>
    visible(
      page.locator(
        '[role="listitem"][data-plant-id=' + JSON.stringify(id) + "]",
      ),
    ),
  cropRow = (page, id) =>
    visible(
      page.locator(
        '[role="listitem"][data-crop-id=' + JSON.stringify(id) + "]",
      ),
    ),
  plantDetail = (page) => visible(page.getByLabel("植株详情", { exact: true })),
  stored = (page) =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key))?.data,
      preferenceKey,
    );
const detailParam = (item) =>
  item.detail.kind === "crop" || item.detail.kind === "forage"
    ? item.detail.id.slice(3)
    : item.detail.id;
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
    const url = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (url === "/favicon.ico") return void response.writeHead(204).end();
    const file = path.resolve(
      product,
      "." + (url === "/" ? "/index.html" : url),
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
  if (focus && !focusedChecks.has(id)) {
    report.skippedChecks.push(id);
    return;
  }
  if (retained.has(id)) {
    report.checks.push(retained.get(id));
    save();
    process.stdout.write("[retained] " + id + "\n");
    return;
  }
  try {
    report.checks.push({ id, status: "passed", evidence: await action() });
    process.stdout.write("[passed] " + id + "\n");
  } catch (error) {
    report.checks.push({ id, status: "failed", message: error.stack });
    process.stderr.write("[failed] " + id + ": " + error.message + "\n");
    throw error;
  } finally {
    save();
  }
}
function observe(page, expected503 = false) {
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !(
        expected503 &&
        response.status() === 503 &&
        response.url().endsWith("/static/data/plants.json")
      )
    )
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
        url: request.url(),
        message: request.failure()?.errorText,
      });
  });
}
async function ready(page) {
  const current = route(page),
    label =
      {
        "/pages/catalogue/index": "搜索图鉴分类",
        "/pages/settings/index": "耕种5级职业",
        "/crop/pages/crops/index": "搜索作物",
        "/crop/pages/seeds/index": "搜索种子",
        "/crop/pages/seed/index": "种子详情",
        "/crop/pages/crop/index": "生长季节",
        "/forage/pages/list/index": "搜索采集品",
        "/forage/pages/item/index": "采集品核心信息",
        "/equipment/pages/list/index": "搜索装备",
        "/artisan/pages/list/index": "搜索工匠物品",
        "/plants/pages/plant/index": "植株详情",
        "/plants/pages/item/index": "植物物品详情",
      }[current] ||
      (current === "/plants/pages/list/index"
        ? "搜索" + labels[routeParam(page, "kind")]
        : null);
  assert(label, "Unknown route " + current);
  await visible(page.getByLabel(label, { exact: true }))
    .last()
    .waitFor();
}
async function back(page) {
  const before = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, before);
  await ready(page);
}
async function home(page) {
  for (let depth = 0; depth < 8; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await ready(page);
      return;
    }
    if (
      ["/pages/settings/index", "/pages/planning/index"].includes(route(page))
    ) {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
      await ready(page);
    } else await back(page);
  }
  throw Error("Cannot navigate back to catalogue");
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
async function my(page) {
  await home(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await ready(page);
}
async function setMods(page, packs, selected) {
  await my(page);
  await selectSettingsMods(page, packs, selected);
}
async function setAgr(page, active) {
  await my(page);
  await choose(page, "耕种5级职业", active ? 2 : 0);
  if (active) await choose(page, "耕种10级职业", 2);
}
async function openList(page, kind) {
  if (
    route(page) !== "/plants/pages/list/index" ||
    routeParam(page, "kind") !== kind
  ) {
    await home(page);
    await visible(
      page.getByLabel("打开" + labels[kind] + "图鉴", { exact: true }),
    ).click();
  }
  await ready(page);
}
async function filters(page, kind) {
  const open = visible(
    page.getByLabel("展开" + labels[kind] + "筛选", { exact: true }),
  );
  if (await open.count()) await open.click();
  await visible(
    page.getByLabel(labels[kind] + "结果排序", { exact: true }),
  ).waitFor();
}
async function resetPlant(page, kind) {
  await openList(page, kind);
  await inputFor(page, "搜索" + labels[kind]).fill("");
  await visible(
    page.getByLabel("筛选全部" + labels[kind], { exact: true }),
  ).click();
  await filters(page, kind);
  await choose(page, labels[kind] + "内容来源", 0);
  await choose(page, labels[kind] + "结果排序", 0);
}
async function openCropList(page) {
  if (route(page) !== "/crop/pages/crops/index") {
    await home(page);
    await visible(page.getByLabel("打开作物图鉴", { exact: true })).click();
  }
  await ready(page);
}
async function resetCrop(page) {
  await openCropList(page);
  await inputFor(page, "搜索作物").fill("");
  await visible(page.getByLabel("筛选全部作物", { exact: true })).click();
  const open = visible(page.getByLabel("展开作物筛选", { exact: true }));
  if (await open.count()) await open.click();
  await choose(page, "作物内容来源", 0);
  await choose(page, "作物结果排序", 0);
}
async function planting(page, metadata, fertilizerId, paddyWatered) {
  const open = visible(page.getByLabel("展开种植设置", { exact: true }));
  if (await open.count()) await open.click();
  const index = metadata.findIndex((value) => value.id === fertilizerId);
  assert(index >= 0);
  await choose(page, "种植肥料", index);
  await choose(page, "临水种植", paddyWatered ? 1 : 0);
  await page.waitForFunction(
    ({ key, fertilizerId, paddyWatered }) => {
      const value = JSON.parse(localStorage.getItem(key))?.data
        .plantingSettings;
      return (
        value?.fertilizerId === fertilizerId &&
        value.paddyWatered === paddyWatered
      );
    },
    { key: preferenceKey, fertilizerId, paddyWatered },
  );
}
async function effects(scope, mask, partialMask = 0, paddyApplicable = false) {
  for (const [key, bit] of [
    ["agriculturist", 1],
    ["fertilizer", 2],
    ["paddy", 4],
  ]) {
    const node = visible(scope.locator('[data-growth-effect="' + key + '"]'));
    if (key === "paddy" && !paddyApplicable) {
      assert.equal(mask & bit, 0);
      assert.equal(
        await node.count(),
        0,
        "Inapplicable paddy indicator is absent",
      );
      continue;
    }
    await node.waitFor();
    assert.equal(
      await node.getAttribute("data-active"),
      String(Boolean(mask & bit)),
    );
    assert.equal(
      await node.getAttribute("data-partial"),
      String(Boolean(partialMask & bit)),
    );
  }
}
async function rowGrowth(page, id, days, mask, paddyApplicable = false) {
  await inputFor(page, "搜索作物").fill("(O)" + id);
  const row = cropRow(page, id);
  await row.waitFor();
  await row.getByText(new RegExp("^" + days + " 天成熟")).waitFor();
  await effects(row, mask, 0, paddyApplicable);
}
async function openCrop(page, crop) {
  await resetCrop(page);
  await inputFor(page, "搜索作物").fill("(O)" + crop.id);
  await cropRow(page, crop.id)
    .getByLabel("查看" + crop.name + "作物详情", { exact: true })
    .click();
  await ready(page);
  assert.equal(routeParam(page, "id"), crop.id);
}
async function openPlant(page, kind, entry) {
  await resetPlant(page, kind);
  await inputFor(page, "搜索" + labels[kind]).fill(entry.id);
  await plantRow(page, entry.id).waitFor();
  await plantRow(page, entry.id)
    .getByLabel("查看" + entry.name + labels[kind] + "详情", { exact: true })
    .click();
  await ready(page);
}
async function ids(page) {
  return plantRows(page).evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-plant-id")),
  );
}
async function waitIds(page, expected) {
  await page.waitForFunction((expected) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-plant-id]'),
    ]
      .filter((node) => node.getBoundingClientRect().width > 0)
      .map((node) => node.getAttribute("data-plant-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...expected].sort());
  }, expected);
}
function entries(profile, kind) {
  return kind === "flower"
    ? profile.items.filter((item) =>
        item.memberships.some((row) => row.kind === kind),
      )
    : profile.plants.filter((plant) =>
        kind === "tree" ? plant.kind !== "bush" : plant.kind === "bush",
      );
}
async function pin(page, scope, name, active) {
  const remove = visible(scope.getByLabel("取消置顶" + name, { exact: true }));
  if (Boolean(await remove.count()) !== active)
    await visible(
      scope.getByLabel((active ? "置顶" : "取消置顶") + name, { exact: true }),
    ).click();
  await visible(
    scope.getByLabel((active ? "取消置顶" : "置顶") + name, { exact: true }),
  ).waitFor();
}
async function readonly(page) {
  for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"])
    for (const level of [5, 10])
      assert.equal(
        await visible(
          page.getByLabel(skill + level + "级职业", { exact: true }),
        ).count(),
        0,
      );
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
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
async function sourceBadge(row, item, detailLabel, season) {
  const badge = row.getByLabel("来源：" + item.contentPack, { exact: true });
  await badge.waitFor();
  assert.equal(await badge.getAttribute("data-content-pack"), item.contentPack);
  const box = await badge.boundingBox();
  const pin = await row
    .getByLabel("置顶" + item.name, { exact: true })
    .boundingBox();
  const main = row.getByLabel(detailLabel, { exact: true });
  assert(box && pin);
  assert(
    box.x + box.width <= pin.x + 1,
    "Badge is to the left of the upper-right pin",
  );
  assert(box.y < pin.y + pin.height && box.y + box.height > pin.y);
  assert.equal(await main.locator("[data-content-pack]").count(), 0);
  if (season) {
    const seasonBox = await main
      .getByText(season, { exact: true })
      .boundingBox();
    assert(seasonBox && seasonBox.x + seasonBox.width < box.x);
  }
  const appearance = await badge.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      background: style.backgroundColor,
      fontWeight: Number(style.fontWeight),
    };
  });
  assert(appearance.fontWeight >= 650);
  assert.notEqual(appearance.background, "rgba(0, 0, 0, 0)");
  return appearance.background;
}
async function qualityHeading(page, active, inactive, price) {
  const table = visible(
    page.getByRole("table", { name: "售价与食用", exact: true }),
  );
  await table.waitFor();
  assert.equal(await table.getByRole("cell").count(), 12);
  if (price !== undefined)
    await table
      .getByRole("cell", { name: `普通品质售价 ${price} g`, exact: true })
      .waitFor();
  const card = table.locator("..");
  const title = card.getByText("售价与食用", { exact: true });
  const indicators = card.getByRole("group", {
    name: "售价职业状态",
    exact: true,
  });
  const primary = indicators.getByRole("status", {
    name: active + "：已选择",
    exact: true,
  });
  await primary.waitFor();
  assert.equal(await primary.getAttribute("data-active"), "true");
  if (inactive) {
    const secondary = indicators.getByRole("status", {
      name: inactive + "：未选择",
      exact: true,
    });
    assert.equal(await secondary.getAttribute("data-active"), "false");
  }
  assert.equal(await indicators.getByRole("button").count(), 0);
  assert.equal(await card.getByText(/售价单位.*当前职业与事件/).count(), 0);
  const titleBox = await title.boundingBox();
  const badgeBox = await indicators.boundingBox();
  const cardBox = await card.boundingBox();
  assert(titleBox && badgeBox && cardBox);
  const titleCenter = titleBox.x + titleBox.width / 2;
  const cardCenter = cardBox.x + cardBox.width / 2;
  assert(titleBox.x >= cardBox.x && titleCenter <= cardCenter + 1);
  assert(titleBox.x + titleBox.width <= badgeBox.x + 1);
  assert(
    titleBox.y < badgeBox.y + badgeBox.height &&
      titleBox.y + titleBox.height > badgeBox.y,
  );
  assert(badgeBox.x + badgeBox.width <= cardBox.x + cardBox.width);
  await noOverflow(page);
  return {
    centerOffset: Math.round(titleCenter - cardCenter),
    active,
    inactive: inactive ?? null,
  };
}
async function decodedImages(page, scope) {
  const images = scope.locator("img");
  await images.first().waitFor();
  await images.evaluateAll(async (nodes) => {
    await Promise.all(nodes.map((node) => node.decode()));
  });
  const values = await images.evaluateAll((nodes) =>
    nodes.map((node) => ({
      src: node.getAttribute("src"),
      width: node.naturalWidth,
      height: node.naturalHeight,
    })),
  );
  assert(values.every((value) => value.width > 0 && value.height > 0));
  return values;
}
const riceCells = [
  [8, 0],
  [6, 4],
  [7, 1],
  [5, 5],
  [7, 2],
  [5, 6],
  [6, 3],
  [4, 7],
  [6, 2],
  [4, 6],
  [5, 3],
  [3, 7],
  [5, 2],
  [3, 6],
  [4, 3],
  [2, 7],
];
async function main() {
  let browser, context;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const files = {
        crops: path.join(product, "static/data/crops.json"),
        plants: path.join(product, "static/data/plants.json"),
      },
      crops = read(files.crops),
      plants = read(files.plants),
      catalogue = read(path.join(root, ".build/mobile/data/catalogue.json")),
      packs = catalogue.profiles.modded.contentPacks.filter(
        (pack) => pack.id !== "V",
      ),
      allMods = packs.map((pack) => pack.id),
      vanilla = plants.profiles.vanilla,
      modded = plants.profiles.modded,
      crop = (id) => {
        const value = crops.profiles.vanilla.crops.find((row) => row.id === id);
        assert(value, id);
        return value;
      },
      parsnip = crop("24"),
      rice = crop("271"),
      taro = crop("830"),
      ancient = crop("454"),
      nativeWild = vanilla.plants.find(
        (value) => value.kind === "wild-tree" && value.nativeId === "1",
      ),
      fruit = vanilla.plants.find((value) => value.kind === "fruit-tree"),
      tea = vanilla.plants.find(
        (value) =>
          value.kind === "bush" &&
          value.production.some((rule) => rule.itemIds.includes("(O)815")),
      ),
      flower = entries(vanilla, "flower").find((item) => item.id === "(O)595");
    assert(nativeWild && fruit && tea && flower);
    report.inputs = [
      path.join(product, "index.html"),
      ...Object.values(files),
    ].map((file) => ({
      path: path.relative(root, file).split(path.sep).join("/"),
      bytes: fs.statSync(file).size,
      modifiedAt: fs.statSync(file).mtime.toISOString(),
    }));
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 25600 })}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
    const page = await context.newPage();
    observe(page);
    const requested = [];
    page.on("request", (request) => requested.push(request.url()));
    await page.goto(report.url, { waitUntil: "networkidle" });
    await ready(page);
    await check(
      "plants-actual-built-payloads-and-native-growth-contract",
      async () => {
        assert.equal(crops.schemaVersion, 4);
        assert.equal(plants.schemaVersion, 1);
        for (const [name, file] of Object.entries(files)) {
          const actual = await page.request.get(
            report.url + "static/data/" + name + ".json",
          );
          assert.equal(actual.status(), 200);
          assert.deepEqual(
            await actual.json(),
            read(path.join(root, ".build/mobile/data/" + name + ".json")),
          );
          assert.deepEqual(read(file), await actual.json());
        }
        assert.deepEqual(rice.plantings[0].growth.cells, riceCells);
        assert.deepEqual(rice.plantings[0].growth.axes, {
          fertilizer: ["none", "465", "466", "918"],
          agriculturist: [false, true],
          paddy: [false, true],
        });
        assert.equal("agriculturistGrowthDays" in rice.plantings[0], false);
        assert.deepEqual(
          vanilla.fertilizers.map((value) => [value.id, value.speedScenarioId]),
          [
            ["none", "none"],
            ["368", "none"],
            ["369", "none"],
            ["919", "none"],
            ["370", "none"],
            ["371", "none"],
            ["920", "none"],
            ["465", "465"],
            ["466", "466"],
            ["918", "918"],
          ],
        );
        assert.deepEqual(
          vanilla.fertilizers,
          crops.profiles.vanilla.fertilizers,
        );
        return {
          cropsSchema: 4,
          plantsSchema: 1,
          riceCells: 16,
          nativeSoils: 9,
          losslessBuiltReadback: true,
          currentOldFieldAbsent: true,
        };
      },
    );
    await check(
      "plants-home-four-column-entries-and-native-complete-lists",
      async () => {
        await home(page);
        assert(!requested.some((url) => url.endsWith("/plants.json")));
        const links = [];
        for (const label of Object.values(labels)) {
          const button = visible(
            page.getByLabel("打开" + label + "图鉴", { exact: true }),
          );
          await button.waitFor();
          const box = await button.boundingBox();
          assert(box);
          links.push(box);
        }
        const geometry = await visible(
          page.getByRole("list", { name: "生产分类", exact: true }),
        )
          .getByRole("listitem")
          .evaluateAll((nodes) =>
            nodes.slice(0, 4).map((node) => {
              const r = node.getBoundingClientRect();
              return { x: r.x, y: r.y, width: r.width };
            }),
          );
        assert.equal(geometry.length, 4);
        assert(geometry.every((box) => Math.abs(box.y - geometry[0].y) < 1));
        const counts = {};
        for (const kind of Object.keys(labels)) {
          await resetPlant(page, kind);
          await waitIds(
            page,
            entries(vanilla, kind).map((value) => value.id),
          );
          counts[kind] = await plantRows(page).count();
          await readonly(page);
        }
        assert.equal(counts.flower, 8);
        assert.equal(
          await page.getByLabel("打开草药图鉴", { exact: true }).count(),
          0,
        );
        assert.equal(
          requested.filter((url) => url.endsWith("/plants.json")).length,
          1,
        );
        await page.screenshot({
          path: path.join(visual, "plants-bush-390.png"),
        });
        return { counts, fourColumns: true, lazySingleRequest: true };
      },
    );
    await check(
      "crop-list-current-growth-prefix-removed-and-default-statuses",
      async () => {
        await setMods(page, packs, []);
        await setAgr(page, false);
        await resetCrop(page);
        const settings = visible(
          page.getByLabel("展开种植设置", { exact: true }),
        );
        if (await settings.count()) await settings.click();
        const paddyPicker = visible(
          page.locator("taro-picker-core").filter({
            has: page.getByLabel("临水种植", { exact: true }),
          }),
        );
        assert.equal(
          await paddyPicker.locator('input[type="hidden"]').inputValue(),
          "1",
        );
        await paddyPicker.getByLabel("临水种植", { exact: true }).click();
        const choices = visible(page.locator(".weui-picker__group"));
        await choices.getByText("不临水", { exact: true }).waitFor();
        await choices.getByText("临水", { exact: true }).waitFor();
        await visible(page.getByText("取消", { exact: true })).click();
        await rowGrowth(page, rice.id, 6, 4, true);
        await rowGrowth(page, parsnip.id, 4, 0);
        assert(
          !(await cropRow(page, parsnip.id).innerText()).includes("当前生长"),
        );
        await decodedImages(page, cropRow(page, parsnip.id));
        await noOverflow(page);
        await readonly(page);
        if (!focus)
          await page.screenshot({
            path: path.join(visual, "plants-crop-default-390.png"),
          });
        await planting(page, vanilla.fertilizers, "none", false);
        await page.reload({ waitUntil: "networkidle" });
        await rowGrowth(page, rice.id, 8, 0, true);
        return {
          id: parsnip.id,
          days: 4,
          defaultWaterside: true,
          ordinaryCropPaddyLabelAbsent: true,
          explicitNonWatersideRestored: true,
          removedPrefix: true,
        };
      },
    );
    await check(
      "crop-sixteen-native-rice-cells-and-nonpaddy-seventeenth-setting",
      async () => {
        const observed = [];
        for (const agr of [false, true]) {
          await setAgr(page, agr);
          await resetCrop(page);
          for (const [fertIndex, id] of ["none", "465", "466", "918"].entries())
            for (const wet of [false, true]) {
              await planting(page, vanilla.fertilizers, id, wet);
              const index = fertIndex * 4 + Number(agr) * 2 + Number(wet),
                [days, mask] = riceCells[index];
              await rowGrowth(page, rice.id, days, mask, true);
              observed.push({
                fertilizer: id,
                agriculturist: agr,
                paddy: wet,
                days,
                mask,
              });
            }
        }
        await setAgr(page, false);
        await resetCrop(page);
        await planting(page, vanilla.fertilizers, "none", true);
        await rowGrowth(page, parsnip.id, 4, 0);
        observed.push({ nativeId: parsnip.id, paddy: true, days: 4, mask: 0 });
        assert.equal(observed.length, 17);
        return { scenarios: observed };
      },
    );
    await check(
      "crop-all-ten-soils-zero-speed-mapping-and-tree-fertilizer-exclusion",
      async () => {
        await setAgr(page, false);
        await resetCrop(page);
        const result = [];
        for (const option of vanilla.fertilizers) {
          await planting(page, vanilla.fertilizers, option.id, false);
          const expected =
            option.speedScenarioId === "none"
              ? [4, 0]
              : option.speedScenarioId === "918"
                ? [2, 2]
                : [3, 2];
          await rowGrowth(page, parsnip.id, ...expected);
          result.push({
            id: option.id,
            scenario: option.speedScenarioId,
            days: expected[0],
            mask: expected[1],
          });
        }
        assert(!vanilla.fertilizers.some((value) => value.id === "805"));
        return { options: result, treeFertilizerExcluded: true };
      },
    );
    await check(
      "crop-overlap-rounding-taro-and-shared-seed-detail-growth",
      async () => {
        await setAgr(page, true);
        await resetCrop(page);
        await planting(page, vanilla.fertilizers, "465", false);
        await rowGrowth(page, parsnip.id, 3, 3);
        await planting(page, vanilla.fertilizers, "918", false);
        await rowGrowth(page, parsnip.id, 2, 3);
        await planting(page, vanilla.fertilizers, "465", true);
        await rowGrowth(page, taro.id, 5, 7, true);
        await openCrop(page, taro);
        await visible(
          page.getByLabel("当前成熟天数 5 天", { exact: true }),
        ).waitFor();
        await effects(page, 7, 0, true);
        const seed = taro.plantings[0].seed;
        await visible(
          page.getByLabel("查看" + seed.name + "种子详情", { exact: true }),
        ).click();
        await ready(page);
        assert.equal(route(page), "/crop/pages/seed/index");
        assert.equal(routeParam(page, "id"), seed.id);
        assert.equal(
          (
            await visible(
              page.getByLabel("种子生长周期", { exact: true }),
            ).innerText()
          ).trim(),
          "5 天",
        );
        await openCrop(page, ancient);
        await visible(page.getByText("7 天", { exact: true }))
          .first()
          .waitFor();
        return {
          parsnipOverlap: [3, 3],
          parsnipHyperAgr: [2, 3],
          taro: [5, 7],
          sharedSeedId: seed.id,
          ancientRegrowDays: 7,
        };
      },
    );
    await check(
      "crop-mung-early-harvest-unaffected-and-normal-still-speeds",
      async () => {
        await setMods(page, packs, allMods);
        await setAgr(page, true);
        await resetCrop(page);
        await planting(page, modded.fertilizers, "465", true);
        const early = crops.profiles.modded.crops.find((value) =>
            value.plantings.some(
              (p) =>
                p.seed.id === "Cornucopia_MungBeans" &&
                p.ruleId === "early-harvest",
            ),
          ),
          normal = crops.profiles.modded.crops.find((value) =>
            value.plantings.some(
              (p) =>
                p.seed.id === "Cornucopia_MungBeans" && p.ruleId === "normal",
            ),
          );
        assert(early && normal);
        const earlyPlanting = early.plantings.find(
          (p) => p.ruleId === "early-harvest",
        );
        assert(earlyPlanting);
        assert(
          earlyPlanting.growth.cells.every(
            (cell) => cell[0] === 1 && cell[1] === 0,
          ),
        );
        assert.equal(
          early.id,
          normal.id,
          "Both native harvest methods yield this same object",
        );
        const normalPlanting = normal.plantings.find(
          (p) => p.ruleId === "normal",
        );
        assert.deepEqual(normalPlanting.growth.cells[7], [4, 3]);
        await inputFor(page, "搜索作物").fill("(O)" + early.id);
        await cropRow(page, early.id)
          .getByText(/^1–4 天成熟/)
          .waitFor();
        await effects(cropRow(page, early.id), 3, 3);
        await openCrop(page, early);
        await visible(
          page.getByLabel("当前成熟天数 1–4 天", { exact: true }),
        ).waitFor();
        await effects(page, 3, 3);
        return {
          earlyId: early.id,
          early: [1, 0],
          normalId: normal.id,
          normal: [4, 3],
          sharedObjectMaturityRange: [1, 4],
          partialAppliedMask: 3,
        };
      },
    );
    await check(
      "flower-native-identity-shared-crop-seed-routes-and-pin",
      async () => {
        await setMods(page, packs, []);
        await setAgr(page, false);
        await resetPlant(page, "flower");
        await planting(page, vanilla.fertilizers, "none", false);
        await plantRow(page, flower.id).waitFor();
        await pin(page, plantRow(page, flower.id), flower.name, true);
        await openPlant(page, "flower", flower);
        assert.equal(route(page), "/crop/pages/crop/index");
        assert.equal(routeParam(page, "id"), flower.id.slice(3));
        const flowerCrop = crop(flower.id.slice(3));
        await effects(page, 0);
        const seed = flowerCrop.plantings[0].seed;
        await visible(
          page.getByLabel("查看" + seed.name + "种子详情", { exact: true }),
        ).click();
        await ready(page);
        assert.equal(routeParam(page, "id"), seed.id);
        await back(page);
        await back(page);
        await plantRow(page, flower.id)
          .getByLabel("取消置顶" + flower.name, { exact: true })
          .waitFor();
        assert.equal(await plantRow(page, flower.id).count(), 1);
        const forageFlower = vanilla.items.find((item) => item.id === "(O)402");
        assert(forageFlower);
        assert.equal(forageFlower.detail.kind, "forage");
        await openPlant(page, "flower", forageFlower);
        assert.equal(route(page), "/forage/pages/item/index");
        assert.equal(routeParam(page, "id"), detailParam(forageFlower));
        await back(page);
        await resetPlant(page, "flower");
        await visible(page.getByLabel("筛选夏季花", { exact: true })).click();
        await plantRow(page, "(O)402").waitFor();
        assert.equal(await plantRow(page, "(O)418").count(), 0);
        await visible(page.getByLabel("筛选冬季花", { exact: true })).click();
        await plantRow(page, "(O)418").waitFor();
        assert.equal(await plantRow(page, "(O)402").count(), 0);
        return {
          flowerId: flower.id,
          detailRoute: "/crop/pages/crop/index",
          seedId: seed.id,
          pinShared: true,
          forageFlower: {
            id: forageFlower.id,
            route: "/forage/pages/item/index",
          },
          forageFlowerSeasons: { summer: "(O)402", winter: "(O)418" },
        };
      },
    );
    await check(
      "wild-trees-native-probabilities-tapper-conditions-and-no-crop-badges",
      async () => {
        await openPlant(page, "tree", nativeWild);
        assert.equal(
          await plantDetail(page).getAttribute("data-plant-id"),
          nativeWild.id,
        );
        assert.equal(nativeWild.growth.kind, "random-stages");
        assert.equal(nativeWild.growth.growthChance, 0.2);
        assert.equal(nativeWild.growth.fertilizedGrowthChance, 1);
        await plantDetail(page).getByText("20%", { exact: true }).waitFor();
        await plantDetail(page)
          .getByText("100%", { exact: true })
          .first()
          .waitFor();
        assert.equal(
          await plantDetail(page).locator("[data-growth-effect]").count(),
          0,
        );
        for (const rule of nativeWild.production) {
          const node = plantDetail(page).locator(
            "[data-plant-production-id=" + JSON.stringify(rule.id) + "]",
          );
          await node.waitFor();
          for (const text of [...rule.conditions, ...rule.notes])
            await node.getByText(text, { exact: true }).first().waitFor();
        }
        const mahogany = vanilla.plants.find(
          (value) => value.kind === "wild-tree" && value.nativeId === "8",
        );
        assert(mahogany);
        assert(Math.abs(mahogany.growth.fertilizedGrowthChance - 0.66) < 1e-6);
        await openPlant(page, "tree", mahogany);
        await plantDetail(page).getByText("66%", { exact: true }).waitFor();
        await readonly(page);
        return {
          oak: nativeWild.id,
          oakProbabilities: [0.2, 1],
          mahogany: mahogany.id,
          mahoganyCombinedProbability: 0.66,
          allRulesVisible: true,
        };
      },
    );
    await check(
      "fruit-tree-fixed-growth-produce-and-native-item-links",
      async () => {
        await openPlant(page, "tree", fruit);
        assert.equal(fruit.growth.kind, "fixed");
        assert.equal(fruit.growth.days, 28);
        await plantDetail(page)
          .getByText("28 天长成", { exact: true })
          .waitFor();
        assert.equal(
          await plantDetail(page).locator("[data-growth-effect]").count(),
          0,
        );
        const rule = fruit.production.find((value) => value.itemIds.length);
        assert(rule);
        const item = vanilla.items.find(
          (value) => value.id === rule.itemIds[0],
        );
        assert(item);
        await plantDetail(page)
          .getByLabel("查看" + item.name + "物品详情", { exact: true })
          .first()
          .click();
        await ready(page);
        assert.equal(routeParam(page, "id"), detailParam(item));
        await back(page);
        assert.equal(
          await plantDetail(page).getAttribute("data-plant-id"),
          fruit.id,
        );
        return {
          plant: fruit.id,
          days: 28,
          produce: item.id,
          detail: item.detail,
          returnSamePlant: true,
        };
      },
    );
    await check(
      "native-tea-bush-age-harvest-days-and-inapplicable-growth-rules",
      async () => {
        await openPlant(page, "bush", tea);
        assert.equal(tea.growth.days, 20);
        assert.equal(tea.growth.treeFertilizer, "not-applicable");
        const rule = tea.production.find((value) =>
          value.itemIds.includes("(O)815"),
        );
        assert.deepEqual(rule.dates, [22, 23, 24, 25, 26, 27, 28]);
        const node = plantDetail(page).locator(
          "[data-plant-production-id=" + JSON.stringify(rule.id) + "]",
        );
        await node
          .getByText("22、23、24、25、26、27、28 日", { exact: true })
          .waitFor();
        assert.equal(
          await plantDetail(page).locator("[data-growth-effect]").count(),
          0,
        );
        await readonly(page);
        return {
          id: tea.id,
          age: 20,
          dates: rule.dates,
          treeFertilizer: "not-applicable",
        };
      },
    );
    await check(
      "custom-bush-complete-production-conditions-and-no-fabricated-crop-effects",
      async () => {
        await setMods(page, packs, allMods);
        const custom = modded.plants.find(
          (value) =>
            value.kind === "bush" &&
            value.contentPack !== "V" &&
            value.production.length,
        );
        assert(custom);
        await openPlant(page, "bush", custom);
        for (const rule of custom.production) {
          const node = plantDetail(page).locator(
            "[data-plant-production-id=" + JSON.stringify(rule.id) + "]",
          );
          await node.waitFor();
          for (const text of [...rule.conditions, ...rule.notes])
            await node.getByText(text, { exact: true }).first().waitFor();
        }
        assert.equal(
          await plantDetail(page).locator("[data-growth-effect]").count(),
          0,
        );
        await readonly(page);
        return {
          id: custom.id,
          contentPack: custom.contentPack,
          retainedRules: custom.production.length,
          conditionalNativeRulesVisible: true,
        };
      },
    );
    await check(
      "plants-search-source-season-sort-and-independent-query-state",
      async () => {
        await setMods(page, packs, allMods);
        await setAgr(page, false);
        await resetPlant(page, "flower");
        const flowers = entries(modded, "flower");
        await waitIds(
          page,
          flowers.map((item) => item.id),
        );
        await inputFor(page, "搜索花").fill(flower.id);
        await waitIds(page, [flower.id]);
        await inputFor(page, "搜索花").fill("not-an-existing-native-plant-123");
        await waitIds(page, []);
        await inputFor(page, "搜索花").fill("");
        const source = flowers.find((item) => item.contentPack !== "V");
        assert(source);
        await choose(
          page,
          "花内容来源",
          1 +
            modded.contentPacks.findIndex(
              (pack) => pack.id === source.contentPack,
            ),
        );
        await waitIds(
          page,
          flowers
            .filter((item) => item.contentPack === source.contentPack)
            .map((item) => item.id),
        );
        await choose(page, "花内容来源", 0);
        await choose(page, "花结果排序", 1);
        const observed = await ids(page),
          byId = new Map(flowers.map((item) => [item.id, item]));
        const currentPins = new Set((await stored(page)).pinnedIds);
        const amounts = observed
          .filter((id) => !currentPins.has(id))
          .map((id) => byId.get(id).prices.none[0]);
        assert(
          amounts.every(
            (value, index) => !index || amounts[index - 1] >= value,
          ),
        );
        await visible(page.getByLabel("筛选春季花", { exact: true })).click();
        const spring = flowers.filter((item) =>
          item.annual
            ? item.annual.plantings.some((p) => p.seasons.includes("spring"))
            : item.forage?.sources.some((source) =>
                source.seasons.includes("spring"),
              ) ||
              item.producerIds.some((id) =>
                modded.plants.some(
                  (plant) =>
                    plant.id === id &&
                    plant.production.some(
                      (rule) =>
                        rule.itemIds.includes(item.id) &&
                        rule.seasons.includes("spring"),
                    ),
                ),
              ),
        );
        await waitIds(
          page,
          spring.map((item) => item.id),
        );
        await inputFor(page, "搜索花").fill(flower.id);
        const before = (await stored(page)).plantQueries.flower;
        await resetPlant(page, "tree");
        await inputFor(page, "搜索树").fill(nativeWild.id);
        assert.deepEqual((await stored(page)).plantQueries.flower, before);
        await openList(page, "flower");
        assert.equal(await inputFor(page, "搜索花").inputValue(), flower.id);
        return {
          independentQueries: true,
          unknownSearchEmpty: true,
          source: source.contentPack,
          descendingPrices: true,
          springCount: spring.length,
        };
      },
    );
    await check(
      "plants-schema14-real-writer-hidden-mod-pins-and-cold-restoration",
      async () => {
        await setMods(page, packs, allMods);
        await resetPlant(page, "tree");
        await openPlant(page, "tree", nativeWild);
        await pin(page, plantDetail(page), nativeWild.name, true);
        const custom = modded.plants.find(
          (value) => value.contentPack !== "V" && value.kind === "bush",
        );
        assert(custom);
        await openPlant(page, "bush", custom);
        await pin(page, plantDetail(page), custom.name, true);
        await resetPlant(page, "flower");
        await planting(page, modded.fertilizers, "369", true);
        await inputFor(page, "搜索花").fill(flower.id);
        await plantRow(page, flower.id).waitFor();
        await pin(page, plantRow(page, flower.id), flower.name, true);
        const before = await stored(page);
        assert.equal(before.schemaVersion, 14);
        assert.deepEqual(before.plantingSettings, {
          fertilizerId: "369",
          paddyWatered: true,
        });
        assert(
          before.pinnedIds.includes(nativeWild.id) &&
            before.pinnedIds.includes(custom.id) &&
            before.pinnedIds.includes(flower.id),
        );
        await page.reload({ waitUntil: "networkidle" });
        await ready(page);
        await plantRow(page, flower.id).waitFor();
        let after = await stored(page);
        for (const key of [
          "schemaVersion",
          "plantingSettings",
          "plantQueries",
          "selectedMods",
          "pinnedIds",
          "professions",
          "query",
          "cropQuery",
          "seedQuery",
          "forageQuery",
          "equipmentQuery",
          "trinketQuery",
          "artisanQuery",
          "artisanEvents",
        ])
          assert.deepEqual(after[key], before[key], key);
        for (const [label, search] of [
          ["作物", "搜索作物"],
          ["采集品", "搜索采集品"],
          ["装备", "搜索装备"],
          ["工匠物品", "搜索工匠物品"],
        ]) {
          await home(page);
          await visible(
            page.getByLabel("打开" + label + "图鉴", { exact: true }),
          ).click();
          await visible(page.getByLabel(search, { exact: true })).waitFor();
          await visible(page.getByRole("listitem")).first().waitFor();
        }
        after = await stored(page);
        for (const id of before.pinnedIds)
          assert(after.pinnedIds.includes(id), "Six-domain loading lost " + id);
        await setMods(page, packs, []);
        await resetPlant(page, "bush");
        assert.equal(await plantRow(page, custom.id).count(), 0);
        assert((await stored(page)).pinnedIds.includes(custom.id));
        await setMods(page, packs, allMods);
        await resetPlant(page, "bush");
        await plantRow(page, custom.id)
          .getByLabel("取消置顶" + custom.name, { exact: true })
          .waitFor();
        return {
          currentSchema: 10,
          actualUiWriter: true,
          coldRestored: true,
          plantPins: [nativeWild.id, custom.id, flower.id],
          hiddenPinPreserved: true,
          sixDomainGateVerified: true,
        };
      },
    );
    await check(
      "plants-actual-taro-return-scroll-320-390-layout-and-native-icons",
      async () => {
        await setMods(page, packs, allMods);
        await resetPlant(page, "tree");
        const values = [];
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          await resetPlant(page, "tree");
          const taro = visible(
            page
              .locator(".taro_page")
              .filter({ has: page.getByLabel("搜索树", { exact: true }) }),
          );
          await taro.waitFor();
          const box = await taro.boundingBox();
          assert(box);
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.wheel(0, 900);
          await page.waitForFunction(() =>
            [...document.querySelectorAll(".taro_page")].some(
              (node) =>
                node.getBoundingClientRect().width > 0 && node.scrollTop > 200,
            ),
          );
          const before = await taro.evaluate((node) => node.scrollTop);
          const visibleRows = plantRows(page),
            index = await visibleRows.evaluateAll((nodes) =>
              nodes.findIndex((node) => {
                const b = node.getBoundingClientRect();
                return b.top > 120 && b.bottom < 750;
              }),
            );
          assert(index >= 0);
          const target = visibleRows.nth(index),
            id = await target.getAttribute("data-plant-id");
          await target
            .getByLabel(/^查看.+详情$/)
            .first()
            .click();
          await ready(page);
          const images = await decodedImages(page, plantDetail(page));
          await noOverflow(page);
          await readonly(page);
          await page.screenshot({
            path: path.join(visual, "plants-tree-detail-" + width + ".png"),
          });
          await back(page);
          await page.waitForFunction((expected) => {
            const node = [...document.querySelectorAll(".taro_page")].find(
              (node) =>
                node.getBoundingClientRect().width > 0 &&
                node.querySelector('[aria-label="搜索树"]'),
            );
            return node && Math.abs(node.scrollTop - expected) < 4;
          }, before);
          const after = await taro.evaluate((node) => node.scrollTop);
          const overflow = await noOverflow(page);
          await page.screenshot({
            path: path.join(visual, "plants-tree-list-" + width + ".png"),
          });
          values.push({
            width,
            id,
            scrollBefore: before,
            scrollAfter: after,
            images,
            overflow,
          });
        }
        await page.setViewportSize({ width: 390, height: 844 });
        return { layouts: values, actualTaroPageScroll: true };
      },
    );
    await check(
      "plants-cold-deep-link-and-http503-isolated-retry",
      async () => {
        const cold = await browser.newContext({
            viewport: { width: 320, height: 844 },
            isMobile: true,
            hasTouch: true,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          }),
          cp = await cold.newPage();
        observe(cp, true);
        let requests = 0;
        await cp.route("**/static/data/plants.json", async (interception) => {
          requests++;
          if (requests === 1)
            await interception.fulfill({
              status: 503,
              contentType: "text/plain",
              body: "Injected unavailable plant carrier",
            });
          else await interception.continue();
        });
        await cp.goto(
          report.url +
            "#/plants/pages/plant/index?id=" +
            encodeURIComponent(nativeWild.id),
          { waitUntil: "networkidle" },
        );
        await visible(
          cp.getByText("植物资料加载失败", { exact: true }),
        ).waitFor();
        assert.equal(requests, 1);
        await my(cp);
        await visible(cp.getByLabel("耕种5级职业", { exact: true })).waitFor();
        await openCropList(cp);
        await cropRow(cp, parsnip.id).waitFor();
        assert.equal(
          requests,
          1,
          "Other domains must not retry the failed plant loader",
        );
        await openList(cp, "tree");
        await visible(
          cp.getByText("树资料加载失败", { exact: true }),
        ).waitFor();
        await visible(cp.getByText("重新加载", { exact: true })).click();
        await plantRow(cp, nativeWild.id).waitFor();
        assert.equal(requests, 2);
        await openPlant(cp, "tree", nativeWild);
        assert.equal(
          await plantDetail(cp).getAttribute("data-plant-id"),
          nativeWild.id,
        );
        await decodedImages(cp, plantDetail(cp));
        await noOverflow(cp);
        await readonly(cp);
        await cp.screenshot({
          path: path.join(visual, "plants-cold-deep-link-320.png"),
        });
        await cold.close();
        const clean = await browser.newContext({
          viewport: { width: 320, height: 844 },
          isMobile: true,
          hasTouch: true,
          locale: "zh-CN",
          timezoneId: "Asia/Shanghai",
        });
        const deep = await clean.newPage();
        observe(deep);
        await deep.goto(
          report.url +
            "#/plants/pages/plant/index?id=" +
            encodeURIComponent(nativeWild.id),
          { waitUntil: "networkidle" },
        );
        await plantDetail(deep).waitFor();
        assert.equal(
          await plantDetail(deep).getAttribute("data-plant-id"),
          nativeWild.id,
        );
        await decodedImages(deep, plantDetail(deep));
        await noOverflow(deep);
        await clean.close();
        report.expectedFailures.push({
          kind: "HTTP503",
          target: "plants.json",
          requests: 2,
          recovered: true,
          cropAndMyUsable: true,
        });
        return {
          nativeId: nativeWild.id,
          coldDeepLink: true,
          httpRequests: requests,
          recovered: true,
          isolation: true,
        };
      },
    );
    await check(
      "equipment-and-crop-share-distinct-upper-right-mod-badges",
      async () => {
        const equipmentPath = path.join(product, "static/data/equipment.json");
        const equipment = read(equipmentPath).profiles.modded.items;
        report.inputs.push({
          path: path.relative(root, equipmentPath).split(path.sep).join("/"),
          bytes: fs.statSync(equipmentPath).size,
          modifiedAt: fs.statSync(equipmentPath).mtime.toISOString(),
        });
        const knownWeapons = [
          "(W)FlashShifter.StardewValleyExpandedCP_Diamond_Wand",
          "(W)Rafseazz.RSVCP_Ark_Blade",
        ].map((id) => equipment.find((row) => row.id === id));
        const knownCrops = [
          ["EastScarp_FrostBerry", "冬季"],
          ["FlashShifter.StardewValleyExpandedCP_Cucumber", "春季"],
        ].map(([id, season]) => [
          crops.profiles.modded.crops.find((row) => row.id === id),
          season,
        ]);
        const rows = [];
        await setMods(page, packs, allMods);
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 844 });
          await home(page);
          await visible(
            page.getByLabel("打开装备图鉴", { exact: true }),
          ).click();
          await ready(page);
          const colors = {};
          for (const item of knownWeapons) {
            assert(item);
            await inputFor(page, "搜索装备").fill(item.id);
            const row = visible(
              page.locator(
                '[role="listitem"][data-equipment-id=' +
                  JSON.stringify(item.id) +
                  "]",
              ),
            );
            colors[item.contentPack] = await sourceBadge(
              row,
              item,
              `查看${item.name}装备详情`,
            );
          }
          assert.notEqual(colors.SVE, colors.RSV);
          await noOverflow(page);
          await resetCrop(page);
          for (const [item, season] of knownCrops) {
            assert(item);
            await inputFor(page, "搜索作物").fill("(O)" + item.id);
            const color = await sourceBadge(
              cropRow(page, item.id),
              item,
              `查看${item.name}作物详情`,
              season,
            );
            if (item.contentPack === "SVE") assert.equal(color, colors.SVE);
            else colors[item.contentPack] = color;
          }
          assert.equal(new Set(Object.values(colors)).size, 3);
          await noOverflow(page);
          rows.push({ width, colors });
        }
        return rows;
      },
    );
    await check(
      "shared-quality-title-and-profession-layout-on-actual-details",
      async () => {
        await setMods(page, packs, []);
        await choose(page, "耕种5级职业", 2);
        await choose(page, "耕种10级职业", 1);
        await choose(page, "钓鱼5级职业", 1);
        await choose(page, "钓鱼10级职业", 0);
        const routes = [
          ["/pages/fish/index", "145", "渔夫", "垂钓者", 37],
          ["/crop/pages/crop/index", "400", "农耕人", null, 132],
          ["/forage/pages/item/index", "16", "农耕人", "熊的知识"],
          ["/artisan/pages/item/index", "(O)340", "工匠", "牧场主", 140],
          ["/plants/pages/item/index", "(O)638", "农耕人", "熊的知识"],
        ];
        const readings = [];
        for (const [route, id, active, inactive, price] of routes) {
          await page.goto(
            report.url + "#" + route + "?id=" + encodeURIComponent(id),
            { waitUntil: "networkidle" },
          );
          for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 844 });
            readings.push({
              route,
              id,
              width,
              ...(await qualityHeading(page, active, inactive, price)),
            });
          }
        }
        return readings;
      },
    );
    assert.equal(report.checks.length, focus ? focusedChecks.size : 19);
    assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.message = error.stack;
    process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  } finally {
    report.completedAt = new Date().toISOString();
    save();
    if (context) await context.close();
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}
void main();
