import assert from "node:assert/strict";
import test from "node:test";
import type {
  Crop,
  CropPlanting,
  CropSeed,
  MobileCropProfile,
  SeedOffer,
} from "../../../web/core/domains/crops/contracts";
import {
  getSeed,
  defaultsCropQuery,
  queryCrops,
} from "../../../web/core/domains/crops/catalogue";
import {
  defaultsSeedQuery,
  normalizeSeedQuery,
  querySeeds,
  seedEntityId,
} from "../../../web/core/domains/crops/seed-catalogue";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import {
  fixtureFertilizers,
  growthFixture,
} from "../../fixtures/mobile-crop-growth";
import { defaultsPlantingSettings } from "../../../web/core/domains/crops/catalogue";

const none = normalizeProfessions(undefined);

const agriculturist = normalizeProfessions({
  farming: { level5: "1", level10: "5" },
});

const tiller = normalizeProfessions({ farming: { level5: "1", level10: "4" } });

test("crop and seed harvest filtering matches the same native planting as the season", () => {
  const first = seed("first");
  const second = seed("second");
  const data = profile([
    crop("fruit", [
      planting(first, "single-spring", ["spring"]),
      { ...planting(second, "repeat-summer", ["summer"]), regrowDays: 4 },
    ]),
  ]);
  for (const [season, harvestType, expected] of [
    ["spring", "repeat", []],
    ["summer", "single", []],
    ["spring", "single", ["fruit"]],
    ["summer", "repeat", ["fruit"]],
  ] as const) {
    assert.deepEqual(
      queryCrops(
        data,
        { ...defaultsCropQuery, season, harvestType },
        none,
        [],
        defaultsPlantingSettings,
      ).others.map(({ crop }) => crop.id),
      expected,
    );
    const result = querySeeds(
      data,
      { ...defaultsSeedQuery, season, harvestType },
      none,
      [],
      defaultsPlantingSettings,
    );
    assert.equal(result.total, expected.length);
  }
});

function offer(id: string, price: number | null, limited = false): SeedOffer {
  return {
    id,
    shopId: "fixture-native-shop",
    shop: "展示商店名",
    kind: "gold",
    price,
    priceRange: null,
    trade: null,
    conditions: [],
    limited,
    contentPacks: ["V"],
    sourceRefs: ["fixture:shop-rule"],
  };
}

function seed(
  id: string,
  offers: readonly SeedOffer[] = [],
  salePrice: number | null = null,
): CropSeed {
  return {
    id,
    name: "同名种子",
    en: "Shared Seed Display Name",
    contentPack: "V",
    icon: null,
    description: "描述中的冬季不构成种植条件。",
    salePrice,
    acquisition: { coverage: "partial", offers, methods: [] },
    sourceRefs: ["fixture:native-seed"],
  };
}

function planting(
  seed: CropSeed,
  id: string,
  seasons: CropPlanting["seasons"],
  growthDays = 10,
  agriculturistDays = 8,
  special = false,
): CropPlanting {
  return {
    id,
    ruleId: id,
    seed,
    seasons,
    special,
    growthDays,
    growth: growthFixture(growthDays, agriculturistDays),
    regrowDays: null,
    qualityMask: 15,
    harvestExperience: 12,
    sickle: false,
    trellis: false,
    cultivationNotes: [],
    sourceRefs: ["fixture:native-crop-rule"],
  };
}

function crop(
  id: string,
  plantings: readonly CropPlanting[],
  categoryId = -79,
): Crop {
  return {
    id,
    name: "同名收获物",
    en: "Shared Fruit Display Name",
    contentPack: "V",
    icon: null,
    categoryId,
    categoryLabel: categoryId === -80 ? "花卉" : "水果",
    base: 8000,
    prices: [
      [8000, 10000, 12000, 16000],
      [8800, 11000, 13200, 17600],
    ],
    restoration: null,
    description: "显示文字不参与身份、筛选或购买报价。",
    notes: [],
    plantings,
    uses: [],
    usesCoverage: "partial",
    sourceRefs: ["fixture:native-harvest"],
  };
}

function profile(crops: readonly Crop[]): MobileCropProfile {
  return {
    profile: "vanilla",
    provenance: { sourceId: "fixture", gameVersion: "1.6.15" },
    contentPacks: [{ id: "V", label: "原版" }],
    crops,
    fertilizers: fixtureFertilizers,
  };
}

function rows(result: ReturnType<typeof querySeeds>) {
  return [...result.pinned, ...result.others];
}

test("seed query normalizes independent current filters without using display text", () => {
  for (const input of [null, [], 12, undefined]) {
    assert.deepEqual(normalizeSeedQuery(input), defaultsSeedQuery);
  }
  assert.deepEqual(
    normalizeSeedQuery({
      search: null,
      season: "rain",
      contentPack: 1,
      sort: "random",
    }),
    defaultsSeedQuery,
  );
  assert.deepEqual(
    normalizeSeedQuery({
      search: "上古",
      season: "special",
      contentPack: "SVE",
      sort: "growth-asc",
    }),
    {
      harvestType: "all",
      search: "上古",
      season: "special",
      contentPack: "SVE",
      sort: "growth-asc",
    },
  );
  const source = profile([
    crop("fruit", [planting(seed("seed"), "spring-rule", ["spring"])]),
  ]);
  assert.equal(
    querySeeds(
      source,
      { ...defaultsSeedQuery, season: "winter" },
      none,
      [],
      defaultsPlantingSettings,
    ).total,
    0,
  );
});

test("seed catalogue includes flower seeds and groups all harvest rules by native seed ID", () => {
  const first = seed("native-1");
  const second = seed("native-2");
  const source = profile([
    crop("fruit-a", [planting(first, "rule-a", ["spring"])]),
    crop("flower-b", [planting(first, "rule-b", ["fall"])], -80),
    crop("flower-c", [planting(second, "rule-c", ["summer"])], -80),
  ]);
  const saved = JSON.stringify(source);
  const result = querySeeds(
    source,
    defaultsSeedQuery,
    none,
    [],
    defaultsPlantingSettings,
  );
  assert.equal(result.total, 2);
  assert.deepEqual(
    result.others.map(({ detail }) => detail.seed.id),
    ["native-1", "native-2"],
  );
  assert.deepEqual(result.others[0]?.detail, getSeed(source, "native-1"));
  assert.equal(result.others[0]?.detail.plantings.length, 2);
  assert.equal(result.others[1]?.detail.plantings[0]?.crop.categoryId, -80);
  assert.equal(JSON.stringify(source), saved);
});

test("a list season or special filter never trims the reused seed detail relationships", () => {
  const shared = seed("native");
  const source = profile([
    crop("spring-fruit", [planting(shared, "normal", ["spring"], 12, 10)]),
    crop("fall-fruit", [planting(shared, "early", ["fall"], 3, 2, true)]),
  ]);
  for (const season of ["spring", "fall", "special"] as const) {
    const result = querySeeds(
      source,
      { ...defaultsSeedQuery, season },
      none,
      [],
      defaultsPlantingSettings,
    );
    assert.equal(result.total, 1);
    assert.deepEqual(result.others[0]?.detail, getSeed(source, "native"));
    assert.deepEqual(result.others[0]?.growthDays, [3, 12]);
  }
  assert.equal(
    querySeeds(
      source,
      { ...defaultsSeedQuery, season: "summer" },
      none,
      [],
      defaultsPlantingSettings,
    ).total,
    0,
  );
});

test("seed search and pins preserve distinct native identities across identical names", () => {
  const source = profile([
    crop("harvest-1", [planting(seed("native-1"), "rule-1", ["spring"])]),
    crop("harvest-2", [planting(seed("native-2"), "rule-2", ["spring"])]),
  ]);
  assert.equal(seedEntityId(seed("native-1")), "(O)native-1");
  const result = querySeeds(
    source,
    defaultsSeedQuery,
    none,
    ["(O)native-2", "(O)native-2", "同名种子"],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    result.pinned.map(({ detail }) => detail.seed.id),
    ["native-2"],
  );
  assert.deepEqual(
    result.others.map(({ detail }) => detail.seed.id),
    ["native-1"],
  );
  assert.equal(result.total, 2);
  for (const search of [
    "native-2",
    "(O)native-2",
    "harvest-2",
    "(O)harvest-2",
  ]) {
    assert.deepEqual(
      rows(
        querySeeds(
          source,
          { ...defaultsSeedQuery, search },
          none,
          [],
          defaultsPlantingSettings,
        ),
      ).map(({ detail }) => detail.seed.id),
      ["native-2"],
    );
  }
  assert.equal(
    querySeeds(
      source,
      { ...defaultsSeedQuery, search: "SHARED SEED DISPLAY" },
      none,
      [],
      defaultsPlantingSettings,
    ).total,
    2,
  );
  assert.equal(
    querySeeds(
      source,
      { ...defaultsSeedQuery, search: "fruit display" },
      none,
      [],
      defaultsPlantingSettings,
    ).total,
    2,
  );
  assert.equal(
    querySeeds(
      source,
      { ...defaultsSeedQuery, search: "not-present" },
      none,
      ["(O)native-1"],
      defaultsPlantingSettings,
    ).total,
    0,
  );
});

test("seed sale ordering is independent of purchase and trade quotes, keeping unknowns last", () => {
  const barter: SeedOffer = {
    ...offer("trade", null),
    kind: "trade",
    trade: { id: "(O)390", name: "石头", amount: 5 },
  };
  const source = profile([
    crop("cheap", [
      planting(
        seed(
          "cheap",
          [
            offer("discount", 14),
            offer("regular", 20),
            offer("festival-limited", 2, true),
          ],
          90,
        ),
        "cheap-rule",
        ["spring"],
      ),
    ]),
    crop("dear", [
      planting(seed("dear", [offer("known", 30)], 12), "dear-rule", ["spring"]),
    ]),
    crop("free", [
      planting(seed("free", [offer("genuine-zero", 0)], 0), "free-rule", [
        "spring",
      ]),
    ]),
    crop("trade-only", [
      planting(seed("trade-only", [barter], 60), "trade-rule", ["spring"]),
    ]),
    crop("unknown", [
      planting(seed("unknown", [offer("unresolved", null)]), "unknown-rule", [
        "spring",
      ]),
    ]),
    crop("random-only", [
      planting(
        seed("random-only", [
          { ...offer("random", null, true), priceRange: [1, 100] },
        ]),
        "random-rule",
        ["spring"],
      ),
    ]),
  ]);
  const descending = querySeeds(
    source,
    defaultsSeedQuery,
    tiller,
    [],
    defaultsPlantingSettings,
  );
  const withoutTiller = querySeeds(
    source,
    defaultsSeedQuery,
    none,
    [],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    descending.others.map(({ detail }) => detail.seed.id),
    ["cheap", "trade-only", "dear", "free", "random-only", "unknown"],
  );
  assert.deepEqual(
    withoutTiller.others.map(({ detail }) => detail.seed.id),
    descending.others.map(({ detail }) => detail.seed.id),
  );
  const cost = (id: string) =>
    descending.others.find(({ detail }) => detail.seed.id === id)?.cost;
  assert.deepEqual(cost("cheap"), { kind: "gold", range: [14, 20] });
  assert.deepEqual(cost("random-only"), {
    kind: "limited-gold",
    range: [1, 100],
  });
  assert.equal(cost("unknown"), null);
  assert.deepEqual(cost("trade-only"), {
    kind: "material",
    source: "trade",
    materials: [{ id: "(O)390", name: "石头", range: [5, 5] }],
  });
});

test("growth ordering selects current profession facts and preserves multi-rule ranges", () => {
  const shared = seed("multiple");
  const source = profile([
    crop("slow", [planting(seed("slow"), "slow-rule", ["spring"], 20, 3)]),
    crop("normal", [
      planting(shared, "normal-rule", ["spring"], 10, 8),
      planting(shared, "early-rule", ["fall"], 5, 4),
    ]),
  ]);
  const query = { ...defaultsSeedQuery, sort: "growth-asc" as const };
  const plain = querySeeds(source, query, none, [], defaultsPlantingSettings);
  const selected = querySeeds(
    source,
    query,
    agriculturist,
    [],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    plain.others.map(({ detail }) => detail.seed.id),
    ["multiple", "slow"],
  );
  assert.deepEqual(
    selected.others.map(({ detail }) => detail.seed.id),
    ["slow", "multiple"],
  );
  assert.deepEqual(plain.others[0]?.growthDays, [5, 10]);
  assert.deepEqual(selected.others[1]?.growthDays, [4, 8]);
  assert.deepEqual(
    querySeeds(source, query, tiller, [], defaultsPlantingSettings),
    plain,
  );
  assert.deepEqual(
    queryCrops(
      source,
      { ...defaultsCropQuery, sort: "growth-asc" },
      agriculturist,
      [],
      defaultsPlantingSettings,
    ).others.map(({ crop }) => crop.id),
    ["slow", "normal"],
  );
});
