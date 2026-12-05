import type { MobileEquipmentProfile, TrinketQuery } from "./contracts";
import { queryEquipment, type EquipmentListResult } from "./catalogue";
export const defaultsTrinketQuery: TrinketQuery = Object.freeze({
  reforge: "all",
  search: "",
  contentPack: "all",
});
export function normalizeTrinketQuery(value: unknown): TrinketQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsTrinketQuery };
  }
  const input = value as Record<string, unknown>;
  const status = input.reforge;
  return {
    reforge:
      status === "eligible" ||
      status === "conditional" ||
      status === "ineligible" ||
      status === "unknown"
        ? status
        : "all",
    search: typeof input.search === "string" ? input.search : "",
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
  };
}
/** The independent entry fixes entity kind while sharing the native equipment query. */
export function queryTrinkets(
  profile: MobileEquipmentProfile,
  query: TrinketQuery,
  pinnedIds: readonly string[],
): EquipmentListResult {
  return queryEquipment(
    profile,
    { ...query, kind: "trinket", sort: "name" },
    pinnedIds,
  );
}
