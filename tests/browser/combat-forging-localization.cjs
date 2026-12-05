/* Actual-artifact acceptance for three generic forging categories and native skill conditions. */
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
const categories = ["forge", "enchant", "rings"];
const caseIds = [...categories, "skills"];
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
const identifiers = [
  "CanApplyTo",
  "IsForge",
  "timesEnchanted",
  "modData",
  "MaxHealth",
  "additionalPower",
  "UpgradeLevel",
  "ApplyGenerousEnchantment",
  "RANDOM_ARTIFACT_FOR_DIG_SPOT",
  "ArtifactSpotChances",
  "AnimationSpeedModifier",
  "ItemRegistry",
  "CombinedRing",
  "CanBeReforged",
  "GenerateRandomStats",
  "Slingshot",
  "MeleeWeapon",
  "addedSpeed",
  "damageMonster",
  "monsterDrop",
  "ForShavingEnchantment",
  "ScaledMin",
  "MaxStackWhenShaving",
  "IsBottomless",
  "IsEfficient",
  "getItemLevel",
  "GetAmmoDamage",
  "Grub",
  "Fly",
  "Bug",
  "Leaper",
  "RockCrab",
  "GalaxySoul",
  "Paladin",
  "Artificer",
  "Druid",
  "Bard",
  "Sorcerer",
  "CustomCompanions",
  "num",
  "true",
  "speed",
  "knockback",
  "appearance",
];
const leakPattern = new RegExp(
  "\\b(?:" +
    identifiers.join("|") +
    ")\\b|(?:StardewValley|SwordAndSorcerySMAPI|RidgesideVillage" +
    "|GameLocation|location)\\." +
    "|DN\\.SnS_" +
    "|Rafseazz\\.RSVC[CP]_" +
    "|Rafseazz\\.RSVCC\\.|\\([A-Z]{1,2}\\)[A-Za-z0-9_.]|\\b(?:max|min|Math\\.[A-Za-z]+" +
    "|Convert\\.[A-Za-z]+|GetTotalForgeLevels)\\s*\\(",
  "i",
);
const report = {
  schemaVersion: 1,
  batch: "combat-forging-localization",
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
    "Fresh browser contexts for three generic forging categories and skill " +
    "conditions across both actual profiles, file/HTTP and PC. " +
    "Every actual generic forging operation/result is opened through its " +
    "real table button. Checks rendered player text, complete native " +
    "result identity, input/cost/effect content, native tools filtering " +
    "and each skill unlock once. Native attributes/IDs and scripts are not " +
    "scanned as player text. Explicit unavailable vanilla skill routes are " +
    "tested. Dedicated material and destination option tables are covered " +
    "by the separate current-artifact clarity check. Actual double-paint " +
    "has a bounded deadline; this is functionality and visual acceptance, " +
    "not performance or a physical-device claim.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const table = (frame, id) => frame.locator("#combat-" + id + "-table");
function clean(text, label) {
  const hit = leakPattern.exec(text);
  assert(!hit, label + " leaks a technical identifier: " + hit?.[0]);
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
async function close(frame) {
  await press(frame.locator("#combat-detail-close"));
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function filters(frame, callback) {
  let owner = frame;
  await callback(owner);
  await paint(frame);
}
async function shot(page, frame, identity, label) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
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
async function forging(page, identity) {
  const data = truth[identity.profile];
  const category = identity.caseId;
  const operations = data.operations.filter(
    (operation) => operation.primaryView === category,
  );
  assert(
    operations.length > 0,
    "Each supported generic category has actual operations",
  );
  const frame = await route(page, "forging", category);
  const target = table(frame, "forging-" + category);
  const expected = operations.flatMap((operation) =>
    category === "enchant"
      ? operation.results.map((result) => ({
          id: JSON.stringify(["enchantment-result", operation.id, result.id]),
          operation,
          result,
        }))
      : [
          {
            id: operation.id,
            operation,
            result: null,
          },
        ],
  );
  assert.deepEqual(
    new Set(
      await target
        .locator("tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
    ),
    new Set(expected.map((row) => row.id)),
  );
  clean(await target.innerText(), category + " catalogue");
  const choices = await frame
    .locator("#combat-target option")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.value,
        label: node.textContent,
      })),
    );
  const kinds = new Set(
    expected.flatMap(({ operation, result }) =>
      result ? result.targetKinds : operation.targetKinds,
    ),
  );
  const selectable = kinds.size > 1;
  assert.equal(
    await frame
      .locator("#combat-target-control")
      .evaluate((node) => node.hidden),
    !selectable,
  );
  assert.deepEqual(
    new Set(choices.map((choice) => choice.id)),
    new Set(selectable ? ["all", ...kinds] : ["all"]),
  );
  const tools = choices.filter((choice) => choice.id === "tools");
  assert.deepEqual(
    tools,
    selectable && kinds.has("tools")
      ? [
          {
            id: "tools",
            label: "工具",
          },
        ]
      : [],
  );
  const checked = [];
  for (const row of expected) {
    const element = target.locator("tr" + attr("data-record-id", row.id));
    assert.equal(await element.count(), 1);
    assert.equal(
      await element.getAttribute("data-entity-id"),
      row.operation.id,
    );
    if (row.result) {
      assert.equal(await element.getAttribute("data-result-id"), row.result.id);
    }
    await press(element.locator("[data-combat-open]"));
    const body = frame.locator("#combat-detail-body");
    await frame.locator("#combat-detail-dialog").waitFor({
      state: "visible",
    });
    const title = await frame.locator("#combat-detail-title").innerText();
    assert.equal(
      title,
      row.result ? row.result.name + "附魔详情" : row.operation.name,
    );
    const text = await body.innerText();
    clean(text, category + " detail " + row.operation.id);
    const groups = body.locator("[data-combat-operation-result]");
    assert.deepEqual(
      await groups.evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatOperationResult),
      ),
      row.operation.results.map((result) => result.id),
    );
    if (row.result) {
      assert.equal(
        await body.locator('[data-combat-selected-result="true"]').count(),
        1,
      );
      assert.equal(
        await body
          .locator('[data-combat-selected-result="true"]')
          .getAttribute("data-combat-operation-result"),
        row.result.id,
      );
      assert(text.includes(row.result.targetText));
    }
    for (const part of [
      row.operation.description,
      row.operation.conditionText,
      row.operation.stageText,
      row.operation.retentionText,
      ...row.operation.costs.map((cost) => cost.text),
    ].filter(Boolean)) {
      assert(
        text.includes(part),
        "Complete operation wording: " + row.operation.id,
      );
    }
    for (const input of row.operation.inputs) {
      if (input.itemId) {
        const item = data.items.find((item) => item.id === input.itemId);
        assert(item);
        assert(text.includes(item.name));
      } else {
        assert(
          input.text || input.quantity !== null,
          "Dynamic input keeps its explicit text or quantity",
        );
        if (input.quantity !== null) {
          assert(text.includes("数量 " + input.quantity));
        }
      }
      for (const part of [input.text, input.conditionText].filter(Boolean)) {
        assert(text.includes(part));
      }
    }
    const referencedItemEffects = [];
    for (const result of row.operation.results) {
      const group = body.locator(
        attr("data-combat-operation-result", result.id),
      );
      const content = await group.innerText();
      const gear = data.equipment.find((gear) => gear.itemId === result.itemId);
      const completeEffects = [
        ...result.effects,
        ...(gear?.effects || []),
      ].filter(
        (effect, index, all) =>
          all.findIndex((value) => value.id === effect.id) === index,
      );
      for (const part of [
        result.name,
        result.text,
        result.conditionText,
        ...result.effects.flatMap((effect) => [
          effect.text,
          effect.conditionText,
        ]),
      ].filter(Boolean)) {
        assert(
          content.includes(part),
          "Complete native result and referenced equipment effects: " +
            result.id,
        );
      }
      if (result.itemId) {
        assert(
          content.includes(
            data.items.find((item) => item.id === result.itemId).name,
          ),
        );
        if (gear?.effects.length) {
          const link = group.locator(
            attr("data-combat-entity-id", result.itemId),
          );
          await press(link);
          const modal = await Item.ready(frame, result.itemId);
          const details = await modal.textContent();
          for (const effect of gear.effects) {
            for (const part of [effect.text, effect.conditionText].filter(
              Boolean,
            )) {
              assert(
                details.includes(part),
                "Missing referenced effect " + effect.id,
              );
            }
          }
          await Item.close(frame);
          await body.waitFor({
            state: "visible",
          });
          referencedItemEffects.push({
            itemId: result.itemId,
            resultId: result.id,
            effectIds: completeEffects.map((effect) => effect.id),
          });
        }
      }
    }
    if (!checked.length) {
      await shot(page, frame, identity, "player-operation");
    }
    checked.push({
      operationId: row.operation.id,
      resultId: row.result?.id || null,
      nativeResults: row.operation.results.length,
      referencedItemEffects,
    });
    await close(frame);
  }
  if (category === "enchant") {
    await filters(frame, (owner) =>
      owner.locator("#combat-target").selectOption("tools"),
    );
    const filtered = operations.flatMap((operation) =>
      operation.results
        .filter((result) => result.targetKinds.includes("tools"))
        .map((result) =>
          JSON.stringify(["enchantment-result", operation.id, result.id]),
        ),
    );
    assert(filtered.length > 0);
    assert.deepEqual(
      new Set(
        await target
          .locator("tbody tr")
          .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      ),
      new Set(filtered),
    );
    await filters(frame, (owner) =>
      owner.locator("#combat-target").selectOption("all"),
    );
    assert.equal(await target.locator("tbody tr").count(), expected.length);
  }
  if (identity.profile === "modded" && category === "rings") {
    const referenced = new Set(
      checked.flatMap((row) =>
        row.referencedItemEffects.flatMap((item) => item.effectIds),
      ),
    );
    assert(
      referenced.has(
        "(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities:companion",
      ),
      "Actual referenced ring equipment effect is fully checked",
    );
  }
  return {
    operations: operations.length,
    actualRows: expected.length,
    checked,
    targetToolLabel: tools[0]?.label ?? null,
    nativeToolsId: tools[0]?.id ?? null,
    noTechnicalPlayerText: true,
    allNativeResultsRetained: true,
  };
}
async function skills(page, identity) {
  const data = truth[identity.profile];
  if (!data.skills.length) {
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
    assert.equal(await table(frame, "skills-catalogue").count(), 0);
    return {
      status: "not-applicable",
      reason:
        "The vanilla environment has no supported independent Mod skill and explicitly falls back to equipment.",
    };
  }
  const frame = await route(page, "skills", "catalogue");
  const target = table(frame, "skills-catalogue");
  const checked = [];
  assert.equal(data.skills.length, 5);
  assert.equal(await target.locator("tbody tr").count(), 5);
  for (const skill of data.skills) {
    assert.equal(
      skill.conditionText,
      "",
      "Unlock prerequisites belong only to unlockText for the five current native skills",
    );
    assert(skill.unlockText);
    const row = target.locator("tr" + attr("data-entity-id", skill.id));
    const cell = row.locator("[data-column-id=conditions]");
    const text = await cell.innerText();
    assert.equal(text.split(skill.unlockText).length - 1, 1);
    clean(text, "Skill condition " + skill.id);
    const hash = await page.evaluate(
      (value) => GuidePageContext.entityHash(value),
      {
        kind: "combat-skill",
        id: skill.id,
      },
    );
    await page.evaluate((value) => (location.hash = value), hash);
    await settle(page, "skills", "catalogue");
    await frame.locator("#combat-detail-dialog").waitFor({
      state: "visible",
    });
    const body = frame.locator("#combat-detail-body");
    const detailText = await body.innerText();
    assert.equal(
      detailText.split(skill.unlockText).length - 1,
      1,
      "Unlock is not repeated as an extra condition in native skill detail",
    );
    const unlockValue = await body
      .locator("dl")
      .first()
      .locator("dd")
      .first()
      .innerText();
    assert.equal(unlockValue, skill.unlockText);
    assert(detailText.includes(skill.levelingText));
    if (!checked.length) {
      await shot(page, frame, identity, "unlock-once");
    }
    checked.push({
      skillId: skill.id,
      unlockText: skill.unlockText,
      conditionText: skill.conditionText,
      mainOccurrences: 1,
      detailOccurrences: 1,
    });
    await close(frame);
  }
  await route(page, "skills", "catalogue");
  await shot(page, frame, identity, "conditions-once");
  return {
    skills: checked,
    realAdditionalConditionsCoveredBySeparateSourceTests: true,
    noDisplayStringDeduplication: true,
  };
}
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
            page.setDefaultTimeout(30000);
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
              const evidence = await (caseId === "skills" ? skills : forging)(
                page,
                identity,
              );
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
