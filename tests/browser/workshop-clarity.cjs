/* Current-artifact dedicated workshop acceptance. No source overlay or game simulation. */
"use strict";

const Item = require("../helpers/item-detail-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press } = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[i + 1];
}
for (const key of Object.keys(args)) {
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "visual-output",
      "playwright",
      "chrome",
      "protocols",
      "profiles",
      "presentations",
      "cases",
    ].includes(key),
  );
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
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
);
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const ARSENAL = "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots";
const SHIELD = "SwordAndSorcerySMAPI.Framework.Menus.ShieldSigilMenu:convert";
const caseIds = [
  "options-and-details",
  "inactive-consumption",
  "search-and-lifecycle",
  "health-levels",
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
  );
}
const report = {
  schemaVersion: 1,
  batch: "workshop-clarity-current",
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
    "Four current regression cases × two current profiles × file/HTTP × " +
    "desktop. Reads complete same-batch combat " +
    "facts and preferences11. Real controls and public native entity " +
    "routes only. Every workshop candidate and its existing item detail " +
    "are visited; common main/detail structures are compared without " +
    "erasing scripts, IDs or business text. Inactive material costs remain " +
    "explicit. Search retention, page activation and partial SNS fallback " +
    "remain here; forging-query-reading validates the replacement filter " +
    "policy and matched-candidate navigation. No " +
    "current-save gating, source overlay or performance claim. Actual " +
    "double-paint is bounded by a five-second Node deadline.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const article = (frame, id, root = "#combat-workshop") =>
  frame.locator(root + " " + attr("data-combat-workshop-operation", id));
const choice = (scope, id) =>
  scope.locator("tr" + attr("data-combat-workshop-choice", id));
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
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  await paint(frame);
  assert.equal(
    await frame.evaluate(() => GuidePage.current().preferences.schemaVersion),
    11,
  );
  return frame;
}
async function route(
  page,
  role,
  category,
  expectedRole = role,
  expectedCategory = category,
) {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + "/" + category,
  );
  return settle(page, expectedRole, expectedCategory);
}
async function entityRoute(page, kind, id, role, category) {
  const hash = await page.evaluate(
    (entity) => GuidePageContext.entityHash(entity),
    {
      kind,
      id,
    },
  );
  await page.evaluate((value) => (location.hash = value), hash);
  const frame = await settle(page, role, category);
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "visible",
  });
  return frame;
}
async function close(frame) {
  await press(frame.locator("#combat-detail-close"));
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function setPacks(page, selected) {
  const picker = page.locator("#app-mod-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(page.locator("#app-mod-none"));
  for (const id of selected) {
    await picker.locator(attr("data-content-pack", id)).check();
  }
  await press(page.locator("#app-mod-apply"));
}
async function shot(page, frame, identity, label, focus = null) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  if (focus) {
    await focus.evaluate((node) =>
      node.scrollIntoView({
        block: "start",
        inline: "nearest",
      }),
    );
  }
  await paint(frame);
  const file = path.join(
    visual,
    identity.presentation + "-" + identity.caseId + "-" + label + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...identity,
    label,
    path: file,
    inspection: "pending",
  });
  save();
}
async function workshop(page, identity) {
  if (identity.profile === "vanilla") {
    const frame = await route(page, "forging", "workshop", "forging", "forge");
    assert.equal(
      await frame.evaluate(() =>
        GuidePage.navigation()
          .roles.find((role) => role.id === "forging")
          .categories.some((category) => category.id === "workshop"),
      ),
      false,
    );
    assert.equal(
      await frame.locator("[data-combat-workshop-operation]").count(),
      0,
    );
    return null;
  }
  const frame = await route(page, "forging", "workshop");
  await frame.locator("#combat-workshop").waitFor({
    state: "visible",
  });
  assert.equal(await frame.locator("#combat-workshop").count(), 1);
  assert.deepEqual(
    new Set(
      await frame
        .locator("#combat-workshop [data-combat-workshop-operation]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatWorkshopOperation),
        ),
    ),
    new Set([ARSENAL, SHIELD]),
  );
  return frame;
}
function rawOperation(identity, id) {
  return truth[identity.profile].operations.find(
    (operation) => operation.id === id,
  );
}
async function closure(scope, operation, data) {
  assert.equal(
    await scope.getAttribute("data-combat-workshop-kind"),
    operation.workshopKind,
  );
  const groups = [...operation.inputGroups].sort(
    (a, b) =>
      (a.unlockRequirement?.level ?? 0) - (b.unlockRequirement?.level ?? 0),
  );
  assert.deepEqual(
    await scope
      .locator("[data-combat-workshop-group]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatWorkshopGroup),
      ),
    groups.map((group) => group.id),
  );
  for (const group of groups) {
    const section = scope.locator(attr("data-combat-workshop-group", group.id));
    assert.deepEqual(
      await section
        .locator("tr[data-combat-workshop-choice]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatWorkshopChoice),
        ),
      group.choices.map((choice) => choice.id),
    );
    for (const candidate of group.choices) {
      const row = choice(section, candidate.id);
      assert.equal(
        await row.getAttribute("data-combat-workshop-item"),
        candidate.itemId,
      );
      assert(
        (await row.textContent()).includes(
          data.items.find((item) => item.id === candidate.itemId).name,
        ),
      );
      if (group.selectionRole === "material") {
        assert.equal(
          await row.locator("td").nth(1).textContent(),
          String(candidate.quantity),
        );
        for (const effect of candidate.effects) {
          assert(
            (await row.locator("td").nth(2).textContent()).includes(
              effect.text,
            ),
          );
        }
      } else {
        assert.equal(
          await row.locator("td").nth(1).textContent(),
          candidate.unlockRequirement.level + "级",
        );
      }
    }
  }
  return groups;
}
// The shell owns item details. Closing one restores any suspended workshop dialog.
async function visitItem(page, frame, link, itemId, data) {
  await press(link);
  const dialog = await Item.ready(page, itemId);
  await dialog.locator(".item-detail-summary").waitFor({
    state: "visible",
  });
  const item = data.items.find((entry) => entry.id === itemId);
  assert.equal(
    await dialog.locator("#item-detail-title").textContent(),
    `${item.name} · 物品详情`,
  );
  assert.equal(await page.locator("dialog[open]").count(), 1);
  assert.equal(await frame.locator("dialog[open]").count(), 0);
  await Item.close(page);
}
async function optionsAndDetails(page, identity) {
  const frame = await workshop(page, identity);
  if (!frame) {
    return {
      notApplicable: true,
      explicitVanillaFallback: true,
    };
  }
  const data = truth.modded;
  const checked = [];
  for (const id of [ARSENAL, SHIELD]) {
    const operation = rawOperation(identity, id);
    const main = article(frame, id);
    const groups = await closure(main, operation, data);
    const mainText = await main.textContent();
    if (id === SHIELD) {
      assert.equal(operation.inputs.length, 1);
      assert.equal(operation.inputs[0].itemId, null);
      assert.equal(operation.inputs[0].quantity, 1);
      assert.equal(operation.targetIds.length, 5);
      for (const itemId of operation.targetIds) {
        assert(
          mainText.includes(data.items.find((item) => item.id === itemId).name),
        );
      }
      assert(mainText.includes("交付 1 面"));
      assert.equal(
        await main.locator("thead th").nth(1).textContent(),
        "所需圣骑士等级",
      );
      await shot(page, frame, identity, "shield-options", main);
    }
    for (const group of groups) {
      for (const candidate of group.choices) {
        const link = choice(main, candidate.id)
          .locator(attr("data-combat-entity-id", candidate.itemId))
          .first();
        await visitItem(page, frame, link, candidate.itemId, data);
        assert.equal(await frame.locator("dialog[open]").count(), 0);
        assert.equal(await main.textContent(), mainText);
        checked.push({
          operationId: id,
          groupId: group.id,
          choiceId: candidate.id,
          itemId: candidate.itemId,
        });
      }
    }
    await entityRoute(page, "combat-operation", id, "forging", "workshop");
    const detail = article(frame, id, "#combat-detail-body");
    assert.equal(await detail.count(), 1);
    await closure(detail, operation, data);
    assert.equal(
      await detail.textContent(),
      mainText,
      "Main and detail consume the same complete workshop renderer",
    );
    const first = groups[0].choices[0];
    const dialog = frame.locator("#combat-detail-dialog");
    const detailLink = choice(detail, first.id)
      .locator(attr("data-combat-entity-id", first.itemId))
      .first();
    await visitItem(page, frame, detailLink, first.itemId, data);
    await dialog.waitFor({
      state: "visible",
    });
    assert.equal(await frame.locator("dialog[open]").count(), 1);
    assert.equal(await detail.textContent(), mainText);
    await shot(
      page,
      frame,
      identity,
      id === ARSENAL ? "weapon-detail" : "shield-detail",
      detail,
    );
    await close(frame);
    await route(page, "forging", "workshop");
  }
  assert.equal(checked.length, 22);
  assert.equal(
    new Set(checked.map((row) => row.operationId + "|" + row.choiceId)).size,
    22,
  );
  await shot(page, frame, identity, "all-options");
  return {
    nativeCandidates: checked,
    sharedMainDetail: true,
    oneDeliveredShield: true,
    singleDialogHistory: true,
  };
}
async function inactiveConsumption(page, identity) {
  const frame = await workshop(page, identity);
  if (!frame) {
    return {
      notApplicable: true,
      explicitVanillaFallback: true,
    };
  }
  const operation = rawOperation(identity, ARSENAL);
  const main = article(frame, ARSENAL);
  const groups = await closure(main, operation, truth.modded);
  const byId = new Map(groups.map((group) => [group.id, group]));
  assert.deepEqual(
    groups.map((group) => [
      group.id,
      group.unlockRequirement.skillId,
      group.unlockRequirement.level,
      group.optional,
    ]),
    [
      ["alloyingSlot", "DestyNova.SwordAndSorcery.Rogue", 2, true],
      ["gemSlot", "DestyNova.SwordAndSorcery.Rogue", 4, true],
      ["coatingSlot", "DestyNova.SwordAndSorcery.Rogue", 6, true],
    ],
  );
  assert.deepEqual(
    groups.map((group) => group.choices.length),
    [5, 7, 5],
  );
  assert(operation.stageText.includes("同时"));
  assert((await main.textContent()).includes(operation.stageText));
  assert((await main.textContent()).includes(operation.retentionText));
  const alloy = byId.get("alloyingSlot");
  const alloySection = main.locator(
    attr("data-combat-workshop-group", "alloyingSlot"),
  );
  assert.equal(alloy.effectStatus.kind, "inactive");
  assert.equal(
    await alloySection
      .locator("[data-combat-workshop-effect-status=inactive]")
      .count(),
    1,
  );
  assert((await alloySection.textContent()).includes(alloy.effectStatus.text));
  for (const material of alloy.choices) {
    assert.equal(material.quantity, 25);
  }
  const aqua = byId
    .get("gemSlot")
    .choices.find(
      (choice) => choice.itemId === "(O)DN.SnS_ExquisiteAquamarine",
    );
  assert(aqua);
  assert.equal(aqua.quantity, 1);
  assert.equal(aqua.effectStatus.kind, "inactive");
  assert(
    (await choice(main, aqua.id).textContent()).includes(
      aqua.effectStatus.text,
    ),
  );
  assert.equal(
    await main.locator("[data-combat-workshop-effect-status=inactive]").count(),
    2,
  );
  for (const group of operation.inputGroups) {
    const section = main.locator(attr("data-combat-workshop-group", group.id));
    assert((await section.textContent()).includes(group.text));
    const ids = new Set(group.choices.flatMap((choice) => choice.resultIds));
    assert.equal(ids.size, 1);
    const result = operation.results.find((result) => ids.has(result.id));
    assert(result);
    assert((await section.textContent()).includes(result.text));
    if (group.id !== "coatingSlot") {
      assert(!result.text.includes("完整效果"));
    }
  }
  await shot(page, frame, identity, "inactive-costs", alloySection);
  await shot(page, frame, identity, "inactive-gem", choice(main, aqua.id));
  return {
    groups: groups.map((group) => ({
      id: group.id,
      level: group.unlockRequirement.level,
      optional: group.optional,
      materials: group.choices.length,
    })),
    inactiveGroup: alloy.id,
    inactiveChoice: aqua.id,
    nativeCostsRetained: true,
    threeSimultaneousIndependentSlots: true,
  };
}
async function searchAndLifecycle(page, identity) {
  let frame = await workshop(page, identity);
  if (!frame) {
    return {
      notApplicable: true,
      explicitVanillaFallback: true,
    };
  }
  const nativeIds = () =>
    frame
      .locator("#combat-workshop [data-combat-workshop-operation]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatWorkshopOperation),
      );
  const material = truth.modded.items.find(
    (item) => item.id === "(O)DN.SnS_ExquisiteDiamond",
  );
  await frame.locator("#combat-search").fill(material.name);
  await paint(frame);
  assert.deepEqual(await nativeIds(), [ARSENAL]);
  assert.equal(
    await article(frame, ARSENAL)
      .locator("[data-combat-workshop-choice]")
      .count(),
    17,
  );
  assert((await article(frame, ARSENAL).locator("mark").count()) > 0);
  const filtered = await frame.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences),
  );
  const original = await frame.evaluateHandle(() => GuidePage);
  await route(page, "equipment", "melee");
  assert.equal(await frame.locator("#combat-workshop").isVisible(), false);
  frame = await route(page, "forging", "workshop");
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    filtered,
  );
  assert.equal(
    await frame.evaluate((api) => GuidePage === api, original),
    true,
  );
  await original.dispose();
  assert.equal(await frame.locator("#combat-workshop").count(), 1);
  assert.equal(
    await article(frame, ARSENAL)
      .locator("[data-combat-workshop-choice]")
      .count(),
    17,
  );
  await frame.locator("#combat-search").fill("");
  await paint(frame);
  assert.equal((await nativeIds()).length, 2);
  await setPacks(
    page,
    packs.filter((id) => id !== "SNS"),
  );
  frame = await settle(page, "forging", "forge");
  assert.equal(
    await frame.evaluate(() =>
      GuidePage.navigation()
        .roles.find((role) => role.id === "forging")
        .categories.some((category) => category.id === "workshop"),
    ),
    false,
  );
  await setPacks(page, packs);
  frame = await route(page, "forging", "workshop");
  assert.equal((await nativeIds()).length, 2);
  assert.equal(await frame.locator("#combat-workshop").count(), 1);
  await shot(page, frame, identity, "restored-workshop");
  return {
    searchNativeItem: material.id,
    allCandidatesRetained: true,
    searchClearRestoresBothOperations: true,
    activationSamePage: true,
    partialSnsOffFallback: true,
    environmentRestore: true,
    replacementFilterChecks: "forging-query-reading",
  };
}
async function healthLevels(page, identity) {
  if (identity.profile === "vanilla") {
    const frame = await route(
      page,
      "skills",
      "catalogue",
      "equipment",
      "melee",
    );
    assert.equal(
      await frame.evaluate(() =>
        GuidePage.navigation().roles.some((role) => role.id === "skills"),
      ),
      false,
    );
    return {
      notApplicable: true,
      explicitVanillaFallback: true,
    };
  }
  const checked = [];
  for (const [id, health] of [
    ["DestyNova.SwordAndSorcery.Rogue", 3],
    ["DestyNova.SwordAndSorcery.Paladin", 5],
  ]) {
    const skill = truth.modded.skills.find((skill) => skill.id === id);
    assert(skill);
    const frame = await entityRoute(
      page,
      "combat-skill",
      id,
      "skills",
      "catalogue",
    );
    const rows = frame.locator(
      "[data-combat-skill-progression] [data-combat-skill-level]",
    );
    assert.deepEqual(
      await rows.evaluateAll((nodes) =>
        nodes.map((node) => Number(node.dataset.level)),
      ),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    for (const level of skill.levels) {
      assert.equal(level.text.includes("DoLevelPerk"), false);
      assert(
        level.text.startsWith(
          "最大生命值 +" + health + "（每提升1级均获得，包括5级和10级）",
        ),
      );
      const node = frame.locator(
        "[data-combat-skill-progression] [data-combat-skill-level]" +
          attr("data-level", String(level.level)),
      );
      assert((await node.textContent()).includes(level.text));
      assert(!(await node.textContent()).includes("DoLevelPerk"));
      checked.push({
        skillId: id,
        level: level.level,
        health,
      });
    }
    await shot(
      page,
      frame,
      identity,
      health === 3 ? "rogue-health" : "paladin-health",
    );
    await close(frame);
  }
  assert.equal(checked.length, 20);
  return {
    nativeLevels: checked,
    professionLevelsPreserved: [5, 10],
    noMethodNameVisible: true,
  };
}
const cases = {
  "options-and-details": optionsAndDetails,
  "inactive-consumption": inactiveConsumption,
  "search-and-lifecycle": searchAndLifecycle,
  "health-levels": healthLevels,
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
            const context = await browser.newContext({
              viewport: report.environment.viewports[presentation],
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
            try {
              await context.addInitScript(
                (selected) => {
                  if (window === top) {
                    localStorage.setItem(
                      "stardew-guide-environment-v3",
                      JSON.stringify({
                        contentPacks: selected,
                      }),
                    );
                  }
                },
                profile === "vanilla" ? [] : packs,
              );
              await page.goto(
                (protocol === "file"
                  ? pathToFileURL(candidate).href
                  : "http://127.0.0.1:" + port + "/index.html") +
                  "#/combat/equipment/melee",
                {
                  waitUntil: "domcontentloaded",
                  timeout: 60000,
                },
              );
              await settle(page, "equipment", "melee");
              const evidence = await cases[caseId](page, identity);
              report.checks.push({
                ...identity,
                status: "passed",
                evidence,
              });
            } catch (error) {
              report.checks.push({
                ...identity,
                status: "failed",
                error: error.stack,
              });
            } finally {
              await context.close();
              delete report.running;
              save();
              console.log(
                JSON.stringify({
                  ...identity,
                  status: report.checks.at(-1).status,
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
    report.finishedAt = new Date().toISOString();
    report.actualExecutionCount = report.checks.length;
    report.status =
      report.checks.length ===
        selection.protocols.length *
          selection.profiles.length *
          selection.presentations.length *
          selection.cases.length &&
      report.checks.every((check) => check.status === "passed") &&
      !report.errors.length
        ? "passed"
        : "failed";
    save();
  }
  console.log(
    JSON.stringify({
      status: report.status,
      identities: report.checks.length,
      errors: report.errors.length,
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
