"use strict";
// Independent no-DOM examples for all crop applications and both processing views.
const assert = require("node:assert/strict");
const C = require("../../web/pc/contracts/global-conditions.js");
const Crop = require("../../web/pc/features/crops/application.js");
const CS = require("../../web/pc/features/crops/planting-state.js");
const Process = require("../../web/pc/features/processing/application.js");
const PS = require("../../web/pc/features/processing/state.js");
const Fixtures = require("../helpers/effective-domain-inputs.cjs");
const copy = (value) => structuredClone(value);
const modes = ["none", "nonartisan", "artisan", "rancher"];
const source = {
  methodIds: [],
  coverage: "not-assessed",
  summary: "来源说明",
  notes: [],
  plantingNotes: [],
  inlineNotes: ["真实备注"],
  outdoorSeasonal: true,
  yearRoundLocations: ["greenhouse"],
  sources: ["asset#native-rule"],
};
const seasons = ["spring", "summer"];
const CropColumns = require("../../web/pc/features/crops/columns.js");
const calendar = (start, step = 1) =>
  Array.from(
    { length: Math.floor((28 - start) / step) + 1 },
    (_, index) => start + step * index,
  );
const dateCases = [
  [calendar(1), "每日"],
  [calendar(22), "每月22–28日"],
  [calendar(1, 3), "每月从1日起，每3天产出"],
  [calendar(2, 2), "每月从2日起，每2天产出"],
  [calendar(1, 4), "每月从1日起，每4天产出"],
  [calendar(1, 5), "每月从1日起，每5天产出"],
  [calendar(5, 5), "每月从5日起，每5天产出"],
  [calendar(3, 3), "每月从3日起，每3天产出"],
  [[1, 4, 7], "每月1、4、7日"],
  [[1, 2, 4, 5, 7], "每月1–2、4–5、7日"],
  [[28], "每月28日"],
  [[27, 28], "每月27–28日"],
  [[], "无产出日"],
  [[28, 3, 3], "28、3、3日"],
  [[1, 1, 2], "1、1、2日"],
];
for (const [dates, expected] of dateCases) {
  const before = JSON.stringify(dates);
  assert.equal(CropColumns.productionDays(dates), expected);
  assert.equal(JSON.stringify(dates), before);
}
for (const invalid of [null, {}, [0], [29], [true], [1.5], ["1"], Array(1)]) {
  assert.throws(
    () => CropColumns.productionDays(invalid),
    /explicit month-day/,
  );
}
const catalogue = {
  profile: "vanilla",
  sources: [{ id: "V", label: "来源" }],
  kinds: ["crop", "fruit-tree", "bush"].map((id) => ({
    id,
    label: "相同译名",
  })),
  produceTypes: [{ id: "category:-79", label: "水果" }],
  plants: ["A", "B", "F", "T"].map((id) => ({
    id,
    nativeSeedId: id,
    harvestRuleId: "normal",
    label: "相同译名",
    pack: "V",
    kindId: id === "T" ? "fruit-tree" : "crop",
    produceTypeIds: ["category:-79"],
    produceTypesByItem: { [id + "item"]: ["category:-79"] },
  })),
  devices: [
    { id: "raw", label: "直接出售", chain: false, machines: [] },
    { id: "keg", label: "设备", chain: false, machines: ["keg"] },
  ],
  fertilizers: [{ id: "none", label: "无" }],
};
const unlocks = catalogue.plants.map((plant) => ({
  seed: plant.id,
  label: plant.label,
  name: plant.label,
  kindId: plant.kindId,
  seasons: ["spring"],
  unlock: "unknown",
  unlockLabel: "已获取种苗",
  purchaseSummary: "可查询",
}));
const meta = Object.fromEntries(
  catalogue.plants.map((plant) => [
    plant.id,
    {
      nativeSeedId: plant.nativeSeedId,
      harvestRuleId: plant.harvestRuleId,
      kindId: plant.kindId,
      growth: 4,
      regrow: plant.id === "T" ? 1 : -1,
      harvests: plant.id === "T" ? 28 : 6,
      cost: plant.id === "B" ? null : 2,
      seedCost: plant.id === "B" ? null : 2,
      seedPurchaseAvailable: true,
    },
  ]),
);
const plans = Object.fromEntries(
  catalogue.plants.map((plant) => [
    plant.id,
    [{ item: plant.id + "item", name: "实际产物", amount: 1, raw: 8 }],
  ]),
);
const routes = Object.fromEntries(
  catalogue.plants.map((plant) => [
    plant.id + "item",
    [
      {
        id: "recipe:" + plant.id,
        selectionId: "keg",
        net: 20,
        path: "相同译名路线",
        time: "1600分钟",
        machines: ["keg"],
        coalUnits: 0,
        coalReferencePrice: 0,
        batchDays: 1,
        work: { keg: { days: 1, batches: 1, bulk: false } },
      },
    ],
  ]),
);
const growth = Object.fromEntries(
  ["A", "B", "F"].map((id) => [
    id,
    { none: { days: 4, regrow: -1, seedCost: meta[id].seedCost } },
  ]),
);
const methods = {
  selectionDevices: catalogue.devices,
  machineNames: { keg: "设备" },
  plantingMetadata: meta,
  growth,
  agriculturistGrowth: growth,
  fertilizers: catalogue.fertilizers.map((row) => ({
    id: row.id,
    name: row.label,
    item: null,
  })),
  professions: Object.fromEntries(
    modes.map((mode) => [
      mode,
      { selectionPlans: plans, selectionRoutes: routes },
    ]),
  ),
  bearProfessions: {},
};
const views = {
  plants: Object.fromEntries(
    catalogue.plants.map((plant) => [
      plant.id,
      {
        nativeSeedId: plant.nativeSeedId,
        harvestRuleId: plant.harvestRuleId,
        itemId: plant.id + "item",
        seedItem: {
          id: "(O)" + plant.id,
          name: "原生种苗",
          description: "原生种苗说明",
          contentPack: plant.pack,
        },
        kindLabel: "展示类型",
        yield: 1,
        dates: [],
      },
    ]),
  ),
  memberships: {
    seasonal: { spring: ["A", "B", "F"], all: ["A", "B", "F"] },
    comparison: { spring: ["A", "B", "F"], all: ["A", "B", "F"] },
    woody: { spring: ["T"], all: ["T"] },
    "year-round": ["A"],
    honey: ["F"],
    aging: ["aging:rule"],
  },
  honey: {
    F: {
      honeyName: "独立成品蜜",
      base: 10,
      values: Object.fromEntries(
        modes.map((mode) => [mode, { sale: 120, extra: "独立副产物" }]),
      ),
      extraOutputs: [
        { ruleId: "extra-rule", itemId: "Aitem", probability: 0.1 },
      ],
      extraPacks: [],
    },
  },
  aging: {
    "aging:rule": {
      plantingId: "A",
      itemId: "Aitem",
      name: "相同译名",
      path: "陈酿路线",
      rawCount: 2,
      days: 10,
      values: Object.fromEntries(
        modes.map((mode) => [
          mode,
          { gross: 200, perRaw: 80, extraPerCaskDay: 4 },
        ]),
      ),
      contentPacks: [],
      coalUnits: 1,
      coalReferencePrice: 15,
    },
  },
};
const transition = {
  spring: [
    {
      seed: "A",
      label: "相同译名",
      unlockLabel: "已获取种苗",
      purchaseSummary: "来源",
      seasons,
      consecutive: 2,
      lastSeason: "summer",
      growth: 4,
      regrow: -1,
      cost: 2,
      acquisition: source,
      watering: true,
      raised: false,
    },
  ],
  summer: [],
  fall: [],
  winter: [],
};
const inputs = {
  catalogue,
  methods,
  unlocks,
  acquisitions: Object.fromEntries(
    catalogue.plants.map((plant) => [plant.id, source]),
  ),
  views,
  transition,
  equipment: null,
  embedded: true,
};
const before = JSON.stringify(inputs);
const app = Crop.create({
  input: Fixtures.crops(inputs),
  embedded: inputs.embedded ?? true,
});
const defaults = CS.defaults(catalogue);
const conditions = C.defaults();
const query = (role, preferences = defaults, season = "spring") =>
  app.query({ role, season, preferences, conditions });
// Missing ordinary crop scenarios are invalid current facts. Woody plants keep
// their explicit non-applicability rather than sharing a missing-row fallback.
{
  const effective = Fixtures.crops(inputs);
  const make = (facts) =>
    Crop.create({
      input: Fixtures.Input.define(effective.context, facts, effective.view),
    });
  for (const edit of [
    (facts) => {
      delete facts.methods.growth.A;
    },
    (facts) => {
      delete facts.methods.growth.A.none;
    },
    (facts) => {
      delete facts.methods.agriculturistGrowth.A;
    },
    (facts) => {
      delete facts.methods.agriculturistGrowth.A.none;
    },
    (facts) => {
      facts.methods.growth.A.none.days = 0;
    },
    (facts) => {
      facts.methods.growth.A.none.regrow = 2;
    },
  ]) {
    const facts = copy(effective.facts);
    edit(facts);
    assert.throws(() => make(facts), /Complete current crop growth scenarios/);
  }
  const woody = make(copy(effective.facts));
  assert.equal(
    woody.detail({ kind: "plant", plantingId: "T" }, { conditions }).maturity,
    null,
  );
  woody.dispose();
  const facts = copy(effective.facts);
  const ids = ["none", "465", "466", "918"];
  const dry = [
    [8, 7, 6, 5],
    [7, 6, 5, 4],
  ];
  const water = [
    [6, 5, 4, 3],
    [5, 4, 3, 2],
  ];
  facts.methods.fertilizers = ids.map((id) => ({ id, name: id, item: null }));
  facts.content.items.A = "V";
  facts.acquisitions.A.cultivation.isPaddy = true;
  facts.methods.plantingMetadata.A.growth = 8;
  for (const table of ["growth", "agriculturistGrowth"]) {
    facts.methods[table] = copy(facts.methods[table]);
  }
  for (const table of ["growth", "agriculturistGrowth"]) {
    for (const seed of ["B", "F"]) {
      facts.methods[table][seed] = Object.fromEntries(
        ids.map((id) => [id, copy(facts.methods[table][seed].none)]),
      );
    }
  }
  for (const [table, days] of [
    ["growth", dry[0]],
    ["agriculturistGrowth", dry[1]],
    ["paddyGrowth", water[0]],
    ["paddyAgriculturistGrowth", water[1]],
  ]) {
    facts.methods[table].A = Object.fromEntries(
      ids.map((id, index) => [
        id,
        { days: days[index], regrow: -1, seedCost: 2 },
      ]),
    );
  }
  const original = JSON.stringify(facts);
  const paddy = make(facts);
  const preview = require("../../web/pc/features/items/model.js").preview();
  for (const [index, id] of ids.entries()) {
    for (const ag of [false, true]) {
      for (const nearWater of [false, true]) {
        const selected = {
          ...preview,
          growthFertilizerId: id,
          agriculturist: ag,
          paddyWatered: nearWater,
        };
        const detail = paddy.detail(
          { kind: "plant", plantingId: "A" },
          { conditions, preview: selected },
        );
        const section = paddy
          .itemFacet({ id: "(O)A" }, conditions, selected)
          .sections.find((value) => value.id === "crop-seed-plant:A");
        assert.equal(
          detail.maturity.days,
          (nearWater ? water : dry)[Number(ag)][index],
        );
        assert.equal(detail.maturity.regrow, -1);
        assert.equal(
          section.controls.filter(
            (value) => value.previewKey === "paddyWatered",
          ).length,
          1,
        );
        assert.deepEqual(
          section.facts
            .filter((value) => value.label === "成熟（天）")
            .map((value) => value.value),
          [detail.maturity.days],
        );
      }
    }
  }
  assert.equal(JSON.stringify(facts), original);
  paddy.dispose();
  for (const table of [
    "growth",
    "agriculturistGrowth",
    "paddyGrowth",
    "paddyAgriculturistGrowth",
  ]) {
    for (const id of ids) {
      const missing = copy(facts);
      delete missing.methods[table].A[id];
      assert.throws(
        () => make(missing),
        /Complete current crop growth scenarios/,
      );
    }
  }
}
assert.equal(
  app.describe({ kind: "plant", id: "A" }).brief,
  "展示类型；种苗：原生种苗。",
);
for (const invalid of [undefined, null, "", "   ", 0]) {
  const bad = copy(inputs);
  if (invalid === undefined) {
    delete bad.views.plants.A.kindLabel;
  } else {
    bad.views.plants.A.kindLabel = invalid;
  }
  assert.throws(
    () => Crop.create({ input: Fixtures.crops(bad) }),
    /Invalid crop view fact/,
  );
}
let rows = query("seasonal").rows;
assert.equal(rows.find((row) => row.id === "A").net, 108);
assert.equal(rows.find((row) => row.id === "A").raw, 36);
assert.equal(rows.at(-1).id, "B");
assert.equal(rows.at(-1).net, null);
assert.equal(
  rows.find((row) => row.id === "A").selections[0].routeId,
  "recipe:A",
);
assert(rows.every((row) => !Object.hasOwn(row, "rank")));
assert.deepEqual(
  rows.map((row) => row.id),
  ["A", "F", "B"],
  "Net descending with stable original tie order remains without an ordinal field",
);
assert(
  query("seasonal", defaults, "all").rows.every(
    (row) => !Object.hasOwn(row, "rank"),
  ),
);
const hiddenSearch = CS.patch(catalogue, defaults, {
  groups: { crops: { search: "查询" } },
  visibleColumns: { seasonal: ["name"] },
});
const hiddenRows = query("seasonal", hiddenSearch).rows;
assert.deepEqual(
  hiddenRows.map((row) => row.id),
  ["A", "F", "B"],
);
assert(
  hiddenRows.every((row) => row.searchMatchText === "可查询"),
  "A hidden purchase-summary hit remains visible as explicit display context",
);
assert.equal(hiddenRows[0].net, 108);
rows = query(
  "seasonal",
  CS.patch(catalogue, defaults, { planning: { startDay: 28 } }),
).rows;
assert.deepEqual(
  [
    rows.find((row) => row.id === "A").harvests,
    rows.find((row) => row.id === "A").net,
    rows.find((row) => row.id === "A").daily,
  ],
  [0, -2, -2],
);
assert.equal(
  query("comparison").rows.find((row) => row.id === "A").valuesByMethod.keg,
  108,
);
assert.equal(
  query("comparison").rows.find((row) => row.id === "B").valuesByMethod.keg,
  null,
);
assert.equal(query("woody").rows[0].gross, 560);
assert.equal(query("woody").rows[0].daily, 20);
assert.throws(() => query("growth"), /Unknown crop application role/);
assert.equal(query("year-round").rows[0].daily, 4.5);
assert.equal(query("honey").rows[0].daily, 30);
assert.equal(query("honey").rows[0].extraOutputs[0].probability, 0.1);
assert.deepEqual(
  [
    query("aging").rows[0].sale,
    query("aging").rows[0].net,
    query("aging").rows[0].efficiency,
  ],
  [200, -155, 4],
);
assert.equal(query("transition").rows[0].span, 2);
assert.equal(query("transition", defaults, "all").rows.length, 1);
assert.deepEqual(Crop.spans(["winter", "spring"]).sequences, [
  ["winter", "spring"],
]);
// Honey names come from explicit native-item facts, independently of the flower label.
const honey = query("honey");
assert.equal(honey.rows[0].name, "相同译名");
assert.equal(honey.rows[0]["honey-name"], "独立成品蜜");
assert.deepEqual(
  honey.definitions.slice(0, 2).map((column) => [column.id, column.label]),
  [
    ["name", "花"],
    ["honey-name", "花蜜名称"],
  ],
);
assert(defaults.visibleColumns.honey.includes("honey-name"));
const hiddenHoney = CS.patch(catalogue, defaults, {
  groups: { honey: { search: "独立成品蜜" } },
  visibleColumns: { honey: ["name"] },
});
const honeyHits = query("honey", hiddenHoney).rows;
assert.deepEqual(
  honeyHits.map((row) => row.id),
  ["F"],
);
assert.equal(honeyHits[0].searchMatchText, "独立成品蜜");
assert.equal(
  honeyHits[0].daily,
  30,
  "Searching a hidden honey-name column preserves economic values",
);
const namedHoney = copy(inputs);
namedHoney.views.memberships.honey = ["F", "A"];
namedHoney.views.honey.F.honeyName = "Z honey";
namedHoney.views.honey.A = {
  ...copy(namedHoney.views.honey.F),
  honeyName: "A honey",
};
const namedApp = Crop.create({ input: Fixtures.crops(namedHoney) });
const honeySort = CS.patch(catalogue, defaults, {
  groups: { honey: { sort: { key: "honey-name", direction: "ascending" } } },
});
assert.deepEqual(
  namedApp
    .query({ role: "honey", preferences: honeySort, conditions })
    .rows.map((row) => row.id),
  ["A", "F"],
  "Distinct native IDs with identical flower labels sort by explicit honey names",
);
namedApp.dispose();
for (const missing of [undefined, null, "", "   "]) {
  const invalid = copy(inputs);
  if (missing === undefined) {
    delete invalid.views.honey.F.honeyName;
  } else {
    invalid.views.honey.F.honeyName = missing;
  }
  assert.throws(
    () => Crop.create({ input: Fixtures.crops(invalid) }),
    /Missing honey display name/,
  );
}
const invalidViews = copy(inputs);
delete invalidViews.views.memberships;
assert.throws(
  () => Crop.create({ input: Fixtures.crops(invalidViews) }),
  /Explicit crop view facts required/,
);
const invalidCatalogue = copy(inputs);
delete invalidCatalogue.catalogue.plants;
assert.throws(
  () =>
    Crop.create({
      input: Fixtures.Input.define(
        Fixtures.crops(inputs).context,
        invalidCatalogue,
      ),
    }),
  /Explicit crop catalogue required/,
);
assert.equal(
  query(
    "seasonal",
    CS.patch(catalogue, defaults, { groups: { crops: { sources: [] } } }),
  ).rows.length,
  0,
);
assert.equal(
  query(
    "year-round",
    CS.patch(catalogue, defaults, {
      objectSeasons: { "year-round": "winter" },
    }),
  ).rows.length,
  0,
);
assert.equal(
  query("seasonal", defaults, "all").rows.length,
  3,
  "All seasons is a union, not four copies",
);
assert.equal(
  JSON.stringify(inputs),
  before,
  "Applications do not mutate inputs",
);
const emptyDevices = CS.patch(catalogue, defaults, {
  devices: { raw: false, keg: false },
});
for (const row of query("seasonal", emptyDevices).rows) {
  assert.equal(row.net, null);
  assert.equal(row.daily, null);
  assert.equal(row.method, "所选设备无适用方式");
  assert.equal(row.applicability, "method-unavailable");
}
const rawOnly = CS.patch(catalogue, defaults, { devices: { keg: false } });
assert.equal(
  query("seasonal", rawOnly).rows.find((row) => row.id === "A").net,
  36,
);
assert.equal(
  query("comparison", emptyDevices).rows.find((row) => row.id === "A")
    .valuesByMethod.best,
  null,
  "No selected way has a best comparison value",
);
assert.equal(
  query("comparison", rawOnly).rows.find((row) => row.id === "A").valuesByMethod
    .best,
  36,
);
assert.deepEqual(query("comparison", rawOnly).selectedDeviceIds, ["raw"]);
assert.deepEqual(query("comparison", rawOnly).usedDeviceIds, []);
assert.deepEqual(query("comparison").usedDeviceIds, ["keg"]);
assert.equal(
  query("comparison").rows.find((row) => row.id === "A").valuesByMethod.best,
  108,
  "Returning devices invalidates selected comparison evaluation",
);
assert.equal(
  query("seasonal").rows.find((row) => row.id === "A").net,
  108,
  "Returning devices invalidates only selected evaluation",
);
const translated = copy(inputs);
translated.unlocks.forEach((plant) => (plant.label = "新译名"));
translated.catalogue.plants.forEach((plant) => (plant.label = "新译名"));
assert.deepEqual(
  Crop.create({
    input: Fixtures.crops(translated),
    embedded: translated.embedded ?? true,
  })
    .query({
      role: "seasonal",
      season: "spring",
      preferences: defaults,
      conditions,
    })
    .rows.map((row) => [row.id, row.net]),
  query("seasonal").rows.map((row) => [row.id, row.net]),
);
assert.deepEqual(
  query("comparison", emptyDevices).definitions.map((column) => column.id),
  ["name", "raw", "best", "acquisition"],
);
assert.equal(
  Object.hasOwn(
    query("comparison", emptyDevices).rows.find((row) => row.id === "A")
      .valuesByMethod,
    "keg",
  ),
  false,
  "Unselected device values are not calculated or projected",
);
assert.equal(
  query(
    "comparison",
    CS.patch(catalogue, emptyDevices, {
      groups: { machines: { search: "108" } },
    }),
  ).rows.length,
  0,
  "A removed device column does not remain a searchable table value",
);
// Structured dates produce only display changes. The old complete production
// sort value and every yield, price and native record identity remain intact.

const expanded = JSON.parse(JSON.stringify(inputs));
const newDevices = [
  { id: "19", label: "同名设备", chain: false, machines: ["19"] },
  {
    id: "chain:keg|19",
    label: "同名设备",
    chain: true,
    machines: ["keg", "19"],
  },
];
expanded.catalogue.devices.push(...newDevices, {
  id: "hidden-device",
  label: "未启用设备",
  chain: false,
  machines: ["hidden-device"],
});
expanded.methods.selectionDevices.push(...newDevices);
for (const variant of Object.values(expanded.methods.professions)) {
  for (const [id, net] of [
    ["19", 30],
    ["chain:keg|19", 50],
  ]) {
    variant.selectionRoutes.Aitem.push({
      ...variant.selectionRoutes.Aitem[0],
      id: "native-recipe:" + id,
      selectionId: id,
      net,
      path: "相同译名路线",
      machines: id === "19" ? ["19"] : ["keg", "19"],
    });
  }
}
const expandedBefore = JSON.stringify(expanded);
const expandedApp = Crop.create({
  input: Fixtures.crops(expanded),
  embedded: expanded.embedded ?? true,
});
const expandedDefaults = CS.defaults(expanded.catalogue);
const expandedQuery = (preferences) =>
  expandedApp.query({
    role: "comparison",
    season: "spring",
    preferences,
    conditions,
  });
const expandedResult = expandedQuery(expandedDefaults);
const expandedA = expandedResult.rows.find((row) => row.id === "A");
assert.deepEqual(
  expandedResult.definitions.map((column) => column.id),
  ["name", "raw", "keg", "19", "chain:keg|19", "best", "acquisition"],
  "Every current visible single-device and ordered-chain ID receives its own comparison column",
);
assert.deepEqual(
  expandedA.valuesByMethod,
  { raw: 36, keg: 108, 19: 168, "chain:keg|19": 288, best: 288 },
  "Six explicit harvests minus six seeds use each independent device route",
);
assert.equal(
  expandedResult.rows.find((row) => row.id === "F").valuesByMethod["19"],
  null,
  "A method without a route is unavailable rather than a raw-sale fallback",
);
assert.equal(
  expandedResult.rows.find((row) => row.id === "B").valuesByMethod[
    "chain:keg|19"
  ],
  null,
  "Unknown planting cost remains unavailable",
);
const selectedRaw = CS.patch(expanded.catalogue, expandedDefaults, {
  devices: Object.fromEntries(
    expanded.catalogue.devices.map((device) => [
      device.id,
      device.id === "raw",
    ]),
  ),
});
assert.deepEqual(
  expandedQuery(selectedRaw).rows.find((row) => row.id === "A").valuesByMethod,
  { raw: 36, best: 36 },
  "Only selected device columns are calculated and projected",
);
assert.deepEqual(expandedQuery(selectedRaw).selectedDeviceIds, ["raw"]);
assert.deepEqual(expandedQuery(selectedRaw).usedDeviceIds, []);
const unselectedSort = CS.patch(expanded.catalogue, selectedRaw, {
  groups: {
    machines: { sort: { key: "chain:keg|19", direction: "ascending" } },
  },
});
assert.deepEqual(expandedQuery(unselectedSort).sort, {
  key: "best",
  direction: "descending",
});
assert.deepEqual(unselectedSort.groups.machines.sort, {
  key: "chain:keg|19",
  direction: "ascending",
});
const restoredSort = CS.patch(expanded.catalogue, unselectedSort, {
  devices: { "chain:keg|19": true },
});
assert.deepEqual(expandedQuery(restoredSort).sort, {
  key: "chain:keg|19",
  direction: "ascending",
});
assert(
  expandedDefaults.columns.comparison.includes("hidden-device"),
  "The full current catalogue retains hidden content column preferences",
);
assert(
  !expandedResult.definitions.some((column) => column.id === "hidden-device"),
  "Only current content devices appear in actual results",
);
assert.equal(JSON.stringify(expanded), expandedBefore);
expandedApp.dispose();

const bushes = copy(inputs);
for (const entry of [
  bushes.catalogue.plants.find((plant) => plant.id === "T"),
  bushes.unlocks.find((plant) => plant.seed === "T"),
  bushes.methods.plantingMetadata.T,
]) {
  entry.kindId = "bush";
}
bushes.methods.plantingMetadata.T.regrow = 0;
bushes.views.plants.T.dates = calendar(1, 3);
const bushBefore = JSON.stringify(bushes);
const bushApp = Crop.create({
  input: Fixtures.crops(bushes),
  embedded: bushes.embedded ?? true,
});
const bushDefaults = CS.defaults(bushes.catalogue);
const bushAsk = (role) =>
  bushApp.query({
    role,
    season: "spring",
    preferences: bushDefaults,
    conditions,
  });
const bushRow = bushAsk("woody").rows[0];
const productionColumn = bushAsk("woody").definitions.find(
  (column) => column.id === "production",
);
assert.equal(bushRow.production, "每月1,4,7,10,13,16,19,22,25,28日");
assert.equal(bushRow.display.production, "每月从1日起，每3天产出");
assert.equal(productionColumn.getValue(bushRow), bushRow.production);
assert.equal(
  productionColumn.format(bushRow.production, bushRow),
  "每月从1日起，每3天产出",
);
assert.equal(productionColumn.kind, "text");
assert.equal(bushRow.yield, 1);
assert.equal(bushRow.gross, 560);
assert.equal(JSON.stringify(bushes), bushBefore);
bushApp.dispose();
// The three planning views share one selected-way state and keep their own
// seasonal, mature-plant and stable-growing return units.
{
  const selectedPreferences = (ids) =>
    CS.patch(catalogue, defaults, {
      devices: Object.fromEntries(
        catalogue.devices.map((device) => [device.id, ids.includes(device.id)]),
      ),
    });
  for (const role of ["woody", "year-round"]) {
    const unavailable = query(role, selectedPreferences([])).rows[0];
    assert.equal(unavailable.method, "所选设备无适用方式");
    assert.equal(unavailable.gross, null);
    assert.equal(unavailable.daily, null);
    assert.deepEqual(unavailable.selections, []);
    assert.equal(unavailable.applicability, "method-unavailable");
    const raw = query(role, selectedPreferences(["raw"])).rows[0];
    assert.equal(raw.method, "直接出售");
    assert.equal(raw.daily, role === "woody" ? 8 : 1.5);
    assert.equal(raw.selections[0].routeId, null);
    const single = query(role, selectedPreferences(["keg"])).rows[0];
    assert.equal(single.daily, role === "woody" ? 20 : 4.5);
    assert.equal(
      single.selections[0].routeId,
      "recipe:" + (role === "woody" ? "T" : "A"),
    );
    assert.equal(
      query(role).rows[0].daily,
      role === "woody" ? 20 : 4.5,
      "Another role and empty/raw selection do not leave stale cached results",
    );
  }
  const stableRaw = query(
    "year-round",
    CS.patch(catalogue, selectedPreferences(["raw"]), {
      planning: { startDay: 28 },
    }),
  ).rows[0];
  assert.equal(stableRaw.daily, 1.5);
  assert.equal(stableRaw.growth, 4);
  assert.equal(
    stableRaw.growthText,
    "4/单收",
    "Year-round growth is retained independently of the seasonal planting window",
  );
  const noDevices = query("year-round", selectedPreferences([])).rows[0];
  assert.equal(noDevices.growth, 4);
  assert.equal(noDevices.growthText, "4/单收");
  const rich = copy(inputs);
  rich.catalogue.devices.push(
    { id: "dry", label: "同名设备", chain: false, machines: ["dry"] },
    {
      id: "chain:keg|dry",
      label: "同名方式",
      chain: true,
      machines: ["keg", "dry"],
    },
  );
  for (const candidates of Object.values(
    rich.methods.professions.none.selectionRoutes,
  )) {
    const original = candidates[0];
    candidates.push(
      {
        ...original,
        id: "dry:" + original.id,
        selectionId: "dry",
        machines: ["dry"],
        net: 12,
        path: "同名方式",
        work: { dry: { days: 1, batches: 1 } },
      },
      {
        ...original,
        id: "chain:" + original.id,
        selectionId: "chain:keg|dry",
        machines: ["keg", "dry"],
        net: 50,
        coalUnits: 1,
        coalReferencePrice: 15,
        path: "同名方式",
        work: { keg: { days: 1, batches: 1 }, dry: { days: 1, batches: 1 } },
        batchDays: 2,
      },
    );
  }
  rich.methods.professions.artisan = copy(rich.methods.professions.artisan);
  for (const candidates of Object.values(
    rich.methods.professions.artisan.selectionRoutes,
  )) {
    for (const route of candidates) {
      route.net += 30;
    }
  }
  rich.methods.bearProfessions.none = {
    selectionPlans: Object.fromEntries(
      ["A", "T"].map((id) => [
        id,
        [{ ...rich.methods.professions.none.selectionPlans[id][0], raw: 100 }],
      ]),
    ),
  };
  const richBefore = JSON.stringify(rich);
  const richApp = Crop.create({
    input: Fixtures.crops(rich),
    embedded: rich.embedded ?? true,
  });
  const richDefaults = CS.defaults(rich.catalogue);
  const cheap = C.selectAssumption(conditions, "coalPrice", 15);
  const artisan = C.selectProfession(
    C.selectProfession(cheap, "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  const bear = C.selectEvent(cheap, "bearKnowledge", true);
  const ask = (role, ids, global = cheap) =>
    richApp
      .query({
        role,
        season: "spring",
        preferences: CS.patch(rich.catalogue, richDefaults, {
          devices: Object.fromEntries(
            rich.catalogue.devices.map((device) => [
              device.id,
              ids.includes(device.id),
            ]),
          ),
        }),
        conditions: global,
      })
      .rows.find((row) => row.id === (role === "woody" ? "T" : "A"));
  for (const role of ["seasonal", "woody", "year-round"]) {
    const amount = (perItem) =>
      role === "seasonal"
        ? perItem * 6 - 12
        : role === "woody"
          ? perItem
          : (perItem - 2) / 4;
    const actual = (row) => (role === "seasonal" ? row.net : row.daily);
    assert.equal(
      actual(ask(role, ["keg", "dry"])),
      amount(20),
      "Single devices never silently select the unselected ordered chain",
    );
    assert.equal(
      actual(ask(role, ["chain:keg|dry"])),
      amount(50),
      "A selected complete chain does not require its standalone options",
    );
    assert.equal(
      actual(ask(role, ["chain:keg|dry"], conditions)),
      amount(-185),
      "Explicit processing can have a negative return without unselected raw fallback",
    );
    assert.equal(
      actual(ask(role, ["raw", "chain:keg|dry"], conditions)),
      amount(8),
      "Only explicitly selected raw can replace an unprofitable chain",
    );
    assert.equal(
      actual(ask(role, ["chain:keg|dry"], artisan)),
      amount(80),
      "Profession changes invalidate the selected-way price cache",
    );
    assert.equal(
      actual(
        ask(
          role,
          rich.catalogue.devices.map((device) => device.id),
          bear,
        ),
      ),
      amount(100),
      "Bear knowledge updates each raw option and its chosen route",
    );
    assert.equal(
      actual(ask(role, ["chain:keg|dry"])),
      amount(50),
      "Returning to prior legal conditions recomputes the correct value",
    );
  }
  assert.equal(
    ask("woody", ["chain:keg|dry"]).gross,
    1400,
    "Mature seasonal returns never deduct first seedling expense",
  );
  assert.equal(JSON.stringify(rich), richBefore);
  richApp.dispose();
  const multi = copy(rich);
  for (const id of ["A", "T"]) {
    multi.methods.professions.none.selectionPlans[id].push({
      item: "unprocessed-item",
      name: "同名产物",
      amount: 0.5,
      raw: 2,
    });
    multi.views.plants[id].yield = 1.5;
  }
  const multiApp = Crop.create({
    input: Fixtures.crops(multi),
    embedded: multi.embedded ?? true,
  });
  const multiDefaults = CS.defaults(multi.catalogue);
  const multiAsk = (role, ids) =>
    multiApp
      .query({
        role,
        season: "spring",
        preferences: CS.patch(multi.catalogue, multiDefaults, {
          devices: Object.fromEntries(
            multi.catalogue.devices.map((device) => [
              device.id,
              ids.includes(device.id),
            ]),
          ),
        }),
        conditions: cheap,
      })
      .rows.find((row) => row.id === (role === "woody" ? "T" : "A"));
  for (const role of ["woody", "year-round"]) {
    const missing = multiAsk(role, ["chain:keg|dry"]);
    assert.equal(missing.daily, null);
    assert.equal(missing.method, "所选设备无适用方式");
    assert.deepEqual(missing.selections, []);
    const explicitRaw = multiAsk(role, ["raw", "chain:keg|dry"]);
    assert.equal(explicitRaw.daily, role === "woody" ? 51 : 12.25);
    assert.equal(explicitRaw.selections.length, 2);
  }
  multiApp.dispose();
  const unknown = copy(inputs);
  unknown.views.memberships["year-round"] = ["B"];
  const unknownApp = Crop.create({
    input: Fixtures.crops(unknown),
    embedded: unknown.embedded ?? true,
  });
  const unknownRow = unknownApp.query({
    role: "year-round",
    preferences: CS.defaults(unknown.catalogue),
    conditions,
  }).rows[0];
  assert.equal(unknownRow.daily, null);
  assert.equal(unknownRow.applicability, "unknown-cost");
  assert.equal(unknownRow.selections[0].routeId, "recipe:B");
  unknownApp.dispose();
}
const pCatalogue = {
  ...catalogue,
  conditionCoverage: { status: "complete", unresolved: [] },
  equipmentSources: [{ id: "V", label: "原版" }],
  sectionDevices: Object.fromEntries(
    ["spring", "summer", "fall", "winter", "all"].map((season) => [
      "priority-" + season,
      ["keg", "bulk", "Cornucopia_DryingRack", "chain:keg|bulk"],
    ]),
  ),
  devices: [
    { id: "keg", label: "设备", chain: false, machines: ["keg"] },
    { id: "bulk", label: "批量设备", chain: false, machines: ["bulk"] },
    {
      id: "Cornucopia_DryingRack",
      label: "晾晒",
      chain: false,
      machines: ["Cornucopia_DryingRack"],
    },
    {
      id: "chain:keg|bulk",
      label: "多步",
      chain: true,
      machines: ["keg", "bulk"],
    },
  ],
};
const prices = (value) =>
  Object.fromEntries(modes.map((mode) => [mode, value]));
const record = (id, machine, extra = {}) => ({
  id,
  conditionStatus: "unconditional",
  requirements: [],
  conditionLabel: "",
  plantingId: "A",
  itemId: "Aitem",
  cropKey: "A:Aitem",
  machine,
  selectionId: machine,
  machineIds: [machine],
  rackWork: machine === "Cornucopia_DryingRack" ? 1 : 0,
  none: false,
  seasons,
  rawPrices: prices(10),
  salePrices: prices(30),
  auxiliaryCosts: prices(5),
  coalUnits: 0,
  coalReferencePrice: 0,
  work: 1,
  products: [
    {
      itemId: "native-product",
      preserve: null,
      quality: 0,
      label: "同名成品",
      count: 1,
      role: "final",
    },
  ],
  auxiliaries: [],
  timings: [
    {
      machine,
      name: "设备",
      minutes: 1600,
      days: 0,
      input: 1,
      output: 1,
      inputName: "原料",
      outputName: "成品",
      bulk: false,
    },
  ],
  ...extra,
});
const registry = [
  record("rule1", "keg"),
  record("rule2", "bulk", { bulk: true }),
  record("rule3", "Cornucopia_DryingRack"),
];
const index = Object.fromEntries(
  ["spring", "summer", "fall", "winter", "all"].map((id) => [
    "priority-" + id,
    registry.map((row, ref) => [ref, "同名作物", "同名路线"]),
  ]),
);
const chain = record("native-chain", "keg", {
  selectionId: "chain:keg|bulk",
  machineIds: ["keg", "bulk"],
  path: "同名路线",
  machines: ["keg", "bulk"],
  work: 2,
  rackWork: 0,
  products: [
    {
      itemId: "native-product",
      preserve: null,
      quality: 0,
      label: "多步成品",
      count: 1,
      role: "final",
    },
  ],
  rawPrices: prices(10),
  salePrices: prices(50),
  auxiliaryCosts: prices(5),
  coalUnits: 0,
  coalReferencePrice: 0,
  auxiliaries: [],
  timings: [
    {
      machine: "keg",
      name: "设备",
      minutes: 1600,
      days: 0,
      input: 1,
      output: 1,
      inputName: "原料",
      outputName: "成品",
      bulk: false,
    },
  ],
});
const pInputs = {
  equipment: { profile: pCatalogue.profile, devices: [] },
  catalogue: pCatalogue,
  registry: [...registry, chain],
  index: Object.fromEntries(
    Object.entries(index).map(([section, entries]) => [
      section,
      [...entries, [3, "同名作物", "同名路线"]],
    ]),
  ),
  plantAcquisition: inputs.acquisitions,
  deviceAcquisition: {},
};
const pBefore = JSON.stringify(pInputs);
const pApp = Process.create({
  input: Fixtures.crops(pInputs),
  embedded: pInputs.embedded ?? true,
});
const pDefaults = PS.defaults(pCatalogue);
const pq = (preferences) =>
  pApp.query({ sectionId: "priority-spring", preferences, conditions });
let result = pq(pDefaults);
assert.equal(result.routes[0].sourceLabel, "来源");
assert(
  result.records.every((row) => !Object.hasOwn(row, "acquisitionSummary")),
  "Retired route-only acquisition descriptors are not produced",
);
assert(result.routeDefinitions.some((column) => column.id === "source"));
assert(!result.routeDefinitions.some((column) => column.id === "acquisition"));
assert(
  result.matrixDefinitions.some((column) => column.id === "acquisition"),
  "The matrix retains its native acquisition consumer",
);
assert.equal(result.routes.length, 3);
assert.equal(result.routes[0].net, 25);
assert.equal(result.routes[0].gain, 15);
assert(result.routes.every((route) => route.recommended));
assert.equal(
  result.routes.find((route) => route.id === "rule2").efficiency,
  null,
);
assert.equal(result.matrixRows.length, 1);
assert.equal(result.matrixRows[0].raw, 10);
assert.equal(result.matrixRows[0].byDevice.get("keg")[0].recommended, true);
assert.equal(result.costs.get("keg").cost, 5);
result = pq(
  PS.patch(pCatalogue, pDefaults, {
    filters: { rack: "indoors", criterion: "efficiency" },
  }),
);
assert.equal(
  result.routes.find((route) => route.id === "rule3").efficiency,
  7.5,
);
assert.equal(
  result.routes.find((route) => route.id === "rule3").timings[0].minutes,
  3200,
);
assert.equal(
  result.routes.find((route) => route.id === "rule2").recommended,
  false,
);
result = pq(
  PS.patch(pCatalogue, pDefaults, { devices: { "chain:keg|bulk": true } }),
);
assert.equal(result.matrixRows[0].best, 50);
assert.equal(
  result.matrixRows[0].byDevice.get(chain.selectionId)[0].recommended,
  true,
);
assert.equal(result.routes[0].id, chain.id);
assert.equal(result.routes[0].recommended, true);
const multiOnly = pq(
  PS.patch(pCatalogue, pDefaults, {
    devices: PS.deviceSelection(pCatalogue, result.availableDeviceIds, "multi"),
  }),
);
assert.deepEqual(
  multiOnly.routes.map((row) => row.id),
  [chain.id],
);
assert.equal(multiOnly.matrixRows[0].routes[0].id, chain.id);
assert.deepEqual(
  multiOnly.routes.map((row) => [row.id, row.sale, row.gain, row.recommended]),
  multiOnly.matrixRows[0].routes.map((row) => [
    row.id,
    row.sale,
    row.gain,
    row.recommended,
  ]),
);
result = pq(
  PS.patch(pCatalogue, pDefaults, {
    devices: Object.fromEntries(
      pCatalogue.devices.map((device) => [device.id, false]),
    ),
  }),
);
assert.equal(result.routes.length, 0);
assert.equal(result.matrixRows.length, 1);
assert.equal(result.matrixRows[0].raw, 10);
assert.equal(result.matrixRows[0].routes.length, 0);
assert.equal(
  pq(PS.patch(pCatalogue, pDefaults, { filters: { sources: [] } })).matrixRows
    .length,
  0,
);
assert.equal(JSON.stringify(pInputs), pBefore);
// Conditional routes remain inspectable, while automatic choices only use unconditional facts.
{
  const sample = copy(pInputs);
  const requirement = {
    id: "native-mail-rule",
    machineId: "keg",
    ruleId: "native-mail-output",
    stage: "output",
    query: "PLAYER_HAS_MAIL Current native-mail",
    expected: true,
    kind: "player-mail",
    playerId: "Current",
    mailId: "native-mail",
    mailState: "received",
    sourceRef: ["machine", 0],
  };
  const conditional = record("conditional-native", "keg", {
    conditionStatus: "conditional",
    requirements: [requirement],
    conditionLabel: "收到原生信件后",
    salePrices: prices(1000),
  });
  const unsupported = record("unsupported-native", "keg", {
    conditionStatus: "unsupported",
    requirements: [
      {
        ...requirement,
        id: "unknown-query",
        kind: "native-query",
        query: "UNSUPPORTED_NATIVE_RULE",
        playerId: null,
        mailId: null,
        mailState: null,
      },
    ],
    conditionLabel: "条件暂未核实",
    salePrices: prices(2000),
  });
  for (const row of [conditional, unsupported]) {
    sample.registry.push(row);
    for (const entries of Object.values(sample.index)) {
      entries.push([sample.registry.length - 1, "同名原料", "独立原生规则"]);
    }
  }
  const instance = Process.create({ input: Fixtures.crops(sample) });
  const initial = PS.defaults(sample.catalogue);
  const all = instance.query({
    sectionId: "priority-spring",
    preferences: initial,
    conditions,
  });
  const best = instance.query({
    sectionId: "priority-spring",
    preferences: PS.patch(sample.catalogue, initial, {
      filters: { bestOnly: true },
    }),
    conditions,
  });
  assert.equal(
    all.matrixDefinitions.find((column) => column.id === "keg").kind,
    "number",
  );
  assert(all.routes.some((row) => row.id === conditional.id));
  assert(all.matrixRows[0].routes.some((row) => row.id === conditional.id));
  assert.equal(
    all.routes.find((row) => row.id === conditional.id).recommended,
    false,
  );
  assert.equal(all.routes.find((row) => row.id === unsupported.id).sale, null);
  assert.equal(all.matrixRows[0].best, 30);
  assert(
    best.routes.every((row) => row.data.conditionStatus === "unconditional"),
  );
  assert(
    !best.routes.some((row) =>
      [conditional.id, unsupported.id].includes(row.id),
    ),
  );
  instance.dispose();
}
// Identical visible crop names cannot supply the native content source.
{
  const sample = copy(pInputs);
  sample.catalogue.profile = "modded";
  sample.equipment.profile = "modded";
  sample.catalogue.sources = [
    { id: "V", label: "Zulu source" },
    { id: "MC", label: "Alpha source" },
  ];
  sample.catalogue.plants.find((plant) => plant.id === "B").pack = "MC";
  sample.registry.push(
    record("native-source:B", "keg", {
      plantingId: "B",
      itemId: "Bitem",
      cropKey: "B:Bitem",
    }),
  );
  for (const entries of Object.values(sample.index)) {
    for (const entry of entries) {
      entry[1] = "同一个显示名称";
    }
    entries.push([
      sample.registry.length - 1,
      "同一个显示名称",
      "同一个显示路线",
    ]);
  }
  const unchanged = JSON.stringify(sample);
  const instance = Process.create({ input: Fixtures.crops(sample) });
  const initial = PS.defaults(sample.catalogue);
  const preferences = PS.patch(sample.catalogue, initial, {
    sorts: { routes: { key: "source", direction: 1 } },
  });
  const queried = instance.query({
    sectionId: "priority-all",
    preferences,
    conditions,
  });
  assert.equal(queried.routes[0].sourceLabel, "Alpha source");
  assert.equal(queried.routes[0].data.plantingId, "B");
  assert(
    queried.routes
      .filter((row) => row.data.plantingId === "A")
      .every((row) => row.sourceLabel === "Zulu source"),
  );
  const searched = instance.query({
    sectionId: "priority-all",
    preferences: PS.patch(sample.catalogue, preferences, {
      filters: { search: "Alpha source" },
    }),
    conditions,
  });
  assert.deepEqual(
    searched.routes.map((row) => row.id),
    ["native-source:B"],
    "The explicit source label supports text queries",
  );
  assert.equal(JSON.stringify(sample), unchanged);
  instance.dispose();
}
// Device scope comes from explicit section/content data; usage comes from every filtered matrix row.
assert.equal(
  Object.hasOwn(pApp, "referenceRecords"),
  false,
  "The retired reference-equipment consumer has no public interface",
);
const initialProcessing = pq(pDefaults);
assert(
  initialProcessing.routes.every((row) => row.recipeText === "原料 → 成品"),
);
assert.deepEqual(initialProcessing.availableDeviceIds, [
  "keg",
  "bulk",
  "Cornucopia_DryingRack",
  "chain:keg|bulk",
]);
assert.deepEqual(initialProcessing.usedDeviceIds, [
  "keg",
  "bulk",
  "Cornucopia_DryingRack",
]);
assert.deepEqual(
  pq(
    PS.patch(pCatalogue, pDefaults, {
      devices: PS.deviceSelection(
        pCatalogue,
        initialProcessing.availableDeviceIds,
        "multi",
      ),
    }),
  ).usedDeviceIds,
  ["chain:keg|bulk"],
);
assert.deepEqual(
  pq(
    PS.patch(pCatalogue, pDefaults, {
      filters: { criterion: "efficiency", bestOnly: true },
    }),
  ).usedDeviceIds,
  ["keg", "bulk", "Cornucopia_DryingRack"],
  "Batch null efficiency and nonrecommended routes remain actual usage",
);
assert.deepEqual(
  pq(PS.patch(pCatalogue, pDefaults, { filters: { sources: [] } }))
    .usedDeviceIds,
  [],
);
const noDeviceResult = pq(
  PS.patch(pCatalogue, pDefaults, {
    devices: PS.deviceSelection(
      pCatalogue,
      initialProcessing.availableDeviceIds,
      "none",
    ),
  }),
);
assert.deepEqual(noDeviceResult.usedDeviceIds, []);
assert.deepEqual(
  noDeviceResult.availableDeviceIds,
  initialProcessing.availableDeviceIds,
);
assert.equal(noDeviceResult.matrixRows.length, 1);
const scopedInputs = copy(pInputs);
scopedInputs.catalogue.devices.push({
  id: "later-device",
  label: "设备",
  chain: false,
  machines: ["later-device"],
});
for (const section of Object.keys(scopedInputs.catalogue.sectionDevices)) {
  scopedInputs.catalogue.sectionDevices[section].push("later-device");
}
scopedInputs.registry.push(
  record("later-route", "later-device", {
    plantingId: "B",
    itemId: "Bitem",
    cropKey: "B:Bitem",
    salePrices: prices(0),
  }),
);
for (const entries of Object.values(scopedInputs.index)) {
  entries.push([scopedInputs.registry.length - 1, "后部原料", "同名路线"]);
}
const scopedApp = Process.create({
  input: Fixtures.crops(scopedInputs),
  embedded: scopedInputs.embedded ?? true,
});
const scopedDefaults = PS.defaults(scopedInputs.catalogue);
const scopedQuery = (preferences = scopedDefaults) =>
  scopedApp.query({ sectionId: "priority-spring", preferences, conditions });
assert(
  scopedQuery().usedDeviceIds.includes("later-device"),
  "A route in any later full result row counts even with zero sale/negative gain",
);
const filteredUsage = scopedQuery(
  PS.patch(scopedInputs.catalogue, scopedDefaults, {
    filters: { search: "同名作物" },
  }),
);
assert(
  !filteredUsage.usedDeviceIds.includes("later-device"),
  "A route belonging only to filtered-out input rows is unused",
);
assert(
  filteredUsage.availableDeviceIds.includes("later-device"),
  "Search never changes available device scope",
);
const hiddenUsage = PS.patch(scopedInputs.catalogue, scopedDefaults, {
  visibleColumns: { matrix: ["name"] },
});
assert.deepEqual(
  scopedQuery(hiddenUsage).usedDeviceIds,
  scopedQuery().usedDeviceIds,
  "Hidden columns never change actual usage",
);
scopedApp.dispose();
const partialInputs = {
  ...copy(pInputs),
  content: { machines: { keg: "V", bulk: "MC", Cornucopia_DryingRack: "V" } },
  selectedContent: [],
};
const partialApp = Process.create({
  input: Fixtures.crops(partialInputs),
  embedded: partialInputs.embedded ?? true,
});
const partialResult = partialApp.query({
  sectionId: "priority-spring",
  preferences: pDefaults,
  conditions,
});
assert.deepEqual(partialResult.availableDeviceIds, [
  "keg",
  "Cornucopia_DryingRack",
]);
assert.deepEqual(partialResult.usedDeviceIds, ["keg", "Cornucopia_DryingRack"]);
const partialSelection = PS.patch(pCatalogue, pDefaults, {
  devices: PS.deviceSelection(
    pCatalogue,
    partialResult.availableDeviceIds,
    "none",
  ),
});
assert.equal(
  partialSelection.devices.bulk,
  true,
  "A hidden content selection stays legal outside current action scope",
);
partialApp.dispose();
// Distinct hand-calculated gross/cost values prevent the sale criterion from
// silently becoming net return again, while a high-price loss stays unmarked.
const grossInputs = copy(pInputs);
grossInputs.registry = [
  record("gross:loss", "keg", {
    salePrices: prices(500),
    auxiliaryCosts: prices(600),
  }),
  record("gross:costly", "keg", {
    salePrices: prices(300),
    auxiliaryCosts: prices(200),
  }),
  record("gross:gain", "keg", {
    salePrices: prices(250),
    auxiliaryCosts: prices(0),
  }),
];
grossInputs.index = Object.fromEntries(
  ["spring", "summer", "fall", "winter", "all"].map((season) => [
    "priority-" + season,
    grossInputs.registry.map((row, ref) => [ref, "名称不参与计算", "路线"]),
  ]),
);
const grossApp = Process.create({
  input: Fixtures.crops(grossInputs),
  embedded: grossInputs.embedded ?? true,
});
const grossDefaults = PS.defaults(grossInputs.catalogue);
const grossQuery = (preferences = grossDefaults) =>
  grossApp.query({ sectionId: "priority-spring", preferences, conditions });
const grossResult = grossQuery();
assert.deepEqual(
  grossResult.routes.map((row) => [
    row.id,
    row.sale,
    row.auxiliaryCost,
    row.gain,
  ]),
  [
    ["gross:loss", 500, 600, -110],
    ["gross:costly", 300, 200, 90],
    ["gross:gain", 250, 0, 240],
  ],
);
assert.equal(grossResult.matrixRows[0].best, 500);
assert.equal(
  grossResult.matrixDefinitions
    .find((column) => column.id === "keg")
    .getValue(grossResult.matrixRows[0], { criterion: "sale" }),
  500,
);
assert.equal(grossResult.routes[0].recommended, false);
assert.equal(
  grossResult.matrixRows[0].routes.find((row) => row.id === "gross:loss")
    .recommended,
  false,
  "Gross price never makes a loss-making route a recommendation",
);
const gainResult = grossQuery(
  PS.patch(grossInputs.catalogue, grossDefaults, {
    filters: { criterion: "gain" },
    sorts: { routes: { key: "gain", direction: -1 } },
  }),
);
assert.equal(gainResult.routes[0].id, "gross:gain");
assert.equal(gainResult.matrixRows[0].best, 240);
assert.equal(gainResult.matrixRows[0].byDevice.get("keg")[0].id, "gross:gain");
grossApp.dispose();
const roundedInputs = copy(grossInputs);
roundedInputs.registry = [
  record("gross:near-low", "keg", {
    salePrices: prices(100.1),
    auxiliaryCosts: prices(0),
  }),
  record("gross:near-high", "keg", {
    salePrices: prices(100.2),
    auxiliaryCosts: prices(0),
  }),
];
roundedInputs.index = Object.fromEntries(
  ["spring", "summer", "fall", "winter", "all"].map((season) => [
    "priority-" + season,
    roundedInputs.registry.map((row, ref) => [ref, "同名", "同名"]),
  ]),
);
const roundedApp = Process.create({
  input: Fixtures.crops(roundedInputs),
  embedded: roundedInputs.embedded ?? true,
});
const rounded = roundedApp.query({
  sectionId: "priority-spring",
  preferences: PS.defaults(roundedInputs.catalogue),
  conditions,
});
const saleColumn = rounded.routeDefinitions.find(
  (column) => column.id === "sale",
);
assert.deepEqual(
  rounded.routes.map((row) => row.id),
  ["gross:near-high", "gross:near-low"],
);
assert.deepEqual(
  rounded.routes.map((row) => saleColumn.format(row.sale)),
  ["100", "100"],
  "Equal integer text still sorts by distinct original sale values",
);
roundedApp.dispose();
// Real pure collaborators are injected only into this consumer. Counters do
// not replace rules, transform source text or add product diagnostics.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const PM = require("../../web/pc/features/processing/model.js");
const PC = require("../../web/core/domains/crops/processing-costs.mjs");
const cacheInputs = copy(pInputs);
cacheInputs.registry.push(
  record("rule4", "keg", {
    plantingId: "B",
    itemId: "Bitem",
    cropKey: "B:Bitem",
    rawPrices: prices(20),
    salePrices: prices(330),
    auxiliaryCosts: prices(258),
    coalUnits: 1,
    coalReferencePrice: 250,
  }),
);
cacheInputs.registry[0].salePrices = {
  none: 30,
  nonartisan: 32,
  artisan: 42,
  rancher: 35,
};
cacheInputs.registry[0].bearValues = {
  rawPrices: prices(15),
  salePrices: prices(80),
  auxiliaryCosts: prices(7),
};
for (const entries of Object.values(cacheInputs.index)) {
  entries.push([4, "异名作物", "另一条路线"]);
}
const cacheBefore = JSON.stringify(cacheInputs);
const calls = { evaluate: 0, score: 0, values: 0, filter: 0, definitions: 0 };
const processContext = vm.createContext({
  GuideEntityDescriptor: require("../../web/pc/features/items/descriptor.js"),
  ProcessingModel: {
    ...PM,
    evaluate(...args) {
      calls.evaluate++;
      return PM.evaluate(...args);
    },
    score(...args) {
      calls.score++;
      return PM.score(...args);
    },
    valuesFor(...args) {
      calls.values++;
      return PM.valuesFor(...args);
    },
  },
  ProcessingState: {
    ...PS,
    createPlantFilter(...args) {
      calls.filter++;
      return PS.createPlantFilter(...args);
    },
    matrixColumns(...args) {
      calls.definitions++;
      return PS.matrixColumns(...args);
    },
  },
  CropProcessingCosts: PC,
  GuideConditions: C,
  GuideEffectiveInput: Fixtures.Input,
  GuideSearchText: require("../../web/pc/ui/search-text.js"),
});
vm.runInContext(
  fs.readFileSync(
    path.resolve(__dirname, "../../web/pc/features/processing/application.js"),
    "utf8",
  ),
  processContext,
  { filename: "processing/application.js" },
);
const cachedProcess = processContext.ProcessingApplication.create({
  input: Fixtures.crops(cacheInputs),
});
const cacheDefaults = PS.defaults(cacheInputs.catalogue);
const ask = (
  preferences = cacheDefaults,
  global = conditions,
  sectionId = "priority-spring",
) => cachedProcess.query({ sectionId, preferences, conditions: global });
const canonical = (value) =>
  JSON.parse(
    JSON.stringify(value, (key, item) =>
      Object.prototype.toString.call(item) === "[object Map]"
        ? [...item]
        : Object.prototype.toString.call(item) === "[object Set]"
          ? [...item]
          : item,
    ),
  );
function equivalent(
  actual,
  preferences = cacheDefaults,
  global = conditions,
  sectionId = "priority-spring",
) {
  const fresh = Process.create({
    input: Fixtures.crops(cacheInputs),
    embedded: cacheInputs.embedded ?? true,
  });
  try {
    assert.deepEqual(
      canonical(actual),
      canonical(fresh.query({ sectionId, preferences, conditions: global })),
      "Cached structured records, maps, recommendations, sorting and costs agree with a fresh real application",
    );
  } finally {
    fresh.dispose();
  }
  const derived = C.derive(global);
  const context = {
    profession: derived.rancher ? "rancher" : derived.farmingMode,
    bearKnowledge: global.events.bearKnowledge,
    coalPrice: derived.assumptions.coalPrice,
    rack: PS.normalize(cacheInputs.catalogue, preferences).filters.rack,
  };
  for (const row of actual.records) {
    const expected = PM.evaluate(row.source, context);
    for (const field of [
      "id",
      "raw",
      "net",
      "gain",
      "efficiency",
      "sale",
      "auxiliaryCost",
      "work",
      "timings",
    ]) {
      assert.deepEqual(
        canonical(row[field] ?? null),
        canonical(expected[field] ?? null),
        "Actual numeric model remains authoritative for " + field,
      );
    }
  }
}
const cachedInitial = ask();
const initialSnapshot = canonical(cachedInitial);
const initialCalls = { ...calls };
assert.equal(calls.evaluate, 5);
assert.equal(calls.definitions, 1);
equivalent(cachedInitial);
const layouts = [
  PS.patch(cacheInputs.catalogue, cacheDefaults, { view: "routes" }),
  PS.patch(cacheInputs.catalogue, cacheDefaults, {
    routeOrder: ["name", "sale", "raw"],
  }),
  PS.patch(cacheInputs.catalogue, cacheDefaults, {
    matrixOrder: ["name", "raw", "acquisition"],
  }),
  PS.patch(cacheInputs.catalogue, cacheDefaults, {
    visibleColumns: { routes: ["name", "raw"], matrix: ["name", "raw"] },
  }),
];
for (const preferences of layouts) {
  assert.equal(
    ask(preferences),
    cachedInitial,
    "View, order and visibility share the same business result",
  );
}
const unrelatedConditions = [
  { ...conditions, revision: conditions.revision + 1 },
  C.selectAssumption(conditions, "hayPrice", 70),
  C.selectAssumption(conditions, "dailyLuck", 0.1),
  C.selectEvent(conditions, "artifactGuide", true),
  C.selectEvent(conditions, "goldenCracker", true),
  C.selectEvent(conditions, "rivera", true),
  C.selectProfession(conditions, "fishing", 5, "6"),
];
for (const global of unrelatedConditions) {
  assert.equal(
    ask(cacheDefaults, global),
    cachedInitial,
    "Unrelated global facts do not invalidate processing results",
  );
}
assert.deepEqual(
  calls,
  initialCalls,
  "Layout and unrelated conditions do not repeat the numeric, score, filter or definition work",
);
const matrixSortedPreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  sorts: { matrix: { key: "name", direction: 1 } },
});
const matrixSorted = ask(matrixSortedPreferences);
assert.equal(matrixSorted.records, cachedInitial.records);
assert.equal(matrixSorted.routes, cachedInitial.routes);
assert.notEqual(matrixSorted.matrixRows, cachedInitial.matrixRows);
assert.equal(
  matrixSorted.matrixRows[0].name.localeCompare(
    matrixSorted.matrixRows[1].name,
    "zh-CN",
  ) <= 0,
  true,
);
assert.deepEqual(
  calls,
  initialCalls,
  "Matrix sorting does not repeat numeric/recommendation/filter construction",
);
equivalent(matrixSorted, matrixSortedPreferences);
const routeSortedPreferences = PS.patch(
  cacheInputs.catalogue,
  matrixSortedPreferences,
  { sorts: { routes: { key: "raw", direction: 1 } } },
);
const routeSorted = ask(routeSortedPreferences);
assert.equal(routeSorted.records, matrixSorted.records);
assert.equal(routeSorted.matrixRows, matrixSorted.matrixRows);
assert.notEqual(routeSorted.routes, matrixSorted.routes);
assert(
  routeSorted.routes.every(
    (row, index) => !index || routeSorted.routes[index - 1].raw <= row.raw,
  ),
);
assert.deepEqual(
  calls,
  initialCalls,
  "Route sorting does not repeat the matrix or numeric/recommendation work",
);
equivalent(routeSorted, routeSortedPreferences);
const bestPreferences = PS.patch(
  cacheInputs.catalogue,
  routeSortedPreferences,
  { filters: { bestOnly: true } },
);
const bestResult = ask(bestPreferences);
assert.equal(bestResult.matrixRows, routeSorted.matrixRows);
assert.equal(bestResult.records, routeSorted.records);
assert(bestResult.routes.every((row) => row.recommended));
assert.deepEqual(
  calls,
  initialCalls,
  "Best-only filtering does not recalculate scores or matrix records",
);
equivalent(bestResult, bestPreferences);
const searchPreferences = PS.patch(cacheInputs.catalogue, bestPreferences, {
  filters: { search: " 同名 " },
});
const searchResult = ask(searchPreferences);
assert.equal(searchResult.matrixRows.length, 1);
assert(searchResult.routes.every((row) => row.data.plantingId === "A"));
assert.equal(searchResult.records, bestResult.records);
assert.deepEqual(
  calls,
  initialCalls,
  "Text search uses cached numeric and recommendation records",
);
equivalent(searchResult, searchPreferences);
assert.equal(
  ask(
    PS.patch(cacheInputs.catalogue, searchPreferences, {
      filters: { search: "同名" },
    }),
  ),
  searchResult,
  "Equivalent effective search text keeps the result identity",
);
const kindPreferences = PS.patch(cacheInputs.catalogue, searchPreferences, {
  filters: { kinds: [] },
});
const noKinds = ask(kindPreferences);
assert.equal(noKinds.routes.length, 0);
assert.equal(noKinds.matrixRows.length, 0);
assert.equal(noKinds.records, searchResult.records);
assert.equal(calls.evaluate, initialCalls.evaluate);
assert.equal(calls.score, initialCalls.score);
assert.equal(calls.filter, initialCalls.filter + 1);
equivalent(noKinds, kindPreferences);
const sourcePreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  filters: { sources: [] },
});
const noSources = ask(sourcePreferences);
assert.equal(noSources.routes.length, 0);
assert.equal(noSources.matrixRows.length, 0);
equivalent(noSources, sourcePreferences);
const typePreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  filters: { produceTypes: [] },
});
const noTypes = ask(typePreferences);
assert.equal(noTypes.routes.length, 0);
assert.equal(noTypes.matrixRows.length, 0);
equivalent(noTypes, typePreferences);
const criterionBase = ask();
const criterionCalls = { ...calls };
const criterionPreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  filters: { criterion: "efficiency" },
});
const criterionResult = ask(criterionPreferences);
assert.equal(criterionResult.records, criterionBase.records);
assert.notEqual(criterionResult.routes, criterionBase.routes);
assert.notEqual(criterionResult.matrixRows, criterionBase.matrixRows);
assert.equal(calls.evaluate, criterionCalls.evaluate);
assert(calls.score > criterionCalls.score);
assert.equal(
  criterionResult.routes.find((row) => row.id === "rule2").recommended,
  false,
);
equivalent(criterionResult, criterionPreferences);
const selectedBase = ask();
const selectedCalls = calls.evaluate;
const chainPreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  devices: { "chain:keg|bulk": true },
});
const withChain = ask(chainPreferences);
assert.equal(withChain.records, selectedBase.records);
assert.equal(
  calls.evaluate,
  selectedCalls,
  "Selecting a chain reuses the unified numeric registry",
);
equivalent(withChain, chainPreferences);
const deselectedCalls = calls.evaluate;
ask();
assert.equal(
  calls.evaluate,
  deselectedCalls,
  "Returning device selection reuses base numeric records",
);
const rackBase = ask();
const rackPreferences = PS.patch(cacheInputs.catalogue, cacheDefaults, {
  filters: { rack: "indoors" },
});
const rackResult = ask(rackPreferences);
assert.notEqual(rackResult.records, rackBase.records);
assert.equal(
  rackResult.costs,
  rackBase.costs,
  "Rack duration has no auxiliary-cost dependency",
);
assert.equal(
  rackResult.routes.find((row) => row.id === "rule3").timings[0].minutes,
  3200,
);
equivalent(rackResult, rackPreferences);
const priceConditions = {
  profession: C.selectProfession(conditions, "farming", 5, "1"),
  artisan: C.selectProfession(
    C.selectProfession(conditions, "farming", 5, "1"),
    "farming",
    10,
    "4",
  ),
  rancher: C.selectProfession(conditions, "farming", 5, "0"),
  bear: C.selectEvent(conditions, "bearKnowledge", true),
  coal: C.selectAssumption(conditions, "coalPrice", 0),
};
for (const [label, global] of Object.entries(priceConditions)) {
  const base = ask();
  const before = calls.evaluate;
  const changed = ask(cacheDefaults, global);
  assert.notEqual(
    changed.records,
    base.records,
    label + " invalidates numeric results",
  );
  assert.equal(
    calls.evaluate,
    before + 5,
    label + " evaluates all five unified routes once",
  );
  equivalent(changed, cacheDefaults, global);
  assert.equal(
    ask(copy(cacheDefaults), copy(global)),
    changed,
    label + " equal values reuse the result",
  );
}
const spring = ask();
const summer = ask(cacheDefaults, conditions, "priority-summer");
const sectionCalls = { ...calls };
assert.notEqual(spring.records, summer.records);
assert.equal(ask(), spring, "Another section does not evict the latest result");
assert.deepEqual(calls, sectionCalls);
ask(rackPreferences, conditions, "priority-summer");
const afterOtherContext = { ...calls };
assert.equal(
  ask(),
  spring,
  "Each section retains its last numeric context and result",
);
assert.deepEqual(calls, afterOtherContext);
assert.deepEqual(
  canonical(cachedInitial),
  initialSnapshot,
  "Later queries never mutate previously returned records/maps",
);
assert.equal(
  JSON.stringify(cacheInputs),
  cacheBefore,
  "Tiered memoization never mutates input facts",
);
cachedProcess.dispose();
cachedProcess.dispose();
// Susan is a price condition in the same native records; selecting SVE is an
// applicability prerequisite, and toggling it must invalidate numeric caches.
{
  const eventInputs = copy(inputs);
  eventInputs.catalogue.profile = "modded";
  for (const variant of Object.values(eventInputs.methods.professions)) {
    variant.selectionRoutes.Aitem[0].eventValues = { susan: { net: 35 } };
  }
  eventInputs.methods.bearProfessions.none = {
    selectionRoutes: {
      Aitem: [
        {
          ...eventInputs.methods.professions.none.selectionRoutes.Aitem[0],
          net: 25,
          eventValues: { susan: { net: 42 } },
        },
      ],
    },
  };
  for (const value of Object.values(
    eventInputs.views.aging["aging:rule"].values,
  )) {
    value.eventValues = {
      susan: { gross: 300, perRaw: 130, extraPerCaskDay: 9 },
    };
  }
  const original = JSON.stringify(eventInputs);
  const on = C.selectEvent(conditions, "susan", true);
  const onBear = C.selectEvent(on, "bearKnowledge", true);
  const preferences = CS.patch(
    eventInputs.catalogue,
    CS.defaults(eventInputs.catalogue),
    { devices: { raw: false, keg: true } },
  );
  for (const [profile, selectedContent, applies] of [
    ["modded", null, true],
    ["modded", ["SVE"], true],
    ["modded", ["MC"], false],
    ["modded", [], false],
    ["vanilla", null, false],
  ]) {
    const data = {
      ...eventInputs,
      catalogue: { ...eventInputs.catalogue, profile },
      selectedContent,
    };
    const instance = Crop.create({
      input: Fixtures.crops(data),
      embedded: data.embedded ?? true,
    });
    const ask = (role, global) =>
      instance.query({
        role,
        season: "spring",
        preferences,
        conditions: global,
      });
    const before = ask("seasonal", conditions);
    const active = ask("seasonal", on);
    const again = ask("seasonal", conditions);
    assert.equal(before.rows.find((row) => row.id === "A").net, 108);
    assert.equal(
      active.rows.find((row) => row.id === "A").net,
      applies ? 198 : 108,
    );
    assert.equal(again.rows.find((row) => row.id === "A").net, 108);
    assert.deepEqual(
      active.rows.map((row) => row.id),
      applies ? ["A", "F", "B"] : before.rows.map((row) => row.id),
    );
    assert.equal(
      ask("seasonal", onBear).rows.find((row) => row.id === "A").net,
      applies ? 240 : 138,
    );
    const aged = ask("aging", on).rows[0];
    assert.deepEqual(
      [aged.sale, aged.net, aged.efficiency],
      applies ? [300, -105, 9] : [200, -155, 4],
    );
    assert.equal(
      ask("comparison", on).rows.find((row) => row.id === "A").valuesByMethod
        .keg,
      applies ? 198 : 108,
    );
    instance.dispose();
  }
  assert.equal(
    JSON.stringify(eventInputs),
    original,
    "Dynamic event selection never rewrites producer facts",
  );
  const processInputs = copy(pInputs);
  processInputs.catalogue.profile = "modded";
  processInputs.registry[0].eventValues = {
    susan: {
      salePrices: prices(110),
      auxiliaryCosts: prices(8),
      bearValues: {
        rawPrices: prices(15),
        salePrices: prices(140),
        auxiliaryCosts: prices(9),
      },
    },
  };
  processInputs.registry[3].eventValues = {
    susan: { salePrices: prices(120) },
  };
  const processOriginal = JSON.stringify(processInputs);
  const processPreferences = PS.patch(
    processInputs.catalogue,
    PS.defaults(processInputs.catalogue),
    { devices: { "chain:keg|bulk": true } },
  );
  for (const [profile, selectedContent, applies] of [
    ["modded", null, true],
    ["modded", ["SVE"], true],
    ["modded", ["MC"], false],
    ["modded", [], false],
    ["vanilla", null, false],
  ]) {
    const data = {
      ...processInputs,
      equipment: { ...processInputs.equipment, profile },
      catalogue: { ...processInputs.catalogue, profile },
      selectedContent,
    };
    const instance = Process.create({
      input: Fixtures.crops(data),
      embedded: data.embedded ?? true,
    });
    const ask = (global) =>
      instance.query({
        sectionId: "priority-spring",
        preferences: processPreferences,
        conditions: global,
      });
    const before = ask(conditions);
    const active = ask(on);
    const again = ask(conditions);
    const route = active.records.find((row) => row.id === "rule1");
    assert.deepEqual(
      [route.sale, route.net, route.gain],
      applies ? [110, 102, 92] : [30, 25, 15],
    );
    assert.equal(active.costs.get("keg").cost, applies ? 8 : 5);
    assert.equal(
      active.matrixRows[0].byDevice.get("chain:keg|bulk")[0].sale,
      applies ? 120 : 50,
    );
    assert.equal(again.records.find((row) => row.id === "rule1").sale, 30);
    if (applies) {
      assert.notEqual(active.records, before.records);
      assert.equal(active.routes[0].id, "native-chain");
      const bear = ask(onBear).records.find((row) => row.id === "rule1");
      assert.deepEqual(
        [bear.raw, bear.sale, bear.auxiliaryCost, bear.net, bear.gain],
        [15, 140, 9, 131, 116],
      );
    } else {
      assert.equal(
        active,
        before,
        "An inapplicable Susan condition preserves the effective numeric cache",
      );
    }
    instance.dispose();
  }
  assert.equal(JSON.stringify(processInputs), processOriginal);
}
// Complete crop details use native references, not visible rows or display names.
{
  const data = copy(inputs);
  data.content = { items: { 340: "V", Aextra: "AM" } };
  data.catalogue.profile = "modded";
  data.catalogue.sources.push({ id: "MF", label: "花卉来源" });
  data.catalogue.plants.find((plant) => plant.id === "F").pack = "MF";
  data.catalogue.plants.find(
    (plant) => plant.id === "A",
  ).produceTypesByItem.Aextra = ["category:-79"];
  data.unlocks.find((plant) => plant.seed === "A").unlock = "disabled";
  data.views.plants.A.yield = 3.5;
  data.catalogue.fertilizers.push({ id: "465", label: "明确肥料" });
  data.methods.fertilizers.push({ id: "465", name: "明确肥料" });
  data.methods.growth = copy(data.methods.growth);
  data.methods.agriculturistGrowth = copy(data.methods.agriculturistGrowth);
  data.methods.growth.A = {
    none: { days: 4, regrow: -1, seedCost: 2 },
    465: { days: 3, regrow: -1, seedCost: 2 },
  };
  data.methods.agriculturistGrowth.A = {
    none: { days: 3, regrow: -1, seedCost: 2 },
    465: { days: 2, regrow: -1, seedCost: 2 },
  };
  for (const id of ["B", "F"]) {
    data.methods.growth[id]["465"] = {
      ...data.methods.growth[id].none,
      days: 3,
    };
    data.methods.agriculturistGrowth[id]["465"] = {
      ...data.methods.agriculturistGrowth[id].none,
      days: 2,
    };
  }
  data.methods.professions = Object.fromEntries(
    modes.map((mode) => {
      const variant = copy(methods.professions[mode]);
      const artisan = mode === "artisan";
      variant.selectionPlans.A = [
        { item: "Aitem", name: "同名产物", amount: 1, raw: artisan ? 9 : 8 },
        {
          item: "Aextra",
          name: "同名产物",
          amount: 2.5,
          raw: artisan ? 11 : 10,
        },
      ];
      variant.selectionRoutes.Aitem[0].net = artisan ? 30 : 20;
      return [mode, variant];
    }),
  );
  data.views.aging["aging:rule"].itemId = "Aextra";
  data.views.aging["aging:rule"].name = "独立陈酿原料";
  data.views.aging["aging:rule"].values.artisan = {
    gross: 280,
    perRaw: 112,
    extraPerCaskDay: 8,
  };
  data.views.honey.F.values.artisan = { sale: 168, extra: "工匠副产物" };
  const before = JSON.stringify(data);
  const effective = Fixtures.crops(data);
  const detailApp = Crop.create({ input: effective });
  const preferences = CS.defaults(data.catalogue);
  const cheap = C.selectAssumption(conditions, "coalPrice", 15);
  const artisan = C.selectProfession(
    C.selectProfession(cheap, "farming", 5, "1"),
    "farming",
    10,
    "4",
  );
  const agriculturist = C.selectProfession(
    C.selectProfession(cheap, "farming", 5, "1"),
    "farming",
    10,
    "5",
  );
  const ask = (reference, selection = preferences, global = cheap) =>
    detailApp.detail(reference, { preferences: selection, conditions: global });
  const a = ask({ kind: "plant", plantingId: "A" });
  const b = ask({ kind: "plant", plantingId: "B" });
  assert.equal(a.status, "ready");
  assert.equal(b.status, "ready");
  assert.deepEqual(a.reference, {
    kind: "plant",
    plantingId: "A",
    routeId: null,
  });
  assert.equal(a.plant.name, b.plant.name);
  assert.notEqual(a.plant.id, b.plant.id);
  assert.equal(a.plant.itemId, "Aitem");
  assert.equal(b.plant.itemId, "Bitem");
  assert.equal(b.plant.seedCost, null);
  assert.equal(a.plant.yield, 3.5);
  assert.strictEqual(a.acquisitionEntry, effective.facts.acquisitions.A);
  assert.deepEqual(a.outputs, [
    { itemId: "Aitem", name: "同名产物", amount: 1, price: 8 },
    { itemId: "Aextra", name: "同名产物", amount: 2.5, price: 10 },
  ]);
  assert(
    !Object.hasOwn(a, "selected"),
    "Entity facts do not expose a table-selected best route",
  );
  assert(
    !Object.hasOwn(a.plant, "growth"),
    "Base facts do not inherit a planned maturity",
  );
  assert.deepEqual(a.maturity, {
    fertilizerId: "none",
    fertilizerName: "无",
    agriculturist: false,
    paddyWatered: false,
    days: 4,
    regrow: -1,
  });
  assert.equal(a.honey, null);
  assert.equal(a.aging, null);
  assert(
    !Object.hasOwn(a, "recipes"),
    "Complete details do not resurrect per-item recipe lists",
  );
  assert.deepEqual(
    ask({ kind: "plant", plantingId: "A" }, preferences, artisan).outputs.map(
      (output) => output.price,
    ),
    [9, 11],
  );
  assert.deepEqual(
    ask({ kind: "plant", plantingId: "A" }).outputs,
    a.outputs,
    "Returning conditions cannot reuse artisan detail prices",
  );
  const filtered = CS.patch(data.catalogue, preferences, {
    groups: { crops: { search: "no rows", sources: [] } },
    objectSeasons: { honey: "winter" },
    planning: { startDay: 28, fertilizer: "465" },
  });
  assert.deepEqual(
    ask({ kind: "plant", plantingId: "A" }, filtered).outputs,
    a.outputs,
    "Local search, season and query filters do not truncate complete details",
  );
  assert.deepEqual(
    ask({ kind: "plant", plantingId: "A" }, filtered),
    a,
    "All local filters and fertilizer planning leave the entity result unchanged",
  );
  const accelerated = ask(
    { kind: "plant", plantingId: "A" },
    filtered,
    agriculturist,
  );
  assert.equal(accelerated.maturity.days, 3);
  assert(!Object.hasOwn(accelerated, "maturityVariants"));
  assert.equal(accelerated.plant.baseGrowth, 4);
  assert.equal(accelerated.conditions.agriculturist, true);
  assert(!Object.hasOwn(accelerated.conditions, "fertilizerId"));
  assert.equal(
    ask({ kind: "plant", plantingId: "T" }).plant.baseGrowth,
    4,
    "Fruit-tree maturity is a native fact",
  );
  const none = CS.patch(data.catalogue, preferences, {
    devices: { raw: false, keg: false },
  });
  assert.deepEqual(
    ask({ kind: "plant", plantingId: "A" }, none),
    a,
    "An empty equipment selection cannot alter entity facts",
  );
  assert.deepEqual(
    detailApp.detail({ kind: "plant", plantingId: "A" }, { conditions: cheap }),
    a,
    "Entity lookup requires no preference input",
  );
  const honey = ask(
    { kind: "honey", plantingId: "F", routeId: null },
    filtered,
    artisan,
  );
  assert.deepEqual(honey.reference, {
    kind: "honey",
    plantingId: "F",
    routeId: null,
  });
  assert.notEqual(honey.honey.name, honey.plant.name);
  assert.deepEqual(
    [
      honey.honey.name,
      honey.honey.flowerItemId,
      honey.honey.sale,
      honey.honey.daily,
      honey.honey.extra,
    ],
    ["独立成品蜜", "Fitem", 168, 42, "工匠副产物"],
  );
  assert.deepEqual(honey.honey.extraOutputs, [
    { ruleId: "extra-rule", itemId: "Aitem", probability: 0.1 },
  ]);
  assert.equal(honey.aging, null);
  const aging = ask({ kind: "aging", plantingId: "A", routeId: "aging:rule" });
  assert.deepEqual(aging.reference, {
    kind: "aging",
    plantingId: "A",
    routeId: "aging:rule",
  });
  assert.equal(aging.plant.itemId, "Aitem");
  assert.equal(
    aging.aging.itemId,
    "Aextra",
    "Aging retains its actual raw item rather than assuming the primary planting output",
  );
  assert.deepEqual(
    [
      aging.aging.name,
      aging.aging.sale,
      aging.aging.net,
      aging.aging.efficiency,
    ],
    ["独立陈酿原料", 200, 80, 4],
  );
  assert.equal(aging.outputs.length, 2);
  assert.equal(aging.honey, null);
  const currentAging = ask(
    { kind: "aging", plantingId: "A", routeId: "aging:rule" },
    preferences,
    C.selectAssumption(artisan, "coalPrice", 7.5),
  );
  assert.deepEqual(
    [
      currentAging.aging.sale,
      currentAging.aging.net,
      currentAging.aging.efficiency,
    ],
    [280, 119.5, 8],
  );
  assert.equal(
    ask(
      { kind: "aging", plantingId: "A", routeId: "aging:rule" },
      preferences,
      conditions,
    ).aging.net,
    -155,
    "Aging coal costs use current explicit assumptions",
  );
  for (const reference of [
    { kind: "plant", plantingId: "missing" },
    { kind: "plant", plantingId: "相同译名" },
    { kind: "honey", plantingId: "B" },
    { kind: "aging", plantingId: "B", routeId: "aging:rule" },
    { kind: "aging", plantingId: "A", routeId: "missing" },
  ]) {
    assert.deepEqual(ask(reference), { status: "unavailable" });
  }
  for (const reference of [
    null,
    [],
    {},
    { kind: "unknown", plantingId: "A" },
    { kind: "plant", plantingId: "" },
    { kind: "plant", plantingId: " A" },
    { kind: "plant", plantingId: "A", routeId: "aging:rule" },
    { kind: "plant", plantingId: "A", routeId: undefined },
    { kind: "aging", plantingId: "A" },
    { kind: "aging", plantingId: "A", routeId: "" },
    { kind: "plant", plantingId: "A", name: "相同译名" },
  ]) {
    assert.throws(() => ask(reference), /Invalid crop detail reference/);
  }
  const partialData = { ...data, selectedContent: [] };
  const partial = Crop.create({ input: Fixtures.crops(partialData) });
  assert.deepEqual(
    partial.detail(
      { kind: "honey", plantingId: "F" },
      { preferences, conditions },
    ),
    { status: "unavailable" },
  );
  assert.equal(
    partial.detail(
      { kind: "aging", plantingId: "A", routeId: "aging:rule" },
      { preferences, conditions },
    ).status,
    "ready",
    "Disabled source visibility is separate from content permission",
  );
  partial.dispose();
  const restricted = Crop.create({
    input: Fixtures.Input.define(effective.context, effective.facts, {
      ...effective.view,
      plantIds: new Set(["A"]),
    }),
  });
  assert.deepEqual(
    restricted.detail(
      { kind: "plant", plantingId: "B" },
      { preferences, conditions },
    ),
    { status: "unavailable" },
    "The effective boundary rejects an excluded ID even if unprojected canonical maps still contain it",
  );
  restricted.dispose();
  const outputFacet = detailApp.itemFacet({ id: "(O)Aextra" }, cheap);
  assert.equal(outputFacet.status, "ready");
  assert.equal(outputFacet.item.id, "(O)Aextra");
  assert.equal(
    outputFacet.item.contentPack,
    "AM",
    "The native output owner is independent from its vanilla planting source",
  );
  assert.deepEqual(
    outputFacet.sections
      .find((section) => section.id === "crop-plant:A")
      .rows.values.map((row) => row[0]),
    ["同名产物"],
    "The public item only shows its own native output, not its sibling crop products",
  );
  assert.equal(
    outputFacet.sections.find((section) => section.id === "crop-plant:A")
      .acquisitionStatus,
    "known",
  );
  assert.deepEqual(
    outputFacet.sections.find((section) => section.id === "crop-plant:A").rows
      .values[0][2],
    {
      type: "item-price",
      itemId: "(O)Aextra",
      quality: 0,
      preserve: null,
      amount: 10,
    },
    "The common detail can identify the exact harvest price without parsing names or columns",
  );
  assert.equal(
    outputFacet.variants.length,
    0,
    "No unproven per-quality crop formula is introduced",
  );
  assert.deepEqual(detailApp.itemFacet({ id: "(O)unlisted" }, cheap), {
    status: "unavailable",
  });
  assert(!Object.hasOwn(outputFacet, "controls"));
  assert(
    !outputFacet.sections.some((section) => section.id.endsWith(":maturity")),
  );
  const originalGrowth = outputFacet.sections.find(
    (section) => section.id === "crop-plant:A",
  );
  assert.deepEqual(
    originalGrowth.facts
      .filter((fact) => fact.label.includes("成熟"))
      .map((fact) => [fact.label, fact.value]),
    [["成熟（天）", 4]],
  );
  assert.deepEqual(
    originalGrowth.controls.map((control) => control.id),
    ["preview:growthFertilizerId", "profession:5"],
  );
  assert(
    originalGrowth.controls.every(
      (control) => !Object.hasOwn(control, "description"),
    ),
  );
  const local = Crop.create({ input: effective });
  const preview = require("../../web/pc/features/items/model.js").preview();
  const sped = local.itemFacet({ id: "(O)Aextra" }, cheap, {
    ...preview,
    growthFertilizerId: "465",
    agriculturist: true,
  });
  assert.deepEqual(
    sped.sections
      .find((section) => section.id === "crop-plant:A")
      .facts.filter((fact) => fact.label.includes("成熟"))
      .map((fact) => [fact.label, fact.value]),
    [["成熟（天）", 2]],
  );
  assert(
    !sped.sections.some((section) =>
      section.paragraphs?.some(
        (text) => typeof text === "string" && /试算|当前生长效果/.test(text),
      ),
    ),
  );
  local.dispose();
  const honeyId = JSON.stringify(["item-variant", "(O)340", 0, "(O)Fitem"]);
  const honeyFacet = detailApp.itemFacet(
    { id: "(O)340", quality: 0, preserve: "(O)Fitem" },
    artisan,
  );
  assert.equal(
    honeyFacet.item.contentPack,
    "V",
    "A Mod flower does not change the native honey owner",
  );
  assert.equal(honeyFacet.item.sourceLabel, "原版");
  assert.equal(honeyFacet.selectedVariantId, honeyId);
  assert(
    honeyFacet.variants.every((variant) => variant.flavorLabel === "实际产物"),
  );
  assert.deepEqual(
    honeyFacet.variants.map((variant) => [
      variant.id,
      variant.quality,
      variant.preserve,
    ]),
    [[honeyId, 0, "(O)Fitem"]],
  );
  assert.equal(
    honeyFacet.sections
      .find((section) => section.id === "crop-honey-sources:F")
      .facts.find((fact) => fact.label === "售价（g/批）").value,
    168,
  );
  assert(
    !honeyFacet.sections.some((section) =>
      section.rows?.columns.includes("副产物"),
    ),
  );
  const badHoney = detailApp.itemFacet(
    { id: "(O)340", quality: 4, preserve: "(O)Fitem" },
    artisan,
  );
  assert.equal(badHoney.selectedVariantId, null);
  assert.deepEqual(
    badHoney.sections,
    [],
    "No other honey flavor/quality is displayed for an unrecorded state",
  );
  assert.equal(
    detailApp
      .itemFacet({ id: "(O)Aextra", quality: 4, preserve: null }, cheap)
      .sections.find((section) => section.id === "crop-plant:A").rows.columns
      .length,
    3,
    "A raw crop keeps its explicitly labeled ordinary-price fact alongside " +
      "its quality-independent planting information",
  );
  assert.deepEqual(
    honeyFacet.sections.find((section) => section.id === "crop-honey-sources:F")
      .priceItemIds,
    ["(O)340"],
    "The selected honey price explicitly covers honey, not the flower yield",
  );
  const bothData = copy(data);
  for (const variant of Object.values(bothData.methods.professions)) {
    variant.selectionPlans.B.push({
      item: "Aextra",
      name: "同名产物",
      amount: 1,
      raw: 10,
    });
  }
  const both = Crop.create({ input: Fixtures.crops(bothData) });
  const allSources = both.itemFacet({ id: "(O)Aextra" }, cheap);
  assert.deepEqual(
    allSources.sections
      .filter((section) => section.id.startsWith("crop-plant:"))
      .map((section) => section.id),
    ["crop-plant:A", "crop-plant:B"],
    "All planting IDs remain distinct despite the same label and output",
  );
  both.dispose();
  assert.throws(() => both.itemFacet({ id: "(O)Aextra" }, cheap), /disposed/);
  assert.equal(
    JSON.stringify(data),
    before,
    "Detail queries do not change canonical facts or user state",
  );
  detailApp.dispose();
  for (const reference of [
    { kind: "plant", plantingId: "A" },
    { kind: "plant", plantingId: "missing" },
  ]) {
    assert.throws(
      () => detailApp.detail(reference, { preferences, conditions }),
      /disposed/,
    );
  }
}
app.dispose();
pApp.dispose();
console.log(
  "PASS all seven crop roles and processing route/matrix applications: " +
    "no DOM, identity, null/zero, units, partial queries, references, " +
    "recommendation, input immutability, independent memoization, Susan " +
    "event recomputation and SVE applicability",
);
// Native seed metadata reuses complete plant facts, without making rule aliases items.
{
  const sample = copy(inputs);
  const earlyId = "explicit-early-rule:A";
  sample.content = {
    items: Object.fromEntries(
      Object.values(sample.views.plants).map((fact) => [
        fact.seedItem.id.slice(3),
        "V",
      ]),
    ),
    plants: {},
    machines: {},
  };
  sample.catalogue.plants.find((row) => row.id === "A").nativeSeedId =
    "Cornucopia_MungBeans";
  sample.methods.plantingMetadata.A.nativeSeedId = "Cornucopia_MungBeans";
  sample.views.plants.A.nativeSeedId = "Cornucopia_MungBeans";
  sample.views.plants.A.seedItem.id = "(O)Cornucopia_MungBeans";
  sample.content.items.Cornucopia_MungBeans = "V";
  sample.views.plants.A.seedItem.name = "原生A种子";
  sample.views.plants.B.seedItem.name = "原生B种子";
  sample.acquisitions.A = {
    ...copy(source),
    name: "原生作物A",
    methodIds: ["purchase"],
    coverage: "known",
  };
  sample.acquisitions.B = {
    ...copy(source),
    name: "原生作物B",
    methodIds: ["fishing"],
    coverage: "known",
  };
  sample.catalogue.plants.push({
    ...copy(sample.catalogue.plants[0]),
    id: earlyId,
    harvestRuleId: "early-harvest",
  });
  sample.unlocks.push({ ...copy(sample.unlocks[0]), seed: earlyId });
  sample.views.plants[earlyId] = {
    ...copy(sample.views.plants.A),
    harvestRuleId: "early-harvest",
  };
  sample.methods.plantingMetadata[earlyId] = {
    ...copy(sample.methods.plantingMetadata.A),
    harvestRuleId: "early-harvest",
    growth: 1,
  };
  sample.methods.growth[earlyId] = { none: { days: 1, regrow: -1 } };
  sample.methods.agriculturistGrowth[earlyId] = {
    none: { days: 1, regrow: -1 },
  };
  sample.acquisitions[earlyId] = {
    ...copy(sample.acquisitions.A),
    name: "原生作物A提前收获",
    plantingNotes: ["与成熟方案互斥"],
  };
  for (const variant of Object.values(sample.methods.professions)) {
    variant.selectionPlans = copy(variant.selectionPlans);
    variant.selectionPlans.A.push({
      item: "Aextra",
      name: "同名产物",
      amount: 0.25,
      raw: 6,
    });
    variant.selectionPlans[earlyId] = [
      { item: "Aitem", name: "实际产物", amount: 2, raw: 8 },
    ];
  }
  sample.content.items.Aextra = "V";
  sample.methods.fertilizers = [
    { id: "none", name: "不使用", boost: 0, item: null },
    ...[
      ["465", 0.1],
      ["466", 0.25],
      ["918", 0.33],
    ].map(([id, boost]) => ({
      id,
      name: "方案显示名",
      boost,
      item: {
        id: "(O)" + id,
        name: "原生肥料" + id,
        description: "原生肥料说明",
        contentPack: "V",
      },
    })),
  ];
  for (const f of sample.methods.fertilizers) {
    if (f.item) {
      sample.content.items[f.id] = "V";
    }
  }
  for (const id of ["A", "B", "F", earlyId]) {
    for (const f of sample.methods.fertilizers) {
      for (const table of ["growth", "agriculturistGrowth"]) {
        if (!Object.hasOwn(sample.methods[table][id], f.id)) {
          sample.methods[table][id][f.id] = {
            ...sample.methods[table][id].none,
          };
        }
      }
    }
  }
  const before = JSON.stringify(sample);
  const application = Crop.create({ input: Fixtures.crops(sample) });
  const metadata = application.describe({ id: "(O)Cornucopia_MungBeans" });
  const facet = application.itemFacet(
    { id: "(O)Cornucopia_MungBeans" },
    conditions,
  );
  assert.equal(metadata.item.name, "原生A种子");
  assert.deepEqual(facet.item, metadata.item);
  assert.deepEqual(metadata.acquisition.methodIds, ["purchase"]);
  assert.equal(metadata.classification.primaryId, "seed");
  assert.equal(metadata.coreFacts, "domain");
  assert.equal(
    facet.sections.filter((section) => section.id === "crop-seed-acquisition")
      .length,
    1,
  );
  assert.equal(
    facet.sections.find((section) => section.id === "crop-seed-acquisition")
      .acquisitionSummaryKind,
    "purchase",
  );
  assert.equal(
    facet.sections.filter((section) =>
      section.id.startsWith("crop-seed-plant:"),
    ).length,
    2,
    "Two supported rules remain linked facts of one native seed",
  );
  assert(!Object.hasOwn(facet, "controls"));
  for (const [id, days] of [
    ["A", 4],
    [earlyId, 1],
  ]) {
    const section = facet.sections.find(
      (section) => section.id === "crop-seed-plant:" + id,
    );
    assert.deepEqual(
      section.facts
        .filter((fact) => fact.label.includes("成熟"))
        .map((fact) => [fact.label, fact.value]),
      [["成熟（天）", days]],
    );
    assert.deepEqual(
      section.controls.map((control) => control.id),
      ["preview:growthFertilizerId", "profession:5"],
    );
    assert(
      section.controls.every(
        (control) => !Object.hasOwn(control, "description"),
      ),
    );
  }
  assert(!facet.sections.some((section) => section.id.endsWith(":maturity")));
  const outputs = facet.sections.find(
    (section) => section.id === "crop-seed-plant:A",
  ).rows.values;
  assert.deepEqual(
    outputs.map((row) => row[0].tokens[0].reference.id),
    ["(O)Aitem", "(O)Aextra"],
  );
  assert.deepEqual(
    outputs.map((row) => row[1]),
    [1, 0.25],
  );
  assert(
    !facet.sections.some((section) => section.links),
    "All yield references are inline without restoring a local plant UI",
  );
  assert.equal(
    application.describe({ kind: "plant", id: earlyId }).status,
    "unavailable",
    "An explicit rule identity is not promoted to another native plant",
  );
  assert.deepEqual(
    application.describe({ kind: "plant", id: "Cornucopia_MungBeans" })
      .detailReference,
    { id: "(O)Cornucopia_MungBeans" },
  );
  const caught = application.describe({ id: "(O)B" });
  const caughtFacet = application.itemFacet({ id: "(O)B" }, conditions);
  assert.deepEqual(
    caught.acquisition.methodIds,
    ["fishing"],
    "A planning purchase boolean cannot replace the native acquisition method",
  );
  assert.equal(
    Object.hasOwn(
      caughtFacet.sections.find(
        (section) => section.id === "crop-seed-acquisition",
      ),
      "acquisitionSummaryKind",
    ),
    false,
  );
  for (const id of ["465", "466", "918"]) {
    const ref = { id: "(O)" + id };
    assert.equal(
      application.describe(ref).status,
      "unavailable",
      "Fertilizer own facts have one provider rather than a second crop domain descriptor",
    );
    assert.deepEqual(application.itemFacet(ref, conditions), {
      status: "unavailable",
    });
    assert(
      !application
        .entries()
        .some((entry) => entry.nativeReference.id === ref.id),
      "The crop catalogue no longer advertises its retired fertilizer-only role",
    );
  }
  const original = application.itemFacet(
    { id: "(O)Cornucopia_MungBeans" },
    conditions,
  );
  application.query({
    role: "seasonal",
    season: "spring",
    preferences: CS.patch(sample.catalogue, CS.defaults(sample.catalogue), {
      groups: { crops: { search: "no match", sources: [] } },
      planning: { startDay: 28, fertilizer: "465" },
      devices: { raw: false, keg: false },
    }),
    conditions,
  });
  assert.deepEqual(
    application.itemFacet({ id: "(O)Cornucopia_MungBeans" }, conditions),
    original,
    "Seed entity facts remain independent of current table and planning",
  );
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
  const probe = copy(sample);
  const light = Crop.create({ input: Fixtures.crops(probe) });
  Object.defineProperty(probe.methods.professions.none, "selectionRoutes", {
    get() {
      throw new Error("Describe must not evaluate routes");
    },
  });
  assert.equal(
    light.describe({ id: "(O)Cornucopia_MungBeans" }).status,
    "ready",
  );
  light.dispose();
}
// One native item can be both seed and harvest. Its two roles must retain one
// complete planting fact, while other planting IDs and explicit rules stay apart.
{
  const sample = copy(inputs);
  sample.content = {
    items: {
      A: "V",
      B: "V",
      F: "V",
      T: "V",
      Aextra: "V",
      Aitem: "V",
      Bitem: "V",
      Fitem: "V",
      Titem: "V",
    },
    plants: {},
    machines: {},
  };
  sample.views.plants.A.itemId = "A";
  sample.views.plants.A.yield = 3.5;
  sample.methods.plantingMetadata.A.cost = 17;
  sample.methods.plantingMetadata.A.seedCost = 17;
  sample.acquisitions.A = {
    ...copy(source),
    name: "同名种植资料",
    summary: "明确获取摘要",
    methodIds: ["purchase"],
    coverage: "known",
    notes: ["原生获取备注", "重复备注"],
    inlineNotes: ["重复备注", "行内备注"],
    plantingNotes: ["种植备注"],
  };
  for (const variant of Object.values(sample.methods.professions)) {
    variant.selectionPlans.A = [
      { item: "A", name: "当前物品", amount: 1.5, raw: 8 },
      { item: "Aextra", name: "其它产物", amount: 2, raw: 10 },
    ];
  }
  const original = JSON.stringify(sample);
  const instance = Crop.create({ input: Fixtures.crops(sample) });
  const facet = instance.itemFacet({ id: "(O)A" }, conditions);
  const plantSections = facet.sections.filter((section) =>
    /^crop-(?:seed-)?plant:/.test(section.id),
  );
  assert.deepEqual(
    plantSections.map((section) => section.id),
    ["crop-seed-plant:A"],
    "The self-seed and harvest roles retain the existing seed-section identity once",
  );
  assert(
    !facet.sections.some((section) => section.id === "crop-seed-acquisition"),
    "The rich planting section already contains the acquisition summary",
  );
  const section = plantSections[0];
  const facts = new Map(section.facts.map((fact) => [fact.label, fact.value]));
  assert.equal(facts.get("成熟（天）"), 4);
  assert.equal(facts.get("种苗参考成本（g）"), 17);
  assert.equal(facts.get("复收间隔（天；非复收为不适用）"), "不适用");
  assert(
    !facts.has("种苗"),
    "The item never links its own seed identity back to itself",
  );
  assert.deepEqual(
    section.controls.map((control) => control.id),
    ["preview:growthFertilizerId", "profession:5"],
  );
  assert.equal(
    section.facts.filter((fact) => fact.label === "成熟（天）").length,
    1,
  );
  assert.deepEqual(section.rows.columns, [
    "当前收获物",
    "期望数量／次",
    "当前普通品质售价（g/份）",
  ]);
  assert.deepEqual(section.rows.columnKinds, ["text", "number", "number"]);
  assert.deepEqual(
    section.rows.values.map((row) => row.slice(1)),
    [
      [
        1.5,
        {
          type: "item-price",
          itemId: "(O)A",
          quality: 0,
          preserve: null,
          amount: 8,
        },
      ],
      [
        2,
        {
          type: "item-price",
          itemId: "(O)Aextra",
          quality: 0,
          preserve: null,
          amount: 10,
        },
      ],
    ],
  );
  assert.equal(section.rows.values[0][0], "当前物品");
  assert.deepEqual(section.rows.values[1][0], {
    type: "inline",
    tokens: [
      {
        type: "link",
        label: "其它产物",
        reference: { id: "(O)Aextra", quality: 0, preserve: null },
      },
    ],
  });
  for (const text of [
    "明确获取摘要",
    "原生获取备注",
    "重复备注",
    "行内备注",
    "种植备注",
  ]) {
    assert.equal(
      section.paragraphs.filter((value) => value === text).length,
      1,
      "Every distinct source note survives once: " + text,
    );
  }
  assert.equal(
    JSON.stringify(sample),
    original,
    "The complete source facts remain immutable",
  );
  instance.dispose();

  const other = copy(sample);
  other.views.plants.B.itemId = "A";
  for (const variant of Object.values(other.methods.professions)) {
    variant.selectionPlans.B = [
      { item: "A", name: "当前物品", amount: 3, raw: 8 },
    ];
  }
  other.acquisitions.B = { ...copy(source), name: "同名种植资料" };
  const otherApp = Crop.create({ input: Fixtures.crops(other) });
  const distinct = otherApp
    .itemFacet({ id: "(O)A" }, conditions)
    .sections.filter((section) => /^crop-(?:seed-)?plant:/.test(section.id));
  assert.deepEqual(
    distinct.map((section) => section.id),
    ["crop-seed-plant:A", "crop-plant:B"],
    "An identically named second native seed remains a distinct source",
  );
  otherApp.dispose();

  const rules = copy(sample);
  const native = "Cornucopia_MungBeans";
  const early = "opaque-second-rule";
  rules.content.items[native] = "V";
  rules.catalogue.plants.find((row) => row.id === "A").nativeSeedId = native;
  rules.views.plants.A.nativeSeedId = native;
  rules.views.plants.A.seedItem.id = "(O)" + native;
  rules.views.plants.A.itemId = native;
  rules.methods.plantingMetadata.A.nativeSeedId = native;
  rules.catalogue.plants.push({
    ...copy(rules.catalogue.plants.find((row) => row.id === "A")),
    id: early,
    harvestRuleId: "early-harvest",
  });
  rules.unlocks.push({
    ...copy(rules.unlocks.find((row) => row.seed === "A")),
    seed: early,
  });
  rules.views.plants[early] = {
    ...copy(rules.views.plants.A),
    harvestRuleId: "early-harvest",
  };
  rules.methods.plantingMetadata[early] = {
    ...copy(rules.methods.plantingMetadata.A),
    harvestRuleId: "early-harvest",
    growth: 1,
  };
  rules.methods.growth[early] = { none: { days: 1, regrow: -1 } };
  rules.methods.agriculturistGrowth[early] = { none: { days: 1, regrow: -1 } };
  rules.acquisitions[early] = {
    ...copy(rules.acquisitions.A),
    plantingNotes: ["仅提前规则"],
  };
  for (const variant of Object.values(rules.methods.professions)) {
    variant.selectionPlans.A = [
      { item: native, name: "当前物品", amount: 1.5, raw: 8 },
      { item: "Aextra", name: "其它产物", amount: 2, raw: 10 },
    ];
    variant.selectionPlans[early] = [
      { item: native, name: "当前物品", amount: 0.5, raw: 8 },
    ];
  }
  const ruleApp = Crop.create({ input: Fixtures.crops(rules) });
  const ruleSections = ruleApp
    .itemFacet({ id: "(O)" + native }, conditions)
    .sections.filter((section) => /^crop-(?:seed-)?plant:/.test(section.id));
  assert.deepEqual(
    ruleSections.map((section) => section.id),
    ["crop-seed-plant:A", "crop-seed-plant:" + early],
    "Normal and explicitly identified early-harvest rules are each represented once",
  );
  assert.deepEqual(
    ruleSections.map(
      (section) =>
        section.facts.find((fact) => fact.label === "成熟（天）").value,
    ),
    [4, 1],
  );
  assert.deepEqual(
    ruleSections.map((section) => section.rows.values[0][1]),
    [1.5, 0.5],
  );
  assert(
    ruleSections.every(
      (section) => typeof section.rows.values[0][0] === "string",
    ),
  );
  ruleApp.dispose();
}
console.log(
  "PASS native seed/linked-rule descriptors, complete multi-yields, " +
    "native item-price cells, retired duplicate fertilizer ownership, " +
    "self-seed planting union and lightweight queries.",
);
