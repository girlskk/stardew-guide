import type { HoneyQuery } from "../../../core/domains/artisan/honey";
import type {
  MobilePlantsData,
  PlantQuery,
  PlantViewKind,
} from "../../../core/domains/plants/contracts";
import type {
  DeviceQuery,
  MobileDeviceData,
} from "../../../core/domains/devices/contracts";
import type {
  AnimalProductQuery,
  AnimalQuery,
  MobileAnimalData,
} from "../../../core/domains/animals/contracts";
import { normalizePlantingSettings } from "../../../core/domains/crops/catalogue";
import type { ArtisanQuery } from "../../../core/domains/artisan/contracts";
import type { ArtisanListData } from "../../../core/domains/artisan/list-data";
import type {
  FishQuery,
  MobileFishData,
} from "../../../core/domains/fish/contracts";
import type {
  CropQuery,
  MobileCropData,
  PlantingSettings,
} from "../../../core/domains/crops/contracts";
import type { SeedQuery } from "../../../core/domains/crops/seed-catalogue";
import type {
  ForageQuery,
  MobileForageData,
} from "../../../core/domains/forage/contracts";
import type {
  EquipmentQuery,
  MobileEquipmentData,
  TrinketQuery,
} from "../../../core/domains/equipment/contracts";
import { normalizeSelectedMods } from "../../../core/domains/fish/content";
import { availablePreferences } from "./catalogue-pins";
import {
  projectCatalogueProfiles,
  type CatalogueProfiles,
} from "./catalogue-profiles";
import {
  availableListQueries,
  defaultListQueries,
  type ListQueries,
} from "./catalogue-queries";
import { defaultPreferences, type Preferences } from "./preferences";

export interface CatalogueState {
  readonly profiles: CatalogueProfiles;
  readonly preferences: Preferences;
  readonly queries: ListQueries;
  readonly data: MobileFishData | null;
  readonly error: string | null;
  readonly loading: boolean;
  readonly cropData: MobileCropData | null;
  readonly cropLoading: boolean;
  readonly cropError: string | null;
  readonly forageData: MobileForageData | null;
  readonly forageLoading: boolean;
  readonly forageError: string | null;
  readonly equipmentData: MobileEquipmentData | null;
  readonly equipmentLoading: boolean;
  readonly equipmentError: string | null;
  readonly artisanListData: ArtisanListData<"artisan"> | null;
  readonly artisanListLoading: boolean;
  readonly artisanListError: string | null;
  readonly honeyListData: ArtisanListData<"honey"> | null;
  readonly honeyListLoading: boolean;
  readonly honeyListError: string | null;
  readonly plantsData: MobilePlantsData | null;
  readonly plantsLoading: boolean;
  readonly plantsError: string | null;
  readonly devicesData: MobileDeviceData | null;
  readonly devicesLoading: boolean;
  readonly devicesError: string | null;
  readonly animalsData: MobileAnimalData | null;
  readonly animalsLoading: boolean;
  readonly animalsError: string | null;
  readonly cookingPinIds: ReadonlySet<string> | null;
  readonly monsterPinIds: ReadonlySet<string> | null;
}
type Action =
  | { type: "loaded"; data: MobileFishData }
  | { type: "load" }
  | { type: "error"; error: string }
  | { type: "preferences"; changes: Partial<Preferences> }
  | { type: "query"; changes: Partial<FishQuery> }
  | { type: "cropQuery"; changes: Partial<CropQuery> }
  | { type: "seedQuery"; changes: Partial<SeedQuery> }
  | { type: "cropLoaded"; data: MobileCropData }
  | { type: "cropLoad" }
  | { type: "cropError"; error: string }
  | { type: "forageQuery"; changes: Partial<ForageQuery> }
  | { type: "forageLoaded"; data: MobileForageData }
  | { type: "forageLoad" }
  | { type: "forageError"; error: string }
  | { type: "equipmentQuery"; changes: Partial<EquipmentQuery> }
  | { type: "trinketQuery"; changes: Partial<TrinketQuery> }
  | { type: "equipmentLoaded"; data: MobileEquipmentData }
  | { type: "equipmentLoad" }
  | { type: "equipmentError"; error: string }
  | { type: "artisanQuery"; changes: Partial<ArtisanQuery> }
  | { type: "honeyQuery"; changes: Partial<HoneyQuery> }
  | { type: "artisanListLoaded"; data: ArtisanListData<"artisan"> }
  | { type: "artisanListLoad" }
  | { type: "artisanListError"; error: string }
  | { type: "honeyListLoaded"; data: ArtisanListData<"honey"> }
  | { type: "honeyListLoad" }
  | { type: "honeyListError"; error: string }
  | { type: "plantsLoaded"; data: MobilePlantsData }
  | { type: "plantsLoad" }
  | { type: "plantsError"; error: string }
  | { type: "devicesLoaded"; data: MobileDeviceData }
  | { type: "devicesLoad" }
  | { type: "devicesError"; error: string }
  | { type: "deviceQuery"; changes: Partial<DeviceQuery> }
  | { type: "animalsLoaded"; data: MobileAnimalData }
  | { type: "animalsLoad" }
  | { type: "animalsError"; error: string }
  | { type: "cookingPinsLoaded"; ids: ReadonlySet<string> }
  | { type: "monsterPinsLoaded"; ids: ReadonlySet<string> }
  | { type: "animalQuery"; changes: Partial<AnimalQuery> }
  | { type: "animalProductQuery"; changes: Partial<AnimalProductQuery> }
  | { type: "plantQuery"; kind: PlantViewKind; changes: Partial<PlantQuery> }
  | { type: "processingWays"; changes: Readonly<Record<string, boolean>> }
  | { type: "plantingSettings"; changes: Partial<PlantingSettings> }
  | { type: "pin"; id: string };

function transition(state: CatalogueState, action: Action): CatalogueState {
  switch (action.type) {
    case "loaded":
      return {
        ...state,
        data: action.data,
        loading: false,
        error: null,
      };
    case "load":
      return { ...state, loading: true, error: null };
    case "error":
      return { ...state, loading: false, error: action.error };
    case "cropLoad":
      return { ...state, cropLoading: true, cropError: null };
    case "cropError":
      return { ...state, cropLoading: false, cropError: action.error };
    case "cropLoaded":
      return {
        ...state,
        cropData: action.data,
        cropLoading: false,
        cropError: null,
      };
    case "forageLoad":
      return { ...state, forageLoading: true, forageError: null };
    case "forageError":
      return { ...state, forageLoading: false, forageError: action.error };
    case "forageLoaded":
      return {
        ...state,
        forageData: action.data,
        forageLoading: false,
        forageError: null,
      };
    case "preferences": {
      const preferences = { ...state.preferences, ...action.changes };
      return {
        ...state,
        preferences,
      };
    }
    case "query":
      return {
        ...state,
        queries: {
          ...state.queries,
          query: { ...state.queries.query, ...action.changes },
        },
      };
    case "cropQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          cropQuery: { ...state.queries.cropQuery, ...action.changes },
        },
      };
    case "seedQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          seedQuery: { ...state.queries.seedQuery, ...action.changes },
        },
      };
    case "pin": {
      const pins = new Set(state.preferences.pinnedIds);
      if (pins.has(action.id)) {
        pins.delete(action.id);
      } else {
        pins.add(action.id);
      }
      return {
        ...state,
        preferences: { ...state.preferences, pinnedIds: [...pins] },
      };
    }
    case "forageQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          forageQuery: { ...state.queries.forageQuery, ...action.changes },
        },
      };
    case "equipmentLoad":
      return { ...state, equipmentLoading: true, equipmentError: null };
    case "equipmentError":
      return {
        ...state,
        equipmentLoading: false,
        equipmentError: action.error,
      };
    case "equipmentLoaded":
      return {
        ...state,
        equipmentData: action.data,
        equipmentLoading: false,
        equipmentError: null,
      };
    case "artisanListLoad":
      return { ...state, artisanListLoading: true, artisanListError: null };
    case "artisanListError":
      return {
        ...state,
        artisanListLoading: false,
        artisanListError: action.error,
      };
    case "artisanListLoaded":
      return {
        ...state,
        artisanListData: action.data,
        artisanListLoading: false,
        artisanListError: null,
      };
    case "honeyListLoad":
      return { ...state, honeyListLoading: true, honeyListError: null };
    case "honeyListError":
      return {
        ...state,
        honeyListLoading: false,
        honeyListError: action.error,
      };
    case "honeyListLoaded":
      return {
        ...state,
        honeyListData: action.data,
        honeyListLoading: false,
        honeyListError: null,
      };
    case "plantsLoad":
      return { ...state, plantsLoading: true, plantsError: null };
    case "plantsError":
      return { ...state, plantsLoading: false, plantsError: action.error };
    case "plantsLoaded":
      return {
        ...state,
        plantsLoading: false,
        plantsError: null,
        plantsData: action.data,
      };
    case "devicesLoad":
      return { ...state, devicesLoading: true, devicesError: null };
    case "devicesError":
      return { ...state, devicesLoading: false, devicesError: action.error };
    case "devicesLoaded":
      return {
        ...state,
        devicesLoading: false,
        devicesError: null,
        devicesData: action.data,
      };
    case "animalsLoad":
      return { ...state, animalsLoading: true, animalsError: null };
    case "animalsError":
      return { ...state, animalsLoading: false, animalsError: action.error };
    case "animalsLoaded":
      return {
        ...state,
        animalsLoading: false,
        animalsError: null,
        animalsData: action.data,
      };
    case "cookingPinsLoaded":
      if (state.cookingPinIds === action.ids) {
        return state;
      }
      return {
        ...state,
        cookingPinIds: action.ids,
      };
    case "monsterPinsLoaded":
      if (state.monsterPinIds === action.ids) {
        return state;
      }
      return {
        ...state,
        monsterPinIds: action.ids,
      };
    case "animalQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          animalQuery: { ...state.queries.animalQuery, ...action.changes },
        },
      };
    case "animalProductQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          animalProductQuery: {
            ...state.queries.animalProductQuery,
            ...action.changes,
          },
        },
      };
    case "deviceQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          deviceQuery: {
            ...state.queries.deviceQuery,
            ...action.changes,
          },
        },
      };
    case "plantQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          plantQueries: {
            ...state.queries.plantQueries,
            [action.kind]: {
              ...state.queries.plantQueries[action.kind],
              ...action.changes,
            },
          },
        },
      };
    case "processingWays":
      return {
        ...state,
        preferences: {
          ...state.preferences,
          processingWaySelections: {
            ...state.preferences.processingWaySelections,
            ...action.changes,
          },
        },
      };
    case "plantingSettings":
      return {
        ...state,
        preferences: {
          ...state.preferences,
          plantingSettings: normalizePlantingSettings({
            ...state.preferences.plantingSettings,
            ...action.changes,
          }),
        },
      };
    case "honeyQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          honeyQuery: { ...state.queries.honeyQuery, ...action.changes },
        },
      };
    case "artisanQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          artisanQuery: {
            ...state.queries.artisanQuery,
            ...action.changes,
          },
        },
      };
    case "equipmentQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          equipmentQuery: {
            ...state.queries.equipmentQuery,
            ...action.changes,
          },
        },
      };
    case "trinketQuery":
      return {
        ...state,
        queries: {
          ...state.queries,
          trinketQuery: {
            ...state.queries.trinketQuery,
            ...action.changes,
          },
        },
      };
  }
}

const loadedActions = new Set<Action["type"]>([
  "loaded",
  "cropLoaded",
  "forageLoaded",
  "equipmentLoaded",
  "artisanListLoaded",
  "honeyListLoaded",
  "plantsLoaded",
  "devicesLoaded",
  "animalsLoaded",
]);

/** 只有权威数据变更或 Mod 选择变化才使查询结果失效。 */
export function reduceCatalogueState(
  state: CatalogueState,
  action: Action,
  contentPacks: Parameters<typeof normalizeSelectedMods>[1],
): CatalogueState {
  let next = transition(state, action);
  if (next === state) {
    return state;
  }
  if (next.preferences.selectedMods !== state.preferences.selectedMods) {
    const normalized = normalizeSelectedMods(
      next.preferences.selectedMods,
      contentPacks,
    );
    const prior = state.preferences.selectedMods;
    const selectedMods =
      normalized.length === prior.length &&
      normalized.every((id, index) => id === prior[index])
        ? prior
        : normalized;
    next = { ...next, preferences: { ...next.preferences, selectedMods } };
  }
  const loaded = loadedActions.has(action.type);
  const pinsChanged =
    next.preferences.pinnedIds !== state.preferences.pinnedIds;
  if (
    loaded ||
    (action.type === "preferences" && pinsChanged) ||
    action.type === "cookingPinsLoaded" ||
    action.type === "monsterPinsLoaded"
  ) {
    const preferences = availablePreferences(next.preferences, next);
    if (preferences !== next.preferences) {
      next = { ...next, preferences };
    }
  }
  if (
    !loaded &&
    next.preferences.selectedMods === state.preferences.selectedMods
  ) {
    return next;
  }
  const profiles = projectCatalogueProfiles(
    next,
    next.preferences.selectedMods,
    {
      sources: state,
      selectedMods: state.preferences.selectedMods,
      profiles: state.profiles,
    },
  );
  return {
    ...next,
    profiles,
    queries: availableListQueries(next.queries, profiles),
  };
}

export function createCatalogueState(): CatalogueState {
  return {
    profiles: projectCatalogueProfiles({}, []),
    preferences: defaultPreferences(),
    queries: defaultListQueries(),
    data: null,
    error: null,
    loading: true,
    cropData: null,
    cropLoading: false,
    cropError: null,
    forageData: null,
    forageLoading: false,
    forageError: null,
    equipmentData: null,
    equipmentLoading: false,
    equipmentError: null,
    artisanListData: null,
    artisanListLoading: false,
    artisanListError: null,
    honeyListData: null,
    honeyListLoading: false,
    honeyListError: null,
    plantsData: null,
    plantsLoading: false,
    plantsError: null,
    devicesData: null,
    devicesLoading: false,
    devicesError: null,
    animalsData: null,
    animalsLoading: false,
    animalsError: null,
    cookingPinIds: null,
    monsterPinIds: null,
  };
}
