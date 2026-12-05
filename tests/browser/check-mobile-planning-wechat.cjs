/* Connect to WeChat DevTools serving the actual rebuilt application. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const automator = require(
  path.join(
    root,
    ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
  ),
);
const [endpoint, option, filter] = process.argv.slice(2);
assert(
  /^ws:\/\/127\.0\.0\.1:\d+$/.test(endpoint || ""),
  "Provide the local DevTools automation endpoint",
);
assert(
  option === undefined ||
    ["--calendar", "--planting", "--ponds", "--audit", "--meals"].includes(
      option,
    ),
);
const calendarOnly = option === "--calendar";
const mealsOnly = option === "--meals";
const audit = option === "--audit";
assert(!filter || audit, "An entry filter requires --audit");
const entryFilter = filter ? new RegExp(filter) : null;
const directory = currentWeappDirectory(root);
const report = {
  runId: randomUUID(),
  artifact: path
    .relative(root, path.join(directory, "app.json"))
    .split(path.sep)
    .join("/"),
  artifactBuildId: readWeappBuildId(directory),
  startedAt: new Date().toISOString(),
  ...(filter && { filter }),
  scope: mealsOnly
    ? "WeChat DevTools meal contributions, goal editing and three recovery rankings"
    : calendarOnly
      ? "WeChat DevTools planting calendar layout, date results, and filter drafts"
      : option === "--planting"
        ? "WeChat DevTools date planning, four planting topics, and shared crop processing selections"
        : option === "--ponds"
          ? "WeChat DevTools fish pond income, material and pond grouping, and source filters"
          : "WeChat DevTools planning first-screen conditions, filter drafts, result toolbars, and shared settings",
  pages: [],
  errors: [],
};

async function attempt(app, title, run) {
  try {
    const result = await run();
    if (audit) {
      console.log("PASS", title);
    }
    return result;
  } catch (error) {
    if (!audit) {
      throw error;
    }
    (report.failures ??= []).push({
      title,
      ...report.current,
      error: error.stack || String(error),
    });
    console.error("FAIL", title, error.message);
    await app.reLaunch("/pages/planning/index");
    return undefined;
  }
}

const plantingTopics = [
  {
    title: "果树与灌木",
    route: "woody",
    description: "按地点比较果树与灌木的直卖和加工利润",
    sample: "茶叶",
    search: "搜索植株、果实或树苗",
    fields: [
      /产季/,
      /直卖售价\s*50\s*g／份/,
      /直卖利润\s*1,050\s*g／年\s*（9\s*g／日）/,
      /加工增值/,
      /可收获次数\s*21次/,
    ],
  },
  {
    title: "换季保肥",
    route: "transition",
    description: "查哪些作物能跨季保留耕地肥料",
    sample: "小麦",
    search: "搜索保肥作物或种苗",
    fields: [/产季/, /收获类型\s*单收/, /直卖售价/, /加工增值/],
    excludes: /冬.*春/,
    includes: /夏.*秋/,
  },
  {
    title: "蜂房花蜜",
    route: "honey",
    description: "比较蜜源花卉的蜂蜜售价和蜂房日均收益",
    sample: "郁金香",
    search: "搜索蜜源花卉或蜂蜜",
    fields: [/蜂蜜售价\s*[\d,]+\s*g／批/, /蜂房日均\s*40g(?!／)/],
    excludes: /^秋(?:季)?$/,
    includes: /^春(?:季)?$/,
  },
  {
    title: "木桶陈酿",
    route: "aging",
    description: "比较陈酿的额外增值和木桶占用",
    sample: "草莓",
    search: "搜索原料或陈酿路线",
    fields: [
      /每木桶日增益\s*6g(?!／)/,
      /额外占桶天数\s*56\s*天/,
      /每桶完成增值\s*360g(?!／)/,
    ],
    excludes: /^冬季$/,
    includes: /^春季$/,
  },
];
const journeys = [
  ["种植规划", "planting/pages/calendar/index", /春季|收获截止/],
  ...plantingTopics.map(({ title, route }) => [
    title,
    `planting/pages/${route}/index`,
    /直卖利润|收获类型|蜂蜜售价|额外占桶天数/,
  ]),
  ["作物加工路线", "processingplan/pages/routes/index", /原料|加工方式/],
  ["畜产品加工路线", "processingplan/pages/animal/index", /原料直卖|其他筛选/],
  ["钓点收益", "waters/pages/sites/index", /择优/],
  ["熏鱼比较", "waters/pages/smoking/index", /加工增值|普通/],
  ["鱼塘赚钱", "waters/pages/pond/index", /日收益|全部直卖|满塘/],
  ["鱼塘得材料", "waters/pages/pond-materials/index", /目标产物|每日产出概率/],
  ["动物饲养", "livestock/pages/farm/index", /净收益|计算周期/],
  ["料理搭配", "meals/pages/pairing/index", /其他筛选/],
  ["恢复性价比", "meals/pages/recovery/index", /购买单价/],
  ["装备比较", "equipment/pages/compare/index", /候选|近战武器/],
];

const conditionKeys = {
  果树与灌木: "woody",
  换季保肥: "transition",
  蜂房花蜜: "honey",
  木桶陈酿: "aging",
  作物加工路线: "crop-processing",
  畜产品加工路线: "animal-processing",
  钓点收益: "sites",
  熏鱼比较: "smoking",
  鱼塘赚钱: "pond",
  鱼塘得材料: "pond-materials",
  动物饲养: "farm",
  料理搭配: "pairing",
  恢复性价比: "recovery",
  装备比较: "equipment",
};

async function eventually(run) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const value = await run();
      if (value) {
        return value;
      }
    } catch (error) {
      // DevTools can expose the new webview before registering its page metadata.
      if (
        !/getPageMetaByWebviewId|page is not on top of page stack/.test(
          String(error),
        )
      ) {
        throw error;
      }
    }
    await pause(250);
  }
  throw new Error("WeChat page did not reach the expected state");
}

async function content(page) {
  const labels = await page.$$("text");
  return (
    await Promise.all(labels.slice(0, 120).map((node) => node.text()))
  ).join("\n");
}

async function button(page, label) {
  const nodes = await page.$$("button");
  for (const node of nodes) {
    const value = await node.text();
    if (
      typeof label === "string" ? value.startsWith(label) : label.test(value)
    ) {
      return node;
    }
  }
  return null;
}

async function tapButton(page, label) {
  await eventually(async () => {
    const target = await button(page, label);
    if (!target) {
      return false;
    }
    await target.tap();
    return true;
  });
}

async function returnTo(app, page) {
  await app.navigateBack();
  return eventually(async () => (await app.currentPage())?.path === page.path);
}

async function resultCount(page) {
  for (const node of await page.$$("text")) {
    if (/^共 \d+ 条结果$/.test(await node.text())) {
      return node;
    }
  }
  return null;
}

async function verifyResultTable(table) {
  const [header, first] = await table.$$("view[class*=results-module__line]");
  assert(header && first);
  const headers = await header.$$("view[class*=results-module__cell]");
  const cells = await first.$$("view[class*=results-module__cell]");
  const anchor = await first.$("view[class*=results-module__anchor]");
  assert(anchor && headers.length >= 2 && headers.length === cells.length);
  const positions = (nodes) => Promise.all(nodes.map((n) => n.offset()));
  const [labels, values, fixed, box, width] = await Promise.all([
    positions(headers),
    positions(cells),
    anchor.offset(),
    table.size(),
    table.scrollWidth(),
  ]);
  assert(labels.every((p, i) => Math.abs(p.left - values[i].left) <= 2));
  assert(
    values[1].left > values[0].left &&
      Math.abs(values[0].top - values[1].top) <= 2,
  );
  let moved = 0;
  if (width > box.width + 4) {
    await table.scrollTo(75, 0);
    moved = await eventually(
      async () =>
        Number(await table.property("scrollLeft")) > 2 &&
        Number(await table.property("scrollLeft")),
    );
    assert(Math.abs((await anchor.offset()).left - fixed.left) <= 2);
    assert(
      Math.abs((await cells[0].offset()).left - values[0].left + moved) <= 2,
    );
    await table.scrollTo(0, 0);
  }
  return {
    columns: 1 + cells.length,
    viewport: box.width,
    contentWidth: width,
    moved,
    headersAligned: true,
  };
}

async function verifyResultToolbar(
  page,
  processing = false,
  plantingTopic = false,
  compactMetricCount = 0,
) {
  const view = await eventually(() =>
    page.$("button[class*=results-module__viewToggle]"),
  );
  const count = await eventually(() => resultCount(page));
  const sorter = await eventually(() => page.$('button[class*="sortCycle"]'));
  const [countOffset, countSize, sortOffset, sortSize, viewOffset, viewSize] =
    await Promise.all([
      count.offset(),
      count.size(),
      sorter.offset(),
      sorter.size(),
      view.offset(),
      view.size(),
    ]);
  const center = (offset, size) => offset.top + size.height / 2;
  assert(countOffset.left + countSize.width <= sortOffset.left);
  assert(sortOffset.left + sortSize.width <= viewOffset.left);
  assert(
    Math.abs(center(countOffset, countSize) - center(sortOffset, sortSize)) <=
      2,
  );
  assert(
    Math.abs(center(sortOffset, sortSize) - center(viewOffset, viewSize)) <= 2,
  );
  const initialSort = await sorter.text();
  const routeCount = processing ? await nativeResultCount(page) : null;
  if (processing) {
    assert.equal(initialSort.trim(), "成品售价");
    assert(routeCount > 0);
    assert.doesNotMatch(await content(page), /比较依据/);
  }
  if (compactMetricCount) {
    const facts = await eventually(async () => {
      const rows = await page.$$("view[class*=mobile-module__factSingleLine]");
      return rows.length >= compactMetricCount ? rows : null;
    });
    const lineLimit = Math.ceil((report.simulator.windowWidth * 42) / 750);
    for (const fact of facts.slice(0, compactMetricCount)) {
      const label = await fact.$("text[class*=mobile-module__factLabel]");
      const value = await fact.$("view[class*=mobile-module__factValue]");
      assert(label && value);
      const [labelBox, valueBox] = await Promise.all([
        rect(label),
        rect(value),
      ]);
      assert(labelBox.height > 0 && labelBox.height <= lineLimit);
      assert(valueBox.height > 0 && valueBox.height <= lineLimit);
      assert(Math.abs(labelBox.top - valueBox.top) <= 2);
      assert(labelBox.left + labelBox.width <= valueBox.left + 2);
    }
  }
  await sorter.tap();
  await eventually(async () => (await sorter.text()) !== initialSort);
  const list = () => page.$("scroll-view[class*=results-module__scroll]");
  await view.tap();
  const table = await eventually(list);
  const layout =
    processing || plantingTopic ? await verifyResultTable(table) : undefined;
  if (compactMetricCount) {
    const [headerRow, resultRow] = await table.$$(
      "view[class*=results-module__line]",
    );
    const selector = "view[class*=results-module__singleLineCell]";
    const [headers, cells] = await Promise.all([
      headerRow.$$(selector),
      resultRow.$$(selector),
    ]);
    assert.equal(headers.length, compactMetricCount);
    assert.equal(cells.length, compactMetricCount);
    for (const [index, header] of headers.entries()) {
      const cell = cells[index];
      const title = await header.$("text");
      assert(title);
      const [titleBox, headerBox, cellBox] = await Promise.all([
        rect(title),
        rect(header),
        rect(cell),
      ]);
      const tableLineLimit = Math.ceil(
        (report.simulator.windowWidth * 40) / 750,
      );
      const compactWidth = (report.simulator.windowWidth * 224) / 750;
      assert(titleBox.height > 0 && titleBox.height <= tableLineLimit);
      assert(titleBox.width <= headerBox.width);
      assert(Math.abs(headerBox.width - compactWidth) <= 2);
      assert(Math.abs(headerBox.width - cellBox.width) <= 2);
      assert(Math.abs(headerBox.left - cellBox.left) <= 2);
    }
  }
  if (processing) {
    assert.equal(await nativeResultCount(page), routeCount);
    const header = await table.$("view[class*=results-module__header]");
    const labels = await header.$$("text");
    assert.deepEqual(await Promise.all(labels.map((node) => node.text())), [
      "加工路线",
      "原料直卖",
      "成品售价",
      "加工增值",
      "每设备日增值",
    ]);
    assert(layout.moved > 0, "加工路线列表可以横向滚动");
    assert.equal((await sorter.text()).trim(), "加工增值");
    await sorter.tap();
    await eventually(
      async () => (await sorter.text()).trim() === "每设备日增值",
    );
    await sorter.tap();
    await eventually(async () => (await sorter.text()).trim() === "成品售价");
  }
  await view.tap();
  await eventually(async () => !(await list()));
  return {
    initialSort,
    currentSort: await sorter.text(),
    countAndSortAligned: true,
    listModeToggle: true,
    ...(processing && { processingTable: layout, routeCount }),
    ...(plantingTopic && { plantingTable: layout }),
  };
}

async function selectNativePicker(page, choice, expectedRange, firstOption) {
  const match = await eventually(async () => {
    for (const picker of await page.$$("picker")) {
      const range = (await picker.attribute("range")).split(",");
      if (firstOption && range[0] !== firstOption) {
        continue;
      }
      const index =
        choice instanceof RegExp
          ? range.findIndex((label) => choice.test(label))
          : range.indexOf(choice);
      if (index >= 0) {
        return { picker, range, index };
      }
    }
    return null;
  });
  if (expectedRange) {
    assert.deepEqual(match.range, expectedRange);
  }
  await match.picker.trigger("change", {
    value: String(match.index),
  });
  await eventually(async () => {
    const value = await match.picker.$("text");
    return (await value?.text()) === match.range[match.index];
  });
}

async function locateCalendarPickers(page) {
  return eventually(async () => {
    const pickers = {};
    for (const picker of await page.$$("picker")) {
      const options = (await picker.attribute("range"))?.split(",") ?? [];
      if (options[0] === "春季") {
        pickers.season = picker;
      } else if (options[0] === "1 日") {
        pickers.day = picker;
      } else if (options[0] === "室外") {
        pickers.place = picker;
      } else if (options.length === 4 && options[0].endsWith("季 28 日")) {
        pickers.deadline = picker;
      }
    }
    return Object.keys(pickers).length === 4 ? pickers : null;
  });
}

async function waitForCalendarDate(pickers, expected) {
  await eventually(async () => {
    const selected = await Promise.all(
      Object.values(pickers).map(async (picker) => {
        const value = await picker.$("text");
        return value?.text();
      }),
    );
    return Object.keys(pickers).every(
      (key, i) => selected[i] === expected[key],
    );
  });
}

async function rect(element) {
  const [{ left, top }, { width, height }] = await Promise.all([
    element.offset(),
    element.size(),
  ]);
  return { left, top, width, height, bottom: top + height };
}

async function verifyCalendarControls(page, search, pickers, filters) {
  const [query, season, day, deadline, place, other] = await Promise.all(
    [
      search,
      pickers.season,
      pickers.day,
      pickers.deadline,
      pickers.place,
      filters,
    ].map(rect),
  );
  assert(query.bottom <= season.top + 2);
  assert(Math.abs(season.top - day.top) <= 2);
  assert(season.left + season.width <= day.left + 2);
  assert(season.bottom <= deadline.top + 2);
  assert(deadline.bottom <= place.top + 2);
  assert(Math.abs(place.top - other.top) <= 2);
  assert(place.left + place.width <= other.left + 2);
  assert.equal(await page.$('view[class*="mobile-module__notice"]'), null);
  assert.doesNotMatch(await content(page), /当天新种/);
  const result = await eventually(() => resultCount(page));
  const firstCrop = await eventually(() =>
    page.$("text[class*=mobile-module__fishName]"),
  );
  const [resultBox, cropBox] = await Promise.all([
    rect(result),
    rect(firstCrop),
  ]);
  return { query, season, day, deadline, place, other, resultBox, cropBox };
}

async function calendarCornCard(page) {
  for (const card of await page.$$("view[class*=mobile-module__card]")) {
    const title = await card.$("text[class*=mobile-module__fishName]");
    if (title && (await title.text()) === "玉米") {
      return card;
    }
  }
  return null;
}

async function calendarField(card, label) {
  for (const fact of await card.$$("view[class*=mobile-module__fact___]")) {
    const name = await fact.$("text[class*=mobile-module__factLabel]");
    if (name && (await name.text()) === label) {
      const value = await fact.$("view[class*=mobile-module__factValue]");
      return value?.text();
    }
  }
  return undefined;
}

async function readCalendarHarvest(page, harvests, first, suitableDays) {
  const card = await eventually(async () => {
    const corn = await calendarCornCard(page);
    const count = corn && (await calendarField(corn, "可收获次数"));
    return harvests.test(count?.trim()) ? corn : null;
  });
  if (!first) {
    return { harvests: await calendarField(card, "可收获次数") };
  }
  assert.match(await card.text(), /产季.*直卖售价.*加工增值.*可收获次数/s);
  const expand = await button(card, /^查看明细$/);
  if (expand) {
    assert.doesNotMatch(await card.text(), /采用方式|日均收益/);
    await expand.tap();
  }
  const firstHarvest = await eventually(async () => {
    const date = await calendarField(card, "首次收获");
    return first.test(date?.trim()) ? date : null;
  });
  const days = await calendarField(card, "适生天数");
  assert.match(days.trim(), suitableDays);
  assert.match((await calendarField(card, "日均收益")).trim(), /^-?[\d,]+g$/);
  assert(await calendarField(card, "采用方式"));
  assert.doesNotMatch(await card.text(), /内容来源|每粒现金成本/);
  return {
    harvests: await calendarField(card, "可收获次数"),
    firstHarvest,
    suitableDays: days,
  };
}

async function verifyCalendarFilters(app, page, filters, search) {
  const panelSelector = "#calendar-filter-panel";
  const selectedOption = /filterChipSelected/;
  const choices = [
    ["kinds", /^\s*[✓✔]?\s*作物\s*$/],
    ["types", /^\s*[✓✔]?\s*蔬菜\s*$/],
    ["types", /^\s*[✓✔]?\s*水果\s*$/],
  ];
  const open = async () => {
    await filters.tap();
    return eventually(() => page.$(panelSelector));
  };
  const close = async (panel, label) => {
    await tapButton(panel, label);
    await eventually(async () => !(await page.$(panelSelector)));
  };
  const readSelection = async (panel) => {
    const chips = await Promise.all(
      choices.map(async ([group, label]) => {
        const options = await panel.$(`#calendar-filter-${group}`);
        assert(options, `缺少 ${group} 筛选组`);
        const chip = await button(options, label);
        assert(chip, `缺少选项 ${label}`);
        return chip;
      }),
    );
    const classes = await Promise.all(
      chips.map((chip) => chip.attribute("class")),
    );
    return {
      chips,
      selected: classes.map((name) => selectedOption.test(name)),
    };
  };
  const expectSelection = async (panel, selected) => {
    return eventually(async () => {
      const read = await readSelection(panel);
      return read.selected.every((value) => value === selected)
        ? read.chips
        : null;
    });
  };
  const clearSampleDraft = async (panel) => {
    const chips = await expectSelection(panel, true);
    const before = await Promise.all(chips.map((chip) => chip.size()));
    for (const chip of chips) {
      await chip.tap();
      await eventually(
        async () => !selectedOption.test(await chip.attribute("class")),
      );
    }
    const after = await Promise.all(chips.map((chip) => chip.size()));
    assert.deepEqual(after, before, "筛选切换选中状态后尺寸一致");
  };

  await eventually(() => calendarCornCard(page));
  assert.match(await filters.text(), /其他筛选\s*全部/);
  let panel = await open();
  assert.equal(await panel.$("#calendar-filter-packs"), null);
  const reset = await eventually(() => button(panel, /^重置$/));
  const cancel = await eventually(() => button(panel, /^取消$/));
  const apply = await eventually(() => button(panel, /^应用$/));
  const [resetBox, cancelBox, applyBox, viewport] = await Promise.all([
    rect(reset),
    rect(cancel),
    rect(apply),
    app.evaluate(
      () =>
        new Promise((resolve) => {
          wx.createSelectorQuery()
            .selectViewport()
            .boundingClientRect((box) => {
              const { screenHeight, safeArea } = wx.getWindowInfo();
              resolve(box.height - (screenHeight - safeArea.bottom));
            })
            .exec();
        }),
    ),
  ]);
  assert(Math.abs(resetBox.top - cancelBox.top) <= 2);
  assert(Math.abs(cancelBox.top - applyBox.top) <= 2);
  assert(resetBox.left + resetBox.width <= cancelBox.left + 2);
  assert(cancelBox.left + cancelBox.width <= applyBox.left + 2);
  for (const box of [resetBox, cancelBox, applyBox]) {
    assert(box.top >= 0 && box.height >= 40 && box.bottom <= viewport + 2);
  }

  await clearSampleDraft(panel);
  assert(await calendarCornCard(page), "筛选草稿不改变底层结果");
  await close(panel, /^取消$/);
  assert.match(await filters.text(), /其他筛选\s*全部/);
  assert(await calendarCornCard(page));

  panel = await open();
  await clearSampleDraft(panel);
  await close(panel, /^应用$/);
  await eventually(async () => /已筛\s*2\s*组/.test(await filters.text()));
  await eventually(async () => !(await calendarCornCard(page)));

  panel = await open();
  await expectSelection(panel, false);
  await tapButton(panel, /^重置$/);
  await expectSelection(panel, true);
  assert.equal(await calendarCornCard(page), null, "重置先只更新草稿");
  await close(panel, /^取消$/);
  assert.match(await filters.text(), /已筛\s*2\s*组/);
  assert.equal(await calendarCornCard(page), null);

  panel = await open();
  await expectSelection(panel, false);
  await tapButton(panel, /^重置$/);
  await expectSelection(panel, true);
  await close(panel, /^应用$/);
  await eventually(async () => /其他筛选\s*全部/.test(await filters.text()));
  await eventually(() => calendarCornCard(page));
  assert.equal(await search.property("value"), "玉米");
  return {
    multiSelect: true,
    cancelDiscardsDraft: true,
    applyFiltersResults: true,
    resetDraftThenApply: true,
    footer: [resetBox, cancelBox, applyBox],
  };
}

async function verifyCalendar(app, page, search) {
  report.current.stage = "种植规划控件布局";
  const pickers = await locateCalendarPickers(page);
  const filters = await eventually(() => page.$("#calendar-other-filters"));
  const date = {
    season: "春季",
    day: "1 日",
    deadline: "夏季 28 日",
    place: "室外",
  };
  await waitForCalendarDate(pickers, date);
  const controls = await verifyCalendarControls(page, search, pickers, filters);

  report.current.stage = "种植规划当季与跨年收获";
  const setDate = async (key, value, options) => {
    await selectNativePicker(page, value, options);
    date[key] = value;
    await waitForCalendarDate(pickers, date);
  };
  date.deadline = "秋季 28 日";
  await setDate("season", "夏季", ["春季", "夏季", "秋季", "冬季"]);
  await setDate(
    "day",
    "28 日",
    Array.from({ length: 28 }, (_, i) => `${i + 1} 日`),
  );
  const deadlines = [
    "夏季 28 日",
    "秋季 28 日",
    "冬季 28 日",
    "次年春季 28 日",
  ];
  await setDate("deadline", "夏季 28 日", deadlines);
  await search.input("玉米");
  const lateSameSeason = await readCalendarHarvest(page, /^0\s*次$/);
  await setDate("day", "1 日");
  const harvested = /^[1-9]\d*\s*次$/;
  const sameSeason = await readCalendarHarvest(
    page,
    harvested,
    /^夏季 \d+ 日$/,
    /^28\s*天$/,
  );
  await setDate("day", "28 日");
  await setDate("deadline", "秋季 28 日", deadlines);
  const autumn = await readCalendarHarvest(
    page,
    harvested,
    /^秋季 \d+ 日$/,
    /^29\s*天$/,
  );
  await setDate("deadline", "次年春季 28 日", deadlines);
  const crossYear = await readCalendarHarvest(
    page,
    harvested,
    /^秋季 \d+ 日$/,
    /^29\s*天$/,
  );
  assert.deepEqual(crossYear, autumn);
  await setDate("season", "秋季");
  await setDate("season", "夏季");

  report.current.stage = "种植规划其他筛选";
  const filterResults = await verifyCalendarFilters(app, page, filters, search);
  await waitForCalendarDate(pickers, date);

  report.current.stage = "种植规划结果排序与列表";
  const toolbar = await verifyResultToolbar(page, false, true);
  const modes = ["加工增值", "售价", "日均收益"];
  assert.equal(toolbar.initialSort, modes[0]);
  assert.equal(toolbar.currentSort, modes[1]);
  await tapButton(page, /^售价$/);
  await tapButton(page, /^日均收益$/);
  await eventually(() => button(page, /^加工增值$/));
  return {
    controls,
    deadlines,
    filters: filterResults,
    modes,
    sameSeasonCornResult: { lateSameSeason, sameSeason },
    crossYearCornResult: crossYear,
    ...toolbar,
  };
}

async function openPlantingSettings(app, page) {
  const gear = await eventually(() => page.$("#planning-settings-button"));
  await gear.tap();
  return eventually(async () => {
    const current = await app.currentPage();
    if (current?.path.replace(/^\//, "") === "planting/pages/settings/index") {
      return (await button(current, /^加工方式/)) ? current : null;
    }
    return null;
  });
}

async function openProcessingPanel(page, title = /^加工方式/) {
  await eventually(async () => {
    const cancel = /^取消$/;
    if (await button(page, cancel)) {
      return true;
    }
    const trigger = await button(page, title);
    if (!trigger) {
      return false;
    }
    await trigger.tap();
    await pause(150);
    return button(page, cancel);
  });
}

async function enabledApply(page) {
  return eventually(async () => {
    const apply = await button(page, /^应用$/);
    const disabled = await apply?.property("disabled");
    return disabled === false || disabled === "false" ? apply : null;
  });
}

async function openNativeCondition(page, key) {
  const selector = `#planning-condition-${key}`;
  const trigger = await eventually(() => page.$(selector));
  await trigger.tap();
  return eventually(() => page.$(`${selector}-panel`));
}

async function finishNativeCondition(page, key, panel, action) {
  if (action === "应用") {
    await (await enabledApply(panel)).tap();
  } else {
    await tapButton(panel, /^取消$/);
  }
  await eventually(
    async () => !(await page.$(`#planning-condition-${key}-panel`)),
  );
}

async function turnOffVanilla(panel) {
  await tapButton(panel, /^✓\s*原版$/);
  await eventually(() => button(panel, /^原版$/));
}

async function verifyNativeConditionLayout(app, page, search, key) {
  const trigger = await page.$(`#planning-condition-${key}`);
  if (!trigger) {
    assert.equal(key, "honey");
    return { singleSource: true };
  }
  assert.match(await trigger.text(), /^其他筛选/);
  const [searchBox, controlBox] = await Promise.all([
    rect(search),
    rect(trigger),
  ]);
  assert(
    searchBox.bottom <= controlBox.top + 2,
    `Search precedes ${key} conditions`,
  );
  assert(
    controlBox.top < report.simulator.windowHeight,
    `Visible ${key} conditions`,
  );

  const panel = await openNativeCondition(page, key);
  assert.match(await panel.text(), /^其他筛选/);
  await eventually(() =>
    panel.$("button[class*=filter-group-module__filterChip]"),
  );
  const apply = await eventually(() => button(panel, /^应用$/));
  const cancel = await eventually(() => button(panel, /^取消$/));
  const [box, applyBox, cancelBox, viewport] = await Promise.all([
    rect(panel),
    rect(apply),
    rect(cancel),
    app.evaluate(
      () =>
        new Promise((resolve) => {
          wx.createSelectorQuery()
            .selectViewport()
            .boundingClientRect(resolve)
            .exec();
        }),
    ),
  ]);
  assert(
    box.top >= 0 && Math.abs(box.bottom - viewport.height) <= 2,
    `Bottom sheet for ${key}`,
  );
  assert(applyBox.height >= 40 && applyBox.bottom <= viewport.height + 2);
  assert(
    Math.abs(applyBox.top - cancelBox.top) <= 2 &&
      cancelBox.left < applyBox.left,
  );
  await finishNativeCondition(page, key, panel, "取消");
  return { controlBox, panelTop: box.top, applyTop: applyBox.top };
}

async function nativeResultCount(page) {
  const count = await resultCount(page);
  if (!count) {
    return null;
  }
  return Number((await count.text()).match(/\d+/)[0]);
}

async function verifyNativeConditionChange(
  page,
  key,
  change,
  read,
  matches,
  readDraft = (panel) => panel.text(),
) {
  const before = await eventually(async () => {
    const value = await read();
    return value === null ? null : { value };
  });
  let panel = await openNativeCondition(page, key);
  const initialDraft = await readDraft(panel);
  await change(panel);
  assert.equal(await read(), before.value);
  await finishNativeCondition(page, key, panel, "取消");
  assert.equal(await read(), before.value);

  panel = await openNativeCondition(page, key);
  assert.equal(await readDraft(panel), initialDraft);
  await change(panel);
  await finishNativeCondition(page, key, panel, "应用");
  const applied = await eventually(async () => {
    const value = await read();
    return value !== null && matches(value, before.value) ? { value } : null;
  });

  panel = await openNativeCondition(page, key);
  assert.notEqual(await readDraft(panel), initialDraft);
  await tapButton(panel, /^重置$/);
  await eventually(async () => (await readDraft(panel)) === initialDraft);
  assert.equal(await read(), applied.value);
  await finishNativeCondition(page, key, panel, "应用");
  await eventually(async () => (await read()) === before.value);
  return { before: before.value, applied: applied.value, cancelAndReset: true };
}

async function verifySelection(app, page, title, clear, initial, applied) {
  const find = () => button(page, title);
  await openProcessingPanel(page, title);
  await tapButton(page, clear);
  const apply = await enabledApply(page);
  assert(apply);
  const [size, position, viewport] = await Promise.all([
    apply.size(),
    apply.offset(),
    app.evaluate(
      () =>
        new Promise((resolve) => {
          wx.createSelectorQuery()
            .selectViewport()
            .boundingClientRect((rect) => {
              const { screenHeight, safeArea } = wx.getWindowInfo();
              resolve({
                height: rect.height,
                safeBottom: screenHeight - safeArea.bottom,
              });
            })
            .exec();
        }),
    ),
  ]);
  assert(
    size.height >= 40 &&
      position.top >= 0 &&
      position.top + size.height <= viewport.height - viewport.safeBottom + 1,
    `The confirmation button is within the simulated page: ${JSON.stringify({ size, position, viewport })}`,
  );
  await tapButton(page, /^取消$/);
  await eventually(async () => !(await button(page, /^取消$/)));
  assert.match(await (await eventually(find)).text(), initial);
  await openProcessingPanel(page, title);
  await tapButton(page, clear);
  await (await enabledApply(page)).tap();
  await eventually(async () => !(await button(page, /^取消$/)));
  await eventually(async () => {
    const result = await find();
    return result && applied.test(await result.text());
  });
  return { applyHeight: size.height, applyTop: position.top, viewport };
}

async function withTestModSelections(app, verify) {
  const catalogue = require("../../.build/mobile/inputs/current/data/catalogue.json");
  const packs = catalogue.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  );
  const readSelected = () =>
    app.evaluate(
      () =>
        wx.getStorageSync("stardew-mobile-preferences-v19")?.selectedMods ?? [],
    );
  const previous = new Set(await readSelected());
  async function setSelection(ids) {
    const mods = await app.navigateTo("/pages/mods/index");
    const switches = await eventually(async () => {
      const controls = await mods.$$("switch");
      return controls.length === packs.length ? controls : null;
    });
    for (const [index, pack] of packs.entries()) {
      const enabled = ids.has(pack.id);
      if ((await readSelected()).includes(pack.id) === enabled) {
        continue;
      }
      await switches[index].tap();
      await eventually(
        async () => (await readSelected()).includes(pack.id) === enabled,
      );
    }
    await eventually(async () => {
      const saved = await readSelected();
      return saved.length === ids.size && saved.every((id) => ids.has(id));
    });
    await app.navigateBack();
  }
  try {
    return await verify(packs, setSelection);
  } finally {
    await app.reLaunch("/pages/planning/index");
    await setSelection(previous);
  }
}

async function verifyNativeDryingSettings(app) {
  await app.reLaunch("/pages/planning/index");
  const crop = await app.navigateTo("/processingplan/pages/routes/index");
  const settings = await openPlantingSettings(app, crop);
  const environment = async () => {
    for (const picker of await settings.$$("picker")) {
      if ((await picker.attribute("range")) === "室外无雨,室内") {
        return (await picker.$("text")).text();
      }
    }
    return null;
  };
  const rackOption = async () => {
    await openProcessingPanel(settings);
    const search = await eventually(() =>
      settings.$('input[placeholder="搜索设备或路线"]'),
    );
    await search.input("晾晒架");
    return eventually(() => button(settings, /^晾晒架\s*✓?\s*$/));
  };
  const change = async (enabled) => {
    const rack = await rackOption();
    const hasRack = (await rack.text()).includes("✓");
    if (hasRack === enabled) {
      await tapButton(settings, /^取消$/);
    } else {
      assert.equal((await environment()) !== null, hasRack);
      await rack.tap();
      await eventually(() =>
        button(settings, enabled ? /^晾晒架\s*✓\s*$/ : /^晾晒架\s*$/),
      );
      assert.equal((await environment()) !== null, hasRack);
      await (await enabledApply(settings)).tap();
    }
    await eventually(async () => !(await button(settings, /^取消$/)));
    await eventually(async () => ((await environment()) !== null) === enabled);
  };
  const initial = await environment();
  await change(false);
  await change(true);
  await selectNativePicker(settings, "室内", ["室外无雨", "室内"]);
  await change(false);
  await change(true);
  assert.equal(await environment(), "室内");
  await selectNativePicker(settings, initial ?? "室外无雨", [
    "室外无雨",
    "室内",
  ]);
  await change(initial !== null);
  await returnTo(app, crop);
  return { showsAfterApply: true, reenabled: "室内" };
}

async function verifyCompleteModEquipment(app) {
  return withTestModSelections(app, async (packs, setSelection) => {
    await setSelection(new Set(packs.map((pack) => pack.id)));
    const menu = await app.reLaunch("/pages/planning/index");
    await tapButton(menu, "装备比较");
    const page = await eventually(async () => {
      const current = await app.currentPage();
      return current?.path.endsWith("equipment/pages/compare/index")
        ? current
        : null;
    });
    const search = await eventually(() => page.$("input"));
    await search.input("触手奇观");
    await eventually(async () => /触手奇观/.test(await content(page)));
    const toolbar = await verifyResultToolbar(page);
    const topicSources = [];
    for (const topic of plantingTopics) {
      report.current = { title: topic.title, stage: "完整 Mod 来源面板" };
      await app.reLaunch("/pages/planning/index");
      const topicPage = await app.navigateTo(
        `/planting/pages/${topic.route}/index`,
      );
      const input = await eventually(() => topicPage.$("input"));
      const key = conditionKeys[topic.title];
      const layout = await verifyNativeConditionLayout(
        app,
        topicPage,
        input,
        key,
      );
      if (layout.singleSource) {
        topicSources.push({ title: topic.title, layout });
        continue;
      }
      if (key !== "woody") {
        await selectNativePicker(topicPage, topic.includes);
      }
      await input.input(topic.sample);
      await eventually(async () => (await nativeResultCount(topicPage)) > 0);
      const applied = await verifyNativeConditionChange(
        topicPage,
        key,
        turnOffVanilla,
        () => nativeResultCount(topicPage),
        (after, before) => after < before,
      );
      topicSources.push({ title: topic.title, layout, applied });
    }
    const drying = await verifyNativeDryingSettings(app);
    return {
      mods: packs.map((pack) => pack.id),
      weapon: "触手奇观",
      toolbar,
      topicSources,
      drying,
    };
  });
}

async function openNativePondTarget(page) {
  await (await eventually(() => page.$("#pond-material-target"))).tap();
  return eventually(() => page.$("#pond-material-search"));
}

async function filteredNativeTarget(page, search, name, section) {
  await search.input(name);
  return eventually(async () => {
    if (
      (await search.property("value")) !== name ||
      (await page.$("#pond-target-scopes"))
    ) {
      return null;
    }
    const options = [];
    for (const area of ["priority", "other"]) {
      const container = await page.$("#pond-target-" + area);
      if (container) {
        for (const node of await container.$$("button")) {
          options.push({ area, node, text: await node.text() });
        }
      }
    }
    if (section === null) {
      const empty = await page.$(
        "text[class*=processing-selection-module__empty]",
      );
      return (
        !options.length && empty && (await empty.text()) === "没有匹配的材料"
      );
    }
    if (!options.length || options.some((item) => !item.text.includes(name))) {
      return null;
    }
    if (section === undefined && options.length !== 1) {
      return null;
    }
    const exact = options.filter(
      (item) => item.text === name && (!section || item.area === section),
    );
    return exact.length === 1 ? exact[0].node : null;
  });
}

async function verifyNativeTargetSections(page, samples) {
  const search = await openNativePondTarget(page);
  const priority = await eventually(() => page.$("#pond-target-priority"));
  const ordinary = await eventually(() => page.$("#pond-target-other"));
  assert((await priority.offset()).top < (await ordinary.offset()).top);
  for (const [name, section] of samples) {
    await filteredNativeTarget(page, search, name, section);
  }
  await (await eventually(() => page.$("#pond-target-close"))).tap();
  await eventually(async () => !(await page.$("#pond-material-search")));
}

async function verifyNativeDiamondGroups(page) {
  const search = await openNativePondTarget(page);
  const diamond = await filteredNativeTarget(page, search, "钻石");
  await diamond.tap();
  await eventually(async () => {
    if (await page.$("#pond-material-search")) {
      return false;
    }
    const trigger = await page.$("#pond-material-target");
    return trigger && (await trigger.text()).includes("钻石");
  });
  const readGroups = () => page.$$("view[class*=results-module__resultGroup]");
  await eventually(async () => {
    const count = await resultCount(page);
    return count && (await count.text()) === "共 2 条结果";
  });
  const [material] = await eventually(async () => {
    const groups = await readGroups();
    return groups.length === 1 ? groups : null;
  });
  assert.match(await material.text(), /冰柱鱼/);
  assert.match(await material.text(), /石鱼/);
  const title = "text[class*=results-module__groupTitle]";
  assert.match(await (await material.$(title)).text(), /钻石/);
  await tapButton(page, /^按材料分组$/);
  const pondGroups = await eventually(async () => {
    const groups = await readGroups();
    return groups.length === 2 ? groups : null;
  });
  const names = [];
  for (const group of pondGroups) {
    const text = await group.text();
    names.push(await (await group.$(title)).text());
    assert.match(text, /钻石/);
    assert.match(text, /0\.73\s*%/);
    assert.match(text, /0\.0[12]\s*份[／/]塘[／/]日/);
  }
  assert(
    names.some((name) => name.includes("冰柱鱼")) &&
      names.some((name) => name.includes("石鱼")),
  );
  await tapButton(page, /^按鱼塘分组$/);
  return { materials: 1, ponds: 2, relationships: 2 };
}

async function verifyPondProfiles(app) {
  return withTestModSelections(app, async (packs, setSelection) => {
    const profiles = [
      {
        id: "vanilla",
        mods: [],
        samples: [
          ["五彩碎片", "priority"],
          ["洞穴凝胶", "priority"],
          ["垃圾", "other"],
          ["水之精华", null],
        ],
      },
      {
        id: "SNS",
        mods: ["SNS"],
        samples: [
          ["水之精华", "priority"],
          ["德鲁伊精华", "priority"],
          ["上古曼陀罗花", "other"],
          ["虚空水晶", null],
          ["黄油", null],
        ],
      },
      {
        id: "modded",
        mods: packs.map((pack) => pack.id),
        samples: [
          ["虚空水晶", "priority"],
          ["水之精华", "priority"],
          ["黄油", "other"],
        ],
      },
    ];
    const results = [];
    for (const { id, mods, samples } of profiles) {
      report.current = { title: "鱼塘材料来源", profile: id };
      await app.reLaunch("/pages/planning/index");
      await setSelection(new Set(mods));
      const menu = await app.reLaunch("/pages/planning/index");
      await tapButton(menu, "鱼塘得材料");
      const page = await eventually(async () => {
        const current = await app.currentPage();
        return current?.path.endsWith("waters/pages/pond-materials/index")
          ? current
          : null;
      });
      await verifyNativeTargetSections(page, samples);
      const groups =
        id === "vanilla" ? await verifyNativeDiamondGroups(page) : undefined;
      results.push({
        profile: id,
        targets: samples.map(([name, section]) => ({ name, section })),
        groups,
      });
    }
    return results;
  });
}

async function verifyPondSources(page, search, title) {
  assert.doesNotMatch(await content(page), /鱼苗获取季节/);
  await search.input(title === "鱼塘赚钱" ? "鲟鱼" : "岩浆鳗鱼");
  await eventually(async () =>
    (await content(page)).includes(title === "鱼塘赚钱" ? "鲟鱼" : "岩浆鳗鱼"),
  );
  if (title === "鱼塘赚钱") {
    const available = await eventually(
      async () => (await nativeResultCount(page)) === 1,
    );
    assert(available);
    await selectNativePicker(page, "传说鱼", ["全部", "传说鱼", "非传说鱼"]);
    await eventually(async () => (await nativeResultCount(page)) === 0);
    await selectNativePicker(page, "非传说鱼");
    await eventually(async () => (await nativeResultCount(page)) === 1);
  }
  const key = conditionKeys[title];
  return verifyNativeConditionChange(
    page,
    key,
    async (panel) => {
      assert.doesNotMatch(await panel.text(), /鱼种来源/);
      await tapButton(panel, /^1 条$/);
      await eventually(() => button(panel, /^✓\s*1 条$/));
    },
    async () => (await page.$(`#planning-condition-${key}`))?.text() ?? null,
    (after) => after.includes("已筛 1 组"),
  );
}

async function verifyProcessingConditions(page, key) {
  const crop = key === "crop-processing";
  const picker = await eventually(() => page.$("picker"));
  const trigger = await eventually(() => page.$("#planning-condition-" + key));
  const [primary, other] = await Promise.all([rect(picker), rect(trigger)]);
  assert(
    primary.left + primary.width <= other.left + 1 &&
      Math.abs(primary.bottom - other.bottom) <= 3,
    "加工主条件与其他筛选同排",
  );
  const heading = crop ? "季节" : "原料品质";
  assert(
    !(await content(page)).split("\n").includes(heading),
    "主条件仅显示当前选择",
  );
  if (crop) {
    const before = await nativeResultCount(page);
    await selectNativePicker(page, "夏", ["全部季节", "春", "夏", "秋", "冬"]);
    await eventually(async () => {
      const count = await nativeResultCount(page);
      return count > 0 && count < before;
    });
    await selectNativePicker(page, "全部季节");
    await eventually(async () => (await nativeResultCount(page)) === before);
  } else {
    await selectNativePicker(page, "金星", [
      "全部品质",
      "普通",
      "银星",
      "金星",
      "铱星",
    ]);
    await eventually(async () => (await content(page)).includes("（金星）"));
    await selectNativePicker(page, "普通");
    await eventually(async () => (await content(page)).includes("（普通）"));
  }
  return verifyNativeConditionChange(
    page,
    key,
    async (panel) => {
      assert.equal(
        await panel.$("#planning-condition-" + key + "-sources"),
        null,
      );
      const groups = crop
        ? [
            ["kinds", "种植类型"],
            ["products", "产物类型"],
          ]
        : [["kinds", "饲养建筑"]];
      let previousTop = -Infinity;
      for (const [suffix, label] of groups) {
        const group = await eventually(() =>
          panel.$("#planning-condition-" + key + "-" + suffix),
        );
        assert.equal((await (await group.$("text")).text()).trim(), label);
        const top = (await group.offset()).top;
        assert(top > previousTop, label);
        previousTop = top;
      }
      assert.equal((await panel.$$("picker")).length, 0, "筛选组采用勾选项");
      await tapButton(panel, crop ? /^✓\s*蔬菜$/ : /^✓\s*鸡舍$/);
      await eventually(() => button(panel, crop ? /^蔬菜$/ : /^鸡舍$/));
    },
    () => nativeResultCount(page),
    (after, before) => after > 0 && after < before,
  );
}

async function verifyPageCondition(page, search, title) {
  const key = conditionKeys[title];
  if (key === "pond" || key === "pond-materials") {
    return verifyPondSources(page, search, title);
  }

  if (key === "smoking") {
    await search.input("鲟鱼");
    await eventually(async () => (await nativeResultCount(page)) === 4);
    await selectNativePicker(page, "传说鱼", ["全部", "传说鱼", "非传说鱼"]);
    await eventually(async () => (await nativeResultCount(page)) === 0);
    await selectNativePicker(page, "非传说鱼");
    await eventually(async () => (await nativeResultCount(page)) === 4);
    return verifyNativeConditionChange(
      page,
      key,
      async (panel) => {
        assert.doesNotMatch(await panel.text(), /鱼种来源/);
        await tapButton(panel, /^普通$/);
        await eventually(() => button(panel, /^✓\s*普通$/));
      },
      () => nativeResultCount(page),
      (after, before) => after > 0 && after < before,
    );
  }

  if (key === "crop-processing" || key === "animal-processing") {
    return verifyProcessingConditions(page, key);
  }
  if (key === "sites") {
    return verifyNativeConditionChange(
      page,
      key,
      (panel) => selectNativePicker(panel, "18:00", undefined, "06:00"),
      async () => (await page.$("#planning-condition-sites"))?.text() ?? null,
      (after) => after.includes("18:00"),
    );
  }
  if (key === "recovery" || key === "equipment") {
    const option = key === "recovery" ? /^保留增益$/ : /^剑$/;
    const selected = key === "recovery" ? /^✓\s*保留增益$/ : /^✓\s*剑$/;
    return verifyNativeConditionChange(
      page,
      key,
      async (panel) => {
        await tapButton(panel, option);
        await eventually(() => button(panel, selected));
      },
      () => nativeResultCount(page),
      (after, before) => after > 0 && after < before,
    );
  }
  return undefined;
}

async function verifyMealPages(app) {
  const origin = await app.currentPage();
  const visited = async (title, route, verify) => {
    report.current = { title, route, stage: "进入页面" };
    const page = await app.navigateTo(route);
    try {
      const facts = await verify(page);
      report.pages.push({ title, route, ...facts });
    } finally {
      if ((await app.currentPage())?.path === page.path) {
        await returnTo(app, origin);
      }
    }
  };
  const rowText = (page, pattern) =>
    eventually(async () => {
      const first = await page.$("view[class*=mobile-module__smallSpacing]");
      if (!first) {
        return null;
      }
      const value = await first.text();
      return pattern.test(value) && value;
    });
  await visited("料理搭配", "/meals/pages/pairing/index", async (page) => {
    report.current.stage = "采矿搭配";
    await tapButton(page, /^采矿$/);
    const search = await eventually(() =>
      page.$('input[placeholder="搜索搭配中的料理或口味"]'),
    );
    await search.input("香辣鳗鱼 ＋ 三倍浓缩咖啡");
    const card = await rowText(
      page,
      /香辣鳗鱼.*三倍浓缩咖啡.*总计.*运气.*速度/s,
    );
    assert.match(card, /速度\s*\+1\s*\+1\s*\+2/);
    assert.match(card, /7:00\s*4:12\s*共同\s*4:12/);
    report.current.stage = "对照列坐标";
    const header = await page.$("view[class*=pairing-module__matrixHeader]");
    const columns = await header.$$("view");
    assert.equal(columns.length, 4);
    const positions = await Promise.all(
      columns.map((column) => column.offset()),
    );
    const last = await columns[3].size();
    assert(positions.every((p, i) => !i || p.left > positions[i - 1].left));
    assert(positions[3].left + last.width <= report.simulator.windowWidth + 1);
    await tapButton(page, "查看明细");
    await rowText(page, /123/);
    report.current.stage = "目标草稿";
    await tapButton(page, /^调整目标$/);
    await tapButton(page, /调整排序权重/);
    const speed = await eventually(() => page.$("#meal-weight-Speed"));
    assert.equal(await speed.value(), "3");
    await speed.input("4");
    await tapButton(page, "应用目标");
    await rowText(page, /加权得分\s*13/);
    return {
      members: ["香辣鳗鱼", "三倍浓缩咖啡"],
      speedTotal: 2,
      jointDuration: "4:12",
      columnLeftPx: positions.map((p) => Math.round(p.left)),
      updatedScore: 13,
    };
  });
  await visited("恢复性价比", "/meals/pages/recovery/index", async (page) => {
    report.current.stage = "恢复量与排序";
    const input = await eventually(() =>
      page.$('input[placeholder="搜索食物或口味"]'),
    );
    await input.input("沙拉");
    const salad = async (pattern) =>
      eventually(async () => {
        for (const node of (
          await page.$$("view[class*=mobile-module__smallSpacing]")
        ).slice(0, 30)) {
          const value = await node.text();
          if (/沙拉（普通）/.test(value) && pattern.test(value)) {
            return value;
          }
        }
        return null;
      });
    await salad(/22\.7\d*\s*生命／100g/);
    await tapButton(page, /^回能量$/);
    await salad(/51\.3\d*\s*能量／100g|51\.4\s*能量／100g/);
    await tapButton(page, "吃掉已有物品");
    await salad(/102\.(?:7|73)\s*能量／100g/);
    await tapButton(page, /^性价比$/);
    await salad(/50\s*生命／份/);
    await tapButton(page, /^单份回血量$/);
    await salad(/113\s*能量／份/);
    await tapButton(page, /^单份回能量$/);
    await salad(/102\.(?:7|73)\s*能量／100g/);
    return {
      sorts: ["性价比", "单份回血量", "单份回能量"],
      purchase: 220,
      sale: 110,
      health: 50,
      energy: 113,
    };
  });
  delete report.current;
  assert.deepEqual(report.errors, []);
}

async function run() {
  const app = await automator.connect({ wsEndpoint: endpoint });
  app.on("exception", (error) => report.errors.push(JSON.stringify(error)));
  try {
    const { model, windowWidth, windowHeight, SDKVersion, version, platform } =
      await app.systemInfo();
    report.simulator = {
      model,
      windowWidth,
      windowHeight,
      SDKVersion,
      version,
      platform,
    };
    if (mealsOnly) {
      return await verifyMealPages(app);
    }
    const home = await eventually(() => app.reLaunch("/pages/planning/index"));
    const planting = await eventually(() => button(home, "种植规划"));
    assert.match(await planting.text(), /按播种日期比较收获次数和种植收益/);
    assert.equal(await button(home, "种植收益对比"), null);
    assert.equal(await button(home, "跨季成熟株"), null);
    for (const topic of plantingTopics) {
      const entry = await eventually(() => button(home, topic.title));
      assert((await entry.text()).includes(topic.description), topic.title);
    }
    const entryCount = (await home.$$("button[class*=planning-module__entry]"))
      .length;
    assert.equal(entryCount, journeys.length);
    report.planningEntries = entryCount;
    if (option === undefined || (audit && !entryFilter)) {
      report.current = { title: "完整 Mod 装备比较" };
      report.completeModEquipment = await attempt(
        app,
        "完整 Mod 装备比较",
        () => verifyCompleteModEquipment(app),
      );
    }
    if (
      option === undefined ||
      option === "--ponds" ||
      (audit && !entryFilter)
    ) {
      report.pondProfiles = await attempt(app, "鱼塘材料来源", () =>
        verifyPondProfiles(app),
      );
    }
    const scopedJourneys = calendarOnly
      ? journeys.filter(([title]) => title === "种植规划")
      : option === "--planting"
        ? journeys.filter(
            ([, route]) =>
              route.startsWith("planting/") ||
              route.startsWith("processingplan/"),
          )
        : option === "--ponds"
          ? journeys.filter(([, route]) =>
              route.startsWith("waters/pages/pond"),
            )
          : journeys;
    const selectedJourneys = entryFilter
      ? scopedJourneys.filter(([title]) => entryFilter.test(title))
      : scopedJourneys;
    assert(
      selectedJourneys.length > 0,
      "No planning entries match the audit scope",
    );
    for (const [title, route, expected] of selectedJourneys) {
      report.current = { title, route };
      await attempt(app, title, async () => {
        const menu = await eventually(async () => {
          const current = await app.currentPage();
          return current?.path.endsWith("pages/planning/index")
            ? current
            : null;
        });
        const link = await eventually(() => button(menu, title));
        await link.tap();
        const page = await eventually(async () => {
          const current = await app.currentPage();
          return current?.path.replace(/^\//, "") === route ? current : null;
        });
        const body = await eventually(async () => {
          const value = await content(page);
          report.current.content = value.slice(0, 350);
          return expected.test(value) && !/加载失败|未能读取/.test(value)
            ? value
            : null;
        });
        let selection;
        let calendar;
        const topic = plantingTopics.find((entry) => entry.title === title);
        const search = await eventually(() => page.$("input"));
        const searchPosition = await search.offset();
        assert(
          searchPosition.top >= 0 && searchPosition.top < 160,
          `${title} primary search position ${searchPosition.top}`,
        );
        if (topic) {
          assert(body.split("\n").includes(title));
          assert.equal(await search.attribute("placeholder"), topic.search);
          if (topic.route === "transition") {
            await selectNativePicker(page, topic.includes);
          }
          await search.input(topic.sample);
          const screen = await eventually(() =>
            page.$("view[class*=mobile-module__page]"),
          );
          const samplePresent = async () => {
            for (const name of await page.$$(
              "text[class*=mobile-module__fishName]",
            )) {
              if ((await name.text()).startsWith(topic.sample)) {
                return true;
              }
            }
            return false;
          };
          await eventually(samplePresent);
          assert.equal(
            await page.$("view[class*=mobile-module__notice]"),
            null,
          );
          const sampleText = await eventually(async () => {
            const value = await screen.text();
            return topic.fields.every((pattern) => pattern.test(value))
              ? value
              : null;
          });
          assert.doesNotMatch(
            sampleText,
            /经营场景|跨季成熟株|按日期试种|生长照料|可用木桶天数/,
          );
          if (topic.route === "transition") {
            const tags = await eventually(async () => {
              for (const card of await page.$$(
                "view[class*=mobile-module__card]",
              )) {
                const name = await card.$(
                  "text[class*=mobile-module__fishName]",
                );
                if (name && (await name.text()) === topic.sample) {
                  const matches = await card.$$(
                    "text[class*=season-tags-module__tag]",
                  );
                  if (matches.length) {
                    return matches;
                  }
                }
              }
              return null;
            });
            assert.deepEqual(await Promise.all(tags.map((tag) => tag.text())), [
              "夏",
              "秋",
            ]);
            const colors = await Promise.all(
              tags.map((tag) => tag.style("background-color")),
            );
            assert.equal(new Set(colors).size, 2);
          }
          if (topic.route === "transition") {
            assert.doesNotMatch(await screen.text(), /采用方式/);
          }
          await tapButton(page, /^查看明细$/);
          await eventually(() => button(page, /^收起明细$/));
          if (topic.route === "honey") {
            assert.doesNotMatch(
              await screen.text(),
              /比野蜂蜜每批多赚|g／蜂房日/,
            );
          }
          assert.doesNotMatch(
            await screen.text(),
            /相关资料|种苗资料|收获物资料|植株资料|查看原料加工路线/,
          );
          if (topic.route === "transition") {
            assert.match(
              await screen.text(),
              /采用方式\s*直卖\s*日均收益\s*3g/,
            );
            assert.doesNotMatch(
              await screen.text(),
              /种苗参考成本|连续存活|计算窗口|本期(?:可)?收获次数/,
            );
          }
          if (topic.route === "woody") {
            assert.doesNotMatch(
              await screen.text(),
              /采用方式|计算窗口|种苗获取|内容来源|收获物单件售价|首次种苗参考价/,
            );
            await eventually(async () =>
              /产季 22–28 日/.test(await screen.text()),
            );
          }
          assert.equal(await button(page, /资料$|查看原料加工路线/), null);
          await tapButton(page, /^收起明细$/);
          if (topic.route !== "woody") {
            await selectNativePicker(page, topic.excludes);
            await eventually(async () => !(await samplePresent()));
            await selectNativePicker(page, topic.includes);
            await eventually(samplePresent);
          }
          if (topic.route !== "honey") {
            await verifyNativeConditionChange(
              page,
              topic.route,
              async (panel) => {
                if (topic.route === "aging") {
                  assert.equal(await panel.$("#aging-filter-packs"), null);
                  for (const group of ["kinds", "types"]) {
                    assert(await panel.$("#aging-filter-" + group));
                  }
                  await tapButton(panel, /^✓\s*水果$/);
                  await eventually(() => button(panel, /^水果$/));
                } else if (topic.route === "transition") {
                  await tapButton(panel, /^复收$/);
                  await eventually(() => button(panel, /^✓\s*复收$/));
                } else {
                  await tapButton(panel, /^夏季$/);
                  await eventually(() => button(panel, /^✓\s*夏季$/));
                  await tapButton(panel, /^果树$/);
                  await eventually(() => button(panel, /^✓\s*果树$/));
                }
              },
              () => nativeResultCount(page),
              (after, before) => before > 0 && after < before,
            );
          }
          if (topic.route === "woody") {
            await selectNativePicker(page, /^温室$/, ["室外", "温室", "姜岛"]);
            await eventually(async () => {
              const value = await screen.text();
              return (
                /直卖利润\s*1,400\s*g／年\s*（13\s*g／日）/.test(value) &&
                /可收获次数\s*28次/.test(value)
              );
            });
            await search.input("樱桃");
            await eventually(async () => {
              const value = await screen.text();
              return (
                /樱桃/.test(value) &&
                /直卖利润\s*8,960\s*g／年\s*（80\s*g／日）/.test(value) &&
                /可收获次数\s*112次/.test(value)
              );
            });
            await selectNativePicker(page, /^姜岛$/);
            await eventually(async () =>
              /姜岛.*直卖利润\s*8,960\s*g／年/s.test(await screen.text()),
            );
            await selectNativePicker(page, /^室外$/);
            await search.input(topic.sample);
            await eventually(samplePresent);
          }
        }
        if (title === "种植规划" && !calendarOnly) {
          const settings = await openPlantingSettings(app, page);
          const summary = await (
            await eventually(() => button(settings, /^加工方式/))
          ).text();
          const denominator = summary.match(/(\d+)／(\d+)/);
          assert(denominator && Number(denominator[2]) > 0);
          if (denominator[1] !== denominator[2]) {
            await openProcessingPanel(settings);
            await tapButton(settings, /^全选$/);
            await (await enabledApply(settings)).tap();
            await eventually(async () => {
              const trigger = await button(settings, /^加工方式/);
              return (
                trigger &&
                (await trigger.text()).includes(
                  `${denominator[2]}／${denominator[2]}`,
                ) &&
                !(await button(settings, /^取消$/))
              );
            });
          }
          await openProcessingPanel(settings);
          await eventually(async () =>
            /直卖.*(?:参与|参加)/.test(await content(settings)),
          );
          assert.equal(await button(settings, /^直卖$|^仅直卖$/), null);
          await tapButton(settings, /^取消$/);
          await eventually(async () => !(await button(settings, /^取消$/)));
          selection = await verifySelection(
            app,
            settings,
            /^加工方式/,
            /^清空$/,
            new RegExp(`${denominator[2]}／${denominator[2]}`),
            new RegExp(`\\D0／${denominator[2]}(?:\\D|$)`),
          );
          await returnTo(app, page);
        }
        if (title === "种植规划") {
          assert(body.split("\n").includes(title));
          assert.doesNotMatch(body, /跨季成熟株/);
          calendar = await verifyCalendar(app, page, search);
        }
        if (title === "作物加工路线") {
          await eventually(async () =>
            /尚未选择加工方式/.test(await content(page)),
          );
          const settings = await openPlantingSettings(app, page);
          const summary = await (
            await eventually(() => button(settings, /^加工方式/))
          ).text();
          const denominator = summary.match(/\D0／(\d+)(?:\D|$)/);
          assert(denominator && Number(denominator[1]) > 0);
          selection = await verifySelection(
            app,
            settings,
            /^加工方式/,
            /^全选$/,
            new RegExp(`\\D0／${denominator[1]}(?:\\D|$)`),
            new RegExp(`${denominator[1]}／${denominator[1]}`),
          );
          await returnTo(app, page);
        }
        if (title === "恢复性价比") {
          // The price choices are buttons, outside the text nodes read by content().
          await eventually(() => button(page, /^商店购买$/));
          await eventually(() => button(page, /^吃掉已有物品$/));
        }
        if (title === "料理搭配") {
          await tapButton(page, "战斗");
          await eventually(async () => {
            const count = await resultCount(page);
            return count && /^共 [1-9]/.test(await count.text());
          });
        }
        report.current.stage = "首屏和条件面板布局";
        const condition = conditionKeys[title]
          ? await verifyNativeConditionLayout(
              app,
              page,
              search,
              conditionKeys[title],
            )
          : undefined;
        report.current.stage = "条件应用和恢复";
        const conditionResults = await verifyPageCondition(page, search, title);
        report.current.stage = "结果栏";
        const toolbar = calendar
          ? undefined
          : await verifyResultToolbar(
              page,
              title.endsWith("加工路线"),
              Boolean(topic),
              {
                作物加工路线: 1,
                畜产品加工路线: 1,
                钓点收益: 1,
                鱼塘赚钱: 2,
                鱼塘得材料: 2,
                木桶陈酿: 3,
              }[title],
            );
        report.current.stage = "规划设置往返";
        const settings = await openPlantingSettings(app, page);
        await eventually(async () =>
          /规划计算条件|煤炭单价/.test(await content(settings)),
        );
        await returnTo(app, page);
        await app.navigateBack();
        await eventually(async () =>
          (await app.currentPage())?.path.endsWith("pages/planning/index"),
        );
        report.pages.push({
          title,
          route,
          renderedCharacters: body.length,
          returned: true,
          searchTop: searchPosition.top,
          selection,
          calendar,
          condition,
          conditionResults,
          ...(topic && { sample: topic.sample, topicFilterRestored: true }),
          toolbar,
          sharedSettingsRoute: true,
        });
      });
    }
    delete report.current;
    assert.deepEqual(report.errors, []);
  } finally {
    await app.disconnect();
  }
}

run()
  .then(
    () => {
      report.status = report.failures?.length ? "failed" : "passed";
      if (report.status === "failed") {
        process.exitCode = 1;
      }
    },
    (error) => {
      report.status = "failed";
      report.errors.push(error.stack || String(error));
      console.error(error);
      process.exitCode = 1;
    },
  )
  .finally(() => {
    report.completedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(
        root,
        ".build/mobile/weapp/validation",
        mealsOnly
          ? "mobile-meals-wechat.json"
          : audit
            ? `mobile-wechat-planning${filter ? "-followup" : ""}-audit.json`
            : option === "--planting"
              ? "mobile-wechat-planting-topics.json"
              : calendarOnly
                ? "mobile-wechat-planting-calendar.json"
                : "mobile-planning-wechat.json",
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(
      "WeChat planning",
      report.status,
      report.pages.length,
      report.simulator?.model,
    );
  });
