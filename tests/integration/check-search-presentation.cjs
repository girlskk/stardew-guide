/* Literal presentation invariants, safe DOM output and the real single-choice consumer. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Search = require("../../web/pc/ui/search-text.js");
const { environment } = require("../helpers/dom-environment.cjs");
const values = Object.freeze(
  [
    { id: "native:a", label: "蛋与煤" },
    { id: "native:b", label: "BREAD" },
    { id: "native:c", label: "大麦粉与蛋" },
    { id: "native:d", label: "蛋与煤" },
  ].map(Object.freeze),
);
assert.equal(Search.normalize("  AbC 鸡蛋  "), "abc 鸡蛋");
assert.equal(Search.matches("ABC 鸡蛋", " abc "), true);
assert.equal(
  Search.matches("ABC 鸡蛋", "abc 蛋"),
  false,
  "The whole literal query is preserved; it is not tokenized",
);
assert.equal(Search.matches("a.*", ".*"), true);
assert.equal(
  Search.matches("abc", "a.*"),
  false,
  "Regexp syntax is literal search text",
);
const sorted = Search.prioritize(values, "蛋", (entry) => entry.label);
assert.deepEqual(
  sorted.map((entry) => entry.id),
  ["native:a", "native:c", "native:d", "native:b"],
);
assert.equal(sorted[2], values[3]);
assert.equal(values[1].id, "native:b");
assert.equal(
  Search.prioritize(values, " ", (entry) => entry.label),
  values,
);
assert.equal(
  Search.prioritize(values, "absent", (entry) => entry.label),
  values,
);
for (const [text, query, expected] of [
  ["鸡蛋与鸡蛋", "鸡蛋", ["鸡蛋", "鸡蛋"]],
  ["AbCaBc", "abc", ["AbCaBc"]],
  ["猫🐱与🐱鱼", "🐱", ["🐱", "🐱"]],
  ["İstanbul", "i", ["İ"]],
  ["ΟΣ ος", "ος", ["ΟΣ", "ος"]],
  ["<img src=x onerror=alert(1)>", "<img", ["<img"]],
]) {
  const parts = Search.segments(text, query);
  assert.equal(
    parts.map((part) => part.text).join(""),
    text,
    "Original code points survive highlighting",
  );
  assert.deepEqual(
    parts.filter((part) => part.match).map((part) => part.text),
    expected,
  );
}
assert.equal(
  Search.matchContext(["前面隐藏的English Alias尾部"], "alias", []),
  "前面隐藏的English Alias尾部",
);
assert.equal(Search.matchContext(["隐藏说明"], "说明", ["已经显示说明"]), "");
assert.equal(Search.matchContext(["任意"], " ", []), "");
const context = Search.matchContext(
  ["前".repeat(90) + "Needle" + "后".repeat(90)],
  "needle",
  [],
);
assert(context.startsWith("…"));
assert(context.endsWith("…"));
assert.equal([...context].length, 64);
assert(context.includes("Needle"));
const source = (name) =>
  "<script>" +
  fs.readFileSync(path.resolve(__dirname, "../../web/pc/ui", name), "utf8") +
  "</script>";
const app = environment(
  '<html><body><div id="text"></div><div id="host"><input id="query">' +
    '<div id="popup" hidden><p id="status"></p><div id="list"></div>' +
    '<p id="empty"></p></div></div>' +
    source("search-text.js") +
    source("search-choice.js") +
    "</body></html>",
  new Map(),
  { bubbleClicks: true },
);
const { doc, context: w } = app;
const $ = (id) => doc.getElementById(id);
Object.getPrototypeOf(doc.createElement("div")).scrollIntoView = () => {};
Search.set($("text"), "<img src=x onerror=alert(1)> & 鸡蛋", "<img");
assert.equal($("text").querySelector("img"), null);
assert.equal($("text").textContent, "<img src=x onerror=alert(1)> & 鸡蛋");
assert.equal($("text").querySelector("mark").textContent, "<img");
Search.set($("text"), "鸡蛋", "");
assert.equal($("text").querySelectorAll("mark").length, 0);
assert.equal($("text").textContent, "鸡蛋");
let selected = null;
const choices = w.GuideSearchChoice.create({
  host: $("host"),
  input: $("query"),
  popup: $("popup"),
  list: $("list"),
  status: $("status"),
  empty: $("empty"),
  isActive: () => true,
  retainSelectedLabel: true,
  onChoose: (id) => (selected = id),
});
choices.update(
  [
    { id: "(O)176", label: "鸡蛋", sourceLabel: "原版" },
    { id: "(O)174", label: "大鸡蛋", sourceLabel: "原版" },
    { id: "native:literal", label: "[a.*] <name>" },
  ],
  "(O)176",
);
$("query").click();
assert.equal($("list").children.length, 3);
assert.equal(
  $("list").querySelectorAll("mark").length,
  0,
  "Opening a selected label uses an empty local text query",
);
$("query").value = "鸡蛋";
$("query").dispatchEvent({ type: "input" });
assert.equal($("list").children.length, 2);
assert.deepEqual(
  [...$("list").querySelectorAll("mark")].map((node) => node.textContent),
  ["鸡蛋", "鸡蛋"],
);
assert.equal(
  $("list").children[1].getAttribute("data-guide-choice-id"),
  "(O)174",
);
$("list").children[1].click();
assert.equal(selected, "(O)174");
assert.equal($("query").value, "大鸡蛋");
$("query").click();
$("query").value = "[a.*]";
$("query").dispatchEvent({ type: "input" });
assert.equal($("list").children.length, 1);
assert.equal($("list").querySelector("mark").textContent, "[a.*]");
assert.equal(
  $("list").querySelector("name"),
  null,
  "Authored option labels remain text",
);
choices.dispose();
assert.equal($("popup").hidden, true);
console.log(
  "PASS literal whole-query priority, Unicode-safe text spans, escaped " +
    "DOM text, clear/reset and actual single-choice native " +
    "identity/highlight behavior.",
);
