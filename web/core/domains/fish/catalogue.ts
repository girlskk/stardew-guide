import { matchesFishLegendary } from "./legendary";
import type {
  Fish,
  FishConditions,
  FishingProfession,
  FishQuery,
  FishingSite,
  MobileFishProfile,
  Season,
} from "./contracts";
import {
  selectFishQualityPrices,
  type ProfessionIndex,
  type QualityIndex,
  type QualityPrices,
} from "./prices";

export type { FishQuery, FishingProfession, FishConditions } from "./contracts";
export const seasons: readonly Season[] = [
  "spring",
  "summer",
  "fall",
  "winter",
];
export const fishingProfessions: readonly FishingProfession[] = [
  "none",
  "fisher",
  "angler",
  "pirate",
  "trapper",
  "mariner",
  "luremaster",
];
export const defaultsFishQuery: FishQuery = Object.freeze({
  search: "",
  season: "all",
  legend: "all",
  contentPack: "all",
  siteId: "all",
});
export function isFishingProfession(
  value: unknown,
): value is FishingProfession {
  return (
    typeof value === "string" &&
    fishingProfessions.some((entry) => entry === value)
  );
}
export function normalizeFishQuery(value: unknown): FishQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsFishQuery };
  }
  const data = value as Record<string, unknown>;
  return {
    search: typeof data.search === "string" ? data.search : "",
    season: seasons.find((season) => season === data.season) ?? "all",
    legend:
      data.legend === "legendary" || data.legend === "normal"
        ? data.legend
        : "all",
    contentPack:
      typeof data.contentPack === "string" && data.contentPack
        ? data.contentPack
        : "all",
    siteId:
      typeof data.siteId === "string" && data.siteId ? data.siteId : "all",
  };
}
export function entityId(fish: Pick<Fish, "id">): string {
  return `(O)${fish.id}`;
}
export function professionIndex(value: FishingProfession): ProfessionIndex {
  if (value === "angler") {
    return 2;
  }
  return value === "fisher" || value === "pirate" ? 1 : 0;
}
export function selectPrice(
  fish: Fish,
  conditions: FishConditions,
  quality: QualityIndex,
): number {
  return selectQualityPrices(fish, conditions)[quality];
}
export function selectQualityPrices(
  fish: Fish,
  conditions: FishConditions,
): QualityPrices {
  return selectFishQualityPrices(fish, {
    profession: professionIndex(conditions.profession),
    rivera: conditions.rivera,
  });
}
/** An active event label is warranted only when it changes this fish's price. */
export function riveraAffects(fish: Fish, conditions: FishConditions): boolean {
  if (!conditions.rivera) {
    return false;
  }
  const withEvent = selectQualityPrices(fish, conditions);
  const withoutEvent = selectQualityPrices(fish, {
    ...conditions,
    rivera: false,
  });
  return withEvent.some((value, index) => value !== withoutEvent[index]);
}

export interface FishListItem {
  readonly fish: Fish;
  readonly prices: QualityPrices;
}
export interface FishListResult {
  readonly pinned: readonly FishListItem[];
  readonly others: readonly FishListItem[];
  readonly total: number;
}
export interface SiteQuery extends Pick<
  FishQuery,
  "search" | "season" | "legend" | "contentPack"
> {
  readonly method: "all" | "rod" | "trap";
}

export const defaultsSiteQuery: SiteQuery = {
  search: "",
  season: "all",
  legend: "all",
  contentPack: "all",
  method: "all",
};

function matchesCapture(
  fish: Fish,
  season: FishQuery["season"],
  site: FishingSite | undefined,
  method: SiteQuery["method"],
) {
  if (season === "all" && method === "all") {
    return true;
  }
  // A matching season and method must occur in the same habitat at this site.
  return fish.habitats.some(
    (habitat) =>
      (!site || habitat.siteIds.includes(site.id)) &&
      (season === "all" ||
        (!habitat.magic && habitat.seasons.includes(season))) &&
      (method === "all" || habitat.capture.method === method),
  );
}

export function queryFishingSites(
  profile: MobileFishProfile,
  query: SiteQuery,
) {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const filterFish =
    query.season !== "all" || query.method !== "all" || query.legend !== "all";
  const byId = new Map(profile.fish.map((fish) => [fish.id, fish]));
  return profile.sites
    .flatMap((site) => {
      if (
        query.contentPack !== "all" &&
        site.contentPack !== query.contentPack
      ) {
        return [];
      }
      const description = [
        site.name,
        site.access.routeText,
        site.access.requirementsText,
      ].join(" ");
      if (!description.toLocaleLowerCase("zh-CN").includes(needle)) {
        return [];
      }
      const count = filterFish
        ? site.fishIds.filter((id) => {
            const fish = byId.get(id);
            return (
              fish &&
              matchesFishLegendary(fish.legendary, query.legend) &&
              matchesCapture(fish, query.season, site, query.method)
            );
          }).length
        : site.fishIds.length;
      return filterFish && count === 0 ? [] : [{ site, count }];
    })
    .sort(
      (a, b) =>
        a.site.name.localeCompare(b.site.name, "zh-CN") ||
        a.site.id.localeCompare(b.site.id),
    );
}

/** Search/filter first, then partition. A hidden pin is never deleted. */
export function queryFish(
  profile: MobileFishProfile,
  query: FishQuery,
  conditions: FishConditions,
  pinnedIds: readonly string[],
  order: "price-desc" | "name" = "price-desc",
): FishListResult {
  const text = query.search.trim().toLocaleLowerCase("zh-CN");
  const site =
    query.siteId === "all" ? undefined : getSite(profile, query.siteId);
  const pins = new Set(pinnedIds);
  const items = profile.fish
    .filter((fish) => {
      if (
        query.contentPack !== "all" &&
        fish.contentPack !== query.contentPack
      ) {
        return false;
      }
      if (query.siteId !== "all" && !site?.fishIds.includes(fish.id)) {
        return false;
      }
      if (
        !matchesFishLegendary(fish.legendary, query.legend) ||
        !matchesCapture(fish, query.season, site, "all")
      ) {
        return false;
      }
      return (
        !text ||
        [
          fish.name,
          fish.en,
          fish.habitatLocationText,
          fish.habitatSeasonText,
        ].some((part) => part.toLocaleLowerCase("zh-CN").includes(text))
      );
    })
    .map((fish) => ({ fish, prices: selectQualityPrices(fish, conditions) }));
  items.sort(
    (a, b) =>
      (order === "price-desc" ? b.prices[0] - a.prices[0] : 0) ||
      a.fish.name.localeCompare(b.fish.name, "zh-CN") ||
      a.fish.id.localeCompare(b.fish.id),
  );
  return {
    pinned: items.filter(({ fish }) => pins.has(entityId(fish))),
    others: items.filter(({ fish }) => !pins.has(entityId(fish))),
    total: items.length,
  };
}
export function getFish(
  profile: MobileFishProfile,
  id: string,
): Fish | undefined {
  return profile.fish.find((fish) => fish.id === id);
}
export function getSite(profile: MobileFishProfile, id: string) {
  return profile.sites.find((site) => site.id === id);
}
export function getFishSites(profile: MobileFishProfile, fishId: string) {
  return profile.sites.filter((site) => site.fishIds.includes(fishId));
}
export { parseMobileFishData } from "./validation";
