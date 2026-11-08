import bundledData from "@mobile-data/catalogue.json";
import { parseMobileFishData } from "../../../core/domains/fish/catalogue";
import type { MobileFishData } from "../../../core/domains/fish/contracts";

let validated: MobileFishData | undefined;

/** The current release carries its own facts; no API or remote version protocol. */
export async function loadData(): Promise<MobileFishData> {
  if (!validated) validated = parseMobileFishData(bundledData as unknown);
  return validated;
}

export function assetUrl(path: string | null): string | null {
  if (!path) return null;
  const packageRoot = path.startsWith("crops/")
    ? "/crop"
    : path.startsWith("forage/")
      ? "/forage"
      : path.startsWith("equipment/")
        ? "/equipment"
        : path.startsWith("artisan/")
          ? "/artisan"
          : path.startsWith("plants/")
            ? "/plants"
            : path.startsWith("devices/")
              ? "/devices"
              : path.startsWith("animals/")
                ? "/animals"
                : "";
  return process.env.TARO_ENV === "h5"
    ? `./static/assets/${encodeURI(path)}`
    : `${packageRoot}/static/assets/${path}`;
}
