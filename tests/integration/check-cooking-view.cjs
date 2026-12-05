// Execute the complete cooking view with explicit structured application output.
// This checks presentation dependencies and native IDs, not rules or layout.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const State = require("../../web/pc/features/cooking/state.js");
const WORK = path.resolve(__dirname, "../..");
const source = (name) =>
  "<script>" +
  fs.readFileSync(path.join(WORK, "web/pc", name), "utf8") +
  "</script>";
const template = fs
  .readFileSync(
    path.join(WORK, "pipeline/src/stardew_guide/render/templates/cooking.html"),
    "utf8",
  )
  .replace(/\$\{[^}]+\}/g, "");
const scripts = [
  "ui/search-text.js",
  "ui/search-choice.js",
  "platform/report-visibility.js",
  "ui/semantic-columns.js",
  "ui/comparison-panel.js",
  "ui/device-picker.js",
  "ui/dialog-chrome.js",
  "ui/presentation.js",
  "ui/column-order.js",
  "ui/table-toolbar.js",
  "ui/table-pagination.js",
  "features/cooking/columns.js",
  "features/cooking/view.js",
]
  .map(source)
  .join("");
const app = environment(
  template.replace("</body>", scripts + "</body>"),
  new Map(),
  { bubbleClicks: true },
);
const { doc, context: w } = app;
Object.getPrototypeOf(doc.createElement("div")).scrollIntoView = () => {};
w.fitReportTable = () => {};
w.checkReportTable = () => {};
const items = [
  {
    id: "(O)A",
    name: "料理甲",
    variants: [
      { id: "(O)A|q0", qualityId: "0", qualitySource: null },
      { id: "(O)A|q2", qualityId: "2", qualitySource: null },
    ],
  },
  {
    id: "(O)B",
    name: "料理乙",
    variants: [{ id: "(O)B|q0", qualityId: "0", qualitySource: null }],
  },
];
const ingredients = [
  { id: "(O)I1", name: "原料甲" },
  { id: "(O)I2", name: "原料乙" },
  { id: "(O)I3", name: "隐藏原料" },
];
const data = {
  internalItems: [],
  detailItems: [],
  itemEventRules: {},
  profile: "vanilla",
  items,
  ingredientItems: ingredients,
  sources: [{ id: "V", label: "原版" }],
  kinds: [{ id: "food", label: "食物" }],
  attributes: [{ id: "Speed", label: "速度", unit: "point" }],
  labels: {
    healthRegen: "每秒生命",
    energyRegen: "每秒体力",
    qualities: { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" },
  },
  recipes: [
    {
      id: "recipe:A",
      outputItemId: "(O)A",
      variantIds: ["(O)A|q0"],
      ingredients: [{ candidateItemIds: ingredients.map((item) => item.id) }],
      missingIngredients: [],
    },
  ],
  acquisition: [],
};
const counts = {
  ingredientMaps: 0,
  exclusionFilters: 0,
  ingredientLists: 0,
  exclusionLists: 0,
  projections: 0,
};
const choice = (item, label = item.name) => ({
  id: item.id,
  label,
  sourceLabel: "原版",
  description: "说明 " + item.id,
  disambiguationId: null,
});
function ingredientDirectory(entries) {
  const records = entries.map((item) => choice(item));
  const map = records.map;
  Object.defineProperty(records, "map", {
    value: function (...args) {
      counts.ingredientMaps++;
      return map.apply(this, args);
    },
  });
  return records;
}
function exclusionDirectory(entries) {
  const records = entries.map((item) => choice(item));
  const filter = records.filter;
  Object.defineProperty(records, "filter", {
    value: function (...args) {
      counts.exclusionFilters++;
      return filter.apply(this, args);
    },
  });
  return records;
}
let catalogue = {
  sources: data.sources,
  kinds: data.kinds,
  ingredientItems: ingredientDirectory(ingredients.slice(0, 2)),
  exclusionItems: exclusionDirectory(items),
  attributes: data.attributes,
};
let preferences = State.patch(data, State.defaults(data), {
  recipe: { ingredientId: "(O)I1" },
  pairing: { excludedItemIds: ["(O)A"], excludedVariantIds: ["(O)B|q0"] },
});
let conditions = { revision: 0 };
let context = { view: "ingredients" };
let active = true;
let disposed = false;
let view;
const bindings = [];
const application = {
  comparison() {
    return {
      items: [],
      selectedIds: [],
      active: false,
      highlightDifferences: false,
      differingColumnIds: [],
      canCompare: false,
      limit: 4,
    };
  },
  endComparison() {},
  project() {
    counts.projections++;
    return { data, rows: [], ingredientRows: [], catalogue };
  },
};
const queries = {
  cancel() {},
  cancelAll() {},
  current: () => ({ status: "idle" }),
  run() {
    throw Error(
      "No combination calculation belongs in a control-dependency fixture",
    );
  },
};
function bind(target, type, callback) {
  const handler = (event) => {
    if (!disposed && active) {
      callback(event);
    }
  };
  target.addEventListener(type, handler);
  bindings.push(() => target.removeEventListener(type, handler));
}
function render() {
  view.render(preferences, conditions, context);
}
function commit(change) {
  preferences =
    typeof change === "function"
      ? change(preferences)
      : State.patch(data, preferences, change);
  render();
  return true;
}
w.GuidePage = { isActive: () => active };
view = w.GuideCookingView.create({
  data,
  application,
  queries,
  state: State,
  getSnapshot: () => ({ preferences, conditions, context, revision: 0 }),
  commit,
  bind,
  isActive: () => active,
});
const $ = (id) => doc.getElementById(id);
const ingredientInput = $("cooking-ingredient-item");
const ingredientList = $("cooking-ingredient-options");
const exclusionInput = $("cooking-pair-exclude-item");
const exclusionList = $("cooking-pair-exclude-options");
const selected = $("cooking-ingredient-selected");
const chips = $("cooking-pair-exclusions");
for (const [list, key] of [
  [ingredientList, "ingredientLists"],
  [exclusionList, "exclusionLists"],
]) {
  const replace = list.replaceChildren.bind(list);
  list.replaceChildren = (...nodes) => {
    counts[key]++;
    return replace(...nodes);
  };
}
const input = (node, value) => {
  node.value = value;
  node.dispatchEvent({ type: "input" });
};
const key = (node, value) =>
  node.dispatchEvent({
    type: "keydown",
    key: value,
    isComposing: false,
    preventDefault() {},
    stopPropagation() {},
  });
const ids = (list) =>
  [...list.children].map((node) => node.dataset.cookingChoiceId);
render();
assert.equal(counts.ingredientMaps, 1);
assert.equal(counts.exclusionFilters, 1);
assert.equal(selected.dataset.cookingSelectedIngredientId, "(O)I1");
const initialLabel = selected.querySelector("strong");
const initialChips = [...chips.children];
assert(initialLabel);
assert.equal(initialChips.length, 3);

// No focus event opens this list: the first input must render exactly once.
let before = counts.ingredientLists;
input(ingredientInput, "原料");
assert.equal(
  counts.ingredientLists - before,
  1,
  "A closed first input has one option render",
);
assert.deepEqual(ids(ingredientList), ["(O)I1", "(O)I2"]);
key(ingredientInput, "ArrowDown");
const initialOption = ingredientList.firstChild;
const activeOption = ingredientInput.getAttribute("aria-activedescendant");
ingredientList.scrollTop = 17;
const maps = counts.ingredientMaps;
const filters = counts.exclusionFilters;
for (const patch of [
  { filters: { search: "搜索改变" } },
  { columns: { catalogue: [...preferences.columns.catalogue].reverse() } },
  {
    pairing: {
      excludedItemIds: [...preferences.pairing.excludedItemIds],
      excludedVariantIds: [...preferences.pairing.excludedVariantIds],
    },
  },
]) {
  commit(patch);
}
conditions = { revision: 1, assumptions: { coalPrice: 275 } };
render();
assert.equal(
  counts.ingredientMaps,
  maps,
  "Unrelated state and conditions reuse the source search index",
);
assert.equal(
  counts.exclusionFilters,
  filters,
  "Fresh equal ID arrays do not refilter the exclusion catalogue",
);
assert.equal(ingredientList.firstChild, initialOption);
assert.equal(
  ingredientInput.getAttribute("aria-activedescendant"),
  activeOption,
);
assert.equal(ingredientList.scrollTop, 17);
assert.equal(selected.querySelector("strong"), initialLabel);
assert.deepEqual(
  [...chips.children],
  initialChips,
  "Equal native exclusion values preserve chips",
);

// Selection changes independently from the directory and updates aria state.
commit({ recipe: { ingredientId: "(O)I2" } });
assert.equal(counts.ingredientMaps, maps);
assert.equal(selected.dataset.cookingSelectedIngredientId, "(O)I2");
assert.notEqual(selected.querySelector("strong"), initialLabel);
assert.equal(
  ingredientList
    .querySelector('[data-cooking-choice-id="(O)I2"]')
    .getAttribute("aria-selected"),
  "true",
);
assert.equal(
  ingredientList
    .querySelector('[data-cooking-choice-id="(O)I1"]')
    .getAttribute("aria-selected"),
  "false",
);
key(ingredientInput, "ArrowDown");
key(ingredientInput, "Enter");
assert.equal(
  preferences.recipe.ingredientId,
  "(O)I1",
  "Keyboard choice commits its native ID",
);
assert.equal(ingredientInput.getAttribute("aria-expanded"), "false");
const selectedBeforeSource = selected.querySelector("strong");
catalogue = {
  ...catalogue,
  ingredientItems: ingredientDirectory([
    { ...ingredients[0], name: "新目录原料甲" },
    ingredients[1],
  ]),
};
render();
assert.equal(counts.ingredientMaps, maps + 1);
assert.notEqual(selected.querySelector("strong"), selectedBeforeSource);
assert.equal(selected.querySelector("strong").textContent, "新目录原料甲");
commit({ recipe: { ingredientId: "(O)I3" } });
assert.equal(selected.dataset.cookingSelectedIngredientId, "(O)I3");
assert.match(selected.textContent, /隐藏原料（当前内容未显示）/);
assert.equal(
  $("cooking-ingredient-selection").hidden,
  false,
  "A current legal selection outside visible content is retained",
);

// Source membership and variant exclusions have different dependencies.
context = { view: "pairing" };
render();
input(exclusionInput, "");
assert.deepEqual(ids(exclusionList), ["(O)B"]);
const initialExclusionOption = exclusionList.firstChild;
const filterCount = counts.exclusionFilters;
commit({ filters: { search: "另一搜索" } });
assert.equal(exclusionList.firstChild, initialExclusionOption);
assert.equal(counts.exclusionFilters, filterCount);
const retainedItemChip = chips.querySelector('[data-excluded-item-id="(O)A"]');
commit({ pairing: { excludedVariantIds: [] } });
assert.equal(
  counts.exclusionFilters,
  filterCount,
  "Variant changes update chips, not whole-item option membership",
);
assert.equal(exclusionList.firstChild, initialExclusionOption);
assert.equal(chips.querySelector('[data-excluded-variant-id="(O)B|q0"]'), null);
assert.notEqual(
  chips.querySelector('[data-excluded-item-id="(O)A"]'),
  retainedItemChip,
);
chips.querySelector('[data-excluded-item-id="(O)A"] button').click();
assert.deepEqual(preferences.pairing.excludedItemIds, []);
assert.equal(counts.exclusionFilters, filterCount + 1);
assert.deepEqual(ids(exclusionList), ["(O)A", "(O)B"]);
const sourceOption = exclusionList.firstChild;
catalogue = {
  ...catalogue,
  exclusionItems: exclusionDirectory([
    { ...items[0], name: "新目录料理甲" },
    items[1],
  ]),
};
render();
assert.equal(counts.exclusionFilters, filterCount + 2);
assert.notEqual(exclusionList.firstChild, sourceOption);
assert.match(exclusionList.firstChild.textContent, /新目录料理甲/);
exclusionList.firstChild.click();
assert.deepEqual(preferences.pairing.excludedItemIds, ["(O)A"]);
assert.equal(exclusionInput.getAttribute("aria-expanded"), "false");
commit({ pairing: { excludedVariantIds: ["(O)A|q2"] } });
const itemChip = chips.querySelector('[data-excluded-item-id="(O)A"]');
const variantChip = chips.querySelector('[data-excluded-variant-id="(O)A|q2"]');
assert(itemChip && variantChip);
commit({ filters: { search: "不相关" } });
assert.equal(chips.querySelector('[data-excluded-item-id="(O)A"]'), itemChip);
variantChip.querySelector("button").click();
assert.deepEqual(preferences.pairing.excludedItemIds, ["(O)A"]);
assert.deepEqual(preferences.pairing.excludedVariantIds, []);
const restoreAll = [...chips.children].find(
  (node) => node.tagName === "BUTTON",
);
assert(restoreAll);
restoreAll.click();
assert.deepEqual(preferences.pairing.excludedItemIds, []);
assert.deepEqual(preferences.pairing.excludedVariantIds, []);

// The two visible groups expose only their own reset behavior.
const filterGroup = doc.querySelector("[data-guide-control-group=filters]");
const planningGroup = doc.querySelector("[data-guide-control-group=planning]");
assert.equal(filterGroup.getAttribute("aria-label"), "筛选条件");
assert.equal(planningGroup.getAttribute("aria-label"), "规划参数");
assert(filterGroup.contains($("cooking-pair-exclude-panel")));
assert(planningGroup.contains($("cooking-pair-target-panel")));
assert(filterGroup.contains($("cooking-pair-min-duration")));
assert.equal($("cooking-pair-preset-help"), null);
assert.equal($("cooking-pair-presets").getAttribute("aria-describedby"), null);
const durationInput = $("cooking-pair-min-duration");
durationInput.value = "0.5";
durationInput.dispatchEvent({ type: "change" });
assert.equal(preferences.pairing.minimumDurationHours, 0.5);
durationInput.value = "";
durationInput.dispatchEvent({ type: "change" });
assert.equal(preferences.pairing.minimumDurationHours, 0);
commit({
  filters: { sources: [], search: "保留非搭配搜索" },
  recipe: { ingredientId: "(O)I2" },
  pairing: {
    minimumDurationHours: 6.5,
    excludedItemIds: ["(O)A"],
    excludedVariantIds: ["(O)B|q0"],
  },
  sorts: { pairingCandidates: ["name", -1] },
});
assert.equal(durationInput.value, "6.5");
let prior = JSON.parse(JSON.stringify(preferences));
$("cooking-plan-reset").click();
assert.deepEqual(
  preferences,
  prior,
  "Planning reset leaves empty goals, excluded candidates, query and table state untouched",
);
$("cooking-pair-configure").click();
$("cooking-pair-config-reset").click();
$("cooking-pair-config-cancel").click();
assert.deepEqual(preferences, prior, "Cancel discards target-default draft");
$("cooking-pair-configure").click();
$("cooking-pair-config-reset").click();
$("cooking-pair-config-apply").click();
assert.deepEqual(
  preferences,
  prior,
  "Applying target defaults does not reset exclusions or sorting",
);
$("cooking-reset").click();
assert.equal(preferences.pairing.minimumDurationHours, 0);
assert.equal(durationInput.value, "0");
assert.deepEqual(preferences.filters.sources, ["V"]);
assert.equal(preferences.filters.search, "保留非搭配搜索");
assert.deepEqual(preferences.recipe, prior.recipe);
assert.deepEqual(preferences.pairing.excludedItemIds, []);
assert.deepEqual(preferences.pairing.excludedVariantIds, []);
assert.deepEqual(preferences.sorts, prior.sorts);
context = { view: "ingredients" };
render();
assert(planningGroup.hidden);
assert(!filterGroup.hidden);
assert(filterGroup.contains($("cooking-ingredient-query")));
$("cooking-reset").click();
assert.equal(preferences.recipe.ingredientId, "");
assert.equal(preferences.filters.search, "");
context = { view: "catalogue" };
render();
assert(planningGroup.hidden);
context = { view: "info" };
render();
assert(filterGroup.hidden && planningGroup.hidden);
context = { view: "ingredients" };
render();

// Names always request the public item, even after the source name node is replaced.
let itemRequest = null;
w.GuideItemDetails = {
  open(reference, options) {
    itemRequest = { reference, options };
    return true;
  },
  deactivate() {
    itemRequest = null;
  },
  dispose() {
    itemRequest = null;
  },
};
context = { view: "catalogue" };
render();
const nativeRow = () => {
  const row = doc.createElement("tr");
  const cell = doc.createElement("td");
  const name = doc.createElement("button");
  row.dataset.recordId = "native-row:A";
  row.dataset.itemId = items[0].id;
  row.dataset.variantId = items[0].variants[0].id;
  cell.dataset.columnId = "name";
  name.className = "cooking-item-button";
  cell.append(name);
  row.append(cell);
  return row;
};
const initialRow = nativeRow();
$("cooking-catalogue-table").tBodies[0].append(initialRow);
const originalName = initialRow.querySelector("button");
assert(
  view.openItem(items[0].id, items[0].variants[0].id, {
    trigger: originalName,
  }),
);
assert.equal(itemRequest.reference.id, items[0].id);
assert.equal(itemRequest.reference.variantId, items[0].variants[0].id);
assert.equal($("cooking-detail-dialog").open, false);
initialRow.remove();
const replacementRow = nativeRow();
$("cooking-catalogue-table").tBodies[0].append(replacementRow);
const currentName = replacementRow.querySelector("button");
assert(
  itemRequest.options.resolveTrigger(itemRequest.reference, originalName) ===
    currentName,
  "Resolve current cooking native name",
);
itemRequest.options.onReturn();
replacementRow.remove();
// View closure preserves the last source input; release leaves no live actions.
view.deactivate();
active = false;
const snapshot = JSON.stringify(preferences);
const indexCount = counts.ingredientMaps;
input(ingredientInput, "停用输入");
assert.equal(JSON.stringify(preferences), snapshot);
active = true;
context = { view: "ingredients" };
render();
assert.equal(
  counts.ingredientMaps,
  indexCount,
  "Reactivation reuses the current directory",
);
view.dispose();
disposed = true;
while (bindings.length) {
  bindings.pop()();
}
const calls = counts.projections;
view.render(preferences, conditions, context);
input(ingredientInput, "释放输入");
assert.equal(counts.projections, calls);
assert.equal(JSON.stringify(preferences), snapshot);
assert.equal(ingredientList.children.length, 0);
assert.equal(exclusionList.children.length, 0);
assert.equal(doc.querySelector("[data-guide-control-group]"), null);
console.log(
  "PASS cooking view: one first-input render, stable source " +
    "indices/options/selection labels/chips, exact native-ID invalidation, " +
    "selected aria state, source replacement and hidden valid selection, " +
    "independent whole-item/variant exclusions, keyboard choice and " +
    "release (no layout or performance claims).",
);
