import type { ProfessionSelections } from "../professions/catalogue";
import type { ArtisanEvents } from "../artisan/contracts";

export type AnimalValues = readonly [number, number, number, number];
export type AnimalPriceMode =
  | "none"
  | "rancher"
  | "tiller"
  | "artisan"
  | "noneBear"
  | "rancherBear"
  | "tillerBear"
  | "artisanBear";

export interface AnimalQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly sort: "name" | "purchase-asc" | "maturity-asc";
}
export interface AnimalProductQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly sort: "name" | "price-asc" | "price-desc";
}
export interface Animal {
  /** Native Data/FarmAnimals key. Spaces belong to the asset identity. */
  readonly id: string;
  readonly name: string;
  readonly en: string | null;
  readonly description: string;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly icon: string | null;
  readonly housing: { readonly id: string; readonly label: string };
  readonly acquisition: { readonly summary: string; readonly detail: string };
  readonly purchasePriceG: number | null;
  /** Native base sale value, before friendship or other player adjustments. */
  readonly saleBaseG: number | null;
  readonly matureDays: number;
  readonly produceDays: number;
  readonly canGetPregnant: boolean;
  readonly canEatGoldenCrackers: boolean;
  readonly grassEatAmount: number;
  readonly harvest: {
    readonly kind: "drop" | "tool" | "dig" | "unknown";
    readonly tool: string | null;
  };
  readonly deluxeMinimumFriendship: number;
  readonly friendshipForFasterProduce: number | null;
  readonly fasterProduceProfession: string | null;
  readonly qualityProfession: string | null;
  readonly produce: readonly {
    /** Native animal, produce field, rule and product form this identity. */
    readonly id: string;
    readonly productId: string;
    readonly kind: "ordinary" | "deluxe";
    readonly minimumFriendship: number;
    readonly conditionProbability: number;
    readonly condition: string | null;
    readonly requires: readonly string[];
  }[];
  readonly notes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface AnimalBuff {
  readonly id: string;
  readonly attributes: Readonly<Record<string, number>>;
  readonly duration: {
    readonly kind: "none" | "timed" | "day";
    readonly milliseconds: number | null;
  };
}
export interface AnimalProductValue {
  readonly name: string;
  readonly description: string;
  readonly base: number;
  /** Python-owned gold per item for native qualities 0, 1, 2 and 4. */
  readonly prices: Readonly<Record<AnimalPriceMode, AnimalValues>>;
  readonly artifactPrices: Readonly<Record<AnimalPriceMode, AnimalValues>>;
  readonly restoration: {
    readonly energy: AnimalValues;
    readonly health: AnimalValues;
  } | null;
  readonly buffs: readonly AnimalBuff[];
}
export interface AnimalProduct extends AnimalProductValue {
  readonly id: string;
  readonly artifactBookEligible: boolean;
  readonly en: string | null;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly icon: string | null;
  readonly animalIds: readonly string[];
  readonly artisan: readonly {
    readonly id: string;
    readonly name: string;
    readonly requires: readonly string[];
    readonly dependencyAlternatives: readonly (readonly string[])[];
  }[];
  /** When present, cases cover every legal state of their declared events. */
  readonly eventCases: readonly (AnimalProductValue & {
    readonly id: string;
    readonly when: Readonly<Partial<ArtisanEvents>>;
    readonly sourceRefs: readonly string[];
  })[];
  readonly notes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface AnimalProductConditions {
  readonly professions: ProfessionSelections;
  readonly bearKnowledge: boolean;
  readonly artifactBook: boolean;
  readonly selectedMods: readonly string[];
  readonly artisanEvents: ArtisanEvents;
}
export interface MobileAnimalProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly animals: readonly Animal[];
  readonly products: readonly AnimalProduct[];
}
export interface MobileAnimalData {
  readonly schemaVersion: 1;
  readonly profiles: Readonly<
    Record<"vanilla" | "modded", MobileAnimalProfile>
  >;
}
