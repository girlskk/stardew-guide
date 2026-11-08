import { catalogueGroups } from "./categories";

export interface CatalogueCounts {
  readonly schemaVersion: 1;
  readonly modIds: readonly string[];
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
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return invalid();
  const row = value as Record<string, unknown>;
  const strings = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.every(
      (id) => typeof id === "string" && id.length > 0 && id.trim() === id,
    ) &&
    new Set(value).size === value.length;
  if (
    row.schemaVersion !== 1 ||
    !strings(row.modIds) ||
    row.modIds.includes("V") ||
    !strings(row.categoryIds) ||
    row.categoryIds.length !== activeIds.length ||
    activeIds.some((id) => !(row.categoryIds as string[]).includes(id)) ||
    !Array.isArray(row.rows) ||
    row.rows.length !== 2 ** row.modIds.length
  )
    return invalid();
  if (
    !row.rows.every(
      (values) =>
        Array.isArray(values) &&
        values.length === activeIds.length &&
        values.every((value) => Number.isSafeInteger(value) && value >= 0),
    )
  )
    return invalid();
  return {
    schemaVersion: 1,
    modIds: row.modIds,
    categoryIds: row.categoryIds,
    rows: row.rows as number[][],
  };
}
export function selectCatalogueCounts(
  index: CatalogueCounts,
  selectedMods: readonly string[],
): Readonly<Record<string, number>> {
  const selected = new Set(selectedMods);
  const mask = index.modIds.reduce(
    (mask, id, bit) => mask + (selected.has(id) ? 2 ** bit : 0),
    0,
  );
  const counts = index.rows[mask];
  if (!counts) return invalid();
  return Object.fromEntries(
    index.categoryIds.map((id, position) => [id, counts[position] as number]),
  );
}
