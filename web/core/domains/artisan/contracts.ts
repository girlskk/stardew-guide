import type { CropSeason } from "../crops/contracts";
import type { ProfessionSelections } from "../professions/catalogue";
export interface ArtisanEvents {
  readonly susan: boolean;
  readonly morganAnimalGoods: boolean;
  readonly morganAnimalGoodsCurrent: boolean;
  readonly marnieCheese: boolean;
  readonly sigMansplainsHoney: boolean;
}
export interface ArtisanConditions {
  readonly professions: ProfessionSelections;
  readonly rivera: boolean;
  readonly artisanEvents: ArtisanEvents;
  readonly selectedMods: readonly string[];
}
export interface ArtisanQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly deviceId: string;
}
export type ArtisanQuality = 0 | 1 | 2 | 4;
export interface ArtisanItem {
  readonly honey: boolean;
  readonly id: string;
  readonly name: string;
  readonly en: string | null;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly icon: string | null;
  readonly description: string;
  readonly variantIds: readonly string[];
  readonly branchIds: readonly string[];
}
export interface ArtisanReference {
  readonly id: string;
  readonly name: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly detailKind:
    "crop" | "fish" | "forage" | "artisan" | "animal-product" | null;
}
export interface ArtisanVariant {
  readonly id: string;
  readonly groupId: string;
  readonly itemId: string;
  readonly name: string;
  readonly preserve: string | null;
  readonly quality: ArtisanQuality;
  readonly contentPacks: readonly string[];
  readonly description: string;
  readonly sourceKind: "reference" | "production";
  readonly priceOrigin: string | null;
  readonly edibility: "edible" | "inedible" | "unknown";
  readonly base: number | null;
  readonly prices: {
    readonly farming: Readonly<
      Record<"none" | "nonartisan" | "artisan" | "rancher", number | null>
    >;
    readonly fishing: null | {
      readonly ordinary: readonly [
        readonly [number, number, number],
        readonly [number, number, number],
      ];
      readonly rivera: readonly [
        readonly [number, number, number],
        readonly [number, number, number],
      ];
    };
  };
  readonly restoration: null | {
    readonly energy: number | null;
    readonly health: number | null;
  };
  readonly buffs: readonly {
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
  }[];
  readonly actions: readonly { readonly id: string; readonly text: string }[];
  readonly when: Readonly<Partial<ArtisanEvents>>;
  readonly sourceCaseIds: readonly string[];
  readonly sourceRefs: readonly string[];
}

export type ArtisanJson =
  | string
  | number
  | boolean
  | null
  | readonly ArtisanJson[]
  | { readonly [key: string]: ArtisanJson };
export interface ArtisanCase {
  readonly id: string;
  readonly groupId: string;
  readonly variantIds: readonly string[];
  readonly when: Readonly<Partial<ArtisanEvents>>;
  readonly status: "exact" | "conditional" | "unresolved";
  readonly input: {
    readonly itemId: string | null;
    readonly preserve: string | null;
    readonly quality: ArtisanQuality | null;
    readonly count: number | null;
    readonly maxStack: number | null;
  };
  readonly output: {
    readonly quality: ArtisanQuality | null;
    readonly preserve: string | null;
    readonly minCount: number | null;
    readonly maxCount: number | null;
  };
  readonly time: {
    readonly minutes: number | null;
    readonly calendarDays: number | null;
    readonly agingDays: number | null;
    readonly onlyOvernight: boolean;
    readonly pausedDuring: readonly string[];
    readonly seasons:
      readonly ("spring" | "summer" | "fall" | "winter")[] | null;
  };
  /** Growth seasons of a verified nearby nectar flower, independent of machine operation. */
  readonly nectarFlowerSeasons: readonly CropSeason[] | null;
  readonly extraInputs: readonly {
    readonly id: string;
    readonly itemIds: readonly string[];
    readonly count: number;
    readonly qualityIds: readonly ArtisanQuality[];
    readonly conditionText: string;
  }[];
  readonly byproducts: readonly {
    readonly id: string;
    readonly itemId: string;
    readonly name: string;
    readonly minCount: number | null;
    readonly maxCount: number | null;
    readonly probability: number | null;
    readonly requires: readonly string[];
    readonly conditionText: string;
  }[];
  readonly formulaText: string;
  readonly conditions: readonly string[];
  readonly notes: readonly string[];
  readonly native: ArtisanJson;
}
export interface ArtisanBranch {
  readonly id: string;
  readonly itemId: string;
  readonly machineId: string;
  readonly machineName: string;
  readonly contentPacks: readonly string[];
  readonly providerStatus: "known" | "unknown";
  readonly ruleId: string | null;
  readonly triggerId: string | null;
  readonly outputId: string | null;
  readonly inputRole: "drop-in" | "nearby-flower" | "none" | "unknown";
  readonly cases: readonly ArtisanCase[];
  readonly native: ArtisanJson;
}
export interface MobileArtisanProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly items: readonly ArtisanItem[];
  readonly references: readonly ArtisanReference[];
  readonly variants: readonly ArtisanVariant[];
  readonly branches: readonly ArtisanBranch[];
  readonly coverage: {
    readonly kind: "partial";
    readonly notes: readonly string[];
    readonly sourceRefs: readonly string[];
  };
}
export interface MobileArtisanData {
  readonly profiles: Readonly<
    Record<"vanilla" | "modded", MobileArtisanProfile>
  >;
}
export type ArtisanQualityValues = readonly [
  number | null,
  number | null,
  number | null,
  number | null,
];
export type ArtisanAvailability = "produced" | "not-produced" | "unknown";
