"use strict";

const assert = require("node:assert/strict");

const sections = {
  mods: { route: "/pages/mods/index", label: "选择 Mod" },
  events: { route: "/pages/events/index", label: "选择事件" },
};
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const visible = (locator) => locator.filter({ visible: true });

// Enter through the shipped summary button, operate its current selector page,
// then return to its actual My/catalogue origin through public H5 navigation.
async function withSettingsSection(page, section, action) {
  const target = sections[section];
  assert(target, `Unknown settings section: ${section}`);
  const origin = route(page);
  assert(
    origin === "/pages/settings/index" ||
      (section === "mods" && origin === "/pages/catalogue/index"),
    `No ${section} selector entry on ${origin}`,
  );
  await visible(page.getByLabel(target.label, { exact: true }))
    .last()
    .click();
  await page.waitForFunction(
    (path) => location.hash.replace(/^#/, "").split("?")[0] === path,
    target.route,
  );
  await visible(page.locator('input[type="checkbox"]')).first().waitFor();
  const result = await action();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction(
    (path) => location.hash.replace(/^#/, "").split("?")[0] === path,
    origin,
  );
  const ready =
    origin === "/pages/catalogue/index" ? "搜索图鉴分类" : "耕种5级职业";
  await visible(page.getByLabel(ready, { exact: true })).waitFor();
  return result;
}

async function selectMods(page, packs, selectedIds) {
  const selected = new Set(selectedIds);
  await withSettingsSection(page, "mods", async () => {
    for (const pack of packs) {
      const checkbox = visible(
        page.getByLabel(`Mod：${pack.label}`, { exact: true }),
      ).locator('input[type="checkbox"]');
      await checkbox.setChecked(selected.has(pack.id));
      assert.equal(await checkbox.isChecked(), selected.has(pack.id), pack.id);
    }
  });
}

async function setSettingsSwitch(page, section, label, checked) {
  await withSettingsSection(page, section, async () => {
    const checkbox = visible(page.getByLabel(label, { exact: true })).locator(
      'input[type="checkbox"]',
    );
    await checkbox.setChecked(checked);
    assert.equal(await checkbox.isChecked(), checked);
  });
}

async function readSettingsSwitch(page, section, label) {
  return withSettingsSection(page, section, () =>
    visible(page.getByLabel(label, { exact: true }))
      .locator('input[type="checkbox"]')
      .isChecked(),
  );
}

module.exports = {
  withSettingsSection,
  selectMods,
  setSettingsSwitch,
  readSettingsSwitch,
};
