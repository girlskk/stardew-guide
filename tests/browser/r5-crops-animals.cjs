// Current generated product, Windows Chrome, both entry protocols and all profiles.
// Fault injection is confined to Storage I/O; product scripts remain unchanged.
"use strict";
const fs = require("node:fs");
const { readPages } = require("../helpers/table-pagination-browser.cjs");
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
  moveColumn,
  assertNoColumnDragging,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i].startsWith("--") && process.argv[i + 1]);
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const name of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[name], "string", "--" + name + " required");
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const profiles = readHandbook(candidate).profiles;
const packs = profiles.modded.contentPacks.map((p) => p.id);
const { chromium } = require(path.resolve(args.playwright));
const buildRoot = path.resolve(args["build-root"]);
const standaloneFilename = "星露谷Mod收益全表.html";
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const report = {
  schemaVersion: 1,
  batch: "B44",
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length, buildRoot },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: { width: 1366, height: 768 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  scope:
    "Crop current preferences/storage/lifecycle; crop and animal semantic " +
    "columns and exact sorting; unchanged cached node identity, latest " +
    "inactive conditions, release, partial content and profile ownership. " +
    "B17 declared crop panels/woody views and search-host " +
    "geometry/identity at 1366px. Actual product, file/HTTP, three " +
    "scenarios; Inherited B43 standalone-report coverage preserves current " +
    "object-season selections through later read failure, recovery and " +
    "missing defaults; B44 retains the same groups.",
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-r5-crops-animals.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
async function check(identity, name, action) {
  try {
    report.checks.push({
      ...identity,
      name,
      status: "passed",
      evidence: await action(),
    });
    save();
  } catch (error) {
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      error: error.stack,
    });
    save();
    throw error;
  }
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      return (
        f &&
        document.getElementById("app-loading").hidden &&
        f.contentWindow?.GuidePage?.isActive()
      );
    },
    null,
    { timeout: 60000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => (location.hash = hash), hash);
  return settled(page);
}
async function faults(frame) {
  await frame.evaluate(() => {
    const key = window.GuidePage.storageKey;
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.__b16IO = { key, get, set, read: false, write: false };
    Storage.prototype.getItem = function (name) {
      if (name === key && window.__b16IO.read) {
        throw Error("Expected B16 read failure");
      }
      return get.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key && window.__b16IO.write) {
        throw Error("Expected B16 write failure");
      }
      return set.call(this, name, value);
    };
  });
}
async function cropStorage(page) {
  const application = await (
    await route(page, "#/crops/planting/spring")
  ).evaluate(() => ({
    create: typeof window.CropApplication?.create,
    query: typeof window.CropPage?.query,
    legacy: typeof window.applyFarmingBindings,
    bindings: document.querySelectorAll("[data-farming-values]").length,
    version: window.GuidePage.current().preferences.schemaVersion,
    visible: window.GuidePage.current().preferences.visibleColumns,
  }));
  assert.equal(application.create, "function");
  assert.equal(application.query, "function");
  assert.equal(application.legacy, "undefined");
  assert.equal(application.bindings, 0);
  assert.equal(application.version, 10);
  for (const role of [
    "seasonal",
    "comparison",
    "woody",
    "year-round",
    "honey",
    "aging",
    "transition",
  ]) {
    assert(application.visible[role].includes("name"));
  }
  let frame = await route(page, "#/crops/planting/spring");
  const retired = await frame.evaluate(() => {
    const ids = new Set(["495", "496", "497", "498"]);
    const catalogue = window.CropPage.catalogue;
    const unlocks = JSON.parse(
      document.getElementById("planting-unlock-data").textContent,
    );
    const methods = JSON.parse(
      document.getElementById("planting-method-data").textContent,
    );
    return {
      catalogue: catalogue.plants
        .filter((plant) => ids.has(plant.id))
        .map((plant) => plant.id),
      records: unlocks
        .filter((plant) => ids.has(plant.seed))
        .map((plant) => plant.seed),
      growth: Object.keys(methods.growth).filter((id) => ids.has(id)),
    };
  });
  assert.deepEqual(
    retired,
    { catalogue: [], records: [], growth: [] },
    "Retired seasonal seed combinations are absent from generated records and current query directories",
  );
  await frame.locator("#season-spring .season-list .filter").fill("上古水果");
  await frame
    .locator("#season-spring .planting-start-day:visible")
    .selectOption("2");
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  assert.match(key, /^stardew-guide-crops-v10:/);
  await faults(frame);
  await frame.evaluate(() => (window.__b16IO.read = true));
  await route(page, "#/fish/prices");
  frame = await route(page, "#/crops/planting/summer");
  assert.equal(
    await frame.locator("#season-summer .season-list .filter").inputValue(),
    "上古水果",
  );
  assert.equal(
    await frame
      .locator("#season-summer .planting-start-day:visible")
      .inputValue(),
    "2",
  );
  assert(
    (await frame.locator("#crop-preference-status").textContent()).includes(
      "读取失败",
    ),
  );
  frame = await route(page, "#/crops/honey");
  await frame
    .locator("#honey .guide-object-season-select")
    .selectOption("winter");
  const stored = await frame.evaluate(() =>
    JSON.parse(window.__b16IO.get.call(localStorage, window.__b16IO.key)),
  );
  assert.equal(stored.groups.crops.search, "上古水果");
  assert.equal(stored.planning.startDay, 2);
  assert.equal(stored.objectSeasons.honey, "winter");
  await frame.evaluate(() => (window.__b16IO.write = true));
  await frame
    .locator("#honey .guide-object-season-select")
    .selectOption("fall");
  await route(page, "#/fish/prices");
  frame = await route(page, "#/crops/honey");
  assert.equal(
    await frame.locator("#honey .guide-object-season-select").inputValue(),
    "fall",
  );
  assert(
    (await frame.locator("#crop-preference-status").textContent()).includes(
      "未保存",
    ),
  );
  await frame.evaluate(() => {
    window.__b16IO.read = false;
    window.__b16IO.write = false;
  });
  await frame
    .locator("#honey .guide-object-season-select")
    .selectOption("summer");
  await frame.evaluate(() => {
    window.GuidePage.deactivate();
    window.GuidePage.activate();
  });
  assert(await frame.locator("#crop-preference-status").isHidden());
  for (const raw of [
    "{bad",
    JSON.stringify({ schemaVersion: 999, planning: { startDay: 22 } }),
    null,
  ]) {
    await frame.evaluate((raw) => {
      const t = window.__b16IO;
      if (raw === null) {
        localStorage.removeItem(t.key);
      } else {
        t.set.call(localStorage, t.key, raw);
      }
      window.GuidePage.deactivate();
      window.GuidePage.activate();
    }, raw);
    assert.equal(
      (await frame.evaluate(() => window.GuidePage.current())).preferences
        .planning.startDay,
      1,
    );
    assert.equal(
      await frame.locator("#honey .guide-object-season-select").inputValue(),
      "all",
    );
  }
  const layout = await cropHostLayout(page);
  return {
    key,
    oneOwnerAcrossCalculationAndObjectQueries: true,
    readMemoryRetained: true,
    writeSessionRetained: true,
    recovery: true,
    invalidAndMissingDefaults: true,
    layout,
  };
}
async function cropHostLayout(page) {
  let frame = await route(page, "#/crops/planting/spring");
  const selectors = {
    seasonal:
      '#season-spring [data-role="planting-controls"][data-table-role="seasonal"]',
    comparison:
      '#season-spring [data-role="planting-controls"][data-table-role="comparison"]',
    aging: '#aging [data-role="planting-controls"][data-table-role="aging"]',
  };
  await frame.evaluate((selectors) => {
    window.__b17SearchIdentity = Object.fromEntries(
      Object.entries(selectors).map(([role, selector]) => {
        const controls = document.querySelector(selector);
        const host = controls.querySelector(
          '[data-role="planting-search-host"]',
        );
        const input = host.querySelector("input.filter");
        return [role, { controls, host, input }];
      }),
    );
  }, selectors);
  const measurements = [];
  const panels = [];
  async function measure(role) {
    const input = frame.locator(
      selectors[role] + ' [data-role="planting-search-host"] input.filter',
    );
    await input.waitFor({ state: "visible" });
    const result = await input.evaluate((input, role) => {
      const original = window.__b17SearchIdentity[role];
      const host = input.parentElement;
      const controls = host.closest('[data-role="planting-controls"]');
      const filters = controls.querySelector(
        '[data-guide-control-group="filters"]',
      );
      const body = filters.querySelector(".guide-control-body");
      const shown = [...body.children].filter(
        (node) => node.tagName !== "OUTPUT" && node.getClientRects().length,
      );
      const source = controls.querySelector('[data-query-field="sources"]');
      const season = controls.querySelector(
        ".guide-season-filter,.guide-object-season-filter",
      );
      const device = controls.querySelector(".planting-device-picker");
      const box = (node) => {
        const r = node.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      return {
        role,
        sameInput: input === original.input,
        sameHost: host === original.host,
        sameControls: controls === original.controls,
        hostRole: host.dataset.role,
        sourceFirst: shown[0] === source,
        seasonSecond: shown[1] === season,
        deviceInPlanning: ["seasonal", "comparison"].includes(role)
          ? device?.closest("[data-guide-control-group]")?.dataset
              .guideControlGroup === "planning" &&
            !!device.getClientRects().length
          : device === null,
        searchLast: shown.at(-1) === host,
        resetInHeading: !!filters.querySelector(
          ".guide-control-heading [data-guide-filter-reset]",
        ),
        input: box(input),
        host: box(host),
        controls: box(controls),
      };
    }, role);
    assert(
      result.sameInput && result.sameHost && result.sameControls,
      "Search nodes remain in their original declared hosts for " + role,
    );
    assert.equal(result.hostRole, "planting-search-host");
    assert(
      result.input.width > 0 && result.input.width <= 281,
      "Search outer width is at most 280px, including its border/padding, for " +
        role,
    );
    assert(
      result.host.width > 0 && result.host.width <= 281,
      "Search host respects the declared 280px width for " + role,
    );
    assert(
      result.sourceFirst &&
        result.seasonSecond &&
        result.deviceInPlanning &&
        result.searchLast &&
        result.resetInHeading,
      "Source and season lead the filters, search comes last, " +
        "reset is in the heading and devices belong to planning for " +
        role,
    );
    for (const box of [result.host, result.controls]) {
      assert(
        result.input.left >= box.left - 1 &&
          result.input.right <= box.right + 1,
        "Search input does not overflow its host/controls horizontally for " +
          role,
      );
      assert(
        result.input.top >= box.top - 1 &&
          result.input.bottom <= box.bottom + 1,
        "Search input does not overflow its host/controls vertically for " +
          role,
      );
    }
    measurements.push(result);
  }
  async function selectPanel(key) {
    const tab = frame.locator(
      '#season-spring [data-role="planting-panel-switch"] button[data-panel="' +
        key +
        '"]',
    );
    await tab.click();
    const target = await tab.getAttribute("aria-controls");
    assert.equal(target, "season-spring-panel-" + key);
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    assert(await frame.locator("#" + target).isVisible());
    const association = await frame
      .locator('#season-spring [data-role="planting-panel"]')
      .evaluateAll(
        (nodes, key) =>
          nodes.map((node) => ({
            key: node.dataset.panel,
            hidden: node.hidden,
            linked:
              document
                .getElementById(node.getAttribute("aria-labelledby"))
                ?.getAttribute("aria-controls") === node.id,
          })),
        key,
      );
    assert.equal(association.length, 3);
    for (const panel of association) {
      assert.equal(panel.hidden, panel.key !== key);
      assert(panel.linked, "Each panel is linked to its declared tab");
    }
    panels.push({ key, target, ariaLinked: true });
  }
  async function openView(view, label, selector) {
    await page
      .locator("#app-tabs")
      .getByRole("button", { name: label, exact: true })
      .click();
    await page.waitForFunction((view) => {
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      return iframe?.contentWindow?.GuidePage?.current().context.view === view;
    }, view);
    frame = await settled(page);
    assert(await frame.locator(selector).isVisible());
    assert.equal(
      (await frame.evaluate(() => window.GuidePage.current())).context.view,
      view,
    );
    assert.equal(
      await page
        .locator("#app-tabs")
        .getByRole("button", { name: label, exact: true })
        .getAttribute("aria-current"),
      "page",
    );
  }
  await selectPanel("all");
  await measure("seasonal");
  await selectPanel("machines");
  await measure("comparison");
  await openView(
    "woody",
    "果树与灌木",
    '#woody-spring[data-role="woody-section"]',
  );
  assert(
    await frame.locator("#woody-spring .planting-kinds-picker").isVisible(),
  );
  await openView("aging", "陈酿", "#aging");
  await measure("aging");
  await openView(
    "planting",
    "种植收益规划",
    '#season-spring[data-role="planting-season"]',
  );
  await selectPanel("all");
  assert(
    await frame.evaluate(() =>
      Object.values(window.__b17SearchIdentity).every(
        ({ input, host, controls }) =>
          input.isConnected &&
          input.parentElement === host &&
          host.closest('[data-role="planting-controls"]') === controls,
      ),
    ),
    "View switches keep all original search-node associations",
  );
  return {
    viewport: 1366,
    measurements,
    panels,
    sidebarViews: ["woody", "aging", "planting"],
    allSearchNodesRetained: true,
  };
}
async function sourcePickerState(picker, expectedValue) {
  const label = picker.locator("summary > .device-picker-filter-label");
  const value = picker.locator("summary > [data-device-picker-value]");
  assert.equal(
    await label.count(),
    1,
    "A source filter has one explicit external label",
  );
  assert.equal(await label.textContent(), "来源");
  assert.equal(
    await value.count(),
    1,
    "A source filter has one independent current-value node",
  );
  assert.equal(await value.textContent(), expectedValue);
  assert(
    await picker.evaluate((node) => {
      const summary = node.querySelector("summary");
      const label = summary.querySelector(".device-picker-filter-label");
      const value = summary.querySelector("[data-device-picker-value]");
      return (
        node.classList.contains("device-picker-filter") &&
        label.parentElement === summary &&
        value.parentElement === summary &&
        !value.contains(label)
      );
    }),
    "Source label and value use the current filter contract",
  );
  return { label: "来源", value: expectedValue, externalLabel: true };
}
async function columns(page, hash, tableSelector, columnId) {
  const frame = await route(page, hash);
  const table = frame.locator(tableSelector).filter({ visible: true }).first();
  const sourceFilterStates = [];
  assert(await table.isVisible());
  if (hash.includes("/animals/")) {
    const kind = hash.split("/").at(-1);
    const picker = frame.locator("#" + kind + "-source-picker");
    const search = frame.locator(
      kind === "farming"
        ? "#animal-search"
        : kind === "products"
          ? "#product-search"
          : "#slime-search",
    );
    const snapshot = () =>
      readPages(frame, table, (rows) =>
        rows.evaluateAll((rows) =>
          rows.map((row) => ({
            id: row.dataset.recordId,
            values: [...row.cells].map((cell) => cell.dataset.sortValue),
          })),
        ),
      );
    const before = await snapshot();
    assert(before.length);
    sourceFilterStates.push(await sourcePickerState(picker, "全部（可多选）"));
    await picker.locator("summary").click();
    await picker.locator('[data-device-picker-action="none"]').click();
    assert.deepEqual(await snapshot(), []);
    assert.deepEqual(
      (await frame.evaluate(() => window.GuidePage.current())).preferences
        .filters[kind + "Sources"],
      [],
    );
    sourceFilterStates.push(await sourcePickerState(picker, "未选择"));
    await page.keyboard.press("Escape");
    await route(page, "#/fish/prices");
    await route(page, hash);
    assert.deepEqual(
      await snapshot(),
      [],
      "Empty source selection restores as a legal current preference",
    );
    sourceFilterStates.push(await sourcePickerState(picker, "未选择"));
    await picker.locator("summary").click();
    await picker.locator('[data-device-picker-action="all"]').click();
    await page.keyboard.press("Escape");
    assert.deepEqual(
      await snapshot(),
      before,
      "Source filtering preserves every retained amount and probability",
    );
    sourceFilterStates.push(await sourcePickerState(picker, "全部（可多选）"));
    await search.fill("__no_such_animal_result__");
    assert.deepEqual(await snapshot(), []);
    await search.fill("");
    assert.deepEqual(await snapshot(), before);
    const order = await search.evaluate((input, kind) => {
      const area = document.getElementById(
        kind === "slime" ? "animal-slime-toolbar" : "animal-toolbar",
      );
      const shown = (node) => node.getClientRects().length > 0;
      const last = [
        ...area
          .querySelector('[data-guide-control-group="filters"]')
          .querySelectorAll('input:not([type="checkbox"]),select'),
      ]
        .filter(shown)
        .at(-1);
      const source = document.getElementById(kind + "-source-picker");
      const house = document.getElementById("house");
      const device = document.getElementById("animal-device-picker");
      return {
        searchLast: last === input,
        sourceBeforeHouse:
          kind === "slime" ||
          !!(
            source.compareDocumentPosition(house) &
            Node.DOCUMENT_POSITION_FOLLOWING
          ),
        houseBeforeDevice:
          kind === "slime" ||
          !!(
            device.closest('[data-guide-control-group="planning"]') &&
            house.compareDocumentPosition(device) &
              Node.DOCUMENT_POSITION_FOLLOWING
          ),
      };
    }, kind);
    assert(
      order.searchLast && order.sourceBeforeHouse && order.houseBeforeDevice,
    );
    assert.equal(await frame.locator("#positive").count(), 0);
  }
  const header = table.locator('th[data-column-id="' + columnId + '"]');
  await assertNoColumnDragging(table);
  await table.evaluate((table) => {
    window.__b16Row = table.tBodies[0].rows[0];
    window.__b16Table = table;
  });
  await moveColumn(frame, table, columnId, { direction: "down" });
  assert(
    await table.evaluate(
      (table) =>
        table === window.__b16Table &&
        table.tBodies[0].rows[0] === window.__b16Row,
    ),
    "column-only changes preserve the table and its rows",
  );
  await header.locator(".sort-button").click();
  const result = await table.evaluate((table, columnId) => {
    const ids = [...table.tHead.rows[0].cells].map((c) => c.dataset.columnId);
    const head = table.querySelector('th[data-column-id="' + columnId + '"]');
    return {
      ids,
      direction: head.getAttribute("aria-sort"),
      rows: [...table.tBodies[0].rows]
        .filter((row) => !row.hidden)
        .map((row) => ({
          id: row.dataset.recordId || row.dataset.plantId,
          ids: [...row.cells].map((c) => c.dataset.columnId),
          value: row.querySelector('[data-column-id="' + columnId + '"]')
            .dataset.sortValue,
          summary: row.dataset.recordId === "slime-egg:expected",
        })),
    };
  }, columnId);
  assert.equal(result.ids[0], "name");
  if (tableSelector === "#slime-eggs") {
    assert.equal(result.rows.at(-1).id, "slime-egg:expected");
    const eggIds = result.rows
      .filter((row) => !row.summary)
      .map((row) => row.id);
    assert.equal(eggIds.length, 4);
    assert.equal(new Set(eggIds).size, 4);
    assert(eggIds.every((id) => /^slime-egg:(680|413|437|439)$/.test(id)));
  }
  for (const row of result.rows) {
    assert.deepEqual(row.ids, result.ids);
  }
  const values = result.rows
    .filter((row) => row.value !== "" && !row.summary)
    .map((row) => Number(row.value));
  assert(values.length > 1);
  for (let i = 1; i < values.length; i++) {
    assert(
      result.direction === "ascending"
        ? values[i - 1] <= values[i]
        : values[i - 1] >= values[i],
      "sorting compares exact semantic numeric values",
    );
  }
  await table.evaluate((table) => {
    window.__b16Row = table.tBodies[0].rows[0];
  });
  await route(
    page,
    hash.includes("/animals/") ? "#/fish/prices" : "#/animals/farming",
  );
  const cached = await route(page, hash);
  assert(
    await cached
      .locator(tableSelector)
      .filter({ visible: true })
      .first()
      .evaluate(
        (table) =>
          table === window.__b16Table &&
          table.tBodies[0].rows[0] === window.__b16Row,
      ),
    "an unchanged cached return keeps semantic table rows",
  );
  const visibility = await cached
    .locator(tableSelector)
    .filter({ visible: true })
    .first()
    .evaluate(
      (table, { hash, columnId }) => {
        const page = window.GuidePage;
        const kind = hash.includes("/animals/")
          ? hash.split("/").at(-1)
          : table.dataset.columnGroup;
        const previous = [...page.current().preferences.visibleColumns[kind]];
        const submit = (ids) =>
          hash.includes("/animals/")
            ? page.change({ visibleColumns: { [kind]: ids } })
            : page.setTableSettings(kind, { visible: ids });
        submit(previous.filter((id) => id !== "name" && id !== columnId));
        const state = page.current().preferences;
        const hidden = table.querySelector(
          'th[data-column-id="' + columnId + '"]',
        ).hidden;
        const fixed = !table.querySelector('th[data-column-id="name"]').hidden;
        const aligned = [...table.tBodies[0].rows].every(
          (row) =>
            row.querySelector('[data-column-id="' + columnId + '"]').hidden,
        );
        const saved = JSON.parse(localStorage.getItem(page.storageKey));
        submit(previous);
        return {
          version: state.schemaVersion,
          hidden,
          fixed,
          aligned,
          saved: saved.visibleColumns[kind],
          restored: !table.querySelector(
            'th[data-column-id="' + columnId + '"]',
          ).hidden,
          columnId,
        };
      },
      { hash, columnId },
    );
  assert.equal(visibility.version, 10);
  assert(
    visibility.hidden &&
      visibility.fixed &&
      visibility.aligned &&
      visibility.restored,
  );
  assert(
    visibility.saved.includes("name") && !visibility.saved.includes(columnId),
  );
  return {
    ids: result.ids,
    rawNumericOrder: true,
    rowAndHandleIdentity: true,
    cacheIdentity: true,
    visibleColumnsCommonState: true,
    fixedNameRetained: true,
    sourceFilterStates,
  };
}
async function lifecycle(page, kind) {
  const hash =
    kind === "crops" ? "#/crops/planting/spring" : "#/animals/farming";
  const frame = await route(page, hash);
  const before = await frame.evaluate(() => {
    const api = window.GuidePage;
    api.activate(api.current().context);
    window.__b16Revision = api.current().revision;
    api.activate(api.current().context);
    const assertRevision = api.current().revision;
    window.__b16Changes = 0;
    window.__b16Observer = new MutationObserver(
      (rows) => (window.__b16Changes += rows.length),
    );
    window.__b16Observer.observe(document.querySelector("main"), {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    window.__b16Late = [
      ...document.querySelectorAll(
        "[data-guide-columns-reset],[data-guide-table-settings],.sort-button",
      ),
    ].slice(0, 5);
    return { revision: window.__b16Revision, after: assertRevision };
  });
  assert.equal(before.revision, before.after);
  await route(page, "#/fish/prices");
  await frame.evaluate(() => (window.__b16Changes = 0));
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    window.__b16Prior = R.selection();
    R.update(C.selectAssumption(R.selection(), "coalPrice", 31.25));
  });
  await frame.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  assert.equal(
    await frame.evaluate(() => window.__b16Changes),
    0,
    "inactive pages cannot paint",
  );
  assert.equal(
    await frame.evaluate(() => window.GuidePage.activate()),
    false,
    "a late hidden activation cannot revive a page",
  );
  await route(page, hash);
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current())).conditions
      .assumptions.coalPrice,
    31.25,
  );
  await page.evaluate(() =>
    window.GuideConditionRuntime.update(window.__b16Prior),
  );
  await settled(page);
  const released = await frame.evaluate(() => {
    window.__b16Observer.disconnect();
    const api = window.GuidePage;
    const key = api.storageKey;
    api.dispose();
    const html = document.querySelector("main").innerHTML;
    const stored = localStorage.getItem(key);
    for (const button of window.__b16Late) {
      button.click();
    }
    for (const input of document.querySelectorAll("input")) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    api.updateConditions(window.GuideConditionRuntime.current());
    return {
      sameDOM: html === document.querySelector("main").innerHTML,
      sameStorage: stored === localStorage.getItem(key),
      disposed: api.isDisposed(),
      active: api.isActive(),
      lateActivation: api.activate(),
    };
  });
  assert(
    released.sameDOM &&
      released.sameStorage &&
      released.disposed &&
      !released.active &&
      !released.lateActivation,
  );
  return {
    equalActivationIdempotent: true,
    inactiveNoPaint: true,
    latestConditionApplied: true,
    lateCallbacksReleased: true,
  };
}
async function partial(page) {
  let frame = await route(page, "#/crops/planting/spring");
  await frame.locator("#season-spring .season-list .filter").fill("跨内容偏好");
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  const machine = await frame.evaluate(
    () =>
      window.CropPage.catalogue.devices.find((m) =>
        m.id.startsWith("Cornucopia_"),
      )?.id,
  );
  assert(
    machine,
    "Mod catalogue must include an explicitly identified optional machine",
  );
  await frame.evaluate((machine) => {
    window.CropPage.commit({
      devices: { [machine]: false },
      columns: {
        comparison: [
          "name",
          machine,
          ...window.CropPage.columns("comparison").filter(
            (id) => id !== "name" && id !== machine,
          ),
        ],
      },
    });
  }, machine);
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    R.update(
      C.selectEvent(R.selection(), "susan", !R.selection().events.susan),
    );
  });
  frame = await settled(page);
  assert.equal(await frame.evaluate(() => window.GuidePage.storageKey), key);
  assert.equal(
    await frame.locator("#season-spring .season-list .filter").inputValue(),
    "跨内容偏好",
  );
  const picker = page.locator("#app-mod-picker");
  await picker.locator("summary").click();
  await picker.locator("#app-mod-none").click();
  await picker.locator('[data-content-pack="SVE"]').check();
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  const after = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.equal(after.devices[machine], false);
  assert.equal(after.columns.comparison[1], machine);
  await frame
    .locator("#season-spring .planting-start-day:visible")
    .selectOption("3");
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current())).preferences
      .devices[machine],
    false,
  );
  await picker.locator("summary").click();
  await picker.locator("#app-mod-none").click();
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  assert.equal(
    await frame.evaluate(() => window.GuidePage.storageKey),
    "stardew-guide-crops-v10:vanilla",
  );
  assert.equal(
    await frame.locator("#season-spring .season-list .filter").inputValue(),
    "",
  );
  await picker.locator("summary").click();
  await picker.locator("#app-mod-all").click();
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current())).preferences
      .devices[machine],
    false,
  );
  await frame.locator("#season-spring .season-list .filter").fill("");
  await frame
    .locator("#season-spring .planting-start-day:visible")
    .selectOption("1");
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    R.update(C.selectEvent(R.selection(), "susan", false));
  });
  await settled(page);
  return {
    key,
    modSusanShared: true,
    vanillaIndependent: true,
    hiddenDeviceAndColumnPreserved: machine,
    newlyVisibleStateRetained: true,
  };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs, susan }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({ contentPacks: profile === "vanilla" ? [] : packs }),
      );
      localStorage.setItem(
        "stardew-guide-conditions-v1",
        JSON.stringify({
          schemaVersion: 1,
          revision: 0,
          professions: {},
          events: { susan },
          assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
        }),
      );
    },
    { ...identity, packs },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({ ...identity, error: error.message }),
  );
  page.on("console", (m) => {
    if (m.type() === "error") {
      report.consoleErrors.push({ ...identity, text: m.text() });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const initial = await settled(page);
    assert.equal(
      await initial.evaluate(() => GuidePage.current().conditions.events.susan),
      identity.susan,
    );
    await check(identity, "crop current state and I/O recovery", () =>
      cropStorage(page),
    );
    await check(
      identity,
      "planting semantic columns, exact sorting and cache nodes",
      () =>
        columns(
          page,
          "#/crops/planting/spring",
          "#season-spring .season-list table",
          "net",
        ),
    );
    await check(
      identity,
      "animal farming semantic columns and cache nodes",
      () => columns(page, "#/animals/farming", "#animal-table", "net"),
    );
    await check(
      identity,
      "animal products semantic columns and raw minutes",
      () => columns(page, "#/animals/products", "#product-table", "batch"),
    );
    await check(
      identity,
      "slime stable IDs, columns and weighted summary",
      () => columns(page, "#/animals/slime", "#slime-eggs", "price"),
    );
    if (identity.profile === "modded" && !identity.susan) {
      await check(
        identity,
        "crop complete catalogue, partial content and profile scope",
        () => partial(page),
      );
    }
    await check(identity, "crop active/inactive/dispose boundary", () =>
      lifecycle(page, "crops"),
    );
    await check(identity, "animal active/inactive/dispose boundary", () =>
      lifecycle(page, "animals"),
    );
  } finally {
    await context.close();
  }
}
async function standaloneRecovery(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    deviceScaleFactor: 1,
  });
  await context.addInitScript((susan) => {
    localStorage.setItem(
      "stardew-guide-conditions-v1",
      JSON.stringify({ schemaVersion: 1, events: { susan } }),
    );
  }, identity.susan);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({ ...identity, error: error.message }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({ ...identity, text: message.text() });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(
      () =>
        window.GuidePage?.isActive() &&
        document.querySelector("#honey .guide-object-season-select"),
    );
    await check(
      identity,
      "standalone crop current selections survive later read failure and recover",
      async () => {
        assert.equal(
          await page.evaluate(
            () => GuidePage.current().conditions.events.susan,
          ),
          identity.susan,
        );
        const expected = {
          "year-round": "fall",
          honey: "summer",
          aging: "winter",
        };
        for (const [view, season] of Object.entries(expected)) {
          await page
            .locator("#" + view + " .guide-object-season-select")
            .selectOption(season);
        }
        await faults(page);
        await page.evaluate(() => {
          window.__b16IO.read = true;
          window.GuidePage.deactivate();
          window.GuidePage.activate();
        });
        assert.deepEqual(
          (await page.evaluate(() => window.GuidePage.current())).preferences
            .objectSeasons,
          expected,
        );
        assert(
          (
            await page.locator("#crop-preference-status").textContent()
          ).includes("读取失败"),
        );
        await page
          .locator("#honey .guide-object-season-select")
          .selectOption("spring");
        expected.honey = "spring";
        const saved = await page.evaluate(() =>
          JSON.parse(window.__b16IO.get.call(localStorage, window.__b16IO.key)),
        );
        assert.deepEqual(
          saved.objectSeasons,
          expected,
          "Editing one field retains the other current legal selections",
        );
        await page.evaluate(() => {
          window.__b16IO.read = false;
          window.GuidePage.deactivate();
          window.GuidePage.activate();
        });
        assert.deepEqual(
          (await page.evaluate(() => window.GuidePage.current())).preferences
            .objectSeasons,
          expected,
        );
        assert(await page.locator("#crop-preference-status").isHidden());
        await page.evaluate(() => {
          localStorage.removeItem(window.__b16IO.key);
          window.GuidePage.deactivate();
          window.GuidePage.activate();
        });
        const defaults = (await page.evaluate(() => window.GuidePage.current()))
          .preferences;
        assert.deepEqual(defaults.objectSeasons, {
          "year-round": "all",
          honey: "all",
          aging: "all",
        });
        assert.equal(defaults.planning.startDay, 1);
        return {
          standalone: true,
          currentSelectionsRetained: true,
          otherFieldsRetained: true,
          readPromptRecovered: true,
          explicitMissingDefaults: true,
        };
      },
    );
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const match = /^\/reports\/(vanilla|modded)\/crop\.html$/.exec(pathname);
    if (handbookPaths.has(pathname)) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (match) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(
        fs.readFileSync(reportPath(buildRoot, match[1], standaloneFilename)),
      );
    } else if (pathname === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await listenHttp(server);
  const origin = "http://127.0.0.1:" + server.address().port;
  const urls = {
    file: pathToFileURL(candidate).href,
    http: origin + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      for (const { profile, susan } of [
        { profile: "vanilla", susan: false },
        { profile: "modded", susan: false },
        { profile: "modded", susan: true },
      ]) {
        await scenario(browser, urls[protocol], { protocol, profile, susan });
        const url =
          protocol === "file"
            ? pathToFileURL(reportPath(buildRoot, profile, standaloneFilename))
                .href
            : origin + "/reports/" + profile + "/crop.html";
        await standaloneRecovery(browser, url, {
          protocol,
          profile,
          susan,
          standalone: true,
        });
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
    passed: report.checks.filter((c) => c.status === "passed").length,
    failed: report.checks.filter((c) => c.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([k, v]) => k !== "passed" && v,
  )
    ? "failed"
    : "passed";
  save();
  console.log(JSON.stringify({ status: report.status, counts: report.counts }));
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
