/* 使用开发者工具操作已交付的微信图鉴和设置。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const { parseArgs } = require("node:util");

const {
  currentWeappDirectory,
  readWeappBuildId,
  weappTemporaryDirectory,
} = require("../../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../../..");
const base = path.join(root, ".build/mobile");
const {
  values: { "weapp-temp-build": temporaryId },
  positionals: [endpoint, suite, only],
} = parseArgs({
  options: { "weapp-temp-build": { type: "string" } },
  allowPositionals: true,
});
const directory = temporaryId
  ? weappTemporaryDirectory(root, temporaryId)
  : currentWeappDirectory(root);
const artifactBuildId = readWeappBuildId(directory);
if (temporaryId) {
  assert.equal(artifactBuildId, temporaryId);
}
const artifact = path.join(directory, "app.json");
const receiptDirectory = temporaryId
  ? path.join(base, "weapp/validation", temporaryId)
  : path.join(base, "weapp/validation");
const key = "stardew-mobile-preferences-v19";
const sdk = require(
  path.join(
    root,
    ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
  ),
);
assert.match(endpoint ?? "", /^ws:\/\/127\.0\.0\.1:\d+$/);
assert(
  [
    "shell",
    "catalogue-growing",
    "catalogue-equipment",
    "catalogue-cooking-monsters",
    "catalogue-filters",
    "planning-inputs",
  ].includes(suite),
);

const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  artifact: path.relative(root, artifact).split(path.sep).join("/"),
  artifactBuildId,
  artifactModifiedAt: fs.statSync(artifact).mtime.toISOString(),
  suite,
  ...(only && { selection: only }),
  checks: [],
  runtimeErrors: [],
  windowListenerWarnings: [],
};
const routes = new Set();
const selection = only && new RegExp(only, "i");
const match = (label, value) =>
  label instanceof RegExp ? label.test(value ?? "") : label === value;
const data = (name) =>
  JSON.parse(
    fs.readFileSync(
      path.join(base, "inputs/current/data", `${name}.json`),
      "utf8",
    ),
  );
const routePath = (route) => route.split("?")[0].replace(/^\//, "");

async function settle(label, read) {
  const deadline = Date.now() + 8500;
  do {
    try {
      const value = await read();
      if (value) {
        return value;
      }
    } catch (error) {
      if (
        !/getPageMetaByWebviewId|page node not found|page is not on top of page stack/.test(
          String(error),
        )
      ) {
        throw error;
      }
    }
    await pause(150);
  } while (Date.now() < deadline);
  throw Error(`DevTools did not settle: ${label}`);
}

async function text(page) {
  if (page?.path) {
    routes.add(routePath(page.path));
  }
  const screen = await page.$("view[class*=mobile-module__page]");
  if (screen) {
    return (await screen.text()) ?? "";
  }
  const nodes = (await page.$$("text")).slice(0, 80);
  return (await Promise.all(nodes.map((node) => node.text()))).join("\n");
}

async function button(page, label) {
  const nodes = await page.$$("button");
  for (const node of nodes) {
    if (match(label, (await node.text())?.trim())) {
      return node;
    }
  }
  return null;
}

async function tap(page, label) {
  const target = await settle(`button ${label}`, () => button(page, label));
  await target.tap();
  return target;
}

async function find(page, selector) {
  if (page?.path) {
    routes.add(routePath(page.path));
  }
  return settle(`${page.path} ${selector}`, () => page.$(selector));
}

async function search(page, value) {
  const input = await find(page, "input");
  await input.input(value);
  return input;
}

async function choose(page, label, option) {
  const choice = await settle(`picker ${label} > ${option}`, async () => {
    const candidates = [];
    for (const picker of await page.$$("picker")) {
      const range = (await picker.attribute("range"))?.split(",") ?? [];
      const index = range.findIndex((item) => match(option, item));
      if (index < 0) {
        continue;
      }
      const candidate = { picker, index, range };
      if (!label) {
        return candidate;
      }
      const view = await picker.$("view[aria-label]");
      const aria = view && (await view.attribute("aria-label"));
      if (match(label, aria) || match(label, await picker.text())) {
        return candidate;
      }
      candidates.push(candidate);
    }
    return candidates.length === 1 ? candidates[0] : null;
  });
  await choice.picker.trigger("change", { value: String(choice.index) });
  return choice.range;
}

async function run() {
  const app = await sdk.connect({ wsEndpoint: endpoint });
  app.on("exception", (error) =>
    report.runtimeErrors.push({ type: "exception", error }),
  );
  app.on("console", (event) => {
    const message = JSON.stringify(event);
    if (/listeners of event WindowInfoChanged/i.test(message)) {
      report.windowListenerWarnings.push(event);
    }
    if (
      /failed to load image|渲染层网络层错误|TypeError|ReferenceError|rootCompPath=.*not found|鱼类与钓点资料加载失败/i.test(
        message,
      )
    ) {
      report.runtimeErrors.push({ type: "console", event });
    }
  });
  const simulator = await app.systemInfo();
  report.simulator = Object.fromEntries(
    [
      "model",
      "screenWidth",
      "screenHeight",
      "SDKVersion",
      "version",
      "platform",
    ].map((field) => [field, simulator[field]]),
  );
  const prefs = () =>
    app.evaluate((storageKey) => wx.getStorageSync(storageKey), key);
  async function at(route) {
    return settle(`route ${route}`, async () => {
      const page = await app.currentPage();
      if (!page || routePath(page.path) !== routePath(route)) {
        return null;
      }
      routes.add(routePath(page.path));
      return page;
    });
  }
  async function open(route, expected) {
    const result = await app.callWxMethod("reLaunch", { url: route });
    assert.match(result.errMsg, /:ok$/);
    const page = await at(route);
    if (expected) {
      await settle(`content ${expected} on ${route}`, async () =>
        match(expected, await text(page)),
      );
    }
    return page;
  }
  async function selectMods(ids) {
    const expected = new Set(ids);
    await app.reLaunch("/pages/catalogue/index");
    const home = await at("/pages/catalogue/index");
    await (
      await find(home, "button[class*=settings-module__selectionEntry]")
    ).tap();
    const page = await at("/pages/mods/index");
    const packs = data("catalogue").profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const controls = await settle("Mod switches", async () => {
      const found = await page.$$("switch");
      return found.length === packs.length && found;
    });
    for (const [index, { id }] of packs.entries()) {
      const checked = expected.has(id);
      if ((await prefs())?.selectedMods?.includes(id) === checked) {
        continue;
      }
      await controls[index].tap();
      await settle(
        `persist Mod ${id}`,
        async () => (await prefs())?.selectedMods?.includes(id) === checked,
      );
    }
    assert.deepEqual(
      [...(await prefs()).selectedMods].sort(),
      [...expected].sort(),
    );
    await open("/pages/catalogue/index");
  }
  async function check(name, action) {
    if (
      selection &&
      name !== "Prepare vanilla Mod scope" &&
      !selection.test(name)
    ) {
      return;
    }
    routes.clear();
    const started = Date.now();
    try {
      const evidence = await action();
      report.checks.push({
        name,
        status: "passed",
        routes: [...routes],
        durationMs: Date.now() - started,
        evidence,
      });
      console.log("PASS", name);
    } catch (error) {
      const lastPage = await app.currentPage().catch(() => null);
      const lastText = lastPage ? await text(lastPage).catch(() => "") : "";
      report.checks.push({
        name,
        status: "failed",
        routes: [...routes],
        durationMs: Date.now() - started,
        lastRoute: lastPage?.path,
        lastText: lastText.slice(0, 650),
        error: error.stack || String(error),
      });
      console.log("FAIL", name, error.message);
    }
  }
  try {
    await settle("initial simulator page", async () => {
      const page = await app.currentPage();
      return page?.path && (await text(page)).trim();
    });
    await check("Prepare vanilla Mod scope", () => selectMods([]));
    const helpers = {
      app,
      check,
      at,
      open,
      settle,
      text,
      button,
      tap,
      find,
      search,
      choose,
      data,
      selectMods,
      prefs,
    };
    await require(`./${suite}.cjs`)(helpers);
    if (suite === "planning-inputs") {
      await require("./planning-waters-checks.cjs")(helpers);
    }
  } finally {
    await app.disconnect();
  }
}

run()
  .catch((error) => {
    report.harnessError = error.stack || String(error);
    console.error(error);
  })
  .finally(() => {
    report.completedAt = new Date().toISOString();
    report.status =
      report.harnessError ||
      report.runtimeErrors.length ||
      report.checks.some((check) => check.status === "failed")
        ? "failed"
        : "passed";
    fs.mkdirSync(receiptDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(
        receiptDirectory,
        `mobile-wechat-${suite}${only ? "-followup" : ""}-audit.json`,
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    if (report.status === "failed") {
      process.exitCode = 1;
    }
  });
