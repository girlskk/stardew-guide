import Taro from "@tarojs/taro";
import type { MobileAnimalData } from "../../../core/domains/animals/contracts";
import { parseMobileAnimalData } from "../../../core/domains/animals/validation";

let request: Promise<MobileAnimalData> | undefined;
/** Both animal catalogues share this ordinary package's validated facts. */
export function loadAnimalsData(): Promise<MobileAnimalData> {
  if (!request) {
    const incoming: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/animals.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Animal data request failed");
            return response.data;
          })
        : import("@mobile-data/animals.json").then(
            (module) => module.default as unknown,
          );
    request = incoming.then(parseMobileAnimalData).catch((error: unknown) => {
      request = undefined;
      throw error;
    });
  }
  return request;
}
