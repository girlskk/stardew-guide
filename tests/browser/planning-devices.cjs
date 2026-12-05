// Current actual artifacts: selected planning ways and settings-only columns.
// Expected crop profit is reconstructed from native plan/route/calendar facts.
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
  moveColumn,
  columnSnapshot,
  assertNoColumnDragging,
} = require("../helpers/table-settings.cjs");
const { selectCropDevices } = require("../helpers/crop-devices.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
  );
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "modes",
      "profiles",
      "protocols",
      "devices",
      "scope",
    ].includes(key),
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
  assert(args[key], "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
const scope = args.scope || "full";
assert(["full", "woody-year"].includes(scope));
const modes = (args.modes || "embedded,standalone").split(",");
const profiles = (args.profiles || "vanilla,modded").split(",");
const protocols = (args.protocols || "file,http").split(",");
const devices = (args.devices || "pc").split(",");
for (const [values, allowed] of [
  [modes, ["embedded", "standalone"]],
  [profiles, ["vanilla", "modded"]],
  [protocols, ["file", "http"]],
  [devices, ["pc"]],
]) {
  assert(
    values.length &&
      new Set(values).size === values.length &&
      values.every((value) => allowed.includes(value)),
  );
}
const temporary = path.resolve(args.temp);
const output = path.resolve(args.output);
const buildRoot = path.resolve(args["build-root"]);
fs.mkdirSync(temporary, {
  recursive: true,
});
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
const viewports = {
  pc: {
    width: 1440,
    height: 900,
  },
};
const report = {
  schemaVersion: 1,
  batch: "planning-device-selection",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot,
  },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewports,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    headless: true,
  },
  selection: {
    scope,
    modes,
    profiles,
    protocols,
    devices,
  },
  methodology: {
    actualArtifacts: true,
    noSourceOverlays: true,
    noProductQueryOracle: true,
    ...(scope === "woody-year"
      ? {
          views:
            "Only woody and year-round selected device controls, native " +
            "recommendations, existing revenue units and maturity information; no " +
            "other domain or column-settings acceptance.",
          profit:
            "Independent arithmetic on actual native plans, selected route " +
            "net/coal fields and raw calendar facts: woody mature-season " +
            "receipts/day; year-round stable daily amount. Displayed " +
            "recommendation text is read from the visible method cell.",
          state:
            "The current schema10 device map is shared across the two entries; " +
            "current preference saving, " +
            "unchanged cache return and reload.",
          standalone:
            "Only the actual independent crop report, both affected views, for each selected protocol/profile on PC.",
        }
      : {
          profit:
            "Independent arithmetic on current native selection plans, route " +
            "net/coal fields and calendar facts, compared with every actual " +
            "visible row.",
          columns:
            "Immediate native settings buttons, exact semantic column " +
            "order/visibility, actual cached table/row identity, saved " +
            "preferences, stale released control negatives; no dragging or Alt " +
            "movement.",
          standalone:
            "Each selected standalone protocol/profile group visits actual crop, processing and fish reports on PC.",
        }),
    performance: "No performance sampling.",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  status: "running",
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const disk = (frame) =>
  frame.evaluate(() => localStorage.getItem(window.GuidePage.storageKey));
async function paint(frame) {
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const [domain, view, season] = location.hash
        .split("?")[0]
        .replace(/^#\//, "")
        .split("/");
      const pageView =
        domain === "processing"
          ? view === "info"
            ? "info"
            : view === "animals"
              ? "products"
              : "processing"
          : view;
      const kind =
        domain === "crops"
          ? "planting"
          : domain === "processing"
            ? view === "animals"
              ? "animals"
              : "processing"
            : domain;
      const node = document.querySelector("#app-content iframe:not([hidden])");
      const api = node?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading")?.hidden ||
        node.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const context = api.current().context;
      return (
        context.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          context.season === (season || "spring"))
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
  try {
    const frame = await host.contentFrame();
    await paint(frame);
    return frame;
  } finally {
    await host.dispose();
  }
}
async function route(page, hash) {
  await page.evaluate((hash) => (location.hash = hash), hash);
  return settled(page);
}
async function contextFor(browser, profile) {
  const context = await browser.newContext({
    viewport: viewports.pc,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top || !["file:", "http:"].includes(location.protocol)) {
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
      profile,
      packs,
    },
  );
  return context;
}
async function cropTable(frame) {
  const table = frame.locator(
    "#season-spring .season-list table[data-planting-table-role=seasonal]",
  );
  assert.equal(await table.count(), 1);
  if (!(await table.isVisible())) {
    const opener = frame.locator("#season-spring .season-list > summary");
    await opener.click();
  }
  await table.waitFor({
    state: "visible",
  });
  return table;
}
async function facts(frame) {
  return frame.evaluate(() => {
    const data = JSON.parse(
      document.getElementById("planting-method-data").textContent,
    );
    const catalogue = JSON.parse(
      document.getElementById("planting-catalogue-data").textContent,
    );
    const unlocks = JSON.parse(
      document.getElementById("planting-unlock-data").textContent,
    );
    data.nativeSeasons = Object.fromEntries(
      unlocks.map((row) => [row.seed, row.seasons]),
    );
    return {
      data,
      catalogue,
      methodCatalogue: window.CropPage.methodCatalogue,
    };
  });
}
function expectedHarvest(data, seed, prefs) {
  const selected = new Set(
    Object.entries(prefs.devices)
      .filter(([, value]) => value)
      .map(([id]) => id),
  );
  const plan = data.professions.none.selectionPlans[seed];
  assert(plan, "Every visible planting ID has a native plan");
  let perHarvest = 0;
  if (!selected.size) {
    return null;
  }
  for (const output of plan) {
    const candidates = data.professions.none.selectionRoutes[output.item] || [];
    const nets = candidates
      .filter((route) => selected.has(route.selectionId))
      .map(
        (route) =>
          route.net -
          (route.coalUnits || 0) * (250 - (route.coalReferencePrice || 0)),
      );
    if (selected.has("raw")) {
      nets.push(output.raw);
    }
    if (!nets.length) {
      return null;
    }
    perHarvest += output.amount * Math.max(...nets);
  }
  return perHarvest;
}
function expectedValue(data, seed, prefs) {
  const perHarvest = expectedHarvest(data, seed, prefs);
  if (perHarvest === null) {
    return null;
  }
  const growth = data.growth[seed][prefs.planning.fertilizer];
  const seasons = data.nativeSeasons[seed];
  assert(
    Array.isArray(seasons) && seasons.includes("spring"),
    "Spring candidate requires native spring applicability",
  );
  const nights = 28 - prefs.planning.startDay;
  // This table always represents spring. Winter carries into spring for an
  // already mature regrowing plant; four-season evaluations start in spring.
  const continued =
    prefs.planning.plantingMode === "continuous-regrowth" &&
    growth.regrow > 0 &&
    seasons.includes("winter") &&
    seasons.length < 4;
  if (continued) {
    return Math.floor((nights + 1) / growth.regrow) * perHarvest;
  }
  const harvests =
    nights < growth.days
      ? 0
      : growth.regrow > 0
        ? 1 + Math.floor((nights - growth.days) / growth.regrow)
        : Math.floor(nights / growth.days);
  const seeds = growth.regrow > 0 ? 1 : Math.max(1, harvests);
  return growth.seedCost === null
    ? null
    : harvests * perHarvest - seeds * growth.seedCost;
}
async function assertCropValues(frame, data) {
  const prefs = await state(frame);
  const table = await cropTable(frame);
  const rows = await table.locator("tbody tr").evaluateAll((rows) =>
    rows
      .filter((row) => !row.hidden)
      .map((row) => ({
        id: row.dataset.plantId,
        net: row.querySelector("[data-column-id=net]").dataset.sortValue,
        daily: row.querySelector("[data-column-id=daily]").dataset.sortValue,
        method: row.querySelector("[data-column-id=method]").textContent.trim(),
      })),
  );
  assert(rows.length);
  for (const row of rows) {
    const expected = expectedValue(data, row.id, prefs);
    if (expected === null) {
      assert.equal(
        row.net,
        "",
        "No silently included direct sale or unknown-cost number " + row.id,
      );
      assert.equal(row.daily, "");
    } else {
      assert(
        Math.abs(Number(row.net) - expected) <=
          1e-7 * Math.max(1, Math.abs(expected)),
        "The actual selected optimum equals independent arithmetic " +
          row.id +
          ": " +
          row.net +
          " / " +
          expected,
      );
      assert(
        Math.abs(
          Number(row.daily) - expected / (29 - prefs.planning.startDay),
        ) <=
          1e-7 * Math.max(1, Math.abs(expected)),
      );
    }
  }
  for (const id of ["net", "daily", "method", "time"]) {
    assert(
      (
        await table
          .locator("th[data-column-id=" + JSON.stringify(id) + "] .sort-button")
          .textContent()
      ).includes("所选设备最优"),
    );
  }
  return {
    rows: rows.length,
    available: rows.filter((row) => row.net !== "").length,
    unavailable: rows.filter((row) => row.net === "").length,
    selected: Object.entries(prefs.devices)
      .filter(([, value]) => value)
      .map(([id]) => id),
  };
}
async function openCropPicker(frame) {
  const owner = frame.locator("#season-spring .season-list");
  const picker = owner.locator(".planting-device-picker");
  assert.equal(await picker.count(), 1);
  assert.equal(await owner.locator(".planting-method").count(), 0);
  assert(await picker.isVisible());
  return {
    owner,
    picker,
  };
}
async function closeCropPicker(frame) {
  await frame
    .locator("#season-spring .season-list .planting-device-picker > summary")
    .press("Escape");
  await paint(frame);
}
async function choose(frame, ids) {
  const { picker } = await openCropPicker(frame);
  await selectCropDevices(frame, ids, {
    picker,
  });
  await closeCropPicker(frame);
  assert.deepEqual(
    Object.entries((await state(frame)).devices)
      .filter(([, value]) => value)
      .map(([id]) => id)
      .sort(),
    ids.slice().sort(),
  );
  assert.equal(await disk(frame), JSON.stringify(await state(frame)));
}
async function shortcut(frame, action, devices) {
  const { picker } = await openCropPicker(frame);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  const buttons = await picker
    .locator("[data-device-picker-action]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.devicePickerAction,
        label: node.textContent.trim(),
      })),
    );
  assert.deepEqual(buttons, [
    {
      id: "all",
      label: "全选",
    },
    {
      id: "single",
      label: "仅单步",
    },
    {
      id: "multi",
      label: "仅多步",
    },
    {
      id: "none",
      label: "清空",
    },
  ]);
  await press(
    picker.locator(
      "[data-device-picker-action=" + JSON.stringify(action) + "]",
    ),
  );
  await closeCropPicker(frame);
  const expected = devices
    .filter(
      (device) =>
        action === "all" ||
        (action === "single" &&
          !device.chain &&
          device.machines.length === 1) ||
        (action === "multi" && device.chain),
    )
    .map((device) => device.id)
    .sort();
  assert.deepEqual(
    Object.entries((await state(frame)).devices)
      .filter(([, value]) => value)
      .map(([id]) => id)
      .sort(),
    expected,
  );
}
async function deviceFlow(page, frame, embedded) {
  const { data, catalogue, methodCatalogue } = await facts(frame);
  assert(!Object.hasOwn(catalogue, "methods"));
  assert.deepEqual(Object.keys(methodCatalogue).sort(), [
    "fertilizers",
    "selectionDevices",
  ]);
  assert.deepEqual(methodCatalogue.selectionDevices, data.selectionDevices);
  assert(
    data.selectionDevices.some(
      (device) =>
        device.id === "raw" && !device.chain && !device.machines.length,
    ),
  );
  assert.equal((await state(frame)).schemaVersion, 10);
  assert.match(
    await frame.evaluate(() => window.GuidePage.storageKey),
    /^stardew-guide-crops-v10:/,
  );
  assert(!Object.hasOwn((await state(frame)).groups.crops, "method"));
  assert.equal(await frame.locator(".planting-method").count(), 0);
  const first = await assertCropValues(frame, data);
  const evidence = [
    {
      action: "default-all",
      ...first,
    },
  ];
  assert.equal(first.selected.length, data.selectionDevices.length);
  await choose(frame, []);
  evidence.push({
    action: "none",
    ...(await assertCropValues(frame, data)),
  });
  await choose(frame, ["raw"]);
  evidence.push({
    action: "raw",
    ...(await assertCropValues(frame, data)),
  });
  const single = data.selectionDevices.find(
    (device) => device.id !== "raw" && !device.chain,
  );
  const chain = data.selectionDevices.find((device) => device.chain);
  assert(
    single && chain,
    "Actual supported profiles expose single and ordered multi-step processing",
  );
  await choose(frame, [single.id]);
  evidence.push({
    action: "one-native-device",
    ...(await assertCropValues(frame, data)),
  });
  await choose(frame, [single.id, chain.id]);
  evidence.push({
    action: "mixed-selected-without-raw",
    ...(await assertCropValues(frame, data)),
  });
  for (const action of ["single", "multi", "all"]) {
    await shortcut(frame, action, data.selectionDevices);
    evidence.push({
      action,
      ...(await assertCropValues(frame, data)),
    });
  }
  if (embedded) {
    const before = await state(frame);
    await (
      await cropTable(frame)
    ).evaluate(
      (table) =>
        (window.__planningCached = {
          table,
          row: table.tBodies[0].rows[0],
        }),
    );
    await route(page, "#/fish/prices");
    frame = await route(page, "#/crops/planting/spring");
    assert.deepEqual(await state(frame), before);
    assert(
      await (
        await cropTable(frame)
      ).evaluate(
        (table) =>
          table === window.__planningCached.table &&
          table.tBodies[0].rows[0] === window.__planningCached.row,
      ),
      "Unchanged cached return retains the actual table and row",
    );
    await page.reload({
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    frame = await settled(page);
    assert.deepEqual(
      await state(frame),
      before,
      "Current legal rich device selection restores without legacy keys",
    );
    await assertCropValues(frame, data);
  }
  return {
    scenarios: evidence,
    currentPreferencesRestore: embedded,
  };
}
async function columnFlow(frame, table) {
  await assertNoColumnDragging(table);
  const before = await columnSnapshot(table);
  const movable = before.filter((column, index) => index > 1 && !column.hidden);
  assert(movable.length);
  const column = movable[0].id;
  await table.evaluate((table) => {
    window.__planningColumns = {
      table,
      row: table.tBodies[0].rows[0],
    };
  });
  let result = await moveColumn(frame, table, column, {
    close: false,
  });
  let settings = result.settings;
  assert(
    await table.evaluate(
      (table) =>
        table === window.__planningColumns.table &&
        table.tBodies[0].rows[0] === window.__planningColumns.row,
    ),
    "Changing only column order preserves actual table and rows",
  );
  const same = await settings.details.elementHandle();
  const down = settings.panel.locator(
    ".guide-column-setting[data-guide-column-id=" +
      JSON.stringify(column) +
      "] [data-guide-column-move=" +
      JSON.stringify(result.direction === "up" ? "down" : "up") +
      "]",
  );
  await press(down);
  assert.deepEqual(await columnSnapshot(table), before);
  assert(await same.evaluate((node) => node.isConnected && node.open));
  await same.dispose();
  const visible = settings.panel.locator(
    "[data-guide-column-visible=" + JSON.stringify(column) + "]",
  );
  await press(visible);
  assert(
    await table
      .locator("th[data-column-id=" + JSON.stringify(column) + "]")
      .evaluate((header) => header.hidden),
  );
  await press(visible);
  assert.deepEqual(await columnSnapshot(table), before);
  const saved = await disk(frame);
  assert.equal(saved, JSON.stringify(await state(frame)));
  await closeSettings(settings);
  return {
    table: await table.getAttribute("id"),
    column,
    settingsOnly: true,
    immediate: true,
    rowIdentity: true,
    orderRestored: true,
    visibilityRestored: true,
    saved: true,
  };
}
const specs = [
  {
    hash: "#/crops/planting/spring",
    table:
      "#season-spring .season-list table[data-planting-table-role=seasonal]",
  },
  {
    hash: "#/processing/crops/spring",
    table: "#priority-spring-matrix",
    view: "compare",
  },
  {
    hash: "#/processing/crops/spring",
    table: "#priority-spring table:not(.processing-matrix)",
    view: "routes",
  },
  {
    hash: "#/fish/prices",
    table: "#raw-fish-table",
  },
  {
    hash: "#/fish/sites",
    table: "#fishing-sites-table",
  },
  {
    hash: "#/animals/farming",
    table: "#animal-table",
  },
  {
    hash: "#/cooking/catalogue",
    table: "#cooking-catalogue-table",
  },
];
async function embeddedFlow(page) {
  let frame = await settled(page);
  const label = page.locator("#app-profession-picker").locator("xpath=..");
  assert((await label.textContent()).includes("职业加成"));
  assert.equal(
    await page
      .getByText("职业维护", {
        exact: true,
      })
      .count(),
    0,
  );
  const devices = await deviceFlow(page, frame, true);
  const columns = [];
  for (const spec of specs) {
    frame = await route(page, spec.hash);
    if (spec.view) {
      await press(
        frame.locator(
          "#priority-spring [data-processing-view=" +
            JSON.stringify(spec.view) +
            "]",
        ),
      );
    }
    if (spec.detail) {
      await press(frame.locator(".site-open:visible").first());
      await frame.locator("#site-dialog").waitFor({
        state: "visible",
      });
    }
    columns.push(await columnFlow(frame, frame.locator(spec.table)));
    if (spec.detail) {
      await press(
        frame
          .locator("#site-dialog")
          .getByRole("button", {
            name: /^关闭/,
          })
          .first(),
      );
    }
  }
  const loaded = [];
  for (const owner of page.frames()) {
    if (owner === page.mainFrame()) {
      continue;
    }
    const actual = await owner.evaluate(() => ({
      kind: document.documentElement.dataset.appKind,
      semanticTables: [...document.querySelectorAll("table")].filter(
        (table) =>
          table.tHead?.rows[0] &&
          [...table.tHead.rows[0].cells].every((cell) => cell.dataset.columnId),
      ).length,
      retired: document.querySelectorAll(
        ".column-drag-handle,.fish-column-handle,th[draggable],th [draggable],.column-drop-before,.column-drop-after",
      ).length,
      api: typeof window.GuideSemanticColumns?.bindReorder,
    }));
    assert.equal(actual.retired, 0);
    assert.equal(actual.api, "undefined");
    loaded.push(actual);
  }
  assert.deepEqual(loaded.map((value) => value.kind).sort(), [
    "animals",
    "cooking",
    "fish",
    "planting",
    "processing",
  ]);
  const settings = await openSettings(frame, "cooking-catalogue-table");
  const late = await settings.panel
    .locator("[data-guide-column-move]:not(:disabled)")
    .first()
    .elementHandle();
  const saved = await disk(frame);
  const before = await state(frame);
  await frame.evaluate(() => {
    window.GuidePage.dispose();
    window.GuidePage.dispose();
  });
  assert(
    await late.evaluate((node) => !node.isConnected),
    "Disposal removes the real settings control",
  );
  await late.evaluate((node) => node.click());
  assert.deepEqual(await state(frame), before);
  assert.equal(await disk(frame), saved);
  assert.equal(await frame.evaluate(() => window.GuidePage.activate()), false);
  await late.dispose();
  return {
    professionLabel: "职业加成",
    devices,
    columns,
    loaded,
    releasedSettingsRejectLateClick: true,
  };
}
const filenames = {
  planting: "星露谷Mod收益全表.html",
  processing: "星露谷四季加工优先级.html",
  fish: "星露谷Mod鱼类价格.html",
};
const reportFiles = new Map(
  profiles.flatMap((profile) =>
    Object.entries(filenames).map(([kind, name]) => {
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
async function standaloneFlow(page, profile, protocol, origin) {
  const evidence = [];
  for (const kind of ["planting", "processing", "fish"]) {
    const resource = reportFiles.get(
      "/reports/" + profile + "/" + kind + ".html",
    );
    const url =
      protocol === "file"
        ? pathToFileURL(resource.file).href
        : origin + "/reports/" + profile + "/" + kind + ".html";
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await page.waitForFunction(
      () =>
        window.GuidePage?.isActive() &&
        window.GuidePageStartup?.current().phase === "ready",
      null,
      {
        timeout: 90000,
      },
    );
    assert(
      (
        await page.locator("[data-guide-global-controls]").textContent()
      ).includes("职业加成"),
    );
    if (kind === "processing") {
      await press(
        page.locator("#priority-spring button[data-processing-view=compare]"),
      );
    }
    const table =
      kind === "planting"
        ? await cropTable(page)
        : page.locator(
            kind === "processing"
              ? "#priority-spring-matrix"
              : "#raw-fish-table",
          );
    const devices =
      kind === "planting" ? await deviceFlow(page, page, false) : null;
    evidence.push({
      kind,
      devices,
      columns: await columnFlow(page, table),
    });
  }
  return {
    reports: evidence,
  };
}
const affectedSpecs = [
  {
    role: "woody",
    hash: "#/crops/woody/spring",
    embedded: "#woody-spring",
    standalone: "#season-spring [data-domain-section=woody]",
    values: ["gross", "daily"],
  },
  {
    role: "year-round",
    hash: "#/crops/year/all",
    embedded: "#year-round",
    standalone: "#year-round",
    values: ["daily"],
  },
];
async function affectedView(page, spec, embedded) {
  const frame = embedded ? await route(page, spec.hash) : page;
  const host = frame.locator(embedded ? spec.embedded : spec.standalone);
  assert.equal(await host.count(), 1);
  if (
    !embedded &&
    spec.role === "woody" &&
    !(await host.evaluate((node) => node.open))
  ) {
    await host.locator(":scope > summary").click();
  }
  const table = host.locator(
    "table[data-planting-table-role=" + JSON.stringify(spec.role) + "]",
  );
  await table.waitFor({
    state: "visible",
  });
  await paint(frame);
  return {
    frame,
    host,
    table,
  };
}
async function affectedPicker(owner) {
  const picker = owner.locator(".planting-device-picker");
  assert.equal(
    await picker.count(),
    1,
    "The affected view has its one real shared chooser",
  );
  assert(await picker.isVisible());
  assert.equal(await owner.locator(".planting-method").count(), 0);
  return picker;
}
async function closeAffectedPicker(frame, picker) {
  await picker.locator(":scope > summary").press("Escape");
  await paint(frame);
}
async function affectedChoose(actual, ids) {
  const { frame, host } = actual;
  const picker = await affectedPicker(host);
  await selectCropDevices(frame, ids, {
    picker,
  });
  await closeAffectedPicker(frame, picker);
  const current = await state(frame);
  assert.deepEqual(
    Object.entries(current.devices)
      .filter(([, selected]) => selected)
      .map(([id]) => id)
      .sort(),
    ids.slice().sort(),
  );
  assert.equal(await disk(frame), JSON.stringify(current));
}
async function affectedAll(actual) {
  const picker = await affectedPicker(actual.host);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator("[data-device-picker-action=all]"));
  await closeAffectedPicker(actual.frame, picker);
}
async function affectedValues(actual, spec, data) {
  const prefs = await state(actual.frame);
  const rows = await actual.table.locator("tbody tr").evaluateAll(
    (rows, ids) =>
      rows
        .filter((row) => !row.hidden)
        .map((row) => ({
          id: row.dataset.plantId,
          values: Object.fromEntries(
            ids.map((id) => [
              id,
              row.querySelector("[data-column-id=" + JSON.stringify(id) + "]")
                .dataset.sortValue,
            ]),
          ),
          method: row
            .querySelector("[data-column-id=method]")
            .textContent.trim(),
          growth: row.querySelector("[data-column-id=growth]").dataset
            .sortValue,
        })),
    spec.values,
  );
  assert(rows.length);
  let available = 0;
  for (const row of rows) {
    const perHarvest = expectedHarvest(data, row.id, prefs);
    const metadata = data.plantingMetadata[row.id];
    let expected = {};
    if (spec.role === "woody") {
      const gross = perHarvest === null ? null : metadata.harvests * perHarvest;
      expected = {
        gross,
        daily: gross === null ? null : gross / 28,
      };
    } else {
      const growth = data.growth[row.id].none;
      expected.daily =
        perHarvest === null || !growth
          ? null
          : growth.regrow > 0
            ? perHarvest / growth.regrow
            : growth.seedCost === null
              ? null
              : (perHarvest - growth.seedCost) / growth.days;
    }
    for (const id of spec.values) {
      const value = expected[id];
      const raw = row.values[id];
      if (value === null) {
        assert.equal(
          raw,
          "",
          "No selected route yields an unavailable structured amount " +
            spec.role +
            "/" +
            row.id +
            "/" +
            id,
        );
      } else {
        assert(
          raw !== "" &&
            Math.abs(Number(raw) - value) <=
              1e-7 * Math.max(1, Math.abs(value)),
          "Actual " +
            spec.role +
            "/" +
            row.id +
            "/" +
            id +
            " equals native-fact arithmetic " +
            raw +
            " / " +
            value,
        );
      }
    }
    if (expected.daily !== null) {
      available++;
    }
    const growth =
      spec.role === "woody" ? metadata.growth : data.growth[row.id].none?.days;
    assert.equal(
      row.growth,
      growth === null || growth === undefined ? "" : String(growth),
      "Empty and non-applicable device choices preserve actual maturity information",
    );
    const selected = new Set(
      Object.entries(prefs.devices)
        .filter(([, value]) => value)
        .map(([id]) => id),
    );
    if (perHarvest === null) {
      assert.equal(row.method, "所选设备无适用方式");
    } else {
      for (const output of data.professions.none.selectionPlans[row.id]) {
        const candidates = (
          data.professions.none.selectionRoutes[output.item] || []
        )
          .filter((route) => selected.has(route.selectionId))
          .map((route) => ({
            value:
              route.net -
              (route.coalUnits || 0) * (250 - (route.coalReferencePrice || 0)),
            path: route.path,
          }));
        if (selected.has("raw")) {
          candidates.push({
            value: output.raw,
            path: "直接出售",
          });
        }
        const maximum = Math.max(
          ...candidates.map((candidate) => candidate.value),
        );
        const paths = candidates
          .filter((candidate) => candidate.value === maximum)
          .map((candidate) => candidate.path);
        assert(
          paths.some((path) => row.method.includes(path)),
          "Displayed recommendation belongs to a selected maximum route for native output " +
            output.item,
        );
      }
    }
  }
  assert.equal(
    (
      await actual.table
        .locator("th[data-column-id=method] .sort-button")
        .textContent()
    ).replace(/[\s↕▲▼]/gu, ""),
    "推荐加工",
  );
  return {
    role: spec.role,
    rows: rows.length,
    available,
    unavailable: rows.length - available,
    selected: Object.entries(prefs.devices)
      .filter(([, value]) => value)
      .map(([id]) => id),
  };
}
async function woodyYearFlow(page, embedded) {
  let actual = await affectedView(page, affectedSpecs[0], embedded);
  const { data } = await facts(actual.frame);
  assert.equal((await state(actual.frame)).schemaVersion, 10);
  const evidence = [
    {
      action: "initial-all",
      ...(await affectedValues(actual, affectedSpecs[0], data)),
    },
  ];
  assert.equal(evidence[0].selected.length, data.selectionDevices.length);
  await affectedChoose(actual, []);
  evidence.push({
    action: "woody-none",
    ...(await affectedValues(actual, affectedSpecs[0], data)),
  });
  actual = await affectedView(page, affectedSpecs[1], embedded);
  evidence.push({
    action: "shared-none-at-year",
    ...(await affectedValues(actual, affectedSpecs[1], data)),
  });
  await affectedChoose(actual, ["raw"]);
  evidence.push({
    action: "year-raw",
    ...(await affectedValues(actual, affectedSpecs[1], data)),
  });
  actual = await affectedView(page, affectedSpecs[0], embedded);
  evidence.push({
    action: "shared-raw-at-woody",
    ...(await affectedValues(actual, affectedSpecs[0], data)),
  });
  for (const spec of affectedSpecs) {
    actual = await affectedView(page, spec, embedded);
    const rowIds = await actual.table
      .locator("tbody tr")
      .evaluateAll((rows) =>
        rows.filter((row) => !row.hidden).map((row) => row.dataset.plantId),
      );
    const applicable = new Set(
      rowIds.flatMap((id) =>
        data.professions.none.selectionPlans[id].flatMap((output) =>
          (data.professions.none.selectionRoutes[output.item] || []).map(
            (route) => route.selectionId,
          ),
        ),
      ),
    );
    const single = data.selectionDevices.find(
      (device) =>
        device.id !== "raw" && !device.chain && applicable.has(device.id),
    );
    const chain =
      data.selectionDevices.find(
        (device) => device.chain && applicable.has(device.id),
      ) || data.selectionDevices.find((device) => device.chain);
    assert(
      single && chain,
      "The complete native catalogue includes single and ordered multi-step choices",
    );
    for (const [action, ids] of [
      ["raw", ["raw"]],
      ["single", [single.id]],
      ["chain", [chain.id]],
    ]) {
      await affectedChoose(actual, ids);
      evidence.push({
        action,
        ...(await affectedValues(actual, spec, data)),
      });
    }
    await affectedAll(actual);
    evidence.push({
      action: "all",
      ...(await affectedValues(actual, spec, data)),
    });
  }
  const saved = await state(actual.frame);
  if (embedded) {
    await actual.table.evaluate(
      (table) =>
        (window.__affectedCached = {
          table,
          row: table.tBodies[0].rows[0],
        }),
    );
    await route(page, "#/fish/prices");
    actual = await affectedView(page, affectedSpecs[1], true);
    assert.deepEqual(await state(actual.frame), saved);
    assert(
      await actual.table.evaluate(
        (table) =>
          table === window.__affectedCached.table &&
          table.tBodies[0].rows[0] === window.__affectedCached.row,
      ),
    );
    await page.reload({
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    actual = await affectedView(page, affectedSpecs[1], true);
    assert.deepEqual(await state(actual.frame), saved);
    await affectedValues(actual, affectedSpecs[1], data);
  }
  return {
    affectedViews: 2,
    sharedSchema10Devices: true,
    independentAmounts: true,
    cacheAndRefresh: embedded,
    scenarios: evidence,
  };
}
async function standaloneWoodyYear(page, profile, protocol, origin) {
  const resource = reportFiles.get("/reports/" + profile + "/planting.html");
  const url =
    protocol === "file"
      ? pathToFileURL(resource.file).href
      : origin + "/reports/" + profile + "/planting.html";
  await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.waitForFunction(
    () =>
      window.GuidePage?.isActive() &&
      window.GuidePageStartup?.current().phase === "ready",
    null,
    {
      timeout: 90000,
    },
  );
  return woodyYearFlow(page, false);
}
async function run(browser, identity, url, origin) {
  const context = await contextFor(browser, identity.profile);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  for (const [event, target] of [
    ["pageerror", "pageErrors"],
    ["requestfailed", "failedRequests"],
  ]) {
    page.on(event, (item) =>
      report[target].push({
        ...identity,
        error: event === "pageerror" ? item.message : item.failure()?.errorText,
        url: event === "requestfailed" ? item.url() : null,
      }),
    );
  }
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        text: message.text(),
      });
    }
  });
  report.running = identity;
  save();
  let check;
  try {
    if (identity.mode === "embedded") {
      await page.goto(
        url +
          (scope === "woody-year"
            ? "#/crops/woody/spring"
            : "#/crops/planting/spring"),
        {
          waitUntil: "domcontentloaded",
          timeout: 90000,
        },
      );
      check = {
        ...identity,
        status: "passed",
        evidence:
          scope === "woody-year"
            ? await woodyYearFlow(page, true)
            : await embeddedFlow(page),
      };
    } else {
      check = {
        ...identity,
        status: "passed",
        evidence:
          scope === "woody-year"
            ? await standaloneWoodyYear(
                page,
                identity.profile,
                identity.protocol,
                origin,
              )
            : await standaloneFlow(
                page,
                identity.profile,
                identity.protocol,
                origin,
              ),
      };
    }
  } catch (error) {
    check = {
      ...identity,
      status: "failed",
      error: error.stack,
    };
    try {
      check.diagnostic = await page.evaluate(() => {
        const node = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        const owner = node?.contentWindow || window;
        return {
          hash: location.hash,
          kind: owner.document.documentElement.dataset.appKind,
          current: owner.GuidePage?.current(),
          dialogs: [...owner.document.querySelectorAll("dialog[open]")].map(
            (node) => node.id,
          ),
        };
      });
    } catch (diagnosticError) {
      check.diagnosticError = diagnosticError.message;
    }
  } finally {
    await context.close();
  }
  report.checks.push(check);
  delete report.running;
  save();
  console.log(
    JSON.stringify({
      ...identity,
      status: check.status,
      error: check.error?.split("\n")[0],
    }),
  );
  if (check.status === "failed") {
    throw new Error(
      "Actual scoped acceptance failed: " + JSON.stringify(identity),
    );
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((request, response) => {
    const url = request.url?.split("?")[0];
    if (handbookPaths.has(url)) {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (reportFiles.has(url)) {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(reportFiles.get(url).bytes);
    } else if (url === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await listenHttp(server);
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chrome = browser.version();
    for (const mode of modes) {
      for (const protocol of protocols) {
        for (const profile of profiles) {
          for (const device of mode === "embedded" ? devices : ["pc"]) {
            await run(
              browser,
              {
                mode,
                protocol,
                profile,
                device,
              },
              protocol === "file"
                ? pathToFileURL(candidate).href
                : origin + "/index.html",
              origin,
            );
          }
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
      profiles.length *
        protocols.length *
        (modes.includes("embedded") ? devices.length : 0) +
      profiles.length *
        protocols.length *
        (modes.includes("standalone") ? 1 : 0),
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status =
    report.counts.passed === report.counts.expected &&
    !report.counts.failed &&
    !report.counts.pageErrors &&
    !report.counts.consoleErrors &&
    !report.counts.failedRequests
      ? "passed"
      : "failed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.error = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
