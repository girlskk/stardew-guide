import type { MobileEquipmentData } from "../../../core/domains/equipment/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadEquipmentData = createDeliveredLoader<MobileEquipmentData>(
  "equipment",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/equipment.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
