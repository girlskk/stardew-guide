import { artisanWhenMatches, selectArtisanPrice } from "./catalogue";
import type {
  ArtisanBranch,
  ArtisanConditions,
  ArtisanItem,
  ArtisanVariant,
  MobileArtisanProfile,
} from "./contracts";

export interface HoneyQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly sort: "name" | "price-asc" | "price-desc";
}

export interface HoneyEntry {
  readonly id: string;
  readonly item: ArtisanItem;
  readonly preserve: string | null;
  readonly name: string;
  readonly en: string | null;
  readonly contentPack: string;
  readonly branches: readonly ArtisanBranch[];
  readonly variants: readonly ArtisanVariant[];
}

export interface HoneyListEntry extends HoneyEntry {
  readonly priceRange: readonly [number, number] | null;
  /** At least one recorded production case matches the selected global events. */
  readonly available: boolean;
}

export const defaultsHoneyQuery: HoneyQuery = Object.freeze({
  search: "",
  contentPack: "all",
  sort: "name",
});

export function normalizeHoneyQuery(value: unknown): HoneyQuery {
  const row =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    search: typeof row.search === "string" ? row.search : "",
    contentPack:
      typeof row.contentPack === "string" && row.contentPack
        ? row.contentPack
        : "all",
    sort:
      row.sort === "price-asc" || row.sort === "price-desc" ? row.sort : "name",
  };
}

/** A flavor has no separate game item ID; its native preserve is part of its identity. */
export function honeyEntityId(itemId: string, preserve: string | null): string {
  return JSON.stringify(["honey", itemId, preserve]);
}

function nativeObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("(O)") &&
    value.slice(3).trim().length > 0 &&
    value.trim() === value &&
    !/[\u0000-\u001f]/.test(value)
  );
}

export function isHoneyIdentity(value: string): boolean {
  try {
    const row: unknown = JSON.parse(value);
    return (
      Array.isArray(row) &&
      row.length === 3 &&
      row[0] === "honey" &&
      nativeObjectId(row[1]) &&
      (row[2] === null || nativeObjectId(row[2])) &&
      honeyEntityId(row[1], row[2]) === value
    );
  } catch {
    return false;
  }
}

/**
 * Derive flavor records from explicit honey membership and native output preserves.
 * Event-dependent production remains in the catalogue when its event is inactive.
 */
export function honeyEntries(
  profile: MobileArtisanProfile,
): readonly HoneyEntry[] {
  const references = new Map(profile.references.map((row) => [row.id, row]));
  const items = new Map(profile.items.map((row) => [row.id, row]));
  const result: HoneyEntry[] = [];
  for (const item of profile.items) {
    if (!item.honey) continue;
    const itemBranches = profile.branches.filter(
      (branch) => branch.itemId === item.id,
    );
    const itemVariants = profile.variants.filter(
      (variant) => variant.itemId === item.id,
    );
    const preserves = new Set<string | null>();
    for (const branch of itemBranches)
      for (const row of branch.cases) preserves.add(row.output.preserve);
    for (const variant of itemVariants)
      if (variant.sourceKind === "reference") preserves.add(variant.preserve);
    if (!preserves.size) preserves.add(null);

    for (const preserve of preserves) {
      const branches = itemBranches
        .map((branch) => ({
          ...branch,
          cases: branch.cases.filter((row) => row.output.preserve === preserve),
        }))
        .filter((branch) => branch.cases.length > 0);
      const caseIds = new Set(
        branches.flatMap((branch) => branch.cases.map((row) => row.id)),
      );
      const variants = itemVariants.filter(
        (variant) =>
          variant.preserve === preserve &&
          (variant.sourceKind === "reference" ||
            variant.sourceCaseIds.some((id) => caseIds.has(id))),
      );
      const production = variants.find(
        (variant) => variant.sourceKind === "production",
      );
      const reference = variants.find(
        (variant) => variant.sourceKind === "reference",
      );
      const source =
        preserve === null
          ? null
          : (references.get(preserve) ?? items.get(preserve));
      result.push({
        id: honeyEntityId(item.id, preserve),
        item,
        preserve,
        name: production?.name ?? reference?.name ?? item.name,
        en:
          preserve === null &&
          item.en !== item.id &&
          item.en !== item.id.slice(3)
            ? item.en
            : null,
        contentPack: source?.contentPack ?? item.contentPack,
        branches,
        variants,
      });
    }
  }
  return result;
}

export function getHoneyDetail(
  profile: MobileArtisanProfile,
  id: string,
): HoneyEntry | undefined {
  return isHoneyIdentity(id)
    ? honeyEntries(profile).find((entry) => entry.id === id)
    : undefined;
}

export function queryHoney(
  profile: MobileArtisanProfile,
  query: HoneyQuery,
  conditions: ArtisanConditions,
  pinnedIds: readonly string[],
): {
  readonly pinned: readonly HoneyListEntry[];
  readonly others: readonly HoneyListEntry[];
  readonly total: number;
} {
  const references = new Map(profile.references.map((row) => [row.id, row]));
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows = honeyEntries(profile)
    .filter(
      (entry) =>
        (query.contentPack === "all" ||
          entry.contentPack === query.contentPack) &&
        (!search ||
          [
            entry.id,
            entry.item.id,
            entry.item.name,
            entry.name,
            entry.en,
            entry.preserve,
            entry.preserve === null
              ? null
              : references.get(entry.preserve)?.name,
          ].some((value) =>
            value?.toLocaleLowerCase("zh-CN").includes(search),
          )),
    )
    .map((entry): HoneyListEntry => {
      const activeCases = new Set(
        entry.branches.flatMap((branch) =>
          branch.cases
            .filter((row) => artisanWhenMatches(row.when, conditions))
            .map((row) => row.id),
        ),
      );
      const production = entry.variants.filter(
        (variant) =>
          variant.sourceKind === "production" &&
          variant.sourceCaseIds.some((id) => activeCases.has(id)) &&
          artisanWhenMatches(variant.when, conditions),
      );
      const producedQualities = new Set(
        entry.branches.flatMap((branch) =>
          branch.cases.flatMap((row) =>
            row.output.quality === null ? [] : [row.output.quality],
          ),
        ),
      );
      const selected = production.length
        ? production
        : entry.variants.filter(
            (variant) =>
              variant.sourceKind === "reference" &&
              (!producedQualities.size ||
                producedQualities.has(variant.quality)) &&
              artisanWhenMatches(variant.when, conditions),
          );
      const prices = selected.flatMap((variant) => {
        const price = selectArtisanPrice(variant, conditions);
        return price === null ? [] : [price];
      });
      return {
        ...entry,
        priceRange: prices.length
          ? [Math.min(...prices), Math.max(...prices)]
          : null,
        available: activeCases.size > 0,
      };
    });
  rows.sort((left, right) => {
    const index = query.sort === "price-desc" ? 1 : 0;
    const leftPrice = left.priceRange?.[index] ?? null;
    const rightPrice = right.priceRange?.[index] ?? null;
    const numeric =
      query.sort === "name"
        ? 0
        : leftPrice === null
          ? rightPrice === null
            ? 0
            : 1
          : rightPrice === null
            ? -1
            : query.sort === "price-desc"
              ? rightPrice - leftPrice
              : leftPrice - rightPrice;
    return (
      numeric ||
      left.name.localeCompare(right.name, "zh-CN") ||
      left.id.localeCompare(right.id)
    );
  });
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((entry) => pins.has(entry.id)),
    others: rows.filter((entry) => !pins.has(entry.id)),
    total: rows.length,
  };
}
