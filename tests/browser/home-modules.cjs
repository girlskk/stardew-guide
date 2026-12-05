// Actual generated single-file handbook in desktop Windows Chrome.
// Normal cases use unmodified product bytes; explicit protocol faults are identified.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      [
        "candidate",
        "build-root",
        "output",
        "temp",
        "playwright",
        "chrome",
        "profiles",
        "protocols",
        "presentations",
        "visual-output",
        "retry-only",
      ].includes(key) &&
      process.argv[i + 1] &&
      !args[key],
    "Explicit unique --name value required",
  );
  args[key] = process.argv[i + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
const presentations = (args.presentations || "desktop").split(",");
for (const value of profiles) {
  assert(["vanilla", "modded", "modded_susan"].includes(value));
}
for (const value of protocols) {
  assert(["file", "http"].includes(value));
}
for (const value of presentations) {
  assert(["desktop"].includes(value));
}
const domains = [
  "catalogue",
  "crops",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
];
const kinds = [
  "planting",
  "processing",
  "animals",
  "fish",
  "cooking",
  "combat",
];
const routes = {
  catalogue: "#/catalogue/all",
  crops: "#/crops/planting/spring",
  processing: "#/processing/devices",
  fish: "#/fish/prices",
  animals: "#/animals/farming",
  cooking: "#/cooking/catalogue",
  combat: "#/combat/equipment/melee",
};
assert(args["retry-only"] === undefined || args["retry-only"] === "true");
const retryOnly = args["retry-only"] === "true";
const scope =
  "Actual same-batch index. " +
  (retryOnly
    ? "Verify source, version, kind and late-ready rejection, entry into an " +
      "available related route and recovery from an actual child frame " +
      "failure."
    : "Observe seven public entries and six current provider documents, " +
      "including explicit protocol faults and bootstrap recovery.") +
  " No source overlays, fake loading delays, hardware claims or performance budget.";
const previousOutput = fs.existsSync(path.resolve(args.output))
  ? JSON.parse(fs.readFileSync(path.resolve(args.output), "utf8"))
  : null;
const previousAttempts = previousOutput?.previousAttempts || [];
if (
  previousOutput?.artifact?.path === candidate &&
  previousOutput.checks?.some((check) => check.status === "failed")
) {
  const failures = previousOutput.checks.filter(
    (check) => check.status === "failed",
  );
  previousAttempts.push({
    startedAt: previousOutput.startedAt,
    finishedAt: previousOutput.finishedAt || null,
    status: previousOutput.finishedAt ? previousOutput.status : "stoppedEarly",
    artifact: previousOutput.artifact,
    chromeVersion: previousOutput.environment.chromeVersion,
    selection: previousOutput.selection,
    counts: {
      completedChecks: previousOutput.checks.length,
      passed: previousOutput.checks.filter((check) => check.status === "passed")
        .length,
      failed: failures.length,
      pageErrors: previousOutput.pageErrors.length,
      consoleErrors: previousOutput.consoleErrors.length,
      failedRequests: previousOutput.failedRequests.length,
    },
    interruptedCheck: previousOutput.finishedAt ? null : previousOutput.running,
    failures: failures.map((check) => ({
      protocol: check.protocol,
      presentation: check.presentation,
      profile: check.profile,
      id: check.id,
      error: check.error.split("\n")[0],
      actualCards: check.diagnostic?.cards.length ?? null,
      readyCards:
        check.diagnostic?.cards.filter(
          (card) => card.state === "ready" && !card.disabled,
        ).length ?? null,
    })),
  });
}
const report = {
  schemaVersion: 1,
  batch: "module-home",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: path.resolve(args["build-root"]),
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    desktop: {
      viewport: {
        width: 1440,
        height: 960,
      },
    },
  },
  scope,
  selection: {
    profiles,
    protocols,
    presentations,
    retryOnly,
  },
  previousAttempts,
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
fs.mkdirSync(path.dirname(path.resolve(args.output)), {
  recursive: true,
});
fs.mkdirSync(path.resolve(args.temp), {
  recursive: true,
});
const save = () =>
  fs.writeFileSync(
    path.resolve(args.output),
    JSON.stringify(report, null, 2) + "\n",
  );
const paint = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function clickEntry(page, selector) {
  const target = page.locator(selector);
  await target.click();
}
async function home(page) {
  await page.locator("#app-home").waitFor({
    state: "visible",
  });
  await page.waitForFunction(
    () =>
      document.getElementById("app-loading").hidden &&
      document.querySelectorAll("#app-content iframe:not([hidden])").length ===
        0,
  );
}
async function allReady(page) {
  await home(page);
  await page.waitForFunction(
    (expected) => {
      const cards = [...document.querySelectorAll("[data-home-domain]")];
      return (
        cards.length === expected.length &&
        expected.every((domain) =>
          cards.some((node) => node.dataset.homeDomain === domain),
        ) &&
        cards.every(
          (node) => node.dataset.loadState === "ready" && !node.disabled,
        )
      );
    },
    domains,
    {
      timeout: 90000,
    },
  );
  await paint(page);
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const parts = location.hash.split("?")[0].replace(/^#\//, "").split("/");
      const kind =
        parts[0] === "crops"
          ? "planting"
          : parts[0] === "processing"
            ? parts[1] === "animals"
              ? "animals"
              : parts[1] === "fish"
                ? "fish"
                : "processing"
            : parts[0];
      const view =
        parts[0] === "processing"
          ? parts[1] === "info"
            ? "info"
            : parts[1] === "animals"
              ? "catalogue"
              : parts[1] === "devices"
                ? "devices"
                : "processing"
          : parts[1];
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      return (
        document.getElementById("app-home").hidden &&
        document.getElementById("app-loading").hidden &&
        frame?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === view &&
        (parts[0] !== "combat" ||
          api.current().context.category === parts[2]) &&
        frame.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    null,
    {
      timeout: 90000,
    },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await host.contentFrame();
  await host.dispose();
  await paint(frame);
  return frame;
}
async function back(page) {
  await clickEntry(page, "#app-home-link");
  await home(page);
}
async function homeSnapshot(page) {
  return page.evaluate(() => ({
    hash: location.hash,
    title: document.title,
    progress: {
      role: document.getElementById("app-home-progress").getAttribute("role"),
      text: document.getElementById("app-home-progress").textContent,
    },
    cards: [...document.querySelectorAll("[data-home-domain]")].map((node) => ({
      domain: node.dataset.homeDomain,
      state: node.dataset.loadState,
      disabled: node.disabled,
      status: node.querySelector("[data-home-status]").textContent,
      image: node.querySelector("img")
        ? {
            kind: "native-png",
            src: node.querySelector("img").src,
            width: node.querySelector("img").naturalWidth,
            height: node.querySelector("img").naturalHeight,
          }
        : {
            kind: "code-svg",
            viewBox: node
              .querySelector("svg.app-catalogue-icon")
              ?.getAttribute("viewBox"),
            paths: node.querySelectorAll("svg.app-catalogue-icon path").length,
          },
    })),
    frames: [...document.querySelectorAll("#app-content iframe")].map(
      (frame) => ({
        id: frame.id,
        kind: frame.dataset.guideFrameKind,
        hidden: frame.hidden,
        phase: frame.contentWindow.GuidePageStartup?.current().phase,
        active: frame.contentWindow.GuidePage?.isActive(),
        context: frame.contentWindow.GuidePage?.current()?.context,
      }),
    ),
    overflow: {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
    },
    trace: window.__homeObservation.states,
    receipts: window.__homeObservation.receipts,
  }));
}
async function coldAndReturn(page) {
  await home(page);
  await page.waitForFunction(
    () =>
      document.querySelector('[data-home-domain="crops"]').dataset.loadState ===
      "ready",
    null,
    {
      timeout: 90000,
    },
  );
  await clickEntry(page, '[data-home-domain="crops"]');
  const crop = await settled(page);
  assert.equal(page.url().split("#")[1], routes.crops.slice(1));
  await back(page);
  await allReady(page);
  const initial = await homeSnapshot(page);
  assert.deepEqual(
    initial.cards.map((row) => row.domain),
    domains,
  );
  assert.equal(initial.progress.role, "status");
  assert(initial.progress.text.trim());
  assert.equal(initial.frames.length, kinds.length);
  for (const card of initial.cards) {
    assert.equal(card.state, "ready");
    assert.equal(card.disabled, false);
    assert(card.status.trim());
    if (card.domain === "catalogue") {
      assert.equal(card.image.kind, "code-svg");
      assert.equal(card.image.viewBox, "0 0 32 32");
      assert.equal(card.image.paths, 2);
    } else {
      assert.equal(card.image.kind, "native-png");
      assert(card.image.src.startsWith("data:image/png;base64,"));
      assert.equal(card.image.width, 16, "Native icon width");
      assert.equal(
        card.image.height,
        card.domain === "processing" ? 32 : 16,
        "All six original PNG geometries remain unchanged",
      );
    }
  }
  for (const frame of initial.frames) {
    assert(frame.hidden);
    assert.equal(frame.phase, "ready");
    assert.equal(
      frame.active,
      false,
      "Preloaded and returned pages remain inactive on home",
    );
  }
  assert(
    initial.overflow.document <= initial.overflow.viewport + 1,
    "Home fits the declared viewport",
  );
  const firstReady = new Map();
  for (const record of initial.trace) {
    for (const card of record.cards) {
      assert(["waiting", "loading", "ready", "error"].includes(card.state));
      if (card.state === "waiting" || card.state === "loading") {
        assert(!card.disabled);
      }
      if (card.state === "ready" && !firstReady.has(card.domain)) {
        firstReady.set(card.domain, record);
      }
    }
  }
  assert.equal(
    firstReady.size,
    domains.length,
    "The observer sees each module become ready",
  );
  const receipts = initial.receipts.filter(
    (row) =>
      row.type === "stardew-ready" &&
      row.protocolVersion === 1 &&
      row.sourceKind === row.kind,
  );
  assert.deepEqual(
    [...new Set(receipts.map((row) => row.kind))],
    kinds,
    "Sequential preload uses the declared six-page order",
  );
  const cropReady = firstReady.get("crops");
  assert(
    cropReady.received.includes("planting"),
    "The planting page readies crops independently",
  );
  const processingReady = firstReady.get("processing");
  assert(
    processingReady.received.includes("processing") &&
      processingReady.received.includes("animals") &&
      processingReady.received.includes("fish"),
    "All three owner catalogues precede processing readiness",
  );
  assert(firstReady.get("animals").received.includes("animals"));
  assert.equal(
    receipts.filter((row) => row.kind === "animals").length,
    1,
    "Processing and animal modules share a single animal startup",
  );
  const icons = await page.locator("[data-domain]").evaluateAll((nodes) =>
    nodes.map((node) => ({
      domain: node.dataset.domain,
      src: node.querySelector("img")?.src,
      svg: node
        .querySelector("svg.app-catalogue-icon")
        ?.getAttribute("viewBox"),
      label: node.getAttribute("aria-label") || node.getAttribute("title"),
    })),
  );
  assert.deepEqual(
    icons.map((row) => row.domain),
    domains,
  );
  for (const icon of icons) {
    assert(icon.label);
    if (icon.domain === "catalogue") {
      assert.equal(icon.svg, "0 0 32 32");
    } else {
      assert.equal(
        icon.src,
        initial.cards.find((card) => card.domain === icon.domain).image.src,
        "All six home/navigation native images stay equal",
      );
    }
  }
  const returned = [];
  for (const domain of domains) {
    await clickEntry(page, '[data-home-domain="' + domain + '"]');
    if (domain === "catalogue") {
      await page.waitForFunction(
        () =>
          !document.getElementById("app-catalogue").hidden &&
          window.GuideCatalogueService?.current()?.catalogue.rows.length > 0 &&
          document.querySelector("#catalogue-table tbody tr"),
        null,
        {
          timeout: 90000,
        },
      );
      assert.equal(
        await page.locator("#app-content iframe:not([hidden])").count(),
        0,
        "The catalogue is local, never a seventh iframe",
      );
      returned.push({
        domain,
        kind: "local-catalogue",
      });
    } else {
      const frame = await settled(page);
      returned.push({
        domain,
        kind: await frame.evaluate(
          () => document.documentElement.dataset.appKind,
        ),
      });
      if (domain === "crops") {
        assert.equal(
          frame,
          crop,
          "Home entry reuses the already initialized crop document",
        );
      }
    }
    assert.equal(page.url().split("#")[1], routes[domain].slice(1));
    await back(page);
  }
  const stable = await homeSnapshot(page);
  assert.equal(stable.frames.length, kinds.length);
  assert(stable.frames.every((frame) => frame.hidden && !frame.active));
  return {
    progress: initial.progress,
    icons: initial.cards.map(({ domain, image }) => ({
      domain,
      width: image.width,
      height: image.height,
    })),
    readyOrder: [...firstReady.keys()],
    readyMessages: receipts.map((row) => row.kind),
    returned,
    hiddenInactiveFrames: stable.frames.map(({ kind, phase, active }) => ({
      kind,
      phase,
      active,
    })),
    overflow: initial.overflow,
  };
}
async function moduleEntry(page, domain, view) {
  await clickEntry(page, '[data-domain="' + domain + '"]');
  const label = {
    animals: {
      farming: "饲养收益",
      products: "产物加工",
    },
  }[domain]?.[view];
  assert(label, "Declared desktop animal view");
  await page
    .locator("#app-tabs")
    .getByRole("button", {
      name: label,
      exact: true,
    })
    .click();
}
async function sharedAnimalEntry(page) {
  await allReady(page);
  await clickEntry(page, '[data-home-domain="animals"]');
  let animal = await settled(page);
  const initial = await animal.evaluate(() => {
    window.__sharedAnimalIdentity = {
      api: window.GuidePage,
      table: document.getElementById("animal-table"),
      startup: window.GuidePageStartup,
    };
    return window.GuidePage.current().preferences;
  });
  await animal.locator("#animal-search").fill("鸡");
  const farmingState = await animal.evaluate(
    () => window.GuidePage.current().preferences,
  );
  await moduleEntry(page, "animals", "products");
  const products = await settled(page);
  assert.equal(
    products,
    animal,
    "Animal farming and product processing reuse one actual frame",
  );
  assert.equal(
    await products.evaluate(
      () =>
        window.GuidePage === window.__sharedAnimalIdentity.api &&
        window.GuidePageStartup === window.__sharedAnimalIdentity.startup,
    ),
    true,
  );
  assert.deepEqual(
    await products.evaluate(() => window.GuidePage.current().preferences),
    farmingState,
  );
  const transitions = [];
  for (let index = 0; index < 3; index++) {
    const before = await products.evaluate(
      () => window.GuidePage.current().revision,
    );
    await products
      .locator("#product-search")
      .fill("__no_product_" + index + "__");
    assert.equal(
      (await products.evaluate(() => window.GuidePage.current())).revision,
      before + 1,
      "One real input commits once after cross-module navigation",
    );
    assert.equal(
      await products.locator("#product-table tbody tr:visible").count(),
      0,
    );
    await products.locator("#product-search").fill("");
    assert(
      (await products.locator("#product-table tbody tr:visible").count()) > 0,
      "Clearing the product query restores the catalogue",
    );
    const preserved = await products.evaluate(
      () => window.GuidePage.current().preferences,
    );
    await moduleEntry(page, "animals", "farming");
    animal = await settled(page);
    assert.equal(animal, products);
    assert.equal(await animal.locator("#animal-search").inputValue(), "鸡");
    assert.deepEqual(
      await animal.evaluate(() => window.GuidePage.current().preferences),
      preserved,
    );
    await moduleEntry(page, "animals", "products");
    assert.equal(await settled(page), products);
    assert.equal(
      (await products.evaluate(() => window.GuidePage.current())).context.view,
      "products",
    );
    const revision = await products.evaluate(
      () => window.GuidePage.current().revision,
    );
    const coalPrice = await page.evaluate(
      () => window.GuideConditionRuntime.current().assumptions.coalPrice,
    );
    await page.evaluate((value) => {
      const R = window.GuideConditionRuntime;
      const C = window.GuideConditions;
      R.update(C.selectAssumption(R.selection(), "coalPrice", value + 1));
    }, coalPrice);
    await products.waitForFunction(
      (value) =>
        window.GuidePage.current().conditions.assumptions.coalPrice === value,
      coalPrice + 1,
    );
    await paint(products);
    assert.equal(
      (await products.evaluate(() => window.GuidePage.current())).revision,
      revision + 1,
      "One global change causes one lifecycle revision in the reused document",
    );
    transitions.push({
      iteration: index + 1,
      sameFrame: true,
      singleInputCommit: true,
      singleConditionRevision: true,
    });
  }
  const beforeEntity = await products.evaluate(
    () => window.GuidePage.current().preferences,
  );
  const hash = "#/animals/products?entity=product&id=184";
  await page.evaluate((hash) => (location.hash = hash), hash);
  assert.equal(await settled(page), products);
  assert.equal(
    await products
      .locator("#animal-entity-status")
      .getAttribute("data-item-id"),
    "184",
  );
  assert.equal(
    await products.locator("#animal-entity-status a").getAttribute("href"),
    "#/animals/products",
  );
  await clickEntry(products, "#animal-entity-status a");
  await page.waitForFunction(() => location.hash === "#/animals/products");
  assert.equal(await settled(page), products);
  assert(await products.locator("#animal-entity-status").isHidden());
  assert.equal(
    (await products.evaluate(() => window.GuidePage.current())).context.entity,
    null,
  );
  assert.deepEqual(
    await products.evaluate(() => window.GuidePage.current().preferences),
    beforeEntity,
  );
  const identity = await products.evaluate(() => ({
    sameApi: window.GuidePage === window.__sharedAnimalIdentity.api,
    sameTable:
      document.getElementById("animal-table") ===
      window.__sharedAnimalIdentity.table,
    sameStartup:
      window.GuidePageStartup === window.__sharedAnimalIdentity.startup,
    storageKey: window.GuidePage.storageKey,
  }));
  assert(identity.sameApi && identity.sameTable && identity.sameStartup);
  await products.evaluate(
    (initial) => window.GuidePage.change(initial),
    initial,
  );
  await back(page);
  await allReady(page);
  return {
    transitions,
    ...identity,
    productQueryCleared: true,
    nativeProductRoute: hash,
    nativeProductTargetCleared: true,
    unchangedPreferencesAfterTarget: true,
  };
}
async function conditions(page) {
  const before = await page.evaluate(() =>
    window.GuideConditionRuntime.current(),
  );
  await page.evaluate(() => {
    const R = window.GuideConditionRuntime;
    const C = window.GuideConditions;
    R.update(C.selectAssumption(R.selection(), "coalPrice", 37));
  });
  await home(page);
  const hidden = await homeSnapshot(page);
  assert(
    hidden.frames.every((frame) => frame.hidden && !frame.active),
    "Conditions on home do not activate any domain",
  );
  await clickEntry(page, '[data-home-domain="fish"]');
  const frame = await settled(page);
  const current = await frame.evaluate(
    () => window.GuidePage.current().conditions,
  );
  assert.equal(current.assumptions.coalPrice, 37);
  assert(current.revision > before.revision);
  await back(page);
  // Explicit current-runtime updates exercise the same event owner used by the settings UI.
  await page.evaluate(() => {
    const R = window.GuideConditionRuntime;
    const C = window.GuideConditions;
    R.update(C.selectEvent(R.selection(), "susan", !R.current().events.susan));
  });
  await allReady(page);
  const after = await page.evaluate(() =>
    window.GuideConditionRuntime.current(),
  );
  const selection = await page.evaluate(() => ({
    selected: window.GuideConditionRuntime.selection().events.susan,
    packs: JSON.parse(localStorage.getItem("stardew-guide-environment-v3"))
      .contentPacks,
  }));
  const switched = await homeSnapshot(page);
  assert.equal(selection.selected, !before.events.susan);
  assert.equal(
    after.events.susan,
    selection.packs.includes("SVE") ? !before.events.susan : false,
    "An inapplicable Susan event stays selectable but has no vanilla effect",
  );
  assert(switched.frames.every((frame) => frame.hidden && !frame.active));
  await clickEntry(page, '[data-home-domain="cooking"]');
  const cooking = await settled(page);
  assert.equal(
    (await cooking.evaluate(() => window.GuidePage.current().conditions)).events
      .susan,
    after.events.susan,
  );
  await back(page);
  return {
    updatedCoalPrice: current.assumptions.coalPrice,
    currentRevision: current.revision,
    susanBefore: before.events.susan,
    susanAfter: after.events.susan,
    homeRemainedInactive: true,
  };
}
async function sourceAndRetry(page) {
  await allReady(page);
  const fishHost = await page
    .locator('#app-content iframe[data-guide-frame-kind="fish"]')
    .evaluateAll((nodes) => {
      const packs = JSON.parse(
        localStorage.getItem("stardew-guide-environment-v3"),
      ).contentPacks;
      const profile = !packs.length ? "vanilla" : "modded";
      return nodes
        .filter((node) => node.id === "frame-" + profile + "-fish")
        .map((node) => node.id);
    });
  assert.equal(fishHost.length, 1);
  const handle = await page.locator("#" + fishHost[0]).elementHandle();
  const fish = await handle.contentFrame();
  const state = () =>
    page.locator('[data-home-domain="fish"]').getAttribute("data-load-state");
  await page.evaluate(() =>
    window.postMessage(
      {
        type: "stardew-bootstrap-error",
        protocolVersion: 1,
        kind: "fish",
      },
      "*",
    ),
  );
  await fish.evaluate(() => {
    parent.postMessage(
      {
        type: "stardew-bootstrap-error",
        protocolVersion: 2,
        kind: "fish",
      },
      "*",
    );
    parent.postMessage(
      {
        type: "stardew-bootstrap-error",
        protocolVersion: 1,
        kind: "animals",
      },
      "*",
    );
  });
  await paint(page);
  assert.equal(
    await state(),
    "ready",
    "Wrong source, version and kind cannot reject a home module",
  );
  await fish.evaluate(() =>
    parent.postMessage(
      {
        type: "stardew-bootstrap-error",
        protocolVersion: 1,
        kind: "fish",
      },
      "*",
    ),
  );
  await page.waitForFunction(
    () =>
      document.querySelector('[data-home-domain="fish"]').dataset.loadState ===
      "error",
  );
  assert(await page.locator('[data-home-domain="fish"]').isEnabled());
  const processing = page.locator('[data-home-domain="processing"]');
  assert.equal(
    await processing.locator("[data-home-status]").textContent(),
    "部分资料加载失败 · 点击进入",
  );
  assert.equal(
    await page
      .locator('[data-home-domain="fish"] [data-home-status]')
      .textContent(),
    "加载失败 · 点击重试",
  );
  await clickEntry(page, '[data-home-domain="processing"]');
  await settled(page);
  assert.equal(page.url().split("#")[1], routes.processing.slice(1));
  await back(page);
  assert.equal(
    await state(),
    "error",
    "Opening the available processing target does not retry the failed fish child",
  );
  await fish.evaluate(() =>
    parent.postMessage(
      {
        type: "stardew-ready",
        protocolVersion: 1,
        kind: "fish",
      },
      "*",
    ),
  );
  await paint(page);
  assert.equal(
    await state(),
    "error",
    "Late ready from the rejected instance remains rejected",
  );
  await clickEntry(page, '[data-home-domain="fish"]');
  const retried = await settled(page);
  assert.equal(
    await handle.evaluate((node) => node.isConnected),
    false,
    "Retry replaces and detaches the failed document",
  );
  await handle.dispose();
  assert.notEqual(retried, fish);
  await back(page);
  await allReady(page);
  assert.equal(await state(), "ready");
  return {
    fault:
      "Explicit protocol messages from an actual child source, no product source mutation",
    wrongSourceRejected: true,
    wrongVersionRejected: true,
    wrongKindRejected: true,
    lateReadyRejected: true,
    freshFrameRetry: true,
    homeReadyRestored: true,
    relatedFailureAllowsAvailableTarget: true,
  };
}
async function deepLink(page, url) {
  await page.goto(url + "#/processing/crops/winter", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.reload({
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  const frame = await settled(page);
  assert.equal(
    await frame.evaluate(() => window.GuidePage.current().context.season),
    "winter",
  );
  assert.equal(
    await page.locator("#app-content iframe").count(),
    1,
    "A legal direct module route does not start the home preload queue",
  );
  return {
    route: "#/processing/crops/winter",
    activeKind: "processing",
    frames: 1,
  };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    ...report.environment[identity.presentation],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: profile === "vanilla" ? [] : packs,
        }),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions: {},
          events: {
            susan: profile === "modded_susan",
          },
          assumptions: {
            coalPrice: 250,
            hayPrice: 50,
            dailyLuck: 0,
          },
        }),
      );
      const observation = (window.__homeObservation = {
        states: [],
        receipts: [],
      });
      const received = new Set();
      let prior = "";
      const scan = () => {
        const cards = [...document.querySelectorAll("[data-home-domain]")].map(
          (node) => ({
            domain: node.dataset.homeDomain,
            state: node.dataset.loadState,
            disabled: node.disabled,
          }),
        );
        if (!cards.length) {
          return;
        }
        const value = JSON.stringify(cards);
        if (value !== prior) {
          prior = value;
          observation.states.push({
            hash: location.hash,
            cards,
            received: [...received],
          });
        }
      };
      window.addEventListener("message", (event) => {
        if (
          !["stardew-ready", "stardew-bootstrap-error"].includes(
            event.data?.type,
          )
        ) {
          return;
        }
        const source = [
          ...document.querySelectorAll("#app-content iframe"),
        ].find((frame) => frame.contentWindow === event.source);
        observation.receipts.push({
          type: event.data.type,
          protocolVersion: event.data.protocolVersion,
          kind: event.data.kind,
          sourceKind: source?.dataset.guideFrameKind || null,
          frameId: source?.id || null,
        });
        if (
          source &&
          event.data.type === "stardew-ready" &&
          event.data.protocolVersion === 1 &&
          event.data.kind === source.dataset.guideFrameKind
        ) {
          received.add(event.data.kind);
        }
      });
      new MutationObserver(scan).observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-load-state", "disabled"],
      });
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  const check = async (id, action) => {
    report.running = {
      ...identity,
      id,
    };
    save();
    try {
      report.checks.push({
        ...identity,
        id,
        status: "passed",
        evidence: await action(),
      });
    } catch (error) {
      const result = {
        ...identity,
        id,
        status: "failed",
        error: error.stack,
      };
      try {
        result.diagnostic = await homeSnapshot(page);
      } catch (diagnosticError) {
        result.diagnosticError = diagnosticError.message;
      }
      report.checks.push(result);
      throw error;
    } finally {
      save();
    }
  };
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    if (retryOnly) {
      await check("source-error-and-retry", () => sourceAndRetry(page));
      return;
    }
    await check("cold-progress-and-return", () => coldAndReturn(page));
    if (
      args["visual-output"] &&
      identity.protocol === "file" &&
      identity.profile === "vanilla"
    ) {
      const folder = path.resolve(args["visual-output"]);
      fs.mkdirSync(folder, {
        recursive: true,
      });
      const filename = path.join(
        folder,
        "home-" + identity.presentation + ".png",
      );
      await page.screenshot({
        path: filename,
        fullPage: true,
      });
      (report.visualFrames ??= []).push({
        ...identity,
        path: filename,
      });
    }
    await check("shared-animal-processing", () => sharedAnimalEntry(page));
    await check("home-global-conditions", () => conditions(page));
    await check("source-error-and-retry", () => sourceAndRetry(page));
    await check("legal-deep-link", () => deepLink(page, url));
    await page.evaluate(() => {
      location.hash = "#/home";
    });
    await check("explicit-home-route", async () => {
      await allReady(page);
      return {
        hash: "#/home",
        readyModules: domains.length,
      };
    });
  } catch (error) {
    if (
      !report.checks.some(
        (check) =>
          check.protocol === identity.protocol &&
          check.profile === identity.profile &&
          check.presentation === identity.presentation &&
          check.status === "failed",
      )
    ) {
      report.checks.push({
        ...identity,
        id: "initialization",
        status: "failed",
        error: error.stack,
      });
    }
    console.error(
      JSON.stringify({
        ...identity,
        error: error.message,
      }),
    );
  } finally {
    await context.close();
    save();
  }
}
async function main() {
  const server = http.createServer((request, response) => {
    if (request.url === "/index.html") {
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-length": bytes.length,
      });
      response.end(bytes);
    } else {
      response.writeHead(request.url === "/favicon.ico" ? 204 : 404);
      response.end();
    }
  });
  const port = await listenHttp(server);
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + port + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: path.resolve(args.temp),
        TMP: path.resolve(args.temp),
      },
      args: ["--force-device-scale-factor=1"],
    });
    report.environment.chromeVersion = browser.version();
    for (const protocol of protocols) {
      for (const presentation of presentations) {
        for (const profile of profiles) {
          await scenario(browser, urls[protocol], {
            protocol,
            presentation,
            profile,
          });
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  delete report.running;
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) => key !== "passed" && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      output: path.resolve(args.output),
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
