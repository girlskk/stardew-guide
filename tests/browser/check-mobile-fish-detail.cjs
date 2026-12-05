/* Focused readback of built fish details. No source overlays or screenshots. */
"use strict";
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { h5DataPath } = require("../helpers/mobile-h5-data.cjs");

const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  assert(
    ["--chrome", "--playwright", "--output", "--run-id"].includes(name),
    `Unknown argument: ${name}`,
  );
  assert(process.argv[index + 1], `Missing value: ${name}`);
  args[name] = process.argv[index + 1];
}
const { chromium, selectors, devices } = require(
  args["--playwright"] || "playwright",
);
const handset = {
  ...devices["iPhone 16"],
  viewport: { width: 393, height: 852 },
};
// The attribute represents a real source record, including records grouped for reading.
selectors.setTestIdAttribute("data-habitat-id");

const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const dataFile = path.join(
  root,
  ".build/mobile/inputs/current/data/catalogue.json",
);
const summaryPath =
  args["--output"] ||
  path.join(
    root,
    ".build/mobile/h5/validation/mobile-fish-detail-browser.json",
  );
const chrome = resolveChromeExecutable(args["--chrome"]);
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5",
  scope:
    "iPhone 16 fish core facts, quality matrix, concise notes and complete capture details",
  viewport: handset.viewport,
  artifact: ".build/mobile/h5/current/index.html",
  node: process.version,
  checks: [],
  errors: [],
  status: "running",
};
fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
const save = () =>
  fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2));

function fileInput(file) {
  const stat = fs.statSync(file);
  assert(stat.isFile(), `Expected file: ${file}`);
  return {
    path: path.relative(root, file).replaceAll(path.sep, "/"),
    bytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  let file;
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (pathname === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }
    file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      response.writeHead(404).end("Not found");
      return;
    }
  } catch {
    response.writeHead(400).end("Invalid path");
    return;
  }
  response.writeHead(200, {
    "Content-Type": mime[path.extname(file)] || "application/octet-stream",
  });
  fs.createReadStream(file).pipe(response);
});

async function check(id, action) {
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

const visible = (locator) => locator.filter({ visible: true });
const region = (page, label) =>
  visible(page.getByRole("region", { name: label, exact: true }));
const visibleInput = (page) => visible(page.locator("input")).first();
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const compact = (value) => value.replace(/\s+/g, "");

async function captureRegion(page) {
  const capture = region(page, "捕获资料");
  await capture.waitFor();
  return capture;
}

async function recordIds(locator) {
  return (
    await locator
      .locator("[data-habitat-id]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-habitat-id")),
      )
  ).sort();
}

async function expectFact(locator, label, expected) {
  const field = locator.getByText(label, { exact: true });
  assert.equal(await field.count(), 1, `One ${label} field in this context`);
  const text = await field.locator("..").innerText();
  assert(
    compact(text).includes(compact(expected)),
    `${label}: expected ${expected}, got ${text}`,
  );
}

const seasons = ["spring", "summer", "fall", "winter"];
const locationKey = (habitat) =>
  JSON.stringify([habitat.locationId, habitat.locationAreaId]);

function nonMagicSeasons(fish) {
  const actual = new Set(
    fish.habitats
      .filter((habitat) => !habitat.magic)
      .flatMap((habitat) => habitat.seasons),
  );
  return seasons.filter((season) => actual.has(season));
}

async function expectSeasonTags(locator, expected) {
  assert.deepEqual(
    await locator
      .locator("[data-season]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-season")),
      ),
    expected,
    "Season chips retain the explicit native seasons in calendar order",
  );
}

async function expectCaptureSummary(
  page,
  { time, weather, seasons: expectedSeasons },
) {
  const overview = region(page, "季节天气概览");
  const properties = region(page, "鱼类基础属性");
  await expectFact(properties, "出现时间", time);
  await expectFact(overview, "出现天气", weather);
  if (expectedSeasons) {
    await expectSeasonTags(
      overview.getByRole("group", { name: "季节", exact: true }),
      expectedSeasons,
    );
  }
}

const qualities = ["普通品质", "银星品质", "金星品质", "铱星品质"];

async function qualityTable(page) {
  const table = visible(
    page.getByRole("table", { name: "售价与食用", exact: true }),
  );
  await table.waitFor();
  assert.equal(
    await table.count(),
    1,
    "One quality matrix on the active detail",
  );
  for (const quality of qualities) {
    assert.equal(
      await table
        .getByRole("columnheader", { name: quality, exact: true })
        .count(),
      1,
    );
  }
  return table;
}

async function expectQualityValues(page, prices, restoration) {
  const table = await qualityTable(page);
  const expected = [
    ["售价", prices],
    ["能量", restoration?.energy ?? null],
    ["生命", restoration?.health ?? null],
  ];
  assert.equal(await table.getByRole("cell").count(), 12);
  for (const [label, values] of expected) {
    assert.equal(
      await table.getByRole("rowheader", { name: label, exact: true }).count(),
      1,
    );
    for (const [index, quality] of qualities.entries()) {
      const value = values?.[index];
      const cell = table.getByRole("cell", {
        name: `${quality}${label} ${value === undefined ? "-" : value}${label === "售价" ? " g" : ""}`,
        exact: true,
      });
      assert.equal(
        await cell.count(),
        1,
        `${quality} ${label} retains its evaluated value`,
      );
      assert.equal(
        compact(await cell.innerText()),
        value === undefined
          ? "—"
          : label === "售价"
            ? value.toLocaleString("zh-CN", { maximumFractionDigits: 0 })
            : String(value),
      );
    }
  }
  return { prices, restoration };
}

async function professionStates(page, fisher, angler) {
  const card = (await qualityTable(page)).locator("..");
  const states = [];
  assert.equal(
    await card.getByRole("status").count(),
    2,
    "Both read-only profession labels are always present",
  );
  for (const [name, active] of [
    ["渔夫", fisher],
    ["垂钓者", angler],
  ]) {
    const status = card.getByRole("status", {
      name: `${name}：${active ? "已选择" : "未选择"}`,
      exact: true,
    });
    assert.equal(await status.count(), 1);
    assert.equal(await status.getAttribute("data-active"), String(active));
    assert.equal(await status.getByRole("button").count(), 0);
    const appearance = await status.evaluate((element) => ({
      tag: element.tagName,
      color: getComputedStyle(element).color,
      background: getComputedStyle(element).backgroundColor,
    }));
    assert.notEqual(appearance.tag, "BUTTON");
    states.push({ name, active, ...appearance });
  }
  return states;
}

async function loadedImages(locator) {
  const images = locator.locator("img");
  assert(
    (await images.count()) > 0,
    "The product renders actual image elements",
  );
  return images.evaluateAll(async (elements) => {
    await Promise.all(elements.map((element) => element.decode()));
    return elements.map((element) => ({
      path: decodeURIComponent(
        new URL(element.currentSrc || element.src).pathname,
      ),
      width: element.naturalWidth,
      height: element.naturalHeight,
      complete: element.complete,
    }));
  });
}

async function expectQualityImages(page, fish) {
  assert(fish.icon, "This native fish has a real object sprite");
  const table = await qualityTable(page);
  const images = await loadedImages(table);
  assert.equal(
    images.length,
    10,
    "Four object sprites, three quality marks and three metric sprites",
  );
  const objectPath = `/static/assets/${fish.icon}`;
  const objects = images.filter((image) => image.path.endsWith(objectPath));
  assert.equal(objects.length, 4);
  const heroImages = await loadedImages(region(page, "鱼类核心信息"));
  assert.equal(heroImages.length, 1);
  assert(heroImages[0].path.endsWith(objectPath));
  for (const image of [...objects, ...heroImages]) {
    assert.equal(image.complete, true);
    assert.equal(image.width, 16);
    assert.equal(image.height, 16);
  }
  const spriteSizes = {
    silver: 8,
    gold: 8,
    iridium: 8,
    coin: 16,
    energy: 10,
    health: 10,
  };
  const sprites = [];
  for (const [identity, size] of Object.entries(spriteSizes)) {
    const matches = images.filter((image) =>
      image.path.endsWith(`/static/assets/ui/detail/${identity}.png`),
    );
    assert.equal(
      matches.length,
      1,
      `${identity} loads from the shared main-package resource`,
    );
    assert.equal(matches[0].complete, true);
    assert.equal(matches[0].width, size);
    assert.equal(matches[0].height, size);
    assert(!matches[0].path.includes("/crop/"));
    sprites.push({ identity, width: size, height: size });
  }
  return { nativeObjectId: fish.id, objectSize: 16, sharedSprites: sprites };
}

async function expectQualityLayout(page) {
  const table = await qualityTable(page);
  await table.scrollIntoViewIfNeeded();
  const card = table.locator("..");
  const title = await card
    .getByText("售价与食用", { exact: true })
    .first()
    .boundingBox();
  assert(title);
  for (const status of await card.getByRole("status").all()) {
    const badge = await status.boundingBox();
    assert(badge);
    assert(
      badge.x >= title.x + title.width - 1,
      "Profession labels remain to the right of the title",
    );
    assert(badge.x + badge.width <= page.viewportSize().width + 1);
    assert(
      badge.y < title.y + title.height && badge.y + badge.height > title.y,
      "Title and profession statuses share their heading row",
    );
  }
  const headers = [];
  for (const quality of qualities) {
    const bounds = await table
      .getByRole("columnheader", { name: quality, exact: true })
      .boundingBox();
    assert(bounds, `${quality} header is visible`);
    headers.push(bounds);
  }
  const pageSize = await page.evaluate(() => ({
    viewport: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  const bounds = await table.boundingBox();
  assert(bounds);
  assert(
    pageSize.scrollWidth <= pageSize.viewport + 1,
    "The quality matrix does not widen the page",
  );
  assert(bounds.x >= -1 && bounds.x + bounds.width <= pageSize.viewport + 1);
  for (const [index, header] of headers.entries()) {
    assert(
      Math.abs(header.y - headers[0].y) < 1,
      "All four quality headers stay on the same row",
    );
    assert(header.width > 0);
    if (index > 0) {
      assert(
        headers[index - 1].x + headers[index - 1].width <= header.x + 1,
        "Quality headers do not overlap",
      );
    }
  }
  for (const row of await table.getByRole("row").all()) {
    const cells = await row.getByRole("cell").all();
    if (!cells.length) {
      continue;
    }
    assert.equal(cells.length, 4);
    for (const [index, cell] of cells.entries()) {
      const cellBounds = await cell.boundingBox();
      assert(cellBounds);
      assert(Math.abs(cellBounds.x - headers[index].x) < 1);
      assert(Math.abs(cellBounds.width - headers[index].width) < 1);
      const overflow = await cell.evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      assert.equal(
        overflow,
        false,
        "Formatted values fit their quality column",
      );
    }
  }
  return { ...pageSize, matrix: bounds, qualityColumns: headers.length };
}

function fishById(data, id, selectedMods = []) {
  const source = selectedMods.length
    ? data.profiles.modded
    : data.profiles.vanilla;
  const fish = source.fish.find((item) => item.id === id);
  assert(fish, `Native fish ${id} exists in this input`);
  const allowed = new Set(["V", ...selectedMods]);
  assert(
    allowed.has(fish.contentPack),
    `Fish ${id} belongs to the selected scope`,
  );
  const currentSites = source.sites.filter((site) =>
    allowed.has(site.contentPack),
  );
  const siteIds = new Set(currentSites.map((site) => site.id));
  return {
    ...fish,
    currentSites,
    habitats: fish.habitats
      .filter((habitat) => allowed.has(habitat.contentPack))
      .map((habitat) => ({
        ...habitat,
        siteIds: habitat.siteIds.filter((id) => siteIds.has(id)),
      })),
  };
}

async function expectRecords(page, fish) {
  const capture = await captureRegion(page);
  const actual = await recordIds(capture);
  const expected = fish.habitats.map((habitat) => habitat.id).sort();
  assert.deepEqual(
    actual,
    expected,
    "Every current native capture record appears once",
  );
  assert.equal(
    new Set(actual).size,
    actual.length,
    "No duplicated capture records",
  );
  const locations = new Map();
  for (const habitat of fish.habitats) {
    const identity = locationKey(habitat);
    const members = locations.get(identity) ?? [];
    members.push(habitat);
    locations.set(identity, members);
  }
  const actualCards = await capture
    .locator("[data-location-id]")
    .evaluateAll((elements) =>
      elements.map((element) => ({
        identity: element.getAttribute("data-location-id"),
        records: [...element.querySelectorAll("[data-habitat-id]")]
          .map((record) => record.getAttribute("data-habitat-id"))
          .sort(),
      })),
    );
  assert.deepEqual(
    actualCards.map((card) => card.identity).sort(),
    [...locations.keys()].sort(),
    "Each native location/area has exactly one card, including horizontally offscreen cards",
  );
  for (const card of actualCards) {
    assert.deepEqual(
      card.records,
      locations
        .get(card.identity)
        .map((habitat) => habitat.id)
        .sort(),
    );
  }
  for (const habitat of fish.habitats) {
    const record = capture.getByTestId(habitat.id);
    assert.equal(await record.getAttribute("role"), "group");
    assert.equal(await record.getAttribute("aria-label"), "捕获规则");
    const special = habitat.context.specialReasons.length > 0;
    assert.equal(
      await record.getAttribute("data-rule-kind"),
      special ? "special" : "general",
    );
    assert.equal(
      await record
        .getByText(special ? "特殊" : "通用", { exact: true })
        .count(),
      1,
    );
    assert.equal(
      await record
        .getByText(special ? "通用" : "特殊", { exact: true })
        .count(),
      0,
    );
    const seasonField = record.getByText("季节", { exact: true });
    assert.equal(await seasonField.count(), 1);
    await expectSeasonTags(
      seasonField.locator(".."),
      seasons.filter((season) => habitat.seasons.includes(season)),
    );
    await expectFact(
      record,
      "时间",
      habitat.capture.method === "rod" && !habitat.capture.times.length
        ? "未明确"
        : habitat.time,
    );
    await expectFact(
      record,
      "天气",
      habitat.capture.weatherId === "unsupported" ? "待核实" : habitat.weather,
    );
    await expectFact(record, "捕获方式", habitat.method);
    if (habitat.notes) {
      assert(
        compact(await record.innerText()).includes(compact(habitat.notes)),
        "Every original extra requirement remains with its own native rule",
      );
    }
    const links = record.locator('[aria-label^="查看"][aria-label$="钓点"]');
    assert.equal(await links.count(), habitat.siteIds.length);
    for (const siteId of habitat.siteIds) {
      const site = fish.currentSites.find((entry) => entry.id === siteId);
      assert(site);
      assert(
        (await record
          .getByLabel(`查看${site.name}钓点`, { exact: true })
          .count()) > 0,
      );
    }
  }
  await expectSeasonTags(
    region(page, "季节天气概览").getByRole("group", {
      name: "季节",
      exact: true,
    }),
    nonMagicSeasons(fish),
  );
  for (const oldRegion of [
    "普通捕获条件",
    "特殊捕获条件",
    "普通捕获共同条件",
  ]) {
    assert.equal(
      await region(page, oldRegion).count(),
      0,
      "The old split capture presentation has exited",
    );
  }
  assert.equal(
    await capture.getByText("位置限定", { exact: true }).count(),
    0,
    "Position evidence remains without the old position badge",
  );
  for (const oldTitle of ["捕获概览", "完整捕获条件", "关联钓点"]) {
    assert.equal(
      await visible(page.getByText(oldTitle, { exact: true })).count(),
      0,
    );
  }
  return {
    records: actual.length,
    ids: actual,
    nativeLocationCards: locations.size,
  };
}

async function readOnlyConditions(page) {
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
    await visible(page.getByLabel("里维拉鱼价事件", { exact: true })).count(),
    0,
  );
  assert.equal(await visible(page.locator('[aria-label^="Mod："]')).count(), 0);
}

async function back(page) {
  const previous = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((url) => location.href !== url, previous);
  const ready = {
    "/pages/catalogue/index": page.getByLabel("搜索图鉴分类", { exact: true }),
    "/pages/fish-list/index": page.getByLabel("搜索鱼类", { exact: true }),
    "/pages/fish/index": page.getByRole("region", {
      name: "捕获资料",
      exact: true,
    }),
    "/pages/site/index": page.getByText("进入与查询条件", { exact: true }),
  }[route(page)];
  assert(ready, `Unexpected return route: ${route(page)}`);
  await visible(ready).last().waitFor();
}

async function catalogueHome(page) {
  for (let depth = 0; depth < 4; depth++) {
    if (route(page) === "/pages/catalogue/index") {
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
      return;
    }
    if (route(page) === "/pages/settings/index") {
      await visible(page.getByText("图鉴", { exact: true }))
        .last()
        .click();
      await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
      return;
    }
    await back(page);
  }
  throw new Error(
    "Catalogue home was not restored within the expected route depth",
  );
}

async function openFishList(page) {
  if (route(page) !== "/pages/fish-list/index") {
    await catalogueHome(page);
    await visible(page.getByLabel("打开鱼类图鉴", { exact: true })).click();
  }
  await visible(page.getByLabel("搜索鱼类", { exact: true })).waitFor();
}

async function openFish(page, fish) {
  await openFishList(page);
  await visibleInput(page).fill(fish.name);
  await visible(
    page.getByLabel(`查看${fish.name}详情`, { exact: true }),
  ).click();
  await captureRegion(page);
  const params = new URLSearchParams(new URL(page.url()).hash.split("?")[1]);
  assert.equal(
    params.get("id"),
    fish.id,
    "The opened route retains the native fish ID",
  );
  await readOnlyConditions(page);
  const text = await visible(page.locator("body")).innerText();
  assert(!text.includes("未选择钓鱼职业"));
  assert(!text.includes("左右滑动查看各地点"));
  assert(!text.includes("满足下列其中一条规则即可"));
}

async function openMy(page) {
  await catalogueHome(page);
  await visible(page.getByText("我的", { exact: true }))
    .last()
    .click();
  await visible(page.getByLabel("钓鱼5级职业", { exact: true })).waitFor();
}

// Drive the actual H5 picker, including its committed selection and wheel position.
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
  assert(bounds, "The native picker wheel is visible");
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

async function selectMods(page, packs, selectedMods) {
  await selectSettingsMods(page, packs, selectedMods);
}

async function expectSeparateLocations(page, fish, locationIds) {
  const required = fish.habitats.filter(
    (habitat) =>
      locationIds.includes(habitat.locationId) &&
      habitat.context.specialReasons.length === 0,
  );
  assert.equal(
    new Set(required.map((habitat) => habitat.locationId)).size,
    locationIds.length,
  );
  const cards = await (
    await captureRegion(page)
  )
    .locator("[data-location-id]")
    .evaluateAll((elements) =>
      elements.map((element) =>
        [...element.querySelectorAll("[data-habitat-id]")].map((node) =>
          node.getAttribute("data-habitat-id"),
        ),
      ),
    );
  for (const habitat of required) {
    assert.equal(
      cards.filter((members) => members.includes(habitat.id)).length,
      1,
    );
  }
  assert.equal(
    cards.filter((members) =>
      required.some((habitat) => members.includes(habitat.id)),
    ).length,
    locationIds.length,
    "Native island locations remain separate even when their conditions match",
  );
  return {
    cards: cards.length,
    separateLocations: required.map((habitat) => habitat.locationId),
  };
}

async function expectLocationDisclosure(page, fish) {
  const expected = new Map();
  for (const habitat of fish.habitats.filter((habitat) => !habitat.magic)) {
    if (!expected.has(locationKey(habitat))) {
      expected.set(locationKey(habitat), habitat.location);
    }
  }
  const property = region(page, "鱼类基础属性").getByRole("group", {
    name: "出现地点",
    exact: true,
  });
  const expand = property.getByLabel("展开出现地点", { exact: true });
  assert(
    expected.size > 2,
    "This sample needs a genuinely truncated location summary",
  );
  assert.equal(await expand.getAttribute("aria-expanded"), "false");
  assert((await property.innerText()).includes(String(expected.size)));
  assert.equal(
    await property
      .getByRole("list", { name: "全部出现地点", exact: true })
      .count(),
    0,
  );
  await expand.click();
  const collapse = property.getByLabel("收起出现地点", { exact: true });
  assert.equal(await collapse.getAttribute("aria-expanded"), "true");
  const list = property.getByRole("list", {
    name: "全部出现地点",
    exact: true,
  });
  const items = list.getByRole("listitem");
  const actual = await items.evaluateAll((elements) =>
    elements.map((element) => ({
      identity: element.getAttribute("data-location-key"),
      text: element.textContent,
    })),
  );
  assert.deepEqual(
    actual.map((item) => item.identity).sort(),
    [...expected.keys()].sort(),
  );
  for (const item of actual) {
    assert(compact(item.text).includes(compact(expected.get(item.identity))));
  }
  await collapse.click();
  assert.equal(await expand.getAttribute("aria-expanded"), "false");
  assert.equal(
    await property
      .getByRole("list", { name: "全部出现地点", exact: true })
      .count(),
    0,
  );
  return { nativeLocations: expected.size, expandedAndCollapsed: true };
}

async function expectHorizontalCapture(page) {
  const strip = region(page, "地点捕获规则");
  await strip.scrollIntoViewIfNeeded();
  const scrollHandle = await strip.evaluateHandle((element) =>
    [element, ...element.querySelectorAll("*")].find(
      (node) =>
        node.clientWidth > 0 &&
        node.scrollWidth > node.clientWidth + 1 &&
        /auto|scroll/.test(getComputedStyle(node).overflowX),
    ),
  );
  const scroller = scrollHandle.asElement();
  assert(
    scroller,
    "The location collection offers a real local horizontal scroll range",
  );
  const before = await scroller.evaluate((element) => ({
    left: element.scrollLeft,
    width: element.clientWidth,
    full: element.scrollWidth,
  }));
  const bounds = await strip.boundingBox();
  assert(bounds);
  const top = Math.max(0, bounds.y);
  const bottom = Math.min(page.viewportSize().height, bounds.y + bounds.height);
  assert(bottom > top);
  await page.mouse.move(
    bounds.x + Math.min(bounds.width / 2, 100),
    top + Math.min(80, (bottom - top) / 2),
  );
  const delta = before.left > 1 ? -before.full : before.full;
  await page.mouse.wheel(delta, 0);
  await page.waitForFunction(
    ([element, previous]) => Math.abs(element.scrollLeft - previous) > 1,
    [scroller, before.left],
  );
  const after = await scroller.evaluate((element) => element.scrollLeft);
  assert(
    Math.abs(after - before.left) > 1,
    "A real wheel gesture moves the local location collection",
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    true,
  );
  await scrollHandle.dispose();
  return {
    localWidth: before.width,
    localScrollWidth: before.full,
    before: before.left,
    after,
  };
}

async function main() {
  let browser;
  let context;
  let page;
  try {
    const indexFile = path.join(product, "index.html");
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    const index = fs.readFileSync(indexFile, "utf8");
    const linkedResources = [
      ...index.matchAll(
        /(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g,
      ),
    ].map((match) =>
      fileInput(
        path.resolve(
          product,
          match[1].replace(/^\.\//, "").replace(/^\//, "").split("?")[0],
        ),
      ),
    );
    report.inputs = {
      product: fileInput(indexFile),
      linkedResources,
      data: fileInput(dataFile),
      deliveredData: fileInput(
        path.join(product, h5DataPath("catalogue.packed.json")),
      ),
      profiles: Object.fromEntries(
        Object.entries(data.profiles).map(([id, profile]) => [
          id,
          {
            provenance: profile.provenance,
            fish: profile.fish.length,
            captureRecords: profile.fish.reduce(
              (sum, fish) => sum + fish.habitats.length,
              0,
            ),
          },
        ]),
      ),
    };
    const packs = data.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const port = await listenHttp(server, { startPort: 24720 });
    report.url = `http://127.0.0.1:${port}/`;
    report.chromeExecutable = chrome;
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
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED") {
        report.errors.push({
          type: "requestfailed",
          url: request.url(),
          message: request.failure()?.errorText,
        });
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        report.errors.push({
          type: "http",
          url: response.url(),
          status: response.status(),
        });
      }
    });
    await page.goto(report.url, { waitUntil: "networkidle" });
    await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();

    await check("tuna-season-union-keeps-native-location-rules", async () => {
      const fish = fishById(data, "130");
      await openFish(page, fish);
      const records = await expectRecords(page, fish);
      await expectCaptureSummary(page, {
        time: "06:00—19:00",
        weather: "不限",
        seasons: ["spring", "summer", "fall", "winter"],
      });
      const grouping = await expectSeparateLocations(page, fish, [
        "IslandSouth",
        "IslandSouthEast",
        "IslandSouthEastCave",
        "IslandWest",
      ]);
      const coast = fish.habitats.find(
        (habitat) => habitat.locationId === "Beach" && !habitat.magic,
      );
      assert(coast);
      await expectSeasonTags(
        (await captureRegion(page)).getByTestId(coast.id),
        ["summer", "winter"],
      );
      return {
        nativeId: fish.id,
        commonTime: "06:00—19:00",
        commonWeather: "不限",
        ...records,
        ...grouping,
      };
    });

    await check(
      "puffer-season-union-keeps-complete-place-conditions",
      async () => {
        const fish = fishById(data, "128");
        await openFish(page, fish);
        const records = await expectRecords(page, fish);
        await expectCaptureSummary(page, {
          time: "12:00—16:00",
          weather: "非雨天",
          seasons: ["spring", "summer", "fall", "winter"],
        });
        const grouping = await expectSeparateLocations(page, fish, [
          "IslandSouth",
          "IslandSouthEast",
          "IslandSouthEastCave",
          "IslandWest",
        ]);
        const coast = fish.habitats.find(
          (habitat) => habitat.locationId === "Beach" && !habitat.magic,
        );
        assert(coast);
        await expectSeasonTags(
          (await captureRegion(page)).getByTestId(coast.id),
          ["summer"],
        );
        return {
          nativeId: fish.id,
          commonTime: "12:00—16:00",
          commonWeather: "非雨天",
          ...records,
          ...grouping,
        };
      },
    );

    await check("salmon-position-rule-does-not-widen-common-time", async () => {
      const fish = fishById(data, "139");
      await openFish(page, fish);
      const records = await expectRecords(page, fish);
      await expectCaptureSummary(page, {
        time: "06:00—19:00",
        weather: "不限",
      });
      assert(
        !(await region(page, "鱼类基础属性").innerText()).includes("02:00"),
      );
      const special = fish.habitats.find(
        (habitat) =>
          habitat.locationId === "Forest" &&
          habitat.locationAreaId === null &&
          habitat.context.bobberPosition,
      );
      assert(special, "Salmon retains the native bobber-position rule");
      assert(special.context.specialReasons.includes("position"));
      const specialCard = (await captureRegion(page)).getByTestId(special.id);
      await expectFact(specialCard, "时间", "全天（06:00—次日02:00）");
      await expectSeasonTags(specialCard, ["fall"]);
      await expectFact(specialCard, "天气", "不限");
      await expectFact(specialCard, "捕获方式", special.method);
      assert(
        compact(await specialCard.innerText()).includes(compact(special.notes)),
      );
      return {
        nativeId: fish.id,
        specialId: special.id,
        bobberPosition: special.context.bobberPosition,
        commonTime: "06:00—19:00",
        specialTime: special.time,
        ...records,
      };
    });

    await check("trout-derby-keeps-date-time-weather-together", async () => {
      const fish = fishById(data, "138");
      await openFish(page, fish);
      const records = await expectRecords(page, fish);
      await expectCaptureSummary(page, {
        time: "06:00—19:00",
        weather: "非雨天",
      });
      const special = fish.habitats.find(
        (habitat) =>
          habitat.locationId === "Forest" &&
          habitat.context.days.includes(20) &&
          habitat.context.days.includes(21),
      );
      assert(special, "The native summer 20-21 derby record is present");
      assert.deepEqual(special.context.days, [20, 21]);
      const specialCard = (await captureRegion(page)).getByTestId(special.id);
      await expectFact(specialCard, "时间", "全天（06:00—次日02:00）");
      await expectFact(specialCard, "天气", "不限");
      await expectSeasonTags(specialCard, ["summer"]);
      await expectFact(specialCard, "捕获方式", special.method);
      assert(
        compact(await specialCard.innerText()).includes(compact(special.notes)),
      );
      return {
        nativeId: fish.id,
        specialId: special.id,
        days: special.context.days,
        festivalIds: special.context.festivalIds,
        ordinaryWeather: "非雨天",
        specialWeather: "不限",
        ...records,
      };
    });

    await check(
      "nonmagic-special-seasons-exclude-magic-bait-expansion",
      async () => {
        const blobfish = fishById(data, "800");
        assert.deepEqual(nonMagicSeasons(blobfish), ["winter"]);
        assert(
          blobfish.habitats.some(
            (habitat) => habitat.magic && habitat.seasons.length === 4,
          ),
        );
        const winterFestival = blobfish.habitats.find(
          (habitat) => !habitat.magic && habitat.locationId === "Submarine",
        );
        assert(winterFestival);
        assert(winterFestival.context.specialReasons.includes("festival"));
        await openFish(page, blobfish);
        const blobRecords = await expectRecords(page, blobfish);
        const topSeason = region(page, "季节天气概览").getByRole("group", {
          name: "季节",
          exact: true,
        });
        await expectSeasonTags(topSeason, ["winter"]);
        const magic = blobfish.habitats.find((habitat) => habitat.magic);
        assert(magic);
        await expectSeasonTags(
          (await captureRegion(page)).getByTestId(magic.id),
          seasons,
        );
        await expectSeasonTags(
          (await captureRegion(page)).getByTestId(winterFestival.id),
          ["winter"],
        );
        const crimson = fishById(data, "159");
        assert(
          crimson.habitats.every((habitat) =>
            habitat.context.specialReasons.includes("position"),
          ),
        );
        await openFish(page, crimson);
        const crimsonRecords = await expectRecords(page, crimson);
        await expectSeasonTags(
          region(page, "季节天气概览").getByRole("group", {
            name: "季节",
            exact: true,
          }),
          ["summer"],
        );
        assert.equal(
          await region(page, "季节天气概览")
            .getByRole("group", { name: "季节", exact: true })
            .getByText("见特殊规则", { exact: true })
            .count(),
          0,
        );
        assert.equal(
          await region(page, "鱼类基础属性")
            .getByLabel("展开出现地点", { exact: true })
            .count(),
          0,
          "One short native location needs no disclosure button",
        );
        return {
          blobfish: {
            nativeId: blobfish.id,
            topSeasons: ["winter"],
            magicRuleSeasons: seasons,
            ...blobRecords,
          },
          crimson: {
            nativeId: crimson.id,
            topSeasons: ["summer"],
            positionEvidencePreserved: true,
            ...crimsonRecords,
          },
        };
      },
    );

    await check(
      "crab-pot-keeps-overnight-method-without-rod-sites",
      async () => {
        const fish = fishById(data, "715");
        await openFish(page, fish);
        const records = await expectRecords(page, fish);
        assert(
          fish.habitats.every(
            (habitat) =>
              habitat.capture.method === "trap" &&
              habitat.capture.times.length === 0,
          ),
        );
        for (const habitat of fish.habitats) {
          await expectFact(
            (await captureRegion(page)).getByTestId(habitat.id),
            "捕获方式",
            "蟹笼",
          );
        }
        await expectCaptureSummary(page, {
          time: "蟹笼隔夜收取",
          weather: "不限",
        });
        const properties = region(page, "鱼类基础属性");
        assert(!(await properties.innerText()).includes("06:00"));
        assert.equal(fish.catchProfile.methodId, "trap");
        assert.equal(fish.catchProfile.difficulty, null);
        assert.equal(fish.catchProfile.motionId, null);
        assert(
          fish.habitats.every(
            (habitat) => habitat.context.minimumFishingLevel === null,
          ),
        );
        for (const label of ["难度", "行为", "钓鱼等级"]) {
          await expectFact(properties, label, "不适用");
        }
        assert.equal(fish.restoration, null, "Native lobster is inedible");
        await expectQualityValues(page, [120, 150, 180, 240], null);
        assert.equal(
          await visible(
            page.getByRole("note", { name: "食用状态", exact: true }),
          ).count(),
          0,
        );
        assert.equal(await visible(page.getByLabel(/^查看.*钓点$/)).count(), 0);
        return {
          nativeId: fish.id,
          method: "trap",
          rodDifficulty: null,
          rodMotion: null,
          restoration: null,
          syntheticRodSites: 0,
          ...records,
        };
      },
    );

    await check(
      "legend-native-characteristics-four-quality-values-and-images",
      async () => {
        const fish = fishById(data, "163");
        assert.equal(fish.catchProfile.methodId, "rod");
        assert.equal(fish.catchProfile.difficulty, 110);
        assert.equal(fish.catchProfile.motionId, "mixed");
        assert.deepEqual(fish.restoration, {
          energy: [500, 700, 900, 1300],
          health: [225, 315, 405, 585],
        });
        const mountain = fish.habitats.find(
          (habitat) => habitat.locationId === "Mountain",
        );
        assert(mountain, "The native Legend mountain rule is retained");
        assert.equal(mountain.context.minimumFishingLevel, 10);
        await openFish(page, fish);
        const core = region(page, "鱼类核心信息");
        await core.getByText(fish.name, { exact: true }).waitFor();
        assert.equal(await core.getByText(fish.en, { exact: true }).count(), 1);
        assert.equal(
          await core.getByText("传说鱼类", { exact: true }).count(),
          1,
        );
        const properties = region(page, "鱼类基础属性");
        await expectFact(properties, "难度", "110");
        await expectFact(properties, "行为", "混合型");
        await expectFact(properties, "钓鱼等级", "10 级");
        await expectCaptureSummary(page, {
          time: "依地点变化",
          seasons: ["spring"],
          weather: "雨天",
        });
        const matrix = await expectQualityValues(
          page,
          [5000, 6250, 7500, 10000],
          fish.restoration,
        );
        await professionStates(page, false, false);
        assert.equal(
          await visible(
            page.getByRole("note", { name: "食用状态", exact: true }),
          ).count(),
          0,
        );
        const images = await expectQualityImages(page, fish);
        const records = await expectRecords(page, fish);
        return {
          nativeId: fish.id,
          difficulty: 110,
          motionId: "mixed",
          minimumFishingLevel: 10,
          ...matrix,
          images,
          ...records,
        };
      },
    );

    await check(
      "fish-professions-change-prices-without-changing-restoration",
      async () => {
        const fish = fishById(data, "163");
        const inactive = await professionStates(page, false, false);
        const expected = [
          { level10: 0, profession: "渔夫", prices: [6250, 7812, 9375, 12500] },
          {
            level10: 1,
            profession: "垂钓者",
            prices: [7500, 9375, 11250, 15000],
          },
        ];
        const evidence = [];
        for (const selection of expected) {
          await openMy(page);
          await choose(page, "钓鱼5级职业", 1);
          await choose(page, "钓鱼10级职业", selection.level10);
          await openFish(page, fish);
          await expectFact(region(page, "鱼类基础属性"), "钓鱼等级", "10 级");
          const matrix = await expectQualityValues(
            page,
            selection.prices,
            fish.restoration,
          );
          const statuses = await professionStates(
            page,
            true,
            selection.level10 === 1,
          );
          for (const [index, status] of statuses.entries()) {
            if (status.active) {
              assert(
                status.color !== inactive[index].color ||
                  status.background !== inactive[index].background,
                "Selected profession labels visibly light up",
              );
            }
          }
          const previousUrl = page.url();
          await (
            await qualityTable(page)
          )
            .locator("..")
            .getByRole("status", { name: "渔夫：已选择", exact: true })
            .click();
          assert.equal(
            page.url(),
            previousUrl,
            "Read-only profession labels do not open navigation or editors",
          );
          await readOnlyConditions(page);
          evidence.push({
            profession: selection.profession,
            statuses,
            ...matrix,
          });
        }
        // Keep the current iPhone 16 layout readable with the largest formatted values.
        const layouts = [];
        for (const viewport of [handset.viewport]) {
          await page.setViewportSize(viewport);
          layouts.push({ ...viewport, ...(await expectQualityLayout(page)) });
        }
        await openMy(page);
        await choose(page, "钓鱼5级职业", 2);
        await openFish(page, fish);
        const trapperStatuses = await professionStates(page, false, false);
        await expectQualityValues(
          page,
          [5000, 6250, 7500, 10000],
          fish.restoration,
        );
        await openMy(page);
        await choose(page, "钓鱼5级职业", 0);
        assert.equal(
          await visible(
            page.getByLabel("钓鱼10级职业", { exact: true }),
          ).count(),
          0,
        );
        await openFish(page, fish);
        await expectQualityValues(
          page,
          [5000, 6250, 7500, 10000],
          fish.restoration,
        );
        await professionStates(page, false, false);
        return {
          nativeId: fish.id,
          selections: evidence,
          restoredDefaultPrices: [5000, 6250, 7500, 10000],
          layouts,
          trapperStatuses,
          professionEditorsOutsideMy: 0,
        };
      },
    );

    await check(
      "selected-mod-capture-scope-site-return-and-list-context",
      async () => {
        const vanilla = fishById(data, "130");
        await openFishList(page);
        await visibleInput(page).fill(vanilla.name);
        const pin = visible(
          page.getByLabel(`置顶${vanilla.name}`, { exact: true }),
        );
        if (await pin.count()) {
          await pin.click();
        }
        await visible(
          page.getByLabel(`取消置顶${vanilla.name}`, { exact: true }),
        ).waitFor();
        await openMy(page);
        await selectMods(page, packs, ["ES"]);
        await openFishList(page);
        assert.equal(await visibleInput(page).inputValue(), "");
        await visible(
          page.getByLabel(`取消置顶${vanilla.name}`, { exact: true }),
        ).waitFor();
        const selected = fishById(data, "130", ["ES"]);
        assert(
          selected.habitats.some((habitat) => habitat.contentPack === "ES"),
        );
        await openFish(page, selected);
        const selectedRecords = await expectRecords(page, selected);
        const selectedDisclosure = await expectLocationDisclosure(
          page,
          selected,
        );
        const locationProperty = region(page, "鱼类基础属性").getByRole(
          "group",
          { name: "出现地点", exact: true },
        );
        await locationProperty
          .getByLabel("展开出现地点", { exact: true })
          .click();
        const allowedSites = new Map(
          data.profiles.modded.sites
            .filter((site) => ["V", "ES"].includes(site.contentPack))
            .map((site) => [site.id, site]),
        );
        const siteId = selected.habitats
          .flatMap((habitat) => habitat.siteIds)
          .find((id) => allowedSites.has(id));
        assert(siteId, "An actual selected site relationship can be followed");
        const site = allowedSites.get(siteId);
        await visible(page.getByLabel(`查看${site.name}钓点`, { exact: true }))
          .first()
          .click();
        await visible(
          page.getByText("进入与查询条件", { exact: true }),
        ).waitFor();
        assert.equal(
          new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
          siteId,
        );
        await back(page);
        await expectRecords(page, selected);
        assert.equal(
          await locationProperty
            .getByLabel("收起出现地点", { exact: true })
            .getAttribute("aria-expanded"),
          "true",
          "Returning from a site preserves this detail instance's disclosure",
        );
        await locationProperty
          .getByLabel("收起出现地点", { exact: true })
          .click();
        await back(page);
        assert.equal(await visibleInput(page).inputValue(), vanilla.name);
        await visible(
          page.getByLabel(`取消置顶${vanilla.name}`, { exact: true }),
        ).waitFor();
        await openMy(page);
        await selectMods(page, packs, []);
        await openFishList(page);
        assert.equal(await visibleInput(page).inputValue(), "");
        await openFish(page, vanilla);
        const restored = await expectRecords(page, vanilla);
        const vanillaDisclosure = await expectLocationDisclosure(page, vanilla);
        await visible(
          page.getByLabel(`取消置顶${vanilla.name}`, { exact: true }),
        ).waitFor();
        return {
          selectedMods: ["ES"],
          selectedRecords: selectedRecords.records,
          restoredVanillaRecords: restored.records,
          nativeSiteId: siteId,
          selectedDisclosure,
          vanillaDisclosure,
          siteReturnDisclosurePreserved: true,
          detailReturnSearchRestored: true,
          freshListSearchReset: true,
          pinRestored: true,
        };
      },
    );

    await check("capture-layout-at-iphone16", async () => {
      await openMy(page);
      await selectMods(page, packs, ["ES"]);
      const fish = fishById(data, "139", ["ES"]);
      const evidence = [];
      for (const viewport of [handset.viewport]) {
        await page.setViewportSize(viewport);
        await openFish(page, fish);
        await expectRecords(page, fish);
        const capture = await captureRegion(page);
        const horizontal = await expectHorizontalCapture(page);
        const pageSize = await page.evaluate(() => ({
          viewport: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
        }));
        const bounds = await capture.boundingBox();
        assert(bounds, "Capture region is visible");
        assert(
          pageSize.scrollWidth <= pageSize.viewport + 1,
          "No whole-page horizontal overflow",
        );
        assert(
          bounds.x >= -1 && bounds.x + bounds.width <= pageSize.viewport + 1,
          "Capture content stays within the mobile viewport",
        );
        evidence.push({
          ...viewport,
          page: pageSize,
          capture: bounds,
          horizontal,
          selectedMods: ["ES"],
        });
      }
      return evidence;
    });

    assert.deepEqual(report.errors, [], "No browser runtime or request errors");
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack || String(error);
    if (page && !page.isClosed()) {
      report.failureUrl = page.url();
      report.visibleText = (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 4500);
    }
    process.exitCode = 1;
    console.error(report.failure);
  } finally {
    for (const [resource, release] of [
      ["context", async () => context?.close()],
      ["browser", async () => browser?.close()],
      [
        "http-server",
        async () => {
          if (server.listening) {
            await new Promise((resolve) => server.close(resolve));
          }
        },
      ],
    ]) {
      try {
        await release();
      } catch (error) {
        report.errors.push({
          type: "release",
          resource,
          message: error.message,
        });
        report.status = "failed";
        process.exitCode = 1;
      }
    }
    report.completedAt = new Date().toISOString();
    save();
  }
  console.log(
    JSON.stringify(
      {
        runId: report.runId,
        status: report.status,
        chrome: report.chrome,
        checks: report.checks.map(({ id, status }) => ({ id, status })),
        errors: report.errors,
        output: summaryPath,
      },
      null,
      2,
    ),
  );
}

void main();
