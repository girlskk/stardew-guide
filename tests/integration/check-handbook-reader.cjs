// Independent malformed fixtures and the complete production browser reader.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {
  decodePayload,
  parseHandbook,
  extractTemplateHosts,
} = require("../helpers/read-handbook.cjs");
const scenes = ["vanilla", "modded"];
const kinds = [
  "planting",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
];
const parts = [
  "<!doctype html><html><head><style>body{color:green}</style></head><body>",
  '春夏秋冬 🌱 &amp;<span data-native-id="(O)346"></span></body></html>',
  'Mod 春夏秋冬 🌱 &amp;<span data-native-id="(O)346"></span></body></html>',
];
const page = (scene) => parts[0] + parts[scene === "vanilla" ? 1 : 2];
function pack() {
  return {
    pieces: Object.fromEntries(
      parts.map((text, n) => [
        "guide-piece-" + n,
        {
          kind: n ? "data" : "literal",
          identity: n ? "data:fixture" : "page:fixture",
          bytes: Buffer.byteLength(text),
        },
      ]),
    ),
    definitions: Object.fromEntries(
      kinds.map((kind) => [
        kind,
        {
          parts: [{ ref: "guide-piece-0" }, { input: "fixture" }],
          inputs: { fixture: "data" },
        },
      ]),
    ),
    profiles: Object.fromEntries(
      scenes.map((scene) => [
        scene,
        {
          title: scene,
          inputs: Object.fromEntries(
            kinds.map((kind) => [
              kind,
              {
                values: {
                  fixture: "guide-piece-" + (scene === "vanilla" ? 1 : 2),
                },
                bytes: Buffer.byteLength(page(scene)),
              },
            ]),
          ),
        },
      ]),
    ),
  };
}
function host(n) {
  return (
    '<template id="guide-piece-' +
    n +
    '" data-guide-piece="' +
    (n ? "data" : "literal") +
    '"><noscript data-guide-source>\n<!--guide-piece:guide-piece-' +
    n +
    ":start-->" +
    parts[n] +
    "<!--guide-piece:guide-piece-" +
    n +
    ":end-->\n</noscript></template>"
  );
}
const templates = parts.map((_, n) => host(n)).join("");
const shell =
  templates +
  '<script type="application/json" id="app-payload">' +
  JSON.stringify(pack()) +
  "</script>";
const decoded = decodePayload(pack(), templates);
for (const scene of scenes) {
  for (const kind of kinds) {
    assert.equal(decoded[scene].pages[kind], page(scene));
  }
}
assert.equal(
  parseHandbook(shell).profiles.modded.pages.cooking,
  page("modded"),
);
assert.equal(extractTemplateHosts(shell).length, 3);
assert(extractTemplateHosts(shell)[1].content.includes("&amp;"));
const rejected = [
  (p) => p.profiles.vanilla.inputs.planting.bytes++,
  (p) => p.pieces["guide-piece-0"].bytes++,
  (p) => delete p.profiles.vanilla,
  (p) => delete p.profiles.modded.inputs.cooking,
  (p) => (p.profiles.extra = {}),
  (p) => (p.profiles.vanilla.inputs.extra = {}),
  (p) => (p.profiles.modded.inputs.fish.values.fixture = "guide-piece-99"),
  (p) => (p.profiles.vanilla.inputs.animals.values = {}),
  (p) => (p.profiles.modded.inputs.animals.values.extra = "guide-piece-1"),
  (p) => (p.profiles.modded.inputs.animals.values.fixture = "guide-piece-0"),
  (p) => (p.pieces["guide-piece-1"].kind = "script"),
  (p) => (p.pieces["guide-piece-1"].identity = ""),
  (p) => (p.pieces["guide-piece-1"].extra = 1),
  (p) => delete p.definitions.fish,
  (p) => (p.definitions.extra = {}),
  (p) => (p.definitions.planting.parts = []),
  (p) => p.definitions.planting.parts.push({ ref: "guide-piece-1" }),
  (p) => p.definitions.planting.parts.push({ ref: "guide-piece-99" }),
  (p) => p.definitions.planting.parts.push({ input: "unknown" }),
  (p) =>
    p.definitions.planting.parts.push({
      input: "fixture",
      ref: "guide-piece-0",
    }),
  (p) => (p.definitions.planting.inputs.unused = "data"),
  (p) => (p.definitions.planting.inputs.fixture = "script"),
  (p) => (p.definitions.planting.inputs.fixture = "markup"),
  (p) => (p.profiles.vanilla.pages = {}),
  (p) => (p.profiles.vanilla.assemblies = {}),
  (p) => {
    for (const profile of Object.values(p.profiles)) {
      for (const record of Object.values(profile.inputs)) {
        record.values.fixture = "guide-piece-1";
      }
    }
  },
];
for (const change of rejected) {
  const payload = pack();
  change(payload);
  assert.throws(() => decodePayload(payload, templates));
}
for (const markup of [
  host(0),
  templates + host(1),
  templates.replace(
    "guide-piece:guide-piece-1:end",
    "guide-piece:guide-piece-1:bad",
  ),
]) {
  assert.throws(() => decodePayload(pack(), markup));
}
assert.throws(
  () => decodePayload({ ...pack(), unexpected: true }, templates),
  /Invalid current handbook payload fields/,
);
assert.throws(() => parseHandbook("<html></html>"));
assert.throws(() =>
  parseHandbook(
    shell + '<script id="app-payload" type="application/json">{}</script>',
  ),
);
const source = fs.readFileSync(
  path.resolve(__dirname, "../../web/pc/shell/page-reader.js"),
  "utf8",
);
function browserReader(current = pack()) {
  const nodes = extractTemplateHosts(shell).map((item) => ({
    id: item.id,
    dataset: { guidePiece: item.kind },
    content: {
      children: [
        {
          tagName: "NOSCRIPT",
          hasAttribute: (name) => name === "data-guide-source",
          textContent: item.content,
        },
      ],
    },
  }));
  let manifestReads = 0;
  let carrierReads = 0;
  const runtime = {
    window: {},
    TextEncoder,
    document: {
      getElementById(id) {
        assert.equal(id, "app-payload");
        manifestReads++;
        return { textContent: JSON.stringify(current) };
      },
      querySelectorAll(selector) {
        carrierReads++;
        return nodes.filter(
          (node) => selector === 'template[id="' + node.id + '"]',
        );
      },
    },
  };
  vm.runInNewContext(source, runtime);
  return {
    read: runtime.window.readGuidePage,
    manifest: runtime.window.readGuideManifest,
    nodes,
    reads: () => [manifestReads, carrierReads],
  };
}
const current = pack();
const runtime = browserReader(current);
const read = runtime.read;
assert.equal(runtime.manifest(), runtime.manifest());
for (const scene of scenes) {
  for (const kind of kinds) {
    assert.equal(read(kind, current.profiles[scene].inputs[kind]), page(scene));
  }
}
assert.deepEqual(
  runtime.reads(),
  [1, 3],
  "One manifest and each unique carrier are read once per document",
);
const descriptor = current.profiles.vanilla.inputs.cooking;
for (const value of [
  "old page",
  { ...descriptor, values: { fixture: "guide-piece-99" } },
  { ...descriptor, bytes: -1 },
  { ...descriptor, bytes: 1 },
  { ...descriptor, extra: true },
]) {
  assert.throws(() => read("cooking", value));
}
assert.throws(() => read("unknown", descriptor));
for (const [mutate, error] of [
  [(nodes) => nodes.push(nodes[0]), /duplicate/],
  [
    (nodes) => {
      nodes[0].dataset.guidePiece = "data";
    },
    /kind/,
  ],
  [
    (nodes) => nodes[0].content.children.push(nodes[0].content.children[0]),
    /carrier/,
  ],
]) {
  const invalid = browserReader();
  mutate(invalid.nodes);
  assert.throws(() => invalid.read("cooking", descriptor), error);
}
assert.throws(
  () =>
    browserReader({ ...pack(), unexpected: true }).read("cooking", descriptor),
  /manifest/,
);
console.log(
  "PASS: six common page definitions, two explicit input sets, exact " +
    "Unicode/entities, malformed " +
    "definitions/slots/references/kinds/markers/bytes, duplicate or " +
    "missing pieces, current-only browser and independent readers",
);
