import { formatNumber } from "../../../../core/shared/format-number.mjs";
import type {
  ArtisanCase,
  ArtisanReference,
  ArtisanItem,
  ArtisanQuality,
} from "../../../../core/domains/artisan/contracts";
export function numberText(value: number): string {
  return formatNumber(value, 4);
}
export function qualityLabel(value: ArtisanQuality | null): string {
  return value === 0
    ? "普通品质"
    : value === 1
      ? "银星品质"
      : value === 2
        ? "金星品质"
        : value === 4
          ? "铱星品质"
          : "不适用／未核实";
}
export function referenceName(
  id: string | null,
  references: ReadonlyMap<string, ArtisanReference>,
  items: ReadonlyMap<string, ArtisanItem>,
): string {
  return id === null
    ? "无"
    : (references.get(id)?.name ?? items.get(id)?.name ?? "名称未收录");
}
export function rangeText(
  min: number | null,
  max: number | null,
  unit = "",
): string {
  return min === null || max === null
    ? "尚未核实"
    : (min === max
        ? numberText(min)
        : numberText(min) + "–" + numberText(max)) + unit;
}
export function timeText(time: ArtisanCase["time"]): string {
  const parts: string[] = [];
  if (time.minutes !== null) {
    parts.push(numberText(time.minutes) + " 游戏分钟");
  }
  if (time.calendarDays !== null) {
    parts.push(numberText(time.calendarDays) + " 日历日");
  }
  if (time.agingDays !== null) {
    parts.push("熟成 " + numberText(time.agingDays) + " 日历日");
  }
  if (time.onlyOvernight) {
    parts.push("仅夜间完成");
  }
  if (time.pausedDuring.length) {
    parts.push(time.pausedDuring.join("、"));
  }
  return parts.join("；") || "尚未核实";
}
