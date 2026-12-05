"use strict";
// Domain application regression: explicit planting modes, query windows and shared price/work settlement.
const assert = require("node:assert/strict");
const Crop = require("../../web/pc/features/crops/application.js");
const State = require("../../web/pc/features/crops/planting-state.js");
const C = require("../../web/pc/contracts/global-conditions.js");
const Fixtures = require("../helpers/effective-domain-inputs.cjs");
const examples = {
  coffee: {
    seasons: ["spring", "summer"],
    days: 13,
    regrow: 4,
    cost: 80,
    raw: 100,
  },
  wheat: { seasons: ["summer", "fall"], days: 4, regrow: -1, cost: 2, raw: 20 },
  ginseng: {
    seasons: ["spring", "winter"],
    days: 30,
    regrow: -1,
    cost: 8,
    raw: 50,
  },
  gap: { seasons: ["spring", "fall"], days: 13, regrow: 4, cost: 80, raw: 100 },
  four: {
    seasons: ["winter", "summer", "spring", "fall"],
    days: 28,
    regrow: 56,
    cost: 80,
    raw: 100,
  },
  unknown: {
    seasons: ["spring", "summer"],
    days: 13,
    regrow: 4,
    cost: null,
    raw: 100,
  },
};
const ids = Object.keys(examples);
const seasons = ["spring", "summer", "fall", "winter"];
const devices = [
  {
    id: "raw",
    label: "直接出售",
    name: "直接出售",
    chain: false,
    machines: [],
  },
  {
    id: "jar",
    label: "同名设备",
    name: "同名设备",
    chain: false,
    machines: ["jar"],
  },
];
const catalogue = {
  profile: "modded",
  sources: [{ id: "V", label: "同名来源" }],
  kinds: [{ id: "crop", label: "作物" }],
  produceTypes: [{ id: "category:-79", label: "水果" }],
  plants: ids.map((id) => ({
    id,
    nativeSeedId: id,
    harvestRuleId: "normal",
    label: "相同译名",
    pack: "V",
    kindId: "crop",
    produceTypeIds: ["category:-79"],
    produceTypesByItem: { [id + ":item"]: ["category:-79"] },
  })),
  devices,
  fertilizers: [
    { id: "none", label: "无" },
    { id: "465", label: "已核实肥料" },
  ],
};
const unlocks = ids.map((seed) => ({
  seed,
  label: "相同译名",
  name: "相同译名",
  kindId: "crop",
  seasons: examples[seed].seasons,
  unlock: "unknown",
  unlockLabel: "来源",
  purchaseSummary: "现役来源",
}));
const acquisitions = Object.fromEntries(
  ids.map((id) => [
    id,
    {
      summary: "来源",
      inlineNotes: [],
      outdoorSeasonal: true,
      yearRoundLocations: ["greenhouse"],
      sources: ["asset#" + id],
    },
  ]),
);
const metadata = Object.fromEntries(
  ids.map((id) => [
    id,
    {
      nativeSeedId: id,
      harvestRuleId: "normal",
      kindId: "crop",
      growth: examples[id].days,
      regrow: examples[id].regrow,
      harvests: 0,
      cost: examples[id].cost,
      seedCost: examples[id].cost,
      seedPurchaseAvailable: true,
    },
  ]),
);
const calendars = (speed = 0) =>
  Object.fromEntries(
    ids.map((id) => [
      id,
      Object.fromEntries(
        [
          ["none", 0],
          ["465", 2],
        ].map(([fertilizer, reduction]) => [
          fertilizer,
          {
            days: Math.max(1, examples[id].days - speed - reduction),
            regrow: examples[id].regrow,
            seedCost: examples[id].cost,
          },
        ]),
      ),
    ]),
  );
const plans = Object.fromEntries(
  ids.map((id) => [
    id,
    [
      {
        item: id + ":item",
        name: "相同产物",
        amount: 1,
        raw: examples[id].raw,
      },
    ],
  ]),
);
const routes = Object.fromEntries(
  ids.map((id) => [
    id + ":item",
    [
      {
        id: id + ":route",
        selectionId: "jar",
        machines: ["jar"],
        net: 200,
        path: "相同路线",
        time: "1600分钟",
        coalUnits: 0,
        coalReferencePrice: 0,
        batchDays: 1,
        work: { jar: { days: 1, batches: 1, bulk: false } },
        eventValues: { susan: { net: 300 } },
      },
    ],
  ]),
);
const methods = {
  plantingMetadata: metadata,
  growth: calendars(),
  agriculturistGrowth: calendars(1),
  selectionDevices: devices,
  machineNames: { jar: "同名设备" },
  fertilizers: catalogue.fertilizers.map((value) => ({
    ...value,
    item:
      value.id === "none"
        ? null
        : {
            id: "(O)" + value.id,
            name: "原生肥料",
            description: "原生说明",
            contentPack: "V",
          },
  })),
  professions: Object.fromEntries(
    ["none", "nonartisan", "artisan", "rancher"].map((mode) => [
      mode,
      { selectionPlans: plans, selectionRoutes: routes },
    ]),
  ),
  bearProfessions: {},
};
const memberships = Object.fromEntries(
  [...seasons, "all"].map((season) => [
    season,
    ids.filter(
      (id) => season === "all" || examples[id].seasons.includes(season),
    ),
  ]),
);
const views = {
  plants: Object.fromEntries(
    ids.map((id) => [
      id,
      {
        nativeSeedId: id,
        harvestRuleId: "normal",
        itemId: id + ":item",
        seedItem: {
          id: "(O)" + id,
          name: "原生种苗",
          description: "原生说明",
          contentPack: "V",
        },
        kindLabel: "作物",
        yield: 1,
        dates: [],
      },
    ]),
  ),
  memberships: {
    seasonal: memberships,
    comparison: memberships,
    woody: Object.fromEntries(
      [...seasons, "all"].map((season) => [season, []]),
    ),
    "year-round": ids,
    honey: [],
    aging: [],
  },
  honey: {},
  aging: {},
};
const inputs = {
  catalogue,
  unlocks,
  acquisitions,
  methods,
  views,
  equipment: null,
  transition: Object.fromEntries(seasons.map((season) => [season, []])),
};
const before = JSON.stringify(inputs);
const app = Crop.create({ input: Fixtures.crops(inputs) });
const conditions = C.defaults();
const preferences = State.patch(catalogue, State.defaults(catalogue), {
  devices: { jar: false },
});
const ask = (
  season,
  preferencesOverride = preferences,
  global = conditions,
  role = "seasonal",
) =>
  app.query({
    role,
    season,
    preferences: preferencesOverride,
    conditions: global,
  });
const row = (id, season, ...rest) =>
  ask(season, ...rest).rows.find((row) => row.id === id);
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season).harvests,
    row("coffee", season).raw,
  ]),
  [
    [4, 320],
    [7, 700],
    [5.5, 510],
  ],
);
assert.deepEqual(
  ["summer", "fall", "all"].map((season) => row("wheat", season).raw),
  [108, 108, 108],
);
assert.deepEqual(
  ["winter", "spring", "all"].map((season) => row("ginseng", season).raw),
  [-8, -8, -8],
);
assert.deepEqual(
  ["spring", "fall", "all"].map((season) => row("gap", season).raw),
  [320, 320, 320],
);
assert.deepEqual(
  [...seasons, "all"].map((season) => row("four", season).raw),
  [-80, 0, 0, 0, -20],
);
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => row("unknown", season).raw),
  [null, 700, null],
);
assert.equal(row("coffee", "summer").daily, 700 / 28);
assert.equal(row("coffee", "all").daily, 510 / 28);
const late = State.patch(catalogue, preferences, {
  planning: { startDay: 28 },
});
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season, late).harvests,
    row("coffee", season, late).raw,
  ]),
  [
    [0, -80],
    [0, 0],
    [3.5, 310],
  ],
);
assert.equal(row("coffee", "all", late).daily, 620 / 29);
assert.deepEqual(
  Object.keys(row("coffee", "summer", late).seasonPlan.bySeason),
  ["summer"],
  "Single-season calendar owns only the requested window",
);
assert.deepEqual(row("coffee", "summer", late).seasonPlan.totals, {
  harvests: 0,
  seeds: 0,
  activeDays: 1,
});
assert.equal(
  row("coffee", "summer", late).method,
  "本期无收获",
  "Mature regrowth with too short a window is not an immaturity failure",
);
assert.equal(row("coffee", "summer", late).time, "本期无收获，无需加工");
assert.deepEqual(
  row("coffee", "all", late).seasonPlan.totals,
  { harvests: 7, seeds: 1, activeDays: 29 },
  "All query retains complete later seasons despite a late first sowing",
);
assert.equal(row("coffee", "all", late).seasonPlan.bySeason.summer.startDay, 1);
assert.equal(
  row("unknown", "summer", late).raw,
  0,
  "Mature regrowth needs no unknown initial seed purchase",
);
const newEach = State.patch(catalogue, preferences, {
  planning: { plantingMode: "new-each-season" },
});
const newLate = State.patch(catalogue, newEach, { planning: { startDay: 28 } });
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season, newEach).harvests,
    row("coffee", season, newEach).raw,
  ]),
  [
    [4, 320],
    [4, 320],
    [4, 320],
  ],
);
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season, newLate).harvests,
    row("coffee", season, newLate).raw,
  ]),
  [
    [0, -80],
    [0, -80],
    [0, -80],
  ],
);
for (const season of ["spring", "summer", "all"]) {
  assert.equal(row("coffee", season, newLate).method, "本期无收获");
}
assert.equal(row("coffee", "all", newLate).daily, -80);
assert.deepEqual(row("coffee", "all", newLate).seasonPlan.totals, {
  harvests: 0,
  seeds: 2,
  activeDays: 2,
});
const dayTen = State.patch(catalogue, preferences, {
  planning: { startDay: 10 },
});
const newTen = State.patch(catalogue, newEach, { planning: { startDay: 10 } });
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season, dayTen).harvests,
    row("coffee", season, dayTen).raw,
  ]),
  [
    [2, 120],
    [4, 400],
    [4.5, 410],
  ],
);
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => [
    row("coffee", season, newTen).harvests,
    row("coffee", season, newTen).raw,
  ]),
  [
    [2, 120],
    [2, 120],
    [2, 120],
  ],
);
assert.equal(row("coffee", "all", dayTen).daily, 820 / 47);
for (const selected of [preferences, newEach, late, newLate]) {
  assert.equal(
    row("coffee", "all", selected).seasonPlan.mode,
    selected.planning.plantingMode,
  );
  for (const id of ["wheat", "ginseng", "gap"]) {
    assert.equal(
      row(id, "all", selected).raw,
      row(
        id,
        "all",
        State.patch(catalogue, selected, {
          planning: {
            plantingMode:
              selected.planning.plantingMode === "new-each-season"
                ? "continuous-regrowth"
                : "new-each-season",
          },
        }),
      ).raw,
      "Non-regrowth and disconnected seasons always restart: " + id,
    );
  }
}
const jar = State.patch(catalogue, preferences, {
  devices: { raw: false, jar: true },
});
assert.deepEqual(
  ["spring", "summer", "all"].map((season) => row("coffee", season, jar).net),
  [720, 1400, 1060],
);
assert.equal(row("coffee", "all", jar).profitValues.net.totalDays, 5.5);
assert.equal(
  row("coffee", "all", jar).profitValues.net.seasonTotals.totalDays,
  11,
);
const event = C.selectEvent(conditions, "susan", true);
assert.equal(row("coffee", "all", jar, event).net, 1610);
assert.equal(row("coffee", "all", jar).net, 1060);
const fertilizer = State.patch(catalogue, preferences, {
  planning: { fertilizer: "465" },
});
assert.equal(row("coffee", "spring", fertilizer).harvests, 5);
assert.equal(row("coffee", "summer", fertilizer).harvests, 7);
assert.equal(
  row("coffee", "spring").harvests,
  4,
  "Returning from another season and growth scenario cannot reuse its calendar",
);
const farmer = C.selectProfession(
  C.selectProfession(conditions, "farming", 5, "1"),
  "farming",
  10,
  "5",
);
assert.equal(row("coffee", "spring", preferences, farmer).growth, 12);
assert.equal(row("coffee", "spring").growth, 13);
assert.equal(
  ask("summer", jar, conditions, "comparison").rows.find(
    (row) => row.id === "coffee",
  ).valuesByMethod.jar,
  1400,
);
assert.equal(
  ask("all", jar, conditions, "comparison").rows.find(
    (row) => row.id === "coffee",
  ).valuesByMethod.jar,
  1060,
);
const newJar = State.patch(catalogue, jar, {
  planning: { plantingMode: "new-each-season" },
});
assert.equal(
  ask("summer", newJar, conditions, "comparison").rows.find(
    (row) => row.id === "coffee",
  ).valuesByMethod.jar,
  720,
);
assert.equal(
  ask("all", newJar, conditions, "comparison").rows.find(
    (row) => row.id === "coffee",
  ).valuesByMethod.jar,
  720,
);
assert.equal(row("coffee", "all", newJar).profitValues.net.totalDays, 4);
assert.equal(row("coffee", "all", newJar, event).net, 1120);
for (const selected of [preferences, newEach, late, newLate, dayTen, newTen]) {
  for (const season of ["summer", "winter", "all", "spring", "fall"]) {
    const cached = ask(season, selected).rows;
    const fresh = Crop.create({ input: Fixtures.crops(inputs) });
    try {
      assert.deepEqual(
        cached,
        fresh.query({
          role: "seasonal",
          season,
          preferences: selected,
          conditions,
        }).rows,
      );
    } finally {
      fresh.dispose();
    }
  }
}
assert.equal(JSON.stringify(inputs), before);
app.dispose();
app.dispose();
console.log(
  "PASS crop season application: duplicate labels and native IDs; both " +
    "planting modes at days 1/10/28; query-specific caches and totals; " +
    "mature regrowth estimates; first-season/all dates; non-regrowth and " +
    "gap restarts; winter/spring and finite four seasons; null costs; " +
    "fertilizer/agriculturist; Susan; shared comparison prices and work",
);
