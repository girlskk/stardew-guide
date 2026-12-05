// Current immediate shared table settings. Filters/global/target dialogs remain separate.
"use strict";
const assert = require("node:assert/strict");
async function press(locator) {
  await locator.click();
}
async function openSettings(frame, tableOrId) {
  const tableId =
    typeof tableOrId === "string"
      ? tableOrId
      : await tableOrId.getAttribute("id");
  const trigger = frame.locator(
    "[data-guide-table-settings=" + JSON.stringify(tableId) + "]",
  );
  assert.equal(
    await trigger.count(),
    1,
    "One shared settings entry " + tableId,
  );
  assert.equal(await trigger.evaluate((node) => node.tagName), "SUMMARY");
  const details = trigger.locator("xpath=..");
  assert(
    await details.evaluate((node) =>
      node.matches("details.guide-table-settings"),
    ),
  );
  if (!(await details.evaluate((node) => node.open))) {
    await press(trigger);
  }
  const panel = details.locator(".guide-table-settings-panel");
  await panel.waitFor({ state: "visible" });
  assert.equal(
    await panel
      .locator("button")
      .filter({ hasText: /^(应用|取消)$/ })
      .count(),
    0,
    "Settings are immediate, with no modal draft actions",
  );
  assert(
    await panel.evaluate(
      (node, tableId) =>
        node.closest("dialog") ===
        document.getElementById(tableId)?.closest("dialog"),
      tableId,
    ),
    "An immediate settings popup stays in the same existing domain dialog as its table",
  );
  assert.equal(
    await details.locator("dialog").count(),
    0,
    "Table settings never creates a modal or draft dialog",
  );
  return { tableId, trigger, details, panel };
}
async function closeSettings(settings) {
  await settings.trigger.press("Escape");
  assert.equal(await settings.details.evaluate((node) => node.open), false);
  assert(await settings.panel.isHidden());
}
async function resetSettings(frame, tableOrId, { close = true } = {}) {
  const settings = await openSettings(frame, tableOrId);
  await press(
    settings.panel.locator(
      "[data-guide-columns-reset=" + JSON.stringify(settings.tableId) + "]",
    ),
  );
  assert(
    await settings.details.evaluate((node) => node.open),
    "Reset commits inside the same open popup",
  );
  if (close) {
    await closeSettings(settings);
  }
  return settings;
}
async function columnSnapshot(table) {
  return table
    .locator("thead tr")
    .first()
    .locator("th")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({ id: node.dataset.columnId, hidden: node.hidden })),
    );
}
async function assertColumnSnapshot(table, expected) {
  assert.deepEqual(
    await columnSnapshot(table),
    expected,
    "Restore default keeps the specified column order and visibility",
  );
}
// Independent expectations for the two complete profiles, checked against the
// accepted handbook and the documented per-domain column choices. A missing
// column must fail even if the current settings model also omits it.
function defaultColumns(key, modded) {
  const extraMachines = [
    "16",
    "19",
    "24",
    "Cornucopia_ButterChurn",
    "Cornucopia_CompactMill",
    "Cornucopia_DeluxeSmoker",
    "Cornucopia_Extruder",
    "Cornucopia_VinegarKeg",
    "DN.SnS_oldfashionedfermenter",
  ];
  const extraEffects = [
    "attr:Immunity",
    "attr:AttackMultiplier",
    "attr:WeaponSpeedMultiplier",
    "attr:CriticalChanceMultiplier",
    "attr:CriticalPowerMultiplier",
    "attr:KnockbackMultiplier",
  ];
  const tables = {
    seasonal: {
      order: [
        "name",
        "growth",
        "harvests",
        "yield",
        "seed-cost",
        "raw",
        "net",
        "daily",
        "method",
        "time",
        "acquisition",
      ],
      hidden: ["harvests", "yield", "time"],
    },
    matrix: {
      order: [
        "name",
        "raw",
        "12",
        "15",
        "Dehydrator",
        ...(modded
          ? [
              "Cornucopia_Juicer",
              "Cornucopia_Alembic",
              "Cornucopia_DryingRack",
              "Cornucopia_WaxBarrel",
              "Cornucopia_YogurtJar",
              ...extraMachines,
            ]
          : []),
        "Mill",
        "acquisition",
      ],
      hidden: ["Mill", ...(modded ? extraMachines : [])],
    },
    fish: {
      order: [
        "name",
        "pack",
        "habitatSeasonText",
        "habitatTimeText",
        "habitatLocationText",
        "price-normal",
        "price-silver",
        "price-gold",
        "price-iridium",
        "legendary",
      ],
    },
    sites: {
      order: [
        "name",
        "seasonLabel",
        "weatherLabel",
        "raw",
        "smoked",
        "best",
        "timeLabel",
        "fish",
        "coverage",
        "depth",
        "count",
        "notes",
      ],
      hidden: ["depth", "count"],
    },
    farming: {
      order: [
        "name",
        "mature",
        "interval",
        "products",
        "units",
        "raw",
        "net",
        "daily",
        "work",
        "feed",
        "paths",
        "equipment",
        "buy",
        "obtain",
      ],
    },
    catalogue: {
      order: [
        "comparison",
        "name",
        "recipes",
        "kind",
        "effects",
        "price",
        "health",
        "regenHealth",
        "energy",
        "regenEnergy",
        "ordinaryDuration",
        "attr:LuckLevel",
        "attr:Speed",
        "attr:Attack",
        "attr:Defense",
        "attr:FarmingLevel",
        "attr:FishingLevel",
        "attr:MiningLevel",
        "attr:ForagingLevel",
        "attr:MaxStamina",
        "attr:MagneticRadius",
        ...(modded ? extraEffects : []),
        "source",
        "acquisition",
        "notes",
      ],
      hidden: ["regenHealth", "regenEnergy", ...(modded ? extraEffects : [])],
    },
    ingredients: {
      order: [
        "name",
        "ingredients",
        "outputCount",
        "kind",
        "productionKindLabel",
        "source",
        "relation",
        "matchedIngredient",
        "notes",
      ],
    },
  };
  assert(Object.hasOwn(tables, key), "Missing default-column fixture: " + key);
  return tables[key];
}

async function assertDefaultColumns(table, key, modded) {
  assert.equal(typeof modded, "boolean");
  const { order, hidden = [] } = defaultColumns(key, modded);
  const expected = order.map((id) => ({ id, hidden: hidden.includes(id) }));
  await assertColumnSnapshot(table, expected);
  const visible = order.filter((id) => !hidden.includes(id));
  assert.deepEqual(
    await table
      .locator("thead th:visible")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.columnId)),
    visible,
    "Rendered default columns match their declared visibility",
  );
  return { tableId: await table.getAttribute("id"), key, order, visible };
}
async function showColumn(frame, tableOrId, column) {
  const table =
    typeof tableOrId === "string"
      ? frame.locator("table[id=" + JSON.stringify(tableOrId) + "]")
      : tableOrId;
  const header = table.locator(
    "thead th[data-column-id=" + JSON.stringify(column) + "]",
  );
  assert.equal(
    await header.count(),
    1,
    "The requested semantic column exists " + column,
  );
  if (await header.evaluate((node) => node.hidden)) {
    const settings = await openSettings(frame, table);
    const check = settings.panel.locator(
      "[data-guide-column-visible=" + JSON.stringify(column) + "]",
    );
    assert(!(await check.isChecked()));
    await press(check);
    await closeSettings(settings);
  }
  assert(await header.isVisible());
  return header;
}
async function assertNoColumnDragging(table) {
  const actual = await table.evaluate((table) => ({
    handles: table.querySelectorAll(".column-drag-handle,.fish-column-handle")
      .length,
    draggable: [...table.querySelectorAll("th,th *")].filter(
      (node) => node.draggable || node.hasAttribute("draggable"),
    ).length,
    feedback: table.querySelectorAll(
      ".column-drop-before,.column-drop-after,.fish-column-drop-before,.fish-column-drop-after",
    ).length,
  }));
  assert.deepEqual(
    actual,
    { handles: 0, draggable: 0, feedback: 0 },
    "Column order is offered only through table settings",
  );
  return actual;
}
async function moveColumn(
  frame,
  tableOrId,
  column,
  { direction = "up", close = true } = {},
) {
  assert(["up", "down"].includes(direction));
  const table =
    typeof tableOrId === "string"
      ? frame.locator("table[id=" + JSON.stringify(tableOrId) + "]")
      : tableOrId;
  const before = await columnSnapshot(table);
  const settings = await openSettings(frame, table);
  const row = settings.panel.locator(
    ".guide-column-setting[data-guide-column-id=" +
      JSON.stringify(column) +
      "]",
  );
  assert.equal(await row.count(), 1, "One settings row for the native column");
  let control = row.locator(
    "[data-guide-column-move=" + JSON.stringify(direction) + "]",
  );
  if (await control.isDisabled()) {
    direction = direction === "up" ? "down" : "up";
    control = row.locator(
      "[data-guide-column-move=" + JSON.stringify(direction) + "]",
    );
  }
  assert(
    !(await control.isDisabled()),
    "Requested column can move within its fixed identity boundary",
  );
  const popup = await settings.details.elementHandle();
  await press(control);
  assert(
    await popup.evaluate((node) => node.isConnected && node.open),
    "Immediate movement preserves the actual open settings popup",
  );
  await popup.dispose();
  const after = await columnSnapshot(table);
  const index = before.findIndex((item) => item.id === column);
  const expected = before.slice();
  expected.splice(index, 1);
  expected.splice(index + (direction === "up" ? -1 : 1), 0, before[index]);
  assert.deepEqual(
    after,
    expected,
    "A real settings button moves exactly the requested semantic column",
  );
  assert.equal(
    after[0].id,
    before[0].id,
    "The existing fixed identity stays first",
  );
  if (close) {
    await closeSettings(settings);
  }
  return { direction, before, after, settings };
}
module.exports = {
  press,
  openSettings,
  closeSettings,
  resetSettings,
  columnSnapshot,
  assertColumnSnapshot,
  assertDefaultColumns,
  showColumn,
  assertNoColumnDragging,
  moveColumn,
};
