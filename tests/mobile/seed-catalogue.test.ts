import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type {
  Crop,
  CropPlanting,
  CropSeed,
  MobileCropProfile,
  SeedOffer,
} from "../../web/core/domains/crops/contracts";
import {
  getSeed,
  parseMobileCropData,
} from "../../web/core/domains/crops/catalogue";
import { selectCropProfile } from "../../web/core/domains/crops/content";
import {
  defaultsSeedQuery,
  normalizeSeedQuery,
  querySeeds,
  seedEntityId,
} from "../../web/core/domains/crops/seed-catalogue";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";
import { fixtureFertilizers, growthFixture } from "./crop-growth.fixture";
import { defaultsPlantingSettings } from "../../web/core/domains/crops/catalogue";

const none = normalizeProfessions(undefined);
const agriculturist = normalizeProfessions({
  farming: { level5: "1", level10: "5" },
});
const tiller = normalizeProfessions({ farming: { level5: "1", level10: "4" } });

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

function seed(id: string, offers: readonly SeedOffer[] = []): CropSeed {
  return {
    id,
    name: "同名种子",
    en: "Shared Seed Display Name",
    contentPack: "V",
    icon: null,
    description: "描述中的冬季不构成种植条件。",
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
  for (const input of [null, [], 12, undefined])
    assert.deepEqual(normalizeSeedQuery(input), defaultsSeedQuery);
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
  for (const search of ["native-2", "(O)native-2", "harvest-2", "(O)harvest-2"])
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

test("purchase ordering uses fixed repeatable quote minima, keeping unknowns last in either direction", () => {
  const barter: SeedOffer = {
    ...offer("trade", null),
    kind: "trade",
    trade: { id: "(O)390", name: "石头", amount: 5 },
  };
  const source = profile([
    crop("cheap", [
      planting(
        seed("cheap", [
          offer("discount", 14),
          offer("regular", 20),
          offer("festival-limited", 2, true),
        ]),
        "cheap-rule",
        ["spring"],
      ),
    ]),
    crop("dear", [
      planting(seed("dear", [offer("known", 30)]), "dear-rule", ["spring"]),
    ]),
    crop("free", [
      planting(seed("free", [offer("genuine-zero", 0)]), "free-rule", [
        "spring",
      ]),
    ]),
    crop("trade-only", [
      planting(seed("trade-only", [barter]), "trade-rule", ["spring"]),
    ]),
    crop("unknown", [
      planting(
        seed("unknown", [
          offer("unresolved", null),
          { ...offer("random", null), priceRange: [1, 100] },
        ]),
        "unknown-rule",
        ["spring"],
      ),
    ]),
  ]);
  const asc = querySeeds(
    source,
    { ...defaultsSeedQuery, sort: "price-asc" },
    tiller,
    [],
    defaultsPlantingSettings,
  );
  const desc = querySeeds(
    source,
    { ...defaultsSeedQuery, sort: "price-desc" },
    none,
    [],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    asc.others.map(({ detail }) => detail.seed.id),
    ["free", "cheap", "dear", "trade-only", "unknown"],
  );
  assert.deepEqual(
    desc.others.map(({ detail }) => detail.seed.id),
    ["dear", "cheap", "free", "trade-only", "unknown"],
  );
  assert.deepEqual(
    asc.others.find(({ detail }) => detail.seed.id === "cheap")?.purchaseRange,
    [14, 20],
  );
  assert.equal(
    asc.others.find(({ detail }) => detail.seed.id === "unknown")
      ?.purchaseRange,
    null,
  );
  assert.equal(
    asc.others.find(({ detail }) => detail.seed.id === "trade-only")
      ?.purchaseRange,
    null,
  );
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
});

test("current Mod projection controls seed ownership, relationships and reference prices together", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(path.resolve(".build/mobile/data/crops.json"), "utf8"),
    ),
  );
  const before = JSON.stringify(data);
  const vanilla = querySeeds(
    selectCropProfile(data, []),
    defaultsSeedQuery,
    none,
    [],
    defaultsPlantingSettings,
  );
  const sve = querySeeds(
    selectCropProfile(data, ["SVE"]),
    defaultsSeedQuery,
    none,
    [],
    defaultsPlantingSettings,
  );
  const seed472 = (result: ReturnType<typeof querySeeds>) =>
    rows(result).find(({ detail }) => detail.seed.id === "472");
  assert.deepEqual(seed472(vanilla)?.purchaseRange, [20, 25]);
  assert.deepEqual(seed472(sve)?.purchaseRange, [14, 20]);
  const modSeed = sve.others.find(
    ({ detail }) => detail.seed.contentPack === "SVE",
  );
  assert.ok(modSeed);
  const pin = seedEntityId(modSeed.detail.seed);
  assert.equal(
    querySeeds(
      selectCropProfile(data, []),
      defaultsSeedQuery,
      none,
      [pin],
      defaultsPlantingSettings,
    ).pinned.length,
    0,
  );
  assert.equal(
    querySeeds(
      selectCropProfile(data, ["SVE"]),
      defaultsSeedQuery,
      none,
      [pin],
      defaultsPlantingSettings,
    ).pinned.length,
    1,
  );
  assert(
    sve.others.every(({ detail }) =>
      ["V", "SVE"].includes(detail.seed.contentPack),
    ),
  );
  const sourceOnly = querySeeds(
    selectCropProfile(data, ["SVE"]),
    { ...defaultsSeedQuery, contentPack: "SVE" },
    none,
    [],
    defaultsPlantingSettings,
  );
  assert(sourceOnly.total > 0);
  assert(
    sourceOnly.others.every(({ detail }) => detail.seed.contentPack === "SVE"),
  );
  assert.equal(JSON.stringify(data), before);
});

test("fresh seed catalogue covers current annual and flower records and shares the existing detail output", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(path.resolve(".build/mobile/data/crops.json"), "utf8"),
    ),
  );
  for (const [key, expectedCount] of [
    ["vanilla", 46],
    ["modded", 202],
  ] as const) {
    const source = data.profiles[key];
    const result = querySeeds(
      source,
      defaultsSeedQuery,
      none,
      [],
      defaultsPlantingSettings,
    );
    assert.equal(result.total, expectedCount);
    assert.equal(
      new Set(rows(result).map(({ detail }) => detail.seed.id)).size,
      expectedCount,
    );
    const nativeCrops = JSON.parse(
      readFileSync(
        path.resolve(
          `data_sources/2026-10-02/${key === "vanilla" ? "vanilla" : "runtime"}/Data_Crops.json`,
        ),
        "utf8",
      ),
    ) as Record<string, unknown>;
    assert.deepEqual(
      new Set(rows(result).map(({ detail }) => detail.seed.id)),
      new Set(
        Object.keys(nativeCrops).filter(
          (id) => !["495", "496", "497", "498"].includes(id),
        ),
      ),
    );
    for (const entry of rows(result))
      assert.deepEqual(entry.detail, getSeed(source, entry.detail.seed.id));
    assert(
      result.others.some(({ detail }) =>
        detail.plantings.some(({ crop }) => crop.categoryId === -80),
      ),
    );
  }
});
