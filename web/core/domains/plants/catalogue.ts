import { cropQualityCells, summarizePlantingGrowth } from "../crops/catalogue";
import type {
  MobilePlantsProfile,
  PlantConditions,
  PlantItem,
  PlantQuery,
  PlantSeason,
  PlantViewKind,
  PlantValues,
  WoodyPlant,
} from "./contracts";
export { plantViewKinds } from "./contracts";
import { plantViewKinds } from "./contracts";

export const defaultsPlantQuery: PlantQuery = Object.freeze({
  search: "",
  season: "all",
  flowerAcquisition: "all",
  contentPack: "all",
  sort: "price-desc",
});
function normalizePlantQuery(value: unknown, kind: PlantViewKind): PlantQuery {
  const data =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const season = data.season;
  return {
    search: typeof data.search === "string" ? data.search : "",
    season:
      season === "spring" ||
      season === "summer" ||
      season === "fall" ||
      season === "winter" ||
      season === "special"
        ? season
        : "all",
    flowerAcquisition:
      data.flowerAcquisition === "crop" || data.flowerAcquisition === "forage"
        ? data.flowerAcquisition
        : "all",
    contentPack:
      typeof data.contentPack === "string" && data.contentPack
        ? data.contentPack
        : "all",
    sort:
      kind === "flower" && data.sort === "growth-asc"
        ? "growth-asc"
        : "price-desc",
  };
}
export function normalizePlantQueries(
  value: unknown,
): Readonly<Record<PlantViewKind, PlantQuery>> {
  const data =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    flower: normalizePlantQuery(data.flower, "flower"),
    tree: normalizePlantQuery(data.tree, "tree"),
    bush: normalizePlantQuery(data.bush, "bush"),
  };
}
export function isPlantViewKind(value: unknown): value is PlantViewKind {
  return (
    typeof value === "string" && plantViewKinds.some((kind) => kind === value)
  );
}
/** Native O identity or a canonical native tree-type/rule composite, never a display name. */
export function isPlantIdentity(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  if (/^\(O\)\S+$/.test(value)) {
    return true;
  }
  try {
    const id: unknown = JSON.parse(value);
    return (
      Array.isArray(id) &&
      id.length === 3 &&
      id[0] === "plant" &&
      ["wild-tree", "fruit-tree", "bush"].includes(id[1] as string) &&
      typeof id[2] === "string" &&
      id[2].length > 0 &&
      id[2].trim() === id[2] &&
      !/[\u0000-\u001f]/.test(id[2]) &&
      JSON.stringify(id) === value
    );
  } catch {
    return false;
  }
}
export function selectPlantPrices(
  item: PlantItem,
  conditions: PlantConditions,
): PlantValues {
  const tiller = conditions.professions.farming.level5 === "1";
  return item.prices[
    conditions.bearKnowledge
      ? tiller
        ? "tillerBear"
        : "bear"
      : tiller
        ? "tiller"
        : "none"
  ];
}
export function getWoodyPlant(
  profile: MobilePlantsProfile,
  id: string,
): WoodyPlant | undefined {
  return profile.plants.find((plant) => plant.id === id);
}
export function getPlantItem(
  profile: MobilePlantsProfile,
  id: string,
): PlantItem | undefined {
  return profile.items.find((item) => item.id === id);
}
export function plantProductionForItem(plant: WoodyPlant, itemId: string) {
  return plant.production.filter((rule) => rule.itemIds.includes(itemId));
}
export interface PlantListEntry {
  readonly id: string;
  readonly name: string;
  readonly en: string | null;
  readonly icon: string | null;
  readonly contentPack: string;
  readonly entityKind: "item" | "plant";
  readonly item: PlantItem | null;
  readonly plant: WoodyPlant | null;
  readonly flowerSources: {
    readonly crop: boolean;
    readonly forage: boolean;
    readonly woodyKinds: readonly WoodyPlant["kind"][];
  } | null;
  readonly seasons: readonly PlantSeason[];
  readonly special: boolean;
  /** Normal-quality prices used by the existing list sort. */
  readonly priceRange: readonly [number, number] | null;
  /** Current-condition prices for the qualities supported by the list facts. */
  readonly qualityPriceRange: readonly [number, number] | null;
  readonly priceKind: "item" | "produce";
  readonly growth:
    | {
        readonly kind: "annual";
        readonly summary: ReturnType<typeof summarizePlantingGrowth>;
      }
    | { readonly kind: "fixed"; readonly days: number }
    | { readonly kind: "random" }
    | { readonly kind: "unknown" };
}
const seasons: readonly PlantSeason[] = ["spring", "summer", "fall", "winter"];
export function queryPlants(
  profile: MobilePlantsProfile,
  kind: PlantViewKind,
  query: PlantQuery,
  conditions: PlantConditions,
  pinnedIds: readonly string[],
): {
  readonly pinned: readonly PlantListEntry[];
  readonly others: readonly PlantListEntry[];
  readonly total: number;
} {
  if (!isPlantViewKind(kind)) {
    throw new Error("Unknown plant view kind");
  }
  const items = new Map(profile.items.map((item) => [item.id, item]));
  const plants = new Map(profile.plants.map((plant) => [plant.id, plant]));
  const entries: PlantListEntry[] =
    kind === "flower"
      ? profile.items
          .filter(
            (item) =>
              item.memberships.some((membership) => membership.kind === kind) &&
              (query.flowerAcquisition === "all" ||
                (query.flowerAcquisition === "crop"
                  ? Boolean(item.annual?.plantings.length)
                  : Boolean(item.forage?.sources.length))),
          )
          .map((item) => {
            const producers = item.producerIds.flatMap((id) => {
              const plant = plants.get(id);
              return plant ? [plant] : [];
            });
            const plantings =
              query.flowerAcquisition === "forage"
                ? []
                : (item.annual?.plantings ?? []);
            const occurrences =
              query.flowerAcquisition === "crop"
                ? []
                : (item.forage?.sources ?? []);
            const woodySources =
              query.flowerAcquisition === "all"
                ? producers.flatMap((plant) => {
                    const rules = plantProductionForItem(plant, item.id);
                    return rules.length ? [{ kind: plant.kind, rules }] : [];
                  })
                : [];
            const seasonSet = new Set([
              ...plantings.flatMap((row) => row.seasons),
              ...occurrences.flatMap((row) => row.seasons),
              ...woodySources.flatMap(({ rules }) =>
                rules.flatMap((row) => row.seasons),
              ),
            ]);
            const prices = selectPlantPrices(item, conditions);
            const productionRules =
              plantings.length || occurrences.length
                ? plantings
                : woodySources.flatMap(({ rules }) => rules);
            const availablePrices = productionRules.length
              ? cropQualityCells(productionRules, prices).filter(
                  (price) => price !== null,
                )
              : prices;
            return {
              id: item.id,
              name: item.name,
              en: item.en,
              icon: item.icon,
              contentPack: item.contentPack,
              entityKind: "item",
              item,
              plant: null,
              flowerSources: {
                crop: plantings.length > 0,
                forage: occurrences.length > 0,
                woodyKinds: [...new Set(woodySources.map(({ kind }) => kind))],
              },
              seasons: seasons.filter((season) => seasonSet.has(season)),
              special: Boolean(
                plantings.some((row) => row.special) ||
                occurrences.some((row) => row.special),
              ),
              priceRange: [prices[0], prices[0]],
              qualityPriceRange: availablePrices.length
                ? [Math.min(...availablePrices), Math.max(...availablePrices)]
                : null,
              priceKind: "item",
              growth: plantings.length
                ? {
                    kind: "annual",
                    summary: summarizePlantingGrowth(
                      plantings,
                      conditions.professions,
                      conditions.plantingSettings,
                      profile.fertilizers,
                    ),
                  }
                : { kind: "unknown" },
            };
          })
      : profile.plants
          .filter((plant) =>
            kind === "bush" ? plant.kind === "bush" : plant.kind !== "bush",
          )
          .map((plant) => {
            const priceRows = plant.production.flatMap((rule) =>
              rule.itemIds.flatMap((id) => {
                const item = items.get(id);
                return item ? [selectPlantPrices(item, conditions)] : [];
              }),
            );
            const normalPrices = priceRows.map(([price]) => price);
            const displayPrices =
              plant.kind === "fruit-tree" ? priceRows.flat() : normalPrices;
            const seasonSet = new Set(
              plant.production.flatMap((rule) => rule.seasons),
            );
            return {
              id: plant.id,
              name: plant.name,
              en: plant.en,
              icon: plant.icon,
              contentPack: plant.contentPack,
              entityKind: "plant",
              item: null,
              plant,
              flowerSources: null,
              seasons: seasons.filter((season) => seasonSet.has(season)),
              special: false,
              priceRange: normalPrices.length
                ? [Math.min(...normalPrices), Math.max(...normalPrices)]
                : null,
              qualityPriceRange: displayPrices.length
                ? [Math.min(...displayPrices), Math.max(...displayPrices)]
                : null,
              priceKind: "produce",
              growth:
                plant.growth.kind === "fixed" && plant.growth.days !== null
                  ? { kind: "fixed", days: plant.growth.days }
                  : plant.growth.kind === "random-stages"
                    ? { kind: "random" }
                    : { kind: "unknown" },
            };
          });
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const filtered = entries.filter(
    (entry) =>
      (query.contentPack === "all" ||
        entry.contentPack === query.contentPack) &&
      (query.season === "all" ||
        (query.season === "special"
          ? entry.special
          : entry.seasons.includes(query.season))) &&
      (!search ||
        [
          entry.id,
          entry.name,
          entry.en,
          ...(entry.plant?.seedItemIds.flatMap((id) => [
            id,
            items.get(id)?.name ?? "",
          ]) ?? []),
          ...(entry.item?.annual?.plantings.flatMap((row) => [
            row.seedId,
            row.name,
          ]) ?? []),
        ].some((text) => text?.toLocaleLowerCase("zh-CN").includes(search))),
  );
  const sortByGrowth = kind === "flower" && query.sort === "growth-asc";
  const growthValue = (entry: PlantListEntry): number | null =>
    entry.growth.kind === "annual"
      ? (entry.growth.summary.days?.[0] ?? null)
      : null;
  filtered.sort((left, right) => {
    const leftValue = sortByGrowth
      ? (growthValue(left) ?? Infinity)
      : (left.priceRange?.[1] ?? -1);
    const rightValue = sortByGrowth
      ? (growthValue(right) ?? Infinity)
      : (right.priceRange?.[1] ?? -1);
    return (
      (sortByGrowth ? leftValue - rightValue : rightValue - leftValue) ||
      left.name.localeCompare(right.name, "zh-CN") ||
      left.id.localeCompare(right.id)
    );
  });
  const pins = new Set(pinnedIds);
  return {
    pinned: filtered.filter((entry) => pins.has(entry.id)),
    others: filtered.filter((entry) => !pins.has(entry.id)),
    total: filtered.length,
  };
}
