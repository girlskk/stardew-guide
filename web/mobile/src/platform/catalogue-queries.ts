import {
  defaultsHoneyQuery,
  normalizeHoneyQuery,
  type HoneyQuery,
} from "../../../core/domains/artisan/honey";
import type {
  PlantQuery,
  PlantViewKind,
} from "../../../core/domains/plants/contracts";
import type { DeviceQuery } from "../../../core/domains/devices/contracts";
import {
  defaultsDeviceQuery,
  deviceMatchesUnlock,
  normalizeDeviceQuery,
} from "../../../core/domains/devices/catalogue";
import type {
  AnimalQuery,
  AnimalProductQuery,
} from "../../../core/domains/animals/contracts";
import {
  defaultsAnimalQuery,
  normalizeAnimalQuery,
  defaultsAnimalProductQuery,
  normalizeAnimalProductQuery,
} from "../../../core/domains/animals/catalogue";
import {
  normalizePlantQueries,
  plantViewKinds,
} from "../../../core/domains/plants/catalogue";
import type { ArtisanQuery } from "../../../core/domains/artisan/contracts";
import {
  defaultsArtisanQuery,
  normalizeArtisanQuery,
} from "../../../core/domains/artisan/catalogue";
import {
  defaultsFishQuery,
  normalizeFishQuery,
} from "../../../core/domains/fish/catalogue";
import type { FishQuery } from "../../../core/domains/fish/contracts";
import type { CropQuery } from "../../../core/domains/crops/contracts";
import {
  defaultsCropQuery,
  normalizeCropQuery,
} from "../../../core/domains/crops/catalogue";
import {
  defaultsSeedQuery,
  normalizeSeedQuery,
} from "../../../core/domains/crops/seed-catalogue";
import type { SeedQuery } from "../../../core/domains/crops/seed-catalogue";
import type { ForageQuery } from "../../../core/domains/forage/contracts";
import {
  defaultsForageQuery,
  normalizeForageQuery,
} from "../../../core/domains/forage/catalogue";
import type {
  EquipmentQuery,
  TrinketQuery,
} from "../../../core/domains/equipment/contracts";
import {
  defaultsEquipmentQuery,
  normalizeEquipmentQuery,
} from "../../../core/domains/equipment/catalogue";
import {
  defaultsTrinketQuery,
  normalizeTrinketQuery,
} from "../../../core/domains/equipment/trinkets";
import type { CatalogueProfiles } from "./catalogue-profiles";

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

/** 来源数据或 Mod 选择改变时，保证当前可见列表的选项仍合法。 */
export function availableListQueries(
  queries: ListQueries,
  profiles: CatalogueProfiles,
): ListQueries {
  type Packs = { readonly contentPacks: readonly { readonly id: string }[] };
  const source = (id: string, profile: Packs | null) =>
    id === "all" ||
    !profile ||
    profile.contentPacks.some((pack) => pack.id === id)
      ? id
      : "all";
  const {
    profile: fish,
    cropProfile: crops,
    forageProfile: forage,
    equipmentProfile: equipmentScope,
    artisanListProfile: artisan,
    honeyListProfile: honey,
    plantsProfile: plants,
    devicesProfile: deviceScope,
    animalsProfile: animalScope,
  } = profiles;
  const query = normalizeFishQuery(queries.query);
  const cropQuery = normalizeCropQuery(queries.cropQuery);
  const seedQuery = normalizeSeedQuery(queries.seedQuery);
  const forageQuery = normalizeForageQuery(queries.forageQuery);
  const equipmentQuery = normalizeEquipmentQuery(queries.equipmentQuery);
  const trinketQuery = normalizeTrinketQuery(queries.trinketQuery);
  const artisanQuery = normalizeArtisanQuery(queries.artisanQuery);
  const honeyQuery = normalizeHoneyQuery(queries.honeyQuery);
  const deviceQuery = normalizeDeviceQuery(queries.deviceQuery);
  const animalQuery = normalizeAnimalQuery(queries.animalQuery);
  const animalProductQuery = normalizeAnimalProductQuery(
    queries.animalProductQuery,
  );
  const plantQueries = normalizePlantQueries(queries.plantQueries);
  return {
    query: {
      ...query,
      contentPack: source(query.contentPack, fish),
      siteId:
        fish && !fish.sites.some((site) => site.id === query.siteId)
          ? "all"
          : query.siteId,
    },
    cropQuery: {
      ...cropQuery,
      contentPack: source(cropQuery.contentPack, crops),
    },
    seedQuery: {
      ...seedQuery,
      contentPack: source(seedQuery.contentPack, crops),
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
      contentPack: source(forageQuery.contentPack, forage),
    },
    equipmentQuery: {
      ...equipmentQuery,
      contentPack: source(equipmentQuery.contentPack, equipmentScope),
    },
    trinketQuery: {
      ...trinketQuery,
      contentPack: source(trinketQuery.contentPack, equipmentScope),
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
      contentPack: source(artisanQuery.contentPack, artisan),
    },
    honeyQuery: {
      ...honeyQuery,
      contentPack: source(honeyQuery.contentPack, honey),
    },
    deviceQuery: {
      ...deviceQuery,
      contentPack: source(deviceQuery.contentPack, deviceScope),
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
      contentPack: source(animalQuery.contentPack, animalScope),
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
      contentPack: source(animalProductQuery.contentPack, animalScope),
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
          contentPack: source(plantQueries[kind].contentPack, plants),
        },
      ]),
    ) as unknown as Readonly<Record<PlantViewKind, PlantQuery>>,
  };
}
