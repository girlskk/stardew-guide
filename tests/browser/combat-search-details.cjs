/* Focused actual artifact: current pair catalogues, literal search, query
 * scopes, reward explanations and skill references. */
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
  const k = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, k),
  );
  args[k] = process.argv[i + 1];
}
const legal = [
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
  "resume-result",
];
for (const k of Object.keys(args)) {
  assert(legal.includes(k));
}
for (const k of legal.slice(0, 7)) {
  assert(args[k]);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((x) => x.id);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const { chromium } = require(path.resolve(args.playwright));
for (const dir of [temporary, visual, path.dirname(output)]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases ? args.cases.split(",") : null,
};
for (const [k, values] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(
    selection[k].length &&
      new Set(selection[k]).size === selection[k].length &&
      selection[k].every((x) => values.includes(x)),
  );
}
const truth = Object.fromEntries(
  ["vanilla", "modded"].map((p) => [
    p,
    JSON.parse(
      fs.readFileSync(path.join(build, p, "work/combat-data.json"), "utf8"),
    ),
  ]),
);
for (const [profile, data] of Object.entries(truth)) {
  assert.equal(data.profile, profile);
}
const report = {
  schemaVersion: 1,
  batch: "combat-search-details",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: build,
  selection,
  scope:
    "Actual same-batch artifact, file/HTTP x vanilla/Mod x Windows Chrome " +
    "PC1366. Focused cases exercise native pair rows, safe " +
    "literal highlights and hidden-field context, visible inherited " +
    "scopes, all-pair direct/common/query reward counts, compact " +
    "explanations, four peer skill-branch columns and native unlock refs, " +
    "result-level enchantment rows and related complete operation entity " +
    "navigation. Vanilla independent skill absence is explicit N/A. No " +
    "source overlay or real-device claim.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () => {
  const runs = report.executionAttempts.flatMap((attempt) => attempt.checks);
  report.uniqueIdentityCount = report.checks.length;
  report.executedIdentityRuns = runs.length;
  report.executionCounts = {
    passed: runs.filter((check) => check.status === "passed").length,
    failed: runs.filter((check) => check.status === "failed").length,
  };
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
};
const attr = (a, v) => "[" + a + "=" + JSON.stringify(v) + "]";
const paint = (f) =>
  f.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const body = (f) => f.locator("#combat-detail-body");
const table = (f) => f.locator("#combat-tables>section:not([hidden]) table");
const semanticCellText = (cell) =>
  cell.evaluate((node) => node.textContent.trim());
async function route(page, role = "equipment", category = "melee") {
  await page.evaluate(
    ({ role, category }) =>
      (location.hash = "#/combat/" + role + "/" + category),
    {
      role,
      category,
    },
  );
  await page.waitForFunction(
    ({ role, category }) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const a = f?.contentWindow.GuidePage;
      const c = a?.current().context;
      return (
        a?.isActive() &&
        c.view === role &&
        c.category === category &&
        f.contentDocument.querySelector(
          "#combat-tables>section:not([hidden]) tbody",
        )
      );
    },
    {
      role,
      category,
    },
    {
      timeout: 120000,
    },
  );
  const h = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const f = await h.contentFrame();
  await h.dispose();
  await paint(f);
  return f;
}
async function controls(f, i) {
  return f.locator("#combat-filters");
}
async function apply(f, i) {
  await paint(f);
}
async function reset(f, i) {
  await controls(f, i);
  await press(f.locator("[data-guide-filter-reset]"));
  await apply(f, i);
}
async function find(f, id, kind = "item", scope = {}) {
  const name = await f.evaluate(
    ({ id, kind }) => GuidePage.application().entity(kind, id).record.name,
    {
      id,
      kind,
    },
  );
  await f.locator("#combat-search").fill(name);
  await paint(f);
  let row = table(f).locator("tbody tr" + attr("data-entity-id", id));
  if (Object.keys(scope).length) {
    row = table(f).locator(
      "tbody tr" +
        attr("data-entity-id", id) +
        Object.entries(scope)
          .map(([key, value]) =>
            attr(
              key === "locationId"
                ? "data-location-id"
                : key === "monsterId"
                  ? "data-monster-id"
                  : "data-source-kind",
              value,
            ),
          )
          .join(""),
    );
  }
  row = row.first();
  await row.waitFor({
    state: "visible",
  });
  return row;
}
async function openRecord(f, i, id, kind, section = null, scope = {}) {
  if (kind === "location") {
    const host = await controls(f, i);
    await host.locator("#combat-location").selectOption(id);
    await apply(f, i);
  }
  const row = await find(f, id, kind, scope);
  const button =
    section === "acquisition"
      ? row.locator("[data-combat-acquisition-open]")
      : section
        ? row.locator(attr("data-combat-relation-section", section))
        : row.locator("[data-combat-open]");
  await press(button);
  if (kind === "item" && section === null) {
    await Item.ready(f, id);
  } else {
    await f.locator("#combat-detail-dialog[open]").waitFor({
      state: "visible",
    });
  }
  await paint(f);
  return row;
}
async function close(f, i) {
  if (await Item.modal(f).isVisible()) {
    return Item.close(f);
  }
  await press(f.locator("#combat-detail-close"));
  await f.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function shot(page, i, topic) {
  if (i.protocol !== "file") {
    return;
  }
  const file = path.join(
    visual,
    [i.profile, i.presentation, topic].join("-") + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...i,
    topic,
    path: file,
  });
}
const relation = (f, key) =>
  body(f).locator("table" + attr("data-combat-relation-table", key));
async function chooseSearch(f, i, prefix, id) {
  const input = f.locator("#" + prefix + "-search");
  await press(input);
  const option = f.locator(
    "#" + prefix + "-options " + attr("data-guide-choice-id", id),
  );
  await option.waitFor({
    state: "visible",
  });
  await press(option);
  await paint(f);
}
async function expandRules(root, i) {
  for (const details of await root
    .locator("details[data-combat-reward-cases]")
    .all()) {
    if (await details.evaluate((node) => node.open)) {
      continue;
    }
    assert.equal(
      await details.locator(".combat-reward-case-card").count(),
      0,
      "Rules start lazy",
    );
    await press(details.locator(":scope>summary"));
    await details.locator(".combat-reward-case-card").first().waitFor({
      state: "visible",
    });
  }
}
async function common(f, i) {
  const fold = body(f).locator("[data-combat-common-rewards]");
  if ((await fold.count()) && !(await fold.evaluate((n) => n.open))) {
    await press(fold.locator(":scope>summary"));
  }
  await paint(f);
}
async function noBanner(f) {
  assert.equal(await body(f).locator("[data-combat-query-scope]").count(), 0);
  assert.equal(
    await body(f).locator("details[data-combat-reward-sources]").count(),
    0,
  );
}
async function literalSearch(page, i) {
  const f = await route(page, "monsters", "catalogue");
  await reset(f, i);
  const reward = truth[i.profile].items.find(
    (item) => item.id === "(O)MysteryBox",
  );
  assert(reward);
  const before = await f.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences.sorts),
  );
  await f.locator("#combat-search").fill(reward.name);
  await paint(f);
  const expected = await f.evaluate(() => {
    const p = GuidePage.current().preferences;
    return GuidePage.application()
      .query({
        role: "monsters",
        category: "catalogue",
        preferences: p,
      })
      .rows.map((row) => ({
        id: row.id,
        monsterId: row.monsterId,
        locationId: row.locationId,
        sourceKind: row.sourceKind,
        drops: row.drops,
      }));
  });
  assert(expected.length);
  const shown = await table(f).locator(":scope>tbody>tr").all();
  assert.equal(shown.length, Math.min(40, expected.length));
  for (const row of shown) {
    assert(
      (await row.locator("[data-column-id=drops]").innerText()).startsWith(
        reward.name,
      ),
    );
    assert(await row.locator("mark.guide-search-hit").count());
  }
  assert.equal(
    await f.evaluate(() =>
      JSON.stringify(GuidePage.current().preferences.sorts),
    ),
    before,
  );
  const first = shown[0];
  await press(first.locator("[data-combat-relation-section=monster-drops]"));
  await common(f, i);
  assert(
    await body(f).locator("mark.guide-search-hit").count(),
    "The same literal query reaches a matching current detail",
  );
  await noBanner(f);
  await close(f, i);
  await f.locator("#combat-search").fill("__literal.[no match]*__");
  await paint(f);
  assert.equal(await table(f).locator("tbody tr").count(), 0);
  await reset(f, i);
  const hidden = await f.evaluate(() => {
    const a = GuidePage.application();
    const s = GuidePage.current();
    const d = a.monster("Green Slime").data;
    for (const m of d.monsters) {
      for (const value of [
        m.description,
        m.conditionText,
        m.mechanismText,
        m.variantText,
      ]) {
        if (typeof value === "string" && value.trim().length > 6) {
          const search = value.trim();
          const p = CombatState.patch(d, s.preferences, {
            groups: {
              "monsters:catalogue": {
                search,
              },
            },
          });
          const row = a
            .query({
              role: "monsters",
              category: "catalogue",
              preferences: p,
            })
            .rows.slice(0, 40)
            .find((row) => row.entityId === m.id && row.searchMatchText);
          if (row) {
            return {
              search,
              id: m.id,
              rowId: row.id,
              text: row.searchMatchText,
            };
          }
        }
      }
    }
    return null;
  });
  if (hidden) {
    await f.locator("#combat-search").fill(hidden.search);
    await paint(f);
    const row = table(f).locator(
      "tbody tr" + attr("data-record-id", hidden.rowId),
    );
    assert(await row.count());
    {
      assert(await row.locator(".guide-search-match-context mark").count());
      assert(
        (await row.locator(".guide-search-match-context").innerText()).includes(
          hidden.text,
        ),
      );
    }
  }
  await shot(page, i, "literal-pair-priority");
  await reset(f, i);
  return {
    rewardId: reward.id,
    pairRows: expected.length,
    visibleRows: shown.length,
    safeLiteralNoMatch: true,
    sortUnchanged: true,
    hiddenMatch: !!hidden,
  };
}
async function inheritedControls(page, i) {
  const f = await route(page, "monsters", "catalogue");
  await reset(f, i);
  await controls(f, i);
  await f.locator("#combat-location").selectOption("Woods");
  await chooseSearch(f, i, "combat-reward", "(O)766");
  await apply(f, i);
  await openRecord(f, i, "Green Slime", "monster", null, {
    locationId: "Woods",
    sourceKind: "monster",
  });
  await noBanner(f);
  assert.equal(
    await f
      .locator("#combat-detail-location-search,#combat-detail-reward-search")
      .count(),
    0,
    "An entity name ignores its originating pair/reward scope",
  );
  const locations = await f.evaluate(() =>
    GuidePage.application()
      .monster("Green Slime")
      .relations.locations.map((record) => record.id),
  );
  assert.deepEqual(
    await body(f)
      .locator(
        "[data-combat-entity-kind=location]:not([data-combat-detail-subview])",
      )
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.combatEntityId)),
    locations,
  );
  await press(body(f).locator("[data-combat-detail-subview=monster-drops]"));
  assert.equal(
    await f.locator("#combat-detail-location-search").inputValue(),
    "",
  );
  assert.equal(
    await f.locator("#combat-detail-reward-search").inputValue(),
    "",
  );
  await chooseSearch(f, i, "combat-detail-location", "Woods");
  await chooseSearch(f, i, "combat-detail-reward", "(O)766");
  await press(f.locator("#combat-detail-back"));
  assert.equal(
    await f
      .locator("#combat-detail-location-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  assert.equal(await f.locator("dialog[open]").count(), 1);
  await shot(page, i, "entity-and-explicit-scope");
  await close(f, i);
  return {
    monsterId: "Green Slime",
    allLocations: locations.length,
    entityIgnoresPair: true,
    explicitTopicControls: true,
    historyAndSingleDialog: true,
  };
}
async function locationPairs(page, i) {
  const f = await route(page, "locations", "catalogue");
  await reset(f, i);
  const expected = await f.evaluate(() => {
    const a = GuidePage.application();
    const s = GuidePage.current();
    return a
      .query({
        role: "locations",
        category: "catalogue",
        preferences: s.preferences,
      })
      .rows.map((row) => ({
        id: row.id,
        entityId: row.entityId,
        monsterId: row.monsterId,
        locationId: row.locationId,
        sourceKind: row.sourceKind,
        conditions: row.conditions,
      }));
  });
  assert.equal(new Set(expected.map((row) => row.id)).size, expected.length);
  assert.deepEqual(
    (
      await table(f)
        .locator("thead th")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId))
    ).slice(0, 2),
    ["name", "monster"],
  );
  const visible = await table(f)
    .locator("tbody tr")
    .evaluateAll((nodes) =>
      nodes.map((row) => ({
        id: row.dataset.recordId,
        locationId: row.dataset.locationId,
        monsterId: row.dataset.monsterId || null,
        sourceKind: row.dataset.sourceKind,
      })),
    );
  assert.deepEqual(
    visible,
    expected.slice(0, 40).map(({ id, locationId, monsterId, sourceKind }) => ({
      id,
      locationId,
      monsterId,
      sourceKind,
    })),
  );
  assert.equal(
    await table(f).locator("td[data-column-id=conditions]").count(),
    0,
    "Entry conditions belong to the canonical location detail",
  );
  assert(
    expected.every(
      (row) => row.sourceKind !== "regional" || row.monsterId === null,
    ),
  );
  for (const row of expected.filter((row) => row.sourceKind === "monster")) {
    assert(
      truth[i.profile].spawns.some(
        (spawn) =>
          spawn.locationIds.includes(row.locationId) &&
          spawn.monsterIds.includes(row.monsterId),
      ) ||
        (
          truth[i.profile].locations.find(
            (location) => location.id === row.locationId,
          ).monsterIds || []
        ).includes(row.monsterId),
      "A displayed actor/place pair has an independent raw appearance association",
    );
  }
  await openRecord(f, i, "Woods", "location", "location-drops", {
    monsterId: "Green Slime",
    sourceKind: "monster",
  });
  await noBanner(f);
  await chooseSearch(f, i, "combat-detail-reward", "(O)766");
  const t = relation(f, "location-drops");
  assert.deepEqual(await t.locator("thead th").allTextContents(), [
    "掉落奖励",
    "掉落怪物",
    "数量",
    "概率",
    "条件与特殊规则",
  ]);
  const r = t.locator(':scope>tbody>tr[data-item-id="(O)766"]');
  const actor = r
    .locator("td:nth-child(2) [data-combat-entity-kind=monster]")
    .first();
  assert.equal(
    await actor.getAttribute("data-combat-entity-id"),
    "Green Slime",
  );
  await press(actor);
  assert.equal(
    await f
      .locator("#combat-detail-location-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  assert(
    (await body(f).innerText()).includes(
      truth[i.profile].monsters.find((row) => row.id === "Green Slime")
        .description,
    ),
  );
  await press(f.locator("#combat-detail-back"));
  assert.equal(
    await f.locator("#combat-detail-monster-search").inputValue(),
    truth[i.profile].monsters.find((row) => row.id === "Green Slime").name,
  );
  await shot(page, i, "location-pair-reward-actors");
  await close(f, i);
  return {
    pairRows: expected.length,
    uniqueIdentity: true,
    entryFactsExact: true,
    noSourceNesting: true,
    actorId: "Green Slime",
    currentPairHistory: true,
  };
}
async function monsterPairsAndScopes(page, i) {
  const f = await route(page, "monsters", "catalogue");
  await reset(f, i);
  const expected = await f.evaluate(() => {
    const a = GuidePage.application();
    const s = GuidePage.current();
    return a
      .query({
        role: "monsters",
        category: "catalogue",
        preferences: s.preferences,
      })
      .rows.map((row) => ({
        id: row.id,
        entityId: row.entityId,
        monsterId: row.monsterId,
        locationId: row.locationId,
        sourceKind: row.sourceKind,
      }));
  });
  assert.equal(new Set(expected.map((row) => row.id)).size, expected.length);
  const pair = await find(f, "Green Slime", "monster", {
    locationId: "Woods",
    sourceKind: "monster",
  });
  await press(pair.locator("[data-combat-spawn-rule-open]"));
  assert.equal(
    await body(f).locator("[data-combat-spawn-rule-scope]").count(),
    1,
  );
  const place = body(f).locator(
    "[data-combat-spawn-rule-scope] [data-combat-entity-kind=location]",
  );
  await press(place);
  assert.equal(
    await body(f).locator('[data-combat-location-information="Woods"]').count(),
    1,
  );
  assert.equal(
    await f
      .locator("#combat-detail-monster-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  await close(f, i);
  await openRecord(f, i, "Green Slime", "monster", "monster-drops", {
    locationId: "Woods",
    sourceKind: "monster",
  });
  await chooseSearch(f, i, "combat-detail-reward", "(O)766");
  assert.deepEqual(
    await relation(f, "monster-drops").locator("thead th").allTextContents(),
    ["掉落奖励", "掉落地点", "数量", "概率", "条件与特殊规则"],
  );
  await close(f, i);
  const unknown = expected.find((row) => row.sourceKind === "unlocated");
  let unknownEvidence = {
    applicable: false,
  };
  if (unknown) {
    await reset(f, i);
    await openRecord(f, i, unknown.monsterId, "monster", "monster-drops", {
      sourceKind: "unlocated",
    });
    assert.equal(
      await f.locator("#combat-detail-location-search").inputValue(),
      "地点资料待补充",
    );
    const model = await f.evaluate((id) => {
      const entity = GuidePage.application().monster(id);
      const scope = CombatModel.monsterDetailQuery(entity.data, id, {
        sourceKind: "unlocated",
      });
      return scope.specificRewardRows.map((row) => row.id);
    }, unknown.monsterId);
    assert.deepEqual(
      await relation(f, "monster-drops")
        .locator("tbody tr")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatRelationRow),
        ),
      model,
    );
    unknownEvidence = {
      applicable: true,
      monsterId: unknown.monsterId,
    };
    await close(f, i);
  }
  await shot(page, i, "monster-explicit-current-scopes");
  return {
    pairRows: expected.length,
    uniqueIdentity: true,
    knownPair: "Green Slime/Woods",
    unlocated: unknownEvidence,
    canonicalPlaceFromRule: true,
  };
}
async function explanations(page, i) {
  const f = await route(page, "monsters", "catalogue");
  await reset(f, i);
  const detail = await f.evaluate(() => {
    const d = GuidePage.application().monster("Green Slime").data;
    const row = CombatModel.rewardRowsFiltered(
      d,
      "Green Slime",
      "(O)766",
      "specific",
    )[0];
    const p = CombatModel.rewardTablePresentation(d, row, {
      kind: "monster",
      monsterId: "Green Slime",
    });
    return {
      inline: [...p.inlineConditionParts, ...p.inlineNoteParts],
      groups: p.detailGroups.map((g) => ({
        id: g.id,
        label: g.label,
        quantity: g.quantityText,
        probability: g.probabilityText,
        conditions: g.conditionParts,
        notes: g.noteParts,
        mechanism: g.mechanismText,
        variants: g.variantGroups.map((v) => ({
          id: v.id,
          quantity: v.quantityText,
          probability: v.probabilityText,
          conditions: v.conditionParts,
          notes: v.noteParts,
          mechanism: v.mechanismText,
          locations: v.locations.map((l) => l.id),
        })),
      })),
    };
  });
  await openRecord(f, i, "Green Slime", "monster", "monster-drops", {
    locationId: "Woods",
    sourceKind: "monster",
  });
  await f.locator("#combat-detail-location-search").fill("");
  await f.locator("#combat-detail-location-search").press("Escape");
  await chooseSearch(f, i, "combat-detail-reward", "(O)766");
  const row = relation(f, "monster-drops").locator(
    ':scope>tbody>tr[data-item-id="(O)766"]',
  );
  assert.equal(await row.count(), 1);
  assert.equal(await row.locator(".combat-reward-case-card").count(), 0);
  const exactParagraphs = (root, text) =>
    root
      .locator("p")
      .evaluateAll(
        (nodes, text) =>
          nodes.filter((node) => node.textContent === text).length,
        text,
      );
  assert.equal(
    new Set(detail.inline).size,
    detail.inline.length,
    "A repeated full condition/note is presented once, regardless of original text role",
  );
  for (const part of detail.inline) {
    assert.equal(await exactParagraphs(row, part), 1);
  }
  assert.equal(
    await row.locator("details[data-combat-reward-cases]").count(),
    detail.groups.length ? 1 : 0,
    "No secondary disclosure is created when all information is already inline",
  );
  if (detail.groups.length) {
    await expandRules(row, i);
    assert.equal(
      await row.locator(".combat-reward-case-card").count(),
      detail.groups.length,
    );
    for (const group of detail.groups) {
      const card = row.locator(
        ".combat-reward-case-card" +
          attr("data-combat-relation-rule", group.id),
      );
      assert.equal((await card.locator("h4").innerText()).trim(), group.label);
      for (const part of [
        ...group.conditions,
        ...group.notes,
        group.mechanism,
      ].filter(Boolean)) {
        assert.equal(
          await exactParagraphs(card, part),
          1,
          "Expanded groups contain only their own additional explanation",
        );
      }
      if (group.variants.length > 1) {
        const fold = card.locator("details[data-combat-reward-variants]");
        assert.equal(await fold.locator("table").count(), 0);
        await press(fold.locator(":scope>summary"));
        await fold.locator("tbody tr").first().waitFor({
          state: "attached",
        });
        assert.equal(
          await fold.locator("tbody tr").count(),
          group.variants.length,
        );
        const columns = [
          ...(group.variants.some((v) => v.locations.length)
            ? ["适用地点"]
            : []),
          ...(group.variants.some((v) => v.quantity !== null) ? ["数量"] : []),
          ...(group.variants.some((v) => v.probability !== null)
            ? ["概率"]
            : []),
          "不同条件与说明",
        ];
        assert.deepEqual(
          await fold.locator("thead th").allTextContents(),
          columns,
        );
        for (const variant of group.variants) {
          const tr = fold.locator(
            "tbody tr" + attr("data-combat-reward-variant", variant.id),
          );
          assert.equal(await tr.count(), 1);
          for (const part of [
            ...variant.conditions,
            ...variant.notes,
            variant.mechanism,
          ].filter(Boolean)) {
            assert.equal(await exactParagraphs(tr, part), 1);
          }
        }
        assert(
          !(await fold.innerText()).includes("同上"),
          "Unchanged quantity/probability columns are omitted instead of repeated placeholders",
        );
      }
    }
  }
  for (const part of detail.inline) {
    assert.equal(
      await exactParagraphs(row, part),
      1,
      "Opening details and variants never duplicates the visible common explanation",
    );
  }
  if (i.profile === "vanilla") {
    assert.equal(
      detail.groups.length,
      0,
      "Vanilla slime has no additional differences beyond the inline explanation",
    );
  }
  const preserved = await f.evaluate(() => {
    const d = GuidePage.application().monster("Green Slime").data;
    const r = CombatModel.rewardRowsFiltered(
      d,
      "Green Slime",
      "(O)766",
      "specific",
    )[0];
    const p = CombatModel.rewardTablePresentation(d, r, {
      kind: "monster",
      monsterId: "Green Slime",
    });
    return {
      raw: r.displayCases.map((c) => c.id),
      kept: p.caseGroups.flatMap((g) => g.cases.map((c) => c.id)),
      members: p.caseGroups.flatMap((g) =>
        g.variantGroups.flatMap((v) => v.members.map((m) => m.id)),
      ),
      rawMembers: r.displayCases.flatMap((c) => c.variants.map((v) => v.id)),
    };
  });
  assert.deepEqual([...preserved.kept].sort(), [...preserved.raw].sort());
  assert.deepEqual(preserved.members.sort(), preserved.rawMembers.sort());
  assert.equal(
    await body(f).locator("[data-combat-reward-sources]").count(),
    0,
  );
  await shot(page, i, "reward-player-explanations");
  await close(f, i);
  const equipment = await route(page, "equipment", "melee");
  await reset(equipment, i);
  await openRecord(equipment, i, "(W)2", "item", "acquisition");
  const sourceTable = relation(equipment, "item-drop-sources");
  const known = sourceTable
    .locator(":scope>tbody>tr[data-monster-id][data-location-id]")
    .first();
  const pair = {
    monsterId: await known.getAttribute("data-monster-id"),
    locationId: await known.getAttribute("data-location-id"),
    rowId: await known.getAttribute("data-combat-relation-row"),
  };
  assert(pair.monsterId && pair.locationId);
  const count = await sourceTable.locator(":scope>tbody>tr").count();
  await press(known.locator("[data-combat-entity-kind=monster]").first());
  assert.equal(
    await equipment
      .locator("#combat-detail-location-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  assert(
    await body(equipment)
      .locator("[data-combat-detail-subview=monster-drops]")
      .count(),
  );
  await press(equipment.locator("#combat-detail-back"));
  assert.equal(
    await relation(equipment, "item-drop-sources")
      .locator(":scope>tbody>tr")
      .count(),
    count,
  );
  assert.equal(
    await relation(equipment, "item-drop-sources")
      .locator(":scope>tbody>tr" + attr("data-combat-relation-row", pair.rowId))
      .count(),
    1,
  );
  assert.equal(
    await equipment.evaluate(
      () => document.activeElement?.dataset.combatEntityId,
    ),
    pair.monsterId,
  );
  await close(equipment, i);
  return {
    rawCases: preserved.raw.length,
    variantMembers: preserved.members.length,
    inlineParts: detail.inline.length,
    detailGroups: detail.groups.length,
    noDuplicateInline: true,
    noEmptyDisclosure: true,
    noProbabilitySum: true,
    completeOriginalMembers: true,
    lazyGroupDetails: true,
    fixedItemSource: {
      itemId: "(W)2",
      ...pair,
      visibleSources: count,
    },
  };
}
async function pairRewardScopes(page, i) {
  const f = await route(page, "monsters", "catalogue");
  await reset(f, i);
  const audit = await f.evaluate((expectedProfile) => {
    const a = GuidePage.application();
    const d = a.monster("Dwarvish Sentry").data;
    const p = CombatState.defaults(d);
    const monsterRows = a.query({
      role: "monsters",
      category: "catalogue",
      preferences: p,
    }).rows;
    const locationRows = a.query({
      role: "locations",
      category: "catalogue",
      preferences: p,
    }).rows;
    const failures = [];
    if (d.profile !== expectedProfile) {
      failures.push(
        "Actual application facts differ from the same-batch build profile",
      );
    }
    const signature = (summary) =>
      JSON.stringify({
        specific: {
          ...summary.specific,
          itemIds: [...summary.specific.itemIds].sort(),
        },
        common: {
          ...summary.common,
          itemIds: [...summary.common.itemIds].sort(),
        },
        all: {
          ...summary.all,
          itemIds: [...summary.all.itemIds].sort(),
        },
        sharedItemIds: [...summary.sharedItemIds].sort(),
      });
    const rowsSummary = (rows) => ({
      itemIds: [
        ...new Set(
          rows.filter((row) => row.kind === "item").map((row) => row.itemId),
        ),
      ].sort(),
      itemCount: new Set(
        rows.filter((row) => row.kind === "item").map((row) => row.itemId),
      ).size,
      queryCount: rows.filter((row) => row.kind === "unresolved-item-query")
        .length,
      specialRuleCount: rows.filter((row) => row.kind === "special-token")
        .length,
    });
    const expectedSummary = (scope) => {
      const specific = rowsSummary(scope.specificRewardRows);
      const common = rowsSummary(scope.commonRewardRows);
      return {
        specific,
        common,
        all: rowsSummary(scope.rewardRows),
        sharedItemIds: specific.itemIds
          .filter((id) => common.itemIds.includes(id))
          .sort(),
      };
    };
    const check = (label, actual, expected) => {
      if (!actual || signature(actual) !== signature(expected)) {
        failures.push(label);
      }
    };
    let known = 0;
    let unlocated = 0;
    let regional = 0;
    let empty = 0;
    let spawnScopes = 0;
    let locationMonsterScopes = 0;
    const pairedPlaces = new Map(
      locationRows
        .filter((row) => row.sourceKind === "monster")
        .map((row) => [JSON.stringify([row.monsterId, row.locationId]), row]),
    );
    for (const row of monsterRows) {
      const scope = CombatModel.monsterDetailQuery(d, row.monsterId, {
        locationId: row.locationId,
        sourceKind: row.sourceKind,
      });
      const expected = expectedSummary(scope);
      const key = JSON.stringify([row.monsterId, row.locationId]);
      check("monster-main " + key, row.rewardSummary, expected);
      check(
        "monster-main-relations " + key,
        row.relations.rewardSummary,
        expected,
      );
      check("monster-detail " + key, scope.rewardSummary, expected);
      for (const spawn of scope.spawnRows) {
        check("monster-location-row " + key, spawn.rewardSummary, expected);
        spawnScopes++;
      }
      if (row.sourceKind === "unlocated") {
        unlocated++;
        continue;
      }
      known++;
      const reverse = pairedPlaces.get(key);
      const place = CombatModel.locationDetailRelations(
        d,
        row.locationId,
        row.monsterId,
        "",
        "monster",
      );
      const local = CombatModel.monsterLocationRewardSummary(
        d,
        row.monsterId,
        row.locationId,
      );
      if (!reverse) {
        failures.push("Missing reverse place pair " + key);
        continue;
      }
      check("location-main " + key, reverse.rewardSummary, expected);
      check(
        "location-main-relations " + key,
        reverse.relations.rewardSummary,
        expected,
      );
      check("location-detail " + key, place.rewardSummary, expected);
      check("local-summary " + key, local.rewardSummary, expected);
      const actor = place.monsterRows.find(
        (actor) =>
          actor.monsterId === row.monsterId &&
          actor.locationId === row.locationId,
      );
      if (!actor) {
        failures.push("Missing scoped location monster " + key);
      } else {
        check("location-monster-row " + key, actor.rewardSummary, expected);
        locationMonsterScopes++;
      }
    }
    if (pairedPlaces.size !== known) {
      failures.push("Known pair directions have different coverage");
    }
    for (const row of locationRows.filter(
      (row) => row.sourceKind !== "monster",
    )) {
      const scope = CombatModel.locationDetailRelations(
        d,
        row.locationId,
        "",
        "",
        row.sourceKind,
      );
      const expected = expectedSummary(scope);
      check("special-place-main " + row.id, row.rewardSummary, expected);
      check("special-place-detail " + row.id, scope.rewardSummary, expected);
      if (row.sourceKind === "regional") {
        regional++;
      } else if (row.sourceKind === "empty") {
        empty++;
      }
    }
    const sentry = monsterRows.find(
      (row) =>
        row.monsterId === "Dwarvish Sentry" &&
        row.locationId === "StardewValley.Locations.VolcanoDungeon",
    );
    if (!sentry) {
      failures.push("Missing actual Sentry/Volcano regression pair");
    }
    return {
      failures,
      known,
      unlocated,
      regional,
      empty,
      spawnScopes,
      locationMonsterScopes,
      sentry: sentry
        ? {
            monsterId: sentry.monsterId,
            locationId: sentry.locationId,
            summary: sentry.rewardSummary,
          }
        : null,
    };
  }, truth[i.profile].profile);
  assert.deepEqual(
    audit.failures,
    [],
    "Every actual native pair retains distinct specific/common/all rewards " +
      "across both main tables and detail projections",
  );
  const { monsterId, locationId, summary } = audit.sentry;
  assert.equal(summary.specific.itemCount, 7);
  assert.equal(summary.common.itemCount, 21);
  assert.equal(summary.all.itemCount, 27);
  assert.equal(summary.common.queryCount, 1);
  assert.equal(summary.all.queryCount, 1);
  assert.deepEqual(summary.sharedItemIds, ["(O)72"]);
  const pair = await find(f, monsterId, "monster", {
    locationId,
    sourceKind: "monster",
  });
  await press(pair.locator("[data-combat-spawn-rule-open]"));
  assert.equal(
    await body(f).locator("[data-combat-spawn-rule-scope]").count(),
    1,
  );
  await close(f, i);
  await openRecord(f, i, monsterId, "monster", "monster-drops", {
    locationId,
    sourceKind: "monster",
  });
  const ids = async (key) =>
    (
      await relation(f, key)
        .locator(":scope>tbody>tr[data-item-id]")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.itemId))
    ).sort();
  assert.deepEqual(
    await ids("monster-drops"),
    [...summary.specific.itemIds].sort(),
  );
  await common(f, i);
  assert.deepEqual(
    await ids("monster-drops-common"),
    [...summary.common.itemIds].sort(),
  );
  await close(f, i);
  const locations = await route(page, "locations", "catalogue");
  await reset(locations, i);
  await openRecord(locations, i, locationId, "location", null, {
    monsterId,
    sourceKind: "monster",
  });
  assert.equal(
    await locations
      .locator("#combat-detail-monster-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  await press(
    body(locations).locator("[data-combat-detail-subview=location-monsters]"),
  );
  assert.equal(
    await locations.locator("#combat-detail-monster-search").inputValue(),
    "",
  );
  const actor = relation(locations, "location-monsters").locator(
    "tbody tr" +
      attr("data-monster-id", monsterId) +
      attr("data-location-id", locationId),
  );
  assert.equal(await actor.count(), 1);
  assert.equal(
    (
      await actor.locator("[data-combat-local-monster-rewards]").innerText()
    ).trim(),
    summary.countText,
  );
  await shot(page, i, "sentry-volcano-pair-reward-counts");
  await close(locations, i);
  return {
    ...audit,
    failures: undefined,
    sentry: {
      monsterId,
      locationId,
      specificItems: 7,
      commonItems: 21,
      allItems: 27,
      dynamicQueries: 1,
      sharedItemIds: summary.sharedItemIds,
    },
    bothDirections: true,
  };
}
async function enchantmentRows(page, i) {
  const f = await route(page, "forging", "enchant");
  const results = f.locator("#combat-forging-enchant-table");
  await reset(f, i);
  const expected = truth[i.profile].operations
    .filter((operation) => operation.primaryView === "enchant")
    .flatMap((operation) =>
      operation.results.map((result) => ({
        operationId: operation.id,
        operationCondition: operation.conditionText,
        resultId: result.id,
        rowId: JSON.stringify(["enchantment-result", operation.id, result.id]),
        name: result.name,
        effects: result.effectText,
        targetKinds: result.targetKinds,
        targetText: result.targetText,
        effectIds: result.effects.map((effect) => effect.id),
        effectTexts: result.effects.map((effect) => effect.text),
      })),
    );
  assert(expected.length);
  for (const result of expected) {
    assert(
      Array.isArray(result.targetKinds) &&
        result.targetKinds.length &&
        typeof result.targetText === "string" &&
        result.targetText.length,
      "Each result has its own captured native target eligibility",
    );
  }
  const projected = await f.evaluate(() => {
    const a = GuidePage.application();
    const s = GuidePage.current();
    const d = a.operation("StardewValley.Tool.Forge:PrismaticShard").data;
    return a
      .query({
        role: "forging",
        category: "enchant",
        preferences: s.preferences,
      })
      .rows.map((row) => {
        const base = CombatModel.operationRow(d, row.record);
        return {
          id: row.id,
          entityId: row.entityId,
          resultId: row.resultId,
          name: row.name,
          effects: row.effects,
          targetKinds: row.targetKinds,
          targets: row.targets,
          inputs: row.inputs,
          costs: row.costs,
          method: row.method,
          conditions: row.conditions,
          baseInputs: base.inputs,
          baseCosts: base.costs,
          baseCondition: row.record.conditionText,
          resultText: row.result.text,
          resultCondition: row.result.conditionText,
        };
      });
  });
  assert.equal(projected.length, expected.length);
  assert.equal(new Set(projected.map((row) => row.id)).size, expected.length);
  for (const row of projected) {
    const native = expected.find((result) => result.rowId === row.id);
    assert(native, row.id);
    assert.equal(row.entityId, native.operationId);
    assert.equal(row.resultId, native.resultId);
    assert.equal(row.name, native.name);
    assert.equal(row.effects, native.effects);
    assert.deepEqual(
      [...row.targetKinds].sort(),
      [...native.targetKinds].sort(),
    );
    assert.equal(row.targets, native.targetText);
    assert.equal(row.inputs, row.baseInputs);
    assert.equal(row.costs, row.baseCosts);
    assert.equal(row.baseCondition, native.operationCondition);
    for (const part of [row.resultText, row.resultCondition].filter(Boolean)) {
      assert(
        row.conditions.includes(part),
        "Result rows retain their own eligibility information",
      );
    }
  }
  const columns = await table(f)
    .locator("thead th")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
  assert(columns.includes("name") && columns.includes("effects"));
  assert(
    !columns.includes("results"),
    "The former whole-operation result wall is replaced by one selected result per row",
  );
  for (const row of projected.slice(0, 40)) {
    const dom = table(f).locator(
      ":scope>tbody>tr" + attr("data-record-id", row.id),
    );
    assert.equal(await dom.count(), 1);
    assert.equal(
      (
        await dom
          .locator("td[data-column-id=name] [data-guide-name-primary]")
          .innerText()
      ).trim(),
      row.name,
    );
    assert.equal(
      await semanticCellText(dom.locator("td[data-column-id=effects]")),
      row.effects,
    );
  }
  const targetFilters = [];
  const host = await controls(f, i);
  const targetKinds = await host
    .locator("#combat-target option")
    .evaluateAll((nodes) => nodes.map((node) => node.value));
  await apply(f, i);
  for (const targetKind of targetKinds) {
    const control = await controls(f, i);
    await control.locator("#combat-target").selectOption(targetKind);
    await apply(f, i);
    const actual = await f.evaluate(() => {
      const a = GuidePage.application();
      const s = GuidePage.current();
      return a
        .query({
          role: "forging",
          category: "enchant",
          preferences: s.preferences,
        })
        .rows.map((row) => row.id);
    });
    const wanted = expected
      .filter(
        (result) =>
          targetKind === "all" || result.targetKinds.includes(targetKind),
      )
      .map((result) => result.rowId);
    assert.deepEqual(
      [...actual].sort(),
      wanted.sort(),
      "Native per-result eligibility controls each target filter: " +
        targetKind,
    );
    assert.deepEqual(
      await results
        .locator(":scope>tbody>tr")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.recordId)),
      actual.slice(0, 40),
    );
    targetFilters.push({
      targetKind,
      resultIds: [...actual],
    });
  }
  await reset(f, i);
  // Shared conditions belong to the operation detail. Verify each operation
  // through a real result row, independently of the result-specific text.
  const checkedOperations = new Set();
  for (const result of expected) {
    if (
      checkedOperations.has(result.operationId) ||
      !result.operationCondition
    ) {
      continue;
    }
    await f.locator("#combat-search").fill(result.name);
    await paint(f);
    const row = table(f).locator(
      "tbody tr" + attr("data-record-id", result.rowId),
    );
    await press(row.locator("[data-combat-open]"));
    assert((await body(f).innerText()).includes(result.operationCondition));
    await close(f, i);
    checkedOperations.add(result.operationId);
  }
  const multi =
    expected.find((row) => row.effectIds.length > 1) ||
    expected.find(
      (row) =>
        row.resultId === "StardewValley.Tool.Forge:PrismaticShard:Artful",
    ) ||
    expected[0];
  await f.locator("#combat-search").fill(multi.name);
  await paint(f);
  const chosen = table(f).locator(
    ":scope>tbody>tr" + attr("data-record-id", multi.rowId),
  );
  assert.equal(
    await chosen.count(),
    1,
    "Multiple effects belonging to one result remain a single row",
  );
  for (const text of multi.effectTexts.filter(Boolean)) {
    assert(
      (
        await semanticCellText(chosen.locator("td[data-column-id=effects]"))
      ).includes(text),
    );
  }
  await press(chosen.locator("[data-combat-open]"));
  const selected = body(f).locator(
    attr("data-combat-operation-result", multi.resultId),
  );
  assert.equal(await selected.count(), 1);
  assert.equal(
    await selected.getAttribute("data-combat-selected-result"),
    "true",
  );
  assert.equal(await f.locator("dialog[open]").count(), 1);
  await shot(page, i, "enchantment-selected-result");
  await close(f, i);
  await reset(f, i);
  return {
    resultRows: projected.length,
    operationCount: truth[i.profile].operations.filter(
      (operation) => operation.primaryView === "enchant",
    ).length,
    stableNativeResultIdentity: true,
    operationConditionsChecked: [...checkedOperations],
    independentNameAndEffects: true,
    targetFilters,
    selectedResultId: multi.resultId,
    selectedEffectCount: multi.effectIds.length,
    oneResultOneRow: true,
  };
}
async function relatedOperationCategories(page, i) {
  const f = await route(page, "equipment", "melee");
  await reset(f, i);
  const sample =
    truth[i.profile].equipment.find((record) => record.itemId === "(W)56") ||
    truth[i.profile].equipment.find((record) => record.categoryId === "melee");
  const checks = [];
  assert(sample);
  await openRecord(f, i, sample.itemId, "item");
  assert.equal(
    await Item.section(f, "combat:combat-operations").count(),
    0,
    "Equipment details omit the repeated operation catalogue",
  );
  await close(f, i);
  for (const category of ["forge", "enchant"]) {
    await route(page, "forging", category);
    await reset(f, i);
    const operation = truth[i.profile].operations.find(
      (record) => record.primaryView === category,
    );
    assert(operation);
    const row = await find(f, operation.id, "operation");
    const resultId = await row.getAttribute("data-result-id");
    await press(row.locator("[data-combat-open]"));
    await f.locator("#combat-detail-dialog[open]").waitFor({
      state: "visible",
    });
    assert.equal(await Item.modal(f).isVisible(), false);
    const selected = operation.results.find((result) => result.id === resultId);
    assert.equal(
      (await f.locator("#combat-detail-title").innerText()).trim(),
      selected ? selected.name + "附魔详情" : operation.name,
    );
    for (const result of operation.results) {
      assert.equal(
        await body(f)
          .locator(attr("data-combat-operation-result", result.id))
          .count(),
        1,
      );
    }
    checks.push({
      category,
      operationId: operation.id,
      results: operation.results.length,
    });
    await close(f, i);
  }
  return {
    itemId: sample.itemId,
    equipmentOperationsAbsent: true,
    completeOperationsInDedicatedModule: true,
    checks,
  };
}
async function skills(page, i) {
  // Native names may contain line breaks that the browser collapses in prose.
  const prose = (value) => value.replace(/\s+/g, " ").trim();
  if (!truth[i.profile].skills.length) {
    const f = await route(page);
    assert(
      !(await f.evaluate(() => GuidePage.navigation())).roles.some(
        (role) => role.id === "skills",
      ),
    );
    return {
      applicable: false,
      reason: "原版没有本模块已收录的独立技能。",
    };
  }
  const f = await route(page, "skills", "catalogue");
  await reset(f, i);
  const columns = [
    "branchFirst",
    "branchFirstAdvanced",
    "branchSecond",
    "branchSecondAdvanced",
  ];
  const checked = [];
  assert.deepEqual(
    (
      await table(f)
        .locator("thead th")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId))
    ).filter((id) => columns.includes(id)),
    columns,
  );
  for (const skill of truth[i.profile].skills) {
    const row = await find(f, skill.id, "skill");
    const roots = skill.branches.filter(
      (branch) => branch.parentId === null && branch.level === 5,
    );
    assert.equal(roots.length, 2);
    // find() searched for the skill name. A match anywhere in a branch
    // moves that entire family ahead of nonmatches, preserving ties.
    const matches = (root) =>
      skill.branches
        .filter(
          (branch) => branch.id === root.id || branch.parentId === root.id,
        )
        .some((branch) =>
          [
            branch.name,
            branch.description,
            branch.conditionText,
            ...(branch.effects || []).flatMap((effect) => [
              effect.text,
              effect.conditionText,
            ]),
          ].some((text) => text?.includes(skill.name)),
        );
    roots.sort((left, right) => Number(matches(right)) - Number(matches(left)));
    for (const [index, root] of roots.entries()) {
      const cell = row.locator(
        "td" + attr("data-column-id", columns[index * 2]),
      );
      const advanced = row.locator(
        "td" + attr("data-column-id", columns[index * 2 + 1]),
      );
      const parent = cell.locator(attr("data-combat-skill-branch", root.id));
      assert.equal(
        prose(await parent.locator("strong").innerText()),
        prose(root.name),
      );
      for (const child of skill.branches.filter(
        (branch) => branch.parentId === root.id,
      )) {
        const entry = advanced.locator(
          attr("data-combat-skill-branch", child.id),
        );
        assert.equal(await entry.count(), 1);
        assert.equal(
          prose(await entry.locator("strong").innerText()),
          prose(child.name),
        );
        assert(
          prose(await entry.innerText()).includes(prose(child.description)),
        );
      }
    }
    await press(row.locator("td[data-column-id=name] [data-combat-open]"));
    assert.equal(
      await body(f).locator("[data-combat-skill-branch]").count(),
      skill.branches.length,
    );
    for (const branch of skill.branches) {
      const entry = body(f).locator(
        attr("data-combat-skill-branch", branch.id),
      );
      assert.equal(await entry.count(), 1);
      for (const value of [
        branch.name,
        branch.description,
        branch.conditionText,
      ].filter(Boolean)) {
        assert(prose(await entry.innerText()).includes(prose(value)));
      }
    }
    await close(f, i);
    checked.push({
      skillId: skill.id,
      branches: skill.branches.length,
    });
  }
  const skill = truth[i.profile].skills.find((skill) =>
    skill.levels.some((level) => level.unlockRefs.length),
  );
  assert(skill);
  await openRecord(f, i, skill.id, "skill");
  const refs = body(f).locator("[data-combat-skill-unlock-ref]");
  const expected = skill.levels.flatMap((level) => level.unlockRefs);
  assert.equal(await refs.count(), expected.length);
  const selected =
    expected.find((ref) =>
      truth[i.profile].equipment.some(
        (equipment) => equipment.itemId === ref.itemId,
      ),
    ) || expected[0];
  await press(
    body(f).locator(
      "[data-combat-skill-unlock-ref]" +
        attr("data-combat-skill-unlock-ref", selected.id),
    ),
  );
  await Item.ready(f, selected.itemId);
  assert.equal(
    await f.locator("#combat-detail-dialog").evaluate((node) => node.open),
    false,
  );
  await Item.close(f);
  await f.locator("#combat-detail-dialog[open]").waitFor({
    state: "visible",
  });
  assert.equal(await refs.count(), expected.length);
  assert.equal(
    await body(f).locator("[data-combat-skill-branch]").count(),
    skill.branches.length,
  );
  await shot(page, i, "skill-full-branches-native-unlocks");
  await close(f, i);
  return {
    applicable: true,
    checked,
    skillId: skill.id,
    refs: expected.length,
    openedItemId: selected.itemId,
    unifiedItemDetail: true,
    allNativeBranchesInEntity: true,
  };
}
const cases = [
  ["literal-search-priority", literalSearch],
  ["inherited-controls-history", inheritedControls],
  ["location-pair-rewards", locationPairs],
  ["monster-pairs-current-scopes", monsterPairsAndScopes],
  ["reward-player-explanations", explanations],
  ["pair-reward-scope-parity", pairRewardScopes],
  ["enchantment-result-rows", enchantmentRows],
  ["equipment-operation-category-navigation", relatedOperationCategories],
  ["skills-native-unlocks", skills],
];
if (selection.cases) {
  assert(selection.cases.every((id) => cases.some((entry) => entry[0] === id)));
}
const identity = (check) =>
  JSON.stringify([check.protocol, check.profile, check.presentation, check.id]);
const accepted = new Set();
report.executionAttempts = [];
if (args["resume-result"]) {
  const resumePath = path.resolve(args["resume-result"]);
  const previous = JSON.parse(fs.readFileSync(resumePath, "utf8"));
  assert.equal(previous.schemaVersion, report.schemaVersion);
  assert.equal(previous.batch, report.batch);
  assert.equal(path.resolve(previous.candidate), candidate);
  assert.equal(previous.bytes, bytes.length);
  assert.equal(path.resolve(previous.buildRoot), build);
  assert.deepEqual(
    previous.selection,
    selection,
    "Resume selection must match the exact full same-batch matrix",
  );
  assert.equal(
    new Set(previous.checks.map(identity)).size,
    previous.checks.length,
    "Previous final identities must be unique",
  );
  for (const check of previous.checks) {
    assert(
      selection.protocols.includes(check.protocol) &&
        selection.profiles.includes(check.profile) &&
        selection.presentations.includes(check.presentation),
    );
    assert(
      cases.some(([id]) => id === check.id) &&
        (!selection.cases || selection.cases.includes(check.id)),
    );
    assert(["passed", "failed"].includes(check.status));
    if (check.status === "passed") {
      accepted.add(identity(check));
      report.checks.push(check);
    }
  }
  report.executionAttempts = previous.executionAttempts || [
    {
      startedAt: previous.startedAt,
      finishedAt: previous.finishedAt || null,
      endedEarly: !previous.finishedAt,
      checks: previous.checks,
      errors: previous.errors || [],
    },
  ];
  report.errors.push(...(previous.errors || []));
  report.visuals.push(...(previous.visuals || []));
  report.resume = {
    path: resumePath,
    sameCandidate: true,
    sameBuildRoot: true,
    sameSelection: true,
    skippedPassedIdentities: accepted.size,
    failedIdentitiesToRetest: previous.checks
      .filter((check) => check.status === "failed")
      .map(identity),
  };
}
const attempt = {
  startedAt: report.startedAt,
  checks: [],
  errors: [],
};
report.executionAttempts.push(attempt);
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
      res.end();
    }
  });
  await listenHttp(server);
  const browser = await chromium.launch({
    headless: true,
    executablePath: path.resolve(args.chrome),
    env: {
      ...process.env,
      TEMP: temporary,
      TMP: temporary,
    },
  });
  report.chrome = browser.version();
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const i = {
            protocol,
            profile,
            presentation,
          };
          const pending = cases.filter(
            ([id]) =>
              (!selection.cases || selection.cases.includes(id)) &&
              !accepted.has(
                identity({
                  ...i,
                  id,
                }),
              ),
          );
          if (!pending.length) {
            continue;
          }
          const context = await browser.newContext({
            viewport: {
              width: 1366,
              height: 900,
            },
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (p) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: p,
                  }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          const capture = (issue) => {
            report.errors.push(issue);
            attempt.errors.push(issue);
          };
          for (const [event, type] of [
            ["pageerror", "page"],
            ["requestfailed", "request"],
          ]) {
            page.on(event, (e) =>
              capture({
                ...i,
                type,
                message: type === "page" ? e.message : e.failure()?.errorText,
              }),
            );
          }
          page.on("console", (m) => {
            if (m.type() === "error") {
              capture({
                ...i,
                type: "console",
                message: m.text(),
              });
            }
          });
          try {
            await page.goto(
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html",
              {
                waitUntil: "domcontentloaded",
              },
            );
            for (const [id, action] of pending) {
              let check;
              try {
                check = {
                  ...i,
                  id,
                  status: "passed",
                  evidence: await action(page, i),
                };
              } catch (error) {
                check = {
                  ...i,
                  id,
                  status: "failed",
                  error: error.stack,
                };
                for (const f of page.frames()) {
                  try {
                    await f.evaluate(() => {
                      for (const d of document.querySelectorAll(
                        "dialog[open]",
                      )) {
                        d.close();
                      }
                    });
                  } catch {}
                }
              }
              report.checks.push(check);
              attempt.checks.push(check);
              save();
              console.log(
                JSON.stringify({
                  ...i,
                  id,
                  status: check.status,
                }),
              );
            }
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
  report.finishedAt = new Date().toISOString();
  attempt.finishedAt = report.finishedAt;
  const expectedCount =
    selection.protocols.length *
    selection.profiles.length *
    selection.presentations.length *
    cases.filter(([id]) => !selection.cases || selection.cases.includes(id))
      .length;
  report.expectedIdentityCount = expectedCount;
  report.passed =
    !report.errors.length &&
    report.checks.length === expectedCount &&
    new Set(report.checks.map(identity)).size === expectedCount &&
    report.checks.every((x) => x.status === "passed");
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      cases: report.checks.length,
      actualExecutions: report.executedIdentityRuns,
      errors: report.errors.length,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  report.passed = false;
  save();
  console.error(error);
  process.exitCode = 1;
});
