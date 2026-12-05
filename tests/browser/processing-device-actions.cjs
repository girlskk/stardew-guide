// Actual same-batch documents only. Public application queries supply complete result facts.
// No source overlays or product-function wrappers; retained clicks are explicit release negatives.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const {
  reportHandbookPaths,
  reportPath,
} = require("../helpers/pc-report-path.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  press,
  openSettings,
  closeSettings,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const flag = process.argv[i];
  const key = flag?.slice(2);
  assert(
    flag?.startsWith("--") &&
      [
        "candidate",
        "build-root",
        "output",
        "temp",
        "playwright",
        "chrome",
        "modes",
        "reuse-embedded",
      ].includes(key) &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
    "Explicit unique --name value required",
  );
  args[key] =
    key === "modes" ? process.argv[i + 1] : path.resolve(process.argv[i + 1]);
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
const buildRoot = args["build-root"];
assert(fs.statSync(buildRoot).isDirectory());
const profiles = ["vanilla", "modded"];
const protocols = ["file", "http"];
const bytes = fs.readFileSync(args.candidate);
const book = readHandbook(args.candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(args.playwright);
const modes = (args.modes || "embedded,standalone").split(",");
assert(
  modes.length &&
    new Set(modes).size === modes.length &&
    modes.every((mode) => ["embedded", "standalone"].includes(mode)),
  "Only explicit unique embedded/standalone modes are supported",
);
const reused = [];
if (args["reuse-embedded"]) {
  assert.deepEqual(
    modes,
    ["standalone"],
    "Embedded reuse is only permitted for standalone-only execution",
  );
  const previous = JSON.parse(fs.readFileSync(args["reuse-embedded"], "utf8"));
  assert(
    bytes.equals(fs.readFileSync(previous.artifact.path)),
    "Reused embedded evidence requires exact complete candidate index bytes",
  );
  const entries = previous.checks.filter((check) => check.mode === "embedded");
  assert.equal(entries.length, protocols.length * profiles.length);
  const expected = new Set(
    protocols.flatMap((protocol) =>
      profiles.flatMap((profile) =>
        ["pc"].map((device) => [protocol, profile, device].join("/")),
      ),
    ),
  );
  for (const check of entries) {
    const key = [check.protocol, check.profile, check.device].join("/");
    assert(
      expected.delete(key),
      "Each reused embedded identity is unique and required",
    );
    assert.equal(check.status, "passed");
    assert.deepEqual(check.errors, []);
    assert.deepEqual(check.consoleErrors, []);
    assert.deepEqual(check.failedRequests, []);
    reused.push({
      ...check,
      evidenceOrigin: {
        kind: "reused",
        sourceResult: args["reuse-embedded"],
        startedAt: previous.startedAt,
        artifact: previous.artifact,
        completeCandidateIndexBytesEqual: true,
      },
    });
  }
  assert.equal(expected.size, 0);
}
const standaloneNames = {
  planting: "星露谷Mod收益全表.html",
  processing: "星露谷四季加工优先级.html",
  fish: "星露谷Mod鱼类价格.html",
};
const standaloneReports = new Map(
  profiles.flatMap((profile) =>
    Object.entries(standaloneNames).map(([kind, name]) => {
      const file = reportPath(buildRoot, profile, name);
      return [
        "/reports/" + profile + "/" + kind + ".html",
        {
          file,
          bytes: fs.readFileSync(file),
        },
      ];
    }),
  ),
);
const tableId = "priority-spring-matrix";
const sectionId = "priority-spring";
const columnLabels = {
  "show-selected-devices": "显示已选设备",
  "hide-unused-devices": "隐藏无用设备",
};
const report = {
  schemaVersion: 1,
  batch: "processing-device-actions",
  startedAt: new Date().toISOString(),
  artifact: {
    path: args.candidate,
    bytes: bytes.length,
    buildRoot,
  },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(path.join(args.playwright, "package.json")).version,
    chromeExecutable: args.chrome,
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports: {
      pc: {
        width: 1440,
        height: 900,
      },
    },
  },
  methodology:
    "Selected actual embedded scenarios and standalone processing reports, " +
    "file/HTTP, plus four Mod crop/fish standalone table-settings smokes " +
    "for the shared head dependency. Real UI actions, canonical snapshots " +
    "and storage; independent public ProcessingApplication.create/query on " +
    "actual structured inputs. Used IDs are independently accumulated from " +
    "every returned matrixRows.byDevice, never the " +
    "rendered/selected/viewport rows. Reused evidence retains its original " +
    "run and artifact identity and requires exact entire candidate index " +
    "bytes; it is not newly executed. No source overlays, product " +
    "wrappers, performance or online claim.",
  selection: {
    modes,
    reuseEmbedded: args["reuse-embedded"] || null,
  },
  checks: [],
  reusedChecks: reused,
  status: "running",
};
fs.mkdirSync(args.temp, {
  recursive: true,
});
fs.mkdirSync(path.dirname(args.output), {
  recursive: true,
});
const save = () =>
  fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + "\n");
const selector = (attribute, value) =>
  "[" + attribute + "=" + JSON.stringify(value) + "]";
async function preferences(frame) {
  return frame.evaluate(() => window.GuidePage.current().preferences);
}
async function disk(frame) {
  return frame.evaluate(() =>
    localStorage.getItem(window.GuidePage.storageKey),
  );
}
async function settled(page, kind = "processing") {
  await page.waitForFunction(
    (kind) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading")?.hidden &&
        host?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup?.current().phase === "ready" &&
        (kind !== "processing" || api.current().context.view === "processing")
      );
    },
    kind,
    {
      timeout: 60000,
      polling: 100,
    },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  return {
    host,
    frame: await host.contentFrame(),
  };
}
async function route(page, hash, kind = "processing") {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settled(page, kind);
}
async function projection(frame, { findProbe = false } = {}) {
  const facts = await frame.evaluate(
    ({ sectionId, findProbe }) => {
      const catalogue = window.GuideCropInput.facts.catalogue;
      const snapshot = window.GuidePage.current();
      const app = window.ProcessingApplication.create({
        input: window.GuideCropInput,
      });
      const summarize = (result) => {
        const selected = result.selectedDevices.map((device) => device.id);
        const seen = new Set();
        for (const row of result.matrixRows) {
          for (const [id, routes] of row.byDevice) {
            if (routes.length) {
              seen.add(id);
            }
          }
        }
        return {
          available: result.availableDeviceIds,
          selected,
          used: result.usedDeviceIds,
          independentUsed: selected.filter((id) => seen.has(id)),
          rows: result.matrixRows.map((row) => ({
            id: row.id,
            name: row.name,
            plantingId: row.plantingId,
            itemId: row.itemId,
          })),
          definitionIds: result.matrixDefinitions.map((column) => column.id),
          renderKey: result.renderKey,
        };
      };
      try {
        const result = app.query({
          sectionId,
          preferences: snapshot.preferences,
          conditions: snapshot.conditions,
        });
        const facts = summarize(result);
        let searchProbe = null;
        if (findProbe) {
          const full = new Set(facts.independentUsed);
          for (const name of [
            ...new Set(result.matrixRows.map((row) => row.name)),
          ]) {
            const candidate = app.query({
              sectionId,
              preferences: {
                ...snapshot.preferences,
                filters: {
                  ...snapshot.preferences.filters,
                  search: name,
                },
              },
              conditions: snapshot.conditions,
            });
            const subset = summarize(candidate);
            if (
              subset.rows.length &&
              subset.independentUsed.length &&
              subset.independentUsed.length < full.size
            ) {
              searchProbe = {
                text: name,
                ...subset,
              };
              break;
            }
          }
        }
        return {
          ...facts,
          searchProbe,
          catalogue: catalogue.devices.map((device) => ({
            id: device.id,
            chain: device.chain,
          })),
        };
      } finally {
        app.dispose();
      }
    },
    {
      sectionId,
      findProbe,
    },
  );
  assert(Array.isArray(facts.available));
  assert(Array.isArray(facts.used));
  assert.deepEqual(
    facts.used,
    facts.independentUsed,
    "Published used IDs equal every complete result row/route, independent of DOM",
  );
  return facts;
}
function selectedAfter(before, facts, action) {
  const scope = new Set(facts.available);
  const byId = new Map(facts.catalogue.map((device) => [device.id, device]));
  return Object.fromEntries(
    Object.entries(before.devices).map(([id, value]) => [
      id,
      scope.has(id)
        ? action === "all" ||
          (action === "single" && !byId.get(id).chain) ||
          (action === "multi" && byId.get(id).chain)
        : value,
    ]),
  );
}
async function openDevice(frame) {
  const owner = frame.locator("#" + sectionId);
  const picker = owner.locator(".machine-picker");
  assert.equal(await picker.count(), 1);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  return {
    owner,
    picker,
  };
}
async function closeDevice(frame) {
  await frame
    .locator("#" + sectionId + " .machine-picker > summary")
    .press("Escape");
}
async function assertDeviceUi(frame, picker, facts, expected) {
  const actions = await picker
    .locator("[data-device-picker-action]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.devicePickerAction,
        label: node.textContent.trim(),
        title: node.getAttribute("title"),
      })),
    );
  assert.deepEqual(
    actions.map((action) => action.id),
    ["all", "none", "single", "multi"],
  );
  assert.equal(
    actions.find((action) => action.id === "single").label,
    "仅单步",
  );
  assert.equal(actions.find((action) => action.id === "multi").label, "仅多步");
  assert(
    actions.every((action) => action.title === null),
    "Device shortcuts have no added title explanations",
  );
  const options = await picker
    .locator("[data-device-picker-option]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.value,
        checked: node.checked,
      })),
    );
  assert.deepEqual(
    options.map((option) => option.id),
    facts.available,
    "Actual options equal structured current device scope",
  );
  assert.deepEqual(
    options.filter((option) => option.checked).map((option) => option.id),
    facts.available.filter((id) => expected[id]),
  );
  assert.equal(
    await frame.locator("[data-device-picker-action=unlocked]").count(),
    0,
    "Reference shortcut is removed",
  );
  assert.equal(
    await frame
      .getByRole("button", {
        name: "选择参考设备",
        exact: true,
      })
      .count(),
    0,
  );
}
async function chooseDevices(frame, action) {
  const before = await preferences(frame);
  const facts = await projection(frame);
  const expected = selectedAfter(before, facts, action);
  const { picker } = await openDevice(frame);
  await press(picker.locator(selector("data-device-picker-action", action)));
  await assertDeviceUi(frame, picker, facts, expected);
  await closeDevice(frame);
  assert.deepEqual(
    await preferences(frame),
    {
      ...before,
      devices: expected,
    },
    "Only scoped device choices are committed",
  );
  return {
    action,
    scope: facts.available,
    selected: facts.available.filter((id) => expected[id]),
  };
}

function visibilityAfter(before, facts, action) {
  const shown = new Set(before.visibleColumns.matrix);
  const selected = new Set(facts.selected);
  const used = new Set(facts.independentUsed);
  if (action === "show-selected-devices") {
    for (const id of selected) {
      shown.add(id);
    }
  } else {
    for (const id of selected) {
      if (!used.has(id)) {
        shown.delete(id);
      }
    }
  }
  return facts.definitionIds.filter((id) => id === "name" || shown.has(id));
}
async function assertColumnMenu(settings) {
  const actual = await settings.panel
    .locator("[data-guide-table-action]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.guideTableAction,
        label: node.textContent.trim(),
        title: node.getAttribute("title"),
        description: node.getAttribute("aria-describedby"),
      })),
    );
  assert.deepEqual(
    actual.map((action) => action.id),
    Object.keys(columnLabels),
  );
  for (const action of actual) {
    assert.equal(action.label, columnLabels[action.id]);
    assert.equal(action.title, null);
    assert.equal(action.description, null);
  }
}
async function columnAction(frame, action) {
  const before = await preferences(frame);
  const facts = await projection(frame);
  const expected = visibilityAfter(before, facts, action);
  const settings = await openSettings(frame, tableId);
  await assertColumnMenu(settings);
  const node = await settings.details.elementHandle();
  await press(
    settings.panel.locator(selector("data-guide-table-action", action)),
  );
  assert(
    await node.evaluate(
      (node, tableId) =>
        node ===
        document.querySelector(
          "[data-guide-table-settings=" + JSON.stringify(tableId) + "]",
        ).parentElement,
      tableId,
    ),
    "Immediate action retains the exact popup node",
  );
  assert(await node.evaluate((node) => node.open));
  const current = await preferences(frame);
  assert.deepEqual(
    current,
    {
      ...before,
      visibleColumns: {
        ...before.visibleColumns,
        matrix: expected,
      },
    },
    "Column action preserves basic/unselected columns, order, sorting, filters, route columns and device choices",
  );
  assert.equal(await disk(frame), JSON.stringify(current));
  const headers = await frame
    .locator("#" + tableId + " thead th")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.columnId,
        hidden: node.hidden,
      })),
    );
  for (const header of headers) {
    assert.equal(header.hidden, !expected.includes(header.id));
  }
  const after = await projection(frame);
  assert.deepEqual(after.used, facts.used);
  assert.deepEqual(
    after.rows,
    facts.rows,
    "Column visibility does not change complete query results",
  );
  await node.dispose();
  return {
    action,
    selected: facts.selected,
    used: facts.used,
    visible: expected,
    rows: facts.rows.length,
  };
}
async function setColumn(frame, id, checked) {
  const settings = await openSettings(frame, tableId);
  const input = settings.panel.locator(
    selector("data-guide-column-visible", id),
  );
  assert.equal(await input.count(), 1);
  if ((await input.isChecked()) !== checked) {
    await press(input);
  }
  assert(await settings.details.evaluate((node) => node.open));
  return settings;
}
async function columnFlows(frame, mode) {
  await chooseDevices(frame, "single");
  let facts = await projection(frame);
  assert(facts.selected.length, "Actual scope includes single-step devices");
  const selected = facts.selected[0];
  const unselected = facts.available.find((id) => !facts.selected.includes(id));
  assert(unselected, "A current multi-step option remains unselected");
  let settings = await setColumn(frame, unselected, false);
  settings = await setColumn(frame, selected, false);
  settings = await setColumn(frame, "raw", true);
  const row = frame.locator("#" + tableId + " tbody tr").first();
  await closeSettings(settings);
  const hasHighlight = await frame.evaluate(
    () => typeof window.refreshCropRowHighlight === "function",
  );
  if (mode === "embedded") {
    assert(
      hasHighlight,
      "Embedded processing declares selected-row presentation",
    );
  }
  if (hasHighlight) {
    // The name opens item details. Use the noninteractive raw price to select the row.
    await press(row.locator("[data-column-id=raw]"));
    assert(
      await row.evaluate((node) =>
        node.classList.contains("crop-row-selected"),
      ),
    );
  }
  const originalRow = await row.elementHandle();
  await closeSettings(await setColumn(frame, "raw", false));
  const sameRow = async () => {
    assert(
      await originalRow.evaluate(
        (node, id) => node === document.getElementById(id).tBodies[0].rows[0],
        tableId,
      ),
      "Column actions retain the actual result row",
    );
    if (hasHighlight) {
      assert(
        await originalRow.evaluate((node) =>
          node.classList.contains("crop-row-selected"),
        ),
        "Column action preserves selected result node",
      );
    }
  };
  const shown = await columnAction(frame, "show-selected-devices");
  assert(shown.visible.includes(selected));
  assert(!shown.visible.includes(unselected));
  assert(!shown.visible.includes("raw"));
  await sameRow();
  await columnAction(frame, "hide-unused-devices");
  await sameRow();
  await originalRow.dispose();
  settings = await openSettings(frame, tableId);
  const retainedAction = await settings.panel
    .locator("[data-guide-table-action=show-selected-devices]")
    .elementHandle();
  await closeSettings(settings);
  // Changing device membership rebuilds the matrix; its old action cannot submit later.
  await chooseDevices(frame, "multi");
  facts = await projection(frame);
  assert(
    facts.selected.length > 0 &&
      facts.selected.every((id) =>
        facts.catalogue.some((device) => device.id === id && device.chain),
      ),
    "Only multi-step choices remain",
  );
  assert(
    facts.selected.includes(unselected),
    "The previously unselected native device is now selected",
  );
  const newlySelected = frame.locator(
    "#" + tableId + " thead th" + selector("data-column-id", unselected),
  );
  assert.equal(
    await newlySelected.count(),
    1,
    "Newly selected device has a physical matrix column",
  );
  assert(
    await newlySelected.evaluate((node) => node.hidden),
    "Newly selected device preserves its prior hidden preference until explicit show action",
  );
  const beforeStale = await preferences(frame);
  const staleDisk = await disk(frame);
  assert.equal(
    await retainedAction.evaluate((node) => node.isConnected),
    false,
  );
  await retainedAction.evaluate((node) => node.click());
  assert.deepEqual(await preferences(frame), beforeStale);
  assert.equal(await disk(frame), staleDisk);
  await retainedAction.dispose();
  await columnAction(frame, "show-selected-devices");
  await columnAction(frame, "hide-unused-devices");
  await chooseDevices(frame, "all");
  facts = await projection(frame, {
    findProbe: true,
  });
  assert(
    facts.searchProbe,
    "Actual current results provide a narrower device-use search fixture",
  );
  settings = await openSettings(frame, tableId);
  const matrix = await frame.locator("#" + tableId).elementHandle();
  await closeSettings(settings);
  await frame
    .locator("#" + sectionId + " .priority-search")
    .fill(facts.searchProbe.text);
  const narrow = await projection(frame);
  assert.deepEqual(narrow.used, facts.searchProbe.independentUsed);
  assert(
    narrow.used.length < facts.used.length,
    "Search changes usage while selection is unchanged",
  );
  assert.equal(narrow.renderKey, facts.renderKey);
  assert(
    await matrix.evaluate(
      (node, id) => node === document.getElementById(id),
      tableId,
    ),
    "Filter changes reuse the actual matrix",
  );
  const filtered = await columnAction(frame, "hide-unused-devices");
  assert.deepEqual(
    filtered.used,
    narrow.independentUsed,
    "Action uses latest complete filtered results",
  );
  await frame.locator("#" + sectionId + " .priority-search").fill("");
  const restored = await projection(frame);
  assert.deepEqual(restored.used, facts.used);
  await columnAction(frame, "show-selected-devices");
  await frame
    .locator("#" + sectionId + " .priority-search")
    .fill("__processing_no_results_70913__");
  assert.equal((await projection(frame)).rows.length, 0);
  const empty = await columnAction(frame, "hide-unused-devices");
  assert.equal(empty.used.length, 0);
  assert(empty.selected.every((id) => !empty.visible.includes(id)));
  const emptyRestored = await columnAction(frame, "show-selected-devices");
  assert(
    emptyRestored.selected.every((id) => emptyRestored.visible.includes(id)),
  );
  await frame.locator("#" + sectionId + " .priority-search").fill("");
  await matrix.dispose();
  settings = await openSettings(frame, tableId);
  await closeSettings(settings);
  return {
    selectedHiddenThenShown: true,
    newlySelectedRetainsHiddenUntilShow: true,
    unselectedHiddenPreserved: true,
    basicColumnPreserved: true,
    rowNodePreserved: true,
    selectedRowPresentation: hasHighlight
      ? "verified"
      : "not declared by standalone report",
    onlyMulti: true,
    retiredMatrixActionInert: true,
    searchProbe: facts.searchProbe.text,
    latestFilteredUsage: true,
    completeRows: facts.rows.length,
    emptyHideRestore: true,
    samePopup: true,
  };
}
async function releaseChecks(frame) {
  const settings = await openSettings(frame, tableId);
  await frame.evaluate(() => {
    window.__retainedProcessingControls = {
      device: document.querySelector(
        "#priority-spring [data-device-picker-action=single]",
      ),
      column: document.querySelector(
        "#priority-spring-matrix-settings-panel [data-guide-table-action=hide-unused-devices]",
      ),
    };
  });
  await closeSettings(settings);
  const before = await preferences(frame);
  const saved = await disk(frame);
  const result = await frame.evaluate(() => {
    const api = window.GuidePage;
    api.dispose();
    window.__retainedProcessingControls.device.click();
    window.__retainedProcessingControls.column.click();
    return {
      disposed: api.isDisposed(),
      active: api.isActive(),
      phase: window.GuidePageStartup.current().phase,
    };
  });
  assert.deepEqual(result, {
    disposed: true,
    active: false,
    phase: "disposed",
  });
  assert.deepEqual(await preferences(frame), before);
  assert.equal(await disk(frame), saved);
  return {
    pageDisposed: true,
    retainedDeviceAndColumnActionsInert: true,
  };
}
async function runCase(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewports[identity.device],
    locale: report.environment.locale,
    timezoneId: report.environment.timezoneId,
  });
  if (identity.mode === "embedded") {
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
              susan: false,
            },
            assumptions: {
              coalPrice: 250,
              hayPrice: 50,
              dailyLuck: 0,
            },
          }),
        );
      },
      {
        profile: identity.profile,
        packs,
      },
    );
  }
  const page = await context.newPage();
  const entry = {
    ...identity,
    url,
    errors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) => entry.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      entry.consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) =>
    entry.failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  report.running = identity;
  save();
  try {
    await page.goto(
      url + (identity.mode === "embedded" ? "#/processing/crops/spring" : ""),
      {
        waitUntil: "load",
        timeout: 90000,
      },
    );
    let frame;
    let host;
    if (identity.mode === "embedded") {
      ({ frame, host } = await settled(page));
    } else {
      frame = page;
      await page.waitForFunction(
        () =>
          window.GuidePageStartup?.current().phase === "ready" &&
          window.GuidePage?.isActive(),
        null,
        {
          timeout: 45000,
        },
      );
      assert.deepEqual(
        await page.evaluate(() => window.GuidePageStartup.current()),
        {
          phase: "ready",
          kind: "processing",
          embedded: false,
        },
      );
      assert.deepEqual(
        await page.evaluate(() => window.GuidePage.current().context),
        {},
      );
    }
    assert.equal(
      await frame.locator("#" + sectionId).getAttribute("data-processing-view"),
      "routes",
      "A fresh processing page starts on route details",
    );
    await press(
      frame.locator("#" + sectionId + ' [data-processing-view="compare"]'),
    );
    assert.equal(
      await frame.locator("#" + sectionId).getAttribute("data-processing-view"),
      "compare",
    );
    assert(await frame.locator("#" + tableId).isVisible());
    entry.deviceActions = [];
    for (const action of ["single", "multi", "all", "none"]) {
      entry.deviceActions.push(await chooseDevices(frame, action));
    }
    const cleared = await projection(frame);
    assert.equal(cleared.selected.length, 0);
    assert.equal(cleared.used.length, 0);
    assert(cleared.rows.length, "No devices still supports raw-price rows");
    await chooseDevices(frame, "all");
    entry.columns = await columnFlows(frame, identity.mode);
    if (identity.mode === "embedded") {
      const before = await preferences(frame);
      const saved = await disk(frame);
      const matrix = await frame.locator("#" + tableId).elementHandle();
      const settings = await openSettings(frame, tableId);
      assert(await settings.details.evaluate((node) => node.open));
      const away = await route(page, "#/animals/farming", "animals");
      assert.equal(
        await frame.evaluate(() => window.GuidePage.isActive()),
        false,
      );
      assert.equal(await settings.details.evaluate((node) => node.open), false);
      await away.host.dispose();
      const returned = await route(page, "#/processing/crops/spring");
      assert(
        await host.evaluate(
          (node) =>
            node ===
            document.querySelector("#app-content iframe:not([hidden])"),
        ),
      );
      assert(
        await matrix.evaluate(
          (node, id) => node === document.getElementById(id),
          tableId,
        ),
      );
      assert.deepEqual(await preferences(frame), before);
      assert.equal(await disk(frame), saved);
      await returned.host.dispose();
      await matrix.dispose();
      entry.cachedReturn = true;
    }
    entry.release = await releaseChecks(frame);
    if (host) {
      await host.dispose();
    }
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.consoleErrors, []);
    assert.deepEqual(entry.failedRequests, []);
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
    try {
      entry.diagnostic = await page.evaluate(() => {
        const host = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        const owner = host?.contentWindow || window;
        return {
          hash: location.hash,
          startup: owner.GuidePageStartup?.current(),
          snapshot: owner.GuidePage?.current(),
          dialogs: [...owner.document.querySelectorAll("dialog[open]")].map(
            (node) => node.id,
          ),
        };
      });
    } catch (diagnosticError) {
      entry.diagnosticError = diagnosticError.message;
    }
  } finally {
    await context.close();
    report.checks.push(entry);
    report.running = null;
    save();
    console.log(
      JSON.stringify({
        ...identity,
        status: entry.status,
        error: entry.error?.split("\n")[0],
      }),
    );
  }
  if (entry.status !== "passed") {
    throw new Error(
      "Stopped at first failed actual scenario: " +
        JSON.stringify(identity) +
        "; " +
        entry.error?.split("\n")[0],
    );
  }
}
async function runStandaloneSmoke(browser, url, { protocol, kind }) {
  const identity = {
    mode: "standalone-smoke",
    profile: "modded",
    device: "pc",
    protocol,
    kind,
  };
  const context = await browser.newContext({
    viewport: report.environment.viewports.pc,
    locale: report.environment.locale,
    timezoneId: report.environment.timezoneId,
  });
  const page = await context.newPage();
  const entry = {
    ...identity,
    url,
    errors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) => entry.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      entry.consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) =>
    entry.failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  report.running = identity;
  save();
  try {
    await page.goto(url, {
      waitUntil: "load",
      timeout: 90000,
    });
    await page.waitForFunction(
      () =>
        window.GuidePageStartup?.current().phase === "ready" &&
        window.GuidePage?.isActive(),
      null,
      {
        timeout: 45000,
      },
    );
    assert.deepEqual(
      await page.evaluate(() => window.GuidePageStartup.current()),
      {
        phase: "ready",
        kind,
        embedded: false,
      },
    );
    if (kind === "planting") {
      await page
        .locator("#season-spring details[data-panel=all] > summary")
        .click();
    }
    const table = page
      .locator(
        kind === "planting" ? "#season-spring-all table" : "#raw-fish-table",
      )
      .first();
    await table.waitFor({
      state: "visible",
    });
    await table.locator("tbody tr").first().waitFor({
      state: "visible",
    });
    const id = await table.getAttribute("id");
    const before = await preferences(page);
    const settings = await openSettings(page, id);
    const popup = await settings.details.elementHandle();
    entry.positionStyle = await settings.panel.evaluate((node) => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return {
        position: style.position,
        zIndex: style.zIndex,
        overflow: style.overflow,
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        },
        viewport: {
          width: innerWidth,
          height: innerHeight,
        },
      };
    });
    assert(
      ["absolute", "fixed"].includes(entry.positionStyle.position),
      "Standalone popup uses its declared positioning style",
    );
    assert(
      Number(entry.positionStyle.zIndex) > 0,
      "Standalone popup has its declared positive stacking layer",
    );
    const physical = await table
      .locator("thead th")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => !node.hidden)
          .map((node) => node.dataset.columnId),
      );
    let check;
    let column;
    for (const nativeId of physical) {
      const input = settings.panel.locator(
        selector("data-guide-column-visible", nativeId),
      );
      if (
        (await input.count()) &&
        !(await input.isDisabled()) &&
        (await input.isChecked())
      ) {
        check = input;
        column = nativeId;
        break;
      }
    }
    assert(check, "A real visible nonfixed semantic column is available");
    await check.click();
    assert(
      await table
        .locator("thead th" + selector("data-column-id", column))
        .evaluate((node) => node.hidden),
      "Real click hides the actual semantic column",
    );
    assert.notDeepEqual(await preferences(page), before);
    assert(
      await popup.evaluate(
        (node, id) =>
          node ===
            document.querySelector(
              "[data-guide-table-settings=" + JSON.stringify(id) + "]",
            ).parentElement && node.open,
        id,
      ),
      "Change keeps the same popup",
    );
    await settings.panel
      .locator(selector("data-guide-column-visible", column))
      .click();
    assert.equal(
      await table
        .locator("thead th" + selector("data-column-id", column))
        .evaluate((node) => node.hidden),
      false,
    );
    assert.deepEqual(
      await preferences(page),
      before,
      "Restoring visibility restores every canonical preference",
    );
    assert.equal(await disk(page), JSON.stringify(before));
    await closeSettings(settings);
    await popup.dispose();
    entry.column = column;
    entry.actualOpenAndClick = true;
    entry.canonicalRestored = true;
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.consoleErrors, []);
    assert.deepEqual(entry.failedRequests, []);
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
  } finally {
    await context.close();
    report.checks.push(entry);
    report.running = null;
    save();
    console.log(
      JSON.stringify({
        ...identity,
        status: entry.status,
        error: entry.error?.split("\n")[0],
      }),
    );
  }
  if (entry.status !== "passed") {
    throw new Error(
      "Stopped at first standalone head smoke failure: " +
        JSON.stringify(identity) +
        "; " +
        entry.error?.split("\n")[0],
    );
  }
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "Actual acceptance uses Windows Chrome",
  );
  const handbookPaths = reportHandbookPaths(buildRoot, args.candidate);
  const server = http.createServer((request, response) => {
    const pathname = request.url?.split("?")[0];
    const standalone = standaloneReports.get(pathname);
    if (handbookPaths.has(pathname)) {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (standalone) {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(standalone.bytes);
    } else if (pathname === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await listenHttp(server, {
    startPort: 20400,
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: args.chrome,
      env: {
        ...process.env,
        TEMP: args.temp,
        TMP: args.temp,
      },
    });
    report.environment.chrome = browser.version();
    if (modes.includes("embedded")) {
      for (const protocol of protocols) {
        for (const profile of profiles) {
          await runCase(
            browser,
            protocol === "file"
              ? pathToFileURL(args.candidate).href
              : origin + "/index.html",
            {
              mode: "embedded",
              protocol,
              profile,
              device: "pc",
            },
          );
        }
      }
    }
    if (modes.includes("standalone")) {
      for (const protocol of protocols) {
        for (const profile of profiles) {
          const pathname = "/reports/" + profile + "/processing.html";
          await runCase(
            browser,
            protocol === "file"
              ? pathToFileURL(standaloneReports.get(pathname).file).href
              : origin + pathname,
            {
              mode: "standalone",
              protocol,
              profile,
              device: "pc",
            },
          );
        }
      }
      for (const protocol of protocols) {
        for (const kind of ["planting", "fish"]) {
          const pathname = "/reports/modded/" + kind + ".html";
          await runStandaloneSmoke(
            browser,
            protocol === "file"
              ? pathToFileURL(standaloneReports.get(pathname).file).href
              : origin + pathname,
            {
              protocol,
              kind,
            },
          );
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    expected:
      (modes.includes("embedded") ? protocols.length * profiles.length : 0) +
      (modes.includes("standalone")
        ? protocols.length * (profiles.length + 2)
        : 0),
    executed: report.checks.length,
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    embedded: report.checks.filter(
      (check) => check.mode === "embedded" && check.status === "passed",
    ).length,
    standalone: report.checks.filter(
      (check) => check.mode === "standalone" && check.status === "passed",
    ).length,
    standaloneSmoke: report.checks.filter(
      (check) => check.mode === "standalone-smoke" && check.status === "passed",
    ).length,
    reusedEmbedded: reused.length,
  };
  report.counts.combinedExpected = report.counts.expected + reused.length;
  report.counts.combinedPassed = report.counts.passed + reused.length;
  report.status =
    report.counts.passed === report.counts.expected &&
    report.counts.failed === 0
      ? "passed"
      : "failed";
  save();
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
