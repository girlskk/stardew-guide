/* Actual same-batch handbook: complete skills, player monster information and native equipment. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press } = require("../helpers/table-settings.cjs");
const {
  ready: waitItem,
  close: closeItem,
} = require("../helpers/item-detail-browser.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
  );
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
for (const [profile, data] of Object.entries(truth)) {
  assert.equal(data.profile, profile);
  assert(data.items.every((item) => Object.hasOwn(item, "heldEffect")));
}
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const caseIds = [
  "skillcolumns",
  "locationentries",
  "monsterinfo",
  "monsterpicker",
  "trinkets",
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
  batch: "combat-player-information",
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
    "Fresh browser contexts for each of five cases × two profiles × " +
    "file/HTTP × PC. Reads the actual artifact and its same-batch " +
    "combat facts. Real controls and supported " +
    "native-ID entity URLs. Vanilla independent-skill absence is " +
    "explicitly checked. Actual two-frame waits have a five-second Node " +
    "deadline and do not treat a timeout as painting. This is " +
    "functional/visual acceptance, not timing or a physical-device claim.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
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
async function settle(page, role = null, category = null) {
  await page.waitForFunction(
    ({ role, category }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup.current().phase === "ready" &&
        (!role || api.current().context.view === role) &&
        (!category || api.current().context.category === category)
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
    "#/combat/" + role + (category ? "/" + category : ""),
  );
  return settle(page, expectedRole, expectedCategory);
}
async function entityRoute(page, kind, id) {
  const hash = await page.evaluate(
    (entity) => GuidePageContext.entityHash(entity),
    {
      kind,
      id,
    },
  );
  await page.evaluate((value) => (location.hash = value), hash);
  const frame = await settle(page);
  await waitItem(page, id);
  return frame;
}
const table = (frame, id) => frame.locator("#combat-" + id + "-table");
const prefs = (frame) =>
  frame.evaluate(() => JSON.stringify(GuidePage.current().preferences));
const rowIds = (target) =>
  target
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
async function filters(frame, fn, { cancel = false } = {}) {
  let owner = frame;
  await fn(owner);
  await paint(frame);
}
async function choose(owner, prefix, id) {
  const input = owner.locator("#" + prefix + "-search");
  await press(input);
  await owner.locator("#" + prefix + "-popup").waitFor({
    state: "visible",
  });
  await press(
    owner.locator(
      "#" + prefix + "-options " + attr("data-guide-choice-id", id),
    ),
  );
}
async function close(frame) {
  await press(frame.locator("#combat-detail-close"));
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function reset(frame) {
  await filters(frame, (owner) =>
    press(owner.locator("[data-guide-filter-reset]")),
  );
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
async function infoOnly(frame) {
  const body = frame.locator("#combat-detail-body");
  assert.equal(
    await body.locator('[data-combat-detail-subview="monster-drops"]').count(),
    1,
  );
  const duplicateControls = [
    "#combat-detail-location-search",
    "#combat-detail-reward-search",
    '[data-combat-relation-table="monster-locations"]',
    '[data-combat-relation-table="monster-drops"]',
    '[data-combat-detail-subview="monster-locations"]',
  ];
  assert.equal(
    await body.locator(duplicateControls.join(",")).count(),
    0,
    "Monster information links to rewards without repeating query controls or tables",
  );
}
async function skillcolumns(page, identity) {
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
    assert.equal(
      await frame.locator("#combat-skills-catalogue-table").count(),
      0,
    );
    return {
      status: "not-applicable",
      reason:
        "The vanilla environment has no supported independent Mod skills; the requested route explicitly falls back.",
    };
  }
  const frame = await route(page, "skills", "catalogue");
  const target = table(frame, "skills-catalogue");
  const keys = [
    "branchFirst",
    "branchFirstAdvanced",
    "branchSecond",
    "branchSecondAdvanced",
  ];
  assert.deepEqual(
    await target
      .locator("thead th")
      .evaluateAll(
        (nodes, keys) =>
          nodes
            .map((node) => node.dataset.columnId)
            .filter((id) => keys.includes(id)),
        keys,
      ),
    keys,
  );
  assert.equal(await target.locator("tbody tr").count(), data.skills.length);
  const fixedColumns = await frame.evaluate((keys) => {
    const columns = CombatDefinitions.columns("skills:catalogue");
    const table = document.querySelector("#combat-skills-catalogue-table");
    return keys.map((id) => {
      const definition = columns.find((column) => column.id === id);
      const header = table.querySelector('th[data-column-id="' + id + '"]');
      const cell = table.querySelector('tbody td[data-column-id="' + id + '"]');
      return {
        id,
        width: definition.width,
        fixedWidth: definition.fixedWidth,
        headerWidth: header.getBoundingClientRect().width,
        cellWidth: cell.getBoundingClientRect().width,
      };
    });
  }, keys);
  assert.deepEqual(
    fixedColumns.map((column) => column.fixedWidth),
    [260, 340, 260, 340],
  );
  for (const column of fixedColumns) {
    assert.equal(column.fixedWidth, column.width);
    assert(
      Math.abs(column.headerWidth - column.fixedWidth) <= 1,
      "Actual profession header width: " + column.id,
    );
    assert(
      Math.abs(column.cellWidth - column.fixedWidth) <= 1,
      "Actual profession body width: " + column.id,
    );
  }
  const evidence = [];
  for (const skill of data.skills) {
    const row = target.locator("tr" + attr("data-entity-id", skill.id));
    const roots = skill.branches.filter((branch) => branch.parentId === null);
    assert.equal(await row.count(), 1);
    assert.equal(
      await row
        .locator(
          "td[data-column-id=name] button" + attr("data-combat-open", skill.id),
        )
        .count(),
      1,
    );
    for (const [index, column] of ["branchFirst", "branchSecond"].entries()) {
      const cell = row.locator(attr("data-column-id", column));
      const advanced = row.locator(attr("data-column-id", column + "Advanced"));
      const root = roots[index];
      assert(root);
      const children = skill.branches.filter(
        (branch) => branch.parentId === root.id,
      );
      assert.deepEqual(
        await cell
          .locator("[data-combat-skill-branch]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.combatSkillBranch),
          ),
        [root.id],
      );
      assert.deepEqual(
        await advanced
          .locator("[data-combat-skill-branch]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.combatSkillBranch),
          ),
        children.map((child) => child.id),
      );
      for (const [node, scope] of [
        [root, cell],
        ...children.map((child) => [
          child,
          advanced.locator(attr("data-combat-skill-branch", child.id)),
        ]),
      ]) {
        const text = await scope.textContent();
        for (const part of [
          node.name,
          node.description,
          node.conditionText,
          ...(node.effects || []).flatMap((effect) => [
            effect.text,
            effect.conditionText,
          ]),
        ].filter(Boolean)) {
          assert(
            text.includes(part),
            "Complete profession content remains visible: " + node.id,
          );
        }
        assert(!text.includes("5级可选") && !text.includes("10级可选"));
      }
      for (const scope of [cell, advanced]) {
        assert.equal(await scope.locator("button,details").count(), 0);
      }
    }
    const leveling = await row
      .locator("[data-column-id=leveling]")
      .textContent();
    assert(leveling.includes(skill.levelingText));
    assert(
      !/AddExperience|OnMonsterSlay|PLAYER_HAS_SEEN_EVENT|HasSeenevent/.test(
        leveling,
      ),
    );
    evidence.push({
      skillId: skill.id,
      rootIds: roots.map((root) => root.id),
      fullBranches: skill.branches.length,
      levelingText: skill.levelingText,
    });
  }
  const professionTextBounds = await target
    .locator("tbody tr")
    .first()
    .locator(".combat-profession-entry > span")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        const cell = node.closest("td");
        return {
          width: node.getBoundingClientRect().width,
          height: node.getBoundingClientRect().height,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
          cellHeight: cell.clientHeight,
          visibility: style.visibility,
          display: style.display,
          overflowY: style.overflowY,
          lineClamp: style.webkitLineClamp,
        };
      }),
    );
  assert(professionTextBounds.length >= 4);
  for (const box of professionTextBounds) {
    assert(
      box.width >= 220 && box.height > 0,
      "Profession description has a readable fixed-column text area",
    );
    assert(box.visibility === "visible" && box.display !== "none");
    assert(!["hidden", "clip"].includes(box.overflowY));
    assert(!box.lineClamp || box.lineClamp === "none");
    assert(
      box.scrollHeight <= box.clientHeight + 1 &&
        box.height <= box.cellHeight + 1,
      "Complete profession text is not clipped",
    );
  }
  const selected = data.skills.find((skill) =>
    skill.levels.some((level) => level.unlockRefs.length),
  );
  assert(selected);
  await press(
    target.locator(
      "tr" +
        attr("data-entity-id", selected.id) +
        ' [data-combat-relation-section="skill-levels"]',
    ),
  );
  await frame.locator("[data-combat-skill-progression]").waitFor({
    state: "visible",
  });
  const levelGrid = await frame
    .locator(".combat-skill-levels")
    .evaluate((node) => ({
      display: getComputedStyle(node).display,
      columns: getComputedStyle(node)
        .gridTemplateColumns.split(/\s+/)
        .filter(Boolean),
      childCount: node.children.length,
    }));
  assert.equal(levelGrid.display, "grid");
  assert.equal(
    levelGrid.columns.length,
    2,
    "Actual level-unlock grid follows the current presentation",
  );
  assert.equal(levelGrid.childCount, selected.levels.length);
  await shot(page, frame, identity, "level-unlocks");
  const ref = selected.levels.flatMap((level) => level.unlockRefs)[0];
  const link = frame.locator(attr("data-combat-skill-unlock-ref", ref.id));
  assert.equal(await link.count(), 1);
  await press(link);
  const item = await waitItem(page, ref.itemId);
  assert(
    (await item.locator("#item-detail-title").textContent()).includes(
      data.items.find((value) => value.id === ref.itemId).name,
    ),
  );
  await closeItem(page);
  await frame.locator("#combat-detail-dialog[open]").waitFor({
    state: "visible",
  });
  assert.equal(
    await frame.locator("[data-combat-skill-progression]").count(),
    1,
  );
  await close(frame);
  await shot(page, frame, identity, "four-static-columns");
  return {
    skills: evidence,
    allFourCellsStaticAndComplete: true,
    fixedColumns,
    professionTextUnclipped: true,
    levelGrid,
    nativeLevelReference: ref.id,
    existingItemDetailReused: true,
  };
}
async function locationentries(page, identity) {
  const data = truth[identity.profile];
  const frame = await route(page, "locations", "catalogue");
  const target = table(frame, "locations-catalogue");
  const known = data.locations.filter(
    (location) =>
      location.entrySourceRefs.length && !location.entryText.includes("未收录"),
  );
  assert(
    known.length > 0,
    "Proven entries are not all replaced with an unknown placeholder",
  );
  const checked = [];
  for (const location of known.slice(0, 3)) {
    await filters(frame, (owner) =>
      owner.locator("#combat-location").selectOption(location.id),
    );
    const rows = target.locator("tbody tr");
    assert((await rows.count()) > 0);
    assert.deepEqual(
      new Set(
        await rows.evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.entityId),
        ),
      ),
      new Set([location.id]),
    );
    await press(rows.first().locator("[data-combat-open]"));
    assert(
      (await frame.locator("#combat-detail-body").textContent()).includes(
        location.entryText,
      ),
    );
    const monster = frame
      .locator(
        '#combat-detail-body [data-combat-entity-kind="monster"]:not([data-combat-detail-subview])',
      )
      .first();
    if (await monster.count()) {
      await press(monster);
      await infoOnly(frame);
      await press(frame.locator("#combat-detail-back"));
      assert(
        (await frame.locator("#combat-detail-body").textContent()).includes(
          location.entryText,
        ),
      );
    }
    await close(frame);
    checked.push({
      locationId: location.id,
      entryText: location.entryText,
      sourceRefs: location.entrySourceRefs,
    });
  }
  const restoredEntries = [];
  if (identity.profile === "modded") {
    const woods = data.locations.find((location) => location.id === "Woods");
    assert(woods?.modifiedBy.includes("SVE") && woods.vanilla);
    await setPacks(page, ["ES", "SNS"]);
    const partial = await route(page, "locations", "catalogue");
    await filters(partial, (owner) =>
      owner.locator("#combat-location").selectOption("Woods"),
    );
    const actual = await partial.evaluate(() => {
      const location = GuidePage.application().location("Woods").record;
      return {
        entryStatus: location.entryStatus,
        entryText: location.entryText,
        entrySourceRefs: location.entrySourceRefs,
        sourceRefs: location.sourceRefs,
      };
    });
    assert.deepEqual(actual, woods.vanilla);
    const rows = table(partial, "locations-catalogue").locator("tbody tr");
    assert.deepEqual(
      new Set(
        await rows.evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.entityId),
        ),
      ),
      new Set(["Woods"]),
    );
    await press(rows.first().locator("[data-combat-open]"));
    assert(
      (await partial.locator("#combat-detail-body").textContent()).includes(
        woods.vanilla.entryText,
      ),
    );
    await close(partial);
    restoredEntries.push({
      locationId: "Woods",
      selectedPacks: ["ES", "SNS"],
      restored: actual,
    });
    await setPacks(page, packs);
    await route(page, "locations", "catalogue");
  }
  await reset(frame);
  await shot(page, frame, identity, "location-entries");
  return {
    totalLocations: data.locations.length,
    provenEntries: known.length,
    checked,
    restoredEntries,
    currentProgressDoesNotRemoveRecords: true,
    monsterNameConsumerInfoOnly: true,
  };
}
async function monsterinfo(page, identity) {
  const data = truth[identity.profile];
  let frame = await route(page, "monsters", "catalogue");
  const target = table(frame, "monsters-catalogue");
  const skull = data.monsters.find((monster) => monster.id === "Haunted Skull");
  assert(skull);
  await filters(frame, (owner) => choose(owner, "combat-monster", skull.id));
  await press(target.locator("tbody tr").first().locator("[data-combat-open]"));
  await infoOnly(frame);
  const body = frame.locator("#combat-detail-body");
  const text = await body.textContent();
  assert(text.includes(String(skull.stats.health)));
  assert(
    !/Bat\(position|objectsToDrop|Data\/Monsters|MonsterHealthBuff|KCC\.SnS_|mineLevel|isMage|SpaceCore先构造|\bHealth\b/.test(
      text,
    ),
  );
  assert.equal(
    await frame
      .locator("#combat-detail-dialog")
      .evaluate((node) => node.classList.contains("combat-rewards-dialog")),
    false,
  );
  await shot(page, frame, identity, "monster-information");
  await close(frame);
  const variant =
    data.monsters.find((monster) =>
      (monster.variantRules || []).some(
        (rule) =>
          rule.stats?.moveTowardPlayer === 0 && rule.stats?.missChance === 100,
      ),
    ) ||
    data.monsters.find((monster) =>
      (monster.variantRules || []).some(
        (rule) => Object.keys(rule.stats || {}).length,
      ),
    );
  if (variant) {
    await filters(frame, (owner) =>
      choose(owner, "combat-monster", variant.id),
    );
    await press(
      target.locator("tbody tr").first().locator("[data-combat-open]"),
    );
    await infoOnly(frame);
    for (const rule of variant.variantRules || []) {
      const group = frame.locator(attr("data-combat-monster-variant", rule.id));
      assert.equal(await group.count(), 1);
      for (const part of [rule.conditionText, rule.text].filter(Boolean)) {
        assert((await group.textContent()).includes(part));
      }
      assert(!(await group.textContent()).includes("10000%"));
      assert(!(await group.textContent()).includes("moveTowardPlayer"));
      if (
        rule.stats?.moveTowardPlayer === 0 &&
        rule.stats?.missChance === 100
      ) {
        const raw = await frame.evaluate(
          ({ id, ruleId }) => {
            const entity = GuidePage.application().monster(id);
            return {
              stats: entity.record.variantRules.find(
                (rule) => rule.id === ruleId,
              ).stats,
              visible: entity.information.variants
                .find((rule) => rule.id === ruleId)
                .stats.map((stat) => stat.id),
            };
          },
          {
            id: variant.id,
            ruleId: rule.id,
          },
        );
        assert.equal(raw.stats.moveTowardPlayer, 0);
        assert.equal(raw.stats.missChance, 100);
        assert(
          !raw.visible.includes("moveTowardPlayer") &&
            !raw.visible.includes("missChance"),
        );
      }
    }
    await close(frame);
  }
  await filters(frame, (owner) =>
    choose(owner, "combat-monster", "Green Slime"),
  );
  const row = target.locator("tbody tr").first();
  for (const [action, control] of [
    ["[data-combat-spawn-rule-open]", "[data-combat-spawn-rule-scope]"],
    [
      '[data-combat-relation-section="monster-drops"]',
      "#combat-detail-reward-search",
    ],
  ]) {
    await press(row.locator(action));
    assert.equal(await frame.locator(control).count(), 1);
    await close(frame);
  }
  return {
    nativeSkullId: skull.id,
    health: skull.stats.health,
    playerTextOnly: true,
    noRepeatedChildEntries: true,
    trueConditionalVariant: variant?.id || null,
    mainRefreshAndRewardEntriesPreserved: true,
  };
}
async function monsterpicker(page, identity) {
  let frame = await route(page, "monsters", "catalogue");
  let target = table(frame, "monsters-catalogue");
  const original = await rowIds(target);
  const saved = await prefs(frame);
  const allIds = truth[identity.profile].monsters.map((monster) => monster.id);
  const selected = "Green Slime";
  await filters(frame, async (owner) => {
    const input = owner.locator("#combat-monster-search");
    await press(input);
    assert.deepEqual(
      new Set(
        await owner
          .locator("#combat-monster-options [data-guide-choice-id]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.guideChoiceId),
          ),
      ),
      new Set(allIds),
    );
    await input.fill("史莱姆");
    const labels = await owner
      .locator("#combat-monster-options [data-guide-choice-id]")
      .allTextContents();
    assert(labels.length && labels.every((label) => label.includes("史莱姆")));
    await input.fill("");
    await choose(owner, "combat-monster", selected);
  });
  assert(
    (
      await target
        .locator("tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.monsterId))
    ).every((id) => id === selected),
  );
  assert.equal(await prefs(frame), saved);
  await filters(frame, async (owner) => {
    const source = owner.locator("#combat-source-picker details");
    await press(source.locator(":scope > summary"));
    await press(source.locator('[data-device-picker-action="none"]'));
  });
  assert.equal(await target.locator("tbody tr").count(), 0);
  await reset(frame);
  assert.deepEqual(await rowIds(target), original);
  assert.equal(await frame.locator("#combat-monster-search").inputValue(), "");
  const partial = [];
  if (identity.profile === "modded") {
    await setPacks(page, ["SVE"]);
    frame = await route(page, "monsters", "catalogue");
    target = table(frame, "monsters-catalogue");
    const actual = await frame.evaluate(() =>
      GuidePage.application()
        .monster("Green Slime")
        .data.monsters.map((monster) => monster.id),
    );
    await filters(frame, async (owner) => {
      await press(owner.locator("#combat-monster-search"));
      assert.deepEqual(
        new Set(
          await owner
            .locator("#combat-monster-options [data-guide-choice-id]")
            .evaluateAll((nodes) =>
              nodes.map((node) => node.dataset.guideChoiceId),
            ),
        ),
        new Set(actual),
      );
    });
    partial.push({
      selectedPacks: ["SVE"],
      candidates: actual.length,
    });
    assert(actual.length < allIds.length);
    await setPacks(page, packs);
    frame = await route(page, "monsters", "catalogue");
    await shot(page, frame, identity, "native-single-choice");
  }
  return {
    nativeSelectedId: selected,
    candidates: allIds.length,
    clickOpensAll: true,
    liveLiteralMatch: true,
    singleOnly: true,
    notPersisted: true,
    sourceIntersectionAndReset: true,
    partial,
  };
}
async function trinkets(page, identity) {
  const data = truth[identity.profile];
  let frame = await route(page, "equipment", "trinkets");
  const target = table(frame, "equipment-trinkets");
  const expected = data.equipment.filter(
    (gear) => gear.categoryId === "trinkets",
  );
  assert.equal(expected.length, identity.profile === "vanilla" ? 8 : 10);
  for (const gear of expected) {
    const item = data.items.find((item) => item.id === gear.itemId);
    assert.equal(gear.nativeType, item.nativeType);
    assert(
      item.nativeType === "TR" ||
        (item.nativeType === "O" &&
          gear.slot === "weapon-keychain" &&
          item.contextTags.includes("keychain_item")),
    );
  }
  assert.deepEqual(
    new Set(
      await target
        .locator("tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.entityId)),
    ),
    new Set(expected.map((gear) => gear.itemId)),
  );
  const held = data.items.filter((item) => item.heldEffect);
  assert.equal(held.length, identity.profile === "vanilla" ? 0 : 6);
  assert(
    held.every((item) => !expected.some((gear) => gear.itemId === item.id)),
  );
  const sources = await frame.evaluate(() => {
    const app = GuidePage.application();
    return app
      .query({
        role: "equipment",
        category: "trinkets",
        preferences: GuidePage.current().preferences,
      })
      .rows.filter((row) => row.item.nativeType === "TR")
      .map((row) => ({
        itemId: row.entityId,
        count: CombatModel.itemDropSourceRows(
          app.item(row.entityId).data,
          row.entityId,
        ).length,
      }));
  });
  const drop = sources.find((row) => row.count > 40);
  assert(drop);
  await press(
    target.locator(
      "tr" +
        attr("data-entity-id", drop.itemId) +
        " [data-combat-acquisition-open]",
    ),
  );
  const sourceTable = frame.locator(
    '[data-combat-relation-table="item-drop-sources"]',
  );
  assert.equal(await sourceTable.locator("tbody tr").count(), 40);
  const pager = frame.locator(
    '[data-guide-table-pagination="combat-item-drop-sources-table"]',
  );
  const result = frame.locator(
    '[data-guide-table-result="combat-item-drop-sources-table"]',
  );
  const position = await result.textContent();
  assert(position.includes(String(drop.count)));
  await press(
    pager.getByRole("button", {
      name: "下一页",
    }),
  );
  const moved = await result.textContent();
  assert.notEqual(moved, position);
  await press(
    sourceTable.locator('[data-combat-entity-kind="monster"]').first(),
  );
  await infoOnly(frame);
  await press(frame.locator("#combat-detail-back"));
  assert.equal(await result.textContent(), moved);
  await close(frame);
  await shot(page, frame, identity, "native-trinkets");
  const heldEvidence = [];
  for (const item of held) {
    frame = await entityRoute(page, "combat-item", item.id);
    const text = await page.locator("#item-detail-body").textContent();
    assert(text.includes("携带效果"));
    assert(text.includes(item.heldEffect.usageText));
    for (const effect of item.heldEffect.effects) {
      assert(text.includes(effect.text));
    }
    assert(
      !(await frame.evaluate(
        (id) => GuidePage.application().item(id).equipment !== null,
        item.id,
      )),
    );
    heldEvidence.push({
      itemId: item.id,
      nativeType: item.nativeType,
      effects: item.heldEffect.effects.map((effect) => effect.id),
    });
    await closeItem(page);
  }
  return {
    count: expected.length,
    nativeTrinketIds: expected.map((gear) => gear.itemId),
    heldItems: heldEvidence,
    completeDropSourceCounts: sources,
    paginationAndMonsterInfoReturn: true,
    noArbitraryRewardSourceCap: true,
  };
}
const actions = {
  skillcolumns,
  locationentries,
  monsterinfo,
  monsterpicker,
  trinkets,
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
                  : `http://127.0.0.1:${port}/index.html`) +
                  "#/combat/equipment/melee",
                {
                  waitUntil: "domcontentloaded",
                  timeout: 60000,
                },
              );
              await settle(page, "equipment", "melee");
              const evidence = await actions[caseId](page, identity);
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
