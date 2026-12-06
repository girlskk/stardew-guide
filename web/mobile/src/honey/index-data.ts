import type { ArtisanListData } from "../../../core/domains/artisan/list-data";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadHoneyIndex = createDeliveredLoader<ArtisanListData<"honey">>(
  "honey-index",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/honey-index.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
