/* Same-batch actual Chrome acceptance. No source overlay or game execution. */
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
  moveColumn,
} = require("../helpers/table-settings.cjs");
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
      "resume",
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
const ANVIL = "StardewValley.Object.OutputAnvil";
const caseIds = [
  "summary-cost-and-eligibility",
  "grouped-parameters-and-appearance",
  "search-history-current-settings",
  "income-reset-navigation",
  "category-target-scope",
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
  batch: "reforge-interactions-2026-10-31",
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
    "Explicit selected cases x both environments x file/HTTP x PC. " +
    "Actual candidate and native facts, no source " +
    "overlay. Income groups default closed on every detail entry, with no " +
    "auto-expansion or retained income disclosure state; literal " +
    "highlighting and result priority remain. Target-kind options are " +
    "derived from current forging category facts, independent of other " +
    "filters. Current preferences invalid cross-category values " +
    "normalize, while legal choices persist. Runtime errors and layout are " +
    "recorded separately from source simulations and performance",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const table = (frame) => frame.locator("#combat-forging-reforge-table");
const rows = (frame) => table(frame).locator("tbody tr");
const rowFor = (frame, id) =>
  table(frame).locator("tr" + attr("data-reforge-item-id", id));
const info = (frame, id) =>
  frame.locator("#combat-detail-body " + attr("data-combat-reforge-item", id));
const operation = (profile) =>
  truth[profile].operations.find((row) => row.id === ANVIL);
const targets = (profile) => operation(profile).reforge.targets;
const item = (profile, id) => truth[profile].items.find((row) => row.id === id);
const supported = (target) =>
  ["eligible", "conditional"].includes(target.status);
const formatProbability = (p) =>
  p === null
    ? "尚未核实"
    : new Intl.NumberFormat("zh-CN", {
        maximumFractionDigits: 1,
      }).format(p * 100) + "%";
const prior = args.resume
  ? JSON.parse(fs.readFileSync(path.resolve(args.resume), "utf8"))
  : null;
if (prior) {
  assert.deepEqual(prior.artifact, report.artifact);
  report.errors = prior.errors || [];
  report.checks = prior.checks.filter((check) => check.status === "passed");
  report.visuals = prior.visuals || [];
  report.executionHistory = prior.executionHistory || prior.checks;
  report.interruptions = prior.interruptions || [];
} else {
  report.executionHistory = [];
  report.interruptions = [];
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
async function route(page, role = "forging", category = "reforge") {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + "/" + category,
  );
  return settle(page, role, category);
}
async function verifyItem(frame, id, name) {
  const modal = await Item.ready(frame, id);
  assert.equal(
    await modal.locator("#item-detail-title").textContent(),
    name + " · 物品详情",
  );
  return modal;
}
async function entityRoute(page, id) {
  await route(page, "equipment", "trinkets");
  const hash = await page.evaluate(
    (id) =>
      GuidePageContext.entityHash({
        kind: "combat-item",
        id,
      }),
    id,
  );
  await page.evaluate((value) => (location.hash = value), hash);
  const frame = await settle(page, "equipment", "trinkets");
  await Item.ready(frame, id);
  return frame;
}
async function close(frame) {
  await press(frame.locator("#combat-detail-close"));
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "hidden",
  });
}
async function filters(frame, callback, { cancel = false } = {}) {
  let owner = frame;
  await callback(owner);
  await paint(frame);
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
async function shot(page, frame, identity, label, focus = null) {
  if (identity.protocol !== "http" || identity.profile !== "modded") {
    return;
  }
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate(() => scrollTo(0, 0));
  if (focus) {
    await focus.evaluate((node) => {
      const dialog = node.closest("dialog");
      if (dialog && node.hasAttribute("data-combat-reforge-item")) {
        window.GuideDialogChrome.scroller(dialog).scrollTop = 0;
        for (const scroll of node.querySelectorAll(".scroll")) {
          scroll.scrollTop = 0;
          scroll.scrollLeft = 0;
        }
      } else {
        node.scrollIntoView({
          block: "start",
          inline: "nearest",
        });
        if (dialog) {
          const scroller = window.GuideDialogChrome.scroller(dialog);
          const header = scroller.querySelector(":scope > header");
          scroller.scrollTop -= header.getBoundingClientRect().height + 12;
        }
      }
    });
  }
  await page.waitForTimeout(700);
  await paint(frame);
  const file = path.join(
    visual,
    identity.presentation + "-" + identity.caseId + "-" + label + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals = report.visuals.filter((entry) => entry.path !== file);
  report.visuals.push({
    ...identity,
    label,
    path: file,
    inspection: "pending",
  });
  save();
}
async function showColumn(frame, target, id) {
  const header = target.locator("thead th" + attr("data-column-id", id));
  assert.equal(await header.count(), 1);
  if (await header.evaluate((node) => node.hidden)) {
    const settings = await openSettings(frame, target);
    const control = settings.panel.locator(
      attr("data-guide-column-visible", id),
    );
    assert(!(await control.isChecked()));
    await press(control);
    await closeSettings(settings);
  }
  await header.waitFor({
    state: "visible",
    timeout: 5000,
  });
  await paint(frame);
  return header;
}
async function openReforge(frame, target) {
  await showColumn(frame, table(frame), "results");
  const row = rowFor(frame, target.itemId);
  const button = row.locator("[data-combat-reforge-open]");
  await press(button);
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "visible",
  });
  await info(frame, target.itemId).waitFor({
    state: "visible",
  });
  assert.equal(await frame.locator("dialog[open]").count(), 1);
  return info(frame, target.itemId);
}
async function assertRows(frame, expected) {
  assert.deepEqual(
    new Set(
      await rows(frame).evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.reforgeItemId),
      ),
    ),
    new Set(expected),
  );
  assert.equal(await rows(frame).count(), expected.length);
  for (const id of expected) {
    assert.equal(
      await rowFor(frame, id).getAttribute("data-record-id"),
      JSON.stringify(["trinket-reforge", ANVIL, id]),
    );
  }
}
async function expandGroups(frame, target) {
  const host = info(frame, target.itemId);
  for (const group of target.groups) {
    const disclosure = host.locator(
      "details" + attr("data-combat-reforge-group-details", group.id),
    );
    assert.equal(await disclosure.count(), 1);
    if (!(await disclosure.evaluate((node) => node.open))) {
      await press(
        host.locator(
          "button" + attr("data-combat-reforge-group-toggle", group.id),
        ),
      );
    }
  }
  await paint(frame);
}
async function assertGroupGeometry(frame, host, { expanded = false } = {}) {
  const target = host.locator(
    'table[data-combat-relation-table="trinket-reforge-groups"]',
  );
  assert.equal(await target.count(), 1);
  const viewport = await frame.evaluate(() => ({
    width: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert(
    viewport.document <= viewport.width + 1 &&
      viewport.body <= viewport.width + 1,
    "Relation scroll stays inside desktop body",
  );
  const geometry = await target.evaluate((table) => {
    const scroll = table.parentElement;
    const bounds = scroll.getBoundingClientRect();
    return {
      clientWidth: scroll.clientWidth,
      scrollWidth: scroll.scrollWidth,
      headers: [...table.tHead.rows[0].cells].map((cell) => ({
        text: cell.textContent,
        left: cell.getBoundingClientRect().left,
        right: cell.getBoundingClientRect().right,
      })),
      left: bounds.left,
      right: bounds.right,
    };
  });
  assert.equal(geometry.headers.length, 3);
  assert.equal(
    await target.locator("table").count(),
    0,
    "Income overview owns no nested result table",
  );
  assert.equal(
    await target.locator("colgroup > col").count(),
    3,
    "Income overview owns exactly its three semantic columns",
  );
  assert(
    geometry.scrollWidth <= geometry.clientWidth + 1,
    "PC concise income groups do not require horizontal scrolling " +
      JSON.stringify(geometry),
  );
  assert(
    geometry.headers.every(
      (cell) =>
        cell.left >= geometry.left - 1 && cell.right <= geometry.right + 1,
    ),
    "PC all three headers are in the dialog viewport",
  );
  for (const row of await target
    .locator(":scope > tbody > tr[data-combat-reforge-group]")
    .all()) {
    assert(
      await row
        .locator(":scope > td")
        .last()
        .evaluate((node) => {
          const box = node.getBoundingClientRect();
          const scroll = node
            .closest("table")
            .parentElement.getBoundingClientRect();
          return box.left >= scroll.left - 1 && box.right <= scroll.right + 1;
        }),
      "Every income probability cell is visible",
    );
  }
  return {
    expanded,
    pcThreeColumnsVisible: true,
    outerClientWidth: geometry.clientWidth,
    outerScrollWidth: geometry.scrollWidth,
  };
}
async function assertDetail(frame, target, profile, { expanded = false } = {}) {
  const host = info(frame, target.itemId);
  const op = operation(profile);
  const text = await host.textContent();
  assert.deepEqual(
    await frame
      .locator("[data-combat-reforge-item]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatReforgeItem),
      ),
    [target.itemId],
  );
  if (target.status === "ineligible") {
    assert.equal(await host.locator("dd").first().textContent(), "不可重铸");
    assert(!text.includes(target.reasonText));
  }
  for (const part of [
    target.status === "ineligible" ? "" : target.reasonText,
    target.conditionText,
    target.changesText,
    target.summaryText,
    target.noteText,
  ].filter(Boolean)) {
    assert(
      text.includes(part),
      "Explicit target text " + target.itemId + " " + part,
    );
  }
  assert.equal(
    await host.locator("[data-combat-reforge-outcome]").count(),
    target.outcomes.length,
  );
  assert.deepEqual(
    new Set(
      await host
        .locator("[data-combat-reforge-outcome]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.combatReforgeOutcome),
        ),
    ),
    new Set(target.outcomes.map((row) => row.id)),
  );
  if (supported(target)) {
    assert(text.includes(op.stageText));
    assert(text.includes(op.retentionText));
    for (const facility of op.facilities) {
      for (const part of [facility.name, facility.conditionText].filter(
        Boolean,
      )) {
        assert(text.includes(part));
      }
    }
    for (const input of op.inputs) {
      assert.equal(input.itemId, "(O)337");
      assert.equal(input.quantity, 3);
      const link = host.locator(attr("data-combat-entity-id", input.itemId));
      assert.equal(await link.count(), 1);
      assert((await link.locator("xpath=..").textContent()).includes("3"));
    }
  } else {
    assert(!text.includes(op.stageText));
    assert(!text.includes(op.retentionText));
    assert.equal(
      await host.locator(attr("data-combat-entity-id", "(O)337")).count(),
      0,
    );
    assert.equal(
      await host.locator("[data-combat-reforge-outcome]").count(),
      0,
    );
  }
  for (const group of target.groups) {
    const groupRow = host.locator(
      "tr" + attr("data-combat-reforge-group", group.id),
    );
    const disclosure = host.locator(
      "details" + attr("data-combat-reforge-group-details", group.id),
    );
    assert.equal(await groupRow.count(), 1);
    assert((await groupRow.textContent()).includes(group.conditionText));
    assert.equal(
      await disclosure.locator("[data-combat-reforge-outcome]").count(),
      group.outcomeIds.length,
    );
    const probabilities = target.outcomes
      .filter((outcome) => group.outcomeIds.includes(outcome.id))
      .map((outcome) => outcome.probability);
    if (probabilities.every((value) => value === probabilities[0])) {
      assert.equal(
        await groupRow.locator(":scope > td").nth(2).textContent(),
        "各 " + formatProbability(probabilities[0]),
      );
    }
    if (expanded) {
      assert.equal(await disclosure.evaluate((node) => node.open), true);
    }
  }
  for (const outcome of target.outcomes) {
    const row = host.locator(
      "tr" + attr("data-combat-reforge-outcome", outcome.id),
    );
    assert((await row.textContent()).includes(outcome.name));
    for (const column of target.parameterColumns) {
      const cell = row.locator(
        attr("data-combat-reforge-parameter", column.id),
      );
      assert.equal(await cell.count(), 1);
      assert.equal(await cell.textContent(), outcome.parameters[column.id]);
      assert(
        (
          await row.locator("xpath=ancestor::table[1]/thead").textContent()
        ).includes(column.label),
      );
    }
    if (!target.groups.length) {
      assert(
        (await row.textContent()).includes(
          formatProbability(outcome.probability),
        ),
        "Non-grouped probability " + outcome.id,
      );
    }
  }
  return text;
}
async function summaryEligibility(page, identity) {
  let frame = await route(page);
  const profile = identity.profile;
  const all = targets(profile);
  const checked = [];
  await assertRows(
    frame,
    all.map((target) => target.itemId),
  );
  assert.equal(all.length, profile === "vanilla" ? 8 : 10);
  const resultHeader = table(frame).locator("thead th[data-column-id=results]");
  await paint(frame);
  const resultWidth = await resultHeader.evaluate(
    (node) => node.getBoundingClientRect().width,
  );
  assert(
    Math.abs(resultWidth - 320) <= 1,
    "Explicit complete-range column keeps a readable 320 CSS-pixel width: " +
      resultWidth,
  );
  assert.equal(
    await frame.locator("#combat-scope-note").textContent(),
    operation(profile).reforge.commonText,
  );
  for (const target of all) {
    const row = rowFor(frame, target.itemId);
    assert.equal(
      await row.locator("[data-column-id=results]").textContent(),
      target.summaryText ||
        (target.status === "ineligible" ? "不适用" : "尚未收录结果规则"),
    );
    assert(
      !/等\d+种结果/.test(
        await row.locator("[data-column-id=results]").textContent(),
      ),
    );
  }
  await shot(page, frame, identity, "all-range-summaries");
  for (const target of all) {
    const native = item(profile, target.itemId);
    await frame.locator("#combat-search").fill(native.name);
    await paint(frame);
    assert((await rowFor(frame, target.itemId).count()) > 0);
    assert((await rowFor(frame, target.itemId).locator("mark").count()) > 0);
    const entry = rowFor(frame, target.itemId).locator(
      "[data-combat-reforge-open]",
    );
    assert.equal(await entry.count(), 1);
    if (!supported(target)) {
      await openReforge(frame, target);
      await assertDetail(frame, target, profile);
      await close(frame);
    }
    frame = await entityRoute(page, target.itemId);
    const modal = await verifyItem(frame, target.itemId, native.name);
    const sections = await modal
      .locator("[data-item-section]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.itemSection));
    assert(
      sections.includes("combat:combat-equipment"),
      JSON.stringify(sections),
    );
    checked.push({
      itemId: target.itemId,
      status: target.status,
      resultEntry: true,
      eligible: supported(target),
    });
    await Item.close(frame);
    frame = await route(page);
    await frame.locator("#combat-search").fill("");
    await paint(frame);
  }
  return {
    rows: all.length,
    summaryUsesCompleteRange: true,
    resultColumnCssWidth: resultWidth,
    commonText: operation(profile).reforge.commonText,
    nativeItems: checked,
    nameSearchAll: true,
    wrongEntrancesAbsent: true,
  };
}
async function structuredResults(page, identity) {
  const frame = await route(page);
  const profile = identity.profile;
  const all = targets(profile).filter(supported);
  const expected = {
    "(TR)FrogEgg": 8,
    "(TR)MagicQuiver": 4,
    "(TR)FairyBox": 5,
    "(TR)ParrotEgg": 9,
    "(TR)IceRod": 2,
    "(TR)IridiumSpur": 6,
  };
  const checked = [];
  for (const target of all) {
    assert.equal(target.outcomes.length, expected[target.itemId]);
    await openReforge(frame, target);
    await assertDetail(frame, target, profile);
    const host = info(frame, target.itemId);
    if (target.itemId === "(TR)ParrotEgg") {
      assert.equal(target.groups.length, 3);
      assert.deepEqual(
        target.groups.map((group) => group.outcomeIds.length),
        [2, 3, 4],
      );
      for (const group of target.groups) {
        assert.equal(
          await host
            .locator(
              "details" + attr("data-combat-reforge-group-details", group.id),
            )
            .evaluate((node) => node.open),
          false,
          "Default income groups are concise",
        );
      }
      assert(target.conditionText.includes("不消耗"));
      await assertGroupGeometry(frame, host);
      await shot(
        page,
        frame,
        identity,
        "parrot-income-overview",
        host.locator(
          "table[data-combat-relation-table=trinket-reforge-groups]",
        ),
      );
      await expandGroups(frame, target);
      await assertDetail(frame, target, profile, {
        expanded: true,
      });
      await assertGroupGeometry(frame, host, {
        expanded: true,
      });
      const last = host.locator(
        "details" +
          attr("data-combat-reforge-group-details", target.groups.at(-1).id),
      );
      await shot(page, frame, identity, "parrot-expanded-levels", last);
    }
    const appearance = [];
    for (const outcome of target.outcomes.filter((row) => row.appearance)) {
      const row = host.locator(
        "tr" + attr("data-combat-reforge-outcome", outcome.id),
      );
      const preview = row.locator(
        "img" +
          attr(
            "data-combat-reforge-appearance",
            String(outcome.appearance.variantId),
          ),
      );
      assert.equal(await preview.count(), 1);
      assert.equal(
        await preview.getAttribute("src"),
        outcome.appearance.imageUrl,
      );
      await preview.evaluate((img) => img.decode());
      assert.deepEqual(
        await preview.evaluate((img) => ({
          complete: img.complete,
          width: img.naturalWidth,
          height: img.naturalHeight,
        })),
        {
          complete: true,
          width: 16,
          height: 16,
        },
      );
      assert(
        (await row.textContent()).includes(outcome.appearance.previewText),
      );
      assert(
        outcome.appearance.imageUrl.startsWith(
          outcome.appearance.effect === "prismatic"
            ? "data:image/gif;base64,"
            : "data:image/png;base64,",
        ),
      );
      appearance.push({
        outcomeId: outcome.id,
        variantId: outcome.appearance.variantId,
        textureAsset: outcome.appearance.textureAsset,
        sourceRect: outcome.appearance.sourceRect,
        effect: outcome.appearance.effect,
        previewText: outcome.appearance.previewText,
        embeddedMime:
          outcome.appearance.effect === "prismatic" ? "image/gif" : "image/png",
        decodedSize: [16, 16],
      });
    }
    if (target.itemId === "(TR)FrogEgg") {
      assert.equal(
        appearance.length,
        8,
        "All native frog variants have real previews",
      );
      await shot(
        page,
        frame,
        identity,
        "frog-special-colors",
        host.locator(
          "tr" + attr("data-combat-reforge-outcome", target.outcomes.at(-3).id),
        ),
      );
    }
    if (
      ["(TR)MagicQuiver", "(TR)FairyBox", "(TR)FrogEgg"].includes(target.itemId)
    ) {
      await shot(
        page,
        frame,
        identity,
        target.itemId === "(TR)MagicQuiver"
          ? "quiver-parameter-columns"
          : target.itemId === "(TR)FairyBox"
            ? "fairy-parameter-columns"
            : "frog-real-color-previews",
        host.locator(
          "table[data-combat-relation-table=trinket-reforge-outcomes]",
        ),
      );
    }
    checked.push({
      itemId: target.itemId,
      count: target.outcomes.length,
      parameterColumnIds: target.parameterColumns.map((column) => column.id),
      outcomeIds: target.outcomes.map((outcome) => outcome.id),
      groups: target.groups.map((group) => ({
        id: group.id,
        count: group.outcomeIds.length,
      })),
      appearance,
    });
    await close(frame);
  }
  assert.equal(
    checked.reduce((sum, row) => sum + row.count, 0),
    34,
  );
  return {
    nativeResults: checked,
    successOutcomes: 34,
    groupedParrotTiers: [2, 3, 4],
    allLegalIncomeTiersPublic: true,
  };
}
async function searchHistorySettings(page, identity) {
  let frame = await route(page);
  const profile = identity.profile;
  const all = targets(profile);
  const ids = all.map((row) => row.itemId);
  const key = "stardew-guide-combat-v11:" + profile;
  assert.equal(await frame.evaluate(() => GuidePage.storageKey), key);
  assert.equal(
    await frame.evaluate(() => GuidePage.current().preferences.schemaVersion),
    11,
  );
  await assertRows(frame, ids);
  const parrot = all.find((row) => row.itemId === "(TR)ParrotEgg");
  const last = parrot.groups.at(-1);
  const query = "2250000";
  await frame.locator("#combat-search").fill(query);
  await paint(frame);
  await assertRows(frame, [parrot.itemId]);
  assert((await rowFor(frame, parrot.itemId).locator("mark").count()) > 0);
  await openReforge(frame, parrot);
  await assertDetail(frame, parrot, profile);
  const host = info(frame, parrot.itemId);
  const group = host.locator(
    "details" + attr("data-combat-reforge-group-details", last.id),
  );
  assert.equal(
    await group.evaluate((node) => node.open),
    false,
    "Search does not automatically expand income groups",
  );
  await press(
    host.locator("button" + attr("data-combat-reforge-group-toggle", last.id)),
  );
  assert.equal(await group.evaluate((node) => node.open), true);
  assert((await host.locator("mark:visible").count()) > 0);
  assert.equal(
    await host.locator("[data-combat-detail-scope-note]").count(),
    0,
    "No extra carried-parameter panel",
  );
  await assertGroupGeometry(frame, host, {
    expanded: true,
  });
  await shot(page, frame, identity, "matched-income-tier", group);
  const expanded = await host
    .locator("details[data-combat-reforge-group-details]")
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => node.open)
        .map((node) => node.dataset.combatReforgeGroupDetails),
    );
  assert(expanded.length > 0);
  await press(host.locator(attr("data-combat-entity-id", "(O)337")));
  await verifyItem(frame, "(O)337", item(profile, "(O)337").name);
  await Item.close(frame);
  await frame.locator("#combat-detail-dialog").waitFor({
    state: "visible",
  });
  await assertDetail(frame, parrot, profile);
  assert.deepEqual(
    await info(frame, parrot.itemId)
      .locator("details[data-combat-reforge-group-details]")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => node.open)
          .map((node) => node.dataset.combatReforgeGroupDetails),
      ),
    [],
    "Income groups are not restored when returning",
  );
  await close(frame);
  await frame.locator("#combat-search").fill("");
  await paint(frame);
  const quiver = all.find((row) => row.itemId === "(TR)MagicQuiver");
  await frame.locator("#combat-search").fill("普通");
  await paint(frame);
  assert((await rowFor(frame, quiver.itemId).locator("mark").count()) > 0);
  assert(
    (
      await rowFor(frame, quiver.itemId)
        .locator("[data-column-id=results]")
        .textContent()
    ).includes(quiver.summaryText),
  );
  await openReforge(frame, quiver);
  assert((await info(frame, quiver.itemId).locator("mark").count()) > 0);
  assert(
    (
      await info(frame, quiver.itemId)
        .locator("[data-combat-reforge-outcome]")
        .first()
        .textContent()
    ).includes("普通"),
    "Matched result promoted",
  );
  await close(frame);
  await frame.locator("#combat-search").fill(item(profile, "(TR)FrogEgg").name);
  await paint(frame);
  await showColumn(frame, table(frame), "inputs");
  await moveColumn(frame, table(frame), "reforgeChanges");
  const columns = await columnSnapshot(table(frame));
  const prefs = await frame.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences),
  );
  await route(page, "equipment", "melee");
  frame = await route(page);
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    prefs,
  );
  assert.deepEqual(await columnSnapshot(table(frame)), columns);
  await page.evaluate(() => (location.hash = "#/"));
  await page.waitForFunction(
    () => document.querySelector("#app-home")?.hidden === false,
  );
  assert.equal(await frame.evaluate(() => GuidePage.isActive()), false);
  frame = await route(page);
  await assertRows(frame, ["(TR)FrogEgg"]);
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  frame = await settle(page, "forging", "reforge");
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    prefs,
  );
  assert.deepEqual(await columnSnapshot(table(frame)), columns);
  await reset(frame);
  if (profile === "modded") {
    const old = await frame.evaluateHandle(() => GuidePage);
    await setPacks(
      page,
      packs.filter((id) => !["SNS", "BF"].includes(id)),
    );
    frame = await settle(page, "forging", "reforge");
    await assertRows(
      frame,
      all
        .filter(
          (target) =>
            !["SNS", "BF"].includes(item(profile, target.itemId).pack),
        )
        .map((row) => row.itemId),
    );
    assert.equal(await old.evaluate((api) => api.isActive()), false);
    assert.equal(await old.evaluate((api) => api.isDisposed()), false);
    const partial = await frame.evaluate(() => {
      GuidePage.registerCleanup(() => {
        parent.__reforgePresentationDisposed = true;
      });
      return frameElement.id;
    });
    await setPacks(page, packs);
    frame = await settle(page, "forging", "reforge");
    assert.equal(
      await page.evaluate(() => window.__reforgePresentationDisposed),
      true,
    );
    assert.equal(await page.locator("iframe" + attr("id", partial)).count(), 0);
    assert.equal(await frame.evaluate((api) => GuidePage === api, old), true);
    await old.dispose();
    await assertRows(frame, ids);
    assert.equal(
      await frame.locator("#combat-scope-note").textContent(),
      operation(profile).reforge.commonText,
    );
  }
  return {
    storageKey: key,
    preferencesVersionUnchanged: 11,
    currentLegalColumnsAndSearchRestore: true,
    matchedIncomeGroupAutoOpens: false,
    matchedResultPromotedAndHighlighted: true,
    singleDialogHistory: true,
    incomeGroupsResetOnReturn: true,
    inlineCarryWithoutExtraPanel: true,
    deactivationAndReturn: true,
    reloadPersistence: true,
    partialEnvironmentDisposed: profile === "modded",
    fullEnvironmentCached: profile === "modded",
  };
}
async function assertIncomeClosed(frame, target) {
  const host = info(frame, target.itemId);
  const states = await host
    .locator("details[data-combat-reforge-group-details]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.dataset.combatReforgeGroupDetails,
        open: node.open,
        hidden: node.hidden,
      })),
    );
  assert.equal(states.length, target.groups.length);
  assert(
    states.every((row) => !row.open && row.hidden),
    "Every income group defaults closed on actual detail entry: " +
      JSON.stringify(states),
  );
  for (const group of target.groups) {
    assert.equal(
      await host
        .locator("button" + attr("data-combat-reforge-group-toggle", group.id))
        .getAttribute("aria-expanded"),
      "false",
    );
  }
  return host;
}
async function incomeResetNavigation(page, identity) {
  const frame = await route(page);
  const profile = identity.profile;
  const parrot = targets(profile).find(
    (target) => target.itemId === "(TR)ParrotEgg",
  );
  const last = parrot.groups.at(-1);
  const queries = ["2250000", parrot.outcomes.at(-1).name];
  const visits = [];
  for (const query of queries) {
    await frame.locator("#combat-search").fill(query);
    await paint(frame);
    await assertRows(frame, [parrot.itemId]);
    assert(
      (await rowFor(frame, parrot.itemId).locator("mark:visible").count()) > 0,
      "Main literal search retains actual highlight",
    );
    await openReforge(frame, parrot);
    await assertIncomeClosed(frame, parrot);
    assert.equal(
      await info(frame, parrot.itemId)
        .locator("[data-combat-detail-scope-note]")
        .count(),
      0,
    );
    const matchedGroups = parrot.groups.filter((group) =>
      [
        group.conditionText,
        ...parrot.outcomes
          .filter((outcome) => group.outcomeIds.includes(outcome.id))
          .flatMap((outcome) => [
            outcome.name,
            outcome.resultText,
            outcome.conditionText,
            outcome.noteText,
            ...Object.values(outcome.parameters),
          ]),
      ].some((text) =>
        text
          .toLocaleLowerCase("zh-CN")
          .includes(query.toLocaleLowerCase("zh-CN")),
      ),
    );
    assert(matchedGroups.length > 0);
    assert.equal(
      await info(frame, parrot.itemId)
        .locator("tr[data-combat-reforge-group]")
        .first()
        .getAttribute("data-combat-reforge-group"),
      matchedGroups[0].id,
      "First literal matching income scope is prioritized without expanding " +
        "it; an income boundary can match two groups",
    );
    for (const linkId of [parrot.itemId, "(O)337"]) {
      for (const manuallyClosed of [true, false]) {
        let host = await assertIncomeClosed(frame, parrot);
        let toggle = host.locator(
          "button" + attr("data-combat-reforge-group-toggle", last.id),
        );
        let group = host.locator(
          "details" + attr("data-combat-reforge-group-details", last.id),
        );
        await press(toggle);
        await paint(frame);
        assert.equal(
          await group.evaluate((node) => node.open && !node.hidden),
          true,
        );
        assert.equal(await toggle.getAttribute("aria-expanded"), "true");
        assert(
          (await group.locator("mark:visible").count()) > 0,
          "Manually expanded matching result keeps visible highlight",
        );
        if (
          query === queries[0] &&
          linkId === parrot.itemId &&
          manuallyClosed
        ) {
          await shot(page, frame, identity, "manual-search-result", group);
        }
        if (manuallyClosed) {
          await press(group.locator(":scope > summary"));
          await paint(frame);
          assert.equal(await group.evaluate((node) => node.open), false);
          await group.waitFor({
            state: "hidden",
          });
          assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        }
        await press(host.locator(attr("data-combat-entity-id", linkId)));
        await verifyItem(frame, linkId, item(profile, linkId).name);
        await Item.close(frame);
        await frame.locator("#combat-detail-dialog").waitFor({
          state: "visible",
        });
        await paint(frame);
        host = await assertIncomeClosed(frame, parrot);
        assert.equal(await frame.locator("#combat-search").inputValue(), query);
        visits.push({
          query,
          linkId,
          leftExpanded: !manuallyClosed,
          returnedAllClosed: true,
        });
      }
    }
    if (query === queries[0]) {
      const overview = info(frame, parrot.itemId).locator(
        "table[data-combat-relation-table=trinket-reforge-groups]",
      );
      await assertGroupGeometry(frame, info(frame, parrot.itemId));
      await shot(page, frame, identity, "returned-all-collapsed", overview);
    }
    await close(frame);
    await openReforge(frame, parrot);
    await assertIncomeClosed(frame, parrot);
    await close(frame);
  }
  await frame.locator("#combat-search").fill("普通");
  await paint(frame);
  const quiver = targets(profile).find(
    (row) => row.itemId === "(TR)MagicQuiver",
  );
  assert(
    (await rowFor(frame, quiver.itemId).locator("mark:visible").count()) > 0,
  );
  await openReforge(frame, quiver);
  assert(
    (
      await info(frame, quiver.itemId)
        .locator("[data-combat-reforge-outcome]")
        .first()
        .textContent()
    ).includes("普通"),
  );
  assert(
    (await info(frame, quiver.itemId).locator("mark:visible").count()) > 0,
  );
  await close(frame);
  return {
    queries,
    visits,
    firstEntryAllClosed: true,
    searchDoesNotAutoExpand: true,
    manuallyOpenedAndClosedLeaveNoRetainedDisclosure: true,
    reopenAllClosed: true,
    matchingScopeStillPrioritized: true,
    matchingResultStillHighlighted: true,
    oneDialog: true,
  };
}
function categoryKinds(profile, category) {
  const operations = truth[profile].operations.filter(
    (row) => row.primaryView === category,
  );
  return [
    ...new Set(
      operations.flatMap((row) =>
        category === "enchant"
          ? row.results.flatMap((result) => result.targetKinds)
          : row.targetKinds,
      ),
    ),
  ];
}
function expectedCategoryCount(profile, category, kind = "all") {
  const operations = truth[profile].operations.filter(
    (row) => row.primaryView === category,
  );
  if (category === "reforge") {
    return operations.reduce(
      (sum, row) =>
        sum +
        (kind === "all" || kind === "trinkets"
          ? row.reforge.targets.length
          : 0),
      0,
    );
  }
  if (category === "enchant") {
    return operations.reduce(
      (sum, row) =>
        sum +
        row.results.filter(
          (result) => kind === "all" || result.targetKinds.includes(kind),
        ).length,
      0,
    );
  }
  return operations.filter(
    (row) => kind === "all" || row.targetKinds.includes(kind),
  ).length;
}
async function displayedCategoryCount(frame, category) {
  return category === "workshop"
    ? frame.locator("#combat-workshop [data-combat-workshop-operation]").count()
    : frame
        .locator("#combat-forging-" + category + "-table > tbody > tr")
        .count();
}
async function assertTargetOptions(frame, expected) {
  let captured;
  await filters(frame, async (owner) => {
    captured = await owner
      .locator("#combat-target option")
      .evaluateAll((nodes) => nodes.map((node) => node.value));
    assert.deepEqual(
      new Set(captured),
      new Set(["all", ...expected]),
      "Actual target options belong to this forging category only",
    );
  });
  return captured;
}
async function categoryTargetScope(page, identity) {
  let frame = await route(page);
  let profile = identity.profile;
  assert.equal(
    await frame.locator("#combat-target").inputValue(),
    "all",
    "Current preferences cross-category targetKind is rejected",
  );
  assert.equal(
    await frame.evaluate(
      () =>
        GuidePage.current().preferences.groups["forging:reforge"].targetKind,
    ),
    "all",
  );
  const categories = [
    "forge",
    "enchant",
    "rings",
    "reforge",
    "workshop",
  ].filter((category) =>
    truth[profile].operations.some((row) => row.primaryView === category),
  );
  const checked = [];
  for (const category of categories) {
    await press(
      frame.locator("button" + attr("data-combat-category", category)),
    );
    frame = await settle(page, "forging", category);
    const expected = categoryKinds(profile, category);
    const selectable = category !== "workshop" && expected.length > 1;
    const hidden = await frame
      .locator("#combat-target-control")
      .evaluate((node) => node.hidden);
    assert.equal(
      hidden,
      !selectable,
      "Only meaningful target filters are shown",
    );
    if (!selectable) {
      assert.equal(await frame.locator("#combat-target").inputValue(), "all");
      const count = expectedCategoryCount(profile, category);
      assert.equal(await displayedCategoryCount(frame, category), count);
      checked.push({
        category,
        kindIds: expected,
        counts: {
          all: count,
        },
        currentChoice: "all",
      });
      continue;
    }
    await assertTargetOptions(frame, expected);
    if (category === "enchant") {
      assert.equal(
        await frame.locator("#combat-target").inputValue(),
        "melee",
        "Current legal preference remains",
      );
    }
    for (const kind of ["all", ...expected]) {
      await filters(frame, (owner) =>
        owner.locator("#combat-target").selectOption(kind),
      );
      assert.equal(
        await displayedCategoryCount(frame, category),
        expectedCategoryCount(profile, category, kind),
        "Actual native target intersection " + category + "/" + kind,
      );
    }
    const retained = expected[0];
    await filters(frame, (owner) =>
      owner.locator("#combat-target").selectOption(retained),
    );
    await frame.locator("#combat-search").fill("__unmatched_target_scope__");
    await paint(frame);
    assert.equal(await displayedCategoryCount(frame, category), 0);
    await assertTargetOptions(frame, expected);
    assert.equal(
      await frame.locator("#combat-target").inputValue(),
      retained,
      "Legal target survives a no-match text filter",
    );
    await frame.locator("#combat-search").fill("");
    await paint(frame);
    const sources = new Set(
      truth[profile].operations
        .filter((row) => row.primaryView === category)
        .map((row) => row.pack),
    );
    const canClearSources = sources.size > 1;
    if (canClearSources) {
      await filters(frame, async (owner) => {
        const picker = owner.locator("#combat-source-picker details");
        if (!(await picker.evaluate((node) => node.open))) {
          await press(picker.locator(":scope > summary"));
        }
        await press(picker.locator("[data-device-picker-action=none]"));
      });
      assert.equal(await displayedCategoryCount(frame, category), 0);
      await assertTargetOptions(frame, expected);
      assert.equal(
        await frame.locator("#combat-target").inputValue(),
        retained,
      );
    }
    await reset(frame);
    await filters(frame, (owner) =>
      owner.locator("#combat-target").selectOption(retained),
    );
    checked.push({
      category,
      kindIds: expected,
      counts: Object.fromEntries(
        ["all", ...expected].map((kind) => [
          kind,
          expectedCategoryCount(profile, category, kind),
        ]),
      ),
      legalChoiceSurvivesNoMatchText: true,
      emptySourceSelectionChecked: canClearSources,
      currentChoice: retained,
    });
  }
  await press(frame.locator("button[data-combat-category=reforge]"));
  frame = await settle(page, "forging", "reforge");
  assert.deepEqual(categoryKinds(profile, "reforge"), ["trinkets"]);
  assert(await frame.locator("#combat-target-control").isHidden());
  assert.equal(await frame.locator("#combat-target").inputValue(), "all");
  await assertRows(
    frame,
    targets(profile).map((row) => row.itemId),
  );
  await shot(page, frame, identity, "only-current-category", table(frame));
  const preferences = await frame.evaluate(() =>
    JSON.stringify(GuidePage.current().preferences),
  );
  await page.reload({
    waitUntil: "domcontentloaded",
  });
  frame = await settle(page, "forging", "reforge");
  assert.equal(
    await frame.evaluate(() => JSON.stringify(GuidePage.current().preferences)),
    preferences,
  );
  assert.equal(await frame.locator("#combat-target").inputValue(), "all");
  assert(await frame.locator("#combat-target-control").isHidden());
  return {
    currentSchema: 11,
    invalidCrossCategoryPreferenceDefaultsAll: true,
    legalCurrentPreferenceRestored: true,
    scopes: checked,
    reforgeKinds: ["trinkets"],
    reforgeCount: targets(profile).length,
    currentLegalReloadRestored: true,
  };
}
const cases = {
  "summary-cost-and-eligibility": summaryEligibility,
  "grouped-parameters-and-appearance": structuredResults,
  "search-history-current-settings": searchHistorySettings,
  "income-reset-navigation": incomeResetNavigation,
  "category-target-scope": categoryTargetScope,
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
    execution: for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          for (const caseId of selection.cases) {
            const identity = {
              protocol,
              profile,
              presentation,
              caseId,
            };
            if (
              report.checks.some(
                (check) =>
                  check.status === "passed" &&
                  ["protocol", "profile", "presentation", "caseId"].every(
                    (key) => check[key] === identity[key],
                  ),
              )
            ) {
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
                ({ selected, caseId, profile }) => {
                  if (window === top) {
                    if (
                      localStorage.getItem("stardew-guide-environment-v3") ===
                      null
                    ) {
                      localStorage.setItem(
                        "stardew-guide-environment-v3",
                        JSON.stringify({
                          contentPacks: selected,
                        }),
                      );
                    }
                    if (
                      caseId === "category-target-scope" &&
                      localStorage.getItem(
                        "stardew-guide-combat-v11:" + profile,
                      ) === null
                    ) {
                      localStorage.setItem(
                        "stardew-guide-combat-v11:" + profile,
                        JSON.stringify({
                          schemaVersion: 11,
                          groups: {
                            "forging:reforge": {
                              targetKind: "tools",
                            },
                            "forging:enchant": {
                              targetKind: "melee",
                            },
                          },
                        }),
                      );
                    }
                  }
                },
                {
                  selected: profile === "vanilla" ? [] : packs,
                  caseId,
                  profile,
                },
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
              const diagnostics = await page
                .evaluate(() => {
                  const f = document.querySelector(
                    "#app-content iframe:not([hidden])",
                  );
                  const w = f?.contentWindow;
                  const d = w?.document;
                  return {
                    hash: location.hash,
                    context: w?.GuidePage?.current(),
                    headers: d
                      ? [
                          ...d.querySelectorAll(
                            "#combat-forging-reforge-table th",
                          ),
                        ].map((n) => ({
                          id: n.dataset.columnId,
                          hidden: n.hidden,
                          rect: n.getBoundingClientRect().toJSON(),
                          display: getComputedStyle(n).display,
                        }))
                      : [],
                    dialogs: d
                      ? [...d.querySelectorAll("dialog")].map((n) => ({
                          id: n.id,
                          open: n.open,
                        }))
                      : [],
                  };
                })
                .catch(() => null);
              const diagnosticPath = path.join(
                temporary,
                [protocol, profile, presentation, caseId, "failure.png"].join(
                  "-",
                ),
              );
              await page
                .screenshot({
                  path: diagnosticPath,
                })
                .catch(() => {});
              report.checks.push({
                ...identity,
                status: "failed",
                error: error.stack,
                diagnostics,
                diagnosticPath,
              });
              console.error(
                JSON.stringify({
                  ...identity,
                  error: error.stack,
                }),
              );
            } finally {
              report.executionHistory.push(report.checks.at(-1));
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
            if (report.checks.at(-1).status === "failed") {
              break execution;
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
    report.actualExecutionCount = report.executionHistory.length;
    report.acceptedUniqueIdentities = report.checks.filter(
      (check) => check.status === "passed",
    ).length;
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
