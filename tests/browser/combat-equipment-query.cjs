/* Actual current equipment artifact: scoped queries, concise facts and linked acquisitions. */
"use strict";

const {
  ready: waitItem,
  close: closeItem,
} = require("../helpers/item-detail-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press } = require("../helpers/table-settings.cjs");
const allowed = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
  "visual-output",
  "protocols",
  "profiles",
  "presentations",
  "cases",
];
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      allowed.includes(key) &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
    "Explicit unique --name value required",
  );
  args[key] = process.argv[i + 1];
}
for (const key of allowed.slice(0, 7)) {
  assert(args[key], "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((x) => x.id);
const { chromium } = require(path.resolve(args.playwright));
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
assert.deepEqual(Object.keys(book.rawPayload).sort(), [
  "definitions",
  "pieces",
  "profiles",
]);
for (const directory of [temporary, visual, path.dirname(output)]) {
  fs.mkdirSync(directory, {
    recursive: true,
  });
}
const selected = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases ? args.cases.split(",") : null,
};
for (const [key, values] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(selected[key].every((x) => values.includes(x)));
}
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
for (const [profile, data] of Object.entries(truth)) {
  assert.equal(data.profile, profile);
}
const report = {
  schemaVersion: 1,
  batch: "combat-equipment-query",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: build,
  selection: selected,
  scope:
    "Actual current equipment artifact in selected file/HTTP × vanilla/Mod " +
    "× PC contexts. Only selection.cases execute; " +
    "acquisition-overview-detail is the bounded Dark Sword " +
    "source-pair/current-query/history smoke. Other " +
    "equipment/category/effect and module lifecycle checks remain " +
    "available independently. No source overlays or real-device claim.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function settled(page, category) {
  await page.waitForFunction(
    (category) => {
      const f = document.querySelector("#app-content iframe:not([hidden])");
      const api = f?.contentWindow.GuidePage;
      const s = api?.current();
      return (
        document.getElementById("app-loading").hidden &&
        f?.dataset.guideFrameKind === "combat" &&
        api.isActive() &&
        s.context.view === "equipment" &&
        s.context.category === category &&
        f.contentDocument.querySelector(
          "#combat-tables>section:not([hidden]) table tbody",
        )
      );
    },
    category,
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await paint(frame);
  return frame;
}
async function route(page, category = "melee") {
  await page.evaluate(
    (category) => (location.hash = "#/combat/equipment/" + category),
    category,
  );
  return settled(page, category);
}
const table = (frame) =>
  frame.locator("#combat-tables>section:not([hidden]) table");
async function reset(frame) {
  await frame.locator("[data-guide-filter-reset]").click();
  await paint(frame);
}
async function panel(frame) {
  return frame.locator("#combat-filters");
}
async function selectEffect(frame, id) {
  const controls = await panel(frame);
  await controls.locator("#combat-effect").selectOption(id);
  await frame.waitForFunction(
    (id) =>
      GuidePage.current().preferences.groups[
        "equipment:" + GuidePage.current().context.category
      ].effect === id,
    id,
  );
  await paint(frame);
}
async function findRow(frame, record) {
  await reset(frame);
  await frame.locator("#combat-search").fill(record.name);
  await frame.waitForFunction(
    (id) =>
      GuidePage.application()
        .query({
          role: "equipment",
          category: GuidePage.current().context.category,
          preferences: GuidePage.current().preferences,
        })
        .rows.some((row) => row.id === id),
    record.id,
  );
  await paint(frame);
  const result = table(frame).locator(
    "tbody tr[data-record-id=" + JSON.stringify(record.id) + "]",
  );
  assert.equal(
    await result.count(),
    1,
    "Selected native record is present after display-name search",
  );
  return result;
}
async function closeDetail(frame) {
  await press(frame.locator("#combat-detail-close"));
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function openRecord(
  page,
  record,
  identity,
  { acquisition = false } = {},
) {
  const frame = await route(page, record.categoryId);
  const row = await findRow(frame, record);
  const button = row.locator(
    acquisition ? "[data-combat-acquisition-open]" : "[data-combat-open]",
  );
  await press(button);
  if (acquisition) {
    await frame.locator("#combat-detail-dialog").waitFor({
      state: "visible",
    });
    return {
      frame,
      row,
      button,
    };
  }
  const item = await waitItem(page, record.itemId);
  return {
    frame,
    row,
    button,
    item,
  };
}
async function screenshot(page, identity, topic) {
  if (identity.protocol !== "file") {
    return;
  }
  const file = path.join(
    visual,
    [identity.profile, identity.presentation, topic].join("-") + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...identity,
    topic,
    path: file,
  });
}
async function run(identity, id, action, page) {
  if (selected.cases && !selected.cases.includes(id)) {
    return;
  }
  try {
    report.checks.push({
      ...identity,
      id,
      status: "passed",
      evidence: await action(),
    });
  } catch (error) {
    report.checks.push({
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    });
    for (const f of page.frames()) {
      try {
        await f.evaluate(() => {
          for (const dialog of document.querySelectorAll("dialog[open]")) {
            dialog.close();
          }
        });
      } catch {}
    }
  } finally {
    save();
    console.log(
      JSON.stringify({
        ...identity,
        id,
        status: report.checks.at(-1).status,
      }),
    );
  }
}
async function categories(page, identity) {
  let frame = await route(page);
  assert.deepEqual(
    await frame.evaluate(() =>
      JSON.parse(document.getElementById("combat-data").textContent),
    ),
    truth[identity.profile],
    "Actual restored public data equals the same-batch complete build input",
  );
  const actual = await frame.evaluate(() =>
    GuidePage.navigation()
      .roles.find((x) => x.id === "equipment")
      .categories.map((x) => x.id),
  );
  const all = [
    "melee",
    "ranged",
    "shields",
    "armor",
    "boots",
    "clothing",
    "hats",
    "rings",
    "trinkets",
  ];
  const expected = all.filter((id) =>
    truth[identity.profile].equipment.some((x) => x.categoryId === id),
  );
  assert.deepEqual(actual, expected);
  assert.equal(await frame.locator("select#combat-category").count(), 0);
  const nav = frame.locator("#combat-category-control");
  assert(
    await nav.evaluate(
      (node) =>
        node.tagName === "NAV" && node.classList.contains("guide-view-tabs"),
    ),
  );
  assert.deepEqual(
    await nav
      .locator("button[data-combat-category]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.combatCategory)),
    expected,
  );
  for (const category of expected) {
    await press(
      nav.locator("[data-combat-category=" + JSON.stringify(category) + "]"),
    );
    frame = await settled(page, category);
    assert.equal(
      await nav
        .locator("[aria-pressed=true]")
        .getAttribute("data-combat-category"),
      category,
    );
    assert(await table(frame).isVisible());
  }
  return {
    flat: actual,
    notApplicable: all.filter((id) => !actual.includes(id)),
    allNineChecked: true,
  };
}
async function effectQueries(page, identity) {
  let frame = await route(page);
  let result = [];
  const categories = await frame.evaluate(() =>
    GuidePage.navigation()
      .roles.find((x) => x.id === "equipment")
      .categories.map((x) => x.id),
  );
  for (const category of categories) {
    frame = await route(page, category);
    await reset(frame);
    const evidence = await frame.evaluate((category) => {
      const api = GuidePage;
      const app = api.application();
      const prefs = api.current().preferences;
      const raw = JSON.parse(
        document.getElementById("combat-data").textContent,
      );
      const records = raw.equipment.filter((x) => x.categoryId === category);
      const independentIds = (record) => [
        ...new Set([
          ...(record.categoryId === "melee"
            ? []
            : Object.entries(record.stats)
                .filter(([, v]) => typeof v === "number" && v !== 0)
                .map(([key]) => "stat:" + key)),
          ...(["clothing", "hats"].includes(record.categoryId)
            ? [
                "attribute:" +
                  (record.effects.some(
                    (effect) =>
                      effect.overview !== false &&
                      (typeof effect.value !== "number" || effect.value !== 0),
                  )
                    ? "present"
                    : "none"),
              ]
            : []),
          ...record.effects
            .filter((e) => e.overview !== false)
            .map((e) => e.stat || e.id),
        ]),
      ];
      const expected = new Set([
        ...records.flatMap(independentIds),
        ...(["clothing", "hats"].includes(category)
          ? ["attribute:none", "attribute:present"]
          : []),
      ]);
      const options = app.choices({
        role: "equipment",
        category,
        preferences: prefs,
      }).effects;
      if (
        JSON.stringify([...expected].sort()) !==
        JSON.stringify(options.map((x) => x.id).sort())
      ) {
        throw new Error(
          "Scope directory differs from actual native facts: " + category,
        );
      }
      for (const option of options) {
        if (
          option.unavailable !== (option.count === 0) ||
          (option.count === 0 && !option.id.startsWith("attribute:"))
        ) {
          throw new Error(
            "Only an explicit categorical zero-count choice may be disabled",
          );
        }
        const preferences = CombatState.patch(raw, prefs, {
          groups: {
            ["equipment:" + category]: {
              effect: option.id,
            },
          },
        });
        const actual = app
          .query({
            role: "equipment",
            category,
            preferences,
          })
          .rows.map((x) => x.id)
          .sort();
        const wanted = records
          .filter((record) => independentIds(record).includes(option.id))
          .map((x) => x.id)
          .sort();
        if (
          JSON.stringify(actual) !== JSON.stringify(wanted) ||
          actual.length !== option.count
        ) {
          throw new Error("Option result/count mismatch: " + option.id);
        }
      }
      const first = options.find(
        (option) => option.count > 0 && !option.unavailable,
      );
      return {
        category,
        records: records.length,
        options: options.length,
        availability: options.map((option) => ({
          id: option.id,
          disabled: option.unavailable,
        })),
        first: first?.id || null,
        firstCount: first?.count || 0,
      };
    }, category);
    const controls = await panel(frame);
    const ui = await controls
      .locator("#combat-effect option:not([value=all])")
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          id: node.value,
          disabled: node.disabled,
        })),
      );
    assert.equal(ui.length, evidence.options);
    assert.deepEqual(
      ui,
      evidence.availability,
      "Current categorical zero-count entries remain visible and disabled",
    );
    if (evidence.first) {
      await selectEffect(frame, evidence.first);
      assert.equal(
        await table(frame).locator("tbody tr").count(),
        Math.min(40, evidence.firstCount),
      );
      await selectEffect(frame, "all");
      assert.equal(
        await table(frame).locator("tbody tr").count(),
        Math.min(40, evidence.records),
      );
    }
    result.push(evidence);
  }
  return result;
}
async function melee(page, identity) {
  const records = truth[identity.profile].equipment.filter(
    (x) => x.categoryId === "melee",
  );
  const actions = [
    ...new Set(
      records
        .filter((x) => x.specialAction)
        .map((x) =>
          JSON.stringify([x.weaponType, x.specialAction.cooldownSeconds]),
        ),
    ),
  ];
  const chosen =
    records.find((x) =>
      Object.values(x.stats).some(
        (value) => typeof value === "number" && value < 0,
      ),
    ) || records[0];
  let frame = await route(page);
  await reset(frame);
  const headers = await table(frame)
    .locator("thead th")
    .evaluateAll((nodes) =>
      nodes.map((x) => ({
        id: x.dataset.columnId,
        text: x.textContent,
      })),
    );
  assert(
    headers.some(
      (x) => x.id === "specialAction" && x.text.includes("右键效果"),
    ),
  );
  assert(
    headers.some((x) => x.id === "effects" && x.text.includes("额外效果")),
  );
  assert(!headers.some((x) => x.text.includes("完整效果")));
  const checked = await frame.evaluate(() => {
    const api = GuidePage;
    const rows = api.application().query({
      role: "equipment",
      category: "melee",
      preferences: api.current().preferences,
    }).rows;
    for (const row of rows) {
      if (row.specialAction !== (row.record.specialAction?.summary || "—")) {
        throw new Error("Action column mismatch");
      }
      if (
        !row.record.effects.filter((e) => e.overview !== false).length &&
        !row.record.effectSummary &&
        row.effects !== "—"
      ) {
        throw new Error("Uninformative no-effect placeholder remains");
      }
      if (row.effectIds.some((id) => id.startsWith("stat:"))) {
        throw new Error(
          "Base melee properties cannot appear as extra-effect filters",
        );
      }
      for (const [id, value] of Object.entries(row.stats)) {
        if (value !== row.record.stats[id]) {
          throw new Error("Original numeric sorting property changed");
        }
      }
    }
    const speed = CombatDefinitions.columns("equipment:melee").find(
      (column) => column.id === "stat:speed",
    );
    const ordered = CombatModel.sort(rows, [speed], ["stat:speed", 1])
      .map((row) => speed.getValue(row))
      .filter((value) => value != null);
    if (
      JSON.stringify(ordered) !==
      JSON.stringify([...ordered].sort((a, b) => a - b))
    ) {
      throw new Error("Melee native speed no longer sorts numerically");
    }
    return {
      rows: rows.length,
      actionRecords: rows.filter((x) => x.record.specialAction).length,
      negativeRecords: rows.filter((x) =>
        Object.values(x.stats).some((v) => v < 0),
      ).length,
      baseStatsOnlySort: true,
    };
  });
  const distinct = new Map();
  for (const record of records) {
    if (record.specialAction) {
      const type = JSON.stringify([
        record.weaponType,
        record.specialAction.cooldownSeconds,
      ]);
      if (!distinct.has(type)) {
        distinct.set(type, record);
      }
    }
  }
  for (const record of distinct.values()) {
    const opened = await openRecord(page, record, identity);
    const text = await opened.item.textContent();
    assert(
      text.includes(record.specialAction.text),
      "Complete typed native action remains in detail",
    );
    for (const effect of record.effects) {
      assert(text.includes(effect.text));
    }
    await closeItem(page);
  }
  frame = await route(page);
  await findRow(frame, chosen);
  if (identity.profile === "modded") {
    await screenshot(page, identity, "melee-actions");
  }
  return {
    ...checked,
    distinctNativeActionKinds: actions,
    completeActionDetails: distinct.size,
    negativeExample: chosen.id,
  };
}
async function shields(page, identity) {
  const records = truth[identity.profile].equipment.filter(
    (x) => x.categoryId === "shields",
  );
  if (!records.length) {
    return {
      notApplicable: "This profile does not include shields",
    };
  }
  let frame = await route(page, "shields");
  await reset(frame);
  const headers = await table(frame)
    .locator("thead th")
    .evaluateAll((nodes) => nodes.map((x) => x.dataset.columnId));
  for (const key of ["stat:defense", "stat:armorValue"]) {
    assert(headers.includes(key));
  }
  const special =
    records.find((record) => record.id === "(W)DN.SnS_StygiumShield") ||
    records.find((record) => record.effects.some((x) => x.value < 0)) ||
    records[0];
  const opened = await openRecord(page, special, identity);
  const text = await opened.item.textContent();
  for (const effect of special.effects) {
    assert(
      text.includes(effect.text),
      "Shield complete common/specific/negative rules remain",
    );
  }
  assert(text.includes(special.mechanismText));
  await closeItem(page);
  frame = await route(page, "shields");
  await reset(frame);
  const checked = await frame.evaluate(() => {
    const api = GuidePage;
    const rows = api.application().query({
      role: "equipment",
      category: "shields",
      preferences: api.current().preferences,
    }).rows;
    for (const row of rows) {
      if (row.mechanism !== (row.record.usageSummary || "—")) {
        throw new Error("Shield compact usage mismatch");
      }
      for (const effect of row.record.effects.filter(
        (x) => x.overview === false,
      )) {
        if (row.effectIds.includes(effect.stat || effect.id)) {
          throw new Error("Common capacity became redundant filter");
        }
      }
      if (
        !row.record.effects.filter((x) => x.overview !== false).length &&
        row.effects !== (row.record.effectSummary || "—")
      ) {
        throw new Error("Empty shield effect status is repetitive");
      }
    }
    return {
      records: rows.length,
      capacityValues: [
        ...new Set(
          rows.map((x) => x.stats.armorValue).filter((x) => x != null),
        ),
      ],
      defenseValues: [
        ...new Set(rows.map((x) => x.stats.defense).filter((x) => x != null)),
      ],
    };
  });
  await screenshot(page, identity, "shield-properties");
  return {
    ...checked,
    completeNegativeDetail: special.id,
  };
}
async function wearables(page, identity) {
  const data = truth[identity.profile];
  const records = data.equipment;
  const results = [];
  for (const category of [
    "armor",
    "boots",
    "clothing",
    "hats",
    "rings",
    "trinkets",
  ]) {
    const available = records.filter((x) => x.categoryId === category);
    if (!available.length) {
      results.push({
        category,
        notApplicable: true,
      });
      continue;
    }
    let frame = await route(page, category);
    await reset(frame);
    const found = await frame.evaluate((category) => {
      const api = GuidePage;
      const rows = api.application().query({
        role: "equipment",
        category,
        preferences: api.current().preferences,
      }).rows;
      for (const row of rows) {
        const expected =
          row.record.effects
            .filter((e) => e.overview !== false)
            .map((e) => e.summary || e.text)
            .filter(Boolean)
            .join("；") ||
          row.record.effectSummary ||
          "—";
        if (row.effects !== expected) {
          throw new Error("Equipment summary mismatch " + row.id);
        }
        if (
          row.record.effects.some((e) => e.overview === false) &&
          !row.record.effects
            .filter((e) => e.overview === false)
            .every((e) => row.searchTerms.includes(e.text))
        ) {
          throw new Error("Hidden refresh mechanism is no longer searchable");
        }
      }
      return {
        category,
        rows: rows.length,
        cosmetic: rows.filter((x) => x.record.effectSummary).length,
        withEffects: rows.filter((x) =>
          x.record.effects.some((e) => e.overview !== false),
        ).length,
        slots: [...new Set(rows.map((x) => x.record.slot))],
      };
    }, category);
    results.push(found);
    if (category === "trinkets") {
      const header = await table(frame)
        .locator("thead th[data-column-id=slot]")
        .textContent();
      assert(header.includes("槽位"));
      const expectedSlots = [
        ...new Set(available.map((record) => record.slot)),
      ];
      assert.deepEqual(found.slots.toSorted(), expectedSlots.toSorted());
      await screenshot(page, identity, "trinket-slots");
    }
  }
  const knapsack = records.find(
    (x) => x.itemId === "(S)MadDog.HashtagBearFam_GathererKnapsack",
  );
  if (knapsack) {
    assert.equal(knapsack.categoryId, "clothing");
    assert(knapsack.effects.some((x) => x.overview !== false));
    const opened = await openRecord(page, knapsack, identity);
    const text = await opened.item.textContent();
    for (const effect of knapsack.effects) {
      assert(text.includes(effect.text));
    }
    await screenshot(page, identity, "clothing-knapsack");
    await closeItem(page);
  }
  return {
    categories: results,
    knapsack: knapsack?.id || null,
  };
}
async function acquisition(page, identity) {
  const record = truth[identity.profile].equipment.find(
    (row) => row.itemId === "(W)2",
  );
  assert(record, "Dark Sword is a stable native acquisition example");
  const opened = await openRecord(page, record, identity, {
    acquisition: true,
  });
  const frame = opened.frame;
  const dialog = frame.locator("#combat-detail-dialog");
  const body = frame.locator("#combat-detail-body");
  const t = body.locator("[data-combat-relation-table=item-drop-sources]");
  const rows = await frame.evaluate(
    (id) =>
      CombatModel.itemDropSourceRows(GuidePage.application().item(id).data, id),
    record.itemId,
  );
  assert.equal(await frame.locator("dialog[open]").count(), 1);
  assert(rows.length > 1 && rows.length <= 40);
  assert.deepEqual(await t.locator(":scope>thead th").allTextContents(), [
    "怪物",
    "地点",
    "数量",
    "概率",
    "条件与特殊规则",
  ]);
  assert.equal(await t.locator(":scope>colgroup>col").count(), 5);
  assert.deepEqual(
    await t
      .locator(":scope>tbody>tr")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.combatRelationRow)),
    rows.map((row) => row.id),
  );
  assert.equal(
    await body
      .locator(
        "[data-combat-acquisition-location],[data-combat-acquisition-rules],[data-combat-drop-id]",
      )
      .count(),
    0,
  );
  assert.equal(await frame.locator("#combat-detail-reward-search").count(), 0);
  let cases = 0;
  for (const entry of rows) {
    const tr = t.locator(
      ":scope>tbody>tr[data-combat-relation-row=" +
        JSON.stringify(entry.id) +
        "]",
    );
    assert.equal(await tr.getAttribute("data-monster-id"), entry.monsterId);
    assert.equal(await tr.getAttribute("data-location-id"), entry.locationId);
    assert.equal(await tr.getAttribute("data-source-kind"), entry.sourceKind);
    for (const disclosure of await tr
      .locator("details[data-combat-reward-cases]")
      .all()) {
      assert.equal(await disclosure.evaluate((n) => n.open), false);
      assert.equal(
        await disclosure.locator(".combat-reward-case-card").count(),
        0,
      );
      await press(disclosure.locator(":scope>summary"));
      await disclosure.locator(".combat-reward-case-card").first().waitFor({
        state: "visible",
      });
    }
    const text = await tr.textContent();
    for (const c of entry.displayCases) {
      for (const value of [
        c.playerLabel,
        c.conditionText,
        c.noteText,
        ...c.displayRolls.flatMap((line) => [
          line.quantityText,
          line.probabilityText,
          line.conditionText,
          line.noteText,
        ]),
      ]) {
        if (value) {
          assert(
            text.includes(value),
            "Every pair keeps full current quantity/probability/condition",
          );
        }
      }
      cases++;
    }
  }
  const sample = rows.find((row) => row.monster);
  const tr = t.locator(
    ":scope>tbody>tr[data-combat-relation-row=" +
      JSON.stringify(sample.id) +
      "]",
  );
  const link = tr.locator("[data-combat-entity-kind=monster]").first();
  await link.scrollIntoViewIfNeeded();
  await screenshot(page, identity, "drop-locations-monsters");
  const scroller = dialog.locator(".guide-dialog-scroll");
  await frame.evaluate(() => {
    window.__equipmentSourceClick = null;
    document.getElementById("combat-detail-body").addEventListener(
      "click",
      (event) => {
        const button = event.target.closest(
          "[data-combat-entity-kind=monster]",
        );
        window.__equipmentSourceClick = {
          id: button?.dataset.combatEntityId,
          locationId: button?.dataset.combatDetailLocationId,
          rewardItemId: button?.dataset.combatDetailRewardId,
          sourceKind: button?.dataset.combatSourceKind,
          scroll: GuideDialogChrome.scroller(
            document.getElementById("combat-detail-dialog"),
          ).scrollTop,
        };
      },
      {
        capture: true,
        once: true,
      },
    );
  });
  const openCases = await t
    .locator("details[data-combat-reward-cases][open]")
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.combatRewardCases));
  await press(link);
  const clicked = await frame.evaluate(() => {
    const value = window.__equipmentSourceClick;
    delete window.__equipmentSourceClick;
    return value;
  });
  assert.deepEqual(
    {
      id: clicked.id,
      locationId: clicked.locationId,
      rewardItemId: clicked.rewardItemId,
      sourceKind: clicked.sourceKind,
    },
    {
      id: sample.monsterId,
      locationId: sample.locationId,
      rewardItemId: record.itemId,
      sourceKind: sample.sourceKind,
    },
    "Native identity is captured at the actual pointer click",
  );
  assert.equal(
    (await frame.locator("#combat-detail-title").innerText()).trim(),
    sample.monster.name,
  );
  // Monster names open the information view. The source row carries the
  // precise pair, while the separate reward action starts at all locations.
  assert.equal(
    await body
      .locator("#combat-detail-location-search,#combat-detail-reward-search")
      .count(),
    0,
  );
  const rewards = body.locator('[data-combat-detail-subview="monster-drops"]');
  assert.equal(
    await rewards.getAttribute("data-combat-entity-id"),
    sample.monsterId,
  );
  await press(rewards);
  await frame.locator("#combat-detail-location-search").waitFor({
    state: "visible",
  });
  await frame.locator("#combat-detail-reward-search").waitFor({
    state: "visible",
  });
  await press(frame.locator("#combat-detail-back"));
  assert.equal(await frame.locator("dialog[open]").count(), 1);
  await press(frame.locator("#combat-detail-back"));
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    record.name,
  );
  assert(
    await tr
      .locator("[data-combat-entity-kind=monster]")
      .first()
      .evaluate((n) => document.activeElement === n),
  );
  assert(
    Math.abs((await scroller.evaluate((n) => n.scrollTop)) - clicked.scroll) <=
      4,
  );
  assert.deepEqual(
    await t
      .locator("details[data-combat-reward-cases][open]")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.combatRewardCases)),
    openCases,
  );
  await closeDetail(frame);
  assert(await opened.button.evaluate((n) => document.activeElement === n));
  return {
    record: record.id,
    sourcePairRows: rows.length,
    cases,
    linkedMonster: sample.monsterId,
    defaultCollapsed: true,
    sourceColumns: 5,
    actualClickPair: {
      monsterId: clicked.id,
      locationId: clicked.locationId,
      rewardItemId: clicked.rewardItemId,
      sourceKind: clicked.sourceKind,
    },
    expandedHistoryRestored: true,
    backFocusAndScroll: true,
  };
}
async function rangedRingOverviews(page, identity) {
  const cellText = (locator) => locator.evaluate((node) => node.textContent);
  const raw = truth[identity.profile];
  const ranged = raw.equipment.filter(
    (record) => record.categoryId === "ranged",
  );
  assert.equal(ranged.length, identity.profile === "vanilla" ? 3 : 5);
  let frame = await route(page, "ranged");
  await reset(frame);
  const usageHeader = table(frame).locator(
    "thead th[data-column-id=mechanism]",
  );
  assert((await usageHeader.textContent()).includes("使用方式"));
  assert.equal(await usageHeader.evaluate((node) => node.hidden), false);
  for (const record of ranged) {
    assert(record.usageSummary);
    const row = table(frame).locator(
      "tbody tr[data-record-id=" + JSON.stringify(record.id) + "]",
    );
    const cell = row.locator("td[data-column-id=mechanism]");
    assert.equal(
      await cellText(cell),
      record.usageSummary,
      "Every ranged weapon displays its real use method",
    );
    assert.equal(await cell.evaluate((node) => node.hidden), false);
  }
  await table(frame)
    .locator("tbody tr")
    .first()
    .locator("td[data-column-id=mechanism]")
    .scrollIntoViewIfNeeded();
  await frame.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector(
      "#combat-tables>section:not([hidden]) .scroll",
    ).scrollTop = 0;
  });
  await screenshot(page, identity, "ranged-use-overview");
  const specials = ["(W)DN.SnS_Bow", "(W)DN.SnS_longlivetheking_gun"];
  const checked = [];
  for (const id of specials) {
    const record = raw.equipment.find((record) => record.itemId === id);
    if (identity.profile === "vanilla") {
      assert.equal(record, undefined);
      continue;
    }
    assert(record);
    assert.equal(record.categoryId, "ranged");
    const row = await findRow(frame, record);
    const summary =
      record.effects
        .filter((effect) => effect.overview !== false)
        .map((effect) => effect.summary || effect.text)
        .join("；") ||
      record.effectSummary ||
      "—";
    const text = await cellText(row.locator("td[data-column-id=effects]"));
    assert.equal(text, summary);
    assert(
      record.effects.some((effect) => effect.summary),
      "Captured bow/gun overview summary exists",
    );
    for (const token of ["GetAmmoDamage", "arrow_item", "bullet_item"]) {
      assert(
        !text.includes(token),
        "Source identifiers do not enter the ranged overview",
      );
    }
    const opened = await openRecord(page, record, identity);
    const detail = await opened.item.textContent();
    for (const effect of record.effects) {
      for (const value of [effect.text, effect.conditionText]) {
        if (value) {
          assert(
            detail.includes(value),
            "Complete ranged rule/condition remains in detail",
          );
        }
      }
    }
    assert(detail.includes(record.usageSummary));
    await closeItem(page);
    frame = opened.frame;
    checked.push(record.id);
  }
  const assassinId = "(O)Rafseazz.RSVCP_Glove_of_the_Assassin";
  const assassin = raw.equipment.find((record) => record.itemId === assassinId);
  if (identity.profile === "vanilla") {
    assert.equal(assassin, undefined);
    return {
      rangedMethods: ranged.length,
      notApplicable: {
        bowGun: specials,
        assassinRing: assassinId,
      },
    };
  }
  assert(assassin);
  assert.equal(assassin.categoryId, "rings");
  frame = await route(page, "rings");
  const row = await findRow(frame, assassin);
  const effects = assassin.effects.filter(
    (effect) => effect.overview !== false,
  );
  const cell = row.locator("td[data-column-id=effects]");
  const summary =
    effects.map((effect) => effect.summary || effect.text).join("；") ||
    assassin.effectSummary ||
    "—";
  const text = await cellText(cell);
  assert.equal(effects.length, 2);
  assert(effects.every((effect) => effect.summary));
  assert.equal(text, summary);
  for (const effect of effects) {
    assert(text.includes(effect.summary));
  }
  assert(
    !text.includes("NPC.withinPlayerThreshold"),
    "Native method identifiers remain outside the ring overview",
  );
  await cell.scrollIntoViewIfNeeded();
  await frame.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector(
      "#combat-tables>section:not([hidden]) .scroll",
    ).scrollTop = 0;
  });
  await screenshot(page, identity, "assassin-ring-overview");
  const opened = await openRecord(page, assassin, identity);
  const detail = await opened.item.textContent();
  for (const effect of assassin.effects) {
    for (const value of [effect.text, effect.conditionText]) {
      if (value) {
        assert(
          detail.includes(value),
          "Both complete original assassin mechanisms remain in detail",
        );
      }
    }
  }
  await closeItem(page);
  return {
    rangedMethods: ranged.length,
    conciseRangedDetails: checked,
    assassinRing: assassin.id,
    conciseRingEffects: effects.length,
    allCompleteDetailsRetained: true,
  };
}
async function directSources(page, identity) {
  const records = truth[identity.profile].equipment;
  const byKind = new Map();
  for (const record of records) {
    for (const source of record.acquisitions) {
      if (!byKind.has(source.kind)) {
        byKind.set(source.kind, record);
      }
    }
  }
  let channels = 0;
  for (const [kind, record] of byKind) {
    const opened = await openRecord(page, record, identity, {
      acquisition: true,
    });
    const body = opened.frame.locator("#combat-detail-body");
    for (const source of record.acquisitions) {
      const group = body.locator(
        "[data-combat-acquisition-id=" + JSON.stringify(source.id) + "]",
      );
      assert.equal(await group.count(), 1);
      const text = await group.textContent();
      for (const value of [
        source.player.label,
        source.player.costText,
        source.player.quantityText,
        source.player.conditionText,
      ]) {
        if (value) {
          assert(
            text.includes(value),
            "Current complete direct text remains for " + kind,
          );
        }
      }
      if (source.outputCount != null) {
        assert(text.includes(String(source.outputCount)));
      }
      for (const material of source.materials || []) {
        const ids = material.itemIds?.length
          ? material.itemIds
          : material.itemId
            ? [material.itemId]
            : [];
        for (const id of ids) {
          assert(
            await group
              .locator("[data-combat-entity-id=" + JSON.stringify(id) + "]")
              .count(),
          );
        }
        if (!ids.length && material.text) {
          assert(text.includes(material.text));
        }
        assert(text.includes("× " + material.count));
      }
      channels++;
    }
    await closeDetail(opened.frame);
  }
  return {
    kinds: [...byKind.keys()],
    completeChannelsRead: channels,
  };
}
async function search(page, identity) {
  const raw = truth[identity.profile];
  const record =
    raw.equipment.find((x) =>
      x.effects.some((e) => e.overview === false && e.text.length > 15),
    ) ||
    raw.equipment.find((x) => x.specialAction) ||
    raw.equipment[0];
  const term =
    record.effects.find((e) => e.overview === false && e.text.length > 15)
      ?.text ||
    record.specialAction?.text ||
    record.description;
  assert(term);
  const frame = await route(page, record.categoryId);
  await reset(frame);
  const keyword =
    term
      .split(/\r?\n/)
      .find((value) => value.length > 10)
      ?.slice(0, 40) || term.slice(0, 40);
  await frame.locator("#combat-search").fill(keyword);
  await frame.waitForFunction((id) => {
    const api = GuidePage;
    return api
      .application()
      .query({
        role: "equipment",
        category: api.current().context.category,
        preferences: api.current().preferences,
      })
      .rows.some((x) => x.id === id);
  }, record.id);
  assert((await table(frame).locator("tbody tr").count()) > 0);
  await frame.locator("#combat-search").fill("");
  await paint(frame);
  return {
    id: record.id,
    keyword,
    completeHiddenTextSearch: true,
  };
}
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
    for (const protocol of selected.protocols) {
      for (const profile of selected.profiles) {
        for (const presentation of selected.presentations) {
          const identity = {
            protocol,
            profile,
            presentation,
          };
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
          page.on("requestfailed", (request) =>
            report.errors.push({
              ...identity,
              type: "request",
              message: request.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html",
              {
                waitUntil: "domcontentloaded",
              },
            );
            for (const [id, action] of [
              ["equipment-category-scopes", categories],
              ["scoped-effect-selectors", effectQueries],
              ["melee-actions-properties", melee],
              ["shields-properties-effects", shields],
              ["wearable-effects-slots", wearables],
              ["acquisition-overview-detail", acquisition],
              ["ranged-ring-overviews", rangedRingOverviews],
              ["direct-acquisition-channels", directSources],
              ["complete-text-search", search],
            ]) {
              await run(identity, id, () => action(page, identity), page);
            }
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((x) => x.status === "passed").length,
    failed: report.checks.filter((x) => x.status === "failed").length,
    errors: report.errors.length,
    contexts:
      selected.protocols.length *
      selected.profiles.length *
      selected.presentations.length,
  };
  report.status =
    report.counts.failed || report.errors.length ? "failed" : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
