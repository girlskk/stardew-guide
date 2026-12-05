/* Location copy acceptance against the actual same-batch handbook; no source overlay. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press, showColumn } = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[i + 1];
}
const required = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
];
for (const key of Object.keys(args)) {
  assert(
    [...required, "protocols", "profiles", "presentations", "resume"].includes(
      key,
    ),
    "Unknown argument " + key,
  );
}
for (const key of required) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const truth = Object.fromEntries(
  ["vanilla", "modded"].map((profile) => [
    profile,
    JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work/combat-data.json"),
        "utf8",
      ),
    ),
  ]),
);
assert(
  Object.entries(truth).every(([profile, data]) => data.profile === profile),
);
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => allowed.includes(value)),
  );
}
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const { chromium } = require(path.resolve(args.playwright));
const report = {
  schemaVersion: 1,
  batch: "location-player-copy-2026-10-31",
  status: "running",
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot: build,
  },
  selection,
  expectedIdentities: 8,
  expectedLocationChecks:
    Object.values(truth).reduce((sum, data) => sum + data.locations.length, 0) *
    4,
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
    viewports: {
      pc: {
        width: 1440,
        height: 960,
      },
    },
  },
  methodology:
    "Eight functional identities: actual vanilla/modded x file/HTTP x " +
    "PC. Each identity visits every actual native location " +
    "through the public combat-location route, then uses two real " +
    "monster/location pairs to verify main-table, spawn-rule and " +
    "reward-detail location links with history return. Displayed copy is " +
    "checked against same-batch explicit facts; known internal-token and " +
    "query-policy rejection is supplementary. No product source overlay, " +
    "other test source execution, personal-progress fixture, performance " +
    "claim or device claim. Four final screenshots maximum; inspection " +
    "remains pending until actually viewed.",
  checks: [],
  errors: [],
  executionHistory: [],
  visuals: [],
};
const keys = ["protocol", "profile", "presentation"];
const same = (a, b) => keys.every((key) => a[key] === b[key]);
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
if (args.resume) {
  const prior = JSON.parse(fs.readFileSync(path.resolve(args.resume), "utf8"));
  assert.deepEqual(prior.artifact, report.artifact);
  report.checks = prior.checks.filter((row) => row.status === "passed");
  report.errors = prior.errors || [];
  report.executionHistory = prior.executionHistory || prior.checks;
  report.visuals = prior.visuals || [];
  report.previousArtifacts = prior.previousArtifacts || [];
} else if (fs.existsSync(output)) {
  const prior = JSON.parse(fs.readFileSync(output, "utf8"));
  if (
    prior.batch === report.batch &&
    JSON.stringify(prior.artifact) !== JSON.stringify(report.artifact)
  ) {
    report.previousArtifacts = [
      ...(prior.previousArtifacts || []),
      {
        artifact: prior.artifact,
        actualExecutions: (prior.executionHistory || prior.checks).length,
        acceptedIdentities: prior.checks.filter(
          (row) => row.status === "passed",
        ).length,
        failures: (prior.executionHistory || prior.checks)
          .filter((row) => row.status === "failed")
          .map((row) => ({
            ...Object.fromEntries(keys.map((key) => [key, row[key]])),
            error: String(row.error).split("\n")[0],
          })),
        resultsReused: false,
      },
    ];
  }
}
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const body = (frame) => frame.locator("#combat-detail-body");
const dialog = (frame) => frame.locator("#combat-detail-dialog");
const prohibited = [
  /spawn_points|farmEvent|Diggable|cursed_doll|getMineArea|InitializeBugLand|objectsToDrop/,
  /共享(?:状态|初始化|载入)|首次共享|随机格尝试|前置随机分支|回退老虎|地块(?:可放置|位置)|矩形\s*[（(]?\s*\d/,
  /不限制资料查询|不裁剪资料|规则可查询|先保留地点资料供查询|不按地图文件名|不能合为同一地点身份/,
];
function floorText(record) {
  if (record.id === "StardewValley.Locations.VolcanoDungeon") {
    return "入口及第1–10层";
  }
  if (record.id === "StardewValley.Locations.MineShaft:getMineArea:77377") {
    return "独立洞穴，不按常规矿井楼层划分";
  }
  if (record.id === "StardewValley.Locations.MineShaft:getMineArea:121") {
    return "骷髅洞穴第1层起";
  }
  const range = record.floorRange;
  return !range
    ? ""
    : range.max == null
      ? range.min + "起"
      : range.min === range.max
        ? String(range.min)
        : range.min + "–" + range.max;
}
async function paint(frame) {
  let timer;
  try {
    await Promise.race([
      frame.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      ),
      new Promise((resolve, reject) => {
        timer = setTimeout(
          () => reject(Error("Actual two-paint deadline exceeded")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function settle(page, role = "locations") {
  await page.waitForFunction(
    (role) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup.current().phase === "ready" &&
        api.current().context.view === role &&
        api.current().context.category === "catalogue"
      );
    },
    role,
    {
      timeout: 60000,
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
async function route(page, role = "locations") {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + "/catalogue",
  );
  return settle(page, role);
}
async function close(frame) {
  await press(frame.locator("#combat-detail-close"));
  await dialog(frame).waitFor({
    state: "hidden",
  });
}
async function back(frame) {
  await press(frame.locator("#combat-detail-back"));
  await paint(frame);
  assert.equal(await frame.locator("dialog[open]").count(), 1);
}
async function tap(frame, locator) {
  return press(locator);
}
async function assertLocation(frame, profile, id) {
  const record = truth[profile].locations.find((row) => row.id === id);
  assert(record);
  await dialog(frame).waitFor({
    state: "visible",
  });
  const host = body(frame).locator(
    attr("data-combat-location-information", id),
  );
  assert.equal(await host.count(), 1);
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    record.name,
  );
  assert.equal(await frame.locator("dialog[open]").count(), 1);
  assert.equal(
    await body(frame)
      .locator('input[role="combobox"],table[data-combat-relation-table]')
      .count(),
    0,
  );
  const snapshot = await body(frame).evaluate((node) => {
    const h = node.querySelector("[data-combat-location-information]");
    const pairs = [...h.querySelectorAll("dl > dt")].map((dt) => [
      dt.textContent,
      dt.nextElementSibling.textContent,
    ]);
    return {
      name: document.getElementById("combat-detail-title").textContent,
      paragraphs: [
        ...node.querySelectorAll(":scope > p:not(.combat-detail-source)"),
      ].map((p) => p.textContent),
      pairs,
      placeParagraphs: [...h.querySelectorAll(":scope > p")].map(
        (p) => p.textContent,
      ),
      headings: [...h.querySelectorAll(":scope > h3")].map(
        (x) => x.textContent,
      ),
    };
  });
  const expectedParagraphs = [record.description, record.conditionText].filter(
    Boolean,
  );
  assert.deepEqual(
    snapshot.paragraphs,
    expectedParagraphs,
    "Player paragraphs come only from explicit current location facts",
  );
  assert.deepEqual(
    snapshot.pairs,
    [
      ["进入条件", record.entryText],
      ["区域", record.regionText],
      ["楼层", floorText(record)],
    ].filter(
      ([, value]) => value !== null && value !== undefined && value !== "",
    ),
    "Location access/region/floor remain explicit facts",
  );
  const context =
    record.spawnContextText && record.spawnContextText !== record.description
      ? record.spawnContextText
      : "";
  assert.deepEqual(snapshot.placeParagraphs, context ? [context] : []);
  assert.deepEqual(snapshot.headings, context ? ["地点说明"] : []);
  const prose = [
    record.name,
    ...snapshot.paragraphs,
    ...snapshot.pairs.map(([, text]) => text),
    ...snapshot.placeParagraphs,
  ];
  for (const text of prose) {
    for (const forbidden of prohibited) {
      assert(
        !forbidden.test(text),
        "Internal implementation or query-policy text escaped into " +
          id +
          ": " +
          text,
      );
    }
  }
  const nonempty = [
    ...snapshot.paragraphs,
    ...snapshot.pairs
      .filter(([label]) => label === "进入条件")
      .map(([, text]) => text),
    ...snapshot.placeParagraphs,
  ].filter((text) => text.trim());
  assert.equal(
    new Set(nonempty).size,
    nonempty.length,
    "Location description and detail do not repeat entire paragraphs: " + id,
  );
  assert(
    !/深暗地牢：(?:Dark|Mushroom|Lake|Duskspire)/.test(snapshot.name),
    "Known native DeepDark region names are localized",
  );
  return {
    id,
    name: record.name,
    paragraphs: snapshot.paragraphs.length,
    pairs: snapshot.pairs.length,
  };
}
const shots = {
  pc: new Set(["BusStop", "StardewValley.Locations.VolcanoDungeon"]),
};
async function shot(page, frame, identity, id) {
  if (
    identity.protocol !== "http" ||
    identity.profile !== "modded" ||
    !shots[identity.presentation].has(id)
  ) {
    return;
  }
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  await dialog(frame).evaluate((node) => (node.scrollTop = 0));
  await paint(frame);
  await page.waitForTimeout(250);
  const filename = path.join(
    visual,
    identity.presentation +
      "-" +
      (id === "BusStop"
        ? "bus-stop"
        : id.includes("Volcano")
          ? "volcano"
          : "deep-dark") +
      ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visuals = report.visuals.filter((value) => value.path !== filename);
  report.visuals.push({
    ...identity,
    locationId: id,
    path: filename,
    inspection: "pending",
  });
  save();
}
async function filterMonster(frame, id) {
  let owner = frame;
  const input = owner.locator("#combat-monster-search");
  await press(input);
  await press(
    owner.locator(
      "#combat-monster-options " + attr("data-guide-choice-id", id),
    ),
  );
  await paint(frame);
}
async function relationLocations(page, identity) {
  const profile = identity.profile;
  let frame = await route(page, "monsters");
  assert(truth[profile].monsters.some((row) => row.id === "Green Slime"));
  await filterMonster(frame, "Green Slime");
  const target = frame.locator("#combat-monsters-catalogue-table");
  await showColumn(frame, target, "spawnRules");
  const pairs = (
    await target
      .locator(":scope > tbody > tr[data-monster-id][data-location-id]")
      .evaluateAll((nodes) =>
        nodes
          .filter((row) => row.querySelector("[data-combat-spawn-rule-open]"))
          .map((row) => ({
            id: row.dataset.recordId,
            monsterId: row.dataset.monsterId,
            locationId: row.dataset.locationId,
          })),
      )
  ).slice(0, 2);
  assert.equal(
    pairs.length,
    2,
    "Two distinct actual native monster/location pairs",
  );
  const results = [];
  for (const pair of pairs) {
    const row = target.locator(
      ":scope > tbody > tr" + attr("data-record-id", pair.id),
    );
    await tap(frame, row.locator("[data-combat-pair-location-open]"));
    await assertLocation(frame, profile, pair.locationId);
    await close(frame);
    await tap(frame, row.locator("[data-combat-spawn-rule-open]"));
    const scope = body(frame).locator("[data-combat-spawn-rule-scope]");
    assert.equal(await scope.count(), 1);
    const scopeId = await scope.getAttribute("data-combat-spawn-rule-scope");
    const place = scope.locator('[data-combat-entity-kind="location"]');
    assert.equal(await place.count(), 1);
    assert.equal(
      await place.getAttribute("data-combat-entity-id"),
      pair.locationId,
    );
    await tap(frame, place);
    await assertLocation(frame, profile, pair.locationId);
    await back(frame);
    assert.equal(
      await body(frame)
        .locator(attr("data-combat-spawn-rule-scope", scopeId))
        .count(),
      1,
    );
    await close(frame);
    await tap(
      frame,
      row.locator('[data-combat-relation-section="monster-drops"]'),
    );
    const rewards = body(frame).locator(
      'table[data-combat-relation-table="monster-drops"]',
    );
    assert.equal(await rewards.count(), 1);
    const rewardPlace = rewards
      .locator(
        '[data-combat-entity-kind="location"]' +
          attr("data-combat-entity-id", pair.locationId),
      )
      .first();
    assert.equal(await rewardPlace.count(), 1);
    await tap(frame, rewardPlace);
    await assertLocation(frame, profile, pair.locationId);
    await back(frame);
    assert.equal(
      await body(frame)
        .locator('table[data-combat-relation-table="monster-drops"]')
        .count(),
      1,
    );
    await close(frame);
    results.push({
      ...pair,
      mainPlaceLink: true,
      spawnPlaceLinkAndBack: true,
      rewardPlaceLinkAndBack: true,
    });
  }
  return results;
}
async function exercise(page, identity) {
  const visited = [];
  let frame = await settle(page);
  for (const record of truth[identity.profile].locations) {
    report.runningLocation = record.id;
    const hash = await page.evaluate(
      (id) =>
        GuidePageContext.entityHash({
          kind: "combat-location",
          id,
        }),
      record.id,
    );
    await page.evaluate((hash) => (location.hash = hash), hash);
    frame = await settle(page);
    const result = await assertLocation(frame, identity.profile, record.id);
    await shot(page, frame, identity, record.id);
    visited.push(result);
    report.runningVisitedLocationIds = visited.map((row) => row.id);
    await close(frame);
  }
  const relationships = await relationLocations(page, identity);
  const layout = await frame.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  assert(
    layout.scrollWidth <= layout.width + 1 &&
      layout.bodyWidth <= layout.width + 1,
  );
  delete report.runningLocation;
  delete report.runningVisitedLocationIds;
  return {
    locationsValidated: visited.length,
    locations: visited,
    relationships,
    layout,
  };
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      return response.end(bytes);
    }
    response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
    response.end();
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
  const planned = [];
  for (const protocol of selection.protocols) {
    for (const profile of selection.profiles) {
      for (const presentation of selection.presentations) {
        planned.push({
          protocol,
          profile,
          presentation,
        });
      }
    }
  }
  report.selectedExpectedIdentities = planned.length;
  try {
    execution: for (const identity of planned) {
      if (
        report.checks.some(
          (row) => row.status === "passed" && same(row, identity),
        )
      ) {
        continue;
      }
      const context = await browser.newContext({
        viewport: report.environment.viewports[identity.presentation],
        deviceScaleFactor: 1,
        locale: "zh-CN",
        timezoneId: "Asia/Shanghai",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (error) =>
        report.errors.push({
          ...identity,
          type: "page",
          message: error.message,
        }),
      );
      page.on("console", (message) => {
        if (message.type() === "error") {
          report.errors.push({
            ...identity,
            type: "console",
            message: message.text(),
          });
        }
      });
      page.on("requestfailed", (request) => {
        if (request.failure()?.errorText !== "net::ERR_ABORTED") {
          report.errors.push({
            ...identity,
            type: "request",
            message: request.failure()?.errorText,
          });
        }
      });
      report.running = identity;
      save();
      let result;
      try {
        await context.addInitScript(
          (selected) => {
            if (
              window === top &&
              localStorage.getItem("stardew-guide-environment-v3") === null
            ) {
              localStorage.setItem(
                "stardew-guide-environment-v3",
                JSON.stringify({
                  contentPacks: selected,
                }),
              );
            }
          },
          identity.profile === "vanilla" ? [] : packs,
        );
        await page.goto(
          (identity.protocol === "file"
            ? pathToFileURL(candidate).href
            : "http://127.0.0.1:" + port + "/index.html") +
            "#/combat/locations/catalogue",
          {
            waitUntil: "domcontentloaded",
            timeout: 60000,
          },
        );
        result = {
          ...identity,
          status: "passed",
          evidence: await exercise(page, identity),
        };
      } catch (error) {
        result = {
          ...identity,
          status: "failed",
          error: error.stack,
          lastLocationId: report.runningLocation || null,
          completedLocationIds: report.runningVisitedLocationIds || [],
        };
        console.error(error.stack);
      } finally {
        report.checks = report.checks.filter((row) => !same(row, identity));
        report.checks.push(result);
        report.executionHistory.push(result);
        await context.close();
        delete report.running;
        delete report.runningLocation;
        delete report.runningVisitedLocationIds;
        save();
        console.log(
          JSON.stringify({
            ...identity,
            status: result.status,
          }),
        );
      }
      if (result.status === "failed") {
        break execution;
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    report.chromeAndHttpClosed = true;
    report.finishedAt = new Date().toISOString();
    report.actualExecutionCount = report.executionHistory.length;
    report.acceptedUniqueIdentities = report.checks.filter(
      (row) => row.status === "passed",
    ).length;
    report.acceptedSelectedIdentities = planned.filter((identity) =>
      report.checks.some(
        (row) => row.status === "passed" && same(row, identity),
      ),
    ).length;
    report.acceptedLocationChecks = report.checks
      .filter((row) => row.status === "passed")
      .reduce((sum, row) => sum + row.evidence.locationsValidated, 0);
    report.status =
      report.acceptedSelectedIdentities === planned.length &&
      report.checks.every((row) => row.status === "passed") &&
      !report.errors.length
        ? "passed"
        : "failed";
    save();
  }
  console.log(
    JSON.stringify({
      status: report.status,
      acceptedIdentities: report.acceptedUniqueIdentities,
      actualExecutions: report.actualExecutionCount,
      acceptedLocationChecks: report.acceptedLocationChecks,
      errors: report.errors.length,
      visuals: report.visuals.length,
      chromeClosed: true,
    }),
  );
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.failure = error.stack;
  save();
  console.error(error.stack);
  process.exitCode = 1;
});
