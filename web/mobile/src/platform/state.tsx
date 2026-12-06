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
import type { ArtisanQuery } from "../../../core/domains/artisan/contracts";
import type { ArtisanListData } from "../../../core/domains/artisan/list-data";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import type { FishQuery } from "../../../core/domains/fish/contracts";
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
import { loadFishData } from "./fish-data";
import { catalogueContentPacks } from "./catalogue-counts";
import type { CatalogueProfiles } from "./catalogue-profiles";
import {
  createCatalogueState,
  reduceCatalogueState,
  type CatalogueState,
} from "./catalogue-state";
import { normalizePreferenceChanges, type Preferences } from "./preferences";
import { isPlanningWayId } from "../features/planning/processing-ways";
import { observeCatalogueLoad } from "./catalogue-load";
import {
  loadStoredPreferences,
  saveStoredPreferences,
} from "./preference-storage";

interface MobileContext
  extends Omit<CatalogueState, "profiles">, CatalogueProfiles {
  readonly storageError: string | null;
  ensureFish(): void;
  retry(): void;
  ensureCrops(loader: () => Promise<MobileCropData>): void;
  retryCrops(): void;
  ensureForage(loader: () => Promise<MobileForageData>): void;
  retryForage(): void;
  ensureEquipment(loader: () => Promise<MobileEquipmentData>): void;
  retryEquipment(): void;
  ensureArtisanList(loader: () => Promise<ArtisanListData<"artisan">>): void;
  retryArtisanList(): void;
  ensureHoneyList(loader: () => Promise<ArtisanListData<"honey">>): void;
  retryHoneyList(): void;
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
const PreferencesContext = createContext<Preferences | null>(null);
const CatalogueNavigationContext = createContext<{
  readonly selectedMods: Preferences["selectedMods"];
  readonly storageError: string | null;
} | null>(null);
const reduceState = (
  state: CatalogueState,
  action: Parameters<typeof reduceCatalogueState>[1],
) => reduceCatalogueState(state, action, catalogueContentPacks);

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
  const [artisanListAttempt, setArtisanListAttempt] = useState(0);
  const artisanListLoader = useRef<
    (() => Promise<ArtisanListData<"artisan">>) | null
  >(null);
  const [honeyListAttempt, setHoneyListAttempt] = useState(0);
  const honeyListLoader = useRef<
    (() => Promise<ArtisanListData<"honey">>) | null
  >(null);
  const [plantsAttempt, setPlantsAttempt] = useState(0);
  const plantsLoader = useRef<(() => Promise<MobilePlantsData>) | null>(null);
  const [devicesAttempt, setDevicesAttempt] = useState(0);
  const devicesLoader = useRef<(() => Promise<MobileDeviceData>) | null>(null);
  const [animalsAttempt, setAnimalsAttempt] = useState(0);
  const animalsLoader = useRef<(() => Promise<MobileAnimalData>) | null>(null);
  const [state, dispatch] = useReducer(
    reduceState,
    undefined,
    createCatalogueState,
  );

  // 只恢复一次已保存的状态。存储失败时仍可在内存中使用当前会话。
  useEffect(() => {
    try {
      dispatch({ type: "preferences", changes: loadStoredPreferences() });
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
    return observeCatalogueLoad(
      loadFishData,
      () => dispatch({ type: "load" }),
      (data) => dispatch({ type: "loaded", data }),
      (error) => {
        if (process.env.TARO_ENV === "weapp") {
          console.warn("鱼类与钓点资料加载失败", error);
        }
        dispatch({
          type: "error",
          error: "资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [attempt]);

  useEffect(() => {
    const load = cropLoader.current;
    if (!cropAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "cropLoad" }),
      (data) => dispatch({ type: "cropLoaded", data }),
      () => {
        dispatch({
          type: "cropError",
          error: "作物资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [cropAttempt]);

  useEffect(() => {
    const load = forageLoader.current;
    if (!forageAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "forageLoad" }),
      (data) => dispatch({ type: "forageLoaded", data }),
      () => {
        dispatch({
          type: "forageError",
          error: "采集品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [forageAttempt]);

  useEffect(() => {
    const load = equipmentLoader.current;
    if (!equipmentAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "equipmentLoad" }),
      (data) => dispatch({ type: "equipmentLoaded", data }),
      () => {
        dispatch({
          type: "equipmentError",
          error: "装备资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [equipmentAttempt]);

  useEffect(() => {
    const load = artisanListLoader.current;
    if (!artisanListAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "artisanListLoad" }),
      (data) => dispatch({ type: "artisanListLoaded", data }),
      () => {
        dispatch({
          type: "artisanListError",
          error:
            "工匠物品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [artisanListAttempt]);

  useEffect(() => {
    const load = honeyListLoader.current;
    if (!honeyListAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "honeyListLoad" }),
      (data) => dispatch({ type: "honeyListLoaded", data }),
      () => {
        dispatch({
          type: "honeyListError",
          error: "花蜜资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [honeyListAttempt]);

  useEffect(() => {
    const load = plantsLoader.current;
    if (!plantsAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "plantsLoad" }),
      (data) => dispatch({ type: "plantsLoaded", data }),
      () => {
        dispatch({
          type: "plantsError",
          error: "植物资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [plantsAttempt]);

  useEffect(() => {
    const load = devicesLoader.current;
    if (!devicesAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "devicesLoad" }),
      (data) => dispatch({ type: "devicesLoaded", data }),
      () => {
        dispatch({
          type: "devicesError",
          error: "设备资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [devicesAttempt]);

  useEffect(() => {
    const load = animalsLoader.current;
    if (!animalsAttempt || !load) {
      return;
    }
    return observeCatalogueLoad(
      load,
      () => dispatch({ type: "animalsLoad" }),
      (data) => dispatch({ type: "animalsLoaded", data }),
      () => {
        dispatch({
          type: "animalsError",
          error:
            "动物与畜产品资料加载失败，请重试；若仍失败，请刷新或更新当前版本。",
        });
      },
    );
  }, [animalsAttempt]);
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    try {
      saveStoredPreferences(state.preferences);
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
  const ensureArtisanList = useCallback(
    (loader: () => Promise<ArtisanListData<"artisan">>) => {
      artisanListLoader.current = loader;
      setArtisanListAttempt((value) => value || 1);
    },
    [],
  );
  const retryArtisanList = useCallback(
    () => setArtisanListAttempt((value) => value + 1),
    [],
  );
  const ensureHoneyList = useCallback(
    (loader: () => Promise<ArtisanListData<"honey">>) => {
      honeyListLoader.current = loader;
      setHoneyListAttempt((value) => value || 1);
    },
    [],
  );
  const retryHoneyList = useCallback(
    () => setHoneyListAttempt((value) => value + 1),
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
  const value = useMemo(
    () => ({
      ...state,
      ...state.profiles,
      storageError,
      ensureFish,
      retry,
      ensureCrops,
      retryCrops,
      ensureForage,
      retryForage,
      ensureEquipment,
      retryEquipment,
      ensureArtisanList,
      retryArtisanList,
      ensureHoneyList,
      retryHoneyList,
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
      storageError,
      ensureFish,
      retry,
      ensureCrops,
      retryCrops,
      ensureForage,
      retryForage,
      ensureEquipment,
      retryEquipment,
      ensureArtisanList,
      retryArtisanList,
      ensureHoneyList,
      retryHoneyList,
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
        <PreferencesContext.Provider value={state.preferences}>
          {children}
        </PreferencesContext.Provider>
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

export function useMobilePreferences(): Preferences {
  const preferences = useContext(PreferencesContext);
  if (!preferences) {
    throw new Error("MobileProvider is required");
  }
  return preferences;
}
