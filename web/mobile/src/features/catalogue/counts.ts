import { catalogueGroups } from "./categories";
import type { MobileFishProfile } from "../../../../core/domains/fish/contracts";

export interface CatalogueCounts {
  readonly contentPacks: MobileFishProfile["contentPacks"];
  readonly categoryIds: readonly string[];
  readonly rows: readonly (readonly number[])[];
}
const activeIds = catalogueGroups.flatMap((group) =>
  group.categories
    .filter((category) => category.route)
    .map((category) => category.id),
);
function invalid(): never {
  throw new Error("首页分类数量资料不合法");
}
export function parseCatalogueCounts(value: unknown): CatalogueCounts {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return invalid();
  }
  const row = value as Record<string, unknown>;
  const strings = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.every(
      (id) => typeof id === "string" && id.length > 0 && id.trim() === id,
    ) &&
    new Set(value).size === value.length;
  const packs = row.contentPacks;
  if (
    !Array.isArray(packs) ||
    !packs.every(
      (pack) =>
        pack &&
        typeof pack === "object" &&
        typeof pack.id === "string" &&
        typeof pack.label === "string" &&
        pack.label.trim().length > 0,
    ) ||
    !strings(packs.map((pack) => pack.id)) ||
    !packs.some((pack) => pack.id === "V")
  ) {
    return invalid();
  }
  if (
    Object.keys(row).sort().join() !== "categoryIds,contentPacks,rows" ||
    !strings(row.categoryIds) ||
    row.categoryIds.length !== activeIds.length ||
    activeIds.some((id) => !(row.categoryIds as string[]).includes(id)) ||
    !Array.isArray(row.rows) ||
    row.rows.length !== 2 ** (packs.length - 1)
  ) {
    return invalid();
  }
  if (
    !row.rows.every(
      (values) =>
        Array.isArray(values) &&
        values.length === activeIds.length &&
        values.every((value) => Number.isSafeInteger(value) && value >= 0),
    )
  ) {
    return invalid();
  }
  return {
    contentPacks: packs,
    categoryIds: row.categoryIds,
    rows: row.rows as number[][],
  };
}
export function selectCatalogueCounts(
  index: CatalogueCounts,
  selectedMods: readonly string[],
): Readonly<Record<string, number>> {
  const selected = new Set(selectedMods);
  const mask = index.contentPacks
    .filter(({ id }) => id !== "V")
    .reduce((mask, { id }, bit) => mask + (selected.has(id) ? 2 ** bit : 0), 0);
  const counts = index.rows[mask];
  if (!counts) {
    return invalid();
  }
  return Object.fromEntries(
    index.categoryIds.map((id, position) => [id, counts[position] as number]),
  );
}
