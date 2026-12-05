"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Application = require("../../web/pc/features/fish/application.js");
const State = require("../../web/pc/features/fish/state.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const Fixtures = require("../helpers/effective-domain-inputs.cjs");
const Sites = require("../../web/core/domains/fish/sites.mjs");
const Presenter = require("../../web/pc/features/fish/sites-presenter.js");
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const clone = (value) => JSON.parse(JSON.stringify(value));
const prices = (value) =>
  Array.from({ length: 3 }, (_, profession) =>
    [1, 1.25, 1.5, 2].map((quality) =>
      Math.floor(value * quality * (1 + profession * 0.25)),
    ),
  );
function fish(id, contentPack, value) {
  const p = prices(value);
  return {
    id,
    contentPack,
    name: "同名鱼",
    en: "Fish " + id,
    pack: "同名来源",
    legendary: false,
    habitatSeasons: ["spring"],
    habitatSeasonText: "春",
    habitatTimeText: "全天",
    habitatLocationText: "相同地点",
    habitatVaries: false,
    habitats: [
      {
        habitatId: "habitat:" + id,
        contentPack,
        locationId: "Town",
        locationAreaId: null,
        location: "相同地点",
        magic: false,
        seasons: ["spring"],
        season: "春",
        time: "全天",
        weather: "不限",
        method: "鱼竿",
        notes: "",
        capture: { method: "rod", times: [[600, 2600]] },
      },
    ],
    prices: p,
    riveraPrices: p,
    smoked: [
      p.map((row) => row.map((v) => v * 2)),
      p.map((row) => row.map((v) => v * 3)),
    ],
    riveraSmoked: [
      p.map((row) => row.map((v) => v * 2)),
      p.map((row) => row.map((v) => v * 3)),
    ],
  };
}
const F = [
  fish("100", "V", 100),
  { ...fish("300", "RSV", 300), legendary: true },
];
const base = {
  seasons: ["spring", "summer", "fall", "winter"],
  times: [[600, 2600]],
  weatherId: "all",
  weather: "不限",
  time: "全天",
  notes: "无额外捕获条件",
  issueCodes: [],
  issues: [],
  events: [],
  minLevel: 0,
  minDepth: 0,
  limitDepth: -1,
  precedence: 0,
  chance: 1,
  base: 1,
  depthMultiplier: 0,
  maxDepth: 0,
  ignore: true,
  applyDailyLuck: false,
};
function pond(f) {
  return {
    ...f,
    canPond: true,
    maxPopulation: 2,
    initialPopulation: 1,
    gates: [],
    ruleId: "native-rule",
    source: "source",
    notes: [],
    breeds: false,
    spawnDays: 0,
    roePrice: 0,
    agedPrice: 0,
    artisanAgedPrice: 0,
    agedMinutes: 0,
    agedType: "腌鱼籽",
    rewards: [
      {
        id: "382",
        rewardRuleId: "reward:a",
        name: "煤炭",
        contentPack: "V",
        roe: false,
        extraRoe: false,
        reachable: true,
        population: 1,
        min: 1,
        max: 1,
        salePrice: 10,
      },
      {
        id: "382",
        rewardRuleId: "reward:b",
        name: "煤炭",
        contentPack: "V",
        roe: false,
        extraRoe: false,
        reachable: true,
        population: 2,
        min: 3,
        max: 3,
        salePrice: 10,
      },
      {
        id: "74",
        rewardRuleId: "reward:c",
        name: "碎片",
        contentPack: "V",
        roe: false,
        extraRoe: false,
        reachable: false,
        population: 3,
        min: 1,
        max: 1,
        salePrice: 0,
      },
    ],
    byPopulation: {
      1: { roeMean: 0, probabilities: [0.2, 0, 0] },
      2: { roeMean: 0, probabilities: [0.1, 0.2, 0] },
    },
  };
}
const source = {
  processing: {
    profile: "modded",
    priceEvents: {},
    inputs: [],
    devices: [],
    objects: {},
    equipmentIds: [],
    machines: {},
    scope: "Explicit empty fish processing fixture",
  },
  fish: F,
  ponds: { snapshot: { profile: "modded" }, fish: F.map(pond) },
  sites: {
    profile: "modded",
    sites: [
      {
        id: "Town|",
        locationId: "Town",
        locationAreaId: null,
        contentPack: "V",
        name: "同名钓点",
        entries: [
          { ...base, fish: "100", ruleKey: "morning", times: [[600, 1200]] },
          { ...base, fish: "300", ruleKey: "later", times: [[1200, 2600]] },
        ],
      },
    ],
  },
  sources: [
    { id: "V", label: "同名来源" },
    { id: "RSV", label: "同名来源" },
  ],
};
const before = JSON.stringify(source);
const app = Application.create({ input: Fixtures.fish(source) });
const global = Conditions.defaults();
let state = State.defaults(app.catalogue());
assert.equal(state.schemaVersion, 9);
const raw = app.prices(state, global);
assert.equal(raw.length, 2);
assert.equal(new Set(raw.map((row) => row.rowId)).size, 2);
assert.equal(app.prices(state, global), raw);
const smoke = app.smoking(state, global);
assert.equal(smoke.length, 8);
assert.equal(new Set(smoke.map((row) => row.rowId)).size, 8);
assert(smoke.some((row) => row.gain < 0));
assert(smoke.every((row) => row.net === row.smoked - row.coalPrice));
for (const row of smoke) {
  assert.deepEqual(
    row.itemReference,
    { id: "(O)" + row.id, quality: [0, 1, 2, 4][row.quality], preserve: null },
    "Each smoking name uses the explicit native item quality rather than a displayed label",
  );
}

for (const kind of ["", "normal", "legendary"]) {
  for (const quality of ["all", "0", "1", "2", "3"]) {
    for (const contentPacks of [["V", "RSV"], ["V"], []]) {
      const selected = State.patch(app.catalogue(), state, "smoking", {
        kind,
        quality,
        contentPacks,
      });
      const rows = app.smoking(selected, global);
      const wanted = smoke.filter(
        (row) =>
          contentPacks.includes(row.contentPack) &&
          (!kind || row.legendary === (kind === "legendary")) &&
          (quality === "all" || row.quality === Number(quality)),
      );
      assert.deepEqual(
        rows.map((row) => row.rowId),
        wanted.map((row) => row.rowId),
      );
      for (const row of rows) {
        const original = smoke.find(
          (candidate) => candidate.rowId === row.rowId,
        );
        for (const key of ["raw", "smoked", "net", "gain", "coalPrice"]) {
          assert.equal(row[key], original[key]);
        }
      }
    }
  }
}
assert.equal(
  State.patch(app.catalogue(), state, "smoking", { kind: "translated-name" })
    .groups.smoking.kind,
  "",
);
assert.equal(State.resetValues(app.catalogue(), "smoking", "filters").kind, "");
const acquisition = app.acquisition("100");
assert.equal(acquisition.fishId, "100");
assert.equal(acquisition.available, true);
assert.deepEqual(acquisition.locationIds, ["Town"]);
assert.equal(app.acquisition("同名鱼").available, false);
assert.equal(app.pondDetail("100", {}, global).acquisition.fishId, "100");
assert.equal(
  Object.hasOwn(app.pondDetail("100", {}, global), "sourceInfo"),
  false,
  "Technical provenance is not part of the pond presentation contract",
);

state = State.patch(app.catalogue(), state, "sites", {
  season: "all",
  weather: "all",
  depth: "all",
  level: 0,
});
const siteRows = app.sites(state, global);
assert.equal(siteRows.rows.length, 48);
assert.equal(new Set(siteRows.rows.map((row) => row.rowId)).size, 48);
assert(siteRows.rows.every((row) => row.complete));
state = State.patch(app.catalogue(), state, "sites", {
  season: "spring",
  weather: "dry",
  depth: 0,
  level: 0,
});
const row = app.sites(state, global).rows[0];
const detail = app.siteDetail(row.siteId);
near(row.raw, 240);
assert.equal(detail.rows.length, 2);
assert.equal(
  app.siteDetail(row.siteId, { search: "Fish 100" }).rows.length,
  1,
  "Detail search includes explicit English display names",
);
const partial = Application.create({
  input: Fixtures.fish(source, { selectedPacks: [] }),
});
const partialState = State.patch(
  partial.catalogue(),
  State.defaults(partial.catalogue()),
  "sites",
  { season: "spring", weather: "dry", depth: 0, level: 0 },
);
const partialRow = partial.sites(partialState, global).rows[0];
const partialDetail = partial.siteDetail(partialRow.siteId);
near(partialRow.raw, 240);
assert.equal(partialDetail.rows.length, 1);
assert.equal(partial.entity({ kind: "fish", id: "300" }), null);
assert.equal(partial.acquisition("300").available, false);
assert.equal(partial.datasets().allFish.length, 2);
assert.equal(partial.datasets().projectedFish.length, 1);
assert.equal(app.habitatDetail("100").rows[0].rowId, "habitat:100");
assert.equal(app.habitatDetail("100", { search: "不存在" }).status, "empty");
assert.equal(partial.habitatDetail("300").status, "unavailable");
state = State.patch(app.catalogue(), state, "pond-materials", { item: "all" });
const materials = app.pondMaterials(state, global);
assert.equal(materials.length, 2);
assert.equal(new Set(materials.map((row) => row.rowId)).size, 2);
near(materials[0].quantityMean, 7 / 3);
assert.equal(materials[0].rewardRuleIds.length, 2);
assert.equal(materials[0].population, 2);
const economy = app.pondEconomy(state, global);
assert.equal(economy[0].spawn, Infinity);
assert.equal(economy[0].hasRoe, false);
assert.equal(economy[0].processing, 0);
state = State.patch(app.catalogue(), state, "pondSeason", "winter");
assert.equal(app.pondEconomy(state, global).length, 0);
assert.equal(app.pondMaterials(state, global).length, 0);
const full = app.pondDetail("100", { population: 0 }, global);
assert.equal(full.population, 2);
assert.equal(new Set(full.rows.map((row) => row.rowId)).size, 3);
assert.equal(full.rows.at(-1).statusCode, "unreachable");
const waiting = app.pondDetail("100", { population: 1 }, global);
assert.equal(waiting.rows[1].statusCode, "waiting");
state = State.patch(app.catalogue(), state, "pondSeason", "all");
state = State.patch(app.catalogue(), state, "pond-materials", {
  pop: "1",
  item: "all",
});
assert(
  app.pondMaterials(state, global).every((row) => row.id !== "74"),
  "Unreachable material rows stay excluded from aggregates",
);
state = State.setVisibleColumns(app.catalogue(), state, "raw-fish-table", [
  "price-gold",
]);
assert.deepEqual(state.visibleColumns["raw-fish-table"], [
  "name",
  "price-gold",
]);
state = State.setColumns(app.catalogue(), state, "raw-fish-table", [
  "price-gold",
  "name",
]);
assert.equal(state.columns["raw-fish-table"][0], "name");
assert.equal(
  app.prices(state, global),
  raw,
  "Presentation preferences do not invalidate business results",
);
const englishQuery = State.patch(app.catalogue(), state, "raw", {
  search: "Fish 100",
});
const englishRows = app.prices(englishQuery, global);
assert.equal(englishRows.length, 1);
assert.equal(englishRows[0].id, "100");
assert.equal(
  englishRows[0].searchMatchText,
  undefined,
  "A visible English name already exposes the literal match",
);
const hiddenSourceQuery = State.patch(app.catalogue(), state, "raw", {
  search: "同名来源",
});
const sourceRows = app.prices(hiddenSourceQuery, global);
assert.equal(sourceRows.length, 2);
assert(
  sourceRows.every((row) => row.searchMatchText.includes("同名来源")),
  "Hidden source matches remain visible beside the name without reading price columns",
);
const fisher = Conditions.selectProfession(global, "fishing", 5, "6");
const angler = Conditions.selectProfession(fisher, "fishing", 10, "8");
for (const condition of [global, fisher, angler]) {
  for (const visible of [
    State.defaults(app.catalogue()).visibleColumns["raw-fish-table"],
    ["name", "price-gold"],
  ]) {
    const query = State.patch(
      app.catalogue(),
      State.setVisibleColumns(
        app.catalogue(),
        state,
        "raw-fish-table",
        visible,
      ),
      "raw",
      { search: "Fish 100" },
    );
    const rows = app.prices(query, condition);
    const profession = app.conditions(condition).price.profession;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, "100");
    assert.equal(
      rows[0].priceValues["price-gold"],
      rows[0].prices[profession][2],
      "Free-text presentation preserves each explicit fishing profession price",
    );
    assert.equal(rows[0].searchMatchText, undefined);
  }
}
for (const [reference, nativeReference, primary, semantic, methods] of [
  [
    { id: "(O)100" },
    { kind: "item", id: "(O)100" },
    "fish",
    "acquire",
    ["fishing"],
  ],
  [
    { kind: "fishing-site", id: "Town|" },
    { kind: "fishing-site", id: "Town|" },
    "fishing-site",
    "enter",
    [],
  ],
]) {
  const value = app.describe(reference);
  assert.equal(value.status, "ready");
  assert.equal(value.owner, "fish");
  assert.deepEqual(clone(value.nativeReference), nativeReference);
  assert.equal(value.item.id, nativeReference.id);
  assert.equal(value.item.contentPack, "V");
  assert.equal(value.classification.primaryId, primary);
  assert.equal(value.acquisition.semantic, semantic);
  assert.deepEqual(clone(value.acquisition.methodIds), methods);
  assert.equal(value.coreFacts, "domain");
  assert(value.evidenceSelectors.length);
  assert(value.brief.trim());
  assert(value.acquisition.summary.trim());
  if (reference.kind === "fishing-site") {
    assert.deepEqual(
      clone(value.detailReference),
      reference,
      "Fishing-site details have an explicit native public bridge",
    );
  }
}
assert.deepEqual(clone(app.describe({ id: "(O)missing" })), {
  status: "unavailable",
});
// Complete entity details use their native ID and current content, independent
// of the list's query. Literal captured matrices make axis errors observable.
const detailFacts = clone(source);
const expectedRaw = [
  [100, 125, 150, 200],
  [125, 156, 187, 250],
  [150, 187, 225, 300],
];
const expectedSmoke = [
  [
    [200, 250, 300, 400],
    [250, 312, 374, 500],
    [300, 374, 450, 600],
  ],
  [
    [300, 375, 450, 600],
    [375, 468, 561, 750],
    [450, 561, 675, 900],
  ],
];
detailFacts.fish[0].riveraPrices = expectedRaw.map((row) =>
  row.map((value) => value * 2),
);
detailFacts.fish[0].riveraSmoked = expectedSmoke.map((mode) =>
  mode.map((row) => row.map((value) => value * 2)),
);
detailFacts.fish[0].habitats.push({
  ...clone(detailFacts.fish[0].habitats[0]),
  habitatId: "habitat:100:magic",
  contentPack: "RSV",
  magic: true,
  seasons: ["winter"],
  season: "冬",
  notes: "魔法鱼饵专属",
});
detailFacts.fish[1].habitats = [];
detailFacts.ponds.fish[1].canPond = false;
const detailBefore = JSON.stringify(detailFacts);
const details = Application.create({ input: Fixtures.fish(detailFacts) });
for (const [profession, condition] of [global, fisher, angler].entries()) {
  for (const artisan of [false, true]) {
    for (const rivera of [false, true]) {
      for (const coalPrice of [0, 250]) {
        let selected = Conditions.selectAssumption(
          Conditions.selectEvent(condition, "rivera", rivera),
          "coalPrice",
          coalPrice,
        );
        if (artisan) {
          selected = Conditions.selectProfession(
            Conditions.selectProfession(selected, "farming", 5, "1"),
            "farming",
            10,
            "4",
          );
        }
        const result = details.fishDetail("100", selected);
        const factor = rivera ? 2 : 1;
        assert.equal(result.status, "ready");
        assert.equal(result.fishId, "100");
        assert.equal(result.fish.id, "100");
        assert.equal(result.fish.legendary, false);
        assert.equal(result.conditions.price.profession, profession);
        assert.equal(result.conditions.price.artisan, artisan);
        assert.equal(result.conditions.price.rivera, rivera);
        assert.deepEqual(
          result.prices,
          [0, 1, 2, 3].map((quality) => ({
            quality,
            raw: expectedRaw[profession][quality] * factor,
            smoked:
              expectedSmoke[artisan ? 1 : 0][profession][quality] * factor,
          })),
        );
        assert.deepEqual(Object.keys(result.conditions), ["price"]);
        assert.deepEqual(
          result.habitats.map((row) => [row.rowId, row.fishId, row.magic]),
          [
            ["habitat:100", "100", false],
            ["habitat:100:magic", "100", true],
          ],
          "All seasonal and magic-bait facts stay in the complete detail",
        );
        assert.equal(result.pond.fish.id, "100");
        assert.equal(result.pond.population, 2);
        assert.equal(result.pond.rows.length, 3);
        assert.equal(result.pond.rows[2].statusCode, "unreachable");
      }
    }
  }
}
const sameName = details.fishDetail("300", global);
assert.equal(sameName.fish.name, details.fishDetail("100", global).fish.name);
assert.equal(sameName.fish.id, "300");
assert.equal(sameName.fish.legendary, true);
assert.deepEqual(sameName.habitats, []);
assert.equal(
  sameName.pond.status,
  "unavailable",
  "An inapplicable pond does not borrow the same-name fish pond",
);
assert.deepEqual(sameName.pond.rows, []);
assert.equal(sameName.prices[0].raw, 300);
for (const id of ["同名鱼", "missing", "", undefined, null]) {
  const result = details.fishDetail(id, global);
  assert.equal(result.status, "unavailable");
  assert.equal(result.fish, null);
  assert.deepEqual(result.prices, []);
  assert.deepEqual(result.habitats, []);
  assert.equal(result.pond.status, "unavailable");
}
const detailPartial = Application.create({
  input: Fixtures.fish(detailFacts, { selectedPacks: [] }),
});
assert.equal(detailPartial.fishDetail("300", global).status, "unavailable");
assert.deepEqual(
  detailPartial.fishDetail("100", global).habitats.map((row) => row.rowId),
  ["habitat:100"],
  "Detail uses projected habitat IDs, including source filtering of magic records",
);
const absentPondFacts = clone(detailFacts);
absentPondFacts.ponds.fish = absentPondFacts.ponds.fish.filter(
  (row) => row.id !== "100",
);
const absentPond = Application.create({
  input: Fixtures.fish(absentPondFacts),
});
const absentPondDetail = absentPond.fishDetail("100", global);
assert.equal(absentPondDetail.status, "ready");
assert.equal(absentPondDetail.pond.status, "unavailable");
assert.equal(absentPondDetail.prices.length, 4);
details.dispose();
assert.throws(() => details.fishDetail("100", global), /disposed/);
assert.throws(() => details.fishDetail("missing", global), /disposed/);
detailPartial.dispose();
absentPond.dispose();
assert.equal(
  JSON.stringify(detailFacts),
  detailBefore,
  "Complete details do not mutate source facts or append transport identities to habitats",
);
const uncovered = clone(source);
uncovered.sites.sites[0].entries = uncovered.sites.sites[0].entries.slice(0, 1);
const u = Application.create({ input: Fixtures.fish(uncovered) });
const us = State.patch(u.catalogue(), State.defaults(u.catalogue()), "sites", {
  weather: "dry",
  depth: 0,
  level: 0,
});
const ur = u.sites(us, global).rows[0];
assert.equal(ur.complete, false);
assert.equal(ur.raw, null);
assert.equal(
  u.siteDetail(ur.siteId).status,
  "ready",
  "Unmodeled income does not hide captured location facts",
);
// Site details must not enter any price, probability or quality projection.
function measuredApplication(facts, options, rejectProcessing = false) {
  const calls = { range: 0, query: 0, quality: 0 };
  const context = vm.createContext({
    GuideFishPrices: require("../../web/core/domains/fish/prices.ts"),
    GuideEntityDescriptor: require("../../web/pc/features/items/descriptor.js"),
    GuideSearchText: require("../../web/pc/ui/search-text.js"),
    FishState: State,
    FishProcessingModel: {
      ...require("../../web/pc/features/fish/processing-model.js"),
      ...(rejectProcessing
        ? {
            rows() {
              throw new Error("Item facets must not generate processing rows");
            },
          }
        : {}),
    },
    GuideProcessingAtlasState: require("../../web/pc/ui/processing-atlas-state.js"),
    GuideFishContentModel: require("../../web/pc/features/fish/content-model.js"),
    FishSmokingModel: require("../../web/core/domains/fish/smoking.mjs"),
    FishPondModel: require("../../web/core/domains/fish/pond.mjs"),
    FishSeasonQuery: require("../../web/pc/features/fish/season-query.js"),
    FishingSitePresenter: Presenter,
    GuideConditions: Conditions,
    GuideEffectiveInput: Fixtures.Input,
    FishingSiteModel: {
      ...Sites,
      evaluateRange(...args) {
        calls.range++;
        return Sites.evaluateRange(...args);
      },
      queryRange(...args) {
        calls.query++;
        return Sites.queryRange(...args);
      },
      qualityDistribution(...args) {
        calls.quality++;
        return Sites.qualityDistribution(...args);
      },
    },
  });
  vm.runInContext(
    fs.readFileSync(
      path.resolve(__dirname, "../../web/pc/features/fish/application.js"),
      "utf8",
    ),
    context,
    { filename: "fish/application.js" },
  );
  return {
    app: context.GuideFishApplication.create({
      input: Fixtures.fish(facts, options),
    }),
    calls,
  };
}
// Selected item facts do not request complete processing economics or other flavors.
const itemFacts = clone(source);
for (const row of itemFacts.fish) {
  row.base = row.prices[0][0];
}
itemFacts.ponds.fish.forEach((row, index) => {
  row.roePrice = index ? 230 : 130;
  row.rewards.push({
    id: "812",
    rewardRuleId: "roe:" + row.id,
    name: "同名鱼卵",
    contentPack: "V",
    roe: true,
    extraRoe: false,
    reachable: true,
    population: 1,
    min: 1,
    max: 2,
    salePrice: row.roePrice,
  });
  for (const key of Object.keys(row.byPopulation)) {
    row.byPopulation[key].probabilities.push(0.1);
  }
});
for (const row of itemFacts.fish) {
  row.roePrice = itemFacts.ponds.fish.find(
    (value) => value.id === row.id,
  ).roePrice;
}
itemFacts.processing.objects = {
  100: { name: "同名鱼", contentPack: "V" },
  300: { name: "同名鱼", contentPack: "RSV" },
  812: { name: "鱼卵", contentPack: "V" },
  447: { name: "腌鱼籽", contentPack: "V" },
};
itemFacts.processing.devices = [
  { id: "15", label: "罐头瓶", chain: false, machineIds: ["15"] },
];
itemFacts.processing.machines = {
  15: { id: "15", name: "罐头瓶", contentPack: "V" },
};
itemFacts.processing.inputs = itemFacts.fish.flatMap((row) => [
  ...[0, 1, 2, 4].map((quality) => ({
    id: JSON.stringify(["fish", row.id, quality]),
    kind: "fish",
    item: row.id,
    quality,
    preserve: null,
    contentPack: row.contentPack,
    routes: [],
  })),
  {
    id: JSON.stringify(["roe", row.id]),
    kind: "roe",
    item: "812",
    quality: 0,
    preserve: row.id,
    fishId: row.id,
    contentPack: row.contentPack,
    price: row.roePrice,
    roePrice: row.roePrice,
    agedPrice: row.roePrice * 2,
    artisanAgedPrice: Math.floor(row.roePrice * 2 * 1.4),
    routes: [
      {
        deviceId: "15",
        outputId: "447",
        quality: 0,
        preserve: row.id,
        price: row.roePrice * 2,
        contentPacks: [],
        steps: [
          {
            machineId: "15",
            ruleId: "native-aged-roe",
            inputId: "812",
            inputQuality: 0,
            inputPreserve: row.id,
            outputId: "447",
            quality: 0,
            preserve: row.id,
          },
        ],
      },
    ],
  },
]);
const itemBefore = JSON.stringify(itemFacts);
const itemApp = measuredApplication(itemFacts, undefined, true).app;
const selectedFish = itemApp.itemFacet(
  { id: "(O)100", quality: 4, preserve: null },
  global,
);
assert.deepEqual(
  clone(
    selectedFish.sections.find((section) => section.id === "fish-prices").rows
      .values,
  ),
  [
    ["普通", 100],
    ["银星", 125],
    ["金星", 150],
    ["铱星", 200],
  ],
);
assert.equal(
  selectedFish.sections.find((section) => section.id === "fish-habitats")
    .acquisitionStatus,
  "known",
);
assert(
  !selectedFish.sections.find((section) => section.id === "fish-pond").rows,
  "The public fish item keeps pond basics without the full production table",
);
assert.equal(selectedFish.variants.length, 4);
assert(
  selectedFish.variants.every((variant) => variant.flavorLabel === "原味"),
);
for (const reference of [
  { id: "(O)100", quality: 3, preserve: null },
  { id: "(O)100", variantId: "unrecorded" },
]) {
  assert.equal(
    itemApp.itemFacet(reference, global).selectedVariantId,
    null,
    "Unknown exact qualities or variants do not acquire an implicit selection",
  );
}
// Current facts fail before any table or selected item is opened. Explicit null
// remains valid and is distinct from an omitted native preserve field.
for (const edit of [
  (data) => {
    delete data.processing.inputs[0].preserve;
  },
  (data) => {
    delete data.processing.inputs[0].quality;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].preserve;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].quality;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].steps[0].preserve;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].steps[0].inputPreserve;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].steps[0].inputQuality;
  },
  (data) => {
    delete data.processing.inputs[4].routes[0].steps[0].quality;
  },
  (data) => {
    data.processing.inputs[0].quality = 3;
  },
  (data) => {
    data.processing.inputs[0].preserve = "missing";
  },
  (data) => {
    data.processing.inputs[4].routes[0].outputId = "missing";
  },
  (data) => {
    data.processing.inputs[4].routes[0].preserve = "missing";
  },
  (data) => {
    data.processing.inputs[4].routes[0].steps[0].machineId = "missing";
  },
  (data) => {
    data.processing.inputs[4].routes[0].steps[0].inputId = "missing";
  },
  (data) => {
    data.processing.inputs[4].routes[0].steps[0].inputPreserve = null;
  },
  (data) => {
    data.processing.inputs[4].routes[0].preserve = null;
  },
  (data) => {
    data.processing.inputs[4].routes[0].quality = 4;
  },
]) {
  const malformed = clone(itemFacts);
  edit(malformed);
  assert.throws(
    () => Application.create({ input: Fixtures.fish(malformed) }),
    /current .*native state|continuous native state|final native step state/,
  );
}
const explicitNull = clone(itemFacts);
explicitNull.processing.inputs[4].routes[0].preserve = null;
explicitNull.processing.inputs[4].routes[0].steps[0].preserve = null;
Application.create({ input: Fixtures.fish(explicitNull) }).dispose();
const neutralJelly = clone(itemFacts);
for (const pond of neutralJelly.ponds.fish) {
  pond.rewards.push({
    id: "344",
    rewardRuleId: "neutral-jelly:" + pond.id,
    name: "果酱",
    contentPack: "V",
    roe: false,
    extraRoe: false,
    reachable: true,
    population: 2,
    min: 1,
    max: 2,
    salePrice: 160,
    category: -26,
    type: "Basic",
    isBar: false,
    rancherEligible: false,
  });
}
neutralJelly.processing.objects["344"] = { name: "果酱", contentPack: "V" };
const jellyApp = measuredApplication(neutralJelly, undefined, true).app;
const artisanJelly = Conditions.selectProfession(
  Conditions.selectProfession(global, "farming", 5, "1"),
  "farming",
  10,
  "4",
);
for (const [condition, expected] of [
  [global, 160],
  [artisanJelly, 224],
]) {
  const facet = jellyApp.itemFacet(
    { id: "(O)344", quality: 0, preserve: null },
    condition,
  );
  const section = facet.sections.find(
    (value) => value.id === "processing-product-price",
  );
  assert.deepEqual(clone(section.priceItemIds), ["(O)344"]);
  assert.deepEqual(clone(section.rows.values), [
    [
      "普通",
      {
        type: "item-price",
        itemId: "(O)344",
        quality: 0,
        preserve: null,
        amount: expected,
      },
    ],
  ]);
  assert.equal(facet.acquisitions.length, 2);
  assert.equal(facet.variants.length, 1);
  assert(
    !facet.sections.some((value) => value.id === "fish-production-routes"),
  );
}
assert.equal(
  jellyApp.itemFacet({ id: "(O)344", quality: 0, preserve: "(O)100" }, global)
    .selectedVariantId,
  null,
);
jellyApp.dispose();
for (const [fishId, price] of [
  ["100", 130],
  ["300", 230],
]) {
  const ref = { id: "(O)812", quality: 0, preserve: "(O)" + fishId };
  const facet = itemApp.itemFacet(ref, global);
  const sources = facet.acquisitions;
  assert.equal(
    facet.selectedVariantId,
    JSON.stringify(["item-variant", "(O)812", 0, "(O)" + fishId]),
  );
  assert.equal(
    facet.variants.length,
    2,
    "The selector keeps both native flavors despite equal display names",
  );
  assert.equal(sources.length, 1);
  assert.equal(sources[0].kind, "pond");
  assert.equal(sources[0].quantity, "鱼群至少 1 条");
  assert(
    sources.every((source) => source.reference.id === "(O)" + fishId),
    "No other fish origin leaks into the selected roe",
  );
  assert.equal(
    facet.sections
      .find((section) => section.id === "pond-product-price")
      .facts.find((fact) => fact.label === "售价（g/份）").value,
    price,
  );
  assert(
    !facet.sections.some((section) => section.id === "fish-production-routes"),
  );
}
for (const fishId of ["100", "300"]) {
  assert.deepEqual(
    clone(
      itemApp
        .itemFacet(
          { id: "(O)812", quality: 0, preserve: "(O)" + fishId },
          global,
        )
        .sections.find((section) => section.id === "pond-product-price")
        .priceItemIds,
    ),
    ["(O)812"],
    "The price covers selected-flavor roe; its source fish remains a separate identity",
  );
}
for (const ref of [
  { id: "(O)812" },
  { id: "(O)812", quality: 4, preserve: "(O)100" },
  { id: "(O)812", quality: 0, preserve: "(O)missing" },
  { id: "(O)812", variantId: "not-recorded" },
]) {
  const facet = itemApp.itemFacet(ref, global);
  assert.equal(facet.status, "ready");
  assert.equal(facet.selectedVariantId, null);
  assert.deepEqual(
    clone(facet.sections),
    [],
    "Unmatched explicit flavor never displays another origin or price",
  );
}
const aged = itemApp.itemFacet(
  { id: "(O)447", quality: 0, preserve: "(O)100" },
  global,
);
assert.equal(aged.status, "ready");
assert.equal(aged.variants.length, 2);
assert.deepEqual(
  clone(
    aged.sections.find((section) => section.id === "processing-product-price")
      .rows.values,
  ),
  [
    [
      "普通",
      {
        type: "item-price",
        itemId: "(O)447",
        quality: 0,
        preserve: "(O)100",
        amount: 260,
      },
    ],
  ],
  "Processed identities expose their selected-flavor price without retired production relationships",
);
assert(
  !aged.sections.some((section) => section.id === "fish-production-routes"),
);
const itemPartial = measuredApplication(
  itemFacts,
  { selectedPacks: [] },
  true,
).app;
assert.deepEqual(
  clone(
    itemPartial
      .itemFacet({ id: "(O)812", quality: 0, preserve: "(O)100" }, global)
      .variants.map((value) => value.preserve),
  ),
  ["(O)100"],
);
assert.equal(
  itemPartial.itemFacet(
    { id: "(O)812", quality: 0, preserve: "(O)300" },
    global,
  ).selectedVariantId,
  null,
);
const repeatedFacts = clone(itemFacts);
for (const source of repeatedFacts.ponds.fish) {
  const roe = source.rewards.find((reward) => reward.id === "812");
  roe.population = 2;
  source.rewards.push(
    { ...roe, rewardRuleId: "duplicate:" + source.id, population: 2 },
    { ...roe, rewardRuleId: "earlier:" + source.id, population: 1 },
    {
      ...roe,
      rewardRuleId: "unreachable:" + source.id,
      population: 9,
      reachable: false,
    },
  );
}
const repeatedBefore = JSON.stringify(repeatedFacts);
const repeated = measuredApplication(repeatedFacts, undefined, true).app;
for (const fishId of ["100", "300"]) {
  const facet = repeated.itemFacet(
    { id: "(O)812", quality: 0, preserve: "(O)" + fishId },
    global,
  );
  const source = facet.acquisitions;
  assert.deepEqual(
    clone(source.map((row) => [row.label, row.quantity])),
    [["同名鱼鱼塘", "鱼群至少 1 条"]],
    "Duplicate rules collapse only within one native source fish and use the minimum reachable population",
  );
  assert.deepEqual(clone(source.map((row) => row.reference.id)), [
    "(O)" + fishId,
  ]);
  assert.equal(
    facet.sections
      .find((section) => section.id === "pond-product-price")
      .facts.find((fact) => fact.label === "售价（g/份）").value,
    fishId === "100" ? 130 : 230,
  );
}
const sharedReward = repeated.itemFacet(
  { id: "(O)382", quality: 0, preserve: null },
  global,
).acquisitions;
assert.equal(
  sharedReward.length,
  2,
  "Distinct native source fish with the same display name never merge",
);
const unreachableFacts = clone(itemFacts);
for (const source of unreachableFacts.ponds.fish) {
  for (const reward of source.rewards) {
    if (reward.id === "812") {
      reward.reachable = false;
      reward.population = 3;
    }
  }
}
const unreachable = measuredApplication(unreachableFacts, undefined, true).app;
const unavailableSource = unreachable.itemFacet(
  { id: "(O)812", quality: 0, preserve: "(O)100" },
  global,
);
assert.equal(
  unavailableSource.selectedVariantId,
  JSON.stringify(["item-variant", "(O)812", 0, "(O)100"]),
);
assert.equal(
  unavailableSource.acquisitions.length,
  0,
  "Unreachable rules alone cannot claim a known acquisition source",
);
unreachable.dispose();
repeated.dispose();
assert.equal(JSON.stringify(repeatedFacts), repeatedBefore);
itemApp.dispose();
itemPartial.dispose();
assert.equal(JSON.stringify(itemFacts), itemBefore);
const smokeFacts = clone(itemFacts);
smokeFacts.fish = clone(detailFacts.fish);
smokeFacts.processing.objects.SmokedFish = { name: "熏鱼", contentPack: "V" };
for (const input of smokeFacts.processing.inputs) {
  if (input.kind === "fish") {
    input.routes.push({
      deviceId: "15",
      outputId: "SmokedFish",
      quality: input.quality,
      preserve: input.item,
      contentPacks: [],
      steps: [
        {
          machineId: "15",
          ruleId: "native-smoked-fish",
          inputId: input.item,
          inputQuality: input.quality,
          inputPreserve: input.preserve,
          outputId: "SmokedFish",
          quality: input.quality,
          preserve: input.item,
        },
      ],
    });
  }
}
const smokeBefore = JSON.stringify(smokeFacts);
const smokeApp = measuredApplication(smokeFacts, undefined, true).app;
for (const [profession, condition] of [global, fisher, angler].entries()) {
  for (const artisan of [false, true]) {
    for (const rivera of [false, true]) {
      let selected = Conditions.selectEvent(condition, "rivera", rivera);
      if (artisan) {
        selected = Conditions.selectProfession(
          Conditions.selectProfession(selected, "farming", 5, "1"),
          "farming",
          10,
          "4",
        );
      }
      const facet = smokeApp.itemFacet(
        { id: "(O)SmokedFish", quality: 1, preserve: "(O)100" },
        selected,
      );
      const rows = facet.sections.find(
        (section) => section.id === "smoked-fish-prices",
      ).rows.values;
      assert.deepEqual(
        clone(rows),
        [0, 1, 2, 3].map((q, index) => [
          ["普通", "银星", "金星", "铱星"][index],
          expectedSmoke[artisan ? 1 : 0][profession][q] * (rivera ? 2 : 1),
        ]),
        "All native smoked qualities retain fish-owned professions and event prices without processing economics",
      );
    }
  }
}
assert.equal(
  smokeApp
    .itemFacet({ id: "(O)SmokedFish", preserve: "(O)missing" }, global)
    .sections.some((section) => section.id === "smoked-fish-prices"),
  false,
);
smokeApp.dispose();
assert.equal(JSON.stringify(smokeFacts), smokeBefore);
const locationFacts = clone(source);
const general = locationFacts.fish[0].habitats[0];
general.notes = "夜市冬15—17日；下潜后才能钓鱼";
locationFacts.fish[0].habitats.push(
  {
    ...clone(general),
    habitatId: "winter-river",
    locationAreaId: "River",
    seasons: ["winter"],
    season: "冬",
    time: "17:00—次日02:00",
    notes: "钓鱼等级≥5；站位X=3—6",
  },
  {
    ...clone(general),
    habitatId: "ocean-only",
    locationAreaId: "Ocean",
    notes: "海水区专属",
  },
  {
    ...clone(general),
    habitatId: "magic-river",
    locationAreaId: "River",
    contentPack: "RSV",
    magic: true,
    notes: "专属捕获条件",
  },
  {
    ...clone(general),
    habitatId: "translated-twin",
    locationId: "Forest",
    notes: "另一同名地图",
  },
  {
    ...clone(general),
    habitatId: "trap-only",
    method: "蟹笼",
    capture: { method: "trap", times: [] },
    notes: "蟹笼不进入鱼竿地点表",
  },
);
for (const [id, locationId, locationAreaId] of [
  ["Town|River", "Town", "River"],
  ["Town|Ocean", "Town", "Ocean"],
  ["Forest|", "Forest", null],
]) {
  locationFacts.sites.sites.push({
    ...clone(locationFacts.sites.sites[0]),
    id,
    locationId,
    locationAreaId,
  });
}
const locationBefore = JSON.stringify(locationFacts);
const measured = measuredApplication(locationFacts);
const locations = measured.app;
const calls = measured.calls;
const river = locations.siteDetail("Town|River");
assert.deepEqual(clone(river.site), {
  id: "Town|River",
  locationId: "Town",
  locationAreaId: "River",
  name: "同名钓点",
  contentPack: "V",
  access: {
    locationId: "Town",
    coverage: "unknown",
    routeText: "",
    requirementsText: "独立样例尚未收录进入条件",
    sourceRefs: ["fixture:current-access"],
  },
  sourceLabel: "同名来源",
});
assert.deepEqual(clone(river.rows.map((row) => [row.fishId, row.habitatId])), [
  ["100", "habitat:100"],
  ["100", "magic-river"],
  ["100", "winter-river"],
  ["300", "habitat:300"],
]);
assert.equal(new Set(river.rows.map((row) => row.rowId)).size, 4);
assert.deepEqual(
  clone(river.rows.map((row) => row.rowId)),
  [
    ["site-habitat", "Town|River", "100", "habitat:100"],
    ["site-habitat", "Town|River", "100", "magic-river"],
    ["site-habitat", "Town|River", "100", "winter-river"],
    ["site-habitat", "Town|River", "300", "habitat:300"],
  ].map(JSON.stringify),
);
assert.equal(river.rows[2].season, "冬");
assert.equal(river.rows[2].time, "17:00—次日02:00");
assert.equal(river.rows[2].notes, "钓鱼等级≥5；站位X=3—6");
assert.equal(river.rows[1].notes, "魔法鱼饵专属；专属捕获条件");
assert.equal(river.rows[0].notes, "夜市冬15—17日；下潜后才能钓鱼");
assert.deepEqual(
  clone(locations.siteDetail("Town|").rows.map((row) => row.habitatId)),
  ["habitat:100", "habitat:300"],
  "A map without an area never borrows another area record",
);
assert.deepEqual(
  clone(locations.siteDetail("Town|Ocean").rows.map((row) => row.habitatId)),
  ["habitat:100", "ocean-only", "habitat:300"],
);
assert.deepEqual(
  clone(locations.siteDetail("Forest|").rows.map((row) => row.habitatId)),
  ["translated-twin"],
  "Same translated names never associate distinct native locations",
);
assert.equal(locations.siteDetail("同名钓点").status, "unavailable");
for (const id of ["missing", "", undefined, null]) {
  const absent = locations.siteDetail(id);
  assert.equal(absent.status, "unavailable");
  assert.equal(absent.site, null);
  assert.deepEqual(clone(absent.rows), []);
}
assert.deepEqual(
  clone(
    locations
      .siteDetail("Town|River", { search: "Fish 300" })
      .rows.map((row) => row.fishId),
  ),
  ["300"],
);
assert.equal(
  locations.siteDetail("Town|River", { search: "__no_location_match__" })
    .status,
  "empty",
);
assert.equal(
  locations.siteDetail("Town|River", { search: "下潜" }).rows.length,
  1,
);
assert.equal(
  locations.siteDetail("Town|River", { search: "魔法鱼饵" }).rows.length,
  1,
);
const siteReference = { kind: "fishing-site", id: "Town|River" };
const siteFacet = locations.entityFacet(siteReference);
const siteDescription = locations.describe(siteReference);
const siteColumns = [
  "鱼类",
  "原名",
  "内容来源",
  "季节",
  "时间",
  "天气",
  "方式",
  "附加条件",
];
const captureSection = siteFacet.sections.find(
  (section) => section.id === "fish-site-captures",
);
assert.equal(siteFacet.status, "ready");
assert.equal(siteFacet.item.id, "Town|River");
assert.deepEqual(clone(siteDescription.detailReference), siteReference);
assert.equal(siteDescription.acquisition.semantic, "enter");
assert.equal(siteDescription.acquisition.coverage, "unknown");
assert(siteDescription.acquisition.summary.includes("尚未收录进入条件"));
assert(siteDescription.brief.includes("独立鱼区"));
assert.deepEqual(clone(captureSection.rows.columns), siteColumns);
assert.deepEqual(
  clone(captureSection.rows.values),
  clone(
    river.rows.map((row) => [
      {
        type: "inline",
        tokens: [
          {
            type: "link",
            label: row.name,
            reference: { id: "(O)" + row.fishId },
          },
        ],
      },
      row.en,
      row.pack,
      row.season,
      row.time,
      row.weather,
      row.method,
      row.notes,
    ]),
  ),
);
assert.equal(
  require("../../web/pc/features/items/model.js").facet(
    siteFacet,
    siteReference.id,
  ),
  siteFacet,
);
assert.deepEqual(
  clone(locations.entityFacet({ kind: "fishing-site", id: "Town|Missing" })),
  { status: "unavailable" },
);
for (const reference of [
  { kind: "fishing-site", id: "Town" },
  ...["quality", "preserve", "variantId"].map((key) => ({
    ...siteReference,
    [key]: key === "quality" ? 0 : null,
  })),
  { kind: "combat-location", id: "Town|River" },
]) {
  assert.throws(() => locations.entityFacet(reference));
}
const linkedHabitats = locations
  .itemFacet({ id: "(O)100", quality: 0, preserve: null }, global)
  .sections.find((section) => section.id === "fish-habitats").rows.values;
assert(
  linkedHabitats.some((row) =>
    row[0]?.tokens?.some(
      (token) =>
        token.reference?.kind === "fishing-site" &&
        token.reference.id === "Town|River",
    ),
  ),
  "Known map/area identities link naturally from the fish capture table",
);
assert(
  linkedHabitats.some((row) => typeof row[0] === "string"),
  "Unmapped or non-rod locations stay plain instead of inventing a site",
);
assert.deepEqual(Object.keys(river), ["status", "site", "rows"]);
for (const record of river.rows) {
  assert.deepEqual(
    Object.keys(record).sort(),
    [
      "fishId",
      "habitatId",
      "name",
      "en",
      "pack",
      "season",
      "time",
      "weather",
      "method",
      "notes",
      "rowId",
    ].sort(),
    "Location detail transports no hidden price/probability/quality/condition result",
  );
}
assert.deepEqual(calls, { range: 0, query: 0, quality: 0 });
const localState = State.patch(
  locations.catalogue(),
  State.defaults(locations.catalogue()),
  "sites",
  { season: "spring", weather: "dry", depth: 0, level: 0 },
);
const firstList = locations.sites(localState, global);
const listSnapshot = clone(firstList);
const afterListCalls = { ...calls };
assert(
  calls.query > 0 && calls.quality > 0,
  "The surrounding list still evaluates complete economics",
);
for (const search of ["", "冬", "下潜", "Fish 300", "__no_location_match__"]) {
  locations.siteDetail("Town|River", { search });
}
assert.deepEqual(
  calls,
  afterListCalls,
  "Location searches never request an economic projection",
);
assert.deepEqual(
  clone(locations.sites(localState, global)),
  listSnapshot,
  "Details do not alter the main list or its complete competition results",
);
const localPartial = measuredApplication(locationFacts, { selectedPacks: [] });
assert.deepEqual(
  clone(
    localPartial.app
      .siteDetail("Town|River")
      .rows.map((row) => [row.fishId, row.habitatId]),
  ),
  [
    ["100", "habitat:100"],
    ["100", "winter-river"],
  ],
  "Current source projection removes both hidden fish and hidden-source habitats",
);
assert.deepEqual(localPartial.calls, { range: 0, query: 0, quality: 0 });
locations.dispose();
locations.dispose();
assert.throws(() => locations.siteDetail("Town|River"), /disposed/);
localPartial.app.dispose();
assert.equal(
  JSON.stringify(locationFacts),
  locationBefore,
  "Location selection and display never mutate fixed facts",
);
assert.equal(JSON.stringify(source), before);
assert.equal(
  State.normalize(app.catalogue(), { schemaVersion: 8 }).schemaVersion,
  9,
);
app.dispose();
app.dispose();
assert.throws(() => app.prices(state, global), /disposed/);
partial.dispose();
u.dispose();
console.log(
  "PASS fish application: five shared ordered results, eight quality " +
    "rows, 48 site identities, 24 fish-detail pricing contexts without " +
    "economics, complete all-season site facts, native map/area/habitat " +
    "identity, magic and partial projection, zero detail economic calls, " +
    "unchanged main-table economics and immutable inputs",
);
