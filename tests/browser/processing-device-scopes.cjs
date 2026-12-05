// Actual same-batch artifact. Public projections and real UI, without overlays.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  press,
  openSettings,
  closeSettings,
  columnSnapshot,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const flag = process.argv[i];
  const key = flag?.slice(2);
  assert(
    flag?.startsWith("--") && process.argv[i + 1] && !Object.hasOwn(args, key),
  );
  args[key] = process.argv[i + 1];
}
for (const key of Object.keys(args)) {
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "protocols",
      "profiles",
      "presentations",
      "cases",
    ].includes(key),
  );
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
const build = path.resolve(args["build-root"]);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((value) => value.id);
const { chromium } = require(path.resolve(args.playwright));
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const allCases = [
  "crop-comparison",
  "device-catalogue",
  "fish-atlas",
  "animal-atlas",
];
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: (args.cases || allCases.join(",")).split(","),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
  cases: allCases,
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((id) => allowed.includes(id)),
  );
}
assert(fs.statSync(build).isDirectory());
for (const directory of [path.dirname(output), temporary]) {
  fs.mkdirSync(directory, {
    recursive: true,
  });
}
const report = {
  schemaVersion: 1,
  batch: "processing-device-scopes",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot: build,
  },
  selection,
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
    viewports: {
      pc: {
        width: 1440,
        height: 960,
      },
    },
  },
  methodology:
    "Four cases in fresh contexts for each native " +
    "profile/protocol/presentation identity. Actual artifact only; real " +
    "picker, filter, column-settings and lifecycle actions. Native default " +
    "lists are independent literals; support is accumulated from every " +
    "effective public route record, never current pagination DOM. No " +
    "performance or physical-device claim.",
  checks: [],
  errors: [],
  visuals: [],
  status: "running",
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = async (frame) => {
  let deadline;
  try {
    return await Promise.race([
      frame.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      ),
      new Promise((resolve, reject) => {
        deadline = setTimeout(
          () =>
            reject(
              new Error("Actual two-paint deadline exceeded after 5 seconds"),
            ),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(deadline);
  }
};
const attr = (key, id) => "[" + key + "=" + JSON.stringify(id) + "]";
let newExecutions = 0;
const specs = {
  "crop-comparison": {
    hash: "#/crops/planting/spring",
    kind: "planting",
    view: "planting",
  },
  "device-catalogue": {
    hash: "#/processing/devices",
    kind: "processing",
    view: "devices",
  },
  "fish-atlas": {
    hash: "#/processing/fish",
    kind: "fish",
    view: "processing",
    host: "fish-processing-atlas",
    away: "#/fish/prices",
    awayView: "prices",
  },
  "animal-atlas": {
    hash: "#/processing/animals",
    kind: "animals",
    view: "catalogue",
    host: "animal-processing-atlas",
    away: "#/animals/products",
    awayView: "products",
  },
};
async function route(page, spec) {
  await page.evaluate((value) => (location.hash = value), spec.hash);
  await page.waitForFunction(
    ({ kind, view }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === view &&
        host.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    spec,
    {
      timeout: 60000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  await paint(frame);
  return frame;
}
async function control(frame, host, fn) {
  const owner = frame.locator(host);
  const result = await fn(owner);
  await paint(frame);
  return result;
}
async function pickerAction(owner, pickerSelector, action) {
  const picker = owner.locator(pickerSelector);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator(attr("data-device-picker-action", action)));
  if (await picker.evaluate((node) => node.open)) {
    await picker.locator(":scope > summary").press("Escape");
  }
}
async function tableAction(frame, table, action) {
  const settings = await openSettings(frame, table);
  const button = settings.panel.locator(
    attr("data-guide-table-action", action),
  );
  assert.equal(
    await button.textContent(),
    action === "show-selected-devices" ? "显示已选设备" : "隐藏无用设备",
  );
  await press(button);
  await paint(frame);
  await closeSettings(settings);
}
async function compare(page, frame) {
  await press(frame.locator("#season-spring-panel-machines-tab"));
  const host = frame.locator("#season-spring-panel-machines");
  const table = host.locator('table[data-planting-table-role="comparison"]');
  await table.waitFor({
    state: "visible",
  });
  const tableId = await table.getAttribute("id");
  const read = () =>
    frame.evaluate(() => {
      const p = CropPage.preferences();
      const q = CropPage.query("comparison", "spring");
      return {
        state: p,
        devices: CropPage.methodCatalogue.selectionDevices.map((device) => ({
          id: device.id,
          chain: device.chain,
          machines: device.machines,
        })),
        definitions: q.definitions.map((column) => column.id),
        selected: q.selectedDeviceIds,
        used: q.usedDeviceIds,
        rows: q.rows.map((row) => ({
          id: row.id,
          values: row.valuesByMethod,
        })),
        sort: q.sort,
      };
    });
  const initial = await read();
  assert(initial.rows.length);
  assert.equal(await host.locator(".planting-device-picker").count(), 1);
  const actions = await host
    .locator(".planting-device-picker [data-device-picker-action]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.devicePickerAction),
    );
  assert.deepEqual(actions, ["all", "single", "multi", "none"]);
  async function assertScope() {
    const model = await read();
    const headers = await table
      .locator("thead th")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
    assert.deepEqual(new Set(headers), new Set(model.definitions));
    for (const cells of await table
      .locator("tbody tr")
      .evaluateAll((rows) =>
        rows.map((row) => [...row.cells].map((cell) => cell.dataset.columnId)),
      )) {
      assert.deepEqual(cells, headers);
    }
    const settings = await openSettings(frame, tableId);
    const ids = await settings.panel
      .locator("[data-guide-column-visible]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.guideColumnVisible),
      );
    assert.deepEqual(new Set(ids), new Set(model.definitions));
    await closeSettings(settings);
    return model;
  }
  const selected = [];
  for (const action of ["single", "multi", "none"]) {
    await control(frame, "#season-spring-panel-machines", (owner) =>
      pickerAction(owner, ".planting-device-picker", action),
    );
    const model = await assertScope();
    const expected = initial.devices
      .filter((device) =>
        action === "single"
          ? !device.chain && device.machines.length === 1
          : action === "multi"
            ? device.chain
            : false,
      )
      .map((device) => device.id);
    assert.deepEqual(model.selected, expected);
    if (action === "none") {
      assert(model.rows.every((row) => row.values.best === null));
    }
    selected.push({
      action,
      selected: model.selected,
      actualColumns: model.definitions,
    });
  }
  await control(frame, "#season-spring-panel-machines", async (owner) => {
    const picker = owner.locator(".planting-device-picker");
    await press(picker.locator(":scope > summary"));
    await picker.locator('[data-device-picker-option][value="12"]').check();
    await picker.locator(":scope > summary").press("Escape");
  });
  let model = await assertScope();
  assert.deepEqual(model.selected, ["12"]);
  for (const row of model.rows) {
    assert.equal(row.values.best, row.values["12"]);
  }
  assert(model.rows.some((row) => row.values.best != null));
  const target = table.locator('thead th[data-column-id="12"]');
  const headerHandle = await target.elementHandle();
  const settings = await openSettings(frame, tableId);
  await settings.panel.locator('[data-guide-column-visible="12"]').uncheck();
  await closeSettings(settings);
  assert(await target.isHidden());
  await tableAction(frame, tableId, "show-selected-devices");
  assert(await target.isVisible());
  const search = host.locator("input.planting-search");
  await search.fill("__no_crop_match__");
  await paint(frame);
  assert.equal((await read()).rows.length, 0);
  await tableAction(frame, tableId, "hide-unused-devices");
  assert(await target.isHidden());
  await search.fill("");
  await paint(frame);
  assert(await target.isHidden());
  await tableAction(frame, tableId, "show-selected-devices");
  assert(await target.isVisible());
  await control(frame, "#season-spring-panel-machines", (owner) =>
    pickerAction(owner, ".planting-device-picker", "none"),
  );
  assert.equal(await table.locator('th[data-column-id="12"]').count(), 0);
  await control(frame, "#season-spring-panel-machines", async (owner) => {
    const picker = owner.locator(".planting-device-picker");
    await press(picker.locator(":scope > summary"));
    await picker.locator('[data-device-picker-option][value="12"]').check();
    await picker.locator(":scope > summary").press("Escape");
  });
  assert(
    await headerHandle.evaluate(
      (node) =>
        node.isConnected &&
        node === node.closest("table").querySelector('th[data-column-id="12"]'),
    ),
  );
  await headerHandle.dispose();
  model = await assertScope();
  const saved = model.state;
  await press(frame.locator("#season-spring-panel-all-tab"));
  const same = await frame
    .locator(
      '#season-spring-panel-all .planting-device-picker [data-device-picker-option][value="12"]',
    )
    .isChecked();
  assert(same, "Seasonal and comparison views share the actual chosen devices");
  await press(frame.locator("#season-spring-panel-machines-tab"));
  await route(page, {
    hash: "#/crops/honey",
    kind: "planting",
    view: "honey",
  });
  const returned = await route(page, specs["crop-comparison"]);
  await press(returned.locator("#season-spring-panel-machines-tab"));
  assert.equal(returned, frame);
  assert.deepEqual((await read()).state, saved);
  return {
    initialRows: initial.rows.length,
    actions: selected,
    independentSingleDeviceBest: true,
    actualSelectedHeaderBodySettings: true,
    manualHideAndShow: true,
    wholeFilteredEmptyHideUnused: true,
    originalHeaderReused: true,
    seasonalSharedChoice: true,
    sameScopeRestore: true,
  };
}
async function catalogue(page, frame) {
  const table = frame.locator("#equipment-table");
  await table.locator("tbody tr").first().waitFor();
  const before = await columnSnapshot(table);
  assert.deepEqual(
    before.slice(0, 3).map((value) => value.id),
    ["name", "source", "materials"],
  );
  const settings = await openSettings(frame, "equipment-table");
  const move = settings.panel.locator(
    '.guide-column-setting[data-guide-column-id="materials"] [data-guide-column-move="up"]',
  );
  await press(move);
  await closeSettings(settings);
  const changed = await columnSnapshot(table);
  assert.deepEqual(
    changed.slice(0, 3).map((value) => value.id),
    ["name", "materials", "source"],
  );
  await route(page, {
    hash: "#/processing/crops/spring",
    kind: "processing",
    view: "processing",
  });
  const returned = await route(page, specs["device-catalogue"]);
  assert.equal(returned, frame);
  assert.deepEqual(await columnSnapshot(table), changed);
  return {
    defaultFirstColumns: before.slice(0, 3),
    manualOrderRestored: true,
    rows: await table.locator("tbody tr").count(),
  };
}
async function atlasSnapshot(frame) {
  return frame.evaluate(() => {
    const q = GuidePage.processing();
    return {
      state: q.state,
      definitions: q.matrixDefinitions.map((column) => ({
        id: column.id,
        device: column.device === true,
      })),
      selected: q.selectedDevices.map((device) => device.id),
      used: q.usedDeviceIds,
      support: q.allRows
        .filter((row) => row.deviceId)
        .map((row) => ({
          deviceId: row.deviceId,
          kindIds: row.kindIds,
          steps: row.steps.length,
        })),
      matrixIds: q.matrixRows.map((row) => row.id),
    };
  });
}
function expectedDefaults(snapshot, kind, fish) {
  const supported = new Set(
    snapshot.support
      .filter((row) => kind === "all" || row.kindIds.includes(kind))
      .map((row) => row.deviceId),
  );
  if (!fish) {
    return snapshot.definitions
      .filter(
        (column) =>
          column.device &&
          snapshot.support.some(
            (row) => row.deviceId === column.id && row.steps === 1,
          ) &&
          supported.has(column.id),
      )
      .map((column) => column.id);
  }
  const policy = {
    fish: ["FishSmoker", "Cornucopia_DeluxeSmoker", "BaitMaker", "19", "15"],
    roe: ["15"],
    "pond-product": ["15", "Cornucopia_DeluxeSmoker", "Cornucopia_CompactMill"],
  };
  policy.all = [
    ...new Set([...policy.fish, ...policy.roe, ...policy["pond-product"]]),
  ];
  return policy[kind].filter((id) => supported.has(id));
}
async function atlas(page, frame, spec, identity) {
  const fish = spec.kind === "fish";
  const root = frame.locator("#" + spec.host);
  const tableId = spec.host + "-matrix";
  await press(root.locator('[data-atlas-view="compare"]'));
  await root.locator("#" + tableId).waitFor({
    state: "visible",
  });
  const kinds = fish
    ? ["all", "fish", "roe", "pond-product"]
    : ["all", "Coop", "Barn"];
  const initial = await atlasSnapshot(frame);
  assert(initial.support.length);
  const typeEvidence = [];
  async function chooseKind(kind) {
    await control(frame, "#" + spec.host, (owner) =>
      owner.locator("[data-atlas-kind]").selectOption(kind),
    );
  }
  async function assertDefault(kind) {
    const current = await atlasSnapshot(frame);
    const expected = expectedDefaults(current, kind, fish);
    assert.deepEqual(
      current.selected,
      initial.definitions
        .filter((column) => column.device && expected.includes(column.id))
        .map((column) => column.id),
    );
    const headers = await root
      .locator("table thead th")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
    const expectedOrder = current.state.columns.matrix.filter((id) =>
      ["name", "raw", "source", ...expected].includes(id),
    );
    assert.deepEqual(headers, expectedOrder);
    for (const cells of await root
      .locator("table tbody tr")
      .evaluateAll((rows) =>
        rows.map((row) => [...row.cells].map((cell) => cell.dataset.columnId)),
      )) {
      assert.deepEqual(cells, headers);
    }
    assert.deepEqual(
      current.state.columns.matrix.slice(0, 2 + expected.length),
      ["name", "raw", ...expected],
    );
    return {
      kind,
      selected: expected,
      columns: headers,
    };
  }
  for (const kind of kinds) {
    await chooseKind(kind);
    typeEvidence.push(await assertDefault(kind));
  }
  await chooseKind("all");
  let baseline = await atlasSnapshot(frame);
  const pickerIds = await root
    .locator(".atlas-devices [data-device-picker-option]")
    .evaluateAll((nodes) => nodes.map((node) => node.value));
  await control(frame, "#" + spec.host, (owner) =>
    pickerAction(owner, ".atlas-source", "none"),
  );
  let filtered = await atlasSnapshot(frame);
  assert.deepEqual(filtered.state.devices, baseline.state.devices);
  assert.deepEqual(filtered.state.columns, baseline.state.columns);
  assert.deepEqual(
    filtered.state.visibleColumns,
    baseline.state.visibleColumns,
  );
  assert.equal(filtered.matrixIds.length, 0);
  assert.deepEqual(
    await root
      .locator(".atlas-devices [data-device-picker-option]")
      .evaluateAll((nodes) => nodes.map((node) => node.value)),
    pickerIds,
  );
  await control(frame, "#" + spec.host, (owner) =>
    pickerAction(owner, ".atlas-source", "all"),
  );
  const probe = baseline.selected[0];
  assert(probe);
  let settings = await openSettings(frame, tableId);
  await settings.panel
    .locator(attr("data-guide-column-visible", probe))
    .uncheck();
  await closeSettings(settings);
  assert(await root.locator("th" + attr("data-column-id", probe)).isHidden());
  await root.locator("[data-atlas-search]").fill("__no_atlas_match__");
  await paint(frame);
  assert.deepEqual(
    (await atlasSnapshot(frame)).state.devices,
    baseline.state.devices,
  );
  await tableAction(frame, tableId, "hide-unused-devices");
  const hidden = await atlasSnapshot(frame);
  for (const id of hidden.selected) {
    assert(!hidden.state.visibleColumns.matrix.includes(id));
  }
  await root.locator("[data-atlas-search]").fill("");
  await paint(frame);
  await tableAction(frame, tableId, "show-selected-devices");
  const shown = await atlasSnapshot(frame);
  for (const id of shown.selected) {
    assert(shown.state.visibleColumns.matrix.includes(id));
  }
  const manual = pickerIds.find((id) => !baseline.selected.includes(id));
  if (manual) {
    await control(frame, "#" + spec.host, async (owner) => {
      const picker = owner.locator(".atlas-devices");
      await press(picker.locator(":scope > summary"));
      await picker
        .locator("[data-device-picker-option]" + attr("value", manual))
        .check();
      await picker.locator(":scope > summary").press("Escape");
    });
    assert(
      (await atlasSnapshot(frame)).state.visibleColumns.matrix.includes(manual),
    );
    assert.equal(
      await root.locator("th" + attr("data-column-id", manual)).count(),
      1,
    );
  }
  const saved = (await atlasSnapshot(frame)).state;
  await route(page, {
    hash: spec.away,
    kind: spec.kind,
    view: spec.awayView,
  });
  const returned = await route(page, spec);
  assert.equal(returned, frame);
  assert.deepEqual((await atlasSnapshot(frame)).state, saved);
  assert.equal(await root.locator(".atlas-controls").count(), 1);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  frame = await route(page, spec);
  assert.deepEqual(
    (await atlasSnapshot(frame)).state,
    saved,
    "Current-version legal custom atlas state restores after real reload",
  );
  const environmentEvidence = [];
  if (identity.profile === "modded") {
    for (const desired of [["SVE"], packs]) {
      const picker = page.locator("#app-mod-picker");
      if (!(await picker.evaluate((node) => node.open))) {
        await press(picker.locator(":scope > summary"));
      }
      await press(page.locator("#app-mod-none"));
      for (const id of desired) {
        await picker.locator(attr("data-content-pack", id)).check();
      }
      await press(page.locator("#app-mod-apply"));
      frame = await route(page, spec);
      const actual = await atlasSnapshot(frame);
      const defaults = expectedDefaults(actual, "all", fish);
      const expectedContext = await frame.evaluate(
        (desired) =>
          JSON.stringify([
            JSON.stringify([
              "modded",
              GuideEffectiveInput.packIds.filter((id) => desired.includes(id)),
            ]),
            "all",
          ]),
        desired,
      );
      assert.equal(actual.state.contextKind, "all");
      assert.equal(actual.state.contextId, expectedContext);
      assert.deepEqual(new Set(actual.selected), new Set(defaults));
      const persisted = await frame.evaluate(() =>
        JSON.parse(localStorage.getItem(GuidePage.storageKey)),
      );
      assert.equal(
        persisted.atlas.contextId,
        expectedContext,
        "Passive effective-scope activation persists the current environment marker",
      );
      environmentEvidence.push({
        selectedContentPacks: desired,
        contextId: actual.state.contextId,
        defaults,
      });
    }
  }
  return {
    types: typeEvidence,
    sourceDoesNotChangeScope: true,
    allPickerIds: pickerIds,
    searchDoesNotResetChoices: true,
    explicitWholeFilteredHideUnused: true,
    showSelected: true,
    manualDeviceAutoVisible: manual || null,
    sameFrameReactivation: true,
    currentStateReloadRestore: true,
    effectiveContentPackResets: environmentEvidence,
  };
}
async function capture(page, identity) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  const spec = specs[identity.caseId];
  const frame = await route(page, spec);
  if (identity.caseId === "crop-comparison") {
    await press(frame.locator("#season-spring-panel-machines-tab"));
  }
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  await paint(frame);
  const file = path.join(
    temporary,
    identity.presentation + "-" + identity.caseId + "-table.png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...identity,
    view: "table",
    path: file,
    inspection: "pending",
  });
  if (identity.caseId === "crop-comparison") {
    let owner = frame.locator("#season-spring-panel-machines");
    const picker = owner.locator(".planting-device-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope > summary"));
    }
    const popup = path.join(
      temporary,
      identity.presentation + "-crop-comparison-picker.png",
    );
    await page.screenshot({
      path: popup,
    });
    report.visuals.push({
      ...identity,
      view: "device-picker",
      path: popup,
      inspection: "pending",
    });
    await picker.locator(":scope > summary").press("Escape");
  }
  save();
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      return response.end();
    }
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(bytes);
    }
    response.statusCode = 404;
    response.end();
  });
  const port = await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
  });
  report.environment.chrome = browser.version();
  save();
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          for (const caseId of selection.cases) {
            const identity = {
              protocol,
              profile,
              presentation,
              caseId,
            };
            newExecutions++;
            const context = await browser.newContext({
              viewport: report.environment.viewports[presentation],
              deviceScaleFactor: 1,
              locale: "zh-CN",
              timezoneId: "Asia/Shanghai",
            });
            const page = await context.newPage();
            page.setDefaultTimeout(25000);
            page.on("pageerror", (error) =>
              report.errors.push({
                ...identity,
                type: "page",
                message: error.message,
              }),
            );
            page.on("console", (message) => {
              if (message.type() === "error") {
                report.errors.push({
                  ...identity,
                  type: "console",
                  message: message.text(),
                });
              }
            });
            page.on("requestfailed", (request) => {
              if (request.failure()?.errorText !== "net::ERR_ABORTED") {
                report.errors.push({
                  ...identity,
                  type: "request",
                  message: request.failure()?.errorText,
                });
              }
            });
            report.running = identity;
            save();
            try {
              await context.addInitScript(
                (value) => {
                  if (window === top) {
                    localStorage.setItem(
                      "stardew-guide-environment-v3",
                      JSON.stringify({
                        contentPacks: value,
                      }),
                    );
                  }
                },
                profile === "vanilla" ? [] : packs,
              );
              const spec = specs[caseId];
              await page.goto(
                (protocol === "file"
                  ? pathToFileURL(candidate).href
                  : `http://127.0.0.1:${port}/index.html`) + spec.hash,
                {
                  waitUntil: "domcontentloaded",
                  timeout: 60000,
                },
              );
              const frame = await route(page, spec);
              const evidence =
                caseId === "crop-comparison"
                  ? await compare(page, frame)
                  : caseId === "device-catalogue"
                    ? await catalogue(page, frame)
                    : await atlas(page, frame, spec, identity);
              await capture(page, identity);
              report.checks.push({
                ...identity,
                status: "passed",
                evidence,
              });
            } catch (error) {
              report.checks.push({
                ...identity,
                status: "failed",
                error: error.stack,
              });
            } finally {
              await context.close();
              delete report.running;
              save();
              console.log(
                JSON.stringify({
                  ...identity,
                  status: report.checks.at(-1).status,
                }),
              );
            }
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    report.finishedAt = new Date().toISOString();
    report.executionStages = [
      ...(report.executionStages || []),
      {
        id: "initial",
        startedAt: report.startedAt,
        artifact: report.artifact,
        executed: newExecutions,
        passed: report.checks.filter((check) => check.status === "passed")
          .length,
        failed: report.checks.filter((check) => check.status === "failed")
          .length,
        aborted: 0,
      },
    ];
    report.actualExecutionCount = report.executionStages.reduce(
      (sum, stage) => sum + stage.executed,
      0,
    );
    report.status =
      report.checks.length ===
        selection.protocols.length *
          selection.profiles.length *
          selection.presentations.length *
          selection.cases.length &&
      report.checks.every((check) => check.status === "passed") &&
      !report.errors.length
        ? "passed"
        : "failed";
    save();
  }
  console.log(
    JSON.stringify({
      status: report.status,
      identities: report.checks.length,
      errors: report.errors.length,
    }),
  );
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.failure = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
