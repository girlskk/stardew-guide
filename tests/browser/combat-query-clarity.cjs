/* Same-batch Chrome checks against the actual handbook and captured native facts. */
"use strict";

const Item = require("../helpers/item-detail-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  press,
  openSettings,
  closeSettings,
  columnSnapshot,
  showColumn,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[i + 1];
}
const acceptedArgs = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
  "cases",
  "protocols",
  "profiles",
  "presentations",
  "resume",
];
for (const key of Object.keys(args)) {
  assert(acceptedArgs.includes(key), "Unknown argument " + key);
}
for (const key of acceptedArgs.slice(0, 7)) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const { chromium } = require(path.resolve(args.playwright));
const truth = Object.fromEntries(
  ["vanilla", "modded"].map((profile) => [
    profile,
    JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work", "combat-data.json"),
        "utf8",
      ),
    ),
  ]),
);
assert(
  Object.entries(truth).every(([profile, data]) => data.profile === profile),
  "The combat facts match their build profiles",
);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const caseIds = [
  "forge",
  "enchant-reforge",
  "locations-spawns",
  "equipment-sources",
  "armor-crafting",
];
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: (args.cases || caseIds.join(",")).split(","),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
  cases: caseIds,
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((id) => allowed.includes(id)),
    "Valid selection " + key,
  );
}
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const report = {
  schemaVersion: 1,
  batch: "combat-query-clarity-2026-10-31",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot: build,
  },
  selection,
  universeExpectedIdentities: 40,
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
    "Five explicit feature cases x vanilla/modded x file/HTTP x PC. " +
    "Actual packaged JavaScript and native build facts. No source " +
    "overlay and no execution of another test source. Current " +
    "preferences11, reused equipment/drop details, exact native " +
    "monster/location scope, compact main columns, and mouse " +
    "interaction. Screenshots remain pending until individually inspected; " +
    "these are functional checks, not performance samples.",
  checks: [],
  errors: [],
  visuals: [],
  executionHistory: [],
  interruptions: [],
};
const identityKeys = ["protocol", "profile", "presentation", "caseId"];
const sameIdentity = (a, b) => identityKeys.every((key) => a[key] === b[key]);
if (!args.resume && fs.existsSync(output)) {
  const previous = JSON.parse(fs.readFileSync(output, "utf8"));
  if (
    previous.batch === report.batch &&
    JSON.stringify(previous.artifact) !== JSON.stringify(report.artifact)
  ) {
    const history = previous.executionHistory || previous.checks;
    report.previousArtifactExecutions = [
      ...(previous.previousArtifactExecutions || []),
      {
        artifact: previous.artifact,
        actualExecutionCount: history.length,
        uniqueExecutedIdentities: new Set(
          history.map((row) =>
            JSON.stringify(identityKeys.map((key) => row[key])),
          ),
        ).size,
        acceptedUniqueIdentities: previous.checks.filter(
          (row) => row.status === "passed",
        ).length,
        failures: history
          .filter((row) => row.status === "failed")
          .map((row) => ({
            ...Object.fromEntries(identityKeys.map((key) => [key, row[key]])),
            classification: row.failureClassification || "unclassified",
            summary: row.failureSummary || String(row.error).split("\n")[0],
          })),
        runtimeErrors: previous.errors.length,
        chromeAndHttpClosed: previous.chromeAndHttpClosed,
        acceptedResultsReused: false,
      },
    ];
  }
}
if (args.resume) {
  const previous = JSON.parse(
    fs.readFileSync(path.resolve(args.resume), "utf8"),
  );
  assert.deepEqual(previous.artifact, report.artifact);
  report.checks = previous.checks.filter((row) => row.status === "passed");
  report.errors = previous.errors || [];
  report.visuals = previous.visuals || [];
  report.executionHistory = previous.executionHistory || previous.checks;
  report.interruptions = previous.interruptions || [];
  report.previousArtifactExecutions =
    previous.previousArtifactExecutions ||
    report.previousArtifactExecutions ||
    [];
  report.diagnosticCaptureOperations =
    previous.diagnosticCaptureOperations ??
    (previous.executionHistory || previous.checks).filter(
      (row) => row.status === "failed",
    ).length;
  report.diagnosticInspections = previous.diagnosticInspections || [];
}
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (name, value) => "[" + name + "=" + JSON.stringify(value) + "]";
const table = (frame, role, category) =>
  frame.locator("#combat-" + role + "-" + category + "-table");
const item = (profile, id) => truth[profile].items.find((row) => row.id === id);
const equipment = (profile, id) =>
  truth[profile].equipment.find((row) => row.itemId === id);
const mainRow = (target, id) =>
  target.locator(":scope > tbody > tr" + attr("data-entity-id", id));
const body = (frame) => frame.locator("#combat-detail-body");
const dialog = (frame) => frame.locator("#combat-detail-dialog");
const contentText = (locator) => locator.evaluate((node) => node.textContent);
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
          () => reject(Error("Two-paint deadline exceeded")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function settle(page, role, category) {
  await page.waitForFunction(
    ({ role, category }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup.current().phase === "ready" &&
        api.current().context.view === role &&
        api.current().context.category === category
      );
    },
    {
      role,
      category,
    },
    {
      timeout: 60000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await page.bringToFront();
  await paint(frame);
  assert.equal(
    await frame.evaluate(() => GuidePage.current().preferences.schemaVersion),
    11,
  );
  return frame;
}
async function route(page, role, category) {
  await page.evaluate(
    (value) => (location.hash = value),
    "#/combat/" + role + "/" + category,
  );
  return settle(page, role, category);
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
async function layout(frame) {
  const result = await frame.evaluate(() => ({
    width: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  assert(
    result.documentWidth <= result.width + 1 &&
      result.bodyWidth <= result.width + 1,
    "No page-level horizontal overflow " + JSON.stringify(result),
  );
  return result;
}
const screenshotSelections = new Set([
  "forge:pc",
  "enchant-reforge:pc",
  "locations-spawns:pc",
  "equipment-sources:pc",
  "armor-crafting:pc",
]);
async function shot(page, frame, identity, label, focus = null) {
  if (
    identity.protocol !== "http" ||
    identity.profile !== "modded" ||
    !screenshotSelections.has(identity.caseId + ":" + identity.presentation)
  ) {
    return;
  }
  await page.bringToFront();
  if (focus) {
    await focus.scrollIntoViewIfNeeded();
  }
  await paint(frame);
  const filename = path.join(
    visual,
    identity.presentation + "-" + identity.caseId + "-" + label + ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visuals = report.visuals.filter((row) => row.path !== filename);
  report.visuals.push({
    ...identity,
    label,
    path: filename,
    inspection: "pending",
  });
  save();
}
async function openName(frame, target, id) {
  const row = mainRow(target, id);
  assert.equal(
    await row.count(),
    1,
    "The native entity has exactly one equipment/operation row",
  );
  await press(row.locator('[data-column-id="name"] [data-combat-open]'));
  await dialog(frame).waitFor({
    state: "visible",
  });
  assert.equal(await frame.locator("dialog[open]").count(), 1);
}
async function facilities(frame, target, operations) {
  await showColumn(frame, target, "facilities");
  const values = await target
    .locator(":scope > tbody > tr")
    .evaluateAll((nodes) =>
      nodes.map((row) => ({
        id: row.dataset.entityId,
        text: (
          row.querySelector('[data-column-id="facilities"]') ||
          row.querySelector('[data-column-id="facilities"]')
        ).textContent,
      })),
    );
  for (const row of values) {
    const operation = operations.find((operation) => operation.id === row.id);
    assert(operation);
    const expected = [
      ...new Set(operation.facilities.map((facility) => facility.name)),
    ];
    assert(expected.length > 0);
    for (const name of expected) {
      assert(row.text.includes(name));
    }
    for (const facility of operation.facilities) {
      if (facility.conditionText) {
        assert(
          !row.text.includes(facility.conditionText),
          "Main facilities omit unlock conditions",
        );
      }
    }
    assert.equal(
      row.text.replaceAll("；", "").replaceAll("、", ""),
      expected.join(""),
      "Facility cell contains names only",
    );
  }
  return values.length;
}
async function verifyResultDetail(frame, id, name) {
  const modal = await Item.ready(frame, id);
  assert.equal(
    await modal.locator("#item-detail-title").textContent(),
    name + " · 物品详情",
  );
  const attributes = Item.section(frame, "combat:combat-equipment");
  assert.equal(await attributes.count(), 1);
  assert((await attributes.textContent()).includes("最低基础伤害"));
}
async function forgeCase(page, identity) {
  const frame = await route(page, "forging", "forge");
  const data = truth[identity.profile];
  const target = table(frame, "forging", "forge");
  const operations = data.operations.filter(
    (row) => row.primaryView === "forge",
  );
  assert.equal(
    await target.locator('thead th[data-column-id="costs"]').count(),
    0,
  );
  assert.equal(await target.locator("tbody tr").count(), operations.length);
  const checkedFacilities = await facilities(frame, target, operations);
  assert(!/游戏内部计量值/.test(await target.textContent()));
  const upgradeOperations = operations.filter((operation) =>
    operation.results.some(
      (result) => result.itemId && equipment(identity.profile, result.itemId),
    ),
  );
  assert.equal(
    upgradeOperations.length,
    3,
    "Three actual galaxy upgrade paths",
  );
  const paths = [];
  for (const operation of upgradeOperations) {
    const row = mainRow(target, operation.id);
    const results = operation.results.filter(
      (result) => result.itemId && equipment(identity.profile, result.itemId),
    );
    await showColumn(frame, target, "results");
    for (const result of results) {
      const link = row.locator(attr("data-combat-result-item", result.itemId));
      assert.equal(await link.count(), 1);
      assert.equal(
        await link.getAttribute("data-combat-result-item"),
        result.itemId,
      );
      const cell = row.locator('[data-column-id="results"]');
      const text = await cell.textContent();
      const outcomeItem = item(identity.profile, result.itemId);
      assert(text.includes(outcomeItem.name));
      if (outcomeItem.description) {
        assert(
          !text.includes(outcomeItem.description),
          "The compact result does not copy equipment description",
        );
      }
      await press(link);
      await verifyResultDetail(frame, result.itemId, outcomeItem.name);
      await Item.close(frame);
    }
    await openName(frame, target, operation.id);
    for (const result of results) {
      const group = body(frame).locator(
        attr("data-combat-operation-result", result.id),
      );
      assert.equal(await group.count(), 1);
      assert.equal(await group.locator("dl").count(), 0);
      assert((await group.textContent()).includes(result.text));
      const link = group.locator(attr("data-combat-entity-id", result.itemId));
      await press(link);
      await verifyResultDetail(
        frame,
        result.itemId,
        item(identity.profile, result.itemId).name,
      );
      await Item.close(frame);
      await dialog(frame).waitFor({
        state: "visible",
      });
      assert.equal(
        await body(frame)
          .locator(attr("data-combat-operation-result", result.id) + " dl")
          .count(),
        0,
        "Returning does not restore copied target stats",
      );
    }
    paths.push({
      operationId: operation.id,
      resultItemIds: results.map((result) => result.itemId),
    });
    await close(frame);
  }
  await shot(page, frame, identity, "compact-upgrades", target);
  return {
    noFeesColumn: true,
    facilitiesChecked: checkedFacilities,
    upgradePaths: paths,
    resultLinksReuseCompleteEquipmentDetail: true,
    compactAfterBack: true,
    internalUnitSuffixAbsent: true,
    layout: await layout(frame),
  };
}
async function enchantReforgeCase(page, identity) {
  const frame = await route(page, "forging", "enchant");
  const data = truth[identity.profile];
  const target = table(frame, "forging", "enchant");
  const operations = data.operations.filter(
    (row) => row.primaryView === "enchant",
  );
  assert.equal(
    await target.locator('thead th[data-column-id="stage"]').evaluate((node) =>
      [...node.querySelector("button").childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent)
        .join(""),
    ),
    "生成方式",
  );
  const facilitiesChecked = await facilities(frame, target, operations);
  assert.equal(
    await target.locator("tbody tr").count(),
    operations.reduce((count, row) => count + row.results.length, 0),
  );
  assert(!/游戏内部计量值/.test(await target.textContent()));
  for (const operation of operations) {
    const result = operation.results[0];
    const row = target.locator("tr" + attr("data-result-id", result.id));
    assert.equal(await row.count(), 1);
    assert.equal(
      await contentText(row.locator('[data-column-id="stage"]')),
      operation.stageText,
    );
    const conditions = row.locator('[data-column-id="conditions"]');
    const resultConditions = [result.conditionText, result.text]
      .filter(Boolean)
      .join("；");
    assert.equal(await contentText(conditions), resultConditions || "—");
    await press(row.locator('[data-column-id="name"] [data-combat-open]'));
    const detail = await body(frame).textContent();
    assert(detail.includes(operation.stageText));
    if (operation.conditionText) {
      assert(detail.includes(operation.conditionText));
    }
    assert(
      (await body(frame).locator("dt").allTextContents()).includes("生成方式"),
    );
    await close(frame);
  }
  await shot(page, frame, identity, "enchantment-rules", target);
  const reforge = await route(page, "forging", "reforge");
  const reforgeTable = table(reforge, "forging", "reforge");
  const targets = data.operations.find(
    (operation) => operation.primaryView === "reforge",
  ).reforge.targets;
  const blocked = targets.filter((target) => target.status === "ineligible");
  assert(blocked.length > 0);
  for (const target of blocked) {
    const row = reforgeTable.locator(
      "tr" + attr("data-reforge-item-id", target.itemId),
    );
    assert.equal(
      await contentText(row.locator('[data-column-id="reforgeStatus"]')),
      "不可重铸",
    );
    await showColumn(reforge, reforgeTable, "results");
    await press(row.locator("[data-combat-reforge-open]"));
    const host = body(reforge).locator(
      attr("data-combat-reforge-item", target.itemId),
    );
    assert.equal(await host.count(), 1);
    const text = await host.textContent();
    assert(text.includes("不可重铸"));
    assert(
      !text.includes(target.reasonText),
      "No repeated unsupported-type explanation",
    );
    assert(!text.includes("游戏明确不允许"));
    assert(!text.includes("原生类型为普通物品"));
    await close(reforge);
  }
  return {
    enchantmentOutcomes: operations.reduce(
      (count, row) => count + row.results.length,
      0,
    ),
    generationHeader: "生成方式",
    facilitiesChecked,
    blockedItems: blocked.map((target) => target.itemId),
    blockedStatusExactly: "不可重铸",
    layout: await layout(reforge),
  };
}
async function assertLocationInformation(frame, profile, locationId) {
  const record = truth[profile].locations.find((row) => row.id === locationId);
  assert(record);
  const host = body(frame).locator(
    attr("data-combat-location-information", locationId),
  );
  assert.equal(await host.count(), 1);
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    record.name,
  );
  assert((await host.textContent()).includes(record.entryText));
  assert.equal(
    await body(frame).locator("table[data-combat-relation-table]").count(),
    0,
    "Location entity detail owns no monster or reward query table",
  );
  assert.equal(
    await body(frame).locator('input[role="combobox"]').count(),
    0,
    "Location entity detail has no carried query controls",
  );
  assert.equal(
    await body(frame).locator("[data-combat-item-acquisition]").count(),
    0,
  );
  return host;
}
async function locationsSpawnsCase(page, identity) {
  let frame = await route(page, "locations", "catalogue");
  const profile = identity.profile;
  const data = truth[profile];
  const locations = table(frame, "locations", "catalogue");
  assert.equal(
    await locations.locator('thead th[data-column-id="conditions"]').count(),
    0,
  );
  const first = locations
    .locator(":scope > tbody > tr[data-location-id]")
    .first();
  const locationId = await first.getAttribute("data-location-id");
  assert(data.locations.some((row) => row.id === locationId));
  await press(first.locator('[data-column-id="name"] [data-combat-open]'));
  let information = await assertLocationInformation(frame, profile, locationId);
  await shot(page, frame, identity, "location-information", information);
  await close(frame);
  frame = await route(page, "monsters", "catalogue");
  const monsters = table(frame, "monsters", "catalogue");
  assert.equal(
    await monsters.locator("thead th").last().getAttribute("data-column-id"),
    "spawnRules",
  );
  await showColumn(frame, monsters, "spawnRules");
  const pair = monsters
    .locator(":scope > tbody > tr[data-monster-id][data-location-id]")
    .filter({
      has: frame.locator("[data-combat-spawn-rule-open]"),
    })
    .first();
  assert.equal(
    await pair.count(),
    1,
    "At least one actual native pair has a detailed spawn rule",
  );
  const monsterId = await pair.getAttribute("data-monster-id");
  const pairLocationId = await pair.getAttribute("data-location-id");
  assert(data.monsters.some((row) => row.id === monsterId));
  assert(data.locations.some((row) => row.id === pairLocationId));
  assert(
    (await pair.locator('[data-column-id="spawnRules"]').textContent()).trim()
      .length > 0,
  );
  const place = pair.locator("[data-combat-pair-location-open]");
  assert.equal(
    await place.getAttribute("data-combat-pair-location-open"),
    pairLocationId,
  );
  await press(place);
  await assertLocationInformation(frame, profile, pairLocationId);
  await close(frame);
  await press(pair.locator("[data-combat-spawn-rule-open]"));
  await dialog(frame).waitFor({
    state: "visible",
  });
  const scopeId = await frame.evaluate(
    ({ monsterId, locationId }) =>
      CombatModel.monsterSpawnRules(
        JSON.parse(document.getElementById("combat-data").textContent),
        monsterId,
        locationId,
      ).id,
    {
      monsterId,
      locationId: pairLocationId,
    },
  );
  const scope = body(frame).locator(
    attr("data-combat-spawn-rule-scope", scopeId),
  );
  assert.equal(await scope.count(), 1);
  assert((await scope.locator("[data-combat-spawn-rule-id]").count()) > 0);
  const nested = scope.locator('[data-combat-entity-kind="location"]');
  assert.equal(await nested.count(), 1);
  assert.equal(
    await nested.getAttribute("data-combat-entity-id"),
    pairLocationId,
  );
  await press(nested);
  await assertLocationInformation(frame, profile, pairLocationId);
  await back(frame);
  assert.equal(
    await body(frame)
      .locator(attr("data-combat-spawn-rule-scope", scopeId))
      .count(),
    1,
    "Back retains the exact native monster/location scope",
  );
  await close(frame);
  return {
    locationId,
    locationEntityOnly: true,
    noEntryColumn: true,
    monsterId,
    pairLocationId,
    spawnScopeId: scopeId,
    spawnRulesFinalColumn: true,
    nestedLocationUsesSameInformation: true,
    layout: await layout(frame),
  };
}
function dropCandidateIds(data, category) {
  const known = new Set(
    data.drops.flatMap((rule) =>
      rule.rolls.filter((roll) => roll.itemId).map((roll) => roll.itemId),
    ),
  );
  return data.equipment
    .filter((row) => row.categoryId === category && known.has(row.itemId))
    .map((row) => row.itemId);
}
async function acquisitionTable(frame, itemId) {
  const host = body(frame).locator(
    attr("data-combat-item-acquisition", itemId),
  );
  assert.equal(await host.count(), 1);
  const target = host.locator(
    'table[data-combat-relation-table="item-drop-sources"]',
  );
  assert.equal(await target.count(), 1);
  assert.deepEqual(await target.locator("thead th").allTextContents(), [
    "怪物",
    "地点",
    "数量",
    "概率",
    "条件与特殊规则",
  ]);
  assert((await target.locator(":scope > tbody > tr").count()) > 0);
  assert.equal(
    await body(frame)
      .locator("dt")
      .filter({
        hasText: /^(分类|槽位|使用方式|最低基础伤害|护甲容量)$/,
      })
      .count(),
    0,
    "Acquisition entry omits complete equipment stats",
  );
  return {
    host,
    target,
  };
}
async function equipmentSourcesCase(page, identity) {
  const profile = identity.profile;
  const data = truth[profile];
  const checked = [];
  let frame;
  for (const category of ["boots", "rings", "trinkets"]) {
    frame = await route(page, "equipment", category);
    const target = table(frame, "equipment", category);
    const candidates = dropCandidateIds(data, category);
    const displayed = await target
      .locator("tbody tr")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.entityId));
    const itemId = displayed.find((id) => candidates.includes(id));
    assert(
      itemId,
      "A legitimate " + category + " native drop item is available",
    );
    const row = mainRow(target, itemId);
    const button = row.locator("[data-combat-acquisition-open]");
    assert.equal(await button.count(), 1);
    await press(button);
    await dialog(frame).waitFor({
      state: "visible",
    });
    let detail = await acquisitionTable(frame, itemId);
    assert.equal(
      await frame.locator("#combat-detail-title").textContent(),
      item(profile, itemId).name,
    );
    if (category === "rings") {
      await shot(page, frame, identity, "native-drop-sources", detail.target);
    }
    const locationLink = detail.target
      .locator('[data-combat-entity-kind="location"]')
      .first();
    assert((await locationLink.count()) > 0);
    const locationId = await locationLink.getAttribute("data-combat-entity-id");
    await press(locationLink);
    await assertLocationInformation(frame, profile, locationId);
    await back(frame);
    detail = await acquisitionTable(frame, itemId);
    const monsterLink = detail.target
      .locator('[data-combat-entity-kind="monster"]')
      .first();
    assert((await monsterLink.count()) > 0);
    const monsterId = await monsterLink.getAttribute("data-combat-entity-id");
    await press(monsterLink);
    assert(
      (await frame.locator("#combat-detail-title").textContent()).startsWith(
        data.monsters.find((row) => row.id === monsterId).name,
      ),
    );
    await back(frame);
    await acquisitionTable(frame, itemId);
    await close(frame);
    await press(row.locator('[data-column-id="name"] [data-combat-open]'));
    const modal = await Item.ready(frame, itemId);
    assert.equal(
      await modal.locator("#item-detail-title").textContent(),
      item(profile, itemId).name + " · 物品详情",
    );
    const attributes = Item.section(frame, "combat:combat-equipment");
    assert((await attributes.textContent()).includes("分类"));
    await Item.close(frame);
    checked.push({
      category,
      itemId,
      locationId,
      monsterId,
      compactAcquisitionFiveColumns: true,
      completeNameDetail: true,
    });
  }
  const shields = data.equipment.filter((row) => row.categoryId === "shields");
  if (shields.length) {
    frame = await route(page, "equipment", "shields");
    const target = table(frame, "equipment", "shields");
    const operations = data.operations.filter(
      (operation) =>
        operation.primaryView === "workshop" &&
        operation.workshopKind === "shield-conversion",
    );
    const ids = operations
      .flatMap((operation) => operation.results.map((result) => result.itemId))
      .filter((id) => shields.some((row) => row.itemId === id));
    assert(ids.length > 0);
    for (const itemId of ids) {
      const row = mainRow(target, itemId);
      await press(row.locator("[data-combat-acquisition-open]"));
      const host = body(frame).locator(
        attr("data-combat-item-acquisition", itemId),
      );
      assert.equal(await host.count(), 1);
      const source = host.locator("[data-combat-acquisition-operation]");
      assert((await source.count()) > 0);
      assert.deepEqual(
        new Set(
          await source.evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.combatAcquisitionOperation),
          ),
        ),
        new Set(
          operations
            .filter((operation) =>
              operation.results.some((result) => result.itemId === itemId),
            )
            .map((operation) => operation.id),
        ),
      );
      for (const operation of operations) {
        const own = operation.results.filter(
          (result) => result.itemId === itemId,
        );
        for (const result of own) {
          if (result.conditionText) {
            assert(
              (await host.textContent()).includes(result.conditionText),
              "The exact shield result retains its native condition",
            );
          }
        }
        for (const other of operation.results.filter(
          (result) => result.itemId !== itemId,
        )) {
          if (
            other.conditionText &&
            !own.some((result) => result.conditionText === other.conditionText)
          ) {
            assert(
              !(await host.textContent()).includes(other.conditionText),
              "Other shield result requirements do not leak into this acquisition",
            );
          }
        }
      }
      const relevant = operations.flatMap((operation) =>
        operation.inputGroups.flatMap((group) =>
          group.choices
            .filter((choice) => choice.itemId === itemId)
            .flatMap((choice) =>
              [group.unlockRequirement, choice.unlockRequirement].filter(
                Boolean,
              ),
            ),
        ),
      );
      for (const requirement of relevant) {
        const skill = data.skills.find(
          (skill) => skill.id === requirement.skillId,
        );
        assert((await host.textContent()).includes(skill.name));
        assert((await host.textContent()).includes(requirement.level + "级"));
      }
      assert(!/null|undefined/.test(await host.textContent()));
      await close(frame);
    }
    checked.push({
      category: "shields",
      itemIds: ids,
      oneNativeResultPerAcquisition: true,
    });
  } else {
    checked.push({
      category: "shields",
      status: "inapplicable",
      reason:
        "Vanilla contains no shield records; boots/rings/trinkets flows executed.",
    });
  }
  return {
    checked,
    layout: await layout(frame),
  };
}
async function verifyDefaultArmorSort(frame, target, data, category) {
  assert.deepEqual(
    await frame.evaluate(
      (category) =>
        GuidePage.current().preferences.sorts["equipment:" + category],
      category,
    ),
    ["stat:armorValue", -1],
  );
  const actual = await target
    .locator(":scope > tbody > tr")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.entityId));
  const facts = data.equipment.filter((row) => row.categoryId === category);
  assert.deepEqual(new Set(actual), new Set(facts.map((row) => row.itemId)));
  const values = actual.map(
    (id) => facts.find((row) => row.itemId === id).stats.armorValue,
  );
  let previous = Infinity;
  let sawNull = false;
  for (const value of values) {
    if (value === null) {
      sawNull = true;
    } else {
      assert(!sawNull, "Null armor capacities stay last");
      assert(value <= previous, "Native armor capacity is descending");
      previous = value;
    }
  }
  assert.equal(
    await target
      .locator('thead th[data-column-id="stat:armorValue"]')
      .getAttribute("aria-sort"),
    "descending",
  );
  return {
    category,
    itemIds: actual,
    values,
  };
}
async function armorCraftingCase(page, identity) {
  const profile = identity.profile;
  const data = truth[profile];
  const sorts = [];
  const recipes = [];
  let frame = await route(page, "equipment", "melee");
  for (const category of ["shields", "armor"]) {
    const facts = data.equipment.filter((row) => row.categoryId === category);
    if (!facts.length) {
      sorts.push({
        category,
        status: "inapplicable",
        reason: "This environment contains no records in this native category.",
      });
      continue;
    }
    frame = await route(page, "equipment", category);
    sorts.push(
      await verifyDefaultArmorSort(
        frame,
        table(frame, "equipment", category),
        data,
        category,
      ),
    );
  }
  const armor = data.equipment.filter((row) => row.categoryId === "armor");
  const craftable = (
    armor.length
      ? armor
      : data.equipment.filter((row) => row.categoryId === "rings")
  ).filter((row) =>
    item(profile, row.itemId).acquisitions.some(
      (acquisition) => acquisition.kind === "crafting",
    ),
  );
  assert(craftable.length > 0, "Actual recipe-backed equipment is available");
  for (const record of craftable) {
    frame = await route(page, "equipment", record.categoryId);
    const target = table(frame, "equipment", record.categoryId);
    const native = item(profile, record.itemId);
    const sources = native.acquisitions.filter(
      (source) => source.kind === "crafting",
    );
    await press(
      mainRow(target, record.itemId).locator("[data-combat-acquisition-open]"),
    );
    const host = body(frame).locator(
      attr("data-combat-item-acquisition", record.itemId),
    );
    assert.equal(await host.count(), 1);
    assert(
      !/\b(?:null|undefined)\b/.test(await host.textContent()),
      "Recipe details contain player unlock information rather than serialized null",
    );
    for (const source of sources) {
      const group = host.locator(attr("data-combat-acquisition-id", source.id));
      assert.equal(await group.count(), 1);
      const text = await group.textContent();
      assert(text.includes(source.player.conditionText));
      assert(
        source.player.conditionText &&
          !/\bnull\b/.test(source.player.conditionText),
        "Recipe source has real explicit unlock wording",
      );
      for (const material of source.materials || []) {
        const ids = material.itemIds?.length
          ? material.itemIds
          : [material.itemId].filter(Boolean);
        for (const id of ids) {
          assert(
            (await group.locator(attr("data-combat-entity-id", id)).count()) >
              0,
          );
        }
      }
      recipes.push({
        itemId: record.itemId,
        acquisitionId: source.id,
        conditionText: source.player.conditionText,
      });
    }
    if (record === craftable[0]) {
      await shot(page, frame, identity, "crafting-unlock", host);
    }
    await close(frame);
  }
  // A legal current choice persists without introducing an old preference migration.
  frame = await route(page, "equipment", armor.length ? "armor" : "rings");
  const category = armor.length ? "armor" : "rings";
  const target = table(frame, "equipment", category);
  await showColumn(frame, target, "mechanism");
  const before = await columnSnapshot(target);
  const settings = await openSettings(frame, target);
  await closeSettings(settings);
  assert.deepEqual(await columnSnapshot(target), before);
  const preferences = await frame.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences),
  );
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  frame = await settle(page, "equipment", category);
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    preferences,
  );
  assert.deepEqual(
    await columnSnapshot(table(frame, "equipment", category)),
    before,
  );
  const key = "stardew-guide-combat-v11:" + profile;
  assert.equal(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)).schemaVersion,
      key,
    ),
    11,
  );
  return {
    sorts,
    recipes,
    vanillaFallback: armor.length
      ? null
      : "Verified real ring crafting rather than inventing absent armor.",
    currentStorageKey: key,
    currentLegalReloadRestored: true,
    layout: await layout(frame),
  };
}
const cases = {
  forge: forgeCase,
  "enchant-reforge": enchantReforgeCase,
  "locations-spawns": locationsSpawnsCase,
  "equipment-sources": equipmentSourcesCase,
  "armor-crafting": armorCraftingCase,
};
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      return response.end();
    }
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(bytes);
    }
    response.statusCode = 404;
    response.end();
  });
  const port = await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
  });
  report.environment.chrome = browser.version();
  const planned = [];
  for (const protocol of selection.protocols) {
    for (const profile of selection.profiles) {
      for (const presentation of selection.presentations) {
        for (const caseId of selection.cases) {
          planned.push({
            protocol,
            profile,
            presentation,
            caseId,
          });
        }
      }
    }
  }
  report.selectedExpectedIdentities = planned.length;
  try {
    execution: for (const identity of planned) {
      if (
        report.checks.some(
          (check) => check.status === "passed" && sameIdentity(check, identity),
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
            "#/combat/equipment/melee",
          {
            waitUntil: "domcontentloaded",
            timeout: 60000,
          },
        );
        await settle(page, "equipment", "melee");
        const evidence = await cases[identity.caseId](page, identity);
        result = {
          ...identity,
          status: "passed",
          evidence,
        };
      } catch (error) {
        const diagnostics = await page
          .evaluate(() => {
            const host = document.querySelector(
              "#app-content iframe:not([hidden])",
            );
            const win = host?.contentWindow;
            const doc = win?.document;
            return {
              hash: location.hash,
              context: win?.GuidePage?.current(),
              detailTitle: doc?.getElementById("combat-detail-title")
                ?.textContent,
              dialogs: doc
                ? [...doc.querySelectorAll("dialog")].map((node) => ({
                    id: node.id,
                    open: node.open,
                  }))
                : [],
            };
          })
          .catch(() => null);
        const diagnosticPath = path.join(
          temporary,
          identityKeys.map((key) => identity[key]).join("-") + "-failure.png",
        );
        let diagnosticCaptured = false;
        if (!fs.existsSync(diagnosticPath)) {
          diagnosticCaptured = await page
            .screenshot({
              path: diagnosticPath,
            })
            .then(
              () => true,
              () => false,
            );
          if (diagnosticCaptured) {
            report.diagnosticCaptureOperations =
              (report.diagnosticCaptureOperations || 0) + 1;
          }
        }
        result = {
          ...identity,
          status: "failed",
          error: error.stack,
          diagnostics,
          diagnosticPath,
          diagnosticCaptured,
        };
        console.error(
          JSON.stringify({
            ...identity,
            error: error.stack,
          }),
        );
      } finally {
        assert(result);
        report.checks = report.checks.filter(
          (check) => !sameIdentity(check, identity),
        );
        report.checks.push(result);
        report.executionHistory.push(result);
        await context.close();
        delete report.running;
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
      (check) => check.status === "passed",
    ).length;
    report.acceptedSelectedIdentities = planned.filter((identity) =>
      report.checks.some(
        (check) => check.status === "passed" && sameIdentity(check, identity),
      ),
    ).length;
    report.status =
      report.acceptedSelectedIdentities === planned.length &&
      report.checks.every((check) => check.status === "passed") &&
      !report.errors.length
        ? "passed"
        : "failed";
    save();
  }
  console.log(
    JSON.stringify({
      status: report.status,
      acceptedUniqueIdentities: report.acceptedUniqueIdentities,
      selectedExpectedIdentities: report.selectedExpectedIdentities,
      actualExecutionCount: report.actualExecutionCount,
      runtimeErrors: report.errors.length,
      visualsPendingInspection: report.visuals.filter(
        (row) => row.inspection === "pending",
      ).length,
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
  console.error(error);
  process.exitCode = 1;
});
