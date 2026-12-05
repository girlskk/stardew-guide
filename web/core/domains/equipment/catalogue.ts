import type {
  Equipment,
  EquipmentKind,
  EquipmentQuery,
  TrinketQuery,
  MobileEquipmentProfile,
} from "./contracts";
export const equipmentKinds: readonly {
  readonly value: EquipmentKind;
  readonly label: string;
}[] = [
  { value: "sword", label: "剑" },
  { value: "dagger", label: "匕首" },
  { value: "club", label: "棍棒" },
  { value: "slingshot", label: "弹弓" },
  { value: "boots", label: "鞋子" },
  { value: "ring", label: "戒指" },
  { value: "shield", label: "盾牌" },
  { value: "armor", label: "护甲" },
  { value: "clothing", label: "衣物" },
  { value: "hat", label: "帽子" },
  { value: "trinket", label: "饰品" },
  { value: "other", label: "其它" },
];
export const defaultsEquipmentQuery: EquipmentQuery = Object.freeze({
  search: "",
  kind: "all",
  contentPack: "all",
  sort: "level-asc",
});
export function normalizeEquipmentQuery(value: unknown): EquipmentQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsEquipmentQuery };
  }
  const input = value as Record<string, unknown>;
  return {
    search: typeof input.search === "string" ? input.search : "",
    kind:
      input.kind === "all"
        ? "all"
        : (equipmentKinds.find((kind) => kind.value === input.kind)?.value ??
          defaultsEquipmentQuery.kind),
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort:
      input.sort === "name" || input.sort === "damage-desc"
        ? input.sort
        : "level-asc",
  };
}
export function equipmentEntityId(item: Pick<Equipment, "id">): string {
  return item.id;
}
export function getEquipment(
  profile: MobileEquipmentProfile,
  id: string,
): Equipment | undefined {
  return profile.items.find((item) => item.id === id);
}
function compareNullable(
  left: number | null,
  right: number | null,
  descending = false,
): number {
  if (left === null) {
    return right === null ? 0 : 1;
  }
  if (right === null) {
    return -1;
  }
  return descending ? right - left : left - right;
}
export interface EquipmentListResult {
  readonly pinned: readonly Equipment[];
  readonly others: readonly Equipment[];
  readonly total: number;
}
/** Search/order/pin grouping accepts current projected facts; no equipment formulas. */
export function queryEquipment(
  profile: MobileEquipmentProfile,
  query:
    | EquipmentQuery
    | (TrinketQuery & { readonly kind: "trinket"; readonly sort: "name" }),
  pinnedIds: readonly string[],
): EquipmentListResult {
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const pins = new Set(pinnedIds);
  const items = profile.items.filter(
    (item) =>
      (query.kind === "all" || item.kind === query.kind) &&
      (!("reforge" in query) ||
        query.reforge === "all" ||
        item.trinket?.reforge.status === query.reforge) &&
      (query.contentPack === "all" || item.contentPack === query.contentPack) &&
      (!search ||
        [item.name, item.en, item.id].some((value) =>
          value?.toLocaleLowerCase("zh-CN").includes(search),
        )),
  );
  items.sort(
    (left, right) =>
      (query.sort === "level-asc"
        ? compareNullable(left.level, right.level)
        : query.sort === "damage-desc"
          ? compareNullable(left.stats.maxDamage, right.stats.maxDamage, true)
          : 0) ||
      left.name.localeCompare(right.name, "zh-CN") ||
      left.id.localeCompare(right.id),
  );
  return {
    pinned: items.filter((item) => pins.has(item.id)),
    others: items.filter((item) => !pins.has(item.id)),
    total: items.length,
  };
}
