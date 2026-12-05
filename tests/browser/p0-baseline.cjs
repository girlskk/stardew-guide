/* P0.1 actual-artifact Chrome baseline. No source overlays or product mutations.
 * Inputs: --candidate index.html --output directory --temporary-root directory
 *         --playwright installed-module-path --chrome executable-path
 * --width 1366|1920, --kinds planting,processing and --protocols http narrow performance-only coverage.
 * --measure-groups JSON-file times only explicit five-field identities,
 * retaining the full navigation sequence as untimed preparation.
 * --repetitions defaults to 5; --smoke runs one pass for harness diagnostics only.
 * Output belongs to checks; Chromium profiles belong to .build. No dependencies installed.
 */
"use strict";
const { listenHttp } = require("../helpers/listen-http.cjs");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, value, i, all) => {
    if (value.startsWith("--")) {
      pairs.push([
        value.slice(2),
        all[i + 1]?.startsWith("--") || !all[i + 1] ? true : all[i + 1],
      ]);
    }
    return pairs;
  }, []),
);
const {
  buildSelection,
  navigationPlan,
  summarize,
  validateCoverage,
} = require("../helpers/performance-coverage.cjs");
const {
  FRAME_ACCESS_METHOD,
  frameForId,
  markCachedFrame,
  cachedFrameIdentity,
  twoAnimationFrames,
} = require("../helpers/performance-frame-access.cjs");
if (args["measure-groups"] !== undefined) {
  assert.equal(
    typeof args["measure-groups"],
    "string",
    "--measure-groups requires a JSON file",
  );
}
const selection = buildSelection(
  args,
  args["measure-groups"] === undefined
    ? undefined
    : JSON.parse(
        fs
          .readFileSync(path.resolve(args["measure-groups"]), "utf8")
          .replace(/^\uFEFF/, ""),
      ),
);
const navigation = navigationPlan(selection);
for (const key of [
  "candidate",
  "output",
  "temporary-root",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temp = path.resolve(args["temporary-root"]);
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const bytes = fs.readFileSync(candidate);
const payload = JSON.parse(
  bytes
    .toString("utf8")
    .match(
      /<script id="app-payload" type="application\/json">([\s\S]*?)<\/script>/,
    )[1],
);
assert.deepEqual(
  Object.keys(payload).sort(),
  ["definitions", "pieces", "profiles"],
  "Current common-page candidate is required",
);
const profiles = payload.profiles;
const packs = profiles.modded.contentPacks.map((p) => p.id);
assert(
  args["conditions-v1"] === undefined ||
    args["conditions-v1"] === true ||
    args["conditions-v1"] === "true",
  "Only current condition fixtures are supported",
);
assert(
  args["performance-only"],
  "Functional acceptance uses global-features.cjs; this entry measures navigation only",
);
const { chromium } = require(path.resolve(args.playwright));
const repetitions = args.smoke ? 1 : Number(args.repetitions || 5);
assert(repetitions >= 1 && Number.isInteger(repetitions));
const report = {
  schemaVersion: 1,
  batch: args.batch || "current",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    modifiedAt: fs.statSync(candidate).mtime.toISOString(),
  },
  environment: {
    platform: process.platform,
    os: os.release(),
    cpu: os.cpus()[0]?.model,
    logicalCpus: os.cpus().length,
    totalMemoryBytes: os.totalmem(),
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    mode: "headless",
    deviceScaleFactor: 1,
    pageScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodology: {
    selectedProtocols: selection.protocols,
    selectedViewports: selection.viewports.map(
      (view) => `${view.width}x${view.height}`,
    ),
    selectedKinds: selection.kinds,
    coldKind: selection.coldKind,
    repetitions,
    diagnosticOnly: !!args.smoke,
    functionalFlowsEnabled: !args["performance-only"],
    browserCache:
      "new isolated context per repetition; fresh storage except explicit " +
      "scenario fixture; same browser process; OS filesystem cache not " +
      "flushed",
    conditionState:
      "current global schema; farming 1/4; other skills empty; Susan follows declared scenario",
    coldEntry:
      "navigation start to shell-ready and two animation frames in the " +
      "declared cold frame; includes file/HTTP parsing, inert HTML host " +
      "access, initialization and painting opportunity",
    firstPageEntry:
      "UI click to ready and two animation frames; first load of selected pages following the declared cold page",
    cachedReturn:
      "UI navigation from another page to previously mounted target and two " +
      "animation frames; iframe node identity verified",
    frameAccess: FRAME_ACCESS_METHOD,
    timer:
      "page performance.now; UI automation dispatch/wait overhead included " +
      "for interaction timings; not pure model or browser CPU time",
    memory: "DOM and iframe counts are counts, not memory estimates",
    functionalScope:
      "current actual-page navigation; independent rules and functional acceptance are separate",
  },
  runs: [],
  checks: [],
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  screenshots: [],
  summaries: [],
};
if (selection.measureGroups) {
  report.methodology.selectedMeasureGroups = selection.measureGroups;
  report.navigationExecution = { contexts: navigation };
  report.preparations = [];
  report.navigationTrace = [];
}
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-baseline.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const routes = {
  planting: ["crops", "种植收益规划"],
  processing: ["processing", "作物加工图鉴"],
  fish: ["fish", "鱼类图鉴"],
  animals: ["animals", "饲养收益"],
  cooking: ["cooking", "料理图鉴"],
};
async function settle(page, profile, kind) {
  const id =
    "frame-" + (profile === "vanilla" ? "vanilla" : "modded") + "-" + kind;
  await page.waitForFunction(
    (id) => {
      const f = document.getElementById(id);
      return (
        f &&
        !f.hidden &&
        document.getElementById("app-loading").hidden &&
        f.contentDocument?.documentElement?.dataset.appKind
      );
    },
    id,
    { timeout: 60000 },
  );
  const frame = await frameForId(page, id);
  await twoAnimationFrames(frame);
  return frame;
}
async function navigate(page, profile, kind, timed = true) {
  const [domain, label] = routes[kind];
  const started = timed
    ? await page.evaluate(() => performance.now())
    : undefined;
  await page.locator('[data-domain="' + domain + '"]').click();
  await page
    .locator("#app-tabs")
    .getByRole("button", { name: label, exact: true })
    .click();
  const frame = await settle(page, profile, kind);
  return {
    frame,
    ...(timed
      ? {
          milliseconds: await page.evaluate(
            (start) => performance.now() - start,
            started,
          ),
        }
      : {}),
  };
}
async function measure(page, kind) {
  return page.evaluate((kind) => {
    const f = document.querySelector("#app-content iframe:not([hidden])");
    const doc = f.contentDocument;
    return {
      activeKind: doc.documentElement.dataset.appKind,
      mountedFrames: document.querySelectorAll("#app-content iframe").length,
      activeFrameElements: doc.querySelectorAll("*").length,
      allMountedFrameElements: [
        ...document.querySelectorAll("#app-content iframe"),
      ].reduce(
        (n, frame) =>
          n + (frame.contentDocument?.querySelectorAll("*").length || 0),
        0,
      ),
      shellElements: document.querySelectorAll("*").length,
      observedViewport: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
        visualScale: visualViewport.scale,
      },
      shellHorizontalOverflow:
        document.documentElement.scrollWidth > innerWidth + 1,
      activeFrameHorizontalOverflow:
        doc.documentElement.scrollWidth > f.clientWidth + 1,
      visibleRows: [...doc.querySelectorAll("tbody tr")].filter((e) =>
        e.checkVisibility(),
      ).length,
    };
  }, kind);
}
async function screenshot(page, identity, name) {
  const file = `${identity.protocol}-${identity.viewport}-${identity.profile}-${name}.png`;
  await page.screenshot({ path: path.join(output, file) });
  report.screenshots.push({
    ...identity,
    name,
    file,
    visualInspection: "pending",
  });
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "Windows Chrome baseline must run on Windows",
  );
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html" || req.url === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(bytes);
    } else if (req.url === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end("Not found");
    }
  });
  await listenHttp(server);
  const baseUrls = {
    file: pathToFileURL(candidate).href,
    http: `http://127.0.0.1:${server.address().port}/index.html`,
  };
  report.entryPoints = baseUrls;
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: { ...process.env, TEMP: temp, TMP: temp },
    args: ["--force-device-scale-factor=1"],
  });
  report.environment.chrome = browser.version();
  try {
    for (const plannedContext of navigation) {
      const { protocol, profile } = plannedContext;
      const viewport = selection.viewports.find(
        (view) => `${view.width}x${view.height}` === plannedContext.viewport,
      );
      const identity = { protocol, viewport: plannedContext.viewport, profile };
      console.log("START " + JSON.stringify(identity));
      for (let repetition = 1; repetition <= repetitions; repetition++) {
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: 1,
          locale: "zh-CN",
          timezoneId: "Asia/Shanghai",
          reducedMotion: "no-preference",
        });
        // Seed the scenario fixture once per fresh context; reload must use actual saved settings.
        await context.addInitScript(
          ({ packs, susan }) => {
            if (window !== top) {
              return;
            }
            localStorage.setItem(
              "stardew-guide-environment-v3",
              JSON.stringify({ contentPacks: packs }),
            );
            localStorage.setItem(
              "stardew-guide-conditions-v1",
              JSON.stringify({
                schemaVersion: 1,
                revision: 0,
                professions: {
                  farming: { level5: "1", level10: "4" },
                  foraging: { level5: null, level10: null },
                  fishing: { level5: null, level10: null },
                  mining: { level5: null, level10: null },
                  combat: { level5: null, level10: null },
                },
                events: {
                  susan,
                  bearKnowledge: false,
                  rivera: false,
                  artifactGuide: false,
                  goldenCracker: false,
                  fishingEvents: [],
                },
              }),
            );
          },
          {
            packs: profile === "vanilla" ? [] : packs,
            susan: profile === "modded_susan",
          },
        );
        const page = await context.newPage();
        page.setDefaultTimeout(20000);
        page.on("console", (msg) => {
          if (msg.type() === "error") {
            report.consoleErrors.push({
              ...identity,
              repetition,
              text: msg.text(),
            });
          }
        });
        page.on("pageerror", (error) =>
          report.pageErrors.push({
            ...identity,
            repetition,
            error: error.message,
          }),
        );
        page.on("requestfailed", (request) =>
          report.failedRequests.push({
            ...identity,
            repetition,
            url: request.url(),
            error: request.failure()?.errorText,
          }),
        );
        try {
          const record = async (step, milliseconds) => {
            const observation = {
              ...identity,
              repetition,
              kind: step.kind,
              operation: step.operation,
              ...(step.fromKind ? { fromKind: step.fromKind } : {}),
              ...(step.measured ? { milliseconds } : {}),
              ...(await measure(page, step.kind)),
            };
            if (selection.measureGroups) {
              observation.status = "passed";
              if (step.operation === "cached-return") {
                observation.cachedFrameIdentityVerified = true;
              }
              report.navigationTrace.push({
                ...identity,
                repetition,
                kind: step.kind,
                operation: step.operation,
                ...(step.fromKind ? { fromKind: step.fromKind } : {}),
                measured: step.measured,
              });
            }
            (step.measured ? report.runs : report.preparations).push(
              observation,
            );
          };
          const initialRoute = {
            planting: "#/crops/planting/spring",
            processing: "#/processing/crops/spring",
            fish: "#/fish/prices",
            animals: "#/animals/farming",
            cooking: "#/cooking/catalogue",
          }[selection.coldKind];
          await page.goto(baseUrls[protocol] + initialRoute, {
            waitUntil: "domcontentloaded",
            timeout: 60000,
          });
          await settle(page, profile, selection.coldKind);
          const coldStep = plannedContext.sequence[0];
          await record(
            coldStep,
            coldStep.measured
              ? await page.evaluate(() => performance.now())
              : undefined,
          );
          for (const kind of selection.kinds.slice(1)) {
            const step = plannedContext.sequence.find(
              (step) =>
                step.kind === kind && step.operation === "first-page-entry",
            );
            const run = await navigate(page, profile, kind, step.measured);
            await record(step, run.milliseconds);
          }
          let fromKind = selection.kinds.at(-1);
          for (const kind of selection.kinds) {
            assert.notEqual(
              fromKind,
              kind,
              "cached return starts on another selected page",
            );
            const cachedId =
              "frame-" +
              (profile === "vanilla" ? "vanilla" : "modded") +
              "-" +
              kind;
            await markCachedFrame(page, cachedId);
            const step = plannedContext.sequence.find(
              (step) =>
                step.kind === kind && step.operation === "cached-return",
            );
            const run = await navigate(page, profile, kind, step.measured);
            assert.equal(await cachedFrameIdentity(page, cachedId), "kept");
            await record(step, run.milliseconds);
            fromKind = kind;
          }
        } catch (error) {
          report.checks.push({
            ...identity,
            repetition,
            name: "scenario run",
            status: "failed",
            error: error.stack,
          });
          await screenshot(page, identity, "failure-" + repetition).catch(
            () => {},
          );
        } finally {
          await context.close();
          save();
        }
        console.log("DONE " + JSON.stringify({ ...identity, repetition }));
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.summaries = summarize(report);
  report.performanceCoverage = validateCoverage(report);
  report.finishedAt = new Date().toISOString();
  report.counts = {
    runs: report.runs.length,
    checksPassed: report.checks.filter((c) => c.status === "passed").length,
    checksFailed: report.checks.filter((c) => c.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  if (selection.measureGroups) {
    report.counts.preparations = report.preparations.length;
    report.counts.preparationsFailed = report.preparations.filter(
      (row) => row.status !== "passed",
    ).length;
  }
  report.status =
    report.counts.checksFailed ||
    report.pageErrors.length ||
    report.consoleErrors.length ||
    report.failedRequests.length
      ? "baseline-recorded-with-failures"
      : "baseline-recorded";
  save();
  console.log(
    JSON.stringify({ status: report.status, counts: report.counts, output }),
  );
  if (
    report.counts.checksFailed ||
    report.pageErrors.length ||
    report.consoleErrors.length ||
    report.failedRequests.length
  ) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.fatalError = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
