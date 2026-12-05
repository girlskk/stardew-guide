import type { MobileArtisanData } from "../../../core/domains/artisan/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadArtisanData = createDeliveredLoader<MobileArtisanData>(
  "artisan",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/artisan.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
