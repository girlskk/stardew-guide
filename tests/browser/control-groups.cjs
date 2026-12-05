// Actual packaged fish/animal control groups. Only public UI changes state.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { settledRoute } = require("../helpers/route-target.cjs");
const {
  openSettings,
  closeSettings,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index]?.slice(2);
  assert(
    process.argv[index]?.startsWith("--") &&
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
      ].includes(key) &&
      process.argv[index + 1] &&
      !args[key],
  );
  args[key] = process.argv[index + 1];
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
const profiles = (args.profiles || "vanilla,modded,modded_susan").split(",");
const protocols = (args.protocols || "file,http").split(",");
const devices = (args.devices || "pc").split(",");
for (const [values, allowed] of [
  [profiles, ["vanilla", "modded", "modded_susan"]],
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
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
fs.mkdirSync(temp, {
  recursive: true,
});
const viewports = {
  pc: {
    width: 1440,
    height: 960,
  },
};
const report = {
  schemaVersion: 1,
  batch: "control-groups",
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
    viewports,
  },
  methodology: {
    scope:
      "Eight actual fish/animal views across three scenarios, file/HTTP and " +
      "PC. Each reset has an independent field allowlist; complete " +
      "snapshots protect all other groups, sort, columns, globals and stored " +
      "choices.",
    interaction:
      "Each fresh context starts with explicit Mod and Susan selections " +
      "in storage. The checks then use public navigation, real controls, " +
      "table settings and apply/cancel without replacing product code.",
    timing: "No performance measurement or screenshot archive.",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
if (fs.existsSync(output)) {
  const previous = JSON.parse(fs.readFileSync(output, "utf8"));
  report.previousAttempts = [
    ...(previous.previousAttempts || []),
    {
      startedAt: previous.startedAt,
      finishedAt: previous.finishedAt,
      counts: previous.counts,
      failures: previous.checks
        .filter((row) => row.status === "failed")
        .map(({ protocol, profile, device, view, error }) => ({
          protocol,
          profile,
          device,
          view,
          error: error.split("\n").slice(0, 12).join("\n"),
        })),
    },
  ];
}
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const clone = (value) => structuredClone(value);
const press = (node) => node.click();
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const state = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
const stored = (frame) =>
  frame.evaluate(() => localStorage.getItem(window.GuidePage.storageKey));
const globals = (page) =>
  page.evaluate(() => {
    const { revision, ...choices } = window.GuideConditionRuntime.selection();
    return choices;
  });
let defaultsByKind = new Map();
const fishFields = (group, fields) =>
  fields.map((field) => ["groups", group, field]);
const animalFields = (section, fields) =>
  fields.map((field) => [section, field]);
const specs = [
  {
    id: "fish-prices",
    hash: "#/fish/prices",
    host: "#app-fish-raw > .tools",
    table: "#raw-fish-table",
    filterId: "fish-catalogue-query",
    resetId: "fish:raw",
    search: "#search",
    source: "#pack details",
    filterControls: [
      ["#season", "winter"],
      ["#kind", "legendary"],
    ],
    filterPaths: fishFields("raw", [
      "contentPacks",
      "season",
      "kind",
      "search",
    ]),
  },
  {
    id: "fish-smoking",
    hash: "#/fish/smoking",
    host: "#smoking > .tools",
    table: "#smoking-table",
    filterId: "fish-smoking-query",
    resetId: "fish:smoking",
    search: "#smoke-search",
    source: "#smoke-pack details",
    filterControls: [
      ["#smoke-kind", "legendary"],
      ["#smoke-season", "winter"],
      ["#smoke-quality", "2"],
    ],
    filterPaths: fishFields("smoking", [
      "contentPacks",
      "kind",
      "season",
      "quality",
      "search",
    ]),
  },
  {
    id: "fish-sites",
    hash: "#/fish/sites",
    host: "#fishing-sites > .site-filter-panel",
    table: "#fishing-sites-table",
    filterId: "fish-site-conditions",
    planId: "fish-site-planning",
    resetId: "fish:sites",
    search: "#site-search",
    source: "#site-pack details",
    filterControls: [
      ["#site-season", "winter"],
      ["#site-weather", "rain"],
    ],
    filterPaths: fishFields("sites", [
      "contentPacks",
      "season",
      "weather",
      "search",
    ]),
    planControls: [
      ["#site-day", "3"],
      ["#site-start", "900"],
      ["#site-end", "1800"],
      ["#site-level", "12"],
      ["#site-depth", "3"],
      ["#site-perfect", "25"],
      ["#site-rod", "advanced"],
      ["#site-bobbers", "2"],
    ],
    planPaths: fishFields("sites", [
      "day",
      "start",
      "end",
      "level",
      "depth",
      "perfect",
      "rod",
      "bobbers",
    ]),
  },
  {
    id: "pond-economy",
    hash: "#/fish/ponds",
    tab: "#pond-economy-tab",
    host: "#pond-economy-panel > .tools",
    table: "#pond-table",
    filterId: "fish-pond-economy",
    planId: "fish-pond-economy-planning",
    resetId: "fish:pond-economy",
    search: "#pond-search",
    source: "#pond-pack details",
    filterControls: [["#pond-season", "winter"]],
    filterPaths: [
      ...fishFields("pond-economy", ["contentPacks", "search"]),
      ["pondSeason"],
    ],
    planControls: [["#pond-pop", "1"]],
    planPaths: fishFields("pond-economy", ["population"]),
  },
  {
    id: "pond-materials",
    hash: "#/fish/ponds",
    tab: "#pond-materials-tab",
    host: "#pond-materials-panel > .tools",
    table: "#pond-material-table",
    filterId: "fish-pond-materials",
    planId: "fish-pond-materials-planning",
    resetId: "fish:pond-materials",
    search: "#pond-material-search",
    source: "#pond-material-pack details",
    filterControls: [
      ["#pond-material-season", "winter"],
      ["#pond-material-item", "all"],
    ],
    filterPaths: [
      ...fishFields("pond-materials", ["contentPacks", "search", "item"]),
      ["pondSeason"],
    ],
    planControls: [["#pond-material-pop", "1"]],
    planPaths: fishFields("pond-materials", ["pop"]),
  },
  {
    id: "animal-farming",
    hash: "#/animals/farming",
    host: "#animal-toolbar",
    table: "#animal-table",
    filterId: "query",
    planId: "planning",
    resetId: "animals:query",
    search: "#animal-search",
    source: "#farming-source-picker",
    filterControls: [["#house", "Barn"]],
    filterPaths: animalFields("filters", [
      "house",
      "animalSearch",
      "farmingSources",
    ]),
    planControls: [
      ["#days", "7"],
      ["#friendship", "500"],
      ["#hayDays", "3"],
      ["#quality", "0"],
      ["#pigForageDaysPerSeason", "4"],
      ["#truffles", "1"],
      ["#foragingLevel", "5"],
    ],
    planDevice: "#animal-device-picker",
    planPaths: [
      ...animalFields("planning", [
        "days",
        "friendship",
        "hayDays",
        "quality",
        "pigForageDaysPerSeason",
        "truffles",
        "foragingLevel",
      ]),
      ["devices"],
    ],
  },
  {
    id: "animal-products",
    hash: "#/animals/products",
    host: "#animal-toolbar",
    table: "#product-table",
    filterId: "query",
    planId: "planning",
    resetId: "animals:query",
    search: "#product-search",
    source: "#products-source-picker",
    filterControls: [
      ["#house", "Coop"],
      ["#product-quality", "2"],
    ],
    filterPaths: animalFields("filters", [
      "house",
      "productQuality",
      "productSearch",
      "productsSources",
    ]),
    planControls: [],
    planDevice: "#animal-device-picker",
    planPaths: [["devices"]],
  },
  {
    id: "animal-slime",
    hash: "#/animals/slime",
    host: "#animal-slime-toolbar",
    table: "#slime-eggs",
    filterId: "slime-filters",
    planId: "slime-planning",
    resetId: "animals:slime",
    search: "#slime-search",
    source: "#slime-source-picker",
    filterControls: [],
    filterPaths: animalFields("filters", ["slimeSearch", "slimeSources"]),
    planControls: [
      ["#slimes", "9"],
      ["#water", "2"],
      ["#slime-days", "7"],
    ],
    planPaths: animalFields("planning", ["slimes", "water", "slimeDays"]),
  },
];
function expectedReset(current, initial, paths) {
  const expected = clone(current);
  for (const parts of paths) {
    let target = expected;
    let source = initial;
    for (const key of parts.slice(0, -1)) {
      target = target[key];
      source = source[key];
    }
    target[parts.at(-1)] = clone(source[parts.at(-1)]);
  }
  return expected;
}
async function route(page, spec) {
  await page.evaluate((hash) => (location.hash = hash), spec.hash);
  const frame = await settledRoute(page);
  if (spec.tab) {
    await press(frame.locator(spec.tab));
    await paint(frame);
  }
  return frame;
}
async function openGroup(frame, spec, section) {
  return frame.locator(
    spec.host + " > [data-guide-control-group=" + JSON.stringify(section) + "]",
  );
}
async function finish(frame, apply = true) {
  await paint(frame);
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
  assert.equal(await control.count(), 1);
  await reveal(control);
  const tag = await control.evaluate((node) => node.tagName);
  if ((await control.getAttribute("role")) === "combobox") {
    await press(control);
    await press(
      control
        .locator("xpath=..")
        .locator("[data-guide-choice-id=" + JSON.stringify(value) + "]"),
    );
  } else if (tag === "SELECT") {
    await control.selectOption(value);
  } else {
    await control.fill(value);
    await control.blur();
  }
  await paint(frame);
}
async function pickerAction(frame, selector, action) {
  const picker = frame.locator(selector);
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
  await paint(frame);
}
async function mutate(frame, spec, section) {
  await openGroup(frame, spec, section);
  if (section === "filters") {
    await frame.locator(spec.search).fill("__control_group_no_match__");
    for (const [selector, value] of spec.filterControls) {
      await setControl(frame, selector, value);
    }
    await pickerAction(frame, spec.source, "none");
  } else {
    for (const [selector, value] of spec.planControls) {
      await setControl(frame, selector, value);
    }
    if (spec.planDevice) {
      await pickerAction(frame, spec.planDevice, "none");
    }
  }
}
async function inventory(frame, spec) {
  const host = frame.locator(spec.host);
  const actual = await host
    .locator(":scope > [data-guide-control-group]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.guideControlGroup,
        label: node.getAttribute("aria-label"),
        title: node.querySelector(".guide-control-heading strong").textContent,
        reset: node.querySelector(".guide-control-heading button").textContent,
        controls: node.querySelectorAll(
          ".guide-control-body input,.guide-control-body select,.guide-control-body details",
        ).length,
      })),
    );
  assert.deepEqual(
    actual.map((item) => item.id),
    spec.planId ? ["filters", "planning"] : ["filters"],
  );
  for (const item of actual) {
    assert.equal(item.label, item.id === "filters" ? "筛选条件" : "规划参数");
    assert.equal(item.title, item.label);
    assert.equal(item.reset, item.id === "filters" ? "重置" : "恢复默认");
    assert(
      item.controls > 0,
      "Each visible group contains actual relevant controls",
    );
  }
  for (const section of actual) {
    assert(
      await host
        .locator(
          ":scope > [data-guide-control-group=" +
            JSON.stringify(section.id) +
            "]",
        )
        .isVisible(),
    );
  }
  return actual;
}
async function changePresentation(frame, spec) {
  const table = frame.locator(spec.table);
  const header = table.locator('thead th[data-column-id="name"]');
  await press(header.locator("button").first());
  const settings = await openSettings(frame, table);
  const visible = settings.panel
    .locator("[data-guide-column-visible]:checked:not(:disabled)")
    .last();
  assert.equal(await visible.count(), 1);
  const id = await visible.getAttribute("data-guide-column-visible");
  await press(visible);
  await closeSettings(settings);
  await paint(frame);
  return {
    hiddenColumn: id,
  };
}
async function exercise(page, spec) {
  const frame = await route(page, spec);
  const initial = await state(frame);
  const kind = spec.id.startsWith("animal-") ? "animals" : "fish";
  const globalBefore = await globals(page);
  const groups = await inventory(frame, spec);
  const presentation = await changePresentation(frame, spec);
  if (!defaultsByKind.has(kind)) {
    defaultsByKind.set(kind, clone(initial));
  }
  if (spec.id.startsWith("animal-")) {
    assert.equal(initial.schemaVersion, 10);
    assert(!Object.hasOwn(initial.filters, "slimeDays"));
    assert.equal(initial.planning.slimeDays, 28);
  }
  if (spec.planId) {
    const before = await state(frame);
    await mutate(frame, spec, "planning");
    await finish(frame);
    assert.notDeepEqual(
      await state(frame),
      before,
      "Applied planning choices affect the explicit parameters",
    );
  }
  const planned = await state(frame);
  await mutate(frame, spec, "filters");
  await finish(frame);
  const dirty = await state(frame);
  assert.notDeepEqual(dirty, planned);
  async function reset(section) {
    const before = await state(frame);
    const expected = expectedReset(
      before,
      defaultsByKind.get(kind),
      section === "filters" ? spec.filterPaths : spec.planPaths,
    );
    await openGroup(frame, spec, section);
    const button = frame.locator(
      "[data-guide-" +
        (section === "filters" ? "filter" : "plan") +
        "-reset=" +
        JSON.stringify(spec.resetId) +
        "]",
    );
    await press(button);
    await finish(frame);
    assert.deepEqual(
      await state(frame),
      expected,
      section + " reset changes only this view and section field allowlist",
    );
    assert.equal(await stored(frame), JSON.stringify(expected));
    assert.deepEqual(await globals(page), globalBefore);
    return expected;
  }
  const filtered = await reset("filters");
  if (spec.planId) {
    await mutate(frame, spec, "filters");
    await finish(frame);
    await reset("planning");
  }
  const accepted = await state(frame);
  const disk = await stored(frame);
  await route(page, {
    hash: "#/cooking/catalogue",
  });
  const returned = await route(page, spec);
  assert.equal(
    returned,
    frame,
    "Current frame is reused across module navigation",
  );
  assert.deepEqual(await state(returned), accepted);
  assert.equal(await stored(returned), disk);
  assert.deepEqual(await globals(page), globalBefore);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  const restored = await settledRoute(page);
  if (spec.tab) {
    await press(restored.locator(spec.tab));
  }
  assert.deepEqual(
    await state(restored),
    accepted,
    "Reload restores current-version choices",
  );
  assert.equal(await stored(restored), disk);
  assert.deepEqual(await globals(page), globalBefore);
  return {
    groups,
    presentation,
    filterReset: true,
    planningReset: !!spec.planId,
    cache: true,
    reload: true,
    globalUnchanged: true,
    filterPaths: spec.filterPaths,
    planningPaths: spec.planPaths || [],
    protectedStateFields: Object.keys(filtered),
  };
}
async function main() {
  const server = http.createServer((request, response) => {
    if (request.url === "/" || request.url === "/index.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(bytes);
    } else if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  const port = await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
  });
  report.environment.chrome = await browser.version();
  save();
  try {
    for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const device of devices) {
          defaultsByKind = new Map();
          const identity = {
            protocol,
            profile,
            device,
          };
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
              }
            },
            {
              profile,
              packs,
            },
          );
          const page = await context.newPage();
          page.setDefaultTimeout(12000);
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
          try {
            const url =
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + port + "/index.html";
            await page.goto(url + "#/fish/prices", {
              waitUntil: "domcontentloaded",
              timeout: 90000,
            });
            await settledRoute(page);
            assert.equal(
              await page.evaluate(
                () => GuideConditionRuntime.current().events.susan,
              ),
              profile === "modded_susan",
              "The Susan scenario must exercise the effective event setting",
            );
            for (const spec of specs) {
              report.running = {
                ...identity,
                view: spec.id,
              };
              save();
              try {
                const evidence = await exercise(page, spec);
                report.checks.push({
                  ...identity,
                  view: spec.id,
                  status: "passed",
                  evidence,
                });
              } catch (error) {
                report.checks.push({
                  ...identity,
                  view: spec.id,
                  status: "failed",
                  error: error.stack,
                });
                break;
              }
              save();
            }
          } finally {
            await context.close();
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
  report.expected = {
    identities: profiles.length * protocols.length * devices.length,
    checks: profiles.length * protocols.length * devices.length * specs.length,
  };
  report.counts = {
    checks: report.checks.length,
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status !== "passed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status =
    report.counts.checks === report.expected.checks &&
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
      expected: report.expected,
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
