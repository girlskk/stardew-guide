import type {
  Crop,
  CropQuery,
  PlantingSettings,
  CropFertilizer,
} from "../../../../core/domains/crops/contracts";
import {
  cropSeasons,
  summarizePlantingGrowth,
  type GrowthSummary,
} from "../../../../core/domains/crops/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";

export const seasons: readonly {
  value: CropQuery["season"];
  label: string;
  mark: string;
}[] = [
  { value: "all", label: "全部", mark: "全" },
  { value: "spring", label: "春季", mark: "春" },
  { value: "summer", label: "夏季", mark: "夏" },
  { value: "fall", label: "秋季", mark: "秋" },
  { value: "winter", label: "冬季", mark: "冬" },
  { value: "special", label: "种植限制", mark: "限" },
];

export const sorts: readonly { value: CropQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
];

export function seasonLabel(value: string): string {
  return seasons.find((season) => season.value === value)?.label ?? value;
}

export function money(value: number): string {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}

function dayRange(values: readonly number[]): string {
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  return minimum === maximum ? `${minimum}` : `${minimum}–${maximum}`;
}

export function maturityLabel(
  crop: Crop,
  professions: ProfessionSelections,
  settings: PlantingSettings,
  fertilizers: readonly CropFertilizer[],
): string {
  const summary = summarizePlantingGrowth(
    crop.plantings,
    professions,
    settings,
    fertilizers,
  );
  return summary.days ? `${dayRange(summary.days)} 天` : "未明确";
}

export function regrowLabel(crop: Crop): string {
  const regrow = crop.plantings
    .map((item) => item.regrowDays)
    .filter((value): value is number => value !== null);
  if (!crop.plantings.length) return "未明确";
  if (!regrow.length) return "单次收获";
  return regrow.length === crop.plantings.length
    ? `${dayRange(regrow)} 天`
    : "部分可复收";
}

/** Reading summaries only; filtering and price choice stay in the crop core. */
export function growthSummaryText(summary: GrowthSummary): string {
  if (!summary.days) return "种植资料未明确";
  const maturity = `${dayRange(summary.days)} 天成熟`;
  if (!summary.regrowDays) return `${maturity} · 单次收获`;
  if (summary.partialRegrow) return `${maturity} · 部分种植可复收`;
  return `${maturity} · 每 ${dayRange(summary.regrowDays)} 天复收`;
}

export function growingSeasons(crop: Crop): string {
  const values = new Set(crop.plantings.flatMap((item) => item.seasons));
  return cropSeasons
    .filter((season) => values.has(season))
    .map(seasonLabel)
    .join(" · ");
}
