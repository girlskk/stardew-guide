import type {
  Fish,
  FishConditions,
  FishingProfession,
  FishQuery,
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
  contentPack: "all",
  siteId: "all",
  sort: "name",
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
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { ...defaultsFishQuery };
  const data = value as Record<string, unknown>;
  return {
    search: typeof data.search === "string" ? data.search : "",
    season: seasons.find((season) => season === data.season) ?? "all",
    contentPack:
      typeof data.contentPack === "string" && data.contentPack
        ? data.contentPack
        : "all",
    siteId:
      typeof data.siteId === "string" && data.siteId ? data.siteId : "all",
    sort:
      data.sort === "price-desc" || data.sort === "price-asc"
        ? data.sort
        : "name",
  };
}
export function entityId(fish: Pick<Fish, "id">): string {
  return `(O)${fish.id}`;
}
export function professionIndex(value: FishingProfession): ProfessionIndex {
  if (value === "angler") return 2;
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
export interface FishListItem {
  readonly fish: Fish;
  readonly prices: QualityPrices;
}
export interface FishListResult {
  readonly pinned: readonly FishListItem[];
  readonly others: readonly FishListItem[];
  readonly total: number;
}
/** Search/filter first, then partition. A hidden pin is never deleted. */
export function queryFish(
  profile: MobileFishProfile,
  query: FishQuery,
  conditions: FishConditions,
  pinnedIds: readonly string[],
): FishListResult {
  const text = query.search.trim().toLocaleLowerCase("zh-CN");
  const selectedSeason = query.season;
  const site =
    query.siteId === "all" ? undefined : getSite(profile, query.siteId);
  const pins = new Set(pinnedIds);
  const items = profile.fish
    .filter((fish) => {
      if (query.contentPack !== "all" && fish.contentPack !== query.contentPack)
        return false;
      if (query.siteId !== "all" && !site?.fishIds.includes(fish.id))
        return false;
      if (selectedSeason !== "all") {
        // Combined filters must refer to the same capture context, not independent unions.
        const matches = fish.habitats.some(
          (habitat) =>
            !habitat.magic &&
            habitat.seasons.includes(selectedSeason) &&
            (!site || habitat.siteIds.includes(site.id)),
        );
        if (!matches) return false;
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
  items.sort((a, b) => {
    const price =
      query.sort === "price-desc"
        ? b.prices[0] - a.prices[0]
        : query.sort === "price-asc"
          ? a.prices[0] - b.prices[0]
          : 0;
    return (
      price ||
      a.fish.name.localeCompare(b.fish.name, "zh-CN") ||
      a.fish.id.localeCompare(b.fish.id)
    );
  });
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
