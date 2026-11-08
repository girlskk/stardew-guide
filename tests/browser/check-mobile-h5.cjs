/* Runs the generated H5 product, with real UI actions and no source overlays. */
const assert = require("node:assert/strict");
const {
  withSettingsSection,
  selectMods: selectSettingsMods,
  setSettingsSwitch,
  readSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const args = Object.fromEntries(
  Array.from(
    { length: Math.floor((process.argv.length - 2) / 2) },
    (_, index) => [process.argv[2 + index * 2], process.argv[3 + index * 2]],
  ),
);
const { chromium } = require(args["--playwright"] || "playwright");
const onlyCrops = args["--only-crops"] === "true";
const onlySeeds = args["--only-seeds"] === "true";
if (onlyCrops && onlySeeds)
  throw new Error("Select only one focused browser scope");

const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const summaryPath =
  args["--output"] ||
  path.join(
    root,
    `outputs/checks/current/${onlySeeds ? "mobile-seed-browser" : onlyCrops ? "mobile-crops-browser" : "mobile-h5-browser"}.json`,
  );
const visual = path.join(root, ".build/mobile/visual");
const chrome =
  args["--chrome"] ||
  process.env.CHROME_PATH ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/index.html",
  scope: onlySeeds
    ? "seed-focused; unrelated mobile groups skipped"
    : onlyCrops
      ? "crop-focused; original mobile groups skipped"
      : "full mobile",
  skippedChecks: [],
  checks: [],
  errors: [],
  status: "running",
};
report.inputs = ["index.html", "static/data/crops.json"].map((name) => {
  const file = path.join(product, name),
    stat = fs.statSync(file);
  return {
    path: path.relative(root, file).split(path.sep).join("/"),
    bytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
});
const retainedChecks = new Map();
if (args["--resume"]) {
  const priorFile = args["--resume"],
    prior = JSON.parse(fs.readFileSync(priorFile, "utf8"));
  assert(["passed", "failed"].includes(prior.status));
  assert.equal(prior.scope, report.scope);
  assert.deepEqual(prior.inputs, report.inputs);
  const failedAt =
    prior.status === "passed"
      ? prior.checks.length
      : prior.checks.findIndex((value) => value.status === "failed");
  assert(failedAt >= 0);
  for (const value of prior.checks.slice(0, failedAt))
    retainedChecks.set(value.id, {
      ...value,
      retainedFromRun: value.retainedFromRun || prior.runId,
      originalInputs: value.originalInputs || prior.inputs,
    });
  report.previousAttempts = [
    ...(prior.previousAttempts || []),
    {
      runId: prior.runId,
      status: prior.status,
      failedCheck: prior.checks[failedAt]?.id,
      message: prior.checks[failedAt]?.message?.split("\n")[0],
    },
  ];
}
fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
fs.mkdirSync(visual, { recursive: true });
const save = () =>
  fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2));

const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(
    new URL(request.url, "http://localhost").pathname,
  );
  const file = path.resolve(
    product,
    "." + (pathname === "/" ? "/index.html" : pathname),
  );
  if (!file.startsWith(product + path.sep) || !fs.existsSync(file)) {
    response.writeHead(pathname === "/favicon.ico" ? 204 : 404).end();
    return;
  }
  response.writeHead(200, {
    "Content-Type": mime[path.extname(file)] || "application/octet-stream",
  });
  fs.createReadStream(file).pipe(response);
});

async function check(id, action) {
  if (
    (onlyCrops && !id.startsWith("crop-")) ||
    (onlySeeds && !id.startsWith("crop-seed-"))
  ) {
    report.skippedChecks.push(id);
    save();
    return;
  }
  if (retainedChecks.has(id)) {
    report.checks.push(retainedChecks.get(id));
    save();
    return;
  }
  try {
    const evidence = await action();
    report.checks.push({ id, status: "passed", evidence });
  } catch (error) {
    report.checks.push({ id, status: "failed", message: error.stack });
    throw error;
  } finally {
    save();
  }
}

async function choose(page, label, index) {
  const picker = page
    .locator("taro-picker-core")
    .filter({ has: page.locator(`[aria-label="${label}"]`) })
    .filter({ visible: true });
  await picker.locator(`[aria-label="${label}"]`).click();
  const group = page.locator(".weui-picker__group").filter({ visible: true });
  await group.waitFor({ state: "visible" });
  await group.hover();
  const current = await picker
    .locator('input[type="hidden"]')
    .first()
    .inputValue();
  let selected = Number(current);
  const bounds = await group.boundingBox();
  assert(bounds, "picker group visible");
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
  await page
    .getByText("确定", { exact: true })
    .filter({ visible: true })
    .click();
  await group.waitFor({ state: "hidden" });
  assert.equal(
    await picker.locator('input[type="hidden"]').first().inputValue(),
    String(index),
  );
}

const visibleInput = (page) =>
  page.locator("input").filter({ visible: true }).first();
const fishEntries = (page) =>
  page
    .locator('[aria-label^="查看"][aria-label$="详情"]')
    .filter({ visible: true });
const cropEntries = (page) =>
  page
    .locator('[aria-label^="查看"][aria-label$="作物详情"]')
    .filter({ visible: true });
const skillNames = ["耕种", "采集", "钓鱼", "采矿", "战斗"];

async function pickerIndex(page, label) {
  return page
    .locator("taro-picker-core")
    .filter({ has: page.getByLabel(label, { exact: true }) })
    .filter({ visible: true })
    .locator('input[type="hidden"]')
    .first()
    .inputValue();
}

async function back(page) {
  const previous = page.url();
  await page
    .getByLabel("返回上页", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, previous);
  // The route changes before React has made its destination visible. Wait for
  // the destination's actual content before choosing another navigation action.
  const route = new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
  const ready = {
    "/pages/catalogue/index": page.getByLabel("搜索图鉴分类", { exact: true }),
    "/crop/pages/crops/index": page.getByLabel("搜索作物", { exact: true }),
    "/pages/fish-list/index": page.getByLabel("搜索鱼类", { exact: true }),
    "/pages/sites/index": page.getByLabel("搜索钓点", { exact: true }),
    "/pages/fish/index": page.getByRole("table", {
      name: "售价与食用",
      exact: true,
    }),
    "/crop/pages/crop/index": page.getByText("售价与食用", { exact: true }),
    "/crop/pages/seed/index": page.getByLabel("种子详情", { exact: true }),
    "/pages/site/index": page.getByText("进入与查询条件", { exact: true }),
  }[route];
  assert(ready, `Unexpected back destination: ${route}`);
  await ready.filter({ visible: true }).last().waitFor();
}

async function catalogueHome(page) {
  for (let depth = 0; depth < 5; depth++) {
    const route = new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
    const home = page
      .getByLabel("搜索图鉴分类", { exact: true })
      .filter({ visible: true });
    if (route === "/pages/catalogue/index") {
      await home.waitFor();
      return;
    }
    if (["/pages/settings/index", "/pages/planning/index"].includes(route)) {
      await page
        .getByText("图鉴", { exact: true })
        .filter({ visible: true })
        .last()
        .click();
      await home.waitFor();
      return;
    }
    await back(page);
  }
  assert.fail("Catalogue home must be reachable through visible navigation");
}

async function openFishList(page) {
  await catalogueHome(page);
  await page.getByLabel("打开鱼类图鉴", { exact: true }).click();
  await page
    .getByText("鱼类图鉴", { exact: true })
    .filter({ visible: true })
    .waitFor();
}

async function openCropList(page) {
  await catalogueHome(page);
  await page.getByLabel("打开作物图鉴", { exact: true }).click();
  await page
    .getByLabel("搜索作物", { exact: true })
    .filter({ visible: true })
    .waitFor();
}

async function expandCropFilters(page) {
  const expand = page
    .getByLabel("展开作物筛选", { exact: true })
    .filter({ visible: true });
  if (await expand.count()) await expand.click();
  await page
    .getByLabel("作物结果排序", { exact: true })
    .filter({ visible: true })
    .waitFor();
}

async function resetCropQuery(page) {
  await visibleInput(page).fill("");
  await page
    .getByLabel("筛选全部作物", { exact: true })
    .filter({ visible: true })
    .click();
  await expandCropFilters(page);
  await choose(page, "作物内容来源", 0);
  await choose(page, "作物结果排序", 0);
}

function selectedCropFacts(data, selectedIds) {
  const allowed = new Set(["V", ...selectedIds]);
  const source = selectedIds.length
    ? data.profiles.modded
    : data.profiles.vanilla;
  return source.crops
    .filter((crop) => crop.categoryId !== -80 && allowed.has(crop.contentPack))
    .map((crop) => ({
      ...crop,
      plantings: crop.plantings.filter((planting) =>
        allowed.has(planting.seed.contentPack),
      ),
    }))
    .filter((crop) => crop.plantings.length > 0);
}

async function assertCropScope(page, expected) {
  await page.waitForFunction(
    (count) =>
      [...document.querySelectorAll('[aria-label$="作物详情"]')].filter(
        (element) => element.getBoundingClientRect().width > 0,
      ).length === count,
    expected.length,
  );
  const labels = await cropEntries(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("aria-label")),
  );
  assert.deepEqual(
    labels.sort(),
    expected.map((crop) => `查看${crop.name}作物详情`).sort(),
  );
  return expected.length;
}

async function ordinaryCropPrice(page, name, expected) {
  const entry = page.getByLabel(`查看${name}作物详情`, { exact: true });
  await page
    .getByRole("listitem")
    .filter({ has: entry })
    .filter({ visible: true })
    .getByLabel(new RegExp(`^售价 ${expected}(?:-[0-9.]+)? g$`))
    .waitFor();
}

const cropQualities = ["普通品质", "银星品质", "金星品质", "铱星品质"];

function cropMatrix(page) {
  return page
    .getByRole("table", { name: "售价与食用", exact: true })
    .filter({ visible: true });
}

function seedView(page) {
  return page.getByLabel("种子详情", { exact: true }).filter({ visible: true });
}

async function seedFactText(page, label) {
  return seedView(page)
    .getByText(label, { exact: true })
    .locator("..")
    .innerText();
}

async function assertSeedSummaryLayout(page) {
  const result = [];
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    // Taro updates its rem scale after the viewport resize event. Wait for
    // the real aligned layout and sample both values in the same frame.
    await page.waitForFunction(() => {
      const bounds = ["种子生长周期", "种子复收周期"].map((label) =>
        [...document.querySelectorAll("[aria-label]")]
          .find(
            (element) =>
              element.getAttribute("aria-label") === label &&
              element.getBoundingClientRect().width > 0,
          )
          ?.getBoundingClientRect(),
      );
      return bounds.every(Boolean) && Math.abs(bounds[0].y - bounds[1].y) < 2;
    });
    const [first, second] = await seedView(page).evaluate((view) =>
      ["种子生长周期", "种子复收周期"].map((label) =>
        [...view.querySelectorAll("[aria-label]")]
          .find((element) => element.getAttribute("aria-label") === label)
          ?.getBoundingClientRect()
          .toJSON(),
      ),
    );
    assert(first && second && first.width > 0 && second.width > 0);
    assert(
      Math.abs(first.y - second.y) < 2,
      "Seed lifecycle summaries occupy the same row",
    );
    assert(
      first.x + first.width <= second.x + 1,
      "Seed lifecycle summaries do not overlap",
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      "Seed page has no horizontal overflow",
    );
    result.push({ ...viewport, aligned: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  return result;
}

async function assertSeedAcquisition(page, seed, selectedIds) {
  const allowed = new Set(["V", ...selectedIds]);
  const expected = seed.acquisition.offers.filter((offer) =>
    offer.contentPacks.every((id) => allowed.has(id)),
  );
  const list = seedView(page).getByRole("list", {
    name: "种子获取方式",
    exact: true,
  });
  await list.waitFor();
  const rows = await list.locator("[data-offer-id]").evaluateAll((items) =>
    items.map((item) => ({
      id: item.getAttribute("data-offer-id"),
      text: item.innerText,
    })),
  );
  assert.deepEqual(
    rows.map((row) => row.id).sort(),
    expected.map((offer) => offer.id).sort(),
    "Only current native offer identities are visible",
  );
  for (const offer of expected) {
    const actual = rows.find((row) => row.id === offer.id);
    assert(actual);
    assert(
      actual.text.includes(offer.shop),
      `Native shop ${offer.shopId} has its current display name`,
    );
    const text = actual.text.replace(/\s/g, "");
    if (offer.kind === "trade") {
      assert(offer.trade);
      assert(
        text.includes(
          `${offer.trade.name}×${offer.trade.amount.toLocaleString("zh-CN")}`,
        ),
        "Exchange shows material/count rather than a gold-equivalent seed price",
      );
    } else if (offer.priceRange) {
      assert(
        text.includes(
          `${offer.priceRange[0].toLocaleString("zh-CN")}–${offer.priceRange[1].toLocaleString("zh-CN")}g`,
        ),
      );
    } else if (offer.price === null) {
      assert(
        text.includes("报价未明确"),
        "Unresolved random price is not shown as zero or copied from the reference image",
      );
    } else {
      assert(text.includes(`${offer.price.toLocaleString("zh-CN")}g`));
    }
    for (const condition of offer.conditions)
      assert(
        actual.text.includes(condition),
        "Conditional quote retains its readable conditions",
      );
    if (offer.limited) assert(actual.text.includes("供应受限"));
  }
  return rows.map((row) => row.id);
}

async function assertCropMatrix(page, crop, tiller) {
  const table = cropMatrix(page);
  await table.waitFor();
  for (const [index, quality] of cropQualities.entries()) {
    await table.getByLabel(quality, { exact: true }).waitFor();
    await table
      .getByLabel(`${quality}售价 ${crop.prices[tiller ? 1 : 0][index]} g`, {
        exact: true,
      })
      .waitFor();
    for (const [label, key] of [
      ["能量", "energy"],
      ["生命", "health"],
    ])
      await table
        .getByLabel(
          `${quality}${label} ${crop.restoration?.[key][index] ?? "-"}`,
          {
            exact: true,
          },
        )
        .waitFor();
  }
}

async function assertCropMatrixLayout(page) {
  const table = cropMatrix(page);
  await table.scrollIntoViewIfNeeded();
  const columns = await Promise.all(
    cropQualities.map(async (quality) => {
      const bounds = await table
        .getByLabel(quality, { exact: true })
        .boundingBox();
      assert(bounds, `${quality} has a rendered column heading`);
      return { quality, ...bounds };
    }),
  );
  assert(
    columns.every((column) => Math.abs(column.y - columns[0].y) < 2),
    "All four quality columns remain in a single row",
  );
  assert(
    columns.every(
      (column, index) =>
        index === 0 ||
        column.x >= columns[index - 1].x + columns[index - 1].width - 2,
    ),
    "Quality columns do not overlap",
  );
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Four-quality comparison fits the viewport",
  );
  return columns.map(({ quality, x, y, width }) => ({ quality, x, y, width }));
}

function nativeDetailId(page) {
  return new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id");
}

async function openMy(page) {
  await catalogueHome(page);
  await page
    .getByText("我的", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
  await page
    .getByLabel("钓鱼5级职业", { exact: true })
    .filter({ visible: true })
    .waitFor();
}

async function readOnlyConditions(page) {
  for (const label of [
    ...skillNames.flatMap((name) => [`${name}5级职业`, `${name}10级职业`]),
    "里维拉鱼价事件",
  ])
    assert.equal(
      await page
        .getByLabel(label, { exact: true })
        .filter({ visible: true })
        .count(),
      0,
      `${label} may only be edited from My settings`,
    );
  assert.equal(
    await page
      .locator('[aria-label^="Mod："]')
      .filter({ visible: true })
      .count(),
    0,
  );
}

async function ordinaryPrice(page, fish, expected) {
  const entry = page.getByLabel(`查看${fish}详情`, { exact: true });
  await page
    .getByRole("listitem")
    .filter({ has: entry })
    .filter({ visible: true })
    .getByLabel(new RegExp(`^售价 ${expected}(?:-[0-9.]+)? g$`))
    .waitFor();
}

async function assertNativeDetailImageScale(page) {
  const host = page
    .locator("taro-image-core")
    .filter({ visible: true })
    .first();
  await host.locator("img").waitFor();
  await page.waitForFunction(() => {
    const host = [...document.querySelectorAll("taro-image-core")].find(
      (element) => element.getBoundingClientRect().width > 0,
    );
    const image = host?.querySelector("img");
    return image && image.complete && image.naturalWidth > 0;
  });
  const dimensions = await host.evaluate((element) => {
    const image = element.querySelector("img");
    const host = element.getBoundingClientRect();
    const rendered = image.getBoundingClientRect();
    return {
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      hostWidth: host.width,
      hostHeight: host.height,
      renderedWidth: rendered.width,
      renderedHeight: rendered.height,
    };
  });
  assert.equal(dimensions.naturalWidth, 16);
  assert.equal(dimensions.naturalHeight, 16);
  assert(dimensions.hostWidth > dimensions.naturalWidth);
  assert(dimensions.hostHeight > dimensions.naturalHeight);
  assert(Math.abs(dimensions.renderedWidth - dimensions.hostWidth) < 1);
  assert(Math.abs(dimensions.renderedHeight - dimensions.hostHeight) < 1);
  return dimensions;
}

const modSwitch = (page, pack) =>
  page
    .getByLabel(`Mod：${pack.label}`, { exact: true })
    .filter({ visible: true })
    .locator('input[type="checkbox"]');

async function selectMods(page, packs, selectedIds) {
  await selectSettingsMods(page, packs, selectedIds);
}

async function assertFishScope(page, data, selectedIds) {
  const allowed = new Set(["V", ...selectedIds]);
  const source = selectedIds.length
    ? data.profiles.modded
    : data.profiles.vanilla;
  const expected = source.fish.filter((fish) => allowed.has(fish.contentPack));
  await page.waitForFunction(
    (count) =>
      [
        ...document.querySelectorAll(
          '[aria-label^="查看"][aria-label$="详情"]',
        ),
      ].filter((element) => element.getBoundingClientRect().width > 0)
        .length === count,
    expected.length,
  );
  const names = await fishEntries(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("aria-label")),
  );
  assert.deepEqual(
    names.sort(),
    expected.map((fish) => `查看${fish.name}详情`).sort(),
  );
  return expected.length;
}

async function assertSiteScope(page, data, selectedIds) {
  await catalogueHome(page);
  await page.getByLabel("打开钓点图鉴", { exact: true }).click();
  await page.getByLabel("搜索钓点", { exact: true }).waitFor();
  await visibleInput(page).fill("");
  const allowed = new Set(["V", ...selectedIds]);
  const source = selectedIds.length
    ? data.profiles.modded
    : data.profiles.vanilla;
  const expected = source.sites.filter((site) => allowed.has(site.contentPack));
  await page.waitForFunction((count) => {
    const list = [
      ...document.querySelectorAll('[role="list"][aria-label="钓点查询结果"]'),
    ].find((element) => element.getBoundingClientRect().width > 0);
    return list?.querySelectorAll('[role="listitem"]').length === count;
  }, expected.length);
  const names = await page
    .getByRole("list", { name: "钓点查询结果", exact: true })
    .getByLabel(/^查看.*钓点详情$/)
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("aria-label")),
    );
  assert.deepEqual(
    names.sort(),
    expected.map((site) => `查看${site.name}钓点详情`).sort(),
  );
  return expected.length;
}

async function main() {
  assert(fs.existsSync(path.join(product, "index.html")), "Build H5 first");
  const currentData = JSON.parse(
    fs.readFileSync(
      path.join(root, ".build/mobile/data/catalogue.json"),
      "utf8",
    ),
  );
  const modPacks = currentData.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  );
  const cropData = JSON.parse(
    fs.readFileSync(path.join(root, ".build/mobile/data/crops.json"), "utf8"),
  );
  const allMods = modPacks.map((pack) => pack.id);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
  });
  report.chrome = browser.version();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED")
      report.errors.push(`${request.url()}: ${request.failure()?.errorText}`);
  });
  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await check("category-home-search-and-unavailable-content", async () => {
      await page.getByLabel("搜索图鉴分类", { exact: true }).waitFor();
      await page.getByLabel("打开鱼类图鉴", { exact: true }).waitFor();
      await page.getByLabel("打开钓点图鉴", { exact: true }).waitFor();
      await page.getByLabel("打开工匠物品图鉴", { exact: true }).waitFor();
      assert.equal(await fishEntries(page).count(), 0);
      const unavailable = page.getByText("花蜜", { exact: true });
      await unavailable.waitFor();
      assert.equal(await page.getByRole("button", { name: /花蜜/ }).count(), 0);
      const homeUrl = page.url();
      await unavailable.click();
      assert.equal(page.url(), homeUrl);
      await page.getByLabel("搜索图鉴分类", { exact: true }).waitFor();
      await visibleInput(page).fill("鲤鱼");
      await page.getByText("没有匹配的分类", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("打开鱼类图鉴", { exact: true }).count(),
        0,
      );
      assert.equal(
        await page.getByLabel("打开钓点图鉴", { exact: true }).count(),
        0,
      );
      assert.equal(await fishEntries(page).count(), 0);
      await visibleInput(page).fill("售价");
      await page.getByLabel("打开鱼类图鉴", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("打开钓点图鉴", { exact: true }).count(),
        0,
      );
      await visibleInput(page).fill("");
      await page.getByLabel("打开钓点图鉴", { exact: true }).waitFor();
      return {
        categorySearchExcludesEntityNames: true,
        descriptionSearch: true,
        unavailableCategoryDoesNotNavigate: true,
        artisanCategoryIsActive: true,
      };
    });
    await check("category-four-column-layout-and-complete-labels", async () => {
      const viewports = [
        { width: 320, height: 740 },
        { width: 360, height: 780 },
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ];
      const evidence = [];
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        const cards = page
          .getByRole("list", { name: "生产分类", exact: true })
          .getByRole("listitem");
        const boxes = await cards.evaluateAll((elements) =>
          elements.map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
        assert(boxes.length >= 5);
        const firstRow = boxes.filter(
          (box) => Math.abs(box.y - boxes[0].y) < 1,
        );
        assert.equal(
          firstRow.length,
          4,
          `${viewport.width}px has four columns`,
        );
        for (let index = 1; index < 4; index++) {
          assert(
            boxes[index].x >= boxes[index - 1].x + boxes[index - 1].width - 1,
          );
          assert(Math.abs(boxes[index].y - boxes[0].y) < 1);
        }
        assert(boxes[4].y >= boxes[0].y + boxes[0].height - 1);
        assert(Math.abs(boxes[4].x - boxes[0].x) < 1);
        const labels = [];
        for (const name of ["工匠物品", "采集品", "畜产品"]) {
          const label = await page
            .getByText(name, { exact: true })
            .filter({ visible: true })
            .evaluate((element) => {
              const card = element.closest('[role="listitem"]');
              const bounds = card.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(element);
              const textRects = [...range.getClientRects()];
              const style = getComputedStyle(element);
              return {
                text: element.textContent,
                complete:
                  textRects.length > 0 &&
                  textRects.every(
                    (rect) =>
                      rect.left >= bounds.left - 1 &&
                      rect.right <= bounds.right + 1 &&
                      rect.top >= bounds.top - 1 &&
                      rect.bottom <= bounds.bottom + 1,
                  ),
                fontSize: style.fontSize,
                textOverflow: style.textOverflow,
                lineClamp: style.webkitLineClamp,
              };
            });
          assert.equal(label.text, name);
          assert(
            label.complete,
            `${name} is fully visible at ${viewport.width}px`,
          );
          assert.notEqual(label.textOverflow, "ellipsis");
          assert(["none", "0", ""].includes(label.lineClamp));
          labels.push(label);
        }
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
        evidence.push({ ...viewport, columns: firstRow.length, labels });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      return { viewports: evidence };
    });
    await check("sites-directory-detail-and-return", async () => {
      await page.getByLabel("打开钓点图鉴", { exact: true }).click();
      const rows = page
        .getByRole("list", { name: "钓点查询结果", exact: true })
        .getByRole("listitem");
      await rows.first().waitFor();
      assert.equal(
        await rows.count(),
        currentData.profiles.vanilla.sites.length,
      );
      const site = currentData.profiles.vanilla.sites[0];
      await visibleInput(page).fill(site.name);
      const siteEntry = page.getByLabel(`查看${site.name}钓点详情`, {
        exact: true,
      });
      await siteEntry.click();
      await page.getByText("进入与查询条件", { exact: true }).waitFor();
      await readOnlyConditions(page);
      await back(page);
      await siteEntry.waitFor();
      assert.equal(await visibleInput(page).inputValue(), site.name);
      await catalogueHome(page);
      return {
        sites: currentData.profiles.vanilla.sites.length,
        nativeId: site.id,
        searchRestored: true,
      };
    });
    await openFishList(page);
    await check("initial-list-and-layout", async () => {
      await page
        .getByText("鱼类图鉴", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page.getByLabel("查看鲤鱼详情", { exact: true }).waitFor();
      const rows = await fishEntries(page).count();
      assert.equal(rows, currentData.profiles.vanilla.fish.length);
      await readOnlyConditions(page);
      assert(
        await page
          .locator("taro-image-core img")
          .evaluateAll((images) =>
            images.every((image) => image.complete && image.naturalWidth > 0),
          ),
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      await page.screenshot({ path: path.join(visual, "catalogue.png") });
      return { rows, width: 390, height: 844 };
    });
    await check(
      "five-skill-branches-and-current-settings-persistence",
      async () => {
        await openMy(page);
        for (const name of skillNames) {
          await page
            .getByLabel(`${name}5级职业`, { exact: true })
            .filter({ visible: true })
            .waitFor();
          assert.equal(
            await page
              .getByLabel(`${name}10级职业`, { exact: true })
              .filter({ visible: true })
              .count(),
            0,
          );
          await choose(page, `${name}5级职业`, 1);
          await choose(page, `${name}10级职业`, 2);
          await choose(page, `${name}5级职业`, 2);
          assert.equal(await pickerIndex(page, `${name}10级职业`), "0");
          await choose(page, `${name}10级职业`, 1);
        }
        const verifySelections = async () => {
          for (const name of skillNames) {
            assert.equal(await pickerIndex(page, `${name}5级职业`), "2");
            assert.equal(await pickerIndex(page, `${name}10级职业`), "1");
          }
        };
        await page.reload({ waitUntil: "networkidle" });
        await page.getByLabel("钓鱼5级职业", { exact: true }).waitFor();
        await verifySelections();
        await selectMods(page, modPacks, allMods);
        await verifySelections();
        await selectMods(page, modPacks, []);
        await verifySelections();
        await choose(page, "钓鱼5级职业", 0);
        assert.equal(
          await page
            .getByLabel("钓鱼10级职业", { exact: true })
            .filter({ visible: true })
            .count(),
          0,
        );
        await openFishList(page);
        await ordinaryPrice(page, "鲤鱼", 30);
        await readOnlyConditions(page);
        return {
          skills: skillNames,
          invalidChildrenClearedOnParentChange: true,
          savedAcrossReloadAndEnvironments: true,
          clearingParentRemovesChild: true,
          currentNoFishingProfessionCarp: 30,
        };
      },
    );
    const search = visibleInput(page);
    await check("search-pin-hidden-and-reload", async () => {
      await search.fill("鲤鱼");
      await page.getByLabel("置顶鲤鱼", { exact: true }).tap();
      await page.getByText("★ 置顶", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("查看鲤鱼详情", { exact: true }).count(),
        1,
      );
      await search.fill("没有这条鱼");
      await page.getByText("没有符合条件的鱼类", { exact: true }).waitFor();
      await search.fill("鲤鱼");
      await page.getByLabel("取消置顶鲤鱼", { exact: true }).waitFor();
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("取消置顶鲤鱼", { exact: true }).waitFor();
      return {
        duplicateRows: 0,
        pinSurvivedFilteringAndReload: true,
        input: "emulated touch tap",
      };
    });
    await check("detail-prices-profession-and-site-return", async () => {
      await ordinaryPrice(page, "鲤鱼", 30);
      await openMy(page);
      await choose(page, "钓鱼5级职业", 1);
      await choose(page, "钓鱼10级职业", 1);
      await openFishList(page);
      await ordinaryPrice(page, "鲤鱼", 45);
      await readOnlyConditions(page);
      await page.getByLabel("查看鲤鱼详情", { exact: true }).click();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      for (const amount of ["45", "55", "67", "90"])
        await page
          .getByText(amount, { exact: true })
          .filter({ visible: true })
          .waitFor();
      await page
        .getByText("渔夫 → 垂钓者", { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();
      await readOnlyConditions(page);
      const nativeIcon = await assertNativeDetailImageScale(page);
      await page.screenshot({ path: path.join(visual, "fish-detail.png") });
      const siteButtons = page
        .locator("taro-button-core")
        .filter({ hasText: /→$/ })
        .filter({ visible: true });
      await siteButtons.first().click();
      await page.getByText("进入与查询条件", { exact: true }).waitFor();
      await page.screenshot({ path: path.join(visual, "site-detail.png") });
      await readOnlyConditions(page);
      await back(page);
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      await back(page);
      await page
        .getByText("鱼类图鉴", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor({ state: "hidden" });
      await page
        .getByLabel("取消置顶鲤鱼", { exact: true })
        .filter({ visible: true })
        .waitFor();
      return {
        carpOrdinaryAngler: 45,
        qualityPrices: [45, 55, 67, 90],
        myConditionsPropagate: true,
        detailSiteBack: true,
        nativeIcon,
      };
    });
    await check("home-reentry-restores-fish-query", async () => {
      await choose(page, "季节筛选", 4);
      await choose(page, "结果排序", 1);
      await catalogueHome(page);
      await openFishList(page);
      assert.equal(await visibleInput(page).inputValue(), "鲤鱼");
      for (const [label, index] of [
        ["季节筛选", "4"],
        ["结果排序", "1"],
      ]) {
        const picker = page
          .locator("taro-picker-core")
          .filter({ has: page.getByLabel(label, { exact: true }) })
          .filter({ visible: true });
        assert.equal(
          await picker.locator('input[type="hidden"]').first().inputValue(),
          index,
        );
      }
      await page
        .getByLabel("取消置顶鲤鱼", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await choose(page, "季节筛选", 0);
      await choose(page, "结果排序", 0);
      return { search: "鲤鱼", seasonAndSortRestored: true, pinRestored: true };
    });
    await check("mod-environment-and-unified-pins", async () => {
      await openMy(page);
      assert.equal(modPacks.length, 9);
      assert.equal(
        await page.getByLabel("内容环境", { exact: true }).count(),
        0,
      );
      await withSettingsSection(page, "mods", async () => {
        for (const pack of modPacks) await modSwitch(page, pack).waitFor();
      });
      const independent = [];
      for (const pack of modPacks) {
        await selectMods(page, modPacks, [pack.id]);
        await openFishList(page);
        await visibleInput(page).fill("");
        independent.push({
          id: pack.id,
          fish: await assertFishScope(page, currentData, [pack.id]),
        });
        await readOnlyConditions(page);
        await openMy(page);
        assert.equal(await pickerIndex(page, "钓鱼5级职业"), "1");
        assert.equal(await pickerIndex(page, "钓鱼10级职业"), "1");
      }
      await selectMods(page, modPacks, ["SVE"]);
      await openFishList(page);
      await visibleInput(page).fill("");
      const sveFishCount = await assertFishScope(page, currentData, ["SVE"]);
      const sveSiteCount = await assertSiteScope(page, currentData, ["SVE"]);
      await openFishList(page);
      const modFish = currentData.profiles.modded.fish.find(
        (fish) => fish.contentPack === "SVE",
      );
      const modSite = currentData.profiles.modded.sites.find(
        (site) => site.contentPack === "SVE",
      );
      assert(modFish && modSite);
      await visibleInput(page).fill(modFish.name);
      await page.getByLabel(`置顶${modFish.name}`, { exact: true }).click();
      if (
        !(await page
          .getByLabel("内容来源", { exact: true })
          .filter({ visible: true })
          .count())
      )
        await page
          .getByText("更多筛选 +", { exact: true })
          .filter({ visible: true })
          .click();
      const svePacks = currentData.profiles.modded.contentPacks.filter((pack) =>
        ["V", "SVE"].includes(pack.id),
      );
      const sveSites = currentData.profiles.modded.sites.filter((site) =>
        ["V", "SVE"].includes(site.contentPack),
      );
      await choose(
        page,
        "内容来源",
        svePacks.findIndex((pack) => pack.id === "SVE") + 1,
      );
      await choose(
        page,
        "钓点",
        sveSites.findIndex((site) => site.id === modSite.id) + 1,
      );
      await openMy(page);
      await selectMods(page, modPacks, ["RSV"]);
      await openFishList(page);
      await page.getByText("没有符合条件的鱼类", { exact: true }).waitFor();
      assert.equal(await pickerIndex(page, "内容来源"), "0");
      assert.equal(await pickerIndex(page, "钓点"), "0");
      await visibleInput(page).fill("");
      const rsvFishCount = await assertFishScope(page, currentData, ["RSV"]);
      const rsvSiteCount = await assertSiteScope(page, currentData, ["RSV"]);
      await openFishList(page);
      const hiddenSites = currentData.profiles.modded.sites.filter(
        (site) => site.contentPack === "SVE",
      );
      const hiddenSiteIds = new Set(hiddenSites.map((site) => site.id));
      const crossFish = currentData.profiles.modded.fish.find(
        (fish) =>
          fish.contentPack === "V" &&
          fish.habitats.some((habitat) =>
            habitat.siteIds.some((id) => hiddenSiteIds.has(id)),
          ),
      );
      assert(
        crossFish,
        "A native fish has a relationship owned by the unselected SVE",
      );
      await visibleInput(page).fill(crossFish.name);
      await page
        .getByLabel(`查看${crossFish.name}详情`, { exact: true })
        .click();
      const crossCapture = page
        .getByRole("region", { name: "捕获资料", exact: true })
        .filter({ visible: true });
      await crossCapture.waitFor();
      assert.deepEqual(
        (
          await crossCapture
            .locator("[data-habitat-id]")
            .evaluateAll((elements) =>
              elements.map((element) =>
                element.getAttribute("data-habitat-id"),
              ),
            )
        ).sort(),
        crossFish.habitats
          .filter((habitat) => ["V", "RSV"].includes(habitat.contentPack))
          .map((habitat) => habitat.id)
          .sort(),
      );
      const linkedNames = (
        await page.getByRole("button").allTextContents()
      ).map((text) => text.replace(/\s*→\s*$/, "").trim());
      for (const site of hiddenSites)
        assert(
          !linkedNames.includes(site.name),
          `Hidden site is not linked: ${site.id}`,
        );
      await readOnlyConditions(page);
      await openMy(page);
      const noFishPack = modPacks.find(
        (pack) =>
          !currentData.profiles.modded.fish.some(
            (fish) => fish.contentPack === pack.id,
          ) &&
          !currentData.profiles.modded.sites.some(
            (site) => site.contentPack === pack.id,
          ),
      );
      assert(noFishPack);
      await selectMods(page, modPacks, [noFishPack.id]);
      await openFishList(page);
      await visibleInput(page).fill("");
      await assertFishScope(page, currentData, [noFishPack.id]);
      const originalFish = new Map(
        currentData.profiles.vanilla.fish.map((fish) => [fish.id, fish]),
      );
      const changedFish = currentData.profiles.modded.fish.find(
        (fish) =>
          fish.contentPack === "V" &&
          fish.habitats.filter((habitat) => habitat.contentPack === "V")
            .length !== originalFish.get(fish.id)?.habitats.length &&
          fish.habitats
            .filter((habitat) => habitat.contentPack === "V")
            .every((habitat) =>
              habitat.siteIds.every(
                (id) =>
                  currentData.profiles.modded.sites.find(
                    (site) => site.id === id,
                  )?.contentPack === "V",
              ),
            ),
      );
      assert(
        changedFish,
        "Current Mod facts differ from vanilla facts for a native fish",
      );
      await visibleInput(page).fill(changedFish.name);
      await page
        .getByLabel(`查看${changedFish.name}详情`, { exact: true })
        .click();
      const changedCapture = page
        .getByRole("region", { name: "捕获资料", exact: true })
        .filter({ visible: true });
      await changedCapture.waitFor();
      const captureIds = (
        await changedCapture
          .locator("[data-habitat-id]")
          .evaluateAll((elements) =>
            elements.map((element) => element.getAttribute("data-habitat-id")),
          )
      ).sort();
      assert.deepEqual(
        captureIds,
        changedFish.habitats
          .filter((habitat) => habitat.contentPack === "V")
          .map((habitat) => habitat.id)
          .sort(),
      );
      assert.notDeepEqual(
        captureIds,
        originalFish
          .get(changedFish.id)
          .habitats.map((habitat) => habitat.id)
          .sort(),
      );
      await openMy(page);
      await selectMods(page, modPacks, ["SVE", "RSV"]);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("钓鱼5级职业", { exact: true }).waitFor();
      await withSettingsSection(page, "mods", async () => {
        for (const pack of modPacks)
          assert.equal(
            await modSwitch(page, pack).isChecked(),
            ["SVE", "RSV"].includes(pack.id),
          );
      });
      await openFishList(page);
      await visibleInput(page).fill("");
      const combinedFishCount = await assertFishScope(page, currentData, [
        "SVE",
        "RSV",
      ]);
      await page
        .getByLabel(`取消置顶${modFish.name}`, { exact: true })
        .waitFor();
      const combinedSiteCount = await assertSiteScope(page, currentData, [
        "SVE",
        "RSV",
      ]);
      await openMy(page);
      await selectMods(page, modPacks, []);
      await openFishList(page);
      await visibleInput(page).fill("");
      const vanillaFishCount = await assertFishScope(page, currentData, []);
      await page.getByLabel("取消置顶鲤鱼", { exact: true }).waitFor();
      const vanillaSiteCount = await assertSiteScope(page, currentData, []);
      await openMy(page);
      await selectMods(page, modPacks, allMods);
      await openFishList(page);
      await visibleInput(page).fill("");
      const allFishCount = await assertFishScope(page, currentData, allMods);
      await page
        .getByLabel(`取消置顶${modFish.name}`, { exact: true })
        .waitFor();
      const allSiteCount = await assertSiteScope(page, currentData, allMods);
      await openFishList(page);
      return {
        independent,
        SVE: { fish: sveFishCount, sites: sveSiteCount },
        RSV: { fish: rsvFishCount, sites: rsvSiteCount },
        combined: { fish: combinedFishCount, sites: combinedSiteCount },
        vanilla: { fish: vanillaFishCount, sites: vanillaSiteCount },
        all: { fish: allFishCount, sites: allSiteCount },
        hiddenModPinRestored: modFish.id,
        hiddenFiltersCleared: true,
        hiddenSiteReferencesRemoved: hiddenSites.length,
        selectedModsSurvivedReload: ["SVE", "RSV"],
        nonFishModUsesModdedFacts: {
          selectedMod: noFishPack.id,
          nativeId: changedFish.id,
          captureCount: captureIds.length,
          vanillaCaptureCount: originalFish.get(changedFish.id).habitats.length,
        },
      };
    });
    await check(
      "my-event-prices-persist-and-vanilla-is-unaffected",
      async () => {
        await openMy(page);
        await selectMods(page, modPacks, ["RSV"]);
        await openFishList(page);
        const applicable = currentData.profiles.modded.fish.find(
          (fish) =>
            fish.contentPack === "RSV" &&
            fish.prices[2][0] !== fish.riveraPrices[2][0],
        );
        assert(applicable, "Current Mod facts include an event-eligible fish");
        await visibleInput(page).fill(applicable.name);
        await ordinaryPrice(page, applicable.name, applicable.prices[2][0]);
        await openMy(page);
        await setSettingsSwitch(page, "events", "里维拉鱼价事件", true);
        await openFishList(page);
        await readOnlyConditions(page);
        await ordinaryPrice(
          page,
          applicable.name,
          applicable.riveraPrices[2][0],
        );
        await page
          .getByText("渔夫 → 垂钓者 · 里维拉事件", { exact: true })
          .filter({ visible: true })
          .waitFor();
        await page.reload({ waitUntil: "networkidle" });
        await ordinaryPrice(
          page,
          applicable.name,
          applicable.riveraPrices[2][0],
        );
        await openMy(page);
        assert(await readSettingsSwitch(page, "events", "里维拉鱼价事件"));
        assert.equal(await pickerIndex(page, "钓鱼5级职业"), "1");
        assert.equal(await pickerIndex(page, "钓鱼10级职业"), "1");
        await selectMods(page, modPacks, ["SVE"]);
        await openFishList(page);
        await page.getByText("没有符合条件的鱼类", { exact: true }).waitFor();
        await visibleInput(page).fill("鲤鱼");
        await ordinaryPrice(page, "鲤鱼", 45);
        await page
          .getByText("渔夫 → 垂钓者", { exact: true })
          .filter({ visible: true })
          .waitFor();
        await openMy(page);
        assert(await readSettingsSwitch(page, "events", "里维拉鱼价事件"));
        await selectMods(page, modPacks, []);
        await openFishList(page);
        await ordinaryPrice(page, "鲤鱼", 45);
        await openMy(page);
        assert(await readSettingsSwitch(page, "events", "里维拉鱼价事件"));
        await selectMods(page, modPacks, ["RSV"]);
        await openFishList(page);
        await visibleInput(page).fill(applicable.name);
        await ordinaryPrice(
          page,
          applicable.name,
          applicable.riveraPrices[2][0],
        );
        await openMy(page);
        for (const name of skillNames.filter((name) => name !== "钓鱼")) {
          assert.equal(await pickerIndex(page, `${name}5级职业`), "2");
          assert.equal(await pickerIndex(page, `${name}10级职业`), "1");
        }
        await selectMods(page, modPacks, allMods);
        await setSettingsSwitch(page, "events", "里维拉鱼价事件", false);
        await openFishList(page);
        await visibleInput(page).fill("");
        return {
          nativeId: applicable.id,
          ordinaryBeforeEvent: applicable.prices[2][0],
          ordinaryAfterEvent: applicable.riveraPrices[2][0],
          eventAndProfessionSurvivedReload: true,
          vanillaCarpUnaffected: 45,
          eventSelectionPreservedInVanilla: true,
          nonRSVCarpUnaffected: 45,
          RSVOnlyRestoresEventPrice: true,
        };
      },
    );
    await check("season-and-price-sort", async () => {
      await choose(page, "季节筛选", 4);
      assert.equal(
        await page.getByLabel("查看传说之鱼详情", { exact: true }).count(),
        0,
      );
      assert.equal(
        await page.getByLabel("查看冰川鱼详情", { exact: true }).count(),
        1,
      );
      await choose(page, "结果排序", 1);
      await choose(page, "季节筛选", 0);
      const prices = await page
        .getByRole("list", { name: "鱼类查询结果", exact: true })
        .getByRole("listitem")
        .getByLabel(/^售价 /)
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("aria-label")),
        );
      const amounts = prices.map((value) =>
        Number(value.match(/^售价 ([\d.]+)(?:-[\d.]+)? g$/)?.[1]),
      );
      assert(amounts.length > 0);
      assert(amounts.every(Number.isFinite));
      assert(
        amounts.every(
          (value, index) => index === 0 || amounts[index - 1] >= value,
        ),
      );
      return {
        seasonExcludesSpringLegend: true,
        sortedOrdinaryPrices: amounts.length,
      };
    });
    await check("narrow-and-landscape-layout", async () => {
      for (const viewport of [
        { width: 360, height: 780 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(viewport);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
      }
      return { viewports: ["360x780", "844x390"] };
    });
    await check("nonzero-scroll-restoration", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      const entry = fishEntries(page).nth(25);
      await entry.scrollIntoViewIfNeeded();
      const label = await entry.getAttribute("aria-label");
      assert(label);
      const before = await entry.boundingBox();
      assert(before);
      const scrollBefore = await page.evaluate(() =>
        Math.max(
          window.scrollY,
          ...[...document.querySelectorAll("*")].map(
            (element) => element.scrollTop,
          ),
        ),
      );
      assert(scrollBefore > 500);
      await entry.tap();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      await back(page);
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor({ state: "hidden" });
      const restored = page.getByLabel(label, { exact: true });
      await restored.waitFor({ state: "visible" });
      await page.waitForFunction(
        ({ label, y }) => {
          const element = [...document.querySelectorAll("[aria-label]")].find(
            (element) =>
              element.getAttribute("aria-label") === label &&
              element.getBoundingClientRect().width > 0,
          );
          return element && Math.abs(element.getBoundingClientRect().y - y) < 3;
        },
        { label, y: before.y },
      );
      await restored.tap();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      await page.goBack();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor({ state: "hidden" });
      await restored.waitFor({ state: "visible" });
      await catalogueHome(page);
      await openFishList(page);
      await restored.waitFor({ state: "visible" });
      await page.waitForFunction(
        ({ label, y }) => {
          const element = [...document.querySelectorAll("[aria-label]")].find(
            (element) =>
              element.getAttribute("aria-label") === label &&
              element.getBoundingClientRect().width > 0,
          );
          return element && Math.abs(element.getBoundingClientRect().y - y) < 3;
        },
        { label, y: before.y },
      );
      return {
        scrollBefore,
        restoredEntry: label,
        tolerancePx: 3,
        browserBack: true,
        categoryHomeReentry: true,
      };
    });
    await check("crop-directory-native-search-and-data", async () => {
      if (onlyCrops) {
        await openFishList(page);
        await visibleInput(page).fill("鲤鱼");
        const unpin = page
          .getByLabel("取消置顶鲤鱼", { exact: true })
          .filter({ visible: true });
        if (!(await unpin.count()))
          await page
            .getByLabel("置顶鲤鱼", { exact: true })
            .filter({ visible: true })
            .click();
        await unpin.waitFor();
      }
      await openMy(page);
      await selectMods(page, modPacks, []);
      await choose(page, "耕种5级职业", 0);
      await openCropList(page);
      await resetCropQuery(page);
      const expected = selectedCropFacts(cropData, []);
      const count = await assertCropScope(page, expected);
      const ancient = expected.find((crop) => crop.id === "454");
      assert(ancient && ancient.plantings.length > 0);
      const searchTerms = [
        ancient.name,
        ancient.en.toLowerCase(),
        "(O)454",
        ancient.plantings[0].seed.name,
      ];
      for (const term of searchTerms) {
        await visibleInput(page).fill(term);
        await page
          .getByLabel(`查看${ancient.name}作物详情`, { exact: true })
          .waitFor();
        await ordinaryCropPrice(page, ancient.name, 550);
      }
      await visibleInput(page).fill("未收录的作物查询");
      await page.getByText("没有符合条件的作物", { exact: true }).waitFor();
      await visibleInput(page).fill("");
      await assertCropScope(page, expected);
      await readOnlyConditions(page);
      await page.waitForFunction(() => {
        const images = [
          ...document.querySelectorAll("taro-image-core img"),
        ].filter((element) => element.getBoundingClientRect().width > 0);
        return (
          images.length > 0 &&
          images.every((image) => image.complete && image.naturalWidth > 0)
        );
      });
      await page.screenshot({ path: path.join(visual, "crop-list.png") });
      return {
        count,
        searchTerms,
        nativeAncientFruitPrice: 550,
        flowerCategoryExcluded: true,
      };
    });
    await check("crop-season-source-and-price-sort", async () => {
      const vanilla = selectedCropFacts(cropData, []);
      const seasonal = [];
      for (const [season, label] of [
        ["spring", "春季"],
        ["summer", "夏季"],
        ["fall", "秋季"],
        ["winter", "冬季"],
        ["special", "种植限制"],
      ]) {
        await page.getByLabel(`筛选${label}作物`, { exact: true }).click();
        const expected = vanilla.filter((crop) =>
          crop.plantings.some((planting) =>
            season === "special"
              ? planting.special
              : planting.seasons.includes(season),
          ),
        );
        seasonal.push({ season, count: await assertCropScope(page, expected) });
      }
      await page.getByLabel("筛选全部作物", { exact: true }).click();
      await choose(page, "作物结果排序", 1);
      const prices = await page
        .getByRole("list", { name: "作物查询结果", exact: true })
        .getByLabel(/^售价 /)
        .evaluateAll((elements) =>
          elements.map((element) =>
            Number(
              element
                .getAttribute("aria-label")
                .match(/^售价 ([\d.]+)(?:-[\d.]+)? g$/)?.[1],
            ),
          ),
        );
      assert(prices.length > 0 && prices.every(Number.isFinite));
      assert(
        prices.every(
          (value, index) => index === 0 || prices[index - 1] >= value,
        ),
      );
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await openCropList(page);
      await resetCropQuery(page);
      const sve = selectedCropFacts(cropData, ["SVE"]);
      await assertCropScope(page, sve);
      const packs = cropData.profiles.modded.contentPacks.filter((pack) =>
        ["V", "SVE"].includes(pack.id),
      );
      const sveIndex = packs.findIndex((pack) => pack.id === "SVE") + 1;
      assert(sveIndex > 0);
      await choose(page, "作物内容来源", sveIndex);
      const sourceCount = await assertCropScope(
        page,
        sve.filter((crop) => crop.contentPack === "SVE"),
      );
      await readOnlyConditions(page);
      return {
        seasonal,
        descendingPrices: prices.length,
        selectedSource: "SVE",
        sourceCount,
      };
    });
    await check("crop-quality-profession-growth-and-seed-facts", async () => {
      await openMy(page);
      await selectMods(page, modPacks, []);
      await choose(page, "耕种5级职业", 2);
      await choose(page, "耕种10级职业", 0);
      await openCropList(page);
      await resetCropQuery(page);
      await visibleInput(page).fill("(O)454");
      await ordinaryCropPrice(page, "上古水果", 605);
      await page.getByLabel("查看上古水果作物详情", { exact: true }).click();
      await page.getByText("售价与食用", { exact: true }).waitFor();
      const ancient = cropData.profiles.vanilla.crops.find(
        (crop) => crop.id === "454",
      );
      assert(ancient);
      await assertCropMatrix(page, ancient, true);
      const seasons = page
        .getByLabel("生长季节", { exact: true })
        .filter({ visible: true });
      for (const season of ["春季", "夏季", "秋季"])
        await seasons.getByText(season, { exact: true }).waitFor();
      await page.getByLabel("当前成熟天数 28 天", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByText("种子与种植条件", { exact: true })
          .filter({ visible: true })
          .count(),
        0,
      );
      for (const fact of ["收获经验", "镰刀收割", "爬架"])
        await page
          .getByText(fact, { exact: true })
          .filter({ visible: true })
          .waitFor();
      await page.getByText("用途与关联", { exact: true }).waitFor();
      await page.getByText(/不可食用，能量和生命恢复不适用/).waitFor();
      await readOnlyConditions(page);
      const planting = ancient.plantings[0];
      assert(
        planting && planting.growthDays === 28 && planting.regrowDays === 7,
      );
      if (planting.harvestExperience !== null)
        await page
          .getByText(`${planting.harvestExperience} EXP`, { exact: true })
          .filter({ visible: true })
          .waitFor();
      await page
        .getByLabel(`查看${planting.seed.name}种子详情`, { exact: true })
        .filter({ visible: true })
        .waitFor();
      await openMy(page);
      await choose(page, "耕种10级职业", 2);
      await openCropList(page);
      await page.getByLabel("查看上古水果作物详情", { exact: true }).click();
      await page
        .getByLabel(`当前成熟天数 ${planting.growth.cells[2][0]} 天`, {
          exact: true,
        })
        .waitFor();
      await page
        .getByLabel("农业学家：已生效", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByLabel("肥料：未生效", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByLabel("临水：未生效", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await readOnlyConditions(page);
      const nativeIcon = await assertNativeDetailImageScale(page);
      const matrixColumns = await assertCropMatrixLayout(page);
      await page.screenshot({ path: path.join(visual, "crop-detail.png") });
      await back(page);
      assert.equal(await visibleInput(page).inputValue(), "(O)454");
      return {
        nativeId: "454",
        tillerPrices: [605, 755, 907, 1210],
        baseGrowthDays: 28,
        agriculturistScenarioDays: planting.growth.cells[2][0],
        regrowDays: 7,
        seedId: planting.seed.id,
        nativeIcon,
        matrixColumns,
      };
    });
    await check("crop-seed-navigation-native-identity-and-return", async () => {
      await openMy(page);
      await selectMods(page, modPacks, []);
      await openCropList(page);
      await resetCropQuery(page);
      await visibleInput(page).fill("(O)454");
      await page.getByLabel("查看上古水果作物详情", { exact: true }).click();
      const ancient = cropData.profiles.vanilla.crops.find(
        (crop) => crop.id === "454",
      );
      assert(ancient);
      const seed = ancient.plantings[0].seed;
      const cropUrl = page.url();
      await page
        .getByLabel(`查看${seed.name}种子详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByLabel("种子详情", { exact: true })
        .filter({ visible: true })
        .waitFor();
      assert.equal(nativeDetailId(page), seed.id);
      await page
        .getByText(seed.name, { exact: true })
        .filter({ visible: true })
        .waitFor();
      const activeSeed = page
        .getByLabel("种子详情", { exact: true })
        .filter({ visible: true });
      await activeSeed.getByText("种子价格", { exact: true }).waitFor();
      await activeSeed.getByLabel("种子生长周期", { exact: true }).waitFor();
      await activeSeed.getByLabel("种子复收周期", { exact: true }).waitFor();
      assert.equal(
        (
          await activeSeed
            .getByLabel("种子购买参考", { exact: true })
            .innerText()
        ).trim(),
        "当前资料未明确",
        "An existing non-shop acquisition method does not fabricate a stable gold purchase quote",
      );
      await assertSeedAcquisition(page, seed, []);
      for (const method of seed.acquisition.methods)
        await activeSeed.getByText(method.label, { exact: true }).waitFor();
      for (const removed of [
        "收获经验",
        "镰刀收割",
        "爬架",
        "参考收获量",
        "基础售价",
        "基础成熟",
      ])
        assert.equal(
          await activeSeed.getByText(removed, { exact: true }).count(),
          0,
          `${removed} stays in crop details`,
        );
      assert.equal(
        await activeSeed
          .getByRole("table", { name: "售价与食用", exact: true })
          .count(),
        0,
      );
      await readOnlyConditions(page);
      const lifecycleLayout = await assertSeedSummaryLayout(page);
      await page
        .getByLabel(`查看${ancient.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await cropMatrix(page).waitFor();
      assert.equal(nativeDetailId(page), ancient.id);
      await back(page);
      await page
        .getByLabel("种子详情", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await back(page);
      assert.equal(page.url(), cropUrl);
      await back(page);
      assert.equal(await visibleInput(page).inputValue(), "(O)454");

      await openMy(page);
      await selectMods(page, modPacks, ["MC"]);
      await openCropList(page);
      await resetCropQuery(page);
      const facts = selectedCropFacts(cropData, ["MC"]);
      // Pick an unambiguous native suffix because the query deliberately supports
      // substring matches, while all four harvested peppers share a Chinese name.
      const pepper = facts.find(
        (crop) => crop.id === "Cornucopia_BellPepperGreen",
      );
      assert(pepper);
      const pepperSeed = pepper.plantings.find(
        (planting) => planting.seed.id === "Cornucopia_BellPepperSeeds",
      )?.seed;
      assert(pepperSeed);
      const pepperRelations = facts.flatMap((crop) =>
        crop.plantings
          .filter((planting) => planting.seed.id === pepperSeed.id)
          .map((planting) => ({ crop, planting })),
      );
      assert.equal(
        pepperRelations.length,
        4,
        "Real same-name crop alternatives retain four native identities",
      );
      await visibleInput(page).fill(`(O)${pepper.id}`);
      await page
        .getByLabel(`查看${pepper.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByLabel(`查看${pepperSeed.name}种子详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByLabel("种子详情", { exact: true })
        .filter({ visible: true })
        .waitFor();
      const related = page
        .getByRole("list", { name: "收获作物", exact: true })
        .filter({ visible: true });
      assert.equal(
        await related.getByRole("listitem").count(),
        pepperRelations.length,
      );
      const linkedIds = [];
      for (let index = 0; index < pepperRelations.length; index++) {
        await related
          .getByRole("listitem")
          .nth(index)
          .getByLabel(/^查看.*作物详情$/)
          .click();
        await cropMatrix(page).waitFor();
        linkedIds.push(nativeDetailId(page));
        await back(page);
      }
      assert.deepEqual(
        linkedIds.sort(),
        pepperRelations.map(({ crop }) => crop.id).sort(),
      );
      await page.screenshot({ path: path.join(visual, "seed-detail.png") });
      await openCropList(page);
      await resetCropQuery(page);
      const sprouts = facts.find(
        (crop) => crop.id === "Cornucopia_BeanSprouts",
      );
      assert(sprouts && sprouts.plantings.length === 2);
      await visibleInput(page).fill(`(O)${sprouts.id}`);
      await page
        .getByLabel(`查看${sprouts.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      const seedLink = page
        .getByLabel(`查看${sprouts.plantings[0].seed.name}种子详情`, {
          exact: true,
        })
        .filter({ visible: true });
      await seedLink.waitFor();
      assert.equal(
        await seedLink.count(),
        1,
        "One seed appears once in the compact seed row",
      );
      await seedLink.click();
      const variants = page
        .getByRole("list", { name: "收获作物", exact: true })
        .filter({ visible: true });
      await variants.waitFor();
      const sproutSeedId = sprouts.plantings[0].seed.id;
      const sproutSeedRelations = facts.flatMap((crop) =>
        crop.plantings
          .filter((planting) => planting.seed.id === sproutSeedId)
          .map((planting) => ({ crop, planting })),
      );
      const sproutCropIds = [
        ...new Set(sproutSeedRelations.map(({ crop }) => crop.id)),
      ];
      assert.equal(
        await variants.getByRole("listitem").count(),
        sproutCropIds.length,
        "Harvest links deduplicate native crop IDs without rendering their detail facts",
      );
      const seedNotes = page
        .getByLabel("种子详情", { exact: true })
        .filter({ visible: true });
      await seedNotes
        .getByText(/提前收获/)
        .first()
        .waitFor();
      await seedNotes
        .getByText(/成熟收获/)
        .first()
        .waitFor();
      await readOnlyConditions(page);
      await openCropList(page);
      await resetCropQuery(page);

      const hiddenSeed = cropData.profiles.modded.crops
        .flatMap((crop) => crop.plantings)
        .find((planting) => planting.seed.contentPack === "SVE")?.seed;
      assert(hiddenSeed);
      const invalidPage = await context.newPage();
      const pageErrors = [];
      invalidPage.on("pageerror", (error) => pageErrors.push(error.message));
      try {
        for (const invalid of ["missing-seed", "454", hiddenSeed.id]) {
          await invalidPage.goto(
            `${url}/#/crop/pages/seed/index?id=${encodeURIComponent(invalid)}`,
            { waitUntil: "networkidle" },
          );
          await invalidPage
            .getByText("当前资料中没有这项种子", { exact: true })
            .waitFor();
          assert.equal(
            await invalidPage
              .getByRole("list", { name: "收获作物", exact: true })
              .count(),
            0,
          );
        }
        assert.deepEqual(pageErrors, []);
      } finally {
        await invalidPage.close();
      }
      return {
        nativeSeedId: seed.id,
        nativeCropId: ancient.id,
        seedToCropToSeedReturn: true,
        lifecycleLayout,
        cropQueryPreserved: "(O)454",
        sameNameCropIds: linkedIds,
        seedWithAlternateRules: sprouts.plantings.map(
          (planting) => planting.ruleId,
        ),
        invalidSeedAndHarvestIdRejected: true,
        hiddenModSeedRejected: hiddenSeed.id,
      };
    });
    await check("crop-seed-reference-layout-and-acquisition", async () => {
      await openMy(page);
      await selectMods(page, modPacks, []);
      await choose(page, "耕种5级职业", 0);
      await openCropList(page);
      await resetCropQuery(page);
      const parsnip = cropData.profiles.vanilla.crops.find(
        (crop) => crop.id === "24",
      );
      assert(parsnip);
      const planting = parsnip.plantings.find((item) => item.seed.id === "472");
      assert(
        planting && planting.growthDays === 4 && planting.regrowDays === null,
      );
      await visibleInput(page).fill("(O)24");
      await page
        .getByLabel(`查看${parsnip.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByLabel(`查看${planting.seed.name}种子详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await seedView(page).waitFor();
      const parsnipGrowth = seedView(page).getByLabel("种子生长周期", {
        exact: true,
      });
      await parsnipGrowth.waitFor();
      assert.equal((await parsnipGrowth.innerText()).trim(), "4 天");
      assert.equal(
        (
          await seedView(page)
            .getByLabel("种子复收周期", { exact: true })
            .innerText()
        ).trim(),
        "—",
      );
      const purchase = await seedView(page)
        .getByLabel("种子购买参考", { exact: true })
        .innerText();
      assert.match(
        purchase.replace(/\s/g, ""),
        /^20–25g$/,
        "Reference purchase quotes differ from native seed sale value",
      );
      assert.match(
        (
          await seedView(page)
            .getByLabel("作物普通品质售价", { exact: true })
            .innerText()
        ).replace(/\s/g, ""),
        /^35g$/,
      );
      const offers = planting.seed.acquisition.offers;
      assert(
        offers.some(
          (offer) =>
            offer.shopId === "SeedShop" &&
            offer.kind === "gold" &&
            offer.price === 20,
        ),
      );
      assert(
        offers.some(
          (offer) =>
            offer.shopId === "Joja" &&
            offer.kind === "gold" &&
            offer.price === 25,
        ),
      );
      const nativeOffers = await assertSeedAcquisition(page, planting.seed, []);
      const lifecycleLayout = await assertSeedSummaryLayout(page);
      for (const removed of [
        "收获经验",
        "镰刀收割",
        "爬架",
        "参考收获量",
        "基础售价",
      ])
        assert.equal(
          await seedView(page).getByText(removed, { exact: true }).count(),
          0,
        );
      await seedView(page).getByText("详细信息", { exact: true }).waitFor();
      await seedView(page)
        .getByText(planting.seed.description, { exact: true })
        .waitFor();
      await seedView(page)
        .getByLabel(`查看${parsnip.name}作物详情`, { exact: true })
        .waitFor();
      await readOnlyConditions(page);
      await page.screenshot({ path: path.join(visual, "seed-reference.png") });
      await back(page);
      await cropMatrix(page).waitFor();
      assert.equal(nativeDetailId(page), parsnip.id);
      await back(page);
      assert.equal(await visibleInput(page).inputValue(), "(O)24");

      await openMy(page);
      await selectMods(page, modPacks, allMods);
      await openCropList(page);
      await resetCropQuery(page);
      const allFacts = selectedCropFacts(cropData, allMods);
      const tradedCrop = allFacts.find(
        (crop) =>
          allFacts.filter((other) => other.name === crop.name).length === 1 &&
          crop.plantings.some((item) =>
            item.seed.acquisition.offers.some(
              (offer) => offer.kind === "trade",
            ),
          ),
      );
      assert(tradedCrop, "Actual current records supply a material exchange");
      const tradedSeed = tradedCrop.plantings.find((item) =>
        item.seed.acquisition.offers.some((offer) => offer.kind === "trade"),
      ).seed;
      await visibleInput(page).fill(`(O)${tradedCrop.id}`);
      await page
        .getByLabel(`查看${tradedCrop.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByLabel(`查看${tradedSeed.name}种子详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await seedView(page).waitFor();
      const tradeOfferIds = await assertSeedAcquisition(
        page,
        tradedSeed,
        allMods,
      );
      await readOnlyConditions(page);
      const crossOwner = allFacts.find(
        (crop) =>
          crop.contentPack === "V" &&
          crop.plantings.some(
            (item) =>
              item.seed.contentPack === "V" &&
              item.seed.acquisition.offers.some((offer) =>
                offer.contentPacks.some((id) => id !== "V" && id !== "AM"),
              ),
          ),
      );
      let filteredOfferIds = null;
      if (crossOwner) {
        const originalSeed = crossOwner.plantings.find(
          (item) =>
            item.seed.contentPack === "V" &&
            item.seed.acquisition.offers.some((offer) =>
              offer.contentPacks.some((id) => id !== "V" && id !== "AM"),
            ),
        ).seed;
        await openMy(page);
        await selectMods(page, modPacks, ["AM"]);
        await openCropList(page);
        await resetCropQuery(page);
        await visibleInput(page).fill(`(O)${crossOwner.id}`);
        await page
          .getByLabel(`查看${crossOwner.name}作物详情`, { exact: true })
          .filter({ visible: true })
          .click();
        await page
          .getByLabel(`查看${originalSeed.name}种子详情`, { exact: true })
          .filter({ visible: true })
          .click();
        await seedView(page).waitFor();
        filteredOfferIds = await assertSeedAcquisition(page, originalSeed, [
          "AM",
        ]);
        assert(
          filteredOfferIds.length < originalSeed.acquisition.offers.length,
          "Disabling shop owners removes their quote identities while retaining a vanilla seed",
        );
      }
      return {
        nativeSeedId: "472",
        currentGrowthDays: 4,
        repeat: null,
        purchaseGoldRange: [20, 25],
        currentCropPrice: 35,
        nativeOffers,
        lifecycleLayout,
        fruitDetailsOnlyThroughLink: true,
        tradedSeedId: tradedSeed.id,
        tradeOfferIds,
        crossOwnerOfferFilter: filteredOfferIds,
      };
    });
    await check("crop-seed-sve-joja-native-prices", async () => {
      const jojaRows = async (target) =>
        seedView(target)
          .getByRole("list", { name: "种子获取方式", exact: true })
          .locator("[data-offer-id]")
          .evaluateAll((elements) =>
            elements
              .map((element) => ({
                identity: JSON.parse(element.getAttribute("data-offer-id")),
                text: element.innerText.replace(/\s/g, ""),
              }))
              .filter((row) => row.identity[1] === "Joja"),
          );
      const openParsnipSeed = async () => {
        await openCropList(page);
        await resetCropQuery(page);
        await visibleInput(page).fill("(O)24");
        const crop = cropData.profiles.vanilla.crops.find(
          (item) => item.id === "24",
        );
        const seed = crop.plantings.find((item) => item.seed.id === "472").seed;
        await page
          .getByLabel(`查看${crop.name}作物详情`, { exact: true })
          .filter({ visible: true })
          .click();
        await page
          .getByLabel(`查看${seed.name}种子详情`, { exact: true })
          .filter({ visible: true })
          .click();
        await seedView(page).waitFor();
      };
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await openParsnipSeed();
      const sveRows = await jojaRows(page);
      // Independent source expectations: SVE 1.15.11's native Data/Shops
      // multiplies the 20g seed purchase value by .9 or .7. Event 502261
      // broadens stock seasons; it does not introduce another price markup.
      const expected = [
        ["FlashShifter.StardewValleyExpandedCP_Parsnip_Seeds", 18, "前购买。"],
        [
          "FlashShifter.StardewValleyExpandedCP_Warehouse_Parsnip_Seeds",
          18,
          "后购买。",
        ],
        [
          "FlashShifter.StardewValleyExpandedCP_JojaDay_Parsnip_Seeds",
          14,
          "仅Joja日购买。",
        ],
      ];
      assert.equal(sveRows.length, expected.length);
      for (const [nativeRule, gold, condition] of expected) {
        const row = sveRows.find((item) => item.identity[2] === nativeRule);
        assert(row, `Native SVE purchase route ${nativeRule} is present`);
        assert(row.text.includes(`${gold}g`));
        assert(row.text.includes(condition));
        assert(!row.text.includes("25g"));
      }
      await readOnlyConditions(page);
      // The seed is a flower planting and has no entry in the default crop
      // list. Its own supported native seed route remains directly queryable.
      const sunflowerPage = await context.newPage();
      try {
        await sunflowerPage.goto(`${url}/#/crop/pages/seed/index?id=431`, {
          waitUntil: "networkidle",
        });
        await seedView(sunflowerPage).waitFor();
        const sunflowerRows = await jojaRows(sunflowerPage);
        assert.equal(sunflowerRows.length, 3);
        for (const row of sunflowerRows)
          assert(
            row.text.includes("180g"),
            "IgnoreShopPriceModifiers preserves the native 180g sunflower quote",
          );
        await readOnlyConditions(sunflowerPage);
      } finally {
        await sunflowerPage.close();
      }
      await openMy(page);
      await selectMods(page, modPacks, []);
      await openParsnipSeed();
      const vanillaRows = await jojaRows(page);
      assert.equal(vanillaRows.length, 2);
      assert(
        vanillaRows.some(
          (row) =>
            row.text.includes("25g") && row.text.includes("非Joja会员报价。"),
        ),
      );
      assert(
        vanillaRows.some(
          (row) =>
            row.text.includes("20g") && row.text.includes("Joja会员报价。"),
        ),
      );
      return {
        nativeSeedId: "472",
        sveRegular: 18,
        sveAfterWarehouseEvent: 18,
        sveJojaDay: 14,
        sunflowerNativeSeedId: "431",
        sunflowerAllRoutes: 180,
        vanillaNonMember: 25,
        vanillaMember: 20,
        switchRemovedSVERoutes: true,
      };
    });
    await check("crop-matrix-signed-restoration-and-zero-values", async () => {
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await choose(page, "耕种5级职业", 0);
      await openCropList(page);
      await resetCropQuery(page);
      const poisonous = selectedCropFacts(cropData, ["SVE"]).find(
        (crop) =>
          crop.id === "FlashShifter.StardewValleyExpandedCP_Slime_Berry",
      );
      assert(poisonous?.restoration);
      assert.deepEqual(poisonous.restoration.energy, [-25, -35, -45, -65]);
      assert.deepEqual(poisonous.restoration.health, [0, 0, 0, 0]);
      await visibleInput(page).fill(`(O)${poisonous.id}`);
      await page
        .getByLabel(`查看${poisonous.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await assertCropMatrix(page, poisonous, false);
      await assertCropMatrixLayout(page);
      assert.equal(
        await page
          .getByText(/不可食用，能量和生命恢复不适用/)
          .filter({ visible: true })
          .count(),
        0,
      );
      await readOnlyConditions(page);
      await back(page);
      return {
        nativeId: poisonous.id,
        energy: poisonous.restoration.energy,
        health: poisonous.restoration.health,
        zeroAndNegativePreserved: true,
      };
    });
    await check("crop-mod-pins-query-and-v10-persistence", async () => {
      // This focused crop group owns its cross-domain pin setup as well.
      await openFishList(page);
      await visibleInput(page).fill("鲤鱼");
      const pinFish = page
        .getByLabel("置顶鲤鱼", { exact: true })
        .filter({ visible: true });
      if (await pinFish.count()) await pinFish.click();
      await page
        .getByLabel("取消置顶鲤鱼", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await openCropList(page);
      await resetCropQuery(page);
      const modCrop = selectedCropFacts(cropData, ["SVE"]).find(
        (crop) => crop.contentPack === "SVE",
      );
      assert(modCrop);
      await visibleInput(page).fill(`(O)${modCrop.id}`);
      await page.getByLabel(`置顶${modCrop.name}`, { exact: true }).click();
      await page
        .getByLabel(`取消置顶${modCrop.name}`, { exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByLabel(`查看${modCrop.name}作物详情`, { exact: true })
          .count(),
        1,
      );
      await openMy(page);
      await selectMods(page, modPacks, []);
      await openCropList(page);
      await page.getByText("没有符合条件的作物", { exact: true }).waitFor();
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await openCropList(page);
      await page
        .getByLabel(`取消置顶${modCrop.name}`, { exact: true })
        .waitFor();
      await page.getByLabel("筛选春季作物", { exact: true }).click();
      await choose(page, "作物结果排序", 1);
      await visibleInput(page).fill("");
      await catalogueHome(page);
      await openCropList(page);
      assert.equal(
        await page
          .getByLabel("筛选春季作物", { exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
      assert.equal(await pickerIndex(page, "作物结果排序"), "1");
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("搜索作物", { exact: true }).waitFor();
      await expandCropFilters(page);
      assert.equal(
        await page
          .getByLabel("筛选春季作物", { exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
      assert.equal(await pickerIndex(page, "作物结果排序"), "1");
      assert(
        await page.evaluate(
          () => localStorage.getItem("stardew-mobile-preferences-v14") !== null,
        ),
      );
      await resetCropQuery(page);
      await visibleInput(page).fill(`(O)${modCrop.id}`);
      await page
        .getByLabel(`取消置顶${modCrop.name}`, { exact: true })
        .waitFor();
      await openFishList(page);
      await visibleInput(page).fill("鲤鱼");
      await page.getByLabel("取消置顶鲤鱼", { exact: true }).waitFor();
      await openCropList(page);
      await resetCropQuery(page);
      return {
        nativeId: modCrop.id,
        hiddenModPinRestored: true,
        uniquePinnedOccurrence: true,
        cropQuerySurvivedHomeAndReload: true,
        fishPinSurvived: true,
        storageVersion: 10,
      };
    });
    await check("crop-scroll-return-and-responsive-layout", async () => {
      const entry = cropEntries(page).nth(20);
      await entry.scrollIntoViewIfNeeded();
      const label = await entry.getAttribute("aria-label");
      const before = await entry.boundingBox();
      assert(label && before);
      await entry.tap();
      await page.getByText("售价与食用", { exact: true }).waitFor();
      const layouts = [];
      for (const viewport of [
        { width: 320, height: 740 },
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(viewport);
        const qualityColumns = await assertCropMatrixLayout(page);
        layouts.push({ ...viewport, qualityColumns });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await back(page);
      await page.waitForFunction(
        ({ label, y }) => {
          const element = [...document.querySelectorAll("[aria-label]")].find(
            (item) =>
              item.getAttribute("aria-label") === label &&
              item.getBoundingClientRect().width > 0,
          );
          return element && Math.abs(element.getBoundingClientRect().y - y) < 3;
        },
        { label, y: before.y },
      );
      await catalogueHome(page);
      await openCropList(page);
      await page.waitForFunction(
        ({ label, y }) => {
          const element = [...document.querySelectorAll("[aria-label]")].find(
            (item) =>
              item.getAttribute("aria-label") === label &&
              item.getBoundingClientRect().width > 0,
          );
          return element && Math.abs(element.getBoundingClientRect().y - y) < 3;
        },
        { label, y: before.y },
      );
      for (const { width, height } of layouts) {
        await page.setViewportSize({ width, height });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
      }
      await page.setViewportSize({ width: 390, height: 844 });
      return {
        restoredEntry: label,
        tolerancePx: 3,
        catalogueReentry: true,
        layouts,
      };
    });
    await check("crop-http-failure-retry-and-domain-isolation", async () => {
      const isolated = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
      });
      const cropPage = await isolated.newPage();
      const pageErrors = [];
      cropPage.on("pageerror", (error) => pageErrors.push(error.message));
      await cropPage.route("**/static/data/crops.json", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: '{"error":"temporary"}',
        }),
      );
      try {
        await cropPage.goto(url, { waitUntil: "networkidle" });
        await openCropList(cropPage);
        await cropPage.getByText("作物资料加载失败", { exact: true }).waitFor();
        assert.equal(await cropEntries(cropPage).count(), 0);
        await openMy(cropPage);
        await cropPage.getByLabel("耕种5级职业", { exact: true }).waitFor();
        await openFishList(cropPage);
        await ordinaryPrice(cropPage, "鲤鱼", 30);
        await openCropList(cropPage);
        await cropPage.getByText("作物资料加载失败", { exact: true }).waitFor();
        await cropPage.unroute("**/static/data/crops.json");
        await cropPage
          .getByText("重新加载", { exact: true })
          .filter({ visible: true })
          .click();
        await assertCropScope(cropPage, selectedCropFacts(cropData, []));
        assert.deepEqual(pageErrors, []);
      } finally {
        await isolated.close();
      }
      return {
        simulatedStatus: 503,
        realStaticRequest: true,
        failureNotEmptyResult: true,
        myAndFishUnaffected: true,
        retryRecovered: true,
      };
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.visibleText = (await page.locator("body").innerText()).slice(
      0,
      2000,
    );
    report.layout = await page.evaluate(() =>
      [...document.querySelectorAll("[aria-label], input, taro-button-core")]
        .slice(0, 12)
        .map((element) => ({
          tag: element.tagName,
          className: element.className,
          rect: element.getBoundingClientRect().toJSON(),
          display: getComputedStyle(element).display,
          width: getComputedStyle(element).width,
          flex: getComputedStyle(element).flex,
          font: getComputedStyle(element).fontFamily,
        })),
    );
    await page.screenshot({ path: path.join(visual, "failure.png") });
    console.error(error.stack);
    process.exitCode = 1;
  } finally {
    report.completedAt = new Date().toISOString();
    save();
    await context.close();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  console.log(JSON.stringify(report, null, 2));
}
void main();
