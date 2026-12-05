import { useEffect, useState } from "react";
import type { MobileMonsterRewardsData } from "../../../core/domains/monsters/rewards";
import { createDeliveredLoader } from "../platform/delivered-data";

const loadMonsterRewards = createDeliveredLoader<MobileMonsterRewardsData>(
  "monster-rewards",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/monster-rewards.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);

export function useMonsterRewardData() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: MobileMonsterRewardsData | null;
    loading: boolean;
    error: string | null;
  }>({ data: null, loading: true, error: null });

  useEffect(() => {
    let active = true;
    setState({ data: null, loading: true, error: null });
    void loadMonsterRewards().then(
      (data) => {
        if (active) {
          setState({ data, loading: false, error: null });
        }
      },
      () => {
        if (active) {
          setState({
            data: null,
            loading: false,
            error: "无法读取通用掉落奖励，请重试。",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
