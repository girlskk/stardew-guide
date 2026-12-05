import type { ProfessionSelections } from "../professions/catalogue";
import type {
  CropSeed,
  CropSeason,
  CropQuery,
  MobileCropProfile,
  SeedDetail,
  PlantingSettings,
} from "./contracts";
import {
  cropSeasons,
  getSeed,
  matchesPlanting,
  normalizeHarvestType,
  seedPurchaseRange,
  selectCropGrowth,
} from "./catalogue";

export interface SeedQuery {
  readonly harvestType: CropQuery["harvestType"];
  readonly search: string;
  readonly season: "all" | CropSeason | "special";
  readonly contentPack: string;
  readonly sort: CropQuery["sort"];
}

export const defaultsSeedQuery: SeedQuery = Object.freeze({
  harvestType: "all",
  search: "",
  season: "all",
  contentPack: "all",
  sort: "price-desc",
});

export function normalizeSeedQuery(value: unknown): SeedQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsSeedQuery };
  }
  const input = value as Record<string, unknown>;
  return {
    harvestType: normalizeHarvestType(input.harvestType),
    search: typeof input.search === "string" ? input.search : "",
    season:
      input.season === "special"
        ? "special"
        : (cropSeasons.find((season) => season === input.season) ?? "all"),
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort: input.sort === "growth-asc" ? input.sort : "price-desc",
  };
}

export function seedEntityId(seed: Pick<CropSeed, "id">): string {
  return `(O)${seed.id}`;
}

type AmountRange = readonly [number, number];

interface MaterialReference {
  readonly id: string;
  readonly name: string;
  readonly range: AmountRange;
}

export type SeedCostReference =
  | { readonly kind: "gold" | "limited-gold"; readonly range: AmountRange }
  | {
      readonly kind: "material";
      readonly source: "crafting" | "trade" | "both";
      readonly materials: readonly MaterialReference[];
    };

export function seedCostReference(seed: CropSeed): SeedCostReference | null {
  const price = seedPurchaseRange(seed);
  if (price) {
    return { kind: "gold", range: price };
  }
  const crafting = seed.acquisition.methods.flatMap(({ materialCost }) =>
    materialCost ? [materialCost] : [],
  );
  const trade = seed.acquisition.offers.flatMap(({ trade }) =>
    trade ? [trade] : [],
  );
  const grouped = new Map<string, MaterialReference>();
  for (const { id, name, amount } of [...crafting, ...trade]) {
    const previous = grouped.get(id);
    grouped.set(id, {
      id,
      name,
      range: previous
        ? [
            Math.min(previous.range[0], amount),
            Math.max(previous.range[1], amount),
          ]
        : [amount, amount],
    });
  }
  if (!grouped.size) {
    const amounts = seed.acquisition.offers.flatMap((offer) => {
      if (offer.kind !== "gold") {
        return [];
      }
      if (offer.priceRange) {
        return [...offer.priceRange];
      }
      return offer.price === null ? [] : [offer.price];
    });
    return amounts.length
      ? {
          kind: "limited-gold",
          range: [Math.min(...amounts), Math.max(...amounts)],
        }
      : null;
  }
  return {
    kind: "material",
    source: crafting.length ? (trade.length ? "both" : "crafting") : "trade",
    materials: [...grouped.values()].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
  };
}

export interface SeedListItem {
  /** The same complete current-content relationships used by seed detail. */
  readonly detail: SeedDetail;
  /** Known fixed gold range or named material costs by native identity. */
  readonly cost: SeedCostReference | null;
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
    if (!detail) {
      continue;
    }
    const { seed, plantings } = detail;
    if (query.contentPack !== "all" && seed.contentPack !== query.contentPack) {
      continue;
    }
    const matches = (part: string) =>
      part.toLocaleLowerCase("zh-CN").includes(search);
    const seedMatches =
      !search ||
      [seed.name, seed.en, seed.id, seedEntityId(seed)].some(matches);
    if (
      !plantings.some(
        ({ crop, planting }) =>
          matchesPlanting(planting, query) &&
          (seedMatches ||
            [crop.name, crop.en, crop.id, `(O)${crop.id}`].some(matches)),
      )
    ) {
      continue;
    }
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
      cost: seedCostReference(seed),
      growthDays: [Math.min(...growth), Math.max(...growth)],
    });
  }
  items.sort((left, right) => {
    const order =
      query.sort === "growth-asc"
        ? left.growthDays[0] - right.growthDays[0]
        : (right.detail.seed.salePrice ?? -1) -
          (left.detail.seed.salePrice ?? -1);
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
