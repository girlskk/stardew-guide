import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fixtureFertilizers,
  growthFixture,
} from "../../fixtures/mobile-crop-growth";
import { defaultsPlantingSettings } from "../../../web/core/domains/crops/catalogue";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import type {
  Crop,
  CropPlanting,
  MobileCropData,
  MobileCropProfile,
} from "../../../web/core/domains/crops/contracts";
import {
  cropConditions,
  cropEntityId,
  defaultsCropQuery,
  getCrop,
  getSeed,
  seedPurchaseRange,
  normalizeCropQuery,
  parseMobileCropData,
  queryCrops,
  selectCropGrowth,
  selectCropPrices,
} from "../../../web/core/domains/crops/catalogue";
import { selectCropProfile } from "../../../web/core/domains/crops/content";

const cropPlantingFixture = (
  itemId: string,
  seedId = "499",
  contentPack = "V",
): CropPlanting => ({
  id: JSON.stringify(["crop-harvest", seedId, "base", itemId]),
  ruleId: "base",
  seed: {
    id: seedId,
    name: "同名种子",
    en: "Seed",
    contentPack,
    icon: null,
    salePrice: 0,
    acquisition: { coverage: "unknown", offers: [], methods: [] },
    description: "原生种子说明",
    sourceRefs: ["native-objects:" + seedId],
  },
  seasons: ["spring", "summer", "fall"],
  special: true,
  growthDays: 28,
  growth: growthFixture(),
  regrowDays: 7,
  qualityMask: 15,
  harvestExperience: 38,
  sickle: false,
  trellis: false,
  cultivationNotes: ["基础成熟时间，未应用生长加成"],
  sourceRefs: ["native-crops:499"],
});

const cropFixture = (
  id: string,
  contentPack = "V",
  overrides: Partial<Crop> = {},
): Crop => ({
  id,
  name: "同名水果",
  en: "Ancient Fruit",
  contentPack,
  icon: null,
  categoryId: -79,
  categoryLabel: "水果",
  base: 550,
  prices: [
    [550, 687, 825, 1100],
    [605, 755, 907, 1210],
  ],
  restoration: null,
  description: "千万年来冬眠中的水果。",
  notes: [],
  plantings: [cropPlantingFixture(id, `${id}-seed`, contentPack)],
  uses: [
    {
      id: `tailoring:${id}:native-rule`,
      kind: "tailoring",
      label: "原生裁制规则",
      contentPacks: ["V"],
      sourceRefs: ["native-tailoring:rule"],
    },
  ],
  usesCoverage: "partial",
  sourceRefs: ["native-objects:454"],
  ...overrides,
});

const cropProfileFixture = (
  profile: MobileCropProfile["profile"],
  crops: readonly Crop[],
): MobileCropProfile => ({
  profile,
  provenance: { sourceId: "independent-fixture", gameVersion: "1.6.15" },
  contentPacks:
    profile === "vanilla"
      ? [{ id: "V", label: "原版" }]
      : [
          { id: "V", label: "原版" },
          { id: "MC", label: "更多作物" },
          { id: "SVE", label: "星露谷扩展" },
          { id: "RSV", label: "山脊村" },
          { id: "CR", label: "无作物的来源" },
        ],
  crops,
  fertilizers: fixtureFertilizers,
});

const noCropProfessions = normalizeProfessions({});

const tillerProfessions = normalizeProfessions({
  farming: { level5: "1", level10: null },
});

test("crop prices select the authoritative quality row and farming effects preserve base growth", () => {
  // 上古水果的独立原生证据：应用全部售价因子后再截断。
  const ancient = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454")],
  });
  assert.deepEqual(
    selectCropPrices(ancient, noCropProfessions),
    [550, 687, 825, 1100],
  );
  assert.deepEqual(
    selectCropPrices(ancient, tillerProfessions),
    [605, 755, 907, 1210],
  );
  for (const level10 of ["4", "5"]) {
    assert.deepEqual(
      selectCropPrices(
        ancient,
        normalizeProfessions({ farming: { level5: "1", level10 } }),
      ),
      [605, 755, 907, 1210],
    );
  }
  assert.deepEqual(
    selectCropPrices(
      ancient,
      normalizeProfessions({
        farming: { level5: "0", level10: "2" },
        fishing: { level5: "6", level10: "8" },
      }),
    ),
    [550, 687, 825, 1100],
  );
  assert.deepEqual(
    cropConditions(
      normalizeProfessions({ farming: { level5: "1", level10: "5" } }),
    ),
    { tiller: true, agriculturist: true },
  );
  assert.equal(ancient.plantings[0]?.growthDays, 28);
  assert.equal(ancient.plantings[0]?.regrowDays, 7);
  const planting = ancient.plantings[0];
  assert.ok(planting);
  assert.equal(
    selectCropGrowth(
      planting,
      noCropProfessions,
      defaultsPlantingSettings,
      fixtureFertilizers,
    ).days,
    28,
  );
  assert.equal(
    selectCropGrowth(
      planting,
      normalizeProfessions({ farming: { level5: "1", level10: "5" } }),
      defaultsPlantingSettings,
      fixtureFertilizers,
    ).days,
    25,
  );
  assert.equal(ancient.restoration, null);
  assert.equal(cropEntityId(ancient), "(O)454");
});

test("crop query uses native identities, one harvest per entity and genuine season/restriction facts", () => {
  const winter: CropPlanting = {
    ...cropPlantingFixture("454", "winter.seed"),
    seasons: ["winter"],
    growthDays: 5,
    growth: growthFixture(5, 4),
    regrowDays: null,
    special: false,
  };
  const ancient = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454"), winter],
  });
  const flower = cropFixture("591", "V", {
    categoryId: -80,
    categoryLabel: "花",
  });
  const other = cropFixture("other", "V", {
    name: "同名水果",
    plantings: [
      { ...cropPlantingFixture("other", "other.seed"), special: false },
    ],
  });
  const data = cropProfileFixture("vanilla", [ancient, other, flower]);
  const before = JSON.stringify(data);
  assert.equal(
    queryCrops(
      data,
      defaultsCropQuery,
      noCropProfessions,
      [],
      defaultsPlantingSettings,
    ).total,
    2,
  );
  const winterResult = queryCrops(
    data,
    { ...defaultsCropQuery, season: "winter" },
    noCropProfessions,
    [],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    winterResult.others.map(({ crop }) => crop.id),
    ["454"],
  );
  assert.deepEqual(
    queryCrops(
      data,
      { ...defaultsCropQuery, season: "special" },
      noCropProfessions,
      [],
      defaultsPlantingSettings,
    ).others.map(({ crop }) => crop.id),
    ["454"],
  );
  for (const search of [
    "454",
    "(O)454",
    "499",
    "(O)499",
    "winter.seed",
    "ancient fruit",
  ]) {
    assert.equal(
      queryCrops(
        data,
        { ...defaultsCropQuery, search },
        noCropProfessions,
        [],
        defaultsPlantingSettings,
      ).total,
      search === "ancient fruit" ? 2 : 1,
    );
  }
  assert.equal(getCrop(data, "591"), flower);
  assert.equal(getCrop(data, "(O)454"), undefined);
  assert.equal(JSON.stringify(data), before);
});

test("crop display and price ordering share conditions and filtered pins appear exactly once", () => {
  const ancient = cropFixture("454");
  const expensive = cropFixture("expensive", "MC", {
    prices: [
      [1000, 1250, 1500, 2000],
      [1100, 1375, 1650, 2200],
    ],
  });
  const data = cropProfileFixture("modded", [ancient, expensive]);
  const pins = ["(O)454", "(O)expensive"];
  const result = queryCrops(
    data,
    { ...defaultsCropQuery, sort: "price-desc" },
    tillerProfessions,
    pins,
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    result.pinned.map(({ crop, price }) => [crop.id, price]),
    [
      ["expensive", 1100],
      ["454", 605],
    ],
  );
  assert.equal(result.others.length, 0);
  assert.equal(result.total, 2);
  for (const entry of result.pinned) {
    assert.equal(
      entry.price,
      selectCropPrices(entry.crop, tillerProfessions)[0],
    );
  }
  assert.equal(
    queryCrops(
      data,
      { ...defaultsCropQuery, contentPack: "V" },
      tillerProfessions,
      pins,
      defaultsPlantingSettings,
    ).total,
    1,
  );
  assert.equal(
    queryCrops(
      data,
      { ...defaultsCropQuery, search: "不存在" },
      tillerProfessions,
      pins,
      defaultsPlantingSettings,
    ).total,
    0,
  );
  assert.deepEqual(pins, ["(O)454", "(O)expensive"]);
  assert.deepEqual(
    normalizeCropQuery({
      season: "fake",
      sort: "broken",
      contentPack: "",
      search: 4,
    }),
    defaultsCropQuery,
  );
  assert.equal(normalizeCropQuery({ season: "special" }).season, "special");
});

test("crop Mod projection filters seed and use dependencies while retaining immutable raw facts", () => {
  const v = cropFixture("454", "V", {
    plantings: [
      cropPlantingFixture("454"),
      cropPlantingFixture("454", "mod.seed", "MC"),
    ],
    uses: [
      {
        id: "bundle:base",
        kind: "bundle",
        label: "原版用途",
        contentPacks: ["V"],
        sourceRefs: ["native-bundle:base"],
      },
      {
        id: "recipe:joint",
        kind: "cooking",
        label: "共同依赖",
        contentPacks: ["MC", "RSV"],
        sourceRefs: ["native-recipe:joint"],
      },
    ],
  });
  const modId = "Native.Mod_namespace_crop_with_a_very_long_native_identifier";
  const mod = cropFixture(modId, "MC", {
    name: "名称很长的拓展作物，不用于任何身份判断",
  });
  const raw: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [cropFixture("454")]),
      modded: cropProfileFixture("modded", [v, mod]),
    },
  };
  const before = JSON.stringify(raw);
  const selected = selectCropProfile(raw, ["MC"]);
  assert.equal(selected.profile, "modded");
  assert.equal(selected.crops.length, 2);
  assert.equal(getCrop(selected, "454")?.plantings.length, 2);
  assert.deepEqual(
    getCrop(selected, "454")?.uses.map((use) => use.id),
    ["bundle:base"],
  );
  assert.equal(
    getCrop(selectCropProfile(raw, ["RSV"]), "454")?.plantings.length,
    1,
  );
  assert.equal(
    getCrop(selectCropProfile(raw, ["MC", "RSV"]), "454")?.uses.length,
    2,
  );
  assert.equal(selectCropProfile(raw, ["CR"]).profile, "modded");
  assert.equal(selectCropProfile(raw, ["unknown"]).profile, "vanilla");
  assert.equal(selectCropProfile(raw, []).profile, "vanilla");
  const pins = [`(O)${modId}`];
  assert.equal(
    queryCrops(
      selectCropProfile(raw, []),
      defaultsCropQuery,
      noCropProfessions,
      pins,
      defaultsPlantingSettings,
    ).pinned.length,
    0,
  );
  assert.equal(
    queryCrops(
      selected,
      defaultsCropQuery,
      noCropProfessions,
      pins,
      defaultsPlantingSettings,
    ).pinned.length,
    1,
  );
  assert.deepEqual(pins, [`(O)${modId}`]);
  assert.equal(JSON.stringify(raw), before);
});

test("crop boundary distinguishes inedible from signed restoration and rejects corrupt native facts", () => {
  const valid = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [cropFixture("454")]),
      modded: cropProfileFixture("modded", [
        cropFixture("454", "V", {
          restoration: { energy: [-5, -6, -9, -13], health: [-2, -2, -4, -5] },
        }),
      ]),
    },
  };
  const parsed = parseMobileCropData(valid);
  assert.equal(parsed.profiles.vanilla.crops[0]?.restoration, null);
  assert.equal(parsed.profiles.modded.crops[0]?.restoration?.energy[0], -5);
  assert.throws(
    () => parseMobileCropData({ ...valid, obsolete: true }),
    /作物资料合同不合法/,
  );
  const corruptions: readonly [Partial<Crop>, RegExp][] = [
    [{ id: "(O)454" }, /\.id/],
    [{ contentPack: "unknown" }, /contentPack/],
    [
      {
        prices: [
          [-1, 0, 0, 0],
          [0, 0, 0, 0],
        ],
      },
      /prices/,
    ],
    [{ icon: "crops/vanilla/../secret.png" }, /icon/],
    [{ plantings: [] }, /plantings/],
    [
      { plantings: [{ ...cropPlantingFixture("454"), id: "name-derived" }] },
      /planting.id/,
    ],
    [
      { plantings: [{ ...cropPlantingFixture("454"), growthDays: 0 }] },
      /growthDays/,
    ],
    [
      { plantings: [{ ...cropPlantingFixture("454"), regrowDays: 0 }] },
      /regrowDays/,
    ],
    [
      {
        plantings: [
          {
            ...cropPlantingFixture("454"),
            cultivationNotes: undefined,
          } as unknown as CropPlanting,
        ],
      },
      /cultivationNotes/,
    ],
    [
      {
        plantings: [
          { ...cropPlantingFixture("454"), seasons: ["spring", "spring"] },
        ],
      },
      /duplicate-id/,
    ],
    [{ sourceRefs: [] }, /sourceRefs/],
    [
      {
        uses: [
          {
            id: "recipe:missing",
            kind: "cooking",
            label: "不合法来源",
            contentPacks: ["missing"],
            sourceRefs: ["rule:missing"],
          },
        ],
      },
      /use.contentPacks/,
    ],
  ];
  for (const [change, expected] of corruptions) {
    const damaged = structuredClone(valid);
    Object.assign(damaged.profiles.modded.crops[0] ?? {}, change);
    assert.throws(() => parseMobileCropData(damaged), expected);
  }
  const duplicate = structuredClone(valid);
  duplicate.profiles.modded.crops = [cropFixture("454"), cropFixture("454")];
  assert.throws(() => parseMobileCropData(duplicate), /duplicate-id/);
});

test("seed detail uses one native identity and retains all currently visible harvest rules", () => {
  const first = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454", "499")],
  });
  const second = cropFixture("771", "V", {
    plantings: [cropPlantingFixture("771", "499")],
  });
  const mod = cropFixture("Mod.NativeCrop", "MC", {
    plantings: [cropPlantingFixture("Mod.NativeCrop", "Mod.NativeSeed", "MC")],
  });
  const data: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [first, second]),
      modded: cropProfileFixture("modded", [first, second, mod]),
    },
  };
  const before = JSON.stringify(data);
  const detail = getSeed(selectCropProfile(data, []), "499");
  assert.ok(detail);
  assert.equal(detail.seed.id, "499");
  assert.equal(detail.seed.acquisition.coverage, "unknown");
  assert.equal(detail.seed.description, "原生种子说明");
  assert.deepEqual(
    detail.plantings.map((entry) => entry.crop.id),
    ["454", "771"],
  );
  assert.equal(getSeed(data.profiles.vanilla, "同名种子"), undefined);
  assert.equal(
    getSeed(selectCropProfile(data, []), "Mod.NativeSeed"),
    undefined,
  );
  assert.equal(
    getSeed(selectCropProfile(data, ["MC"]), "Mod.NativeSeed")?.plantings[0]
      ?.crop.id,
    "Mod.NativeCrop",
  );
  assert.equal(JSON.stringify(data), before);
});

test("seed source boundary rejects missing data and conflicting repeated native seed facts", () => {
  const data = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [
        cropFixture("454", "V", {
          plantings: [cropPlantingFixture("454", "499")],
        }),
      ]),
      modded: cropProfileFixture("modded", [
        cropFixture("454", "V", {
          plantings: [cropPlantingFixture("454", "499")],
        }),
      ]),
    },
  };
  const missing = structuredClone(data);
  const seed = missing.profiles.vanilla.crops[0]?.plantings[0]?.seed;
  assert.ok(seed);
  Object.assign(seed, { acquisition: undefined });
  assert.throws(() => parseMobileCropData(missing), /acquisition/);
  const missingPrice = structuredClone(data);
  Object.assign(missingPrice.profiles.vanilla.crops[0]?.plantings[0]?.seed, {
    salePrice: undefined,
  });
  assert.throws(() => parseMobileCropData(missingPrice), /salePrice/);
  const extra = cropFixture("771", "V", {
    plantings: [cropPlantingFixture("771", "499")],
  });
  data.profiles.modded.crops = [
    ...data.profiles.modded.crops,
    {
      ...extra,
      plantings: extra.plantings.map((row) => ({
        ...row,
        seed: { ...row.seed, description: "同ID冲突事实" },
      })),
    },
  ];
  assert.throws(() => parseMobileCropData(data), /conflicting-native-facts/);
});

test("seed purchase summary respects explicit gold/barter values and selected Mod route dependencies", () => {
  const source = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454", "499")],
  });
  const first = source.plantings[0];
  assert.ok(first);
  const gold = {
    id: "native-shop-rule",
    shopId: "SeedShop",
    shop: "皮埃尔",
    kind: "gold" as const,
    price: 20,
    priceRange: null,
    trade: null,
    conditions: ["春季出售"],
    limited: false,
    contentPacks: ["V"],
    sourceRefs: ["native-shops:SeedShop/rule"],
  };
  const seed = {
    ...first.seed,
    acquisition: {
      coverage: "partial" as const,
      offers: [
        gold,
        { ...gold, id: "mod-shop-rule", price: 5, contentPacks: ["SVE"] },
        { ...gold, id: "limited", price: 1, limited: true },
        { ...gold, id: "unknown", price: null },
      ],
      methods: [
        {
          id: "mod-event",
          label: "事件获取",
          notes: [],
          materialCost: null,
          contentPacks: ["SVE"],
          sourceRefs: ["native-event:1"],
        },
      ],
    },
  };
  const crop = { ...source, plantings: [{ ...first, seed }] };
  const data: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [source]),
      modded: cropProfileFixture("modded", [crop]),
    },
  };
  const before = JSON.stringify(data);
  const hidden = getSeed(selectCropProfile(data, ["MC"]), "499");
  assert.ok(hidden);
  assert.deepEqual(
    hidden.seed.acquisition.offers.map((offer) => offer.id),
    ["native-shop-rule", "limited", "unknown"],
  );
  assert.equal(hidden.seed.acquisition.methods.length, 0);
  assert.deepEqual(seedPurchaseRange(hidden.seed), [20, 20]);
  const active = getSeed(selectCropProfile(data, ["SVE"]), "499");
  assert.ok(active);
  assert.deepEqual(seedPurchaseRange(active.seed), [5, 20]);
  assert.equal(active.seed.acquisition.methods.length, 1);
  assert.deepEqual(
    seedPurchaseRange({
      ...seed,
      acquisition: { ...seed.acquisition, offers: [{ ...gold, price: 0 }] },
    }),
    [0, 0],
  );
  assert.equal(
    seedPurchaseRange({
      ...seed,
      acquisition: {
        ...seed.acquisition,
        offers: [
          {
            ...gold,
            kind: "trade",
            price: null,
            trade: { id: "310", name: "松果", amount: 2 },
          },
        ],
      },
    }),
    null,
  );
  assert.equal(JSON.stringify(data), before);
});
