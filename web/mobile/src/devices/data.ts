import type { MobileDeviceData } from "../../../core/domains/devices/contracts";
import { createDeliveredLoader } from "../platform/delivered-data";

export const loadDevicesData = createDeliveredLoader<MobileDeviceData>(
  "devices",
  process.env.TARO_ENV === "weapp"
    ? () => import("@mobile-data/devices.json").then((module) => module.default)
    : undefined,
);
