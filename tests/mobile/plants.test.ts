import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMobilePlantsData } from "../../web/core/domains/plants/validation";
import { selectPlantsProfile } from "../../web/core/domains/plants/content";
import {
  defaultsPlantQuery,
  getPlantItem,
  isPlantIdentity,
  normalizePlantQueries,
  isPlantViewKind,
  queryPlants,
  selectPlantPrices,
} from "../../web/core/domains/plants/catalogue";
import type { PlantConditions } from "../../web/core/domains/plants/contracts";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";

let parsed: ReturnType<typeof parseMobilePlantsData> | undefined;
function loadPlants() {
  parsed ??= parseMobilePlantsData(
    JSON.parse(
      readFileSync(".build/mobile/inputs/current/data/plants.json", "utf8"),
    ) as unknown,
  );
  return parsed;
}
const conditions: PlantConditions = {
  professions: normalizeProfessions(undefined),
  plantingSettings: { fertilizerId: "none", paddyWatered: false },
  bearKnowledge: false,
};
function allMods() {
  return loadPlants()
    .profiles.modded.contentPacks.filter((pack) => pack.id !== "V")
    .map((pack) => pack.id);
}
test("plant catalogue includes native categories and all woody families without merging shared seeds", () => {
  const data = loadPlants();
  for (const [profile, expected] of [
    [data.profiles.vanilla, [8, 19, 1]],
    [data.profiles.modded, [83, 74, 17]],
  ] as const) {
    for (const [index, kind] of (
      ["flower", "tree", "bush"] as const
    ).entries()) {
      assert.equal(
        queryPlants(profile, kind, defaultsPlantQuery, conditions, []).total,
        expected[index],
      );
    }
    assert.equal(
      new Set(profile.plants.map((plant) => plant.id)).size,
      profile.plants.length,
    );
    const palms = profile.plants.filter(
      (plant) =>
        plant.kind === "wild-tree" && ["6", "9"].includes(plant.nativeId),
    );
    assert.equal(palms.length, 2);
    assert(palms.every((plant) => plant.seedItemIds.length === 0));
    assert.notEqual(palms[0]?.id, palms[1]?.id);
    assert(profile.plants.every((plant) => isPlantIdentity(plant.id)));
    for (const season of ["spring", "summer", "fall", "winter"] as const) {
      const result = queryPlants(
        profile,
        "tree",
        { ...defaultsPlantQuery, season },
        conditions,
        [],
      );
      assert(
        result.others.some((entry) => entry.id === "(O)309"),
        `Native oak production is not season-restricted: ${season}`,
      );
    }
  }
});
test("herb membership uses explicit alternative providers independently of the object's vanilla owner", () => {
  const data = loadPlants();
  const mods = allMods();
  const counts = new Map<string, number>();
  for (const selected of [[], ["SVE"], ["MC"], ["AM"], ["CR"], mods]) {
    const profile = selectPlantsProfile(data, selected);
    const ids = profile.items
      .filter((item) =>
        item.memberships.some((membership) => membership.kind === "herb"),
      )
      .map((row) => row.id);
    counts.set(selected.join(), ids.length);
    assert.equal(
      ids.includes("(O)399"),
      selected.includes("AM") || selected.includes("CR"),
    );
  }
  assert.equal(counts.get(""), 0);
  assert.equal(counts.get("SVE"), 0);
  assert.equal(counts.get("MC"), 23);
  assert.equal(counts.get("AM"), 1);
  assert.equal(counts.get("CR"), 1);
});
test("plant projections preserve native links and filter required productions without mutating raw facts", () => {
  const data = loadPlants();
  const mods = allMods();
  const before = JSON.stringify(data);
  for (const selected of [[], ...mods.map((mod) => [mod]), mods]) {
    const profile = selectPlantsProfile(data, selected);
    const items = new Set(profile.items.map((item) => item.id));
    const plants = new Set(profile.plants.map((plant) => plant.id));
    for (const item of profile.items) {
      assert(item.producerIds.every((id) => plants.has(id)));
    }
    for (const plant of profile.plants) {
      assert(
        plant.production.every((rule) =>
          rule.itemIds.every((id) => items.has(id)),
        ),
      );
    }
  }
  for (const selected of [["RSV"], ["SVE"], ["MC"]]) {
    assert.equal(
      selectPlantsProfile(data, selected).plants.some(
        (plant) => plant.id === "(O)301" && plant.kind === "bush",
      ),
      selected.includes("MC"),
    );
  }
  assert.equal(JSON.stringify(data), before);
});

test("foraged flowers retain their source seasons before and after per-Mod projection", () => {
  const data = loadPlants();
  for (const mods of [[], ["SVE"], ["MC"], allMods()]) {
    const profile = selectPlantsProfile(data, mods);
    for (const [id, season] of [
      ["(O)402", "summer"],
      ["(O)418", "winter"],
    ] as const) {
      const results = queryPlants(
        profile,
        "flower",
        { ...defaultsPlantQuery, season },
        conditions,
        [],
      );
      assert(
        [...results.pinned, ...results.others].some((entry) => entry.id === id),
      );
      const item = getPlantItem(profile, id);
      assert.equal(item?.detail.kind, "forage");
      assert(
        item?.forage?.sources.every((source) =>
          source.requires.every((pack) => pack === "V" || mods.includes(pack)),
        ),
      );
    }
  }
});
test("plant searches and pins use stable native identities and independent kind queries", () => {
  const data = loadPlants();
  const profile = data.profiles.modded;
  const flower = profile.items.find((item) =>
    item.memberships.some((membership) => membership.kind === "flower"),
  );
  assert(flower);
  const query = { ...defaultsPlantQuery, search: flower.id };
  const result = queryPlants(profile, "flower", query, conditions, [flower.id]);
  assert.deepEqual(
    result.pinned.map((row) => row.id),
    [flower.id],
  );
  assert.equal(result.others.length, 0);
  assert.equal(getPlantItem(profile, flower.id)?.id, flower.id);
  const settings = normalizePlantQueries({
    flower: { search: "花", sort: "growth-asc" },
    tree: { search: "树", sort: "growth-asc" },
  });
  assert.equal(settings.flower.search, "花");
  assert.equal(settings.flower.sort, "growth-asc");
  assert.equal(settings.tree.sort, "price-desc");
  assert.equal(settings.bush.search, "");
  assert.deepEqual(Object.keys(settings), ["flower", "tree", "bush"]);
  assert.equal(isPlantViewKind("herb"), false);
  assert.throws(
    () => queryPlants(profile, "herb" as never, query, conditions, []),
    /Unknown plant view kind/,
  );
});

test("flower acquisition filters by visible native planting and forage routes", () => {
  const data = loadPlants();
  const profile = data.profiles.vanilla;
  const find = (
    flowerAcquisition: "crop" | "forage",
    season: "all" | "winter" = "all",
  ) =>
    queryPlants(
      profile,
      "flower",
      { ...defaultsPlantQuery, flowerAcquisition, season },
      conditions,
      [],
    ).others.map((entry) => entry.id);
  assert(find("crop").includes("(O)591")); // Tulip
  assert(!find("crop").includes("(O)418")); // Crocus
  assert(find("forage", "winter").includes("(O)418"));
  assert(!find("forage").includes("(O)591"));
  assert(!find("forage", "winter").includes("(O)402")); // Sweet pea

  const sources = queryPlants(
    data.profiles.modded,
    "flower",
    defaultsPlantQuery,
    conditions,
    [],
  ).others;
  assert.deepEqual(
    sources.find((entry) => entry.id === "(O)591")?.flowerSources,
    {
      crop: true,
      forage: true,
      woodyKinds: [],
    },
  );
  assert.deepEqual(
    sources.find((entry) => entry.id === "(O)Cornucopia_Jasmine")
      ?.flowerSources,
    {
      crop: false,
      forage: false,
      woodyKinds: ["fruit-tree"],
    },
  );
});

test("plant sale ranges reuse quality facts and preserve normal-price sorting", () => {
  const profile = loadPlants().profiles.vanilla;
  const tiller = {
    ...conditions,
    professions: normalizeProfessions({ farming: { level5: "1" } }),
  };
  for (const [kind, id, range, normal] of [
    ["flower", "(O)591", [33, 66], 33],
    ["tree", "(O)633", [110, 220], 110],
    ["bush", "(O)251", [55, 55], 55],
  ] as const) {
    const entry = queryPlants(
      profile,
      kind,
      defaultsPlantQuery,
      tiller,
      [],
    ).others.find((row) => row.id === id);
    assert(entry);
    assert.deepEqual(entry.qualityPriceRange, range);
    assert.deepEqual(entry.priceRange, [normal, normal]);
  }
  const tulip = getPlantItem(profile, "(O)591");
  assert(tulip?.annual);
  const normalOnly = {
    ...tulip,
    annual: {
      plantings: tulip.annual.plantings.map((planting) => ({
        ...planting,
        qualityMask: 1,
      })),
    },
  };
  const limitedProfile = {
    ...profile,
    items: profile.items.map((item) =>
      item.id === tulip.id ? normalOnly : item,
    ),
  };
  assert.deepEqual(
    queryPlants(
      limitedProfile,
      "flower",
      defaultsPlantQuery,
      tiller,
      [],
    ).others.find((row) => row.id === tulip.id)?.qualityPriceRange,
    [33, 33],
  );
  const woodyFlower = queryPlants(
    loadPlants().profiles.modded,
    "flower",
    defaultsPlantQuery,
    conditions,
    [],
  ).others.find((entry) => entry.id === "(O)Cornucopia_CorpseFlowerPetal");
  assert.deepEqual(woodyFlower?.qualityPriceRange, [240, 240]);
  const modded = loadPlants().profiles.modded;
  const flowers = queryPlants(
    modded,
    "flower",
    { ...defaultsPlantQuery, sort: "growth-asc" },
    conditions,
    [],
  );
  const growthDays = flowers.others.map(({ growth }) =>
    growth.kind === "annual"
      ? (growth.summary.days?.[0] ?? Infinity)
      : Infinity,
  );
  assert(growthDays.includes(Infinity));
  assert.deepEqual(
    growthDays,
    [...growthDays].sort((left, right) => left - right),
  );
  for (const kind of ["tree", "bush"] as const) {
    const rows = queryPlants(modded, kind, defaultsPlantQuery, conditions, []);
    const prices = rows.others.map(({ priceRange }) => priceRange?.[1] ?? -1);
    assert.deepEqual(
      prices,
      [...prices].sort((left, right) => right - left),
    );
    assert.deepEqual(
      queryPlants(
        modded,
        kind,
        { ...defaultsPlantQuery, sort: "growth-asc" },
        conditions,
        [],
      ),
      rows,
    );
  }
});

test(
  "annual plant summaries reuse the same source growth and price " +
    "facts; random trees have no fabricated days",
  () => {
    const data = loadPlants();
    type SourcePlanting = {
      id: string;
      growth: unknown;
      qualityMask: number | null;
    };
    const crops = JSON.parse(
      readFileSync(".build/mobile/inputs/current/data/crops.json", "utf8"),
    ) as {
      profiles: Record<
        string,
        {
          crops: {
            id: string;
            prices: readonly (readonly number[])[];
            plantings: SourcePlanting[];
          }[];
        }
      >;
    };
    for (const profile of Object.values(data.profiles)) {
      for (const item of profile.items) {
        if (item.annual) {
          const crop = crops.profiles[profile.profile]?.crops.find(
            (crop) => `(O)${crop.id}` === item.id,
          );
          assert(crop);
          assert.deepEqual(item.prices.none, crop.prices[0]);
          assert.deepEqual(item.prices.tiller, crop.prices[1]);
          for (const planting of item.annual.plantings) {
            const native: SourcePlanting | undefined = crop.plantings.find(
              (row) => row.id === planting.id,
            );
            assert(native);
            assert.deepEqual(planting.growth, native.growth);
            assert.equal(planting.qualityMask, native.qualityMask);
          }
          assert.deepEqual(
            selectPlantPrices(item, conditions),
            item.prices.none,
          );
        }
      }
    }
    assert(
      data.profiles.vanilla.plants
        .filter((plant) => plant.kind === "wild-tree")
        .every(
          (plant) =>
            plant.growth.days === null && plant.growth.kind === "random-stages",
        ),
    );
  },
);
test("plant boundary rejects invalid native identity, probabilities, dependencies and dangling producer links", () => {
  type MutableFixture = {
    profiles: {
      vanilla: {
        plants: {
          id: string;
          growth: { growthChance: number };
          requires: string[];
        }[];
        items: { producerIds: string[] }[];
      };
    };
  };
  for (const change of [
    (raw: MutableFixture) => {
      raw.profiles.vanilla.plants[0].id = "橡树";
    },
    (raw: MutableFixture) => {
      raw.profiles.vanilla.plants[0].growth.growthChance = 1.1;
    },
    (raw: MutableFixture) => {
      raw.profiles.vanilla.plants[0].requires = ["unrecorded-mod"];
    },
    (raw: MutableFixture) => {
      raw.profiles.vanilla.items[0].producerIds = ["(O)missing"];
    },
  ]) {
    const malformed = JSON.parse(JSON.stringify(loadPlants()));
    change(malformed);
    assert.throws(() => parseMobilePlantsData(malformed), /植物资料/);
  }
  const malformedMask = JSON.parse(JSON.stringify(loadPlants()));
  malformedMask.profiles.vanilla.items.find(
    (item: { annual?: unknown }) => item.annual,
  ).annual.plantings[0].qualityMask = 16;
  assert.throws(
    () => parseMobilePlantsData(malformedMask),
    /作物资料合同不合法：.*qualityMask/,
  );
  assert.equal(isPlantIdentity('["plant","wild-tree","1"]'), true);
  assert.equal(isPlantIdentity('["plant", "wild-tree", "1"]'), false);
  assert.equal(isPlantIdentity('["plant","名字"]'), false);
});
