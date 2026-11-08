/* Actual built H5 artisan journeys; source modules are never overlaid. */
"use strict";
const {
  selectMods: selectSettingsMods,
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto"),
  { gunzipSync } = require("node:zlib"),
  { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  assert(
    ["--chrome", "--playwright", "--output", "--run-id", "--resume"].includes(
      process.argv[index],
    ),
  );
  assert(process.argv[index + 1]);
  args[process.argv[index]] = process.argv[index + 1];
}
const { chromium } = require(args["--playwright"] || "playwright"),
  root = path.resolve(__dirname, "../.."),
  product = path.join(root, ".build/mobile/h5"),
  visual = path.join(root, ".build/mobile/visual"),
  output =
    args["--output"] ||
    path.join(root, "outputs/checks/current/mobile-artisan-browser.json"),
  chrome =
    args["--chrome"] ||
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe";
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/index.html",
  scope:
    "artisan native processing, complete conditions, lossless gzip carrier, six-domain v10 preferences, isolated loading and actual Taro scrolling",
  node: process.version,
  checks: [],
  errors: [],
  expectedFailures: [],
  status: "running",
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
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2));
const visible = (locator) => locator.filter({ visible: true }),
  route = (page) => new URL(page.url()).hash.replace(/^#/, "").split("?")[0],
  inputFor = (page, label) =>
    visible(page.getByLabel(label, { exact: true })).locator("input"),
  detail = (page) => visible(page.getByLabel("工匠物品详情", { exact: true })),
  entries = (page) =>
    visible(page.locator('[role="listitem"][data-artisan-id]')),
  row = (page, id) =>
    visible(
      page.locator(
        '[role="listitem"][data-artisan-id=' + JSON.stringify(id) + "]",
      ),
    ),
  stored = (page) =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
          ?.data,
    ),
  read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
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
  assert.deepEqual(
    Object.keys(value).sort(),
    ["schemaVersion", "encoding", "jsonBytes", "data"].sort(),
  );
  assert.equal(value.schemaVersion, 1);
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
        response.url().endsWith("/static/data/artisan.packed.json")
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
    } else await back(page);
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
async function filters(page) {
  const button = visible(page.getByLabel("展开工匠物品筛选", { exact: true }));
  if (await button.count()) await button.click();
  await visible(page.getByLabel("工匠物品结果排序", { exact: true })).waitFor();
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
async function reset(page) {
  await openList(page);
  await search(page, "");
  await filters(page);
  await choose(page, "工匠物品内容来源", 0);
  await choose(page, "工匠物品设备筛选", 0);
  await choose(page, "工匠物品结果排序", 0);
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
  for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"])
    for (const level of [5, 10])
      assert.equal(
        await visible(
          page.getByLabel(`${skill}${level}级职业`, { exact: true }),
        ).count(),
        0,
      );
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
  for (const label of [
    "熊的知识",
    "里维拉鱼价事件",
    "苏珊加工奖励",
    "摩根畜产品奖励（任意玩家）",
    "摩根畜产品奖励（当前玩家）",
    "玛妮奶酪奖励",
    "蜂蜜加工邮件（Sig）",
  ])
    assert.equal(
      await visible(page.getByLabel(label, { exact: true })).count(),
      0,
    );
}
async function waitIds(page, expected) {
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
  for (const value of poison)
    assert.deepEqual(value.restoration, { energy: -100, health: 0 });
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
      for (const { value } of rows)
        assert.equal(value.time.agingDays, days[index]);
    }
  }
  const honey = profile.branches.filter(
    (branch) => branch.itemId === "(O)340" && branch.machineId === "(BC)10",
  );
  assert(honey.length);
  for (const branch of honey)
    for (const value of branch.cases) {
      assert.equal(branch.inputRole, "nearby-flower");
      assert(value.input.count === null || value.input.count === 0);
      assert.equal(value.time.calendarDays, 4);
      assert.equal(value.time.minutes, null);
      assert.equal(value.output.quality, 0);
      assert.equal(value.extraInputs.length, 0);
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
  if (!selected.length) return data.profiles.vanilla;
  const source = data.profiles.modded,
    allowed = new Set(["V", ...selected]),
    supports = (values) => values.every((value) => allowed.has(value));
  const items = source.items.filter(
      (item) => allowed.has(item.contentPack) && supports(item.requires),
    ),
    itemIds = new Set(items.map((item) => item.id)),
    references = source.references.filter((item) =>
      allowed.has(item.contentPack),
    ),
    referenceIds = new Set([...itemIds, ...references.map((item) => item.id)]);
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
async function selectInput(
  page,
  profile,
  itemId,
  inputItemId,
  quality = 0,
  preserve = null,
  role = "drop-in",
) {
  const branches = profile.branches.filter(
      (branch) => branch.itemId === itemId,
    ),
    options = new Map();
  for (const branch of branches)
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
  const ordered = [...options],
    index = ordered.findIndex(
      ([, value]) =>
        value.role === role &&
        value.itemId === inputItemId &&
        value.preserve === preserve,
    );
  assert(
    index >= 0,
    `Missing native input ${itemId}: ${inputItemId} / ${preserve} / ${role}`,
  );
  await choose(page, "原料变体", index);
  const matches = branches.flatMap((branch) =>
    branch.cases
      .filter(
        (value) =>
          branch.inputRole === role &&
          value.input.itemId === inputItemId &&
          value.input.preserve === preserve,
      )
      .map((value) => ({ branch, value })),
  );
  const supported = [...qualities, null].filter((q) =>
    matches.some(({ value }) => value.input.quality === q),
  );
  assert(supported.includes(quality));
  if (supported.length > 1)
    await choose(page, "投入品质", supported.indexOf(quality));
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
    if (states)
      assert.equal(
        await table
          .getByRole("columnheader", { name, exact: true })
          .getAttribute("data-production-availability"),
        states[index],
      );
    for (const [metric, expected] of Object.entries(values[index]))
      await table
        .getByRole("cell", {
          name:
            name + metric + " " + expected + (metric === "售价" ? " g" : ""),
          exact: true,
        })
        .waitFor();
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
  let browser, context, page;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const canonicalPath = path.join(root, ".build/mobile/data/artisan.json"),
      carrierPath = path.join(product, "static/data/artisan.packed.json"),
      canonical = read(canonicalPath),
      carrier = read(carrierPath),
      data = decodeCarrier(carrier),
      catalogue = read(path.join(root, ".build/mobile/data/catalogue.json"));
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
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 25000 })}/`;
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
    await page.goto(report.url, { waitUntil: "networkidle" });
    await check(
      "artisan-built-carrier-independent-lossless-decode",
      async () => {
        const actual = await page.request.get(
          report.url + "static/data/artisan.packed.json",
        );
        assert.equal(actual.status(), 200);
        assert.deepEqual(decodeCarrier(await actual.json()), canonical);
        assert(!fs.existsSync(path.join(product, "static/data/artisan.json")));
        return {
          schemaVersion: data.schemaVersion,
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
    const vanilla = data.profiles.vanilla,
      packs = catalogue.profiles.modded.contentPacks.filter(
        (pack) => pack.id !== "V",
      ),
      allMods = packs.map((pack) => pack.id),
      juice = itemById(vanilla, "(O)350"),
      honey = itemById(vanilla, "(O)340"),
      mayo = itemById(vanilla, "(O)306"),
      smoke = itemById(vanilla, "(O)SmokedFish"),
      wine = itemById(vanilla, "(O)348");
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
        const devices = [
            ...new Set(vanilla.branches.map((branch) => branch.machineId)),
          ],
          kegIndex = devices.indexOf("(BC)12");
        assert(kegIndex >= 0);
        await choose(page, "工匠物品设备筛选", kegIndex + 1);
        await waitIds(page, [
          ...new Set(
            vanilla.branches
              .filter((branch) => branch.machineId === "(BC)12")
              .map((branch) => branch.itemId),
          ),
        ]);
        assert.equal((await stored(page)).artisanQuery.deviceId, "(BC)12");
        await choose(page, "工匠物品设备筛选", 0);
        const ranges = new Map();
        for (const item of vanilla.items) {
          const all = vanilla.variants.filter(
              (value) => value.itemId === item.id,
            ),
            production = all.some((value) => value.sourceKind === "production"),
            values = all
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
        for (const [index, position, direction] of [
          [1, 1, -1],
          [2, 0, 1],
        ]) {
          await choose(page, "工匠物品结果排序", index);
          const expected = [...vanilla.items]
            .sort((a, b) => {
              const av = ranges.get(a.id)?.[position] ?? null,
                bv = ranges.get(b.id)?.[position] ?? null;
              return (
                (av === null
                  ? bv === null
                    ? 0
                    : 1
                  : bv === null
                    ? -1
                    : direction * (av - bv)) ||
                a.name.localeCompare(b.name, "zh-CN") ||
                a.id.localeCompare(b.id)
              );
            })
            .map((item) => item.id);
          await waitIds(page, expected);
          assert.deepEqual(await shownIds(page), expected);
        }
        await mods(page, packs, allMods);
        await reset(page);
        const modded = sourceProfile(data, allMods),
          amIndex = modded.contentPacks.findIndex((pack) => pack.id === "AM");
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
        const unknownText = await caseNode(
          page,
          unknownInputs[0].value.id,
        ).innerText();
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
          twoPriceOrders: true,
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
          for (const { value } of rows)
            assert(
              (await caseNode(page, value.id).innerText()).includes(
                "6,000 游戏分钟",
              ),
            );
        }
        const rows = await selectInput(page, vanilla, juice.id, "(O)24"),
          source = vanilla.references.find((item) => item.id === "(O)24");
        assert(source);
        await caseNode(page, rows[0].value.id)
          .getByLabel(`查看原料${source.name}详情`, { exact: true })
          .first()
          .click();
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
          assert(text.includes("环境，不消耗"));
          assert(text.includes("4 日历日"));
          assert(text.includes("收取时"));
          assert(!text.includes("6,100"));
          assert.equal(
            await caseNode(page, rows[0].value.id)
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
          assert((await detail(page).innerText()).includes("地窖"));
          await readonly(page);
        }
        return {
          wine: [14, 28, 56],
          cheese: [4, 7, 14],
          nativeOutputIdentitiesUnchanged: true,
          cellarConditionRetained: true,
        };
      },
    );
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
        const rsv = sourceProfile(data, ["RSV"]),
          sturgeon = "(O)Rafseazz.RSVCP_Bladetail_Sturgeon";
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
        const complete = sourceProfile(data, allMods),
          referenceOwners = new Map(
            complete.references.map((item) => [item.id, item.contentPack]),
          ),
          outputOwners = new Map(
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
    await check(
      "artisan-v10-real-writer-loaded-five-of-six-domains-cold-refresh-and-independent-queries",
      async () => {
        const fishData = read(
            path.join(root, ".build/mobile/data/catalogue.json"),
          ),
          cropData = read(path.join(product, "static/data/crops.json")),
          forageData = read(path.join(product, "static/data/forage.json")),
          equipmentData = read(
            path.join(product, "static/data/equipment.json"),
          ),
          crop = cropData.profiles.vanilla.crops.find(
            (item) => item.id === "24",
          ),
          seed = crop.plantings[0].seed,
          fish = fishData.profiles.vanilla.fish.find(
            (item) => item.id === "139",
          ),
          forage = forageData.profiles.vanilla.items.find(
            (item) => item.id === "16",
          ),
          equipment = equipmentData.profiles.vanilla.items.find(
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
        await choose(page, "工匠物品结果排序", 2);
        const before = await stored(page);
        assert.equal(before.schemaVersion, 14);
        assert.equal(before.artisanQuery.search, "Honey");
        assert.equal(before.artisanQuery.sort, "price-asc");
        for (const key of [
          "query",
          "cropQuery",
          "seedQuery",
          "forageQuery",
          "equipmentQuery",
          "trinketQuery",
        ])
          assert.deepEqual(before[key], otherQueries[key]);
        assert.equal(before.artisanEvents.morganAnimalGoodsCurrent, true);
        assert.equal(before.artisanEvents.morganAnimalGoods, true);
        for (const id of pins)
          assert(before.pinnedIds.includes(id), `UI writer lost ${id}`);
        await page.reload({ waitUntil: "networkidle" });
        await row(page, honey.id).waitFor();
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
          assert.deepEqual(
            after[key],
            before[key],
            `Cold current writer changed ${key}`,
          );
        // At this point artisan and the base fish catalogue have loaded. Other valid domain pins must survive.
        for (const id of pins) assert(after.pinnedIds.includes(id));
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
          currentSchema: 10,
          actualUIWrittenPins: before.pinnedIds,
          queries: Object.fromEntries(
            [
              "query",
              "cropQuery",
              "seedQuery",
              "forageQuery",
              "equipmentQuery",
              "trinketQuery",
              "artisanQuery",
            ].map((key) => [key, before[key]]),
          ),
          coldBeforeAndAfterAllFiveSourcesPreservesPins: true,
          legalMorganScopePersisted: true,
        };
      },
    );
    await check(
      "artisan-cold-qualified-detail-default-honey-and-unknown-identity",
      async () => {
        const cold = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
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
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        let attempts = 0;
        try {
          const p = await failed.newPage();
          await observe(p, true);
          await p.route(
            "**/static/data/artisan.packed.json",
            async (request) => {
              attempts++;
              if (attempts === 1)
                await request.fulfill({
                  status: 503,
                  contentType: "text/plain",
                  body: "Planned artisan carrier failure",
                });
              else await request.continue();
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
          path: "/static/data/artisan.packed.json",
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
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        let attempts = 0;
        try {
          const p = await failed.newPage();
          await observe(p);
          await p.route(
            "**/static/data/artisan.packed.json",
            async (request) => {
              attempts++;
              if (attempts === 1)
                await request.fulfill({
                  status: 200,
                  contentType: "application/json",
                  body: JSON.stringify({
                    ...carrier,
                    data: Buffer.from("not a gzip frame").toString("base64"),
                  }),
                });
              else await request.continue();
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
          path: "/static/data/artisan.packed.json",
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
      "artisan-actual-taro-return-scroll-and-320-390-complete-layout",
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
        const before = await scrolling.evaluate((element) => element.scrollTop),
          target = await entries(page).evaluateAll((elements) =>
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
        const after = await scrolling.evaluate((element) => element.scrollTop),
          layouts = [];
        fs.mkdirSync(visual, { recursive: true });
        for (const viewport of [
          { width: 320, height: 740 },
          { width: 390, height: 844 },
        ]) {
          await page.setViewportSize(viewport);
          await scrolling.evaluate((element) => element.scrollTo(0, 0));
          layouts.push({ page: "list", ...(await noOverflow(page)) });
          await page.screenshot({
            path: path.join(visual, `artisan-list-${viewport.width}.png`),
          });
        }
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
            ),
            table = branchNode(page, rows[0].branch.id).getByRole("table", {
              name: "售价与食用",
              exact: true,
            });
          for (const viewport of [
            { width: 320, height: 740 },
            { width: 390, height: 844 },
          ]) {
            await page.setViewportSize(viewport);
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
              )
                local = local.parentElement;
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
                Math.max(
                  1,
                  Math.min(viewport.width - 1, box.x + box.width / 2),
                ),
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
            await page.screenshot({
              path: path.join(
                visual,
                `artisan-matrix-${item.id.slice(3)}-${viewport.width}.png`,
              ),
            });
          }
        }
        await mods(page, packs, allMods);
        const modded = sourceProfile(data, allMods),
          long = [...modded.items].sort(
            (a, b) => b.name.length - a.name.length || a.id.localeCompare(b.id),
          )[0];
        assert(long);
        await openItem(page, long);
        for (const viewport of [
          { width: 320, height: 740 },
          { width: 390, height: 844 },
        ]) {
          await page.setViewportSize(viewport);
          await noOverflow(page);
          await page.screenshot({
            path: path.join(visual, `artisan-long-${viewport.width}.png`),
          });
        }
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
      17,
      "The current artisan acceptance contract requires all 17 actual H5 groups",
    );
    assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.message = error.stack;
    process.exitCode = 1;
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    server.close();
    report.completedAt = new Date().toISOString();
    save();
  }
}
main();
