import type { ProfessionSelections } from "../professions/catalogue";
import type {
  CropSeed,
  CropSeason,
  MobileCropProfile,
  SeedDetail,
  PlantingSettings,
} from "./contracts";
import {
  cropSeasons,
  getSeed,
  seedPurchaseRange,
  selectCropGrowth,
} from "./catalogue";

export interface SeedQuery {
  readonly search: string;
  readonly season: "all" | CropSeason | "special";
  readonly contentPack: string;
  readonly sort: "name" | "price-asc" | "price-desc" | "growth-asc";
}

export const defaultsSeedQuery: SeedQuery = Object.freeze({
  search: "",
  season: "all",
  contentPack: "all",
  sort: "name",
});

export function normalizeSeedQuery(value: unknown): SeedQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { ...defaultsSeedQuery };
  const input = value as Record<string, unknown>;
  return {
    search: typeof input.search === "string" ? input.search : "",
    season:
      input.season === "special"
        ? "special"
        : (cropSeasons.find((season) => season === input.season) ?? "all"),
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort:
      input.sort === "price-asc" ||
      input.sort === "price-desc" ||
      input.sort === "growth-asc"
        ? input.sort
        : "name",
  };
}

export function seedEntityId(seed: Pick<CropSeed, "id">): string {
  return `(O)${seed.id}`;
}

export interface SeedListItem {
  /** The same complete current-content relationships used by seed detail. */
  readonly detail: SeedDetail;
  /** Recorded repeatable fixed gold quotes, g/seed. Null is no known quote. */
  readonly purchaseRange: readonly [number, number] | null;
  /** Current profession and planting settings across all visible rules, in game days. */
  readonly growthDays: readonly [number, number];
}

export interface SeedListResult {
  readonly pinned: readonly SeedListItem[];
  readonly others: readonly SeedListItem[];
  readonly total: number;
}

/** Query the projected crop facts without owning another seed detail model. */
export function querySeeds(
  profile: MobileCropProfile,
  query: SeedQuery,
  professions: ProfessionSelections,
  pinnedIds: readonly string[],
  plantingSettings: PlantingSettings,
): SeedListResult {
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const pins = new Set(pinnedIds);
  const nativeIds = new Set(
    profile.crops.flatMap((crop) =>
      crop.plantings.map((planting) => planting.seed.id),
    ),
  );
  const items: SeedListItem[] = [];
  for (const native of nativeIds) {
    const detail = getSeed(profile, native);
    if (!detail) continue;
    const { seed, plantings } = detail;
    if (query.contentPack !== "all" && seed.contentPack !== query.contentPack)
      continue;
    if (
      query.season !== "all" &&
      !plantings.some(({ planting }) =>
        query.season === "special"
          ? planting.special
          : query.season !== "all" && planting.seasons.includes(query.season),
      )
    )
      continue;
    if (
      search &&
      ![
        seed.name,
        seed.en,
        seed.id,
        seedEntityId(seed),
        ...plantings.flatMap(({ crop }) => [
          crop.name,
          crop.en,
          crop.id,
          `(O)${crop.id}`,
        ]),
      ].some((value) => value.toLocaleLowerCase("zh-CN").includes(search))
    )
      continue;
    const growth = plantings.map(
      ({ planting }) =>
        selectCropGrowth(
          planting,
          professions,
          plantingSettings,
          profile.fertilizers,
        ).days,
    );
    items.push({
      detail,
      purchaseRange: seedPurchaseRange(seed),
      growthDays: [Math.min(...growth), Math.max(...growth)],
    });
  }
  items.sort((left, right) => {
    let order = 0;
    if (query.sort === "price-asc" || query.sort === "price-desc") {
      // Unknown or barter-only references stay last in either price direction.
      if (left.purchaseRange === null && right.purchaseRange !== null) return 1;
      if (left.purchaseRange !== null && right.purchaseRange === null)
        return -1;
      if (left.purchaseRange !== null && right.purchaseRange !== null)
        order =
          query.sort === "price-asc"
            ? left.purchaseRange[0] - right.purchaseRange[0]
            : right.purchaseRange[0] - left.purchaseRange[0];
    } else if (query.sort === "growth-asc") {
      order = left.growthDays[0] - right.growthDays[0];
    }
    return (
      order ||
      left.detail.seed.name.localeCompare(right.detail.seed.name, "zh-CN") ||
      left.detail.seed.id.localeCompare(right.detail.seed.id)
    );
  });
  return {
    pinned: items.filter(({ detail }) => pins.has(seedEntityId(detail.seed))),
    others: items.filter(({ detail }) => !pins.has(seedEntityId(detail.seed))),
    total: items.length,
  };
}
