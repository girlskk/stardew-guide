import Taro from "@tarojs/taro";
import type { MobilePlantsData } from "../../../core/domains/plants/contracts";
import { parseMobilePlantsData } from "../../../core/domains/plants/validation";
let request: Promise<MobilePlantsData> | undefined;
/** Facts, native images and loading stay in this ordinary subpackage. */
export function loadPlantsData(): Promise<MobilePlantsData> {
  if (!request) {
    const incoming: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/plants.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Plants data request failed");
            return response.data;
          })
        : import("@mobile-data/plants.json").then(
            (module) => module.default as unknown,
          );
    request = incoming.then(parseMobilePlantsData).catch((error: unknown) => {
      request = undefined;
      throw error;
    });
  }
  return request;
}
