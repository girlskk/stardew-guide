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
  /** 仅描述采集规则。规则指定的品质不限制物品本身的其他品质。 */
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
    /** 单位为实际毫秒，null 表示无定时到期。 */
    readonly milliseconds: number | null;
  };
}
export interface Forage {
  /** 不带类型前缀的原生物品 ID。共用置顶键为 (O) + id。 */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly base: number;
  /** 由 Python 按品质和显式职业、事件条件计算售价。 */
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
  readonly profiles: Readonly<Record<ForageProfileId, MobileForageProfile>>;
}
export interface ForageQuery {
  readonly locationId: string;
  readonly search: string;
  readonly season: "all" | ForageSeason | "special";
  readonly contentPack: string;
}
