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
  deviceMatchesUnlock,
  normalizeDeviceQuery,
  isDeviceIdentity,
} from "../../../core/domains/devices/catalogue";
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
import { isMonsterIdentity } from "../../../core/domains/monsters/identity";
import {
  isPlantIdentity,
  normalizePlantQueries,
  plantViewKinds,
} from "../../../core/domains/plants/catalogue";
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
import { selectAnimalProfile } from "../../../core/domains/animals/content";
import { selectDeviceProfile } from "../../../core/domains/devices/content";
import { selectEquipmentProfile } from "../../../core/domains/equipment/content";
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
import {
  defaultsTrinketQuery,
  normalizeTrinketQuery,
} from "../../../core/domains/equipment/trinkets";
import { normalizeProfessions } from "../../../core/domains/professions/catalogue";
import type { ProfessionSelections } from "../../../core/domains/professions/catalogue";
import { selectContentProfile } from "../../../core/domains/fish/content";

import {
  normalizeAssumptions,
  normalizeFishingEvents,
  type FishingEvents,
  type PlanningAssumptions,
} from "./planning-conditions";

import { isPlanningWayId } from "./processing-ways";

export const preferencesSchemaVersion = 19;

/** Only user-wide choices are persisted; list queries live in the provider session. */
export interface Preferences {
  readonly selectedMods: readonly string[];
  readonly pinnedIds: readonly string[];
  readonly professions: ProfessionSelections;
  readonly rivera: boolean;
  readonly bearKnowledge: boolean;
  readonly artifactBook: boolean;
  readonly artisanEvents: ArtisanEvents;
  readonly plantingSettings: PlantingSettings;
  readonly processingWaySelections: Readonly<Record<string, boolean>>;
  readonly dryingRackIndoors: boolean;
  readonly assumptions: PlanningAssumptions;
  readonly goldenCracker: boolean;
  readonly fishingEvents: FishingEvents;
}

export interface ListQueries {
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
    artisanEvents: normalizeArtisanEvents(undefined),
    plantingSettings: normalizePlantingSettings(undefined),
    processingWaySelections: {},
    dryingRackIndoors: false,
    assumptions: normalizeAssumptions(undefined),
    goldenCracker: false,
    fishingEvents: normalizeFishingEvents(undefined),
  };
}

export function defaultListQueries(): ListQueries {
  return {
    query: { ...defaultsFishQuery },
    cropQuery: { ...defaultsCropQuery },
    seedQuery: { ...defaultsSeedQuery },
    forageQuery: { ...defaultsForageQuery },
    equipmentQuery: { ...defaultsEquipmentQuery, kind: "all" },
    trinketQuery: { ...defaultsTrinketQuery },
    artisanQuery: { ...defaultsArtisanQuery },
    honeyQuery: { ...defaultsHoneyQuery },
    deviceQuery: { ...defaultsDeviceQuery },
    animalQuery: { ...defaultsAnimalQuery },
    animalProductQuery: { ...defaultsAnimalProductQuery },
    plantQueries: normalizePlantQueries(undefined),
  };
}

/** Normalize durable user choices against loaded native identities only. */
export function availablePreferences(
  preferences: Preferences,
  data: MobileFishData | null,
  cropData: MobileCropData | null = null,
  forageData: MobileForageData | null = null,
  equipmentData: MobileEquipmentData | null = null,
  artisanData: MobileArtisanData | null = null,
  plantsData: MobilePlantsData | null = null,
  devicesData: MobileDeviceData | null = null,
  animalsData: MobileAnimalData | null = null,
  cookingPinIds: ReadonlySet<string> | null = null,
  monsterPinIds: ReadonlySet<string> | null = null,
): Preferences {
  const otherDomainsReady =
    data &&
    cropData &&
    forageData &&
    equipmentData &&
    artisanData &&
    plantsData &&
    animalsData &&
    cookingPinIds;
  const genericPins = preferences.pinnedIds.some(
    (id) =>
      !isHoneyIdentity(id) &&
      !isAnimalIdentity(id) &&
      !isDeviceIdentity(id) &&
      !isMonsterIdentity(id),
  );
  const validIds = new Set<string>();
  if (otherDomainsReady && genericPins) {
    for (const profile of Object.values(data.profiles)) {
      for (const fish of profile.fish) {
        validIds.add(`(O)${fish.id}`);
      }
    }
    for (const item of Object.values(cropData.profiles)) {
      for (const crop of item.crops) {
        validIds.add(`(O)${crop.id}`);
        for (const planting of crop.plantings) {
          validIds.add(`(O)${planting.seed.id}`);
        }
      }
    }
    for (const profile of Object.values(forageData.profiles)) {
      for (const item of profile.items) {
        validIds.add(`(O)${item.id}`);
      }
    }
    for (const profile of Object.values(equipmentData.profiles)) {
      for (const item of profile.items) {
        validIds.add(item.id);
      }
    }
    for (const profile of Object.values(artisanData.profiles)) {
      for (const item of profile.items) {
        validIds.add(item.id);
      }
    }
    for (const profile of Object.values(plantsData.profiles)) {
      for (const item of profile.items) {
        validIds.add(item.id);
      }
      for (const plant of profile.plants) {
        validIds.add(plant.id);
      }
    }
    for (const id of cookingPinIds) {
      validIds.add(id);
    }
    for (const profile of Object.values(animalsData.profiles)) {
      for (const product of profile.products) {
        validIds.add(product.id);
      }
    }
  }
  const validDeviceIds = new Set(
    devicesData && preferences.pinnedIds.some(isDeviceIdentity)
      ? Object.values(devicesData.profiles).flatMap((profile) =>
          profile.devices.map((device) => device.id),
        )
      : [],
  );
  const validAnimalIds = new Set(
    animalsData && preferences.pinnedIds.some(isAnimalIdentity)
      ? Object.values(animalsData.profiles).flatMap((profile) =>
          profile.animals.map((animal) => animalEntityId(animal.id)),
        )
      : [],
  );
  const validHoneyIds = new Set(
    artisanData && preferences.pinnedIds.some(isHoneyIdentity)
      ? Object.values(artisanData.profiles).flatMap((profile) =>
          honeyEntries(profile).map((entry) => entry.id),
        )
      : [],
  );
  // A not-yet-loaded domain cannot invalidate a native entity identity.
  const pinnedIds = preferences.pinnedIds.filter((id) =>
    isHoneyIdentity(id)
      ? !artisanData || validHoneyIds.has(id)
      : isAnimalIdentity(id)
        ? !animalsData || validAnimalIds.has(id)
        : isDeviceIdentity(id)
          ? !devicesData || validDeviceIds.has(id)
          : isMonsterIdentity(id)
            ? !monsterPinIds || monsterPinIds.has(id)
            : !otherDomainsReady || validIds.has(id),
  );
  return pinnedIds.length === preferences.pinnedIds.length
    ? preferences
    : { ...preferences, pinnedIds };
}

/** Keep the current visible list legal when its source data or Mod selection changes. */
export function availableListQueries(
  queries: ListQueries,
  selectedMods: readonly string[],
  data: MobileFishData | null,
  cropData: MobileCropData | null = null,
  forageData: MobileForageData | null = null,
  equipmentData: MobileEquipmentData | null = null,
  artisanData: MobileArtisanData | null = null,
  plantsData: MobilePlantsData | null = null,
  devicesData: MobileDeviceData | null = null,
  animalsData: MobileAnimalData | null = null,
): ListQueries {
  type Packs = { readonly contentPacks: readonly { readonly id: string }[] };
  const source = (
    id: string,
    domain: { profiles: { vanilla: Packs; modded: Packs } } | null,
  ) => {
    if (id === "all" || !domain) {
      return id;
    }
    const { vanilla, modded } = domain.profiles;
    const active = modded.contentPacks.some(
      (pack) => pack.id !== "V" && selectedMods.includes(pack.id),
    );
    const available = active
      ? (id === "V" || selectedMods.includes(id)) &&
        modded.contentPacks.some((pack) => pack.id === id)
      : vanilla.contentPacks.some((pack) => pack.id === id);
    return available ? id : "all";
  };
  const query = normalizeFishQuery(queries.query);
  const fish =
    query.siteId !== "all" && data
      ? selectContentProfile(data, selectedMods)
      : null;
  const cropQuery = normalizeCropQuery(queries.cropQuery);
  const seedQuery = normalizeSeedQuery(queries.seedQuery);
  const forageQuery = normalizeForageQuery(queries.forageQuery);
  const forage =
    forageQuery.locationId !== "all" && forageData
      ? selectForageProfile(forageData, selectedMods)
      : null;
  const equipmentQuery = normalizeEquipmentQuery(queries.equipmentQuery);
  const trinketQuery = normalizeTrinketQuery(queries.trinketQuery);
  const artisanQuery = normalizeArtisanQuery(queries.artisanQuery);
  const artisan =
    artisanQuery.deviceId !== "all" && artisanData
      ? selectArtisanProfile(artisanData, selectedMods)
      : null;
  const honeyQuery = normalizeHoneyQuery(queries.honeyQuery);
  const deviceQuery = normalizeDeviceQuery(queries.deviceQuery);
  const animalQuery = normalizeAnimalQuery(queries.animalQuery);
  const animalProductQuery = normalizeAnimalProductQuery(
    queries.animalProductQuery,
  );
  const plantQueries = normalizePlantQueries(queries.plantQueries);
  const animalScope = animalsData
    ? selectAnimalProfile(animalsData, selectedMods)
    : null;
  const deviceScope = devicesData
    ? selectDeviceProfile(devicesData, selectedMods)
    : null;
  const equipmentScope = equipmentData
    ? selectEquipmentProfile(equipmentData, selectedMods)
    : null;
  return {
    query: {
      ...query,
      contentPack: source(query.contentPack, data),
      siteId:
        fish && !fish.sites.some((site) => site.id === query.siteId)
          ? "all"
          : query.siteId,
    },
    cropQuery: {
      ...cropQuery,
      contentPack: source(cropQuery.contentPack, cropData),
    },
    seedQuery: {
      ...seedQuery,
      contentPack: source(seedQuery.contentPack, cropData),
    },
    forageQuery: {
      ...forageQuery,
      locationId:
        forage &&
        !forage.items.some((item) =>
          item.sources.some(
            (rule) => rule.locationId === forageQuery.locationId,
          ),
        )
          ? "all"
          : forageQuery.locationId,
      contentPack: source(forageQuery.contentPack, forageData),
    },
    equipmentQuery: {
      ...equipmentQuery,
      contentPack: source(equipmentQuery.contentPack, equipmentData),
    },
    trinketQuery: {
      ...trinketQuery,
      contentPack: source(trinketQuery.contentPack, equipmentData),
      reforge:
        equipmentScope &&
        trinketQuery.reforge !== "all" &&
        !equipmentScope.items.some(
          (item) =>
            item.kind === "trinket" &&
            item.trinket?.reforge.status === trinketQuery.reforge,
        )
          ? "all"
          : trinketQuery.reforge,
    },
    artisanQuery: {
      ...artisanQuery,
      contentPack: source(artisanQuery.contentPack, artisanData),
      deviceId:
        artisan &&
        !artisanDevices(artisan).some(
          (device) => device.id === artisanQuery.deviceId,
        )
          ? "all"
          : artisanQuery.deviceId,
    },
    honeyQuery: {
      ...honeyQuery,
      contentPack: source(honeyQuery.contentPack, artisanData),
    },
    deviceQuery: {
      ...deviceQuery,
      contentPack: source(deviceQuery.contentPack, devicesData),
      unlock:
        deviceScope &&
        deviceQuery.unlock !== "all" &&
        !deviceScope.devices.some((device) =>
          deviceMatchesUnlock(device, deviceQuery.unlock),
        )
          ? "all"
          : deviceQuery.unlock,
    },
    animalQuery: {
      ...animalQuery,
      contentPack: source(animalQuery.contentPack, animalsData),
      housingId:
        animalScope &&
        !animalScope.animals.some(
          (animal) => animal.housing.id === animalQuery.housingId,
        )
          ? "all"
          : animalQuery.housingId,
    },
    animalProductQuery: {
      ...animalProductQuery,
      contentPack: source(animalProductQuery.contentPack, animalsData),
      animalId:
        animalScope &&
        !animalScope.products.some((product) =>
          product.animalIds.includes(animalProductQuery.animalId),
        )
          ? "all"
          : animalProductQuery.animalId,
    },
    plantQueries: Object.fromEntries(
      plantViewKinds.map((kind) => [
        kind,
        {
          ...plantQueries[kind],
          contentPack: source(plantQueries[kind].contentPack, plantsData),
        },
      ]),
    ) as unknown as Readonly<Record<PlantViewKind, PlantQuery>>,
  };
}

function parseProcessingWaySelections(
  value: unknown,
): Readonly<Record<string, boolean>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, selected]) => typeof selected === "boolean" && isPlanningWayId(id),
    ),
  );
}

export function normalizePreferenceChanges(
  changes: Partial<Preferences>,
): Partial<Preferences> {
  return {
    ...changes,
    ...(changes.assumptions && {
      assumptions: normalizeAssumptions(changes.assumptions),
    }),
    ...(changes.artisanEvents && {
      artisanEvents: normalizeArtisanEvents(changes.artisanEvents),
    }),
    ...(changes.fishingEvents && {
      fishingEvents: normalizeFishingEvents(changes.fishingEvents),
    }),
  };
}

export function parsePreferences(value: unknown): Preferences {
  const defaults = defaultPreferences();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return defaults;
  }
  const stored = value as Record<string, unknown>;
  if (stored.schemaVersion !== preferencesSchemaVersion) {
    return defaults;
  }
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
                  isHoneyIdentity(id) ||
                  isMonsterIdentity(id)),
            ),
          ),
        ]
      : [],
    professions: normalizeProfessions(stored.professions),
    rivera: stored.rivera === true,
    bearKnowledge: stored.bearKnowledge === true,
    artifactBook: stored.artifactBook === true,
    artisanEvents: normalizeArtisanEvents(stored.artisanEvents),
    plantingSettings: normalizePlantingSettings(stored.plantingSettings),
    processingWaySelections: parseProcessingWaySelections(
      stored.processingWaySelections,
    ),
    dryingRackIndoors: stored.dryingRackIndoors === true,
    assumptions: normalizeAssumptions(stored.assumptions),
    goldenCracker: stored.goldenCracker === true,
    fishingEvents: normalizeFishingEvents(stored.fishingEvents),
  };
}
