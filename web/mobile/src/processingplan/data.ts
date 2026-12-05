import type { Profiles } from "../../../core/domains/fish/water-planning";
import type { ProcessingProfile } from "../../../core/domains/processing/planning";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadProcessingPayload = createDeliveredLoader<
  Profiles<ProcessingProfile>
>(
  "processing-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/processing-planning.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
