/* 连接正在运行实际重建应用的微信开发者工具。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const { parseArgs } = require("node:util");

const {
  currentWeappDirectory,
  readWeappBuildId,
  weappTemporaryDirectory,
} = require("../../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../../..");
const automator = require(
  path.join(
    root,
    ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
  ),
);
const modes = ["calendar", "planting", "ponds", "audit", "meals"];
const {
  values,
  positionals: [endpoint, filter],
} = parseArgs({
  options: {
    "weapp-temp-build": { type: "string" },
    ...Object.fromEntries(modes.map((mode) => [mode, { type: "boolean" }])),
  },
  allowPositionals: true,
});
const selected = modes.filter((mode) => values[mode]);
assert(selected.length <= 1, "Select at most one planning scope");
const option = selected.length ? "--" + selected[0] : undefined;
assert(
  /^ws:\/\/127\.0\.0\.1:\d+$/.test(endpoint || ""),
  "Provide the local DevTools automation endpoint",
);
const calendarOnly = option === "--calendar";
const mealsOnly = option === "--meals";
const audit = option === "--audit";
assert(!filter || audit, "An entry filter requires --audit");
const entryFilter = filter ? new RegExp(filter) : null;
const temporaryBuild = values["weapp-temp-build"];
const directory = temporaryBuild
  ? weappTemporaryDirectory(root, temporaryBuild)
  : currentWeappDirectory(root);
const artifactBuildId = readWeappBuildId(directory);
if (temporaryBuild) {
  assert.equal(artifactBuildId, temporaryBuild);
}
const receiptDirectory = path.join(
  root,
  ".build/mobile/weapp/validation",
  temporaryBuild ?? "",
);
const report = {
  runId: randomUUID(),
  artifact: path
    .relative(root, path.join(directory, "app.json"))
    .split(path.sep)
    .join("/"),
  artifactBuildId,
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

const {
  plantingComparisonHeaders,
  plantingComparisonDirectHeaders,
  waterComparisonHeaders,
  plantingTopics: topicFixtures,
  planningJourneys,
} = require("../../fixtures/mobile-planning.cjs");

const topicDetails = {
  woody: {
    fields: [
      /产季/,
      /直卖售价\s*50\s*g／份/,
      /直卖利润\s*1,050\s*g／年\s*（9\s*g／日）/,
      /加工增值/,
      /可收获次数\s*21次/,
    ],
  },
  transition: {
    fields: [/产季/, /收获类型\s*单收/, /直卖售价/, /加工增值/],
  },
  honey: {
    fields: [/蜂蜜售价\s*[\d,]+\s*g／批/, /蜂房日均\s*40g(?!／)/],
  },
  aging: {
    fields: [
      /每木桶日增益\s*6g(?!／)/,
      /额外占桶天数\s*56\s*天/,
      /每桶完成增值\s*360g(?!／)/,
    ],
  },
};
const plantingTopics = topicFixtures.map((topic) => ({
  ...topic,
  ...topicDetails[topic.route],
}));
const readyText = {
  种植规划: /春季|收获截止/,
  ...Object.fromEntries(
    topicFixtures.map(({ title }) => [
      title,
      /直卖利润|收获类型|蜂蜜售价|额外占桶天数/,
    ]),
  ),
  作物加工路线: /原料|加工方式/,
  畜产品加工路线: /原料直卖|其他筛选/,
  钓点收益: /择优/,
  熏鱼比较: /加工增值|普通/,
  鱼塘赚钱: /日收益|全部直卖|满塘/,
  鱼塘得材料: /目标产物|每日产出概率/,
  动物饲养: /净收益|计算周期/,
  料理搭配: /其他筛选/,
  恢复性价比: /购买单价/,
  装备比较: /候选|近战武器/,
};
const journeys = planningJourneys.map(([title, route]) => [
  title,
  route.slice(1),
  readyText[title],
]);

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
      // 开发者工具可能先提供新的 WebView，随后才注册其页面元数据。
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

async function comparisonHeaders(table) {
  const header = await eventually(() =>
    table.$("view[class*=results-module__header]"),
  );
  return Promise.all((await header.$$("text")).map((node) => node.text()));
}

async function verifyPlantingComparisonRow(table, title, labels) {
  const [, first] = await table.$$("view[class*=results-module__line]");
  const values = await first.$$("view[class*=results-module__cell]");
  const cell = (label) => values[labels.indexOf(label) - 1];
  assert.match((await cell("直卖售价").text()).trim(), /^[\d,]+\s*g$/);
  if (
    title === "换季保肥" &&
    labels.includes("加工方式") &&
    (await cell("加工方式").text()).trim() === "小桶"
  ) {
    assert.equal((await cell("加工时间").text()).trim(), "小桶：1.1 天");
  }
  if (title !== "果树与灌木") {
    const tags = await cell("产季").$$("text[class*=season-tags-module__tag]");
    assert.deepEqual(await Promise.all(tags.map((tag) => tag.text())), [
      "夏",
      "秋",
    ]);
    return;
  }
  const name = await first.$("view[class*=results-module__anchor]");
  assert.equal((await name.text()).trim(), "茶叶");
  assert.equal((await cell("首次收获").text()).trim(), "春季 22 日");
  for (const label of ["直卖利润", "加工增值"].filter((label) =>
    labels.includes(label),
  )) {
    const amount = cell(label);
    if (label === "加工增值" && (await amount.text()).trim() === "—") {
      continue;
    }
    const parts = await amount.$$("text[class*=__profitPart]");
    const lines = await Promise.all(parts.map((part) => part.text()));
    assert.equal(lines.length, 2);
    assert.match(lines[0], /^[\d,]+g\/年$/);
    assert.match(lines[1], /^（[\d,]+g\/日）$/);
    const [annual, daily, box] = await Promise.all([
      rect(parts[0]),
      rect(parts[1]),
      rect(amount),
    ]);
    assert(annual.bottom <= daily.top + 2);
    const oneLineLimit = Math.ceil((report.simulator.windowWidth * 42) / 750);
    for (const line of [annual, daily]) {
      assert(line.height > 0 && line.height <= oneLineLimit);
      assert(line.left + line.width <= box.left + box.width + 2);
    }
  }
}

async function verifyResultToolbar(
  page,
  processing = false,
  plantingTopic = false,
  compactMetricCount = 0,
  title,
  plantingProcessing = true,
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
  const labels = await comparisonHeaders(table);
  const expected =
    (plantingProcessing ? null : plantingComparisonDirectHeaders[title]) ??
    plantingComparisonHeaders[title] ??
    waterComparisonHeaders[title];
  if (expected) {
    const groupHeaders =
      title === "鱼塘得材料" && (await sorter.text()).trim() === "按鱼塘分组"
        ? ["产物", ...expected.slice(1)]
        : expected;
    assert.deepEqual(labels, groupHeaders, `${title} comparison columns`);
  }
  assert(labels.length > 1);
  const comparisonUsesSeasons = title === "种植规划" || title === "换季保肥";
  assert(
    !labels.some(
      (label) =>
        /^(季节|种苗|种苗获取|内容来源)$/.test(label) ||
        (label === "产季" && !comparisonUsesSeasons),
    ),
  );
  assert(!(await button(table, /^查看明细$/)), `${title} 表格没有查看明细`);
  const layout =
    processing || plantingTopic ? await verifyResultTable(table) : undefined;
  if (["种植规划", "果树与灌木", "换季保肥"].includes(title)) {
    await verifyPlantingComparisonRow(table, title, labels);
  }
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
    comparisonHeaders: labels,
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

async function verifyPlantingProcessing(app, page, title) {
  let settings = await openPlantingSettings(app, page);
  const trigger = () => eventually(() => button(settings, /^加工方式/));
  const summary = (await (await trigger()).text()).match(/(\d+)／(\d+)/);
  assert(summary && Number(summary[2]) > 0);
  if (Number(summary[1]) > 0) {
    await returnTo(app, page);
    return true;
  }

  async function apply(action, count) {
    await openProcessingPanel(settings);
    await tapButton(settings, action);
    await (await enabledApply(settings)).tap();
    await eventually(async () => {
      const latest = (await (await trigger()).text()).match(/(\d+)／(\d+)/);
      return latest?.[1] === count;
    });
    await returnTo(app, page);
  }

  await apply(/^全选$/, summary[2]);
  const view = await eventually(() =>
    page.$("button[class*=results-module__viewToggle]"),
  );
  const list = () => page.$("scroll-view[class*=results-module__scroll]");
  try {
    await view.tap();
    const table = await eventually(list);
    const labels = await comparisonHeaders(table);
    assert.deepEqual(
      labels,
      plantingComparisonHeaders[title],
      `${title} 恢复加工列`,
    );
    await verifyPlantingComparisonRow(table, title, labels);
  } finally {
    if (await list()) {
      await view.tap();
      await eventually(async () => !(await list()));
    }
    settings = await openPlantingSettings(app, page);
    await apply(/^清空$/, "0");
  }
  return false;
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

async function testModSelections(app) {
  const catalogue = require("../../../.build/mobile/inputs/current/data/catalogue.json");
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
  async function restore() {
    await app.reLaunch("/pages/planning/index");
    await setSelection(previous);
  }
  return { packs, previous, setSelection, restore };
}

async function withTestModSelections(app, verify) {
  const { packs, setSelection, restore } = await testModSelections(app);
  try {
    return await verify(packs, setSelection);
  } finally {
    await restore();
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

async function rect(element) {
  const [{ left, top }, { width, height }] = await Promise.all([
    element.offset(),
    element.size(),
  ]);
  return { left, top, width, height, bottom: top + height };
}

const { verifyCalendar } = require("./planning-calendar.cjs")({
  button,
  content,
  eventually,
  rect,
  report,
  resultCount,
  selectNativePicker,
  tapButton,
  verifyPlantingProcessing,
  verifyResultToolbar,
});
const { verifyPondProfiles, verifyPondSources } =
  require("./planning-pond.cjs")({
    button,
    conditionKeys,
    content,
    eventually,
    nativeResultCount,
    report,
    resultCount,
    selectNativePicker,
    tapButton,
    verifyNativeConditionChange,
    withTestModSelections,
  });
const { verifyMealPages } = require("./planning-meals.cjs")({
  eventually,
  report,
  returnTo,
  tapButton,
});

async function run() {
  const app = await automator.connect({ wsEndpoint: endpoint });
  app.on("exception", (error) => report.errors.push(JSON.stringify(error)));
  let restoreMods;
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
      return await withTestModSelections(app, async (_packs, setSelection) => {
        await setSelection(new Set());
        return verifyMealPages(app);
      });
    }
    const home = await eventually(() => app.reLaunch("/pages/planning/index"));
    const planting = await eventually(() => button(home, "种植规划"));
    assert.match(await planting.text(), /按播种日期比较收获次数和种植收益/);
    assert(!(await button(home, "种植收益对比")), "旧种植收益对比入口已移除");
    assert(!(await button(home, "跨季成熟株")), "旧跨季成熟株入口已移除");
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
    const { previous, setSelection, restore } = await testModSelections(app);
    if (previous.size) {
      restoreMods = restore;
      await setSelection(new Set());
    }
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
          assert(
            !(await button(page, /资料$|查看原料加工路线/)),
            `${title} 没有独立资料入口`,
          );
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
                  assert(
                    !(await panel.$("#aging-filter-packs")),
                    "仅原版时隐藏陈酿来源",
                  );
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
          assert(
            !(await button(settings, /^直卖$|^仅直卖$/)),
            "齿轮隐藏直卖选项",
          );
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
          // 价格选项以按钮呈现，位于 content() 读取的文本节点之外。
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
        const plantingProcessing =
          !calendar && plantingComparisonDirectHeaders[title]
            ? await verifyPlantingProcessing(app, page, title)
            : true;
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
              title,
              plantingProcessing,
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
    try {
      await restoreMods?.();
    } finally {
      await app.disconnect();
    }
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
    fs.mkdirSync(receiptDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(
        receiptDirectory,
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
