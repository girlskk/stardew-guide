// Explicit small query fixtures run complete product modules without source rewriting.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const work = path.resolve(__dirname, "../..");
const detailDialog = fs.readFileSync(
  path.join(
    work,
    "pipeline/src/stardew_guide/render/templates/crop-detail-dialog.html",
  ),
  "utf8",
);
const sources = [
  "web/pc/ui/dialog-chrome.js",
  "web/pc/ui/search-text.js",
  "web/pc/shell/page-startup.js",
  "web/pc/contracts/page-context.js",
  ".build/pc/browser-runtime/professions.js",
  "web/pc/contracts/global-conditions.js",
  "web/pc/contracts/effective-input.js",
  "web/pc/shell/conditions-runtime.js",
  "web/pc/ui/semantic-columns.js",
  "web/pc/ui/table-toolbar.js",
  "web/pc/ui/table-pagination.js",
  "web/pc/ui/presentation.js",
  "web/pc/platform/page-lifecycle.js",
  "web/pc/ui/column-order.js",
  "web/pc/ui/device-picker.js",
  "web/pc/features/crops/columns.js",
  "web/pc/features/crops/planting-state.js",
  "web/pc/features/crops/storage.js",
  ".build/pc/browser-runtime/processing-costs.js",
  ".build/pc/browser-runtime/season-calendar.js",
  ".build/pc/browser-runtime/planting-model.js",
  "web/pc/features/crops/application.js",
  "web/pc/features/crops/content-model.js",
  "web/pc/features/crops/inputs.js",
  "web/pc/features/crops/acquisition.js",
  "web/pc/platform/report-visibility.js",
  "web/pc/features/crops/runtime.js",
  "web/pc/features/crops/detail-view.js",
  "web/pc/features/crops/details.js",
  "web/pc/ui/table-sort.js",
  "web/pc/features/crops/controls.js",
  "web/pc/features/crops/season-filters.js",
];
const attrs = (value) => JSON.stringify(value).replaceAll('"', "&quot;");
const key = "stardew-guide-crops-v10:vanilla";
const plants = [
  {
    seed: "spring",
    seasons: ["spring"],
    unlock: "unlocked",
    unlockLabel: "可购买",
    kind: "作物",
    kindId: "crop",
  },
  {
    seed: "winter",
    seasons: ["winter"],
    unlock: "unknown",
    unlockLabel: "不可购买",
    kind: "作物",
    kindId: "crop",
  },
  {
    seed: "cross",
    seasons: ["spring", "summer"],
    unlock: "unknown",
    unlockLabel: "不可购买",
    kind: "作物",
    kindId: "crop",
  },
  {
    seed: "unmarked",
    seasons: [],
    unlock: "unlocked",
    unlockLabel: "可购买",
    kind: "作物",
    kindId: "crop",
  },
].map((plant) => ({ ...plant, label: plant.seed, name: plant.seed }));
const hiddenSource = {
  seed: "filtered-source",
  label: "spring",
  name: "spring",
  kind: "作物",
  kindId: "crop",
  seasons: ["spring"],
  unlock: "disabled",
  unlockLabel: "配置禁用",
};
const modelPlants = [
  ...plants,
  {
    seed: "tree",
    label: "tree",
    kind: "果树",
    kindId: "fruit-tree",
    seasons: ["spring"],
  },
  {
    seed: "bush",
    label: "bush",
    kind: "灌木",
    kindId: "bush",
    seasons: ["spring"],
  },
  hiddenSource,
];
const methods = {
  plantingMetadata: Object.fromEntries(
    modelPlants.map((plant, index) => [
      plant.seed,
      {
        nativeSeedId: plant.seed,
        harvestRuleId: "normal",
        kindId: plant.kindId,
        regrow: -1,
        harvests: 1,
        seedCost: 0,
        cost: index + 10,
        growth: 1,
      },
    ]),
  ),
  professions: {
    none: {
      selectionPlans: Object.fromEntries(
        modelPlants.map((plant, index) => [
          plant.seed,
          [{ item: plant.seed, name: plant.seed, amount: 1, raw: index + 10 }],
        ]),
      ),
      selectionRoutes: {},
    },
  },
  fertilizers: [{ id: "none", name: "无", item: null }],
  growth: Object.fromEntries(
    modelPlants.map((plant) => [
      plant.seed,
      { none: { days: 1, regrow: -1, seedCost: 0 } },
    ]),
  ),
  agriculturistGrowth: Object.fromEntries(
    modelPlants.map((plant) => [
      plant.seed,
      { none: { days: 1, regrow: -1, seedCost: 0 } },
    ]),
  ),
  paddyGrowth: {},
  paddyAgriculturistGrowth: {},
  selectionDevices: [
    { id: "raw", name: "直接出售（不加工）", chain: false, machines: [] },
  ],
};
const catalogue = {
  profile: "vanilla",
  sources: [
    { id: "V", label: "来源" },
    { id: "MC", label: "来源" },
  ],
  kinds: [
    { id: "crop", label: "植物" },
    { id: "fruit-tree", label: "果树" },
    { id: "bush", label: "其他" },
  ],
  produceTypes: [
    { id: "category:-75", label: "蔬菜" },
    { id: "category:-79", label: "水果" },
  ],
  plants: modelPlants.map((plant) => ({
    id: plant.seed,
    nativeSeedId: plant.seed,
    harvestRuleId: "normal",
    label: plant.seed,
    pack: plant.seed === "cross" ? "MC" : "V",
    kindId: plant.kindId,
    produceTypeIds: [plant.kindId === "crop" ? "category:-75" : "category:-79"],
  })),
  devices: [
    { id: "raw", label: "直接出售（不加工）", chain: false, machines: [] },
  ],
  fertilizers: [{ id: "none" }],
};
const contentMetadata = (source) => ({
  plants: Object.fromEntries(
    source.plants.map((plant) => [plant.id, { pack: plant.pack }]),
  ),
  items: Object.fromEntries(
    source.plants.map((plant) => [plant.id, plant.pack]),
  ),
  machines: Object.fromEntries(
    source.devices.flatMap((device) =>
      (device.machines || []).map((id) => [id, "V"]),
    ),
  ),
});
const agingId = (seed) => JSON.stringify([seed, "fixture-aging"]);
const acquisitions = Object.fromEntries(
  modelPlants.map((plant) => [
    plant.seed,
    {
      name: plant.seed,
      summary: "Explicit source",
      inlineNotes: [],
      notes: [],
      plantingNotes: [],
      cultivation:
        plant.kindId === "crop"
          ? {
              locationPolicy: "unrestricted",
              outdoorSeasonal: true,
              yearRoundLocations: ["greenhouse", "gingerIsland"],
              raised: false,
              needsWatering: true,
              isPaddy: false,
              earlyHarvest: null,
            }
          : null,
    },
  ]),
);
const views = {
  plants: Object.fromEntries(
    modelPlants.map((plant) => [
      plant.seed,
      {
        nativeSeedId: plant.seed,
        harvestRuleId: "normal",
        itemId: plant.seed,
        seedItem: {
          id: "(O)" + plant.seed,
          name: "原生种苗",
          description: "原生说明",
          contentPack: plant.seed === "cross" ? "MC" : "V",
        },
        kindLabel: plant.kind,
        yield: 1,
        dates: [],
      },
    ]),
  ),
  memberships: {
    "year-round": plants.map((plant) => plant.seed),
    honey: plants.map((plant) => plant.seed),
    aging: plants.map((plant) => agingId(plant.seed)),
    seasonal: { spring: [] },
    comparison: { spring: [] },
    woody: { spring: ["tree", "bush"] },
  },
  honey: Object.fromEntries(
    plants.map((plant, index) => [
      plant.seed,
      {
        honeyName: "Explicit honey " + plant.seed,
        base: index + 10,
        values: { none: { sale: index + 10, extra: "—" } },
        extraOutputs: [],
        extraPacks: [],
      },
    ]),
  ),
  aging: Object.fromEntries(
    plants.map((plant, index) => [
      agingId(plant.seed),
      {
        plantingId: plant.seed === "spring" ? hiddenSource.seed : plant.seed,
        itemId: plant.seed,
        name: plant.seed,
        path: "Explicit aging",
        rawCount: 1,
        days: 7,
        values: {
          none: {
            gross: index + 10,
            perRaw: index + 10,
            extraPerCaskDay: index + 10,
          },
        },
        contentPacks: [],
        coalUnits: 0,
        coalReferencePrice: 15,
      },
    ]),
  ),
};
function fixture(storage = new Map(), options = {}) {
  const sections = ["year-round", "honey", "aging"]
    .map((view) => {
      const amount = { "year-round": "daily", honey: "sale", aging: "net" }[
        view
      ];
      const rows = plants
        .map(
          (plant, index) =>
            '<tr data-object-id="' +
            plant.seed +
            '" ' +
            (view === "aging"
              ? 'data-entity-id="' +
                agingId(plant.seed).replaceAll('"', "&quot;") +
                '" data-source-planting-id="' +
                (plant.seed === "spring" ? "filtered-source" : plant.seed) +
                '"'
              : 'data-plant-id="' + plant.seed + '"') +
            ' data-applicable-seasons="' +
            attrs(plant.seasons) +
            '"><td data-column-id="name" data-sort-value="' +
            plant.seed +
            '">' +
            plant.seed +
            '</td><td data-column-id="' +
            amount +
            '" data-sort-value="' +
            (index + 10) +
            '">' +
            (index + 10) +
            "</td></tr>",
        )
        .join("");
      return (
        '<section id="' +
        view +
        '"><div class="planting-controls" data-role="planting-controls" data-table-role="' +
        view +
        '"><span data-role="planting-search-host"><input class="filter" data-target="' +
        view +
        '"></span></div><div class="scroll"><table class="fixed-table" data-column-group="' +
        view +
        '" data-planting-table-role="' +
        view +
        ('"><thead><tr><th data-column-id="name" data-sort-kind="text">' +
          '<button class="sort-button">对象<span class="sort-icon">↕</span>' +
          '</button></th><th data-column-id="') +
        amount +
        ('" data-sort-kind="number"><button class="sort-button">金额' +
          '<span class="sort-icon">↕</span></button></th></tr></thead><tbody>') +
        rows +
        "</tbody></table></div></section>"
      );
    })
    .join("");
  const json = (id, value) =>
    '<script id="' +
    id +
    '" type="application/json">' +
    JSON.stringify(value) +
    "</script>";
  const html =
    '<html data-app-kind="planting" data-guide-profile="vanilla"><body><main class="app-ready">' +
    sections +
    "</main>" +
    detailDialog +
    json("planting-unlock-data", [...plants, hiddenSource]) +
    json("planting-method-data", methods) +
    json("planting-catalogue-data", catalogue) +
    json("crop-content-data", contentMetadata(catalogue)) +
    json("plant-acquisition-data", acquisitions) +
    json("crop-view-data", views) +
    sources
      .map(
        (source) =>
          "<script>" +
          fs.readFileSync(path.join(work, source), "utf8") +
          "</script>",
      )
      .join("") +
    "</body></html>";
  return environment(html, storage, { bubbleClicks: true, ...options });
}
const shown = (env, view) =>
  env.doc
    .querySelectorAll("#" + view + " tbody tr")
    .filter((row) => !row.hidden)
    .map((row) => row.dataset.objectId)
    .sort();
const rowText = (env, view) =>
  Object.fromEntries(
    env.doc
      .querySelectorAll("#" + view + " tbody tr")
      .map((row) => [
        row.dataset.objectId,
        row.querySelector('td:not([data-column-id="name"])').textContent,
      ]),
  );
const change = (control, value, type = "change") => {
  control.value = value;
  control.dispatchEvent({ type });
};
const selectQuery = (env, view, field, ids) =>
  env.context.CropPage.commit({ groups: { [view]: { [field]: ids } } });
const env = fixture();
const query = env.context.CropPage;
for (const view of ["year-round", "honey", "aging"]) {
  assert.equal(
    env.doc.querySelector("#" + view + " .guide-object-season-select").value,
    "all",
  );
}
const amounts = rowText(env, "year-round");
const retainedRow = env.doc.querySelector("#honey tbody tr");
change(env.doc.querySelector("#honey .guide-object-season-select"), "spring");
assert.deepEqual(shown(env, "honey"), ["cross", "spring"]);
selectQuery(env, "honey", "sources", ["V"]);
assert.deepEqual(shown(env, "honey"), ["spring"]);
change(env.doc.querySelector("#honey .filter"), "cross", "input");
assert.equal(
  shown(env, "honey").length,
  0,
  "Search, applicability and native content sources use one AND filter",
);
assert(
  env.doc
    .querySelector("#honey .planting-filter-status")
    .textContent.includes("没有符合"),
);
change(
  env.doc.querySelector("#year-round .guide-object-season-select"),
  "winter",
);
assert.deepEqual(shown(env, "year-round"), ["winter"]);
assert.deepEqual(
  rowText(env, "year-round"),
  amounts,
  "Applicability queries retain model values",
);
assert.equal(query.objectSeason("aging"), "all");
change(env.doc.querySelector("#aging .guide-object-season-select"), "spring");
assert.deepEqual(
  shown(env, "aging"),
  ["cross", "spring"],
  "Aging retains explicit source seasons even when its complete query " +
    "planting is absent from visible unlock records",
);
assert.equal(
  env.doc.querySelectorAll("#aging .planting-seeds-picker").length,
  0,
  "Retired seed filter is removed",
);
assert(!Object.hasOwn(query.preferences().groups.aging, "seeds"));
selectQuery(env, "aging", "sources", ["MC"]);
assert.deepEqual(shown(env, "aging"), ["cross"]);
selectQuery(
  env,
  "aging",
  "sources",
  catalogue.sources.map((source) => source.id),
);
change(env.doc.querySelector("#aging .filter"), "cross", "input");
assert.deepEqual(shown(env, "aging"), ["cross"]);
const restored = fixture(env.storage);
assert.equal(restored.context.CropPage.objectSeason("honey"), "spring");
assert.equal(restored.context.CropPage.objectSeason("year-round"), "winter");
assert.equal(restored.context.CropPage.objectSeason("aging"), "spring");
assert.deepEqual(
  shown(restored, "aging"),
  ["cross"],
  "The current aging search is a saved query preference",
);
const saved = JSON.parse(env.storage.get(key));
saved.objectSeasons.honey = "fall";
env.storage.set(key, JSON.stringify(saved));
query.deactivate();
query.activate();
assert.equal(query.objectSeason("honey"), "fall");
assert.equal(shown(env, "honey").length, 0);
assert.equal(
  env.doc.querySelector("#honey tbody tr"),
  retainedRow,
  "Cache activation retains static row identity",
);
const oldOnly = new Map([
  [
    "stardew-crop-object-seasons-v1:vanilla",
    JSON.stringify({ schemaVersion: 1, views: { honey: "fall" } }),
  ],
]);
assert.equal(
  fixture(oldOnly).context.CropPage.objectSeason("honey"),
  "all",
  "Retired keys are ignored",
);
class IntermittentStorage extends Map {
  readsFail = false;
  writesFail = false;
  get(name) {
    if (this.readsFail && name === key) {
      throw Error("read denied");
    }
    return super.get(name);
  }
  set(name, value) {
    if (this.writesFail && name === key) {
      throw Error("write denied");
    }
    return super.set(name, value);
  }
}
const storage = new IntermittentStorage();
const intermittent = fixture(storage);
const current = intermittent.context.CropPage;
const status = () =>
  intermittent.doc.getElementById("crop-preference-status").textContent;
const activate = () => {
  current.deactivate();
  current.activate();
};
current.setObjectSeason("honey", "winter");
storage.readsFail = true;
activate();
assert.equal(current.objectSeason("honey"), "winter");
assert.deepEqual(shown(intermittent, "honey"), ["winter"]);
assert(status().includes("读取失败"));
assert(!status().includes("未保存"));
current.setObjectSeason("year-round", "spring");
const savedDuringReadFailure = JSON.parse(Map.prototype.get.call(storage, key));
assert.equal(savedDuringReadFailure.objectSeasons.honey, "winter");
assert.equal(savedDuringReadFailure.objectSeasons["year-round"], "spring");
assert(status().includes("读取失败"));
storage.readsFail = false;
activate();
assert(!status().includes("读取失败"));
const external = JSON.parse(storage.get(key));
external.objectSeasons.honey = "summer";
storage.set(key, JSON.stringify(external));
activate();
assert.equal(
  intermittent.doc.querySelector("#honey .guide-object-season-select").value,
  "summer",
);
assert.deepEqual(shown(intermittent, "honey"), ["cross"]);
for (const invalid of [
  null,
  "{broken",
  JSON.stringify({ schemaVersion: 999, objectSeasons: { honey: "winter" } }),
]) {
  current.setObjectSeason("honey", "winter");
  if (invalid === null) {
    storage.delete(key);
  } else {
    storage.set(key, invalid);
  }
  activate();
  for (const view of ["year-round", "year-round", "aging"]) {
    assert.equal(
      current.objectSeason(view),
      "all",
      "Missing, malformed or wrong-version data resets to defaults",
    );
  }
  assert.equal(
    intermittent.doc.querySelector("#honey .guide-object-season-select").value,
    "all",
  );
  assert(!status().includes("读取失败"));
}
current.setObjectSeason("honey", "winter");
storage.readsFail = true;
storage.writesFail = true;
current.setObjectSeason("year-round", "spring");
assert.equal(current.objectSeason("honey"), "winter");
assert.equal(current.objectSeason("year-round"), "spring");
assert(status().includes("读取失败"));
assert(status().includes("未保存"));
activate();
assert.equal(
  current.objectSeason("year-round"),
  "spring",
  "Unsaved preferences survive activation",
);
storage.writesFail = false;
current.setObjectSeason("aging", "fall");
assert.equal(current.objectSeason("honey"), "winter");
assert.equal(current.objectSeason("year-round"), "spring");
assert(status().includes("读取失败"));
assert(!status().includes("未保存"));
storage.readsFail = false;
activate();
assert(!status().includes("读取失败"));
const initiallyDeniedStorage = new IntermittentStorage();
initiallyDeniedStorage.readsFail = true;
const initiallyDenied = fixture(initiallyDeniedStorage);
assert.equal(initiallyDenied.context.CropPage.objectSeason("honey"), "all");
assert(
  initiallyDenied.doc
    .getElementById("crop-preference-status")
    .textContent.includes("读取失败"),
);
const before = intermittent.doc.querySelector("#year-round tbody").innerHTML;
const preference = current.preferences();
const retainedSeason = intermittent.doc.querySelector(
  "#year-round .guide-object-season-select",
);
current.deactivate();
current.setObjectSeason("year-round", "winter");
assert.equal(current.preferences(), preference);
assert.equal(
  intermittent.doc.querySelector("#year-round tbody").innerHTML,
  before,
);
current.dispose();
change(retainedSeason, "winter");
assert.equal(
  intermittent.doc.querySelector("#year-round tbody").innerHTML,
  before,
  "Disposed retained controls cannot repaint rows",
);
function hostFixture({
  missingControls = false,
  plantTransform = (plant) => plant,
  initialPanel,

  methodInput = methods,
  catalogueInput = catalogue,
  methodAudit = false,
  stats,
} = {}) {
  const woods = [
    {
      seed: "tree",
      seasons: ["spring"],
      unlock: "unlocked",
      unlockLabel: "可购买",
      kind: "果树",
      kindId: "fruit-tree",
    },
    {
      seed: "bush",
      seasons: ["spring"],
      unlock: "unknown",
      unlockLabel: "不可购买",
      kind: "灌木",
      kindId: "bush",
    },
  ];
  const controls = (role) =>
    '<div class="planting-controls" data-role="' +
    (missingControls ? "undeclared" : "planting-controls") +
    '" data-table-role="' +
    role +
    '"><span data-role="planting-search-host"><input class="filter" data-target="unused-layout-id"></span></div>';
  const table = (role, rows = []) => {
    const ids =
      role === "comparison"
        ? [
            "name",
            "raw",
            ...methodInput.selectionDevices
              .filter((device) => device.id !== "raw")
              .map((device) => device.id),
            "best",
            "acquisition",
          ]
        : role === "woody"
          ? ["name", "growth", "production", "yield"]
          : ["name"];
    return (
      '<div class="scroll"><table class="fixed-table" data-column-group="' +
      role +
      '" data-planting-table-role="' +
      role +
      '"><thead><tr>' +
      ids
        .map(
          (id) =>
            '<th data-column-id="' +
            id +
            '" data-sort-kind="' +
            (["growth", "yield"].includes(id) ? "number" : "text") +
            '"><button class="sort-button">改名列<span class="sort-icon">↕</span></button></th>',
        )
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          (plant) =>
            '<tr data-plant-id="' +
            plant.seed +
            '">' +
            ids
              .map(
                (id) =>
                  '<td data-column-id="' +
                  id +
                  '" data-sort-value="' +
                  (id === "name" ? plant.seed : "") +
                  '">' +
                  (id === "name" ? plant.seed : "") +
                  "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  };
  const tabs =
    '<nav data-role="planting-panel-switch">' +
    ["transition", "all", "machines"]
      .map(
        (key) =>
          '<button data-panel="' +
          key +
          '" aria-controls="season-spring-panel-' +
          key +
          '">任意显示标题 ' +
          key +
          "</button>",
      )
      .join("") +
    "</nav>";
  const panels = ["all", "machines", "transition"]
    .map(
      (key) =>
        '<div id="season-spring-panel-' +
        key +
        '" class="app-planting-panel ' +
        (key === "all"
          ? "season-list"
          : key === "machines"
            ? "season-machines"
            : "") +
        '" data-role="planting-panel" data-panel="' +
        key +
        '"' +
        (key === "all" ? "" : " hidden") +
        ">" +
        (key === "transition"
          ? '<div data-role="transition-host" data-season="spring"></div>'
          : controls(key === "all" ? "seasonal" : "comparison") +
            table(key === "all" ? "seasonal" : "comparison")) +
        "</div>",
    )
    .join("");
  const content =
    '<section id="season-spring" data-role="planting-season" ' +
    'data-season="spring" data-view="planting" data-season-label="显示标签可修改">' +
    "<h2>无语义作用的任意标题</h2>" +
    tabs +
    panels +
    ("</section><aside>与视图无关的相邻内容</aside>" +
      '<section id="woody-spring" data-role="woody-section" data-season="spring" data-view="woody">') +
    controls("woody") +
    table("woody", woods) +
    '</section><section id="year-round" data-view="year">' +
    controls("year-round") +
    table("year-round", plants) +
    "</section>";
  const json = (id, value) =>
    '<script id="' +
    id +
    '" type="application/json">' +
    JSON.stringify(value) +
    "</script>";
  const script = (relative) =>
    "<script>" +
    fs.readFileSync(path.join(work, relative), "utf8") +
    "</script>";
  const setup = `<script>
      window.GUIDE_CONDITION_CONTEXT = {
        mode: "embedded",
        profile: "vanilla",
        susan: false,
      };
      window.fixtureNodes = {
        panel: document.getElementById("season-spring-panel-all"),
        woody: document.getElementById("woody-spring"),
        tabs: document.querySelector("[data-role=planting-panel-switch]"),
        search: document.querySelector(".season-list .filter"),
      };
      window.fixtureNodes.searchParent =
        window.fixtureNodes.search.parentElement;
    </script>`;
  // Observe the actual complete scripts through a local JSON facade; the host
  // JSON and product source remain unchanged. This fixture starts at the same
  // current projected method carrier which the page runtime owns.
  const audit = methodAudit
    ? `<script>
      (() => {
        const native = JSON;
        const carrier = document.getElementById(
          "planting-method-data",
        ).textContent;
        window.fixtureMethodReads = [];
        window.JSON = Object.create(native);
        window.JSON.parse = (text, reviver) => {
          const value = native.parse(text, reviver);
          if (text === carrier) {
            window.fixtureMethodReads.push(value);
          }
          return value;
        };
      })();
    </script>`
    : "";
  const html =
    '<html data-app-kind="planting" data-guide-profile="vanilla"><body><main>' +
    content +
    "</main>" +
    detailDialog +
    json(
      "planting-unlock-data",
      [...plants, ...woods, hiddenSource].map(plantTransform),
    ) +
    json("planting-method-data", {
      ...methodInput,
      plantingMetadata: Object.fromEntries(
        Object.entries(methodInput.plantingMetadata).map(([seed, value]) => [
          seed,
          {
            ...value,
            kindId: plantTransform({ seed, kindId: value.kindId }).kindId,
          },
        ]),
      ),
    }) +
    json("planting-catalogue-data", catalogueInput) +
    json("crop-content-data", contentMetadata(catalogueInput)) +
    json("plant-acquisition-data", acquisitions) +
    json("crop-view-data", views) +
    json("season-transition-data", {
      spring: [],
      summer: [],
      fall: [],
      winter: [],
    }) +
    setup +
    audit +
    sources
      .filter(
        (source) =>
          ![
            "web/pc/features/crops/controls.js",
            "web/pc/features/crops/season-filters.js",
          ].includes(source),
      )
      .map(script)
      .join("") +
    [
      "web/pc/features/crops/transition.js",
      "web/pc/features/crops/panels.js",
      "web/pc/features/crops/controls.js",
    ]
      .map(script)
      .join("") +
    script("web/pc/shell/embedded-page.js") +
    script("web/pc/features/crops/season-filters.js") +
    "</body></html>";
  const storage = initialPanel
    ? new Map([
        [key, JSON.stringify({ schemaVersion: 10, panel: initialPanel })],
      ])
    : new Map();
  return environment(html, storage, { bubbleClicks: true, stats });
}
const choiceMethods = {
  ...methods,
  selectionDevices: [
    { id: "raw", name: "直接出售（不加工）", chain: false, machines: [] },
    { id: "12", name: "小桶", chain: false, machines: ["12"] },
    {
      id: "chain:Mill|12",
      name: "磨坊 → 小桶",
      chain: true,
      machines: ["Mill", "12"],
    },
  ],
  fertilizers: [
    { id: "none", name: "不施肥", boost: 0, item: null },
    {
      id: "465",
      name: "生长激素",
      boost: 0.1,
      item: {
        id: "(O)465",
        name: "生长激素",
        description: "原生肥料说明",
        contentPack: "V",
      },
    },
  ],
};
for (const table of ["growth", "agriculturistGrowth"]) {
  choiceMethods[table] = Object.fromEntries(
    Object.entries(methods[table]).map(([seed, values]) => [
      seed,
      { none: { ...values.none }, 465: { ...values.none } },
    ]),
  );
}
const choiceCatalogue = {
  ...catalogue,
  devices: [
    ...choiceMethods.selectionDevices.map(({ id, name, chain, machines }) => ({
      id,
      label: name,
      chain,
      machines,
    })),
    {
      id: "hidden-device",
      label: "本次内容未启用",
      chain: false,
      machines: ["hidden-device"],
    },
  ],
  fertilizers: [
    ...choiceMethods.fertilizers,
    { id: "hidden-fertilizer", name: "本次内容未启用" },
  ],
};
const plain = (value) => JSON.parse(JSON.stringify(value));
{
  const choiceStats = { created: 0, storageWrites: 0, writtenKeys: [] };
  const choices = hostFixture({
    methodInput: choiceMethods,
    catalogueInput: choiceCatalogue,
    methodAudit: true,
    stats: choiceStats,
  });
  const page = choices.context.CropPage;
  const menu = page.methodCatalogue;
  const reads = choices.context.fixtureMethodReads;
  assert.equal(
    reads.length,
    1,
    "The page runtime alone deserializes the complete current method carrier",
  );
  assert.deepEqual(
    plain(menu),
    {
      selectionDevices: choiceMethods.selectionDevices,
      fertilizers: [
        { id: "none", name: "不施肥" },
        { id: "465", name: "生长激素" },
      ],
    },
    "Controls receive explicit method identities and ordered machine " +
      "facts, without plans, routes, growth or prices",
  );
  for (const value of [
    menu,
    ...Object.values(menu).filter(Array.isArray),
    ...menu.selectionDevices,
    ...menu.fertilizers,
    ...menu.selectionDevices.map((item) => item.machines),
  ]) {
    assert(
      Object.isFrozen(value),
      "Every public choice catalogue container and record is read-only",
    );
  }
  for (const field of ["selectionDevices", "fertilizers"]) {
    assert.notEqual(menu[field], reads[0][field]);
    for (let i = 0; i < menu[field].length; i++) {
      assert.notEqual(
        menu[field][i],
        reads[0][field][i],
        "Mutable application input records are not exposed through the catalogue",
      );
    }
  }
  assert(!Object.hasOwn(menu, "options"));
  assert.throws(
    () => menu.selectionDevices.push({ id: "extra", name: "extra" }),
    TypeError,
  );
  choices.route("planting", "spring");
  const fertilizer = choices.doc.querySelector(".planting-fertilizer");
  const optionIds = (select) => select.options.map((option) => option.value);
  assert.equal(
    choices.doc.querySelectorAll(".planting-method").length,
    0,
    "The old income-mode selector is fully retired",
  );
  assert.deepEqual(optionIds(fertilizer), ["none", "465"]);
  assert.deepEqual(
    choices.doc
      .querySelectorAll(".planting-device-option")
      .map((option) => option.value),
    choiceMethods.selectionDevices.map((item) => item.id),
    "Single and multi-step choices come only from the actual projected catalogue",
  );
  assert(!Object.hasOwn(page.preferences().groups.crops, "method"));
  const stateBefore = plain(page.preferences());
  const revisionBefore = page.current().revision;
  const writesBefore = choiceStats.storageWrites;
  const order = [...page.columns("seasonal")].reverse();
  const visible = ["name"];
  page.setTableSettings("seasonal", { order, visible });
  assert.equal(
    page.current().revision,
    revisionBefore + 1,
    "A combined order/visibility operation has one canonical revision",
  );
  assert.equal(
    choiceStats.storageWrites,
    writesBefore + 1,
    "A combined table operation saves exactly once",
  );
  assert.deepEqual(
    plain(page.columns("seasonal")),
    plain(
      choices.context.CropPlantingState.patch(choiceCatalogue, stateBefore, {
        columns: { seasonal: order },
        visibleColumns: { seasonal: visible },
      }).columns.seasonal,
    ),
  );
  assert.deepEqual(plain(page.visibleColumns("seasonal")), ["name"]);
  assert.deepEqual(plain(page.preferences().planning), stateBefore.planning);
  assert.deepEqual(plain(page.preferences().groups), stateBefore.groups);
  assert.deepEqual(
    plain(page.preferences().devices),
    stateBefore.devices,
    "Column settings do not change planning, query or device state",
  );
  const frozenBefore = plain(menu);
  reads[0].selectionDevices[0].name = "mutated private device";
  reads[0].selectionDevices[1].machines.push("mutated-machine");
  reads[0].fertilizers[0].name = "mutated private fertilizer";
  assert.deepEqual(
    plain(menu),
    frozenBefore,
    "Application input mutations cannot change the detached public catalogue, including nested machine sequences",
  );
  page.deactivate();
  const inactiveRevision = page.current().revision;
  const inactiveWrites = choiceStats.storageWrites;
  page.setTableSettings("seasonal", { visible: [] });
  assert.equal(page.current().revision, inactiveRevision);
  assert.equal(
    choiceStats.storageWrites,
    inactiveWrites,
    "Inactive pages do not save settings",
  );
  page.activate();
  assert.equal(
    reads.length,
    1,
    "Cache reactivation reuses the runtime-owned method facts",
  );
  assert.equal(page.methodCatalogue, menu);
  assert.equal(choices.doc.querySelectorAll(".planting-method").length, 0);
  page.dispose();
  const disposedWrites = choiceStats.storageWrites;
  page.setTableSettings("seasonal", { visible: [] });
  assert.equal(
    choiceStats.storageWrites,
    disposedWrites,
    "Disposed pages do not save settings",
  );
}
// Woody and year-round reuse the current device selection.
{
  const shared = hostFixture({
    methodInput: choiceMethods,
    catalogueInput: choiceCatalogue,
  });
  const page = shared.context.CropPage;
  const doc = shared.doc;

  const selected = (picker) =>
    picker
      .querySelectorAll(".planting-device-option")
      .filter((input) => input.checked)
      .map((input) => input.value);
  const current = () => plain(page.preferences());
  const select = (picker, choices) => {
    if (!picker.open) {
      picker.querySelector(":scope > summary").click();
    }
    picker.querySelector("[data-device-picker-action=none]").click();
    for (const id of choices) {
      const input = picker
        .querySelectorAll(".planting-device-option")
        .find((input) => input.value === id);
      assert(input, "Actual fixture choice " + id);
      input.checked = true;
      input.dispatchEvent({ type: "change", bubbles: true });
    }
  };
  const show = (view) => {
    shared.route(view, view === "year" ? "all" : "spring");
    const role = view === "year" ? "year-round" : view;
    const host = doc.querySelector(
      view === "year"
        ? "#year-round"
        : view === "woody"
          ? "#woody-spring"
          : "#season-spring-panel-all",
    );
    assert(host);
    return {
      role,
      host,
      picker: host.querySelector(".planting-device-picker"),
    };
  };
  let shown = show("woody");
  assert(shown.picker);

  select(shown.picker, ["12"]);
  assert.equal(page.preferences().devices["12"], true);
  assert.equal(page.preferences().devices.raw, false);
  assert.equal(page.preferences().devices["chain:Mill|12"], false);
  assert.equal(
    page.preferences().devices["hidden-device"],
    true,
    "The shared chooser preserves valid choices outside its projected scope",
  );
  shown = show("year");
  assert(shown.picker);
  assert.deepEqual(
    selected(shown.picker),
    ["12"],
    "The other affected view consumes the same applied map",
  );
  assert.equal(doc.querySelectorAll("#year-round .planting-method").length, 0);
  select(shown.picker, ["raw"]);
  shown = show("woody");
  assert.deepEqual(
    selected(shown.picker),
    ["raw"],
    "Selecting a way in year-round refreshes the cached woody chooser",
  );
  shown = show("planting");
  assert.deepEqual(
    selected(shown.picker),
    ["raw"],
    "Planting uses the same current choice rather than a duplicate view setting",
  );
  shown = show("year");
  const before = current();
  const disk = shared.storage.get(key);

  const retained = shown.picker.querySelector(
    "[data-device-picker-action=none]",
  );
  page.dispose();
  retained.click();
  assert.deepEqual(
    current(),
    before,
    "Disposed affected chooser cannot change applied shared choices",
  );
  assert.equal(shared.storage.get(key), disk);
}
// One planting mode applies across planning views.
{
  const modes = hostFixture({
    methodInput: choiceMethods,
    catalogueInput: choiceCatalogue,
  });
  const page = modes.context.CropPage;
  const doc = modes.doc;
  modes.route("planting", "spring");
  const panel = doc.getElementById("season-spring-panel-all");
  const mode = panel.querySelector(".planting-mode");
  const summary = panel.querySelector(".planting-mode-summary");
  const caption = panel.querySelector("[data-planting-date-label]");

  assert.deepEqual(
    mode.options.map((option) => [option.value, option.textContent]),
    [
      ["new-each-season", "每季新种"],
      ["continuous-regrowth", "跨季连续种植"],
    ],
  );
  assert.equal(mode.dataset.planningField, "plantingMode");
  assert.equal(mode.value, "continuous-regrowth");
  assert.equal(caption.textContent, "计算起始日");
  assert.equal(summary.dataset.plantingMode, "continuous-regrowth");
  assert(summary.textContent.includes("已成熟植株估算"));
  assert(summary.textContent.includes("不受前季是否成熟影响"));
  assert(summary.textContent.includes("非复收作物正常新种"));
  assert.equal(mode.getAttribute("aria-describedby"), summary.id);
  assert.equal(
    summary.closest("[data-guide-control-group]"),
    null,
    "The current calculation scope stays outside the collapsible planning fields",
  );
  change(mode, "new-each-season");
  assert.equal(page.preferences().planning.plantingMode, "new-each-season");
  assert.equal(mode.value, "new-each-season");
  assert.equal(caption.textContent, "播种日");
  assert.equal(summary.dataset.plantingMode, "new-each-season");
  assert(summary.textContent.includes("首次生长和种苗成本"));
  assert.equal(
    JSON.parse(modes.storage.get(key)).planning.plantingMode,
    "new-each-season",
    "Current-version mode choices are saved through the ordinary preference path",
  );
  doc
    .querySelector(
      '[data-role="planting-panel-switch"] button[data-panel="machines"]',
    )
    .click();
  const comparison = doc.getElementById("season-spring-panel-machines");
  const comparisonMode = comparison.querySelector(".planting-mode");
  const comparisonSummary = comparison.querySelector(".planting-mode-summary");
  assert.equal(comparisonMode.value, "new-each-season");
  assert.equal(
    comparison.querySelector("[data-planting-date-label]").textContent,
    "播种日",
  );
  assert.equal(comparisonSummary.dataset.plantingMode, "new-each-season");
  assert.notEqual(
    comparisonSummary.id,
    summary.id,
    "The two actual controls describe their own persistent scope",
  );
  change(comparisonMode, "continuous-regrowth");
  assert.equal(page.preferences().planning.plantingMode, "continuous-regrowth");
  doc
    .querySelector(
      '[data-role="planting-panel-switch"] button[data-panel="all"]',
    )
    .click();
  assert.equal(
    mode.value,
    "continuous-regrowth",
    "Cached overview and processing comparison consume one applied mode",
  );
  assert.equal(caption.textContent, "计算起始日");
  page.deactivate();
  page.activate({ view: "planting", season: "spring" });
  assert.equal(mode.value, "continuous-regrowth");
  const applied = plain(page.preferences());
  const saved = modes.storage.get(key);

  page.dispose();
  assert.equal(
    doc.querySelectorAll(".planting-mode-summary").length,
    0,
    "Disposal releases both persistent summaries",
  );
  change(mode, "new-each-season");
  assert.deepEqual(plain(page.preferences()), applied);
  assert.equal(
    modes.storage.get(key),
    saved,
    "A released mode control cannot save or change planning",
  );
}
for (const initialPanel of ["machines", "transition"]) {
  const restoredPanel = hostFixture({ initialPanel });
  restoredPanel.route("planting", "spring");
  assert.equal(
    restoredPanel.doc.querySelectorAll(".season-list .planting-query-picker")
      .length,
    0,
    "Saved panel visibility is restored before mounting an unused default table",
  );
  assert.equal(
    restoredPanel.doc.querySelectorAll(".planting-method").length,
    0,
  );
  assert.equal(
    restoredPanel.doc.getElementById("season-spring-panel-" + initialPanel)
      .hidden,
    false,
  );
  if (initialPanel === "transition") {
    assert.equal(
      restoredPanel.doc.querySelectorAll(".season-transition").length,
      1,
    );
  }
  restoredPanel.context.CropPage.dispose();
}
const hosts = hostFixture();
const nodes = hosts.context.fixtureNodes;
hosts.route("planting", "spring");
assert.equal(
  hosts.doc.querySelector('[data-role="planting-panel-switch"]'),
  nodes.tabs,
);
assert.equal(hosts.doc.getElementById("season-spring-panel-all"), nodes.panel);
assert.equal(hosts.doc.getElementById("woody-spring"), nodes.woody);
assert.equal(nodes.woody.parentElement.tagName, "MAIN");
assert.equal(
  nodes.search.parentElement,
  nodes.searchParent,
  "Declared search nodes are not moved to another host",
);
hosts.doc
  .querySelector(
    '[data-role="planting-panel-switch"] button[data-panel="machines"]',
  )
  .click();
assert.equal(
  hosts.doc.getElementById("season-spring-panel-machines").hidden,
  false,
);
assert.equal(nodes.panel.hidden, true);
assert.equal(
  hosts.doc
    .querySelector(
      '[data-role="planting-panel-switch"] button[data-panel="machines"]',
    )
    .getAttribute("aria-selected"),
  "true",
  "Panel association does not depend on button order or displayed labels",
);
hosts.doc
  .querySelector(
    '[data-role="planting-panel-switch"] button[data-panel="transition"]',
  )
  .click();
const transitionHost = hosts.doc.querySelector('[data-role="transition-host"]');
assert.equal(transitionHost.dataset.season, "spring");
assert.equal(transitionHost.querySelectorAll("table").length, 1);
assert.equal(
  transitionHost.querySelectorAll(".guide-season-select").length,
  1,
  "Dynamic transition controls declare the same seasonal host contract",
);
assert.equal(
  hosts.doc.getElementById("season-spring-panel-transition").hidden,
  false,
);
hosts.route("woody", "spring");
for (const [id, expected] of Object.entries({
  growth: ["成熟天"],
  production: ["产出日"],
  yield: ["期望产量", "/次"],
})) {
  const parts = [
    ...hosts.doc.querySelectorAll(
      '#woody-spring th[data-column-id="' + id + '"] .crop-column-heading-word',
    ),
  ];
  assert.deepEqual(
    parts.map((part) => part.textContent.replace(/[↕▲▼]/g, "")),
    expected,
    "Explicit native header ID consumes its authoritative display label",
  );
  assert(parts.every((part) => part.hasAttribute("data-table-measure-nowrap")));
  assert(
    parts.at(-1).querySelector(".sort-icon"),
    "The sort arrow remains attached to its last indivisible word",
  );
}
const projection = hosts.context.CropPage.query("woody", "spring");
const bushProjection = projection.rows.find((row) => row.id === "bush");
const bushCell = hosts.doc.querySelector(
  '#woody-spring tr[data-plant-id="bush"] td[data-column-id="production"]',
);
assert.equal(bushProjection.production, "每月日");
assert.equal(bushCell.dataset.sortValue, bushProjection.production);
assert.equal(bushCell.textContent, "无产出日");
selectQuery(hosts, "woody", "kinds", ["bush"]);
assert.deepEqual(
  hosts.doc
    .querySelectorAll("#woody-spring tbody tr")
    .filter((row) => !row.hidden)
    .map((row) => row.dataset.plantId),
  ["bush"],
);
change(hosts.doc.querySelector("#woody-spring .filter"), "tree", "input");
assert.equal(
  hosts.doc
    .querySelectorAll("#woody-spring tbody tr")
    .filter((row) => !row.hidden).length,
  0,
);
assert.equal(
  hosts.doc.querySelectorAll("#woody-spring .guide-season-select").length,
  1,
);
assert.throws(
  () => hostFixture({ missingControls: true }).route("planting", "spring"),
  /one crop controls host/,
  "Missing current role metadata is rejected instead of triggering a structural fallback",
);
for (const kind of ["作物", "Translated category", undefined]) {
  const renamed = hostFixture({
    plantTransform: (plant) => {
      const changed = { ...plant };
      if (kind === undefined) {
        delete changed.kind;
      } else {
        changed.kind = kind;
      }
      return changed;
    },
  });
  renamed.route("woody", "spring");
  for (const kindId of ["fruit-tree", "bush"]) {
    selectQuery(renamed, "woody", "kinds", [kindId]);
    assert.deepEqual(
      renamed.doc
        .querySelectorAll("#woody-spring tbody tr")
        .filter((row) => !row.hidden)
        .map((row) => row.dataset.plantId),
      [kindId === "bush" ? "bush" : "tree"],
      "Woody filtering uses required stable ID, regardless of the display category",
    );
  }
  renamed.context.CropPage.dispose();
}
for (const kindId of [undefined, null, false, 1, "作物", "tree", "unknown"]) {
  assert.throws(
    () =>
      hostFixture({
        plantTransform: (plant) => {
          const changed = { ...plant };
          if (kindId === undefined) {
            delete changed.kindId;
          } else {
            changed.kindId = kindId;
          }
          return changed;
        },
      }).route("woody", "spring"),
    /Current native planting kind required|Expected explicit planting kindId: crop, fruit-tree or bush/,
    "Invalid current classification fails at a typed planting boundary before using a display category",
  );
}
{
  const scoped = hostFixture({
    methodInput: choiceMethods,
    catalogueInput: choiceCatalogue,
  });
  const page = scoped.context.CropPage;
  const doc = scoped.doc;
  scoped.route("planting", "spring");
  const initial = plain(page.preferences());
  page.commit({
    planning: {
      plantingMode: "new-each-season",
      startDay: 7,
      fertilizer: "465",
    },
    devices: Object.fromEntries(
      Object.keys(initial.devices).map((id) => [id, false]),
    ),
    groups: {
      crops: {
        search: "unmatched",
        sources: [],
        sort: { key: "raw", direction: "ascending" },
      },
      woody: { search: "retained other view" },
    },
    objectSeasons: { honey: "winter" },
    columns: { seasonal: ["name", "raw", "net"] },
    visibleColumns: { seasonal: ["name", "raw"] },
  });
  const changed = plain(page.preferences());
  const applyReset = (kind) => {
    const node = doc.querySelector(
      "[data-guide-" +
        (kind === "planning" ? "plan" : "filter") +
        '-reset="crops:seasonal"]',
    );
    assert(node);
    node.click();
  };

  applyReset("filters");
  const filtered = plain(page.preferences());
  for (const field of [
    "planning",
    "devices",
    "columns",
    "visibleColumns",
    "objectSeasons",
  ]) {
    assert.deepEqual(
      filtered[field],
      changed[field],
      "A filter reset preserves " + field,
    );
  }
  assert.deepEqual(filtered.groups.crops.sort, changed.groups.crops.sort);
  assert.deepEqual(filtered.groups.woody, changed.groups.woody);
  assert.equal(filtered.groups.crops.search, "");
  assert.deepEqual(filtered.groups.crops.sources, initial.groups.crops.sources);
  page.commit(changed);

  applyReset("planning");
  const planned = plain(page.preferences());
  assert.deepEqual(planned.planning, initial.planning);
  assert.deepEqual(planned.devices, initial.devices);
  for (const field of [
    "groups",
    "objectSeasons",
    "columns",
    "visibleColumns",
  ]) {
    assert.deepEqual(
      planned[field],
      changed[field],
      "A planning reset preserves " + field,
    );
  }
  page.dispose();
}
const filterOnly = fixture();
for (const role of ["honey", "aging"]) {
  assert.equal(
    filterOnly.doc.querySelector(
      "#" + role + ' [data-guide-control-group="planning"]',
    ),
    null,
    "A view without planning controls has no empty section",
  );
}
assert.equal(
  filterOnly.doc.querySelectorAll(".planting-mode,.planting-mode-summary")
    .length,
  0,
  "Object applicability and stable annual-production views do not acquire an outdoor planting-mode control",
);
filterOnly.context.CropPage.dispose();
console.log(
  "PASS crop object queries, current storage/lifecycle, explicit season " +
    "callbacks and scoped resets without " +
    "label or position inference",
);
