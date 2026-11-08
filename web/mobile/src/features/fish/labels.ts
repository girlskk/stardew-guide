import type { FishQuery } from "../../../../core/domains/fish/contracts";

export const seasons: readonly { value: FishQuery["season"]; label: string }[] =
  [
    { value: "all", label: "全部季节" },
    { value: "spring", label: "春季" },
    { value: "summer", label: "夏季" },
    { value: "fall", label: "秋季" },
    { value: "winter", label: "冬季" },
  ];

export const sorts: readonly { value: FishQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
];

export function seasonLabel(value: string): string {
  return seasons.find((option) => option.value === value)?.label ?? value;
}

export function money(value: number): string {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}
