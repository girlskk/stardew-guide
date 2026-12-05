export type CropProfileId = "vanilla" | "modded";
export type CropSeason = "spring" | "summer" | "fall" | "winter";
export type CropQualityValues = readonly [number, number, number, number];
/** 单位为金币/件，品质依次为普通、银星、金星和铱星。售价由 Python 计算。 */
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
/** 依次按肥料、农业学家和水田排列。每项为 [游戏天数, 生效位掩码 (1/2/4)]。 */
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
  /** 单位为金币/颗种子。null 表示尚未确定报价。 */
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
  /** 每生产一颗种子所需的材料数量。 */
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
  /** 不带类型前缀的原生物品 ID。名称用于显示和搜索。 */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly description: string;
  /** 普通品质种子物品的售价，单位为金币/颗，未知时为 null。 */
  readonly salePrice: number | null;
  readonly acquisition: SeedAcquisition;
  readonly sourceRefs: readonly string[];
}
export interface CropPlanting {
  /** 标识采用 JSON 数组 ["crop-harvest", seed.id, ruleId, crop.id]。 */
  readonly id: string;
  readonly ruleId: string;
  readonly seed: CropSeed;
  readonly seasons: readonly CropSeason[];
  /** 原生 Data/Crops 提供 PlantableLocationRules 时为 true。 */
  readonly special: boolean;
  /** 基础生长和再生时间，单位为游戏天数，未计入加速效果。 */
  readonly growthDays: number;
  /** 所有当前加速条件及 Python 明确计算的生效效果。 */
  readonly growth: CropGrowth;
  readonly regrowDays: number | null;
  /** 可收获品质位标记，普通/银星/金星/铱星分别为 1/2/4/8。null 表示未核实。 */
  readonly qualityMask: number | null;
  /** 每次成功手动收获获得的耕种经验。null 表示此路径未经核实。 */
  readonly harvestExperience: number | null;
  readonly sickle: boolean;
  readonly trellis: boolean;
  /** 每条规则统一记录栽培条件和可实际采用的收获选项。 */
  readonly cultivationNotes: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface CropUse {
  readonly id: string;
  readonly kind: "cooking" | "crafting" | "tailoring" | "quest" | "bundle";
  readonly label: string;
  /** 只有依赖全部满足时，已记录的用途才可见。 */
  readonly contentPacks: readonly string[];
  readonly sourceRefs: readonly string[];
}
export interface Crop {
  /** 不带类型前缀的原生收获物 ID。跨类别置顶使用 (O)。 */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly icon: string | null;
  readonly categoryId: number;
  readonly categoryLabel: string;
  readonly base: number;
  readonly prices: CropPriceMatrix;
  /** 按品质记录单份恢复的体力和生命值。null 表示不可食用。 */
  readonly restoration: {
    readonly energy: CropQualityValues;
    readonly health: CropQualityValues;
  } | null;
  readonly description: string;
  readonly notes: readonly string[];
  readonly plantings: readonly CropPlanting[];
  readonly uses: readonly CropUse[];
  /** 空列表只表示尚无用途记录。 */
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
  /** 在完整 Mod 组合中，经确认由原生补丁移除的原版收获物。 */
  readonly cropAlternatives: readonly {
    readonly withoutPack: string;
    readonly crop: Crop;
  }[];
}
export interface SeedDetail {
  readonly seed: CropSeed;
  /** 当前可见的作物关联，每项均保留其原生种植规则。 */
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
