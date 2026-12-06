import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMobilePlantsData } from "../../../web/core/domains/plants/validation";
import { selectPlantsProfile } from "../../../web/core/domains/plants/content";
import {
  defaultsPlantQuery,
  isPlantIdentity,
  queryPlants,
  selectPlantPrices,
} from "../../../web/core/domains/plants/catalogue";
import type { PlantConditions } from "../../../web/core/domains/plants/contracts";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";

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
