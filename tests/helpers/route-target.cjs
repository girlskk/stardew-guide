// Public navigation and internal page ownership are explicit test contracts.
"use strict";
const assert = require("node:assert/strict");
function routeTarget(hash) {
  const [domain, view, rawSeason] = hash
    .split("?")[0]
    .replace(/^#\//, "")
    .split("/");
  const season = ["spring", "summer", "fall", "winter", "all"].includes(
    rawSeason,
  )
    ? rawSeason
    : "spring";
  assert(
    ["crops", "processing", "fish", "animals", "cooking"].includes(domain),
    "A current public module route is required: " + hash,
  );
  const kind =
    domain === "crops"
      ? "planting"
      : domain === "processing"
        ? view === "animals"
          ? "animals"
          : view === "fish"
            ? "fish"
            : "processing"
        : domain;
  const pageView =
    domain === "processing"
      ? view === "info"
        ? "info"
        : view === "animals"
          ? "catalogue"
          : view === "fish"
            ? "processing"
            : view === "devices"
              ? "devices"
              : "processing"
      : view;
  return {
    hash,
    domain,
    view,
    kind,
    pageView,
    season,
    seasonal: ["planting", "processing"].includes(kind),
  };
}
async function settledRoute(page, { timeout = 90000 } = {}) {
  const target = routeTarget(await page.evaluate(() => location.hash));
  await page.waitForFunction(
    (expected) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow?.GuidePage;
      if (
        location.hash !== expected.hash ||
        !document.getElementById("app-loading")?.hidden ||
        !document.getElementById("app-home")?.hidden ||
        host?.contentDocument?.documentElement.dataset.appKind !==
          expected.kind ||
        !api?.isActive()
      ) {
        return false;
      }
      const context = api.current().context;
      const entity = window.GuidePageContext.entityFromHash(
        location.hash,
        expected.domain,
        expected.view,
      );
      return (
        context.view === expected.pageView &&
        (!expected.seasonal || context.season === expected.season) &&
        JSON.stringify(context.entity || null) ===
          JSON.stringify(entity || null)
      );
    },
    target,
    { timeout },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    const frame = await host.contentFrame();
    assert(frame);
    await frame
      .locator("body")
      .evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
    return frame;
  } finally {
    await host.dispose();
  }
}
module.exports = { routeTarget, settledRoute };
