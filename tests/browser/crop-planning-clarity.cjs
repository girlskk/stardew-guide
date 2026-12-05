// Actual packaged handbook acceptance: native processing ways and independent control groups.
// Browser interaction is public UI; expected planting numbers use explicit raw facts only.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  openSettings,
  closeSettings,
  resetSettings,
} = require("../helpers/table-settings.cjs");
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
        "devices",
        "only",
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
const only = args.only || "all";
assert(["all", "modes"].includes(only));
const profiles = (args.profiles || "vanilla,modded").split(",");
const protocols = (args.protocols || "file,http").split(",");
const devices = (args.devices || "pc").split(",");
for (const [values, allowed] of [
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
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const visual = path.join(temp, "visual");
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
fs.mkdirSync(visual, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: only === "modes" ? "crop-planting-modes" : "crop-planning-clarity",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
    buildRoot: path.resolve(args["build-root"]),
  },
  selection: {
    profiles,
    protocols,
    devices,
    only,
  },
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
  scope:
    only === "modes"
      ? "Actual candidate bytes, no source overlays. Two planting modes, " +
        "all/four single-season windows, explicit date captions and persistent " +
        "summaries, independent native-ID price/work arithmetic, zero-harvest " +
        "labels, current preference restore and planning reset. " +
        "No performance measurement."
      : "Actual candidate bytes, no source overlays. Independent native-ID " +
        "arithmetic for all planting comparison cells; domain control groups " +
        "and reset isolation; seven entries and shared animal frame. No " +
        "performance measurement.",
  checks: [],
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const press = (target) => target.click();
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const disk = (frame) =>
  frame.evaluate(() => localStorage.getItem(window.GuidePage.storageKey));
const conditions = (frame) =>
  frame.evaluate(() => window.GuidePage.current().conditions);
const close = (actual, expected, label) => {
  if (expected === null) {
    return assert.equal(actual, "", label);
  }
  assert.notEqual(actual, "", label);
  assert(
    Number.isFinite(Number(actual)) &&
      Math.abs(Number(actual) - expected) <=
        1e-7 * Math.max(1, Math.abs(expected)),
    label + ": " + actual + " != " + expected,
  );
};
function stage(identity, name) {
  report.running = {
    ...identity,
    stage: name,
  };
  save();
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const [domain, view, season] = location.hash
        .split("?")[0]
        .replace(/^#\//, "")
        .split("/");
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
              : view === "devices"
                ? "devices"
                : "processing"
          : view;
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-home").hidden &&
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === pageView &&
        (!["planting", "processing"].includes(kind) ||
          api.current().context.season === (season || "spring")) &&
        host.contentWindow.GuidePageStartup.current().phase === "ready"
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
async function route(page, hash) {
  await page.evaluate((value) => (location.hash = value), hash);
  return settled(page);
}
function filterGroup(scope, host) {
  return host.locator(
    "[data-guide-control-group=" + JSON.stringify(scope) + "]",
  );
}
async function pickerAction(owner, selector, action) {
  const picker = owner.locator(selector);
  assert.equal(await picker.count(), 1);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(
    picker.locator(
      "[data-device-picker-action=" + JSON.stringify(action) + "]",
    ),
  );
  if (await picker.evaluate((node) => node.open)) {
    await press(picker.locator(":scope > summary"));
  }
}
async function homeAndEntries(page) {
  await page.locator("#app-home").waitFor({
    state: "visible",
  });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("[data-home-domain]")].length === 7 &&
      [...document.querySelectorAll("[data-home-domain]")].every(
        (node) => node.dataset.loadState === "ready" && !node.disabled,
      ),
    null,
    {
      timeout: 90000,
    },
  );
  const names = await page.locator("[data-home-domain]").evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: node.dataset.homeDomain,
      name: node.querySelector(".app-module-name").textContent,
      image: node.querySelector("img")?.naturalWidth ?? null,
      iconViewBox: node
        .querySelector("svg.app-catalogue-icon")
        ?.getAttribute("viewBox"),
    })),
  );
  assert.deepEqual(
    names.map((row) => row.id),
    [
      "catalogue",
      "crops",
      "processing",
      "fish",
      "animals",
      "cooking",
      "combat",
    ],
  );
  assert.equal(names[0].iconViewBox, "0 0 32 32");
  assert(names.slice(1).every((row) => row.image > 0));
  assert.equal(await page.locator("[data-domain]").count(), 7);
  await press(page.locator('[data-home-domain="processing"]'));
  await settled(page);
  assert.equal(
    await page.evaluate(() => location.hash),
    "#/processing/devices",
  );
  const menu = async () => {
    return page.locator("#app-tabs button").evaluateAll((nodes) =>
      nodes.map((node) => ({
        label: node.textContent,
      })),
    );
  };
  const processing = await menu();
  assert(processing.some((item) => item.label === "作物加工图鉴"));
  assert(processing.some((item) => item.label === "动物产物加工图鉴"));
  await route(page, "#/crops/planting/all");
  const crops = await menu();
  assert(crops.some((item) => item.label === "种植收益规划"));
  assert(
    !crops.some((item) => /生长与获取|加工选择|作物加工图鉴/.test(item.label)),
  );
  const frame = await settled(page);
  assert.equal(
    await frame
      .locator(
        '#cultivation,[data-planting-table-role="growth"],[data-view="growth"]',
      )
      .count(),
    0,
  );
  return {
    entries: names,
    cropMenu: crops.map((item) => item.label),
    processingMenu: processing.map((item) => item.label),
    growthRetired: true,
  };
}
function expectedCell(
  data,
  seed,
  id,
  startDay,
  fertilizer,
  seasons,
  mode,
  seasonQuery = "all",
) {
  const plan = data.professions.none.selectionPlans[seed];
  const allRoutes = data.professions.none.selectionRoutes;
  const growth = data.growth[seed]?.[fertilizer];
  const allowed =
    id === "best"
      ? new Set(data.selectionDevices.map((device) => device.id))
      : new Set([id]);
  assert(plan && growth, "Canonical comparison plan and calendar " + seed);
  let gross = 0;
  let work = 0;
  let bulk = false;
  for (const output of plan) {
    let route = null;
    let best = -Infinity;
    for (const candidate of allRoutes[output.item] || []) {
      if (!allowed.has(candidate.selectionId)) {
        continue;
      }
      const net =
        candidate.net -
        (candidate.coalUnits || 0) *
          (250 - (candidate.coalReferencePrice || 0));
      if (net > best) {
        route = candidate;
        best = net;
      }
    }
    if (allowed.has("raw") && best <= output.raw) {
      route = null;
    }
    if (!route && !allowed.has("raw")) {
      return null;
    }
    gross += output.amount * (route ? best : output.raw);
    if (route) {
      for (const value of Object.values(route.work)) {
        work += output.amount * value.days;
        bulk ||= !!value.bulk;
      }
    }
  }
  const order = ["spring", "summer", "fall", "winter"];
  const native = new Set(seasons);
  const selected =
    seasonQuery === "all"
      ? order.filter((season) => native.has(season))
      : [seasonQuery];
  assert(["new-each-season", "continuous-regrowth"].includes(mode));
  let harvestTotal = 0;
  let seedTotal = 0;
  for (const current of selected) {
    const position = order.indexOf(current);
    const first =
      native.size === 4
        ? current === "spring"
        : !native.has(order[(position + 3) % 4]);
    const regrowth =
      mode === "continuous-regrowth" && growth.regrow > 0 && !first;
    const effectiveDay = regrowth && seasonQuery === "all" ? 1 : startDay;
    if (regrowth) {
      let elapsed = 0;
      for (let day = effectiveDay; day <= 28; day++) {
        elapsed++;
        if (elapsed === growth.regrow) {
          harvestTotal++;
          elapsed = 0;
        }
      }
    } else {
      let countdown = growth.days;
      let planted = false;
      for (let day = effectiveDay; day <= 28; day++) {
        if (!planted) {
          planted = true;
          seedTotal++;
          continue;
        }
        countdown--;
        if (countdown !== 0) {
          continue;
        }
        harvestTotal++;
        if (growth.regrow > 0) {
          countdown = growth.regrow;
        } else if (day + growth.days <= 28) {
          seedTotal++;
          countdown = growth.days;
        } else {
          countdown = Infinity;
        }
      }
    }
  }
  const harvests = harvestTotal / selected.length;
  const seeds = seedTotal / selected.length;
  const net =
    seeds && growth.seedCost === null
      ? null
      : harvests * gross - seeds * (growth.seedCost || 0);
  return {
    net,
    days: harvests * work,
    bulk: harvests > 0 && bulk,
    harvests,
  };
}
// The crop renderer updates prices only on the displayed page.
async function readCropPages(frame, table, read, argument) {
  const id = await table.getAttribute("id");
  const pager = frame.locator(`[data-guide-table-pagination="${id}"]`);
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  const records = [];
  for (let number = 1; number <= pages; number++) {
    assert.equal(await position.inputValue(), String(number));
    const current = await table
      .locator("tbody tr:visible")
      .evaluateAll(read, argument);
    assert(current.length > 0);
    records.push(...current);
    if (number < pages) {
      await press(
        pager.getByRole("button", {
          name: "下一页",
        }),
      );
      await paint(frame);
    }
  }
  assert.equal(new Set(records.map((row) => row.seed)).size, records.length);
  if (pages > 1) {
    await position.fill("1");
    await press(
      pager.getByRole("button", {
        name: "跳转",
      }),
    );
    await paint(frame);
    assert.equal(await position.inputValue(), "1");
  }
  return records;
}
async function comparisonNumbers(page) {
  const frame = await route(page, "#/crops/planting/all");
  await press(frame.locator("#season-all-panel-machines-tab"));
  const host = frame.locator("#season-all-panel-machines");
  const table = host.locator('table[data-planting-table-role="comparison"]');
  const data = await frame
    .locator("#planting-method-data")
    .evaluate((node) => JSON.parse(node.textContent));
  const catalogue = await frame
    .locator("#planting-catalogue-data")
    .evaluate((node) => JSON.parse(node.textContent));
  const seasonsBySeed = new Map(
    (
      await frame
        .locator("#planting-unlock-data")
        .evaluate((node) => JSON.parse(node.textContent))
    ).map((plant) => [plant.seed, plant.seasons]),
  );
  assert(!Object.hasOwn(catalogue, "machines"));
  assert(!Object.hasOwn(data, "options"));
  assert.deepEqual(
    new Set(
      await table
        .locator("thead th")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId)),
    ),
    new Set([
      "name",
      ...data.selectionDevices.map((device) => device.id),
      "best",
      "acquisition",
    ]),
  );
  const newSingles = data.selectionDevices.filter(
    (device) =>
      !device.chain &&
      ![
        "raw",
        "12",
        "15",
        "Dehydrator",
        "Cornucopia_Juicer",
        "Cornucopia_DryingRack",
        "Cornucopia_Alembic",
        "Cornucopia_WaxBarrel",
      ].includes(device.id),
  );
  const chains = data.selectionDevices.filter((device) => device.chain);
  assert(
    newSingles.length && chains.length,
    "Actual source exposes formerly omitted single and ordered multi-step ways",
  );
  const rounds = [];
  const fertilizer =
    data.fertilizers.find((item) => item.id === "466")?.id ||
    data.fertilizers.find((item) => item.id !== "none")?.id;
  assert(fertilizer);
  for (const [day, boost] of [
    [1, "none"],
    [3, fertilizer],
    [28, fertilizer],
  ]) {
    const panel = filterGroup("planning", host);
    await panel.locator(".planting-start-day").selectOption(String(day));
    await panel.locator(".planting-fertilizer").selectOption(boost);
    await paint(frame);
    const mode = (await state(frame)).planning.plantingMode;
    const rows = await readCropPages(frame, table, (rows) =>
      rows
        .filter((row) => !row.hidden)
        .map((row) => ({
          seed: row.dataset.plantId,
          cells: Object.fromEntries(
            [...row.cells]
              .filter(
                (cell) =>
                  !["name", "acquisition"].includes(cell.dataset.columnId),
              )
              .map((cell) => [
                cell.dataset.columnId,
                {
                  raw: cell.dataset.sortValue,
                  total: cell.dataset.totalDays ?? null,
                  time:
                    cell.querySelector(".processing-total-time")?.textContent ||
                    "",
                  title:
                    cell.querySelector(".processing-total-time")?.title || "",
                  retired: !!cell.querySelector(".processing-time-pair"),
                },
              ]),
          ),
        })),
    );
    assert(rows.length);
    let values = 0;
    let unavailable = 0;
    let bulk = 0;
    let zero = 0;
    let newSingleValues = 0;
    let chainValues = 0;
    for (const row of rows) {
      for (const [id, cell] of Object.entries(row.cells)) {
        const value = expectedCell(
          data,
          row.seed,
          id,
          day,
          boost,
          seasonsBySeed.get(row.seed),
          mode,
        );
        assert(!cell.retired);
        assert(
          !/单次|每批|\s\/\s/.test(cell.time),
          "Comparison secondary text contains total work only",
        );
        if (!value) {
          assert.equal(cell.raw, "");
          assert.equal(cell.time, "");
          unavailable++;
          continue;
        }
        close(cell.raw, value.net, row.seed + "/" + id);
        close(cell.total, value.days, row.seed + "/" + id + "/device-days");
        if (value.bulk) {
          assert.equal(cell.time, "总时长：取决于批量安排");
          assert(cell.title.includes("隔夜批量"));
          bulk++;
        } else {
          assert(cell.time.startsWith("季均加工："));
          if (value.harvests === 0) {
            assert.match(cell.time, /0\s*天/);
            zero++;
          }
        }
        values++;
        if (newSingles.some((device) => device.id === id)) {
          newSingleValues++;
        }
        if (chains.some((device) => device.id === id)) {
          chainValues++;
        }
      }
    }
    assert(values && unavailable && newSingleValues && chainValues);
    if (day === 28) {
      assert(
        zero,
        "Single-season rows still have no final-day harvest while cross-season rows can continue",
      );
    } else {
      assert(bulk);
    }
    rounds.push({
      day,
      fertilizer: boost,
      rows: rows.length,
      values,
      unavailable,
      bulk,
      zero,
      newSingleValues,
      chainValues,
    });
  }
  const panel = filterGroup("planning", host);
  await press(panel.locator('[data-guide-plan-reset="crops:comparison"]'));
  await paint(frame);
  return {
    singleWays: data.selectionDevices.filter(
      (device) => device.id !== "raw" && !device.chain,
    ).length,
    multiWays: chains.length,
    columns: data.selectionDevices.length + 3,
    rounds,
  };
}
const resetSpecs = [
  {
    role: "seasonal",
    hash: "#/crops/planting/all",
    tab: "#season-all-panel-all-tab",
    host: "#season-all-panel-all",
    key: "crops",
    devices: true,
    date: true,
  },
  {
    role: "comparison",
    hash: "#/crops/planting/all",
    tab: "#season-all-panel-machines-tab",
    host: "#season-all-panel-machines",
    key: "machines",
    date: true,
  },
  {
    role: "woody",
    hash: "#/crops/woody/all",
    host: "#woody-all",
    key: "woody",
    devices: true,
  },
  {
    role: "year-round",
    hash: "#/crops/year/all",
    host: "#year-round",
    key: "year-round",
    devices: true,
  },
  ...["compare", "routes"].map((view) => ({
    role: "processing-" + view,
    hash: "#/processing/crops/all",
    host: "#priority-all",
    processing: true,
    view,
    devices: true,
  })),
];
function tableState(value) {
  return {
    columns: value.columns,
    visibleColumns: value.visibleColumns,
    sorts: value.sorts,
    groups: value.groups
      ? Object.fromEntries(
          Object.entries(value.groups).map(([id, group]) => [id, group.sort]),
        )
      : undefined,
    transitionSort: value.transition?.sort,
    routeOrder: value.routeOrder,
    matrixOrder: value.matrixOrder,
  };
}
async function tableNonDefaults(frame, table) {
  const settings = await openSettings(frame, table);
  const check = settings.panel
    .locator("[data-guide-column-visible]:checked:not(:disabled)")
    .last();
  const id = await check.getAttribute("data-guide-column-visible");
  await press(check);
  const move = settings.panel
    .locator('[data-guide-column-move="up"]:not(:disabled)')
    .first();
  await press(move);
  await closeSettings(settings);
  const sortId = await table
    .locator("thead th:not([hidden])")
    .evaluateAll(
      (nodes) =>
        nodes.find((node) => node.dataset.columnId !== "name").dataset.columnId,
    );
  const header = table.locator(
    "thead th[data-column-id=" + JSON.stringify(sortId) + "]",
  );
  const button = header.locator("button.sort-button");
  await button.click();
  return {
    hidden: id,
    sortId,
  };
}
async function restoreTable(frame, table) {
  await resetSettings(frame, table);
  await paint(frame);
}
async function resetIsolation(page) {
  const evidence = [];
  for (const spec of resetSpecs) {
    let frame = await route(page, spec.hash);
    if (spec.tab) {
      await press(frame.locator(spec.tab));
    }
    const host = frame.locator(spec.host);
    if (spec.processing) {
      await press(
        host.locator(
          "[data-processing-view=" + JSON.stringify(spec.view) + "]",
        ),
      );
    }
    const table = spec.processing
      ? host
          .locator(
            spec.view === "compare"
              ? "table.processing-matrix"
              : 'table[data-column-group="processing-routes"],table:not(.processing-matrix)',
          )
          .first()
      : host.locator(
          "table[data-planting-table-role=" + JSON.stringify(spec.role) + "]",
        );
    await table.waitFor({
      state: "visible",
    });
    const tableChange = await tableNonDefaults(frame, table);
    const initial = await state(frame);
    const global = await conditions(frame);
    const defaultState = await frame.evaluate(
      (processing) =>
        processing
          ? window.ProcessingState.defaults(
              JSON.parse(
                document.getElementById("processing-catalogue-data")
                  .textContent,
              ),
            )
          : window.CropPlantingState.defaults(window.CropPage.catalogue),
      !!spec.processing,
    );
    const resetId = spec.processing ? "processing" : "crops:" + spec.role;
    let panel = filterGroup("planning", host);
    if (spec.devices) {
      await pickerAction(
        panel,
        spec.processing ? ".machine-picker" : ".planting-device-picker",
        "none",
      );
    }
    if (spec.date) {
      await panel.locator(".planting-start-day").selectOption("3");
      await panel.locator(".planting-fertilizer").selectOption("466");
    }
    if (spec.processing) {
      await panel.locator(".priority-rack").selectOption("indoors");
    }
    await paint(frame);
    const planned = await state(frame);
    assert.deepEqual(tableState(planned), tableState(initial));
    const search = host.locator(
      spec.processing ? ".priority-search" : "input.planting-search",
    );
    await search.fill("__isolation_no_match__");
    panel = filterGroup("filters", host);
    await pickerAction(
      panel,
      spec.processing
        ? '[data-processing-filter="sources"]'
        : '[data-query-field="sources"]',
      "none",
    );
    await paint(frame);
    const beforeFilterReset = await state(frame);
    panel = filterGroup("filters", host);
    await press(
      panel.locator(
        "[data-guide-filter-reset=" + JSON.stringify(resetId) + "]",
      ),
    );
    await paint(frame);
    let after = await state(frame);
    assert.deepEqual(tableState(after), tableState(beforeFilterReset));
    assert.deepEqual(after.devices, beforeFilterReset.devices);
    if (spec.processing) {
      assert.equal(after.filters.rack, "indoors");
      for (const field of [
        "sources",
        "kinds",
        "produceTypes",
        "criterion",
        "bestOnly",
        "search",
      ]) {
        assert.deepEqual(after.filters[field], defaultState.filters[field]);
      }
    } else {
      assert.deepEqual(after.planning, beforeFilterReset.planning);
      for (const field of ["sources", "kinds", "produceTypes", "search"]) {
        assert.deepEqual(
          after.groups[spec.key][field],
          defaultState.groups[spec.key][field],
        );
      }
    }
    assert.equal(await search.inputValue(), "");
    await search.fill("__query_preserved_by_plan_reset__");
    const beforePlanReset = await state(frame);
    panel = filterGroup("planning", host);
    await press(
      panel.locator("[data-guide-plan-reset=" + JSON.stringify(resetId) + "]"),
    );
    await paint(frame);
    after = await state(frame);
    assert.deepEqual(tableState(after), tableState(beforePlanReset));
    if (spec.processing) {
      assert.deepEqual(after.filters, {
        ...beforePlanReset.filters,
        rack: defaultState.filters.rack,
      });
      assert.deepEqual(after.devices, defaultState.devices);
    } else {
      assert.deepEqual(after.groups, beforePlanReset.groups);
      assert.deepEqual(after.objectSeasons, beforePlanReset.objectSeasons);
      if (spec.devices) {
        assert.deepEqual(after.devices, defaultState.devices);
      } else {
        assert.deepEqual(after.devices, beforePlanReset.devices);
      }
      if (spec.date) {
        assert.deepEqual(after.planning, defaultState.planning);
      } else {
        assert.deepEqual(after.planning, beforePlanReset.planning);
      }
    }
    assert.deepEqual(await conditions(frame), global);
    assert.equal(await disk(frame), JSON.stringify(after));
    await search.fill("");
    await restoreTable(frame, table);
    evidence.push({
      role: spec.role,
      tableChange,
      independentResets: true,
      sortAndColumnsPreserved: true,
      globalPreserved: true,
    });
  }
  return evidence;
}
async function absentPlanningAndSeason(page) {
  const evidence = [];
  for (const [view, role, hash, selector, tab] of [
    ["honey", "honey", "#/crops/honey/all", "#honey", null],
    ["aging", "aging", "#/crops/aging/all", "#aging", null],
    [
      "transition",
      "transition",
      "#/crops/planting/all",
      "#season-all-panel-transition",
      "#season-all-panel-transition-tab",
    ],
  ]) {
    const frame = await route(page, hash);
    if (tab) {
      await press(frame.locator(tab));
    }
    const host = frame.locator(selector);
    assert.equal(
      await host.locator('[data-guide-control-group="planning"]').count(),
      0,
    );
    assert.equal(await host.locator("[data-guide-plan-reset]").count(), 0);
    assert.equal(
      await host.locator('[data-guide-control-group="filters"]').count(),
      1,
    );
    evidence.push({
      view,
      role,
      planningAbsent: true,
    });
  }
  let frame = await route(page, "#/crops/planting/spring");
  await press(frame.locator("#season-spring-panel-all-tab"));
  const before = await state(frame);
  const host = frame.locator("#season-spring-panel-all");
  const panel = filterGroup("filters", host);
  await press(panel.locator('[data-guide-filter-reset="crops:seasonal"]'));
  await page.waitForFunction(() => location.hash === "#/crops/planting/all");
  frame = await settled(page);
  assert.deepEqual((await state(frame)).planning, before.planning);
  assert.deepEqual((await state(frame)).devices, before.devices);
  return {
    views: evidence,
    filterResetClearsSeasonOnly: true,
  };
}
async function sharedAnimal(page) {
  const animal = await route(page, "#/animals/farming");
  const farmingTable = await animal.locator("#animal-table").elementHandle();
  const initial = await state(animal);
  await animal.locator("#animal-search").fill("__shared_animal_filter__");
  const farming = await state(animal);
  const products = await route(page, "#/animals/products");
  assert.equal(
    products,
    animal,
    "Both navigation modules use the one existing animal iframe",
  );
  assert.equal(
    (await products.evaluate(() => window.GuidePage.current().context)).view,
    "products",
  );
  assert.deepEqual(await state(products), farming);
  assert(await products.locator("#product-table").isVisible());
  const sampled = await products.evaluate(() => {
    const result = window.GuidePage.query("products");
    const records = result.records;
    return {
      count: records.length,
      sample: records.slice(0, 20).map((record) => ({
        id: record.id,
        itemId: record.itemId,
        primary: record.inputs.filter((input) => input.kind === "product"),
        raw: record.raw,
        gross: record.gross,
        net: record.net,
        gain: record.gain,
      })),
      units: Object.fromEntries(
        [...document.querySelectorAll("#product-table thead th")].map(
          (node) => [node.dataset.columnId, node.dataset.columnUnit],
        ),
      ),
    };
  });
  assert(sampled.count);
  assert(
    sampled.sample.every(
      (row) =>
        row.primary.length === 1 &&
        row.primary[0].itemId === row.itemId &&
        row.primary[0].quantity === 1,
    ),
  );
  for (const row of sampled.sample) {
    assert(Math.abs(row.gain - (row.net - row.raw)) < 1e-7);
  }
  assert.equal(sampled.units.gross, "g/input");
  assert.equal(sampled.units.gain, "g/input");
  assert.equal(sampled.units.work, "device-day/input");
  const row = products.locator("#product-table tbody tr:visible").first();
  const recordId = await row.getAttribute("data-record-id");
  const record = sampled.sample.find((value) => value.id === recordId);
  assert(record, "The visible row belongs to the sampled product query");
  await press(row.locator("[data-animal-detail]"));
  const item = page.locator("#item-detail-dialog");
  await item.locator("[data-item-section]").first().waitFor({
    state: "attached",
  });
  assert.equal(await item.getAttribute("data-item-id"), "(O)" + record.itemId);
  assert(await products.locator("#animal-detail-dialog").isHidden());
  await press(item.locator("[data-item-detail-close]"));
  await item.waitFor({
    state: "hidden",
  });
  await press(row.locator("[data-animal-route]"));
  await products.locator("#animal-detail-dialog").waitFor({
    state: "visible",
  });
  const detail = await products.locator("#animal-detail-body").textContent();
  const amount = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 1,
  });
  for (const [label, value] of [
    ["成品售价／份原料", record.gross],
    ["扣辅料回款／份原料", record.net],
    ["加工增值／份原料", record.gain],
  ]) {
    assert(detail.includes(label + amount.format(value) + " g"), label);
  }
  await press(products.locator("#animal-detail-close"));
  await products
    .locator("#product-search")
    .fill("__product_independent_search__");
  const both = await state(products);
  assert.equal(both.filters.animalSearch, farming.filters.animalSearch);
  await route(page, "#/animals/farming");
  assert(
    await farmingTable.evaluate(
      (table) => table === document.getElementById("animal-table"),
    ),
  );
  assert.equal(
    await animal.locator("#animal-search").inputValue(),
    "__shared_animal_filter__",
  );
  assert.deepEqual(await state(animal), both);
  await animal.locator("#animal-search").fill(initial.filters.animalSearch);
  await route(page, "#/animals/products");
  await products.locator("#product-search").fill(initial.filters.productSearch);
  await farmingTable.dispose();
  return {
    sameFrame: true,
    retainedFarmingTable: true,
    singleInputRows: sampled.sample.length,
    totalRows: sampled.count,
    units: sampled.units,
    shellItemId: record.itemId,
    routeAmounts: true,
    independentSearches: true,
  };
}
async function screenshots(page, identity) {
  if (identity.profile !== "modded" || identity.protocol !== "http") {
    return;
  }
  for (const [name, hash] of [
    ["crop-controls", "#/crops/planting/all"],
    ["processing-controls", "#/processing/crops/all"],
  ]) {
    const frame = await route(page, hash);
    if (name === "crop-controls") {
      await press(frame.locator("#season-all-panel-all-tab"));
    }
    await page.evaluate(() => scrollTo(0, 0));
    await paint(frame);
    const file = path.join(visual, identity.device + "-" + name + ".png");
    await page.screenshot({
      path: file,
      fullPage: false,
    });
    report.screenshots.push({
      identity: {
        ...identity,
      },
      view: name,
      path: file,
      scope: "Actual PC filter and planning groups",
    });
    save();
  }
}
async function plantingModes(page, identity) {
  let frame = await route(page, "#/crops/planting/all");
  await press(frame.locator("#season-all-panel-machines-tab"));
  const data = await frame
    .locator("#planting-method-data")
    .evaluate((node) => JSON.parse(node.textContent));
  const native = await frame
    .locator("#planting-unlock-data")
    .evaluate((node) => JSON.parse(node.textContent));
  const seasonById = new Map(
    native.map((plant) => [plant.seed, plant.seasons]),
  );
  const original = await state(frame);
  assert.equal(original.schemaVersion, 10);
  assert.equal(original.planning.plantingMode, "continuous-regrowth");
  assert.equal(
    await frame.evaluate(() => window.GuidePage.storageKey),
    "stardew-guide-crops-v10:" + identity.profile,
  );
  const rounds = [];
  async function configure(season, role, mode, day, { reset = false } = {}) {
    frame = await route(page, "#/crops/planting/" + season);
    await press(
      frame.locator(
        "#season-" +
          season +
          "-panel-" +
          (role === "comparison" ? "machines" : "all") +
          "-tab",
      ),
    );
    const host = frame.locator(
      "#season-" +
        season +
        "-panel-" +
        (role === "comparison" ? "machines" : "all"),
    );
    const before = await state(frame);
    const panel = filterGroup("planning", host);
    assert.deepEqual(
      await panel
        .locator(".planting-mode option")
        .evaluateAll((nodes) =>
          nodes.map((node) => [node.value, node.textContent]),
        ),
      [
        ["new-each-season", "每季新种"],
        ["continuous-regrowth", "跨季连续种植"],
      ],
    );
    await panel.locator(".planting-mode").selectOption(mode);
    await panel.locator(".planting-start-day").selectOption(String(day));
    await panel.locator(".planting-fertilizer").selectOption("none");
    assert.equal(
      await panel.locator("[data-planting-date-label]").textContent(),
      mode === "new-each-season"
        ? season === "all"
          ? "每季播种日"
          : "播种日"
        : season === "all"
          ? "首季播种日"
          : "计算起始日",
    );
    if (reset) {
      await press(
        panel.locator('[data-guide-plan-reset="crops:' + role + '"]'),
      );
    }
    await paint(frame);
    const applied = await state(frame);
    assert.equal(
      applied.planning.plantingMode,
      reset ? "continuous-regrowth" : mode,
    );
    assert.equal(applied.planning.startDay, reset ? 1 : day);
    assert.deepEqual(applied.groups, before.groups);
    assert.deepEqual(applied.columns, before.columns);
    assert.deepEqual(applied.visibleColumns, before.visibleColumns);
    const summary = host.locator(".planting-mode-summary");
    assert(await summary.isVisible());
    assert.equal(
      await summary.getAttribute("data-planting-mode"),
      applied.planning.plantingMode,
    );
    assert(
      (await summary.textContent()).includes(
        applied.planning.plantingMode === "continuous-regrowth"
          ? "成熟"
          : "重新种植",
      ),
    );
    return {
      host,
      applied,
      table: host.locator('table[data-planting-table-role="' + role + '"]'),
    };
  }
  async function numbers(season, mode, day, role = "comparison") {
    const { table } = await configure(season, role, mode, day);
    const actual = await readCropPages(
      frame,
      table,
      (nodes, role) =>
        nodes
          .filter((row) => !row.hidden)
          .map((row) => ({
            seed: row.dataset.plantId,
            cells: Object.fromEntries(
              [...row.cells]
                .filter((cell) =>
                  role === "comparison"
                    ? !["name", "acquisition"].includes(cell.dataset.columnId)
                    : ["harvests", "raw", "net", "method", "time"].includes(
                        cell.dataset.columnId,
                      ),
                )
                .map((cell) => [
                  cell.dataset.columnId,
                  {
                    value: cell.dataset.sortValue,
                    total: cell.dataset.totalDays ?? null,
                    text: cell.textContent,
                  },
                ]),
            ),
          })),
      role,
    );
    assert(actual.length);
    let values = 0;
    let zeroHarvestRows = 0;
    for (const row of actual) {
      if (role === "comparison") {
        for (const [id, cell] of Object.entries(row.cells)) {
          const expected = expectedCell(
            data,
            row.seed,
            id,
            day,
            "none",
            seasonById.get(row.seed),
            mode,
            season,
          );
          if (!expected) {
            assert.equal(cell.value, "");
            continue;
          }
          close(cell.value, expected.net, row.seed + "/" + id);
          close(cell.total, expected.days, row.seed + "/" + id + "/work");
          values++;
        }
      } else {
        const expected = expectedCell(
          data,
          row.seed,
          "raw",
          day,
          "none",
          seasonById.get(row.seed),
          mode,
          season,
        );
        const best = expectedCell(
          data,
          row.seed,
          "best",
          day,
          "none",
          seasonById.get(row.seed),
          mode,
          season,
        );
        close(
          row.cells.harvests.value,
          expected.harvests,
          row.seed + "/harvests",
        );
        close(row.cells.raw.value, expected.net, row.seed + "/raw");
        close(row.cells.net.value, best.net, row.seed + "/best");
        if (expected.harvests === 0) {
          assert.equal(row.cells.method.text, "本期无收获");
          assert.equal(row.cells.time.text, "本期无收获，无需加工");
          zeroHarvestRows++;
        }
        values += 3;
      }
    }
    rounds.push({
      season,
      mode,
      day,
      role,
      rows: actual.length,
      values,
      zeroHarvestRows,
    });
    if (
      identity.protocol === "http" &&
      identity.profile === "modded" &&
      season === "all" &&
      day === 10 &&
      role === "comparison"
    ) {
      await paint(frame);
      const file = path.join(visual, identity.device + "-" + mode + ".png");
      await page.screenshot({
        path: file,
        fullPage: false,
      });
      report.screenshots.push({
        identity: {
          ...identity,
        },
        view: "planting-mode-" + mode,
        path: file,
        inspection: "pending",
      });
      save();
    }
  }
  for (const mode of ["continuous-regrowth", "new-each-season"]) {
    for (const day of [1, 10, 28]) {
      await numbers("all", mode, day);
    }
  }
  for (const mode of ["continuous-regrowth", "new-each-season"]) {
    for (const season of ["spring", "summer", "fall", "winter"]) {
      await numbers(season, mode, 10, "seasonal");
    }
  }
  for (const mode of ["continuous-regrowth", "new-each-season"]) {
    await numbers("summer", mode, 28, "seasonal");
  }
  await configure("all", "comparison", "new-each-season", 10);
  const saved = await state(frame);
  const stored = await disk(frame);
  await page.reload({
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  frame = await settled(page);
  assert.deepEqual(await state(frame), saved);
  assert.equal(await disk(frame), stored);
  await configure("all", "comparison", "new-each-season", 28, {
    reset: true,
  });
  return {
    defaultMode: "continuous-regrowth",
    currentSchema: 10,
    rounds,
    allValuesChecked: rounds.reduce((sum, row) => sum + row.values, 0),
    singleAndAllDateSemantics: true,
    sharedSeasonalAndComparisonPlanning: true,
    currentVersionReloadRestoration: true,
    planningResetPreservesFiltersAndColumns: true,
  };
}
async function run(browser, identity, url) {
  const context = await browser.newContext({
    viewport: report.environment.viewports[identity.device],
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
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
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
  let result;
  try {
    stage(identity, only === "modes" ? "planting-modes" : "home-and-entries");
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    if (only === "modes") {
      const modes = await plantingModes(page, identity);
      result = {
        ...identity,
        status: "passed",
        evidence: {
          modes,
        },
      };
    } else {
      const entries = await homeAndEntries(page);
      stage(identity, "complete-comparison-numbers");
      const comparison = await comparisonNumbers(page);
      stage(identity, "independent-control-resets");
      const resets = await resetIsolation(page);
      stage(identity, "no-planning-and-season");
      const absence = await absentPlanningAndSeason(page);
      stage(identity, "shared-animal-product-frame");
      const animals = await sharedAnimal(page);
      stage(identity, "visual-capture");
      await screenshots(page, identity);
      result = {
        ...identity,
        status: "passed",
        evidence: {
          entries,
          comparison,
          resets,
          absence,
          animals,
        },
      };
    }
  } catch (error) {
    result = {
      ...identity,
      status: "failed",
      stage: report.running?.stage,
      error: error.stack,
    };
    try {
      result.diagnostic = await page.evaluate(() => {
        const host = document.querySelector(
          "#app-content iframe:not([hidden])",
        );
        const win = host?.contentWindow;
        return {
          hash: location.hash,
          loading: document.getElementById("app-loading")?.textContent,
          kind: host?.dataset.guideFrameKind,
          current: win?.GuidePage?.current(),
          dialogs: [
            ...(win?.document.querySelectorAll("dialog[open]") || []),
          ].map((node) => node.id),
        };
      });
      const file = path.join(
        temp,
        "failure-" +
          identity.protocol +
          "-" +
          identity.profile +
          "-" +
          identity.device +
          ".png",
      );
      await page.screenshot({
        path: file,
        fullPage: false,
      });
      result.failureScreenshot = file;
    } catch (diagnosticError) {
      result.diagnosticError = diagnosticError.message;
    }
  } finally {
    await context.close();
  }
  report.checks.push(result);
  delete report.running;
  save();
  console.log(
    JSON.stringify({
      ...identity,
      status: result.status,
      stage: result.stage,
      error: result.error?.split("\n")[0],
    }),
  );
  if (result.status !== "passed") {
    throw new Error(
      "Scoped browser acceptance failed: " + JSON.stringify(identity),
    );
  }
}
async function main() {
  assert.equal(process.platform, "win32", "Acceptance scope is Windows Chrome");
  const server = http.createServer((request, response) => {
    const name = request.url?.split("?")[0];
    if (name === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (name === "/favicon.ico") {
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
        TEMP: temp,
        TMP: temp,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const device of devices) {
          await run(
            browser,
            {
              protocol,
              profile,
              device,
            },
            protocol === "file"
              ? pathToFileURL(candidate).href
              : origin + "/index.html",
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
    expected: profiles.length * protocols.length * devices.length,
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
    screenshots: report.screenshots.length,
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
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
}
main().catch((error) => {
  report.status = "failed";
  report.error = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
