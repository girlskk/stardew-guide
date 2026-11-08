import Taro from "@tarojs/taro";
import type { MobileCropData } from "../../../core/domains/crops/contracts";
import { parseMobileCropData } from "../../../core/domains/crops/catalogue";

let cropRequest: Promise<MobileCropData> | undefined;

/** Only crop subpackage pages import this payload loader. */
export function loadCropData(): Promise<MobileCropData> {
  if (!cropRequest) {
    const request: Promise<unknown> =
      process.env.TARO_ENV === "h5"
        ? Taro.request<unknown>({
            url: "./static/data/crops.json",
            dataType: "json",
          }).then((response) => {
            if (response.statusCode !== 200)
              throw new Error("Crop data request failed");
            return response.data;
          })
        : import("@mobile-data/crops.json").then(
            (module) => module.default as unknown,
          );
    cropRequest = request.then(parseMobileCropData).catch((error: unknown) => {
      cropRequest = undefined;
      throw error;
    });
  }
  return cropRequest;
}
