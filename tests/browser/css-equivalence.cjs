/* Windows Chrome comparison of two real, generated deliveries. No source overlay.
 * --baseline --candidate --baseline-build --candidate-build --output --temp
 * --playwright --chrome. Build roots contain {profile}/outputs/<report>.html.
 * --scope smoke runs file/vanilla planting + its equipment picker, and
 * acquisition-smoke checks the two acquisition dialogs; standalone-smoke checks
 * the three independent reports. These are harness
 * evidence, never a substitute for the complete CSS acceptance scope.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  reportHandbookPaths,
  reportPath,
  reportRequestPath,
  reportUrl,
} = require("../helpers/pc-report-path.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--"));
  assert(process.argv[i + 1] && !process.argv[i + 1].startsWith("--"));
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const key of [
  "baseline",
  "candidate",
  "baseline-build",
  "candidate-build",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
const scope = args.scope || "all";
assert(
  ["all", "smoke", "acquisition-smoke", "standalone-smoke"].includes(scope),
);
const scenes = ["vanilla", "modded", "modded_susan"];
const files = [
  "星露谷Mod收益全表.html",
  "星露谷四季加工优先级.html",
  "星露谷Mod鱼类价格.html",
];
const artifacts = Object.fromEntries(
  ["baseline", "candidate"].map((side) => [
    side,
    {
      index: path.resolve(args[side]),
      build: path.resolve(args[side + "-build"]),
    },
  ]),
);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
for (const artifact of Object.values(artifacts)) {
  assert(fs.statSync(artifact.index).isFile());
  for (const profile of ["vanilla", "modded"]) {
    for (const file of files) {
      assert(fs.statSync(reportPath(artifact.build, profile, file)).isFile());
    }
  }
  artifact.packs = readHandbook(
    artifact.index,
  ).profiles.modded.contentPacks.map((pack) => pack.id);
}
assert.deepEqual(
  artifacts.candidate.packs,
  artifacts.baseline.packs,
  "CSS acceptance requires the same content catalogue",
);
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const { chromium } = require(path.resolve(args.playwright));
const report = {
  schemaVersion: 1,
  startedAt: new Date().toISOString(),
  status: "running",
  scope,
  artifacts: Object.fromEntries(
    Object.entries(artifacts).map(([key, value]) => [
      key,
      {
        index: value.index,
        build: value.build,
        bytes: fs.statSync(value.index).size,
      },
    ]),
  ),
  environment: {
    platform: process.platform,
    os: os.release(),
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodology: {
    inputs:
      "Actual generated index and independent reports; no altered HTML, source overlay, or user browser profile",
    sampling:
      "Live non-table controls and containers; visible tables with all " +
      "header cells, first two displayed rows and selected rows; open " +
      "picker/disclosure/dialog descendants. Every sampled standard computed " +
      "CSS property, ::before/::after and open-dialog ::backdrop is compared.",
    identity:
      "Stable element IDs plus complete structural paths anchored at the " +
      "nearest ID; text and explicit input/selection/open state also compared",
    customProperties:
      "Only --* property definitions excluded; their resolved effects on all standard properties are compared",
    geometry:
      "Exact DOMRect/client/scroll geometry, with six-decimal DOMRect " +
      "serialization; scroll containers normalized to the same origin before " +
      "each capture",
    timeouts:
      "20s UI operations; 60s navigation; 90s bounded state actions; " +
      "font readiness and two animation frames before capture",
    performance: "Not sampled; functional equivalence only",
    failure:
      "Any missing state, probe identity, style, geometry, or runtime error fails; no skip path",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  screenshots: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-css-equivalence.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
let browser;
function observe(page, identity) {
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({ ...identity, error: error.message }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({ ...identity, text: message.text() });
    }
  });
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText;
    if (error !== "net::ERR_ABORTED") {
      report.failedRequests.push({ ...identity, url: request.url(), error });
    }
  });
}
async function paint(subject) {
  await subject.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      return (
        f &&
        document.getElementById("app-loading")?.hidden &&
        f.contentWindow?.GuidePage?.isActive() &&
        f.contentDocument?.documentElement.dataset.appKind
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
  assert(frame);
  await paint(frame);
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settled(page);
}
async function pair(scene, protocol, file) {
  const profile = scene === "vanilla" ? "vanilla" : "modded";
  return Promise.all(
    ["baseline", "candidate"].map(async (side) => {
      const artifact = artifacts[side];
      const context = await browser.newContext({
        viewport: report.environment.viewport,
        deviceScaleFactor: 1,
        locale: "zh-CN",
        timezoneId: "Asia/Shanghai",
      });
      await context.addInitScript(
        ({ scene, packs }) => {
          if (window !== top) {
            return;
          }
          localStorage.setItem(
            "stardew-guide-environment-v3",
            JSON.stringify({ contentPacks: scene === "vanilla" ? [] : packs }),
          );
          localStorage.setItem(
            "stardew-guide-conditions-v1",
            JSON.stringify({
              schemaVersion: 1,
              revision: 0,
              professions: {},
              events: { susan: scene === "modded_susan" },
              assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
            }),
          );
        },
        { scene, packs: artifact.packs },
      );
      const page = await context.newPage();
      observe(page, {
        side,
        scene,
        protocol,
        scope: file ? "standalone" : "handbook",
        file,
      });
      const indexUrl =
        protocol === "file" ? pathToFileURL(artifact.index) : artifact.http;
      const url = file
        ? reportUrl(artifact.build, profile, file, indexUrl).href
        : indexUrl.href;
      return { side, context, page, url, frame: null };
    }),
  );
}
async function snapshot(subject, tableSelector) {
  await paint(subject);
  return subject.evaluate((tableSelector) => {
    const visible = (node) =>
      node instanceof Element &&
      node.getClientRects().length > 0 &&
      getComputedStyle(node).visibility !== "hidden";
    const nodes = new Set();
    const add = (node) => {
      if (node && visible(node)) {
        nodes.add(node);
      }
    };
    const addAll = (root, selector) => {
      for (const node of root.querySelectorAll(selector)) {
        add(node);
      }
    };
    add(document.documentElement);
    add(document.body);
    addAll(
      document,
      [
        "body>header",
        "body>main",
        "body>nav",
        ".app-workspace",
        ".app-sidebar",
        ".app-top",
        ".app-brand",
        ".app-domain",
        ".app-settings",
        "#app-tabs",
        "#app-content",
        "#app-loading",
        "main>section",
        ".controls",
        ".tools",
        ".priority-controls",
        ".planting-controls",
        ".table-toolbar",
        ".column-help",
        ".view-tabs",
        '[data-role="planting-controls"]',
        "output",
        '[role="status"]',
      ].join(","),
    );
    for (const control of document.querySelectorAll(
      "button,input,select,textarea,summary,a",
    )) {
      if (!control.closest("table") && !control.closest("dialog:not([open])")) {
        add(control);
        add(control.closest("label"));
      }
    }
    for (const table of document.querySelectorAll(tableSelector || "table")) {
      if (!visible(table)) {
        continue;
      }
      add(table);
      add(table.parentElement);
      add(table.tHead);
      if (table.tHead) {
        for (const row of table.tHead.rows) {
          add(row);
          for (const cell of row.cells) {
            add(cell);
            addAll(cell, "button,span,small");
          }
        }
      }
      const rows = [...table.tBodies]
        .flatMap((body) => [...body.rows])
        .filter(visible);
      const chosen = new Set([
        ...rows.slice(0, 2),
        ...rows.filter((row) => row.matches(".selected,.crop-row-selected")),
      ]);
      for (const row of chosen) {
        add(row);
        for (const cell of row.cells) {
          add(cell);
          addAll(
            cell,
            "button,input,select,a,summary,small,details[open],.column-heading",
          );
        }
      }
    }
    for (const root of document.querySelectorAll(
      "dialog[open],details[open]",
    )) {
      add(root);
      addAll(
        root,
        [
          "h2",
          "h3",
          "p",
          "form",
          "label",
          "button",
          "input",
          "select",
          "summary",
          "a",
          ".device-picker-panel",
          ".device-picker-actions",
          ".device-picker-options",
          ".plant-acquisition-note",
        ].join(","),
      );
    }
    if (nodes.size > 1800) {
      throw Error(
        "CSS probe scope unexpectedly exceeds 1800 live nodes: " + nodes.size,
      );
    }
    const key = (node) => {
      if (node.id) {
        return "#" + node.id;
      }
      const parts = [];
      let current = node;
      while (current && current.nodeType === 1) {
        if (current.id) {
          parts.unshift("#" + current.id);
          break;
        }
        let index = 1;
        for (
          let previous = current.previousElementSibling;
          previous;
          previous = previous.previousElementSibling
        ) {
          if (previous.tagName === current.tagName) {
            index++;
          }
        }
        parts.unshift(current.localName + ":nth-of-type(" + index + ")");
        current = current.parentElement;
      }
      return parts.join(">");
    };
    const styles = (node, pseudo) => {
      const style = getComputedStyle(node, pseudo);
      const result = {};
      for (const name of [...style].sort()) {
        if (!name.startsWith("--")) {
          result[name] = style.getPropertyValue(name);
        }
      }
      return result;
    };
    const round = (value) => Math.round(value * 1e6) / 1e6;
    const result = [...nodes]
      .map((node) => {
        const rect = node.getBoundingClientRect();
        const text = node.matches(
          "table,thead,tr,section,main,body,html,#app-content,nav,header",
        )
          ? null
          : node.textContent.trim();
        return {
          key: key(node),
          tag: node.localName,
          text,
          state: {
            value: node.matches("input,select,textarea") ? node.value : null,
            checked: node.matches("input") ? node.checked : null,
            open: node.matches("details,dialog") ? node.open : null,
          },
          geometry: {
            x: round(rect.x),
            y: round(rect.y),
            width: round(rect.width),
            height: round(rect.height),
            clientWidth: node.clientWidth,
            clientHeight: node.clientHeight,
            scrollWidth: node.scrollWidth,
            scrollHeight: node.scrollHeight,
            scrollLeft: node.scrollLeft,
            scrollTop: node.scrollTop,
          },
          style: styles(node),
          before: styles(node, "::before"),
          after: styles(node, "::after"),
          backdrop: node.matches("dialog[open]")
            ? styles(node, "::backdrop")
            : null,
        };
      })
      .sort((a, b) => a.key.localeCompare(b.key));
    if (new Set(result.map((item) => item.key)).size !== result.length) {
      throw Error("Duplicate CSS probe DOM identities");
    }
    return result;
  }, tableSelector);
}
function compare(left, right, label) {
  const differences = [];
  let count = 0;
  let properties = 0;
  const record = (key, property, before, after) => {
    count++;
    if (differences.length < 20) {
      differences.push({ key, property, before, after });
    }
  };
  const a = new Map(left.map((node) => [node.key, node]));
  const b = new Map(right.map((node) => [node.key, node]));
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const first = a.get(key);
    const second = b.get(key);
    if (!first || !second) {
      record(key, "identity", !!first, !!second);
      continue;
    }
    for (const field of ["tag", "text", "state", "geometry"]) {
      if (JSON.stringify(first[field]) !== JSON.stringify(second[field])) {
        record(key, field, first[field], second[field]);
      }
    }
    for (const field of ["style", "before", "after", "backdrop"]) {
      if (!first[field] || !second[field]) {
        if (first[field] !== second[field]) {
          record(key, field, first[field], second[field]);
        }
        continue;
      }
      for (const property of new Set([
        ...Object.keys(first[field]),
        ...Object.keys(second[field]),
      ])) {
        properties++;
        if (first[field][property] !== second[field][property]) {
          record(
            key,
            field + "." + property,
            first[field][property],
            second[field][property],
          );
        }
      }
    }
  }
  assert.equal(
    count,
    0,
    label +
      " CSS/DOM/geometry differences: " +
      JSON.stringify({ count, first: differences }),
  );
  return {
    nodes: a.size,
    standardPropertiesCompared: properties,
    differences: 0,
  };
}
async function normalize(page, subject) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => scrollTo(0, 0));
  await subject.evaluate(() => {
    scrollTo(0, 0);
    for (const root of document.querySelectorAll(
      ".scroll,[data-table-scroll]",
    )) {
      root.scrollTop = 0;
      root.scrollLeft = 0;
    }
  });
  await paint(subject);
}
async function check(
  items,
  identity,
  name,
  action,
  { shell = false, screenshot = false } = {},
) {
  const started = Date.now();
  let timer;
  try {
    const evidence = await Promise.race([
      (async () => {
        await Promise.all(items.map(action));
        const subjects = items.map((item) =>
          shell ? item.page : item.frame || item.page,
        );
        await Promise.all(
          items.map((item, index) => normalize(item.page, subjects[index])),
        );
        const snapshots = await Promise.all(
          subjects.map((subject, index) =>
            snapshot(subject, items[index].tableSelector),
          ),
        );
        const compared = compare(snapshots[0], snapshots[1], name);
        assert(compared.nodes > 5, "Expected meaningful CSS probe scope");
        return compared;
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error("CSS state timeout after 90s: " + name)),
          90000,
        );
      }),
    ]);
    clearTimeout(timer);
    report.checks.push({
      ...identity,
      name,
      status: "passed",
      elapsedMs: Date.now() - started,
      evidence,
    });
    if (
      screenshot &&
      identity.scene === "modded" &&
      identity.protocol === "file"
    ) {
      for (const item of items) {
        const file = item.side + "-" + name + ".png";
        await item.page.screenshot({ path: path.join(output, file) });
        report.screenshots.push({
          ...identity,
          name,
          side: item.side,
          file,
          visualInspection: "pending",
        });
      }
    }
    console.log(
      "PASS " +
        identity.protocol +
        " " +
        identity.scene +
        " " +
        name +
        " (" +
        evidence.nodes +
        " nodes)",
    );
    save();
  } catch (error) {
    clearTimeout(timer);
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      elapsedMs: Date.now() - started,
      error: error.stack,
    });
    save();
    throw error;
  }
}
async function go(item, hash) {
  item.frame = await route(item.page, hash);
  return item.frame;
}
async function requiredOpen(subject, selector) {
  const root = subject.locator(selector).first();
  await root.waitFor({ state: "visible" });
  assert.equal(
    await root.evaluate((node) => node.open),
    false,
    "Picker starts closed: " + selector,
  );
  await root.locator(":scope>summary").click();
  assert.equal(
    await root.evaluate((node) => node.open),
    true,
    "Picker opened: " + selector,
  );
}
async function close(subject, selector, buttonSelector) {
  const node = subject.locator(selector);
  assert(
    await node.isVisible(),
    "Open dialog is available to close: " + selector,
  );
  await node.locator(buttonSelector).first().click();
  await node.waitFor({ state: "hidden" });
}
async function handbook(scene, protocol) {
  const identity = { scene, protocol, scope: "handbook" };
  const items = await pair(scene, protocol);
  try {
    if (scope === "acquisition-smoke") {
      await check(
        items,
        identity,
        "processing-acquisition-dialog",
        async (item) => {
          await item.page.goto(item.url + "#/processing/crops/spring", {
            waitUntil: "domcontentloaded",
            timeout: 60000,
          });
          item.frame = await settled(item.page);
          await item.frame
            .locator('#priority-spring [data-processing-view="routes"]')
            .click();
          await item.frame
            .locator("#priority-spring > .scroll .plant-acquisition-link")
            .first()
            .click();
          await item.frame
            .locator("#plant-acquisition-dialog")
            .waitFor({ state: "visible" });
        },
      );
      await check(items, identity, "processing-device-dialog", async (item) => {
        await close(item.frame, "#plant-acquisition-dialog", ":scope>button");
        await item.frame
          .locator("#priority-spring .device-acquisition-link:visible")
          .first()
          .click();
        await item.frame
          .locator("#device-acquisition-dialog")
          .waitFor({ state: "visible" });
      });
      return;
    }
    await check(items, identity, "planting-default", async (item) => {
      await item.page.goto(item.url + "#/crops/planting/spring", {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      item.frame = await settled(item.page);
      await item.frame
        .locator("#season-spring .season-list tbody tr[data-plant-id]")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "planting-device-picker", async (item) => {
      await requiredOpen(item.frame, "#season-spring .planting-device-picker");
    });
    if (scope === "smoke") {
      return;
    }
    await check(
      items,
      identity,
      "shell-controls",
      async (item) => {
        await item.page.keyboard.press("Escape");
      },
      { shell: true },
    );
    for (const id of [
      "app-mod-picker",
      "app-profession-picker",
      "app-event-picker",
      "app-assumption-picker",
    ]) {
      await check(
        items,
        identity,
        "shell-" + id,
        (item) => requiredOpen(item.page, "#" + id),
        { shell: true },
      );
      await Promise.all(
        items.map((item) => item.page.keyboard.press("Escape")),
      );
    }
    await check(items, identity, "planting-selected-row", async (item) => {
      const cell = item.frame
        .locator(
          '#season-spring .season-list tbody tr[data-plant-id] [data-column-id="name"]',
        )
        .first();
      await cell.click();
      assert(
        (await item.frame
          .locator("#season-spring .season-list tr.crop-row-selected")
          .count()) > 0,
      );
    });
    await check(
      items,
      identity,
      "planting-acquisition-details",
      async (item) => {
        await item.frame
          .locator("#season-spring .season-list .plant-acquisition-link")
          .first()
          .click();
        await item.frame
          .locator("#plant-acquisition-dialog")
          .waitFor({ state: "visible" });
        await item.frame.locator("#plant-acquisition-dialog > button").focus();
      },
    );
    await Promise.all(
      items.map((item) =>
        close(item.frame, "#plant-acquisition-dialog", ":scope>button"),
      ),
    );
    await check(items, identity, "planting-empty-feedback", async (item) => {
      await item.frame
        .locator("#season-spring .season-list .filter")
        .fill("__css_equivalence_no_crop__");
      await item.frame
        .locator("#season-spring .planting-filter-status:not(:empty)")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "planting-transition", async (item) => {
      await item.frame.locator("#season-spring .season-list .filter").fill("");
      await item.frame
        .locator('#season-spring button[data-panel="transition"]')
        .click();
      await item.frame
        .locator("#season-spring .transition-table")
        .waitFor({ state: "visible" });
      await item.page.keyboard.press("Tab");
      await item.frame
        .locator('#season-spring button[data-panel="transition"]')
        .focus();
    });
    await check(items, identity, "processing-matrix", async (item) => {
      await go(item, "#/processing/crops/spring");
      await item.frame
        .locator('#priority-spring [data-processing-view="compare"]')
        .click();
      await item.frame
        .locator("#priority-spring .processing-matrix tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "processing-selected-row", async (item) => {
      await item.frame
        .locator(
          '#priority-spring .processing-matrix tbody tr [data-column-id="name"]',
        )
        .first()
        .click();
      assert(
        (await item.frame
          .locator("#priority-spring tr.crop-row-selected")
          .count()) > 0,
      );
    });
    await check(
      items,
      identity,
      "processing-device-picker",
      (item) => requiredOpen(item.frame, "#priority-spring .machine-picker"),
      { screenshot: true },
    );
    await check(items, identity, "processing-routes", async (item) => {
      await item.page.keyboard.press("Escape");
      await item.frame
        .locator('#priority-spring [data-processing-view="routes"]')
        .click();
      await item.frame
        .locator("#priority-spring > .scroll table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(
      items,
      identity,
      "processing-acquisition-focus",
      async (item) => {
        await item.page.keyboard.press("Tab");
        await item.frame
          .locator("#priority-spring > .scroll .plant-acquisition-link")
          .first()
          .focus();
      },
    );
    await check(
      items,
      identity,
      "processing-acquisition-dialog",
      async (item) => {
        await item.frame
          .locator("#priority-spring > .scroll .plant-acquisition-link")
          .first()
          .click();
        await item.frame
          .locator("#plant-acquisition-dialog")
          .waitFor({ state: "visible" });
      },
    );
    await check(items, identity, "processing-device-focus", async (item) => {
      await close(item.frame, "#plant-acquisition-dialog", ":scope>button");
      await item.page.keyboard.press("Tab");
      await item.frame
        .locator("#priority-spring .device-acquisition-link:visible")
        .first()
        .focus();
    });
    await check(items, identity, "processing-device-dialog", async (item) => {
      await item.frame
        .locator("#priority-spring .device-acquisition-link:visible")
        .first()
        .click();
      await item.frame
        .locator("#device-acquisition-dialog")
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-prices", async (item) => {
      await item.page.keyboard.press("Escape");
      await go(item, "#/fish/prices");
      await item.frame
        .locator("#raw-fish-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-habitat-dialog", async (item) => {
      await item.frame.locator("#raw-fish-table .habitat-open").first().click();
      await item.frame.locator("#habitat-dialog").waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-smoking", async (item) => {
      await item.page.keyboard.press("Escape");
      await go(item, "#/fish/smoking");
      await item.frame
        .locator("#smoking-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-sites", async (item) => {
      await go(item, "#/fish/sites");
      await item.frame
        .locator("#fishing-sites-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-site-dialog", async (item) => {
      await item.frame
        .locator("#fishing-sites-table .site-open")
        .first()
        .click();
      await item.frame.locator("#site-dialog").waitFor({ state: "visible" });
    });
    await check(items, identity, "fish-pond-economy", async (item) => {
      await item.page.keyboard.press("Escape");
      await go(item, "#/fish/ponds");
      await item.frame.locator("#pond-economy-tab").click();
      await item.frame
        .locator("#pond-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(
      items,
      identity,
      "fish-pond-dialog",
      async (item) => {
        await item.frame.locator("#pond-body button").first().click();
        await item.frame.locator("#pond-dialog").waitFor({ state: "visible" });
      },
      { screenshot: true },
    );
    await check(items, identity, "fish-pond-materials", async (item) => {
      await close(item.frame, "#pond-dialog", "form button");
      await item.frame.locator("#pond-materials-tab").click();
      await item.frame
        .locator("#pond-material-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "animals-farming", async (item) => {
      await go(item, "#/animals/farming");
      await item.frame
        .locator("#animal-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "animals-selected-row", async (item) => {
      await item.frame.locator("#animal-table tbody tr td").first().click();
      assert(
        (await item.frame.locator("#animal-table tr.selected").count()) > 0,
      );
    });
    for (const id of ["animal-planning-picker", "animal-pig-picker"]) {
      await check(items, identity, "animals-" + id, (item) =>
        requiredOpen(item.frame, "#" + id),
      );
      await Promise.all(
        items.map((item) => item.page.keyboard.press("Escape")),
      );
    }
    await check(items, identity, "animals-device-picker", (item) =>
      requiredOpen(item.frame, "#animal-device-picker"),
    );
    await check(items, identity, "animals-products", async (item) => {
      await item.page.keyboard.press("Escape");
      await go(item, "#/animals/products");
      await item.frame
        .locator("#product-table tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "animals-slime", async (item) => {
      await go(item, "#/animals/slime");
      await item.frame
        .locator("#slime-eggs tbody tr")
        .first()
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "shared-help", async (item) => {
      await go(item, "#/crops/info");
      await item.frame
        .locator("#guide-data-info")
        .waitFor({ state: "visible" });
    });
    await check(items, identity, "shared-help-empty", async (item) => {
      await item.frame
        .locator('#guide-data-info input[type="search"]')
        .fill("__css_equivalence_no_help__");
      await item.frame
        .locator(".guide-help-empty")
        .waitFor({ state: "visible" });
    });
  } finally {
    await Promise.all(items.map((item) => item.context.close()));
  }
}
async function standalone(scene, protocol, file) {
  const identity = { scene, protocol, scope: "standalone", file };
  const items = await pair(scene, protocol, file);
  try {
    await check(
      items,
      identity,
      "standalone-" + files.indexOf(file),
      async (item) => {
        await item.page.goto(item.url, {
          waitUntil: "domcontentloaded",
          timeout: 60000,
        });
        await item.page.waitForFunction(
          () =>
            window.GuideConditionRuntime &&
            document.querySelector("[data-guide-global-controls]")?.dataset
              .guideMounted === "1",
          null,
          { timeout: 60000 },
        );
        const table =
          files.indexOf(file) === 0
            ? "#season-spring .season-list table"
            : files.indexOf(file) === 1
              ? "#priority-spring .processing-matrix"
              : "#raw-fish-table";
        item.tableSelector = table;
        if (files.indexOf(file) === 0) {
          await requiredOpen(item.page, "#season-spring .season-list");
        }
        if (files.indexOf(file) === 1) {
          await item.page
            .locator('#priority-spring [data-processing-view="compare"]')
            .click();
        }
        await item.page
          .locator(table + " tbody tr")
          .first()
          .waitFor({ state: "visible" });
        await requiredOpen(item.page, "#app-assumption-picker");
      },
    );
  } finally {
    await Promise.all(items.map((item) => item.context.close()));
  }
}
function serveArtifact({ build, index }) {
  const handbookPaths = reportHandbookPaths(build, index);
  return http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
      return;
    }
    const file = handbookPaths.has(url.pathname)
      ? index
      : reportRequestPath(build, url.pathname);
    if (!file) {
      response.statusCode = 404;
      response.end();
      return;
    }
    response.setHeader("Content-Type", "text/html;charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    fs.createReadStream(file)
      .on("error", () => {
        response.destroy();
      })
      .pipe(response);
  });
}
async function main() {
  assert.equal(process.platform, "win32");
  const servers = [];
  try {
    for (const artifact of Object.values(artifacts)) {
      const server = serveArtifact(artifact);
      servers.push(server);
      const port = await listenHttp(server);
      artifact.http = new URL(`http://127.0.0.1:${port}/index.html`);
    }
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
    });
    report.environment.chrome = browser.version();
    save();
    for (const protocol of scope === "all" ? ["file", "http"] : ["file"]) {
      for (const scene of scope === "all" ? scenes : ["vanilla"]) {
        if (scope !== "standalone-smoke") {
          await handbook(scene, protocol);
        }
        if (["all", "standalone-smoke"].includes(scope)) {
          for (const file of files) {
            await standalone(scene, protocol, file);
          }
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    for (const server of servers) {
      if (server.listening) {
        await new Promise((resolve) => server.close(resolve));
      }
    }
  }
  report.finishedAt = new Date().toISOString();
  report.elapsedMs =
    Date.parse(report.finishedAt) - Date.parse(report.startedAt);
  report.counts = {
    passed: report.checks.filter((item) => item.status === "passed").length,
    failed: report.checks.filter((item) => item.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
    nodes: report.checks.reduce(
      (sum, item) => sum + (item.evidence?.nodes || 0),
      0,
    ),
    standardPropertiesCompared: report.checks.reduce(
      (sum, item) => sum + (item.evidence?.standardPropertiesCompared || 0),
      0,
    ),
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) =>
      !["passed", "nodes", "standardPropertiesCompared"].includes(key) && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      scope,
      counts: report.counts,
      elapsedMs: report.elapsedMs,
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
  console.error(error.stack);
  process.exitCode = 1;
});
