// Browser-observation adapter for the navigation measurement, with no CLI or browser launch.
"use strict";
const assert = require("node:assert/strict");
const FRAME_ACCESS_METHOD =
  "page.frames real Frame objects located by read-only " +
  "Frame.evaluate(window.frameElement?.id), cached per page; direct " +
  "Frame.evaluate for two animation frames; cached iframe node marker " +
  "set/read by top-level page.evaluate by ID; no iframe ElementHandle or " +
  "srcdoc preview";
const framesByPage = new WeakMap();
async function frameForId(page, id) {
  let frames = framesByPage.get(page);
  if (!frames) {
    frames = new Map();
    framesByPage.set(page, frames);
  }
  const cached = frames.get(id);
  if (cached && !cached.isDetached()) {
    return cached;
  }
  frames.delete(id);
  for (const frame of page.frames()) {
    if (frame.isDetached()) {
      continue;
    }
    if ((await frame.evaluate(() => window.frameElement?.id)) === id) {
      frames.set(id, frame);
      return frame;
    }
  }
  assert.fail("Ready iframe has no attached Playwright Frame: " + id);
}
async function markCachedFrame(page, id) {
  return page.evaluate((id) => {
    const frame = document.getElementById(id);
    if (!frame) {
      throw new Error("Missing cached iframe: " + id);
    }
    frame.__baselineIdentity = "kept";
    return frame.__baselineIdentity;
  }, id);
}
async function cachedFrameIdentity(page, id) {
  return page.evaluate((id) => {
    const frame = document.getElementById(id);
    if (!frame) {
      throw new Error("Missing cached iframe: " + id);
    }
    return frame.__baselineIdentity;
  }, id);
}
async function twoAnimationFrames(frame) {
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
module.exports = {
  FRAME_ACCESS_METHOD,
  frameForId,
  markCachedFrame,
  cachedFrameIdentity,
  twoAnimationFrames,
};
