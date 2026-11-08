import Taro from "@tarojs/taro";
import type { MobileDeviceData } from "../../../core/domains/devices/contracts";
import { parseMobileDeviceData } from "../../../core/domains/devices/validation";

let request: Promise<MobileDeviceData> | undefined;
export function loadDevicesData(): Promise<MobileDeviceData> {
  if (!request) {
    const incoming: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/devices.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Device data request failed");
            return response.data;
          })
        : import("@mobile-data/devices.json").then(
            (module) => module.default as unknown,
          );
    request = incoming.then(parseMobileDeviceData).catch((error: unknown) => {
      request = undefined;
      throw error;
    });
  }
  return request;
}
