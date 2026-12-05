import type { ProfessionSelections } from "../professions/catalogue";
import type {
  Crop,
  CropConditions,
  CropPlanting,
  CropQuery,
  CropQualityValues,
  CropSeason,
  MobileCropProfile,
  SeedDetail,
  CropSeed,
  CropFertilizer,
  FertilizerId,
  PlantingSettings,
} from "./contracts";

export const fertilizerIds: readonly FertilizerId[] = [
  "none",
  "368",
  "369",
  "919",
  "370",
  "371",
  "920",
  "465",
  "466",
  "918",
];
export const defaultsPlantingSettings: PlantingSettings = Object.freeze({
  fertilizerId: "none",
  paddyWatered: true,
});
export function normalizePlantingSettings(value: unknown): PlantingSettings {
  const input =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    fertilizerId:
      fertilizerIds.find((id) => id === input.fertilizerId) ??
      defaultsPlantingSettings.fertilizerId,
    paddyWatered:
      typeof input.paddyWatered === "boolean"
        ? input.paddyWatered
        : defaultsPlantingSettings.paddyWatered,
  };
}

export const cropSeasons: readonly CropSeason[] = [
  "spring",
  "summer",
  "fall",
  "winter",
];
export const defaultsCropQuery: CropQuery = Object.freeze({
  harvestType: "all",
  search: "",
  season: "all",
  contentPack: "all",
  sort: "price-desc",
});

export function normalizeHarvestType(value: unknown): CropQuery["harvestType"] {
  return value === "single" || value === "repeat" ? value : "all";
}

export function matchesPlanting(
  planting: CropPlanting,
  { season, harvestType }: Pick<CropQuery, "season" | "harvestType">,
) {
  const type = (planting.regrowDays ?? 0) > 0 ? "repeat" : "single";
  return (
    (harvestType === "all" || harvestType === type) &&
    (season === "all" ||
      (season === "special"
        ? planting.special
        : planting.seasons.includes(season)))
  );
}

export function normalizeCropQuery(value: unknown): CropQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsCropQuery };
  }
  const input = value as Record<string, unknown>;
  return {
    harvestType: normalizeHarvestType(input.harvestType),
    search: typeof input.search === "string" ? input.search : "",
    season:
      input.season === "special"
        ? "special"
        : (cropSeasons.find((season) => season === input.season) ?? "all"),
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    sort: input.sort === "growth-asc" ? input.sort : "price-desc",
  };
}

export function cropEntityId(crop: Pick<Crop, "id">): string {
  return `(O)${crop.id}`;
}

/** Selections are already normalized by the public profession boundary. */
export function cropConditions(
  professions: ProfessionSelections,
): CropConditions {
  return {
    tiller: professions.farming.level5 === "1",
    agriculturist:
      professions.farming.level5 === "1" && professions.farming.level10 === "5",
  };
}

/** Select the authoritative row; do not repeat the game's sale formula here. */
export function selectCropPrices(
  crop: Crop,
  professions: ProfessionSelections,
): CropQualityValues {
  return crop.prices[cropConditions(professions).tiller ? 1 : 0];
}

/** Keep a quality when any of the visible planting paths can yield it. */
export function cropQualityCells<T>(
  plantings: readonly Pick<CropPlanting, "qualityMask">[],
  values: readonly [T, T, T, T],
): readonly [T | null, T | null, T | null, T | null] {
  const available = plantings.reduce(
    (mask, row) => mask | (row.qualityMask ?? 0),
    0,
  );
  return [
    available & 1 ? values[0] : null,
    available & 2 ? values[1] : null,
    available & 4 ? values[2] : null,
    available & 8 ? values[3] : null,
  ];
}

const paddyAppliedBit = 4;

/** Python owns growth_calendar, including stage rounding and early harvest. */
export function selectCropGrowth(
  planting: Pick<CropPlanting, "growth">,
  professions: ProfessionSelections,
  settings: PlantingSettings,
  fertilizers: readonly CropFertilizer[],
): GrowthSelection {
  const fertilizer = fertilizers.find(
    (row) => row.id === settings.fertilizerId,
  );
  if (!fertilizer) {
    throw new Error("Unsupported current planting fertilizer");
  }
  const f = planting.growth.axes.fertilizer.indexOf(fertilizer.speedScenarioId);
  const a = cropConditions(professions).agriculturist ? 1 : 0;
  const p = settings.paddyWatered ? 1 : 0;
  const cell = planting.growth.cells[f * 4 + a * 2 + p];
  if (!cell) {
    throw new Error("Missing current crop growth scenario");
  }
  return {
    days: cell[0],
    applied: {
      agriculturist: (cell[1] & 1) !== 0,
      fertilizer: (cell[1] & 2) !== 0,
      paddy: (cell[1] & paddyAppliedBit) !== 0,
    },
  };
}
export interface GrowthSelection {
  readonly days: number;
  readonly applied: {
    readonly agriculturist: boolean;
    readonly fertilizer: boolean;
    readonly paddy: boolean;
  };
}
interface EffectStatus {
  readonly active: boolean;
  readonly partial: boolean;
}

export interface GrowthSummary {
  readonly days: readonly [number, number] | null;
  readonly regrowDays: readonly [number, number] | null;
  readonly partialRegrow: boolean;
  readonly effects: {
    readonly agriculturist: EffectStatus;
    readonly fertilizer: EffectStatus;
    readonly paddy: EffectStatus & { readonly applicable: boolean };
  };
}
export function summarizePlantingGrowth(
  plantings: readonly Pick<CropPlanting, "growth" | "regrowDays">[],
  professions: ProfessionSelections,
  settings: PlantingSettings,
  fertilizers: readonly CropFertilizer[],
): GrowthSummary {
  const selected = plantings.map((row) =>
    selectCropGrowth(row, professions, settings, fertilizers),
  );
  const days = selected.map((row) => row.days);
  const regrow = plantings.flatMap((row) =>
    row.regrowDays === null ? [] : [row.regrowDays],
  );
  const effect = (key: keyof GrowthSelection["applied"]) => {
    const count = selected.filter((row) => row.applied[key]).length;
    return { active: count > 0, partial: count > 0 && count < selected.length };
  };
  return {
    days: days.length ? [Math.min(...days), Math.max(...days)] : null,
    regrowDays: regrow.length
      ? [Math.min(...regrow), Math.max(...regrow)]
      : null,
    partialRegrow: regrow.length > 0 && regrow.length < plantings.length,
    effects: {
      agriculturist: effect("agriculturist"),
      fertilizer: effect("fertilizer"),
      paddy: {
        ...effect("paddy"),
        applicable: plantings.some(({ growth }) =>
          growth.cells.some(([, mask]) => (mask & paddyAppliedBit) !== 0),
        ),
      },
    },
  };
}

export interface CropListItem {
  readonly crop: Crop;
  /** Current profession, normal quality, gold per item: also the sort value. */
  readonly price: number;
}
export interface CropListResult {
  readonly pinned: readonly CropListItem[];
  readonly others: readonly CropListItem[];
  readonly total: number;
}

/** The flower category has its own product entry; facts retain native identity. */
export function queryCrops(
  profile: MobileCropProfile,
  query: CropQuery,
  professions: ProfessionSelections,
  pinnedIds: readonly string[],
  plantingSettings: PlantingSettings,
): CropListResult {
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const pins = new Set(pinnedIds);
  const entries = profile.crops
    .filter((crop) => {
      if (crop.categoryId === -80) {
        return false;
      }
      if (
        query.contentPack !== "all" &&
        crop.contentPack !== query.contentPack
      ) {
        return false;
      }
      const matches = (part: string) =>
        part.toLocaleLowerCase("zh-CN").includes(search);
      const cropMatches =
        !search ||
        [crop.name, crop.en, crop.id, cropEntityId(crop)].some(matches);
      return crop.plantings.some(
        (planting) =>
          matchesPlanting(planting, query) &&
          (cropMatches ||
            [
              planting.seed.name,
              planting.seed.en,
              planting.seed.id,
              `(O)${planting.seed.id}`,
            ].some(matches)),
      );
    })
    .map((crop) => ({
      crop,
      price: selectCropPrices(crop, professions)[0],
      minimumDays:
        query.sort === "growth-asc"
          ? Math.min(
              ...crop.plantings.map(
                (planting) =>
                  selectCropGrowth(
                    planting,
                    professions,
                    plantingSettings,
                    profile.fertilizers,
                  ).days,
              ),
            )
          : 0,
    }));
  entries.sort((left, right) => {
    const order =
      query.sort === "growth-asc"
        ? left.minimumDays - right.minimumDays
        : right.price - left.price;
    return (
      order ||
      left.crop.name.localeCompare(right.crop.name, "zh-CN") ||
      left.crop.id.localeCompare(right.crop.id)
    );
  });
  return {
    pinned: entries.filter(({ crop }) => pins.has(cropEntityId(crop))),
    others: entries.filter(({ crop }) => !pins.has(cropEntityId(crop))),
    total: entries.length,
  };
}

export function getCrop(
  profile: MobileCropProfile,
  id: string,
): Crop | undefined {
  return profile.crops.find((crop) => crop.id === id);
}

/** Locate a seed by native ID in the current content projection, never a name. */
export function getSeed(
  profile: MobileCropProfile,
  id: string,
): SeedDetail | undefined {
  const plantings = profile.crops.flatMap((crop) =>
    crop.plantings
      .filter((planting) => planting.seed.id === id)
      .map((planting) => ({ crop, planting })),
  );
  const seed = plantings[0]?.planting.seed;
  return seed ? { seed, plantings } : undefined;
}

export { parseMobileCropData } from "./validation";

/** Display summary of recorded repeatable gold quotes, not an unlock check. */
export function seedPurchaseRange(
  seed: CropSeed,
): readonly [number, number] | null {
  const prices = seed.acquisition.offers
    .filter(
      (offer) =>
        offer.kind === "gold" && !offer.limited && offer.price !== null,
    )
    .map((offer) => offer.price as number);
  return prices.length ? [Math.min(...prices), Math.max(...prices)] : null;
}
