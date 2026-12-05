// Public offline helper contracts; independent fixtures, no actual index required.
"use strict";
const assert = require("node:assert/strict");
const { createEnvironment } = require("../helpers/dom-environment.cjs");
const Fixtures = require("../helpers/handbook-fixtures.cjs");
const expected = ["environment", "createEnvironment"];
assert.deepEqual(
  Object.keys(require("../helpers/dom-environment.cjs")).sort(),
  expected.sort(),
);
const stats = { created: 0, storageWrites: 0, writtenKeys: [] };
const html = [
  '<html data-app-kind="test" data-guide-profile="modded">',
  "<body>",
  '<div id="parent">',
  '<button id="child">Click</button>',
  "</div>",
  '<script id="raw" type="application/json">{"text":"<>&\\""}</script>',
  `<script>
      window.payload = JSON.parse(
        document.getElementById("raw").textContent,
      );
      window.create = () => document.createElement("small");
      window.save = () => localStorage.setItem("test", "yes");
      </script>`,
  "</body>",
  "</html>",
].join("");
const storage = new Map();
const app = createEnvironment({ stats, bubbleClicks: true })(html, storage);
assert.equal(app.doc.documentElement.dataset.guideProfile, "modded");
assert.equal(app.context.window.payload.text, '<>&"');
assert.equal(
  app.context.window,
  app.context,
  "Browser window and globalThis share the same global object",
);
const disclosure = app.doc.createElement("details");
disclosure.open = true;
assert(disclosure.hasAttribute("open"));
disclosure.open = false;
assert(!disclosure.hasAttribute("open"));
let removedCalls = 0;
const callback = () => removedCalls++;
app.context.window.addEventListener("removed", callback);
app.context.window.removeEventListener("removed", callback);
for (const fn of app.handlers.removed || []) {
  fn();
}
assert.equal(removedCalls, 0);
const before = stats.created;
app.context.window.create();
assert.equal(stats.created, before + 1);
app.context.window.save();
assert.equal(storage.get("test"), "yes");
assert.equal(stats.storageWrites, 1);
assert.deepEqual(stats.writtenKeys, ["test"]);
const calls = [];
app.doc
  .getElementById("parent")
  .addEventListener("click", () => calls.push("parent"));
app.doc
  .getElementById("child")
  .addEventListener("click", () => calls.push("child"));
app.doc.getElementById("child").click();
assert.deepEqual(calls, ["child", "parent"]);
app.doc.getElementById("child").hidden = true;
assert(app.doc.getElementById("child").hasAttribute("hidden"));
app.doc.getElementById("child").hidden = false;
assert(!app.doc.getElementById("child").hasAttribute("hidden"));
const overrides = createEnvironment({
  jsonValues: { raw: { replacement: true } },
})(html);
assert.equal(overrides.context.window.payload.replacement, true);
assert.equal(storage.get("test"), "yes");
assert.equal(
  overrides.doc.createElement("iframe").contentWindow.postMessage(),
  undefined,
  "Browser-shaped iframe host exists without executing child scripts",
);
const nullCodec = createEnvironment({ DecompressionStream: null })(
  "<html><body><script>window.codec=DecompressionStream;</script></body></html>",
);
assert.equal(
  nullCodec.context.window.codec,
  null,
  "Explicit unsupported codec must not fall back to native",
);
assert.equal(
  app.context.window.frameElement,
  null,
  "No embedded context is invented for a standalone fixture",
);
const pageContext = { schemaVersion: 1, contentPacks: ["MC"] };
const embedded = createEnvironment({ pageContext })(
  [
    "<html>",
    "<body>",
    `<script>
      window.embeddedContext = JSON.parse(
        window.frameElement.getAttribute("data-guide-page-context"),
      );
      </script>`,
    "</body>",
    "</html>",
  ].join(""),
);
assert.equal(
  JSON.stringify(embedded.context.window.embeddedContext),
  JSON.stringify(pageContext),
);
assert.equal(
  embedded.context.window.frameElement.getAttribute("undeclared"),
  null,
);
assert.throws(
  () => createEnvironment({ jsonValues: { missing: {} } })(html),
  /Missing JSON script/,
);
const inert = [
  '<template id="guide-piece-0" data-guide-piece="markup">',
  "<noscript data-guide-source>\n<!--guide-piece:guide-piece-0:start-->",
  '<div id="inactive">raw &amp;</div>',
  `<script>
      window.inertRan = true;
      </script>`,
  '<script id="raw" type="application/json">{"inactive":true}</script>',
  "<!--guide-piece:guide-piece-0:end-->\n</noscript>",
  "</template>",
].join("");
const shell = createEnvironment()(
  "<html><body>" +
    inert +
    "<script>window.outsideRan=true;</script></body></html>",
);
assert.equal(shell.context.window.outsideRan, true);
assert.equal(shell.context.window.inertRan, undefined);
assert.equal(
  shell.doc.getElementById("inactive"),
  null,
  "Inert source has no active document IDs",
);
const host = shell.doc.getElementById("guide-piece-0");
assert(host.content.children[0].textContent.includes("raw &amp;"));
const injected = createEnvironment({
  templateValues: { "guide-piece-0": "explicit source" },
})("<html><body>" + inert + "</body></html>");
assert.equal(
  injected.doc.getElementById("guide-piece-0").content.children[0].textContent,
  "explicit source",
);
const identified = createEnvironment()(
  "<html><body>" +
    inert +
    [
      '<script id="app-script">window.identifiedRan=true;</script>',
      '<script type="application/javascript">window.typedRan=true;</script>',
      '<script type="text/plain">throw new Error("inactive type");</script>',
      "</body>",
      "</html>",
    ].join(""),
);
assert.equal(identified.context.window.identifiedRan, true);
assert.equal(identified.context.window.typedRan, true);
assert.equal(
  identified.context.window.inertRan,
  undefined,
  "Identified executable scripts cannot make template children active",
);
const width =
  "<html><body><script>window.fitReportTable=fit;window.bad=true;</script></body></html>";
assert.doesNotThrow(() => createEnvironment({ skipAutowidth: true })(width));
assert.throws(() => createEnvironment()(width), /fit/);
const data = '<script id="input" type="application/json">{"a":4}</script>';
assert.deepEqual(Fixtures.json(data, "input"), { a: 4 });
const table =
  '<tr data-plant-id="472"><td>kept</td></tr><tr data-plant-id="499"><td>removed</td></tr>';
const pruned = Fixtures.plantingFixture(
  table,
  [
    { label: "keep", name: "keep", seed: "472" },
    { label: "remove", name: "remove", seed: "499" },
  ],
  new Set(["472"]),
);
assert(pruned.includes("kept"));
assert(!pruned.includes("removed"));
const {
  readPriorityRecord,
  createPriorityRecordReader,
} = require("../helpers/read-priority-records.cjs");
assert.throws(
  () => readPriorityRecord({ dataset: { record: "{}" } }),
  /Missing processing record reference/,
);
const packed =
  '<script id="priority-record-data" type="application/json">[{"plantingId":"472"}]</script>';
assert.deepEqual(
  createPriorityRecordReader(packed)(
    '<span class="priority-record" data-record-id="0"></span>',
  ),
  { plantingId: "472" },
);
const {
  readPriorityRouteRows,
} = require("../helpers/read-priority-records.cjs");
const rowSource = "<tr><td>🍓 &amp; 中文</td></tr>";
const sourceManifest = {
  sourceId: "priority-row-sources",
  unit: "utf16-code-unit",
  newline: "LF",
  ranges: [[0, rowSource.length]],
};
const sourceHTML =
  '<script id="priority-row-manifest" type="application/json">' +
  JSON.stringify(sourceManifest) +
  '</script><script id="priority-row-sources" type="text/plain">' +
  rowSource +
  '</script><script id="priority-route-priority-spring" type="application/json">[0]</script>';
assert.equal(
  readPriorityRouteRows(sourceHTML, "priority-spring"),
  rowSource,
  "Current explicit UTF16 source ranges preserve astral characters and literal HTML",
);
const sourceDocument = createEnvironment()(
  "<html><body>" + sourceHTML + "</body></html>",
);
assert.equal(
  sourceDocument.doc.getElementById("priority-row-sources").textContent,
  rowSource,
);
assert.equal(
  sourceDocument.doc.querySelectorAll("tr").length,
  0,
  "Raw source is inert until the real controller mounts selected IDs",
);
assert.throws(
  () =>
    readPriorityRouteRows(
      sourceHTML.replace(
        '"ranges":[[0,' + rowSource.length + "]]",
        '"ranges":[[0,1]]',
      ),
      "priority-spring",
    ),
  /Incomplete processing row sources/,
);
assert.throws(
  () =>
    readPriorityRouteRows(
      sourceHTML.replace(">[0]</script>", ">[1]</script>"),
      "priority-spring",
    ),
  /Missing processing row source/,
);
assert.equal(
  Fixtures.plantingFixture(
    "<tr><td>remove</td></tr>",
    [{ label: "remove", seed: "499" }],
    new Set(["472"]),
  ),
  "<tr><td>remove</td></tr>",
  "Labels never substitute for stable row identities",
);
// Current cooking transport is decoded independently, only for its own host.
const { gzipSync } = require("node:zlib");
const CookingPayload = require("../helpers/read-cooking-data.cjs");
const cookingFacts = {
  profile: "vanilla",
  name: "料理🍓<标签>",
  values: [null, true, false, 1, 1.25],
  nested: { id: "(O)395", empty: [] },
};
const cookingBody = JSON.stringify(cookingFacts).replaceAll("<", "\\u003c");
const wrapCooking = (body) => ({
  format: "stardew-cooking-data-gzip",
  bytes: Buffer.byteLength(body),
  data: gzipSync(body).toString("base64"),
});
const cookingWrapper = wrapCooking(cookingBody);
const cookingHost = (
  wrapper = cookingWrapper,
  id = "cooking-data",
  type = "application/json",
) =>
  '<script id="' +
  id +
  '" type="' +
  type +
  '">' +
  JSON.stringify(wrapper) +
  "</script>";
assert.deepEqual(CookingPayload.readCookingData(cookingHost()), cookingFacts);
assert.deepEqual(Fixtures.json(cookingHost(), "cooking-data"), cookingFacts);
assert.deepEqual(
  Fixtures.json(cookingHost(cookingWrapper, "ordinary-data"), "ordinary-data"),
  cookingWrapper,
  "Ordinary JSON does not gain compressed transport support",
);
for (const wrapper of [
  cookingFacts,
  [],
  { ...cookingWrapper, format: "forged" },
  { ...cookingWrapper, extra: true },
  Object.fromEntries(
    Object.entries(cookingWrapper).filter(([key]) => key !== "bytes"),
  ),
  ...[
    "10",
    true,
    false,
    null,
    0,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
    cookingWrapper.bytes - 1,
  ].map((bytes) => ({ ...cookingWrapper, bytes })),
  ...[
    null,
    [],
    "",
    "!!!!",
    "H4t=",
    cookingWrapper.data + "\n",
    Buffer.from("{}").toString("base64"),
    Buffer.from(cookingWrapper.data, "base64")
      .subarray(0, -3)
      .toString("base64"),
  ].map((data) => ({ ...cookingWrapper, data })),
  ...[
    '{"profile":"vanilla","id":1,"id":2}',
    '{"profile":"vanilla","nested":{"id":1,"\\u0069d":2}}',
    '{"profile":"vanilla"} trailing',
    '{"profile":"vanilla","value":NaN}',
    '{"profile":"vanilla","value":1e400}',
    "null",
    "[]",
    Buffer.from([239, 187, 191, 123, 125]),
    Buffer.from([123, 34, 110, 34, 58, 34, 255, 34, 125]),
  ].map(wrapCooking),
]) {
  assert.throws(() => CookingPayload.readCookingData(cookingHost(wrapper)));
}
assert.throws(
  () =>
    CookingPayload.decodeCookingPayload(
      JSON.stringify(cookingWrapper).slice(0, -1) +
        ',"bytes":' +
        cookingWrapper.bytes +
        "}",
    ),
  /Duplicate/,
);
assert.throws(
  () => CookingPayload.readCookingData(cookingHost() + cookingHost()),
  /duplicate/,
);
assert.throws(
  () =>
    CookingPayload.readCookingData(
      cookingHost(cookingWrapper, "cooking-data", "text/plain"),
    ),
  /application\/json/,
);
assert.throws(
  () =>
    CookingPayload.readCookingData(
      cookingHost(cookingWrapper, "ordinary-data"),
    ),
  /Missing/,
);
const parser = createEnvironment()(
  [
    "<html>",
    "<body>",
    `<script>
      window.parserState = document.readyState;
      document.addEventListener("DOMContentLoaded", () => {
        window.parsedState = document.readyState;
      });
      </script>`,
    "</body>",
    "</html>",
  ].join(""),
);
assert.equal(parser.context.parserState, "loading");
assert.equal(parser.context.parsedState, "interactive");
assert.equal(parser.doc.readyState, "complete");
assert.equal(embeddedFrameState(), true);
function embeddedFrameState() {
  const probe = createEnvironment({
    pageContext: { schemaVersion: 1, contentPacks: null },
  })("<html><body></body></html>");
  return (
    probe.context.frameElement.isConnected && !probe.context.frameElement.hidden
  );
}
console.log(
  "PASS: public DOM/fixture contracts, raw JSON, explicit overrides, " +
    "counters, bubbling, boolean state, script scope and pruning",
);
