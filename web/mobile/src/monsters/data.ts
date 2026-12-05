import { useEffect, useState } from "react";
import type { MonsterCatalogueView } from "../../../core/domains/monsters/catalogue";
import { createDeliveredLoader } from "../platform/delivered-data";
import { useMobile } from "../platform/state";

const load = createDeliveredLoader<MonsterCatalogueView>(
  "monsters",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/monsters.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);

type LoadedMonster = {
  readonly data: MonsterCatalogueView;
  readonly pinIds: ReadonlySet<string>;
};

let prepared: Promise<LoadedMonster> | undefined;
function loadMonsterData(): Promise<LoadedMonster> {
  prepared ??= load()
    .then((data) => ({
      data,
      pinIds: new Set(data.items.map((item) => item.id)),
    }))
    .catch((error: unknown) => {
      prepared = undefined;
      throw error;
    });
  return prepared;
}

export function useMonsterData() {
  const { registerMonsterPins } = useMobile();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: MonsterCatalogueView | null;
    loading: boolean;
    error: string | null;
  }>({ data: null, loading: true, error: null });

  useEffect(() => {
    let active = true;
    setState({ data: null, loading: true, error: null });
    void loadMonsterData().then(
      ({ data, pinIds }) => {
        if (!active) {
          return;
        }
        registerMonsterPins(pinIds);
        setState({ data, loading: false, error: null });
      },
      () => {
        if (active) {
          setState({
            data: null,
            loading: false,
            error: "无法读取怪物资料，请重试。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, registerMonsterPins]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
