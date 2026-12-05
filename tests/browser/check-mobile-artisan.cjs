"use strict";
const {
  selectCatalogueSource,
} = require("../helpers/mobile-catalogue-controls.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
/* Actual built H5 artisan journeys; source modules are never overlaid. */
const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { loadCatalogueRows } = require("../helpers/mobile-list-controls.cjs");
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
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { gunzipSync } = require("node:zlib");
const { listenHttp } = require("../helpers/listen-http.cjs");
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
const refreshPreferences = focus === "preferences";
const preferencesCheck =
  "artisan-v19-real-writer-durable-pins-and-transient-domain-queries";
const fullCheckCount = 20;
assert(
  focus === undefined ||
    refreshPreferences ||
    ["flavor-and-effects", "sources-and-prices", "continuation"].includes(
      focus,
    ),
);
assert(!focus || refreshPreferences === Boolean(args["--resume"]));
const focusedChecks = new Set([
  "artisan-built-carrier-independent-lossless-decode",
  "artisan-native-independent-price-recovery-counts-and-qualities",
  "artisan-finished-flavor-and-quality-buff-card",
]);
const continuationChecks = new Set([
  "artisan-active-home-four-columns-and-complete-native-lists",
  "artisan-real-search-source-device-and-price-sorting",
]);
const { chromium, devices } = require(args["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const output =
  args["--output"] ||
  path.join(root, ".build/mobile/h5/validation/mobile-artisan-browser.json");
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/current/index.html",
  scope:
    focus === "sources-and-prices"
      ? "iPhone 16 portrait, audited byproduct sources and origin-sensitive aged prices"
      : focus === "continuation"
        ? "iPhone 16 portrait artisan first batch, exhaustive scroll " +
          "continuation, search, source, device, and price ordering"
        : focus && !refreshPreferences
          ? "iPhone 16 portrait, finished flavor, output quality effects and shipped price and recovery facts"
          : "iPhone 16 portrait artisan processing, row-level equipment, input and " +
            "quality selection, lossless gzip carrier, isolated loading and actual " +
            "Taro scrolling",
  node: process.version,
  checks: [],
  errors: [],
  expectedFailures: [],
  status: "running",
};
const handset = {
  ...devices["iPhone 16"],
  viewport: { width: 393, height: 852 },
};
const retained = new Map();
let preferenceRefreshInputs;
if (args["--resume"]) {
  const prior = JSON.parse(fs.readFileSync(args["--resume"], "utf8"));
  assert(["passed", "failed"].includes(prior.status));
  if (refreshPreferences) {
    assert.equal(prior.status, "passed");
    assert.equal(prior.checks.length, fullCheckCount);
    assert(prior.checks.every((value) => value.status === "passed"));
    assert(prior.checks.some((value) => value.id === preferencesCheck));
    preferenceRefreshInputs = prior.inputs;
  }
  const failedIndex = prior.checks.findIndex(
    (value) => value.status === "failed",
  );
  const failedAt =
    prior.status === "passed" || failedIndex < 0
      ? prior.checks.length
      : failedIndex;
  if (prior.status === "failed" && failedIndex < 0) {
    assert.equal(
      prior.errors.length,
      0,
      "A run with uncaught browser errors must be investigated before retention",
    );
  }
  assert(failedAt >= 0);
  for (const value of prior.checks.slice(0, failedAt)) {
    if (refreshPreferences && value.id === preferencesCheck) {
      continue;
    }
    retained.set(value.id, {
      ...value,
      retainedFromRun: value.retainedFromRun || prior.runId,
      originalInputs: value.originalInputs || prior.inputs,
    });
  }
  report.previousAttempts = [
    ...(prior.previousAttempts || []),
    {
      runId: prior.runId,
      status: prior.status,
      completedAt: prior.completedAt,
      rerunCheck: refreshPreferences ? preferencesCheck : undefined,
      failedCheck: prior.checks[failedAt]?.id,
      message: (prior.checks[failedAt]?.message ?? prior.message)?.split(
        "\n",
      )[0],
      httpErrorCount: prior.errors.filter((error) => error.type === "http")
        .length,
      httpExamples: prior.errors
        .filter((error) => error.type === "http")
        .slice(0, 3),
    },
  ];
  report.expectedFailures = (prior.expectedFailures || []).map((value) => ({
    ...value,
    retainedFromRun: value.retainedFromRun || prior.runId,
  }));
}
fs.mkdirSync(path.dirname(output), { recursive: true });
const save = () => {
  if (refreshPreferences && report.status !== "passed") {
    return;
  }
  fs.writeFileSync(output, JSON.stringify(report, null, 2));
};
const visible = (locator) => locator.filter({ visible: true });
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const inputFor = (page, label) =>
  visible(page.getByLabel(label, { exact: true })).locator("input");
const detail = (page) =>
  visible(page.getByLabel("工匠物品详情", { exact: true }));
const entries = (page) =>
  visible(page.locator('[role="listitem"][data-artisan-id]'));
const row = (page, id) =>
  visible(
    page.locator(
      '[role="listitem"][data-artisan-id=' + JSON.stringify(id) + "]",
    ),
  );
const stored = (page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))?.data,
  );
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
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
  if (focus === "flavor-and-effects" && !focusedChecks.has(id)) {
    return;
  }
  if (focus === "continuation" && !continuationChecks.has(id)) {
    return;
  }
  if (
    focus === "sources-and-prices" &&
    ![
      "artisan-built-carrier-independent-lossless-decode",
      "artisan-audited-production-sources-and-prices",
    ].includes(id)
  ) {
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
function decodeCarrier(value) {
  assert.deepEqual(Object.keys(value).sort(), [
    "data",
    "encoding",
    "jsonBytes",
  ]);
  assert.equal(value.encoding, "gzip-base64");
  assert(Number.isInteger(value.jsonBytes) && value.jsonBytes > 0);
  assert.equal(typeof value.data, "string");
  const raw = gunzipSync(Buffer.from(value.data, "base64"));
  assert.equal(raw.length, value.jsonBytes);
  return JSON.parse(raw.toString("utf8"));
}
async function observe(page, expected = false) {
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !(
        expected &&
        response.status() === 503 &&
        response.url().endsWith(h5DataRequest("artisan.packed.json"))
      )
    ) {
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
        url: request.url(),
        message: request.failure()?.errorText,
      });
    }
  });
}
async function home(page) {
  for (let depth = 0; depth < 8; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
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
  if (route(page) !== "/artisan/pages/list/index") {
    await home(page);
    await visible(page.getByLabel("打开工匠物品图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索工匠物品", { exact: true })).waitFor();
}
async function search(page, text) {
  await inputFor(page, "搜索工匠物品").fill(text);
}
async function choose(page, label, index) {
  if (label.includes("内容来源")) {
    return selectCatalogueSource(page, index);
  }
  const control = visible(page.getByLabel(label, { exact: true }));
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
async function reset(page) {
  await openList(page);
  await search(page, "");
  if (await visible(page.getByLabel("其他筛选", { exact: true })).count()) {
    await choose(page, "工匠物品内容来源", 0);
  }
  await choose(page, "工匠物品设备筛选", 0);
}
async function openItem(page, item) {
  await reset(page);
  await search(page, item.id);
  await row(page, item.id)
    .getByLabel(`查看${item.name}工匠物品详情`, { exact: true })
    .click();
  await detail(page).waitFor();
  assert.equal(route(page), "/artisan/pages/item/index");
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    item.id,
  );
  assert.equal(await detail(page).getAttribute("data-artisan-id"), item.id);
}
async function back(page) {
  const before = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, before);
  const label = {
    "/pages/catalogue/index": "搜索图鉴分类",
    "/artisan/pages/list/index": "搜索工匠物品",
    "/artisan/pages/item/index": "工匠物品详情",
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
  for (const label of [
    "熊的知识",
    "里维拉鱼价事件",
    "苏珊加工奖励",
    "摩根畜产品奖励（任意玩家）",
    "摩根畜产品奖励（当前玩家）",
    "玛妮奶酪奖励",
    "蜂蜜加工邮件（Sig）",
  ]) {
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
  }
}
async function waitIds(page, expected) {
  await loadCatalogueRows(page, entries(page), expected.length);
  await page.waitForFunction((expected) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-artisan-id]'),
    ]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => element.getAttribute("data-artisan-id"))
      .sort();
    return JSON.stringify(actual) === JSON.stringify([...expected].sort());
  }, expected);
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

const qualities = [0, 1, 2, 4];
const baseline = (when) =>
  Object.values(when).every((value) => value === false);
const productionVariants = (profile, id, preserve, quality) =>
  profile.variants.filter(
    (value) =>
      value.itemId === id &&
      value.preserve === preserve &&
      value.quality === quality &&
      value.sourceKind === "production" &&
      baseline(value.when),
  );
function nativeExpectations(data) {
  const profile = data.profiles.vanilla;
  assert.equal(profile.items.length, 23);
  assert.equal(data.profiles.modded.items.length, 152);
  const evidence = {};
  for (const [id, preserve, price, energy, health] of [
    ["(O)350", "(O)24", 78, 50, 22],
    ["(O)350", "(O)276", 720, 320, 144],
    ["(O)340", null, 100, null, null],
    ["(O)340", "(O)595", 680, null, null],
  ]) {
    const rows = productionVariants(profile, id, preserve, 0);
    assert(rows.length, `${id} / ${preserve}`);
    for (const value of rows) {
      assert.equal(value.prices.farming.none, price);
      assert.equal(value.restoration?.energy ?? null, energy);
      assert.equal(value.restoration?.health ?? null, health);
    }
    evidence[id + ":" + preserve] = { price, energy, health };
  }
  const mayo = [];
  for (const [index, quality] of qualities.entries()) {
    const rows = productionVariants(profile, "(O)306", null, quality);
    assert(rows.length);
    for (const value of rows) {
      assert.equal(value.prices.farming.artisan, [266, 331, 399, 532][index]);
      assert.equal(value.restoration.energy, [50, 70, 90, 130][index]);
      assert.equal(value.restoration.health, [22, 31, 40, 58][index]);
    }
    mayo.push({
      quality,
      artisan: [266, 331, 399, 532][index],
      energy: [50, 70, 90, 130][index],
      health: [22, 31, 40, 58][index],
    });
    const smoked = productionVariants(
      profile,
      "(O)SmokedFish",
      "(O)139",
      quality,
    );
    assert(smoked.length);
    for (const value of smoked) {
      assert.equal(value.restoration.energy, [55, 77, 99, 143][index]);
      assert.equal(value.restoration.health, [24, 34, 44, 64][index]);
      if (quality === 1) {
        assert.equal(value.prices.fishing.ordinary[0][0], 187);
        assert.equal(value.prices.fishing.ordinary[1][2], 392);
      }
    }
  }
  const poison = productionVariants(profile, "(O)SmokedFish", "(O)128", 0);
  assert(poison.length);
  for (const value of poison) {
    assert.deepEqual(value.restoration, { energy: -100, health: 0 });
  }
  const cases = (id, machine, input) =>
    profile.branches
      .filter((branch) => branch.itemId === id && branch.machineId === machine)
      .flatMap((branch) =>
        branch.cases
          .filter((value) => value.input.itemId === input)
          .map((value) => ({ branch, value })),
      );
  for (const [input, quality, minCount] of [
    ["(O)174", 2, 1],
    ["(O)928", 2, 3],
  ]) {
    const rows = cases("(O)306", "(BC)24", input);
    assert(rows.length);
    for (const { value } of rows) {
      assert.equal(value.output.quality, quality);
      assert.equal(value.output.minCount, minCount);
      assert.equal(value.output.maxCount, minCount);
      assert.equal(value.time.minutes, 180);
    }
  }
  const ostrich = cases("(O)306", "(BC)24", "(O)289");
  assert.deepEqual(
    [...new Set(ostrich.map(({ value }) => value.input.quality))],
    qualities,
  );
  for (const { value } of ostrich) {
    assert.equal(value.output.quality, value.input.quality);
    assert.equal(value.output.minCount, 10);
    assert.equal(value.output.maxCount, 10);
  }
  const smokedCases = cases("(O)SmokedFish", "(BC)FishSmoker", "(O)139");
  assert(smokedCases.length);
  for (const { value } of smokedCases) {
    assert.equal(value.time.minutes, 50);
    assert.equal(value.output.quality, value.input.quality);
    assert(
      value.extraInputs.some(
        (extra) => extra.itemIds.includes("(O)382") && extra.count === 1,
      ),
    );
  }
  for (const [id, days] of [
    ["(O)348", [14, 28, 56]],
    ["(O)424", [4, 7, 14]],
  ]) {
    const aged = cases(id, "(BC)163", id).filter(
      ({ value }) => value.input.quality === 0,
    );
    for (const [index, quality] of [1, 2, 4].entries()) {
      const rows = aged.filter(({ value }) => value.output.quality === quality);
      assert(rows.length);
      for (const { value } of rows) {
        assert.equal(value.time.agingDays, days[index]);
      }
    }
  }
  const honey = profile.branches.filter(
    (branch) => branch.itemId === "(O)340" && branch.machineId === "(BC)10",
  );
  assert(honey.length);
  for (const branch of honey) {
    for (const value of branch.cases) {
      assert.equal(branch.inputRole, "nearby-flower");
      assert(value.input.count === null || value.input.count === 0);
      assert.equal(value.time.calendarDays, 4);
      assert.equal(value.time.minutes, null);
      assert.equal(value.output.quality, 0);
      assert.equal(value.extraInputs.length, 0);
    }
  }
  return {
    counts: { vanilla: 23, modded: 152 },
    values: evidence,
    mayonnaise: mayo,
    salmonSilver: { ordinary: 187, artisanAngler: 392 },
    poison: { energy: -100, health: 0 },
    caskWineDays: [14, 28, 56],
    caskCheeseDays: [4, 7, 14],
    honeyCalendarDays: 4,
  };
}

function sourceProfile(data, selected = []) {
  if (!selected.length) {
    return data.profiles.vanilla;
  }
  const source = data.profiles.modded;
  const allowed = new Set(["V", ...selected]);
  const supports = (values) => values.every((value) => allowed.has(value));
  const items = source.items.filter(
    (item) => allowed.has(item.contentPack) && supports(item.requires),
  );
  const itemIds = new Set(items.map((item) => item.id));
  const references = source.references.filter((item) =>
    allowed.has(item.contentPack),
  );
  const referenceIds = new Set([
    ...itemIds,
    ...references.map((item) => item.id),
  ]);
  const branches = source.branches
    .filter(
      (branch) => itemIds.has(branch.itemId) && supports(branch.contentPacks),
    )
    .map((branch) => ({
      ...branch,
      cases: branch.cases.filter((row) =>
        [row.input.itemId, row.input.preserve, row.output.preserve].every(
          (id) => id === null || referenceIds.has(id),
        ),
      ),
    }));
  const caseIds = new Set(
    branches.flatMap((branch) => branch.cases.map((row) => row.id)),
  );
  return {
    ...source,
    items,
    references,
    branches,
    variants: source.variants.filter(
      (value) =>
        itemIds.has(value.itemId) &&
        supports(value.contentPacks) &&
        (value.preserve === null || referenceIds.has(value.preserve)) &&
        (value.sourceKind === "reference" ||
          value.sourceCaseIds.some((id) => caseIds.has(id))),
    ),
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
  };
}
const itemById = (profile, id) => {
  const item = profile.items.find((item) => item.id === id);
  assert(item, id);
  return item;
};
const branchNode = (page, id) =>
  detail(page).locator("[data-artisan-branch-id=" + JSON.stringify(id) + "]");
const caseNode = (page, id) =>
  detail(page).locator("[data-artisan-case-id=" + JSON.stringify(id) + "]");
async function productionNotes(page, id) {
  const scope = branchNode(page, id);
  const toggle = scope.getByLabel(/展开生产说明|收起生产说明/);
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
  return scope.getByRole("region", { name: "生产说明", exact: true });
}
const productionInput = (page) =>
  detail(page).locator("[data-artisan-machine-id]");
const matchingInput = (branch, value, itemId, preserve, role) =>
  branch.inputRole === role &&
  value.input.itemId === itemId &&
  value.input.preserve === preserve;
async function selectInput(
  page,
  profile,
  itemId,
  inputItemId,
  quality = 0,
  preserve = null,
  role = "drop-in",
  machineId,
) {
  const itemBranches = profile.branches.filter(
    (branch) => branch.itemId === itemId,
  );
  const machines = [...new Set(itemBranches.map((branch) => branch.machineId))];
  const currentMachine = await productionInput(page).getAttribute(
    "data-artisan-machine-id",
  );
  const supportsInput = (id) =>
    itemBranches.some(
      (branch) =>
        branch.machineId === id &&
        branch.cases.some(
          (value) =>
            matchingInput(branch, value, inputItemId, preserve, role) &&
            value.input.quality === quality,
        ),
    );
  const targetMachine =
    machineId ??
    (supportsInput(currentMachine)
      ? currentMachine
      : machines.find(supportsInput));
  const branches = itemBranches.filter(
    (branch) => branch.machineId === targetMachine,
  );
  const options = new Map();
  assert(
    supportsInput(targetMachine),
    "Input and quality are supported by the selected device",
  );
  if (targetMachine !== currentMachine) {
    await choose(page, "切换加工设备", machines.indexOf(targetMachine));
  }
  for (const branch of branches) {
    for (const value of branch.cases) {
      const key = JSON.stringify([
        "artisan-input",
        branch.inputRole,
        value.input.itemId,
        value.input.preserve,
      ]);
      options.set(key, {
        role: branch.inputRole,
        itemId: value.input.itemId,
        preserve: value.input.preserve,
      });
    }
  }
  const ordered = [...options];
  const index = ordered.findIndex(
    ([, value]) =>
      value.role === role &&
      value.itemId === inputItemId &&
      value.preserve === preserve,
  );
  assert(
    index >= 0,
    `Missing native input ${itemId}: ${inputItemId} / ${preserve} / ${role}`,
  );
  const inputId = ordered[index][0];
  if (
    (await productionInput(page).getAttribute("data-artisan-input-id")) !==
    inputId
  ) {
    await choose(page, "切换投入原料", index);
  }
  const matches = branches.flatMap((branch) =>
    branch.cases
      .filter((value) =>
        matchingInput(branch, value, inputItemId, preserve, role),
      )
      .map((value) => ({ branch, value })),
  );
  const supported = [...qualities, null].filter((q) =>
    matches.some(({ value }) => value.input.quality === q),
  );
  assert(supported.includes(quality));
  const qualityPicker = productionInput(page).getByLabel("切换投入品质", {
    exact: true,
  });
  if (await qualityPicker.count()) {
    if (
      (await productionInput(page).getAttribute(
        "data-artisan-input-quality",
      )) !== String(quality)
    ) {
      await choose(page, "切换投入品质", supported.indexOf(quality));
    }
  } else {
    quality = supported[0];
  }
  const current = matches.filter(
    ({ value }) => value.input.quality === quality,
  );
  await page.waitForFunction(
    (expected) => {
      const actual = [...document.querySelectorAll("[data-artisan-case-id]")]
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.getAttribute("data-artisan-case-id"))
        .sort();
      return JSON.stringify(actual) === JSON.stringify([...expected].sort());
    },
    current.map(({ value }) => value.id),
  );
  assert.equal(
    await productionInput(page).getAttribute("data-artisan-machine-id"),
    targetMachine,
  );
  assert.equal(
    await productionInput(page).getAttribute("data-artisan-input-id"),
    inputId,
  );
  assert.equal(
    await productionInput(page).getAttribute("data-artisan-input-quality"),
    String(quality),
  );
  return current;
}
async function matrix(scope, values, states) {
  const table = scope.getByRole("table", {
    name: "售价与食用",
    exact: true,
  });
  await table.waitFor();
  for (let index = 0; index < 4; index++) {
    const name = ["普通品质", "银星品质", "金星品质", "铱星品质"][index];
    if (states) {
      assert.equal(
        await table
          .getByRole("columnheader", { name, exact: true })
          .getAttribute("data-production-availability"),
        states[index],
      );
    }
    for (const [metric, expected] of Object.entries(values[index])) {
      const cell = table.getByRole("cell", {
        name: name + metric + " " + expected + (metric === "售价" ? " g" : ""),
        exact: true,
      });
      await cell.waitFor();
      if (expected === "未核实") {
        assert.equal(await cell.innerText(), "-");
      }
    }
  }
}
const unproduced = {
  售价: "本方式不产",
  能量: "本方式不产",
  生命: "本方式不产",
};
async function baseMatrix(page, rows, result, outputQuality = 0) {
  const branch = rows[0]?.branch;
  assert(branch);
  const columns = qualities.map((quality) =>
    quality === outputQuality ? result : unproduced,
  );
  await matrix(
    branchNode(page, branch.id),
    columns,
    qualities.map((quality) =>
      quality === outputQuality ? "produced" : "not-produced",
    ),
  );
  return branch;
}
async function setSwitch(page, label, checked) {
  await setSettingsSwitch(page, "events", label, checked);
}
async function pin(page, item, checked = true) {
  await detail(page)
    .getByLabel(`${checked ? "置顶" : "取消置顶"}${item.name}`, { exact: true })
    .click();
  await detail(page)
    .getByLabel(`${checked ? "取消置顶" : "置顶"}${item.name}`, { exact: true })
    .waitFor();
}
async function shownIds(page) {
  return entries(page).evaluateAll((values) =>
    values.map((value) => value.getAttribute("data-artisan-id")),
  );
}

async function main() {
  let browser;
  let context;
  let page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const canonicalPath = path.join(
      root,
      ".build/mobile/inputs/current/data/artisan.json",
    );
    const carrierPath = path.join(product, h5DataPath("artisan.packed.json"));
    const canonical = read(canonicalPath);
    const carrier = read(carrierPath);
    const data = decodeCarrier(carrier);
    const catalogue = read(
      path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
    );
    assert.deepEqual(data, canonical);
    report.inputs = [
      path.join(product, "index.html"),
      carrierPath,
      canonicalPath,
    ].map((file) => ({
      path: path.relative(root, file).split(path.sep).join("/"),
      bytes: fs.statSync(file).size,
      modifiedAt: fs.statSync(file).mtime.toISOString(),
    }));
    if (refreshPreferences) {
      assert.deepEqual(report.inputs, preferenceRefreshInputs);
    }
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 25000 })}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    context = await browser.newContext({
      ...handset,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
    page = await context.newPage();
    await observe(page);
    await page.goto(report.url, { waitUntil: "networkidle" });
    await check(
      "artisan-built-carrier-independent-lossless-decode",
      async () => {
        const actual = await page.request.get(
          report.url + h5DataPath("artisan.packed.json"),
        );
        assert.equal(actual.status(), 200);
        assert.deepEqual(decodeCarrier(await actual.json()), canonical);
        assert(!fs.existsSync(path.join(product, h5DataPath("artisan.json"))));
        return {
          encoding: carrier.encoding,
          jsonBytes: carrier.jsonBytes,
          carrierBytes: fs.statSync(carrierPath).size,
          sameCompleteCanonical: true,
        };
      },
    );
    await check(
      "artisan-native-independent-price-recovery-counts-and-qualities",
      async () => nativeExpectations(data),
    );
    const vanilla = data.profiles.vanilla;
    const packs = catalogue.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const allMods = packs.map((pack) => pack.id);
    const juice = itemById(vanilla, "(O)350");
    const honey = itemById(vanilla, "(O)340");
    const mayo = itemById(vanilla, "(O)306");
    const smoke = itemById(vanilla, "(O)SmokedFish");
    const wine = itemById(vanilla, "(O)348");
    await check("artisan-audited-production-sources-and-prices", async () => {
      const profile = data.profiles.modded;
      await mods(page, packs, allMods);
      const sources = [];
      for (const [id, machine, probability] of [
        ["(O)Cornucopia_RoyalJelly", "蜂房", "3%"],
        ["(O)Cornucopia_Starmite", "小桶", "2%"],
      ]) {
        const item = itemById(profile, id);
        await reset(page);
        await search(page, id);
        assert.match(
          await row(page, id).locator("[data-artisan-summary]").innerText(),
          /副产物/,
        );
        await row(page, id)
          .getByLabel("查看" + item.name + "工匠物品详情", { exact: true })
          .click();
        const known = detail(page).getByLabel("副产物来源", { exact: true });
        await known.waitFor();
        assert((await known.innerText()).includes(probability));
        assert(await known.getByLabel("查看" + machine + "设备详情").count());
        sources.push(id);
      }
      const smoked = itemById(profile, "(O)Cornucopia_SmokedCheese");
      await openItem(page, smoked);
      const cases = await selectInput(
        page,
        profile,
        smoked.id,
        smoked.id,
        0,
        "(O)Cornucopia_NutCheese",
        "drop-in",
        "(BC)163",
      );
      const actualSilver = cases.find(
        ({ value }) => value.output.quality === 1,
      );
      assert(actualSilver);
      const scope = branchNode(page, actualSilver.branch.id);
      const silver = actualSilver.value.variantIds.map((id) =>
        profile.variants.find((row) => row.id === id),
      );
      assert.equal(silver.length, 14);
      const soybean = silver.findIndex(
        (row) => row.priceOrigin === "(O)Cornucopia_Soybeans",
      );
      assert(soybean >= 0);
      await choose(page, "银星品质产出结果", soybean);
      await scope
        .getByRole("cell", { name: "银星品质售价 912 g", exact: true })
        .waitFor();
      assert(!(await scope.innerText()).includes("适用条件尚未核实"));
      await mods(page, packs, []);
      return { sources, silverOrigins: silver.length, soybeanSilverPrice: 912 };
    });
    await check(
      "artisan-active-home-four-columns-and-complete-native-lists",
      async () => {
        await home(page);
        await visible(
          page.getByLabel("打开工匠物品图鉴", { exact: true }),
        ).waitFor();
        const geometry = await visible(
          page.getByRole("list", { name: "生产分类", exact: true }),
        )
          .getByRole("listitem")
          .evaluateAll((values) =>
            values.slice(0, 4).map((value) => {
              const r = value.getBoundingClientRect();
              return { x: r.x, y: r.y, width: r.width };
            }),
          );
        assert.equal(geometry.length, 4);
        assert(
          geometry.every((value) => Math.abs(value.y - geometry[0].y) < 1),
        );
        await openList(page);
        await waitIds(
          page,
          vanilla.items.map((item) => item.id),
        );
        assert.equal(await entries(page).count(), 23);
        await mods(page, packs, allMods);
        await reset(page);
        await visible(
          page.getByText("共 152 条结果", { exact: true }),
        ).waitFor();
        assert.equal(await entries(page).count(), 36);
        await waitIds(
          page,
          data.profiles.modded.items.map((item) => item.id),
        );
        assert.equal(await entries(page).count(), 152);
        await row(page, "(O)350").locator("img").first().waitFor();
        await row(page, "(O)350")
          .locator("img")
          .first()
          .evaluate((img) => img.decode());
        assert(
          (await row(page, "(O)350")
            .locator("img")
            .first()
            .evaluate((img) => img.naturalWidth)) > 0,
        );
        await mods(page, packs, []);
        await reset(page);
        return {
          geometry,
          vanilla: 23,
          modded: 152,
          initialModRows: 36,
          actualNativeImageDecoded: true,
        };
      },
    );
    await check(
      "artisan-real-search-source-device-and-price-sorting",
      async () => {
        await reset(page);
        for (const query of [juice.id, juice.en, juice.name]) {
          assert(query);
          await search(page, query);
          await waitIds(
            page,
            vanilla.items
              .filter((item) =>
                [item.id, item.en, item.name].some((text) =>
                  text
                    ?.toLocaleLowerCase("zh-CN")
                    .includes(query.toLocaleLowerCase("zh-CN")),
                ),
              )
              .map((item) => item.id),
          );
          assert((await shownIds(page)).includes(juice.id));
        }
        await search(page, "__没有这件工匠物品__");
        await waitIds(page, []);
        await visible(
          page.getByText("没有符合条件的工匠物品", { exact: true }),
        ).waitFor();
        await search(page, "");
        const summary = (id) => row(page, id).locator("[data-artisan-summary]");
        assert.equal(
          await summary("(O)428").innerText(),
          "由湿透的报纸经回收机制成，或由动物毛经织布机制成。",
        );
        assert.match(
          await summary("(O)SmokedFish").innerText(),
          /煤炭.*熏鱼机/,
        );
        assert.match(
          await summary("(O)340").innerText(),
          /由蜂房产出.*附近的花/,
        );
        assert.match(await summary("(O)348").innerText(), /小桶.*木桶/);
        const devices = [
          ...new Set(vanilla.branches.map((branch) => branch.machineId)),
        ];
        const kegIndex = devices.indexOf("(BC)12");
        assert(kegIndex >= 0);
        await choose(page, "工匠物品设备筛选", kegIndex + 1);
        await waitIds(page, [
          ...new Set(
            vanilla.branches
              .filter((branch) => branch.machineId === "(BC)12")
              .map((branch) => branch.itemId),
          ),
        ]);
        assertNoStoredQueries(await stored(page));
        assert.match(
          await visible(
            page.getByLabel("工匠物品设备筛选", { exact: true }),
          ).innerText(),
          /小桶/,
        );
        assert(!/木桶/.test(await summary("(O)348").innerText()));
        await choose(page, "工匠物品设备筛选", 0);
        const ranges = new Map();
        for (const item of vanilla.items) {
          const all = vanilla.variants.filter(
            (value) => value.itemId === item.id,
          );
          const production = all.some(
            (value) => value.sourceKind === "production",
          );
          const values = all
            .filter(
              (value) =>
                (value.sourceKind === "production") === production &&
                baseline(value.when),
            )
            .map((value) =>
              value.prices.fishing
                ? value.prices.fishing.ordinary[0][0]
                : value.prices.farming.none,
            )
            .filter((value) => value !== null);
          ranges.set(
            item.id,
            values.length ? [Math.min(...values), Math.max(...values)] : null,
          );
        }
        assert.equal(await page.getByLabel(/工匠物品结果排序/).count(), 0);
        const expected = [...vanilla.items]
          .sort((a, b) => {
            const av = ranges.get(a.id)?.[1] ?? -Infinity;
            const bv = ranges.get(b.id)?.[1] ?? -Infinity;
            return (
              bv - av ||
              a.name.localeCompare(b.name, "zh-CN") ||
              a.id.localeCompare(b.id)
            );
          })
          .map((item) => item.id);
        await waitIds(page, expected);
        assert.deepEqual(await shownIds(page), expected);
        await mods(page, packs, allMods);
        await reset(page);
        const modded = sourceProfile(data, allMods);
        const owners = new Set(modded.items.map((item) => item.contentPack));
        const amIndex = modded.contentPacks
          .filter(({ id }) => owners.has(id))
          .findIndex((pack) => pack.id === "AM");
        assert(amIndex >= 0);
        await choose(page, "工匠物品内容来源", amIndex + 1);
        await waitIds(
          page,
          modded.items
            .filter((item) => item.contentPack === "AM")
            .map((item) => item.id),
        );
        await mods(page, packs, []);
        await reset(page);
        await openItem(page, juice);
        const unknownInputs = await selectInput(
          page,
          vanilla,
          juice.id,
          null,
          null,
          null,
          "unknown",
        );
        assert(unknownInputs.length);
        const unknownText = await productionInput(page).innerText();
        assert(unknownText.includes("原料尚未核实"));
        assert(!/每批投入\s*无(?:\s|$)/.test(unknownText));
        await matrix(
          branchNode(page, unknownInputs[0].branch.id),
          qualities.map(() => ({
            售价: "未核实",
            能量: "未核实",
            生命: "未核实",
          })),
          ["unknown", "unknown", "unknown", "unknown"],
        );
        await reset(page);
        return {
          nativeNameEnglishAndIdSearch: true,
          unknownSearchEmpty: true,
          nativeKegFilter: true,
          fixedDescendingPrice: true,
          unknownPriceRows: [...ranges.values()].filter(
            (value) => value === null,
          ).length,
          sourceOwnerFilter: "AM",
          actualUnknownInputBranches: unknownInputs.length,
        };
      },
    );
    await check(
      "artisan-juice-real-flavor-change-native-recovery-and-reference-link",
      async () => {
        await openItem(page, juice);
        for (const [input, price, energy, health] of [
          ["(O)24", 78, 50, 22],
          ["(O)276", 720, 320, 144],
        ]) {
          const rows = await selectInput(page, vanilla, juice.id, input);
          await baseMatrix(page, rows, {
            售价: price,
            能量: energy,
            生命: health,
          });
          for (const { value } of rows) {
            assert(
              (await caseNode(page, value.id).innerText()).includes(
                "6,000 游戏分钟",
              ),
            );
          }
        }
        const rows = await selectInput(page, vanilla, juice.id, "(O)24");
        const source = vanilla.references.find((item) => item.id === "(O)24");
        assert(source);
        const inputLink = productionInput(page)
          .getByLabel(`查看原料${source.name}详情`, { exact: true })
          .first();
        const inlineAmount = await inputLink.evaluate((element) => {
          const sibling = element.nextElementSibling;
          if (!sibling) {
            return false;
          }
          const name = element.getBoundingClientRect();
          const amount = sibling.getBoundingClientRect();
          return (
            sibling.textContent.includes("× 1") &&
            amount.left >= name.right &&
            amount.top < name.bottom &&
            amount.bottom > name.top
          );
        });
        assert(inlineAmount, "Quantity is on the same line as the ingredient");
        assert.match(
          await productionInput(page).innerText(),
          /投入品质不影响产物品质/,
        );
        assert.equal(
          await detail(page)
            .getByLabel("切换投入品质", { exact: true })
            .count(),
          0,
        );
        await inputLink.click();
        await visible(page.getByLabel("生长季节", { exact: true })).waitFor();
        assert.equal(route(page), "/crop/pages/crop/index");
        assert.equal(
          new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
          "24",
        );
        await back(page);
        await baseMatrix(page, rows, { 售价: 78, 能量: 50, 生命: 22 });
        await readonly(page);
        return {
          parsnip: { price: 78, energy: 50, health: 22 },
          pumpkin: { price: 720, energy: 320, health: 144 },
          cropReference: "(O)24",
          restoredSelectedFlavor: true,
        };
      },
    );
    await check(
      "artisan-result-first-hierarchy-cloth-description-and-local-disclosures",
      async () => {
        const cloth = itemById(vanilla, "(O)428");
        await openItem(page, cloth);
        const rows = await selectInput(page, vanilla, cloth.id, "(O)172", 0);
        const active = branchNode(page, rows[0].branch.id);
        const before = await stored(page);
        const summary = active.getByRole("group", {
          name: "生产结果",
          exact: true,
        });
        await summary.first().waitFor();
        assert.equal(
          await summary.count(),
          rows.filter(({ branch }) => branch.id === rows[0].branch.id).length,
        );
        const descriptions = detail(page).getByText(cloth.description, {
          exact: true,
        });
        assert.equal(await descriptions.count(), 1);
        assert.equal(
          await detail(page).locator("[data-artisan-result-id]").count(),
          0,
        );
        const toggle = active.getByLabel("展开生产说明", {
          exact: true,
        });
        assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        assert.equal(
          await active.getByText("售价公式", { exact: true }).count(),
          0,
        );
        const order = await active.evaluate((element) => {
          const result = element.querySelector('[role="table"]');
          const control = element.querySelector('[aria-label="展开生产说明"]');
          return (
            !!result &&
            !!control &&
            !!(
              result.compareDocumentPosition(control) &
              Node.DOCUMENT_POSITION_FOLLOWING
            )
          );
        });
        assert(order, "Sale and food values precede optional production rules");
        const notes = await productionNotes(page, rows[0].branch.id);
        for (const { branch, value } of rows.filter(
          ({ branch }) => branch.id === rows[0].branch.id,
        )) {
          const note = notes.locator(
            "[data-artisan-case-notes-id=" + JSON.stringify(value.id) + "]",
          );
          if (value.formulaText) {
            assert((await note.innerText()).includes(value.formulaText));
          }
          for (const condition of value.conditions) {
            assert((await note.innerText()).includes(condition));
          }
          assert.equal(branch.machineId, rows[0].branch.machineId);
        }
        await active
          .getByLabel("收起生产说明", {
            exact: true,
          })
          .click();
        assert.equal(await notes.count(), 0);
        const source = detail(page)
          .getByText("资料信息", { exact: true })
          .locator("xpath=ancestor::taro-button-core[1]");
        assert.equal(await source.getAttribute("aria-expanded"), "false");
        await source.click();
        await detail(page)
          .getByText("原生 ID · " + cloth.id, {
            exact: true,
          })
          .waitFor();
        await source.click();
        assert.deepEqual(await stored(page), before);
        await readonly(page);
        return {
          viewport: handset.viewport,
          clothDescriptionShownOnce: true,
          productionFactsGrouped: true,
          pricesBeforeOptionalRules: true,
          currentRulesRetained: rows.map(({ value }) => value.id),
          disclosuresDoNotWriteGlobalPreferences: true,
        };
      },
    );
    await check(
      "artisan-honey-wild-flower-environment-calendar-and-inedibility",
      async () => {
        await openItem(page, honey);
        for (const [input, price] of [
          [null, 100],
          ["(O)595", 680],
        ]) {
          const rows = await selectInput(
            page,
            vanilla,
            honey.id,
            input,
            null,
            null,
            "nearby-flower",
          );
          await baseMatrix(page, rows, {
            售价: price,
            能量: "不可食用",
            生命: "不可食用",
          });
          const text = await caseNode(page, rows[0].value.id).innerText();
          assert(
            (await productionInput(page).innerText()).includes("环境，不消耗"),
          );
          assert(text.includes("4 日历日"));
          const notes = await productionNotes(page, rows[0].branch.id);
          assert((await notes.innerText()).includes("收取时"));
          assert(!text.includes("6,100"));
          assert.equal(
            await productionInput(page)
              .getByText("每批投入", { exact: true })
              .count(),
            0,
          );
        }
        return {
          wild: 100,
          fairyRose: 680,
          onlyNormal: true,
          inedible: true,
          noConsumedFlower: true,
          calendarDays: 4,
          recalculatesOnCollect: true,
        };
      },
    );
    await check(
      "artisan-mayonnaise-large-golden-ostrich-quantity-and-quality",
      async () => {
        await openItem(page, mayo);
        for (const [
          input,
          inputQuality,
          outputQuality,
          count,
          price,
          energy,
          health,
        ] of [
          ["(O)174", 0, 2, 1, 285, 90, 40],
          ["(O)928", 4, 2, 3, 285, 90, 40],
          ["(O)289", 0, 0, 10, 190, 50, 22],
          ["(O)289", 1, 1, 10, 237, 70, 31],
          ["(O)289", 2, 2, 10, 285, 90, 40],
          ["(O)289", 4, 4, 10, 380, 130, 58],
        ]) {
          const rows = await selectInput(
            page,
            vanilla,
            mayo.id,
            input,
            inputQuality,
          );
          await baseMatrix(
            page,
            rows,
            { 售价: price, 能量: energy, 生命: health },
            outputQuality,
          );
          const text = await caseNode(page, rows[0].value.id).innerText();
          assert.equal(
            await productionInput(page)
              .getByLabel("切换投入品质", { exact: true })
              .count(),
            input === "(O)289" ? 1 : 0,
          );
          assert(new RegExp("每批产量\\s*" + count + " 个").test(text), text);
          assert(text.includes("180 游戏分钟"));
        }
        return {
          large: { count: 1, outputQuality: 2 },
          golden: { count: 3, outputQuality: 2 },
          ostrich: { count: 10, copies: [0, 1, 2, 4] },
          realFourQualityRecovery: true,
        };
      },
    );
    await check(
      "artisan-smoked-salmon-fuel-poison-and-global-professions",
      async () => {
        await openItem(page, smoke);
        let rows = await selectInput(page, vanilla, smoke.id, "(O)139", 1);
        await baseMatrix(page, rows, { 售价: 187, 能量: 77, 生命: 34 }, 1);
        let text = await caseNode(page, rows[0].value.id).innerText();
        assert(text.includes("50 游戏分钟"));
        const coal = vanilla.references.find((item) => item.id === "(O)382");
        assert(coal);
        assert(text.includes(coal.name));
        assert(text.includes("× 1"));
        rows = await selectInput(page, vanilla, smoke.id, "(O)128", 0);
        await baseMatrix(page, rows, { 售价: 400, 能量: -100, 生命: 0 });
        await my(page);
        await choose(page, "耕种5级职业", 2);
        await choose(page, "耕种10级职业", 1);
        await choose(page, "钓鱼5级职业", 1);
        await choose(page, "钓鱼10级职业", 1);
        await openItem(page, smoke);
        rows = await selectInput(page, vanilla, smoke.id, "(O)139", 1);
        await baseMatrix(page, rows, { 售价: 392, 能量: 77, 生命: 34 }, 1);
        await branchNode(page, rows[0].branch.id)
          .getByLabel("工匠：已选择", { exact: true })
          .waitFor();
        await branchNode(page, rows[0].branch.id)
          .getByLabel("垂钓者：已选择", { exact: true })
          .waitFor();
        await readonly(page);
        await my(page);
        await choose(page, "耕种5级职业", 0);
        await choose(page, "钓鱼5级职业", 0);
        return {
          salmonSilver: 187,
          artisanAnglerSilver: 392,
          coalCount: 1,
          gameMinutes: 50,
          unchangedRecovery: [77, 34],
          poison: [-100, 0],
          myOnly: true,
        };
      },
    );
    await check(
      "artisan-native-cask-wine-and-cheese-quality-days",
      async () => {
        for (const [item, preserve, expected] of [
          [wine, "(O)454", [14, 28, 56]],
          [itemById(vanilla, "(O)424"), null, [4, 7, 14]],
        ]) {
          await openItem(page, item);
          const rows = (
            await selectInput(page, vanilla, item.id, item.id, 0, preserve)
          ).filter(({ branch }) => branch.machineId === "(BC)163");
          assert.equal(rows.length, 3);
          for (const [index, quality] of [1, 2, 4].entries()) {
            const found = rows.find(
              ({ value }) => value.output.quality === quality,
            );
            assert(found);
            assert(
              (await caseNode(page, found.value.id).innerText()).includes(
                `熟成 ${expected[index]} 日历日`,
              ),
            );
          }
          const notes = await productionNotes(page, rows[0].branch.id);
          assert((await notes.innerText()).includes("地窖"));
          await readonly(page);
        }
        await mods(page, packs, ["AM"]);
        const am = sourceProfile(data, ["AM"]);
        await openItem(page, itemById(am, juice.id));
        for (const id of ["(BC)12", "(BC)Cornucopia_Juicer", "(BC)12"]) {
          const rows = await selectInput(
            page,
            am,
            juice.id,
            "(O)24",
            0,
            null,
            "drop-in",
            id,
          );
          assert(rows.every(({ branch }) => branch.machineId === id));
          assert.equal(
            await detail(page).locator("[data-artisan-machine-id]").count(),
            1,
          );
          assert.equal(
            await productionInput(page)
              .getByLabel("切换加工设备", { exact: true })
              .count(),
            1,
          );
          assert.equal(
            await productionInput(page)
              .getByLabel("切换投入品质", { exact: true })
              .count(),
            0,
          );
          await baseMatrix(page, rows, { 售价: 78, 能量: 50, 生命: 22 });
        }
        await mods(page, packs, []);
        return {
          wine: [14, 28, 56],
          cheese: [4, 7, 14],
          nativeOutputIdentitiesUnchanged: true,
          cellarConditionRetained: true,
          juiceParsnipSwitch: ["(BC)12", "(BC)Cornucopia_Juicer", "(BC)12"],
        };
      },
    );
    await check("artisan-finished-flavor-and-quality-buff-card", async () => {
      await openItem(page, wine);
      const rows = await selectInput(
        page,
        vanilla,
        wine.id,
        "(O)268",
        0,
        null,
        "drop-in",
        "(BC)12",
      );
      assert.match(
        await productionInput(page).innerText(),
        /每批投入\s*(?:切换 ⌄\s*)?杨桃\s*× 1\s*成品风味\s*杨桃果酒/,
      );
      assert.equal(
        await branchNode(page, rows[0].branch.id)
          .getByText("杨桃果酒", { exact: true })
          .count(),
        0,
      );
      assert.equal(
        await detail(page)
          .getByText(/未产出仅指当前分支/)
          .count(),
        0,
      );
      await selectInput(
        page,
        vanilla,
        wine.id,
        wine.id,
        0,
        "(O)268",
        "drop-in",
        "(BC)163",
      );
      const constant = detail(page).getByRole("region", {
        name: "食用增益",
        exact: true,
      });
      assert.match(await constant.innerText(), /品质不影响增益效果/);
      assert.equal(await constant.locator("taro-button-core").count(), 0);
      await mods(page, packs, ["SNS"]);
      const sns = sourceProfile(data, ["SNS"]);
      const gingerBeer = itemById(sns, "(O)DN.SnS_blueberrygingerbeer");
      await openItem(page, gingerBeer);
      await selectInput(
        page,
        sns,
        gingerBeer.id,
        "(O)258",
        0,
        null,
        "drop-in",
        "(BC)DN.SnS_oldfashionedfermenter",
      );
      const effects = detail(page).getByRole("region", {
        name: "食用增益",
        exact: true,
      });
      const options = effects.getByRole("group", {
        name: "成品品质增益",
        exact: true,
      });
      const tabs = options.locator("taro-button-core");
      assert.deepEqual(
        await tabs.allTextContents(),
        ["普通", "银星", "金星", "铱星"],
        await effects.innerText(),
      );
      assert.match(await effects.innerText(), /3 分 30 秒/);
      await tabs.filter({ hasText: "银星" }).click();
      assert.match(await effects.innerText(), /5 分 15 秒/);
      await mods(page, packs, []);
      return { starfruitWine: true, constantBuff: true, varyingBuff: true };
    });
    await check(
      "artisan-sve-events-current-player-implication-and-ordered-values",
      async () => {
        await mods(page, packs, ["SVE"]);
        const sve = sourceProfile(data, ["SVE"]);
        await my(page);
        await setSwitch(page, "摩根畜产品奖励（当前玩家）", true);
        let prefs = await stored(page);
        assert.equal(prefs.artisanEvents.morganAnimalGoods, true);
        assert.equal(prefs.artisanEvents.morganAnimalGoodsCurrent, true);
        await setSwitch(page, "摩根畜产品奖励（任意玩家）", false);
        prefs = await stored(page);
        assert.equal(prefs.artisanEvents.morganAnimalGoods, false);
        assert.equal(prefs.artisanEvents.morganAnimalGoodsCurrent, false);
        await setSwitch(page, "摩根畜产品奖励（当前玩家）", true);
        const cheese = itemById(sve, "(O)424");
        await openItem(page, cheese);
        let rows = await selectInput(page, sve, cheese.id, "(O)184", 0);
        await baseMatrix(page, rows, { 售价: 253 });
        await my(page);
        await setSwitch(page, "玛妮奶酪奖励", true);
        await openItem(page, cheese);
        rows = await selectInput(page, sve, cheese.id, "(O)184", 0);
        await baseMatrix(page, rows, { 售价: 276, 能量: 250, 生命: 112 });
        assert((await detail(page).innerText()).includes("奶酪圈"));
        await my(page);
        await setSwitch(page, "苏珊加工奖励", true);
        const beer = itemById(sve, "(O)346");
        await openItem(page, beer);
        rows = await selectInput(page, sve, beer.id, "(O)262", 0);
        await baseMatrix(page, rows, { 售价: 300 });
        await readonly(page);
        await my(page);
        await setSwitch(page, "苏珊加工奖励", false);
        await openItem(page, beer);
        rows = await selectInput(page, sve, beer.id, "(O)262", 0);
        await baseMatrix(page, rows, { 售价: 200 });
        await my(page);
        await setSwitch(page, "摩根畜产品奖励（任意玩家）", false);
        await setSwitch(page, "玛妮奶酪奖励", false);
        await mods(page, packs, []);
        return {
          currentPlayerImpliesAny: true,
          clearingAnyClearsCurrent: true,
          morganCheese: 253,
          marnieOverridesCheese: { price: 276, energy: 250, health: 112 },
          susanBeer: [200, 300],
          myOnly: true,
        };
      },
    );
    await check(
      "artisan-rsv-smoked-price-rivera-and-profession-composition",
      async () => {
        await mods(page, packs, ["RSV"]);
        const rsv = sourceProfile(data, ["RSV"]);
        const sturgeon = "(O)Rafseazz.RSVCP_Bladetail_Sturgeon";
        const values = productionVariants(
          data.profiles.modded,
          smoke.id,
          sturgeon,
          0,
        );
        assert(values.length);
        for (const value of values) {
          assert.equal(value.prices.fishing.ordinary[0][0], 250);
          assert.equal(value.prices.fishing.ordinary[1][2], 525);
          assert.equal(value.prices.fishing.rivera[0][0], 375);
          assert.equal(value.prices.fishing.rivera[1][2], 787);
        }
        await openItem(page, itemById(rsv, smoke.id));
        let rows = await selectInput(page, rsv, smoke.id, sturgeon, 0);
        await baseMatrix(page, rows, { 售价: 250 });
        await my(page);
        await setSwitch(page, "里维拉鱼价事件", true);
        await openItem(page, itemById(rsv, smoke.id));
        rows = await selectInput(page, rsv, smoke.id, sturgeon, 0);
        await baseMatrix(page, rows, { 售价: 375 });
        await my(page);
        await choose(page, "耕种5级职业", 2);
        await choose(page, "耕种10级职业", 1);
        await choose(page, "钓鱼5级职业", 1);
        await choose(page, "钓鱼10级职业", 1);
        await openItem(page, itemById(rsv, smoke.id));
        rows = await selectInput(page, rsv, smoke.id, sturgeon, 0);
        await baseMatrix(page, rows, { 售价: 787 });
        await my(page);
        await setSwitch(page, "里维拉鱼价事件", false);
        await openItem(page, itemById(rsv, smoke.id));
        rows = await selectInput(page, rsv, smoke.id, sturgeon, 0);
        await baseMatrix(page, rows, { 售价: 525 });
        await my(page);
        await choose(page, "耕种5级职业", 0);
        await choose(page, "钓鱼5级职业", 0);
        await mods(page, packs, []);
        return {
          inputId: sturgeon,
          nativeBase: 125,
          normalSmoked: 250,
          artisanAngler: 525,
          rivera: 375,
          riveraArtisanAngler: 787,
        };
      },
    );
    await check(
      "artisan-individual-mod-projection-rule-providers-and-hidden-pins",
      async () => {
        const evidence = [];
        let pinnedItem;
        for (const pack of packs) {
          await mods(page, packs, [pack.id]);
          await reset(page);
          const projected = sourceProfile(data, [pack.id]);
          await waitIds(
            page,
            projected.items.map((item) => item.id),
          );
          evidence.push({
            selected: pack.id,
            visibleItems: projected.items.length,
          });
          if (pack.id === "AM") {
            pinnedItem = projected.items.find(
              (item) => item.contentPack === "AM",
            );
            assert(pinnedItem);
            await openItem(page, pinnedItem);
            await pin(page, pinnedItem);
          }
        }
        assert(pinnedItem);
        await mods(page, packs, []);
        await reset(page);
        assert.equal(await row(page, pinnedItem.id).count(), 0);
        assert((await stored(page)).pinnedIds.includes(pinnedItem.id));
        await mods(page, packs, ["AM"]);
        await reset(page);
        await visible(
          page.getByRole("list", { name: "置顶工匠物品", exact: true }),
        )
          .locator("[data-artisan-id=" + JSON.stringify(pinnedItem.id) + "]")
          .waitFor();
        assert.equal(await row(page, pinnedItem.id).count(), 1);
        await mods(page, packs, allMods);
        const complete = sourceProfile(data, allMods);
        const referenceOwners = new Map(
          complete.references.map((item) => [item.id, item.contentPack]),
        );
        const outputOwners = new Map(
          complete.items.map((item) => [item.id, item.contentPack]),
        );
        const witness = complete.branches.flatMap((branch) =>
          branch.contentPacks.includes("AM") &&
          outputOwners.get(branch.itemId) === "V"
            ? branch.cases
                .filter(
                  (value) =>
                    value.input.itemId !== null &&
                    referenceOwners.get(value.input.itemId) === "V" &&
                    [value.input.preserve, value.output.preserve].every(
                      (id) => id === null || referenceOwners.get(id) === "V",
                    ) &&
                    value.extraInputs.every((extra) =>
                      extra.itemIds.every(
                        (id) => referenceOwners.get(id) === "V",
                      ),
                    ),
                )
                .map((value) => ({ branch, value }))
            : [],
        )[0];
        assert(
          witness,
          "Actual source contains a Mod-provided device/rule for a native input and output",
        );
        await openItem(page, itemById(complete, witness.branch.itemId));
        await selectInput(
          page,
          complete,
          witness.branch.itemId,
          witness.value.input.itemId,
          witness.value.input.quality,
          witness.value.input.preserve,
          witness.branch.inputRole,
          witness.branch.machineId,
        );
        await branchNode(page, witness.branch.id).waitFor();
        await mods(
          page,
          packs,
          allMods.filter((id) => id !== "AM"),
        );
        const without = sourceProfile(
          data,
          allMods.filter((id) => id !== "AM"),
        );
        assert(
          !without.branches.some((branch) => branch.id === witness.branch.id),
        );
        await openItem(page, itemById(without, witness.branch.itemId));
        assert.equal(await branchNode(page, witness.branch.id).count(), 0);
        await mods(page, packs, []);
        await reset(page);
        return {
          individualMods: evidence,
          sharedNativePin: pinnedItem.id,
          hiddenPinRetained: true,
          providerWitness: {
            branchId: witness.branch.id,
            inputId: witness.value.input.itemId,
            outputId: witness.branch.itemId,
          },
          nativeInputOutputDoesNotEraseDeviceDependency: true,
        };
      },
    );
    await check(preferencesCheck, async () => {
      const fishData = read(
        path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
      );
      const cropData = read(path.join(product, h5DataPath("crops.json")));
      const forageData = read(path.join(product, h5DataPath("forage.json")));
      const equipmentData = read(
        path.join(product, h5DataPath("equipment.json")),
      );
      const crop = cropData.profiles.vanilla.crops.find(
        (item) => item.id === "24",
      );
      const seed = crop.plantings[0].seed;
      const fish = fishData.profiles.vanilla.fish.find(
        (item) => item.id === "139",
      );
      const forage = forageData.profiles.vanilla.items.find(
        (item) => item.id === "16",
      );
      const equipment = equipmentData.profiles.vanilla.items.find(
        (item) => item.id === "(W)65",
      );
      const pins = [];
      for (const [category, label, item, id] of [
        ["鱼类", "搜索鱼类", fish, "(O)139"],
        ["作物", "搜索作物", crop, "(O)24"],
        ["种子", "搜索种子", seed, "(O)" + seed.id],
        ["采集品", "搜索采集品", forage, "(O)16"],
        ["装备", "搜索装备", equipment, equipment.id],
      ]) {
        await home(page);
        await visible(
          page.getByLabel(`打开${category}图鉴`, { exact: true }),
        ).click();
        await visible(page.getByLabel(label, { exact: true })).waitFor();
        await inputFor(page, label).fill(item.name);
        const current = visible(
          page.getByRole("listitem").filter({
            has: page.getByLabel(`置顶${item.name}`, { exact: true }),
          }),
        );
        await current.getByLabel(`置顶${item.name}`, { exact: true }).click();
        await visible(
          page.getByLabel(`取消置顶${item.name}`, { exact: true }),
        ).waitFor();
        pins.push(id);
      }
      await home(page);
      await visible(page.getByLabel("打开饰品图鉴", { exact: true })).click();
      await inputFor(page, "搜索饰品").fill("Fairy Box");
      await openItem(page, honey);
      await pin(page, honey);
      pins.push(honey.id);
      await my(page);
      await setSwitch(page, "摩根畜产品奖励（当前玩家）", true);
      await reset(page);
      const otherQueries = await stored(page);
      await search(page, "Honey");
      const before = await stored(page);
      assert.equal(before.schemaVersion, 19);
      assertNoStoredQueries(before);
      assert.equal(await inputFor(page, "搜索工匠物品").inputValue(), "Honey");
      assert.equal(await page.getByLabel(/工匠物品结果排序/).count(), 0);
      assertNoStoredQueries(otherQueries);
      assert.deepEqual(before, otherQueries);
      assert.equal(before.artisanEvents.morganAnimalGoodsCurrent, true);
      assert.equal(before.artisanEvents.morganAnimalGoods, true);
      for (const id of pins) {
        assert(before.pinnedIds.includes(id), `UI writer lost ${id}`);
      }
      await page.reload({ waitUntil: "networkidle" });
      await row(page, honey.id).waitFor();
      let after = await stored(page);
      for (const key of [
        "schemaVersion",
        "plantingSettings",
        "processingWaySelections",
        "dryingRackIndoors",
        "selectedMods",
        "pinnedIds",
        "professions",
        "rivera",
        "bearKnowledge",
        "artifactBook",
        "artisanEvents",
      ]) {
        assert.deepEqual(
          after[key],
          before[key],
          `Cold current writer changed ${key}`,
        );
      }
      assertNoStoredQueries(after);
      assert.equal(await inputFor(page, "搜索工匠物品").inputValue(), "");
      // Other domain pins survive the cold artisan route before loading their catalogues.
      for (const id of pins) {
        assert(after.pinnedIds.includes(id));
      }
      for (const [category, label] of [
        ["作物", "搜索作物"],
        ["采集品", "搜索采集品"],
        ["装备", "搜索装备"],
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
      await openItem(page, honey);
      await readonly(page);
      await my(page);
      await setSwitch(page, "摩根畜产品奖励（任意玩家）", false);
      await reset(page);
      return {
        currentSchema: before.schemaVersion,
        actualUIWrittenPins: before.pinnedIds,
        transientSearch: "Honey",
        queryFieldsAbsentFromStorage: true,
        coldSearchCleared: true,
        coldBeforeAndAfterAllFiveSourcesPreservesPins: true,
        legalMorganScopePersisted: true,
      };
    });
    await check(
      "artisan-cold-qualified-detail-default-honey-and-unknown-identity",
      async () => {
        const cold = await browser.newContext({
          ...handset,
        });
        try {
          const p = await cold.newPage();
          await observe(p);
          await p.goto(
            report.url +
              "#/artisan/pages/item/index?id=" +
              encodeURIComponent(honey.id),
            { waitUntil: "networkidle" },
          );
          await detail(p).waitFor();
          assert.equal(
            await detail(p).getAttribute("data-artisan-id"),
            honey.id,
          );
          const native = vanilla.branches.find(
            (branch) =>
              branch.itemId === honey.id && branch.machineId === "(BC)10",
          );
          assert(native);
          const wild = native.cases.find(
            (value) => value.input.itemId === null,
          );
          assert(wild);
          await caseNode(p, wild.id).waitFor();
          await matrix(
            branchNode(p, native.id),
            [
              { 售价: 100, 能量: "不可食用", 生命: "不可食用" },
              unproduced,
              unproduced,
              unproduced,
            ],
            ["produced", "not-produced", "not-produced", "not-produced"],
          );
          await readonly(p);
          await p.goto(
            report.url +
              "#/artisan/pages/item/index?id=" +
              encodeURIComponent("(O)__not-a-native-item__"),
            { waitUntil: "networkidle" },
          );
          await visible(
            p.getByText("当前资料中没有这件工匠物品", { exact: true }),
          ).waitFor();
          assert.equal(await detail(p).count(), 0);
        } finally {
          await cold.close();
        }
        return {
          qualifiedId: honey.id,
          coldDefaultIsNativeWildBeeHouse: true,
          unknownDoesNotSelectAnotherItem: true,
        };
      },
    );
    await check(
      "artisan-http-503-isolated-loader-visible-retry-and-recovery",
      async () => {
        const failed = await browser.newContext({
          ...handset,
        });
        let attempts = 0;
        try {
          const p = await failed.newPage();
          await observe(p, true);
          await p.route(
            `**${h5DataRequest("artisan.packed.json")}`,
            async (request) => {
              attempts++;
              if (attempts === 1) {
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned artisan carrier failure",
                });
              } else {
                await request.continue();
              }
            },
          );
          await p.goto(report.url, { waitUntil: "networkidle" });
          await openList(p);
          await visible(
            p.getByText("工匠物品加载失败", { exact: true }),
          ).waitFor();
          assert.equal(attempts, 1);
          await home(p);
          await visible(p.getByLabel("打开鱼类图鉴", { exact: true })).click();
          await visible(p.getByLabel("搜索鱼类", { exact: true })).waitFor();
          await my(p);
          await openList(p);
          assert.equal(attempts, 1);
          await visible(p.getByText("重新加载", { exact: true })).click();
          await waitIds(
            p,
            vanilla.items.map((item) => item.id),
          );
          assert.equal(attempts, 2);
          await openItem(p, juice);
          await detail(p).waitFor();
          assert.equal(attempts, 2);
        } finally {
          await failed.close();
        }
        report.expectedFailures.push({
          path: h5DataRequest("artisan.packed.json"),
          status: 503,
          attempts,
          recovered: true,
        });
        return {
          attempts,
          fishAndMyAvailable: true,
          noImplicitRetryLoop: true,
          recoveredListAndSharedDetail: true,
        };
      },
    );
    await check(
      "artisan-corrupt-gzip-isolated-error-and-fresh-retry",
      async () => {
        const failed = await browser.newContext({
          ...handset,
        });
        let attempts = 0;
        try {
          const p = await failed.newPage();
          await observe(p);
          await p.route(
            `**${h5DataRequest("artisan.packed.json")}`,
            async (request) => {
              attempts++;
              if (attempts === 1) {
                await request.fulfill({
                  status: 200,
                  contentType: "application/json",
                  body: JSON.stringify({
                    ...carrier,
                    data: Buffer.from("not a gzip frame").toString("base64"),
                  }),
                });
              } else {
                await request.continue();
              }
            },
          );
          await p.goto(
            report.url +
              "#/artisan/pages/item/index?id=" +
              encodeURIComponent(juice.id),
            { waitUntil: "networkidle" },
          );
          await visible(
            p.getByText("工匠物品加载失败", { exact: true }),
          ).waitFor();
          assert.equal(await detail(p).count(), 0);
          await home(p);
          await visible(
            p.getByLabel("打开采集品图鉴", { exact: true }),
          ).click();
          await visible(p.getByLabel("搜索采集品", { exact: true })).waitFor();
          await my(p);
          await openList(p);
          await visible(p.getByText("重新加载", { exact: true })).click();
          await waitIds(
            p,
            vanilla.items.map((item) => item.id),
          );
          assert.equal(attempts, 2);
          await openItem(p, juice);
          const rows = await selectInput(p, vanilla, juice.id, "(O)24", 0);
          await baseMatrix(p, rows, { 售价: 78, 能量: 50, 生命: 22 });
        } finally {
          await failed.close();
        }
        report.expectedFailures.push({
          path: h5DataRequest("artisan.packed.json"),
          kind: "invalid gzip frame",
          attempts,
          recovered: true,
        });
        return {
          attempts,
          invalidCarrierDidNotCommitPartialData: true,
          forageAndMyAvailable: true,
          recoveredNativeValues: true,
        };
      },
    );
    await check(
      "artisan-actual-taro-return-scroll-and-iphone-16-complete-layout",
      async () => {
        await reset(page);
        await waitIds(
          page,
          vanilla.items.map((item) => item.id),
        );
        const scrolling = visible(
          page
            .locator(".taro_page")
            .filter({ has: page.getByLabel("搜索工匠物品", { exact: true }) }),
        );
        assert.equal(await scrolling.count(), 1);
        await page.mouse.move(200, 500);
        await page.mouse.wheel(0, 1200);
        await page.waitForFunction(() =>
          [...document.querySelectorAll(".taro_page")].some(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索工匠物品"]') &&
              element.scrollTop > 650,
          ),
        );
        const before = await scrolling.evaluate((element) => element.scrollTop);
        const target = await entries(page).evaluateAll((elements) =>
          elements
            .find((element) => {
              const r = element.getBoundingClientRect();
              return r.top >= 100 && r.top < innerHeight / 2;
            })
            ?.getAttribute("data-artisan-id"),
        );
        assert(target);
        const item = itemById(vanilla, target);
        await row(page, target)
          .getByLabel(`查看${item.name}工匠物品详情`, { exact: true })
          .click();
        await detail(page).waitFor();
        await back(page);
        await page.waitForFunction((value) => {
          const element = [...document.querySelectorAll(".taro_page")].find(
            (element) =>
              element.getBoundingClientRect().width > 0 &&
              element.querySelector('[aria-label="搜索工匠物品"]'),
          );
          return element && Math.abs(element.scrollTop - value) < 5;
        }, before);
        const after = await scrolling.evaluate((element) => element.scrollTop);
        const layouts = [];
        const viewport = handset.viewport;
        await scrolling.evaluate((element) => element.scrollTo(0, 0));
        layouts.push({ page: "list", ...(await noOverflow(page)) });
        for (const [item, input, quality, role] of [
          [honey, "(O)595", null, "nearby-flower"],
          [juice, "(O)24", 0, "drop-in"],
          [mayo, "(O)289", 4, "drop-in"],
          [smoke, "(O)139", 1, "drop-in"],
        ]) {
          await openItem(page, item);
          const rows = await selectInput(
            page,
            vanilla,
            item.id,
            input,
            quality,
            null,
            role,
          );
          const table = branchNode(page, rows[0].branch.id).getByRole("table", {
            name: "售价与食用",
            exact: true,
          });
          await table.scrollIntoViewIfNeeded();
          await noOverflow(page);
          const geometry = await table.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            let local = element.parentElement;
            while (
              local &&
              !local.classList.contains("taro_page") &&
              !(
                local.scrollWidth > local.clientWidth + 1 &&
                /(auto|scroll)/.test(getComputedStyle(local).overflowX)
              )
            ) {
              local = local.parentElement;
            }
            return {
              x: bounds.x,
              right: bounds.right,
              width: bounds.width,
              viewport: innerWidth,
              local: !!local && !local.classList.contains("taro_page"),
              fits: bounds.x >= -1 && bounds.right <= innerWidth + 1,
            };
          });
          assert(geometry.fits || geometry.local, JSON.stringify(geometry));
          if (geometry.local) {
            const box = await table.boundingBox();
            assert(box);
            await page.mouse.move(
              Math.max(1, Math.min(viewport.width - 1, box.x + box.width / 2)),
              Math.max(1, Math.min(viewport.height - 1, box.y + 40)),
            );
            await page.mouse.wheel(400, 0);
          }
          await table
            .locator("img")
            .evaluateAll((images) =>
              Promise.all(images.map((image) => image.decode())),
            );
          assert(
            await table
              .locator("img")
              .evaluateAll(
                (images) =>
                  images.length > 0 &&
                  images.every((image) => image.naturalWidth > 0),
              ),
          );
          layouts.push({ page: item.id, width: viewport.width, ...geometry });
        }
        await mods(page, packs, allMods);
        const modded = sourceProfile(data, allMods);
        const long = [...modded.items].sort(
          (a, b) => b.name.length - a.name.length || a.id.localeCompare(b.id),
        )[0];
        assert(long);
        await openItem(page, long);
        await noOverflow(page);
        return {
          actualTaroScrollBefore: before,
          actualTaroScrollAfter: after,
          target,
          layouts,
          longNativeItem: long.id,
          nativeTableImagesDecoded: true,
          noWholePageHorizontalOverflow: true,
        };
      },
    );
    assert.equal(
      report.checks.length,
      focus === "sources-and-prices"
        ? 2
        : focus === "continuation"
          ? continuationChecks.size
          : focus && !refreshPreferences
            ? focusedChecks.size
            : fullCheckCount,
      "The current artisan acceptance contract requires all selected actual H5 groups",
    );
    assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.message = error.stack;
    if (refreshPreferences) {
      process.stderr.write(`${report.message}\n`);
    }
    process.exitCode = 1;
  } finally {
    if (context) {
      await context.close();
    }
    if (browser) {
      await browser.close();
    }
    server.close();
    report.completedAt = new Date().toISOString();
    save();
  }
}
main();
