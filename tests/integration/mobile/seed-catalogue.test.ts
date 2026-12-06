import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  getSeed,
  parseMobileCropData,
} from "../../../web/core/domains/crops/catalogue";
import { selectCropProfile } from "../../../web/core/domains/crops/content";
import {
  defaultsSeedQuery,
  querySeeds,
  seedEntityId,
} from "../../../web/core/domains/crops/seed-catalogue";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import { defaultsPlantingSettings } from "../../../web/core/domains/crops/catalogue";

const none = normalizeProfessions(undefined);

function rows(result: ReturnType<typeof querySeeds>) {
  return [...result.pinned, ...result.others];
}

test("current Mod projection controls seed ownership, relationships and reference prices together", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/crops.json"),
        "utf8",
      ),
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
  assert.deepEqual(seed472(vanilla)?.cost, { kind: "gold", range: [20, 25] });
  assert.deepEqual(seed472(sve)?.cost, { kind: "gold", range: [14, 20] });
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
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/crops.json"),
        "utf8",
      ),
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
    const publicRoot = path.resolve("data_sources/assets");
    const index = JSON.parse(
      readFileSync(path.join(publicRoot, "manifest.json"), "utf8"),
    ) as {
      assets: Record<string, { game?: string; content?: string }>;
      files: Record<string, unknown>;
    };
    const origin = key === "vanilla" ? "game" : "content";
    const relative = index.assets["Data/Crops"]?.[origin];
    assert(relative, "The native crop asset has an explicit public origin");
    assert(Object.hasOwn(index.files, relative));
    const nativePath = path.resolve(publicRoot, relative);
    assert(nativePath.startsWith(publicRoot + path.sep));
    const nativeCrops = JSON.parse(readFileSync(nativePath, "utf8")) as Record<
      string,
      unknown
    >;
    assert.deepEqual(
      new Set(rows(result).map(({ detail }) => detail.seed.id)),
      new Set(
        Object.keys(nativeCrops).filter(
          (id) => !["495", "496", "497", "498"].includes(id),
        ),
      ),
    );
    for (const entry of rows(result)) {
      assert.deepEqual(entry.detail, getSeed(source, entry.detail.seed.id));
    }
    assert(
      result.others.some(({ detail }) =>
        detail.plantings.some(({ crop }) => crop.categoryId === -80),
      ),
    );
  }
});

test("all Sword & Sorcery seeds preserve per-seed material and profession costs", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(
        path.join(
          process.cwd(),
          ".build/mobile/inputs/current/data/crops.json",
        ),
        "utf8",
      ),
    ),
  );
  const profile = selectCropProfile(data, ["SNS"]);
  const material = "DN.SnS_druidicessence";
  const expected = {
    "DN.SnS_ancientamaranth.seed": 4,
    "DN.SnS_ancientazuredetura.seed": 4,
    "DN.SnS_ancientbottlegourd.seed": 4,
    "DN.SnS_ancientelderberry.seed": 6,
    "DN.SnS_ancientepiphyticfern.seed": 6,
    "DN.SnS_ancientgiantappleberry.seed": 6,
    "DN.SnS_ancientwildfairyrose.seed": 6,
    "DN.SnS_glowingpolyporemushrooms.seed": 6,
    "DN.SnS_ancientsweettealeaves.seed": 10,
  };
  const rows = querySeeds(
    profile,
    {
      ...defaultsSeedQuery,
      contentPack: "SNS",
      sort: "price-desc",
    },
    none,
    [],
    defaultsPlantingSettings,
  ).others;
  assert.equal(rows.length, 9);
  for (const {
    detail: { seed },
    cost,
  } of rows) {
    const amount = expected[seed.id as keyof typeof expected];
    assert(amount);
    assert.deepEqual(cost, {
      kind: "material",
      source: "crafting",
      materials: [
        { id: material, name: "德鲁伊精华", range: [amount, amount] },
      ],
    });
    assert.deepEqual(
      seed.acquisition.methods.map(({ materialCost }) => materialCost),
      [
        {
          id: material,
          name: "德鲁伊精华",
          amount,
          profession: {
            id: "-197421760",
            name: "上古农业学家",
            amount: amount - 1,
          },
        },
      ],
    );
    assert.equal(seed.acquisition.offers.length, 0);
  }
  const salePrices = rows.map(({ detail }) => detail.seed.salePrice ?? -1);
  assert.deepEqual(
    salePrices,
    [...salePrices].sort((a, b) => b - a),
  );
});
