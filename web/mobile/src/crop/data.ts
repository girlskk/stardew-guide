import type { MobileCropData } from "../../../core/domains/crops/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadCropData = createDeliveredLoader<MobileCropData>(
  "crops",
  process.env.TARO_ENV === "weapp"
    ? () => import("@mobile-data/crops.json").then((module) => module.default)
    : undefined,
);
