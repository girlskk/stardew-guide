import type {
  Crop,
  CropPlanting,
  SeedDetail,
  CropSeed,
  PlantingSettings,
  CropFertilizer,
} from "../../../../core/domains/crops/contracts";
import {
  selectCropGrowth,
  seedPurchaseRange,
} from "../../../../core/domains/crops/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { money } from "./labels";

/** Both seed entry points read the same recorded quote summary. */
export function seedPurchaseSummary(seed: CropSeed): string {
  const range = seedPurchaseRange(seed);
  if (range)
    return range[0] === range[1]
      ? `${money(range[0])} g`
      : `${money(range[0])}–${money(range[1])} g`;
  if (seed.acquisition.offers.length)
    return seed.acquisition.offers.every((offer) => offer.kind === "trade")
      ? "兑换获取"
      : "依获取方式";
  return "当前资料未明确";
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
  if (!repeat.length) return "—";
  return repeat.length === records.length ? days(repeat) : "依收获方式";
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
  readonly singleHarvest: boolean;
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
  const rules =
    byRule.size > 1
      ? [...byRule].map(([id, group]) => ({
          id,
          text: `${id === "early-harvest" ? "提前收获" : id === "normal" ? "成熟收获" : "其他收获方式"}：生长 ${days(group.map((planting) => selectCropGrowth(planting, professions, settings, fertilizers).days))}；${group.every((planting) => planting.regrowDays === null) ? "单次收获" : `复收 ${regrowth(group)}`}。`,
        }))
      : [];
  const notes = [
    ...new Set(records.flatMap((planting) => planting.cultivationNotes)),
  ];
  if (
    records.some(
      (planting) => planting.special && !planting.cultivationNotes.length,
    )
  )
    notes.push("存在额外种植限制，当前资料尚未收录完整说明。");
  return {
    crops: [
      ...new Map(detail.plantings.map(({ crop }) => [crop.id, crop])).values(),
    ],
    growth: days(
      records.map(
        (planting) =>
          selectCropGrowth(planting, professions, settings, fertilizers).days,
      ),
    ),
    regrow: regrowth(records),
    singleHarvest: records.every((planting) => planting.regrowDays === null),
    rules,
    notes,
  };
}
