// Execute the real shared view with explicit snapshots; no business or layout oracle.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const source = fs.readFileSync(
  path.resolve(__dirname, "../../web/pc/ui/comparison-panel.js"),
  "utf8",
);
const stats = { created: 0 };
const app = environment(
  '<html><body><main><section id="table-anchor"></section></main><script>' +
    source +
    "</script></body></html>",
  new Map(),
  { bubbleClicks: true, stats },
);
const { doc, context: w } = app;
const $ = (id) => doc.getElementById(id);
const anchor = $("table-anchor");
const events = [];
let active = true;
const panel = w.GuideComparisonPanel.create({
  before: anchor,
  id: "fixture-comparison",
  title: "显式对比标题",
  unit: "项",
  idleText: "领域待选说明",
  activeText: "领域正在对比说明",
  isActive: () => active,
  onAction: (event) => events.push(JSON.parse(JSON.stringify(event))),
});
const snapshot = (change = {}) => ({
  rows: [],
  active: false,
  highlightDifferences: false,
  limit: 4,
  canStart: false,
  notice: "",
  visible: true,
  ...change,
});
const render = (change) => panel.render(snapshot(change));
const initialCreated = stats.created;
const rootListeners = (root) =>
  Object.values(root._events || {}).reduce(
    (sum, callbacks) => sum + callbacks.length,
    0,
  );
const noEvents = () => assert.deepEqual(events, []);
assert.equal(panel.focus(), false);
assert.equal($("fixture-comparison"), null);
for (let index = 0; index < 3; index++) {
  assert.equal(render(), false);
}
assert.equal(
  stats.created,
  initialCreated,
  "Empty snapshots allocate no elements",
);
assert.equal($("fixture-comparison"), null);
noEvents();

// Off-route data does not mount a hidden module; the first visible nonempty snapshot does.
const rows = [
  {
    id: '(O)native"same|q0',
    label: "同名 <原值>",
    icon: "data:image/png;base64,AAAA",
  },
  { id: '(O)native"same|q2', label: "同名 <原值>" },
];
const original = JSON.stringify(rows);
assert.equal(render({ rows, visible: false }), false);
assert.equal(stats.created, initialCreated);
assert.equal(render({ rows }), true);
let root = $("fixture-comparison");
assert(root);
assert.equal(root.nextSibling, anchor);
assert.equal(root.getAttribute("role"), "region");
assert.equal(
  root.getAttribute("aria-labelledby"),
  "fixture-comparison-heading",
);
assert.equal(rootListeners(root), 2);
assert.equal($("fixture-comparison-heading").textContent, "显式对比标题");
assert.equal($("fixture-comparison-count").textContent, "2 / 4 项");
assert.equal($("fixture-comparison-status").textContent, "领域待选说明");
assert.equal(
  $("fixture-comparison-start").disabled,
  true,
  "Domain canStart controls eligibility even with two rows",
);
assert.equal($("fixture-comparison-stop").hidden, true);
assert.equal($("fixture-comparison-differences").hidden, true);
const chips = [...$("fixture-comparison-items").children];
assert.deepEqual(
  chips.map((chip) => chip.dataset.guideComparisonItem),
  rows.map((row) => row.id),
);
assert.equal(chips[0].querySelector("span").textContent, "同名 <原值>");
assert.equal(chips[0].querySelectorAll("img").length, 1);
assert.equal(chips[1].querySelectorAll("img").length, 0);
assert.equal(
  chips[0].querySelector("button").getAttribute("aria-label"),
  "移出对比：同名 <原值>",
);
assert.equal(JSON.stringify(rows), original);
const created = stats.created;
render({ rows });
assert.equal(
  stats.created,
  created,
  "Equal explicit row values reuse existing chips",
);
assert.equal($("fixture-comparison-items").firstChild, chips[0]);
$("fixture-comparison-start").click();
noEvents();

// Actions are native IDs and booleans only; the component never changes selection.
render({ rows, canStart: true });
$("fixture-comparison-start").click();
assert.deepEqual(events.pop(), { action: "start" });
assert.equal(
  $("fixture-comparison-start").hidden,
  false,
  "The domain must return a new active snapshot",
);
chips[0].querySelector("button").click();
assert.deepEqual(events.pop(), { action: "remove", id: rows[0].id });
assert.equal(
  $("fixture-comparison-items").children.length,
  2,
  "Remove emits an action without owning selected rows",
);
render({
  rows,
  active: true,
  highlightDifferences: true,
  canStart: true,
  notice: "领域当前提示",
  limit: 7,
});
assert.equal($("fixture-comparison-status").textContent, "领域当前提示");
assert.equal($("fixture-comparison-count").textContent, "2 / 7 项");
assert.equal($("fixture-comparison-start").hidden, true);
assert.equal($("fixture-comparison-stop").hidden, false);
assert.equal($("fixture-comparison-differences").hidden, false);
const highlight = $("fixture-comparison-highlight");
assert(highlight.checked);
highlight.checked = false;
highlight.dispatchEvent({ type: "change", bubbles: true });
assert.deepEqual(events.pop(), { action: "highlight", enabled: false });
$("fixture-comparison-stop").click();
assert.deepEqual(events.pop(), { action: "stop" });
$("fixture-comparison-clear").click();
assert.deepEqual(events.pop(), { action: "clear" });
assert.equal($("fixture-comparison-items").children.length, 2);
let focused = null;
Object.defineProperty($("fixture-comparison-stop"), "focus", {
  configurable: true,
  value: () => {
    focused = "stop";
  },
});
assert.equal(panel.focus(), true);
assert.equal(focused, "stop");

// Hidden and inactive modules cannot publish actions or move focus.
render({ rows, active: true, canStart: true, visible: false });
assert.equal(root.hidden, true);
assert.equal(panel.focus(), false);
$("fixture-comparison-clear").click();
highlight.checked = true;
highlight.dispatchEvent({ type: "change", bubbles: true });
noEvents();
render({ rows, active: true, canStart: true });
active = false;
$("fixture-comparison-clear").click();
assert.equal(panel.focus(), false);
highlight.dispatchEvent({ type: "change", bubbles: true });
noEvents();
active = true;

// Emptying and re-adding removes old listeners and creates exactly one fresh module.
const detached = root;
const oldClear = $("fixture-comparison-clear");
assert.equal(render(), false);
assert.equal($("fixture-comparison"), null);
assert.equal(rootListeners(detached), 0);
oldClear.click();
noEvents();
assert.equal(panel.focus(), false);
render({ rows: [rows[1]], canStart: false });
root = $("fixture-comparison");
assert.notEqual(root, detached);
assert.equal(rootListeners(root), 2);
assert.equal($("fixture-comparison-items").children.length, 1);
assert.equal($("fixture-comparison-count").textContent, "1 / 4 项");
$("fixture-comparison-clear").click();
assert.deepEqual(events.pop(), { action: "clear" });
assert.throws(
  () => render({ rows: [rows[0], rows[0]] }),
  /explicit presentation snapshot/,
);
assert.throws(
  () => render({ rows, highlightDifferences: "true" }),
  /explicit presentation snapshot/,
);
assert.throws(
  () => render({ rows, limit: 0 }),
  /explicit presentation snapshot/,
);
const finalClear = $("fixture-comparison-clear");
panel.dispose();
panel.dispose();
assert.equal($("fixture-comparison"), null);
assert.equal(rootListeners(root), 0);
finalClear.click();
noEvents();
assert.equal(panel.focus(), false);
const finalCreated = stats.created;
assert.equal(render({ rows, canStart: true }), false);
assert.equal(stats.created, finalCreated);
assert.equal(JSON.stringify(rows), original);
console.log(
  "PASS shared comparison panel: lazy DOM/listeners, native-ID snapshots " +
    "and actions, domain-owned eligibility, literal labels/icons, reuse, " +
    "visibility/inactivity, focus, empty destruction, re-add and disposal. " +
    "No business-rule or layout claim.",
);
