"use strict";

const assert = require("node:assert/strict");

const visible = (locator) => locator.filter({ visible: true });
const sortControl = (page, label) =>
  visible(
    page.locator(
      `taro-button-core[aria-label^=${JSON.stringify(label + "：")}]`,
    ),
  );
async function sortMode(control) {
  const mode = (await control.innerText()).trim();
  assert((await control.getAttribute("aria-label")).endsWith("：" + mode));
  return mode;
}

async function readSortCycle(control) {
  const modes = [await sortMode(control)];
  const icon = control.locator('[class*="sortIcon"]');
  assert(await icon.isVisible(), "Sort button displays an icon");
  for (let clicks = 1; clicks <= 3; clicks += 1) {
    await control.click();
    const mode = await sortMode(control);
    if (mode === modes[0]) {
      assert(modes.length >= 2, "Sort button cycles through distinct modes");
      return modes;
    }
    assert(!modes.includes(mode), "Sort button repeats a non-default mode");
    modes.push(mode);
  }
  assert.fail("List sorting must wrap back within three modes");
}

async function sortTo(page, label, target) {
  const control = sortControl(page, label);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await sortMode(control);
    if (
      typeof target === "string" ? current === target : target.test(current)
    ) {
      return;
    }
    if (attempt < 2) {
      await control.click();
    }
  }
  assert.fail(`${label} did not reach ${target} within three modes`);
}

async function openPlantingSettings(page) {
  const returnUrl = page.url();
  await visible(page.getByLabel("规划设置", { exact: true })).click();
  await page.waitForURL("**/#/planting/pages/settings/index");
  await visible(page.getByLabel("种植肥料", { exact: true })).waitFor();
  return async () => {
    await visible(page.getByLabel("返回上页", { exact: true }))
      .last()
      .click();
    await page.waitForURL(returnUrl);
    await visible(page.getByLabel("规划设置", { exact: true })).waitFor();
  };
}

async function revealNextListBatch(page, rows) {
  const count = await rows.count();
  await visible(page.locator("[data-list-continuation]")).evaluate((marker) =>
    marker.scrollIntoView({ block: "end" }),
  );
  await rows.nth(count).waitFor();
}

async function loadCatalogueRows(page, rows, count, viewport) {
  if (!count) {
    return;
  }
  await rows.first().waitFor();
  if ((await rows.count()) >= count) {
    return;
  }
  const scroll =
    viewport ??
    rows
      .first()
      .locator(
        "xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' taro_page ')][1]",
      );
  const top = await scroll.evaluate((element) => element.scrollTop);
  try {
    while ((await rows.count()) < count) {
      await revealNextListBatch(page, rows);
    }
  } finally {
    await scroll.evaluate(
      (element, position) => element.scrollTo(0, position),
      top,
    );
  }
}

module.exports = {
  loadCatalogueRows,
  revealNextListBatch,
  openPlantingSettings,
  readSortCycle,
  sortControl,
  sortMode,
  sortTo,
};
