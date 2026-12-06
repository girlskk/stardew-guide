import type {
  Device,
  Payload,
} from "../../../core/domains/crops/planning-contracts";
import type { Preferences } from "../platform/preferences";
import { usePlanningData } from "../platform/planning-data";
import { createDeliveredLoader } from "../platform/delivered-data";
import { isPlanningWaySelected } from "../features/planning/processing-ways";

export function selectedPlantingDevices(
  devices: readonly Device[],
  selections: Preferences["processingWaySelections"],
): string[] {
  return devices
    .filter(
      (device) =>
        device.id !== "raw" &&
        isPlanningWaySelected(device.machines, selections),
    )
    .map((device) => device.id);
}

const load = createDeliveredLoader<Payload>(
  "planting-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/planting-planning.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);
export function usePlantingPlanning() {
  return usePlanningData(load);
}
