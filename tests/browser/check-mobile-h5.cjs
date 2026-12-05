const { h5DataPath, h5DataRequest } = require("../helpers/mobile-h5-data.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
/* Runs the generated H5 product, with real UI actions and no source overlays. */
const {
  loadCatalogueRows,
  revealNextListBatch,
  sortControl,
  sortMode,
  sortTo,
} = require("../helpers/mobile-list-controls.cjs");
const assert = require("node:assert/strict");
const {
  selectCatalogueChoice,
  selectCatalogueFilter,
} = require("../helpers/mobile-catalogue-controls.cjs");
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
const onlyFish = args["--only-fish"] === "true";
if ([onlyCrops, onlySeeds, onlyFish].filter(Boolean).length > 1) {
  throw new Error("Select only one focused browser scope");
}

const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
function browserScope() {
  if (onlySeeds) {
    return {
      filename: "mobile-seed-browser.json",
      description: "seed-focused; unrelated mobile groups skipped",
    };
  }
  if (onlyCrops) {
    return {
      filename: "mobile-crops-browser.json",
      description: "crop-focused; original mobile groups skipped",
    };
  }
  if (onlyFish) {
    return {
      filename: "mobile-fish-list-browser.json",
      description:
        "fish and site list journeys with shared settings; crop and seed groups skipped",
    };
  }
  return { filename: "mobile-h5-browser.json", description: "full mobile" };
}

const scope = browserScope();
const summaryPath =
  args["--output"] ||
  path.join(root, ".build/mobile/h5/validation", scope.filename);
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  artifact: ".build/mobile/h5/current/index.html",
  scope: scope.description,
  skippedChecks: [],
  checks: [],
  errors: [],
  status: "running",
};
report.inputs = [
  "index.html",
  h5DataPath("catalogue.packed.json"),
  onlyFish ? "../data/catalogue.json" : h5DataPath("crops.json"),
].map((name) => {
  const file = path.join(product, name);
  const stat = fs.statSync(file);
  return {
    path: path.relative(root, file).split(path.sep).join("/"),
    bytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
});
const retainedChecks = new Map();
if (args["--resume"]) {
  const priorFile = args["--resume"];
  const prior = JSON.parse(fs.readFileSync(priorFile, "utf8"));
  assert(["passed", "failed"].includes(prior.status));
  assert.equal(prior.scope, report.scope);
  assert.deepEqual(prior.inputs, report.inputs);
  const failedAt =
    prior.status === "passed"
      ? prior.checks.length
      : prior.checks.findIndex((value) => value.status === "failed");
  assert(failedAt >= 0);
  for (const value of prior.checks.slice(0, failedAt)) {
    retainedChecks.set(value.id, {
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
      failedCheck: prior.checks[failedAt]?.id,
      message: prior.checks[failedAt]?.message?.split("\n")[0],
    },
  ];
}
fs.mkdirSync(path.dirname(summaryPath), { recursive: true });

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
    (onlySeeds && !id.startsWith("crop-seed-")) ||
    (onlyFish && id.startsWith("crop-"))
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
  if (label === "作物内容来源") {
    return selectCatalogueFilter(page, "来源", index);
  }
  const control = page
    .getByLabel(label, { exact: true })
    .filter({ visible: true });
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
const fishPageSize = 36;
const fishViewport = (page) =>
  page.locator(".taro_page").filter({
    has: page.getByLabel("搜索鱼类", { exact: true }),
    visible: true,
  });
const fishTotal = (page) =>
  page.locator("[data-planning-result-count]").filter({ visible: true });

async function revealFishRows(page, expected) {
  const total = fishTotal(page);
  if (expected === undefined) {
    expected = Number((await total.innerText()).match(/\d+/)?.[0]);
  }
  await total
    .filter({ hasText: new RegExp("^共 " + expected + " 条结果$") })
    .waitFor();
  await loadCatalogueRows(
    page,
    fishEntries(page),
    expected,
    fishViewport(page),
  );
  return expected;
}
const cropEntries = (page) =>
  page
    .locator('[aria-label^="查看"][aria-label$="作物详情"]')
    .filter({ visible: true });
const skillNames = ["耕种", "采集", "钓鱼", "采矿", "战斗"];

async function assertListAtTop(page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".taro_page")]
      .filter((node) => node.getBoundingClientRect().height > 0)
      .every((node) => node.scrollTop < 4),
  );
}

async function assertListAtScroll(page, label, expected) {
  await page.waitForFunction(
    ({ label, expected }) => {
      const node = [...document.querySelectorAll(".taro_page")].find(
        (node) =>
          node.getBoundingClientRect().height > 0 &&
          node.querySelector(`[aria-label="${label}"]`),
      );
      return node && Math.abs(node.scrollTop - expected) < 4;
    },
    { label, expected },
  );
}

async function pickerIndex(page, label) {
  return page
    .getByLabel(label, { exact: true })
    .filter({ visible: true })
    .locator("xpath=ancestor::taro-picker-core[1]")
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
  await sortControl(page, "作物结果排序").waitFor();
}

async function resetCropQuery(page) {
  await visibleInput(page).fill("");
  await selectCatalogueChoice(page, "季节筛选", 0);
  await choose(page, "作物内容来源", 0);
  await sortTo(page, "作物结果排序", "售价降序");
}

function selectedCropFacts(data, selectedIds) {
  const allowed = new Set(["V", ...selectedIds]);
  const source = selectedIds.length
    ? data.profiles.modded
    : data.profiles.vanilla;
  const crops = [...source.crops];
  if (selectedIds.length) {
    for (const alternative of data.cropAlternatives) {
      if (!selectedIds.includes(alternative.withoutPack)) {
        crops.push(alternative.crop);
      }
    }
  }
  return crops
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
  await page
    .getByText(`共 ${expected.length} 条结果`, { exact: true })
    .filter({ visible: true })
    .waitFor();
  await loadCatalogueRows(page, cropEntries(page), expected.length);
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
  for (const viewport of [{ width: 393, height: 852 }]) {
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
  await page.setViewportSize({ width: 393, height: 852 });
  return result;
}

async function assertSeedAcquisition(page, seed, selectedIds, originalSeed) {
  const allowed = new Set(["V", ...selectedIds]);
  const expected = seed.acquisition.offers.filter((offer) =>
    offer.contentPacks.every((id) => allowed.has(id)),
  );
  if (
    originalSeed &&
    !allowed.has("SVE") &&
    !expected.some(({ shopId }) => shopId === "Joja")
  ) {
    expected.push(
      ...originalSeed.acquisition.offers.filter(
        ({ shopId }) => shopId === "Joja",
      ),
    );
  }
  const list = seedView(page).getByRole("list", {
    name: "种子获取方式",
    exact: true,
  });
  await list.waitFor();
  const rows = await list.locator("[data-offer-id]").evaluateAll((items) =>
    items.map((item) => ({
      id: item.getAttribute("data-offer-id"),
      text: item.innerText,
      shopId: item.closest("[data-shop-id]")?.getAttribute("data-shop-id"),
      shopText: item.closest("[data-shop-id]")?.innerText,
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
      actual.shopId === offer.shopId && actual.shopText?.includes(offer.shop),
      `Native shop ${offer.shopId} has its current group and display name`,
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
    for (const condition of offer.conditions) {
      assert(
        actual.text.includes(condition),
        "Conditional quote retains its readable conditions",
      );
    }
  }
  return rows.map((row) => row.id);
}

async function assertCropMatrix(page, crop, tiller) {
  const table = cropMatrix(page);
  await table.waitFor();
  for (const [index, quality] of cropQualities.entries()) {
    await table.getByLabel(quality, { exact: true }).waitFor();
    const obtainable = crop.plantings.some(
      (planting) => planting.qualityMask & (1 << index),
    );
    const price = obtainable
      ? crop.prices[tiller ? 1 : 0][index]
      : "本方式不产";
    await table
      .getByLabel(`${quality}售价 ${price} g`, {
        exact: true,
      })
      .waitFor();
    for (const [label, key] of [
      ["能量", "energy"],
      ["生命", "health"],
    ]) {
      await table
        .getByLabel(
          `${quality}${label} ${obtainable ? (crop.restoration?.[key][index] ?? "-") : "本方式不产"}`,
          {
            exact: true,
          },
        )
        .waitFor();
    }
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
  ]) {
    assert.equal(
      await page
        .getByLabel(label, { exact: true })
        .filter({ visible: true })
        .count(),
      0,
      `${label} may only be edited from My settings`,
    );
  }
  assert.equal(
    await page
      .locator('[aria-label^="Mod："]')
      .filter({ visible: true })
      .count(),
    0,
  );
}

function fishCard(page, fish) {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByLabel(`查看${fish}详情`, { exact: true }) })
    .filter({ visible: true });
}

async function ordinaryPrice(page, fish, expected) {
  const card = fishCard(page, fish);
  if (!(await card.count())) {
    await revealFishRows(page);
  }
  await card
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
  await revealFishRows(page, expected.length);
  assert.deepEqual(
    (
      await fishViewport(page)
        .locator("[data-fish-id]")
        .evaluateAll((rows) =>
          rows.map((row) => row.getAttribute("data-fish-id")),
        )
    ).sort(),
    expected.map((fish) => fish.id).sort(),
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
      path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
      "utf8",
    ),
  );
  const modPacks = currentData.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  );
  const cropData = JSON.parse(
    fs.readFileSync(
      path.join(root, ".build/mobile/inputs/current/data/crops.json"),
      "utf8",
    ),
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
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") {
      report.errors.push(`${request.url()}: ${request.failure()?.errorText}`);
    }
  });
  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await check("category-home-search-and-honey-entry", async () => {
      await page.getByLabel("搜索图鉴分类", { exact: true }).waitFor();
      await page.getByLabel("打开鱼类图鉴", { exact: true }).waitFor();
      await page.getByLabel("打开钓点图鉴", { exact: true }).waitFor();
      await page.getByLabel("打开工匠物品图鉴", { exact: true }).waitFor();
      assert.equal(await fishEntries(page).count(), 0);
      const homeUrl = page.url();
      await page.getByLabel("打开花蜜图鉴", { exact: true }).click();
      await page.waitForURL("**/#/artisan/pages/honey-list/index");
      await page.getByLabel("搜索花蜜", { exact: true }).waitFor();
      await back(page);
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
        honeyCategoryReturnsHome: true,
        artisanCategoryIsActive: true,
      };
    });
    await check("category-four-column-layout-and-complete-labels", async () => {
      const viewports = [{ width: 393, height: 852 }];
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
      await page.setViewportSize({ width: 393, height: 852 });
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
      const vanilla = currentData.profiles.vanilla.fish;
      await fishTotal(page)
        .filter({ hasText: String(vanilla.length) })
        .waitFor();
      const initiallyMounted = await fishEntries(page).count();
      assert.equal(initiallyMounted, fishPageSize);
      const firstLabels = await fishEntries(page).evaluateAll((entries) =>
        entries.map((entry) => entry.getAttribute("aria-label")),
      );
      const later = vanilla.find(
        (fish) => !firstLabels.includes("查看" + fish.name + "详情"),
      );
      assert(later, "A reference fish exists after the initial batch");
      await visibleInput(page).fill(later.name);
      await page
        .getByLabel("查看" + later.name + "详情", { exact: true })
        .waitFor();
      await visibleInput(page).fill("");
      const rows = await assertFishScope(page, currentData, []);
      await page.getByLabel("查看鲤鱼详情", { exact: true }).waitFor();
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

      return {
        rows,
        initiallyMounted,
        laterFishSearch: later.id,
        width: 393,
        height: 852,
      };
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
      for (const amount of ["45", "55", "67", "90"]) {
        await page
          .getByText(amount, { exact: true })
          .filter({ visible: true })
          .waitFor();
      }
      for (const label of ["渔夫：已选择", "垂钓者：已选择"]) {
        await page.getByLabel(label, { exact: true }).waitFor();
      }
      await readOnlyConditions(page);
      const nativeIcon = await assertNativeDetailImageScale(page);

      await page
        .getByLabel(/^查看.+钓点$/)
        .filter({ visible: true })
        .first()
        .click();
      await page.getByText("进入与查询条件", { exact: true }).waitFor();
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
    await check("home-reentry-clears-fish-query", async () => {
      await choose(page, "季节筛选", 4);
      await catalogueHome(page);
      await openFishList(page);
      assert.equal(await visibleInput(page).inputValue(), "");
      assert.equal(await pickerIndex(page, "季节筛选"), "0");
      assert.equal(await sortControl(page, "结果排序").count(), 0);
      await page
        .getByLabel("取消置顶鲤鱼", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await choose(page, "季节筛选", 0);
      return { search: "", seasonReset: true, pinRestored: true };
    });
    await check("mod-environment-and-unified-pins", async () => {
      await openMy(page);
      assert.equal(modPacks.length, 9);
      assert.equal(
        await page.getByLabel("内容环境", { exact: true }).count(),
        0,
      );
      await withSettingsSection(page, "mods", async () => {
        for (const pack of modPacks) {
          await modSwitch(page, pack).waitFor();
        }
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
      async function fishFilters() {
        await page
          .locator("#catalogue-condition-fish")
          .filter({ visible: true })
          .click();
        const panel = page
          .locator("#catalogue-condition-fish-panel")
          .filter({ visible: true });
        await panel.waitFor();
        return panel;
      }
      let filters = await fishFilters();
      await filters
        .getByRole("group", { name: "内容来源", exact: true })
        .locator('[data-planning-option="SVE"]')
        .click();
      await filters
        .getByLabel("搜索钓点", { exact: true })
        .locator("input")
        .fill(modSite.name);
      await filters
        .locator(`[data-planning-option=${JSON.stringify(modSite.id)}]`)
        .click();
      await filters.getByText("应用", { exact: true }).click();
      await filters.waitFor({ state: "hidden" });
      await openMy(page);
      await selectMods(page, modPacks, ["RSV"]);
      await openFishList(page);
      assert.equal(await visibleInput(page).inputValue(), "");
      filters = await fishFilters();
      for (const label of ["全部来源", "全部钓点"]) {
        assert.equal(
          await filters
            .getByLabel(label, { exact: true })
            .getAttribute("aria-pressed"),
          "true",
        );
      }
      await filters.getByText("取消", { exact: true }).click();
      await filters.waitFor({ state: "hidden" });
      await visibleInput(page).fill(modFish.id);
      await page.getByText("没有符合条件的鱼类", { exact: true }).waitFor();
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
      for (const site of hiddenSites) {
        assert(
          !linkedNames.includes(site.name),
          `Hidden site is not linked: ${site.id}`,
        );
      }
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
        for (const pack of modPacks) {
          assert.equal(
            await modSwitch(page, pack).isChecked(),
            ["SVE", "RSV"].includes(pack.id),
          );
        }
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
        await fishCard(page, applicable.name)
          .locator('[data-price-event="rivera"]')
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
        await visibleInput(page).fill(applicable.id);
        await page.getByText("没有符合条件的鱼类", { exact: true }).waitFor();
        await visibleInput(page).fill("鲤鱼");
        await ordinaryPrice(page, "鲤鱼", 45);
        assert.equal(
          await fishCard(page, "鲤鱼")
            .locator('[data-price-event="rivera"]')
            .count(),
          0,
        );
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
      await revealFishRows(page);
      assert.equal(
        await page.getByLabel("查看传说之鱼详情", { exact: true }).count(),
        0,
      );
      assert.equal(
        await page.getByLabel("查看冰川鱼详情", { exact: true }).count(),
        1,
      );
      assert.equal(await sortControl(page, "结果排序").count(), 0);
      await choose(page, "季节筛选", 0);
      await revealFishRows(page);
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
    await check("iphone16-layout", async () => {
      for (const viewport of [{ width: 393, height: 852 }]) {
        await page.setViewportSize(viewport);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
      }
      return { viewports: ["393x852"] };
    });
    await check("nonzero-scroll-clears-on-reentry", async () => {
      await page.setViewportSize({ width: 393, height: 852 });
      await openFishList(page);
      await fishEntries(page).first().waitFor();
      assert.equal(await fishEntries(page).count(), fishPageSize);
      await revealNextListBatch(page, fishEntries(page));
      assert.equal(await fishEntries(page).count(), fishPageSize * 2);
      const entry = fishEntries(page).nth(fishPageSize);
      await entry.scrollIntoViewIfNeeded();
      const label = await entry.getAttribute("aria-label");
      assert(label);
      const before = await entry.boundingBox();
      assert(before);
      const scrolling = fishViewport(page);
      const readQuery = () =>
        scrolling
          .locator("input")
          .evaluateAll((inputs) => inputs.map((input) => input.value));
      const queryBefore = await readQuery();
      const scrollBefore = await scrolling.evaluate((node) => node.scrollTop);
      const entriesBefore = await fishEntries(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("aria-label")),
      );
      assert(scrollBefore > 500);
      await page.mouse.click(
        before.x + before.width / 2,
        before.y + before.height / 2,
      );
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      await back(page);
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor({ state: "hidden" });
      const restored = page.getByLabel(label, { exact: true });
      await restored.waitFor({ state: "visible" });
      await assertListAtScroll(page, "搜索鱼类", scrollBefore);
      assert.deepEqual(await readQuery(), queryBefore);
      assert.deepEqual(
        await fishEntries(page).evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("aria-label")),
        ),
        entriesBefore,
      );
      const scrollAfter = await scrolling.evaluate((node) => node.scrollTop);
      const restoredBox = await restored.boundingBox();
      assert(restoredBox);
      await page.mouse.click(
        restoredBox.x + restoredBox.width / 2,
        restoredBox.y + restoredBox.height / 2,
      );
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor();
      await page.goBack();
      await page
        .getByRole("table", { name: "售价与食用", exact: true })
        .waitFor({ state: "hidden" });
      await restored.waitFor({ state: "visible" });
      await assertListAtScroll(page, "搜索鱼类", scrollBefore);
      assert.deepEqual(await readQuery(), queryBefore);
      await catalogueHome(page);
      await openFishList(page);
      await fishTotal(page).waitFor();
      assert.equal(await fishEntries(page).count(), fishPageSize);
      assert.equal(await restored.filter({ visible: true }).count(), 0);
      await assertListAtTop(page);
      return {
        scrollBefore,
        scrollAfter,
        restoredEntry: label,
        mountedAtReturn: entriesBefore.length,
        resetScrollTop: 0,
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
        if (!(await unpin.count())) {
          await page
            .getByLabel("置顶鲤鱼", { exact: true })
            .filter({ visible: true })
            .click();
        }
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
      assert.equal(await visibleInput(page).inputValue(), "未收录的作物查询");
      await page
        .getByText("没有符合条件的作物", { exact: true })
        .filter({ visible: true })
        .waitFor();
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
        await selectCatalogueChoice(
          page,
          "季节筛选",
          ["all", "spring", "summer", "fall", "winter", "special"].indexOf(
            season,
          ),
        );
        const expected = vanilla.filter((crop) =>
          crop.plantings.some((planting) =>
            season === "special"
              ? planting.special
              : planting.seasons.includes(season),
          ),
        );
        seasonal.push({ season, count: await assertCropScope(page, expected) });
      }
      await selectCatalogueChoice(page, "季节筛选", 0);
      await sortTo(page, "作物结果排序", "售价降序");
      await loadCatalogueRows(page, cropEntries(page), vanilla.length);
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
      await sortTo(page, "作物结果排序", "生长天数升序");
      await loadCatalogueRows(page, cropEntries(page), vanilla.length);
      const prefs = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            ?.data,
      );
      const fertilizer = cropData.profiles.vanilla.fertilizers.find(
        ({ id }) => id === (prefs?.plantingSettings.fertilizerId ?? "none"),
      );
      const agriculturist = Number(prefs?.professions.farming.level10 === "5");
      const paddy = Number(prefs?.plantingSettings.paddyWatered ?? true);
      const maturity = new Map(
        vanilla.map(({ id, plantings }) => [
          id,
          Math.min(
            ...plantings.map(({ growth }) => {
              const speed = growth.axes.fertilizer.indexOf(
                fertilizer.speedScenarioId,
              );
              return growth.cells[speed * 4 + agriculturist * 2 + paddy][0];
            }),
          ),
        ]),
      );
      const days = await cropEntries(page).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-crop-id")),
      );
      const growthDays = days.map((id) => maturity.get(id));
      assert.deepEqual(
        growthDays,
        [...growthDays].sort((a, b) => a - b),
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
      await choose(page, "作物内容来源", 0);
      await visibleInput(page).fill("(O)398");
      const restoredGrape = page
        .getByLabel("查看葡萄作物详情", { exact: true })
        .filter({ visible: true });
      await restoredGrape.click();
      await cropMatrix(page).waitFor();
      assert.equal(nativeDetailId(page), "398");
      await page
        .getByLabel("查看葡萄种子种子详情", { exact: true })
        .filter({ visible: true })
        .click();
      const grapeAcquisition = seedView(page).getByRole("list", {
        name: "种子获取方式",
        exact: true,
      });
      await grapeAcquisition.waitFor();
      const grapeOffers = await grapeAcquisition.innerText();
      assert.match(grapeOffers, /54 *g/);
      assert.match(grapeOffers, /42 *g/);
      return {
        seasonal,
        grapeSeedJojaQuotes: [42, 54],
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
      for (const season of ["春季", "夏季", "秋季"]) {
        await seasons.getByText(season, { exact: true }).waitFor();
      }
      await page.getByLabel("当前成熟天数 28 天", { exact: true }).waitFor();
      assert.equal(
        await page
          .getByText("种子与种植条件", { exact: true })
          .filter({ visible: true })
          .count(),
        0,
      );
      for (const fact of ["收获经验", "镰刀收割", "爬架"]) {
        await page
          .getByText(fact, { exact: true })
          .filter({ visible: true })
          .waitFor();
      }
      assert.equal(
        await page
          .getByText("用途与关联", { exact: true })
          .filter({ visible: true })
          .count(),
        ancient.uses.length ? 1 : 0,
      );
      await page
        .getByText("种植提示", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByText("不能种在花盆中", { exact: false })
        .filter({ visible: true })
        .waitFor();
      assert.equal(
        await page
          .getByText(/不可食用，能量和生命恢复不适用/)
          .filter({ visible: true })
          .count(),
        0,
      );
      await readOnlyConditions(page);
      const planting = ancient.plantings[0];
      assert(
        planting && planting.growthDays === 28 && planting.regrowDays === 7,
      );
      if (planting.harvestExperience !== null) {
        await page
          .getByText(`${planting.harvestExperience} EXP`, { exact: true })
          .filter({ visible: true })
          .waitFor();
      }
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
      assert.equal(
        await page
          .getByLabel(/^临水：/)
          .filter({ visible: true })
          .count(),
        0,
      );
      await readOnlyConditions(page);
      const nativeIcon = await assertNativeDetailImageScale(page);
      const matrixColumns = await assertCropMatrixLayout(page);

      await back(page);
      assert.equal(await visibleInput(page).inputValue(), "");
      const fiber = cropData.profiles.vanilla.crops.find(
        (crop) => crop.id === "771",
      );
      assert(fiber);
      await visibleInput(page).fill("(O)771");
      await page
        .getByLabel(`售价 ${fiber.base} g`, { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByLabel("查看纤维作物详情", { exact: true })
        .filter({ visible: true })
        .click();
      await assertCropMatrix(page, fiber, true);
      await page
        .getByText("无需浇水。", { exact: true })
        .filter({ visible: true })
        .waitFor();
      return {
        nativeId: "454",
        plantedFiberQualities: ["普通品质"],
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
        "查看获取方式",
        "An existing non-shop acquisition method points to its acquisition section",
      );
      await assertSeedAcquisition(page, seed, []);
      for (const method of seed.acquisition.methods) {
        await activeSeed.getByText(method.label, { exact: true }).waitFor();
      }
      for (const removed of [
        "收获经验",
        "镰刀收割",
        "爬架",
        "参考收获量",
        "基础售价",
        "基础成熟",
      ]) {
        assert.equal(
          await activeSeed.getByText(removed, { exact: true }).count(),
          0,
          `${removed} stays in crop details`,
        );
      }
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
      await choose(page, "耕种5级职业", 0);
      await openCropList(page);
      await resetCropQuery(page);
      const facts = selectedCropFacts(cropData, ["MC"]);
      assert(!facts.some(({ id }) => id === "398"));
      // Search by native suffix to locate the distinct green pepper output.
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
        "Sweet pepper outputs retain four native identities",
      );
      await visibleInput(page).fill(`(O)${pepper.id}`);
      await page
        .getByLabel(`查看${pepper.name}作物详情`, { exact: true })
        .filter({ visible: true })
        .click();
      await page
        .getByText("5 EXP", { exact: true })
        .filter({ visible: true })
        .waitFor();
      await page
        .getByText(/10%的基础概率额外获得甜椒（绿）/)
        .filter({ visible: true })
        .waitFor();
      await assertCropMatrix(page, pepper, false);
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
      await page
        .getByText("5 EXP", { exact: true })
        .filter({ visible: true })
        .waitFor();
      const sharedNotes = page
        .getByText(/成熟时还能收获可再次播种的绿豆/)
        .filter({ visible: true });
      await sharedNotes.waitFor();
      assert.equal(await sharedNotes.count(), 1);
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
        cropQueryRestoredOnReturn: true,
        pepperCropIds: linkedIds,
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
      ]) {
        assert.equal(
          await seedView(page).getByText(removed, { exact: true }).count(),
          0,
        );
      }
      await seedView(page).getByText("详细信息", { exact: true }).waitFor();
      await seedView(page)
        .getByText(planting.seed.description, { exact: true })
        .waitFor();
      await seedView(page)
        .getByLabel(`查看${parsnip.name}作物详情`, { exact: true })
        .waitFor();
      await readOnlyConditions(page);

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
        const baseSeed = cropData.profiles.vanilla.crops
          .flatMap((crop) => crop.plantings)
          .find(({ seed }) => seed.id === originalSeed.id)?.seed;
        filteredOfferIds = await assertSeedAcquisition(
          page,
          originalSeed,
          ["AM"],
          baseSeed,
        );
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
        for (const row of sunflowerRows) {
          assert(
            row.text.includes("180g"),
            "IgnoreShopPriceModifiers preserves the native 180g sunflower quote",
          );
        }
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
    await check("crop-mod-pins-and-v19-global-persistence", async () => {
      // This focused crop group owns its cross-domain pin setup as well.
      await openFishList(page);
      await visibleInput(page).fill("鲤鱼");
      const pinFish = page
        .getByLabel("置顶鲤鱼", { exact: true })
        .filter({ visible: true });
      if (await pinFish.count()) {
        await pinFish.click();
      }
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
      assert.equal(await visibleInput(page).inputValue(), "");
      await cropEntries(page).first().waitFor();
      await openMy(page);
      await selectMods(page, modPacks, ["SVE"]);
      await openCropList(page);
      await page
        .getByLabel(`取消置顶${modCrop.name}`, { exact: true })
        .waitFor();
      await selectCatalogueChoice(page, "季节筛选", 1);
      await sortTo(page, "作物结果排序", "生长天数升序");
      await visibleInput(page).fill("");
      await catalogueHome(page);
      await openCropList(page);
      assert.equal(
        (
          await page.getByLabel("季节筛选", { exact: true }).innerText()
        ).includes("全部季节"),
        true,
      );
      assert.equal(
        await sortMode(sortControl(page, "作物结果排序")),
        "售价降序",
      );
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("搜索作物", { exact: true }).waitFor();
      await expandCropFilters(page);
      assert.equal(
        (
          await page.getByLabel("季节筛选", { exact: true }).innerText()
        ).includes("全部季节"),
        true,
      );
      assert.equal(
        await sortMode(sortControl(page, "作物结果排序")),
        "售价降序",
      );
      assert(
        await page.evaluate(
          () => localStorage.getItem("stardew-mobile-preferences-v19") !== null,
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
        cropQueryClearedAfterHomeAndReload: true,
        fishPinSurvived: true,
        storageVersion: 15,
      };
    });
    await check("crop-scroll-return-and-responsive-layout", async () => {
      await openMy(page);
      await selectMods(page, modPacks, allMods);
      await openCropList(page);
      const fullModCount = selectedCropFacts(cropData, allMods).length;
      await page
        .getByText(`共 ${fullModCount} 条结果`, { exact: true })
        .waitFor();
      await cropEntries(page).nth(35).waitFor();
      const initial = await cropEntries(page).count();
      assert.equal(initial, 36);
      await revealNextListBatch(page, cropEntries(page));
      const entry = cropEntries(page).nth(initial);
      await entry.scrollIntoViewIfNeeded();
      const label = await entry.getAttribute("aria-label");
      const before = await entry.boundingBox();
      assert(label && before);
      const scrolling = page.locator(".taro_page").filter({
        has: page.getByLabel("搜索作物", { exact: true }),
        visible: true,
      });
      const readQuery = () =>
        scrolling
          .locator("input")
          .evaluateAll((inputs) => inputs.map((input) => input.value));
      const queryBefore = await readQuery();
      const scrollBefore = await scrolling.evaluate((node) => node.scrollTop);
      const entriesBefore = await cropEntries(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("aria-label")),
      );
      assert.equal(entriesBefore.length, 72);
      await page.mouse.click(
        before.x + before.width / 2,
        before.y + before.height / 2,
      );
      await page.getByText("售价与食用", { exact: true }).waitFor();
      const layouts = [];
      for (const viewport of [{ width: 393, height: 852 }]) {
        await page.setViewportSize(viewport);
        const qualityColumns = await assertCropMatrixLayout(page);
        layouts.push({ ...viewport, qualityColumns });
      }
      await page.setViewportSize({ width: 393, height: 852 });
      await back(page);
      await assertListAtScroll(page, "搜索作物", scrollBefore);
      assert.deepEqual(await readQuery(), queryBefore);
      assert.deepEqual(
        await cropEntries(page).evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("aria-label")),
        ),
        entriesBefore,
      );
      const scrollAfter = await scrolling.evaluate((node) => node.scrollTop);
      await catalogueHome(page);
      await openCropList(page);
      await assertListAtTop(page);
      await cropEntries(page).nth(35).waitFor();
      assert.equal(await cropEntries(page).count(), initial);
      for (const { width, height } of layouts) {
        await page.setViewportSize({ width, height });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
      }
      await page.setViewportSize({ width: 393, height: 852 });
      return {
        restoredEntry: label,
        scrollBefore,
        scrollAfter,
        firstBatch: initial,
        retainedCards: entriesBefore.length,
        fullModCount,
        resetScrollTop: 0,
        catalogueReentry: true,
        layouts,
      };
    });
    await check("crop-http-failure-retry-and-domain-isolation", async () => {
      const isolated = await browser.newContext({
        viewport: { width: 393, height: 852 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
      });
      const cropPage = await isolated.newPage();
      const pageErrors = [];
      cropPage.on("pageerror", (error) => pageErrors.push(error.message));
      await cropPage.route(`**${h5DataRequest("crops.json")}`, (route) =>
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
        await cropPage.unroute(`**${h5DataRequest("crops.json")}`);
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
