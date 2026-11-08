import type { ProfessionSelections } from "../professions/catalogue";
import type {
  Forage,
  ForageQuery,
  ForageQualityValues,
  ForageSeason,
  MobileForageProfile,
} from "./contracts";

export const forageSeasons: readonly ForageSeason[] = [
  "spring",
  "summer",
  "fall",
  "winter",
];
export const defaultsForageQuery: ForageQuery = Object.freeze({
  search: "",
  season: "all",
  contentPack: "all",
  sort: "name",
});
export function normalizeForageQuery(value: unknown): ForageQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { ...defaultsForageQuery };
  const input = value as Record<string, unknown>;
  return {
    search: typeof input.search === "string" ? input.search : "",
    season:
      input.season === "special"
        ? "special"
        : (forageSeasons.find((season) => season === input.season) ?? "all"),
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort:
      input.sort === "price-desc" || input.sort === "price-asc"
        ? input.sort
        : "name",
  };
}
export function forageEntityId(item: Pick<Forage, "id">): string {
  return `(O)${item.id}`;
}
export function forageConditions(professions: ProfessionSelections): {
  tiller: boolean;
  botanist: boolean;
} {
  return {
    tiller: professions.farming.level5 === "1",
    botanist:
      professions.foraging.level5 === "13" &&
      professions.foraging.level10 === "16",
  };
}
export function foragePrices(
  item: Forage,
  conditions: { readonly tiller: boolean; readonly bearKnowledge: boolean },
): ForageQualityValues {
  return item.prices[
    conditions.bearKnowledge
      ? conditions.tiller
        ? "tillerBear"
        : "bear"
      : conditions.tiller
        ? "tiller"
        : "none"
  ];
}
export function selectForagePrices(
  item: Forage,
  professions: ProfessionSelections,
  bearKnowledge = false,
): ForageQualityValues {
  return foragePrices(item, {
    ...forageConditions(professions),
    bearKnowledge,
  });
}
export interface ForageListItem {
  readonly item: Forage;
  readonly prices: ForageQualityValues;
}
export interface ForageListResult {
  readonly pinned: readonly ForageListItem[];
  readonly others: readonly ForageListItem[];
  readonly total: number;
}
export function queryForage(
  profile: MobileForageProfile,
  query: ForageQuery,
  professions: ProfessionSelections,
  pinnedIds: readonly string[],
  bearKnowledge = false,
): ForageListResult {
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const pins = new Set(pinnedIds);
  const items = profile.items
    .filter(
      (item) =>
        (query.contentPack === "all" ||
          item.contentPack === query.contentPack) &&
        (query.season === "all" ||
          item.sources.some((source) =>
            query.season === "special"
              ? source.special
              : query.season !== "all" && source.seasons.includes(query.season),
          )) &&
        (!search ||
          [item.name, item.en, item.id, forageEntityId(item)].some((value) =>
            value.toLocaleLowerCase("zh-CN").includes(search),
          )),
    )
    .map((item) => ({
      item,
      prices: selectForagePrices(item, professions, bearKnowledge),
    }));
  items.sort(
    (left, right) =>
      (query.sort === "price-desc"
        ? right.prices[0] - left.prices[0]
        : query.sort === "price-asc"
          ? left.prices[0] - right.prices[0]
          : 0) ||
      left.item.name.localeCompare(right.item.name, "zh-CN") ||
      left.item.id.localeCompare(right.item.id),
  );
  return {
    pinned: items.filter(({ item }) => pins.has(forageEntityId(item))),
    others: items.filter(({ item }) => !pins.has(forageEntityId(item))),
    total: items.length,
  };
}
export function getForage(
  profile: MobileForageProfile,
  id: string,
): Forage | undefined {
  return profile.items.find((item) => item.id === id);
}
