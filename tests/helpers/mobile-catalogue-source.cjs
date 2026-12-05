"use strict";

const assert = require("node:assert/strict");

async function selectCatalogueSource(page, id, packId) {
  const trigger = page.locator("#" + id).filter({ visible: true });
  await trigger.click();
  const panel = page.locator("#" + id + "-panel").filter({ visible: true });
  const source = panel.getByRole("group", { name: "来源", exact: true });
  const option = source.locator(
    `[data-planning-option=${JSON.stringify(packId)}]`,
  );
  await option.click();
  assert.equal(await option.getAttribute("aria-pressed"), "true");
  await panel.getByText("应用", { exact: true }).click();
  await panel.waitFor({ state: "hidden" });
}

module.exports = { selectCatalogueSource };
