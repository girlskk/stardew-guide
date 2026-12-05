/* Accept the actual H5 planning pages through the same navigation as players. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");
const verifyRecovery = require("./meal-recovery.cjs");
const {
  h5DataRequest,
  readH5BuildId,
} = require("../helpers/mobile-h5-data.cjs");
const {
  selectMods: selectSettingsMods,
} = require("../helpers/mobile-settings.cjs");
const {
  openPlantingSettings,
  readSortCycle,
  sortControl,
  sortTo,
} = require("../helpers/mobile-list-controls.cjs");

const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index];
  assert(
    ["--chrome", "--playwright", "--output", "--run-id", "--focus"].includes(
      key,
    ),
  );
  assert(process.argv[index + 1], `Missing value for ${key}`);
  options[key] = process.argv[index + 1];
}
const focusedReports = {
  boundaries: "mobile-planning-boundaries-browser.json",
  meals: "mobile-meals-browser.json",
  calendar: "mobile-calendar-browser.json",
};
const focus = options["--focus"];
assert(!focus || Object.hasOwn(focusedReports, focus));
const boundariesOnly = focus === "boundaries";
const mealsOnly = focus === "meals";
const calendarOnly = focus === "calendar";

const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5/current");
const output =
  options["--output"] ||
  path.join(
    root,
    ".build/mobile/h5/validation",
    focusedReports[focus] ?? "mobile-planning-browser.json",
  );
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const file = path.resolve(
    product,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (
    !file.startsWith(product + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    response.writeHead(url.pathname === "/favicon.ico" ? 204 : 404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".png": "image/png",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(response);
});

const plantingTopics = [
  {
    title: "果树与灌木",
    route: "woody",
    description: "按地点比较果树与灌木的直卖和加工利润",
    sample: "茶叶",
    search: "搜索植株、果实或树苗",
    anchor: "植株",
    sorts: ["直卖利润／年", "加工增值／年", "售价"],
    facts: [
      ["产季", /春\s*夏\s*秋/],
      ["直卖售价", /^50\s*g／份$/],
      ["直卖利润", /^1,050\s*g／年\s*（9\s*g／日）$/],
      ["加工增值", /^—$/],
      ["可收获次数", /^21次$/],
    ],
  },
  {
    title: "换季保肥",
    route: "transition",
    description: "查哪些作物能跨季保留耕地肥料",
    sample: "小麦",
    search: "搜索保肥作物或种苗",
    anchor: "保肥作物",
    sorts: ["加工增值", "售价", "日均收益"],
    control: "换季",
    excludes: /冬.*春/,
    includes: /夏.*秋/,
    facts: [
      ["产季", /夏\s*秋/],
      ["收获类型", /^单收$/],
      ["直卖售价", /^25\s*g／份$/],
      ["加工增值", /^80\s*g／格$/],
    ],
  },
  {
    title: "蜂房花蜜",
    route: "honey",
    description: "比较蜜源花卉的蜂蜜售价和蜂房日均收益",
    sample: "郁金香",
    search: "搜索蜜源花卉或蜂蜜",
    anchor: "蜜源花卉",
    sorts: ["蜂房日均收益", "名称"],
    control: "蜜源花季",
    excludes: /^秋(?:季)?$/,
    includes: /^春(?:季)?$/,
    facts: [
      ["蜂蜜售价", /^160\s*g／批$/],
      ["蜂房日均", /^40g$/],
    ],
  },
  {
    title: "木桶陈酿",
    route: "aging",
    description: "比较陈酿的额外增值和木桶占用",
    sample: "草莓",
    search: "搜索原料或陈酿路线",
    anchor: "原料与路线",
    sorts: ["每木桶日增益", "占桶天数从少到多", "每桶完成增值"],
    control: "原料适生季",
    excludes: /^冬季$/,
    includes: /^春季$/,
    facts: [
      ["额外占桶天数", /^56\s*天$/],
      ["每木桶日增益", /^6g$/],
      ["每桶完成增值", /^360g$/],
    ],
  },
];

const views = [
  ["种植规划", "/planting/pages/calendar/index", "planting-planning"],
  ...plantingTopics.map(({ title, route }) => [
    title,
    `/planting/pages/${route}/index`,
    "planting-planning",
  ]),
  ["作物加工路线", "/processingplan/pages/routes/index", "processing-planning"],
  [
    "畜产品加工路线",
    "/processingplan/pages/animal/index",
    "processing-planning",
  ],
  ["钓点收益", "/waters/pages/sites/index", "waters-planning"],
  ["熏鱼比较", "/waters/pages/smoking/index", "waters-planning"],
  ["鱼塘赚钱", "/waters/pages/pond/index", "waters-planning"],
  ["鱼塘得材料", "/waters/pages/pond-materials/index", "waters-planning"],
  ["动物饲养", "/livestock/pages/farm/index", "livestock-planning"],
  ["料理搭配", "/meals/pages/pairing/index", "meals-planning"],
  ["恢复性价比", "/meals/pages/recovery/index", "recovery-planning"],
  ["装备比较", "/equipment/pages/compare/index", "equipment-comparison"],
];

const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
  dataRelease: readH5BuildId(),
  device: devices["iPhone 16"] ? "iPhone 16" : "iPhone 15",
  checks: [],
  errors: [],
  startedAt: new Date().toISOString(),
  ...(boundariesOnly && {
    scope: "H5 water Mod eligibility and meal duration limits",
  }),
  ...(mealsOnly && {
    scope: "H5 buff pairing cards, goal controls and recovery rankings",
  }),
  ...(calendarOnly && {
    scope: "H5 planting dates, harvest results and vanilla/full Mod filters",
  }),
};

async function readLayout(page) {
  return page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visibleBody: document.body.innerText.trim(),
  }));
}

const visible = (locator) => locator.filter({ visible: true });

async function assertSingleLine(locator) {
  const measurements = await locator.evaluateAll((elements) =>
    elements.map((element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const rects = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) {
          continue;
        }
        const range = new Range();
        range.selectNodeContents(walker.currentNode);
        rects.push(...range.getClientRects());
      }
      const box = element.getBoundingClientRect();
      const tops = rects.map(({ top }) => top);
      return {
        text: element.textContent.trim(),
        oneLine: rects.length > 0 && Math.max(...tops) - Math.min(...tops) <= 2,
        fits: rects.every(
          ({ left, right }) => left >= box.left - 2 && right <= box.right + 2,
        ),
      };
    }),
  );
  assert(measurements.length > 0, "Expected rendered one-line content");
  for (const { text, oneLine, fits } of measurements) {
    assert(oneLine && fits, `One line without clipping: ${text}`);
  }
}
const selectionTrigger = (page, name) =>
  visible(page.getByLabel(new RegExp(`^${name}，`)));
async function openSelection(page, name) {
  await selectionTrigger(page, name).click();
  const panel = visible(page.getByRole("dialog", { name, exact: true }));
  await panel.waitFor();
  return panel;
}
const panelButton = (panel, name) =>
  panel
    .locator("taro-button-core")
    .filter({ hasText: new RegExp(`^${name}$`) });
const option = (panel, name) => panel.getByLabel(name, { exact: true });

function processingSelectionCount(profile, selected) {
  const catalogue = JSON.parse(
    fs.readFileSync(
      path.join(
        root,
        ".build/mobile/inputs/current/data/planning-settings.json",
      ),
      "utf8",
    ),
  );
  const count = catalogue.profiles[profile].ways.length;
  assert(count > 0, "同批规划资料收录了加工方式");
  return `已选 ${selected ?? count}／${count}`;
}

async function assertProcessingSelection(page, profile, selected) {
  const label = await selectionTrigger(page, "加工方式").getAttribute(
    "aria-label",
  );
  assert(label.endsWith(processingSelectionCount(profile, selected)), label);
}

async function checkFooter(page, panel) {
  const viewport = page.viewportSize();
  const bounds = await panelButton(panel, "应用").boundingBox();
  assert(
    bounds &&
      bounds.height >= 42 &&
      bounds.y >= 0 &&
      bounds.y + bounds.height <= viewport.height + 1,
    "Apply remains reachable without scrolling through the options",
  );
  const { width, scrollWidth } = await readLayout(page);
  assert(
    scrollWidth <= width + 1,
    "Selection panel does not overflow the viewport",
  );
}

async function openPlanningCondition(page, key) {
  const selector = `#planning-condition-${key}`;
  const trigger = visible(page.locator(selector));
  assert.equal(await trigger.getAttribute("aria-label"), "其他筛选");
  await trigger.click();
  const panel = visible(page.locator(`${selector}-panel`));
  await panel.waitFor();
  assert.equal(await panel.getAttribute("aria-label"), "其他筛选");
  await panel
    .locator('[data-planning-option][aria-pressed], input:not([type="hidden"])')
    .filter({ visible: true })
    .first()
    .waitFor();
  const bounds = await panel.boundingBox();
  const viewport = page.viewportSize();
  assert(bounds && bounds.y > 0 && bounds.y <= viewport.height);
  assert(Math.abs(bounds.y + bounds.height - viewport.height) <= 2);
  await checkFooter(page, panel);
  return panel;
}

async function selectChoice(page, name, choice, expectedOptions) {
  const control = visible(page.getByLabel(name, { exact: true }));
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  await control.click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  const options = await group.locator(".weui-picker__item").allTextContents();
  if (expectedOptions) {
    assert.deepEqual(options, expectedOptions, name);
  }
  const index =
    typeof choice === "number"
      ? choice
      : choice instanceof RegExp
        ? options.findIndex((label) => choice.test(label))
        : options.indexOf(choice);
  assert(index >= 0 && index < options.length, `${name} option ${choice}`);
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  let selected = Number(
    await picker.locator("input[type=hidden]").first().inputValue(),
  );
  while (selected !== index) {
    const steps = Math.max(-2, Math.min(2, index - selected));
    selected += steps;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - steps * 34, {
      steps: Math.max(3, Math.abs(steps) * 3),
    });
    await page.mouse.up();
    await page.waitForFunction(
      (target) => {
        const active = [
          ...document.querySelectorAll(".weui-picker__content"),
        ].find((node) => node.getBoundingClientRect().width > 0);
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
    await picker.locator("input[type=hidden]").first().inputValue(),
    String(index),
  );
}

const pondTarget = (page) => visible(page.locator("#pond-material-target"));
const targetSearch = (page) =>
  visible(page.getByPlaceholder("搜索目标材料", { exact: true })).locator(
    "input",
  );
const targetOption = (page, id) =>
  visible(page.locator(`[data-pond-target-id=${JSON.stringify(id)}]`));

async function verifyTargetSections(page, samples, sizes) {
  const trigger = pondTarget(page);
  const initial = await trigger.innerText();
  await trigger.click();
  const sections = visible(page.locator("[data-pond-target-section]"));
  await sections.first().waitFor();
  const order = await sections.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-pond-target-section")),
  );
  assert(
    order.includes("priority") &&
      order.indexOf("priority") < order.indexOf("other"),
    order,
  );
  if (sizes) {
    for (const [section, expected] of Object.entries(sizes)) {
      const area = visible(
        page.locator(`[data-pond-target-section="${section}"]`),
      );
      assert.equal(
        await area.locator("[data-pond-target-id]").count(),
        expected,
        section,
      );
    }
  }
  for (const [id, name, section] of samples) {
    await targetSearch(page).fill(name);
    const option = targetOption(page, id);
    if (!section) {
      await option.waitFor({ state: "hidden" });
      await visible(
        page.getByText("没有匹配的材料", { exact: true }),
      ).waitFor();
      continue;
    }
    await option.waitFor();
    assert((await option.innerText()).includes(name));
    assert.equal(
      await option
        .locator("xpath=ancestor::*[@data-pond-target-section][1]")
        .getAttribute("data-pond-target-section"),
      section,
      name,
    );
  }
  await visible(page.getByLabel("关闭目标产物", { exact: true })).click();
  await targetSearch(page).waitFor({ state: "hidden" });
  assert.equal(await trigger.innerText(), initial);
}

async function choosePondTarget(page, id, name) {
  await pondTarget(page).click();
  if (name) {
    await targetSearch(page).fill(name);
  }
  await targetOption(page, id).click();
  await targetSearch(page).waitFor({ state: "hidden" });
}

async function verifyVanillaPondSource(page, key) {
  const filters = await openPlanningCondition(page, key);
  const sources = filters.getByRole("group", { name: "鱼种来源" });
  assert.equal(await sources.count(), 0, "Only the original pond source");
  await filters.getByRole("group", { name: "鱼群数量" }).waitFor();
  await filters.getByText("取消", { exact: true }).click();
  await visible(page.getByText(/^共 [1-9][\d,]* 条结果$/)).waitFor();
}

async function applyPondPopulation(page, key, population) {
  const panel = await openPlanningCondition(page, key);
  const group = panel.getByRole("group", { name: "鱼群数量", exact: true });
  await option(group, population).click();
  await group
    .locator(`[aria-label="${population}"][aria-pressed="true"]`)
    .waitFor();
  await panelButton(panel, "应用").click();
  await panel.waitFor({ state: "hidden" });
}

async function verifyDiamondGroups(page, mode) {
  const groups = visible(page.locator("[data-planning-group]"));
  const expected = mode === "material" ? ["72"] : ["158", "161"];
  await visible(
    page.locator(
      `[data-planning-group=${JSON.stringify(JSON.stringify([mode, expected[0]]))}]`,
    ),
  ).waitFor();
  assert.equal(await visible(page.locator("[data-planning-row]")).count(), 2);
  assert.deepEqual(
    (
      await groups.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute("data-planning-group")),
      )
    ).sort(),
    expected.map((id) => JSON.stringify([mode, id])).sort(),
  );
  for (const [fishId, name] of [
    ["158", "石鱼"],
    ["161", "冰柱鱼"],
  ]) {
    const groupKey = JSON.stringify([
      mode,
      mode === "material" ? "72" : fishId,
    ]);
    const group = visible(
      page.locator(`[data-planning-group=${JSON.stringify(groupKey)}]`),
    );
    assert(
      (await group.locator("[data-planning-group-title]").innerText()).includes(
        mode === "material" ? "钻石" : name,
      ),
    );
    const key = JSON.stringify([fishId, "72"]);
    const row = group.locator(`[data-planning-row=${JSON.stringify(key)}]`);
    assert.match(await row.innerText(), /9\s*条/);
    assert.match(await row.innerText(), /0\.73\s*%/);
    assert.match(await row.innerText(), /0\.01\s*份[／/]塘[／/]日/);
  }
}

async function checkWheatSeasonTags(row) {
  const seasons = await row.locator("[data-season]").evaluateAll((tags) =>
    tags.map((tag) => ({
      id: tag.getAttribute("data-season"),
      label: tag.textContent,
      color: getComputedStyle(tag).backgroundColor,
    })),
  );
  assert.deepEqual(
    seasons.map(({ id, label }) => [id, label]),
    [
      ["summer", "夏"],
      ["fall", "秋"],
    ],
  );
  assert(
    seasons.every(
      ({ color }) => color !== "rgba(0, 0, 0, 0)" && color !== "transparent",
    ),
  );
  assert.equal(new Set(seasons.map(({ color }) => color)).size, 2);
}

const calendarControl = (page, label) =>
  visible(page.getByLabel(label, { exact: true }));
const calendarTrigger = (page) =>
  visible(page.locator("#calendar-other-filters"));

async function assertCalendarDates(page, season, day, deadline) {
  for (const [label, value] of [
    ["播种季节", season],
    ["播种日", day],
    ["截止季节", deadline],
  ]) {
    await calendarControl(page, label)
      .getByText(value, { exact: true })
      .waitFor();
  }
}

async function verifyCalendarLayout(page) {
  const trigger = calendarTrigger(page);
  assert.equal(await trigger.getAttribute("aria-label"), "其他筛选");
  assert.match(await trigger.innerText(), /全部/);
  const layout = await readLayout(page);
  assert(layout.scrollWidth <= layout.width + 1, "种植条件不横向溢出");
  assert.doesNotMatch(
    layout.visibleBody,
    /当天新种|春季 1 日 → 夏季 28 日|来源与类型筛选/,
  );
  const [search, season, day, deadline, place, filters] = await Promise.all([
    visible(page.locator("[data-planning-search]")).boundingBox(),
    calendarControl(page, "播种季节").boundingBox(),
    calendarControl(page, "播种日").boundingBox(),
    calendarControl(page, "截止季节").boundingBox(),
    calendarControl(page, "种植地点").boundingBox(),
    trigger.boundingBox(),
  ]);
  const center = (box) => box.y + box.height / 2;
  assert(search.y + search.height <= season.y, "搜索在播种日期上方");
  assert(season.x + season.width <= day.x, "播种季节在日期左侧");
  assert(Math.abs(center(season) - center(day)) <= 3, "播种季节和日期同排");
  assert(day.y + day.height <= deadline.y, "先播种日期，再收获截止");
  assert(deadline.y + deadline.height <= place.y, "种植地点在收获截止下方");
  assert(place.x + place.width <= filters.x, "其他筛选在种植地点右侧");
  assert(Math.abs(center(place) - center(filters)) <= 3, "地点与其他筛选同排");
}

async function openCalendarFilters(page) {
  await calendarTrigger(page).click();
  const panel = visible(
    page.getByRole("dialog", { name: "其他筛选", exact: true }),
  );
  await panel.waitFor();
  assert.equal(await panel.getAttribute("id"), "calendar-filter-panel");
  return panel;
}

const calendarOption = (panel, group, id) =>
  panel.locator(`#calendar-filter-${group} [data-planning-option="${id}"]`);

async function closeCalendarFilters(page, panel, action, summary) {
  await panelButton(panel, action).click();
  await panel.waitFor({ state: "hidden" });
  await calendarTrigger(page).getByText(summary, { exact: true }).waitFor();
}

async function verifyCalendarFilters(page, parsnip, original) {
  let panel = await openCalendarFilters(page);
  const groups = panel.getByRole("group");
  assert.deepEqual(
    await groups.evaluateAll((nodes) => nodes.map((node) => node.id)),
    ["calendar-filter-kinds", "calendar-filter-types"],
  );
  for (const [group, title] of [
    ["kinds", "种植类型"],
    ["types", "产物类型"],
  ]) {
    await panel
      .locator(`#calendar-filter-${group}`)
      .getByText(title, { exact: true })
      .waitFor();
  }
  const vegetables = calendarOption(panel, "types", "category:-75");
  await panelButton(panel, "重置").click();
  assert.equal(await vegetables.getAttribute("aria-pressed"), "true");
  await vegetables.click();
  assert.equal(await vegetables.getAttribute("aria-pressed"), "false");
  assert.equal(await parsnip.innerText(), original, "草稿不改变当前结果");
  await closeCalendarFilters(page, panel, "取消", "全部");
  assert.equal(await parsnip.innerText(), original);

  panel = await openCalendarFilters(page);
  assert.equal(await vegetables.getAttribute("aria-pressed"), "true");
  await vegetables.click();
  await closeCalendarFilters(page, panel, "应用", "已筛 1 组");
  await parsnip.waitFor({ state: "hidden" });

  panel = await openCalendarFilters(page);
  assert.equal(await vegetables.getAttribute("aria-pressed"), "false");
  await calendarOption(panel, "kinds", "fruit-tree").click();
  await calendarOption(panel, "kinds", "bush").click();
  await closeCalendarFilters(page, panel, "应用", "已筛 2 组");
  const back = await openPlantingSettings(page);
  await back();
  await calendarTrigger(page).getByText("已筛 2 组", { exact: true }).waitFor();
  panel = await openCalendarFilters(page);
  await panelButton(panel, "重置").click();
  assert.equal(await vegetables.getAttribute("aria-pressed"), "true");
  assert.equal(await parsnip.count(), 0, "重置草稿等待应用");
  await closeCalendarFilters(page, panel, "取消", "已筛 2 组");
  panel = await openCalendarFilters(page);
  assert.equal(await vegetables.getAttribute("aria-pressed"), "false");
  assert.equal(
    await calendarOption(panel, "kinds", "bush").getAttribute("aria-pressed"),
    "false",
  );
  await panelButton(panel, "重置").click();
  await closeCalendarFilters(page, panel, "应用", "全部");
  assert.equal(await parsnip.innerText(), original, "恢复全部时保留搜索和收益");
  panel = await openCalendarFilters(page);
  await vegetables.click();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.equal(await parsnip.innerText(), original, "退出面板丢弃未应用条件");
  report.checks.push(
    "日期控件顺序、地点与筛选同排、筛选分组计数、取消及重置后应用",
  );
}

async function verifyModCalendarFilters(page) {
  const originalViewport = page.viewportSize();
  const smallViewport = { width: 320, height: 568 };
  await page.setViewportSize(smallViewport);
  try {
    await verifyCalendarLayout(page);
    const panel = await openCalendarFilters(page);
    for (const pack of ["AM", "CR", "RSV"]) {
      assert.equal(await calendarOption(panel, "packs", pack).count(), 0, pack);
    }
    for (const type of [
      "category:-17",
      "category:-74",
      "category:-16",
      "category:0",
    ]) {
      assert.equal(await calendarOption(panel, "types", type).count(), 0, type);
    }
    const sve = calendarOption(panel, "packs", "SVE");
    const before = await sve.boundingBox();
    await sve.click();
    const after = await sve.boundingBox();
    assert.equal(await sve.getAttribute("aria-pressed"), "false");
    assert(
      Math.abs(before.width - after.width) <= 1 &&
        Math.abs(before.height - after.height) <= 1,
      "切换来源后按钮尺寸稳定",
    );
    const bounds = await panel.boundingBox();
    assert(
      bounds.y >= 0 &&
        Math.abs(bounds.y + bounds.height - smallViewport.height) <= 2,
      "窄屏面板从底部展开",
    );
    assert(bounds.x >= 0 && bounds.x + bounds.width <= smallViewport.width + 1);
    const lastOption = panel.locator("[data-planning-option]").last();
    await lastOption.scrollIntoViewIfNeeded();
    const lastBounds = await lastOption.boundingBox();
    for (const label of ["重置", "取消", "应用"]) {
      const box = await panelButton(panel, label).boundingBox();
      assert(
        lastBounds.y + lastBounds.height <= box.y + 1,
        "末项可滚动到操作栏上方",
      );
      assert(
        box.y >= 0 && box.y + box.height <= smallViewport.height + 1,
        label,
      );
      assert(box.x >= 0 && box.x + box.width <= smallViewport.width + 1, label);
    }
    await closeCalendarFilters(page, panel, "应用", "已筛 1 组");
    const reopened = await openCalendarFilters(page);
    assert.equal(await sve.getAttribute("aria-pressed"), "false");
    await panelButton(reopened, "重置").click();
    await closeCalendarFilters(page, reopened, "应用", "全部");
    report.calendarSmallViewport = smallViewport;
    report.checks.push(
      "全 Mod 仅列可用来源和产物，320×568 底部面板可操作且选项尺寸稳定",
    );
  } finally {
    await page.setViewportSize(originalViewport);
  }
}

async function openTopicConditions(page, task) {
  const id = "#planning-condition-" + task;
  await visible(page.locator(id)).click();
  const panel = visible(page.locator(id + "-panel"));
  await panel.waitFor();
  assert.equal(await panel.getAttribute("role"), "dialog");
  const bounds = await panel.boundingBox();
  assert(
    bounds.height <=
      page.viewportSize().height * (task === "aging" ? 0.64 : 0.5) + 1,
    `${task} panel stays within its viewport limit`,
  );
  return panel;
}

async function applyTopicConditions(panel) {
  await panelButton(panel, "应用").click();
  await panel.waitFor({ state: "hidden" });
}

async function verifyProcessingGroups(panel, expected) {
  const groups = panel.getByRole("group");
  const labels = await groups.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("aria-label")),
  );
  assert.deepEqual(labels, Object.keys(expected));
  for (const [name, options] of Object.entries(expected)) {
    const group = panel.getByRole("group", { name, exact: true });
    const chips = group.locator("[data-planning-option]");
    const actual = await chips.evaluateAll((nodes) =>
      nodes.map((node) => ({
        label: node.getAttribute("aria-label"),
        selected: node.getAttribute("aria-pressed"),
      })),
    );
    const names = actual.map(({ label }) => label);
    if (name === "来源") {
      assert.deepEqual(names.sort(), [...options].sort(), name);
    } else {
      assert.deepEqual(names, options, name);
    }
    assert(
      actual.every(({ selected }) => selected === "true"),
      name,
    );
  }
}

async function verifyTopicSources(page, open) {
  for (const topic of plantingTopics) {
    await open(topic.title, `/planting/pages/${topic.route}/index`);
    const count = visible(page.locator("[data-planning-result-count]"));
    const before = await count.innerText();
    let panel = await openTopicConditions(page, topic.route);
    const vanilla = panel.getByLabel("原版", { exact: true });
    assert.equal(await vanilla.getAttribute("aria-pressed"), "true");
    await vanilla.click();
    await applyTopicConditions(panel);
    assert.notEqual(await count.innerText(), before, topic.title);
    panel = await openTopicConditions(page, topic.route);
    assert.equal(await vanilla.getAttribute("aria-pressed"), "false");
    await panelButton(panel, "重置").click();
    await applyTopicConditions(panel);
    assert.equal(await count.innerText(), before, topic.title);
    await visible(page.getByLabel("返回上页", { exact: true }))
      .first()
      .click();
    await page.waitForURL("**/#/pages/planning/index");
  }
  report.checks.push(
    "全 Mod 四个专题分别按实际来源多选，应用缩小范围、重置恢复",
  );
}

async function verifyWoodyLocations(page, search, row) {
  const tea = row("251");
  const cherry = row("628");
  const place = visible(page.getByLabel("种植地点", { exact: true }));
  const locations = ["室外", "温室", "姜岛"];
  const seasons = ["spring", "summer", "fall", "winter"];
  const seasonTags = (plant) =>
    plant
      .locator("[data-season]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-season")),
      );
  const field = (plant, label) =>
    plant
      .getByText(label, { exact: true })
      .locator("xpath=following-sibling::*[1]");
  async function verifyProfit(plant, label, annual, daily) {
    const value = field(plant, label);
    await value.filter({ hasText: annual + " g／年" }).waitFor();
    assert.equal(
      (await value.innerText()).replace(/\s/g, ""),
      annual + "g／年（" + daily + "g／日）",
    );
  }
  async function setProcessing(action) {
    const close = await openPlantingSettings(page);
    const panel = await openSelection(page, "加工方式");
    await panelButton(panel, action).click();
    await panelButton(panel, "应用").click();
    await panel.waitFor({ state: "hidden" });
    await close();
  }

  assert.match(await place.innerText(), /室外/);
  assert.deepEqual(await seasonTags(tea), seasons.slice(0, 3));
  assert.equal((await field(tea, "加工增值").innerText()).trim(), "—");
  await setProcessing("全选");
  await verifyProfit(tea, "直卖利润", "1,050", 9);
  await verifyProfit(tea, "加工增值", "3,150", 28);
  await tea.getByLabel("展开茶叶明细").click();
  await tea.getByText("各产物去向", { exact: true }).waitFor();
  assert.match(await tea.innerText(), /各产物去向.*腌菜/s);
  await tea.getByLabel("收起茶叶明细").click();
  await search("");
  await row("69").waitFor();
  const plants = visible(page.locator("[data-planning-row]"));
  // 茶叶与杏子单价相同。按售价时同价按名称排，按年利润时茶叶排在杏子后。
  for (const [sort, last] of [
    ["加工增值／年", "茶叶"],
    ["售价", "杏子"],
    ["直卖利润／年", "茶叶"],
  ]) {
    await sortTo(page, "结果排序", sort);
    await plants.first().getByText("香蕉", { exact: true }).waitFor();
    await plants.last().getByText(last, { exact: true }).waitFor();
  }
  await search("茶叶");
  await selectChoice(page, "种植地点", "温室", locations);
  await verifyProfit(tea, "直卖利润", "1,400", 13);
  await verifyProfit(tea, "加工增值", "4,200", 38);
  assert.deepEqual(await seasonTags(tea), seasons);
  await search("樱桃");
  await verifyProfit(cherry, "直卖利润", "8,960", 80);
  await selectChoice(page, "种植地点", "姜岛");
  await verifyProfit(cherry, "直卖利润", "8,960", 80);
  await verifyProfit(cherry, "加工增值", "26,880", 240);
  assert.deepEqual(await seasonTags(cherry), seasons);
  await sortTo(page, "结果排序", "加工增值／年");
  await visible(page.getByLabel("切换为列表展示", { exact: true })).click();
  await cherry.getByRole("cell").first().waitFor();
  assert.deepEqual(await seasonTags(cherry), seasons);
  assert.match(await cherry.innerText(), /26,880\s*g／年\s*（240\s*g／日）/);
  await visible(page.getByLabel("切换为卡片展示", { exact: true })).click();
  await selectChoice(page, "种植地点", "室外");
  await verifyProfit(cherry, "直卖利润", "2,240", 20);
  await verifyProfit(cherry, "加工增值", "6,720", 60);
  assert.deepEqual(await seasonTags(cherry), ["spring"]);
  await sortTo(page, "结果排序", "直卖利润／年");
  await search("茶叶");
  await setProcessing("清空");
  await field(tea, "加工增值").filter({ hasText: "—" }).waitFor();
  report.checks.push(
    "木本三种地点、产季色标、直卖与加工年利润和日均、温室果树与灌木及清空加工方式",
  );
}

async function checkTask(page, label) {
  const text = (value) => visible(page.getByText(value, { exact: true }));
  const press = (value) => text(value).click();
  const search = (name, value) =>
    visible(page.getByPlaceholder(name, { exact: true }))
      .locator("input")
      .fill(value);
  const row = (id) => visible(page.locator(`[data-planning-row="${id}"]`));
  const topic = plantingTopics.find(({ title }) => title === label);
  if (topic) {
    await text(topic.title).waitFor();
    for (const control of [
      "经营场景",
      "种植模式",
      ...(topic.route === "woody" ? [] : ["种植地点"]),
      "播种季节",
      "播种日",
      "生长照料",
      "可用木桶天数",
    ]) {
      assert.equal(
        await visible(page.getByLabel(control, { exact: true })).count(),
        0,
      );
    }
    assert.doesNotMatch(
      (await readLayout(page)).visibleBody,
      /跨季成熟株|按日期试种/,
    );
    if (topic.route === "transition") {
      await selectChoice(page, topic.control, topic.includes);
    }
    await search(topic.search, topic.sample);
    const sample = visible(page.locator("[data-planning-row]"))
      .filter({
        has: page.getByText(new RegExp(`^${topic.sample}`)),
      })
      .first();
    await sample.waitFor();
    assert.equal(
      await visible(page.locator('[class*="mobile-module__notice"]')).count(),
      0,
    );
    if (topic.route === "woody") {
      await verifyWoodyLocations(
        page,
        (value) => search(topic.search, value),
        row,
      );
      assert.equal(
        await visible(page.getByLabel("植株类型", { exact: true })).count(),
        0,
      );
      let panel = await openTopicConditions(page, "woody");
      const selected = (name) =>
        panel.getByLabel(name, { exact: true }).getAttribute("aria-pressed");
      assert.equal(await selected("全部季节"), "true");
      const allSeasons = await sample.innerText();
      await option(panel, "冬季").click();
      await option(panel, "果树").click();
      assert.equal(await sample.innerText(), allSeasons);
      await panelButton(panel, "取消").click();
      panel = await openTopicConditions(page, "woody");
      assert.equal(await selected("全部季节"), "true");
      assert.equal(await selected("全部植株"), "true");
      await option(panel, "果树").click();
      await applyTopicConditions(panel);
      await sample.waitFor({ state: "hidden" });
      panel = await openTopicConditions(page, "woody");
      await option(panel, "灌木").click();
      await option(panel, "夏季").click();
      await applyTopicConditions(panel);
      assert.equal(await sample.innerText(), allSeasons);
    } else if (topic.route === "honey") {
      assert.equal(
        await visible(
          page.locator("#planning-condition-" + topic.route),
        ).count(),
        0,
        "原版只有一个来源时直接展示专题主条件",
      );
    }
    for (const [field, expected] of topic.facts) {
      const value = sample
        .getByText(field, { exact: true })
        .locator("xpath=following-sibling::*[1]");
      assert.match(
        await value.innerText(),
        expected,
        `${label} · ${topic.sample} · ${field}`,
      );
    }
    if (topic.route === "transition") {
      assert.doesNotMatch(await sample.innerText(), /采用方式|日均收益/);
      await checkWheatSeasonTags(sample);
      await visible(page.getByLabel("切换为列表展示", { exact: true })).click();
      await visible(page.locator("[data-planning-result-list]")).waitFor();
      await checkWheatSeasonTags(sample);
      await visible(page.getByLabel("切换为卡片展示", { exact: true })).click();
    }
    if (topic.route === "aging") {
      const viewport = page.viewportSize();
      await page.setViewportSize({ width: 320, height: 568 });
      try {
        for (const [field] of topic.facts) {
          const fieldLabel = sample.getByText(field, { exact: true });
          await assertSingleLine(fieldLabel);
          await assertSingleLine(
            fieldLabel.locator("xpath=following-sibling::*[1]"),
          );
        }
        await visible(
          page.getByLabel("切换为列表展示", { exact: true }),
        ).click();
        const table = page.getByRole("table", { name: "原料与路线列表" });
        await table.waitFor();
        for (const [field, expected] of topic.facts) {
          await assertSingleLine(
            table.getByRole("columnheader", { name: field }),
          );
          const cell = sample.getByRole("cell").filter({ hasText: expected });
          await assertSingleLine(cell);
        }
        await visible(
          page.getByLabel("切换为卡片展示", { exact: true }),
        ).click();
      } finally {
        await page.setViewportSize(viewport);
      }
    }
    await sample.getByLabel(/^展开.*明细$/).click();
    if (topic.route === "honey") {
      assert.doesNotMatch(
        await sample.innerText(),
        /比野蜂蜜每批多赚|g／蜂房日/,
      );
    }
    if (topic.route === "woody") {
      assert.match(await sample.innerText(), /产出日/);
      assert.doesNotMatch(
        await sample.innerText(),
        /采用方式|计算窗口|种苗获取|内容来源|收获物单件售价|首次种苗参考价|112\s*天/,
      );
    }
    assert.doesNotMatch(
      await sample.innerText(),
      /相关资料|种苗资料|收获物资料|植株资料|查看原料加工路线/,
    );
    if (topic.route === "transition") {
      const details = await sample.innerText();
      assert.match(details, /采用方式\s*直卖\s*日均收益\s*3g/);
      assert.doesNotMatch(
        details,
        /生长照料|种苗参考成本|连续存活|计算窗口|本期(?:可)?收获次数/,
      );
    }
    assert.equal(
      await sample
        .locator("taro-button-core")
        .filter({ hasText: /资料|查看原料加工路线/ })
        .count(),
      0,
    );
    await sample.getByLabel(/^收起.*明细$/).click();
    if (topic.route === "woody") {
      return;
    }
    if (topic.route === "transition" || topic.route === "aging") {
      let panel = await openTopicConditions(page, topic.route);
      const transition = topic.route === "transition";
      if (!transition) {
        assert.deepEqual(
          await panel
            .getByRole("group")
            .evaluateAll((groups) =>
              groups.map((group) => group.getAttribute("aria-label")),
            ),
          ["种植类型", "产物类型"],
        );
        assert.equal(await option(panel, "灌木").count(), 0);
        assert.equal(await option(panel, "种子").count(), 0);
        await option(panel, "作物").click();
        await option(panel, "水果").click();
      } else {
        await option(panel, "复收").click();
        assert.equal(
          await option(panel, "全部").getAttribute("aria-pressed"),
          "false",
        );
      }
      assert(await sample.isVisible(), "草稿保留已应用结果");
      await applyTopicConditions(panel);
      await sample.waitFor({ state: "hidden" });
      panel = await openTopicConditions(page, topic.route);
      if (transition) {
        await option(panel, "单收").click();
        assert.equal(
          await option(panel, "复收").getAttribute("aria-pressed"),
          "false",
        );
      } else {
        for (const name of ["作物", "水果"]) {
          assert.equal(
            await option(panel, name).getAttribute("aria-pressed"),
            "false",
          );
        }
      }
      await panelButton(panel, "重置").click();
      await applyTopicConditions(panel);
      await sample.waitFor();
    }
    await selectChoice(page, topic.control, topic.excludes);
    await sample.waitFor({ state: "hidden" });
    await selectChoice(page, topic.control, topic.includes);
    await sample.waitFor();
    if (topic.route === "transition") {
      await selectChoice(page, "换季", "全部换季");
      await search(topic.search, "上古水果");
      const ancient = visible(page.locator("[data-planning-row]")).filter({
        has: page.getByText("上古水果", { exact: true }),
      });
      await ancient.first().waitFor();
      assert.equal(await ancient.count(), 1);
      assert.match(await ancient.innerText(), /收获类型\s*复收/);
    }
    return;
  }
  switch (label) {
    case "种植规划": {
      await text("种植规划").waitFor();
      assert.doesNotMatch((await readLayout(page)).visibleBody, /跨季成熟株/);
      await assertCalendarDates(page, "春季", "1 日", "夏季 28 日");
      await verifyCalendarLayout(page);
      await search("搜索作物、种苗或路线", "防风草");
      const original = await row("472").innerText();
      await verifyCalendarFilters(page, row("472"), original);
      let closeSettings = await openPlantingSettings(page);
      let panel = await openSelection(page, "加工方式");
      await checkFooter(page, panel);
      await panelButton(panel, "清空").click();
      await panelButton(panel, "取消").click();
      await assertProcessingSelection(page, "vanilla");
      await closeSettings();
      assert.equal(await row("472").innerText(), original);
      closeSettings = await openPlantingSettings(page);
      panel = await openSelection(page, "加工方式");
      assert.equal(await option(panel, "直卖").count(), 0);
      assert.equal(await panelButton(panel, "仅直卖").count(), 0);
      await panelButton(panel, "清空").click();
      await panelButton(panel, "应用").click();
      await assertProcessingSelection(page, "vanilla", 0);
      await closeSettings();
      const direct = await row("472").innerText();
      assert.notEqual(direct, original);
      const parsnip = row("472");
      await parsnip.getByLabel("展开防风草明细", { exact: true }).click();
      assert.match(await parsnip.innerText(), /采用方式\s*直卖/);
      await parsnip.getByLabel("收起防风草明细", { exact: true }).click();
      await search("搜索作物、种苗或路线", "");
      report.checks.push("种植规划取消加工草稿保留原方案，清空后采用直卖");
      for (const label of ["种苗渠道", "日期判定", "收获截止日"]) {
        assert.equal(await visible(page.getByLabel(label)).count(), 0);
      }
      assert.equal(await text("选择游戏季节").count(), 0);
      assert.equal(await text("选择日期").count(), 0);
      await selectChoice(page, "播种季节", "夏季", [
        "春季",
        "夏季",
        "秋季",
        "冬季",
      ]);
      await assertCalendarDates(page, "夏季", "1 日", "秋季 28 日");
      await selectChoice(
        page,
        "播种日",
        "28 日",
        Array.from({ length: 28 }, (_, i) => `${i + 1} 日`),
      );
      assert.equal(await text("按日期的种植方案").count(), 0);
      await text("未选耕种职业").waitFor();
      const sortButton = sortControl(page, "结果排序");
      const [countBox, sortBox, viewBox] = await Promise.all([
        text(/^共 \d+ 条结果$/).boundingBox(),
        sortButton.boundingBox(),
        visible(page.getByLabel("切换为列表展示")).boundingBox(),
      ]);
      assert(countBox && sortBox, "种植规划显示结果总数和排序按钮");
      assert(
        countBox.x + countBox.width <= sortBox.x,
        "结果总数在排序按钮左侧",
      );
      assert(viewBox && sortBox.x + sortBox.width <= viewBox.x);
      assert(countBox.x + countBox.width + 18 >= sortBox.x, "排序紧跟计数");
      assert(
        Math.abs(
          countBox.y + countBox.height / 2 - (sortBox.y + sortBox.height / 2),
        ) <= 2,
        "结果总数和排序按钮在同一行",
      );
      report.checks.push("结果总数与排序图标同一行");
      assert.deepEqual(await readSortCycle(sortButton), [
        "加工增值",
        "售价",
        "日均收益",
      ]);
      for (const [mode, metric] of [
        ["加工增值", "加工增值"],
        ["售价", "直卖售价"],
      ]) {
        await sortTo(page, "结果排序", mode);
        const values = await visible(page.locator("[data-planning-row]"))
          .getByText(metric, { exact: true })
          .evaluateAll((labels) =>
            labels.map((label) => {
              const text = label.nextElementSibling.textContent.replaceAll(
                ",",
                "",
              );
              const gold = text.match(/^\s*(-?\d+)\s*g/);
              return gold ? Number(gold[1]) : null;
            }),
          );
        assert(
          new Set(values.filter((value) => value !== null)).size > 1,
          metric,
        );
        assert.deepEqual(
          values,
          [...values].sort((a, b) => (b ?? -Infinity) - (a ?? -Infinity)),
          metric,
        );
      }
      await sortTo(page, "结果排序", "日均收益");
      const dailyRows = visible(page.locator("[data-planning-row]"));
      const dailySample = [];
      for (let index = 0; index < 6; index++) {
        const card = dailyRows.nth(index);
        await card.getByLabel(/^展开.*明细$/).click();
        const dailyGold = await card
          .getByText("日均收益", { exact: true })
          .locator("xpath=following-sibling::*[1]")
          .innerText();
        assert.match(dailyGold, /^-?[\d,]+g$/);
        dailySample.push(Number(dailyGold.replace(/[,g]/g, "")));
      }
      assert.deepEqual(
        dailySample,
        dailySample.slice().sort((a, b) => b - a),
      );
      await dailyRows
        .nth(dailySample.length - 1)
        .getByLabel(/^收起.*明细$/)
        .click();
      const searchCrop = (value) => search("搜索作物、种苗或路线", value);
      const field = (id, label) =>
        row(id)
          .getByText(label, { exact: true })
          .locator("xpath=following-sibling::*[1]")
          .innerText();
      const expandDetails = async (id) => {
        const button = row(id).getByLabel(/^展开.*明细$/);
        if (await button.count()) {
          await button.click();
        }
      };
      await searchCrop("玉米");
      await selectChoice(page, "截止季节", "夏季 28 日", [
        "夏季 28 日",
        "秋季 28 日",
        "冬季 28 日",
        "次年春季 28 日",
      ]);
      assert.match(await field("487", "可收获次数"), /^0\s*次$/);
      await selectChoice(page, "播种日", "1 日");
      await assertCalendarDates(page, "夏季", "1 日", "夏季 28 日");
      const corn = row("487");
      const coreFields = ["产季", "直卖售价", "加工增值", "可收获次数"];
      const closed = await corn.innerText();
      assert.doesNotMatch(closed, /首次收获|采用方式|日均收益/);
      const fieldPositions = coreFields.map((name) => closed.indexOf(name));
      assert(fieldPositions.every((position) => position >= 0));
      assert.deepEqual(
        fieldPositions,
        [...fieldPositions].sort((a, b) => a - b),
      );
      assert.match(await field("487", "可收获次数"), /^4\s*次$/);
      await expandDetails("487");
      assert.equal(await field("487", "首次收获"), "夏季 15 日");
      assert.equal(await field("487", "采用方式"), "直卖");
      assert.match(await field("487", "日均收益"), /^-?[\d,]+g$/);
      assert.match(await field("487", "适生天数"), /^28\s*天$/);
      assert.doesNotMatch(
        await corn.innerText(),
        /内容来源|每粒现金成本|种苗获取|窗口内收获日|已收录金币报价|种苗投入|种苗总支出|本期直卖净收益|补种|预计产量|每次收获净回款|比较收获物加工路线|种苗资料|收获物资料|小桶资料|对照加工方式|查看标准收益/,
      );
      await page.getByLabel("切换为列表展示", { exact: true }).click();
      const list = visible(page.locator('[data-planning-result-list="true"]'));
      await list.waitFor();
      assert.deepEqual(await list.getByRole("columnheader").allTextContents(), [
        "作物",
        ...coreFields,
      ]);
      assert.match(
        await list.locator('[data-planning-row="487"]').innerText(),
        /夏季 15 日/,
      );
      const dimensions = await readLayout(page);
      assert(dimensions.scrollWidth <= dimensions.width + 1);
      await page.getByLabel("切换为卡片展示", { exact: true }).click();
      await list.waitFor({ state: "hidden" });
      report.checks.push("种植卡片与列表字段、明细和切换上下文");
      report.checks.push("当季 28 日截止，计算夏播玉米与季末无收获");
      await selectChoice(page, "播种日", "28 日");
      await selectChoice(page, "截止季节", "秋季 28 日");
      await expandDetails("487");
      assert.equal(await field("487", "首次收获"), "秋季 14 日");
      assert.match(await field("487", "可收获次数"), /^4\s*次$/);
      assert.match(await field("487", "加工增值"), /^50\s*g／格$/);
      await selectChoice(page, "截止季节", "次年春季 28 日");
      await assertCalendarDates(page, "夏季", "28 日", "次年春季 28 日");
      assert.match(await field("487", "可收获次数"), /^4\s*次$/);
      assert.equal(await field("487", "日均收益"), "2g");
      await selectChoice(page, "播种季节", "秋季");
      await assertCalendarDates(page, "秋季", "28 日", "次年春季 28 日");
      await selectChoice(page, "播种季节", "夏季");
      report.checks.push("春初默认播种，截止随季节默认更新并保留手选");
      await selectChoice(page, "种植地点", "温室");
      await searchCrop("防风草");
      await expandDetails("472");
      assert.equal(await field("472", "首次收获"), "秋季 4 日");
      assert.match(await field("472", "可收获次数"), /^21\s*次$/);
      assert.match(await field("472", "加工增值"), /^315\s*g／格$/);
      assert.match(await field("472", "适生天数"), /^85\s*天$/);
      report.checks.push("截止季末与跨年、适生天数、三种排序轮换");
      closeSettings = await openPlantingSettings(page);
      await assertProcessingSelection(page, "vanilla", 0);
      panel = await openSelection(page, "加工方式");
      await checkFooter(page, panel);
      await panelButton(panel, "取消").click();
      await closeSettings();
      assert.match(await field("472", "可收获次数"), /^21\s*次$/);
      await expandDetails("472");
      assert.match(await field("472", "采用方式"), /直卖/);
      await selectChoice(page, "种植地点", "室外");
      await expandDetails("472");
      assert.match(await row("472").innerText(), /播种季节或地点不适用/);
      await searchCrop("");
      await row("472").waitFor({ state: "hidden" });
      report.checks.push("搜索保留不适用原因，清空搜索回到期限内可收结果");
      report.checks.push("种植规划共用齿轮设置，空选保留收获日期");
      break;
    }
    case "作物加工路线": {
      assert.equal(await text("季节").count(), 0);
      await selectChoice(page, "季节", "全部季节", [
        "全部季节",
        "春",
        "夏",
        "秋",
        "冬",
      ]);
      const initialPanel = await openPlanningCondition(page, "crop-processing");
      await verifyProcessingGroups(initialPanel, {
        种植类型: ["作物", "果树", "灌木"],
        产物类型: ["蔬菜", "水果", "花"],
      });
      await panelButton(initialPanel, "取消").click();
      for (const control of [
        "原料领域",
        "推荐筛选",
        "显示",
        "晾晒环境",
        "比较依据",
        "收获物类型",
        "适生季节",
      ]) {
        assert.equal(
          await visible(page.getByLabel(control, { exact: true })).count(),
          0,
        );
      }
      const routes = visible(page.locator("[data-planning-row]"));
      await routes.nth(29).waitFor();
      assert.equal(await routes.count(), 30);
      const firstRouteIds = await routes.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-planning-row")),
      );
      await visible(page.getByText(/^显示更多（30／\d+）$/)).click();
      await routes.nth(59).waitFor();
      const appendedRouteIds = await routes.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-planning-row")),
      );
      assert.equal(appendedRouteIds.length, 60);
      assert.deepEqual(appendedRouteIds.slice(0, 30), firstRouteIds);
      assert.equal(new Set(appendedRouteIds).size, 60);
      report.checks.push(
        "作物加工按排序从 30 追加到 60 条路线，原生路线身份无重复",
      );
      await search("搜索收获物、成品或设备", "防风草");
      await routes.filter({ hasText: "78 g/份原料" }).first().waitFor();
      assert.match(
        await routes.filter({ hasText: "78 g/份原料" }).first().innerText(),
        /43 g\/份原料/,
      );
      const sorter = sortControl(page, "作物加工排序");
      assert.deepEqual(await readSortCycle(sorter), [
        "成品售价",
        "加工增值",
        "每设备日增值",
      ]);
      await sortTo(page, "作物加工排序", "加工增值");
      assert.match(await routes.first().innerText(), /85 g\/份原料/);
      await routes
        .first()
        .getByLabel(/^展开.*明细$/)
        .click();
      const removedCropDetails =
        /收获物类型|适生季节|直卖计价品质|每份净回款|累计设备占用|获取与制作/;
      assert.doesNotMatch(await routes.first().innerText(), removedCropDetails);
      let closeSettings = await openPlantingSettings(page);
      let panel = await openSelection(page, "加工方式");
      await checkFooter(page, panel);
      await panelButton(panel, "清空").click();
      await panelButton(panel, "取消").click();
      await closeSettings();
      assert.match(await routes.first().innerText(), /85 g\/份原料/);
      closeSettings = await openPlantingSettings(page);
      panel = await openSelection(page, "加工方式");
      await panelButton(panel, "清空").click();
      await panelButton(panel, "应用").click();
      await closeSettings();
      await text("尚未选择加工方式").waitFor();
      closeSettings = await openPlantingSettings(page);
      panel = await openSelection(page, "加工方式");
      await panel
        .getByPlaceholder("搜索设备或路线")
        .locator("input")
        .fill("小桶");
      await option(panel, "小桶").click();
      await option(panel, "磨坊 → 小桶").waitFor();
      await panelButton(panel, "应用").click();
      await closeSettings();
      await selectChoice(page, "季节", "冬");
      await routes.first().waitFor({ state: "hidden" });
      await selectChoice(page, "季节", "春");
      await routes.filter({ hasText: "78 g/份原料" }).first().waitFor();
      assert.equal(
        await visible(page.getByLabel("种植类型", { exact: true })).count(),
        0,
      );
      panel = await openPlanningCondition(page, "crop-processing");
      await option(panel, "蔬菜").click();
      assert.equal(
        await option(panel, "蔬菜").getAttribute("aria-pressed"),
        "false",
      );
      assert.equal(await routes.count(), 1, "勾选草稿保留当前结果");
      await panelButton(panel, "取消").click();
      await routes.filter({ hasText: "78 g/份原料" }).first().waitFor();
      panel = await openPlanningCondition(page, "crop-processing");
      assert.equal(
        await option(panel, "蔬菜").getAttribute("aria-pressed"),
        "true",
      );
      await option(panel, "果树").click();
      await option(panel, "灌木").click();
      await option(panel, "花").click();
      await option(panel, "蔬菜").click();
      await applyTopicConditions(panel);
      await routes.first().waitFor({ state: "hidden" });
      const trigger = visible(
        page.locator("#planning-condition-crop-processing"),
      );
      assert.match(await trigger.innerText(), /已筛 2 组/);
      panel = await openPlanningCondition(page, "crop-processing");
      await panelButton(panel, "重置").click();
      assert.equal(await routes.count(), 0, "重置只改草稿");
      await panelButton(panel, "取消").click();
      assert.match(await trigger.innerText(), /已筛 2 组/);
      panel = await openPlanningCondition(page, "crop-processing");
      assert.equal(
        await option(panel, "蔬菜").getAttribute("aria-pressed"),
        "false",
      );
      await panelButton(panel, "重置").click();
      await applyTopicConditions(panel);
      assert.match(await trigger.innerText(), /全部/);
      assert.match(
        await visible(page.getByLabel("季节", { exact: true })).innerText(),
        /春/,
      );
      await routes.filter({ hasText: "78 g/份原料" }).first().waitFor();
      assert.equal(await routes.count(), 1);
      report.checks.push("加工筛选保留路线选择与空选反馈");
      closeSettings = await openPlantingSettings(page);
      panel = await openSelection(page, "加工方式");
      await panelButton(panel, "全选").click();
      await panelButton(panel, "应用").click();
      await closeSettings();
      await visible(page.locator("#processing-view-toggle")).click();
      const list = visible(page.locator("[data-planning-result-list]"));
      await list.waitFor();
      assert.match(await sorter.getAttribute("aria-label"), /加工增值$/);
      assert.equal(await routes.count(), 2, "防风草的两条实际路线分别占一行");
      // Taro mounts the rows before enabling horizontal scrolling on the host.
      await page.waitForFunction(
        (element) =>
          /auto|scroll/.test(getComputedStyle(element).overflowX) &&
          element.scrollWidth > element.clientWidth + 10,
        await list.elementHandle(),
      );
      const anchor = list.getByRole("rowheader").first();
      const amount = list.getByRole("cell").first();
      const originalX = (await anchor.boundingBox()).x;
      const amountX = (await amount.boundingBox()).x;
      const scrollLeft = await list.evaluate((element) => {
        element.scrollLeft = 160;
        return element.scrollLeft;
      });
      assert(scrollLeft > 0, "加工路线列表可横向滚动");
      assert(
        Math.abs((await anchor.boundingBox()).x - originalX) < 2,
        "路线首列固定",
      );
      assert(
        Math.abs((await amount.boundingBox()).x - amountX + scrollLeft) < 2,
        "金额列随横向滚动移动",
      );
      const detail = routes.filter({ hasText: "78 g/份原料" });
      assert.match(await detail.innerText(), /11 g\/设备日/);
      await detail.getByLabel(/^展开.*明细$/).click();
      await detail.getByText("辅料", { exact: true }).waitFor();
      assert.equal(
        await detail.getByText("每份原料辅料成本", { exact: true }).count(),
        0,
      );
      assert.doesNotMatch(await detail.innerText(), removedCropDetails);
      await visible(page.locator("#processing-view-toggle")).click();
      await detail.getByText("辅料", { exact: true }).waitFor();
      assert.equal(
        await detail.getByText("每份原料辅料成本", { exact: true }).count(),
        0,
      );
      report.checks.push("加工逐路线列表固定首列，切换保留同一路线明细");
      break;
    }
    case "畜产品加工路线": {
      assert.equal(await text("原料品质").count(), 0);
      const productSearch = "搜索畜产品、来源动物、成品或设备";
      await search(productSearch, "牛奶");
      const milk = visible(page.locator("[data-planning-row]")).filter({
        hasText: "牛奶",
      });
      await milk.first().waitFor();
      assert.match(await milk.first().innerText(), /g\/份原料/);
      await selectChoice(page, "原料品质", "铱星");
      await milk.filter({ hasText: "-20 g/份原料" }).first().waitFor();
      await selectChoice(page, "原料品质", "普通");
      await milk.filter({ hasText: "105 g/份原料" }).first().waitFor();
      const sorter = sortControl(page, "畜产品加工排序");
      assert.deepEqual(await readSortCycle(sorter), [
        "成品售价",
        "加工增值",
        "每设备日增值",
      ]);
      await sortTo(page, "畜产品加工排序", "每设备日增值");
      await visible(page.locator("#processing-view-toggle")).click();
      const list = visible(page.locator("[data-planning-result-list]"));
      await list.waitFor();
      assert.match(await sorter.getAttribute("aria-label"), /每设备日增值$/);
      const closeSettings = await openPlantingSettings(page);
      await assertProcessingSelection(page, "vanilla");
      await closeSettings();
      await list.waitFor();
      assert.match(await sorter.getAttribute("aria-label"), /每设备日增值$/);
      await visible(page.locator("#processing-view-toggle")).click();
      await milk.first().waitFor();
      for (const control of ["原料领域", "推荐筛选", "晾晒环境", "比较依据"]) {
        assert.equal(
          await visible(page.getByLabel(control, { exact: true })).count(),
          0,
        );
      }
      await search(productSearch, "兔子");
      await visible(page.locator("[data-planning-row]"))
        .filter({ hasText: "兔子" })
        .first()
        .waitFor();
      assert.equal(
        await visible(page.getByLabel("饲养建筑", { exact: true })).count(),
        0,
      );
      const animalPanel = await openPlanningCondition(
        page,
        "animal-processing",
      );
      await verifyProcessingGroups(animalPanel, {
        饲养建筑: ["鸡舍", "畜棚"],
      });
      await option(animalPanel, "鸡舍").click();
      assert.equal(
        await option(animalPanel, "畜棚").getAttribute("aria-pressed"),
        "true",
      );
      await applyTopicConditions(animalPanel);
      await text("没有符合条件的加工路线").waitFor();
      await search(productSearch, "绵羊");
      const sheep = visible(page.locator("[data-planning-row]"))
        .filter({ hasText: "绵羊" })
        .first();
      await sheep.waitFor();
      assert.doesNotMatch(await sheep.innerText(), /兔子/);
      break;
    }
    case "钓点收益": {
      const sorter = sortControl(page, "按期望降序");
      await readSortCycle(sorter);
      assert(
        await sorter
          .locator("xpath=..")
          .locator("[data-planning-result-count]")
          .isVisible(),
      );
      const panel = await openPlanningCondition(page, "sites");
      await selectChoice(page, "开始时间", "06:30");
      await selectChoice(page, "结束时间", "06:30");
      await panel.getByText("结束时间必须晚于开始时间。").waitFor();
      const apply = await panelButton(panel, "应用").elementHandle();
      await page.waitForFunction((button) => button.disabled, apply);
      await panel.getByText("重置", { exact: true }).click();
      await page.waitForFunction((button) => !button.disabled, apply);
      const rods = panel.getByRole("group", { name: "鱼竿" });
      await option(rods, "高级铱金鱼竿").click();
      await selectChoice(page, "品质浮标（个）", "2", ["0", "1", "2"]);
      await option(rods, "铱金鱼竿").click();
      assert.match(await panel.getByLabel("品质浮标（个）").innerText(), /1/);
      await selectChoice(page, "开始时间", "06:30");
      await panel.getByText("应用", { exact: true }).click();
      await panel.waitFor({ state: "hidden" });
      await visible(page.locator("#planning-condition-sites"))
        .filter({ hasText: "06:30–次日02:00" })
        .waitFor();
      assert.match((await readLayout(page)).visibleBody, /g\/条/);
      const toggle = visible(page.locator("#waters-sites-view-toggle"));
      await toggle.click();
      const table = visible(
        page.getByRole("table", { name: "钓点／场景列表" }),
      );
      await table
        .getByRole("columnheader", { name: "择优期望", exact: true })
        .waitFor();
      await table
        .getByLabel(/^展开.*明细$/)
        .first()
        .click();
      await table.getByText("时段／水深", { exact: true }).waitFor();
      await toggle.click();
      break;
    }
    case "熏鱼比较": {
      await readSortCycle(sortControl(page, "由高到低"));
      await search("搜索鱼名或地点", "传说之鱼");
      await selectChoice(page, "传说鱼类别", "传说鱼", [
        "全部",
        "传说鱼",
        "非传说鱼",
      ]);
      await text("共 8 条结果").waitFor();
      await search("搜索鱼名或地点", "鲟鱼");
      await text("共 0 条结果").waitFor();
      await selectChoice(page, "传说鱼类别", "非传说鱼");
      await text("共 4 条结果").waitFor();
      const panel = await openPlanningCondition(page, "smoking");
      const qualities = panel.getByRole("group", { name: "品质", exact: true });
      await option(qualities, "普通").click();
      assert.equal(
        await option(qualities, "普通").getAttribute("aria-pressed"),
        "true",
      );
      await panel.getByText("应用", { exact: true }).click();
      await text("共 1 条结果").waitFor();
      await openPlanningCondition(page, "smoking");
      await panel.getByText("重置", { exact: true }).click();
      await qualities
        .locator('[aria-label="全部品质"][aria-pressed="true"]')
        .waitFor();
      await panel.getByText("应用", { exact: true }).click();
      await text("-50 g/条").waitFor();
      await text("400 g/条").first().waitFor();
      const silver = visible(page.getByLabel("银星品质", { exact: true }));
      await silver.waitFor();
      const title = silver.locator("xpath=..");
      assert.match(await title.innerText(), /鲟鱼/);
      assert.equal(await text("查看明细").count(), 0);
      const toggle = visible(page.locator("#waters-smoking-view-toggle"));
      await toggle.click();
      const table = visible(
        page.getByRole("table", { name: "鱼种／品质列表" }),
      );
      await table
        .getByRole("columnheader", { name: "加工增值", exact: true })
        .waitFor();
      const silverAnchor = table
        .getByRole("rowheader")
        .filter({ has: page.getByLabel("银星品质", { exact: true }) });
      await silverAnchor.getByLabel(/^展开.*明细$/).click();
      await table.getByLabel("鲟鱼鱼类图鉴", { exact: true }).waitFor();
      await toggle.click();
      break;
    }
    case "鱼塘赚钱": {
      assert.equal(
        await visible(page.getByLabel("鱼苗获取季节", { exact: true })).count(),
        0,
      );
      await verifyVanillaPondSource(page, "pond");
      await search("搜索鱼种", "传说之鱼");
      await selectChoice(page, "传说鱼类别", "传说鱼", [
        "全部",
        "传说鱼",
        "非传说鱼",
      ]);
      await text("共 2 条结果").waitFor();
      await search("搜索鱼种", "鲟鱼");
      await text("共 0 条结果").waitFor();
      await selectChoice(page, "传说鱼类别", "非传说鱼");
      const sturgeon = visible(page.locator('[data-planning-row="698"]'));
      async function verifyIncome(population, processed, raw, gain) {
        await sturgeon.getByText(population, { exact: true }).waitFor();
        for (const [label, value] of [
          ["鱼卵加工合计", processed],
          ["全部直卖合计", raw],
          ["加工增值", gain],
        ]) {
          const field = sturgeon
            .getByText(label, { exact: true })
            .locator("xpath=following-sibling::*[1]");
          assert.equal((await field.innerText()).trim(), value + " g/塘/日");
        }
      }
      await verifyIncome("满塘 · 10 条", 713, 185, 527);
      await applyPondPopulation(page, "pond", "1 条");
      await verifyIncome("当前 1 条／满塘 10 条", 29, 7, 21);
      await applyPondPopulation(page, "pond", "各自满塘");
      await verifyIncome("满塘 · 10 条", 713, 185, 527);
      await readSortCycle(sortControl(page, "收益降序"));
      await sortTo(page, "收益降序", /直卖/);
      assert.equal(
        await visible(page.getByLabel("目标产物", { exact: true })).count(),
        0,
      );
      const toggle = visible(page.locator("#waters-pond-view-toggle"));
      await toggle.click();
      const table = visible(page.getByRole("table", { name: "鱼种列表" }));
      await table
        .getByRole("columnheader", { name: "鱼群", exact: true })
        .waitFor();
      assert.match(await table.innerText(), /713 g\/塘\/日/);
      const closeSettings = await openPlantingSettings(page);
      await closeSettings();
      await table.waitFor();
      assert.match(await table.innerText(), /鲟鱼/);
      await toggle.click();
      break;
    }
    case "鱼塘得材料": {
      assert.equal(
        await visible(page.getByLabel("鱼苗获取季节", { exact: true })).count(),
        0,
      );
      await verifyVanillaPondSource(page, "pond-materials");
      await verifyTargetSections(
        page,
        [
          ["74", "五彩碎片", "priority"],
          ["852", "龙牙", "priority"],
          ["72", "钻石", "priority"],
          ["CaveJelly", "洞穴凝胶", "priority"],
          ["168", "垃圾", "other"],
          ["DN.SnS_WaterEssence", "水之精华", null],
        ],
        { priority: 11, other: 48 },
      );
      const grouping = sortControl(page, "结果分组");
      assert.deepEqual(await readSortCycle(grouping), [
        "按材料分组",
        "按鱼塘分组",
      ]);
      await choosePondTarget(page, "72", "钻石");
      await text("共 2 条结果").waitFor();
      await verifyDiamondGroups(page, "material");
      await grouping.click();
      await verifyDiamondGroups(page, "pond");
      const toggle = visible(
        page.locator("#waters-pond-materials-view-toggle"),
      );
      await toggle.click();
      const list = visible(page.locator("[data-planning-result-list]"));
      await list
        .getByRole("columnheader", { name: "产物", exact: true })
        .waitFor();
      await verifyDiamondGroups(page, "pond");
      await grouping.click();
      await list
        .getByRole("columnheader", { name: "来源鱼塘", exact: true })
        .waitFor();
      await verifyDiamondGroups(page, "material");
      await toggle.click();
      await choosePondTarget(page, "roe");
      await search("搜索鱼种或产物", "鲟鱼");
      await text(/95%/).first().waitFor();
      assert.doesNotMatch((await readLayout(page)).visibleBody, /g\/塘\/日/);
      await choosePondTarget(page, "special");
      await applyPondPopulation(page, "pond-materials", "1 条");
      await search("搜索鱼种或产物", "岩浆晶球");
      await text(/还差\s*8\s*条/)
        .first()
        .waitFor();
      await toggle.click();
      const table = visible(page.locator("[data-planning-result-list]"));
      await table
        .getByRole("columnheader", { name: "最低鱼群", exact: true })
        .waitFor();
      assert.match(await table.innerText(), /还差\s*8\s*条/);
      await toggle.click();
      break;
    }
    case "动物饲养": {
      const toggle = visible(page.locator("#livestock-view-toggle"));
      const farmSorter = sortControl(page, "饲养收益结果排序");
      const firstAnimal = visible(page.locator("[data-planning-row]")).first();
      const originalAnimal = await firstAnimal.innerText();
      const conditions = await openPlanningCondition(page, "farm");
      const period = option(conditions, "计算周期（天）").locator("input");
      const hay = option(conditions, "喂干草（天）").locator("input");
      await period.fill("7");
      await period.blur();
      assert.equal(await hay.inputValue(), "7");
      await panelButton(conditions, "取消").click();
      assert.equal(await firstAnimal.innerText(), originalAnimal);
      await openPlanningCondition(page, "farm");
      assert.equal(await period.inputValue(), "28");
      await period.fill("9");
      await period.fill("");
      await period.blur();
      assert.equal(await period.inputValue(), "28");
      assert.equal(await hay.inputValue(), "28");
      await period.fill("8");
      await period.fill("");
      await panelButton(conditions, "应用").click();
      assert.equal(await firstAnimal.innerText(), originalAnimal);
      await openPlanningCondition(page, "farm");
      assert.equal(await period.inputValue(), "28");
      await period.fill("7");
      await panelButton(conditions, "应用").click();
      assert.notEqual(await firstAnimal.innerText(), originalAnimal);
      await openPlanningCondition(page, "farm");
      assert.equal(await hay.inputValue(), "7");
      await panelButton(conditions, "重置").click();
      await panelButton(conditions, "应用").click();
      assert.equal(await firstAnimal.innerText(), originalAnimal);
      await readSortCycle(farmSorter);
      assert(
        await farmSorter
          .locator("xpath=..")
          .locator("[data-planning-result-count]")
          .isVisible(),
      );
      await toggle.click();
      const farm = visible(page.getByRole("table", { name: "动物列表" }));
      await farm
        .getByRole("columnheader", { name: "日均净收益", exact: true })
        .waitFor();
      await farm
        .getByLabel(/^展开.*明细$/)
        .first()
        .click();
      await farm.getByText("饲料成本", { exact: true }).waitFor();
      await toggle.click();
      assert.equal(await selectionTrigger(page, "允许的加工设备").count(), 0);

      async function setWays(names) {
        const close = await openPlantingSettings(page);
        const panel = await openSelection(page, "加工方式");
        await checkFooter(page, panel);
        await panelButton(panel, "清空").click();
        for (const name of names) {
          await option(panel, name).click();
        }
        await panelButton(panel, "应用").click();
        await close();
      }
      await setWays([]);
      await text(/当前仅直卖/)
        .first()
        .waitFor();
      await selectChoice(page, "养殖任务", "畜产品加工");
      await search("搜索畜产品", "牛奶");
      const milk = visible(page.locator("[data-planning-row]")).filter({
        has: page.getByText("牛奶（普通）", { exact: true }),
      });
      await milk.first().waitFor();
      assert.equal(await milk.count(), 1);
      assert.match(await milk.first().innerText(), /直卖/);
      await openPlanningCondition(page, "farm");
      const coop = option(conditions, "鸡舍");
      await coop.click();
      assert.equal(await coop.getAttribute("aria-pressed"), "true");
      assert.equal(
        await option(conditions, "全部建筑").getAttribute("aria-pressed"),
        "false",
      );
      await panelButton(conditions, "应用").click();
      await milk.waitFor({ state: "hidden" });
      await openPlanningCondition(page, "farm");
      await panelButton(conditions, "重置").click();
      await panelButton(conditions, "应用").click();
      await milk.waitFor();

      await setWays(["压酪机"]);
      await milk.filter({ hasText: "105 g／份主料" }).waitFor();
      assert.equal(await milk.filter({ hasText: "木桶陈酿" }).count(), 0);

      await setWays(["压酪机 → 木桶陈酿"]);
      const aged = milk.filter({ hasText: "335 g／份主料" });
      await aged.waitFor();
      assert.match(await aged.innerText(), /压酪机 → 木桶陈酿/);
      assert.equal(await milk.filter({ hasText: "105 g／份主料" }).count(), 0);
      await readSortCycle(sortControl(page, "畜产品加工结果排序"));
      await toggle.click();
      const products = visible(
        page.getByRole("table", { name: "畜产品／品质列表" }),
      );
      await products
        .getByRole("columnheader", { name: "加工增值", exact: true })
        .waitFor();
      await products
        .locator("[data-planning-row]")
        .filter({ hasText: "335 g／份主料" })
        .getByLabel(/^展开.*明细$/)
        .click();
      await products.getByText("畜产品资料", { exact: true }).waitFor();
      await toggle.click();
      report.checks.push(
        "养殖和畜产品共用规划齿轮，直卖、单步与独立选择的完整加工链按实际回款比较",
      );

      await selectChoice(page, "养殖任务", "史莱姆屋");
      const totals = text(/^周期直卖 /);
      const originalTotals = await totals.innerText();
      await openPlanningCondition(page, "farm");
      assert.equal(await conditions.getByText(/史莱姆蛋来源/).count(), 0);
      await option(conditions, "史莱姆计算天数").locator("input").fill("1");
      await panelButton(conditions, "应用").click();
      assert.notEqual(await totals.innerText(), originalTotals);
      await openPlanningCondition(page, "farm");
      await panelButton(conditions, "重置").click();
      await panelButton(conditions, "应用").click();
      assert.equal(await totals.innerText(), originalTotals);
      await readSortCycle(sortControl(page, "史莱姆屋结果排序"));
      await toggle.click();
      const eggs = visible(page.getByRole("table", { name: "史莱姆蛋列表" }));
      await eggs
        .getByRole("columnheader", { name: "压蛋概率", exact: true })
        .waitFor();
      assert.equal(await eggs.locator("[data-planning-row]").count(), 4);
      await toggle.click();
      const close = await openPlantingSettings(page);
      const panel = await openSelection(page, "加工方式");
      await panelButton(panel, "全选").click();
      await panelButton(panel, "应用").click();
      await close();
      break;
    }
    case "料理搭配": {
      await press("战斗");
      await text(/^共 [1-9]\d* 条结果$/).waitFor();
      await readSortCycle(sortControl(page, "结果排序"));
      assert.match((await readLayout(page)).visibleBody, /攻击/);
      await press("钓鱼");
      await text(/^共 [1-9]\d* 条结果$/).waitFor();
      assert.match((await readLayout(page)).visibleBody, /钓鱼/);
      break;
    }
    case "恢复性价比": {
      report.recovery = await verifyRecovery(page, openPlanningCondition);
      break;
    }
    case "装备比较": {
      await selectChoice(page, "比较装备大类", "鞋子");
      await readSortCycle(sortControl(page, "候选排序"));
      await visible(page.getByLabel("切换为列表展示", { exact: true })).click();
      const buttons = visible(page.getByLabel(/^加入 · /));
      await buttons.nth(0).click();
      const filters = await openPlanningCondition(page, "equipment");
      const effects = filters.getByRole("group", { name: "效果", exact: true });
      const allEffects = option(effects, "全部效果");
      const defense = option(effects, "防御");
      await defense.click();
      assert.equal(await defense.getAttribute("aria-pressed"), "true");
      assert.equal(await allEffects.getAttribute("aria-pressed"), "false");
      assert.equal(
        await filters.getByRole("group", { name: "来源" }).count(),
        0,
      );
      await panelButton(filters, "取消").click();
      await buttons.first().waitFor();
      await openPlanningCondition(page, "equipment");
      assert.equal(await allEffects.getAttribute("aria-pressed"), "true");
      await defense.click();
      await panelButton(filters, "应用").click();
      await text("开始对比（1／4）").waitFor();
      await openPlanningCondition(page, "equipment");
      await panelButton(filters, "重置").click();
      await panelButton(filters, "应用").click();
      await buttons.first().waitFor();
      await visible(page.getByLabel("切换为卡片展示", { exact: true })).click();
      await buttons.nth(0).click();
      await text(/^开始对比/).click();
      await visible(page.locator('[data-comparison-field="防御"]')).waitFor();
      await visible(page.locator('[data-comparison-field="免疫"]')).waitFor();
      break;
    }
    default:
      assert(await visible(page.locator("[data-planning-row]")).count());
  }
}

async function fishingMealSnapshot(page) {
  const snapshot = await page.waitForFunction(() => {
    const shown = (element) => element.getBoundingClientRect().width > 0;
    const counter = Array.from(
      document.querySelectorAll("[data-planning-result-count]"),
    ).find(shown);
    const count = counter?.innerText.trim();
    const rows = Array.from(
      document.querySelectorAll("[data-planning-row]"),
    ).filter(shown);
    // The vanilla fishing preset has 20 ordered combinations, all on its first page.
    if (
      count !== "共 20 条结果" ||
      rows.length !== 20 ||
      !rows.some((row) => row.innerText.includes("海泡布丁"))
    ) {
      return null;
    }
    return {
      count,
      ids: rows.map((row) => row.getAttribute("data-planning-row")).sort(),
    };
  });
  return snapshot.jsonValue();
}

async function verifyMealContributions(page) {
  const press = (label) =>
    visible(page.getByText(label, { exact: true })).click();
  const search = visible(
    page.getByLabel("搜索搭配中的料理或口味", { exact: true }),
  ).locator("input");
  await press("采矿");
  await search.fill("香辣鳗鱼 ＋ 三倍浓缩咖啡");
  const name = "香辣鳗鱼 ＋ 三倍浓缩咖啡";
  const row = visible(page.locator("[data-planning-row]")).filter({
    has: page.getByText(name, { exact: true }),
  });
  const summary = row.getByRole("table", { name: "成员贡献与总计" }).first();
  await summary.waitFor();
  assert.deepEqual(await summary.getByRole("columnheader").allTextContents(), [
    "属性",
    "香辣鳗鱼",
    "三倍浓缩咖啡",
    "总计",
  ]);
  const cells = (label) =>
    summary
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: label, exact: true }),
      })
      .getByRole("cell")
      .allTextContents();
  assert.deepEqual(await cells("速度"), ["+1", "+1", "+2"]);
  assert.deepEqual(await cells("运气"), ["+1", "—", "+1"]);
  assert.deepEqual(await cells("目标时长"), ["7:00", "4:12", "共同 4:12"]);
  const box = await summary.boundingBox();
  const total = await summary
    .getByRole("columnheader", { name: "总计" })
    .boundingBox();
  assert(total.x + total.width <= box.x + box.width + 1);
  await row.getByText("查看明细", { exact: true }).click();
  assert.match(await row.innerText(), /123/);
  assert.match(await row.innerText(), /54/);
  await row.getByText("收起明细", { exact: true }).click();
  await press("调整目标");
  const dialog = visible(page.getByRole("dialog", { name: "调整目标" }));
  const weights = dialog.getByText(/调整排序权重/);
  await weights.click();
  const speed = dialog
    .getByLabel("速度 权重", { exact: true })
    .locator("input");
  assert.equal(await speed.inputValue(), "3");
  const footer = dialog.getByText("应用目标", { exact: true });
  const footerBox = await footer.boundingBox();
  assert(footerBox.y + footerBox.height <= page.viewportSize().height + 1);
  await dialog.getByLabel("提高速度权重", { exact: true }).click();
  await dialog.getByText("取消", { exact: true }).click();
  await visible(page.getByText("运气 ×5、速度 ×3", { exact: true })).waitFor();
  await press("调整目标");
  await weights.click();
  await speed.fill("4");
  await footer.click();
  await visible(page.getByText("运气 ×5、速度 ×4", { exact: true })).waitFor();
  assert.match(await row.innerText(), /加权得分\s*13/);
  await press("调整目标");
  await dialog.getByLabel("采矿", { exact: true }).click();
  await dialog.getByLabel("攻击", { exact: true }).click();
  await footer.click();
  await search.fill("魔法糖冰棍 ＋ 三倍浓缩咖啡");
  const many = visible(page.locator("[data-planning-row]")).filter({
    has: page.getByText("魔法糖冰棍 ＋ 三倍浓缩咖啡", { exact: true }),
  });
  await many.getByText(/另 1 项目标见明细/).waitFor();
  const attrs = await many.getByRole("rowheader").allTextContents();
  assert.deepEqual(attrs, ["运气", "速度", "采矿", "目标时长"]);
  await many.getByText("查看明细", { exact: true }).click();
  await many.getByRole("rowheader", { name: "攻击", exact: true }).waitFor();
  await sortTo(page, "结果排序", "共同持续时间");
  await many.waitFor();
  await press("钓鱼");
  await search.fill("");
  await press("调整目标");
  assert.equal(await weights.count(), 0);
  await dialog.getByText("取消", { exact: true }).click();
  await fishingMealSnapshot(page);
}

function availableMods() {
  const catalogue = JSON.parse(
    fs.readFileSync(
      path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
      "utf8",
    ),
  );
  return catalogue.profiles.modded.contentPacks.filter(({ id }) => id !== "V");
}

async function verifyPlanningBoundaries(page, openTab, open) {
  const packs = availableMods();
  await selectSettingsMods(page, packs, ["AM"]);
  await openTab("规划");
  await open("钓点收益", "/waters/pages/sites/index");
  await visible(page.getByLabel("搜索钓点或鱼名", { exact: true }))
    .locator("input")
    .fill("山区湖泊");
  await selectChoice(page, "季节", "春");
  await selectChoice(page, "天气", "非雨天");
  const scenarioId = JSON.stringify(["Mountain|", "spring", "dry", 5]);
  const row = visible(
    page.locator(`[data-planning-row=${JSON.stringify(scenarioId)}]`),
  );
  const price = row
    .getByText("直卖期望", { exact: true })
    .locator("xpath=following-sibling::*[1]");
  assert.equal((await price.innerText()).trim(), "87 g/条");
  const sitePanel = await openPlanningCondition(page, "sites");
  assert.equal(
    await sitePanel.getByRole("group", { name: "钓点来源" }).count(),
    0,
  );
  await sitePanel.getByText("应用", { exact: true }).click();
  await sitePanel.waitFor({ state: "hidden" });
  assert.equal((await price.innerText()).trim(), "87 g/条");
  report.checks.push("仅启用 AM 的钓点收益排除 SVE 鱼并隐藏钓点来源");
  report.water = {
    site: "Mountain|",
    selectedMods: ["AM"],
    rawGoldPerFish: 87,
  };

  await visible(page.getByLabel("返回上页", { exact: true }))
    .first()
    .click();
  await page.waitForURL("**/#/pages/planning/index");
  await openTab("图鉴");
  await selectSettingsMods(page, packs, []);
  await openTab("规划");
  await open("料理搭配", "/meals/pages/pairing/index");
  await visible(page.getByText("钓鱼", { exact: true })).click();
  const before = await fishingMealSnapshot(page);
  const conditions = await openPlanningCondition(page, "pairing");
  const hours = option(conditions, "最低持续游戏小时（0 不限）").locator(
    "input",
  );
  const exclusionSearch = option(conditions, "查找要排除的料理或口味").locator(
    "input",
  );
  await exclusionSearch.fill("海泡布丁");
  await option(conditions, "排除 海泡布丁").waitFor();
  await panelButton(conditions, "选品质／口味").click();
  const variants = conditions.getByRole("group", {
    name: "海泡布丁的品质与口味",
  });
  const ordinary = option(variants, "海泡布丁");
  const gold = option(variants, "海泡布丁（金星）");
  await ordinary.click();
  await gold.click();
  assert.equal(await ordinary.getAttribute("aria-pressed"), "true");
  assert.equal(await gold.getAttribute("aria-pressed"), "true");
  await ordinary.click();
  assert.equal(await ordinary.getAttribute("aria-pressed"), "false");
  assert.equal(await gold.getAttribute("aria-pressed"), "true");
  await hours.fill("99");
  await panelButton(conditions, "取消").click();
  assert.deepEqual(await fishingMealSnapshot(page), before);
  await openPlanningCondition(page, "pairing");
  assert.equal(await hours.inputValue(), "0");
  await conditions
    .getByText("排除物品／品质口味（0）", { exact: true })
    .waitFor();
  await hours.fill(String(Number.MAX_SAFE_INTEGER));
  await hours.blur();
  const maximum = Number(await hours.inputValue());
  assert.equal(maximum, Number.MAX_SAFE_INTEGER / 42000);
  await panelButton(conditions, "应用").click();
  await visible(
    page.getByText("当前目标、时长与排除条件下没有匹配组合。", { exact: true }),
  ).waitFor();
  assert.equal(
    await visible(
      page.getByText("无法完成当前搭配计算。", { exact: true }),
    ).count(),
    0,
  );
  await openPlanningCondition(page, "pairing");
  await panelButton(conditions, "重置").click();
  await panelButton(conditions, "应用").click();
  assert.deepEqual(await fishingMealSnapshot(page), before);
  report.checks.push("料理持续时间超上限得到空态，恢复 0 重现原有搭配");
  report.meals = { maximum, restored: before.count };
  report.artifactModifiedAt = fs
    .statSync(path.join(product, "index.html"))
    .mtime.toISOString();
  report.payloads = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => new URL(entry.name).pathname)
      .filter((path) => /\/(waters|meals)-planning\.packed\.json$/.test(path)),
  );
  assert.equal(new Set(report.payloads).size, 2);
  assert.deepEqual(report.errors, []);
}

async function verifyRouteSorts(page, title) {
  const label = title.replace("路线", "排序");
  const rows = visible(page.locator("[data-planning-row]"));
  const profile = JSON.parse(
    fs.readFileSync(
      path.join(
        root,
        ".build/mobile/inputs/current/data/processing-planning.json",
      ),
      "utf8",
    ),
  ).profiles.vanilla;
  const group = title === "作物加工路线" ? "crop" : "animal";
  const expectedCount = profile.routes.filter(
    (route) => route.group === group && route.quality === 0,
  ).length;
  const count = visible(page.locator("[data-planning-result-count]"));
  assert.match(
    await count.innerText(),
    new RegExp(`共\\s*${expectedCount}\\s*条结果`),
  );
  for (const metric of ["成品售价", "加工增值", "每设备日增值"]) {
    await sortTo(page, label, metric);
    const amounts = await rows
      .getByText(metric, { exact: true })
      .evaluateAll((labels) =>
        labels.map((node) => {
          const text = node.nextElementSibling.textContent.replaceAll(",", "");
          const match = text.match(/^\s*(-?\d+)\s*g/);
          return match ? Number(match[1]) : -Infinity;
        }),
      );
    assert.equal(amounts.length, await rows.count(), metric);
    assert(new Set(amounts).size > 1, metric);
    assert.deepEqual(
      amounts,
      [...amounts].sort((a, b) => b - a),
      metric,
    );
  }
  await sortTo(page, label, "成品售价");
  return rows.evaluateAll((nodes) =>
    nodes.map((node) => node.dataset.planningRow),
  );
}

async function verifyResultToolbar(page, title) {
  const count = visible(
    page.locator('[data-planning-result-count="true"]'),
  ).first();
  const toolbar = count.locator("..");
  const sorter = visible(toolbar.locator("taro-button-core")).first();
  const toggle = visible(toolbar.locator('[aria-label^="切换为"]'));
  await count.waitFor();
  if (title === "种植规划") {
    const firstTitle = visible(page.locator("[data-planning-row]"))
      .first()
      .locator("taro-text-core")
      .first();
    const viewport = page.viewportSize();
    const toolbarBox = await toolbar.boundingBox();
    const titleBox = await firstTitle.boundingBox();
    const fits = (box) => box.y >= 0 && box.y + box.height <= viewport.height;
    report.calendarFirstScreen = {
      viewport,
      toolbar: toolbarBox,
      firstTitle: await firstTitle.innerText(),
      titleBox,
      toolbarVisible: fits(toolbarBox),
      titleVisible: fits(titleBox),
    };
  }
  const [countBox, sortBox, viewBox] = await Promise.all([
    count.boundingBox(),
    sorter.boundingBox(),
    toggle.boundingBox(),
  ]);
  const centerY = ({ y, height }) => y + height / 2;
  assert(
    sortBox.x - countBox.x - countBox.width >= 8,
    `${title} results and sort gap`,
  );
  assert(
    viewBox.x >= sortBox.x + sortBox.width,
    `${title} switch follows sort`,
  );
  assert(
    Math.abs(centerY(countBox) - centerY(sortBox)) <= 2,
    `${title} count and sort aligned`,
  );
  assert(
    Math.abs(centerY(viewBox) - centerY(sortBox)) <= 2,
    `${title} view and sort aligned`,
  );
  const sortLabel = await sorter.getAttribute("aria-label");
  const mealsBefore =
    title === "料理搭配" ? await fishingMealSnapshot(page) : null;
  const visitedSorts = await readSortCycle(sorter);
  assert.equal(await sorter.getAttribute("aria-label"), sortLabel);
  const countBefore = mealsBefore?.count ?? (await count.innerText());
  const labelBefore = await toggle.getAttribute("aria-label");
  const routeIds = title.endsWith("加工路线")
    ? await verifyRouteSorts(page, title)
    : null;
  const compactFields = {
    作物加工路线: ["每设备日增值"],
    畜产品加工路线: ["每设备日增值"],
    钓点收益: ["全熏扣煤期望"],
    鱼塘赚钱: ["鱼卵加工合计", "全部直卖合计"],
    鱼塘得材料: ["每日产出概率", "当前日均产量"],
  }[title];
  const fullViewport = page.viewportSize();
  if (compactFields) {
    await page.setViewportSize({ width: 320, height: 568 });
    const card = visible(page.locator("[data-planning-row]")).first();
    for (const name of compactFields) {
      const field = card.getByText(name, { exact: true });
      await assertSingleLine(field);
      await assertSingleLine(field.locator("xpath=following-sibling::*[1]"));
    }
  }
  await toggle.click();
  const results = visible(page.locator("[data-planning-result-list]")).first();
  await results.waitFor();
  if (compactFields) {
    const headers = results.getByRole("columnheader");
    const labels = await headers.allTextContents();
    const cells = results
      .locator("[data-planning-row]")
      .first()
      .getByRole("cell");
    for (const name of compactFields) {
      const index = labels.indexOf(name);
      assert(index > 0, `${name} has a data column`);
      await assertSingleLine(headers.nth(index));
      await assertSingleLine(cells.nth(index - 1));
    }
    await page.setViewportSize(fullViewport);
  }
  if (routeIds) {
    assert.deepEqual(
      await results.getByRole("columnheader").allTextContents(),
      ["加工路线", "原料直卖", "成品售价", "加工增值", "每设备日增值"],
    );
    const listIds = await results
      .locator("[data-planning-row]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.planningRow));
    assert.deepEqual(listIds, routeIds, "逐条路线切换展示后顺序和身份一致");
    assert.equal(new Set(listIds).size, listIds.length);
  }
  const topic = plantingTopics.find((entry) => entry.title === title);
  if (topic) {
    assert.deepEqual(visitedSorts, topic.sorts);
    const headers = await results.getByRole("columnheader").allTextContents();
    assert.equal(headers[0], topic.anchor);
    for (const [field] of topic.facts) {
      assert(headers.includes(field), field);
    }
  }
  assert.notEqual(await toggle.getAttribute("aria-label"), labelBefore);
  if (mealsBefore) {
    assert.deepEqual(await fishingMealSnapshot(page), mealsBefore);
  } else {
    assert.equal(await count.innerText(), countBefore);
  }
  assert.equal(await sorter.getAttribute("aria-label"), sortLabel);
  await toggle.click();
  await results.waitFor({ state: "hidden" });
  const closeSettings = await openPlantingSettings(page);
  await visible(page.getByLabel("煤炭单价", { exact: true })).waitFor();
  await closeSettings();
}

async function run() {
  const port = await listenHttp(server);
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({
    executablePath: chrome,
  });
  report.browserVersion = browser.version();
  try {
    const context = await browser.newContext(
      devices["iPhone 16"] || {
        ...devices["iPhone 15"],
        viewport: { width: 393, height: 852 },
      },
    );
    const page = await context.newPage();
    report.viewport = page.viewportSize();
    report.screen = await page.evaluate(() => ({
      width: window.screen.width,
      height: window.screen.height,
    }));
    page.on("pageerror", (error) => report.errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        report.errors.push(message.text());
      }
    });
    const openTab = async (label) => {
      await visible(page.getByText(label, { exact: true }))
        .last()
        .click();
    };
    const open = async (label, route) => {
      await visible(page.getByLabel(label, { exact: true }))
        .first()
        .click();
      await page.waitForURL(`**/#${route}`);
    };
    await page.goto(base, { waitUntil: "networkidle" });
    if (boundariesOnly) {
      await verifyPlanningBoundaries(page, openTab, open);
      return;
    }
    await openTab("规划");
    if (calendarOnly) {
      await open("种植规划", "/planting/pages/calendar/index");
      await verifyResultToolbar(page, "种植规划");
      await checkTask(page, "种植规划");
      await visible(page.getByLabel("返回上页", { exact: true }))
        .first()
        .click();
      await page.waitForURL("**/#/pages/planning/index");
      await openTab("我的");
      const packs = availableMods();
      await selectSettingsMods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await openTab("规划");
      await open("种植规划", "/planting/pages/calendar/index");
      await calendarTrigger(page).waitFor();
      await verifyModCalendarFilters(page);
      assert.deepEqual(report.errors, []);
      return;
    }
    if (mealsOnly) {
      await open("料理搭配", "/meals/pages/pairing/index");
      await verifyMealContributions(page);
      await verifyResultToolbar(page, "料理搭配");
      report.checks.push(
        "原版成员贡献、共同时间、明细、目标草稿应用与取消、单品及两种视图",
      );
      await visible(page.getByLabel("返回上页", { exact: true }))
        .first()
        .click();
      await open("恢复性价比", "/meals/pages/recovery/index");
      report.recovery = await verifyRecovery(page, openPlanningCondition);
      report.checks.push("恢复性价比两种价格、单双资源排序、商店明细和空结果");
      await visible(page.getByLabel("返回上页", { exact: true }))
        .first()
        .click();
      await openTab("图鉴");
      const packs = availableMods();
      await selectSettingsMods(
        page,
        packs,
        packs.map((pack) => pack.id),
      );
      await visible(page.getByLabel("打开料理图鉴", { exact: true })).click();
      await visible(page.getByText("恢复性价比 →", { exact: true })).click();
      await page.waitForURL("**/#/meals/pages/recovery/index");
      await sortTo(page, "结果排序", "单份回能量");
      await visible(page.getByLabel("搜索食物或口味", { exact: true }))
        .locator("input")
        .fill("芝麻菜卷");
      const roll = visible(page.locator("[data-planning-row]")).filter({
        has: page.getByText("芝麻菜卷（普通）", { exact: true }),
      });
      await roll.getByText("150 能量／份", { exact: true }).waitFor();
      assert.match(await roll.innerText(), /回血\s*67\s*回能\s*150/);
      report.checks.push(
        "全 Mod 从料理图鉴进入恢复性价比并核对 RSV 普通芝麻菜卷",
      );
      assert.deepEqual(report.errors, []);
      return;
    }
    assert.equal(new URL(page.url()).hash, "#/pages/planning/index");
    await visible(page.getByLabel("种植规划", { exact: true })).waitFor();
    const home = await readLayout(page);
    assert(
      home.scrollWidth <= home.width + 1,
      "Planning home overflows horizontally",
    );
    assert.equal(
      await visible(
        page.locator('taro-button-core[class*="planning-module__entry"]'),
      ).count(),
      views.length,
    );
    assert.equal(
      await visible(page.getByLabel("种植收益对比", { exact: true })).count(),
      0,
    );
    for (const [title, description] of [
      ["种植规划", "按播种日期比较收获次数和种植收益"],
      ...plantingTopics.map(({ title, description }) => [title, description]),
      ["作物加工路线", "作物如何加工最赚钱"],
    ]) {
      assert.match(
        await visible(page.getByLabel(title, { exact: true })).innerText(),
        new RegExp(description),
      );
    }
    assert.doesNotMatch(home.visibleBody, /跨季成熟株/);
    for (const [label] of views) {
      await visible(page.getByLabel(label, { exact: true }))
        .first()
        .waitFor();
    }
    for (const [label, route, dataName] of views) {
      await open(label, route);
      const firstSearch = visible(
        page.locator('[data-planning-search="true"]'),
      ).first();
      await firstSearch.waitFor();
      const layout = await readLayout(page);
      assert(layout.visibleBody.length > 40, `${label} renders a real page`);
      assert(
        !/无法加载规划资料|尚未开放/.test(layout.visibleBody),
        `${label}: ${layout.visibleBody}`,
      );
      assert(
        layout.scrollWidth <= layout.width + 1,
        `${label} overflows horizontally`,
      );
      await page.waitForFunction(
        (pathname) =>
          performance
            .getEntriesByType("resource")
            .some((entry) => new URL(entry.name).pathname === pathname),
        h5DataRequest(`${dataName}.packed.json`),
        { timeout: 10000 },
      );
      assert(
        (await firstSearch.boundingBox()).y < 195,
        `${label} places the primary search before its filters`,
      );
      if (label === "作物加工路线") {
        await visible(
          page.getByText("尚未选择加工方式", { exact: true }),
        ).waitFor();
        const closeSettings = await openPlantingSettings(page);
        await assertProcessingSelection(page, "vanilla", 0);
        const panel = await openSelection(page, "加工方式");
        await panelButton(panel, "全选").click();
        await panelButton(panel, "应用").click();
        await assertProcessingSelection(page, "vanilla");
        await closeSettings();
        await visible(page.locator("[data-planning-row]")).first().waitFor();
        report.checks.push("种植规划清空后，作物加工读取同一选择并可恢复全选");
      }
      if (label !== "料理搭配") {
        await verifyResultToolbar(page, label);
      }
      await checkTask(page, label);
      if (label === "料理搭配") {
        await verifyResultToolbar(page, label);
      }
      const after = await readLayout(page);
      assert(
        after.scrollWidth <= after.width + 1,
        `${label} interaction overflows horizontally`,
      );
      await visible(page.getByLabel("返回上页")).first().click();
      await page.waitForURL("**/#/pages/planning/index");
      report.checks.push(label);
    }

    await openTab("我的");
    const coal = page.getByLabel("煤炭单价", { exact: true }).locator("input");
    await coal.fill("0");
    await coal.blur();
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await coal.inputValue(), "0");
    await coal.fill("-2");
    await coal.blur();
    assert(
      await page
        .getByText("请输入非负数字，结果仍使用上次有效值。")
        .isVisible(),
    );
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await coal.inputValue(), "0");
    report.checks.push("修改并恢复有效的全局估价");

    const mods = availableMods();
    await selectSettingsMods(page, mods, ["SNS"]);
    await openTab("规划");
    await open("鱼塘得材料", "/waters/pages/pond-materials/index");
    await verifyTargetSections(page, [
      ["DN.SnS_WaterEssence", "水之精华", "priority"],
      ["DN.SnS_druidicessence", "德鲁伊精华", "priority"],
      ["DN.SnS_ancientazuredetura", "上古曼陀罗花", "other"],
      ["FlashShifter.StardewValleyExpandedCP_Void_Pebble", "虚空水晶", null],
      ["Cornucopia_Butter", "黄油", null],
    ]);
    const pondSearch = visible(
      page.getByPlaceholder("搜索鱼种或产物", { exact: true }),
    ).locator("input");
    await pondSearch.fill("岛形巨龟");
    await visible(page.locator("[data-planning-row]")).first().waitFor();
    const pondPanel = await openPlanningCondition(page, "pond-materials");
    const snsSource = visible(
      page.getByLabel(mods.find((pack) => pack.id === "SNS").label, {
        exact: true,
      }),
    );
    assert.equal(await snsSource.getAttribute("aria-pressed"), "true");
    await snsSource.click();
    await pondPanel.getByText("应用", { exact: true }).click();
    await visible(page.getByText("共 0 条结果", { exact: true })).waitFor();
    await openPlanningCondition(page, "pond-materials");
    await snsSource.click();
    await pondPanel.getByText("应用", { exact: true }).click();
    await visible(page.locator("[data-planning-row]")).first().waitFor();
    report.checks.push("仅剑与魔法的优先材料、普通材料与鱼种来源筛选");
    await visible(page.getByLabel("返回上页")).first().click();
    await page.waitForURL("**/#/pages/planning/index");
    await openTab("我的");
    await selectSettingsMods(
      page,
      mods,
      mods.map((pack) => pack.id),
    );
    await openTab("规划");
    await open("鱼塘得材料", "/waters/pages/pond-materials/index");
    await verifyTargetSections(
      page,
      [
        [
          "FlashShifter.StardewValleyExpandedCP_Void_Pebble",
          "虚空水晶",
          "priority",
        ],
        ["DN.SnS_WaterEssence", "水之精华", "priority"],
        ["Cornucopia_Butter", "黄油", "other"],
        ["72", "钻石", "other"],
      ],
      { priority: 20, other: 132 },
    );
    report.checks.push("全 Mod 鱼塘重要材料区及跨来源普通产物");
    await visible(page.getByLabel("返回上页")).first().click();
    await page.waitForURL("**/#/pages/planning/index");
    await open("种植规划", "/planting/pages/calendar/index");
    await visible(page.getByText("未选耕种职业", { exact: true })).waitFor();
    const closeSettings = await openPlantingSettings(page);
    const gearCoal = visible(
      page.getByLabel("煤炭单价", { exact: true }),
    ).locator("input");
    assert.equal(await gearCoal.inputValue(), "0");
    let panel = await openSelection(page, "加工方式");
    const allModWays = processingSelectionCount("modded");
    if (!(await panel.innerText()).includes(allModWays)) {
      await panelButton(panel, "全选").click();
      await panelButton(panel, "应用").click();
      panel = await openSelection(page, "加工方式");
    }
    await checkFooter(page, panel);
    assert((await panel.innerText()).includes(allModWays));
    await panel
      .getByPlaceholder("搜索设备或路线")
      .locator("input")
      .fill("小桶");
    assert.match(await panel.innerText(), /项被筛选隐藏/);
    await option(panel, "小桶").click();
    await panelButton(panel, "只看已选").click();
    assert.equal(await option(panel, "小桶").count(), 0);
    await panelButton(panel, "取消").click();
    assert(
      (
        await selectionTrigger(page, "加工方式").getAttribute("aria-label")
      ).endsWith(allModWays),
    );
    await closeSettings();
    report.checks.push("完整 Mod 长清单、按设备搜索、仅已选及固定确认区");
    await verifyModCalendarFilters(page);
    await visible(page.getByLabel("返回上页")).first().click();
    await page.waitForURL("**/#/pages/planning/index");
    await verifyTopicSources(page, open);
    await open("作物加工路线", "/processingplan/pages/routes/index");
    await visible(
      page.getByPlaceholder("搜索收获物、成品或设备", { exact: true }),
    )
      .locator("input")
      .fill("郁金香");
    const driedFlower = visible(page.locator("[data-planning-row]"))
      .filter({ hasText: "晾晒架" })
      .filter({ hasText: "70 g/份原料" });
    assert.match(await driedFlower.innerText(), /160 g\/设备日/);
    const rack = visible(page.locator("[data-processing-environment]"));
    await rack.waitFor();
    assert.match(await rack.innerText(), /室外无雨/);
    const localFilters = await openPlanningCondition(page, "crop-processing");
    const processing = JSON.parse(
      fs.readFileSync(
        path.join(
          root,
          ".build/mobile/inputs/current/data/processing-planning.json",
        ),
        "utf8",
      ),
    );
    const cropOwners = new Set(
      processing.profiles.modded.routes
        .filter((route) => route.group === "crop")
        .map((route) => route.owner),
    );
    await verifyProcessingGroups(localFilters, {
      来源: [...cropOwners].map((id) => (id === "V" ? "原版" : id)),
      种植类型: ["作物", "果树", "灌木"],
      产物类型: ["蔬菜", "水果", "花", "草药", "采集物"],
    });
    assert.equal(
      await localFilters.getByLabel("晾晒环境", { exact: true }).count(),
      0,
    );
    await panelButton(localFilters, "取消").click();
    const cropSearch = page
      .getByPlaceholder("搜索收获物、成品或设备", { exact: true })
      .locator("input");
    await cropSearch.fill("防风草");
    const fuelRoute = processing.profiles.modded.routes.find(
      (route) =>
        route.group === "crop" &&
        route.item === "24" &&
        route.fuels.some(([id]) => id === "Cornucopia_Beeswax"),
    );
    assert(fuelRoute, "Modded parsnip route requires beeswax");
    const fuelRouteId = JSON.stringify([fuelRoute.group, fuelRoute.id]);
    const target = visible(
      page.locator(`[data-planning-row=${JSON.stringify(fuelRouteId)}]`),
    );
    await target.getByLabel(/^展开.*明细$/).click();
    await target.getByText("每份原料辅料成本", { exact: true }).waitFor();
    await cropSearch.fill("郁金香");
    let returnToRack = await openPlantingSettings(page);
    const environment = page.getByLabel("晾晒环境", { exact: true });
    await selectChoice(page, "晾晒环境", "室内");
    await returnToRack();
    assert.match(await rack.innerText(), /室内/);
    assert.match(await driedFlower.innerText(), /80 g\/设备日/);
    assert.match(await driedFlower.innerText(), /40 g\/份原料/);
    returnToRack = await openPlantingSettings(page);
    let racks = await openSelection(page, "加工方式");
    await panelButton(racks, "清空").click();
    assert.match(
      await visible(environment).innerText(),
      /室内/,
      "清空草稿不改变已应用晾晒环境",
    );
    await panelButton(racks, "取消").click();
    await returnToRack();
    await rack.waitFor();
    returnToRack = await openPlantingSettings(page);
    racks = await openSelection(page, "加工方式");
    await panelButton(racks, "清空").click();
    await panelButton(racks, "应用").click();
    await visible(environment).waitFor({ state: "hidden" });
    await returnToRack();
    await rack.waitFor({ state: "hidden" });
    returnToRack = await openPlantingSettings(page);
    await selectionTrigger(page, "加工方式").waitFor();
    assert.equal(
      await visible(page.getByLabel("晾晒环境", { exact: true })).count(),
      0,
    );
    racks = await openSelection(page, "加工方式");
    await racks
      .getByPlaceholder("搜索设备或路线")
      .locator("input")
      .fill("晾晒架");
    await option(racks, "晾晒架").click();
    assert.equal(
      await visible(environment).count(),
      0,
      "勾选草稿等待应用才显示晾晒环境",
    );
    await panelButton(racks, "应用").click();
    assert.match(
      await visible(environment).innerText(),
      /室内/,
      "再次启用恢复已保存环境",
    );
    await returnToRack();
    await rack.waitFor();
    assert.match(await rack.innerText(), /室内/);
    assert.match(await driedFlower.innerText(), /80 g\/设备日/);
    report.checks.push(
      "共享晾晒环境随设备启停恢复，郁金香每设备日增值从室外160变为室内80",
    );
    await visible(page.getByLabel("返回上页")).first().click();
    await page.waitForURL("**/#/pages/planning/index");
    await open("熏鱼比较", "/waters/pages/smoking/index");
    await visible(page.getByPlaceholder("搜索鱼名或地点"))
      .locator("input")
      .fill("炮塔鱼");
    const fishTitle = visible(
      page.getByLabel("银星品质", { exact: true }),
    ).locator("xpath=..");
    assert.match(await fishTitle.innerText(), /炮塔鱼.*SVE/);
    report.checks.push("熏鱼以图鉴同款 Mod 标签及紧邻鱼名的品质星显示");
    await visible(page.getByLabel("返回上页")).first().click();
    await page.waitForURL("**/#/pages/planning/index");
    await open("装备比较", "/equipment/pages/compare/index");
    await visible(page.getByLabel("搜索装备名称", { exact: true }))
      .locator("input")
      .fill("触手奇观");
    await visible(
      page.getByLabel("加入 · 触手奇观", { exact: true }),
    ).waitFor();
    await verifyResultToolbar(page, "完整 Mod 装备比较");
    report.checks.push("完整 Mod 装备比较可搜索熊家族投射物武器并切换展示");
    assert.deepEqual(report.errors, []);
  } finally {
    await browser.close();
  }
}

run()
  .then(
    () => {
      report.status = "passed";
    },
    (error) => {
      report.status = "failed";
      report.errors.push(error.stack || String(error));
      console.error(error);
      process.exitCode = 1;
    },
  )
  .finally(() => {
    server.close();
    report.completedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
    console.log("Mobile planning", report.status, report.checks.length);
  });
