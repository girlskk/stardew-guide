import { readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";
import datasets from "../web/mobile/datasets.json";
import { writeArtisanDelivery } from "./mobile-artisan-data";
import { parseMobileFishData } from "../web/core/domains/fish/validation";
import { selectContentProfile } from "../web/core/domains/fish/content";
import { parseMobileCropData } from "../web/core/domains/crops/validation";
import { selectCropProfile } from "../web/core/domains/crops/content";
import {
  defaultsCropQuery,
  defaultsPlantingSettings,
  queryCrops,
} from "../web/core/domains/crops/catalogue";
import {
  defaultsSeedQuery,
  querySeeds,
} from "../web/core/domains/crops/seed-catalogue";
import { parseMobileForageData } from "../web/core/domains/forage/validation";
import { selectForageProfile } from "../web/core/domains/forage/content";
import {
  defaultsForageQuery,
  queryForage,
} from "../web/core/domains/forage/catalogue";
import { parseMobileEquipmentData } from "../web/core/domains/equipment/validation";
import { selectEquipmentProfile } from "../web/core/domains/equipment/content";
import {
  defaultsEquipmentQuery,
  queryEquipment,
} from "../web/core/domains/equipment/catalogue";
import {
  defaultsTrinketQuery,
  queryTrinkets,
} from "../web/core/domains/equipment/trinkets";
import { unpackArtisanDetail } from "../web/core/domains/artisan/detail-data";
import { parseMobileArtisanData } from "../web/core/domains/artisan/validation";
import { selectArtisanProfile } from "../web/core/domains/artisan/content";
import { honeyEntries } from "../web/core/domains/artisan/honey";
import { parseArtisanListData } from "../web/core/domains/artisan/list-data";
import { parseMobilePlantsData } from "../web/core/domains/plants/validation";
import { selectPlantsProfile } from "../web/core/domains/plants/content";
import {
  defaultsPlantQuery,
  queryPlants,
} from "../web/core/domains/plants/catalogue";
import { parseMobileDeviceData } from "../web/core/domains/devices/validation";
import { selectDeviceProfile } from "../web/core/domains/devices/content";
import { parseMobileAnimalData } from "../web/core/domains/animals/validation";
import { selectAnimalProfile } from "../web/core/domains/animals/content";
import { normalizeProfessions } from "../web/core/domains/professions/catalogue";
import {
  parseMobileCookingData,
  countCookingItems,
} from "../web/core/domains/meals/catalogue";

import {
  parseMobileMonsterData,
  countMonsters,
} from "../web/core/domains/monsters/catalogue";
import { parseMobileMonsterRewards } from "../web/core/domains/monsters/rewards";
import { parsePlantingPlanning } from "../web/core/domains/crops/planning-contracts";
import { parseWaters } from "../web/core/domains/fish/water-planning";
import { parseProcessing } from "../web/core/domains/processing/planning";
import { parseAnimalPlans } from "../web/core/domains/animals/planning-input";
import { parseMeals } from "../web/core/domains/meals/planning";
import { parseRecovery } from "../web/core/domains/meals/recovery";
import { parseComparisons } from "../web/core/domains/equipment/comparison-data";
import { parsePlanningSettings } from "../web/mobile/src/platform/processing-ways";
import type { MobileFishProfile } from "../web/core/domains/fish/contracts";
import { parseCatalogueCounts } from "../web/mobile/src/features/catalogue/counts";

const categoryIds = [
  "seeds",
  "crops",
  "flowers",
  "honey",
  "trees",
  "shrubs",
  "fish",
  "animals",
  "animal-products",
  "forage",
  "cooking",
  "artisan-goods",
  "devices",
  "sites",
  "equipment",
  "trinkets",
  "monsters",
] as const;

export interface CatalogueCountsOutput {
  readonly contentPacks: MobileFishProfile["contentPacks"];
  readonly categoryIds: readonly string[];
  readonly rows: readonly (readonly number[])[];
}

/** 比较每个消费字段，来源证据仍保存在标准 JSON 中。 */
function consumerFacts(
  canonical: { profiles: Record<string, unknown> },
  catalogue: boolean,
) {
  const profiles = Object.fromEntries(
    Object.entries(canonical.profiles).map(([id, profile]) => {
      const facts = profile as MobileFishProfile & {
        provenance: {
          capturedAt?: string;
          environmentLabel?: string;
          limitations?: string[];
        };
      };
      const provenance = { ...facts.provenance };
      delete provenance.capturedAt;
      delete provenance.environmentLabel;
      delete provenance.limitations;
      return [
        id,
        {
          ...facts,
          provenance,
          ...(catalogue && {
            sites: facts.sites.map((site) => {
              if (!site.access) {
                return site;
              }
              const access: typeof site.access & { locationId?: string } = {
                ...site.access,
              };
              delete access.locationId;
              return { ...site, access };
            }),
          }),
        },
      ];
    }),
  );
  return { ...canonical, profiles };
}

/**
 * 使用各模块打开后采用的同一组现役选择器和默认列表查询生成导航总数。
 * 浏览器只接收这些整数行。
 */
export function buildCatalogueCounts(root: string): CatalogueCountsOutput {
  const directory = path.join(root, ".build/mobile/inputs/current/data");
  const validation = new Set<keyof typeof datasets>();
  const read = (file: string) =>
    JSON.parse(readFileSync(path.join(directory, file), "utf8"));
  function verify<T>(
    name: keyof typeof datasets,
    parse: (value: unknown) => T,
  ): T {
    const expected = datasets[name];
    const canonical = read(`${name}.json`);
    const validated = parse(canonical);
    const consumer =
      name === "catalogue" || name === "cooking"
        ? consumerFacts(canonical, name === "catalogue")
        : canonical;
    if (!isDeepStrictEqual(consumer, validated)) {
      throw new Error(`Dataset is not runtime-ready: ${name}`);
    }
    if (expected.h5 === "packed" || expected.weapp === "packed") {
      const carrier = read(`${name}.packed.json`);
      if (
        Object.keys(carrier).sort().join() !== "data,encoding,jsonBytes" ||
        carrier.encoding !== "gzip-base64" ||
        !Number.isSafeInteger(carrier.jsonBytes) ||
        carrier.jsonBytes <= 0 ||
        carrier.jsonBytes > 64 * 1024 * 1024 ||
        typeof carrier.data !== "string" ||
        carrier.data.length > 64 * 1024 * 1024
      ) {
        throw new Error(`Invalid packed metadata for ${name}`);
      }
      const zipped = Buffer.from(carrier.data, "base64");
      if (zipped.toString("base64") !== carrier.data) {
        throw new Error(`Invalid packed Base64 for ${name}`);
      }
      const bytes = gunzipSync(zipped, { maxOutputLength: carrier.jsonBytes });
      if (
        bytes.length !== carrier.jsonBytes ||
        !isDeepStrictEqual(JSON.parse(bytes.toString("utf8")), canonical)
      ) {
        throw new Error(`Packed and standard facts differ for ${name}`);
      }
    }
    validation.add(name);
    return validated;
  }
  const fishData = verify("catalogue", parseMobileFishData);
  const cropData = verify("crops", parseMobileCropData);
  const forageData = verify("forage", parseMobileForageData);
  const equipmentData = verify("equipment", parseMobileEquipmentData);
  const artisanData = parseMobileArtisanData(
    unpackArtisanDetail(read("artisan.json")),
  );
  writeArtisanDelivery(directory, artisanData);
  verify("artisan-index", (value) => parseArtisanListData(value, "artisan"));
  verify("honey-index", (value) => parseArtisanListData(value, "honey"));
  const plantsData = verify("plants", parseMobilePlantsData);
  const deviceData = verify("devices", parseMobileDeviceData);
  const animalData = verify("animals", parseMobileAnimalData);
  const cookingData = verify("cooking", parseMobileCookingData);
  const monsterData = verify("monsters", parseMobileMonsterData);
  const monsterRewards = verify("monster-rewards", parseMobileMonsterRewards);
  verify("planting-planning", parsePlantingPlanning);
  verify("planning-settings", parsePlanningSettings);
  verify("waters-planning", parseWaters);
  verify("processing-planning", parseProcessing);
  verify("livestock-planning", parseAnimalPlans);
  verify("meals-planning", parseMeals);
  verify("recovery-planning", parseRecovery);
  verify("equipment-comparison", parseComparisons);
  if (validation.size !== Object.keys(datasets).length) {
    throw new Error("A delivered mobile dataset lacks a domain verifier");
  }
  for (const data of [
    cropData,
    forageData,
    equipmentData,
    artisanData,
    plantsData,
    deviceData,
    animalData,
    cookingData,
  ]) {
    for (const profile of ["vanilla", "modded"] as const) {
      const expected = fishData.profiles[profile].provenance;
      const actual = data.profiles[profile].provenance;
      if (
        actual.sourceId !== expected.sourceId ||
        actual.gameVersion !== expected.gameVersion
      ) {
        throw new Error("Catalogue counts require same-source domain facts");
      }
    }
  }
  const monsterSource = monsterData.provenance;
  const catalogueSource = fishData.profiles.modded.provenance;
  if (
    monsterSource.sourceId !== catalogueSource.sourceId ||
    monsterSource.gameVersion !== catalogueSource.gameVersion ||
    !isDeepStrictEqual(monsterSource, monsterRewards.provenance)
  ) {
    throw new Error("Catalogue counts require same-source monster facts");
  }

  const contentPacks = fishData.profiles.modded.contentPacks;
  const modIds = contentPacks
    .filter((pack) => pack.id !== "V")
    .map((pack) => pack.id);
  const professions = normalizeProfessions(undefined);
  const conditions = {
    professions,
    plantingSettings: defaultsPlantingSettings,
    bearKnowledge: false,
  };
  const rows: number[][] = [];
  for (let mask = 0; mask < 2 ** modIds.length; mask += 1) {
    const selectedMods = modIds.filter(
      (_, index) => Math.floor(mask / 2 ** index) % 2 === 1,
    );
    const fish = selectContentProfile(fishData, selectedMods);
    const crops = selectCropProfile(cropData, selectedMods);
    const forage = selectForageProfile(forageData, selectedMods);
    const equipment = selectEquipmentProfile(equipmentData, selectedMods);
    const artisan = selectArtisanProfile(artisanData, selectedMods);
    const plants = selectPlantsProfile(plantsData, selectedMods);
    const devices = selectDeviceProfile(deviceData, selectedMods);
    const animals = selectAnimalProfile(animalData, selectedMods);
    const counts: Record<(typeof categoryIds)[number], number> = {
      seeds: querySeeds(
        crops,
        defaultsSeedQuery,
        professions,
        [],
        defaultsPlantingSettings,
      ).total,
      crops: queryCrops(
        crops,
        defaultsCropQuery,
        professions,
        [],
        defaultsPlantingSettings,
      ).total,
      flowers: queryPlants(plants, "flower", defaultsPlantQuery, conditions, [])
        .total,
      honey: honeyEntries(artisan).length,
      trees: queryPlants(plants, "tree", defaultsPlantQuery, conditions, [])
        .total,
      shrubs: queryPlants(plants, "bush", defaultsPlantQuery, conditions, [])
        .total,
      fish: fish.fish.length,
      animals: animals.animals.length,
      "animal-products": animals.products.length,
      forage: queryForage(forage, defaultsForageQuery, professions, []).total,
      cooking: countCookingItems(cookingData, selectedMods),
      "artisan-goods": artisan.items.length,
      devices: devices.devices.length,
      sites: fish.sites.length,
      equipment: queryEquipment(
        equipment,
        { ...defaultsEquipmentQuery, kind: "all" },
        [],
      ).total,
      trinkets: queryTrinkets(equipment, defaultsTrinketQuery, []).total,
      monsters: countMonsters(monsterData, selectedMods),
    };
    rows.push(categoryIds.map((id) => counts[id]));
  }
  return parseCatalogueCounts({
    contentPacks,
    categoryIds,
    rows,
  });
}
