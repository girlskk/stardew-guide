// Same-batch Windows Chrome desktop acceptance.
// No source overlays, simulated business data, game-progress assumptions or timing budgets.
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
const {
  openSettings,
  closeSettings,
  resetSettings,
  columnSnapshot,
  moveColumn,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const name = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      [
        "candidate",
        "build-root",
        "output",
        "temp",
        "playwright",
        "chrome",
        "visual-output",
        "previous",
        "protocols",
        "profiles",
        "presentations",
        "cases",
      ].includes(name) &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, name),
    "Explicit unique --name value required",
  );
  args[name] = ["protocols", "profiles", "presentations", "cases"].includes(
    name,
  )
    ? process.argv[i + 1]
    : path.resolve(process.argv[i + 1]);
}
for (const name of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[name], "--" + name + " required");
}
const bytes = fs.readFileSync(args.candidate);
const book = readHandbook(args.candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(args.playwright);
assert.deepEqual(Object.keys(book.rawPayload).sort(), [
  "definitions",
  "pieces",
  "profiles",
]);
assert(fs.statSync(args["build-root"]).isDirectory());
fs.mkdirSync(path.dirname(args.output), {
  recursive: true,
});
fs.mkdirSync(args.temp, {
  recursive: true,
});
if (args["visual-output"]) {
  fs.mkdirSync(args["visual-output"], {
    recursive: true,
  });
}
const presentations = {
  pc: {
    viewport: {
      width: 1366,
      height: 900,
    },
  },
};
const domains = [
  "catalogue",
  "crops",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
];
const selectedProtocols = (args.protocols || "file,http").split(",");
const selectedProfiles = (args.profiles || "vanilla,modded").split(",");
const selectedPresentations = (args.presentations || "pc").split(",");
const selectedCases = args.cases ? args.cases.split(",") : null;
for (const value of selectedProtocols) {
  assert(["file", "http"].includes(value));
}
for (const value of selectedProfiles) {
  assert(["vanilla", "modded"].includes(value));
}
for (const value of selectedPresentations) {
  assert(Object.hasOwn(presentations, value));
}
const previous = args.previous
  ? JSON.parse(fs.readFileSync(args.previous, "utf8"))
  : null;
if (previous) {
  assert(
    previous.finishedAt && ["passed", "failed"].includes(previous.status),
    "Previous execution must be complete before retaining its failure evidence",
  );
}
const report = {
  schemaVersion: 1,
  batch: "combat-module",
  startedAt: new Date().toISOString(),
  artifact: {
    path: args.candidate,
    bytes: bytes.length,
  },
  buildRoot: args["build-root"],
  environment: {
    platform: process.platform,
    node: process.version,
    chromeExecutable: args.chrome,
    playwright: require(path.join(args.playwright, "package.json")).version,
    headless: true,
    presentations,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  scope:
    "Actual single candidate bytes in file/HTTP × vanilla/modded × " +
    "PC1366. Shared controls, complete tables/details, " +
    "content-dependent navigation, independent state and lifecycle. " +
    "Screenshots are visual review material; geometry checks do not assert " +
    "aesthetic acceptance. No source overlays or performance measurements.",
  checks: [],
  errors: [],
  visuals: [],
};
report.selection = {
  protocols: selectedProtocols,
  profiles: selectedProfiles,
  presentations: selectedPresentations,
  cases: selectedCases,
};
report.priorAttempts = previous
  ? [
      ...(previous.priorAttempts || []),
      {
        artifact: previous.artifact,
        startedAt: previous.startedAt,
        finishedAt: previous.finishedAt,
        chrome: previous.environment.chrome,
        selection: previous.selection || {
          protocols: ["file", "http"],
          profiles: ["vanilla", "modded"],
          presentations: ["pc"],
          cases: null,
        },
        counts: previous.counts,
        status: previous.status,
        stoppedEarly: previous.stoppedEarly === true,
        stopReason: previous.stopReason || null,
        failedChecks: previous.checks.filter(
          (check) => check.status === "failed",
        ),
        errors: previous.errors,
        testCorrection:
          "The help search checks visible card text with 锻造; the initial 完整操作 term existed only in index metadata.",
      },
    ]
  : [];
const save = () =>
  fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + "\n");
const paint = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function check(identity, id, action, page) {
  if (selectedCases && !selectedCases.includes(id)) {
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
    const row = {
      ...identity,
      id,
      status: "failed",
      error: error.stack,
    };
    try {
      row.context = await page.evaluate(() => ({
        hash: location.hash,
        frames: [...document.querySelectorAll("#app-content iframe")].map(
          (frame) => ({
            id: frame.id,
            hidden: frame.hidden,
            phase: frame.contentWindow.GuidePageStartup?.current().phase,
            context: frame.contentWindow.GuidePage?.current().context,
          }),
        ),
      }));
    } catch {}
    report.checks.push(row);
    for (const frame of page.frames()) {
      try {
        await frame.evaluate(() => {
          for (const dialog of document.querySelectorAll("dialog[open]")) {
            dialog.close();
          }
        });
      } catch {}
    }
  } finally {
    save();
  }
}
async function press(locator) {
  await locator.click();
}
async function ready(page) {
  await page.waitForFunction(
    () =>
      document.getElementById("app-loading").hidden &&
      [...document.querySelectorAll("[data-home-domain]")].length === 7 &&
      [...document.querySelectorAll("[data-home-domain]")].every(
        (node) => node.dataset.loadState === "ready",
      ),
    null,
    {
      timeout: 120000,
    },
  );
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        frame?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        frame.contentWindow.GuidePageStartup.current().phase === "ready" &&
        api.current().context.view === location.hash.split("?")[0].split("/")[2]
      );
    },
    null,
    {
      timeout: 90000,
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
async function route(page, role, category = null, entity = null) {
  const hash = entity
    ? await page.evaluate(
        (value) => window.GuidePageContext.entityHash(value),
        entity,
      )
    : "#/combat/" + role + (category ? "/" + category : "");
  await page.evaluate((value) => (location.hash = value), hash);
  return settled(page);
}
const preferences = (frame) =>
  frame.evaluate(() => window.GuidePage.current().preferences);
async function resetFilters(frame) {
  await frame.locator("[data-guide-filter-reset]").click();
}
async function globalHelp(page) {
  const picker = page.locator("#app-event-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator("[data-event-help]"));
  const frame = await settled(page);
  await page.waitForFunction(
    () => location.hash === "#/combat/info/conditions",
  );
  assert(
    await frame
      .locator("#guide-topic-conditions")
      .evaluate((node) => node.open),
  );
  return {
    hash: await page.evaluate(() => location.hash),
    conditionsTopicOpen: true,
  };
}
async function screenshot(page, frame, identity, topic) {
  if (!args["visual-output"]) {
    return null;
  }
  const filename = path.join(
    args["visual-output"],
    [identity.protocol, identity.profile, identity.presentation, topic].join(
      "-",
    ) + ".png",
  );
  await page.screenshot({
    path: filename,
    fullPage: false,
  });
  report.visuals.push({
    ...identity,
    topic,
    path: filename,
  });
  return filename;
}
async function geometry(page, frame) {
  const root = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  const inner = await frame.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    groups: [...document.querySelectorAll(".guide-control-group")].map(
      (node) => ({
        label: node.getAttribute("aria-label"),
        display: getComputedStyle(node).display,
      }),
    ),
    tokens: getComputedStyle(document.documentElement)
      .getPropertyValue("--guide-page-bg")
      .trim(),
    dialogs: document.querySelectorAll("dialog[open]").length,
  }));
  assert(
    root.scroll <= root.viewport + 1,
    "Outer page has no unintended horizontal overflow",
  );
  assert(
    inner.scroll <= inner.viewport + 1,
    "Combat page keeps horizontal overflow inside tables",
  );
  assert.equal(inner.tokens, "#f5f7f4");
  assert(
    !inner.groups.some((group) => group.label === "规划参数"),
    "The guide has no empty instance-planning panel",
  );
  return {
    root,
    inner,
  };
}
async function homeAndNavigation(page, identity) {
  await ready(page);
  const cards = await page.locator("[data-home-domain]").evaluateAll((nodes) =>
    nodes.map((node) => ({
      domain: node.dataset.homeDomain,
      ready: node.dataset.loadState,
      width: node.querySelector("img")?.naturalWidth,
      height: node.querySelector("img")?.naturalHeight,
      src: node.querySelector("img")?.src,
      svg: node
        .querySelector("svg.app-catalogue-icon")
        ?.getAttribute("viewBox"),
    })),
  );
  assert.deepEqual(
    cards.map((row) => row.domain),
    domains,
  );
  for (const card of cards) {
    assert.equal(card.ready, "ready");
    if (card.domain === "catalogue") {
      assert.equal(card.svg, "0 0 32 32");
    } else {
      assert.equal(card.width, 16);
      assert.equal(card.height, card.domain === "processing" ? 32 : 16);
    }
  }
  const icons = await page.locator("[data-domain]").evaluateAll((nodes) =>
    nodes.map((node) => ({
      domain: node.dataset.domain,
      src: node.querySelector("img")?.src,
      svg: node
        .querySelector("svg.app-catalogue-icon")
        ?.getAttribute("viewBox"),
    })),
  );
  assert.deepEqual(
    icons.map((row) => row.domain),
    domains,
  );
  for (const icon of icons) {
    if (icon.domain === "catalogue") {
      assert.equal(icon.svg, "0 0 32 32");
    } else {
      assert.equal(
        icon.src,
        cards.find((card) => card.domain === icon.domain).src,
      );
    }
  }
  await screenshot(page, null, identity, "home");
  await press(page.locator("[data-home-domain=combat]"));
  const frame = await settled(page);
  const navigation = await frame.evaluate(() => window.GuidePage.navigation());
  assert.deepEqual(
    navigation.roles
      .filter((role) =>
        ["equipment", "locations", "forging", "monsters", "info"].includes(
          role.id,
        ),
      )
      .map((role) => role.id),
    ["equipment", "locations", "forging", "monsters", "info"],
  );
  if (identity.profile === "vanilla") {
    assert(!navigation.roles.some((role) => role.id === "skills"));
  } else {
    assert(navigation.roles.some((role) => role.id === "skills"));
  }
  assert.equal(
    await page.locator("#app-tabs button").count(),
    navigation.roles.length,
  );
  return {
    cards: cards.map(({ domain, width, height }) => ({
      domain,
      width,
      height,
    })),
    navigation,
  };
}
async function queryTable(page, role, category, identity) {
  const frame = await route(page, role, category);
  const tableId = "combat-" + role + "-" + category + "-table";
  const table = frame.locator("#" + tableId);
  const current = await frame.evaluate(() => {
    const api = window.GuidePage;
    const s = api.current();
    return api.application().query({
      role: s.context.view,
      category: s.context.category,
      preferences: s.preferences,
    });
  });
  if (role === "forging" && category === "workshop") {
    const operations = frame.locator(
      "[data-combat-workshop-operation]:visible",
    );
    const expected = current.rows.map((row) => row.entityId);
    const ids = () =>
      operations.evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatWorkshopOperation),
      );
    assert.deepEqual(await ids(), expected);
    await frame.locator("#combat-search").fill("__combat_no_match__");
    assert.equal(await operations.count(), 0);
    await frame.locator("#combat-search").fill("");
    assert.deepEqual(await ids(), expected);
    return {
      role,
      category,
      operations: expected,
      ...(await geometry(page, frame)),
    };
  }
  assert.equal(await table.count(), 1);
  assert.equal(
    await table.locator("tbody tr").count(),
    Math.min(current.rows.length, 40),
  );
  const actual = await table
    .locator("tbody tr")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.recordId));
  assert.deepEqual(
    actual,
    current.rows.slice(0, 40).map((row) => row.id),
  );
  assert.equal(await table.locator("thead th").count(), current.columns.length);
  const armorSort =
    role === "equipment" && ["armor", "shields"].includes(category);
  const sortColumn = armorSort ? "stat:armorValue" : "name";
  assert.equal(
    await table
      .locator('thead th[data-column-id="' + sortColumn + '"]')
      .getAttribute("aria-sort"),
    armorSort ? "descending" : "ascending",
  );
  const before = await preferences(frame);
  const sentinel = "__combat_no_match__";
  await frame.locator("#combat-search").fill(sentinel);
  assert.equal(await table.locator("tbody tr").count(), 0);
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current().context)).category,
    category,
  );
  await resetFilters(frame);
  assert.deepEqual((await preferences(frame)).sorts, before.sorts);
  assert.deepEqual((await preferences(frame)).columns, before.columns);
  assert.equal(
    await table.locator("tbody tr").count(),
    Math.min(current.rows.length, 40),
  );
  const sortable = current.columns.find(
    (column) =>
      !column.fixed &&
      before.visibleColumns[current.tableId].includes(column.id),
  );
  if (sortable) {
    const column = sortable.id;
    const header = table.locator(
      "thead th[data-column-id=" + JSON.stringify(column) + "]",
    );
    await header.locator(".sort-button").click();
    assert.equal((await preferences(frame)).sorts[current.tableId][0], column);
    const settings = await openSettings(frame, table);
    const check = settings.panel.locator(
      "[data-guide-column-visible=" + JSON.stringify(column) + "]",
    );
    await press(check);
    assert.equal(
      (await preferences(frame)).visibleColumns[current.tableId].includes(
        column,
      ),
      false,
    );
    assert(await settings.details.evaluate((node) => node.open));
    assert.equal(
      await table
        .locator("thead th[data-column-id=" + JSON.stringify(column) + "]")
        .evaluate((node) => node.hidden),
      true,
    );
    await closeSettings(settings);
    await resetSettings(frame, table);
    const snapshot = await columnSnapshot(table);
    assert(
      snapshot.every((column) => {
        const definition = current.columns.find(
          (value) => value.id === column.id,
        );
        return (
          column.hidden ===
          !(definition.fixed || definition.defaultVisible !== false)
        );
      }),
      "Reset restores each explicit default visibility",
    );
    if (current.columns.length > 2) {
      await moveColumn(frame, table, current.columns[2].id);
      await resetSettings(frame, table);
    }
  }
  if (current.rows.length) {
    const trigger = table
      .locator("td[data-column-id=name] [data-combat-open]")
      .first();
    const recordId = await trigger.getAttribute("data-combat-open");
    const record = current.rows.find((row) => row.id === recordId);
    assert(record);
    await press(trigger);
    if (record.kind === "item" || record.reforgeItemId) {
      await waitItem(page, record.reforgeItemId ?? record.entityId);
      await closeItem(page);
    } else {
      const dialog = frame.locator("#combat-detail-dialog");
      await dialog.waitFor({
        state: "visible",
      });
      assert(
        (await frame.locator("#combat-detail-title").textContent()).trim(),
      );
      await press(frame.locator("#combat-detail-close"));
      await dialog.waitFor({
        state: "hidden",
      });
    }
  }
  if (
    [
      "equipment:melee",
      "forging:forge",
      "monsters:catalogue",
      "locations:catalogue",
      "skills:catalogue",
    ].includes(role + ":" + category)
  ) {
    await screenshot(page, frame, identity, role + "-" + category);
  }
  return {
    role,
    category,
    total: current.total,
    rows: current.rows.length,
    columns: current.columns.map((column) => column.id),
    ...(await geometry(page, frame)),
  };
}
async function detailRelations(page, identity) {
  let frame = await route(page, "forging", "forge");
  const facts = await frame.evaluate(() => {
    const app = window.GuidePage.application();
    const p = window.GuidePage.current().preferences;
    const nav = app.navigation().roles.find((role) => role.id === "forging");
    const candidates = [];
    for (const category of nav.categories) {
      for (const row of app.query({
        role: "forging",
        category: category.id,
        preferences: p,
      }).rows) {
        const operation = app.operation(row.entityId).record;
        const itemId =
          operation.inputs.find((input) => input.itemId)?.itemId ||
          (operation.inputGroups || [])
            .flatMap((group) => group.choices)
            .find((choice) => choice.itemId)?.itemId;
        if (itemId) {
          candidates.push({
            operationId: operation.id,
            itemId,
            category: category.id,
            score:
              JSON.stringify(operation.results).length +
              JSON.stringify(operation.inputGroups || []).length,
          });
        }
      }
    }
    return candidates.sort((a, b) => b.score - a.score)[0] || null;
  });
  assert(facts, "A real operation exposes a real material relationship");
  frame = await route(page, "forging", facts.category, {
    kind: "combat-operation",
    id: facts.operationId,
  });
  const dialog = frame.locator("#combat-detail-dialog");
  await dialog.waitFor({
    state: "visible",
  });
  const title = await frame.locator("#combat-detail-title").textContent();
  const scroller = dialog.locator(".guide-dialog-scroll");
  await scroller.evaluate((node) => (node.scrollTop = 200));
  const material = dialog
    .locator("[data-combat-entity-id=" + JSON.stringify(facts.itemId) + "]")
    .first();
  await material.scrollIntoViewIfNeeded();
  const scroll = await scroller.evaluate((node) => ({
    top: node.scrollTop,
    scrollable: node.scrollHeight > node.clientHeight + 1,
  }));
  await press(material);
  await waitItem(page, facts.itemId);
  assert.equal(await dialog.isVisible(), false);
  await closeItem(page);
  await dialog.waitFor({
    state: "visible",
  });
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    title,
  );
  assert.equal(
    await scroller.evaluate((node) => node.scrollTop),
    scroll.top,
    "Back restores the actual previous detail scroll",
  );
  await press(frame.locator("#combat-detail-close"));
  if (identity.profile === "modded") {
    frame = await route(page, "equipment", "clothing", {
      kind: "combat-item",
      id: "(S)MadDog.HashtagBearFam_GathererKnapsack",
    });
    const item = await waitItem(
      page,
      "(S)MadDog.HashtagBearFam_GathererKnapsack",
    );
    const text = await item.textContent();
    for (const label of ["采矿", "幸运", "速度", "磁吸"]) {
      assert(text.includes(label), "Gatherer knapsack shows " + label);
    }
    const equipment = await frame.evaluate(
      () =>
        window.GuidePage.application().item(
          "(S)MadDog.HashtagBearFam_GathererKnapsack",
        ).equipment,
    );
    assert.equal(equipment.categoryId, "clothing");
    await screenshot(page, frame, identity, "knapsack");
    await closeItem(page);
  }
  return {
    ...facts,
    materialBack: true,
  };
}
async function forgingEffects(page, identity) {
  const occurrences = (text, part) => {
    assert(
      part && part.trim(),
      "A checked effect has complete nonempty source text",
    );
    return text.split(part).length - 1;
  };
  const gems = [];
  for (const nativeId of ["60", "62", "64", "66", "68", "70"]) {
    const operationId = "StardewValley.Tool.Forge:(O)" + nativeId;
    let frame = await route(page, "forging", "forge");
    const operation = await frame.evaluate((id) => {
      const value = window.GuidePage.application().operation(id);
      if (value.status !== "found") {
        throw new Error("Expected native gem operation " + id);
      }
      return value.record;
    }, operationId);
    frame = await route(page, "forging", "forge", {
      kind: "combat-operation",
      id: operationId,
    });
    const dialog = frame.locator("#combat-detail-dialog");
    await dialog.waitFor({
      state: "visible",
    });
    const result = operation.results[0];
    const scope = dialog.locator(
      "[data-combat-result-id=" + JSON.stringify(result.id) + "]",
    );
    await scope.waitFor({
      state: "visible",
    });
    const detail = await scope.textContent();
    const cell = await frame
      .locator(
        "#combat-forging-forge-table tr[data-record-id=" +
          JSON.stringify(operationId) +
          "] td[data-column-id=results]",
      )
      .textContent();
    assert(result.effects.length > 0);
    for (const effect of result.effects) {
      assert.equal(
        occurrences(detail, effect.text),
        1,
        "Gem detail displays its complete effect once: " +
          operationId +
          "/" +
          effect.id,
      );
      assert.equal(
        occurrences(cell, effect.text),
        1,
        "Gem table displays its complete effect once: " +
          operationId +
          "/" +
          effect.id,
      );
    }
    gems.push({
      operationId,
      resultId: result.id,
      effectIds: result.effects.map((effect) => effect.id),
      tableOccurrences: 1,
      detailOccurrences: 1,
    });
    if (nativeId === "60") {
      await screenshot(page, frame, identity, "forge-effects-final");
    }
    await press(frame.locator("#combat-detail-close"));
  }
  let arsenal = {
    applicable: false,
  };
  if (identity.profile === "modded") {
    const operationId = "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots";
    let frame = await route(page, "forging", "workshop");
    const operation = await frame.evaluate((id) => {
      const value = window.GuidePage.application().operation(id);
      if (value.status !== "found") {
        throw new Error("Expected supported SnS complete operation");
      }
      return value.record;
    }, operationId);
    frame = await route(page, "forging", "workshop", {
      kind: "combat-operation",
      id: operationId,
    });
    const dialog = frame.locator("#combat-detail-dialog");
    await dialog.waitFor({
      state: "visible",
    });
    const candidates = [];
    for (const group of operation.inputGroups) {
      for (const choice of group.choices) {
        const scope = dialog.locator(
          "[data-combat-workshop-choice=" + JSON.stringify(choice.id) + "]",
        );
        const material = scope.locator(
          "[data-combat-entity-id=" + JSON.stringify(choice.itemId) + "]",
        );
        await material.waitFor({
          state: "attached",
        });
        const text = await scope.textContent();
        assert(choice.effects.length > 0);
        for (const effect of choice.effects) {
          assert.equal(
            occurrences(text, effect.text),
            1,
            "One complete effect per actual Arsenal candidate: " +
              group.id +
              "/" +
              choice.id +
              "/" +
              effect.id,
          );
        }
        candidates.push({
          groupId: group.id,
          choiceId: choice.id,
          itemId: choice.itemId,
          effectIds: choice.effects.map((effect) => effect.id),
          occurrences: 1,
        });
      }
    }
    assert.equal(
      candidates.length,
      17,
      "All seven gems, five coatings and five alloys remain in the one complete operation",
    );
    await screenshot(page, frame, identity, "arsenal-effects-final");
    await press(frame.locator("#combat-detail-close"));
    arsenal = {
      applicable: true,
      operationId,
      candidates,
    };
  }
  return {
    gems,
    arsenal,
  };
}
async function knapsackDetails(page, identity) {
  const itemId = "(S)MadDog.HashtagBearFam_GathererKnapsack";
  let frame = await route(page, "equipment", "clothing");
  let entity = await frame.evaluate((id) => {
    const value = window.GuidePage.application().item(id);
    return {
      status: value.status,
      equipment: value.equipment,
      acquisition: value.acquisition
        ? {
            direct: value.acquisition.direct,
          }
        : null,
    };
  }, itemId);
  if (identity.profile === "vanilla") {
    assert.notEqual(entity.status, "found");
    return {
      applicable: false,
      status: entity.status,
      itemId,
    };
  }
  assert.equal(entity.status, "found");
  frame = await route(page, "equipment", "clothing", {
    kind: "combat-item",
    id: itemId,
  });
  const dialog = await waitItem(page, itemId);
  const text = await dialog.textContent();
  assert(
    !text.includes("；；"),
    "Empty shop conditions do not generate doubled punctuation",
  );
  for (const label of ["采矿", "幸运", "速度", "磁吸"]) {
    assert(
      text.includes(label),
      "Four complete knapsack attributes retain " + label,
    );
  }
  const conditions = [
    entity.equipment.conditionText,
    ...entity.equipment.effects.map((effect) => effect.conditionText),
    ...entity.acquisition.direct.map((source) => source.player.conditionText),
  ].filter(Boolean);
  for (const condition of conditions) {
    assert(
      text.includes(condition),
      "The public detail retains the player-facing acquisition and equipment conditions",
    );
  }
  assert.equal(entity.equipment.categoryId, "clothing");
  await screenshot(page, frame, identity, "knapsack-final");
  await closeItem(page);
  return {
    applicable: true,
    itemId,
    categoryId: entity.equipment.categoryId,
    effects: entity.equipment.effects.map((effect) => ({
      id: effect.id,
      stat: effect.stat,
      value: effect.value,
      unit: effect.unit,
    })),
    conditionCount: conditions.length,
    noDoubledPunctuation: true,
  };
}
async function globalAndLifecycle(page) {
  let frame = await route(page, "equipment", "melee");
  const original = await frame.evaluate(() => {
    const p = window.GuidePage;
    const s = p.current();
    return {
      revision: s.revision,
      rows: p
        .application()
        .query({
          role: "equipment",
          category: "melee",
          preferences: s.preferences,
        })
        .rows.map((row) => ({
          id: row.id,
          stats: row.stats,
        })),
    };
  });
  await frame.evaluate(() =>
    window.GuidePage.activate({
      view: "equipment",
      category: "melee",
    }),
  );
  assert.equal(
    (await frame.evaluate(() => window.GuidePage.current())).revision,
    original.revision,
    "Same-value activation is idempotent",
  );
  await page.evaluate(() => {
    const R = window.GuideConditionRuntime;
    const C = window.GuideConditions;
    R.update(C.selectProfession(R.selection(), "combat", 5, "24"));
  });
  await frame.waitForFunction(
    (previous) => window.GuidePage.current().revision === previous + 1,
    original.revision,
  );
  const updated = await frame.evaluate(() => {
    const p = window.GuidePage;
    const s = p.current();
    return p
      .application()
      .query({
        role: "equipment",
        category: "melee",
        preferences: s.preferences,
      })
      .rows.map((row) => ({
        id: row.id,
        stats: row.stats,
      }));
  });
  assert.deepEqual(
    updated,
    original.rows,
    "Global profession does not overwrite basic combat numbers",
  );
  await frame.locator("#combat-search").fill("保留的查询");
  const stored = await frame.evaluate(() =>
    localStorage.getItem(window.GuidePage.storageKey),
  );
  const search = await frame.locator("#combat-search").elementHandle();
  await page.evaluate(() => (location.hash = "#/cooking/catalogue"));
  await page.waitForFunction(
    () =>
      document.querySelector("#app-content iframe:not([hidden])")?.dataset
        .guideFrameKind === "cooking" &&
      document.getElementById("app-loading").hidden,
  );
  assert.equal(await frame.evaluate(() => window.GuidePage.isActive()), false);
  await search.evaluate((node) => {
    node.value = "停用写入";
    node.dispatchEvent(
      new Event("input", {
        bubbles: true,
      }),
    );
  });
  assert.equal(
    await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    ),
    stored,
  );
  const restored = await route(page, "equipment", "melee");
  assert.equal(restored, frame);
  assert.equal(
    await frame.locator("#combat-search").inputValue(),
    "保留的查询",
  );
  await resetFilters(frame);
  await search.dispose();
  return {
    singleConditionRevision: true,
    baseStatsPreserved: true,
    samePageRestored: true,
    inactiveWriteRejected: true,
    globalHelp: await globalHelp(page),
  };
}
async function selectPacks(page, ids, { combat = true } = {}) {
  if (!(await page.locator("#app-mod-picker").evaluate((node) => node.open))) {
    await page.locator("#app-mod-summary").click();
  }
  for (const id of packs) {
    await page
      .locator("[data-content-pack=" + JSON.stringify(id) + "]")
      .setChecked(ids.includes(id));
  }
  await page.locator("#app-mod-apply").click();
  return combat ? settled(page) : null;
}
async function crossModuleRestore(page) {
  let frame = await route(page, "equipment", "melee");
  const navigation = await frame.evaluate(() => window.GuidePage.navigation());
  const equipment = navigation.roles.find((role) => role.id === "equipment");
  const scenarios = [
    {
      role: "skills",
      category: "catalogue",
      closed: ["SNS"],
      foreign: "fish",
    },
  ];
  if (equipment.categories.some((category) => category.id === "armor")) {
    scenarios.push({
      role: "equipment",
      category: "armor",
      closed: ["SNS"],
      foreign: "home",
    });
  }
  if (equipment.categories.some((category) => category.id === "shields")) {
    const owners = await frame.evaluate(() => [
      ...new Set(
        window.GuidePage.application()
          .query({
            role: "equipment",
            category: "shields",
            preferences: null,
          })
          .rows.flatMap((row) => [row.record.pack, ...row.record.requires]),
      ),
    ]);
    if (!owners.includes("V")) {
      scenarios.push({
        role: "equipment",
        category: "shields",
        closed: owners,
        foreign: "fish",
      });
    }
  }
  const outcomes = [];
  for (const scenario of scenarios) {
    frame = await route(page, scenario.role, scenario.category);
    const saved = await preferences(frame);
    const requested = await page.evaluate(() => location.hash);
    frame = await selectPacks(
      page,
      packs.filter((id) => !scenario.closed.includes(id)),
    );
    await page.waitForFunction(
      () => location.hash === "#/combat/equipment/melee",
    );
    assert.equal((await preferences(frame)).role, saved.role);
    assert.deepEqual((await preferences(frame)).categories, saved.categories);
    if (scenario.foreign === "home") {
      await press(page.locator("#app-home-link"));
      await ready(page);
    } else {
      await page.evaluate(() => (location.hash = "#/fish/prices"));
      await page.waitForFunction(
        () =>
          document.getElementById("app-loading").hidden &&
          document.querySelector("#app-content iframe:not([hidden])")?.dataset
            .guideFrameKind === "fish",
      );
    }
    const foreignHash = await page.evaluate(() => location.hash);
    await selectPacks(page, packs, {
      combat: false,
    });
    assert.equal(
      await page.evaluate(() => location.hash),
      foreignHash,
      "Restoring content in another module keeps that module active",
    );
    if (scenario.foreign !== "home") {
      await page.waitForFunction(
        () =>
          document.getElementById("app-loading").hidden &&
          document.querySelector("#app-content iframe:not([hidden])")?.dataset
            .guideFrameKind === "fish",
      );
      await press(page.locator("#app-home-link"));
    }
    await ready(page);
    await press(page.locator("[data-home-domain=combat]"));
    frame = await settled(page);
    assert.equal(
      await page.evaluate(() => location.hash),
      requested,
      "The real home module entry restores the legal route requested before fallback",
    );
    assert.equal(
      (await frame.evaluate(() => window.GuidePage.current().context)).view,
      scenario.role,
    );
    assert.equal(
      (await frame.evaluate(() => window.GuidePage.current().context)).category,
      scenario.category,
    );
    assert.deepEqual((await preferences(frame)).categories, saved.categories);
    outcomes.push({
      ...scenario,
      requested,
      restored: true,
    });
  }
  frame = await route(page, "equipment", "shields");
  const snsShield = await frame.evaluate(
    () =>
      window.GuidePage.application()
        .query({
          role: "equipment",
          category: "shields",
          preferences: null,
        })
        .rows.find(
          (row) =>
            row.record.pack === "SNS" || row.record.requires.includes("SNS"),
        )?.entityId,
  );
  const otherShield = await frame.evaluate(() =>
    window.GuidePage.application()
      .query({
        role: "equipment",
        category: "shields",
        preferences: null,
      })
      .rows.some(
        (row) =>
          row.record.pack !== "SNS" && !row.record.requires.includes("SNS"),
      ),
  );
  if (snsShield && otherShield) {
    frame = await route(page, "equipment", "shields", {
      kind: "combat-item",
      id: snsShield,
    });
    await waitItem(page, snsShield);
    // The shell modal blocks the Mod picker. After changing the selection,
    // the retained entity route must report exclusion without reopening it.
    await closeItem(page);
    frame = await selectPacks(
      page,
      packs.filter((id) => id !== "SNS"),
    );
    assert.equal(
      (await frame.evaluate(() => window.GuidePage.current().context)).category,
      "shields",
      "Other supported shields keep this category valid when SNS alone closes",
    );
    assert.equal(await page.locator("#item-detail-dialog[open]").count(), 0);
    assert.equal(await frame.locator("#combat-detail-dialog[open]").count(), 0);
    assert.match(
      await frame.locator("#combat-route-status").textContent(),
      /当前显示内容/,
    );
    await selectPacks(page, packs);
  }
  return {
    outcomes,
    snsShieldDetail: snsShield
      ? {
          excluded: snsShield,
          otherShieldsRemain: otherShield,
        }
      : null,
    premise:
      "Shields only fall back after every real shield source/dependency " +
      "closes; SNS alone does not hide SVE/RSV shields.",
  };
}
async function contentFallback(page, identity) {
  if (identity.profile === "vanilla") {
    let frame;
    for (const category of ["invalid-category", "foo2"]) {
      frame = await route(page, "equipment", category);
      await page.waitForFunction(
        () => location.hash === "#/combat/equipment/melee",
      );
    }
    frame = await route(page, "invalid-role");
    await page.waitForFunction(
      () => location.hash === "#/combat/equipment/melee",
    );
    return {
      invalidCategory: true,
      nonAlphabeticInvalidCategory: true,
      invalidRole: true,
      skillsAbsent: !(
        await frame.evaluate(() => window.GuidePage.navigation())
      ).roles.some((role) => role.id === "skills"),
    };
  }
  let frame = await route(page, "skills", "catalogue");
  assert(await frame.locator("#combat-skills-catalogue-table").isVisible());
  frame = await selectPacks(
    page,
    packs.filter((id) => id !== "SNS"),
  );
  await page.waitForFunction(
    () => location.hash === "#/combat/equipment/melee",
  );
  assert(
    !(await frame.evaluate(() => window.GuidePage.navigation())).roles.some(
      (role) => role.id === "skills",
    ),
  );
  frame = await selectPacks(page, packs);
  const categories = await frame.evaluate(() =>
    window.GuidePage.navigation()
      .roles.find((role) => role.id === "equipment")
      .categories.map((row) => row.id),
  );
  const results = [];
  for (const category of ["shields", "armor"].filter((id) =>
    categories.includes(id),
  )) {
    frame = await route(page, "equipment", "melee");
    await press(
      frame.locator(
        "#combat-category-control [data-combat-category=" +
          JSON.stringify(category) +
          "]",
      ),
    );
    frame = await settled(page);
    const saved = await preferences(frame);
    const owners = await frame.evaluate(
      (category) =>
        [
          ...new Set(
            JSON.parse(document.getElementById("combat-data").textContent)
              .equipment.filter((row) => row.categoryId === category)
              .flatMap((row) => [row.pack, ...row.requires]),
          ),
        ].filter((id) => id !== "V"),
      category,
    );
    frame = await selectPacks(
      page,
      packs.filter((id) => !owners.includes(id)),
    );
    await page.waitForFunction(
      () => location.hash === "#/combat/equipment/melee",
    );
    assert.equal(
      (await preferences(frame)).categories.equipment,
      saved.categories.equipment,
      "Temporary fallback preserves saved legal category",
    );
    results.push({
      category,
      closed: owners,
    });
    frame = await selectPacks(page, packs);
  }
  frame = await route(page, "equipment", "clothing", {
    kind: "combat-item",
    id: "(S)MadDog.HashtagBearFam_GathererKnapsack",
  });
  await waitItem(page, "(S)MadDog.HashtagBearFam_GathererKnapsack");
  await closeItem(page);
  frame = await selectPacks(
    page,
    packs.filter((id) => id !== "BF"),
  );
  assert.equal(await page.locator("#item-detail-dialog[open]").count(), 0);
  assert.equal(await frame.locator("#combat-detail-dialog[open]").count(), 0);
  assert.match(
    await frame.locator("#combat-route-status").textContent(),
    /当前显示内容/,
  );
  frame = await route(page, "equipment", null, {
    kind: "combat-item",
    id: "(S)MadDog.HashtagBearFam_GathererKnapsack",
  });
  assert.match(
    await frame.locator("#combat-route-status").textContent(),
    /当前显示内容/,
  );
  frame = await route(page, "equipment", null, {
    kind: "combat-item",
    id: "(O)not-a-real-combat-id",
  });
  assert.match(
    await frame.locator("#combat-route-status").textContent(),
    /未找到/,
  );
  frame = await selectPacks(page, packs);
  return {
    skillsSNSFallback: true,
    equipmentFallbacks: results,
    excludedDetail: true,
    unknownEntity: true,
    crossModuleRestore: await crossModuleRestore(page),
  };
}
async function disposal(page) {
  const frame = await route(page, "equipment", "melee");
  const result = await frame.evaluate(() => {
    const api = window.GuidePage;
    const input = document.getElementById("combat-search");
    const key = api.storageKey;
    const before = localStorage.getItem(key);
    api.dispose();
    input.value = "释放后";
    input.dispatchEvent(
      new Event("input", {
        bubbles: true,
      }),
    );
    let cacheRejected = false;
    try {
      api.application().navigation();
    } catch {
      cacheRejected = true;
    }
    return {
      disposed: api.isDisposed(),
      active: api.isActive(),
      reactivate: api.activate({
        view: "equipment",
        category: "melee",
      }),
      sameStorage: localStorage.getItem(key) === before,
      panels: document.querySelectorAll(
        ".guide-column-tools,[data-guide-control-group]",
      ).length,
      dialogs: document.querySelectorAll("dialog[open]").length,
      cacheRejected,
    };
  });
  assert.deepEqual(result, {
    disposed: true,
    active: false,
    reactivate: false,
    sameStorage: true,
    panels: 0,
    dialogs: 0,
    cacheRejected: true,
  });
  return result;
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    ...presentations[identity.presentation],
    deviceScaleFactor: 1,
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
    },
    {
      profile: identity.profile,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (error) =>
    report.errors.push({
      ...identity,
      type: "pageerror",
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
      url: request.url(),
      message: request.failure()?.errorText,
    }),
  );
  const run = (id, action) => check(identity, id, action, page);
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await run("home-navigation", () => homeAndNavigation(page, identity));
    let frame = await route(page, "equipment", "melee");
    let navigation = await frame.evaluate(() => window.GuidePage.navigation());
    for (const role of navigation.roles) {
      for (const category of role.categories) {
        await run("table:" + role.id + ":" + category.id, () =>
          queryTable(page, role.id, category.id, identity),
        );
      }
    }
    await run("info", async () => {
      const frame = await route(page, "info");
      assert(await frame.locator(".guide-help-index").isVisible());
      await frame.locator(".guide-help-tools input").fill("锻造");
      assert(await frame.locator("[data-help-topic=operations]").isVisible());
      await frame.locator(".guide-help-tools input").fill("");
      await screenshot(page, frame, identity, "info");
      return geometry(page, frame);
    });
    await run("detail-relations", () => detailRelations(page, identity));
    await run("forging-effects", () => forgingEffects(page, identity));
    await run("knapsack-details", () => knapsackDetails(page, identity));
    await run("global-lifecycle", () => globalAndLifecycle(page));
    await run("content-fallback", () => contentFallback(page, identity));
    await run("disposal", () => disposal(page));
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "Actual acceptance uses Windows Chrome",
  );
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else {
      response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
      response.end();
    }
  });
  await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: args.chrome,
      headless: true,
      env: {
        ...process.env,
        TEMP: args.temp,
        TMP: args.temp,
      },
    });
    report.environment.chrome = browser.version();
    const urls = {
      file: pathToFileURL(args.candidate).href,
      http: "http://127.0.0.1:" + server.address().port + "/index.html",
    };
    for (const protocol of selectedProtocols) {
      for (const profile of selectedProfiles) {
        for (const presentation of selectedPresentations) {
          await scenario(browser, urls[protocol], {
            protocol,
            profile,
            presentation,
          });
        }
      }
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    errors: report.errors.length,
    contexts:
      selectedProtocols.length *
      selectedProfiles.length *
      selectedPresentations.length,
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
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
