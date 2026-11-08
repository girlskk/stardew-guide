import type { MobileEquipmentProfile, TrinketQuery } from "./contracts";
import { queryEquipment, type EquipmentListResult } from "./catalogue";
export const defaultsTrinketQuery: TrinketQuery = Object.freeze({
  search: "",
  contentPack: "all",
  sort: "name",
});
export function normalizeTrinketQuery(value: unknown): TrinketQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { ...defaultsTrinketQuery };
  const input = value as Record<string, unknown>;
  return {
    search: typeof input.search === "string" ? input.search : "",
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort: input.sort === "sale-desc" ? "sale-desc" : "name",
  };
}
/** The independent entry fixes entity kind while sharing the native equipment query. */
export function queryTrinkets(
  profile: MobileEquipmentProfile,
  query: TrinketQuery,
  pinnedIds: readonly string[],
): EquipmentListResult {
  return queryEquipment(profile, { ...query, kind: "trinket" }, pinnedIds);
}
