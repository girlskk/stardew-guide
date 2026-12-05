// Explicit content projection and lazy DOM rows, with independent fixture expectations.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const M = require("../../web/pc/features/crops/content-model.js");
const Input = require("../../web/pc/contracts/effective-input.js");
const work = path.resolve(__dirname, "../..");
const modes = ["none", "nonartisan", "artisan", "rancher"];
const meta = {
  plants: {
    "plant:with:colon": {
      pack: "V",
      kind: "作物",
      kindId: "crop",
      produceTypeIds: ["category:-75"],
      regrow: 0,
      growth: 4,
      harvests: 3,
      seedCost: 0,
    },
    wood: {
      pack: "V",
      kind: "灌木",
      kindId: "bush",
      produceTypeIds: ["category:-79"],
      regrow: 0,
      growth: 112,
      harvests: 4,
      seedCost: 5000,
    },
    hidden: {
      pack: "MC",
      kind: "作物",
      kindId: "crop",
      produceTypeIds: ["category:-75"],
      regrow: 0,
      growth: 4,
      harvests: 3,
      seedCost: 20,
    },
  },
  items: { "item:with:colon": "V", woodItem: "V", hiddenItem: "MC" },
  machines: { jar: "V", smoker: "AM" },
};
const route = (machines, net, contentPacks = []) => ({
  machines,
  net,
  contentPacks,
  path: machines.join(" then "),
  time: "1 day",
  work: Object.fromEntries(machines.map((id) => [id, { days: 1, batches: 1 }])),
  coalUnits: machines.includes("smoker") ? 1 : 0,
  coalReferencePrice: 15,
});
const base = {
  selectionPlans: {
    "plant:with:colon": [
      { item: "item:with:colon", name: "Item", amount: 1, raw: 10 },
    ],
    wood: [{ item: "woodItem", name: "Wood", amount: 1, raw: 20 }],
    hidden: [{ item: "hiddenItem", name: "Hidden", amount: 1, raw: 5 }],
  },
  selectionRoutes: {
    "item:with:colon": [route(["jar"], 30), route(["smoker"], 60, ["AM"])],
    woodItem: [route(["jar"], 40)],
    hiddenItem: [route(["jar"], 20)],
  },
};
const methods = {
  selectionDevices: [
    { id: "raw", chain: false, machines: [] },
    { id: "jar", chain: false, machines: ["jar"] },
    { id: "smoker", chain: false, machines: ["smoker"] },
    { id: "chain:jar|smoker", chain: true, machines: ["jar", "smoker"] },
  ],
  machineNames: { jar: "Jar", smoker: "Smoker" },
  professions: Object.fromEntries(modes.map((mode) => [mode, base])),
  bearProfessions: {
    none: {
      selectionPlans: {
        "plant:with:colon": [
          { item: "item:with:colon", name: "Item", amount: 1, raw: 70 },
        ],
      },
    },
  },
  plantingMetadata: meta.plants,
};
const record = (plantingId, itemId, cropKey, machine, contentPacks = []) => ({
  plantingId,
  itemId,
  cropKey,
  machine,
  selectionId: machine,
  machineIds: [machine],
  products: [{ itemId: "known", count: 1 }],
  contentPacks,
  id: JSON.stringify([
    plantingId,
    itemId,
    [[machine, "rule", itemId, 0, 1, 1]],
  ]),
  none: false,
  work: 1,
  bulk: false,
  rawPrices: { none: 10, nonartisan: 11, artisan: 11, rancher: 10 },
  salePrices: { none: 20, nonartisan: 20, artisan: 20, rancher: 20 },
  auxiliaryCosts: { none: 15, nonartisan: 15, artisan: 15, rancher: 15 },
  coalUnits: 1,
  coalReferencePrice: 15,
  auxiliaries: [{ item: "382", count: 1 }],
  timings: [{ machine, input: 1, output: 1 }],
  batchDays: 1,
  batchInput: 1,
  batchOutput: 1,
});
const records = [
  record("plant:with:colon", "item:with:colon", "opaque group", "smoker", [
    "AM",
  ]),
  record("hidden", "hiddenItem", "hidden group", "jar"),
  record("wood", "woodItem", "wood group", "jar"),
];
records[0].bearValues = {
  rawPrices: { none: 30, nonartisan: 33, artisan: 33, rancher: 30 },
  salePrices: { none: 50 },
  auxiliaryCosts: { none: 99 },
};
const input = {
  methods,
  unlocks: [{ seed: "plant:with:colon" }, { seed: "wood" }, { seed: "hidden" }],
  transition: { spring: [{ seed: "hidden" }, { seed: "plant:with:colon" }] },
  registry: records,
  index: {
    "priority-spring": [
      [0, "Colon item", "Smoke"],
      [1, "Hidden", "Jar"],
      [2, "Wood", "Jar"],
    ],
  },
};
const before = JSON.stringify(input);
const metadataBefore = JSON.stringify(meta);
const projected = M.project(input, meta, []);
assert.equal(
  JSON.stringify(input),
  before,
  "Projection does not mutate records, routes, methods, or indices",
);
assert.equal(JSON.stringify(meta), metadataBefore);
assert.equal(
  Object.hasOwn(projected.methods, "options"),
  false,
  "One canonical way catalogue replaces the retired method list",
);
assert.deepEqual(
  projected.methods.selectionDevices.map((device) => device.id),
  ["raw", "jar"],
);
assert.deepEqual(Object.keys(projected.methods.machineNames), ["jar"]);
assert.deepEqual(projected.unlocks, [
  { seed: "plant:with:colon" },
  { seed: "wood" },
]);
assert.deepEqual(projected.transition, {
  spring: [{ seed: "plant:with:colon" }],
});
assert.equal(
  Object.hasOwn(projected.methods.professions.none, "plants"),
  false,
);
assert.equal(Object.hasOwn(projected.methods, "plants"), false);
assert.equal(Object.hasOwn(projected.methods, "selectionPlans"), false);
assert.equal(
  projected.methods.professions.none.selectionPlans.hidden,
  undefined,
);
for (const mode of modes) {
  assert.deepEqual(
    projected.methods.professions[mode].selectionRoutes["item:with:colon"],
    [base.selectionRoutes["item:with:colon"][0]],
  );
  assert.deepEqual(
    projected.methods.professions[mode].selectionPlans.wood,
    base.selectionPlans.wood,
    "Content selection preserves canonical facts for the application",
  );
}
assert.deepEqual(
  projected.methods.bearProfessions.none.selectionPlans["plant:with:colon"],
  methods.bearProfessions.none.selectionPlans["plant:with:colon"],
);
assert.equal(
  Object.hasOwn(projected, "fields"),
  false,
  "Content selection does not duplicate application calculations",
);
for (const kind of ["Renamed", "作物", undefined]) {
  const changed = JSON.parse(metadataBefore);
  for (const plant of Object.values(changed.plants)) {
    if (kind === undefined) {
      delete plant.kind;
    } else {
      plant.kind = kind;
    }
  }
  const actual = M.project(input, changed, []);
  assert.deepEqual(
    actual.methods,
    projected.methods,
    "Display kind does not affect content identity or visibility",
  );
}
assert.deepEqual(projected.index["priority-spring"], [
  [3, "Colon item", "未选择可显示的加工路线"],
  [2, "Wood", "Jar"],
]);
assert.deepEqual(projected.routeRows["priority-spring"], {
  recordIds: [3, 2],
  fallbacks: [{ sourceRecordId: 0, recordId: 3, name: "Colon item" }],
});
const fallback = projected.registry[3];
assert.equal(fallback.itemId, "item:with:colon");
assert.equal(fallback.plantingId, "plant:with:colon");
assert.equal(
  fallback.id,
  JSON.stringify(["plant:with:colon", "item:with:colon", null]),
);
assert.equal(fallback.none, true);
assert.equal(fallback.selectionId, "none");
assert.equal(Object.hasOwn(fallback, "owned"), false);
assert.equal(Object.hasOwn(fallback, "public"), false);
assert.equal(Object.hasOwn(fallback, "available"), false);
assert.equal(fallback.work, 0);
assert.equal(fallback.coalUnits, 0);
assert.equal(fallback.coalReferencePrice, 0);
for (const key of ["batchDays", "batchInput", "batchOutput"]) {
  assert.equal(Object.hasOwn(fallback, key), false);
}
assert.deepEqual(fallback.auxiliaries, []);
assert.deepEqual(fallback.timings, []);
assert.deepEqual(fallback.professionValues.artisan, [11, null, null, null]);
assert.deepEqual(fallback.bearValues, {
  rawPrices: records[0].bearValues.rawPrices,
  professionValues: {
    none: [30, null, null, null],
    nonartisan: [33, null, null, null],
    artisan: [33, null, null, null],
    rancher: [30, null, null, null],
  },
});
assert.deepEqual(fallback.machineIds, []);
assert.deepEqual(fallback.products, []);
assert.deepEqual(
  M.project(input, meta, ["AM"]).methods.professions.none.selectionRoutes[
    "item:with:colon"
  ],
  base.selectionRoutes["item:with:colon"],
  "Enabled content exposes both canonical routes without selecting a recommendation",
);
const full = M.project(input, meta, ["AM", "MC"]);
assert.equal(full.index["priority-spring"].length, 3);
assert.equal(full.registry.length, 3);
const rawOnly = {
  ...records[0],
  none: true,
  machine: "none",
  selectionId: "none",
  machineIds: [],
  products: [],
  contentPacks: [],
};
const rawProjection = M.project(
  {
    registry: [rawOnly],
    index: { "priority-all": [[0, "Colon item", "No original recipe"]] },
  },
  meta,
  [],
);
assert.equal(rawProjection.registry.length, 1);
assert.equal(rawProjection.registry[0], rawOnly);
assert.deepEqual(rawProjection.index["priority-all"], [
  [0, "Colon item", "No original recipe"],
]);
assert.deepEqual(
  rawProjection.routeRows["priority-all"].fallbacks,
  [],
  "An original no-route record is retained without duplicating a fallback",
);
const competing = M.project(
  {
    registry: [
      records[0],
      {
        ...records[0],
        machine: "jar",
        selectionId: "jar",
        machineIds: ["jar"],
        contentPacks: [],
      },
    ],
    index: {
      "priority-all": [
        [0, "Colon item", "Hidden smoker"],
        [1, "Colon item", "Visible jar"],
      ],
    },
  },
  meta,
  [],
);
assert.deepEqual(competing.index["priority-all"], [
  [1, "Colon item", "Visible jar"],
]);
assert.equal(
  competing.registry.length,
  2,
  "An allowed alternate route prevents a synthetic fallback",
);
for (const field of ["itemId", "plantingId"]) {
  for (const value of [undefined, null, "", "   ", "\t\n", 1]) {
    assert.throws(
      () =>
        M.project(
          { ...input, registry: [{ ...records[0], [field]: value }] },
          meta,
          [],
        ),
      /explicit plantingId and itemId/,
      "Never infer an item ID from cropKey",
    );
  }
}
const { environment } = require("../helpers/dom-environment.cjs");
const {
  readPriorityRouteRows,
} = require("../helpers/read-priority-records.cjs");
const searchSource = fs.readFileSync(
  path.join(work, "web/pc/ui/search-text.js"),
  "utf8",
);
const dialogChromeSource = fs.readFileSync(
  path.join(work, "web/pc/ui/dialog-chrome.js"),
  "utf8",
);
const semanticSource = fs.readFileSync(
  path.join(work, "web/pc/ui/semantic-columns.js"),
  "utf8",
);
const source = fs.readFileSync(
  path.join(work, "web/pc/features/crops/content-view.js"),
  "utf8",
);
const modelSource = fs.readFileSync(
  path.join(work, "web/pc/features/crops/content-model.js"),
  "utf8",
);
const costSource = fs.readFileSync(
  path.join(work, ".build/pc/browser-runtime/processing-costs.js"),
  "utf8",
);
const acquisitionSource = fs.readFileSync(
  path.join(work, "web/pc/features/crops/acquisition.js"),
  "utf8",
);
const inputSource = fs.readFileSync(
  path.join(work, "web/pc/features/crops/inputs.js"),
  "utf8",
);
const effectiveSource = fs.readFileSync(
  path.join(work, "web/pc/contracts/effective-input.js"),
  "utf8",
);
const json = (id, data) =>
  '<script id="' +
  id +
  '" type="application/json">' +
  JSON.stringify(data).replaceAll("<", "\\u003c") +
  "</script>";
for (const selected of [null, [...Input.packIds]]) {
  const context = Input.create({
    environment: "modded",
    contentPacks: selected,
  });
  const host = {
    GuideEffectiveInput: Input,
    GuideCropInput: Input.define(context, {}, {}),
    document: {
      getElementById() {
        throw new Error("Full content must not read JSON");
      },
      querySelector() {
        throw new Error("Full content must not read metadata");
      },
    },
  };
  host.window = host;
  vm.runInNewContext(source, host);
  assert.equal(typeof host.GuideCropContent.projectRouteRows, "function");
  host.GuideCropContent.projectRouteRows("missing", {});
}
{
  const columns = ["raw", "jar", "smoker", "chain:jar|smoker", "best"];
  const matrix =
    '<table data-machine-ids="' +
    JSON.stringify(columns).replaceAll('"', "&quot;") +
    '"><thead><tr>' +
    columns.map((id) => '<th data-column-id="' + id + '"></th>').join("") +
    "</tr></thead><tbody><tr>" +
    columns.map((id) => '<td data-column-id="' + id + '"></td>').join("") +
    "</tr></tbody></table>";
  const projectedPage = environment(
    "<html><body>" +
      json("planting-catalogue-data", {
        profile: "modded",
        plants: Object.entries(meta.plants).map(([id, value]) => ({
          id,
          pack: value.pack,
        })),
        sources: [
          { id: "V", label: "Native source <&>" },
          { id: "MC", label: "Hidden source" },
        ],
      }) +
      json("crop-content-data", meta) +
      json("planting-method-data", methods) +
      json("planting-unlock-data", input.unlocks) +
      matrix +
      "<script>window.GUIDE_CONTENT_PACKS=[];</script><script>" +
      effectiveSource +
      "</script><script>" +
      modelSource +
      "</script><script>" +
      inputSource +
      "</script><script>" +
      source +
      "</script></body></html>",
  );
  const table = projectedPage.doc.querySelector("table");
  assert.deepEqual(
    JSON.parse(table.dataset.machineIds),
    ["raw", "jar", "best"],
    "A multi-step column is retained only when its complete native way survives content projection",
  );
  assert.deepEqual(
    table.querySelectorAll("thead th").map((cell) => cell.dataset.columnId),
    ["raw", "jar", "best"],
  );
  assert.deepEqual(
    table.querySelectorAll("tbody td").map((cell) => cell.dataset.columnId),
    ["raw", "jar", "best"],
  );
}
const acquisition = {
  "plant:with:colon": {
    name: "Colon item",
    summary: "Source <&>",
    inlineNotes: ["One note"],
    notes: [],
    plantingNotes: [],
  },
  wood: {
    name: "Wood",
    summary: "Wood source",
    inlineNotes: [],
    notes: [],
    plantingNotes: [],
  },
};
const rows =
  '<tr><td data-column-id="name">' +
  '<span class="priority-record" data-record-id="0"></span>Colon item' +
  '</td><td data-column-id="acquisition">Wrong copied source</td></tr>' +
  '<tr><td><span class="priority-record" data-record-id="1"></span>Hidden' +
  '</td></tr><tr><td><span class="priority-record" data-record-id="2">' +
  "</span>Wood</td></tr>";
const poolRows = [...rows.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)].map(
  (match) => match[0],
);
const rowSource = poolRows.join("\n");
const ranges = [];
let offset = 0;
for (const row of poolRows) {
  ranges.push([offset, row.length]);
  offset += row.length + 1;
}
const html =
  "<html><body>" +
  json("planting-catalogue-data", {
    profile: "modded",
    plants: Object.entries(meta.plants).map(([id, value]) => ({
      id,
      pack: value.pack,
    })),
    sources: [
      { id: "V", label: "Native source <&>" },
      { id: "MC", label: "Hidden source" },
    ],
  }) +
  json("crop-content-data", meta) +
  json("plant-acquisition-data", acquisition) +
  json("priority-record-data", records) +
  json("priority-route-index", input.index) +
  json("priority-row-manifest", {
    sourceId: "priority-row-sources",
    unit: "utf16-code-unit",
    newline: "LF",
    ranges,
  }) +
  '<script id="priority-row-sources" type="text/plain">' +
  rowSource +
  "</script>" +
  ["spring", "summer", "fall", "winter", "all"]
    .map((season) =>
      json(
        "priority-route-priority-" + season,
        season === "spring" ? [0, 1, 2] : [],
      ),
    )
    .join("") +
  '<table><tbody id="route-body"></tbody></table><script>window.GUIDE_CONTENT_PACKS=[];</script><script>' +
  semanticSource +
  "</script><script>" +
  costSource +
  "</script><script>" +
  effectiveSource +
  "</script><script>" +
  modelSource +
  "</script><script>" +
  inputSource +
  "</script><script>" +
  searchSource +
  "</script><script>" +
  dialogChromeSource +
  "</script><script>" +
  acquisitionSource +
  "</script><script>" +
  source +
  "</script></body></html>";
const { doc, context } = environment(html);
const body = doc.getElementById("route-body");
const deferred = doc.getElementById("priority-route-priority-spring");
assert.equal(
  body.rows.length,
  0,
  "Content entry does not parse any deferred route bodies",
);
assert.deepEqual(
  JSON.parse(deferred.textContent),
  [0, 1, 2],
  "Deferred IDs remain unchanged until opened",
);
assert.equal(
  doc.getElementById("priority-row-sources").textContent,
  rowSource,
  "Literal row source remains inert",
);
body.innerHTML = readPriorityRouteRows(html, "priority-spring");
const keptNode = body.rows[2];
context.GuideCropContent.projectRouteRows("priority-spring", body);
assert.equal(body.rows.length, 2);
assert.equal(
  body.rows[1],
  keptNode,
  "Allowed lazy route retains its actual row",
);
assert.equal(
  body.rows[0].querySelector(".priority-record").dataset.recordId,
  "3",
);
assert.equal(
  body.rows[0].querySelector('[data-column-id="source"]').textContent,
  "Native source <&>",
  "Fallback projects the explicitly ID-linked native content source",
);
assert.equal(
  body.rows[0].querySelector('[data-column-id="acquisition"]'),
  null,
  "Fallback has no retired acquisition column",
);
assert.equal(body.rows[0].querySelector(".plant-acquisition-link"), null);
assert.equal(body.rows[0].querySelector("details"), null);
assert.equal(body.rows[0].querySelectorAll("td").length, 13);
assert.throws(
  () => context.GuideCropContent.projectRouteRows("missing", body),
  /Missing explicit content route projection/,
);
body.innerHTML = rows.replace('data-record-id="0"', 'data-record-id="invalid"');
assert.throws(
  () => context.GuideCropContent.projectRouteRows("priority-spring", body),
  /explicit processing content row identity/,
);
body.innerHTML = rows.replace(
  /<tr><td><span class="priority-record" data-record-id="2">[\s\S]*$/,
  "",
);
assert.throws(
  () => context.GuideCropContent.projectRouteRows("priority-spring", body),
  /differ from explicit route index/,
);
// Source, inline-only and per-button context notes remain complete in the one
// existing details dialog; no disclosure, hidden copy or view state survives.
{
  const entries = {
    A: {
      name: "实际植物A",
      summary: "获取A",
      notes: ["完整步骤", "重复信息"],
      inlineNotes: ["仅行内前提", "重复信息", "种植限制"],
      plantingNotes: ["种植限制", "重复信息"],
    },
    B: {
      name: "实际植物B",
      summary: "获取B",
      notes: ["B完整步骤"],
      inlineNotes: [],
      plantingNotes: [],
    },
  };
  const before = JSON.stringify(entries);
  const setup = `<script>
      window.acquisitionActive = true;
      window.GuidePage = { isActive: () => window.acquisitionActive };
      window.reportVisibility = {
        register() {
          throw Error("Retired note folding must not subscribe");
        },
      };
    </script>`;
  const explicitInput = `<script>
    window.GuideCropInput = GuideEffectiveInput.define(
      GuideEffectiveInput.create({ environment: "vanilla", contentPacks: null }),
      { acquisitions: ${JSON.stringify(entries)} },
    );
  </script>`;
  const e = environment(
    "<html><body>" +
      json("plant-acquisition-data", {
        A: { summary: "This carrier is not a second input" },
      }) +
      setup +
      "<script>" +
      effectiveSource +
      "</script><script>" +
      searchSource +
      "</script><script>" +
      dialogChromeSource +
      "</script><script>" +
      acquisitionSource +
      "</script>" +
      explicitInput +
      "</body></html>",
  );
  const api = e.context.GuidePlantAcquisition;
  const readTexts = () =>
    e.doc
      .getElementById("plant-acquisition-dialog")
      .querySelectorAll("p")
      .map((element) => element.textContent);
  const click = (button) =>
    button.dispatchEvent({ type: "click", bubbles: true, preventDefault() {} });
  assert.equal(
    api.readData(),
    e.context.GuideCropInput.facts.acquisitions,
    "The lazy source adapter retains the single effective input object",
  );
  const first = api.createCell("A", api.readEntry("A"), [
    "当前季节",
    "未选设备，展示直卖",
    "仅行内前提",
    "当前季节",
    "",
  ]);
  const second = api.createCell("A", api.readEntry("A"), ["其他视图上下文"]);
  e.doc.body.append(first, second);
  for (const cell of [first, second]) {
    assert.equal(cell.querySelectorAll("button").length, 1);
    assert.equal(cell.querySelectorAll("details,summary,small").length, 0);
  }
  assert.equal(Object.hasOwn(api, "resetNotes"), false);
  const firstButton = first.querySelector("button");
  click(firstButton);
  let dialog = e.doc.getElementById("plant-acquisition-dialog");
  assert(dialog.open);
  assert.equal(dialog.dataset.plantingId, "A");
  assert.deepEqual(readTexts(), [
    "获取A",
    "完整步骤",
    "重复信息",
    "仅行内前提",
    "种植限制",
    "当前季节",
    "未选设备，展示直卖",
  ]);
  dialog.close();
  click(second.querySelector("button"));
  assert.deepEqual(readTexts(), [
    "获取A",
    "完整步骤",
    "重复信息",
    "仅行内前提",
    "种植限制",
    "其他视图上下文",
  ]);
  dialog.close();
  assert(api.open("A"));
  assert.deepEqual(
    readTexts(),
    ["获取A", "完整步骤", "重复信息", "仅行内前提", "种植限制"],
    "Public entity navigation does not inherit prior button context",
  );
  dialog.close();
  assert(api.open("B", firstButton));
  assert.deepEqual(
    readTexts(),
    ["获取B", "B完整步骤"],
    "A trigger from another native planting cannot supply its context",
  );
  assert.equal(
    JSON.stringify(api.readData()),
    before,
    "Dialog context never mutates canonical acquisition facts",
  );
  let focuses = 0;
  Object.defineProperty(firstButton, "focus", {
    configurable: true,
    value: () => focuses++,
  });
  api.open("A", firstButton);
  dialog.close();
  dialog.dispatchEvent({ type: "close" });
  assert.equal(
    focuses,
    1,
    "An active source action receives focus after closing",
  );
  api.open("A", firstButton);
  e.context.acquisitionActive = false;
  dialog.close();
  dialog.dispatchEvent({ type: "close" });
  assert.equal(
    focuses,
    1,
    "Deactivation must not return focus to an inactive page",
  );
  assert.equal(api.open("A", firstButton), false);
  click(firstButton);
  assert(!dialog.open);
  e.context.acquisitionActive = true;
  const oldClose = dialog.querySelector("button");
  api.dispose();
  api.dispose();
  assert.doesNotThrow(
    () => oldClose.click(),
    "A retained close button is harmless after disposal",
  );
  dialog.dispatchEvent({ type: "close" });
  assert.equal(focuses, 1);
  click(firstButton);
  assert.equal(e.doc.getElementById("plant-acquisition-dialog"), null);
  assert.equal(api.open("A", firstButton), false);
  assert.throws(() => api.readData(), /disposed/);
  assert.throws(() => api.createCell("A", entries.A), /disposed/);
}
// Widths consume the same explicit catalogue even if an inert carrier differs.
{
  const catalogue = {
    devices: [
      { id: "raw", label: "直接出售", chain: false },
      { id: "keg", label: "小桶", chain: false },
    ],
  };
  const columnsSource = fs.readFileSync(
    path.join(work, "web/pc/features/crops/columns.js"),
    "utf8",
  );
  const widthSource = fs.readFileSync(
    path.join(work, "web/pc/features/crops/workload-columns.js"),
    "utf8",
  );
  const table = (role, ids) =>
    '<table data-planting-table-role="' +
    role +
    '"><colgroup>' +
    ids.map((id) => '<col data-column-id="' + id + '">').join("") +
    "</colgroup></table>";
  const explicitInput = `<script>
    window.GuideCropInput = GuideEffectiveInput.define(
      GuideEffectiveInput.create({ environment: "vanilla", contentPacks: null }),
      { catalogue: ${JSON.stringify(catalogue)} },
    );
  </script>`;
  const e = environment(
    "<html><body>" +
      json("planting-catalogue-data", {
        devices: [{ id: "wrong", label: "Wrong carrier" }],
      }) +
      table("seasonal", ["name", "growth", "net"]) +
      table("comparison", ["name", "raw", "keg", "best", "acquisition"]) +
      "<script>" +
      effectiveSource +
      "</script>" +
      explicitInput +
      "<script>" +
      semanticSource +
      "</script><script>" +
      columnsSource +
      "</script><script>" +
      widthSource +
      "</script></body></html>",
  );
  const tables = e.doc.querySelectorAll("table");
  assert.deepEqual(
    tables[0].querySelectorAll("col").map((col) => col.style.width),
    ["220px", "110px", "190px"],
  );
  assert.equal(tables[0].style.minWidth, "520px");
  assert.deepEqual(
    tables[1].querySelectorAll("col").map((col) => col.style.width),
    ["220px", "165px", "180px", "190px", "420px"],
  );
  assert.equal(tables[1].style.minWidth, "1175px");
}
console.log(
  "PASS crop content: immutable explicit IDs, canonical fact projection, " +
    "fallback product contract, unified selections, lazy rows, structured " +
    "acquisition and exact index validation",
);
