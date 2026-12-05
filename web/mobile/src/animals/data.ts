import type { MobileAnimalData } from "../../../core/domains/animals/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadAnimalsData = createDeliveredLoader<MobileAnimalData>(
  "animals",
  process.env.TARO_ENV === "weapp"
    ? () => import("@mobile-data/animals.json").then((module) => module.default)
    : undefined,
);
