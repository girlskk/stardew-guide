export interface DeviceQuery {
  readonly search: string;
  readonly contentPack: string;
  readonly sort: "name" | "name-desc";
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
  readonly unlock: string;
  readonly materials: readonly DeviceMaterial[];
  readonly condition: string | null;
  readonly requires: readonly string[];
}
export interface DeviceOffer {
  readonly id: string;
  readonly shopId: string;
  readonly shopLabel: string;
  readonly recipe: boolean;
  readonly currencyId: number;
  readonly amount: number | null;
  readonly itemId: string | null;
  readonly itemLabel: string | null;
  readonly condition: string;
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
    readonly detail: string;
    readonly sourceRefs: readonly string[];
  };
  readonly recipes: readonly DeviceRecipe[];
  readonly offers: readonly DeviceOffer[];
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
    readonly input: string;
    readonly output: string;
    readonly minutes: number | null;
    readonly days: number | null;
    readonly condition: string | null;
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
  readonly schemaVersion: 1;
  readonly profiles: {
    readonly vanilla: MobileDeviceProfile;
    readonly modded: MobileDeviceProfile;
  };
}
