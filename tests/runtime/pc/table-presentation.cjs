// 在 Windows Chrome 中通过 file 及 HTTP 入口检查同批产物。
"use strict";

const Item = require("../../helpers/item-detail-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const {
  reportHandbookPaths,
  reportPath,
  reportRequestPath,
  reportUrl,
} = require("../../helpers/pc-report-path.cjs");
const { readHandbook } = require("../../helpers/read-handbook.cjs");
const { listenHttp } = require("../../helpers/listen-http.cjs");
const {
  openSettings,
  closeSettings,
  moveColumn,
} = require("../../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i]?.slice(2);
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
        "cases",
        "retain-passed",
      ].includes(k) &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, k),
    "Explicit unique --name value required",
  );
  args[k] = process.argv[i + 1];
}
for (const k of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[k], "Missing --" + k);
}
const candidate = path.resolve(args.candidate);
const buildRoot = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const profiles = (args.profiles || "vanilla,modded").split(",");
const protocols = (args.protocols || "file,http").split(",");
const presentations = (args.presentations || "desktop").split(",");
for (const x of profiles) {
  assert(["vanilla", "modded"].includes(x));
}
for (const x of protocols) {
  assert(["file", "http"].includes(x));
}
for (const x of presentations) {
  assert(["desktop"].includes(x));
}
const { chromium } = require(path.resolve(args.playwright));
const viewports = {
  desktop: {
    width: 1440,
    height: 900,
  },
};
const packs = book.profiles.modded.contentPacks.map((x) => x.id);
const previous = fs.existsSync(output)
  ? JSON.parse(fs.readFileSync(output, "utf8"))
  : null;
if (args["retain-passed"]) {
  assert.equal(args["retain-passed"], "yes");
  assert(
    previous &&
      previous.artifact.path === candidate &&
      previous.artifact.bytes === bytes.length &&
      previous.buildRoot === buildRoot,
    "Retained checks require the same immutable candidate/build/report identity",
  );
  assert.equal(
    previous.pageErrors.length +
      previous.consoleErrors.length +
      previous.failedRequests.length,
    0,
    "Unresolved runtime errors cannot be discarded",
  );
}
function compactAttempts(attempts) {
  return attempts
    .filter((attempt) => attempt.counts?.failed > 0)
    .map((attempt) => {
      const failures = new Map();
      for (const failure of attempt.failures || []) {
        const error = failure.error.split("\n")[0].slice(0, 700);
        const key = failure.id + "|" + error;
        const entry = failures.get(key) || {
          id: failure.id,
          error,
          count: 0,
        };
        entry.count += failure.count || 1;
        failures.set(key, entry);
      }
      return {
        artifact: attempt.artifact,
        counts: attempt.counts,
        failures: [...failures.values()],
      };
    });
}
const priorAttempts = [...(previous?.previousAttempts || [])];
if (previous) {
  priorAttempts.push({
    artifact: previous.artifact,
    counts: previous.counts,
    failures: previous.checks
      ?.filter((x) => x.status === "failed")
      .map(({ id, error }) => ({
        id,
        error: error.split("\n")[0],
      })),
  });
}
const report = {
  schemaVersion: 1,
  batch: "table-presentation",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot,
  selection: {
    profiles,
    protocols,
    presentations,
    cases: args.cases || "all",
  },
  environment: {
    platform: process.platform,
    node: process.version,
    chromeExecutable: path.resolve(args.chrome),
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    headless: true,
    viewports,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  scope:
    "Same-batch candidate/bundle page binding; six domains and secondary " +
    "real tables, 40-row pagination, settings placement and page " +
    "retention, in-place crop raw-input detail, structured multi-step " +
    "device text and product details, retired technical source UI.",
  previousAttempts: priorAttempts,
  bindings: [],
  checks: args["retain-passed"]
    ? previous.checks
        .filter((row) => row.status === "passed")
        .map((row) => ({
          ...row,
          evidenceOrigin: row.evidenceOrigin || {
            kind: "same-artifact prior execution",
            startedAt: previous.startedAt,
            finishedAt: previous.finishedAt,
            artifact: previous.artifact,
            buildRoot: previous.buildRoot,
          },
        }))
    : [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  visualFrames: [],
};
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const save = () => {
  report.previousAttempts = compactAttempts(report.previousAttempts);
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
};
function binding() {
  for (const profile of ["vanilla", "modded"]) {
    const bundle = JSON.parse(
      fs.readFileSync(
        path.join(buildRoot, profile, "work", "profile-bundle.json"),
        "utf8",
      ),
    );
    for (const kind of [
      "planting",
      "processing",
      "fish",
      "animals",
      "cooking",
      "combat",
    ]) {
      assert(
        book.profiles[profile].pages[kind] === bundle.pages[kind],
        profile + "/" + kind + " exact same-batch page binding",
      );
      assert(
        bundle.pages[kind] ===
          fs
            .readFileSync(
              path.join(
                buildRoot,
                profile,
                "work",
                "unified-" + kind + ".html",
              ),
              "utf8",
            )
            .replace(/\r\n/g, "\n"),
        profile +
          "/" +
          kind +
          " generated HTML uses the bundle reader LF contract",
      );
      report.bindings.push({
        profile,
        kind,
        bytes: Buffer.byteLength(bundle.pages[kind]),
        candidateEqualsBundleAndBuiltPage: true,
      });
    }
    for (const name of [
      "星露谷Mod收益全表.html",
      "星露谷四季加工优先级.html",
      "星露谷Mod鱼类价格.html",
    ]) {
      assert(
        fs.statSync(reportPath(buildRoot, profile, name)).isFile(),
        "Standalone report belongs to the selected build: " + name,
      );
    }
  }
}
const press = async (locator) => locator.click();
const paint = async (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  const [domain, view, rawSeason] = hash.replace(/^#\//, "").split("/");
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
      ? view === "crops"
        ? "processing"
        : view === "animals"
          ? "catalogue"
          : view === "fish"
            ? "processing"
            : view
      : view;
  const season = ["spring", "summer", "fall", "winter", "all"].includes(
    rawSeason,
  )
    ? rawSeason
    : "spring";
  await page.waitForFunction(
    ({ hash, kind, pageView, season }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow?.GuidePage;
      if (
        location.hash !== hash ||
        !document.getElementById("app-loading")?.hidden ||
        host?.contentDocument?.documentElement.dataset.appKind !== kind ||
        !api?.isActive()
      ) {
        return false;
      }
      const context = api.current().context;
      return (
        context.view === pageView &&
        (!["planting", "processing"].includes(kind) ||
          context.season === season)
      );
    },
    {
      hash,
      kind,
      pageView,
      season,
    },
    {
      timeout: 90000,
    },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    const frame = await host.contentFrame();
    assert(frame);
    await paint(frame);
    return frame;
  } finally {
    await host.dispose();
  }
}
const visibleRows = (table) =>
  table.locator("tbody > tr").filter({
    visible: true,
  });
const rowKeys = (table) =>
  visibleRows(table).evaluateAll((rows) =>
    rows.map(
      (row) =>
        row.dataset.recordId ||
        row.dataset.plantId ||
        row.dataset.entityId ||
        row.dataset.fishId ||
        row.dataset.animalId ||
        row.textContent,
    ),
  );
async function screenshot(page, identity, name) {
  if (
    !args["visual-output"] ||
    identity.protocol !== "http" ||
    identity.profile !== "modded" ||
    !["main-fish", "multi-step-product"].includes(name)
  ) {
    return;
  }
  const dir = path.resolve(args["visual-output"]);
  fs.mkdirSync(dir, {
    recursive: true,
  });
  const filename = path.join(
    dir,
    [identity.profile, identity.protocol, identity.presentation, name].join(
      "-",
    ) + ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visualFrames.push({
    ...identity,
    name,
    path: filename,
    reviewed: false,
  });
}
async function tableCase(
  page,
  frame,
  table,
  { cacheHash = null, search = null, sorting = true } = {},
) {
  await table.waitFor({
    state: "visible",
  });
  const id = await table.getAttribute("id");
  assert(id);
  const pager = frame.locator(
    "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
  );
  const result = frame.locator(
    "[data-guide-table-result=" + JSON.stringify(id) + "]",
  );
  const settings = frame.locator(
    "[data-guide-table-settings=" + JSON.stringify(id) + "]",
  );
  assert.equal(await pager.count(), 1);
  assert.equal(await result.count(), 1);
  assert.equal(await settings.count(), 1);
  const read = async () => {
    await paint(frame);
    const text = (await result.textContent()).trim();
    const m = text.match(/^共 (\d+) 条，当前显示 (\d+)–(\d+) 条$/);
    assert(m, "Explicit common result count " + text);
    const total = Number(m[1]);
    const start = Number(m[2]);
    const end = Number(m[3]);
    const count = await visibleRows(table).count();
    assert.equal(
      count,
      end - (total ? start : 0) + (total ? 1 : 0),
      "Only the selected complete-result slice is visible",
    );
    assert(count <= 40, "At most 40 visible data rows");
    assert.equal(await pager.isHidden(), total <= 40);
    return {
      total,
      start,
      end,
      count,
      text,
      keys: await rowKeys(table),
    };
  };
  const initial = await read();
  await result.scrollIntoViewIfNeeded();
  const geometry = await result.evaluate((node, id) => {
    const right = document.querySelector(
      "[data-guide-table-settings=" + JSON.stringify(id) + "]",
    );
    const toolbar = node.closest(".table-toolbar");
    const a = node.getBoundingClientRect();
    const b = right.getBoundingClientRect();
    const c = toolbar.getBoundingClientRect();
    return {
      leftSlot: node.parentElement.classList.contains("table-toolbar-left"),
      rightSlot: right.closest(".table-toolbar-right") !== null,
      resultLeft: a.left,
      resultRight: a.right,
      settingsLeft: b.left,
      settingsRight: b.right,
      toolbarLeft: c.left,
      toolbarRight: c.right,
      viewport: document.documentElement.clientWidth,
    };
  }, id);
  assert(
    geometry.leftSlot && geometry.rightSlot,
    "Count and settings use their declared opposite slots",
  );
  assert(
    geometry.resultLeft < geometry.settingsLeft,
    "Result is left of table settings",
  );
  assert(
    geometry.settingsRight <= geometry.viewport + 1,
    "Table settings remains inside viewport",
  );
  let afterSettings = null;
  let afterSort = null;
  let filter = null;
  let cached = null;
  if (initial.total > 40) {
    await press(
      pager.getByRole("button", {
        name: "下一页",
        exact: true,
      }),
    );
    const second = await read();
    assert.equal(second.start, 41);
    assert(
      !second.keys.some((x) => initial.keys.includes(x)),
      "Distinct page slices do not overlap",
    );
    const popup = await openSettings(frame, table);
    const toggle = popup.panel
      .locator("[data-guide-column-visible]:not([disabled])")
      .filter({
        visible: true,
      })
      .first();
    assert(await toggle.count());
    const column = await toggle.getAttribute("data-guide-column-visible");
    const was = await toggle.isChecked();
    await press(toggle);
    await closeSettings(popup);
    afterSettings = await read();
    assert.equal(
      afterSettings.start,
      41,
      "Column visibility retains the current page",
    );
    assert.deepEqual(afterSettings.keys, second.keys);
    const restore = await openSettings(frame, table);
    await press(
      restore.panel.locator(
        "[data-guide-column-visible=" + JSON.stringify(column) + "]",
      ),
    );
    await closeSettings(restore);
    assert.equal(
      await table
        .locator("th[data-column-id=" + JSON.stringify(column) + "]")
        .evaluate((node) => !node.hidden),
      was,
    );
    const definitions = await table
      .locator("thead tr")
      .first()
      .locator("th")
      .evaluateAll((nodes) =>
        nodes.map((x) => ({
          id: x.dataset.columnId,
          hidden: x.hidden,
        })),
      );
    const movable = definitions.find((x, i) => i > 1 && !x.hidden);
    if (movable) {
      await moveColumn(frame, table, movable.id);
      assert.equal(
        (await read()).start,
        41,
        "Column order retains the current page",
      );
      await moveColumn(frame, table, movable.id, {
        direction: "down",
      });
    }
    if (cacheHash) {
      const current = await page.evaluate(() => location.hash);
      await route(page, cacheHash);
      const returned = await route(page, current);
      assert.equal(returned, frame, "The domain owner is cached");
      cached = await read();
      assert.equal(
        cached.start,
        41,
        "Switching away and back retains the selected page",
      );
    }
    if (sorting) {
      const sort = table
        .locator(
          "thead th:not([hidden]) button.sort-button:not([disabled]),thead " +
            "th:not([hidden]) button[data-key]:not([disabled])",
        )
        .first();
      if (await sort.count()) {
        await press(sort);
        afterSort = await read();
        assert.equal(
          afterSort.start,
          1,
          "Changing sorting resets to page 1 after sorting the complete result",
        );
      }
    }
    if (search && (await search.isVisible())) {
      await search.fill("__NO_MATCH_TABLE_PRESENTATION__");
      filter = await read();
      assert.equal(filter.total, 0, "A filter acts on the complete data set");
      await search.fill("");
      assert.equal((await read()).start, 1);
    }
  }
  return {
    id,
    initial: {
      ...initial,
      keys: undefined,
    },
    geometry,
    page2Distinct: initial.total > 40,
    settingsRetainsPage: afterSettings ? true : null,
    sortResetsPage: afterSort ? true : null,
    filterEmptyThenRestore: filter ? true : null,
    cachedPageRetained: cached ? true : null,
  };
}
async function cropInPlace(page) {
  const frame = await route(page, "#/processing/crops/all");
  const host = frame.locator("#priority-all");
  const evidence = [];
  assert.equal(
    await frame
      .locator("[data-processing-plant-detail],#crop-detail-dialog")
      .count(),
    0,
    "The dedicated plant-details entry and host are retired",
  );
  for (const view of ["routes", "compare"]) {
    await press(
      host.locator("[data-processing-view=" + JSON.stringify(view) + "]"),
    );
    const first = host
      .locator(".processing-ingredient-link")
      .filter({
        visible: true,
      })
      .first();
    await first.waitFor({
      state: "visible",
    });
    const itemId = "(O)" + (await first.getAttribute("data-item-id"));
    const plantingId = await first.getAttribute("data-planting-id");
    const before = await frame.evaluate(
      () => window.GuidePage.current().preferences,
    );
    const hash = await page.evaluate(() => location.hash);
    await press(first);
    const dialog = page.locator("#item-detail-dialog");
    await dialog.waitFor({
      state: "visible",
    });
    await page.waitForFunction(
      (id) =>
        document.getElementById("item-detail-dialog")?.dataset.itemId === id &&
        document.querySelector("#item-detail-dialog [data-item-section]"),
      itemId,
    );
    assert.equal(await page.evaluate(() => location.hash), hash);
    assert.equal(
      await page
        .locator("#app-content iframe:not([hidden])")
        .getAttribute("data-guide-frame-kind"),
      "processing",
    );
    assert.equal(
      await frame.locator("dialog[open]").count(),
      0,
      "The item uses the one common outer modal",
    );
    await press(dialog.locator("[data-item-detail-close]"));
    await dialog.waitFor({
      state: "hidden",
    });
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      before,
    );
    await frame.waitForFunction(
      (trigger) => document.activeElement === trigger,
      await first.elementHandle(),
      {
        timeout: 3000,
      },
    );
    assert(
      await first.evaluate((node) => document.activeElement === node),
      "Close returns to the same raw item name",
    );
    evidence.push({
      view,
      itemId,
      plantingId,
      commonItemDetail: true,
      noDedicatedPlantEntry: true,
      inPlace: true,
      preferencesRetained: true,
    });
  }
  return evidence;
}
async function multiStep(page, identity) {
  const frame = await route(page, "#/processing/crops/all");
  const host = frame.locator("#priority-all");
  await press(host.locator('[data-processing-view="routes"]'));
  const picker = frame
    .locator(".machine-picker")
    .filter({
      visible: true,
    })
    .first();
  await press(picker.locator(":scope > summary"));
  await press(picker.locator('[data-device-picker-action="multi"]'));
  await press(picker.locator(":scope > summary"));
  await paint(frame);
  const table = host.locator("table:not(.processing-matrix)");
  const rows = visibleRows(table);
  assert(
    (await rows.count()) > 0,
    "Only multi-step actually returns applicable rows",
  );
  const facts = await rows.evaluateAll((rows) =>
    rows.map((row) => {
      const marker = window.processingReportData.readRecord(
        row.querySelector(".priority-record"),
      );
      const cell = row.querySelector('[data-column-id="device"]');
      return {
        id: row.dataset.recordId,
        machineIds: marker.machineIds,
        text: cell.textContent.trim(),
        buttons: cell.querySelectorAll('button,a,[role="button"]').length,
      };
    }),
  );
  for (const row of facts) {
    assert(
      row.machineIds.length > 1,
      "Every selected multi-step row is a real chain",
    );
    assert(
      row.text.includes(" → "),
      "Devices show the ordered processing chain",
    );
    assert.equal(row.buttons, 0, "The device column is plain text");
  }
  const product = rows.first().locator(".processing-product-link").first();
  const productId = "(O)" + (await product.getAttribute("data-product-id"));
  await press(product);
  const dialog = await Item.ready(page, productId);
  assert(await dialog.locator("[data-item-section]").count());
  assert(!(await dialog.textContent()).includes("所选口味或变体未收录"));
  assert.equal(await dialog.locator("[data-atlas-route-detail]").count(), 0);
  await screenshot(page, identity, "multi-step-product");
  await Item.close(page);
  return {
    checkedRows: facts.length,
    nativeChains: facts.slice(0, 4),
    productDetailRetained: true,
  };
}
const retired =
  /资料来源与核实范围|来源依据|当前环境(?:制作配方)?|核实范围|已核实版本|数据快照|版本与模组/;
async function sourceRemoval(page) {
  const routes = [
    "#/crops/info/spring",
    "#/processing/info/spring",
    "#/fish/info",
    "#/animals/info",
    "#/cooking/info",
    "#/combat/info",
  ];
  const evidence = [];
  for (const hash of routes) {
    const frame = await route(page, hash);
    const roots = frame.locator("main details[data-help-topic]");
    for (const d of await roots.all()) {
      if ((await d.isVisible()) && !(await d.evaluate((x) => x.open))) {
        await press(d.locator(":scope > summary"));
      }
    }
    const text = await frame.locator("body").innerText();
    assert(
      !retired.test(text),
      "Retired technical source/current-environment explanation absent from " +
        hash,
    );
    assert.equal(
      await frame
        .locator(
          '[data-help-topic="sources"],#guide-content-catalogue,#source-metadata,#fish-sources,#pond-source',
        )
        .count(),
      0,
    );
    evidence.push({
      hash,
      noRetiredTechnicalExplanation: true,
      actualHelpAvailable: text.length > 100,
    });
  }
  const equipment = await route(page, "#/processing/devices");
  await equipment
    .locator("#equipment-search")
    .fill(
      await equipment.evaluate(
        () =>
          window.GuideCropInput.facts.equipment.devices.find(
            (row) => row.id === "12",
          ).name,
      ),
    );
  await press(
    equipment
      .locator(".equipment-detail-link")
      .filter({
        visible: true,
      })
      .first(),
  );
  const dialog = equipment.locator("#equipment-detail-dialog");
  await dialog.waitFor({
    state: "visible",
  });
  const text = await dialog.innerText();
  assert(!retired.test(text));
  assert.equal(await dialog.locator(":scope > div > details").count(), 0);
  assert(
    text.includes("制作配方") && text.includes("学习"),
    "Real recipe and learning condition survive",
  );
  await press(equipment.locator("#equipment-detail-close"));
  return evidence;
}
async function standaloneReports(page, identity, url) {
  const names = {
    planting: "星露谷Mod收益全表.html",
    processing: "星露谷四季加工优先级.html",
    fish: "星露谷Mod鱼类价格.html",
  };
  const evidence = [];
  for (const [kind, name] of Object.entries(names)) {
    const target = reportUrl(buildRoot, identity.profile, name, url).href;
    await page.goto(target, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await page.waitForFunction(() => window.GuidePage?.isActive(), null, {
      timeout: 90000,
    });
    await paint(page);
    assert.equal(
      await page.locator("html").getAttribute("data-app-kind"),
      kind,
    );
    assert(
      !retired.test(await page.locator("body").innerText()),
      "Standalone visible prose uses current player rules",
    );
    if (kind === "processing") {
      const button = page
        .locator(".processing-ingredient-link")
        .filter({
          visible: true,
        })
        .first();
      await button.waitFor({
        state: "visible",
      });
      const id = "(O)" + (await button.getAttribute("data-item-id"));
      const before = page.url();
      assert.equal(
        await page
          .locator("[data-processing-plant-detail],#crop-detail-dialog")
          .count(),
        0,
      );
      await press(button);
      const dialog = page.locator("#item-detail-dialog");
      await dialog.waitFor({
        state: "visible",
      });
      await page.waitForFunction(
        (id) =>
          document.getElementById("item-detail-dialog")?.dataset.itemId ===
            id &&
          document.querySelector("#item-detail-dialog [data-item-section]"),
        id,
      );
      assert.equal(
        page.url(),
        before,
        "Standalone processing raw input stays in place",
      );
      assert.equal(await dialog.getAttribute("data-item-id"), id);
      await press(dialog.locator("[data-item-detail-close]"));
      await dialog.waitFor({
        state: "hidden",
      });
      assert(await button.evaluate((node) => document.activeElement === node));
      evidence.push({
        kind,
        itemId: id,
        commonReadOnlyHostReady: true,
        noDedicatedPlantEntry: true,
        inPlace: true,
      });
    } else {
      const table =
        kind === "fish"
          ? page.locator("#raw-fish-table")
          : page.locator('table[data-planting-table-role="seasonal"]').first();
      for (const details of await table
        .locator("xpath=ancestor::details")
        .all()) {
        if (!(await details.evaluate((node) => node.open))) {
          await press(details.locator(":scope>summary"));
        }
      }
      await paint(page);
      const check = await tableCase(page, page, table, {
        sorting: true,
      });
      evidence.push({
        kind,
        table: check,
      });
    }
  }
  return evidence;
}
async function styleAcceptance(page, identity) {
  const mismatches = [];
  const equal = (actual, expected, label) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      mismatches.push({
        label,
        actual,
        expected,
      });
    }
  };
  const deepEqual = equal;
  const evidence = await typography(page);
  const reference = evidence.tables.find(
    (row) => row.domain === "animal-processing-reference",
  );
  const expected = {
    body: "14px",
    header: "14px",
    bodyLine: "21.7px",
    headerLine: "21.7px",
    padding: ["10px", "12px", "10px", "12px"],
  };
  for (const row of evidence.tables) {
    for (const field of ["bodyCell", "bodyPrimary"]) {
      equal(
        row[field].fontSize,
        expected.body,
        row.domain + " " + field + " common font size",
      );
      equal(
        row[field].fontFamily,
        reference[field].fontFamily,
        row.domain + " " + field + " common font family",
      );
      equal(
        row[field].fontWeight,
        "400",
        row.domain + " " + field + " common name weight",
      );
      equal(
        row[field].lineHeight,
        expected.bodyLine,
        row.domain + " " + field + " common body line height",
      );
    }
    for (const field of ["headerCell", "headerButton"]) {
      equal(
        row[field].fontSize,
        expected.header,
        row.domain + " " + field + " inherits header font",
      );
      equal(
        row[field].lineHeight,
        expected.headerLine,
        row.domain + " " + field + " inherits header line height",
      );
      equal(
        row[field].fontWeight,
        "600",
        row.domain + " " + field + " common header weight",
      );
    }
    deepEqual(
      row.bodyCell.padding,
      expected.padding,
      row.domain + " common body cell padding",
    );
    deepEqual(
      row.headerCell.padding,
      expected.padding,
      row.domain + " common header cell padding",
    );
    deepEqual(
      row.bodyPrimary.padding,
      ["8px", "10px", "8px", "10px"],
      row.domain + " common native name detail button padding",
    );
  }
  const first = evidence.tabs[0];
  for (const row of evidence.tabs) {
    equal(row.introText, "查询每份原料的加工售价、增值、配方与单批耗时。");
    equal(row.controls.fontSize, "14px");
    equal(
      row.controls.lineHeight,
      "21px",
      row.domain + " control line height 1.5",
    );
    equal(
      row.tab.top,
      first.tab.top,
      row.domain + " tabs start at the same viewport height",
    );
    equal(row.intro.top, first.intro.top);
    equal(row.intro.height, first.intro.height);
    equal(row.tab.top - row.intro.bottom, 12);
    for (const button of row.buttons) {
      equal(button.fontSize, "14px");
      equal(button.lineHeight, "21px");
      equal(button.height, 44);
    }
  }
  const layouts = [];
  report.styleMeasurements ??= [];
  report.styleMeasurements.push({
    ...identity,
    evidence,
    mismatches,
    layouts,
  });
  save();
  for (const [domain, hash, selector] of [
    [
      "crops",
      "#/crops/planting/all",
      'table[data-planting-table-role="seasonal"]',
    ],
    ["processing", "#/processing/crops/all", "#priority-all-routes"],
    ["fish", "#/fish/prices", "#raw-fish-table"],
    ["animals", "#/animals/products", "#product-table"],
    ["cooking", "#/cooking/catalogue", "#cooking-catalogue-table"],
    ["combat", "#/combat/equipment/melee", "#combat-equipment-melee-table"],
    [
      "animal-processing",
      "#/processing/animals",
      "#animal-processing-atlas-routes",
    ],
    ["fish-processing", "#/processing/fish", "#fish-processing-atlas-routes"],
  ]) {
    const frame = await route(page, hash);
    const table = frame
      .locator(selector)
      .filter({
        visible: true,
      })
      .first();
    const id = await table.getAttribute("id");
    const count = frame.locator(
      "[data-guide-table-result=" + JSON.stringify(id) + "]",
    );
    const pager = frame.locator(
      "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
    );
    await count.scrollIntoViewIfNeeded();
    const slots = await count.evaluate((node, id) => {
      const trigger = document.querySelector(
        "[data-guide-table-settings=" + JSON.stringify(id) + "]",
      );
      const a = node.getBoundingClientRect();
      const b = trigger.getBoundingClientRect();
      return {
        leftSlot: node.parentElement.classList.contains("table-toolbar-left"),
        rightSlot: !!trigger.closest(".table-toolbar-right"),
        countLeft: a.left,
        countRight: a.right,
        settingsLeft: b.left,
        settingsRight: b.right,
        viewport: document.documentElement.clientWidth,
      };
    }, id);
    assert(
      slots.leftSlot && slots.rightSlot && slots.countLeft < slots.settingsLeft,
    );
    assert(slots.settingsRight <= slots.viewport + 1);
    const settings = await openSettings(frame, table);
    const panel = await settings.panel.boundingBox();
    assert(
      panel &&
        panel.x >= -1 &&
        panel.x + panel.width <= page.viewportSize().width + 1,
      "Settings popup stays inside the actual viewport",
    );
    await closeSettings(settings);
    let pagination = null;
    if (await pager.isVisible()) {
      await pager.scrollIntoViewIfNeeded();
      const range = await pager.boundingBox();
      assert(
        range &&
          range.x >= -1 &&
          range.x + range.width <= page.viewportSize().width + 1,
        "Page controls stay inside the actual viewport",
      );
      const before = await count.textContent();
      await press(
        pager.getByRole("button", {
          name: "下一页",
          exact: true,
        }),
      );
      await paint(frame);
      const current = await count.textContent();
      assert(
        current !== before && current.includes("41–"),
        "The styled page controls still select page 2",
      );
      const popup = await openSettings(frame, table);
      await closeSettings(popup);
      equal(
        await count.textContent(),
        current,
        "Opening immediate settings retains page 2",
      );
      pagination = {
        before,
        current,
        page2AndSettingsRetained: true,
      };
    }
    layouts.push({
      domain,
      tableId: id,
      slots,
      popup: {
        x: panel.x,
        width: panel.width,
      },
      pagination,
    });
    if (domain === "fish") {
      await frame.evaluate(() => scrollTo(0, 0));
      await screenshot(page, identity, "main-fish");
    }
  }
  save();
  assert.equal(
    mismatches.length,
    0,
    "Full typography differences: " + JSON.stringify(mismatches),
  );
  return {
    ...evidence,
    asserted: true,
    expected,
    layouts,
  };
}
async function typography(page) {
  const tables = [];
  const tabs = [];
  const measurements = async (frame, table) =>
    table.evaluate((table) => {
      const record = (node) => {
        if (!node) {
          return null;
        }
        const s = getComputedStyle(node);
        const r = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          fontSize: s.fontSize,
          lineHeight: s.lineHeight,
          padding: [
            s.paddingTop,
            s.paddingRight,
            s.paddingBottom,
            s.paddingLeft,
          ],
          fontFamily: s.fontFamily,
          fontWeight: s.fontWeight,
          height: r.height,
          top: r.top,
          bottom: r.bottom,
        };
      };
      const row = [...table.tBodies[0].rows].find((row) =>
        row.checkVisibility(),
      );
      const cell =
        row &&
        (row.querySelector('[data-column-id="name"]') ||
          [...row.cells].find(
            (cell) => !cell.hidden && cell.checkVisibility(),
          ));
      const header =
        table.tHead.rows[0].querySelector('[data-column-id="name"]') ||
        [...table.tHead.rows[0].cells].find(
          (cell) => !cell.hidden && cell.checkVisibility(),
        );
      return {
        tableId: table.id,
        table: record(table),
        bodyCell: record(cell),
        bodyPrimary: record(
          cell?.querySelector(
            [
              ":scope >button:not(.combat-compare-toggle)",
              ":scope >a",
              "button.combat-name",
              "[data-guide-name-primary]",
            ].join(","),
          ) || cell,
        ),
        headerCell: record(header),
        headerButton: record(header?.querySelector("button")),
        firstRow: record(row),
      };
    });
  for (const [domain, hash, selector] of [
    [
      "crops",
      "#/crops/planting/all",
      'table[data-planting-table-role="seasonal"]',
    ],
    ["processing", "#/processing/crops/all", "#priority-all-routes"],
    ["fish", "#/fish/prices", "#raw-fish-table"],
    ["animals", "#/animals/products", "#product-table"],
    ["cooking", "#/cooking/catalogue", "#cooking-catalogue-table"],
    ["combat", "#/combat/equipment/melee", "#combat-equipment-melee-table"],
    [
      "animal-processing-reference",
      "#/processing/animals",
      "#animal-processing-atlas-routes",
    ],
    ["fish-processing", "#/processing/fish", "#fish-processing-atlas-routes"],
  ]) {
    const frame = await route(page, hash);
    const table = frame
      .locator(selector)
      .filter({
        visible: true,
      })
      .first();
    await table.waitFor({
      state: "visible",
    });
    tables.push({
      domain,
      ...(await measurements(frame, table)),
    });
  }
  for (const [domain, hash, selector] of [
    ["crop-processing", "#/processing/crops/all", "#priority-all"],
    ["animal-processing", "#/processing/animals", "#animal-processing-atlas"],
    ["fish-processing", "#/processing/fish", "#fish-processing-atlas"],
  ]) {
    const frame = await route(page, hash);
    const host = frame.locator(selector);
    tabs.push({
      domain,
      ...(await host.evaluate((host) => {
        const rect = (node) => {
          if (!node) {
            return null;
          }
          const s = getComputedStyle(node);
          const r = node.getBoundingClientRect();
          return {
            fontSize: s.fontSize,
            lineHeight: s.lineHeight,
            height: r.height,
            top: r.top,
            bottom: r.bottom,
            marginTop: s.marginTop,
            marginBottom: s.marginBottom,
            padding: [
              s.paddingTop,
              s.paddingRight,
              s.paddingBottom,
              s.paddingLeft,
            ],
          };
        };
        const tab = host.querySelector(".guide-view-tabs");
        const intro = host.querySelector(".guide-table-intro");
        const controls = host.querySelector(
          ".priority-controls,.atlas-controls",
        );
        return {
          tab: rect(tab),
          buttons: [...tab.querySelectorAll("button")].map((button) => ({
            text: button.textContent,
            ...rect(button),
          })),
          intro: rect(intro),
          introText: intro?.textContent,
          controls: rect(controls),
          tabToIntro:
            intro && tab
              ? intro.getBoundingClientRect().top -
                tab.getBoundingClientRect().bottom
              : null,
          introToControls:
            intro && controls
              ? controls.getBoundingClientRect().top -
                intro.getBoundingClientRect().bottom
              : null,
        };
      })),
    });
  }
  return {
    tables,
    tabs,
    reference: "animal-processing-reference",
    comparison:
      "Raw computed values are recorded for review; no tolerance or formatting exception is inferred.",
  };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: viewports[identity.presentation],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window === top) {
        localStorage.setItem(
          "stardew-guide-environment-v3",
          JSON.stringify({
            contentPacks: profile === "modded" ? packs : [],
          }),
        );
      }
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) =>
    report.pageErrors.push({
      ...identity,
      error: e.message,
    }),
  );
  page.on("console", (m) => {
    if (m.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        text: m.text(),
      });
    }
  });
  page.on("requestfailed", (r) =>
    report.failedRequests.push({
      ...identity,
      url: r.url(),
      error: r.failure()?.errorText,
    }),
  );
  const check = async (id, action) => {
    if (
      (args.cases && !args.cases.split(",").includes(id)) ||
      report.checks.some(
        (row) =>
          row.protocol === identity.protocol &&
          row.profile === identity.profile &&
          row.presentation === identity.presentation &&
          row.id === id &&
          row.status === "passed",
      )
    ) {
      return;
    }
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
      report.checks.push({
        ...identity,
        id,
        status: "failed",
        error: error.stack,
      });
      console.error(
        JSON.stringify({
          ...identity,
          id,
          error: error.message,
        }),
      );
      await screenshot(page, identity, "failure-" + id);
    } finally {
      save();
    }
  };
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    const main = [
      [
        "crops",
        "#/crops/planting/all",
        'table[data-planting-table-role="seasonal"]',
        "input.planting-search",
      ],
      [
        "processing",
        "#/processing/crops/all",
        "#priority-all-routes",
        ".priority-search",
      ],
      ["fish", "#/fish/prices", "#raw-fish-table", "#search"],
      ["animals", "#/animals/products", "#product-table", "#product-search"],
      ["cooking", "#/cooking/catalogue", "#cooking-catalogue-table", null],
      [
        "combat",
        "#/combat/equipment/melee",
        "#combat-equipment-melee-table",
        null,
      ],
    ];
    for (const [domain, hash, selector, search] of main) {
      await check("main-table-" + domain, async () => {
        const frame = await route(page, hash);
        const table = frame
          .locator(selector)
          .filter({
            visible: true,
          })
          .first();
        const result = await tableCase(page, frame, table, {
          cacheHash: domain === "fish" ? "#/animals/farming" : "#/fish/prices",
          search: search
            ? frame
                .locator(search)
                .filter({
                  visible: true,
                })
                .first()
            : null,
        });
        await screenshot(page, identity, "main-" + domain);
        return result;
      });
    }
    for (const [name, hash, selector] of [
      ["equipment", "#/processing/devices", "#equipment-table"],
      ["smoking", "#/fish/smoking", "#smoking-table"],
      ["ponds", "#/fish/ponds", "#pond-table"],
      ["pond-materials", "#/fish/ponds", "#pond-material-table"],
      ["fishing-sites", "#/fish/sites", "#fishing-sites-table"],
      ["animal-farming", "#/animals/farming", "#animal-table"],
      ["animal-slime", "#/animals/slime", "#slime-eggs"],
      [
        "animal-processing",
        "#/processing/animals",
        "#animal-processing-atlas-routes",
      ],
      ["fish-processing", "#/processing/fish", "#fish-processing-atlas-routes"],
    ]) {
      await check("secondary-table-" + name, async () => {
        const frame = await route(page, hash);
        if (name === "pond-materials") {
          await press(frame.locator('[data-pond-view="materials"]'));
        }
        if (name === "ponds") {
          await press(frame.locator('[data-pond-view="economy"]'));
        }
        return tableCase(page, frame, frame.locator(selector), {
          sorting: true,
        });
      });
    }
    await check("crop-processing-in-place-detail", () => cropInPlace(page));
    await check("only-multi-and-plain-device-chain", () =>
      multiStep(page, identity),
    );
    await check("whole-site-source-ui-retired", () => sourceRemoval(page));
    if (args.cases?.split(",").includes("cross-domain-typography")) {
      await check("cross-domain-typography", () => typography(page));
    }
    await check("final-style-and-geometry", () =>
      styleAcceptance(page, identity),
    );
    await check("three-standalone-reports-and-native-provider", () =>
      standaloneReports(page, identity, url),
    );
  } finally {
    await context.close();
    save();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  binding();
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((q, r) => {
    const requestPath = q.url?.split("?")[0];
    const reportFile = reportRequestPath(buildRoot, requestPath);
    if (handbookPaths.has(requestPath)) {
      r.writeHead(200, {
        "content-type": "text/html;charset=utf-8",
        "content-length": bytes.length,
      });
      r.end(bytes);
    } else if (reportFile && fs.existsSync(reportFile)) {
      const data = fs.readFileSync(reportFile);
      r.writeHead(200, {
        "content-type": "text/html;charset=utf-8",
        "content-length": data.length,
      });
      r.end(data);
    } else {
      r.writeHead(q.url === "/favicon.ico" ? 204 : 404);
      r.end();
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
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chromeVersion = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const presentation of presentations) {
          await scenario(browser, urls[protocol], {
            protocol,
            profile,
            presentation,
          });
        }
      }
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
  delete report.running;
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((x) => x.status === "passed").length,
    failed: report.checks.filter((x) => x.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
    retained: report.checks.filter((row) => row.evidenceOrigin).length,
    executed: report.checks.filter((row) => !row.evidenceOrigin).length,
  };
  report.status =
    report.counts.failed +
    report.counts.pageErrors +
    report.counts.consoleErrors +
    report.counts.failedRequests
      ? "failed"
      : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      output,
    }),
  );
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
