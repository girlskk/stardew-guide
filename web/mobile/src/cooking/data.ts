import { useEffect, useMemo, useState } from "react";
import {
  selectCookingProfile,
  type MobileCookingData,
} from "../../../core/domains/meals/catalogue";
import { createDeliveredLoader } from "../platform/delivered-data";
import { useMobile } from "../platform/state";

const load = createDeliveredLoader<MobileCookingData>(
  "cooking",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/cooking.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);

type LoadedCooking = {
  readonly data: MobileCookingData;
  readonly pinIds: ReadonlySet<string>;
};

let prepared: Promise<LoadedCooking> | undefined;
function loadCookingData(): Promise<LoadedCooking> {
  prepared ??= load()
    .then((data) => ({
      data,
      pinIds: new Set(
        Object.values(data.profiles).flatMap((profile) =>
          profile.items.map((item) => item.id),
        ),
      ),
    }))
    .catch((error: unknown) => {
      prepared = undefined;
      throw error;
    });
  return prepared;
}

function useCookingData() {
  const { registerCookingPins } = useMobile();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: MobileCookingData | null;
    loading: boolean;
    error: string | null;
  }>({ data: null, loading: true, error: null });

  useEffect(() => {
    let active = true;
    setState({ data: null, loading: true, error: null });
    void loadCookingData().then(
      ({ data, pinIds }) => {
        if (!active) {
          return;
        }
        registerCookingPins(pinIds);
        setState({ data, loading: false, error: null });
      },
      () => {
        if (active) {
          setState({
            data: null,
            loading: false,
            error: "无法读取料理资料，请重试。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, registerCookingPins]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

export function useCookingCatalogue() {
  const { preferences, storageError, togglePin } = useMobile();
  const { data, loading, error, retry } = useCookingData();
  const { selectedMods, artisanEvents } = preferences;
  const profile = useMemo(
    () =>
      data
        ? selectCookingProfile(data, selectedMods, artisanEvents.susan)
        : null,
    [data, selectedMods, artisanEvents.susan],
  );
  return {
    profile,
    error,
    loading,
    retry,
    preferences,
    storageError,
    togglePin,
  };
}
