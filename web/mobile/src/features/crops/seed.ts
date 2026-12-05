import type {
  Crop,
  CropPlanting,
  SeedDetail,
  CropSeed,
  PlantingSettings,
  CropFertilizer,
} from "../../../../core/domains/crops/contracts";
import { selectCropGrowth } from "../../../../core/domains/crops/catalogue";
import type { SeedCostReference } from "../../../../core/domains/crops/seed-catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { money } from "./labels";

function amountRange(range: readonly [number, number]): string {
  return range[0] === range[1]
    ? money(range[0])
    : `${money(range[0])}–${money(range[1])}`;
}

/** Both seed entry points use the same structured cost reference. */
export function seedCostSummary(
  seed: CropSeed,
  reference: SeedCostReference | null,
): string {
  if (reference && reference.kind !== "material") {
    return `${amountRange(reference.range)} g`;
  }
  if (reference?.kind === "material") {
    const material = reference.materials[0];
    return reference.materials.length === 1 && material
      ? `${material.name} × ${amountRange(material.range)}`
      : "多种获取材料";
  }
  if (seed.acquisition.offers.length) {
    return "依获取方式";
  }
  return seed.acquisition.methods.length ? "查看获取方式" : "暂无获取资料";
}

export function seedCostLabel(reference: SeedCostReference | null): string {
  if (reference?.kind === "limited-gold") {
    return "随机／限量报价";
  }
  if (reference?.kind !== "material") {
    return "种子价格";
  }
  if (reference.source === "crafting") {
    return "制作成本";
  }
  if (reference.source === "trade") {
    return "兑换成本";
  }
  return "获取成本";
}

function days(values: readonly number[]): string {
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  return minimum === maximum ? `${minimum} 天` : `${minimum}–${maximum} 天`;
}

function regrowth(records: readonly CropPlanting[]): string {
  const repeat = records.flatMap((planting) =>
    planting.regrowDays === null ? [] : [planting.regrowDays],
  );
  if (!repeat.length) {
    return "—";
  }
  return repeat.length === records.length ? days(repeat) : "依收获方式";
}

function harvestLabel(id: string): string {
  if (id === "early-harvest") {
    return "提前收获";
  }
  if (id === "normal") {
    return "成熟收获";
  }
  return "其他收获方式";
}

/** Seed-page reading projection: native relationships stay in the core. */
export function seedPresentation(
  detail: SeedDetail,
  professions: ProfessionSelections,
  settings: PlantingSettings,
  fertilizers: readonly CropFertilizer[],
): {
  readonly crops: readonly Crop[];
  readonly growth: string;
  readonly regrow: string;
  readonly rules: readonly { readonly id: string; readonly text: string }[];
  readonly notes: readonly string[];
} {
  const records = detail.plantings.map(({ planting }) => planting);
  const byRule = new Map<string, CropPlanting[]>();
  for (const planting of records) {
    const group = byRule.get(planting.ruleId) ?? [];
    group.push(planting);
    byRule.set(planting.ruleId, group);
  }
  const growthDays = (planting: CropPlanting) =>
    selectCropGrowth(planting, professions, settings, fertilizers).days;
  const rules =
    byRule.size > 1
      ? [...byRule].map(([id, group]) => {
          const growth = days(group.map(growthDays));
          const repeat = group.every((planting) => planting.regrowDays === null)
            ? "单次收获"
            : `复收 ${regrowth(group)}`;
          return {
            id,
            text: `${harvestLabel(id)}：生长 ${growth}；${repeat}。`,
          };
        })
      : [];
  const notes = [
    ...new Set(records.flatMap((planting) => planting.cultivationNotes)),
  ];
  if (
    records.some(
      (planting) => planting.special && !planting.cultivationNotes.length,
    )
  ) {
    notes.push("存在额外种植限制，当前资料尚未收录完整说明。");
  }
  return {
    crops: [
      ...new Map(detail.plantings.map(({ crop }) => [crop.id, crop])).values(),
    ],
    growth: days(records.map(growthDays)),
    regrow: regrowth(records),
    rules,
    notes,
  };
}
