import type { MobileForageData } from "../../../core/domains/forage/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadForageData = createDeliveredLoader<MobileForageData>(
  "forage",
  process.env.TARO_ENV === "weapp"
    ? () => import("@mobile-data/forage.json").then((module) => module.default)
    : undefined,
);
