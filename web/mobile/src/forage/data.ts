import Taro from "@tarojs/taro";
import type { MobileForageData } from "../../../core/domains/forage/contracts";
import { parseMobileForageData } from "../../../core/domains/forage/validation";

let forageRequest: Promise<MobileForageData> | undefined;

/** The forage package owns its payload; the main package receives a loader. */
export function loadForageData(): Promise<MobileForageData> {
  if (!forageRequest) {
    const request: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/forage.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Forage data request failed");
            return response.data;
          })
        : import("@mobile-data/forage.json").then(
            (module) => module.default as unknown,
          );
    forageRequest = request
      .then(parseMobileForageData)
      .catch((error: unknown) => {
        forageRequest = undefined;
        throw error;
      });
  }
  return forageRequest;
}
