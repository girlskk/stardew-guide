/* Actual current handbook: adopted animal equipment, artifact prices and adaptive groups. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const Item = require("../helpers/item-detail-browser.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  openSettings,
  closeSettings,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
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
      "profiles",
      "protocols",
      "devices",
      "views",
      "visual-output",
      "resume",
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
const book = readHandbook(candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const truth = Object.fromEntries(
  ["vanilla", "modded"].map((profile) => [
    profile,
    JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work/animal-data.json"),
        "utf8",
      ),
    ),
  ]),
);
const viewports = {
  pc1366: {
    width: 1366,
    height: 900,
  },
  pc1920: {
    width: 1920,
    height: 1080,
  },
};
const selection = {
  profiles: (args.profiles || "vanilla,modded").split(","),
  protocols: (args.protocols || "file,http").split(","),
  devices: (args.devices || "pc1366,pc1920").split(","),
  views: (args.views || "equipment,artifact,layout").split(","),
};
for (const [key, allowed] of Object.entries({
  profiles: ["vanilla", "modded"],
  protocols: ["file", "http"],
  devices: Object.keys(viewports),
  views: ["equipment", "artifact", "layout", "pig-planning"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => allowed.includes(value)),
  );
}
for (const folder of [
  path.dirname(output),
  temporary,
  ...(args["visual-output"] ? [path.resolve(args["visual-output"])] : []),
]) {
  fs.mkdirSync(folder, {
    recursive: true,
  });
}
const report = {
  schemaVersion: 1,
  batch: "animal-equipment-control-layout",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: build,
  selection,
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
    scope: "Windows Chrome desktop, file/HTTP and both environments.",
  },
  methodology: {
    pigPlanning:
      "Actual controls and public native Pig results; independent " +
      "days/seasonDays × averageDays × truffles formula, default facts, " +
      "zero/max, manual assumptions, and current " +
      "storage. No source overlay or model call.",
    equipment:
      "Independently group positive-quantity public choices by ordered " +
      "native route.machines and resolve labels from complete actual " +
      "animal-data. Compare every rendered row, semantic value, default " +
      "visibility, sorting, settings and current-version persistence.",
    artifact:
      "Only public global event UI changes artifactGuide. Native IDs 289 and " +
      "107 locate direct-sale raw rows. Independent fixed expected game " +
      "prices validate both event states and all four qualities. Opening each " +
      "raw name must select the matching unflavored variant and return focus.",
    layout:
      "Actual boxes verify small groups side by side, a constrained desktop " +
      "viewport wraps, single-filter pages omit planning, and no " +
      "main/document overflow and reset boundaries.",
    interaction:
      "Read-only API snapshots and native records are allowed; all mutations " +
      "use real controls. No source overlays, direct preference writes or " +
      "business-update calls.",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  visuals: [],
};
if (args.resume) {
  const previous = JSON.parse(
    fs.readFileSync(path.resolve(args.resume), "utf8"),
  );
  assert.deepEqual(previous.artifact, report.artifact);
  assert.equal(previous.buildRoot, report.buildRoot);
  report.checks = previous.checks.filter((check) => check.status === "passed");
  report.priorAttempts = previous.priorAttempts || [];
  report.resumedCases = report.checks.length;
}
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const press = (locator) => locator.click();
const state = (frame) => frame.evaluate(() => GuidePage.current().preferences);
const disk = (frame) =>
  frame.evaluate(() => localStorage.getItem(GuidePage.storageKey));
const native = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
async function route(page, hash) {
  const [domain, view] = hash.slice(2).split("/");
  const kind = domain === "crops" ? "planting" : domain;
  await page.evaluate((value) => (location.hash = value), hash);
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
    {
      kind,
      view,
    },
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    const frame = await handle.contentFrame();
    await paint(frame);
    return frame;
  } finally {
    await handle.dispose();
  }
}
async function reveal(control) {
  for (let count = 0; count < 5; count++) {
    const closed = control
      .locator("xpath=ancestor::details[not(@open)]")
      .first();
    if (!(await closed.count())) {
      break;
    }
    await press(closed.locator(":scope > summary"));
  }
}
async function setControl(frame, selector, value) {
  const control = frame.locator(selector);
  assert.equal(await control.count(), 1, selector);
  await reveal(control);
  if ((await control.evaluate((node) => node.tagName)) === "SELECT") {
    await control.selectOption(String(value));
  } else {
    await control.fill(String(value));
    await control.blur();
  }
  await paint(frame);
}
async function setPlanning(frame, values) {
  for (const [key, value] of Object.entries(values)) {
    await setControl(frame, "#" + key, value);
  }
  await paint(frame);
}
async function selectDevices(frame, ids) {
  const picker = frame.locator("#animal-device-picker");
  await reveal(picker);
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator("[data-device-picker-action=none]"));
  for (const id of ids) {
    await press(
      picker.locator("[data-device-picker-option]" + native("value", id)),
    );
  }
  if (await picker.evaluate((node) => node.open)) {
    await press(picker.locator(":scope > summary"));
  }
  await paint(frame);
  assert.deepEqual(
    Object.entries((await state(frame)).devices)
      .filter(([, value]) => value)
      .map(([id]) => id)
      .sort(),
    ids.slice().sort(),
  );
}
async function screenshot(page, identity, topic) {
  if (
    !args["visual-output"] ||
    identity.protocol !== "http" ||
    identity.profile !== "modded"
  ) {
    return;
  }
  const file = path.join(
    path.resolve(args["visual-output"]),
    identity.device + "-" + topic + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...identity,
    topic,
    path: file,
    inspection: "pending",
  });
  save();
}
async function equipmentSnapshot(frame) {
  return frame.evaluate(() => {
    const api = GuidePage;
    const data = JSON.parse(document.getElementById("animal-data").textContent);
    const records = api.query("farming").records;
    return records.map((record) => {
      const groups = new Map();
      for (const choice of record.choices) {
        if (choice.quantity > 0) {
          const machineIds = choice.route ? [...choice.route.machines] : [];
          const id = JSON.stringify(["equipment-route", ...machineIds]);
          if (!groups.has(id)) {
            groups.set(id, {
              id,
              machineIds,
            });
          }
        }
      }
      const expectedGroups = [...groups.values()];
      const expectedStatus = expectedGroups.length
        ? "selected"
        : record.choices.length
          ? "no-output"
          : "unavailable";
      const expected =
        expectedStatus === "selected"
          ? expectedGroups
              .map((group) =>
                group.machineIds.length
                  ? group.machineIds.map((id) => data.machines[id]).join(" + ")
                  : "直接出售（无需设备）",
              )
              .join("；")
          : expectedStatus === "no-output"
            ? "无产量（无需设备）"
            : "未达到产物条件";
      const row = [...document.querySelectorAll("#animal-table tbody tr")].find(
        (row) => row.dataset.recordId === record.id,
      );
      const cell = row?.querySelector("[data-column-id=equipment]");
      return {
        id: record.id,
        expectedGroups,
        actualGroups: record.equipmentGroups,
        expectedStatus,
        actualStatus: record.equipmentStatus,
        expected,
        actualDisplay: record.display.equipment,
        cell: cell?.textContent,
        raw: cell?.dataset.sortValue,
        quantity: record.choices.reduce(
          (sum, choice) => sum + choice.quantity,
          0,
        ),
      };
    });
  });
}
async function verifyEquipment(frame) {
  const rows = await equipmentSnapshot(frame);
  assert(rows.length > 0);
  for (const row of rows) {
    assert.deepEqual(
      row.actualGroups,
      row.expectedGroups,
      "Native ordered equipment groups " + row.id,
    );
    assert.equal(row.actualStatus, row.expectedStatus);
    assert.equal(row.actualDisplay, row.expected);
    assert.equal(row.cell, row.expected, "Actual equipment cell " + row.id);
    assert.equal(row.raw, row.expected);
  }
  return {
    rows: rows.length,
    statuses: [...new Set(rows.map((row) => row.expectedStatus))],
    singleRows: rows.filter((row) =>
      row.expectedGroups.some((group) => group.machineIds.length === 1),
    ).length,
    chainRows: rows.filter((row) =>
      row.expectedGroups.some((group) => group.machineIds.length > 1),
    ).length,
    mixedRows: rows.filter((row) => row.expectedGroups.length > 1).length,
  };
}
async function equipment(page, identity) {
  const frame = await route(page, "#/animals/farming");
  assert.deepEqual(
    await frame.evaluate(() =>
      JSON.parse(document.getElementById("animal-data").textContent),
    ),
    truth[identity.profile],
  );
  assert.equal((await state(frame)).schemaVersion, 10);
  assert.match(
    await frame.evaluate(() => GuidePage.storageKey),
    /^stardew-guide-animals-v10:/,
  );
  const table = frame.locator("#animal-table");
  const head = table.locator("th[data-column-id=equipment]");
  assert.equal(await head.count(), 1);
  assert.equal(await head.evaluate((node) => node.hidden), false);
  assert((await head.textContent()).includes("择优设备"));
  const columns = await table
    .locator("thead th")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
  assert.equal(columns.indexOf("equipment"), columns.indexOf("paths") + 1);
  const scenarios = [
    {
      mode: "all-default",
      evidence: await verifyEquipment(frame),
    },
  ];
  const routes = await frame.evaluate(() =>
    GuidePage.query("farming")
      .records.flatMap((row) => row.choices)
      .filter((choice) => choice.quantity > 0 && choice.route)
      .map((choice) => choice.route.machines),
  );
  const single = routes.find((ids) => ids.length === 1);
  const chain = routes.find((ids) => ids.length > 1);
  await selectDevices(frame, []);
  scenarios.push({
    mode: "direct-only",
    evidence: await verifyEquipment(frame),
  });
  assert(
    (await equipmentSnapshot(frame)).every((row) =>
      row.expectedGroups.every((group) => !group.machineIds.length),
    ),
  );
  if (single) {
    await selectDevices(frame, single);
    const evidence = await verifyEquipment(frame);
    assert(evidence.singleRows > 0);
    scenarios.push({
      mode: "one-native-machine",
      machineIds: single,
      evidence,
    });
  }
  if (chain) {
    await selectDevices(frame, [...new Set(chain)]);
    const evidence = await verifyEquipment(frame);
    assert(evidence.chainRows > 0);
    scenarios.push({
      mode: "ordered-chain",
      machineIds: chain,
      evidence,
    });
  }
  const all = Object.keys((await state(frame)).devices);
  await selectDevices(frame, all);
  await setPlanning(frame, {
    quality: "expected",
  });
  scenarios.push({
    mode: "all-expected-qualities",
    evidence: await verifyEquipment(frame),
  });
  await setPlanning(frame, {
    pigForageDaysPerSeason: 0,
  });
  const winter = await equipmentSnapshot(frame);
  const pig = winter.find((row) => row.id === "Pig");
  assert(pig);
  assert.equal(pig.quantity, 0);
  assert.equal(pig.expectedStatus, "no-output");
  assert.equal(pig.cell, "无产量（无需设备）");
  scenarios.push({
    mode: "zero-forage-pig",
    evidence: await verifyEquipment(frame),
  });
  await setPlanning(frame, {
    pigForageDaysPerSeason:
      truth[identity.profile].pigPlanning.defaultForageDaysPerSeason,
  });
  await head.locator("button").click();
  assert.deepEqual((await state(frame)).sorts.farming, ["equipment", 1]);
  const snapshot = await equipmentSnapshot(frame);
  const labels = snapshot.map((row) => row.expected);
  for (let i = 1; i < labels.length; i++) {
    assert(
      labels[i - 1].localeCompare(labels[i], "zh-CN") <= 0,
      "Equipment sort reads the explicit column value",
    );
  }
  const settings = await openSettings(frame, table);
  const check = settings.panel.locator("[data-guide-column-visible=equipment]");
  assert(await check.isChecked());
  await press(check);
  assert.equal(await head.evaluate((node) => node.hidden), true);
  await press(check);
  await closeSettings(settings);
  assert.equal(await head.evaluate((node) => node.hidden), false);
  const accepted = await state(frame);
  const stored = await disk(frame);
  await route(page, "#/fish/prices");
  const returned = await route(page, "#/animals/farming");
  assert.equal(returned, frame);
  assert.deepEqual(await state(returned), accepted);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  const restored = await route(page, "#/animals/farming");
  assert.deepEqual(await state(restored), accepted);
  assert.equal(await disk(restored), stored);
  await verifyEquipment(restored);
  await screenshot(page, identity, "animal-equipment");
  return {
    scenarios,
    visibleByDefault: true,
    semanticSort: true,
    columnSettings: true,
    cacheAndReload: true,
  };
}
async function event(page, id, checked) {
  const picker = page.locator("#app-event-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  const input = picker.locator(native("data-guide-event", id));
  if ((await input.isChecked()) !== checked) {
    await press(input);
  }
  await picker.locator(":scope > summary").press("Escape");
  await page.waitForFunction(
    ({ id, checked }) => GuideConditionRuntime.current().events[id] === checked,
    {
      id,
      checked,
    },
    {
      timeout: 30000,
    },
  );
}
async function verifyRawDetail(frame, row, id, quality) {
  const reference = {
    id: "(O)" + id,
    quality,
    preserve: null,
  };
  const trigger = row.locator("button[data-animal-detail]");
  await press(trigger);
  const dialog = await Item.ready(frame, reference.id);
  const variantId = await dialog.getAttribute("data-variant-id");
  const flavorId = await dialog.getAttribute("data-flavor-id");
  assert(
    variantId && flavorId,
    "Raw product names must select a recorded variant and flavor",
  );
  const detail = await frame
    .page()
    .evaluate((ref) => GuideItemDetailService.query(ref), reference);
  assert.equal(detail.status, "ready");
  assert.equal(variantId, detail.selectedVariantId);
  assert.equal(flavorId, detail.selectedFlavorId);
  const variant = detail.variants.find((entry) => entry.id === variantId);
  assert.equal(variant.quality, quality);
  assert.equal(variant.preserve, null);
  const flavor = detail.flavors.find((entry) => entry.id === flavorId);
  assert.equal(flavor.preserve, null);
  assert(flavor.variantIds.includes(variantId));
  assert.equal(
    await dialog.locator("[data-item-flavor] option:disabled").count(),
    0,
  );
  await Item.close(frame);
  await frame.waitForFunction(
    (recordId) => document.activeElement?.dataset.animalDetail === recordId,
    await trigger.getAttribute("data-animal-detail"),
  );
  return {
    variantId,
    flavorId,
  };
}
async function rawEggs(frame, expectedQuality) {
  const records = await frame.evaluate(() => {
    const products = GuidePage.query("products").records;
    const eggs = [];
    for (const id of ["289", "107"]) {
      const rows = products.filter(
        (row) => row.itemId === id && row.route === null,
      );
      if (rows.length !== 1) {
        throw Error("Exactly one native direct sale record " + id);
      }
      const record = rows[0];
      eggs.push({
        id,
        recordId: record.id,
        quality: record.quality,
        raw: record.raw,
      });
    }
    return eggs;
  });
  const result = {};
  const pager = frame.locator('[data-guide-table-pagination="product-table"]');
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  for (let page = 1; page <= pages; page++) {
    assert.equal(await position.inputValue(), String(page));
    for (const { id, recordId, quality, raw } of records) {
      const row = frame.locator(
        "#product-table tbody tr" + native("data-record-id", recordId),
      );
      if (!(await row.isVisible())) {
        continue;
      }
      assert(!Object.hasOwn(result, id), "Unique direct sale row " + id);
      const cell = row.locator("[data-column-id=raw]");
      assert(await cell.isVisible());
      const value = await cell.getAttribute("data-sort-value");
      assert(
        value && Number.isFinite(Number(value)),
        "Rendered direct sale price " + id,
      );
      assert.equal(quality, expectedQuality);
      const detail = await verifyRawDetail(frame, row, id, quality);
      result[id] = {
        quality,
        raw,
        shown: Number(value),
        page,
        detail,
      };
    }
    if (Object.keys(result).length === records.length) {
      break;
    }
    if (page < pages) {
      await press(
        pager.getByRole("button", {
          name: "下一页",
        }),
      );
      await paint(frame);
    }
  }
  assert.deepEqual(Object.keys(result).sort(), ["107", "289"]);
  if ((await position.inputValue()) !== "1") {
    await position.fill("1");
    await press(
      pager.getByRole("button", {
        name: "跳转",
      }),
    );
    await paint(frame);
    assert.equal(await position.inputValue(), "1");
  }
  return result;
}
async function artifact(page, identity) {
  const frame = await route(page, "#/animals/products");
  const evidence = [];
  for (const [quality, ostrich, dinosaur, dinosaurBook] of [
    ["0", 600, 350, 1050],
    ["1", 750, 437, 1311],
    ["2", 900, 525, 1575],
    ["4", 1200, 700, 2100],
  ]) {
    await setControl(frame, "#product-quality", quality);
    await paint(frame);
    await event(page, "artifactGuide", false);
    await frame.waitForFunction(
      () => !GuidePage.current().conditions.events.artifactGuide,
    );
    await paint(frame);
    const before = await rawEggs(frame, Number(quality));
    assert.equal(before["289"].raw, ostrich);
    assert.equal(before["107"].raw, dinosaur);
    assert.equal(before["289"].shown, ostrich);
    assert.equal(before["107"].shown, dinosaur);
    await event(page, "artifactGuide", true);
    await frame.waitForFunction(
      () => GuidePage.current().conditions.events.artifactGuide,
    );
    await paint(frame);
    const after = await rawEggs(frame, Number(quality));
    assert.equal(after["289"].raw, ostrich);
    assert.equal(after["107"].raw, dinosaurBook);
    assert.equal(after["289"].shown, ostrich);
    assert.equal(after["107"].shown, dinosaurBook);
    evidence.push({
      quality,
      before,
      after,
    });
  }
  return {
    nativeItems: ["289", "107"],
    qualityCases: evidence,
    realEventUI: true,
    ostrichUnaffected: true,
    dinosaurTripledAfterGameRounding: true,
  };
}
async function boxes(frame, selector) {
  return frame.locator(selector).evaluate((host) => {
    const rect = (node) => {
      const r = node.getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
        client: node.clientWidth,
        scroll: node.scrollWidth,
      };
    };
    const groups = [
      ...host.querySelectorAll(":scope > [data-guide-control-group]"),
    ].filter((node) => !node.hidden && node.getClientRects().length);
    return {
      host: rect(host),
      groups: groups.map((node) => ({
        id: node.dataset.guideControlGroup,
        ...rect(node),
      })),
      document: {
        width: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
      },
      flexDirection: getComputedStyle(host).flexDirection,
      flexWrap: getComputedStyle(host).flexWrap,
    };
  });
}
function contained(value) {
  assert(
    value.document.scroll <= value.document.width + 1,
    "Controls do not overflow the document",
  );
  for (const group of value.groups) {
    assert(
      group.x >= value.host.x - 1 && group.right <= value.host.right + 1,
      "A control card remains inside its host",
    );
    assert(group.scroll <= group.client + 1, "Controls wrap inside each card");
  }
}
async function layout(page, identity) {
  let frame = await route(page, "#/fish/ponds");
  await press(frame.locator("#pond-economy-tab"));
  await paint(frame);
  const host = "#pond-economy-panel > .tools";
  const initial = await boxes(frame, host);
  contained(initial);
  assert.deepEqual(
    initial.groups.map((group) => group.id),
    ["filters", "planning"],
  );
  assert.equal(initial.flexDirection, "row");
  assert.equal(initial.flexWrap, "wrap");
  assert(
    Math.abs(initial.groups[0].y - initial.groups[1].y) < 2,
    "Small fish-pond filter and planning cards share a desktop row",
  );
  assert(initial.groups[1].x >= initial.groups[0].right + 8);
  await screenshot(page, identity, "pond-control-groups");
  frame = await route(page, "#/fish/prices");
  const single = await boxes(frame, "#app-fish-raw > .tools");
  contained(single);
  assert.deepEqual(
    single.groups.map((group) => group.id),
    ["filters"],
    "A page with filters only has no empty planning card",
  );
  frame = await route(page, "#/animals/farming");
  contained(await boxes(frame, "#animal-toolbar"));
  {
    await page.setViewportSize({
      width: 1100,
      height: 900,
    });
    await paint(frame);
    const narrow = await boxes(frame, "#animal-toolbar");
    contained(narrow);
    assert.equal(narrow.groups.length, 2);
    assert(
      narrow.groups[1].y >= narrow.groups[0].bottom + 8,
      "The larger animal parameter group wraps when its content cannot fit " +
        JSON.stringify(narrow),
    );
    await page.setViewportSize(viewports[identity.device]);
    await paint(frame);
  }
  const original = await state(frame);
  await setControl(frame, "#days", "7");
  await paint(frame);
  const planned = await state(frame);
  assert.equal(planned.planning.days, 7);
  await setControl(frame, "#house", "Barn");
  await paint(frame);
  const filtered = await state(frame);
  assert.equal(filtered.filters.house, "Barn");
  await press(frame.locator("#animal-reset-filters"));
  await paint(frame);
  const resetFilters = await state(frame);
  assert.deepEqual(resetFilters, {
    ...filtered,
    filters: original.filters,
  });
  assert.equal(resetFilters.planning.days, 7);
  await setControl(frame, "#house", "Coop");
  await paint(frame);
  const filtersHeld = await state(frame);
  await press(frame.locator("#animal-reset-planning"));
  await paint(frame);
  assert.deepEqual(await state(frame), {
    ...filtersHeld,
    planning: original.planning,
    devices: original.devices,
  });
  await screenshot(page, identity, "animal-control-groups");
  return {
    pond: initial,
    singleFilter: single,
    filterResetPreservesPlanning: true,
    planningResetPreservesFilters: true,
    otherStatePreserved: true,
  };
}
async function pigPlanning(page, identity) {
  const frame = await route(page, "#/animals/farming");
  const data = truth[identity.profile];
  const reference = data.pigPlanning;
  assert.deepEqual(
    await frame.evaluate(() =>
      JSON.parse(document.getElementById("animal-data").textContent),
    ),
    data,
  );
  assert(!Object.hasOwn(reference, "schemaVersion"));
  assert.equal(reference.animalId, "Pig");
  assert.equal(reference.defaultForageDaysPerSeason, 17.3);
  assert.equal(reference.defaultTrufflesPerForageDay, 3);
  assert.equal(await frame.locator("#season").count(), 0);
  assert.equal(await frame.locator("#pigDays").count(), 0);
  assert.equal((await state(frame)).schemaVersion, 10);
  assert.match(
    await frame.evaluate(() => GuidePage.storageKey),
    /^stardew-guide-animals-v10:/,
  );
  assert.equal((await state(frame)).planning.pigForageDaysPerSeason, 17.3);
  assert.equal((await state(frame)).planning.truffles, 3);
  const source = data.animals.find((animal) => animal.id === "Pig");
  assert(source);
  assert.equal(source.ProduceItemIds.length, 1);
  assert.equal(source.ProduceItemIds[0].ItemId, "430");
  assert(!source.ProduceItemIds[0].MinimumFriendship);
  assert(!source.DeluxeProduceItemIds?.length);
  const read = () =>
    frame.evaluate(() => ({
      preferences: GuidePage.current().preferences,
      conditions: GuidePage.current().conditions,
      rows: GuidePage.query("farming").allRecords.map((row) => ({
        id: row.id,
        units: row.units,
        raw: row.raw,
        net: row.net,
        daily: row.daily,
        work: row.work,
        feed: row.feed,
      })),
    }));
  const numbers = (row) => [
    row.id,
    row.units,
    row.raw,
    row.net,
    row.daily,
    row.work,
    row.feed,
  ];
  const samples = [];
  async function verify(label) {
    const snapshot = await read();
    const p = snapshot.preferences.planning;
    const pig = snapshot.rows.find((row) => row.id === "Pig");
    assert(pig);
    assert.equal(
      snapshot.conditions.professions.foraging.level5,
      null,
      "Fresh public conditions do not enable Gatherer",
    );
    const expected =
      (p.days / reference.seasonDays) * p.pigForageDaysPerSeason * p.truffles;
    assert(
      Math.abs(pig.units - expected) < 1e-8,
      label + " expected " + expected + " actual " + pig.units,
    );
    samples.push({
      label,
      days: p.days,
      averageDays: p.pigForageDaysPerSeason,
      truffles: p.truffles,
      units: pig.units,
    });
    return snapshot;
  }
  const initial = await verify("defaults");
  const other = initial.rows.filter((row) => row.id !== "Pig").map(numbers);
  for (const avg of [0, reference.seasonDays]) {
    await setPlanning(frame, {
      pigForageDaysPerSeason: avg,
    });
    const current = await verify("average-" + avg);
    assert.deepEqual(
      current.rows.filter((row) => row.id !== "Pig").map(numbers),
      other,
      "Average pig days do not change another animal",
    );
  }
  await setPlanning(frame, {
    pigForageDaysPerSeason: 17.3,
  });
  for (const days of [14, 112, 28]) {
    await setPlanning(frame, {
      days,
    });
    await verify("period-" + days);
  }
  await setPlanning(frame, {
    pigForageDaysPerSeason: 8.75,
    truffles: 2.125,
  });
  await verify("manual-values");
  const beforeFriendship = (await state(frame)).planning.truffles;
  await setPlanning(frame, {
    friendship: 500,
  });
  assert.equal(
    (await state(frame)).planning.truffles,
    beforeFriendship,
    "Friendship reference does not overwrite the explicit per-day input",
  );
  assert(
    (await frame.locator("#truffle-reference-summary").textContent()).includes(
      "1.5",
    ),
  );
  await verify("friendship-reference");
  const accepted = await state(frame);
  const stored = await disk(frame);
  assert.equal(JSON.parse(stored).schemaVersion, 10);
  assert(!Object.hasOwn(accepted.planning, "pigDays"));
  assert(!Object.hasOwn(accepted.planning, "season"));
  await route(page, "#/fish/prices");
  const returned = await route(page, "#/animals/farming");
  assert.deepEqual(await state(returned), accepted);
  assert.equal(await disk(returned), stored);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  const restored = await route(page, "#/animals/farming");
  assert.deepEqual(await state(restored), accepted);
  assert.equal(await disk(restored), stored);
  const restoredPig = await restored.evaluate(
    () =>
      GuidePage.query("farming").allRecords.find((row) => row.id === "Pig")
        .units,
  );
  const p = accepted.planning;
  assert(
    Math.abs(
      restoredPig -
        (p.days / reference.seasonDays) * p.pigForageDaysPerSeason * p.truffles,
    ) < 1e-8,
  );
  await reveal(restored.locator("#pigForageDaysPerSeason"));
  const geometry = await restored
    .locator("#animal-pig-picker .device-picker-panel")
    .evaluate((panel) => ({
      viewport: innerWidth,
      panel: {
        left: panel.getBoundingClientRect().left,
        right: panel.getBoundingClientRect().right,
      },
      inputs: [...panel.querySelectorAll("input")].map((input) => ({
        id: input.id,
        left: input.getBoundingClientRect().left,
        right: input.getBoundingClientRect().right,
      })),
    }));
  assert(
    geometry.panel.left >= -1 && geometry.panel.right <= geometry.viewport + 1,
    "The complete pig settings panel stays inside the viewport",
  );
  for (const input of geometry.inputs) {
    assert(
      input.left >= -1 && input.right <= geometry.viewport + 1,
      "Pig setting input stays reachable " + input.id,
    );
  }
  await screenshot(page, identity, "pig-planning");
  await paint(restored);
  return {
    nativeAnimalId: "Pig",
    reference: {
      annual: reference.referenceAnnualWeatherDays,
      firstYearAnnual: reference.firstYearAnnualWeatherDays,
      average: reference.defaultForageDaysPerSeason,
    },
    samples,
    zeroAndMaximum: true,
    otherAnimalsUnchanged: true,
    explicitManualTruffles: true,
    currentStorageVersion: 9,
    cacheAndReload: true,
  };
}
const actions = {
  equipment,
  artifact,
  layout,
  "pig-planning": pigPlanning,
};
async function main() {
  const server = http.createServer((request, response) => {
    if (request.url === "/" || request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(bytes);
    } else {
      response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
      response.end();
    }
  });
  const port = await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: {
      ...process.env,
      TEMP: temporary,
      TMP: temporary,
    },
  });
  report.environment.chrome = browser.version();
  save();
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const device of selection.devices) {
          for (const view of selection.views) {
            const identity = {
              protocol,
              profile,
              device,
              view,
            };
            if (
              report.checks.some(
                (check) =>
                  check.status === "passed" &&
                  Object.keys(identity).every(
                    (key) => check[key] === identity[key],
                  ),
              )
            ) {
              continue;
            }
            const context = await browser.newContext({
              viewport: viewports[device],
              deviceScaleFactor: 1,
              locale: "zh-CN",
              timezoneId: "Asia/Shanghai",
            });
            await context.addInitScript(
              ({ profile, packs }) => {
                if (
                  window !== top ||
                  !["file:", "http:"].includes(location.protocol)
                ) {
                  return;
                }
                if (
                  localStorage.getItem("stardew-guide-environment-v3") === null
                ) {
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
                      events: {},
                      assumptions: {
                        coalPrice: 250,
                        hayPrice: 50,
                        dailyLuck: 0,
                      },
                    }),
                  );
                }
              },
              {
                profile,
                packs,
              },
            );
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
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
                  error: message.text(),
                });
              }
            });
            page.on("requestfailed", (request) => {
              if (request.failure()?.errorText !== "net::ERR_ABORTED") {
                report.failedRequests.push({
                  ...identity,
                  url: request.url(),
                  error: request.failure()?.errorText,
                });
              }
            });
            report.running = identity;
            save();
            try {
              await page.goto(
                (protocol === "file"
                  ? pathToFileURL(candidate).href
                  : "http://127.0.0.1:" + port + "/index.html") +
                  "#/animals/farming",
                {
                  waitUntil: "domcontentloaded",
                  timeout: 120000,
                },
              );
              const evidence = await actions[view](page, identity);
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
  }
  delete report.running;
  report.finishedAt = new Date().toISOString();
  report.counts = {
    expected:
      selection.protocols.length *
      selection.profiles.length *
      selection.devices.length *
      selection.views.length,
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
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
  if (report.status !== "passed") {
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
