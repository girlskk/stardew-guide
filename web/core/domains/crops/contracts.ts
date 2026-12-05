export type CropProfileId = "vanilla" | "modded";
export type CropSeason = "spring" | "summer" | "fall" | "winter";
export type CropQualityValues = readonly [number, number, number, number];
/** Gold per item, normal/silver/gold/iridium; Python owns sale arithmetic. */
export type CropPriceMatrix = readonly [CropQualityValues, CropQualityValues];
export type FertilizerId =
  | "none"
  | "368"
  | "369"
  | "919"
  | "370"
  | "371"
  | "920"
  | "465"
  | "466"
  | "918";
export type GrowthFertilizerId = "none" | "465" | "466" | "918";
export interface PlantingSettings {
  readonly fertilizerId: FertilizerId;
  readonly paddyWatered: boolean;
}
export interface CropFertilizer {
  readonly id: FertilizerId;
  readonly name: string;
  readonly speedScenarioId: GrowthFertilizerId;
  readonly sourceRefs: readonly string[];
}
/** Fertilizer-major, then agriculturist, then paddy; each cell is [game days, applied mask (1/2/4)]. */
export interface CropGrowth {
  readonly axes: {
    readonly fertilizer: readonly ["none", "465", "466", "918"];
    readonly agriculturist: readonly [false, true];
    readonly paddy: readonly [false, true];
  };
  readonly cells: readonly (readonly [number, number])[];
}

export interface SeedOffer {
  readonly id: string;
  readonly shopId: string;
  readonly shop: string;
  readonly kind: "gold" | "trade";
  /** Gold per seed. Null is an unresolved quote, never a free purchase. */
  readonly price: number | null;
  readonly priceRange: readonly [number, number] | null;
  readonly trade: {
    readonly id: string;
    readonly name: string;
    readonly amount: number;
  } | null;
  readonly conditions: readonly string[];
  readonly limited: boolean;
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface SeedMethodMaterialCost {
  readonly id: string;
  readonly name: string;
  /** Material units per seed produced. */
  readonly amount: number;
  readonly profession: {
    readonly id: string;
    readonly name: string;
    readonly amount: number;
  };
}

export interface SeedMethod {
  readonly id: string;
  readonly label: string;
  readonly notes: readonly string[];
  readonly materialCost: SeedMethodMaterialCost | null;
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface SeedAcquisition {
  readonly coverage: "partial" | "unknown";
  readonly offers: readonly SeedOffer[];
  readonly methods: readonly SeedMethod[];
}

export interface CropSeed {
  /** Unqualified native object ID; names are display/search only. */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly description: string;
  /** Ordinary seed object sale value, gold per seed, or null if unknown. */
  readonly salePrice: number | null;
  readonly acquisition: SeedAcquisition;
  readonly sourceRefs: readonly string[];
}
export interface CropPlanting {
  /** JSON ["crop-harvest", seed.id, ruleId, crop.id]. */
  readonly id: string;
  readonly ruleId: string;
  readonly seed: CropSeed;
  readonly seasons: readonly CropSeason[];
  /** True when native Data/Crops supplies PlantableLocationRules. */
  readonly special: boolean;
  /** Base growth and regrowth in game days, without speed modifiers. */
  readonly growthDays: number;
  /** All current speed conditions and explicit Python-owned applied effects. */
  readonly growth: CropGrowth;
  readonly regrowDays: number | null;
  /** Harvestable normal/silver/gold/iridium bits (1/2/4/8); null is unverified. */
  readonly qualityMask: number | null;
  /** Farming XP per successful manual harvest; null is an unverified path. */
  readonly harvestExperience: number | null;
  readonly sickle: boolean;
  readonly trellis: boolean;
  /** Cultivation conditions and practical harvest choices stated once per rule. */
  readonly cultivationNotes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface CropUse {
  readonly id: string;
  readonly kind: "cooking" | "crafting" | "tailoring" | "quest" | "bundle";
  readonly label: string;
  /** Every dependency must be present for the recorded use to be visible. */
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface Crop {
  /** Unqualified native harvest object ID; cross-category pins use (O). */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly categoryId: number;
  readonly categoryLabel: string;
  readonly base: number;
  readonly prices: CropPriceMatrix;
  /** Energy/health per item and quality; null explicitly means inedible. */
  readonly restoration: {
    readonly energy: CropQualityValues;
    readonly health: CropQualityValues;
  } | null;
  readonly description: string;
  readonly notes: readonly string[];
  readonly plantings: readonly CropPlanting[];
  readonly uses: readonly CropUse[];
  /** An empty recorded list is not evidence that no uses exist. */
  readonly usesCoverage: "partial";
  readonly sourceRefs: readonly string[];
}
export interface MobileCropProfile {
  readonly profile: CropProfileId;
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly crops: readonly Crop[];
  readonly fertilizers: readonly CropFertilizer[];
}
export interface MobileCropData {
  readonly profiles: Readonly<Record<CropProfileId, MobileCropProfile>>;
  /** Vanilla harvests removed by a confirmed native patch in the full Mod profile. */
  readonly cropAlternatives: readonly {
    readonly withoutPack: string;
    readonly crop: Crop;
  }[];
}
export interface SeedDetail {
  readonly seed: CropSeed;
  /** Current visible crop relationships; each preserves its native planting rule. */
  readonly plantings: readonly {
    readonly crop: Crop;
    readonly planting: CropPlanting;
  }[];
}
export interface CropQuery {
  readonly harvestType: "all" | "single" | "repeat";
  readonly search: string;
  readonly season: "all" | CropSeason | "special";
  readonly contentPack: string;
  readonly sort: "price-desc" | "growth-asc";
}
export interface CropConditions {
  readonly tiller: boolean;
  readonly agriculturist: boolean;
}
