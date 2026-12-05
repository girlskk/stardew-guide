/* Actual cooking/combat comparison lifecycle and per-member cooking durations. */
"use strict";

const Item = require("../helpers/item-detail-browser.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { readCookingData } = require("../helpers/read-cooking-data.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Groups = require("../helpers/cooking-control-groups.cjs");
const Targets = require("../helpers/cooking-target-picker.cjs");
const {
  press,
  openSettings,
  closeSettings,
  resetSettings,
  moveColumn,
} = require("../helpers/table-settings.cjs");
const args = {};
for (let n = 2; n < process.argv.length; n += 2) {
  assert(process.argv[n]?.startsWith("--") && process.argv[n + 1]);
  const key = process.argv[n].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[n + 1];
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
const legal = [...required, "profiles", "protocols", "presentations", "cases"];
for (const key of required) {
  assert(args[key], "--" + key + " required");
}
for (const key of Object.keys(args)) {
  assert(legal.includes(key), "Unknown option " + key);
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
for (const dir of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const selection = {
  profiles: (args.profiles || "vanilla,modded").split(","),
  protocols: (args.protocols || "file,http").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases ? args.cases.split(",") : null,
};
for (const [key, known] of Object.entries({
  profiles: ["vanilla", "modded"],
  protocols: ["file", "http"],
  presentations: ["pc"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => known.includes(value)),
  );
}
const facts = Object.fromEntries(
  selection.profiles.map((profile) => [
    profile,
    {
      cooking: JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/cooking-data.json"),
          "utf8",
        ),
      ),
      combat: JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/combat-data.json"),
          "utf8",
        ),
      ),
    },
  ]),
);
for (const profile of selection.profiles) {
  assert.deepEqual(
    readCookingData(book.profiles[profile].pages.cooking),
    facts[profile].cooking,
    "Cooking facts bind the same actual artifact and build",
  );
}
const report = {
  schemaVersion: 1,
  batch: "cooking-comparison",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: build,
  selection,
  checks: [],
  errors: [],
  visuals: [],
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewports: {
      pc: {
        width: 1366,
        height: 900,
      },
    },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  methodology:
    "Actual same-batch full artifact only. Native variant/item IDs, " +
    "current 40-row pagination and immediate settings; Windows Chrome " +
    "file/HTTP and desktop, without source " +
    "overlays or performance samples.",
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (name, value) => "[" + name + "=" + JSON.stringify(value) + "]";
const cTable = (f) => f.locator("#cooking-catalogue-table");
const bTable = (f) =>
  f.locator("#combat-tables>section:not([hidden]) table").first();
const preferences = (f) => f.evaluate(() => GuidePage.current().preferences);
const disk = (f) =>
  f.evaluate(() => localStorage.getItem(GuidePage.storageKey));
const cSelection = (f) =>
  f.evaluate(() => {
    const c = GuidePage.current();
    return GuidePage.application().comparison(c.preferences, c.conditions);
  });
const bSelection = (f, category = "melee") =>
  f.evaluate(
    (category) => GuidePage.application().comparison(category),
    category,
  );
const cookingVariants = [
  "(O)242|quality:0",
  "(O)242|quality:2",
  "(O)253|quality:0",
  "(O)213|quality:0",
  "(O)219|quality:0",
];
const sameIds = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());
async function paint(f) {
  await f.page().bringToFront();
  await f.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () =>
            reject(
              Error(
                "Active comparison frame did not paint within five seconds",
              ),
            ),
          5000,
        );
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(timer);
            resolve();
          }),
        );
      }),
  );
}
async function route(page, domain, view, category = null) {
  const hash = "#/" + domain + "/" + view + (category ? "/" + category : "");
  await page.evaluate((hash) => (location.hash = hash), hash);
  await page.waitForFunction(
    ({ domain, view, category }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow?.GuidePage;
      return (
        host?.contentDocument?.documentElement.dataset.appKind === domain &&
        api?.isActive() &&
        api.current().context.view === view &&
        (!category || api.current().context.category === category) &&
        document.getElementById("app-loading").hidden
      );
    },
    {
      domain,
      view,
      category,
    },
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
async function readyQuery(f) {
  await f.waitForFunction(
    () =>
      ["complete", "empty"].includes(
        GuidePage.queries.current("combinations").status,
      ),
    null,
    {
      timeout: 90000,
    },
  );
  await paint(f);
}
async function pageAt(f, table, index) {
  const page = Math.floor(index / 40) + 1;
  const pager = f.locator(
    attr("data-guide-table-pagination", await table.getAttribute("id")),
  );
  if (page > 1) {
    await pager.locator("input").fill(String(page));
    await pager.locator("input").press("Enter");
    await paint(f);
  }
  return page;
}
async function panelAction(f, domain, action, i) {
  await press(f.locator("#" + domain + "-comparison-" + action));
  await paint(f);
}
async function clearCooking(f, i) {
  const panel = f.locator("#cooking-comparison");
  if (await panel.count()) {
    if ((await cSelection(f)).active) {
      await panelAction(f, "cooking", "stop", i);
    }
    await panelAction(f, "cooking", "clear", i);
  }
  assert.equal(await panel.count(), 0);
}
async function freshCooking(page, i) {
  const f = await route(page, "cooking", "catalogue");
  await clearCooking(f, i);
  await Groups.reset(f, "filters");
  await paint(f);
  return f;
}
function cookingNative(i, id) {
  for (const item of facts[i.profile].cooking.items) {
    const variant = item.variants.find((value) => value.id === id);
    if (variant) {
      return {
        item,
        variant,
      };
    }
  }
  throw Error("Missing actual native cooking variant " + id);
}
async function cookingRow(f, i, id) {
  const { item, variant } = cookingNative(i, id);
  await f.locator("#cooking-search").fill(variant.name || item.name);
  await paint(f);
  const record = await f.evaluate((id) => {
    const c = GuidePage.current();
    const rows = GuidePage.application().project(
      c.preferences,
      c.conditions,
    ).rows;
    const index = rows.findIndex((row) => row.variant.id === id);
    if (index < 0) {
      throw Error("Current native cooking variant missing " + id);
    }
    return {
      id: rows[index].id,
      index,
    };
  }, id);
  await pageAt(f, cTable(f), record.index);
  const row = cTable(f).locator("tbody tr" + attr("data-variant-id", id));
  assert.equal(await row.count(), 1);
  return row;
}
async function addCooking(f, i, id) {
  const row = await cookingRow(f, i, id);
  const button = row.locator(attr("data-cooking-compare-toggle", id));
  assert.equal(await button.getAttribute("aria-pressed"), "false");
  await press(button);
  await paint(f);
}
async function removeChoice(f, domain, id, i) {
  await press(
    f.locator(
      "#" +
        domain +
        "-comparison " +
        attr("data-guide-comparison-action", "remove") +
        attr("data-guide-comparison-id", id),
    ),
  );
  await paint(f);
}
async function shot(page, i, topic) {
  if (
    i.protocol !== "file" ||
    (topic === "member-duration" && i.profile !== "vanilla") ||
    (topic === "combat-comparison" && i.profile !== "modded")
  ) {
    return;
  }
  const filename = path.join(
    visual,
    [i.profile, i.presentation, topic].join("-") + ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visuals.push({
    ...i,
    topic,
    path: filename,
  });
}
async function panelGeometry(f, domain, i) {
  const panel = f.locator("#" + domain + "-comparison");
  const geometry = await panel.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      role: node.getAttribute("role"),
      padding: [
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ].map(parseFloat),
      left: r.left,
      right: r.right,
      width: r.width,
      controls: [...node.querySelectorAll("button,input")]
        .filter((node) => node.checkVisibility())
        .map((node) => {
          const r = node.getBoundingClientRect();
          return {
            id: node.id || node.dataset.guideComparisonAction,
            width: r.width,
            height: r.height,
          };
        }),
      viewport: innerWidth,
      page: document.documentElement.scrollWidth,
    };
  });
  assert.equal(geometry.role, "region");
  assert.deepEqual(
    geometry.padding,
    [12, 16, 12, 16],
    "Shared panel padding survives the page-section rules on the actual embedded artifact",
  );
  assert(
    geometry.left >= 0 &&
      geometry.right <= geometry.viewport + 1 &&
      geometry.page <= geometry.viewport + 1,
    "Comparison panel does not cause document overflow",
  );
  return geometry;
}
async function cookingLazy(page, i) {
  const f = await freshCooking(page, i);
  assert.equal(
    await f
      .locator(
        "#cooking-comparison,#cooking-comparison-start,#cooking-comparison-items",
      )
      .count(),
    0,
    "An empty selection creates no comparison panel or controls",
  );
  const before = await preferences(f);
  assert.equal(before.schemaVersion, 8);
  assert.equal(
    await f.evaluate(() => GuidePage.storageKey),
    "stardew-guide-cooking-v8:" + i.profile,
  );
  const headers = await cTable(f)
    .locator("thead th")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId));
  assert.deepEqual(headers.slice(0, 2), ["comparison", "name"]);
  assert(
    await cTable(f)
      .locator("th[data-column-id=comparison] .sort-button")
      .isDisabled(),
    "The fixed action column has no enabled sort action",
  );
  assert.equal(
    await cTable(f)
      .locator("th[data-column-id=comparison]")
      .getAttribute("aria-sort"),
    null,
  );
  const settings = await openSettings(f, cTable(f));
  assert(
    await settings.panel
      .locator("[data-guide-column-visible=comparison]")
      .isChecked(),
  );
  assert(
    await settings.panel
      .locator("[data-guide-column-visible=comparison]")
      .isDisabled(),
    "The action column cannot be hidden",
  );
  await closeSettings(settings);
  await addCooking(f, i, cookingVariants[0]);
  assert.equal(await f.locator("#cooking-comparison").count(), 1);
  assert(await f.locator("#cooking-comparison-start").isDisabled());
  sameIds((await cSelection(f)).selectedIds, [cookingVariants[0]]);
  await removeChoice(f, "cooking", cookingVariants[0], i);
  assert.equal(
    await f.locator("#cooking-comparison").count(),
    0,
    "Removing the last candidate destroys the panel",
  );
  for (const id of cookingVariants.slice(0, 4)) {
    await addCooking(f, i, id);
  }
  sameIds((await cSelection(f)).selectedIds, cookingVariants.slice(0, 4));
  const fifth = await cookingRow(f, i, cookingVariants[4]);
  assert(
    await fifth.locator("[data-cooking-compare-toggle]").isDisabled(),
    "A fifth unselected variant cannot be added",
  );
  await panelAction(f, "cooking", "start", i);
  const geometry = await panelGeometry(f, "cooking", i);
  await shot(page, i, "cooking-comparison");
  await panelAction(f, "cooking", "stop", i);
  const chosen = await cookingRow(f, i, cookingVariants[0]);
  assert(!(await chosen.locator("[data-cooking-compare-toggle]").isDisabled()));
  await press(chosen.locator("[data-cooking-compare-toggle]"));
  assert.equal((await cSelection(f)).selectedIds.length, 3);
  await addCooking(f, i, cookingVariants[0]);
  assert.equal(new Set((await cSelection(f)).selectedIds).size, 4);
  await panelAction(f, "cooking", "clear", i);
  assert.equal(await f.locator("#cooking-comparison").count(), 0);
  await addCooking(f, i, cookingVariants[0]);
  assert.equal(
    await f.locator("#cooking-comparison").getAttribute("role"),
    "region",
  );
  await removeChoice(f, "cooking", cookingVariants[0], i);
  assert.equal(await f.locator("#cooking-comparison").count(), 0);
  return {
    geometry,
    clearAndRemount: true,
    initialNoDOM: true,
    firstAddMounts: true,
    lastRemoveAndClearDestroy: true,
    qualityIdentity: cookingVariants.slice(0, 2),
    limit: 4,
    fifthDisabled: true,
    fixedColumns: headers.slice(0, 2),
    noDuplicateSelection: true,
  };
}
async function cookingActive(page, i) {
  const f = await freshCooking(page, i);
  await resetSettings(f, cTable(f));
  for (const id of cookingVariants.slice(0, 2)) {
    await addCooking(f, i, id);
  }
  await f
    .locator("#cooking-search")
    .fill("__comparison_has_no_ordinary_match__");
  await paint(f);
  assert.equal(await cTable(f).locator("tbody tr").count(), 0);
  const before = await preferences(f);
  const saved = await disk(f);
  await panelAction(f, "cooking", "start", i);
  sameIds(
    await cTable(f)
      .locator("tbody tr")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.variantId)),
    cookingVariants.slice(0, 2),
  );
  assert(
    (
      await f
        .locator("[data-guide-table-result=cooking-catalogue-table]")
        .textContent()
    ).includes("共 2 条"),
  );
  assert.equal(
    await f
      .locator("[data-guide-table-settings=cooking-catalogue-table]")
      .count(),
    1,
  );
  assert(
    await f
      .locator("[data-guide-table-pagination=cooking-catalogue-table]")
      .isHidden(),
  );
  assert.deepEqual(await preferences(f), before);
  assert.equal(await disk(f), saved);
  await press(f.locator("#cooking-comparison-highlight"));
  const selection = await cSelection(f);
  assert(selection.active && selection.highlightDifferences);
  assert(
    selection.differingColumnIds.includes("ordinaryDuration") &&
      selection.differingColumnIds.includes("attr:FishingLevel"),
    "Normal/gold native variants differ in duration and fishing level",
  );
  for (const row of await cTable(f).locator("tbody tr").all()) {
    const id = await row.getAttribute("data-variant-id");
    const native = cookingNative(i, id);
    const buff = native.variant.buffs.find((buff) => buff.id === "food");
    assert.equal(
      Number(
        await row
          .locator('[data-column-id="attr:FishingLevel"]')
          .getAttribute("data-sort-value"),
      ),
      buff.attributes.FishingLevel,
    );
    assert.equal(
      Number(
        await row
          .locator("[data-column-id=ordinaryDuration]")
          .getAttribute("data-sort-value"),
      ),
      buff.duration.milliseconds,
    );
    sameIds(
      await row
        .locator("[data-cooking-different=true]")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId)),
      selection.differingColumnIds,
    );
  }
  const geometry = await panelGeometry(f, "cooking", i);
  await shot(page, i, "cooking-comparison");
  const header = cTable(f).locator("th[data-column-id=ordinaryDuration]");
  await press(header.locator(".sort-button"));
  const values = await cTable(f)
    .locator("tbody tr td[data-column-id=ordinaryDuration]")
    .evaluateAll((nodes) =>
      nodes.map((node) => Number(node.dataset.sortValue)),
    );
  assert(values[0] >= values[1]);
  await moveColumn(f, cTable(f), "price", {
    direction: "down",
  });
  const setting = await openSettings(f, cTable(f));
  const notes = setting.panel.locator("[data-guide-column-visible=notes]");
  await press(notes);
  await closeSettings(setting);
  const afterSettings = await preferences(f);
  const row = cTable(f).locator("tbody tr").first();
  const variantId = await row.getAttribute("data-variant-id");
  await press(row.locator(".cooking-item-button"));
  await Item.ready(f, await row.getAttribute("data-item-id"), variantId);
  assert.equal(await Item.modal(f).getAttribute("data-variant-id"), variantId);
  assert.equal(await Item.modal(f).locator("[data-item-variant]").count(), 0);
  await Item.close(f);
  sameIds((await cSelection(f)).selectedIds, cookingVariants.slice(0, 2));
  await panelAction(f, "cooking", "stop", i);
  assert.equal(
    await cTable(f).locator("tbody tr").count(),
    0,
    "Returning to all restores the nonmatching ordinary filter",
  );
  assert.deepEqual(await preferences(f), afterSettings);
  await panelAction(f, "cooking", "clear", i);
  await f.locator("#cooking-search").fill("");
  await paint(f);
  assert((await cTable(f).locator("tbody tr").count()) <= 40);
  return {
    ordinaryFiltersBypassedAndRestored: true,
    comparisonDoesNotPersist: true,
    nativeRawDifferenceColumns: selection.differingColumnIds,
    sortAndImmediateColumnsRetained: true,
    detailVariantId: variantId,
    geometry,
  };
}
async function cookingSession(page, i) {
  let f = await freshCooking(page, i);
  for (const id of cookingVariants.slice(0, 2)) {
    await addCooking(f, i, id);
  }
  await panelAction(f, "cooking", "start", i);
  await route(page, "cooking", "pairing");
  assert.equal((await cSelection(f)).active, false);
  sameIds((await cSelection(f)).selectedIds, cookingVariants.slice(0, 2));
  f = await route(page, "cooking", "catalogue");
  assert(await f.locator("#cooking-comparison").isVisible());
  await panelAction(f, "cooking", "start", i);
  await route(page, "combat", "equipment", "melee");
  assert.equal((await cSelection(f)).active, false);
  sameIds((await cSelection(f)).selectedIds, cookingVariants.slice(0, 2));
  f = await route(page, "cooking", "catalogue");
  const before = await preferences(f);
  const saved = await disk(f);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  f = await route(page, "cooking", "catalogue");
  assert.deepEqual(await preferences(f), before);
  assert.equal(await disk(f), saved);
  assert.equal((await cSelection(f)).selectedIds.length, 0);
  assert.equal(
    await f.locator("#cooking-comparison").count(),
    0,
    "A fresh page has no persisted comparison candidates or mounted panel",
  );
  return {
    leaveCatalogueStops: true,
    deactivateStops: true,
    sessionCandidatesRetainedAcrossNavigation: true,
    reloadClearsCandidatesKeepsPreferences: true,
  };
}
const durationText = (milliseconds) => {
  const seconds = Math.floor(milliseconds / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
};
async function memberDuration(page, i) {
  const f = await route(page, "cooking", "pairing");
  await Groups.reset(f, "filters");
  const picker = await Targets.targetDraft(f, ["FishingLevel", "Speed"], {
    FishingLevel: 5,
    Speed: 2,
  });
  await Targets.applyTarget(f, picker);
  await readyQuery(f);
  const chosen = await f.evaluate(() => {
    const c = GuidePage.current();
    const rows = GuidePage.application().combinations(
      c.preferences,
      c.conditions,
    ).rows;
    const index = rows.findIndex(
      (row) =>
        row.sourceSteps.length === 2 &&
        ["(O)242|quality:0", "(O)253|quality:0"].every((id) =>
          row.sourceSteps.some((step) => step.variantId === id),
        ),
    );
    if (index < 0) {
      throw Error("Required native two-duration combination missing");
    }
    return {
      id: rows[index].id,
      index,
      steps: rows[index].sourceSteps,
    };
  });
  const table = f.locator("#cooking-pairingCandidates-table");
  await pageAt(f, table, chosen.index);
  await press(
    table.locator(
      "tbody tr" + attr("data-record-id", chosen.id) + " .cooking-item-button",
    ),
  );
  const modal = f.locator("#cooking-detail-dialog");
  await modal.waitFor({
    state: "visible",
  });
  assert.deepEqual(
    await modal.locator("[data-combination-variant-id]").evaluateAll((nodes) =>
      nodes.map((node) => ({
        itemId: node.dataset.combinationItemId,
        variantId: node.dataset.combinationVariantId,
      })),
    ),
    chosen.steps,
  );
  const members = [];
  for (const step of chosen.steps) {
    const native = cookingNative(i, step.variantId);
    const buff = native.variant.buffs.find(
      (buff) => buff.id === "food" || buff.id === "drink",
    );
    const text = durationText(buff.duration.milliseconds);
    const block = modal.locator(
      attr("data-combination-variant-id", step.variantId),
    );
    assert.equal(await block.locator("[data-combination-duration]").count(), 1);
    assert(
      (
        await block.locator("[data-combination-duration]").textContent()
      ).includes(text),
    );
    assert.equal(
      (await modal.locator("#cooking-detail-body").textContent()).split(text)
        .length - 1,
      1,
      "A member duration is not repeated in the bottom notes",
    );
    assert.equal(await block.locator("[data-exclude-variant-id]").count(), 1);
    assert.equal(await block.locator("[data-cooking-open-item-id]").count(), 1);
    members.push({
      ...step,
      milliseconds: buff.duration.milliseconds,
      display: text,
    });
  }
  assert.equal(
    await modal
      .locator("#cooking-detail-body > [data-combination-duration]")
      .count(),
    0,
  );
  await shot(page, i, "member-duration");
  const firstMember = chosen.steps[0];
  await press(
    modal
      .locator("[data-combination-variant-id]")
      .first()
      .locator("[data-cooking-open-item-id]"),
  );
  await Item.ready(f, firstMember.itemId, firstMember.variantId);
  assert.equal(await modal.evaluate((node) => node.open), false);
  await Item.close(f);
  await modal.waitFor({
    state: "visible",
  });
  assert.equal(await modal.locator("[data-combination-duration]").count(), 2);
  await press(modal.locator("#cooking-detail-close"));
  const specialPicker = await Targets.targetDraft(
    f,
    ["MiningLevel", "LuckLevel"],
    {
      MiningLevel: 1,
      LuckLevel: 1,
    },
  );
  await Targets.applyTarget(f, specialPicker);
  await readyQuery(f);
  const extra = await f.evaluate(() => {
    const c = GuidePage.current();
    const rows = GuidePage.application().combinations(
      c.preferences,
      c.conditions,
    ).rows;
    const index = rows.findIndex(
      (row) =>
        row.sourceSteps.length === 2 &&
        ["(O)921|quality:0", "(O)903|quality:0"].every((id) =>
          row.sourceSteps.some((step) => step.variantId === id),
        ),
    );
    if (index < 0) {
      throw Error("Required native special/action combination missing");
    }
    return {
      id: rows[index].id,
      index,
    };
  });
  await pageAt(f, table, extra.index);
  await press(
    table.locator(
      "tbody tr" + attr("data-record-id", extra.id) + " .cooking-item-button",
    ),
  );
  const ravioli = modal.locator(
    attr("data-combination-variant-id", "(O)921|quality:0"),
  );
  const ginger = modal.locator(
    attr("data-combination-variant-id", "(O)903|quality:0"),
  );
  const special = cookingNative(i, "(O)921|quality:0").variant.buffs.find(
    (buff) => buff.id === "28",
  );
  const actions = cookingNative(i, "(O)903|quality:0").variant.actions;
  assert((await ravioli.textContent()).includes(special.label));
  assert(
    (await ravioli.textContent()).includes(
      durationText(special.duration.milliseconds),
    ),
  );
  assert.equal(
    (await modal.locator("#cooking-detail-body").textContent()).split(
      durationText(special.duration.milliseconds),
    ).length - 1,
    1,
    "Special-effect duration remains in its member without a repeated bottom note",
  );
  for (const action of actions) {
    assert((await ginger.textContent()).includes(action.label));
    assert.equal(
      (await modal.locator("#cooking-detail-body").textContent()).split(
        action.label,
      ).length - 1,
      1,
      "The actual consumption action appears once in its corresponding member",
    );
  }
  await press(modal.locator("#cooking-detail-close"));
  return {
    members,
    consumptionOrderRetained: true,
    noBottomDuplicate: true,
    nestedDetailBack: true,
    specialEffect: {
      variantId: "(O)921|quality:0",
      buffId: "28",
      milliseconds: special.duration.milliseconds,
    },
    consumptionActions: {
      variantId: "(O)903|quality:0",
      ids: actions.map((action) => action.id),
      withinMember: true,
    },
  };
}
function combatNative(i, category) {
  const result = [];
  for (const record of facts[i.profile].combat.equipment) {
    if (
      record.categoryId === category &&
      !result.some((value) => value.itemId === record.itemId)
    ) {
      result.push(record);
    }
  }
  return result;
}
async function combatRow(f, i, category, id) {
  const record = combatNative(i, category).find(
    (record) => record.itemId === id,
  );
  assert(record);
  await f.locator("#combat-search").fill(record.name);
  await paint(f);
  const target = await f.evaluate(
    ({ category, id }) => {
      const c = GuidePage.current();
      const rows = GuidePage.application().query({
        role: "equipment",
        category,
        preferences: c.preferences,
      }).rows;
      const index = rows.findIndex((row) => row.entityId === id);
      if (index < 0) {
        throw Error("Required current native equipment missing " + id);
      }
      return {
        index,
        id: rows[index].id,
      };
    },
    {
      category,
      id,
    },
  );
  await pageAt(f, bTable(f), target.index);
  return bTable(f).locator("tbody tr" + attr("data-entity-id", id));
}
async function addCombat(f, i, category, id) {
  const row = await combatRow(f, i, category, id);
  const button = row.locator(attr("data-combat-compare-toggle", id));
  assert.equal(await button.getAttribute("aria-pressed"), "false");
  await press(button);
  await paint(f);
}
async function clearCombat(f, i, category = "melee") {
  if (await f.locator("#combat-comparison").count()) {
    if ((await bSelection(f, category)).active) {
      await panelAction(f, "combat", "stop", i);
    }
    await panelAction(f, "combat", "clear", i);
  }
  assert.equal(await f.locator("#combat-comparison").count(), 0);
}
async function combatShared(page, i) {
  let f = await route(page, "combat", "equipment", "melee");
  const categories = await f.evaluate(() =>
    GuidePage.navigation()
      .roles.find((role) => role.id === "equipment")
      .categories.map((row) => row.id),
  );
  for (const category of categories) {
    f = await route(page, "combat", "equipment", category);
    assert.equal((await bSelection(f, category)).selectedIds.length, 0);
    assert.equal(
      await f.locator("#combat-comparison,#combat-comparison-start").count(),
      0,
      "Every empty equipment category has no comparison DOM",
    );
  }
  f = await route(page, "combat", "equipment", "melee");
  const ids = combatNative(i, "melee")
    .slice(0, 2)
    .map((record) => record.itemId);
  for (const id of ids) {
    await addCombat(f, i, "melee", id);
  }
  await f.locator("#combat-search").fill("__no_equipment_comparison_match__");
  await paint(f);
  assert.equal(await bTable(f).locator("tbody tr").count(), 0);
  const before = await preferences(f);
  const saved = await disk(f);
  await panelAction(f, "combat", "start", i);
  sameIds(
    await bTable(f)
      .locator("tbody tr")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.entityId)),
    ids,
  );
  assert.deepEqual(await preferences(f), before);
  assert.equal(await disk(f), saved);
  await press(f.locator("#combat-comparison-highlight"));
  const selected = await bSelection(f);
  assert(selected.differingColumnIds.length);
  for (const row of await bTable(f).locator("tbody tr").all()) {
    sameIds(
      await row
        .locator("[data-combat-different=true]")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId)),
      selected.differingColumnIds,
    );
  }
  const geometry = await panelGeometry(f, "combat", i);
  await shot(page, i, "combat-comparison");
  await panelAction(f, "combat", "stop", i);
  assert.equal(await bTable(f).locator("tbody tr").count(), 0);
  assert.deepEqual(await preferences(f), before);
  await panelAction(f, "combat", "clear", i);
  await f.locator("#combat-search").fill("");
  await addCombat(f, i, "melee", ids[0]);
  const other = categories.find(
    (category) => category !== "melee" && combatNative(i, category).length,
  );
  assert(other);
  f = await route(page, "combat", "equipment", other);
  assert.equal(await f.locator("#combat-comparison").count(), 0);
  const otherId = combatNative(i, other)[0].itemId;
  await addCombat(f, i, other, otherId);
  f = await route(page, "combat", "equipment", "melee");
  sameIds((await bSelection(f)).selectedIds, [ids[0]]);
  assert(await f.locator("#combat-comparison").isVisible());
  await clearCombat(f, i);
  f = await route(page, "combat", "equipment", other);
  sameIds((await bSelection(f, other)).selectedIds, [otherId]);
  await clearCombat(f, i, other);
  return {
    categoriesChecked: categories,
    nativeIds: ids,
    sharedLazyPanel: true,
    filtersBypassedAndRestored: true,
    preferencesAndStorageUnchanged: true,
    differences: selected.differingColumnIds,
    categoryIsolation: {
      other,
      otherId,
    },
    geometry,
  };
}
async function combatLifecycle(page, i) {
  let f = await route(page, "combat", "equipment", "melee");
  await clearCombat(f, i);
  const ids = combatNative(i, "melee")
    .slice(0, 5)
    .map((record) => record.itemId);
  assert.equal(ids.length, 5);
  for (const id of ids.slice(0, 4)) {
    await addCombat(f, i, "melee", id);
  }
  const fifth = await combatRow(f, i, "melee", ids[4]);
  assert(await fifth.locator("[data-combat-compare-toggle]").isDisabled());
  await panelAction(f, "combat", "start", i);
  for (const id of ids.slice(1, 4)) {
    await removeChoice(f, "combat", id, i);
  }
  assert.equal((await bSelection(f)).active, false);
  sameIds((await bSelection(f)).selectedIds, [ids[0]]);
  await removeChoice(f, "combat", ids[0], i);
  assert.equal(await f.locator("#combat-comparison").count(), 0);
  for (const id of ids.slice(0, 2)) {
    await addCombat(f, i, "melee", id);
  }
  await panelAction(f, "combat", "start", i);
  await route(page, "cooking", "catalogue");
  assert.equal((await bSelection(f)).active, false);
  sameIds((await bSelection(f)).selectedIds, ids.slice(0, 2));
  f = await route(page, "combat", "equipment", "melee");
  assert(await f.locator("#combat-comparison").isVisible());
  const before = await preferences(f);
  const saved = await disk(f);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  f = await route(page, "combat", "equipment", "melee");
  assert.deepEqual(await preferences(f), before);
  assert.equal(await disk(f), saved);
  assert.equal((await bSelection(f)).selectedIds.length, 0);
  assert.equal(await f.locator("#combat-comparison").count(), 0);
  await addCombat(f, i, "melee", ids[0]);
  const cooking = await freshCooking(page, i);
  await addCooking(cooking, i, cookingVariants[0]);
  const disposed = [];
  for (const [domain, frame] of [
    ["combat", f],
    ["cooking", cooking],
  ]) {
    const result = await frame.evaluate((domain) => {
      const key = GuidePage.storageKey;
      const saved = localStorage.getItem(key);
      GuidePage.dispose();
      let rejected = false;
      try {
        GuidePage.application().comparison(
          ...(domain === "combat" ? ["melee"] : []),
        );
      } catch {
        rejected = true;
      }
      return {
        disposed: GuidePage.isDisposed(),
        active: GuidePage.isActive(),
        panel: document.getElementById(domain + "-comparison") !== null,
        storageUnchanged: localStorage.getItem(key) === saved,
        rejected,
      };
    }, domain);
    assert.deepEqual(result, {
      disposed: true,
      active: false,
      panel: false,
      storageUnchanged: true,
      rejected: true,
    });
    disposed.push({
      domain,
      ...result,
    });
  }
  return {
    limit: 4,
    fifthDisabled: true,
    removeToOneStops: true,
    lastRemovalDestroys: true,
    deactivateStopsKeepsCandidates: true,
    reloadClearsSessionKeepsPreferences: true,
    disposed,
  };
}
const cases = [
  ["cooking-lazy-native-selection", cookingLazy],
  ["cooking-active-differences-columns", cookingActive],
  ["cooking-session-and-reload", cookingSession],
  ["pairing-member-durations", memberDuration],
  ["combat-shared-panel-and-categories", combatShared],
  ["combat-limits-and-disposal", combatLifecycle],
];
if (selection.cases) {
  assert(
    selection.cases.length &&
      new Set(selection.cases).size === selection.cases.length &&
      selection.cases.every((id) => cases.some(([known]) => known === id)),
  );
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
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const i = {
            protocol,
            profile,
            presentation,
          };
          const context = await browser.newContext({
            viewport: report.environment.viewports[presentation],
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            ({ profile, packs }) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: profile === "vanilla" ? [] : packs,
                  }),
                );
              }
            },
            {
              profile,
              packs,
            },
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (error) =>
            report.errors.push({
              ...i,
              type: "page",
              message: error.message,
            }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.errors.push({
                ...i,
                type: "console",
                message: message.text(),
              });
            }
          });
          page.on("requestfailed", (request) =>
            report.errors.push({
              ...i,
              type: "request",
              message: request.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/cooking/catalogue",
              {
                waitUntil: "domcontentloaded",
                timeout: 120000,
              },
            );
            for (const [id, action] of cases) {
              if (!selection.cases || selection.cases.includes(id)) {
                try {
                  report.checks.push({
                    ...i,
                    id,
                    status: "passed",
                    evidence: await action(page, i),
                  });
                } catch (error) {
                  report.checks.push({
                    ...i,
                    id,
                    status: "failed",
                    error: error.stack,
                  });
                  save();
                  throw error;
                }
                save();
                console.log(
                  JSON.stringify({
                    ...i,
                    id,
                    status: report.checks.at(-1).status,
                  }),
                );
              }
            }
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    report.checks.length ===
      selection.profiles.length *
        selection.protocols.length *
        selection.presentations.length *
        (selection.cases?.length || cases.length) &&
    report.checks.every((row) => row.status === "passed");
  report.status = report.passed ? "passed" : "failed";
  report.counts = {
    accepted: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    errors: report.errors.length,
  };
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      checks: report.checks.length,
      errors: report.errors.length,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.passed = false;
  report.status = "failed";
  report.finishedAt = new Date().toISOString();
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  save();
  console.error(error);
  process.exitCode = 1;
});
