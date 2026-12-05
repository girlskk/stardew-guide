import type { HoneyQuery } from "../../../core/domains/artisan/honey";
import type {
  MobilePlantsData,
  MobilePlantsProfile,
  PlantQuery,
  PlantViewKind,
} from "../../../core/domains/plants/contracts";
import type {
  DeviceQuery,
  MobileDeviceData,
  MobileDeviceProfile,
} from "../../../core/domains/devices/contracts";
import { selectDeviceProfile } from "../../../core/domains/devices/content";
import type {
  MobileAnimalData,
  MobileAnimalProfile,
  AnimalQuery,
  AnimalProductQuery,
} from "../../../core/domains/animals/contracts";
import { selectAnimalProfile } from "../../../core/domains/animals/content";
import { selectPlantsProfile } from "../../../core/domains/plants/content";
import type { PlantingSettings } from "../../../core/domains/crops/contracts";
import { normalizePlantingSettings } from "../../../core/domains/crops/catalogue";
import type {
  ArtisanQuery,
  MobileArtisanData,
  MobileArtisanProfile,
} from "../../../core/domains/artisan/contracts";
import { selectArtisanProfile } from "../../../core/domains/artisan/content";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { PropsWithChildren } from "react";
import Taro from "@tarojs/taro";
import type {
  FishQuery,
  MobileFishData,
  MobileFishProfile,
} from "../../../core/domains/fish/contracts";
import type {
  CropQuery,
  MobileCropData,
  MobileCropProfile,
} from "../../../core/domains/crops/contracts";
import { selectCropProfile } from "../../../core/domains/crops/content";
import type { SeedQuery } from "../../../core/domains/crops/seed-catalogue";
import type {
  ForageQuery,
  MobileForageData,
  MobileForageProfile,
} from "../../../core/domains/forage/contracts";
import { selectForageProfile } from "../../../core/domains/forage/content";
import type {
  EquipmentQuery,
  TrinketQuery,
  MobileEquipmentData,
  MobileEquipmentProfile,
} from "../../../core/domains/equipment/contracts";
import { selectEquipmentProfile } from "../../../core/domains/equipment/content";
import {
  normalizeSelectedMods,
  selectContentProfile,
} from "../../../core/domains/fish/content";
import { loadFishData } from "./fish-data";
import { catalogueContentPacks } from "./catalogue-counts";
import {
  availablePreferences,
  availableListQueries,
  defaultListQueries,
  defaultPreferences,
  normalizePreferenceChanges,
  parsePreferences,
  preferencesSchemaVersion,
} from "./preferences";
import type { Preferences, ListQueries } from "./preferences";

import { isPlanningWayId } from "./processing-ways";

const storageKey = `stardew-mobile-preferences-v${preferencesSchemaVersion}`;
interface State {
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
  readonly artisanData: MobileArtisanData | null;
  readonly artisanLoading: boolean;
  readonly artisanError: string | null;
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
  | { type: "artisanLoaded"; data: MobileArtisanData }
  | { type: "artisanLoad" }
  | { type: "artisanError"; error: string }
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

function transition(state: State, action: Action): State {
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
    case "artisanLoad":
      return { ...state, artisanLoading: true, artisanError: null };
    case "artisanError":
      return { ...state, artisanLoading: false, artisanError: action.error };
    case "artisanLoaded":
      return {
        ...state,
        artisanData: action.data,
        artisanLoading: false,
        artisanError: null,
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
  "artisanLoaded",
  "plantsLoaded",
  "devicesLoaded",
  "animalsLoaded",
]);

/** Only authoritative data and changed Mod selections can invalidate queries. */
function reducer(state: State, action: Action): State {
  let next = transition(state, action);
  if (next === state) {
    return state;
  }
  if (next.preferences.selectedMods !== state.preferences.selectedMods) {
    const normalized = normalizeSelectedMods(
      next.preferences.selectedMods,
      catalogueContentPacks,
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
  if (
    loaded ||
    action.type === "preferences" ||
    action.type === "cookingPinsLoaded" ||
    action.type === "monsterPinsLoaded"
  ) {
    const preferences = availablePreferences(
      next.preferences,
      next.data,
      next.cropData,
      next.forageData,
      next.equipmentData,
      next.artisanData,
      next.plantsData,
      next.devicesData,
      next.animalsData,
      next.cookingPinIds,
      next.monsterPinIds,
    );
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
  return {
    ...next,
    queries: availableListQueries(
      next.queries,
      next.preferences.selectedMods,
      next.data,
      next.cropData,
      next.forageData,
      next.equipmentData,
      next.artisanData,
      next.plantsData,
      next.devicesData,
      next.animalsData,
    ),
  };
}

interface MobileContext extends State {
  readonly profile: MobileFishProfile | null;
  readonly cropProfile: MobileCropProfile | null;
  readonly forageProfile: MobileForageProfile | null;
  readonly equipmentProfile: MobileEquipmentProfile | null;
  readonly artisanProfile: MobileArtisanProfile | null;
  readonly plantsProfile: MobilePlantsProfile | null;
  readonly devicesProfile: MobileDeviceProfile | null;
  readonly animalsProfile: MobileAnimalProfile | null;
  readonly storageError: string | null;
  ensureFish(): void;
  retry(): void;
  ensureCrops(loader: () => Promise<MobileCropData>): void;
  retryCrops(): void;
  ensureForage(loader: () => Promise<MobileForageData>): void;
  retryForage(): void;
  ensureEquipment(loader: () => Promise<MobileEquipmentData>): void;
  retryEquipment(): void;
  ensureArtisan(loader: () => Promise<MobileArtisanData>): void;
  retryArtisan(): void;
  ensurePlants(loader: () => Promise<MobilePlantsData>): void;
  retryPlants(): void;
  ensureDevices(loader: () => Promise<MobileDeviceData>): void;
  retryDevices(): void;
  updateDeviceQuery(changes: Partial<DeviceQuery>): void;
  ensureAnimals(loader: () => Promise<MobileAnimalData>): void;
  retryAnimals(): void;
  updateAnimalQuery(changes: Partial<AnimalQuery>): void;
  updateAnimalProductQuery(changes: Partial<AnimalProductQuery>): void;
  updatePlantQuery(kind: PlantViewKind, changes: Partial<PlantQuery>): void;
  updatePlantingSettings(changes: Partial<PlantingSettings>): void;
  applyProcessingWaySelection(
    visibleDeviceIds: readonly string[],
    selectedDeviceIds: readonly string[],
  ): void;
  updatePreferences(changes: Partial<Preferences>): void;
  updateQuery(changes: Partial<FishQuery>): void;
  updateCropQuery(changes: Partial<CropQuery>): void;
  updateSeedQuery(changes: Partial<SeedQuery>): void;
  updateForageQuery(changes: Partial<ForageQuery>): void;
  updateEquipmentQuery(changes: Partial<EquipmentQuery>): void;
  updateTrinketQuery(changes: Partial<TrinketQuery>): void;
  updateArtisanQuery(changes: Partial<ArtisanQuery>): void;
  updateHoneyQuery(changes: Partial<HoneyQuery>): void;
  togglePin(id: string): void;
  registerCookingPins(ids: ReadonlySet<string>): void;
  registerMonsterPins(ids: ReadonlySet<string>): void;
}
const Context = createContext<MobileContext | null>(null);
const CatalogueNavigationContext = createContext<{
  readonly selectedMods: Preferences["selectedMods"];
  readonly storageError: string | null;
} | null>(null);

export function MobileProvider({ children }: PropsWithChildren) {
  const [storageError, setStorageError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [cropAttempt, setCropAttempt] = useState(0);
  const cropLoader = useRef<(() => Promise<MobileCropData>) | null>(null);
  const [forageAttempt, setForageAttempt] = useState(0);
  const forageLoader = useRef<(() => Promise<MobileForageData>) | null>(null);
  const [equipmentAttempt, setEquipmentAttempt] = useState(0);
  const equipmentLoader = useRef<(() => Promise<MobileEquipmentData>) | null>(
    null,
  );
  const [artisanAttempt, setArtisanAttempt] = useState(0);
  const artisanLoader = useRef<(() => Promise<MobileArtisanData>) | null>(null);
  const [plantsAttempt, setPlantsAttempt] = useState(0);
  const plantsLoader = useRef<(() => Promise<MobilePlantsData>) | null>(null);
  const [devicesAttempt, setDevicesAttempt] = useState(0);
  const devicesLoader = useRef<(() => Promise<MobileDeviceData>) | null>(null);
  const [animalsAttempt, setAnimalsAttempt] = useState(0);
  const animalsLoader = useRef<(() => Promise<MobileAnimalData>) | null>(null);
  const [state, dispatch] = useReducer(reducer, undefined, (): State => ({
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
    artisanData: null,
    artisanLoading: false,
    artisanError: null,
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
  }));

  // Hydrate once. A storage failure does not prevent an in-memory session.
  useEffect(() => {
    try {
      const stored: unknown = Taro.getStorageSync(storageKey);
      dispatch({ type: "preferences", changes: parsePreferences(stored) });
    } catch {
      setStorageError("无法读取本地设置，本次选择仍可正常使用。");
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!attempt) {
      return;
    }
    let active = true;
    dispatch({ type: "load" });
    void loadFishData().then(
      (data) => {
        if (active) {
          dispatch({ type: "loaded", data });
        }
      },
      (error: unknown) => {
        if (active) {
          if (process.env.TARO_ENV === "weapp") {
            console.warn("鱼类与钓点资料加载失败", error);
          }
          dispatch({
            type: "error",
            error: "资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!cropAttempt || !cropLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "cropLoad" });
    void cropLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "cropLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "cropError",
            error: "作物资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [cropAttempt]);

  useEffect(() => {
    if (!forageAttempt || !forageLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "forageLoad" });
    void forageLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "forageLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "forageError",
            error:
              "采集品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [forageAttempt]);

  useEffect(() => {
    if (!equipmentAttempt || !equipmentLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "equipmentLoad" });
    void equipmentLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "equipmentLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "equipmentError",
            error: "装备资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [equipmentAttempt]);

  useEffect(() => {
    if (!artisanAttempt || !artisanLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "artisanLoad" });
    void artisanLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "artisanLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "artisanError",
            error:
              "工匠物品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [artisanAttempt]);

  useEffect(() => {
    if (!plantsAttempt || !plantsLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "plantsLoad" });
    void plantsLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "plantsLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "plantsError",
            error: "植物资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [plantsAttempt]);
  useEffect(() => {
    if (!devicesAttempt || !devicesLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "devicesLoad" });
    void devicesLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "devicesLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "devicesError",
            error: "设备资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [devicesAttempt]);
  useEffect(() => {
    if (!animalsAttempt || !animalsLoader.current) {
      return;
    }
    let active = true;
    dispatch({ type: "animalsLoad" });
    void animalsLoader.current().then(
      (data) => {
        if (active) {
          dispatch({ type: "animalsLoaded", data });
        }
      },
      () => {
        if (active) {
          dispatch({
            type: "animalsError",
            error:
              "动物与畜产品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [animalsAttempt]);
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    try {
      Taro.setStorageSync(storageKey, {
        schemaVersion: preferencesSchemaVersion,
        ...state.preferences,
      });
      setStorageError(null);
    } catch {
      setStorageError(
        "当前选择尚未保存，关闭后可能丢失；本次会话仍可继续使用。",
      );
    }
  }, [hydrated, state.preferences]);

  const ensureFish = useCallback(() => setAttempt((value) => value || 1), []);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const ensureCrops = useCallback((loader: () => Promise<MobileCropData>) => {
    cropLoader.current = loader;
    setCropAttempt((value) => value || 1);
  }, []);
  const retryCrops = useCallback(
    () => setCropAttempt((value) => value + 1),
    [],
  );
  const ensureForage = useCallback(
    (loader: () => Promise<MobileForageData>) => {
      forageLoader.current = loader;
      setForageAttempt((value) => value || 1);
    },
    [],
  );
  const retryForage = useCallback(
    () => setForageAttempt((value) => value + 1),
    [],
  );
  const ensureEquipment = useCallback(
    (loader: () => Promise<MobileEquipmentData>) => {
      equipmentLoader.current = loader;
      setEquipmentAttempt((value) => value || 1);
    },
    [],
  );
  const retryEquipment = useCallback(
    () => setEquipmentAttempt((value) => value + 1),
    [],
  );
  const ensureArtisan = useCallback(
    (loader: () => Promise<MobileArtisanData>) => {
      artisanLoader.current = loader;
      setArtisanAttempt((value) => value || 1);
    },
    [],
  );
  const retryArtisan = useCallback(
    () => setArtisanAttempt((value) => value + 1),
    [],
  );
  const updateHoneyQuery = useCallback(
    (changes: Partial<HoneyQuery>) => dispatch({ type: "honeyQuery", changes }),
    [],
  );
  const updateArtisanQuery = useCallback(
    (changes: Partial<ArtisanQuery>) =>
      dispatch({ type: "artisanQuery", changes }),
    [],
  );
  const ensurePlants = useCallback(
    (loader: () => Promise<MobilePlantsData>) => {
      plantsLoader.current = loader;
      setPlantsAttempt((value) => value || 1);
    },
    [],
  );
  const retryPlants = useCallback(
    () => setPlantsAttempt((value) => value + 1),
    [],
  );
  const updatePlantQuery = useCallback(
    (kind: PlantViewKind, changes: Partial<PlantQuery>) =>
      dispatch({ type: "plantQuery", kind, changes }),
    [],
  );
  const ensureAnimals = useCallback(
    (loader: () => Promise<MobileAnimalData>) => {
      animalsLoader.current = loader;
      setAnimalsAttempt((value) => value || 1);
    },
    [],
  );
  const retryAnimals = useCallback(
    () => setAnimalsAttempt((value) => value + 1),
    [],
  );
  const updateAnimalQuery = useCallback(
    (changes: Partial<AnimalQuery>) =>
      dispatch({ type: "animalQuery", changes }),
    [],
  );
  const updateAnimalProductQuery = useCallback(
    (changes: Partial<AnimalProductQuery>) =>
      dispatch({ type: "animalProductQuery", changes }),
    [],
  );
  const ensureDevices = useCallback(
    (loader: () => Promise<MobileDeviceData>) => {
      devicesLoader.current = loader;
      setDevicesAttempt((value) => value || 1);
    },
    [],
  );
  const retryDevices = useCallback(
    () => setDevicesAttempt((value) => value + 1),
    [],
  );
  const updateDeviceQuery = useCallback(
    (changes: Partial<DeviceQuery>) =>
      dispatch({ type: "deviceQuery", changes }),
    [],
  );
  const updatePlantingSettings = useCallback(
    (changes: Partial<PlantingSettings>) =>
      dispatch({ type: "plantingSettings", changes }),
    [],
  );
  const applyProcessingWaySelection = useCallback(
    (
      visibleDeviceIds: readonly string[],
      selectedDeviceIds: readonly string[],
    ) => {
      const selected = new Set(selectedDeviceIds);
      const changes = Object.fromEntries(
        visibleDeviceIds
          .filter(isPlanningWayId)
          .map((id) => [id, selected.has(id)]),
      );
      dispatch({ type: "processingWays", changes });
    },
    [],
  );
  const updatePreferences = useCallback(
    (changes: Partial<Preferences>) =>
      dispatch({
        type: "preferences",
        changes: normalizePreferenceChanges(changes),
      }),
    [],
  );
  const updateQuery = useCallback(
    (changes: Partial<FishQuery>) => dispatch({ type: "query", changes }),
    [],
  );
  const updateCropQuery = useCallback(
    (changes: Partial<CropQuery>) => dispatch({ type: "cropQuery", changes }),
    [],
  );
  const updateSeedQuery = useCallback(
    (changes: Partial<SeedQuery>) => dispatch({ type: "seedQuery", changes }),
    [],
  );
  const togglePin = useCallback(
    (id: string) => dispatch({ type: "pin", id }),
    [],
  );
  const registerMonsterPins = useCallback(
    (ids: ReadonlySet<string>) => dispatch({ type: "monsterPinsLoaded", ids }),
    [],
  );
  const registerCookingPins = useCallback(
    (ids: ReadonlySet<string>) => dispatch({ type: "cookingPinsLoaded", ids }),
    [],
  );
  const updateForageQuery = useCallback(
    (changes: Partial<ForageQuery>) =>
      dispatch({ type: "forageQuery", changes }),
    [],
  );
  const updateEquipmentQuery = useCallback(
    (changes: Partial<EquipmentQuery>) =>
      dispatch({ type: "equipmentQuery", changes }),
    [],
  );
  const updateTrinketQuery = useCallback(
    (changes: Partial<TrinketQuery>) =>
      dispatch({ type: "trinketQuery", changes }),
    [],
  );
  const profile = useMemo(
    () =>
      state.data
        ? selectContentProfile(state.data, state.preferences.selectedMods)
        : null,
    [state.data, state.preferences.selectedMods],
  );
  const cropProfile = useMemo(
    () =>
      state.cropData
        ? selectCropProfile(state.cropData, state.preferences.selectedMods)
        : null,
    [state.cropData, state.preferences.selectedMods],
  );
  const forageProfile = useMemo(
    () =>
      state.forageData
        ? selectForageProfile(state.forageData, state.preferences.selectedMods)
        : null,
    [state.forageData, state.preferences.selectedMods],
  );
  const equipmentProfile = useMemo(
    () =>
      state.equipmentData
        ? selectEquipmentProfile(
            state.equipmentData,
            state.preferences.selectedMods,
          )
        : null,
    [state.equipmentData, state.preferences.selectedMods],
  );
  const artisanProfile = useMemo(
    () =>
      state.artisanData
        ? selectArtisanProfile(
            state.artisanData,
            state.preferences.selectedMods,
          )
        : null,
    [state.artisanData, state.preferences.selectedMods],
  );
  const plantsProfile = useMemo(
    () =>
      state.plantsData
        ? selectPlantsProfile(state.plantsData, state.preferences.selectedMods)
        : null,
    [state.plantsData, state.preferences.selectedMods],
  );
  const devicesProfile = useMemo(
    () =>
      state.devicesData
        ? selectDeviceProfile(state.devicesData, state.preferences.selectedMods)
        : null,
    [state.devicesData, state.preferences.selectedMods],
  );
  const animalsProfile = useMemo(
    () =>
      state.animalsData
        ? selectAnimalProfile(state.animalsData, state.preferences.selectedMods)
        : null,
    [state.animalsData, state.preferences.selectedMods],
  );
  const value = useMemo(
    () => ({
      ...state,
      profile,
      cropProfile,
      forageProfile,
      equipmentProfile,
      artisanProfile,
      plantsProfile,
      devicesProfile,
      animalsProfile,
      storageError,
      ensureFish,
      retry,
      ensureCrops,
      retryCrops,
      ensureForage,
      retryForage,
      ensureEquipment,
      retryEquipment,
      ensureArtisan,
      retryArtisan,
      ensurePlants,
      retryPlants,
      ensureDevices,
      retryDevices,
      updateDeviceQuery,
      ensureAnimals,
      retryAnimals,
      updateAnimalQuery,
      updateAnimalProductQuery,
      updatePlantQuery,
      updatePlantingSettings,
      applyProcessingWaySelection,
      updateArtisanQuery,
      updateHoneyQuery,
      updatePreferences,
      updateQuery,
      updateCropQuery,
      updateSeedQuery,
      updateForageQuery,
      updateEquipmentQuery,
      updateTrinketQuery,
      togglePin,
      registerCookingPins,
      registerMonsterPins,
    }),
    [
      state,
      profile,
      cropProfile,
      forageProfile,
      equipmentProfile,
      artisanProfile,
      plantsProfile,
      devicesProfile,
      animalsProfile,
      storageError,
      ensureFish,
      retry,
      ensureCrops,
      retryCrops,
      ensureForage,
      retryForage,
      ensureEquipment,
      retryEquipment,
      ensureArtisan,
      retryArtisan,
      ensurePlants,
      retryPlants,
      ensureDevices,
      retryDevices,
      updateDeviceQuery,
      ensureAnimals,
      retryAnimals,
      updateAnimalQuery,
      updateAnimalProductQuery,
      updatePlantQuery,
      updatePlantingSettings,
      applyProcessingWaySelection,
      updateArtisanQuery,
      updateHoneyQuery,
      updatePreferences,
      updateQuery,
      updateCropQuery,
      updateSeedQuery,
      updateForageQuery,
      updateEquipmentQuery,
      updateTrinketQuery,
      togglePin,
      registerCookingPins,
      registerMonsterPins,
    ],
  );
  const selectedMods = state.preferences.selectedMods;
  const navigation = useMemo(
    () => ({ selectedMods, storageError }),
    [selectedMods, storageError],
  );
  return (
    <Context.Provider value={value}>
      <CatalogueNavigationContext.Provider value={navigation}>
        {children}
      </CatalogueNavigationContext.Provider>
    </Context.Provider>
  );
}

export function useMobile(): MobileContext {
  const context = useContext(Context);
  if (!context) {
    throw new Error("MobileProvider is required");
  }
  return context;
}

export function useCatalogueNavigation() {
  const context = useContext(CatalogueNavigationContext);
  if (!context) {
    throw new Error("MobileProvider is required");
  }
  return context;
}

export function useFishCatalogue(): MobileContext {
  const context = useMobile();
  const { ensureFish } = context;
  useEffect(() => {
    ensureFish();
  }, [ensureFish]);
  return context;
}
