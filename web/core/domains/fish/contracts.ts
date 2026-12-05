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
  /** Native tile rectangle, with inclusive origin and positive dimensions. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface HabitatContext {
  readonly ruleKey: string | null;
  /** Effective rod level gate; zero means no gate and null means trap. */
  readonly minimumFishingLevel: number | null;
  /** Fixed order; an empty list denotes an ordinary capture rule. */
  readonly specialReasons: readonly HabitatSpecialReason[];
  readonly festivalIds: readonly string[];
  /** Inclusive game-month days, from 1 through 28. */
  readonly days: readonly number[];
  /** Native evidence only. Views must not interpret this expression. */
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
  /** Base native definition parameters in inches, rather than actual catch size. */
  readonly minLengthInches: number | null;
  readonly maxLengthInches: number | null;
  readonly sourceRefs: readonly string[];
}
export interface FishRestoration {
  /** Native qualities 0, 1, 2 and 4; negative recovery remains signed. */
  readonly energy: readonly [number, number, number, number];
  readonly health: readonly [number, number, number, number];
}
export interface Fish extends FishPriceFacts {
  /** Raw native object ID. Use entityId() for cross-category pins. */
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly contentPack: string;
  readonly base: number;
  readonly legendary: boolean;
  readonly icon: string | null;
  readonly catchProfile: FishCatchProfile;
  /** Null denotes an inedible native object, not zero recovery. */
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
