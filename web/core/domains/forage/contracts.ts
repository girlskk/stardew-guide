export type ForageProfileId = "vanilla" | "modded";
export type ForageSeason = "spring" | "summer" | "fall" | "winter";
export type ForageQualityValues = readonly [number, number, number, number];
export interface ForageSource {
  readonly id: string;
  readonly locationId: string;
  readonly location: string;
  readonly seasons: readonly ForageSeason[];
  readonly special: boolean;
  readonly conditions: readonly string[];
  /** Collection rule only; fixed quality does not forbid other object qualities. */
  readonly quality: "forage" | "fixed" | "unknown";
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface ForageUse {
  readonly id: string;
  readonly kind: "cooking" | "crafting" | "tailoring" | "quest" | "bundle";
  readonly label: string;
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface ForageBuff {
  readonly id: string;
  readonly attributes: Readonly<Record<string, number>>;
  readonly duration: {
    readonly kind: "none" | "timed" | "day";
    /** Real milliseconds, null for no timed expiry. */
    readonly milliseconds: number | null;
  };
}
export interface Forage {
  /** Unqualified native object ID; shared pins use (O) + id. */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly base: number;
  /** Python-owned sale values per quality and explicit profession/event. */
  readonly prices: {
    readonly none: ForageQualityValues;
    readonly tiller: ForageQualityValues;
    readonly bear: ForageQualityValues;
    readonly tillerBear: ForageQualityValues;
  };
  readonly restoration: {
    readonly energy: ForageQualityValues;
    readonly health: ForageQualityValues;
  } | null;
  readonly buffs: readonly ForageBuff[];
  readonly description: string;
  readonly notes: readonly string[];
  readonly sources: readonly ForageSource[];
  readonly uses: readonly ForageUse[];
  readonly usesCoverage: "partial";
  readonly sourceRefs: readonly string[];
}
export interface MobileForageProfile {
  readonly profile: ForageProfileId;
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly items: readonly Forage[];
  readonly coverage: {
    readonly kind: "partial";
    readonly notes: readonly string[];
  };
}
export interface MobileForageData {
  readonly schemaVersion: 1;
  readonly profiles: Readonly<Record<ForageProfileId, MobileForageProfile>>;
}
export interface ForageQuery {
  readonly search: string;
  readonly season: "all" | ForageSeason | "special";
  readonly contentPack: string;
  readonly sort: "name" | "price-desc" | "price-asc";
}
