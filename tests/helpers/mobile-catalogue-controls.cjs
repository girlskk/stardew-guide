"use strict";

const assert = require("node:assert/strict");
const visible = (locator) => locator.filter({ visible: true });
const catalogueSortModes = {
  作物: ["售价降序", "生长天数升序"],
  种子: ["售价降序", "生长天数升序"],
  花: ["售价降序", "生长天数升序"],
  料理: ["售价降序", "能量降序", "生命降序"],
};

async function selectCatalogueChoice(page, label, requested) {
  const control = visible(page.getByLabel(label, { exact: true }));
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  await control.click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  const items = group.locator(".weui-picker__item");
  const values = await items.allTextContents();
  const index =
    typeof requested === "number"
      ? requested
      : values.findIndex((value) =>
          requested instanceof RegExp
            ? requested.test(value)
            : value === requested,
        );
  assert(
    index >= 0 && index < (await items.count()),
    `${label} option ${index}`,
  );
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const box = await group.boundingBox();
  assert(box);
  while (selected !== index) {
    const distance = Math.max(-2, Math.min(2, index - selected));
    selected += distance;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2,
      box.y + box.height / 2 - distance * 34,
      { steps: Math.max(2, Math.abs(distance) * 3) },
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
}

async function selectCatalogueFilter(page, label, index) {
  const resetSource = index === 0 && ["来源", "内容来源"].includes(label);
  let panel = visible(
    page.getByRole("dialog", { name: "其他筛选", exact: true }),
  );
  if (!(await panel.count())) {
    const trigger = visible(page.getByLabel("其他筛选", { exact: true }));
    if (resetSource && !(await trigger.count())) {
      return;
    }
    await trigger.click();
    panel = visible(
      page.getByRole("dialog", { name: "其他筛选", exact: true }),
    );
  }
  await panel.waitFor();
  const group = panel.getByRole("group", { name: label, exact: true });
  if (resetSource && !(await group.count())) {
    await panel.getByText("取消", { exact: true }).click();
    await panel.waitFor({ state: "hidden" });
    return;
  }
  await group.waitFor();
  const options = group.locator("[data-planning-option][aria-pressed]");
  await options.first().waitFor();
  assert(
    index >= 0 && index < (await options.count()),
    `${label} option ${index}`,
  );
  await options.nth(index).click();
  await page.waitForFunction(
    (element) => element.getAttribute("aria-pressed") === "true",
    await options.nth(index).elementHandle(),
  );
  await panel.getByText("应用", { exact: true }).click();
  await panel.waitFor({ state: "hidden" });
}

const selectCatalogueSource = (page, index) =>
  selectCatalogueFilter(page, "来源", index);

module.exports = {
  catalogueSortModes,
  selectCatalogueChoice,
  selectCatalogueFilter,
  selectCatalogueSource,
};
