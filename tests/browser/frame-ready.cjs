// Real generated documents and real MessageEvent.source, including WebKit.
// No product source overlays. Explicit fault messages test the existing protocol.
"use strict";

const fs = require("node:fs");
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
        "webkit",
        "engines",
        "devices",
        "reuse-passed",
      ].includes(key) &&
      process.argv[i + 1] &&
      !args[key],
    "Explicit unique --name value required",
  );
  args[key] = ["engines", "devices"].includes(key)
    ? process.argv[i + 1]
    : path.resolve(process.argv[i + 1]);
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
const buildRoot = args["build-root"];
assert(
  fs.statSync(buildRoot).isDirectory(),
  "Actual build root must be a directory",
);
const bytes = fs.readFileSync(args.candidate);
const book = readHandbook(args.candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { webkit, chromium } = require(args.playwright);
const profiles = ["vanilla", "modded"];
const engines = (
  args.engines || (args.webkit ? "webkit,chrome" : "chrome")
).split(",");
const devices = (args.devices || "pc").split(",");
assert(
  engines.length &&
    new Set(engines).size === engines.length &&
    engines.every((id) => ["chrome", "webkit"].includes(id)),
);
assert(
  devices.length &&
    new Set(devices).size === devices.length &&
    devices.every((id) => ["pc"].includes(id)),
);
if (engines.includes("webkit")) {
  assert(args.webkit);
}
const routes = {
  planting: "crops/planting/spring",
  processing: "processing/crops/spring",
  fish: "fish/prices",
  animals: "animals/farming",
  cooking: "cooking/catalogue",
};
const standalone = {
  planting: {
    filename: "星露谷Mod收益全表.html",
    context: {},
    selector: "#season-spring-all table",
  },
  processing: {
    filename: "星露谷四季加工优先级.html",
    context: {},
    selector: "#priority-spring-matrix",
  },
  fish: {
    filename: "星露谷Mod鱼类价格.html",
    context: {
      view: "prices",
    },
    selector: "#raw-fish-table",
  },
};
const reportFiles = new Map();
for (const profile of profiles) {
  for (const [kind, { filename }] of Object.entries(standalone)) {
    const filenamePath = reportPath(buildRoot, profile, filename);
    reportFiles.set("/reports/" + profile + "/" + kind + ".html", {
      path: filenamePath,
      bytes: fs.readFileSync(filenamePath),
    });
  }
}
const report = {
  schemaVersion: 1,
  batch: "page-startup",
  startedAt: new Date().toISOString(),
  candidate: args.candidate,
  bytes: bytes.length,
  buildRoot,
  scope:
    "Actual candidate and six actual same-batch standalone reports; " +
    "explicit engines and desktop viewport selection. Embedded " +
    "startup, source identity, cached return, disposal and retry; " +
    "standalone startup and no parent ready. No source overlays or " +
    "performance claim.",
  selection: {
    engines,
    devices,
  },
  environments: [],
  checks: [],
};
fs.mkdirSync(args.temp, {
  recursive: true,
});
fs.mkdirSync(path.dirname(args.output), {
  recursive: true,
});
const save = () =>
  fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + "\n");
// A repaired module does not invalidate an already accepted, byte-identical
// document. Reuse is explicit and preserves the original sampling identity.
const prior = args["reuse-passed"]
  ? JSON.parse(fs.readFileSync(args["reuse-passed"], "utf8"))
  : null;
const priorBook = prior ? readHandbook(prior.candidate) : null;
if (prior) {
  assert.equal(
    typeof prior.buildRoot,
    "string",
    "Previous build root required",
  );
  assert.equal(
    Buffer.byteLength(priorBook.source),
    prior.bytes,
    "Previous startup artifact remains available",
  );
  const shell = (source) =>
    source.match(/<script id="app-script">([\s\S]*?)<\/script>/)?.[1];
  assert.equal(
    shell(priorBook.source),
    shell(book.source),
    "Reused startup flows require identical complete shell controller",
  );
  report.reuse = {
    sourceReceipt: args["reuse-passed"],
    sourceArtifact: prior.candidate,
    sourceBytes: prior.bytes,
    method:
      "Only passed cases with identical full target/alternate pages or " +
      "standalone report bytes and the same Chrome version are reused; " +
      "original sample identity is preserved.",
  };
}
function reusePassed(mode, identity, version) {
  if (!prior) {
    return false;
  }
  const check = prior.checks.find(
    (check) =>
      check.status === "passed" &&
      check.mode === mode &&
      Object.entries(identity).every(([key, value]) => check[key] === value),
  );
  if (
    !check ||
    !prior.environments.some(
      (item) => item.engine === identity.engine && item.version === version,
    )
  ) {
    return false;
  }
  const { profile, kind } = identity;
  if (mode === "embedded") {
    const alternate = kind === "animals" ? "cooking" : "animals";
    for (const current of [kind, alternate]) {
      if (
        priorBook.profiles[profile].pages[current] !==
        book.profiles[profile].pages[current]
      ) {
        return false;
      }
    }
  } else {
    const filename = standalone[kind].filename;
    const previous = fs.readFileSync(
      reportPath(prior.buildRoot, profile, filename),
    );
    if (
      !previous.equals(
        reportFiles.get("/reports/" + profile + "/" + kind + ".html").bytes,
      )
    ) {
      return false;
    }
  }
  report.checks.push({
    ...check,
    reusedEvidence: {
      receipt: args["reuse-passed"],
      artifact: prior.candidate,
      bytes: prior.bytes,
      targetAndDependenciesEqual: true,
    },
  });
  save();
  return true;
}
async function settled(page, kind) {
  await page.waitForFunction(
    (kind) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const api = f?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading")?.hidden &&
        f?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        f.contentWindow.GuidePageStartup?.current().phase === "ready" &&
        api.current().context.view ===
          (kind === "processing" ? "processing" : location.hash.split("/")[2])
      );
    },
    kind,
    {
      timeout: 30000,
      polling: 100,
    },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  return {
    host,
    frame: await host.contentFrame(),
  };
}
async function navigate(page, kind) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, "#/" + routes[kind]);
  return settled(page, kind);
}
async function receiptCount(page) {
  return page.evaluate(() => window.__readyReceipts.length);
}
async function waitReceipt(page, count) {
  await page.waitForFunction(
    (count) => window.__readyReceipts.length > count,
    count,
    {
      polling: 50,
      timeout: 5000,
    },
  );
}
async function readyVisible(page) {
  return page.evaluate(() => document.getElementById("app-loading").hidden);
}
async function startupReady(frame, kind, embedded) {
  const state = await frame.evaluate(() => ({
    startup: window.GuidePageStartup.current(),
    active: window.GuidePage.isActive(),
    disposed: window.GuidePage.isDisposed(),
  }));
  assert.deepEqual(state, {
    startup: {
      phase: "ready",
      kind,
      embedded,
    },
    active: true,
    disposed: false,
  });
  return state;
}
async function runCase(
  browser,
  url,
  { engine, device, profile, protocol, kind },
) {
  const context = await browser.newContext({
    viewport: {
      width: 1366,
      height: 768,
    },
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
            susan: profile === "modded_susan",
          },
          assumptions: {
            coalPrice: 250,
            hayPrice: 50,
            dailyLuck: 0,
          },
        }),
      );
      window.__readyReceipts = [];
      window.addEventListener(
        "message",
        (event) => {
          if (
            !["stardew-ready", "stardew-bootstrap-error"].includes(
              event.data?.type,
            )
          ) {
            return;
          }
          const host = [...document.querySelectorAll("iframe")].find(
            (f) => f.contentWindow === event.source,
          );
          window.__readyReceipts.push({
            type: event.data.type,
            protocol: event.data.protocolVersion,
            kind: event.data.kind,
            sourceFrameId: host?.id ?? null,
            sourceIsParent: event.source === window,
          });
        },
        true,
      );
    },
    {
      profile,
      packs,
    },
  );
  const page = await context.newPage();
  const entry = {
    mode: "embedded",
    engine,
    device,
    profile,
    protocol,
    kind,
    errors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => entry.errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") {
      entry.consoleErrors.push(m.text());
    }
  });
  page.on("requestfailed", (r) =>
    entry.failedRequests.push({
      url: r.url(),
      error: r.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url + "#/" + routes[kind], {
      waitUntil: "load",
      timeout: 45000,
    });
    const first = await settled(page, kind);
    const id = await first.host.getAttribute("id");
    assert.equal(
      id,
      "frame-" + profile + "-" + kind,
      "Correct actual scenario",
    );
    const cold = await page.evaluate(() => window.__readyReceipts);
    assert.equal(cold.length, 1);
    assert.deepEqual(cold[0], {
      type: "stardew-ready",
      protocol: 1,
      kind,
      sourceFrameId: id,
      sourceIsParent: false,
    });
    entry.coldReadySource = cold[0];
    assert.equal(
      await first.frame.evaluate(() => document.readyState),
      "complete",
    );
    entry.coldStartup = await startupReady(first.frame, kind, true);
    const alternate = kind === "animals" ? "cooking" : "animals";
    const other = await navigate(page, alternate);
    assert.equal(
      await first.frame.evaluate(() => window.GuidePage.isActive()),
      false,
    );
    const revision = await page.evaluate(() => {
      const r = window.GuideConditionRuntime;
      const next = r.selection();
      next.assumptions.coalPrice = 275;
      r.update(next);
      return r.current().revision;
    });
    await other.host.dispose();
    const returned = await navigate(page, kind);
    assert(
      await first.host.evaluate(
        (node) =>
          node === document.querySelector("#app-content iframe:not([hidden])"),
      ),
      "Same cached iframe returns",
    );
    await returned.frame.waitForFunction(
      (revision) => window.GuidePage.current().conditions.revision === revision,
      revision,
      {
        polling: 100,
      },
    );
    assert.equal(
      await returned.frame.evaluate(
        () => window.GuidePage.current().conditions.assumptions.coalPrice,
      ),
      275,
    );
    entry.cachedStartup = await startupReady(returned.frame, kind, true);
    entry.cachedReturnAndCurrentConditions = true;
    // Parent-origin error, wrong protocol and wrong page kind must not fail a healthy frame.
    let count = await receiptCount(page);
    await page.evaluate((kind) => {
      window.postMessage(
        {
          type: "stardew-bootstrap-error",
          protocolVersion: 1,
          kind,
        },
        "*",
      );
    }, kind);
    await waitReceipt(page, count);
    assert(await readyVisible(page));
    for (const invalid of [
      {
        protocolVersion: 2,
        kind,
      },
      {
        protocolVersion: 1,
        kind: kind === "fish" ? "planting" : "fish",
      },
    ]) {
      count = await receiptCount(page);
      await returned.frame.evaluate((value) => {
        parent.postMessage(
          {
            type: "stardew-bootstrap-error",
            ...value,
          },
          "*",
        );
      }, invalid);
      await waitReceipt(page, count);
      assert(await readyVisible(page));
    }
    entry.rejectedInvalidMessages = 3;
    // A genuine explicit failure stays failed despite a late ready from that same child.
    await returned.frame.evaluate((kind) => {
      parent.postMessage(
        {
          type: "stardew-bootstrap-error",
          protocolVersion: 1,
          kind,
        },
        "*",
      );
    }, kind);
    await page.locator("#app-load-retry").waitFor({
      state: "visible",
    });
    assert(await returned.host.evaluate((node) => node.hidden));
    count = await receiptCount(page);
    await returned.frame.evaluate((kind) => {
      parent.postMessage(
        {
          type: "stardew-ready",
          protocolVersion: 1,
          kind,
        },
        "*",
      );
    }, kind);
    await waitReceipt(page, count);
    assert(await page.locator("#app-load-retry").isVisible());
    const available = await navigate(page, alternate);
    await available.host.dispose();
    await page.evaluate((hash) => {
      location.hash = hash;
    }, "#/" + routes[kind]);
    await page.locator("#app-load-retry").waitFor({
      state: "visible",
    });
    await returned.host.evaluate((node) => {
      window.__retiredPage = {
        page: node.contentWindow.GuidePage,
        startup: node.contentWindow.GuidePageStartup,
      };
    });
    await page.locator("#app-load-retry").click();
    const retried = await settled(page, kind);
    assert.equal(
      await first.host.evaluate((node) => node.isConnected),
      false,
      "Retry discards old instance",
    );
    entry.retiredStartup = await page.evaluate(() => {
      const retired = window.__retiredPage;
      const state = {
        startup: retired.startup.current(),
        active: retired.page.isActive(),
        disposed: retired.page.isDisposed(),
      };
      delete window.__retiredPage;
      return state;
    });
    assert.deepEqual(
      entry.retiredStartup,
      {
        startup: {
          phase: "disposed",
          kind,
          embedded: true,
        },
        active: false,
        disposed: true,
      },
      "Retry releases the old page and its common startup",
    );
    entry.retriedStartup = await startupReady(retried.frame, kind, true);
    assert.equal(
      await retried.frame.evaluate(
        () => window.GuidePage.current().conditions.assumptions.coalPrice,
      ),
      275,
    );
    const last = await page.evaluate(() => window.__readyReceipts.at(-1));
    assert.equal(last.type, "stardew-ready");
    assert.equal(last.sourceFrameId, id);
    assert.equal(last.sourceIsParent, false);
    entry.failureLateReadyAndRetry = true;
    await first.host.dispose();
    await returned.host.dispose();
    await retried.host.dispose();
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.consoleErrors, []);
    assert.deepEqual(entry.failedRequests, []);
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
  } finally {
    await context.close();
    report.checks.push(entry);
    save();
    console.log(
      JSON.stringify({
        mode: entry.mode,
        engine,
        profile,
        protocol,
        kind,
        status: entry.status,
        error: entry.error?.split("\n")[0],
      }),
    );
  }
}
async function runStandaloneCase(
  browser,
  url,
  { engine, device, profile, protocol, kind },
) {
  const context = await browser.newContext({
    viewport: {
      width: 1366,
      height: 768,
    },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(() => {
    window.__readyReceipts = [];
    window.addEventListener(
      "message",
      (event) => {
        if (
          ["stardew-ready", "stardew-bootstrap-error"].includes(
            event.data?.type,
          )
        ) {
          window.__readyReceipts.push({
            type: event.data.type,
            kind: event.data.kind,
            protocol: event.data.protocolVersion,
          });
        }
      },
      true,
    );
  });
  const page = await context.newPage();
  const entry = {
    mode: "standalone",
    engine,
    device,
    profile,
    protocol,
    kind,
    url,
    errors: [],
    consoleErrors: [],
    failedRequests: [],
  };
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => entry.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      entry.consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) =>
    entry.failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url, {
      waitUntil: "load",
      timeout: 45000,
    });
    await page.waitForFunction(
      () =>
        window.GuidePageStartup?.current().phase === "ready" &&
        window.GuidePage?.isActive(),
      null,
      {
        timeout: 30000,
        polling: 100,
      },
    );
    entry.startup = await startupReady(page, kind, false);
    entry.initialContext = await page.evaluate(
      () => window.GuidePage.current().context,
    );
    assert.deepEqual(
      entry.initialContext,
      standalone[kind].context,
      "Standalone uses its declared initial context",
    );
    assert.equal(
      await page.locator("html").getAttribute("data-guide-profile"),
      profile === "vanilla" ? "vanilla" : "modded",
    );
    assert(await page.locator("main").isVisible());
    if (kind === "planting") {
      const initial = page.locator('#season-spring details[data-panel="all"]');
      assert.equal(
        await initial.getAttribute("open"),
        null,
        "Standalone crop summaries begin collapsed",
      );
      await initial.locator(":scope > summary").click();
      entry.initialPresentation =
        "standalone collapsed crop list opened through its real summary";
    } else if (kind === "processing") {
      assert.equal(
        await page
          .locator("#priority-spring")
          .getAttribute("data-processing-view"),
        "compare",
      );
      entry.initialPresentation = "compare";
    } else {
      entry.initialPresentation = "prices";
    }
    const table = page.locator(standalone[kind].selector).first();
    assert(await table.isVisible(), "Initial standalone table is visible");
    await table.locator("tbody tr").first().waitFor({
      state: "visible",
    });
    entry.readyReceipts = await page.evaluate(() => window.__readyReceipts);
    assert.deepEqual(
      entry.readyReceipts,
      [],
      "Standalone must not post iframe ready or bootstrap messages",
    );
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.consoleErrors, []);
    assert.deepEqual(entry.failedRequests, []);
    entry.status = "passed";
  } catch (error) {
    entry.status = "failed";
    entry.error = error.stack;
  } finally {
    await context.close();
    report.checks.push(entry);
    save();
    console.log(
      JSON.stringify({
        mode: entry.mode,
        engine,
        profile,
        protocol,
        kind,
        status: entry.status,
        error: entry.error?.split("\n")[0],
      }),
    );
  }
}
async function main() {
  const handbookPaths = reportHandbookPaths(buildRoot, args.candidate);
  const server = http.createServer((req, res) => {
    const pathname = req.url?.split("?")[0];
    const standaloneReport = reportFiles.get(pathname);
    if (handbookPaths.has(pathname)) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (standaloneReport) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(standaloneReport.bytes);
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
    file: pathToFileURL(args.candidate).href,
    http: origin + "/index.html",
  };
  try {
    for (const engine of engines) {
      const type = engine === "webkit" ? webkit : chromium;
      const executablePath = engine === "webkit" ? args.webkit : args.chrome;
      const browser = await type.launch({
        headless: true,
        executablePath,
        env: {
          ...process.env,
          TEMP: args.temp,
          TMP: args.temp,
        },
      });
      report.environments.push({
        engine,
        version: browser.version(),
        executablePath,
        platform: process.platform,
      });
      try {
        for (const device of devices) {
          for (const protocol of ["file", "http"]) {
            for (const profile of profiles) {
              for (const kind of Object.keys(routes)) {
                const identity = {
                  engine,
                  device,
                  protocol,
                  profile,
                  kind,
                };
                if (!reusePassed("embedded", identity, browser.version())) {
                  await runCase(browser, urls[protocol], identity);
                }
              }
            }
          }
        }
        for (const device of devices) {
          for (const protocol of ["file", "http"]) {
            for (const profile of profiles) {
              for (const kind of Object.keys(standalone)) {
                const pathname = "/reports/" + profile + "/" + kind + ".html";
                const url =
                  protocol === "file"
                    ? pathToFileURL(reportFiles.get(pathname).path).href
                    : origin + pathname;
                const identity = {
                  engine,
                  device,
                  protocol,
                  profile,
                  kind,
                };
                if (!reusePassed("standalone", identity, browser.version())) {
                  await runStandaloneCase(browser, url, identity);
                }
              }
            }
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await new Promise((r) => server.close(r));
  }
  report.finishedAt = new Date().toISOString();
  const expectedEmbedded =
    engines.length *
    devices.length *
    2 *
    profiles.length *
    Object.keys(routes).length;
  const expectedStandalone =
    engines.length *
    devices.length *
    2 *
    profiles.length *
    Object.keys(standalone).length;
  const count = (mode) => ({
    passed: report.checks.filter(
      (c) => c.mode === mode && c.status === "passed",
    ).length,
    failed: report.checks.filter(
      (c) => c.mode === mode && c.status === "failed",
    ).length,
    expected: mode === "embedded" ? expectedEmbedded : expectedStandalone,
  });
  report.counts = {
    passed: report.checks.filter((c) => c.status === "passed").length,
    failed: report.checks.filter((c) => c.status === "failed").length,
    reused: report.checks.filter((c) => c.reusedEvidence).length,
    newlyExecuted: report.checks.filter((c) => !c.reusedEvidence).length,
    expected: expectedEmbedded + expectedStandalone,
    embedded: count("embedded"),
    standalone: count("standalone"),
  };
  report.status =
    report.counts.passed === expectedEmbedded + expectedStandalone &&
    report.counts.failed === 0 &&
    report.counts.embedded.passed === expectedEmbedded &&
    report.counts.standalone.passed === expectedStandalone
      ? "passed"
      : "failed";
  save();
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((e) => {
  report.status = "failed";
  report.fatalError = e.stack;
  save();
  console.error(e);
  process.exitCode = 1;
});
