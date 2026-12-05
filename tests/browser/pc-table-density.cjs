// Desktop table geometry on the generated handbook.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Settings = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "cases",
      "profiles",
      "protocols",
    ].includes(key),
    "Unknown argument " + key,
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
const packs = book.profiles.modded.contentPacks.map((item) => item.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const { chromium } = require(path.resolve(args.playwright));
const actions = {
  "desktop-geometry": desktopGeometry,
};
const cases = (args.cases || Object.keys(actions).join(",")).split(",");
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
assert(cases.every((id) => Object.hasOwn(actions, id)));
assert(
  profiles.every((id) => ["vanilla", "modded", "modded_susan"].includes(id)),
);
assert(protocols.every((id) => ["file", "http"].includes(id)));
assert(fs.statSync(path.resolve(args["build-root"])).isDirectory());
fs.mkdirSync(output, {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "pc-table-density",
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
    mode: "headless",
    desktop: {
      width: 1440,
      height: 900,
    },
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports: [1440],
  },
  scope: "Desktop table geometry and frozen columns in Windows Chrome.",
  selection: {
    cases,
    profiles,
    protocols,
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  visualReview: [],
};
const reportFile = path.join(output, "chrome-pc-table-density.json");
const save = () =>
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const snapshot = (frame) =>
  frame.evaluate(() => {
    const c = window.GuidePage.current();
    return {
      preferences: c.preferences,
      conditions: c.conditions,
      revision: c.revision,
    };
  });
async function deadline(operation, label, milliseconds = 10000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "Functional interaction did not acknowledge within " +
                  milliseconds +
                  " ms: " +
                  label,
              ),
            ),
          milliseconds,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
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
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      if (
        !api?.isActive() ||
        !document.getElementById("app-loading").hidden ||
        frame.contentDocument.documentElement.dataset.appKind !== kind
      ) {
        return false;
      }
      const c = api.current().context;
      return (
        c.view === pageView &&
        (!["crops", "processing"].includes(domain) ||
          c.season === (season || "spring"))
      );
    },
    null,
    {
      timeout: 90000,
    },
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
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settled(page);
}
const representatives = [
  {
    key: "planting/seasonal",
    hash: "#/crops/planting/spring",
    selector:
      "#season-spring-panel-all table[data-planting-table-role=seasonal]",
    tab: "#season-spring-panel-all-tab",
  },
  {
    key: "processing/compare",
    hash: "#/processing/crops/spring",
    selector: "#priority-spring-matrix",
    tab: "#priority-spring [data-processing-view=compare]",
  },
  {
    key: "fish/raw-fish-table",
    hash: "#/fish/prices",
    selector: "#raw-fish-table",
  },
  {
    key: "animals/farming",
    hash: "#/animals/farming",
    selector: "#animal-table",
  },
  {
    key: "cooking/catalogue",
    hash: "#/cooking/catalogue",
    selector: "#cooking-catalogue-table",
  },
];
async function prepare(page, spec) {
  const frame = await route(page, spec.hash);
  if (spec.tab) {
    await Settings.press(frame.locator(spec.tab));
  }
  const table = frame.locator(spec.selector);
  assert.equal(await table.count(), 1, "One native semantic table " + spec.key);
  await table.waitFor({
    state: "visible",
  });
  return {
    frame,
    table,
  };
}
async function geometry(table) {
  const value = await table.evaluate(async (table) => {
    const sample = () =>
      JSON.stringify([
        table.hasAttribute("data-guide-table-columns"),
        table.getBoundingClientRect().width,
        ...[...table.querySelectorAll("colgroup > col")].map(
          (col) => col.getBoundingClientRect().width,
        ),
      ]);
    let previous = "";
    let same = 0;
    for (let i = 0; i < 180; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const next = sample();
      same = next === previous ? same + 1 : 0;
      previous = next;
      if (same >= 3 && table.hasAttribute("data-guide-table-columns")) {
        break;
      }
    }
    const scroll = table.closest(".scroll");
    const bounds = scroll.getBoundingClientRect();
    const header = [...table.tHead.rows[0].cells];
    const cols = [...table.querySelectorAll("colgroup > col")];
    const byId = new Map(cols.map((col) => [col.dataset.columnId, col]));
    const visible = header.filter(
      (cell) => !cell.hidden && getComputedStyle(cell).display !== "none",
    );
    const allBody = [...table.tBodies[0].rows].filter((row) => !row.hidden);
    const body = allBody.slice(0, 20);
    const numeric = [];
    const maxNumericLength = new Map();
    const compoundIds = new Set(
      [...table.querySelectorAll("[data-guide-number-primary]")].map(
        (node) => node.closest("td")?.dataset.columnId,
      ),
    );
    for (const row of allBody) {
      for (const cell of row.cells) {
        if (cell.hidden) {
          continue;
        }
        const value = cell.textContent.trim();
        if (/^-?\d[\d,]*(?:\.\d+)?%?$/.test(value)) {
          maxNumericLength.set(
            cell.dataset.columnId,
            Math.max(
              maxNumericLength.get(cell.dataset.columnId) || 0,
              value.length,
            ),
          );
        }
      }
    }
    const columns = header.map((cell) => {
      const col = byId.get(cell.dataset.columnId);
      const rect = cell.getBoundingClientRect();
      const style = getComputedStyle(cell);
      return {
        id: cell.dataset.columnId,
        kind: cell.dataset.sortKind || null,
        hidden: cell.hidden,
        width: col?.getBoundingClientRect().width ?? rect.width,
        budget: col ? parseFloat(col.style.width) : null,
        position: style.position,
        left: rect.left,
        right: rect.right,
      };
    });
    for (const row of body) {
      for (const cell of row.cells) {
        if (cell.hidden) {
          continue;
        }
        const content = cell.textContent.trim();
        if (!/^-?\d[\d,]*(?:\.\d+)?%?$/.test(content)) {
          continue;
        }
        const rect = cell.getBoundingClientRect();
        const style = getComputedStyle(cell);
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        const rects = [];
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          if (!text.textContent.trim()) {
            continue;
          }
          const range = document.createRange();
          range.selectNodeContents(text);
          rects.push(
            ...[...range.getClientRects()].filter(
              (rect) => rect.width > 0 && rect.height > 0,
            ),
          );
        }
        const left = rect.left + parseFloat(style.paddingLeft);
        const right = rect.right - parseFloat(style.paddingRight);
        numeric.push({
          id: cell.dataset.columnId,
          text: content,
          width: rect.width,
          font: Number.parseFloat(style.fontSize),
          ellipsis: style.textOverflow === "ellipsis",
          lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
          inside: rects.every(
            (value) => value.left >= left - 1 && value.right <= right + 1,
          ),
          length: content.length,
          maxLength: maxNumericLength.get(cell.dataset.columnId),
          compound: compoundIds.has(cell.dataset.columnId),
        });
      }
    }
    for (const primary of [
      ...table.querySelectorAll("[data-guide-number-primary]"),
    ].slice(0, 100)) {
      const cell = primary.closest("td");
      if (
        !cell ||
        cell.hidden ||
        cell.closest("tr").hidden ||
        !/[0-9]/.test(primary.textContent)
      ) {
        continue;
      }
      const rect = cell.getBoundingClientRect();
      const style = getComputedStyle(cell);
      const font = getComputedStyle(primary);
      const walker = document.createTreeWalker(primary, NodeFilter.SHOW_TEXT);
      const rects = [];
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!text.textContent.trim()) {
          continue;
        }
        const range = document.createRange();
        range.selectNodeContents(text);
        rects.push(
          ...[...range.getClientRects()].filter(
            (rect) => rect.width > 0 && rect.height > 0,
          ),
        );
      }
      const left = rect.left + parseFloat(style.paddingLeft);
      const right = rect.right - parseFloat(style.paddingRight);
      numeric.push({
        id: cell.dataset.columnId,
        text: primary.textContent.trim(),
        width: rect.width,
        font: parseFloat(font.fontSize),
        ellipsis: font.textOverflow === "ellipsis",
        lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
        inside: rects.every(
          (value) => value.left >= left - 1 && value.right <= right + 1,
        ),
        length: primary.textContent.trim().length,
        compound: true,
        explicitPrimary: true,
      });
    }
    return {
      columnsReady: table.hasAttribute("data-guide-table-columns"),
      tableId: table.id,
      viewport: document.documentElement.clientWidth,
      scrollWidth: scroll.clientWidth,
      tableWidth: table.getBoundingClientRect().width,
      columns,
      fullyVisible: visible.filter((cell) => {
        const rect = cell.getBoundingClientRect();
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      }).length,
      numeric,
      visibleOrder: visible.map((cell) => cell.dataset.columnId),
      allOrder: columns.map((column) => column.id),
      scrollLeft: scroll.scrollLeft,
      visibleBudget: columns
        .filter((column) => !column.hidden)
        .reduce((n, column) => n + (column.budget || 0), 0),
    };
  });
  assert(value.columnsReady, "Table column layout is initialized and settled");
  assert(value.columns.length > 0);
  const fixed =
    value.tableId === "cooking-catalogue-table"
      ? ["comparison", "name"]
      : ["name"];
  assert.deepEqual(value.allOrder.slice(0, fixed.length), fixed);
  assert(
    value.columns.every(
      (column) => !column.hidden || Math.abs(column.width) <= 0.5,
    ),
    "Hidden physical columns occupy zero width: " +
      JSON.stringify(value.columns.filter((column) => column.hidden)),
  );
  assert(
    value.columns.every((column) => !column.hidden || column.budget === 0),
    "Hidden columns receive zero sizing budget",
  );
  assert(
    Math.abs(value.tableWidth - value.visibleBudget) <= 3,
    "Table width equals only the visible column budgets: " +
      JSON.stringify({
        table: value.tableWidth,
        budget: value.visibleBudget,
      }),
  );
  return value;
}
async function canonicalColumns(frame, table) {
  const actual = await Settings.columnSnapshot(table);
  const expected = await table.evaluate((table) => {
    const p = window.GuidePage.current().preferences;
    const kind = document.documentElement.dataset.appKind;
    const key = {
      planting: "seasonal",
      processing: "matrix",
      fish: "raw-fish-table",
      animals: "farming",
      cooking: "catalogue",
    }[kind];
    const order = kind === "processing" ? p.matrixOrder : p.columns[key];
    const visible = new Set(p.visibleColumns[key]);
    const present = new Set(
      [...table.tHead.rows[0].cells].map((cell) => cell.dataset.columnId),
    );
    return {
      key,
      order: order
        .filter((id) => present.has(id))
        .map((id) => ({
          id,
          hidden: !visible.has(id),
        })),
      schemaVersion: p.schemaVersion,
    };
  });
  assert.deepEqual(
    actual,
    expected.order,
    "DOM order and visibility consume the sole current canonical state",
  );
  const kind = await frame.locator("html").getAttribute("data-app-kind");
  assert.equal(
    expected.schemaVersion,
    {
      fish: 9,
      planting: 10,
      animals: 10,
      processing: 8,
      cooking: 8,
    }[kind],
  );
  return {
    key: expected.key,
    columns: actual,
  };
}
async function shot(page, identity, name) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  const filename = path.join(temporary, name + ".png");
  await page.screenshot({
    path: filename,
  });
  report.visualReview.push({
    path: filename,
    protocol: identity.protocol,
    profile: identity.profile,
    viewport: page.viewportSize(),
  });
  save();
}
async function frozenColumns(frame, table) {
  let phase = "original semantic state";
  return deadline(
    async () => {
      const beforePreferences = await state(frame);
      const scroll = table.locator(
        'xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," scroll ")][1]',
      );
      const overflow = () =>
        scroll.evaluate((node) => node.scrollWidth - node.clientWidth);
      const revealedIds = [];
      phase = "reveal legal columns if needed";
      if ((await overflow()) < 45) {
        const settings = await Settings.openSettings(frame, table);
        const ids = await settings.panel
          .locator("[data-guide-column-visible]:not(:disabled):not(:checked)")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.guideColumnVisible),
          );
        for (const id of ids) {
          phase = "reveal legal column " + id;
          await Settings.press(
            settings.panel.locator(
              "[data-guide-column-visible=" + JSON.stringify(id) + "]",
            ),
          );
          revealedIds.push(id);
        }
        phase = "close legal column controls";
        await Settings.closeSettings(settings);
        phase = "fit legal column visibility";
        await geometry(table);
      }
      phase = "bring header into visible viewport";
      await table
        .locator("thead th:not([hidden])")
        .first()
        .scrollIntoViewIfNeeded();
      await scroll.evaluate((node) => {
        node.scrollLeft = 0;
        node.scrollTop = 0;
      });
      const sample = () =>
        table.evaluate((table) => {
          const scroll = table.closest(".scroll");
          const bounds = scroll.getBoundingClientRect();
          const rows = [...table.tBodies[0].rows].filter(
            (row) =>
              !row.hidden && row.querySelector('[data-column-fixed="1"]'),
          );
          const selected = [
            ...new Set([0, Math.floor(rows.length / 2), rows.length - 1]),
          ]
            .filter((index) => index >= 0)
            .map((index) => rows[index]);
          const headers = [...table.tHead.rows[0].cells].filter(
            (cell) => !cell.hidden,
          );
          const fixed = headers.filter(
            (cell) => cell.dataset.columnFixed === "1",
          );
          const fixedIds = new Set(fixed.map((cell) => cell.dataset.columnId));
          const cellInfo = (cell) => {
            const style = getComputedStyle(cell);
            const rect = cell.getBoundingClientRect();
            return {
              id: cell.dataset.columnId,
              fixed: cell.dataset.columnFixed,
              position: style.position,
              left: rect.left,
              right: rect.right,
              width: rect.width,
              background: style.backgroundColor,
              zIndex: Number(style.zIndex) || 0,
            };
          };
          return {
            tableId: table.id,
            scrollLeft: scroll.scrollLeft,
            maxScroll: scroll.scrollWidth - scroll.clientWidth,
            edge: bounds.left + scroll.clientLeft,
            fixedHeaders: fixed.map(cellInfo),
            fixedRows: selected.map((row) => ({
              record: row.dataset.recordId || row.dataset.plant || null,
              cells: [...row.cells]
                .filter(
                  (cell) => !cell.hidden && fixedIds.has(cell.dataset.columnId),
                )
                .map(cellInfo),
            })),
            ordinary: headers
              .filter((cell) => !fixedIds.has(cell.dataset.columnId))
              .map(cellInfo),
            allRows: rows.length,
            semanticMarkersValid: [...table.rows].every((row) =>
              [...row.cells]
                .filter((cell) => cell.dataset.columnId)
                .every(
                  (cell) =>
                    cell.dataset.columnFixed ===
                    (fixedIds.has(cell.dataset.columnId) ? "1" : "0"),
                ),
            ),
          };
        });
      const before = await sample();
      assert(
        before.fixedHeaders.length,
        "Explicit fixed semantic header exists: " + before.tableId,
      );
      assert(
        before.semanticMarkersValid,
        "Every header and body cell consumes the same explicit fixed definition: " +
          before.tableId,
      );
      const assertPins = (value) => {
        const offsets = new Map();
        let left = value.edge;
        for (const header of value.fixedHeaders) {
          offsets.set(header.id, left);
          left += header.width;
        }
        for (const cell of [
          ...value.fixedHeaders,
          ...value.fixedRows.flatMap((row) => row.cells),
        ]) {
          assert.equal(
            cell.position,
            "sticky",
            "Header and actual data cells freeze: " +
              JSON.stringify({
                table: value.tableId,
                cell,
              }),
          );
          assert(
            Math.abs(cell.left - offsets.get(cell.id)) <= 2,
            "Fixed cell stays aligned after preceding fixed columns: " +
              JSON.stringify({
                table: value.tableId,
                cell,
                expectedLeft: offsets.get(cell.id),
                scroll: value.scrollLeft,
              }),
          );
          assert(
            !["transparent", "rgba(0, 0, 0, 0)"].includes(cell.background),
            "Frozen cell has an opaque background",
          );
          assert(cell.zIndex > 0, "Frozen cell has a stacking level");
        }
      };
      assertPins(before);
      let after = before;
      let hit = null;
      if (before.maxScroll >= 45) {
        phase = "horizontal scrolling";
        await scroll.evaluate(
          (node) =>
            (node.scrollLeft = Math.min(
              180,
              node.scrollWidth - node.clientWidth,
            )),
        );
        phase = "native scroll settling";
        await scroll.evaluate(
          (node) =>
            new Promise((resolve) => {
              let old = node.scrollLeft;
              let same = 0;
              let frames = 0;
              const next = () => {
                const value = node.scrollLeft;
                same = value === old ? same + 1 : 0;
                old = value;
                if (same >= 4 || ++frames >= 90) {
                  resolve();
                } else {
                  requestAnimationFrame(next);
                }
              };
              requestAnimationFrame(next);
            }),
        );
        after = await sample();
        assert(
          after.scrollLeft - before.scrollLeft > 40,
          "Horizontal scrolling moves this table: " +
            JSON.stringify({
              id: before.tableId,
              before: before.scrollLeft,
              after: after.scrollLeft,
            }),
        );
        assertPins(after);
        const normal = after.ordinary.find((cell) =>
          before.ordinary.some((old) => old.id === cell.id),
        );
        if (normal) {
          const old = before.ordinary.find((cell) => cell.id === normal.id);
          assert(
            Math.abs(
              old.left - normal.left - (after.scrollLeft - before.scrollLeft),
            ) <= 3,
            "Nonfixed semantic columns actually move under the fixed identity",
          );
        }
        hit = await table
          .locator('thead [data-column-fixed="1"]')
          .first()
          .evaluate((cell) => {
            const rect = cell.getBoundingClientRect();
            const x = rect.left + Math.min(rect.width - 4, rect.width / 2);
            const y = rect.top + Math.min(rect.height - 4, rect.height / 2);
            return {
              insideViewport: y >= 0 && y < innerHeight,
              hit: cell.contains(document.elementFromPoint(x, y)),
            };
          });
        if (hit.insideViewport) {
          assert(
            hit.hit,
            "The fixed header remains the hit-tested foreground after horizontal scrolling",
          );
        }
      }
      phase = "restore original scroll and columns";
      await scroll.evaluate((node) => (node.scrollLeft = 0));
      if (revealedIds.length) {
        const settings = await Settings.openSettings(frame, table);
        for (const id of revealedIds) {
          const checkbox = settings.panel.locator(
            "[data-guide-column-visible=" + JSON.stringify(id) + "]",
          );
          if (await checkbox.isChecked()) {
            await Settings.press(checkbox);
          }
        }
        await Settings.closeSettings(settings);
        assert.deepEqual(
          await state(frame),
          beforePreferences,
          "Temporary visibility verification restores the exact original business choices",
        );
      }
      return {
        tableId: before.tableId,
        rows: before.allRows,
        sampledRows: before.fixedRows.map((row) => row.record),
        fixedIds: before.fixedHeaders.map((cell) => cell.id),
        headerAndBodyFrozen: true,
        semanticMarkersValid: true,
        nonOverflow: before.maxScroll < 45,
        beforeScroll: before.scrollLeft,
        afterScroll: after.scrollLeft,
        hit,
        revealedLegalColumns: revealedIds,
      };
    },
    "whole-table fixed identity " + (await table.getAttribute("id")),
    20000,
  ).catch((error) => {
    error.message += "; test phase=" + phase;
    throw error;
  });
}
async function desktopGeometry(page, identity) {
  const evidence = [];
  for (const spec of representatives) {
    const { frame, table } = await prepare(page, spec);
    evidence.push({
      family: spec.key,
      defaults: await canonicalColumns(frame, table),
      ...(await geometry(table)),
      frozen: await frozenColumns(frame, table),
    });
    if (spec.key === "planting/seasonal") {
      await shot(page, identity, "desktop-1440-planting");
    }
    const before = await snapshot(frame);
    const settings = await Settings.openSettings(frame, table);
    await Settings.closeSettings(settings);
    assert.deepEqual(await snapshot(frame), before);
  }
  return {
    mouseContext: true,
    geometry: evidence,
  };
}
async function runCase(browser, url, identity, id) {
  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 900,
    },
    deviceScaleFactor: 1,
    locale: report.environment.locale,
    timezoneId: report.environment.timezoneId,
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
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      id,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        id,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      id,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  report.running = {
    ...identity,
    id,
    startedAt: new Date().toISOString(),
  };
  save();
  let check;
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await settled(page);
    check = {
      ...identity,
      id,
      status: "passed",
      evidence: await actions[id](page, identity),
    };
  } catch (error) {
    check = {
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    };
    try {
      check.dom = await deadline(
        () =>
          page.evaluate(() => {
            const frame = document.querySelector(
              "#app-content iframe:not([hidden])",
            );
            const doc = frame?.contentDocument;
            return {
              hash: location.hash,
              kind: doc?.documentElement.dataset.appKind,
              preferences:
                frame?.contentWindow.GuidePage?.current().preferences,
              presentation: localStorage.getItem(
                "stardew-guide-table-presentation-v1",
              ),
              tables: [...doc.querySelectorAll("table")]
                .filter((table) => table.offsetWidth)
                .map((table) => ({
                  id: table.id,
                  columnsReady: table.hasAttribute("data-guide-table-columns"),
                  width: table.getBoundingClientRect().width,
                  scroll: table.closest(".scroll")?.clientWidth,
                })),
            };
          }),
        "failure diagnostic",
        2000,
      );
    } catch {}
  } finally {
    await context.close();
  }
  report.checks.push(check);
  report.running = null;
  save();
  console.log(
    JSON.stringify({
      ...identity,
      id,
      status: check.status,
      error: check.error?.split("\n")[0],
    }),
  );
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
  await listenHttp(server, {
    startPort: 20200,
  });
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
    report.environment.chrome = browser.version();
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const id of cases) {
          await runCase(
            browser,
            urls[protocol],
            {
              protocol,
              profile,
            },
            id,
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
    }),
  );
  if (report.status === "failed") {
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
