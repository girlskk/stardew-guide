import type { CropSeason } from "../crops/contracts";
import type {
  ArtisanBranch,
  ArtisanItem,
  ArtisanVariant,
  MobileArtisanProfile,
} from "./contracts";

export interface HoneyQuery {
  readonly season: "all" | CropSeason;
  readonly search: string;
  readonly contentPack: string;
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

interface HoneyIndex {
  readonly entries: readonly HoneyEntry[];
  readonly byId: ReadonlyMap<string, HoneyEntry>;
}

const honeyIndexes = new WeakMap<MobileArtisanProfile, HoneyIndex>();

export const defaultsHoneyQuery: HoneyQuery = Object.freeze({
  season: "all",
  search: "",
  contentPack: "all",
});

export function normalizeHoneyQuery(value: unknown): HoneyQuery {
  const row =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    season:
      row.season === "spring" ||
      row.season === "summer" ||
      row.season === "fall" ||
      row.season === "winter"
        ? row.season
        : "all",
    search: typeof row.search === "string" ? row.search : "",
    contentPack:
      typeof row.contentPack === "string" && row.contentPack
        ? row.contentPack
        : "all",
  };
}

/** 风味在游戏中没有独立物品 ID，原生 preserve 字段中的风味 ID 参与标识。 */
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
 * 依据明确的花蜜归类和原生产物的 preserve 字段派生风味记录。
 * 即使所需事件未启用，依赖该事件的生产记录也保留在图鉴中。
 */
function honeyIndex(profile: MobileArtisanProfile): HoneyIndex {
  const cached = honeyIndexes.get(profile);
  if (cached) {
    return cached;
  }
  const references = new Map(profile.references.map((row) => [row.id, row]));
  const items = new Map(profile.items.map((row) => [row.id, row]));
  const entries: HoneyEntry[] = [];
  for (const item of profile.items) {
    if (!item.honey) {
      continue;
    }
    const itemBranches = profile.branches.filter(
      (branch) => branch.itemId === item.id,
    );
    const itemVariants = profile.variants.filter(
      (variant) => variant.itemId === item.id,
    );
    const preserves = new Set<string | null>();
    for (const branch of itemBranches) {
      for (const row of branch.cases) {
        preserves.add(row.output.preserve);
      }
    }
    for (const variant of itemVariants) {
      if (variant.sourceKind === "reference") {
        preserves.add(variant.preserve);
      }
    }
    if (!preserves.size) {
      preserves.add(null);
    }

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
      entries.push({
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
  const index: HoneyIndex = {
    entries,
    byId: new Map(entries.map((entry) => [entry.id, entry])),
  };
  honeyIndexes.set(profile, index);
  return index;
}

export function honeyEntries(
  profile: MobileArtisanProfile,
): readonly HoneyEntry[] {
  return honeyIndex(profile).entries;
}

export function getHoneyDetail(
  profile: MobileArtisanProfile,
  id: string,
): HoneyEntry | undefined {
  return isHoneyIdentity(id) ? honeyIndex(profile).byId.get(id) : undefined;
}
