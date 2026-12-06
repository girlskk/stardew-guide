"use strict";

const assert = require("node:assert/strict");

module.exports = function calendarChecks({
  openPlantingSettings,
  panelButton,
  readLayout,
  report,
  visible,
}) {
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
    assert(
      Math.abs(center(place) - center(filters)) <= 3,
      "地点与其他筛选同排",
    );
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
    await calendarTrigger(page)
      .getByText("已筛 2 组", { exact: true })
      .waitFor();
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
    assert.equal(
      await parsnip.innerText(),
      original,
      "恢复全部时保留搜索和收益",
    );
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
        assert.equal(
          await calendarOption(panel, "packs", pack).count(),
          0,
          pack,
        );
      }
      for (const type of [
        "category:-17",
        "category:-74",
        "category:-16",
        "category:0",
      ]) {
        assert.equal(
          await calendarOption(panel, "types", type).count(),
          0,
          type,
        );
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
      assert(
        bounds.x >= 0 && bounds.x + bounds.width <= smallViewport.width + 1,
      );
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
        assert(
          box.x >= 0 && box.x + box.width <= smallViewport.width + 1,
          label,
        );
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

  return {
    calendarTrigger,
    assertCalendarDates,
    verifyCalendarLayout,
    verifyCalendarFilters,
    verifyModCalendarFilters,
  };
};
