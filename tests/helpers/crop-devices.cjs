// Actual native-ID crop device choices through the current public control.
"use strict";
const assert = require("node:assert/strict");
const { press } = require("./table-settings.cjs");
async function selectCropDevices(
  frame,
  ids,
  { season = "spring", picker = null } = {},
) {
  assert(Array.isArray(ids) && new Set(ids).size === ids.length);
  picker =
    picker ||
    frame.locator(
      "#season-" + season + " .season-list .planting-device-picker",
    );
  assert.equal(await picker.count(), 1);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator("[data-device-picker-action=none]"));
  for (const id of ids) {
    const option = picker.locator(
      "[data-device-picker-option][value=" + JSON.stringify(id) + "]",
    );
    assert.equal(
      await option.count(),
      1,
      "The current full method directory offers the explicit native choice " +
        id,
    );
    if (!(await option.isChecked())) {
      await press(option);
    }
  }
  assert.deepEqual(
    await picker
      .locator("[data-device-picker-option]:checked")
      .evaluateAll((nodes) => nodes.map((node) => node.value).sort()),
    ids.slice().sort(),
  );
  await picker.locator(":scope > summary").press("Escape");
  return ids;
}
module.exports = { selectCropDevices };
