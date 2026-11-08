import Taro from "@tarojs/taro";
import type { MobileEquipmentData } from "../../../core/domains/equipment/contracts";
import { parseMobileEquipmentData } from "../../../core/domains/equipment/validation";
let request: Promise<MobileEquipmentData> | undefined;
/** Payload and loader belong to this ordinary subpackage. */
export function loadEquipmentData(): Promise<MobileEquipmentData> {
  if (!request) {
    const incoming: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/equipment.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Equipment data request failed");
            return response.data;
          })
        : import("@mobile-data/equipment.json").then(
            (module) => module.default as unknown,
          );
    request = incoming
      .then(parseMobileEquipmentData)
      .catch((error: unknown) => {
        request = undefined;
        throw error;
      });
  }
  return request;
}
