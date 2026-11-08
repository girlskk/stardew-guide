import {
  defaultsHoneyQuery,
  normalizeHoneyQuery,
  honeyEntries,
  isHoneyIdentity,
  type HoneyQuery,
} from "../../../core/domains/artisan/honey";
import type {
  MobilePlantsData,
  PlantQuery,
  PlantViewKind,
} from "../../../core/domains/plants/contracts";
import type {
  DeviceQuery,
  MobileDeviceData,
} from "../../../core/domains/devices/contracts";
import {
  defaultsDeviceQuery,
  normalizeDeviceQuery,
  isDeviceIdentity,
} from "../../../core/domains/devices/catalogue";
import { selectDeviceProfile } from "../../../core/domains/devices/content";
import type {
  MobileAnimalData,
  AnimalQuery,
  AnimalProductQuery,
} from "../../../core/domains/animals/contracts";
import {
  defaultsAnimalQuery,
  normalizeAnimalQuery,
  defaultsAnimalProductQuery,
  normalizeAnimalProductQuery,
  animalEntityId,
  isAnimalIdentity,
} from "../../../core/domains/animals/catalogue";
import { selectAnimalProfile } from "../../../core/domains/animals/content";
import {
  isPlantIdentity,
  normalizePlantQueries,
  plantViewKinds,
} from "../../../core/domains/plants/catalogue";
import { selectPlantsProfile } from "../../../core/domains/plants/content";
import type { PlantingSettings } from "../../../core/domains/crops/contracts";
import { normalizePlantingSettings } from "../../../core/domains/crops/catalogue";
import type {
  ArtisanEvents,
  ArtisanQuery,
  MobileArtisanData,
} from "../../../core/domains/artisan/contracts";
import {
  artisanDevices,
  defaultsArtisanQuery,
  normalizeArtisanQuery,
} from "../../../core/domains/artisan/catalogue";
import { normalizeArtisanEvents } from "../../../core/domains/artisan/conditions";
import { selectArtisanProfile } from "../../../core/domains/artisan/content";
import {
  defaultsFishQuery,
  normalizeFishQuery,
} from "../../../core/domains/fish/catalogue";
import type {
  FishQuery,
  MobileFishData,
} from "../../../core/domains/fish/contracts";
import type {
  CropQuery,
  MobileCropData,
} from "../../../core/domains/crops/contracts";
import {
  defaultsCropQuery,
  normalizeCropQuery,
} from "../../../core/domains/crops/catalogue";
import { selectCropProfile } from "../../../core/domains/crops/content";
import {
  defaultsSeedQuery,
  normalizeSeedQuery,
} from "../../../core/domains/crops/seed-catalogue";
import type { SeedQuery } from "../../../core/domains/crops/seed-catalogue";
import type {
  ForageQuery,
  MobileForageData,
} from "../../../core/domains/forage/contracts";
import {
  defaultsForageQuery,
  normalizeForageQuery,
} from "../../../core/domains/forage/catalogue";
import { selectForageProfile } from "../../../core/domains/forage/content";
import type {
  EquipmentQuery,
  TrinketQuery,
  MobileEquipmentData,
} from "../../../core/domains/equipment/contracts";
import {
  defaultsEquipmentQuery,
  normalizeEquipmentQuery,
} from "../../../core/domains/equipment/catalogue";
import { selectEquipmentProfile } from "../../../core/domains/equipment/content";
import {
  defaultsTrinketQuery,
  normalizeTrinketQuery,
} from "../../../core/domains/equipment/trinkets";
import { normalizeProfessions } from "../../../core/domains/professions/catalogue";
import type { ProfessionSelections } from "../../../core/domains/professions/catalogue";
import {
  normalizeSelectedMods,
  selectContentProfile,
} from "../../../core/domains/fish/content";

export const preferencesSchemaVersion = 14;

export interface Preferences {
  readonly selectedMods: readonly string[];
  readonly pinnedIds: readonly string[];
  readonly professions: ProfessionSelections;
  readonly rivera: boolean;
  readonly bearKnowledge: boolean;
  readonly artifactBook: boolean;
  readonly query: FishQuery;
  readonly cropQuery: CropQuery;
  readonly seedQuery: SeedQuery;
  readonly forageQuery: ForageQuery;
  readonly equipmentQuery: EquipmentQuery;
  readonly trinketQuery: TrinketQuery;
  readonly artisanQuery: ArtisanQuery;
  readonly honeyQuery: HoneyQuery;
  readonly deviceQuery: DeviceQuery;
  readonly animalQuery: AnimalQuery;
  readonly animalProductQuery: AnimalProductQuery;
  readonly artisanEvents: ArtisanEvents;
  readonly plantingSettings: PlantingSettings;
  readonly plantQueries: Readonly<Record<PlantViewKind, PlantQuery>>;
}

export function defaultPreferences(): Preferences {
  return {
    selectedMods: [],
    pinnedIds: [],
    professions: normalizeProfessions(undefined),
    rivera: false,
    bearKnowledge: false,
    artifactBook: false,
    query: { ...defaultsFishQuery },
    cropQuery: { ...defaultsCropQuery },
    seedQuery: { ...defaultsSeedQuery },
    forageQuery: { ...defaultsForageQuery },
    equipmentQuery: { ...defaultsEquipmentQuery },
    trinketQuery: { ...defaultsTrinketQuery },
    artisanQuery: { ...defaultsArtisanQuery },
    honeyQuery: { ...defaultsHoneyQuery },
    deviceQuery: { ...defaultsDeviceQuery },
    animalQuery: { ...defaultsAnimalQuery },
    animalProductQuery: { ...defaultsAnimalProductQuery },
    artisanEvents: normalizeArtisanEvents(undefined),
    plantingSettings: normalizePlantingSettings(undefined),
    plantQueries: normalizePlantQueries(undefined),
  };
}

/** Drop impossible current filters atomically when the environment changes. */
export function availablePreferences(
  preferences: Preferences,
  data: MobileFishData,
  cropData: MobileCropData | null = null,
  forageData: MobileForageData | null = null,
  equipmentData: MobileEquipmentData | null = null,
  artisanData: MobileArtisanData | null = null,
  plantsData: MobilePlantsData | null = null,
  devicesData: MobileDeviceData | null = null,
  animalsData: MobileAnimalData | null = null,
): Preferences {
  const normalizedMods = normalizeSelectedMods(preferences.selectedMods, data);
  const selectedMods =
    normalizedMods.length === preferences.selectedMods.length &&
    normalizedMods.every((id, index) => id === preferences.selectedMods[index])
      ? preferences.selectedMods
      : normalizedMods;
  const profile = selectContentProfile(data, selectedMods);
  const { query } = preferences;
  const validIds = new Set(
    Object.values(data.profiles).flatMap((item) =>
      item.fish.map((fish) => `(O)${fish.id}`),
    ),
  );
  if (cropData)
    for (const item of Object.values(cropData.profiles))
      for (const crop of item.crops) {
        validIds.add(`(O)${crop.id}`);
        for (const planting of crop.plantings)
          validIds.add(`(O)${planting.seed.id}`);
      }
  if (forageData)
    for (const profile of Object.values(forageData.profiles))
      for (const item of profile.items) validIds.add(`(O)${item.id}`);
  if (equipmentData)
    for (const profile of Object.values(equipmentData.profiles))
      for (const item of profile.items) validIds.add(item.id);
  if (artisanData)
    for (const profile of Object.values(artisanData.profiles))
      for (const item of profile.items) validIds.add(item.id);
  if (plantsData)
    for (const profile of Object.values(plantsData.profiles)) {
      for (const item of profile.items) validIds.add(item.id);
      for (const plant of profile.plants) validIds.add(plant.id);
    }
  const plantsProfile = plantsData
    ? selectPlantsProfile(plantsData, selectedMods)
    : null;
  const plantQueries = normalizePlantQueries(preferences.plantQueries);
  const currentPlantQueries = Object.fromEntries(
    plantViewKinds.map((kind) => [
      kind,
      {
        ...plantQueries[kind],
        contentPack:
          plantsProfile &&
          !plantsProfile.contentPacks.some(
            (pack) => pack.id === plantQueries[kind].contentPack,
          )
            ? "all"
            : plantQueries[kind].contentPack,
      },
    ]),
  ) as unknown as Readonly<Record<PlantViewKind, PlantQuery>>;
  const artisanProfile = artisanData
    ? selectArtisanProfile(artisanData, selectedMods)
    : null;
  const equipmentProfile = equipmentData
    ? selectEquipmentProfile(equipmentData, selectedMods)
    : null;
  const forageProfile = forageData
    ? selectForageProfile(forageData, selectedMods)
    : null;
  const cropProfile = cropData
    ? selectCropProfile(cropData, selectedMods)
    : null;
  const devicesProfile = devicesData
    ? selectDeviceProfile(devicesData, selectedMods)
    : null;
  const validDeviceIds = new Set(
    devicesData
      ? Object.values(devicesData.profiles).flatMap((profile) =>
          profile.devices.map((device) => device.id),
        )
      : [],
  );
  const otherDomainsReady =
    cropData &&
    forageData &&
    equipmentData &&
    artisanData &&
    plantsData &&
    animalsData;
  const animalsProfile = animalsData
    ? selectAnimalProfile(animalsData, selectedMods)
    : null;
  const validAnimalIds = new Set(
    animalsData
      ? Object.values(animalsData.profiles).flatMap((profile) =>
          profile.animals.map((animal) => animalEntityId(animal.id)),
        )
      : [],
  );
  if (animalsData)
    for (const profile of Object.values(animalsData.profiles)) {
      for (const product of profile.products) validIds.add(product.id);
    }
  const validHoneyIds = new Set(
    artisanData
      ? Object.values(artisanData.profiles).flatMap((profile) =>
          honeyEntries(profile).map((entry) => entry.id),
        )
      : [],
  );
  return {
    ...preferences,
    honeyQuery: {
      ...preferences.honeyQuery,
      contentPack:
        artisanProfile &&
        !artisanProfile.contentPacks.some(
          (pack) => pack.id === preferences.honeyQuery.contentPack,
        )
          ? "all"
          : preferences.honeyQuery.contentPack,
    },
    selectedMods,
    // A not-yet-loaded domain cannot invalidate a native entity identity.
    pinnedIds: preferences.pinnedIds.filter((id) =>
      isHoneyIdentity(id)
        ? !artisanData || validHoneyIds.has(id)
        : isAnimalIdentity(id)
          ? !animalsData || validAnimalIds.has(id)
          : isDeviceIdentity(id)
            ? !devicesData || validDeviceIds.has(id)
            : !otherDomainsReady || validIds.has(id),
    ),
    animalQuery: {
      ...preferences.animalQuery,
      contentPack:
        animalsProfile &&
        !animalsProfile.contentPacks.some(
          (pack) => pack.id === preferences.animalQuery.contentPack,
        )
          ? "all"
          : preferences.animalQuery.contentPack,
    },
    animalProductQuery: {
      ...preferences.animalProductQuery,
      contentPack:
        animalsProfile &&
        !animalsProfile.contentPacks.some(
          (pack) => pack.id === preferences.animalProductQuery.contentPack,
        )
          ? "all"
          : preferences.animalProductQuery.contentPack,
    },
    deviceQuery: {
      ...preferences.deviceQuery,
      contentPack:
        devicesProfile &&
        !devicesProfile.contentPacks.some(
          (pack) => pack.id === preferences.deviceQuery.contentPack,
        )
          ? "all"
          : preferences.deviceQuery.contentPack,
    },
    artisanEvents: normalizeArtisanEvents(preferences.artisanEvents),
    plantingSettings: normalizePlantingSettings(preferences.plantingSettings),
    plantQueries: currentPlantQueries,
    artisanQuery: {
      ...preferences.artisanQuery,
      contentPack:
        artisanProfile &&
        !artisanProfile.contentPacks.some(
          (pack) => pack.id === preferences.artisanQuery.contentPack,
        )
          ? "all"
          : preferences.artisanQuery.contentPack,
      deviceId:
        artisanProfile &&
        !artisanDevices(artisanProfile).some(
          (device) => device.id === preferences.artisanQuery.deviceId,
        )
          ? "all"
          : preferences.artisanQuery.deviceId,
    },
    equipmentQuery: {
      ...preferences.equipmentQuery,
      contentPack:
        equipmentProfile &&
        !equipmentProfile.contentPacks.some(
          (pack) => pack.id === preferences.equipmentQuery.contentPack,
        )
          ? "all"
          : preferences.equipmentQuery.contentPack,
    },
    trinketQuery: {
      ...preferences.trinketQuery,
      contentPack:
        equipmentProfile &&
        !equipmentProfile.contentPacks.some(
          (pack) => pack.id === preferences.trinketQuery.contentPack,
        )
          ? "all"
          : preferences.trinketQuery.contentPack,
    },
    forageQuery: {
      ...preferences.forageQuery,
      contentPack:
        forageProfile &&
        !forageProfile.contentPacks.some(
          (pack) => pack.id === preferences.forageQuery.contentPack,
        )
          ? "all"
          : preferences.forageQuery.contentPack,
    },
    cropQuery: {
      ...preferences.cropQuery,
      contentPack:
        cropProfile &&
        !cropProfile.contentPacks.some(
          (pack) => pack.id === preferences.cropQuery.contentPack,
        )
          ? "all"
          : preferences.cropQuery.contentPack,
    },
    seedQuery: {
      ...preferences.seedQuery,
      contentPack:
        cropProfile &&
        !cropProfile.contentPacks.some(
          (pack) => pack.id === preferences.seedQuery.contentPack,
        )
          ? "all"
          : preferences.seedQuery.contentPack,
    },
    query: {
      ...query,
      contentPack: profile.contentPacks.some(
        (pack) => pack.id === query.contentPack,
      )
        ? query.contentPack
        : "all",
      siteId: profile.sites.some((site) => site.id === query.siteId)
        ? query.siteId
        : "all",
    },
  };
}

export function parsePreferences(value: unknown): Preferences {
  const defaults = defaultPreferences();
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return defaults;
  const stored = value as Record<string, unknown>;
  if (stored.schemaVersion !== preferencesSchemaVersion) return defaults;
  return {
    selectedMods: Array.isArray(stored.selectedMods)
      ? [
          ...new Set(
            stored.selectedMods.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        ]
      : [],
    pinnedIds: Array.isArray(stored.pinnedIds)
      ? [
          ...new Set(
            stored.pinnedIds.filter(
              (id): id is string =>
                typeof id === "string" &&
                (/^\([A-Z]+\)\S+$/.test(id) ||
                  isPlantIdentity(id) ||
                  isDeviceIdentity(id) ||
                  isAnimalIdentity(id) ||
                  isHoneyIdentity(id)),
            ),
          ),
        ]
      : [],
    professions: normalizeProfessions(stored.professions),
    rivera: stored.rivera === true,
    bearKnowledge: stored.bearKnowledge === true,
    artifactBook: stored.artifactBook === true,
    query: normalizeFishQuery(stored.query),
    cropQuery: normalizeCropQuery(stored.cropQuery),
    seedQuery: normalizeSeedQuery(stored.seedQuery),
    forageQuery: normalizeForageQuery(stored.forageQuery),
    equipmentQuery: normalizeEquipmentQuery(stored.equipmentQuery),
    trinketQuery: normalizeTrinketQuery(stored.trinketQuery),
    artisanQuery: normalizeArtisanQuery(stored.artisanQuery),
    honeyQuery: normalizeHoneyQuery(stored.honeyQuery),
    deviceQuery: normalizeDeviceQuery(stored.deviceQuery),
    animalQuery: normalizeAnimalQuery(stored.animalQuery),
    animalProductQuery: normalizeAnimalProductQuery(stored.animalProductQuery),
    artisanEvents: normalizeArtisanEvents(stored.artisanEvents),
    plantingSettings: normalizePlantingSettings(stored.plantingSettings),
    plantQueries: normalizePlantQueries(stored.plantQueries),
  };
}
