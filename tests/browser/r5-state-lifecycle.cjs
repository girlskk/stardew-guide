// Same-batch product interactions in Windows Chrome. Only Storage failures are
// injected; complete generated scripts and public lifecycle APIs stay intact.
"use strict";
const fs = require("node:fs");
const { readPages } = require("../helpers/table-pagination-browser.cjs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const {
  moveColumn,
  closeSettings,
  assertNoColumnDragging,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  assert(process.argv[index]?.startsWith("--") && process.argv[index + 1]);
  args[process.argv[index].slice(2)] = process.argv[index + 1];
}
for (const key of ["candidate", "output", "temp", "playwright", "chrome"]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const profiles = readHandbook(candidate).profiles;
const packs = profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const report = {
  schemaVersion: 1,
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length },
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
    "Fish and processing current-only preferences, stable columns/raw " +
    "sorting, cache lifecycle, inactive conditions, I/O recovery, dispose; " +
    "file and HTTP, three scenarios. Shared Mod/Susan and partial content " +
    "projection use additional actual shell flows.",
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-r5-state-lifecycle.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
async function check(identity, name, action) {
  try {
    const evidence = await action();
    report.checks.push({ ...identity, name, status: "passed", evidence });
    save();
  } catch (error) {
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      error: error.stack,
    });
    save();
    if (args["continue-on-failure"] !== "true") {
      throw error;
    }
  }
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      return (
        frame &&
        document.querySelector("#app-loading")?.hidden &&
        frame.contentWindow?.GuidePage?.isActive()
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
async function fault(frame, key) {
  await frame.evaluate((key) => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.__r5Storage = { key, denyRead: false, denyWrite: false, get, set };
    Storage.prototype.getItem = function (name) {
      if (name === key && window.__r5Storage.denyRead) {
        throw Error("Expected R5 read failure");
      }
      return get.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key && window.__r5Storage.denyWrite) {
        throw Error("Expected R5 write failure");
      }
      return set.call(this, name, value);
    };
  }, key);
}
async function storageRead(frame) {
  return frame.evaluate(() =>
    JSON.parse(
      window.__r5Storage.get.call(localStorage, window.__r5Storage.key),
    ),
  );
}
async function flags(frame, values) {
  await frame.evaluate(
    (values) => Object.assign(window.__r5Storage, values),
    values,
  );
}
async function activate(frame) {
  await frame.evaluate(() => {
    window.GuidePage.deactivate();
    window.GuidePage.activate();
  });
}
async function fillInput(frame, selector, value) {
  await frame.locator(selector).fill(value);
  await frame.locator(selector).dispatchEvent("input");
}
async function fishStorage(page) {
  const contract = await (
    await route(page, "#/fish/prices")
  ).evaluate(() => ({
    create: typeof window.GuideFishApplication?.create,
    application: typeof window.GuideFishPage.application()?.prices,
    version: window.GuidePage.current().preferences.schemaVersion,
    visible: window.GuidePage.current().preferences.visibleColumns,
  }));
  assert.equal(contract.create, "function");
  assert.equal(contract.application, "function");
  assert.equal(contract.version, 9);
  for (const ids of Object.values(contract.visible)) {
    assert(ids.includes("name"));
  }
  let frame = await route(page, "#/fish/prices");
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  await fillInput(frame, "#search", "鲤鱼");
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current())).preferences.groups
      .raw.search,
    "鲤鱼",
  );
  await fault(frame, key);
  await flags(frame, { denyRead: true });
  await route(page, "#/animals/farming");
  frame = await route(page, "#/fish/prices");
  assert.equal(await frame.locator("#search").inputValue(), "鲤鱼");
  assert(
    (await frame.locator("#fish-preference-status").textContent()).includes(
      "读取失败",
    ),
  );
  await frame.locator("#kind").selectOption("normal");
  assert.equal((await storageRead(frame)).groups.raw.search, "鲤鱼");
  await flags(frame, { denyWrite: true });
  await fillInput(frame, "#search", "金枪鱼");
  await route(page, "#/animals/farming");
  frame = await route(page, "#/fish/prices");
  assert.equal(await frame.locator("#search").inputValue(), "金枪鱼");
  assert(
    (await frame.locator("#fish-preference-status").textContent()).includes(
      "未保存",
    ),
  );
  await flags(frame, { denyRead: false, denyWrite: false });
  await frame.locator("#kind").selectOption("");
  await activate(frame);
  assert.equal((await storageRead(frame)).groups.raw.search, "金枪鱼");
  assert(await frame.locator("#fish-preference-status").isHidden());
  for (const raw of [
    "{invalid",
    JSON.stringify({
      schemaVersion: 777,
      groups: { raw: { search: "invalid" } },
    }),
    null,
  ]) {
    await frame.evaluate((raw) => {
      const test = window.__r5Storage;
      if (raw === null) {
        localStorage.removeItem(test.key);
      } else {
        test.set.call(localStorage, test.key, raw);
      }
    }, raw);
    await activate(frame);
    assert.equal(await frame.locator("#search").inputValue(), "");
    assert.equal(await frame.locator("#kind").inputValue(), "");
  }
  return {
    key,
    readFailureRetainsFilter: true,
    writeFailureRetainsSession: true,
    recovery: true,
    malformedUnknownMissingReset: true,
  };
}
async function fishColumns(page) {
  const frame = await route(page, "#/fish/prices");
  const header = frame.locator(
    '#raw-fish-table th[data-column-id="price-gold"]',
  );
  await header.locator("button[data-key]").evaluate((button) => {
    button.dataset.label = "已改中文标题";
    button.textContent = "已改中文标题";
  });
  await assertNoColumnDragging(frame.locator("#raw-fish-table"));
  await moveColumn(frame, "raw-fish-table", "price-gold");
  await header.locator("button[data-key]").click();
  const actual = await frame.evaluate(() => {
    const table = document.getElementById("raw-fish-table");
    const ids = [...table.tHead.rows[0].cells].map(
      (cell) => cell.dataset.columnId,
    );
    return {
      ids,
      rows: [...table.tBodies[0].rows].map((row) => ({
        ids: [...row.cells].map((cell) => cell.dataset.columnId),
        price: Number(
          row.querySelector('[data-column-id="price-gold"]').dataset.value,
        ),
      })),
      sort: window.GuidePage.current().preferences.groups.raw.sort,
    };
  });
  assert.equal(actual.ids[0], "name");
  assert.equal(actual.sort, "price-gold");
  assert(actual.rows.length > 1);
  for (const row of actual.rows) {
    assert.deepEqual(row.ids, actual.ids);
  }
  for (let index = 1; index < actual.rows.length; index++) {
    assert(actual.rows[index - 1].price >= actual.rows[index].price);
  }
  await frame.evaluate(() => {
    const row = document.querySelector("#raw-fish-table tbody tr");
    window.__r5RawFirstRow = row;
    window.__r5RawBefore = {
      id: row.dataset.fishId,
      price: Number(
        row.querySelector('[data-column-id="price-gold"]').dataset.value,
      ),
    };
  });
  await route(page, "#/processing/crops/spring");
  const cached = await route(page, "#/fish/prices");
  assert(
    await cached.evaluate(
      () =>
        document.querySelector("#raw-fish-table tbody tr") ===
        window.__r5RawFirstRow,
    ),
    "Unchanged cached activation retains actual raw row nodes",
  );
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    window.__r5PriorConditions = R.selection();
    R.update(
      C.selectProfession(
        C.selectProfession(R.selection(), "fishing", 5, "6"),
        "fishing",
        10,
        "8",
      ),
    );
  });
  await settled(page);
  const changed = await cached.evaluate(() => {
    const before = window.__r5RawBefore;
    const row = [...document.querySelectorAll("#raw-fish-table tbody tr")].find(
      (row) => row.dataset.fishId === before.id,
    );
    const record = JSON.parse(
      document.getElementById("fish-data").textContent,
    ).find((record) => record.id === before.id);
    const global = window.GuidePage.current().conditions;
    const derived = window.GuideConditions.derive(global);
    const rivera =
      window.GuideFishPage.application().allows("RSV") &&
      JSON.parse(document.getElementById("fishing-sites-data").textContent)
        .profile !== "vanilla" &&
      global.events.rivera;
    return {
      before: before.price,
      actual: Number(
        row.querySelector('[data-column-id="price-gold"]').dataset.value,
      ),
      expected: (rivera ? record.riveraPrices : record.prices)[
        derived.fishingProfession
      ][2],
    };
  });
  assert.notEqual(
    changed.actual,
    changed.before,
    "A changed global profession refreshes cached raw prices",
  );
  assert.equal(changed.actual, changed.expected);
  await page.evaluate(() =>
    window.GuideConditionRuntime.update(window.__r5PriorConditions),
  );
  await settled(page);
  async function cachedTable(
    hash,
    tableId,
    column,
    selectId,
    value,
    resetValue,
    tabId,
  ) {
    let current = await route(page, hash);
    if (tabId) {
      await current.locator("#" + tabId).click();
    }
    await current.evaluate((tableId) => {
      window.__r5CachedTableRow =
        document.getElementById(tableId).tBodies[0].rows[0];
      if (!window.__r5CachedTableRow) {
        throw Error("Expected visible initial cached table " + tableId);
      }
    }, tableId);
    await route(page, "#/processing/crops/spring");
    current = await route(page, hash);
    assert(await current.locator("#" + tableId).isVisible());
    assert(
      await current.evaluate(
        (tableId) =>
          document.getElementById(tableId).tBodies[0].rows[0] ===
          window.__r5CachedTableRow,
        tableId,
      ),
      tableId + " unchanged return retains its first row",
    );
    await moveColumn(current, tableId, column);
    assert(
      await current.evaluate(
        (tableId) =>
          document.getElementById(tableId).tBodies[0].rows[0] ===
          window.__r5CachedTableRow,
        tableId,
      ),
      tableId + " a pure column move retains row identity",
    );
    await current.locator("#" + selectId).selectOption(value);
    assert(
      await current.evaluate(
        (tableId) =>
          document.getElementById(tableId).tBodies[0].rows[0] !==
          window.__r5CachedTableRow,
        tableId,
      ),
      tableId + " a changed actual preference invalidates rows",
    );
    await current.locator("#" + selectId).selectOption(resetValue);
    return current;
  }
  const smoking = await cachedTable(
    "#/fish/smoking",
    "smoking-table",
    "gain",
    "smoke-quality",
    "0",
    "all",
  );
  await smoking.evaluate(
    () =>
      (window.__r5SmokeGain = Number(
        document.querySelector(
          '#smoking-table tbody tr [data-column-id="gain"]',
        ).dataset.value,
      )),
  );
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    window.__r5PriorConditions = R.selection();
    R.update(C.selectAssumption(R.selection(), "coalPrice", 1));
  });
  await settled(page);
  assert.equal(
    await smoking.evaluate(
      () =>
        Number(
          document.querySelector(
            '#smoking-table tbody tr [data-column-id="gain"]',
          ).dataset.value,
        ) - window.__r5SmokeGain,
    ),
    249,
    "Changed coal price invalidates smoking values",
  );
  await page.evaluate(() =>
    window.GuideConditionRuntime.update(window.__r5PriorConditions),
  );
  await settled(page);
  await cachedTable(
    "#/fish/ponds",
    "pond-table",
    "income",
    "pond-pop",
    "1",
    "0",
    "pond-economy-tab",
  );
  const materials = await cachedTable(
    "#/fish/ponds",
    "pond-material-table",
    "mean",
    "pond-material-pop",
    "1",
    "0",
    "pond-materials-tab",
  );
  await materials.evaluate(() => {
    const row = [
      ...document.querySelectorAll("#pond-material-table tbody tr"),
    ].find(
      (row) =>
        Number(row.querySelector('[data-column-id="mean"]').dataset.value) > 0,
    );
    if (!row) {
      throw Error("Expected a current material mean");
    }
    window.__r5Material = {
      fish: row.dataset.fishId,
      item: row.dataset.materialId,
      mean: Number(row.querySelector('[data-column-id="mean"]').dataset.value),
    };
  });
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    window.__r5PriorConditions = R.selection();
    R.update(C.selectEvent(R.selection(), "goldenCracker", true));
  });
  await settled(page);
  assert.equal(
    await materials.evaluate(() => {
      const old = window.__r5Material;
      const row = [
        ...document.querySelectorAll("#pond-material-table tbody tr"),
      ].find(
        (row) =>
          row.dataset.fishId === old.fish &&
          row.dataset.materialId === old.item,
      );
      return (
        Number(row.querySelector('[data-column-id="mean"]').dataset.value) /
        old.mean
      );
    }),
    2,
    "Changed cracker condition invalidates material means",
  );
  await page.evaluate(() =>
    window.GuideConditionRuntime.update(window.__r5PriorConditions),
  );
  await settled(page);
  const sites = await route(page, "#/fish/sites");
  async function consecutiveMoves(tableId, column) {
    const table = sites.locator("#" + tableId);
    await assertNoColumnDragging(table);
    await table.evaluate((node) => {
      window.__r5MovingTable = node;
      window.__r5MovingFirstRow = node.tBodies[0].rows[0];
    });
    for (let count = 0; count < 2; count++) {
      const result = await moveColumn(sites, tableId, column, { close: false });
      assert(
        await sites.evaluate(
          (tableId) =>
            document.getElementById(tableId) === window.__r5MovingTable &&
            document.getElementById(tableId).tBodies[0].rows[0] ===
              window.__r5MovingFirstRow,
          tableId,
        ),
        "Consecutive settings moves preserve the actual table and rows",
      );
      if (count === 1) {
        await closeSettings(result.settings);
      }
    }
  }
  await consecutiveMoves("fishing-sites-table", "coverage");
  await sites.locator(".site-open").first().click();
  assert.equal(
    await sites
      .locator(
        "#site-detail-table th button,[data-guide-table-settings=site-detail-table]",
      )
      .count(),
    0,
    "Static capture details do not offer semantic column controls",
  );
  await sites.evaluate(() => document.getElementById("site-dialog").close());
  return {
    column: "price-gold",
    translatedTitleDoesNotChangeIdentity: true,
    allRowsAligned: true,
    rawSortDescending: true,
    unchangedCacheRetainsRows: true,
    otherStaticViewsCacheAndColumnMovesRetainRows: true,
    changedPreferencesInvalidateRows: true,
    changedConditionsRefreshPrices: true,
    changedCoalAndCrackerRefreshValues: true,
    siteMainTwoConsecutiveSettingsMovesRetainNodes: true,
    detailIsStatic: true,
  };
}
async function fishSources(page, identity) {
  let frame = await route(page, "#/fish/prices");
  const scope = identity.profile === "vanilla" ? "vanilla" : "modded";
  const key = "stardew-guide-fish-v9:" + scope;
  const oldKey = "stardew-guide-fish-v4:" + scope;
  assert.equal(await frame.evaluate(() => window.GuidePage.storageKey), key);
  const oldValue = JSON.stringify({
    schemaVersion: 3,
    groups: { raw: { contentPacks: ["V"], search: "retired-source-filter" } },
  });
  await frame.evaluate(
    ({ key, oldKey, oldValue }) => {
      localStorage.setItem(oldKey, oldValue);
      localStorage.removeItem(key);
    },
    { key, oldKey, oldValue },
  );
  await activate(frame);
  assert.equal(await frame.locator("#search").inputValue(), "");
  const configurations = [
    {
      select: "pack",
      group: "raw",
      table: "raw-fish-table",
      hash: "#/fish/prices",
    },
    {
      select: "smoke-pack",
      group: "smoking",
      table: "smoking-table",
      hash: "#/fish/smoking",
    },
    {
      select: "pond-pack",
      group: "pond-economy",
      table: "pond-table",
      hash: "#/fish/ponds",
      tab: "pond-economy-tab",
    },
    {
      select: "pond-material-pack",
      group: "pond-materials",
      table: "pond-material-table",
      hash: "#/fish/ponds",
      tab: "pond-materials-tab",
    },
  ];
  const chosen = await frame.evaluate((configurations) => {
    const fish = JSON.parse(document.getElementById("fish-data").textContent);
    const ponds = JSON.parse(
      document.getElementById("pond-data").textContent,
    ).fish;
    const options = configurations.map(({ select }) =>
      [
        ...document
          .getElementById(select)
          .querySelectorAll("[data-device-picker-option]"),
      ].map((option) => option.value),
    );
    const common = options[0].filter(
      (id) =>
        options.every((ids) => ids.includes(id)) &&
        fish.some((row) => row.contentPack === id) &&
        ponds.some(
          (row) =>
            row.contentPack === id &&
            row.canPond &&
            row.rewards.some((reward) => reward.reachable),
        ),
    );
    return common.includes("RSV")
      ? "RSV"
      : common.find((id) => id !== "V") || common[0];
  }, configurations);
  assert(chosen, "Actual data supplies one source with fish and pond results");
  if (scope === "modded") {
    assert.notEqual(chosen, "V");
  }
  await frame.evaluate((configurations) => {
    for (const { select } of configurations) {
      for (const option of document
        .getElementById(select)
        .querySelectorAll("[data-device-picker-option]")) {
        option.parentElement.querySelector("span").textContent = "相同显示来源";
      }
    }
  }, configurations);
  async function selectSources(host, ids) {
    const picker = frame.locator("#" + host + " details");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker.locator('[data-device-picker-action="none"]').click();
    for (const id of ids) {
      await picker
        .locator('[data-device-picker-option][value="' + id + '"]')
        .check();
    }
    await picker.locator("summary").click();
  }
  let cachedTables = 0;
  for (const configuration of configurations) {
    frame = await route(page, configuration.hash);
    if (configuration.tab) {
      await frame.locator("#" + configuration.tab).click();
    }
    if (configuration.group === "pond-materials") {
      await frame.locator("#pond-material-item").click();
      await frame
        .locator('#pond-material-item-options [data-guide-choice-id="all"]')
        .click();
    }
    await selectSources(configuration.select, []);
    assert.equal(
      await frame.locator("#" + configuration.table + " tbody tr").count(),
      0,
      "Empty multi-selection returns no rows",
    );
    await selectSources(configuration.select, ["V", chosen]);
    if (chosen !== "V") {
      const combined = await readPages(
        frame,
        frame.locator("#" + configuration.table),
        (rows) =>
          rows.evaluateAll((rows) => {
            const records = new Map(
              JSON.parse(document.getElementById("fish-data").textContent).map(
                (row) => [row.id, row],
              ),
            );
            return [
              ...new Set(
                rows.map((row) => records.get(row.dataset.fishId).contentPack),
              ),
            ];
          }),
      );
      assert(
        combined.includes("V") && combined.includes(chosen),
        "A combined source selection includes both owners",
      );
    }
    await selectSources(configuration.select, [chosen]);
    const actual = await readPages(
      frame,
      frame.locator("#" + configuration.table),
      (rows) =>
        rows.evaluateAll(
          (rows, group) =>
            rows.map((row) => {
              const { fishId, materialId, quality } = row.dataset;
              if (group === "pond-materials") {
                return fishId + "|" + materialId;
              }
              if (group === "smoking") {
                return fishId + "|" + quality;
              }
              return fishId;
            }),
          configuration.group,
        ),
    );
    const result = await frame.evaluate(
      ({ configuration, chosen }) => {
        const fish = JSON.parse(
          document.getElementById("fish-data").textContent,
        );
        const ponds = JSON.parse(
          document.getElementById("pond-data").textContent,
        ).fish;
        const expected =
          configuration.group === "pond-materials"
            ? ponds
                .filter((row) => row.canPond && row.contentPack === chosen)
                .flatMap((row) =>
                  [
                    ...new Set(
                      row.rewards
                        .filter((reward) => reward.reachable)
                        .map((reward) => reward.id),
                    ),
                  ].map((id) => row.id + "|" + id),
                )
            : (configuration.group === "pond-economy"
                ? ponds.filter(
                    (row) => row.canPond && row.contentPack === chosen,
                  )
                : fish.filter((row) => row.contentPack === chosen)
              ).flatMap((row) =>
                configuration.group === "smoking"
                  ? [0, 1, 2, 3].map((quality) => row.id + "|" + quality)
                  : [row.id],
              );
        const table = document.getElementById(configuration.table);
        const rows = [...table.tBodies[0].rows];
        window.__r5SourceRow = rows[0];
        return {
          expected,
          preference:
            window.GuidePage.current().preferences.groups[configuration.group],
          options: [
            ...document
              .getElementById(configuration.select)
              .querySelectorAll("[data-device-picker-option]"),
          ].map((option) => ({
            id: option.value,
            label: option.parentElement.querySelector("span").textContent,
          })),
        };
      },
      { configuration, chosen },
    );
    assert(actual.length > 0);
    assert.deepEqual(
      actual.sort(),
      result.expected.sort(),
      configuration.group,
    );
    assert.deepEqual(result.preference.contentPacks, [chosen]);
    assert(!Object.hasOwn(result.preference, "contentPack"));
    assert.equal(
      new Set(result.options.map((option) => option.id)).size,
      result.options.length,
    );
    assert(result.options.every((option) => option.label === "相同显示来源"));
    await route(page, "#/processing/crops/spring");
    frame = await route(page, configuration.hash);
    if (configuration.tab) {
      await frame.locator("#" + configuration.tab).click();
    }
    assert(
      await frame.evaluate(
        (table) =>
          document.getElementById(table).tBodies[0].rows[0] ===
          window.__r5SourceRow,
        configuration.table,
      ),
    );
    cachedTables++;
  }
  const saved = await frame.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    key,
  );
  assert.equal(saved.schemaVersion, 9);
  for (const { group } of configurations) {
    assert.deepEqual(saved.groups[group].contentPacks, [chosen]);
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  frame = await settled(page);
  for (const { select } of configurations) {
    assert.deepEqual(
      await frame
        .locator("#" + select + " [data-device-picker-option]:checked")
        .evaluateAll((nodes) => nodes.map((node) => node.value)),
      [chosen],
    );
  }
  let hiddenSelectionRestored = false;
  if (scope === "modded") {
    async function selectedPacks(ids) {
      const picker = page.locator("#app-mod-picker");
      await picker.locator("summary").click();
      await picker.locator("#app-mod-none").click();
      for (const id of ids) {
        await picker.locator('[data-content-pack="' + id + '"]').check();
      }
      await picker.locator("#app-mod-apply").click();
      return settled(page);
    }
    frame = await selectedPacks([chosen === "SVE" ? "MC" : "SVE"]);
    assert.equal(await frame.evaluate(() => window.GuidePage.storageKey), key);
    const hidden = await frame.evaluate(
      ({ configurations, chosen }) =>
        configurations.map(({ select, group }) => ({
          present: !!document
            .getElementById(select)
            .querySelector(
              '[data-device-picker-option][value="' + chosen + '"]',
            ),
          saved:
            window.GuidePage.current().preferences.groups[group].contentPacks,
        })),
      { configurations, chosen },
    );
    for (const value of hidden) {
      assert.equal(value.present, false);
      assert.deepEqual(value.saved, [chosen]);
    }
    frame = await route(page, "#/fish/prices");
    await frame.locator("#kind").selectOption("normal");
    await frame.locator("#kind").selectOption("");
    for (const { group } of configurations) {
      assert.deepEqual(
        (
          await frame.evaluate(
            (key) => JSON.parse(localStorage.getItem(key)),
            key,
          )
        ).groups[group].contentPacks,
        [chosen],
      );
    }
    frame = await selectedPacks(packs);
    for (const { select } of configurations) {
      assert.deepEqual(
        await frame
          .locator("#" + select + " [data-device-picker-option]:checked")
          .evaluateAll((nodes) => nodes.map((node) => node.value)),
        [chosen],
      );
    }
    hiddenSelectionRestored = true;
  }
  for (const configuration of configurations) {
    frame = await route(page, configuration.hash);
    if (configuration.tab) {
      await frame.locator("#" + configuration.tab).click();
    }
    const picker = frame.locator("#" + configuration.select + " details");
    if (!(await picker.evaluate((node) => node.open))) {
      await picker.locator("summary").click();
    }
    await picker.locator('[data-device-picker-action="all"]').click();
    await picker.locator("summary").click();
  }
  frame = await route(page, "#/fish/sites");
  const savedSiteSearch = await frame.locator("#site-search").inputValue();
  const siteTable = frame.locator("#fishing-sites-table");
  const ids = await readPages(frame, siteTable, (rows) =>
    rows.evaluateAll((rows) => rows.map((row) => row.dataset.siteId)),
  );
  const localSite = await frame.evaluate((ids) => {
    const sites = new Map(
      JSON.parse(
        document.getElementById("fishing-sites-data").textContent,
      ).sites.map((site) => [site.id, site]),
    );
    return ids
      .map((id) => sites.get(id))
      .find((site) => site.contentPack === "V")?.name;
  }, ids);
  assert(localSite);
  await frame.locator("#site-search").fill(localSite);
  const siteRows = () =>
    readPages(frame, siteTable, (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          id: row.dataset.siteId,
          values: [...row.querySelectorAll("[data-site-column]")].map(
            (cell) => cell.textContent,
          ),
        })),
      ),
    );
  const before = await siteRows();
  await selectSources("site-pack", []);
  assert.equal(await frame.locator("#fishing-sites-table tbody tr").count(), 0);
  await selectSources("site-pack", ["V"]);
  const selected = await siteRows();
  assert(selected.length);
  const original = new Map(
    before.map((row) => [row.id + "|" + JSON.stringify(row.values), row]),
  );
  for (const row of selected) {
    assert(
      original.has(row.id + "|" + JSON.stringify(row.values)),
      "Source filters do not recalculate site competition or probabilities",
    );
  }
  await frame.locator(".site-open").first().click();
  assert.equal(
    await frame
      .locator("#site-dialog [data-device-picker-option],#site-detail-pack")
      .count(),
    0,
    "Detail source filter is removed",
  );
  const detailCount = await frame
    .locator("#site-detail-table tbody tr")
    .count();
  assert(detailCount > 0);
  await frame.locator("#site-detail-search").fill("__no_fish__");
  assert.equal(await frame.locator("#site-detail-table tbody tr").count(), 0);
  await frame.locator("#site-detail-search").fill("");
  assert.equal(
    await frame.locator("#site-detail-table tbody tr").count(),
    detailCount,
  );
  await frame.evaluate(() => document.getElementById("site-dialog").close());
  const picker = frame.locator("#site-pack details");
  await picker.locator("summary").click();
  await picker.locator('[data-device-picker-action="all"]').click();
  await picker.locator("summary").click();
  await frame.locator("#site-search").fill(savedSiteSearch);
  assert.equal(
    await frame
      .locator("#smoke-profit,#pond-material-state,#habitat-sources")
      .count(),
    0,
  );
  assert.equal(
    await frame.evaluate((oldKey) => localStorage.getItem(oldKey), oldKey),
    oldValue,
  );
  return {
    key,
    schemaVersion: 9,
    chosenSource: chosen,
    controls: 5,
    emptyAndCombinedSelection: true,
    independentDisplayLabels: true,
    storedAndRestored: true,
    retiredKeyIgnored: true,
    cachedTables,
    hiddenSelectionRestored,
    siteCompetitionUnchanged: true,
    detailSearch: true,
  };
}
async function fishCapture(page) {
  const frame = await route(page, "#/fish/sites");
  const saved = await frame.evaluate(() =>
    Object.fromEntries(
      ["season", "weather", "search"].map((id) => [
        id,
        document.getElementById("site-" + id).value,
      ]),
    ),
  );
  try {
    await frame.locator("#site-season").selectOption("spring");
    await fillInput(frame, "#site-search", "");
    const details = [];
    for (const weather of ["dry", "rain"]) {
      await frame.locator("#site-weather").selectOption(weather);
      await frame.locator(".site-open").first().click();
      assert(await frame.locator("#site-dialog").isVisible());
      const rows = await frame.locator("#site-detail-table tbody tr").count();
      assert(
        rows > 0,
        "The actual " + weather + " site detail lists captured fish",
      );
      details.push({ weather, rows });
      await frame.evaluate(() =>
        document.getElementById("site-dialog").close(),
      );
    }
    const actual = await frame.evaluate(() => {
      const fish = JSON.parse(document.getElementById("fish-data").textContent);
      const data = JSON.parse(
        document.getElementById("fishing-sites-data").textContent,
      );
      const M = window.FishingSiteModel;
      const F = new Map(fish.map((row) => [row.id, row]));
      const fields = [
        "method",
        "times",
        "weatherId",
        "eventIds",
        "inherited",
        "unsupportedPatchConditions",
        "ruleKey",
      ].sort();
      const weatherIds = ["all", "rain", "dry", "unsupported"];
      const issueIds = [
        "missing-fish-data",
        "catch-limit",
        "position-required",
        "probability-modifier",
        "inherited-location",
        "unsupported-patch",
        "special-location",
        "legendary-family-order",
        "missing-season",
        "unsupported-condition",
        "missing-time",
        "weather-unmodeled",
      ];
      const nonempty = (value) =>
        typeof value === "string" && value.trim().length > 0;
      const fail = (message) => {
        throw Error(message);
      };
      let habitatCount = 0;
      let entryCount = 0;
      for (const row of fish) {
        for (const habitat of row.habitats) {
          const capture = habitat.capture;
          habitatCount++;
          if (
            !capture ||
            JSON.stringify(Object.keys(capture).sort()) !==
              JSON.stringify(fields) ||
            !["rod", "trap"].includes(capture.method) ||
            !weatherIds.includes(capture.weatherId) ||
            typeof capture.inherited !== "boolean"
          ) {
            fail(
              "Actual fish habitat lacks its current structured capture facts",
            );
          }
          if (
            !Array.isArray(capture.times) ||
            !capture.times.every(
              (pair) =>
                Array.isArray(pair) &&
                pair.length === 2 &&
                pair.every(Number.isInteger),
            ) ||
            !Array.isArray(capture.eventIds) ||
            !capture.eventIds.every(nonempty) ||
            !Array.isArray(capture.unsupportedPatchConditions) ||
            !capture.unsupportedPatchConditions.every(
              (condition) =>
                typeof condition?.key === "string" &&
                typeof condition.value === "string",
            )
          ) {
            fail("Actual capture facts have invalid current types");
          }
          if (
            capture.method === "rod"
              ? !nonempty(capture.ruleKey)
              : capture.ruleKey !== null || capture.times.length !== 0
          ) {
            fail("Actual capture rule identity does not match its method");
          }
        }
      }
      for (const site of data.sites) {
        for (const entry of site.entries) {
          entryCount++;
          if (
            !nonempty(entry.ruleKey) ||
            !weatherIds.includes(entry.weatherId) ||
            !Array.isArray(entry.issueCodes) ||
            entry.issueCodes.some((code) => !issueIds.includes(code)) ||
            new Set(entry.issueCodes).size !== entry.issueCodes.length ||
            (entry.weatherId === "unsupported") !==
              entry.issueCodes.includes("weather-unmodeled")
          ) {
            fail(
              "Actual site entry lacks current explicit weather/issue identity",
            );
          }
          const source = F.get(entry.fish)?.habitats.some((habitat) => {
            const capture = habitat.capture;
            return (
              !habitat.magic &&
              habitat.locationId === site.locationId &&
              capture.method === "rod" &&
              capture.ruleKey === entry.ruleKey &&
              capture.weatherId === entry.weatherId &&
              JSON.stringify(capture.times) === JSON.stringify(entry.times) &&
              JSON.stringify([...capture.eventIds].sort()) ===
                JSON.stringify(entry.events)
            );
          });
          if (!source) {
            fail(
              "Actual site fields differ from capture facts and canonical event IDs",
            );
          }
        }
      }
      if (!habitatCount || !entryCount) {
        fail("Expected actual captured habitats and site entries");
      }
      const site = data.sites.find((site) =>
        site.entries.some(
          (entry) =>
            entry.seasons.includes("spring") &&
            entry.issueCodes.length === 0 &&
            entry.weatherId === "all" &&
            entry.times.some(([start, end]) => start <= 1200 && end > 1200) &&
            entry.minLevel <= 10 &&
            entry.minDepth <= 5 &&
            (entry.limitDepth < 0 || entry.limitDepth >= 5) &&
            entry.events.length === 0 &&
            (!entry.days?.length || entry.days.includes(1)) &&
            F.has(entry.fish),
        ),
      );
      if (!site) {
        fail("Expected an actual modeled spring site");
      }
      const original = JSON.stringify(site);
      const renamed = JSON.parse(original);
      for (const entry of renamed.entries) {
        entry.weather = "Changed weather display";
        entry.time = "Changed time display";
        entry.notes = "Changed capture notes";
        entry.issues = [];
      }
      const current = window.GuidePage.current().conditions;
      const derived = window.GuideConditions.derive(current);
      const query = {
        season: "spring",
        day: 1,
        start: 600,
        end: 2600,
        time: 1200,
        depth: 5,
        level: 10,
        perfect: 0,
        bobbers: 0,
        rod: "iridium",
        profession: derived.fishingProfession,
        artisan: derived.artisan,
        coal: derived.assumptions.coalPrice,
        dailyLuck: derived.assumptions.dailyLuck,
        rivera: false,
        events: [],
      };
      function signature(value) {
        return {
          raw: value.raw,
          smoked: value.smoked,
          best: value.best,
          complete: value.complete,
          minutes: value.minutes,
          modeledMinutes: value.modeledMinutes,
          rows: value.rows.map((row) => ({
            id: row.fish.id,
            p: row.p,
            raw: row.raw,
            smoked: row.smoked,
            best: row.best,
          })),
          excluded: value.excluded.map((row) => ({
            ruleKey: row.entry.ruleKey,
            fish: row.fish.id,
            reasons: row.reasonDetails.map((reason) => reason.id),
          })),
          intervals: value.intervals?.map((interval) => ({
            time: interval.time,
            timeEnd: interval.timeEnd,
            minutes: interval.minutes,
            ...signature(interval),
          })),
        };
      }
      const evaluations = ["dry", "rain"].map((weather) => ({
        weather,
        point: signature(M.evaluate(site, { ...query, weather }, F)),
        pointRenamed: signature(M.evaluate(renamed, { ...query, weather }, F)),
        range: signature(M.evaluateRange(site, { ...query, weather }, F)),
        rangeRenamed: signature(
          M.evaluateRange(renamed, { ...query, weather }, F),
        ),
      }));
      return {
        habitatCount,
        entryCount,
        captureFields: fields,
        site: site.id,
        evaluations,
        sourceUnchanged: JSON.stringify(site) === original,
      };
    });
    assert(actual.sourceUnchanged);
    for (const value of actual.evaluations) {
      assert.deepEqual(
        value.pointRenamed,
        value.point,
        "Actual " +
          value.weather +
          " point evaluation is independent of capture display text",
      );
      assert.deepEqual(
        value.rangeRenamed,
        value.range,
        "Actual " +
          value.weather +
          " range evaluation is independent of capture display text",
      );
      assert(
        value.range.rows.some((row) => row.p > 0),
        "Actual " + value.weather + " site has a positive modeled probability",
      );
    }
    return {
      habitats: actual.habitatCount,
      entries: actual.entryCount,
      captureFields: actual.captureFields,
      site: actual.site,
      details,
      displayIndependentWeatherCases: actual.evaluations.map(
        (value) => value.weather,
      ),
      sourceUnchanged: true,
    };
  } finally {
    await frame.evaluate(() => {
      const dialog = document.getElementById("site-dialog");
      if (dialog.open) {
        dialog.close();
      }
    });
    await frame.locator("#site-season").selectOption(saved.season);
    await frame.locator("#site-weather").selectOption(saved.weather);
    await fillInput(frame, "#site-search", saved.search);
  }
}
async function processingStorage(page) {
  const contract = await (
    await route(page, "#/processing/crops/spring")
  ).evaluate(() => ({
    application: typeof window.ProcessingApplication?.create,
    version: window.GuidePage.current().preferences.schemaVersion,
    catalogueFields: Object.keys(
      JSON.parse(
        document.getElementById("processing-catalogue-data").textContent,
      ),
    ).sort(),
    visible: window.GuidePage.current().preferences.visibleColumns,
  }));
  assert.equal(contract.application, "function");
  assert.equal(contract.version, 8);
  assert.deepEqual(contract.catalogueFields, [
    "conditionCoverage",
    "devices",
    "equipmentSources",
    "kinds",
    "plants",
    "produceTypes",
    "profile",
    "sectionDevices",
    "sources",
  ]);
  for (const kind of ["routes", "matrix"]) {
    assert(contract.visible[kind].includes("name"));
  }
  let frame = await route(page, "#/processing/crops/spring");
  const section = "#priority-spring";
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  await frame.locator(section + " .priority-criterion").selectOption("gain");
  await fillInput(frame, section + " .priority-search", "上古水果");
  await fault(frame, key);
  await flags(frame, { denyRead: true });
  await route(page, "#/fish/prices");
  frame = await route(page, "#/processing/crops/summer");
  assert.equal(
    await frame.locator("#priority-summer .priority-criterion").inputValue(),
    "gain",
  );
  assert.equal(
    await frame.locator("#priority-summer .priority-search").inputValue(),
    "上古水果",
  );
  assert(await frame.locator("#processing-read-status").isVisible());
  await frame
    .locator("#priority-summer .priority-rack")
    .selectOption("indoors");
  assert.equal((await storageRead(frame)).filters.criterion, "gain");
  await flags(frame, { denyWrite: true });
  await fillInput(frame, "#priority-summer .priority-search", "咖啡豆");
  await route(page, "#/fish/prices");
  frame = await route(page, "#/processing/crops/spring");
  assert.equal(
    await frame.locator(section + " .priority-search").inputValue(),
    "咖啡豆",
  );
  assert(await frame.locator("#processing-save-status").isVisible());
  await flags(frame, { denyRead: false, denyWrite: false });
  await frame.locator(section + " .priority-rack").selectOption("outdoors");
  await activate(frame);
  assert.equal((await storageRead(frame)).filters.search, "咖啡豆");
  assert(await frame.locator("#processing-read-status").isHidden());
  assert(await frame.locator("#processing-save-status").isHidden());
  for (const raw of [
    "{invalid",
    JSON.stringify({ schemaVersion: 777, filters: { search: "invalid" } }),
    null,
  ]) {
    await frame.evaluate((raw) => {
      const test = window.__r5Storage;
      if (raw === null) {
        localStorage.removeItem(test.key);
      } else {
        test.set.call(localStorage, test.key, raw);
      }
    }, raw);
    await activate(frame);
    assert.equal(
      await frame.locator(section + " .priority-search").inputValue(),
      "",
    );
    assert.equal(
      await frame.locator(section + " .priority-criterion").inputValue(),
      "sale",
    );
  }
  async function select(field, ids) {
    const picker = frame.locator(
      section + ' [data-processing-filter="' + field + '"]',
    );
    if (!(await picker.evaluate((element) => element.open))) {
      await picker.locator("summary").click();
    }
    if (
      ids.length === catalogue[field].length &&
      catalogue[field].every((item) => ids.includes(item.id))
    ) {
      await picker.locator('[data-device-picker-action="all"]').click();
    } else {
      await picker.locator('[data-device-picker-action="none"]').click();
      for (const id of ids) {
        await picker
          .locator(
            "input[data-device-picker-option][value=" +
              JSON.stringify(id) +
              "]",
          )
          .check();
      }
    }
    await page.keyboard.press("Escape");
  }
  const catalogue = await frame.evaluate(() =>
    JSON.parse(
      document.getElementById("processing-catalogue-data").textContent,
    ),
  );
  const sourceIds = catalogue.sources.map((source) => source.id);
  await frame.locator(section + ' [data-processing-view="compare"]').click();
  const matrixInputs = () =>
    readPages(frame, frame.locator("#priority-spring-matrix"), (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          plantingId: row.dataset.plantingId,
          itemId: row.dataset.itemId,
        })),
      ),
    );
  const visiblePlantIds = async () =>
    (await matrixInputs()).map((row) => row.plantingId);
  const originalIds = await visiblePlantIds();
  assert(originalIds.length > 0);
  await select("sources", []);
  assert.deepEqual(await visiblePlantIds(), []);
  await select("sources", ["V"]);
  const vanillaIds = await visiblePlantIds();
  const plants = new Map(catalogue.plants.map((plant) => [plant.id, plant]));
  assert(vanillaIds.length > 0);
  assert(vanillaIds.every((id) => plants.get(id).pack === "V"));
  assert.equal(
    await frame.locator(section + ' [data-processing-filter="plants"]').count(),
    0,
    "Seed selector is removed, not hidden",
  );
  assert(
    !Object.hasOwn(
      (await frame.evaluate(() => window.GuidePage.current())).preferences
        .filters,
      "plants",
    ),
  );
  await frame.locator(section + ' [data-processing-view="routes"]').click();
  const routeIds = await readPages(
    frame,
    frame.locator("#priority-spring-routes"),
    (rows) =>
      rows.evaluateAll((rows) => rows.map((row) => row.dataset.plantingId)),
  );
  assert(
    routeIds.length > 0 && routeIds.every((id) => plants.get(id).pack === "V"),
  );
  await frame.locator(section + ' [data-processing-view="compare"]').click();
  await select("sources", sourceIds);
  await select("kinds", ["fruit-tree"]);
  assert(
    (await visiblePlantIds()).every(
      (id) => plants.get(id).kindId === "fruit-tree",
    ),
  );
  await select(
    "kinds",
    catalogue.kinds.map((kind) => kind.id),
  );
  for (const typeId of ["category:-79", "category:-80"]) {
    await select("produceTypes", [typeId]);
    const rows = await matrixInputs();
    assert(
      rows.length > 0 &&
        rows.every((row) =>
          plants
            .get(row.plantingId)
            .produceTypesByItem[row.itemId].includes(typeId),
        ),
      "Processing produce type selects each actual input item, including mixed-seed alternatives",
    );
  }
  await select(
    "produceTypes",
    catalogue.produceTypes.map((type) => type.id),
  );
  const order = await frame
    .locator(section + " .priority-controls")
    .evaluate((controls) => {
      const filters = controls.querySelector(
        '[data-guide-control-group="filters"]',
      );
      const planning = controls.querySelector(
        '[data-guide-control-group="planning"]',
      );
      const body = filters.querySelector(".guide-control-body");
      const shown = [...body.children].filter(
        (node) => node.tagName !== "OUTPUT" && node.getClientRects().length,
      );
      const search = filters.querySelector(".priority-search");
      const reset = filters.querySelector(
        '[data-guide-filter-reset="processing"]',
      );
      return {
        first: shown[0].dataset.processingFilter,
        searchLast: shown.at(-1) === search,
        resetInFilterHeading:
          reset?.parentElement.classList.contains("guide-control-heading") &&
          reset.closest("[data-guide-control-group]") === filters,
        searchVisible: !!search.getClientRects().length,
        searchOutsideDialog: !search.closest("dialog"),
        planningHasDevicesAndRack:
          !!planning.querySelector(".machine-picker") &&
          !!planning.querySelector(".priority-rack"),
        planningExcludesSearchAndSource: !planning.querySelector(
          ".priority-search,[data-processing-filter]",
        ),
      };
    });
  assert.equal(order.first, "sources");
  assert(
    order.searchLast &&
      order.resetInFilterHeading &&
      order.searchVisible &&
      order.searchOutsideDialog,
    "PC processing keeps source first, search last in its filter body and " +
      "reset in the same explicit filter group heading",
  );
  assert(
    order.planningHasDevicesAndRack && order.planningExcludesSearchAndSource,
    "Processing planning and filtering retain separate explicit owners",
  );
  return {
    key,
    seasonViewsShareFilters: true,
    readFailureRetainsOtherFields: true,
    writeFailureRetainsSession: true,
    recovery: true,
    malformedUnknownMissingReset: true,
    sourceMultiSelection: true,
    removedSeedFilter: true,
    emptySelectionYieldsNoResults: true,
    routeMatrixShareSourceFilters: true,
    stableKindAndProduceTypeFiltering: true,
    sourceFirstSearchLastInFilters: true,
    resetInFilterHeading: true,
    planningAndFiltersSeparate: true,
    searchExternalVisible: true,
  };
}
async function processingColumns(page) {
  const frame = await route(page, "#/processing/crops/spring");
  const section = frame.locator("#priority-spring");
  await section.locator('[data-processing-view="routes"]').click();
  const table = section.locator("table:not(.processing-matrix)");
  const header = table.locator('th[data-column-id="gain"]');
  await header.locator(".sort-button").evaluate((button) => {
    button.firstChild.textContent = "新的利润标题";
  });
  await moveColumn(frame, table, "gain", { direction: "down" });
  await header.locator(".sort-button").click();
  const actual = {
    ids: await table
      .locator("thead tr")
      .first()
      .locator("th")
      .evaluateAll((cells) => cells.map((cell) => cell.dataset.columnId)),
    direction: await header.getAttribute("aria-sort"),
    rows: await readPages(frame, table, (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          id: row.dataset.recordId,
          ids: [...row.cells].map((cell) => cell.dataset.columnId),
          gain: row.querySelector('[data-column-id="gain"]').dataset.sortValue,
        })),
      ),
    ),
  };
  assert(["ascending", "descending"].includes(actual.direction));
  assert.equal(actual.ids[0], "name");
  assert(actual.rows.length > 1);
  for (const row of actual.rows) {
    assert.deepEqual(row.ids, actual.ids);
    assert(row.id);
  }
  const values = actual.rows
    .filter((row) => row.gain !== "")
    .map((row) => Number(row.gain));
  for (let index = 1; index < values.length; index++) {
    assert(
      actual.direction === "ascending"
        ? values[index - 1] <= values[index]
        : values[index - 1] >= values[index],
    );
  }
  const row = table.locator("tbody tr:not([hidden])").first();
  await row.locator('[data-column-id="gain"]').click();
  assert(
    await row.evaluate((row) => row.classList.contains("crop-row-selected")),
  );
  const id = await row.getAttribute("data-record-id");
  await section.locator(".priority-rack").selectOption("indoors");
  assert(
    await table
      .locator("tbody tr")
      .evaluateAll(
        (rows, id) =>
          rows.some(
            (row) =>
              row.dataset.recordId === id &&
              row.classList.contains("crop-row-selected"),
          ),
        id,
      ),
  );
  await section.locator('[data-processing-view="compare"]').click();
  const matrix = section.locator(".processing-matrix");
  const matrixHead = matrix.locator('th[data-column-id="raw"]');
  await moveColumn(frame, matrix, "raw", { direction: "down" });
  await matrixHead.locator(".sort-button").click();
  const aligned = await matrix.evaluate((table) => {
    const ids = [...table.tHead.rows[0].cells].map(
      (cell) => cell.dataset.columnId,
    );
    return (
      ids[0] === "name" &&
      [...table.tBodies[0].rows].every(
        (row) =>
          JSON.stringify(
            [...row.cells].map((cell) => cell.dataset.columnId),
          ) === JSON.stringify(ids),
      )
    );
  });
  assert(aligned);
  return {
    routeIdentityAndRawSort: true,
    routeTitleIndependent: true,
    selectedCropSurvivesChange: true,
    matrixSemanticAlignment: true,
  };
}
async function lifecycle(page, kind) {
  let frame;
  if (kind === "fish") {
    frame = await route(page, "#/fish/prices");
    await frame.evaluate(
      () =>
        (window.__r5LateButtons = [
          document.querySelector("#raw-fish-table .habitat-open"),
        ]),
    );
    frame = await route(page, "#/fish/sites");
    await frame.locator(".site-open").first().click();
    await frame.evaluate(() => {
      window.__r5LateButtons.push(
        document.querySelector(".site-open"),
        ...document.querySelectorAll(
          '[data-guide-table-pagination="fishing-sites-table"] button',
        ),
        document.querySelector("#site-dialog > .guide-dialog-close"),
      );
      document.getElementById("site-dialog").close();
    });
    // A new partial-content frame legitimately restores the materials tab while
    // keeping the hidden economy body inert. Select the actual lifecycle target.
    frame = await route(page, "#/fish/ponds");
    await frame.locator("#pond-economy-tab").click();
    await frame
      .locator("#pond-body button")
      .first()
      .waitFor({ state: "visible" });
    await frame.evaluate(() => {
      window.__r5LateButton = document.querySelector("#pond-body button");
      window.__r5LateButtons.push(window.__r5LateButton);
    });
  } else {
    frame = await route(page, "#/processing/crops/spring");
  }
  const initial = await frame.evaluate(() => {
    window.__r5Mutations = 0;
    window.__r5Observer = new MutationObserver(
      (rows) => (window.__r5Mutations += rows.length),
    );
    window.__r5Observer.observe(document.querySelector("main"), {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return {
      revision: window.GuidePage.current().revision,
      storage: localStorage.getItem(window.GuidePage.storageKey),
    };
  });
  await frame.evaluate(() =>
    window.GuidePage.activate(window.GuidePage.current().context),
  );
  assert.equal(
    await frame.evaluate(() => window.GuidePage.current().revision),
    initial.revision,
    "An equal activation is idempotent",
  );
  await route(page, "#/animals/farming");
  assert.equal(await frame.evaluate(() => window.GuidePage.isActive()), false);
  await frame.evaluate(() => (window.__r5Mutations = 0));
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    let value = C.selectAssumption(R.selection(), "coalPrice", 37);
    value = C.selectProfession(value, "farming", 5, "1");
    value = C.selectProfession(value, "farming", 10, "4");
    R.update(value);
  });
  await frame.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  assert.equal(
    await frame.evaluate(() => window.__r5Mutations),
    0,
    "A parked page cannot redraw for another domain condition",
  );
  assert.equal(
    await frame.evaluate(() => window.GuidePage.activate()),
    false,
    "A late hidden activation is rejected",
  );
  if (kind === "fish") {
    assert.equal(
      await frame.evaluate(() => {
        window.__r5LateButton.click();
        return document.getElementById("pond-dialog").open;
      }),
      false,
      "An inactive retained detail trigger cannot reopen a dialog",
    );
  }
  frame = await route(
    page,
    kind === "fish" ? "#/fish/ponds" : "#/processing/crops/spring",
  );
  assert.equal(
    await frame.evaluate(
      () => window.GuidePage.current().conditions.assumptions.coalPrice,
    ),
    37,
  );
  assert.equal(
    await frame.evaluate(
      () => window.GuidePage.current().conditions.professions.farming.level10,
    ),
    "4",
  );
  const value = await frame.evaluate(() => {
    window.__r5Observer.disconnect();
    const api = window.GuidePage;
    const before = { storage: localStorage.getItem(api.storageKey) };
    const buttons = [
      ...(window.__r5LateButtons || []),
      document.querySelector("#pond-body button"),
    ].filter(Boolean);
    api.dispose();
    const htmlAfterDispose = document.querySelector("main").innerHTML;
    const tablesAfterDispose = document.querySelectorAll("table").length;
    const input = document.querySelector(
      'input[type="search"],.priority-search,#search',
    );
    if (input) {
      input.value = "late";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    for (const button of buttons) {
      button.click();
    }
    api.updateConditions(window.GuideConditionRuntime.current());
    return {
      before,
      after: { storage: localStorage.getItem(api.storageKey) },
      sameDOM: document.querySelector("main").innerHTML === htmlAfterDispose,
      sameTableCount:
        document.querySelectorAll("table").length === tablesAfterDispose,
      retainedButtons: buttons.length,
      dialogOpen: !!document.querySelector("dialog[open]"),
      disposed: api.isDisposed(),
      active: api.isActive(),
      activate: api.activate(),
    };
  });
  assert.equal(value.disposed, true);
  assert.equal(value.active, false);
  assert.equal(value.activate, false);
  assert.equal(
    value.dialogOpen,
    false,
    "Disposed detail callbacks cannot reopen dialogs",
  );
  assert(
    value.sameDOM && value.sameTableCount,
    "Disposed callbacks cannot construct or redraw tables",
  );
  assert.equal(value.after.storage, value.before.storage);
  return {
    idempotentActivation: true,
    inactiveNoPaint: true,
    latestGlobalConditions: true,
    disposeRejectsLateInput: true,
    retainedButtons: value.retainedButtons,
  };
}
async function sharedScope(page) {
  let frame = await route(page, "#/processing/crops/spring");
  await fillInput(frame, "#priority-spring .priority-search", "全局Mod偏好");
  const key = await frame.evaluate(() => window.GuidePage.storageKey);
  const before = await frame.evaluate(
    () => window.GuidePage.current().preferences.devices,
  );
  const hiddenId = Object.keys(before).find((id) =>
    id.startsWith("Cornucopia_"),
  );
  if (hiddenId) {
    await frame.evaluate(
      ({ key, id }) => {
        const value = JSON.parse(localStorage.getItem(key));
        value.devices[id] = false;
        localStorage.setItem(key, JSON.stringify(value));
      },
      { key, id: hiddenId },
    );
    await activate(frame);
  }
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
    await frame.locator("#priority-spring .priority-search").inputValue(),
    "全局Mod偏好",
  );
  const picker = page.locator("#app-mod-picker");
  await picker.locator("summary").click();
  await picker.locator("#app-mod-none").click();
  await picker.locator('[data-content-pack="SVE"]').check();
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  assert.equal(await frame.evaluate(() => window.GuidePage.storageKey), key);
  await fillInput(frame, "#priority-spring .priority-search", "部分Mod");
  if (hiddenId) {
    assert.equal(
      await frame.evaluate(
        (id) => window.GuidePage.current().preferences.devices[id],
        hiddenId,
      ),
      false,
      "Content projection must preserve a known hidden device preference",
    );
  }
  await picker.locator("summary").click();
  await picker.locator("#app-mod-none").click();
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  assert.equal(
    await frame.evaluate(() => window.GuidePage.storageKey),
    "stardew-guide-processing-v8:vanilla",
  );
  assert.equal(
    await frame.locator("#priority-spring .priority-search").inputValue(),
    "",
  );
  // Restore this scenario before its own lifecycle checks; Mod and Susan must
  // each exercise their actual current instance, not the temporary vanilla one.
  await picker.locator("summary").click();
  await picker.locator("#app-mod-all").click();
  await picker.locator("#app-mod-apply").click();
  await settled(page);
  await page.evaluate(() => {
    const C = window.GuideConditions;
    const R = window.GuideConditionRuntime;
    R.update(C.selectEvent(R.selection(), "susan", false));
  });
  await settled(page);
  return {
    modSusanShared: key,
    partialContentPreservesHiddenDevice: !!hiddenId,
    vanillaSeparate: true,
  };
}
async function contentProjection(page) {
  let frame = await route(page, "#/processing/crops/spring");
  // A fresh processing page opens on routes. Persist comparison first so
  // the newly selected content must leave the route bodies unmounted.
  await frame
    .locator('#priority-spring [data-processing-view="compare"]')
    .click();
  await frame.locator("#priority-spring .priority-reset-filters").click();
  await page.waitForFunction(() => location.hash === "#/processing/crops/all");
  frame = await route(page, "#/processing/crops/spring");
  const original = await frame.evaluate(() => {
    const registry = document.getElementById(
      "priority-record-data",
    ).textContent;
    const index = document.getElementById("priority-route-index").textContent;
    return {
      registry,
      index,
      count: JSON.parse(registry).length,
      effectiveCount: window.GuideEffectiveInput.validate(window.GuideCropInput)
        .facts.registry.length,
    };
  });
  assert.equal(
    original.effectiveCount,
    original.count,
    "The complete environment binds the full source registry without synthetic rows",
  );
  const picker = page.locator("#app-mod-picker");
  await picker.locator("summary").click();
  await picker.locator("#app-mod-none").click();
  for (const id of ["MC", "MF", "SVE"]) {
    await picker.locator('[data-content-pack="' + id + '"]').check();
  }
  await picker.locator("#app-mod-apply").click();
  frame = await settled(page);
  const lazy = await frame.evaluate(() =>
    [...document.querySelectorAll(".priority-section")].map((section) => ({
      id: section.id,
      rows: section.querySelector("table").tBodies[0].rows.length,
    })),
  );
  assert.equal(lazy.length, 5);
  assert(
    lazy.every((value) => value.rows === 0),
    "Partial content must leave all five route bodies inert in comparison view",
  );
  const acquisitions = await readPages(
    frame,
    frame.locator("#priority-spring-matrix"),
    (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          plantingId: row.dataset.plantingId,
          itemId: row.dataset.itemId,
          seed: row.querySelector(
            '[data-column-id="acquisition"] .plant-acquisition-link',
          )?.dataset.seed,
        })),
      ),
  );
  await frame
    .locator('#priority-spring [data-processing-view="routes"]')
    .click();
  const projected = await frame.evaluate((original) => {
    const { registry, index } = window.GuideEffectiveInput.validate(
      window.GuideCropInput,
    ).facts;
    const rawRegistry = document.getElementById(
      "priority-record-data",
    ).textContent;
    const rawIndex = document.getElementById(
      "priority-route-index",
    ).textContent;
    const section = document.getElementById("priority-spring");
    const rows = [...section.querySelector("table").tBodies[0].rows];
    const originalCount = original.count;
    const ids = rows.map((row) =>
      Number(row.querySelector(".priority-record").dataset.recordId),
    );
    const fallback = rows
      .filter(
        (row) =>
          Number(row.querySelector(".priority-record").dataset.recordId) >=
          originalCount,
      )
      .map((row) => {
        const id = Number(
          row.querySelector(".priority-record").dataset.recordId,
        );
        const data = registry[id];
        const source = row.querySelector(
          '[data-column-id="name"] .processing-ingredient-link',
        );
        return {
          none: data.none,
          itemId: data.itemId,
          coal: data.coalUnits,
          ingredient: source?.dataset.itemId,
          seed: source?.dataset.plantingId,
          plantingId: data.plantingId,
          hasBatch: Object.hasOwn(data, "batchDays"),
        };
      });
    return {
      ids,
      expected: index["priority-spring"].map((entry) => entry[0]),
      fallback,
      rawCarriersUnchanged:
        rawRegistry === original.registry && rawIndex === original.index,
      rawCount: JSON.parse(rawRegistry).length,
      effectiveCount: registry.length,
      othersEmpty: [...document.querySelectorAll(".priority-section")]
        .filter((node) => node !== section)
        .every(
          (node) => node.querySelector("table").tBodies[0].rows.length === 0,
        ),
    };
  }, original);
  assert(
    projected.rawCarriersUnchanged,
    "Partial content leaves both full source JSON carriers exactly unchanged",
  );
  assert.equal(
    projected.rawCount,
    original.count,
    "Raw source count remains the complete current environment count",
  );
  assert(
    projected.effectiveCount > projected.rawCount,
    "Synthetic fallback records belong only to the resolved effective input",
  );
  assert.deepEqual(
    projected.ids.sort((a, b) => a - b),
    projected.expected.sort((a, b) => a - b),
  );
  assert(projected.othersEmpty, "Opening spring cannot parse other seasons");
  assert(
    projected.fallback.length > 0,
    "Actual partial content includes current no-route records",
  );
  assert(
    projected.fallback.every(
      (row) =>
        row.none &&
        row.itemId &&
        row.coal === 0 &&
        row.ingredient === row.itemId &&
        row.seed === row.plantingId &&
        acquisitions.some(
          (entry) =>
            entry.plantingId === row.plantingId &&
            entry.itemId === row.itemId &&
            entry.seed === row.plantingId,
        ) &&
        !row.hasBatch,
    ),
    "Actual fallback rows use explicit identities, cleared costs and current structured acquisition",
  );
  return {
    partialPacks: ["MC", "MF", "SVE"],
    loadedRows: projected.ids.length,
    fallbackRows: projected.fallback.length,
    rawCarriersUnchanged: true,
    fullSourceRecords: projected.rawCount,
    effectiveRecords: projected.effectiveCount,
    unopenedBodiesRemainInert: true,
  };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    deviceScaleFactor: 1,
  });
  await context.addInitScript(
    ({ profile, packs }) => {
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
          events: { susan: profile === "modded_susan" },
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
    await page.goto(url + "#/fish/prices", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await settled(page);
    if (args.scope === "content-projection") {
      await check(
        identity,
        "partial content lazy routes and explicit fallback acquisition",
        () => contentProjection(page),
      );
      return;
    }
    await check(identity, "fish current state and storage recovery", () =>
      fishStorage(page),
    );
    await check(
      identity,
      "fish semantic columns and raw sort after translation",
      () => fishColumns(page),
    );
    await check(
      identity,
      "fish stable source identity, current storage and hidden selections",
      () => fishSources(page, identity),
    );
    await check(
      identity,
      "fish explicit capture facts and display-independent site evaluation",
      () => fishCapture(page),
    );
    await check(identity, "processing current state and storage recovery", () =>
      processingStorage(page),
    );
    if (args["continue-on-failure"] === "true") {
      for (const frame of page.frames()) {
        await frame.evaluate(() => {
          if (window.__r5Storage) {
            window.__r5Storage.denyRead = false;
            window.__r5Storage.denyWrite = false;
          }
        });
      }
    }
    await check(
      identity,
      "processing route/matrix columns, sort and selection",
      () => processingColumns(page),
    );
    if (identity.profile === "modded") {
      await check(
        identity,
        "Mod/Susan preference scope and partial-content projection",
        () => sharedScope(page),
      );
      await check(
        identity,
        "partial content lazy routes and explicit fallback acquisition",
        () => contentProjection(page),
      );
    }
    await check(identity, "fish cache and final disposal lifecycle", () =>
      lifecycle(page, "fish"),
    );
    await check(identity, "processing cache and final disposal lifecycle", () =>
      lifecycle(page, "processing"),
    );
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await listenHttp(server);
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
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
      for (const profile of args.scope === "content-projection"
        ? ["modded"]
        : ["vanilla", "modded", "modded_susan"]) {
        await scenario(browser, urls[protocol], { protocol, profile });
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
