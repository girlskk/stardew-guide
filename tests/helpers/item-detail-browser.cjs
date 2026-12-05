"use strict";
const assert = require("node:assert/strict");
const { press } = require("./table-settings.cjs");
const page = (surface) =>
  typeof surface.page === "function" ? surface.page() : surface;
const modal = (surface) => page(surface).locator("#item-detail-dialog");
const section = (surface, id) =>
  modal(surface).locator("[data-item-section=" + JSON.stringify(id) + "]");
async function ready(surface, id, variantId) {
  await page(surface).waitForFunction(
    ({ id, variantId }) => {
      const modal = document.getElementById("item-detail-dialog");
      return (
        modal?.open &&
        modal.dataset.itemId === id &&
        (variantId === undefined || modal.dataset.variantId === variantId) &&
        document
          .getElementById("item-detail-title")
          .textContent.endsWith(" · 物品详情")
      );
    },
    { id, variantId },
    { timeout: 120000 },
  );
  assert.equal(await modal(surface).getAttribute("data-item-id"), id);
  return modal(surface);
}
async function close(surface) {
  await press(modal(surface).locator("[data-item-detail-close]"));
  await modal(surface).waitFor({ state: "hidden" });
}
async function back(surface, id) {
  await modal(surface).locator("[data-item-detail-back]").click();
  return ready(surface, id);
}
module.exports = { page, modal, section, ready, close, back };
