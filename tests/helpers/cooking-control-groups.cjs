"use strict";
async function press(locator) {
  await locator.click();
}
async function reset(frame, group) {
  await press(
    frame.locator(
      group === "planning" ? "#cooking-plan-reset" : "#cooking-reset",
    ),
  );
}
async function restoreExclusions(frame) {
  const restore = frame
    .locator("#cooking-pair-exclusions")
    .getByRole("button", { name: "恢复全部", exact: true });
  if (await restore.count()) {
    await press(restore);
  }
}
module.exports = { reset, restoreExclusions, press };
