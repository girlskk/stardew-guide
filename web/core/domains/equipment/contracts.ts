export type EquipmentKind =
  | "sword"
  | "dagger"
  | "club"
  | "slingshot"
  | "boots"
  | "ring"
  | "shield"
  | "armor"
  | "clothing"
  | "hat"
  | "trinket"
  | "other";
export interface EquipmentStats {
  readonly minDamage: number | null;
  readonly maxDamage: number | null;
  readonly speed: number | null;
  readonly critChance: number | null;
  readonly critMultiplier: number | null;
  readonly knockback: number | null;
  readonly defense: number | null;
  readonly immunity: number | null;
  readonly armorValue: number | null;
}
/** Producer-calculated native tooltip points; null where inapplicable or unproved. */
export interface EquipmentDisplayStats {
  readonly speed: number | null;
  readonly weight: number | null;
  readonly critChanceBonus: number | null;
  readonly critPowerBonus: number | null;
}
export interface EquipmentEffect {
  readonly id: string;
  readonly text: string;
  readonly conditionText: string;
  readonly stat: string | null;
  readonly value: number | null;
  readonly unit: string | null;
  readonly requires: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface EquipmentAcquisition {
  readonly id: string;
  readonly label: string;
  readonly costText: string;
  readonly quantityText: string;
  readonly conditionText: string;
  readonly priceGold: number | null;
  readonly requires: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface TrinketOutcome {
  readonly id: string;
  readonly name: string;
  readonly probability: number | null;
  readonly parameters: Readonly<Record<string, string>>;
  readonly sourceRefs: readonly string[];
}
export interface TrinketDetails {
  readonly slot: "trinket" | "weapon-keychain";
  readonly usage: readonly {
    readonly id: string;
    readonly text: string;
    readonly sourceRefs: readonly string[];
  }[];
  readonly levelEffects: null | {
    readonly kind: "parrot";
    readonly rows: readonly {
      readonly id: string;
      readonly level: number;
      readonly coinContinuationProbability: number;
      readonly expectedCoins: number;
      readonly expectedGold: number | null;
    }[];
    readonly coinValueGold: number | null;
    readonly conditionText: string;
    readonly noteText: string;
    readonly sourceRefs: readonly string[];
  };
  readonly reforge: {
    readonly status: "eligible" | "conditional" | "ineligible" | "unknown";
    readonly reasonText: string;
    readonly conditionText: string;
    readonly changesText: string;
    readonly parameterColumns: readonly {
      readonly id: string;
      readonly label: string;
    }[];
    readonly outcomes: readonly TrinketOutcome[];
    readonly groups: readonly {
      readonly id: string;
      readonly conditionText: string;
      readonly outcomeIds: readonly string[];
    }[];
    readonly sourceRefs: readonly string[];
  };
}
export interface TrinketQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly sort: "name" | "sale-desc";
}
export interface Equipment {
  /** Complete native qualified ID; never replace the type prefix. */
  readonly id: string;
  readonly name: string;
  /** Evidence-backed English display name; null when unavailable, never an identity. */
  readonly en: string | null;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly modifiedBy: readonly string[];
  readonly icon: string | null;
  readonly kind: EquipmentKind;
  readonly trinket: TrinketDetails | null;
  readonly description: string;
  /** Native base equipment level, null where inapplicable or not proved. */
  readonly level: number | null;
  readonly stats: EquipmentStats;
  readonly displayStats: EquipmentDisplayStats;
  readonly effects: readonly EquipmentEffect[];
  readonly acquisition: {
    readonly coverage: "partial" | "unknown";
    readonly entries: readonly EquipmentAcquisition[];
  };
  readonly sale: {
    readonly status: "known" | "not-sellable" | "unknown";
    readonly price: number | null;
  };
  readonly notes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface MobileEquipmentProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly items: readonly Equipment[];
  readonly coverage: {
    readonly kind: "partial";
    readonly notes: readonly string[];
    readonly sourceRefs: readonly string[];
  };
}
export interface MobileEquipmentData {
  readonly schemaVersion: 3;
  readonly profiles: Readonly<
    Record<"vanilla" | "modded", MobileEquipmentProfile>
  >;
}
export interface EquipmentQuery {
  readonly search: string;
  readonly kind: "all" | EquipmentKind;
  readonly contentPack: string;
  readonly sort: "name" | "level-asc" | "damage-desc" | "sale-desc";
}
