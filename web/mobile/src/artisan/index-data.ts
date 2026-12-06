import type { ArtisanListData } from "../../../core/domains/artisan/list-data";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadArtisanIndex = createDeliveredLoader<
  ArtisanListData<"artisan">
>(
  "artisan-index",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/artisan-index.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
