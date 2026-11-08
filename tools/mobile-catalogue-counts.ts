import { readFileSync } from "node:fs";
import path from "node:path";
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
import { parseMobileArtisanData } from "../web/core/domains/artisan/validation";
import { selectArtisanProfile } from "../web/core/domains/artisan/content";
import { honeyEntries } from "../web/core/domains/artisan/honey";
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
  "artisan-goods",
  "devices",
  "sites",
  "equipment",
  "trinkets",
] as const;

export interface CatalogueCountsOutput {
  readonly schemaVersion: 1;
  readonly modIds: readonly string[];
  readonly categoryIds: readonly string[];
  readonly rows: readonly (readonly number[])[];
}

/**
 * Build navigation totals with the same current selectors and default list
 * queries as the opened modules. The browser receives only these integer rows.
 */
export function buildCatalogueCounts(root: string): CatalogueCountsOutput {
  const read = (file: string): unknown =>
    JSON.parse(
      readFileSync(path.join(root, ".build/mobile/data", file), "utf8"),
    ) as unknown;
  const fishData = parseMobileFishData(read("catalogue.json"));
  const cropData = parseMobileCropData(read("crops.json"));
  const forageData = parseMobileForageData(read("forage.json"));
  const equipmentData = parseMobileEquipmentData(read("equipment.json"));
  const artisanData = parseMobileArtisanData(read("artisan.json"));
  const plantsData = parseMobilePlantsData(read("plants.json"));
  const deviceData = parseMobileDeviceData(read("devices.json"));
  const animalData = parseMobileAnimalData(read("animals.json"));
  for (const data of [
    cropData,
    forageData,
    equipmentData,
    artisanData,
    plantsData,
    deviceData,
    animalData,
  ])
    for (const profile of ["vanilla", "modded"] as const) {
      const expected = fishData.profiles[profile].provenance;
      const actual = data.profiles[profile].provenance;
      if (
        actual.sourceId !== expected.sourceId ||
        actual.gameVersion !== expected.gameVersion
      )
        throw new Error("Catalogue counts require same-source domain facts");
    }

  const modIds = fishData.profiles.modded.contentPacks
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
      crops: queryCrops(crops, defaultsCropQuery, professions, []).total,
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
      "artisan-goods": artisan.items.length,
      devices: devices.devices.length,
      sites: fish.sites.length,
      equipment: queryEquipment(
        equipment,
        { ...defaultsEquipmentQuery, kind: "all" },
        [],
      ).total,
      trinkets: queryTrinkets(equipment, defaultsTrinketQuery, []).total,
    };
    rows.push(categoryIds.map((id) => counts[id]));
  }
  return { schemaVersion: 1, modIds, categoryIds, rows };
}
