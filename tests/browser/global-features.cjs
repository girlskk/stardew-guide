/* Actual-candidate Windows Chrome checks. No source overlays or user profiles.
 * Required: --candidate --build-root --output --temp --playwright --chrome.
 * Inputs are the same-batch index and six independent HTML reports. This is
 * functional verification; it does not collect or claim performance samples.
 * Optional repeated --case or comma-separated declared IDs runs independent
 * handbook cases only, with isolated contexts and explicit prerequisites.
 */
"use strict";
const { listenHttp } = require("../helpers/listen-http.cjs");
const { selectCropDevices } = require("../helpers/crop-devices.cjs");
const {
  reportHandbookPaths,
  reportPath,
  reportRequestPath,
  reportUrl,
} = require("../helpers/pc-report-path.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const FOCUSED_CASES = Object.freeze({
  "legal-professions": "legal parent and child profession choices",
  "processing-branch":
    "processing consumes the same global farmer and artisan branch",
  "animal-rancher-cracker":
    "animal global rancher book and crackers exclude pigs",
  "shared-numeric":
    "shared numeric conditions validate and update all applicable consumers",
  "shared-devices":
    "crop processing and animal devices share one multi-select interaction",
  "coal-repricing":
    "global coal reprices crop routes chains and aging and excludes loss recommendations",
  "pond-id-sale-effects":
    "pond artifact gem metal and syrup sale effects are applied from stable IDs",
  "pond-rancher-eligibility":
    "Rancher applies to actual pond cloth wool and eggs while excluding Cornucopia butter",
  "pond-fish-professions":
    "pond fish rewards use Fisher or Angler and Trapper has no sale bonus",
  "site-global-details":
    "fishing sites consume professions events and keep detail filters",
  "document-back-navigation":
    "full document back navigation restores professions events summaries and calculations",
  "condition-write-failure":
    "write failure is visible and current calculation uses memory conditions",
  "help-lifecycle":
    "final help bindings ignore inactive and disposed retained controls",
});
const HANDBOOK_CHECKS = Object.freeze([
  "fresh defaults ignore old settings",
  "shared top panel exists across crops fish and animals",
  "declared crop processing fish and animal navigation views omit " +
    "duplicate headings counts and per-page help entries",
  "data-info navigation retains searchable topics and useful empty-result feedback",
  "legal parent and child profession choices",
  "crop farmer and agriculturist affect harvests costs and processing quantity",
  "processing consumes the same global farmer and artisan branch",
  "fish sale and smoked prices update from global professions",
  "fish filters sort and coal settings remain usable",
  "pond economy materials and details use one cracker setting",
  "animal global rancher book and crackers exclude pigs",
  "shared numeric conditions validate and update all applicable consumers",
  "crop processing and animal devices share one multi-select interaction",
  "cached frames refuse old late and conflicting condition messages",
  "global conditions persist across seasons Mods Susan partial content cache and refresh",
  "global coal reprices crop routes chains and aging and excludes loss recommendations",
  "pond artifact gem metal and syrup sale effects are applied from stable IDs",
  "Rancher applies to actual pond cloth wool and eggs while excluding Cornucopia butter",
  "pond fish rewards use Fisher or Angler and Trapper has no sale bonus",
  "fishing sites consume professions events and keep detail filters",
  "full document back navigation restores professions events summaries and calculations",
  "write failure is visible and current calculation uses memory conditions",
  "final help bindings ignore inactive and disposed retained controls",
]);
const args = {};
const requestedCases = [];
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--"));
  assert(process.argv[i + 1] && !process.argv[i + 1].startsWith("--"));
  const key = process.argv[i].slice(2);
  const value = process.argv[i + 1];
  if (key === "case") {
    requestedCases.push(...value.split(",").map((id) => id.trim()));
  } else {
    args[key] = value;
  }
}
for (const id of requestedCases) {
  assert(
    Object.hasOwn(FOCUSED_CASES, id),
    "Unknown --case ID " +
      JSON.stringify(id) +
      "; declared IDs: " +
      Object.keys(FOCUSED_CASES).join(", "),
  );
}
const selectedCases = [...new Set(requestedCases)];
assert(
  !args["resume-from"] || !selectedCases.length,
  "Suite continuation and exact independent case selection are separate modes",
);
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " is required");
}
const candidate = path.resolve(args.candidate);
const buildRoot = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const source = bytes.toString("utf8");
const payload = JSON.parse(
  source.match(
    /<script id="app-payload" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const profiles = payload.profiles;
const packs = profiles.modded.contentPacks.map((pack) => pack.id);
const reportFiles = [
  "星露谷Mod收益全表.html",
  "星露谷四季加工优先级.html",
  "星露谷Mod鱼类价格.html",
];
if (!selectedCases.length) {
  for (const profile of ["vanilla", "modded"]) {
    for (const file of reportFiles) {
      assert(fs.statSync(reportPath(buildRoot, profile, file)).isFile());
    }
  }
}
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const scope = args.scope || "all";
assert(["all", "handbook", "standalone"].includes(scope));
assert(
  !selectedCases.length || scope !== "standalone",
  "--case is an independent handbook selection, incompatible with --scope standalone",
);
const { chromium } = require(path.resolve(args.playwright));
const stateKey = "stardew-guide-conditions-v1";
const environmentKey = "stardew-guide-environment-v3";
const report = {
  schemaVersion: 1,
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    modifiedAt: fs.statSync(candidate).mtime.toISOString(),
    buildRoot,
  },
  environment: {
    platform: process.platform,
    os: os.release(),
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    viewport: { width: 1920, height: 1080 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodology: {
    consumer: "actual generated index and standalone files; no source overlays",
    browserState:
      "new isolated contexts; old-key fixtures only in explicitly named checks",
    performance: "not sampled",
    scope,
    continueAfterFailure: args["continue-on-failure"] === "true",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  screenshots: [],
};
report.preparations = [];
const checkIdentity = (value) =>
  JSON.stringify(
    ["protocol", "scope", "profile", "file", "caseId", "name"].map(
      (key) => value[key] ?? null,
    ),
  );
if (args["resume-from"]) {
  const filename = path.resolve(args["resume-from"]);
  const prior = JSON.parse(fs.readFileSync(filename, "utf8"));
  assert.deepEqual(
    prior.artifact,
    report.artifact,
    "Continuation requires the exact same candidate and report inputs",
  );
  assert.equal(prior.pageErrors.length, 0);
  assert.equal(prior.failedRequests.length, 0);
  assert(
    prior.consoleErrors.every(
      (value) =>
        value.scope === "startup-context" &&
        value.text.startsWith(
          "Guide page startup failed TypeError: Invalid current page context\n",
        ) &&
        value.text.includes("about:srcdoc:"),
    ),
    "No unexpected prior console failure can be reused",
  );
  report.priorExecution = {
    path: filename,
    startedAt: prior.startedAt,
    finishedAt: prior.finishedAt,
    counts: prior.counts,
    failures: prior.checks.filter((value) => value.status === "failed"),
    consoleErrors: prior.consoleErrors,
    reason:
      "Preserve prior identities; maintain current geometry/column contracts " +
      "and classify only the deliberate startup fault. Startup checks rerun; " +
      "prior handbook actions execute only as necessary sequential " +
      "preparation.",
  };
  report.checks = prior.checks
    .filter(
      (value) => value.status === "passed" && value.scope !== "startup-context",
    )
    .map((value) => ({
      ...value,
      executionOrigin: "reused-prior-pass",
      sourceReport: filename,
    }));
}
function reuseContext(identity) {
  return report.checks.some(
    (value) =>
      value.executionOrigin === "reused-prior-pass" &&
      Object.entries(identity).every(([key, field]) => value[key] === field),
  );
}
report.selection = {
  mode: selectedCases.length ? "exact-cases" : "suite",
  requestedIds: requestedCases,
  caseIds: selectedCases,
  cases: selectedCases.map((id) => ({ id, name: FOCUSED_CASES[id] })),
  declaredCases: FOCUSED_CASES,
  protocols: ["file", "http"],
  isolation: selectedCases.length
    ? "one new context per selected case and protocol"
    : "existing suite contexts",
  excludedCasesCountAsPassed: false,
};
function coverage() {
  const expected = [];
  for (const protocol of ["file", "http"]) {
    if (selectedCases.length) {
      for (const caseId of selectedCases) {
        expected.push({
          protocol,
          scope: "handbook",
          caseId,
          name: FOCUSED_CASES[caseId],
        });
      }
      continue;
    }
    if (scope !== "standalone") {
      expected.push({
        protocol,
        scope: "startup-context",
        name: "invalid startup context fails visibly; late ready is rejected and retry creates a fresh current frame",
      });
      for (const name of HANDBOOK_CHECKS) {
        if (
          scope === "all" ||
          name !== FOCUSED_CASES["document-back-navigation"]
        ) {
          expected.push({ protocol, scope: "handbook", name });
        }
      }
      expected.push({
        protocol,
        scope: "damaged-storage",
        name: "damaged current storage starts with valid empty conditions",
      });
      if (scope === "all") {
        expected.push({
          protocol,
          scope: "readonly-storage",
          name: "read-only storage does not block reading valid current conditions",
        });
      }
    }
    if (scope !== "handbook") {
      for (const profile of ["vanilla", "modded"]) {
        for (const file of reportFiles) {
          expected.push({
            protocol,
            scope: "standalone",
            profile,
            file,
            name: "independent report uses shared controls and omits redundant displays",
          });
        }
      }
      expected.push({
        protocol,
        scope: "standalone-susan",
        name: "Susan condition recomputes in the same report and preserves legal current choices on reload",
      });
    }
  }
  const keys = expected.map(checkIdentity);
  const actual = report.checks.map(checkIdentity);
  const wanted = new Set(keys);
  const seen = new Set(actual);
  const missing = expected.filter((value) => !seen.has(checkIdentity(value)));
  const unexpected = report.checks.filter(
    (value) => !wanted.has(checkIdentity(value)),
  );
  const duplicates = [...seen].filter(
    (key) => actual.filter((value) => value === key).length !== 1,
  );
  return {
    expected: keys.length,
    actual: actual.length,
    missing,
    unexpected,
    duplicates,
    complete:
      missing.length === 0 &&
      unexpected.length === 0 &&
      duplicates.length === 0,
  };
}
const save = () => {
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.coverage = coverage();
  report.status = report.fatalError
    ? "failed"
    : report.finishedAt
      ? report.counts.failed ||
        report.counts.pageErrors ||
        report.counts.consoleErrors ||
        report.counts.failedRequests ||
        !report.coverage.complete
        ? "failed"
        : "passed"
      : "running";
  report.execution = {
    reusedPasses: report.checks.filter(
      (value) => value.executionOrigin === "reused-prior-pass",
    ).length,
    newPassed: report.checks.filter(
      (value) =>
        value.status === "passed" &&
        value.executionOrigin !== "reused-prior-pass",
    ).length,
    newFailed: report.checks.filter((value) => value.status === "failed")
      .length,
    necessaryPreparations: report.preparations.length,
  };
  fs.writeFileSync(
    path.join(output, "chrome-global-features.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
};
const near = (actual, expected) =>
  assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
async function bootstrapRejection(browser, url, protocol) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  const identity = { protocol, scope: "startup-context" };
  const expectedErrors = [];
  const expectedConsoleErrors = [];
  let failedDocument = true;
  // A deliberate host-attribute fault leaves actual packaged scripts and HTML
  // unchanged. Only errors from this single deliberately rejected srcdoc are
  // negative evidence; the restored document and top shell still require zero.
  page.on("pageerror", (error) => {
    if (failedDocument && error.stack?.includes("about:srcdoc")) {
      expectedErrors.push(error.message);
    } else {
      report.pageErrors.push({ ...identity, error: error.message });
    }
  });
  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    const text = message.text();
    if (
      failedDocument &&
      text.startsWith(
        "Guide page startup failed TypeError: Invalid current page context\n",
      ) &&
      text.includes("about:srcdoc:")
    ) {
      expectedConsoleErrors.push(text);
    } else {
      report.consoleErrors.push({ ...identity, text });
    }
  });
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText;
    if (error !== "net::ERR_ABORTED") {
      report.failedRequests.push({ ...identity, url: request.url(), error });
    }
  });
  await context.addInitScript(() => {
    if (window !== top) {
      return;
    }
    const set = HTMLIFrameElement.prototype.setAttribute;
    let injected = false;
    HTMLIFrameElement.prototype.setAttribute = function (name, value) {
      if (name === "data-guide-page-context" && !injected) {
        injected = true;
        window.__rejectedContextFrame = this;
        return set.call(this, name, '{"schemaVersion":2,"contentPacks":null}');
      }
      return set.call(this, name, value);
    };
  });
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await check(
      page,
      identity,
      "invalid startup context fails visibly; late ready is rejected and retry creates a fresh current frame",
      async () => {
        await page
          .locator("#app-load-retry")
          .waitFor({ state: "visible", timeout: 60000 });
        assert.equal(
          await page.locator("#app-loading-message").textContent(),
          "页面加载失败，请重试。",
        );
        assert.equal(
          await page.locator("#app-content iframe:not([hidden])").count(),
          0,
          "A failed startup cannot display an all-content page",
        );
        // Send from the real registered child window rather than the top window.
        const failed = await page
          .locator("#app-content iframe")
          .elementHandle();
        const child = await failed.contentFrame();
        await child.waitForFunction(() => document.readyState === "complete");
        await child.evaluate(() =>
          parent.postMessage(
            { type: "stardew-ready", protocolVersion: 1, kind: "planting" },
            "*",
          ),
        );
        await page.evaluate(
          () => new Promise((resolve) => setTimeout(resolve, 0)),
        );
        assert(await page.locator("#app-load-retry").isVisible());
        assert.equal(
          await page.locator("#app-content iframe:not([hidden])").count(),
          0,
        );
        failedDocument = false;
        await page.locator("#app-load-retry").click();
        const restored = await framesSettled(page);
        assert.equal(
          await page.evaluate(() => window.__rejectedContextFrame.isConnected),
          false,
          "Retry disposes the rejected document",
        );
        assert.deepEqual(
          await page
            .locator("#app-content iframe:not([hidden])")
            .evaluate((frame) =>
              JSON.parse(frame.getAttribute("data-guide-page-context")),
            ),
          { schemaVersion: 1, contentPacks: null },
        );
        assert.equal(
          await restored.evaluate(() => window.GUIDE_CONTENT_PACKS),
          null,
        );
        await globalAgreement(page, restored);
        assert(
          expectedErrors.includes("Invalid current page context"),
          "The deliberately injected startup failure is observed",
        );
        assert.equal(
          expectedConsoleErrors.length,
          1,
          "Exactly one matching deliberately failed srcdoc startup console error is observed",
        );
        await failed.dispose();
        return {
          invalidVersionRejected: true,
          failedFrameHidden: true,
          lateReadyRejected: true,
          retryCreatesNewFrame: true,
          currentContextRestored: true,
          expectedPageErrors: expectedErrors,
          expectedConsoleErrors,
        };
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function framesSettled(page) {
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      return (
        frame &&
        document.getElementById("app-loading")?.hidden &&
        frame.contentWindow?.GuideConditionRuntime &&
        frame.contentDocument?.documentElement?.dataset.appKind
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
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return framesSettled(page);
}
const snapshot = (page) =>
  page.evaluate(() => window.GuideConditionRuntime.selection());
async function globalAgreement(page, frame) {
  const shell = await page.evaluate(() =>
    window.GuideConditionRuntime.current(),
  );
  const child = await frame.evaluate(() =>
    window.GuideConditionRuntime.current(),
  );
  assert.deepEqual(child, shell);
  return shell;
}
async function synchronized(page) {
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      return (
        !document.getElementById("app-content") ||
        (frame &&
          document.getElementById("app-loading")?.hidden &&
          frame.contentWindow?.GuideConditionRuntime &&
          JSON.stringify(
            frame.contentWindow.GuideConditionRuntime.current(),
          ) === JSON.stringify(window.GuideConditionRuntime.current()))
      );
    },
    null,
    { timeout: 60000 },
  );
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function profession(page, skill, parent, child = "") {
  const picker = page.locator("#app-profession-picker");
  if (!(await picker.evaluate((e) => e.open))) {
    await picker.locator("summary").click();
  }
  await picker
    .locator(`[data-skill="${skill}"][data-tier="5"]`)
    .selectOption(parent);
  if (parent) {
    await picker
      .locator(`[data-skill="${skill}"][data-tier="10"]`)
      .selectOption(child);
  }
  await page.keyboard.press("Escape");
  await synchronized(page);
}
async function event(page, id, checked) {
  const picker = page.locator("#app-event-picker");
  if (!(await picker.evaluate((e) => e.open))) {
    await picker.locator("summary").click();
  }
  await picker.locator(`[data-guide-event="${id}"]`).setChecked(checked);
  await page.keyboard.press("Escape");
  await synchronized(page);
}
async function assumption(page, id, value) {
  const picker = page.locator("#app-assumption-picker");
  if (!(await picker.evaluate((e) => e.open))) {
    await picker.locator("summary").click();
  }
  await picker.locator(`[data-guide-assumption="${id}"]`).fill(String(value));
  await picker.locator(`[data-guide-assumption="${id}"]`).press("Tab");
  await page.keyboard.press("Escape");
  await synchronized(page);
}
async function animalControl(frame, id, action) {
  const node = frame.locator("#" + id);
  const picker = await node.evaluate((node) => node.closest("details")?.id);
  if (picker && !(await node.isVisible())) {
    await frame.locator("#" + picker + " > summary").click();
  }
  await action(node);
  if (picker) {
    await node.press("Escape");
  }
}
async function commit(frame, id, value) {
  await animalControl(frame, id, async (node) => {
    await node.fill(String(value));
    await node.press("Tab");
  });
}
const rawNumber = (value, label) => {
  assert.equal(typeof value, "string", label + " explicit raw value");
  assert(value.trim() !== "", label + " nonempty raw value");
  const result = Number(value);
  assert(Number.isFinite(result), label + " finite raw value");
  return result;
};
async function findRow(frame, selector) {
  const row = frame.locator(selector);
  if (await row.count()) {
    return row;
  }
  const host = frame.locator(selector.split(" ")[0]);
  await host.waitFor({ state: "attached" });
  const tableId = await host.evaluate(
    (node) =>
      (node.tagName === "TABLE" ? node : node.querySelector("table"))?.id,
  );
  assert(tableId, "Explicit table host for " + selector);
  const pager = frame.locator(
    '[data-guide-table-pagination="' + tableId + '"]',
  );
  if (await pager.count()) {
    const input = pager.locator("input[type=number]");
    const pages = rawNumber(
      await input.getAttribute("max"),
      "Pagination maximum",
    );
    assert(Number.isSafeInteger(pages) && pages > 0);
    if (await pager.isVisible()) {
      await input.fill("1");
      await input.press("Enter");
    }
    for (let page = 1; page <= pages; page++) {
      if (await row.count()) {
        return row;
      }
      if (page < pages) {
        await pager
          .getByRole("button", { name: "下一页", exact: true })
          .click();
      }
    }
  }
  assert.fail(
    "Native record not present in complete current query: " + selector,
  );
}
async function field(frame, row, selector, attribute = "data-value") {
  await findRow(frame, row);
  return rawNumber(
    await frame
      .locator(row + " " + selector)
      .first()
      .getAttribute(attribute),
    row + " " + selector,
  );
}
// Chrome may restore the document without a usable Playwright child Frame map.
// Use its live owner DOM and the same visible pagination controls, never models.
async function restoredField(
  page,
  tableId,
  rowSelector,
  valueSelector,
  attribute,
) {
  const value = await page.evaluate(
    async ({ tableId, rowSelector, valueSelector, attribute }) => {
      const doc = document.querySelector(
        "#app-content iframe:not([hidden])",
      ).contentDocument;
      const win = doc.defaultView;
      const settle = () =>
        new Promise((resolve) =>
          win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)),
        );
      const read = () =>
        doc
          .querySelector(rowSelector)
          ?.querySelector(valueSelector)
          ?.getAttribute(attribute);
      if (doc.querySelector(rowSelector)) {
        return read();
      }
      const pager = doc.querySelector(
        '[data-guide-table-pagination="' + tableId + '"]',
      );
      const input = pager?.querySelector("input[type=number]");
      const pages = Number(input?.max);
      if (!Number.isSafeInteger(pages) || pages < 1) {
        throw Error("Expected current pager " + tableId);
      }
      if (!pager.hidden) {
        input.value = "1";
        input.dispatchEvent(
          new win.KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true,
            cancelable: true,
          }),
        );
        await settle();
      }
      for (let current = 1; current <= pages; current++) {
        if (doc.querySelector(rowSelector)) {
          return read();
        }
        if (current < pages) {
          const next = [...pager.querySelectorAll("button")].find(
            (button) => button.textContent === "下一页",
          );
          if (!next || next.disabled) {
            throw Error("Cannot advance current pager " + tableId);
          }
          next.click();
          await settle();
        }
      }
      throw Error(
        "Native record missing after BFCache restore: " + rowSelector,
      );
    },
    { tableId, rowSelector, valueSelector, attribute },
  );
  return rawNumber(value, "Restored " + rowSelector + " " + valueSelector);
}
async function animalField(frame, id, key) {
  return field(
    frame,
    `#animal-table tr[data-record-id="${id}"]`,
    `[data-animal-field="${key}"]`,
    "data-sort-value",
  );
}
async function cropField(frame, key) {
  return frame
    .locator(
      `#season-spring .season-list tr[data-plant-id="472"] td[data-column-id="${key}"]`,
    )
    .getAttribute("data-sort-value");
}
async function smokingState(frame, id, quality = 0) {
  const result = await frame.evaluate(
    ({ id, quality }) => {
      const page = window.GuideFishPage;
      const row = page
        .application()
        .smoking(page.preferences(), page.conditions())
        .find((row) => row.id === id && row.quality === quality);
      if (!row) {
        throw Error("Expected native smoked fish result");
      }
      return {
        id: row.id,
        quality: row.quality,
        raw: row.raw,
        smoked: row.smoked,
        net: row.net,
        gain: row.gain,
        coal: window.GuideConditionRuntime.current().assumptions.coalPrice,
      };
    },
    { id, quality },
  );
  const selector =
    '#smoking tr[data-fish-id="' + id + '"][data-quality="' + quality + '"]';
  for (const key of ["raw", "smoked", "gain"]) {
    near(await field(frame, selector, '[data-key="' + key + '"]'), result[key]);
  }
  near(result.net, result.smoked - result.coal);
  near(result.gain, result.net - result.raw);
  return result;
}
// Establish the visible compare view and find a native record through the real
// pager. Sorting and condition changes may return the table to its first page.
async function processingRecipe(frame, plantingId, itemId, machineId) {
  const section = frame.locator("#priority-spring");
  const compare = section.locator('[data-processing-view="compare"]');
  if ((await compare.getAttribute("aria-pressed")) !== "true") {
    await compare.click();
  }
  const table = section.locator(".processing-matrix");
  await table.waitFor({ state: "visible" });
  const tableId = await table.getAttribute("id");
  const settings = frame.locator(
    '[data-guide-table-settings="' + tableId + '"]',
  );
  await settings.click();
  const panel = frame.locator("#" + tableId + "-settings-panel");
  await panel
    .locator("[data-guide-column-visible=" + JSON.stringify(machineId) + "]")
    .check();
  await frame.locator("body").press("Escape");
  const row = await findRow(
    frame,
    "#" +
      tableId +
      " tbody tr[data-planting-id=" +
      JSON.stringify(plantingId) +
      "][data-item-id=" +
      JSON.stringify(itemId) +
      "]",
  );
  assert.equal(
    await row.count(),
    1,
    "Native processing ingredient has one matrix row",
  );
  const recipe = row
    .locator(
      "td[data-machine=" +
        JSON.stringify(machineId) +
        "] .processing-matrix-recipe",
    )
    .first();
  await recipe.waitFor({ state: "visible" });
  return recipe;
}
async function processingPrice(recipe) {
  const values = {};
  for (const [key, attribute] of [
    ["sale", "data-sale"],
    ["auxiliary", "data-auxiliary-cost"],
    ["gain", "data-gain"],
  ]) {
    const value = await recipe.getAttribute(attribute);
    values[key] = rawNumber(value, "Current processing recipe " + attribute);
  }
  const raw = rawNumber(
    await recipe.evaluate(
      (node) =>
        node.closest("tr").querySelector('td[data-device="raw"]').dataset
          .sortValue,
    ),
    "Processing raw price",
  );
  const net = values.sale - values.auxiliary;
  near(values.gain, net - raw);
  return { ...values, raw, net };
}
async function check(page, identity, name, action) {
  if (identity.caseId && FOCUSED_CASES[identity.caseId] !== name) {
    return;
  }
  const key = checkIdentity({ ...identity, name });
  const reused = report.checks.find(
    (value) =>
      checkIdentity(value) === key &&
      value.executionOrigin === "reused-prior-pass",
  );
  try {
    const prerequisites = identity.caseId
      ? await prepareFocusedCase(page, identity.caseId)
      : undefined;
    const evidence = await action();
    if (reused) {
      report.preparations.push({
        ...identity,
        name,
        status: "prepared",
        purpose:
          "Establish sequential state for not-yet-accepted cases; prior passing identity is retained",
      });
      console.log("PREPARE " + identity.protocol + " " + name);
    } else {
      report.checks.push({
        ...identity,
        name,
        status: "passed",
        ...(prerequisites ? { prerequisites } : {}),
        evidence,
      });
      console.log("PASS " + identity.protocol + " " + name);
    }
  } catch (error) {
    if (reused) {
      report.checks = report.checks.filter((value) => value !== reused);
    }
    console.error(
      "FAIL " + identity.protocol + " " + name + ": " + error.message,
    );
    report.checks.push({
      ...identity,
      name,
      status: "failed",
      error: error.stack,
    });
    const file =
      identity.protocol + "-" + report.checks.length + "-failure.png";
    await page
      .screenshot({ path: path.join(output, file) })
      .then(() =>
        report.screenshots.push({
          ...identity,
          file,
          visualInspection: "pending",
        }),
      )
      .catch(() => {});
    save();
    if (args["continue-on-failure"] !== "true") {
      throw error;
    }
    return false;
  }
  save();
}
function observe(page, identity) {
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
async function allMods(page, selected = packs) {
  await page.locator("#app-mod-summary").click();
  await page.locator("#app-mod-none").click();
  for (const id of selected) {
    await page.locator(`[data-content-pack="${id}"]`).check();
  }
  if (await page.locator("#app-mod-apply").isEnabled()) {
    await page.locator("#app-mod-apply").click();
  } else {
    await page.keyboard.press("Escape");
  }
  const frame = await framesSettled(page);
  const expectedSummary = !selected.length
    ? "纯原版"
    : selected.length === packs.length
      ? "原版＋全部 Mod"
      : "原版＋" + selected.length + " 个 Mod";
  assert.equal(
    await page.locator("#app-mod-summary").textContent(),
    expectedSummary,
  );
  const currentContext = await page
    .locator("#app-content iframe:not([hidden])")
    .evaluate((node) =>
      JSON.parse(node.getAttribute("data-guide-page-context")),
    );
  assert.equal(currentContext.schemaVersion, 1);
  assert.deepEqual(
    currentContext.contentPacks,
    selected.length && selected.length < packs.length ? selected : null,
  );
  assert.deepEqual(
    new Set(
      await page
        .locator("[data-content-pack]:checked")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.contentPack)),
    ),
    new Set(selected),
  );
  return frame;
}
async function pondReward(page, fishId, itemId, expected) {
  const frame = await route(page, "#/fish/ponds");
  await frame.locator("#pond-economy-tab").click();
  await frame.locator("#pond-search").fill("");
  await findRow(frame, `#pond-table tr[data-fish-id="${fishId}"]`);
  await frame
    .locator(`#pond-table tr[data-fish-id="${fishId}"] button`)
    .click();
  assert(
    await frame.locator("#pond-dialog").isVisible(),
    "fish-pond dialog is visible after opening",
  );
  near(
    await field(
      frame,
      `#pond-detail tr[data-reward-id="${itemId}"]`,
      '[data-key="salePrice"]',
    ),
    expected,
  );
  await frame
    .locator("#pond-dialog")
    .getByRole("button", { name: "关闭鱼塘详情", exact: true })
    .click();
  assert.equal(await frame.locator("#pond-dialog").isVisible(), false);
  return { fishId, itemId, sale: expected };
}
async function presentationState(subject) {
  return subject.evaluate(() => {
    const selectors = [
      "#app-counts",
      "#season-guide",
      "#count",
      "#smoke-count",
      "#pond-count",
      "#pond-material-count",
      "#pond-save",
      "#site-count",
      "#site-conditions-summary",
      "#animal-count",
      "#product-count",
      "#habitat-count",
      ".guide-help-entry",
      ".guide-help-count",
      ".planting-row-count",
      ".priority-count",
      ".processing-comparison-count",
      ".table-toolbar-count",
      ".pond-card",
      ".pond-purpose",
      "[data-help-target]",
      "[data-help-domain]",
      'body > header > p:not([role="status"])',
    ];
    return {
      retired: selectors.map((selector) => ({
        selector,
        count: document.querySelectorAll(selector).length,
      })),
      sectionHeadings: [
        ...document.querySelectorAll(
          "main > section > h2,.season-transition > h3",
        ),
      ].map((node) => ({
        tag: node.tagName,
        parent: node.parentElement.id || node.parentElement.className,
        text: node.textContent,
      })),
      tables: document.querySelectorAll("table").length,
    };
  });
}
async function assertPresentation(subject) {
  const state = await presentationState(subject);
  assert.deepEqual(
    state.retired.filter((item) => item.count),
    [],
    "retired presentation nodes must be physically absent",
  );
  assert.deepEqual(
    state.sectionHeadings,
    [],
    "redundant section headings must not be produced",
  );
  return { retiredElements: 0, redundantHeadings: 0, tables: state.tables };
}
async function emptyFilter(frame, input, rows, status) {
  await frame.locator(input).fill("");
  const before = await frame.locator(rows).count();
  assert(before > 0, input + " default rows");
  await frame.locator(input).fill("__no_presentation_result__");
  assert.equal(
    await frame.locator(rows).count(),
    0,
    input + " no matching rows",
  );
  assert(
    await frame.locator(status).isVisible(),
    input + " useful empty-result feedback",
  );
  assert(
    (await frame.locator(status).textContent()).trim(),
    input + " feedback has meaning",
  );
  await frame.locator(input).fill("");
  assert.equal(
    await frame.locator(rows).count(),
    before,
    input + " filter restores all prior rows",
  );
  return { input, emptyFeedback: status, restoredRows: before };
}
async function prepareFocusedCase(page, caseId) {
  const vanilla = [
    "processing-branch",
    "animal-rancher-cracker",
    "shared-numeric",
    "shared-devices",
  ].includes(caseId);
  const expectedPacks = vanilla ? [] : packs;
  await allMods(page, expectedPacks);
  const baseline = {
    schemaVersion: 1,
    professions: Object.fromEntries(
      ["farming", "foraging", "fishing", "mining", "combat"].map((skill) => [
        skill,
        { level5: null, level10: null },
      ]),
    ),
    events: {
      bearKnowledge: false,
      susan: false,
      rivera: false,
      artifactGuide: false,
      goldenCracker: false,
      fishingEvents: [],
    },
    assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
  };
  await page.evaluate(
    (value) => window.GuideConditionRuntime.update(value),
    baseline,
  );
  await synchronized(page);
  await framesSettled(page);
  const state = await snapshot(page);
  assert.deepEqual(state.professions, baseline.professions);
  assert.deepEqual(state.events, baseline.events);
  assert.deepEqual(state.assumptions, baseline.assumptions);
  const selected = await page.evaluate((key) => {
    const saved = localStorage.getItem(key);
    return saved === null ? [] : JSON.parse(saved).contentPacks;
  }, environmentKey);
  assert.deepEqual(new Set(selected), new Set(expectedPacks));
  if (caseId === "site-global-details") {
    await profession(page, "fishing", "6", "8");
  }
  return {
    scenario: vanilla ? "vanilla" : "modded",
    contentPacks: [...expectedPacks],
    globalBaseline: baseline,
    fishingBeforeDetail:
      caseId === "site-global-details"
        ? { level5: "6", level10: "8" }
        : undefined,
    domainPreferences: "fresh isolated context defaults",
  };
}
async function handbook(browser, url, protocol, awayUrl, caseId = null) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  if (!caseId) {
    await context.addInitScript(() => {
      if (window !== top) {
        return;
      }
      const marker = "global-feature-old-fixture";
      if (sessionStorage.getItem(marker)) {
        return;
      }
      sessionStorage.setItem(marker, "1");
      localStorage.setItem(
        "stardew-guide-environment-v2",
        JSON.stringify({
          environment: "modded",
          profession: "artisan",
          contentPacks: ["SVE"],
          events: { susan: true, bearKnowledge: true },
        }),
      );
      localStorage.setItem(
        "stardew-animal-controls-v2-vanilla",
        JSON.stringify({
          rancher: true,
          artisan: true,
          cracker: true,
          artifact: true,
          days: 7,
          hayPrice: 99,
          coal: 1,
          luck: 0.1,
        }),
      );
      localStorage.setItem(
        "stardew-fish-user-raw-v1-vanilla",
        JSON.stringify({ profession: "2" }),
      );
    });
  }
  if (!caseId) {
    await context.addInitScript(() => {
      if (window === top) {
        localStorage.setItem(
          "stardew-fish-domain-coal-v2",
          JSON.stringify({ mode: "custom", cost: 1, custom: "1" }),
        );
      }
    });
  }
  const page = await context.newPage();
  const identity = {
    protocol,
    scope: "handbook",
    ...(caseId ? { caseId } : {}),
  };
  page.setDefaultTimeout(20000);
  observe(page, identity);
  try {
    await page.goto(url + "#/crops/planting/spring", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    let frame = await framesSettled(page);
    await check(
      page,
      identity,
      "fresh defaults ignore old settings",
      async () => {
        const value = await snapshot(page);
        assert.deepEqual(value.assumptions, {
          coalPrice: 250,
          hayPrice: 50,
          dailyLuck: 0,
        });
        for (const profession of Object.values(value.professions)) {
          assert.deepEqual(profession, { level5: null, level10: null });
        }
        for (const [key, active] of Object.entries(value.events)) {
          key === "fishingEvents"
            ? assert.deepEqual(active, [])
            : assert.equal(active, false);
        }
        assert(
          (
            await page
              .locator("#app-content iframe:not([hidden])")
              .getAttribute("id")
          ).includes("vanilla"),
        );
        assert.equal(
          await frame
            .locator("#season-spring .planting-start-day:visible")
            .first()
            .inputValue(),
          "1",
        );
        assert.equal(await page.locator("#app-settings-import").count(), 0);
        return { conditions: value, oldStateMigrated: false };
      },
    );
    await check(
      page,
      identity,
      "shared top panel exists across crops fish and animals",
      async () => {
        const positions = [];
        for (const hash of [
          "#/crops/planting/spring",
          "#/fish/prices",
          "#/animals/farming",
        ]) {
          frame = await route(page, hash);
          for (const id of [
            "app-profession-picker",
            "app-event-picker",
            "app-assumption-picker",
          ]) {
            assert(await page.locator("#" + id).isVisible());
            assert.equal(await frame.locator("#" + id).count(), 0);
          }
          positions.push({
            hash,
            profession: (
              await page.locator("#app-profession-picker").boundingBox()
            ).y,
            content: (await page.locator("#app-content").boundingBox()).y,
          });
          await globalAgreement(page, frame);
        }
        assert(
          positions.every((position) => position.profession < position.content),
        );
        return positions;
      },
    );
    await check(
      page,
      identity,
      "declared crop processing fish and animal navigation views omit " +
        "duplicate headings counts and per-page help entries",
      async () => {
        const evidence = { shell: await assertPresentation(page), routes: [] };
        const seasons = ["spring", "summer", "fall", "winter", "all"];
        const routes = [
          ...["planting", "processing", "woody"].flatMap((view) =>
            seasons.map(
              (season) =>
                (view === "processing"
                  ? "#/processing/crops/"
                  : "#/crops/" + view + "/") + season,
            ),
          ),
          ...["year", "honey", "aging"].map((view) =>
            view === "processing"
              ? "#/processing/crops/spring"
              : "#/crops/" + view + "/spring",
          ),
          ...["prices", "sites", "smoking", "ponds"].map(
            (view) => "#/fish/" + view,
          ),
          ...["farming", "products", "slime"].map((view) =>
            view === "products" ? "#/animals/products" : "#/animals/" + view,
          ),
        ];
        for (const hash of routes) {
          frame = await route(page, hash);
          evidence.routes.push({ hash, ...(await assertPresentation(frame)) });
          assert(await frame.locator("main").isVisible());
          assert(
            (await frame
              .locator("main > section:visible table:visible")
              .count()) > 0,
            hash + " retains its usable table",
          );
        }
        frame = await route(page, "#/crops/planting/spring");
        await frame
          .locator('#season-spring button[data-panel="transition"]')
          .click();
        assert(
          await frame.locator("#season-spring .transition-table").isVisible(),
        );
        evidence.transition = await assertPresentation(frame);
        await frame.locator('#season-spring button[data-panel="all"]').click();
        frame = await route(page, "#/fish/ponds");
        await frame.locator("#pond-materials-tab").click();
        assert(await frame.locator("#pond-material-table").isVisible());
        evidence.pondMaterials = await assertPresentation(frame);
        await frame.locator("#pond-economy-tab").click();
        frame = await route(page, "#/crops/planting/spring");
        await frame
          .locator('#season-spring button[data-panel="transition"]')
          .click();
        assert(
          await frame.locator("#season-spring .transition-table").isVisible(),
        );
        await page.locator("#app-profession-picker").evaluate((node) => {
          node.open = false;
        });
        await page.locator("#app-event-picker").evaluate((node) => {
          node.open = false;
        });
        const file = protocol + "-crops-simplified.png";
        await page.screenshot({ path: path.join(output, file) });
        report.screenshots.push({
          protocol,
          file,
          visualInspection: "pending",
          route: "#/crops/planting/spring",
          panel: "transition",
          purpose:
            "Compare simplified planting/transition view with the user screenshot",
        });
        evidence.visualScreenshot = file;
        await frame.locator('#season-spring button[data-panel="all"]').click();
        return evidence;
      },
    );
    await check(
      page,
      identity,
      "data-info navigation retains searchable topics and useful empty-result feedback",
      async () => {
        const help = [];
        const filters = [];
        for (const [domain, view, topic] of [
          ["crops", "planting", "planting"],
          ["fish", "prices", "prices"],
          ["animals", "farming", "farming"],
        ]) {
          frame = await route(page, "#/" + domain + "/" + view + "/spring");
          await page
            .locator("#app-tabs")
            .getByRole("button", { name: "数据说明", exact: true })
            .click();
          frame = await framesSettled(page);
          assert(await frame.locator("#guide-data-info").isVisible());
          await assertPresentation(frame);
          const ownership = await frame.evaluate(
            ({ domain, kind }) => {
              const root = document.getElementById("guide-data-info");
              const nodes = [root, ...root.children];
              const parents = nodes.map((node) => node.parentElement);
              const first = window.initGuideHelp(kind);
              const second = window.initGuideHelp(kind);
              const result = {
                role: root.dataset.role,
                domain: root.dataset.guideHelpDomain,
                rootParent: root.parentElement.id || root.parentElement.tagName,
                tools: root.querySelectorAll(":scope > .guide-help-tools")
                  .length,
                indexes: root.querySelectorAll(":scope > .guide-help-index")
                  .length,
                sources: root.querySelectorAll(
                  ':scope > details[data-help-topic="sources"]',
                ).length,
                sameController: !!first && first === second,
                parentsUnchanged: nodes.every(
                  (node, index) => node.parentElement === parents[index],
                ),
                moddedOnly: root.querySelectorAll(".modded-only").length,
                retiredAbsent: [
                  '[data-role="habitat-source-metadata"]',
                  "#fish-source-metadata",
                  '[data-role="pond-source-metadata"]',
                  "#animal-snapshot",
                  "#animal-sources",
                  "#guide-content-catalogue",
                ].every((selector) => !root.querySelector(selector)),
              };
              return result;
            },
            { domain, kind: domain === "crops" ? "planting" : domain },
          );
          assert.equal(ownership.role, "guide-help");
          assert.equal(
            ownership.domain,
            domain === "crops" ? "planting" : domain,
          );
          assert.equal(
            ownership.rootParent,
            domain === "animals" ? "animal-info" : "MAIN",
          );
          assert.equal(ownership.tools, 1);
          assert.equal(ownership.indexes, 1);
          assert(ownership.sameController && ownership.parentsUnchanged);
          assert.equal(ownership.moddedOnly, 0);
          assert.equal(ownership.sources, 0);
          assert(ownership.retiredAbsent);
          const search = frame.locator(".guide-help-tools input");
          await search.fill("__no_data_info_topic__");
          assert(await frame.locator(".guide-help-empty").isVisible());
          await search.fill("");
          assert.equal(
            await frame.locator(".guide-help-empty").isVisible(),
            false,
          );
          await search.fill("成本");
          const card = frame.locator('[data-help-topic="' + topic + '"]');
          await frame
            .locator('.guide-help-index a[href="#guide-topic-' + topic + '"]')
            .click();
          assert.equal(await search.inputValue(), "");
          assert(await card.evaluate((node) => node.open));
          assert((await card.textContent()).trim().length > 20);
          assert.equal(
            await frame.locator(".guide-help-empty").isVisible(),
            false,
          );
          help.push({
            domain,
            topic,
            ownership,
            searchAndTopicOpen: true,
            sourceSearchClearedByTopic: true,
            topics: await frame
              .locator("#guide-data-info > details[data-help-topic]")
              .count(),
          });
        }
        frame = await route(page, "#/crops/planting/spring");
        await frame.locator('#season-spring button[data-panel="all"]').click();
        filters.push(
          await emptyFilter(
            frame,
            "#season-spring .app-planting-panel:not([hidden]) input.filter",
            "#season-spring .season-list tbody tr:not([hidden])",
            "#season-spring .season-list .planting-filter-status",
          ),
        );
        await frame
          .locator('#season-spring button[data-panel="transition"]')
          .click();
        filters.push(
          await emptyFilter(
            frame,
            "#season-spring .transition-search",
            "#season-spring .transition-table tbody tr:not([hidden])",
            "#season-spring .transition-filter-status",
          ),
        );
        await frame.locator('#season-spring button[data-panel="all"]').click();
        frame = await route(page, "#/fish/prices");
        filters.push(
          await emptyFilter(
            frame,
            "#search",
            "#raw-fish-table tbody tr",
            "#empty",
          ),
        );
        frame = await route(page, "#/fish/smoking");
        filters.push(
          await emptyFilter(
            frame,
            "#smoke-search",
            "#smoking tbody tr",
            "#smoke-empty",
          ),
        );
        frame = await route(page, "#/fish/ponds");
        filters.push(
          await emptyFilter(
            frame,
            "#pond-search",
            "#pond-body tr",
            "#pond-empty",
          ),
        );
        await frame.locator("#pond-materials-tab").click();
        filters.push(
          await emptyFilter(
            frame,
            "#pond-material-search",
            "#pond-material-body tr",
            "#pond-material-empty",
          ),
        );
        await frame.locator("#pond-economy-tab").click();
        frame = await route(page, "#/fish/sites");
        filters.push(
          await emptyFilter(
            frame,
            "#site-search",
            "#fishing-sites-table tbody tr",
            "#site-status",
          ),
        );
        frame = await route(page, "#/animals/farming");
        filters.push(
          await emptyFilter(
            frame,
            "#animal-search",
            "#animal-table tbody tr",
            "#animal-empty",
          ),
        );
        frame = await route(page, "#/animals/products");
        filters.push(
          await emptyFilter(
            frame,
            "#product-search",
            "#product-table tbody tr",
            "#product-empty",
          ),
        );
        frame = await route(page, "#/crops/planting/spring");
        return { help, filters };
      },
    );
    await check(
      page,
      identity,
      "legal parent and child profession choices",
      async () => {
        await profession(page, "farming", "1", "4");
        await profession(page, "farming", "0");
        assert.deepEqual((await snapshot(page)).professions.farming, {
          level5: "0",
          level10: null,
        });
        const options = await page
          .locator('[data-skill="farming"][data-tier="10"] option')
          .evaluateAll((options) => options.map((option) => option.value));
        assert.deepEqual(options, ["", "2", "3"]);
        await profession(page, "farming", "");
        assert.deepEqual((await snapshot(page)).professions.farming, {
          level5: null,
          level10: null,
        });
        assert(
          await page
            .locator('[data-skill="farming"][data-tier="10"]')
            .isDisabled(),
        );
        return { parentChangedClearsChild: true, legalOptions: options };
      },
    );
    await check(
      page,
      identity,
      "crop farmer and agriculturist affect harvests costs and processing quantity",
      async () => {
        frame = await route(page, "#/crops/planting/spring");
        await frame
          .locator("#season-spring .planting-fertilizer:visible")
          .first()
          .selectOption("none");
        await frame
          .locator("#season-spring .planting-start-day:visible")
          .first()
          .selectOption("1");
        await selectCropDevices(frame, ["raw"]);
        assert.equal(await cropField(frame, "growth"), "4");
        assert.equal(
          await frame
            .locator(
              '#season-spring .season-list tr[data-plant-id="472"] td[data-column-id="growth"]',
            )
            .textContent(),
          "4/单收",
        );
        near(Number(await cropField(frame, "harvests")), 6);
        near(Number(await cropField(frame, "raw")), 90);
        await profession(page, "farming", "1");
        near(Number(await cropField(frame, "raw")), 108);
        await profession(page, "farming", "1", "5");
        assert.equal(await cropField(frame, "growth"), "3");
        assert.equal(
          await frame
            .locator(
              '#season-spring .season-list tr[data-plant-id="472"] td[data-column-id="growth"]',
            )
            .textContent(),
          "3/单收",
        );
        near(Number(await cropField(frame, "harvests")), 9);
        near(Number(await cropField(frame, "raw")), 162);
        await selectCropDevices(frame, ["15"]);
        near(Number(await cropField(frame, "net")), 900);
        near(
          Number(
            await frame
              .locator(
                '#season-spring .season-list tr[data-plant-id="472"] td[data-column-id="net"]',
              )
              .getAttribute("data-total-days"),
          ),
          22.5,
        );
        frame = await route(page, "#/crops/planting/spring");
        await frame
          .locator('.plant-acquisition-link[data-seed="472"]:visible')
          .first()
          .click();
        assert(await frame.locator("#plant-acquisition-dialog").isVisible());
        await frame
          .locator("#plant-acquisition-dialog")
          .getByRole("button", { name: "关闭种植获取说明", exact: true })
          .click();
        assert.equal(
          await frame.locator("#plant-acquisition-dialog").isVisible(),
          false,
        );
        return {
          seed: "472",
          noProfession: { maturity: 4, harvests: 6, net: 90 },
          farmerNet: 108,
          agriculturist: {
            maturity: 3,
            harvests: 9,
            rawNet: 162,
            preservesNet: 900,
            equipmentDays: 22.5,
          },
        };
      },
    );
    await check(
      page,
      identity,
      "processing consumes the same global farmer and artisan branch",
      async () => {
        await profession(page, "farming", "1");
        frame = await route(page, "#/processing/crops/spring");
        let recipe = await processingRecipe(frame, "472", "24", "15");
        near(Number(await recipe.getAttribute("data-sale")), 120);
        await profession(page, "farming", "1", "4");
        recipe = await processingRecipe(frame, "472", "24", "15");
        near(Number(await recipe.getAttribute("data-sale")), 168);
        await globalAgreement(page, frame);
        await frame.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const geometry = await frame.evaluate(() =>
          [...document.querySelectorAll(".processing-matrix-recipe")]
            .filter((node) => node.getBoundingClientRect().width > 0)
            .map((node) => {
              const summary = node.querySelector(".processing-matrix-summary");
              const box = node.getBoundingClientRect();
              const inner = summary.getBoundingClientRect();
              const style = getComputedStyle(node);
              return {
                inset: node.hasAttribute("data-table-measure-inset"),
                nowrap: getComputedStyle(summary).whiteSpace === "nowrap",
                available:
                  box.width -
                  (parseFloat(style.paddingLeft) || 0) -
                  (parseFloat(style.paddingRight) || 0),
                required: inner.width,
              };
            }),
        );
        assert(geometry.length > 0);
        assert(
          geometry.every(
            (value) =>
              value.inset &&
              value.nowrap &&
              value.required <= value.available + 1,
          ),
          "Every actual processing summary fits its explicit measured inset",
        );
        await frame
          .locator('[data-processing-view="routes"]:visible')
          .first()
          .click();
        const tableId = await frame
          .locator("#priority-spring table:not(.processing-matrix)")
          .first()
          .getAttribute("id");
        await frame
          .locator('[data-guide-table-settings="' + tableId + '"]')
          .click();
        await frame
          .locator(
            "#" +
              tableId +
              '-settings-panel [data-guide-column-visible="device-acquisition"]',
          )
          .check();
        await page.keyboard.press("Escape");
        await frame
          .locator('button.device-acquisition-link[data-device="15"]:visible')
          .first()
          .click();
        assert(await frame.locator("#device-acquisition-dialog").isVisible());
        await frame
          .locator("#device-acquisition-dialog")
          .getByRole("button", { name: "关闭设备获取说明", exact: true })
          .click();
        assert.equal(
          await frame.locator("#device-acquisition-dialog").isVisible(),
          false,
        );
        return {
          seed: "472",
          machine: "15",
          withoutArtisan: 120,
          withArtisan: 168,
          deviceAcquisitionColumnExplicitlyEnabled: true,
        };
      },
    );
    await check(
      page,
      identity,
      "fish sale and smoked prices update from global professions",
      async () => {
        await profession(page, "fishing", "");
        await profession(page, "farming", "");
        frame = await route(page, "#/fish/prices");
        await frame.locator("#search").fill("");
        const row = '#raw-fish-table tr[data-fish-id="698"]';
        near(await field(frame, row, '[data-column-id="price-normal"]'), 200);
        await profession(page, "fishing", "6");
        near(await field(frame, row, '[data-column-id="price-normal"]'), 250);
        await profession(page, "fishing", "6", "8");
        near(await field(frame, row, '[data-column-id="price-normal"]'), 300);
        await frame.locator(row + " .habitat-open").click();
        assert(await frame.locator("#habitat-dialog").isVisible());
        assert((await frame.locator("#habitat-body tr").count()) > 0);
        await frame
          .locator("#habitat-dialog")
          .getByRole("button", { name: "关闭钓点详情", exact: true })
          .click();
        assert.equal(await frame.locator("#habitat-dialog").isVisible(), false);
        frame = await route(page, "#/fish/smoking");
        await frame.locator("#smoke-search").fill("");
        await frame.locator("#smoke-quality").selectOption("0");
        const smoked = '#smoking tr[data-fish-id="698"][data-quality="0"]';
        near(await field(frame, smoked, '[data-key="smoked"]'), 600);
        await profession(page, "farming", "1", "4");
        near(await field(frame, smoked, '[data-key="smoked"]'), 839);
        const economics = await smokingState(frame, "698");
        near(economics.net, 589);
        near(economics.gain, 289);
        await globalAgreement(page, frame);
        return {
          fish: "698",
          base: 200,
          fisher: 250,
          angler: 300,
          smokedAngler: 600,
          smokedAnglerArtisan: 839,
          rounding: "single-precision constants and final integer truncation",
        };
      },
    );
    await check(
      page,
      identity,
      "fish filters sort and coal settings remain usable",
      async () => {
        frame = await route(page, "#/fish/prices");
        await frame.locator("#search").fill("");
        const rows = await frame.locator("#raw-fish-table tbody tr").count();
        await frame.locator("#search").fill("__no_fish_global_test__");
        assert.equal(
          await frame.locator("#raw-fish-table tbody tr").count(),
          0,
        );
        await frame.locator("#search").fill("");
        assert.equal(
          await frame.locator("#raw-fish-table tbody tr").count(),
          rows,
        );
        const sort = frame.locator(
          '#raw-fish-table th button[data-key="price-normal"]',
        );
        const before = await sort.evaluate((button) =>
          button.closest("th").getAttribute("aria-sort"),
        );
        await sort.click();
        assert.notEqual(
          await sort.evaluate((button) =>
            button.closest("th").getAttribute("aria-sort"),
          ),
          before,
        );
        frame = await route(page, "#/fish/smoking");
        await frame.locator("#smoke-search").fill("");
        await frame.locator("#smoke-quality").selectOption("0");
        assert.equal(await frame.locator("#smoke-profit").count(), 0);
        const smoked = await field(
          frame,
          '#smoking tbody tr[data-fish-id="129"][data-quality="0"]',
          'td[data-key="smoked"]',
        );
        await assumption(page, "coalPrice", 12.5);
        const economics = await smokingState(frame, "129");
        near(economics.net, smoked - 12.5);
        near(economics.gain, smoked - 12.5 - economics.raw);
        assert.equal(
          await frame.locator("#smoke-coal,#smoke-coal-custom").count(),
          0,
        );
        await assumption(page, "coalPrice", 250);
        return { fishRows: rows, coalDecimal: 12.5 };
      },
    );
    await check(
      page,
      identity,
      "pond economy materials and details use one cracker setting",
      async () => {
        await profession(page, "farming", "");
        await event(page, "goldenCracker", false);
        frame = await route(page, "#/fish/ponds");
        await frame.locator("#pond-search").fill("");
        const row = '#pond-table tr[data-fish-id="698"]';
        near(await field(frame, row, '[data-key="roeMean"]'), 1.425);
        near(await field(frame, row, '[data-key="roeIncome"]'), 712.5);
        await event(page, "goldenCracker", true);
        near(await field(frame, row, '[data-key="roeMean"]'), 2.85);
        near(await field(frame, row, '[data-key="roeIncome"]'), 1425);
        await frame.locator("#pond-materials-tab").click();
        await frame.locator("#pond-material-item").click();
        await frame
          .locator('#pond-material-item-options [data-guide-choice-id="roe"]')
          .click();
        await frame.locator("#pond-material-search").fill("");
        near(
          await field(
            frame,
            '#pond-material-table tr[data-fish-id="698"]',
            '[data-key="mean"]',
          ),
          2.85,
        );
        await frame.locator("#pond-economy-tab").click();
        await frame.locator(row + " button").click();
        assert(
          await frame.locator("#pond-dialog").isVisible(),
          "fish-pond dialog is visible after opening",
        );
        near(
          await field(
            frame,
            '#pond-detail tr[data-reward-id="812"]',
            '[data-key="salePrice"]',
          ),
          130,
        );
        await frame
          .locator("#pond-dialog")
          .getByRole("button", { name: "关闭鱼塘详情", exact: true })
          .click();
        assert.equal(await frame.locator("#pond-dialog").isVisible(), false);
        await event(page, "artifactGuide", true);
        near(await field(frame, row, '[data-key="roeRawIncome"]'), 370.5);
        return {
          fish: "698",
          rawRoePrice: 130,
          withoutCrackerMean: 1.425,
          withCrackerMean: 2.85,
          processedDaily: 1425,
          bookDoesNotBoostRoe: true,
        };
      },
    );
    await check(
      page,
      identity,
      "animal global rancher book and crackers exclude pigs",
      async () => {
        await event(page, "artifactGuide", true);
        await event(page, "goldenCracker", false);
        await profession(page, "farming", "");
        frame = await route(page, "#/animals/farming");
        await commit(frame, "friendship", 0);
        await animalControl(frame, "quality", (node) => node.selectOption("0"));
        await commit(frame, "days", 28);
        await commit(frame, "pigForageDaysPerSeason", 28);
        await commit(frame, "truffles", 3);
        await commit(frame, "hayDays", 0);
        near(await animalField(frame, "White Chicken", "units"), 28);
        near(await animalField(frame, "White Chicken", "raw"), 1400);
        near(await animalField(frame, "Pig", "units"), 84);
        await profession(page, "farming", "0");
        near(await animalField(frame, "White Chicken", "raw"), 1680);
        await event(page, "goldenCracker", true);
        near(await animalField(frame, "White Chicken", "units"), 56);
        near(await animalField(frame, "White Chicken", "raw"), 3360);
        near(await animalField(frame, "Pig", "units"), 84);
        const prior = await snapshot(page);
        const beforeClear = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        await frame.locator("#animal-reset-filters").click();
        const afterClear = await frame.evaluate(
          () => window.GuidePage.current().preferences,
        );
        for (const field of [
          "planning",
          "devices",
          "sorts",
          "columns",
          "visibleColumns",
        ]) {
          assert.deepEqual(
            afterClear[field],
            beforeClear[field],
            "Current filter clear preserves " + field,
          );
        }
        assert.equal(await frame.locator("#animal-reset").count(), 0);
        assert.deepEqual(await snapshot(page), prior);
        frame = await route(page, "#/animals/products");
        await frame.locator("#product-quality").selectOption("0");
        const dinosaurSelector =
          "#product-table tbody tr[data-record-id=" +
          JSON.stringify(JSON.stringify(["107", 0, null])) +
          "]";
        const dinosaur = await findRow(frame, dinosaurSelector);
        assert.equal(await dinosaur.count(), 1);
        const values = [
          rawNumber(
            await dinosaur
              .locator('[data-animal-field="raw"]')
              .getAttribute("data-sort-value"),
            "Dinosaur raw price",
          ),
        ];
        assert.deepEqual(values, [1050]);
        await frame.locator("#device-count").click();
        await frame.locator("#devices-none").click();
        assert((await frame.locator("#product-table tbody tr").count()) > 0);
        assert.deepEqual(await snapshot(page), prior);
        await frame.locator("#devices-all").click();
        return {
          normalEgg: 50,
          rancherEgg: 60,
          chickenUnits: 56,
          pigUnits: 84,
          dinosaurEggWithBook: 1050,
          currentFilterClearPreservedGlobals: true,
        };
      },
    );
    await check(
      page,
      identity,
      "shared numeric conditions validate and update all applicable consumers",
      async () => {
        const before = await snapshot(page);
        frame = await route(page, "#/animals/farming");
        assert.equal(await frame.locator("#coal,#hayPrice,#luck").count(), 0);
        await commit(frame, "hayDays", 10);
        await assumption(page, "hayPrice", 75);
        near(await animalField(frame, "White Cow", "feed"), 750);
        await animalControl(frame, "quality", (node) => node.selectOption("0"));
        await commit(frame, "friendship", 200);
        const pigBefore = await animalField(frame, "Pig", "units");
        const duckBefore = await animalField(frame, "Duck", "raw");
        await assumption(page, "dailyLuck", 0.05);
        near(await animalField(frame, "Pig", "units"), pigBefore);
        assert(
          (await animalField(frame, "Duck", "raw")) > duckBefore,
          "Daily luck actually increases eligible deluxe produce at the explicit 200-friendship threshold",
        );
        frame = await route(page, "#/fish/smoking");
        await frame.locator("#smoke-quality").selectOption("0");
        assert.equal(await frame.locator("#smoke-profit").count(), 0);
        await frame.locator("#smoke-search").fill("");
        const smoked = await field(
          frame,
          '#smoking tbody tr[data-fish-id="129"][data-quality="0"]',
          'td[data-key="smoked"]',
        );
        await assumption(page, "coalPrice", 12.5);
        const economics = await smokingState(frame, "129");
        near(economics.net, smoked - 12.5);
        near(economics.gain, smoked - 12.5 - economics.raw);
        frame = await route(page, "#/fish/sites");
        near(
          await frame.evaluate(
            () =>
              window.GuideConditions.derive(
                window.GuideConditionRuntime.current(),
              ).assumptions.coalPrice,
          ),
          12.5,
        );
        await globalAgreement(page, frame);
        const picker = page.locator("#app-assumption-picker");
        await picker.locator("summary").click();
        const price = picker.locator('[data-guide-assumption="coalPrice"]');
        const luck = picker.locator('[data-guide-assumption="dailyLuck"]');
        await price.fill("");
        await price.pressSequentially("12.5");
        assert.equal(await price.inputValue(), "12.5");
        const valid = await snapshot(page);
        for (const invalid of ["", "-1"]) {
          await price.fill(invalid);
          assert.equal((await snapshot(page)).revision, valid.revision);
          near((await snapshot(page)).assumptions.coalPrice, 12.5);
          assert.equal(await price.getAttribute("aria-invalid"), "true");
          assert(
            await picker
              .locator("#guide-assumption-error-coalPrice")
              .isVisible(),
          );
        }
        await luck.fill("0.126");
        assert.equal((await snapshot(page)).revision, valid.revision);
        assert.equal(await luck.getAttribute("aria-invalid"), "true");
        await picker.locator("[data-assumption-reset]").click();
        await synchronized(page);
        const reset = await snapshot(page);
        assert.deepEqual(reset.assumptions, {
          coalPrice: 250,
          hayPrice: 50,
          dailyLuck: 0,
        });
        assert.deepEqual(reset.professions, before.professions);
        assert.deepEqual(reset.events, before.events);
        await page.keyboard.press("Escape");
        await assumption(page, "coalPrice", 0);
        assert.equal((await snapshot(page)).assumptions.coalPrice, 0);
        await assumption(page, "coalPrice", 250);
        frame = await route(page, "#/animals/farming");
        await globalAgreement(page, frame);
        near(await animalField(frame, "White Cow", "feed"), 500);
        await commit(frame, "hayDays", 28);
        return {
          sharedCoalDecimal: 12.5,
          hayCost: 750,
          invalidDraftsPreserveRevision: true,
          zeroCostAccepted: true,
          resetPreservesProfessionAndEvents: true,
          pigQuantityUnaffectedByLuck: true,
        };
      },
    );
    await check(
      page,
      identity,
      "crop processing and animal devices share one multi-select interaction",
      async () => {
        const evidence = [];
        let animalSelected;
        for (const [hash, selector] of [
          ["#/crops/planting/spring", "#season-spring .planting-device-picker"],
          ["#/processing/crops/spring", "#priority-spring .machine-picker"],
          ["#/animals/products", "#animal-device-picker"],
        ]) {
          frame = await route(page, hash);
          const picker = frame.locator(selector);
          await picker.locator("summary").click();
          const options = picker.locator("[data-device-picker-option]");
          const count = await options.count();
          assert(count > 0);
          if (hash === "#/processing/crops/spring") {
            assert.equal(
              await picker
                .locator('[data-device-picker-option][value="none"]')
                .count(),
              0,
              "No non-device sentinel can be presented as a selectable machine",
            );
          }
          await picker.locator('[data-device-picker-action="all"]').click();
          assert.equal(
            await options.evaluateAll(
              (nodes) => nodes.filter((node) => node.checked).length,
            ),
            count,
            "All displayed legal choices are selected",
          );
          assert(
            (await picker.locator("summary").textContent()).includes(
              "全部（可多选）",
            ),
          );
          await picker.locator('[data-device-picker-action="none"]').click();
          assert.equal(
            await options.evaluateAll(
              (nodes) => nodes.filter((n) => n.checked).length,
            ),
            0,
          );
          assert(
            (await picker.locator("summary").textContent()).includes(
              hash.includes("/planting/") ? "未选择" : "未选择（直接出售）",
            ),
          );
          await options.first().check();
          assert.equal(
            await options.evaluateAll(
              (nodes) => nodes.filter((n) => n.checked).length,
            ),
            1,
          );
          assert(
            (await picker.locator("summary").textContent()).includes(
              hash.includes("/planting/") ? "已选 1 种方式" : "已选 1 类",
            ),
          );
          await options.first().focus();
          await page.keyboard.press("Escape");
          assert.equal(await picker.evaluate((n) => n.open), false);
          assert(
            await picker
              .locator("summary")
              .evaluate((n) => n === document.activeElement),
          );
          await picker.locator("summary").click();
          await frame.locator("main").click({ position: { x: 4, y: 4 } });
          assert.equal(await picker.evaluate((n) => n.open), false);
          evidence.push({
            hash,
            devices: count,
            checked: 1,
            escapeFocus: true,
            outsideClose: true,
          });
          if (hash === "#/animals/products") {
            animalSelected = await options.first().inputValue();
          }
        }
        frame = await route(page, "#/animals/farming");
        assert.equal(
          await frame
            .locator("#animal-device-picker [data-device-picker-option]")
            .evaluateAll((nodes) => nodes.filter((n) => n.checked).length),
          1,
        );
        assert.equal(
          await frame
            .locator(
              "#animal-device-picker [data-device-picker-option]:checked",
            )
            .inputValue(),
          animalSelected,
        );
        frame = await route(page, "#/crops/planting/spring");
        assert.equal(
          await frame
            .locator(
              "#season-spring .planting-device-picker [data-device-picker-option]",
            )
            .evaluateAll((nodes) => nodes.filter((n) => n.checked).length),
          1,
        );
        for (const [hash, selector] of [
          ["#/crops/planting/spring", "#season-spring .planting-device-picker"],
          ["#/processing/crops/spring", "#priority-spring .machine-picker"],
          ["#/animals/products", "#animal-device-picker"],
        ]) {
          frame = await route(page, hash);
          await frame.locator(selector + " summary").click();
          await frame
            .locator(selector + ' [data-device-picker-action="all"]')
            .click();
          await page.keyboard.press("Escape");
        }
        frame = await route(page, "#/crops/planting/spring");
        return {
          views: evidence,
          animalViewsSharePreference: true,
          domainPreferencesIndependent: true,
        };
      },
    );
    await check(
      page,
      identity,
      "cached frames refuse old late and conflicting condition messages",
      async () => {
        frame = await route(page, "#/fish/prices");
        await globalAgreement(page, frame);
        await page
          .locator("#app-content iframe:not([hidden])")
          .evaluate(
            (node) => (node.__globalVerificationCacheIdentity = "kept"),
          );
        await route(page, "#/animals/farming");
        frame = await route(page, "#/fish/prices");
        assert.equal(
          await page
            .locator("#app-content iframe:not([hidden])")
            .evaluate((node) => node.__globalVerificationCacheIdentity),
          "kept",
        );
        const before = await frame.evaluate(() =>
          window.GuideConditionRuntime.current(),
        );
        await page.evaluate(
          ({ before }) => {
            const target = document.querySelector(
              "#app-content iframe:not([hidden])",
            ).contentWindow;
            const bad = structuredClone(before);
            bad.professions.fishing = { level5: null, level10: null };
            target.postMessage(
              {
                type: "stardew-conditions",
                schemaVersion: 1,
                revision: before.revision - 1,
                conditions: { ...bad, revision: before.revision - 1 },
              },
              "*",
            );
            target.postMessage(
              {
                type: "stardew-conditions",
                schemaVersion: 1,
                revision: before.revision,
                conditions: bad,
              },
              "*",
            );
            target.postMessage(
              {
                type: "stardew-conditions",
                schemaVersion: 2,
                revision: before.revision + 1,
                conditions: {
                  ...bad,
                  schemaVersion: 2,
                  revision: before.revision + 1,
                },
              },
              "*",
            );
            target.postMessage(
              { type: "stardew-profession", value: "none" },
              "*",
            );
          },
          { before },
        );
        await frame
          .locator("body")
          .evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
        assert.deepEqual(
          await frame.evaluate(() => window.GuideConditionRuntime.current()),
          before,
        );
        await frame.evaluate(
          (before) =>
            window.postMessage(
              {
                type: "stardew-conditions",
                schemaVersion: 1,
                revision: before.revision + 20,
                conditions: { ...before, revision: before.revision + 20 },
              },
              "*",
            ),
          before,
        );
        await frame
          .locator("body")
          .evaluate(
            () => new Promise((resolve) => requestAnimationFrame(resolve)),
          );
        assert.deepEqual(
          await frame.evaluate(() => window.GuideConditionRuntime.current()),
          before,
        );
        return {
          revision: before.revision,
          rejected: [
            "lower revision",
            "same revision conflict",
            "wrong schema",
            "retired protocol",
            "wrong source",
          ],
        };
      },
    );
    await check(
      page,
      identity,
      "global conditions persist across seasons Mods Susan partial content cache and refresh",
      async () => {
        const initial = await snapshot(page);
        frame = await route(page, "#/crops/planting/summer");
        await globalAgreement(page, frame);
        frame = await allMods(page);
        assert.deepEqual(
          (await snapshot(page)).professions,
          initial.professions,
        );
        await event(page, "susan", true);
        frame = await framesSettled(page);
        assert.equal(
          await page
            .locator("#app-content iframe:not([hidden])")
            .getAttribute("id"),
          "frame-modded-planting",
        );
        await event(page, "rivera", true);
        frame = await route(page, "#/fish/prices");
        await globalAgreement(page, frame);
        frame = await allMods(page, ["SVE"]);
        assert.equal((await snapshot(page)).events.rivera, true);
        assert.equal(
          (await page.evaluate(() => window.GuideConditionRuntime.current()))
            .events.rivera,
          false,
        );
        assert.deepEqual(
          (await snapshot(page)).professions,
          initial.professions,
        );
        frame = await allMods(page);
        assert.equal(
          (await page.evaluate(() => window.GuideConditionRuntime.current()))
            .events.rivera,
          true,
        );
        await route(page, "#/animals/farming");
        frame = await route(page, "#/fish/prices");
        await globalAgreement(page, frame);
        const saved = await snapshot(page);
        await page.reload({ waitUntil: "domcontentloaded" });
        frame = await framesSettled(page);
        assert.deepEqual((await snapshot(page)).professions, saved.professions);
        assert.deepEqual((await snapshot(page)).events, saved.events);
        assert.deepEqual((await snapshot(page)).assumptions, saved.assumptions);
        await globalAgreement(page, frame);
        const stored = await page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)),
          stateKey,
        );
        assert.deepEqual(stored.professions, saved.professions);
        assert.deepEqual(stored.assumptions, saved.assumptions);
        const environment = await page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)),
          environmentKey,
        );
        assert.deepEqual(Object.keys(environment).sort(), ["contentPacks"]);
        return {
          professions: saved.professions,
          events: saved.events,
          persistenceKeys: [stateKey, environmentKey],
        };
      },
    );
    await check(
      page,
      identity,
      "global coal reprices crop routes chains and aging and excludes loss recommendations",
      async () => {
        const before = await snapshot(page);
        await profession(page, "farming", "");
        frame = await route(page, "#/processing/crops/spring");
        await frame.locator("#priority-spring .priority-search").fill("");
        await frame
          .locator("#priority-spring .priority-criterion")
          .selectOption("sale");
        const devices = frame.locator("#priority-spring .machine-picker");
        await devices.locator("summary").click();
        await devices.locator('[data-device-picker-action="all"]').click();
        await page.keyboard.press("Escape");
        await frame
          .locator('#priority-spring [data-processing-view="compare"]')
          .click();
        await assumption(page, "coalPrice", 25);
        let recipe = await processingRecipe(
          frame,
          "476",
          "248",
          "Cornucopia_DeluxeSmoker",
        );
        const lowProcessing = await processingPrice(recipe);
        near(lowProcessing.sale, 150);
        near(lowProcessing.auxiliary, 25);
        near(lowProcessing.net, 125);
        near(lowProcessing.gain, 65);
        await assumption(page, "coalPrice", 250);
        recipe = await processingRecipe(
          frame,
          "476",
          "248",
          "Cornucopia_DeluxeSmoker",
        );
        const highProcessing = await processingPrice(recipe);
        near(highProcessing.net, -100);
        near(highProcessing.gain, -160);
        assert.equal(
          await recipe.evaluate((node) => node.classList.contains("is-best")),
          false,
        );
        const chain = await processingRecipe(
          frame,
          "473",
          "188",
          "chain:16|Cornucopia_DeluxeSmoker",
        );
        near((await processingPrice(chain)).net, -150);
        assert.equal(
          await chain.evaluate((node) => node.classList.contains("is-best")),
          false,
        );
        frame = await route(page, "#/crops/aging/spring");
        // Native soy -> nut milk -> nut cheese -> smoked cheese identity. One coal
        // serves a batch consuming two soybeans; neither displayed text nor the
        // application calculation supplies this independent 1/2-unit expectation.
        // Preserve the native serialized decimal spelling (1.0) in this ID.
        const agingRouteId =
          '["Cornucopia_Soybeans","Cornucopia_Soybeans",[' +
          '["12","Cornucopia_SoyMilk","Cornucopia_NutMilk",' +
          '0,2,1.0,"Cornucopia_Soybeans",null,[]],' +
          '["16","Cornucopia_NutCheese_NutMilk","Cornucopia_NutCheese",' +
          '0,1,1.0,"Cornucopia_Soybeans",null,[]],' +
          '["Cornucopia_DeluxeSmoker","Cornucopia_SmokedCheese",' +
          '"Cornucopia_SmokedCheese",0,1,1.0,"Cornucopia_NutCheese",null,[]]]]';
        const batchInput = 2;
        const batchCoal = 1;
        const expectedCoalUnits = batchCoal / batchInput;
        const agingFacts = await frame.evaluate((id) => {
          const data = JSON.parse(
            document.getElementById("crop-view-data").textContent,
          );
          return data.aging?.[id];
        }, agingRouteId);
        assert(
          agingFacts,
          "The exact native aging route has canonical raw facts",
        );
        assert.equal(agingFacts.plantingId, "Cornucopia_Soybeans");
        assert.equal(agingFacts.itemId, "Cornucopia_Soybeans");
        near(agingFacts.rawCount, batchInput);
        near(agingFacts.coalUnits, expectedCoalUnits);
        near(agingFacts.coalReferencePrice, 15);
        near(agingFacts.values.none.gross, 1460);
        near(agingFacts.values.none.perRaw, 722.5);
        near(
          agingFacts.values.none.perRaw,
          agingFacts.values.none.gross / batchInput -
            agingFacts.coalReferencePrice * expectedCoalUnits,
        );
        const agingRow =
          "#aging tr[data-entity-id=" + JSON.stringify(agingRouteId) + "]";
        await findRow(frame, agingRow);
        const aging = frame.locator(agingRow + ' [data-column-id="net"]');
        assert.equal(
          await aging.count(),
          1,
          "Exactly one rendered row consumes the stable aging route ID",
        );
        const readAgingNet = async () => {
          await findRow(frame, agingRow);
          const raw = await aging.getAttribute("data-sort-value");
          assert(
            raw !== null && raw !== "",
            "Aging net has an explicit raw sort value",
          );
          const value = Number(raw);
          assert(Number.isFinite(value), "Aging net is finite raw g/item");
          return value;
        };
        await assumption(page, "coalPrice", 25);
        const low = await readAgingNet();
        near(
          low,
          agingFacts.values.none.perRaw -
            (25 - agingFacts.coalReferencePrice) * expectedCoalUnits,
        );
        near(low, 717.5);
        await assumption(page, "coalPrice", 250);
        const high = await readAgingNet();
        near(
          high,
          agingFacts.values.none.perRaw -
            (250 - agingFacts.coalReferencePrice) * expectedCoalUnits,
        );
        near(high, 605);
        near(low - high, (250 - 25) * expectedCoalUnits);
        near(low - high, 112.5);
        frame = await route(page, "#/animals/products");
        await frame.locator("#product-quality").selectOption("0");
        await frame.locator("#product-search").fill("");
        const eggRows = await frame.evaluate(() =>
          window.GuidePage.query("products")
            .records.filter(
              (record) =>
                record.itemId === "176" &&
                record.quality === 0 &&
                record.route?.output === "Cornucopia_SmokedEgg",
            )
            .map((record) => ({
              id: record.id,
              raw: record.raw,
              gross: record.gross,
              net: record.net,
              gain: record.gain,
            })),
        );
        for (const record of eggRows) {
          const row = await findRow(
            frame,
            "#product-table tr[data-record-id=" +
              JSON.stringify(record.id) +
              "]",
          );
          record.dom = {};
          for (const key of ["raw", "gross", "gain"]) {
            record.dom[key] = rawNumber(
              await row
                .locator('[data-animal-field="' + key + '"]')
                .getAttribute("data-sort-value"),
              "Smoked egg " + key,
            );
          }
        }
        assert(eggRows.length > 0);
        for (const row of eggRows) {
          for (const key of ["raw", "gross", "gain"]) {
            near(row.dom[key], row[key]);
          }
          near(row.raw, 50);
          near(row.gross, 100);
          near(row.net, -150);
          near(row.net, row.gross - 250);
          near(row.gain, -200);
          near(row.gain, row.net - row.raw);
        }
        await page.evaluate(
          (before) => window.GuideConditionRuntime.update(before),
          before,
        );
        await synchronized(page);
        return {
          garlicRaw: 60,
          smokerGross: 150,
          coal25Net: 125,
          coal250Net: -100,
          chainNet: -150,
          agingDelta: 112.5,
          aging: {
            routeId: agingRouteId,
            batchInput,
            batchCoal,
            coalUnits: expectedCoalUnits,
            referenceCoalPrice: agingFacts.coalReferencePrice,
            netAt25: low,
            netAt250: high,
            canonicalInput: "crop-view-data",
            oracle:
              "independent native batch inputs and arithmetic; no application result or formatted text",
          },
          lossRecipesRecommended: false,
          animalSmokingNet: -150,
        };
      },
    );
    await check(
      page,
      identity,
      "pond artifact gem metal and syrup sale effects are applied from stable IDs",
      async () => {
        await event(page, "artifactGuide", true);
        await profession(page, "mining", "");
        await profession(page, "foraging", "");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Daggerfish",
          "109",
          300,
        );
        await profession(page, "mining", "19", "23");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Gemfish",
          "74",
          2600,
        );
        await profession(page, "mining", "18", "20");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Meteor_Carp",
          "337",
          1500,
        );
        await profession(page, "foraging", "12", "15");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Gar",
          "725",
          187,
        );
        return {
          artifact109: 300,
          gem74: 2600,
          iridiumBar337: 1500,
          oakResin725: 187,
        };
      },
    );
    await check(
      page,
      identity,
      "Rancher applies to actual pond cloth wool and eggs while excluding Cornucopia butter",
      async () => {
        await profession(page, "farming", "0");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Kittyfish",
          "428",
          564,
        );
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Kittyfish",
          "440",
          408,
        );
        await pondReward(page, "795", "305", 78);
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Butterfish",
          "Cornucopia_Butter",
          200,
        );
        await profession(page, "farming", "1", "4");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Kittyfish",
          "428",
          658,
        );
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Butterfish",
          "Cornucopia_Butter",
          280,
        );
        await profession(page, "farming", "0");
        return {
          rancher: { cloth428: 564, wool440: 408, voidEgg305: 78, butter: 200 },
          artisan: { cloth428: 658, butter: 280 },
          source:
            "captured Name and Category plus Object.getPriceAfterMultipliers",
        };
      },
    );
    await check(
      page,
      identity,
      "pond fish rewards use Fisher or Angler and Trapper has no sale bonus",
      async () => {
        await profession(page, "fishing", "");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Swamp_Crab",
          "717",
          100,
        );
        await profession(page, "fishing", "6");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Swamp_Crab",
          "717",
          125,
        );
        await profession(page, "fishing", "6", "8");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Swamp_Crab",
          "717",
          150,
        );
        await profession(page, "fishing", "7");
        await pondReward(
          page,
          "FlashShifter.StardewValleyExpandedCP_Swamp_Crab",
          "717",
          100,
        );
        await profession(page, "fishing", "6", "8");
        return {
          producer: "FlashShifter.StardewValleyExpandedCP_Swamp_Crab",
          reward: "717",
          base: 100,
          fisher: 125,
          angler: 150,
          trapper: 100,
        };
      },
    );
    await check(
      page,
      identity,
      "fishing sites consume professions events and keep detail filters",
      async () => {
        frame = await route(page, "#/fish/sites");
        await globalAgreement(page, frame);
        await frame.locator("#site-search").fill("__no_site_global_test__");
        assert.equal(
          await frame.locator("#fishing-sites-table tbody tr").count(),
          0,
        );
        await frame.locator("#site-search").fill("");
        assert(
          (await frame.locator("#fishing-sites-table tbody tr").count()) > 0,
        );
        const main = () =>
          frame.locator("#fishing-sites-table tbody tr").evaluateAll((rows) =>
            rows.map((row) => ({
              id: row.dataset.recordId,
              raw: row.querySelector("[data-site-column=raw]").textContent,
            })),
          );
        const beforeMain = await main();
        await frame.locator(".site-open").first().click();
        assert(await frame.locator("#site-dialog").isVisible());
        const before = await frame
          .locator("#site-detail-table tbody")
          .textContent();
        const note = await frame.locator("#site-dialog-note").textContent();
        assert.deepEqual(
          await frame.locator("#site-detail-table th").allTextContents(),
          ["鱼类", "季节", "时间", "天气", "获取方式", "附加条件"],
        );
        assert.equal(
          await frame
            .locator(
              [
                "#site-detail-table th button",
                "#site-detail-table [data-site-column]",
                "[data-guide-table-settings=site-detail-table]",
              ].join(","),
            )
            .count(),
          0,
        );
        await frame.locator("#site-detail-search").fill("__no_capture_match__");
        assert.equal(
          await frame.locator("#site-detail-table tbody tr").count(),
          0,
        );
        await frame.locator("#site-detail-search").fill("");
        assert.equal(
          await frame.locator("#site-detail-table tbody").textContent(),
          before,
        );
        await profession(page, "fishing", "");
        assert.equal(
          await frame.locator("#site-detail-table tbody").textContent(),
          before,
        );
        assert.equal(
          await frame.locator("#site-dialog-note").textContent(),
          note,
        );
        const previous = new Map(beforeMain.map((row) => [row.id, row.raw]));
        assert(
          (await main()).some(
            (row) => previous.has(row.id) && previous.get(row.id) !== row.raw,
          ),
          "The external site table still applies fishing sale professions",
        );
        await event(page, "fish-1056732", true);
        await globalAgreement(page, frame);
        assert.equal(
          await frame.locator("#site-detail-table tbody").textContent(),
          before,
          "Site capture facts remain available independently of selected events",
        );
        await frame
          .locator("#site-dialog")
          .getByRole("button", { name: "关闭地点详情", exact: true })
          .click();
        assert.equal(await frame.locator("#site-dialog").isVisible(), false);
        return {
          detailConditionsStable: true,
          siteIncomeRepriced: true,
          temporarySearch: true,
          selectedFishingEvent: "1056732",
        };
      },
    );
    if (scope === "all" || caseId === "document-back-navigation") {
      await check(
        page,
        identity,
        "full document back navigation restores professions events summaries and calculations",
        async () => {
          frame = await route(page, "#/fish/prices");
          await page.evaluate(() => {
            window.__globalFeatureBeforeAway = true;
            window.addEventListener("pageshow", (event) => {
              window.__globalFeatureRestored = event.persisted;
            });
          });
          const prior = await snapshot(page);
          await page.goto(awayUrl, { waitUntil: "load" });
          if (protocol === "http") {
            await page.evaluate(
              ({ prior, key }) => {
                const updated = structuredClone(prior);
                updated.professions.fishing = { level5: "6", level10: "8" };
                updated.events.goldenCracker = false;
                updated.revision++;
                localStorage.setItem(key, JSON.stringify(updated));
              },
              { prior, key: stateKey },
            );
          }
          await page.goBack({ waitUntil: "commit" });
          // BFCache retains live srcdoc documents. Playwright intentionally disables
          // it by default and can lose its iframe Frame map after restoration. Read
          // the actual restored DOM through its owner while exercising the header UI.
          const restored = async (kind) => {
            await page.waitForFunction(
              (kind) => {
                const node = document.querySelector(
                  "#app-content iframe:not([hidden])",
                );
                return (
                  node &&
                  document.getElementById("app-loading")?.hidden &&
                  node.contentDocument?.documentElement.dataset.appKind ===
                    kind &&
                  node.contentWindow?.GuideConditionRuntime
                );
              },
              kind,
              { timeout: 60000 },
            );
            await synchronized(page);
          };
          await restored("fish");
          const bfcache = await page.evaluate(
            () =>
              window.__globalFeatureBeforeAway === true &&
              window.__globalFeatureRestored === true,
          );
          if (protocol === "http") {
            assert(
              bfcache,
              "HTTP back navigation must exercise Chrome BFCache",
            );
            const returned = await snapshot(page);
            assert.deepEqual(returned.professions.fishing, {
              level5: "6",
              level10: "8",
            });
            assert.equal(returned.events.goldenCracker, false);
          }
          await profession(page, "fishing", "6");
          near(
            await restoredField(
              page,
              "raw-fish-table",
              '#raw-fish-table tr[data-fish-id="698"]',
              '[data-column-id="price-normal"]',
              "data-value",
            ),
            250,
          );
          await event(page, "goldenCracker", true);
          await page.evaluate(() => (location.hash = "#/animals/farming"));
          await restored("animals");
          const units = () =>
            restoredField(
              page,
              "animal-table",
              '#animal-table tr[data-record-id="White Chicken"]',
              '[data-animal-field="units"]',
              "data-sort-value",
            );
          near(await units(), 56);
          await event(page, "goldenCracker", false);
          near(await units(), 28);
          await page.locator("[data-event-summary]").waitFor();
          assert.deepEqual(
            await page.evaluate(() =>
              document
                .querySelector("#app-content iframe:not([hidden])")
                .contentWindow.GuideConditionRuntime.current(),
            ),
            await page.evaluate(() => window.GuideConditionRuntime.current()),
          );
          const evidence = {
            documentNavigation: true,
            backForwardCacheRestored: bfcache,
            externalSavedConditionObserved: protocol === "http",
            fisherPrice: 250,
            chickenUnitsAfterCrackerOff: 28,
            verification:
              "actual restored iframe DOM, shared header controls through Playwright",
          };
          await page.reload({ waitUntil: "domcontentloaded" });
          await framesSettled(page);
          return evidence;
        },
      );
    }
    await check(
      page,
      identity,
      "write failure is visible and current calculation uses memory conditions",
      async () => {
        await route(page, "#/fish/prices");
        const stored = await page.evaluate(
          (key) => localStorage.getItem(key),
          stateKey,
        );
        await page.evaluate((key) => {
          const original = Storage.prototype.setItem;
          Storage.prototype.setItem = function (name, value) {
            if (name === key) {
              throw new DOMException(
                "Test write rejection",
                "QuotaExceededError",
              );
            }
            return original.call(this, name, value);
          };
        }, stateKey);
        await profession(page, "fishing", "6");
        assert.equal(
          await page.evaluate(() => window.GuideConditionRuntime.isUnsaved()),
          true,
        );
        assert(await page.locator("[data-condition-save-status]").isVisible());
        frame = await framesSettled(page);
        await frame.locator("#search").fill("");
        near(
          await field(
            frame,
            '#raw-fish-table tr[data-fish-id="698"]',
            '[data-column-id="price-normal"]',
          ),
          250,
        );
        assert.equal(
          await page.evaluate((key) => localStorage.getItem(key), stateKey),
          stored,
        );
        const file = protocol + "-global-professions-events.png";
        await page.locator("#app-profession-picker summary").click();
        await page.screenshot({ path: path.join(output, file) });
        report.screenshots.push({
          protocol,
          file,
          visualInspection: "pending",
        });
        return { saved: false, currentFisherPrice: 250, statusVisible: true };
      },
    );
    await check(
      page,
      identity,
      "final help bindings ignore inactive and disposed retained controls",
      async () => {
        frame = await route(page, "#/fish/info");
        assert(await frame.locator("#guide-data-info").isVisible());
        const result = await frame.evaluate(() => {
          const root = document.getElementById("guide-data-info");
          const search = root.querySelector(".guide-help-tools input");
          const link = root.querySelector(
            '.guide-help-index a[href="#guide-topic-prices"]',
          );
          const cards = [
            ...root.querySelectorAll(":scope > details[data-help-topic]"),
          ];
          const state = () =>
            JSON.stringify(cards.map((card) => [card.hidden, card.open]));
          const preferences = JSON.stringify(
            window.GuidePage.current().preferences,
          );
          const controller = window.initGuideHelp("fish");
          if (!controller || !link) {
            throw Error("Expected complete final fish help bindings");
          }
          const beforeInactive = state();
          window.GuidePage.deactivate();
          search.value = "__late_inactive_help__";
          search.dispatchEvent(new Event("input", { bubbles: true }));
          link.dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          );
          const inactiveUnchanged = state() === beforeInactive;
          window.GuidePage.activate({ view: "info" });
          search.value = "";
          search.dispatchEvent(new Event("input", { bubbles: true }));
          window.GuidePage.dispose();
          const afterDispose = root.innerHTML;
          search.value = "__late_disposed_help__";
          search.dispatchEvent(new Event("input", { bubbles: true }));
          link.dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          );
          const opened = controller.open("prices");
          return {
            inactiveUnchanged,
            disposed: window.GuidePage.isDisposed(),
            retainedControlsRejected:
              root.innerHTML === afterDispose && !opened,
            preferencesUnchanged:
              JSON.stringify(window.GuidePage.current().preferences) ===
              preferences,
            tools: root.querySelectorAll(".guide-help-tools").length,
            indexes: root.querySelectorAll(".guide-help-index").length,
            reinitializationRejected: window.initGuideHelp("fish") === null,
          };
        });
        assert(
          result.inactiveUnchanged &&
            result.disposed &&
            result.retainedControlsRejected &&
            result.preferencesUnchanged &&
            result.reinitializationRejected,
        );
        assert.equal(result.tools, 0);
        assert.equal(result.indexes, 0);
        return result;
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function damagedStorage(browser, url, protocol) {
  if (reuseContext({ protocol, scope: "damaged-storage" })) {
    return;
  }
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  const identity = { protocol, scope: "damaged-storage" };
  observe(page, identity);
  await context.addInitScript(
    ({ stateKey, environmentKey }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(stateKey, "{invalid-json");
      localStorage.setItem(environmentKey, "{invalid-json");
    },
    { stateKey, environmentKey },
  );
  try {
    await page.goto(url + "#/fish/prices", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await framesSettled(page);
    await check(
      page,
      identity,
      "damaged current storage starts with valid empty conditions",
      async () => {
        const value = await snapshot(page);
        for (const selected of Object.values(value.professions)) {
          assert.deepEqual(selected, { level5: null, level10: null });
        }
        for (const [key, active] of Object.entries(value.events)) {
          key === "fishingEvents"
            ? assert.deepEqual(active, [])
            : assert.equal(active, false);
        }
        await profession(page, "farming", "1");
        const saved = await page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)),
          stateKey,
        );
        assert.equal(saved.schemaVersion, 1);
        assert.equal(saved.professions.farming.level5, "1");
        return { malformedIgnored: true, newChoiceStored: true };
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function readonlyStorage(browser, url, protocol) {
  if (reuseContext({ protocol, scope: "readonly-storage" })) {
    return;
  }
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  const identity = { protocol, scope: "readonly-storage" };
  observe(page, identity);
  await context.addInitScript(
    ({ stateKey }) => {
      if (window !== top) {
        return;
      }
      const professions = Object.fromEntries(
        ["farming", "foraging", "fishing", "mining", "combat"].map((skill) => [
          skill,
          { level5: null, level10: null },
        ]),
      );
      professions.farming = { level5: "1", level10: "4" };
      localStorage.setItem(
        stateKey,
        JSON.stringify({
          schemaVersion: 1,
          revision: 30,
          professions,
          events: {
            bearKnowledge: false,
            susan: false,
            rivera: false,
            artifactGuide: true,
            goldenCracker: false,
            fishingEvents: [],
          },
        }),
      );
      Storage.prototype.removeItem = function () {
        throw new DOMException("Test removal denied", "SecurityError");
      };
      Storage.prototype.setItem = function () {
        throw new DOMException("Test write denied", "SecurityError");
      };
    },
    { stateKey },
  );
  try {
    await page.goto(url + "#/animals/products", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const frame = await framesSettled(page);
    await check(
      page,
      identity,
      "read-only storage does not block reading valid current conditions",
      async () => {
        const value = await snapshot(page);
        assert.deepEqual(value.professions.farming, {
          level5: "1",
          level10: "4",
        });
        assert.equal(value.events.artifactGuide, true);
        await globalAgreement(page, frame);
        return {
          writesAndRemovalDenied: true,
          existingGlobalConditionRead: true,
        };
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function standalone(browser, baseUrl, protocol, profile, file) {
  if (reuseContext({ protocol, scope: "standalone", profile, file })) {
    return;
  }
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  const identity = { protocol, scope: "standalone", profile, file };
  page.setDefaultTimeout(20000);
  observe(page, identity);
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(
      () =>
        window.GuideConditionsPanel &&
        window.GuideConditionRuntime &&
        document.querySelector("[data-guide-global-controls]")?.dataset
          .guideMounted === "1",
    );
    await check(
      page,
      identity,
      "independent report uses shared controls and omits redundant displays",
      async () => {
        const presentation = await assertPresentation(page);
        for (const id of [
          "app-profession-picker",
          "app-event-picker",
          "app-assumption-picker",
        ]) {
          assert(await page.locator("#" + id).isVisible());
        }
        await profession(page, "farming", "1", "4");
        await profession(page, "fishing", "6", "8");
        await event(page, "artifactGuide", true);
        await event(page, "goldenCracker", true);
        await assumption(page, "coalPrice", 37.5);
        await assumption(page, "hayPrice", 75);
        await assumption(page, "dailyLuck", 0.05);
        const current = await snapshot(page);
        assert.deepEqual(current.assumptions, {
          coalPrice: 37.5,
          hayPrice: 75,
          dailyLuck: 0.05,
        });
        assert.deepEqual(current.professions.farming, {
          level5: "1",
          level10: "4",
        });
        assert.deepEqual(current.professions.fishing, {
          level5: "6",
          level10: "8",
        });
        assert.equal(current.events.artifactGuide, true);
        assert.equal(current.events.goldenCracker, true);
        return {
          conditions: current,
          container: "standalone",
          sharedComponent: true,
          presentation,
        };
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function standaloneSusan(browser, url, protocol) {
  if (reuseContext({ protocol, scope: "standalone-susan" })) {
    return;
  }
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const page = await context.newPage();
  const identity = { protocol, scope: "standalone-susan" };
  page.setDefaultTimeout(20000);
  observe(page, identity);
  const ready = () =>
    page.waitForFunction(
      () =>
        window.GuideConditionsPanel &&
        window.GuideConditionRuntime &&
        document.querySelector("[data-guide-global-controls]")?.dataset
          .guideMounted === "1",
    );
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await ready();
    await check(
      page,
      identity,
      "Susan condition recomputes in the same report and preserves legal current choices on reload",
      async () => {
        const original = page.url();
        await page.evaluate(() => (window.__susanDocumentIdentity = "same"));
        await profession(page, "farming", "1", "4");
        await event(page, "susan", true);
        await page.waitForFunction(
          () => window.GuideConditionRuntime.current().events.susan === true,
        );
        assert.equal(page.url(), original);
        assert.equal(
          await page.evaluate(() => window.__susanDocumentIdentity),
          "same",
        );
        await profession(page, "farming", "0", "2");
        await event(page, "artifactGuide", true);
        await page.reload({ waitUntil: "domcontentloaded" });
        await ready();
        let value = await snapshot(page);
        assert.deepEqual(value.professions.farming, {
          level5: "0",
          level10: "2",
        });
        assert.equal(value.events.artifactGuide, true);
        assert.equal(value.events.susan, true);
        assert.equal(page.url(), original);
        await page.evaluate(
          () => (window.__susanDocumentIdentity = "retained"),
        );
        await event(page, "susan", false);
        await page.waitForFunction(
          () => window.GuideConditionRuntime.current().events.susan === false,
        );
        assert.equal(page.url(), original);
        assert.equal(
          await page.evaluate(() => window.__susanDocumentIdentity),
          "retained",
        );
        value = await snapshot(page);
        assert.deepEqual(value.professions.farming, {
          level5: "0",
          level10: "2",
        });
        assert.equal(value.events.artifactGuide, true);
        return {
          sameDocumentOnToggle: true,
          profession: { level5: "0", level10: "2" },
          artifactGuide: true,
          susanAfterReturn: false,
        };
      },
    );
  } finally {
    await context.close();
    save();
  }
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "Verification is scoped to Windows Chrome",
  );
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((request, response) => {
    try {
      const name = new URL(request.url, "http://localhost").pathname;
      if (handbookPaths.has(name) || name === "/") {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(bytes);
      } else if (name === "/away.html") {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(
          '<!doctype html><html><meta charset="utf-8"><title>' +
            "Browser check destination</title><p>" +
            "Independent browser verification page.</p></html>",
        );
      } else if (name === "/favicon.ico") {
        response.statusCode = 204;
        response.end();
      } else if (name.startsWith("/reports/")) {
        const file = reportRequestPath(buildRoot, name);
        if (!file) {
          throw new Error("Unknown standalone report URL");
        }
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(fs.readFileSync(file));
      } else {
        response.statusCode = 404;
        response.end("Not found");
      }
    } catch {
      response.statusCode = 404;
      response.end("Not found");
    }
  });
  await listenHttp(server);
  const origin = "http://127.0.0.1:" + server.address().port;
  const urls = {
    file: pathToFileURL(candidate).href,
    http: origin + "/index.html",
  };
  report.entryPoints = urls;
  const awayFile = path.join(temp, "away.html");
  fs.writeFileSync(
    awayFile,
    '<!doctype html><html><meta charset="utf-8"><title>' +
      "Browser check destination</title><p>" +
      "Independent browser verification page.</p></html>",
  );
  const awayUrls = {
    file: pathToFileURL(awayFile).href,
    http: origin + "/away.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      ignoreDefaultArgs: ["--disable-back-forward-cache"],
      env: { ...process.env, TEMP: temp, TMP: temp },
      args: ["--force-device-scale-factor=1"],
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      if (selectedCases.length) {
        for (const caseId of selectedCases) {
          try {
            await handbook(
              browser,
              urls[protocol],
              protocol,
              awayUrls[protocol],
              caseId,
            );
          } catch (error) {
            if (
              !report.checks.some(
                (check) =>
                  check.protocol === protocol &&
                  check.caseId === caseId &&
                  check.status === "failed",
              )
            ) {
              report.checks.push({
                protocol,
                scope: "handbook",
                caseId,
                name: FOCUSED_CASES[caseId],
                status: "failed",
                error: error.stack,
              });
            }
            console.error(
              protocol + " " + caseId + " failed: " + error.message,
            );
          }
        }
        continue;
      }
      if (scope !== "standalone") {
        try {
          await bootstrapRejection(browser, urls[protocol], protocol);
        } catch (error) {
          if (
            !report.checks.some(
              (check) =>
                check.protocol === protocol &&
                check.scope === "startup-context" &&
                check.status === "failed",
            )
          ) {
            report.checks.push({
              protocol,
              scope: "startup-context",
              name: "initialization",
              status: "failed",
              error: error.stack,
            });
          }
          console.error(protocol + " startup context failed: " + error.message);
        }
        try {
          await handbook(browser, urls[protocol], protocol, awayUrls[protocol]);
        } catch (error) {
          if (
            !report.checks.some(
              (check) =>
                check.protocol === protocol &&
                check.scope === "handbook" &&
                check.status === "failed",
            )
          ) {
            report.checks.push({
              protocol,
              scope: "handbook",
              name: "initialization",
              status: "failed",
              error: error.stack,
            });
          }
          console.error(protocol + " handbook failed: " + error.message);
        }
        try {
          await damagedStorage(browser, urls[protocol], protocol);
        } catch (error) {
          if (
            !report.checks.some(
              (check) =>
                check.protocol === protocol &&
                check.scope === "damaged-storage" &&
                check.status === "failed",
            )
          ) {
            report.checks.push({
              protocol,
              scope: "damaged-storage",
              name: "initialization",
              status: "failed",
              error: error.stack,
            });
          }
          console.error(protocol + " damaged storage failed: " + error.message);
        }
        if (scope === "all") {
          try {
            await readonlyStorage(browser, urls[protocol], protocol);
          } catch (error) {
            if (
              !report.checks.some(
                (check) =>
                  check.protocol === protocol &&
                  check.scope === "readonly-storage" &&
                  check.status === "failed",
              )
            ) {
              report.checks.push({
                protocol,
                scope: "readonly-storage",
                name: "initialization",
                status: "failed",
                error: error.stack,
              });
            }
            console.error(
              protocol + " readonly storage failed: " + error.message,
            );
          }
        }
      }
      if (scope !== "handbook") {
        for (const profile of ["vanilla", "modded"]) {
          for (const file of reportFiles) {
            const url = reportUrl(
              buildRoot,
              profile,
              file,
              urls[protocol],
            ).href;
            try {
              await standalone(browser, url, protocol, profile, file);
            } catch (error) {
              if (
                !report.checks.some(
                  (check) =>
                    check.protocol === protocol &&
                    check.scope === "standalone" &&
                    check.profile === profile &&
                    check.file === file &&
                    check.status === "failed",
                )
              ) {
                report.checks.push({
                  protocol,
                  scope: "standalone",
                  profile,
                  file,
                  name: "initialization",
                  status: "failed",
                  error: error.stack,
                });
              }
              console.error(
                protocol +
                  " " +
                  profile +
                  " " +
                  file +
                  " failed: " +
                  error.message,
              );
            }
          }
        }
      }
      if (scope !== "handbook") {
        const url = reportUrl(
          buildRoot,
          "modded",
          reportFiles[2],
          urls[protocol],
        ).href;
        try {
          await standaloneSusan(browser, url, protocol);
        } catch (error) {
          if (
            !report.checks.some(
              (check) =>
                check.protocol === protocol &&
                check.scope === "standalone-susan" &&
                check.status === "failed",
            )
          ) {
            report.checks.push({
              protocol,
              scope: "standalone-susan",
              name: "initialization",
              status: "failed",
              error: error.stack,
            });
          }
          console.error(
            protocol + " standalone Susan failed: " + error.message,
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
  if (selectedCases.length) {
    report.selection.execution = selectedCases.flatMap((caseId) =>
      ["file", "http"].map((protocol) => ({
        caseId,
        protocol,
        count: report.checks.filter(
          (check) =>
            check.caseId === caseId &&
            check.protocol === protocol &&
            check.name === FOCUSED_CASES[caseId],
        ).length,
      })),
    );
    for (const entry of report.selection.execution) {
      if (entry.count !== 1) {
        report.checks.push({
          ...entry,
          scope: "selection",
          name: FOCUSED_CASES[entry.caseId],
          status: "failed",
          error:
            "An exactly selected case must execute once per protocol; actual " +
            entry.count,
        });
      }
    }
  }
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.coverage = coverage();
  report.status =
    report.counts.failed ||
    report.counts.pageErrors ||
    report.counts.consoleErrors ||
    report.counts.failedRequests ||
    !report.coverage.complete
      ? "failed"
      : "passed";
  save();
  console.log(
    JSON.stringify({ status: report.status, counts: report.counts, output }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  save();
  console.error(error.stack);
  process.exitCode = 1;
});
