import type {
  CropFertilizer,
  CropGrowth,
  CropPlanting,
  PlantingSettings,
  SeedOffer,
} from "../crops/contracts";
import type { ProfessionSelections } from "../professions/catalogue";

export const plantViewKinds = ["flower", "tree", "bush"] as const;
export type PlantViewKind = (typeof plantViewKinds)[number];
export type PlantSeason = "spring" | "summer" | "fall" | "winter";
export type PlantValues = readonly [number, number, number, number];
export interface PlantQuery {
  readonly search: string;
  readonly season: "all" | PlantSeason | "special";
  readonly flowerAcquisition: "all" | "crop" | "forage";
  readonly contentPack: string;
  readonly sort: "price-desc" | "growth-asc";
}
export interface PlantConditions {
  readonly professions: ProfessionSelections;
  readonly plantingSettings: PlantingSettings;
  readonly bearKnowledge: boolean;
}
export interface PlantBuff {
  readonly id: string;
  readonly label: string;
  readonly attributes: Readonly<Record<string, number>>;
  readonly duration: {
    readonly kind: "day" | "timed" | "none";
    readonly milliseconds: number | null;
  };
  readonly regen: {
    readonly healthPerSecond: number;
    readonly energyPerSecond: number;
  };
  readonly isDebuff: boolean;
}
export interface PlantAnnualSummary {
  readonly plantings: readonly {
    readonly id: string;
    readonly seedId: string;
    readonly name: string;
    readonly seasons: readonly PlantSeason[];
    readonly special: boolean;
    readonly growthDays: number;
    readonly growth: CropGrowth;
    readonly regrowDays: number | null;
    readonly sickle: boolean;
    readonly trellis: boolean;
    readonly harvestExperience: number | null;
    readonly qualityMask: CropPlanting["qualityMask"];
  }[];
}
export interface PlantItem {
  readonly id: string;
  readonly name: string;
  readonly en: string | null;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly description: string;
  readonly categoryId: number;
  readonly memberships: readonly {
    readonly kind: "flower" | "herb";
    readonly requires: readonly string[];
    readonly sourceRefs: readonly string[];
  }[];
  readonly base: number;
  readonly prices: Readonly<
    Record<"none" | "tiller" | "bear" | "tillerBear", PlantValues>
  >;
  readonly restoration: {
    readonly energy: PlantValues;
    readonly health: PlantValues;
  } | null;
  readonly buffs: readonly PlantBuff[];
  readonly annual: PlantAnnualSummary | null;
  readonly forage: {
    readonly sources: readonly {
      readonly id: string;
      readonly seasons: readonly PlantSeason[];
      readonly special: boolean;
      readonly requires: readonly string[];
      readonly sourceRefs: readonly string[];
    }[];
  } | null;
  readonly producerIds: readonly string[];
  readonly detail: {
    readonly kind: "crop" | "forage" | "plant-item";
    readonly id: string;
  };
  readonly sourceRefs: readonly string[];
}
export interface WoodyPlant {
  readonly id: string;
  readonly nativeId: string;
  readonly kind: "wild-tree" | "fruit-tree" | "bush";
  readonly name: string;
  readonly en: string | null;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly icon: string | null;
  readonly description: string;
  readonly seedItemIds: readonly string[];
  readonly growth: {
    readonly kind: "fixed" | "random-stages" | "unknown";
    readonly days: number | null;
    readonly growthChance: number | null;
    readonly fertilizedGrowthChance: number | null;
    readonly treeFertilizer: "effective" | "not-applicable" | "unknown";
    readonly notes: readonly string[];
    readonly sourceRefs: readonly string[];
  };
  readonly production: readonly {
    readonly id: string;
    readonly itemIds: readonly string[];
    readonly minCount: number | null;
    readonly maxCount: number | null;
    readonly chance: number | null;
    readonly seasons: readonly PlantSeason[];
    readonly dates: readonly number[] | null;
    readonly intervalDays: number | null;
    readonly qualityMask: CropPlanting["qualityMask"];
    readonly qualityText: string;
    readonly conditions: readonly string[];
    readonly notes: readonly string[];
    readonly requires: readonly string[];
    readonly sourceRefs: readonly string[];
  }[];
  readonly acquisition: {
    readonly coverage: "known" | "partial" | "unknown";
    readonly offers: readonly SeedOffer[];
    readonly methods: readonly {
      readonly id: string;
      readonly mode: "method" | "shop-access" | "shop-alternative";
      readonly shopId: string | null;
      readonly label: string;
      readonly cost: string | null;
      readonly notes: readonly string[];
      readonly contentPacks: readonly string[];
    }[];
    readonly sourceRefs: readonly string[];
  };
  readonly notes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface MobilePlantsProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly fertilizers: readonly CropFertilizer[];
  readonly items: readonly PlantItem[];
  readonly plants: readonly WoodyPlant[];
  readonly coverage: {
    readonly kind: "partial";
    readonly notes: readonly string[];
    readonly sourceRefs: readonly string[];
  };
}
export interface MobilePlantsData {
  readonly profiles: Readonly<
    Record<"vanilla" | "modded", MobilePlantsProfile>
  >;
}
