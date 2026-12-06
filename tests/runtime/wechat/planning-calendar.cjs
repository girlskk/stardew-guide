"use strict";

const assert = require("node:assert/strict");

module.exports = function calendarChecks({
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
}) {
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
    assert(
      !(await page.$('view[class*="mobile-module__notice"]')),
      "种植规划首屏没有旧版提醒条",
    );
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
    assert(!(await panel.$("#calendar-filter-packs")), "原版不显示来源筛选组");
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
    assert(!(await calendarCornCard(page)), "重置先只更新草稿");
    await close(panel, /^取消$/);
    assert.match(await filters.text(), /已筛\s*2\s*组/);
    assert(!(await calendarCornCard(page)), "取消重置后保留已应用的筛选");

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
    const controls = await verifyCalendarControls(
      page,
      search,
      pickers,
      filters,
    );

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
    const filterResults = await verifyCalendarFilters(
      app,
      page,
      filters,
      search,
    );
    await waitForCalendarDate(pickers, date);

    report.current.stage = "种植规划结果排序与列表";
    const processing = await verifyPlantingProcessing(app, page, "种植规划");
    const toolbar = await verifyResultToolbar(
      page,
      false,
      true,
      0,
      "种植规划",
      processing,
    );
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

  return { verifyCalendar };
};
