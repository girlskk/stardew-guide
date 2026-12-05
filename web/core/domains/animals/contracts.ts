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
  readonly housingId: string;
  readonly search: string;
  readonly contentPack: string;
}
export interface AnimalProductQuery {
  readonly animalId: string;
  readonly search: string;
  readonly contentPack: string;
}
export interface Animal {
  /** 原生 Data/FarmAnimals 键。空格是资源标识的一部分。 */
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
  /** 原生基础售价，尚未计入友谊值及其他玩家条件。 */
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
    /** 原生动物、产物字段、规则与产物共同构成此标识。 */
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
  /** 由 Python 计算原生品质 0、1、2 和 4 的单份售价，单位为金币。 */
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
  /** 提供条件组合时，须覆盖所声明事件的全部合法状态。 */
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
  readonly profiles: Readonly<
    Record<"vanilla" | "modded", MobileAnimalProfile>
  >;
}
