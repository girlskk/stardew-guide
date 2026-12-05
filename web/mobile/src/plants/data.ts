import type { MobilePlantsData } from "../../../core/domains/plants/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadPlantsData = createDeliveredLoader<MobilePlantsData>(
  "plants",
  process.env.TARO_ENV === "weapp"
    ? () => import("@mobile-data/plants.json").then((module) => module.default)
    : undefined,
);
