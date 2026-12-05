import type { MobileFishData } from "../../../core/domains/fish/contracts";
import { createDeliveredLoader } from "./delivered-data";

export const loadFishData = createDeliveredLoader<MobileFishData>(
  "catalogue",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/catalogue.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
