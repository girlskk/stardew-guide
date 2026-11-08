import Taro from "@tarojs/taro";
import type { MobileArtisanData } from "../../../core/domains/artisan/contracts";
import { parseMobileArtisanData } from "../../../core/domains/artisan/validation";
import { decodeArtisanPayload } from "./packed";

let request: Promise<MobileArtisanData> | undefined;
/** Carrier, codec and facts belong to this ordinary subpackage. */
export function loadArtisanData(): Promise<MobileArtisanData> {
  if (!request) {
    const incoming: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/artisan.packed.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Artisan data request failed");
            return response.data;
          })
        : import("@mobile-data/artisan.packed.json").then(
            (module) => module.default as unknown,
          );
    request = incoming
      .then(decodeArtisanPayload)
      .then(parseMobileArtisanData)
      .catch((error: unknown) => {
        request = undefined;
        throw error;
      });
  }
  return request;
}
