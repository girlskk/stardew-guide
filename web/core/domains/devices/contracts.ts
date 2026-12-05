import type { SkillId } from "../professions/catalogue";

export interface DeviceQuery {
  readonly unlock: "all" | "other" | SkillId;
  readonly search: string;
  readonly contentPack: string;
}
export interface DeviceMaterial {
  readonly itemId: string;
  readonly label: string;
  readonly count: number;
  readonly contentPack: string;
}
export interface DeviceRecipe {
  readonly id: string;
  readonly recipeId: string;
  readonly label: string;
  readonly count: number;
  readonly unlockSkill: SkillId | null;
  readonly materials: readonly DeviceMaterial[];
  readonly condition: null | {
    readonly contentPack: "SVE";
    readonly eventId: "1000083" | null;
    readonly susanCrafting: boolean;
    readonly balancedCrafting: boolean;
  };
  readonly requires: readonly string[];
}
export interface DeviceAcquisitionCost {
  readonly currencyId: number;
  readonly amount: number | null;
  readonly itemId: string | null;
  readonly itemLabel: string | null;
}
export interface DeviceRuleStep {
  readonly id: string;
  readonly input: string;
  readonly output: string;
  readonly candidateChance: number | null;
  readonly quantityBonus: {
    readonly chance: number;
    readonly multiplier: number;
    readonly baseCount: number;
  } | null;
  readonly notes: readonly string[];
}
export interface Device {
  readonly id: string;
  readonly kind: "machine" | "building";
  readonly name: string;
  readonly en: string | null;
  readonly description: string;
  readonly contentPack: string;
  readonly requires: readonly string[];
  readonly icon: string | null;
  readonly acquisition: {
    readonly coverage: "known" | "partial" | "unknown";
    readonly summary: string;
    readonly channels: readonly {
      readonly id: string;
      readonly label: string;
      readonly notes: readonly string[];
      readonly cost: DeviceAcquisitionCost | null;
      readonly requires: readonly string[];
    }[];
    readonly sourceRefs: readonly string[];
  };
  readonly recipes: readonly DeviceRecipe[];
  readonly construction: null | {
    readonly priceG: number;
    readonly days: number;
    readonly builderLabel: string;
    readonly materials: readonly DeviceMaterial[];
    readonly condition: string | null;
  };
  readonly operation: {
    readonly facts: readonly {
      readonly id: string;
      readonly label: string;
      readonly value: string;
    }[];
    readonly consumables: readonly DeviceMaterial[];
    readonly sourceRefs: readonly string[];
  };
  readonly rules: readonly {
    readonly id: string;
    readonly steps: readonly DeviceRuleStep[];
    readonly minutes: number | null;
    readonly days: number | null;
    readonly schedule: string | null;
    readonly notes: readonly string[];
    readonly requires: readonly string[];
  }[];
  readonly artisan: readonly {
    readonly id: string;
    readonly name: string;
    readonly requires: readonly string[];
  }[];
  readonly sourceRefs: readonly string[];
}
export interface MobileDeviceProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  readonly devices: readonly Device[];
}
export interface MobileDeviceData {
  readonly profiles: {
    readonly vanilla: MobileDeviceProfile;
    readonly modded: MobileDeviceProfile;
  };
}
