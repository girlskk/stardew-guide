import { selectAnimalProfile } from "../../../../core/domains/animals/content";
import type { MobileAnimalData } from "../../../../core/domains/animals/contracts";
import { selectArtisanProfile } from "../../../../core/domains/artisan/content";
import type { MobileArtisanData } from "../../../../core/domains/artisan/contracts";
import { honeyEntries } from "../../../../core/domains/artisan/honey";
import {
  defaultsCropQuery,
  defaultsPlantingSettings,
  queryCrops,
} from "../../../../core/domains/crops/catalogue";
import { selectCropProfile } from "../../../../core/domains/crops/content";
import type { MobileCropData } from "../../../../core/domains/crops/contracts";
import {
  defaultsSeedQuery,
  querySeeds,
} from "../../../../core/domains/crops/seed-catalogue";
import { selectDeviceProfile } from "../../../../core/domains/devices/content";
import type { MobileDeviceData } from "../../../../core/domains/devices/contracts";
import {
  defaultsEquipmentQuery,
  queryEquipment,
} from "../../../../core/domains/equipment/catalogue";
import { selectEquipmentProfile } from "../../../../core/domains/equipment/content";
import type { MobileEquipmentData } from "../../../../core/domains/equipment/contracts";
import {
  defaultsTrinketQuery,
  queryTrinkets,
} from "../../../../core/domains/equipment/trinkets";
import { selectContentProfile } from "../../../../core/domains/fish/content";
import type { MobileFishData } from "../../../../core/domains/fish/contracts";
import {
  defaultsForageQuery,
  queryForage,
} from "../../../../core/domains/forage/catalogue";
import { selectForageProfile } from "../../../../core/domains/forage/content";
import type { MobileForageData } from "../../../../core/domains/forage/contracts";
import { countCookingItems } from "../../../../core/domains/meals/catalogue";
import type { MobileCookingData } from "../../../../core/domains/meals/catalogue-data";
import { countMonsters } from "../../../../core/domains/monsters/catalogue";
import type { MonsterCatalogueView } from "../../../../core/domains/monsters/contracts";
import {
  defaultsPlantQuery,
  queryPlants,
} from "../../../../core/domains/plants/catalogue";
import { selectPlantsProfile } from "../../../../core/domains/plants/content";
import type { MobilePlantsData } from "../../../../core/domains/plants/contracts";
import { normalizeProfessions } from "../../../../core/domains/professions/catalogue";
import { countableCatalogueIds } from "./categories";
import { type CatalogueCounts, parseCatalogueCounts } from "./counts";

interface CatalogueFacts {
  readonly fish: MobileFishData;
  readonly crops: MobileCropData;
  readonly forage: MobileForageData;
  readonly equipment: MobileEquipmentData;
  readonly artisan: MobileArtisanData;
  readonly plants: MobilePlantsData;
  readonly devices: MobileDeviceData;
  readonly animals: MobileAnimalData;
  readonly cooking: MobileCookingData;
  readonly monsters: MonsterCatalogueView;
}

/** 使用图鉴列表的默认查询，预计算各 Mod 组合的首页数量。 */
export function precomputeCatalogueCounts(
  facts: CatalogueFacts,
): CatalogueCounts {
  const contentPacks = facts.fish.profiles.modded.contentPacks;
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
    const fish = selectContentProfile(facts.fish, selectedMods);
    const crops = selectCropProfile(facts.crops, selectedMods);
    const forage = selectForageProfile(facts.forage, selectedMods);
    const equipment = selectEquipmentProfile(facts.equipment, selectedMods);
    const artisan = selectArtisanProfile(facts.artisan, selectedMods);
    const plants = selectPlantsProfile(facts.plants, selectedMods);
    const devices = selectDeviceProfile(facts.devices, selectedMods);
    const animals = selectAnimalProfile(facts.animals, selectedMods);
    const counts: Record<(typeof countableCatalogueIds)[number], number> = {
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
      cooking: countCookingItems(facts.cooking, selectedMods),
      "artisan-goods": artisan.items.length,
      devices: devices.devices.length,
      sites: fish.sites.length,
      equipment: queryEquipment(
        equipment,
        { ...defaultsEquipmentQuery, kind: "all" },
        [],
      ).total,
      trinkets: queryTrinkets(equipment, defaultsTrinketQuery, []).total,
      monsters: countMonsters(facts.monsters, selectedMods),
    };
    rows.push(countableCatalogueIds.map((id) => counts[id]));
  }
  return parseCatalogueCounts({
    contentPacks,
    categoryIds: countableCatalogueIds,
    rows,
  });
}
