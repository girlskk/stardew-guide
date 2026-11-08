import type {
  Forage,
  ForageQuery,
  ForageSeason,
} from "../../../../core/domains/forage/contracts";

export const seasons: readonly {
  value: ForageQuery["season"];
  label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "spring", label: "春季" },
  { value: "summer", label: "夏季" },
  { value: "fall", label: "秋季" },
  { value: "winter", label: "冬季" },
  { value: "special", label: "特殊" },
];

export const sorts: readonly { value: ForageQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
];

export const seasonOrder: readonly ForageSeason[] = [
  "spring",
  "summer",
  "fall",
  "winter",
];

export function seasonLabel(value: string): string {
  return seasons.find((season) => season.value === value)?.label ?? value;
}

export function money(value: number): string {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}

/** Presentation summaries only; filtering and prices belong to core. */
export function itemSeasons(item: Forage): readonly ForageSeason[] {
  const known = new Set(item.sources.flatMap((source) => source.seasons));
  return seasonOrder.filter((season) => known.has(season));
}

export function seasonSummary(item: Forage): string {
  const values = itemSeasons(item).map(seasonLabel);
  if (item.sources.some((source) => source.special)) values.push("特殊条件");
  return values.join(" · ") || "季节未明确";
}

export function locationSummary(item: Forage): string {
  const locations = [
    ...new Map(
      item.sources.map((source) => [source.locationId, source.location]),
    ).values(),
  ];
  if (!locations.length) return "出现地点尚未收录";
  return locations.length <= 2
    ? locations.join("、")
    : `${locations.slice(0, 2).join("、")}等 ${locations.length} 处`;
}
