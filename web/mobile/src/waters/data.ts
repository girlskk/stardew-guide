import type { WaterProfile } from "../../../core/domains/fish/water-planning";
import type { Profiles } from "../../../core/shared/planning-profiles";
import { createDeliveredLoader } from "../platform/delivered-data";
import { usePlanningData } from "../platform/planning-data";
const load = createDeliveredLoader<Profiles<WaterProfile>>(
  "waters-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/waters-planning.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
export const useWaters = () => usePlanningData(load);
