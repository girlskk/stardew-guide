/* Actual packaged forging queries and reading order; no source overlays. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press, columnSnapshot } = require("../helpers/table-settings.cjs");
const Item = require("../helpers/item-detail-browser.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[i + 1];
}
const keys = [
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
  assert(keys.includes(key), "Unknown option " + key);
}
for (const key of keys.slice(0, 7)) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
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
);
const categories = ["forge", "enchant", "rings", "reforge", "workshop"];
const caseIds = [
  "controls",
  "source-state",
  "reading-order",
  "workshop-candidates",
  "details-lifecycle",
];
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: (args.cases || caseIds.join(",")).split(","),
};
for (const [key, valid] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
  cases: caseIds,
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => valid.includes(value)),
  );
}
for (const directory of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(directory, {
    recursive: true,
  });
}
const report = {
  schemaVersion: 1,
  batch: "forging-query-reading-current",
  factsSchemaVersion: 14,
  preferencesSchemaVersion: 11,
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot: build,
  },
  selection,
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
    "Five groups in separate Windows Chrome contexts, file/HTTP and vanilla/Mod. " +
    "Visual review is recorded separately.",
  checks: [],
  executionHistory: [],
  errors: [],
  visuals: [],
};
const identityKeys = ["protocol", "profile", "presentation", "caseId"];
const same = (a, b) => identityKeys.every((key) => a[key] === b[key]);
if (args.resume) {
  const previous = JSON.parse(
    fs.readFileSync(path.resolve(args.resume), "utf8"),
  );
  assert.deepEqual(previous.artifact, report.artifact);
  report.checks = previous.checks.filter((row) => row.status === "passed");
  report.executionHistory = previous.executionHistory || previous.checks;
  report.errors = previous.errors || [];
  report.visuals = previous.visuals || [];
}
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (name, value) => "[" + name + "=" + JSON.stringify(value) + "]";
const table = (frame, category) =>
  frame.locator("#combat-forging-" + category + "-table");
const ARSENAL = "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots";
const SHIELD = "SwordAndSorcerySMAPI.Framework.Menus.ShieldSigilMenu:convert";
async function paint(frame) {
  await frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function settled(page, role, category) {
  await page.waitForFunction(
    ({ role, category }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      const snapshot = api?.current();
      return (
        document.getElementById("app-loading")?.hidden &&
        host?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        snapshot?.context.view === role &&
        snapshot?.context.category === category &&
        host.contentDocument.querySelector("main.app-ready")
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
  await paint(frame);
  assert.equal(
    await frame.evaluate(() => GuidePage.current().preferences.schemaVersion),
    11,
  );
  return frame;
}
async function route(page, role, category) {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + "/" + category,
  );
  return settled(page, role, category);
}
async function filters(frame, action, { cancel = false } = {}) {
  let owner = frame;
  await action(owner);
  await paint(frame);
}
async function reset(frame) {
  await filters(frame, (owner) =>
    press(owner.locator("[data-guide-filter-reset]")),
  );
}
async function clearSearch(frame) {
  await frame.locator("#combat-search").fill("");
  await paint(frame);
}
async function policy(frame) {
  return frame.evaluate(() =>
    Object.fromEntries(
      [
        ["sources", "combat-source-picker"],
        ["effect", "combat-effect-control"],
        ["targetKind", "combat-target-control"],
      ].map(([key, id]) => [key, !document.getElementById(id).hidden]),
    ),
  );
}
const expectedPolicy = (profile, category) => ({
  sources: profile === "modded" && ["rings", "reforge"].includes(category),
  effect: ["forge", "enchant", "reforge"].includes(category),
  targetKind: category === "enchant",
});
async function sourceOptions(frame) {
  return frame
    .locator("#combat-source-picker [data-device-picker-option]")
    .evaluateAll((nodes) => nodes.map((node) => node.value));
}
async function chooseSources(owner, action) {
  const host = owner.locator("#combat-source-picker");
  const summary = host.locator("summary");
  await press(summary);
  await press(
    host.locator("[data-device-picker-action=" + JSON.stringify(action) + "]"),
  );
  if (await host.locator("details").evaluate((node) => node.open)) {
    await summary.press("Escape");
  }
}
async function layout(frame) {
  const result = await frame.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  assert(
    result.documentWidth <= result.width + 1 &&
      result.bodyWidth <= result.width + 1,
    "No page overflow " + JSON.stringify(result),
  );
  return result;
}
async function screenshot(page, frame, identity, label, focus = null) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  if (focus) {
    await focus.scrollIntoViewIfNeeded();
  }
  await paint(frame);
  const filename = path.join(
    visual,
    identity.presentation + "-" + label + ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visuals = report.visuals.filter((row) => row.path !== filename);
  report.visuals.push({
    ...identity,
    path: filename,
    label,
    inspection: "pending",
  });
  save();
}
async function controlsCase(page, identity) {
  const results = [];
  for (const category of categories.filter(
    (value) => value !== "workshop" || identity.profile === "modded",
  )) {
    const frame = await route(page, "forging", category);
    await clearSearch(frame);
    const actual = await policy(frame);
    const expected = expectedPolicy(identity.profile, category);
    assert.deepEqual(actual, expected, "Useful controls for " + category);
    const before = await sourceOptions(frame);
    if (category === "workshop") {
      assert(await frame.locator("#combat-search").isVisible());
      assert.equal(before.length, 1);
    } else if (expected.effect) {
      await frame.locator("#combat-search").fill("没有对应结果的检索条件");
      await paint(frame);
      assert.deepEqual(
        await policy(frame),
        expected,
        "Control availability is not based on local text results",
      );
      assert.deepEqual(
        await sourceOptions(frame),
        before,
        "Source catalogue stable during local search",
      );
      await clearSearch(frame);
    }
    results.push({
      category,
      policy: actual,
      sourceOptions: before,
      layout: await layout(frame),
    });
  }
  const frame = await route(page, "equipment", "melee");
  assert(
    await frame
      .locator("#combat-effect-control")
      .evaluate((node) => !node.hidden),
    "Other role effect control remains",
  );
  assert.equal(
    await frame.locator("#combat-forging-overview").isVisible(),
    false,
  );
  return {
    categories: results,
    otherRoleControlsPreserved: true,
  };
}
async function sourceStateCase(page, identity) {
  const profile = identity.profile;
  let frame = await route(
    page,
    "forging",
    profile === "modded" ? "rings" : "enchant",
  );
  const category = profile === "modded" ? "rings" : "enchant";
  await reset(frame);
  if (profile === "modded") {
    assert.deepEqual(
      new Set(await sourceOptions(frame)),
      new Set(["V", "RSV"]),
    );
    const count = truth.modded.operations.filter(
      (row) => row.primaryView === "rings",
    ).length;
    await filters(frame, (owner) => chooseSources(owner, "none"));
    assert.equal(
      await table(frame, category).locator("tbody tr").count(),
      0,
      "Empty legal source selection stays empty",
    );
    await reset(frame);
    assert.equal(
      await table(frame, category).locator("tbody tr").count(),
      count,
    );
    await filters(frame, async (owner) => {
      const host = owner.locator("#combat-source-picker");
      await press(host.locator("summary"));
      await press(host.locator('[data-device-picker-option][value="RSV"]'));
      await host.locator("summary").press("Escape");
    });
    assert.equal(await table(frame, category).locator("tbody tr").count(), 2);
    assert.deepEqual(
      await frame.evaluate(
        () => GuidePage.current().preferences.groups["forging:rings"].sources,
      ),
      ["V"],
    );
  } else {
    await filters(frame, (owner) =>
      owner.locator("#combat-target").selectOption("tools"),
    );
    assert((await table(frame, category).locator("tbody tr").count()) > 0);
    assert.deepEqual(
      await frame.evaluate(
        () =>
          GuidePage.current().preferences.groups["forging:enchant"].targetKind,
      ),
      "tools",
    );
  }
  const saved = await frame.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences),
  );
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  frame = await settled(page, "forging", category);
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    saved,
    "Current preferences restore after reload",
  );
  await reset(frame);
  assert.equal(
    await frame.evaluate(
      () =>
        GuidePage.current().preferences.groups[
          "forging:" + GuidePage.current().context.category
        ].search,
    ),
    "",
  );
  return {
    profile,
    sourceOrTargetRestored: true,
    emptySelectionPreserved: profile === "modded",
    v11Restored: true,
  };
}
async function readingCase(page, identity) {
  const expected = {
    forge: ["name", "results", "inputs", "stage", "retention"],
    enchant: ["name", "effects", "targets", "method", "conditions"],
    rings: ["name", "results", "inputs", "retention"],
    reforge: ["name", "reforgeStatus", "reforgeChanges", "results"],
  };
  const evidence = [];
  for (const category of ["forge", "enchant", "rings", "reforge"]) {
    const frame = await route(page, "forging", category);
    const target = table(frame, category);
    assert.deepEqual(
      (await columnSnapshot(target))
        .filter((value) => !value.hidden)
        .map((value) => value.id),
      expected[category],
    );
    if (["forge", "enchant", "rings"].includes(category)) {
      assert.equal(
        await target.locator('thead [data-column-id="costs"]').count(),
        0,
        "No empty costs column",
      );
    }
    const overview = frame.locator("#combat-forging-overview");
    assert.equal(
      await overview.isVisible(),
      category !== "reforge",
      "Reforge retains its existing single common explanation",
    );
    if (category === "enchant") {
      const methods = truth[identity.profile].operations.filter(
        (row) => row.primaryView === "enchant",
      );
      assert.equal(
        await overview.locator("[data-combat-forging-method]").count(),
        methods.length,
      );
      for (const method of methods) {
        const group = overview.locator(
          attr("data-combat-forging-method", method.id),
        );
        assert.equal(await group.count(), 1);
        const text = await group.textContent();
        for (const input of method.inputs) {
          if (input.itemId) {
            const item = truth[identity.profile].items.find(
              (row) => row.id === input.itemId,
            );
            assert(item && text.includes(item.name));
            if (input.quantity !== null) {
              assert(text.includes(String(input.quantity)));
            }
          }
        }
        assert(text.includes(method.stageText));
        assert(text.includes(method.retentionText));
        assert(text.includes(method.conditionText));
      }
      assert.equal(
        await target.locator("tbody tr").count(),
        methods.reduce((sum, method) => sum + method.results.length, 0),
      );
    }
    if (category === "forge") {
      await screenshot(page, frame, identity, "forge-reading", target);
    }
    evidence.push({
      category,
      visibleColumns: expected[category],
      layout: await layout(frame),
    });
  }
  return {
    tables: evidence,
  };
}
function operation(profile, id) {
  return truth[profile].operations.find((row) => row.id === id);
}
const article = (frame, id) =>
  frame.locator(
    "#combat-workshop " + attr("data-combat-workshop-operation", id),
  );
const choice = (host, id) =>
  host.locator(attr("data-combat-workshop-choice", id));
async function workshopCase(page, identity) {
  if (identity.profile === "vanilla") {
    const frame = await route(page, "forging", "forge");
    assert.equal(
      await frame.locator('[data-combat-category="workshop"]').count(),
      0,
    );
    return {
      notApplicable: true,
      vanillaFallback: true,
    };
  }
  const frame = await route(page, "forging", "workshop");
  const weapon = operation("modded", ARSENAL);
  const shield = operation("modded", SHIELD);
  const original = {};
  for (const op of [weapon, shield]) {
    const host = article(frame, op.id);
    assert.equal(await host.count(), 1);
    assert.equal(
      await host.locator("[data-combat-workshop-choice]").count(),
      op.inputGroups.reduce((sum, group) => sum + group.choices.length, 0),
    );
    for (const group of op.inputGroups) {
      original[group.id] = await host
        .locator(
          attr("data-combat-workshop-group", group.id) +
            " [data-combat-workshop-choice]",
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatWorkshopChoice),
        );
    }
  }
  const coating = weapon.inputGroups.find(
    (group) => group.id === "coatingSlot",
  );
  const target = coating.choices.find((value) => value.itemId === "(O)684");
  assert(target);
  const item = truth.modded.items.find((value) => value.id === target.itemId);
  await frame.locator("#combat-search").fill(item.name);
  await paint(frame);
  assert.equal(
    await frame.evaluate(() => document.activeElement?.id),
    "combat-search",
    "Live search does not steal typing focus",
  );
  const host = article(frame, ARSENAL);
  const group = host.locator(attr("data-combat-workshop-group", coating.id));
  assert.equal(
    await group
      .locator("[data-combat-workshop-choice]")
      .first()
      .getAttribute("data-combat-workshop-choice"),
    target.id,
  );
  assert.equal(await host.locator("[data-combat-workshop-choice]").count(), 17);
  assert((await choice(host, target.id).locator("mark").count()) > 0);
  const jump = frame.locator(
    "#combat-workshop-nav button" +
      attr("data-combat-workshop-jump-choice", target.id),
  );
  assert.equal(await jump.count(), 1);
  await press(jump);
  assert.equal(
    await frame.evaluate(
      () => document.activeElement?.dataset.combatWorkshopChoice,
    ),
    target.id,
    "Navigation focuses the concrete native choice",
  );
  await screenshot(
    page,
    frame,
    identity,
    "workshop-match",
    choice(host, target.id),
  );
  await press(
    choice(host, target.id).locator(
      "[data-combat-entity-id=" + JSON.stringify(target.itemId) + "]",
    ),
  );
  await Item.ready(page, target.itemId);
  await press(Item.modal(page).locator("[data-item-detail-close]"));
  await Item.modal(page).waitFor({
    state: "hidden",
  });
  await paint(frame);
  assert.equal(await frame.locator("#combat-search").inputValue(), item.name);
  assert.equal(
    await article(frame, ARSENAL)
      .locator("[data-combat-workshop-choice]")
      .count(),
    17,
  );
  await clearSearch(frame);
  for (const [groupId, ids] of Object.entries(original)) {
    const op = weapon.inputGroups.some((group) => group.id === groupId)
      ? weapon
      : shield;
    assert.deepEqual(
      await article(frame, op.id)
        .locator(
          attr("data-combat-workshop-group", groupId) +
            " [data-combat-workshop-choice]",
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatWorkshopChoice),
        ),
      ids,
      "Clearing search restores native candidate order",
    );
  }
  const aqua = weapon.inputGroups
    .flatMap((group) => group.choices)
    .find((value) => value.itemId === "(O)DN.SnS_ExquisiteAquamarine");
  assert(aqua);
  const aquaItem = truth.modded.items.find((value) => value.id === aqua.itemId);
  await frame.locator("#combat-search").fill(aquaItem.name);
  await paint(frame);
  assert.deepEqual(
    await frame
      .locator("#combat-workshop-nav button[data-combat-workshop-jump-choice]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatWorkshopJumpChoice),
      ),
    [aqua.id],
    "A shared result note must not make all seven gems match aquamarine",
  );
  assert.equal(
    await article(frame, ARSENAL)
      .locator("[data-combat-workshop-choice]")
      .count(),
    17,
  );
  await clearSearch(frame);
  const destination =
    shield.inputGroups[0].choices.find(
      (value) => value.itemId === "(W)DN.SnS_SorcererShield",
    ) || shield.inputGroups[0].choices.at(-1);
  const shieldItem = truth.modded.items.find(
    (item) => item.id === destination.itemId,
  );
  await frame.locator("#combat-search").fill(shieldItem.name);
  await paint(frame);
  assert.equal(
    await article(frame, SHIELD)
      .locator("[data-combat-workshop-choice]")
      .count(),
    5,
  );
  const shieldJump = frame.locator(
    "#combat-workshop-nav button" +
      attr("data-combat-workshop-jump-choice", destination.id),
  );
  assert.equal(await shieldJump.count(), 1);
  await press(shieldJump);
  assert.equal(
    await frame.evaluate(
      () => document.activeElement?.dataset.combatWorkshopChoice,
    ),
    destination.id,
  );
  await clearSearch(frame);
  assert.equal(
    await frame
      .locator(
        "#combat-workshop-nav button[data-combat-workshop-jump-operation]",
      )
      .count(),
    2,
  );
  return {
    nativeOperations: 2,
    allCandidates: 22,
    materialChoiceId: target.id,
    shieldChoiceId: destination.id,
    matchedCandidateFirst: true,
    nativeOrderRestored: true,
    publicMaterialDetailReturned: true,
    layout: await layout(frame),
  };
}
async function detailsCase(page, identity) {
  let frame = await route(page, "forging", "forge");
  const upgrade = truth[identity.profile].operations.find(
    (op) =>
      op.primaryView === "forge" &&
      op.id === "StardewValley.Tool.Forge:(W)4:GalaxySoul",
  );
  const result = upgrade.results.find((result) => result.itemId);
  assert(result);
  const link = table(frame, "forge").locator(
    attr("data-entity-id", upgrade.id) +
      " " +
      attr("data-combat-result-item", result.itemId),
  );
  assert.equal(await link.count(), 1);
  await press(link);
  await Item.ready(page, result.itemId);
  await press(Item.modal(page).locator("[data-item-detail-close]"));
  await Item.modal(page).waitFor({
    state: "hidden",
  });
  await paint(frame);
  const api = await frame.evaluateHandle(() => GuidePage);
  await route(page, "equipment", "melee");
  frame = await route(page, "forging", "enchant");
  assert.equal(await frame.evaluate((api) => GuidePage === api, api), true);
  await api.dispose();
  assert.equal(await frame.locator("#combat-forging-overview").count(), 1);
  assert.equal(await frame.locator("[data-combat-forging-method]").count(), 2);
  await route(page, "forging", "forge");
  frame = await route(page, "forging", "enchant");
  assert.equal(
    await frame.locator("[data-combat-forging-method]").count(),
    2,
    "Reactivation does not duplicate summary subscribers or nodes",
  );
  return {
    resultItemId: result.itemId,
    publicEquipmentDetail: true,
    sameRuntimeOnReturn: true,
    uniqueSummaryHost: true,
    uniqueMethodRows: true,
    layout: await layout(frame),
  };
}
const cases = {
  controls: controlsCase,
  "source-state": sourceStateCase,
  "reading-order": readingCase,
  "workshop-candidates": workshopCase,
  "details-lifecycle": detailsCase,
};
async function main() {
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(bytes);
    }
    response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
    response.end();
  });
  const port = await listenHttp(server);
  const { chromium } = require(path.resolve(args.playwright));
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
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          for (const caseId of selection.cases) {
            const identity = {
              protocol,
              profile,
              presentation,
              caseId,
            };
            if (report.checks.some((row) => same(row, identity))) {
              continue;
            }
            const context = await browser.newContext({
              viewport: report.environment.viewports[presentation],
              deviceScaleFactor: 1,
              locale: "zh-CN",
              timezoneId: "Asia/Shanghai",
            });
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            const localErrors = [];
            page.on("pageerror", (error) =>
              localErrors.push({
                type: "page",
                message: error.message,
              }),
            );
            page.on("console", (message) => {
              if (message.type() === "error") {
                localErrors.push({
                  type: "console",
                  message: message.text(),
                });
              }
            });
            page.on("requestfailed", (request) => {
              if (request.failure()?.errorText !== "net::ERR_ABORTED") {
                localErrors.push({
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
                    "stardew-guide-combat-v10:" + profile,
                    JSON.stringify({
                      schemaVersion: 10,
                      groups: {
                        "forging:forge": {
                          search: "old-format-must-not-restore",
                          sources: [],
                        },
                      },
                    }),
                  );
                },
                {
                  profile,
                  packs: book.profiles.modded.contentPacks.map(
                    (pack) => pack.id,
                  ),
                },
              );
              await page.goto(
                (protocol === "file"
                  ? pathToFileURL(candidate).href
                  : "http://127.0.0.1:" + port + "/index.html") +
                  "#/combat/forging/forge",
                {
                  waitUntil: "domcontentloaded",
                  timeout: 60000,
                },
              );
              const frame = await settled(page, "forging", "forge");
              assert.equal(
                await frame.locator("#combat-search").inputValue(),
                "",
                "Old preference key is not restored",
              );
              const evidence = await cases[caseId](page, identity);
              assert.deepEqual(localErrors, [], "No normal runtime errors");
              result = {
                ...identity,
                status: "passed",
                evidence,
              };
            } catch (error) {
              result = {
                ...identity,
                status: "failed",
                error: error.stack,
              };
              if (localErrors.length) {
                report.errors.push(
                  ...localErrors.map((error) => ({
                    ...identity,
                    ...error,
                  })),
                );
              }
            } finally {
              await context.close();
              report.checks = report.checks.filter(
                (row) => !same(row, identity),
              );
              report.checks.push(result);
              report.executionHistory.push(result);
              delete report.running;
              save();
              console.log(
                JSON.stringify({
                  ...identity,
                  status: result.status,
                }),
              );
            }
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    report.chromeAndHttpClosed = true;
    report.finishedAt = new Date().toISOString();
    report.counts = {
      expected:
        selection.protocols.length *
        selection.profiles.length *
        selection.presentations.length *
        selection.cases.length,
      passed: report.checks.filter((row) => row.status === "passed").length,
      failed: report.checks.filter((row) => row.status === "failed").length,
      actualExecutions: report.executionHistory.length,
      errors: report.errors.length,
    };
    report.status =
      report.counts.passed === report.counts.expected &&
      !report.counts.failed &&
      !report.errors.length
        ? "passed"
        : "failed";
    save();
  }
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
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
