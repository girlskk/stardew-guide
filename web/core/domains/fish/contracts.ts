import type { FishPriceFacts } from "./prices";
import type { FishLegendaryFilter } from "./legendary";

export type ProfileId = "vanilla" | "modded";
export type Season = "spring" | "summer" | "fall" | "winter";
export type FishingProfession =
  | "none"
  | "fisher"
  | "angler"
  | "pirate"
  | "trapper"
  | "mariner"
  | "luremaster";
export interface FishConditions {
  readonly profession: FishingProfession;
  readonly rivera: boolean;
}
export interface FishQuery {
  readonly search: string;
  readonly season: "all" | Season;
  readonly legend: FishLegendaryFilter;
  readonly contentPack: string;
  readonly siteId: string;
}
export type HabitatSpecialReason =
  | "magic-bait"
  | "event"
  | "festival"
  | "date"
  | "position"
  | "special-order"
  | "other-condition"
  | "unsupported";
export interface HabitatPosition {
  /** 原生图块矩形，包含起始坐标，宽高均为正数。 */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface HabitatContext {
  readonly ruleKey: string | null;
  /** 生效的鱼竿等级门槛，0 表示无门槛，null 表示用蟹笼捕获。 */
  readonly minimumFishingLevel: number | null;
  /** 顺序固定。空列表表示普通捕获规则。 */
  readonly specialReasons: readonly HabitatSpecialReason[];
  readonly festivalIds: readonly string[];
  /** 游戏月内的日期，范围为 1 至 28，包含两端。 */
  readonly days: readonly number[];
  /** 仅供查阅的原生证据，视图不解释此表达式。 */
  readonly condition: string | null;
  readonly playerPosition: HabitatPosition | null;
  readonly bobberPosition: HabitatPosition | null;
}
export interface Habitat {
  readonly id: string;
  readonly locationId: string;
  readonly locationAreaId: string | null;
  readonly siteIds: readonly string[];
  readonly contentPack: string;
  readonly location: string;
  readonly seasons: readonly Season[];
  readonly season: string;
  readonly time: string;
  readonly weather: string;
  readonly method: string;
  readonly notes: string;
  readonly magic: boolean;
  readonly context: HabitatContext;
  readonly capture: {
    readonly method: "rod" | "trap";
    readonly times: readonly (readonly [number, number])[];
    readonly weatherId: "all" | "rain" | "dry" | "unsupported";
    readonly eventIds: readonly string[];
  };
}
export interface FishCatchProfile {
  readonly methodId: "rod" | "trap" | "unrecorded";
  readonly difficulty: number | null;
  readonly motionId: "mixed" | "dart" | "smooth" | "sinker" | "floater" | null;
  /** 原生定义的基础体型参数，单位为英寸。实际捕获体型另行计算。 */
  readonly minLengthInches: number | null;
  readonly maxLengthInches: number | null;
  readonly sourceRefs: readonly string[];
}
export interface FishRestoration {
  /** 原生品质为 0、1、2 和 4，负恢复值保留负号。 */
  readonly energy: readonly [number, number, number, number];
  readonly health: readonly [number, number, number, number];
}
export interface Fish extends FishPriceFacts {
  /** 原始的原生物品 ID。跨类别置顶使用 entityId()。 */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly base: number;
  readonly legendary: boolean;
  readonly icon: string | null;
  readonly catchProfile: FishCatchProfile;
  /** null 表示原生物品不可食用，零恢复量单独记录。 */
  readonly restoration: FishRestoration | null;
  readonly habitats: readonly Habitat[];
  readonly habitatSeasons: readonly Season[];
  readonly habitatSeasonText: string;
  readonly habitatTimeText: string;
  readonly habitatLocationText: string;
}
export interface FishingSite {
  readonly id: string;
  readonly name: string;
  readonly locationId: string;
  readonly locationAreaId: string | null;
  readonly contentPack: string;
  readonly fishIds: readonly string[];
  readonly access: {
    readonly coverage: "known" | "partial" | "unknown";
    readonly routeText: string;
    readonly requirementsText: string;
    readonly sourceRefs: readonly string[];
  };
}
export interface MobileFishProfile {
  readonly profile: ProfileId;
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly fish: readonly Fish[];
  readonly sites: readonly FishingSite[];
}
export interface MobileFishData {
  readonly profiles: Readonly<Record<ProfileId, MobileFishProfile>>;
}
