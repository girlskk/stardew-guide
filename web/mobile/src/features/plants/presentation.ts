import type {
  PlantItem,
  PlantViewKind,
  WoodyPlant,
} from "../../../../core/domains/plants/contracts";
import type { PlantListEntry } from "../../../../core/domains/plants/catalogue";
import { growthSummaryText } from "../crops/labels";
import { openDetail } from "../../ui/components";
export const plantLabels: Readonly<Record<PlantViewKind, string>> = {
  flower: "花",
  tree: "树",
  bush: "灌木",
};
export const plantMembershipLabels: Readonly<
  Record<PlantItem["memberships"][number]["kind"], string>
> = {
  flower: "花",
  herb: "草药",
};
export function openPlantItem(item: PlantItem): void {
  openDetail(
    item.detail.kind === "plant-item" ? "plant-item" : item.detail.kind,
    item.detail.kind === "plant-item"
      ? item.detail.id
      : item.detail.id.slice(3),
  );
}
export function openPlantEntry(entry: PlantListEntry): void {
  if (entry.item) openPlantItem(entry.item);
  else if (entry.plant) openDetail("plant", entry.plant.id);
}
export function rangeText(
  range: readonly [number, number] | null,
  unit = "",
): string {
  return range === null
    ? "尚未核实"
    : (range[0] === range[1] ? String(range[0]) : range[0] + "–" + range[1]) +
        unit;
}
export function entryGrowthText(entry: PlantListEntry): string {
  const growth = entry.growth;
  return growth.kind === "annual"
    ? growthSummaryText(growth.summary)
    : growth.kind === "fixed"
      ? growth.days + " 天长成"
      : growth.kind === "random"
        ? "按阶段随机生长"
        : "生长资料未明确";
}
export function woodyKindLabel(kind: WoodyPlant["kind"]): string {
  return kind === "wild-tree"
    ? "野树"
    : kind === "fruit-tree"
      ? "果树"
      : "灌木";
}
export function percentText(value: number | null): string {
  return value === null
    ? "尚未核实"
    : (value * 100).toLocaleString("zh-CN", { maximumFractionDigits: 4 }) + "%";
}
