type Scoped = {
  readonly requires: readonly string[];
};

type Evidenced = {
  readonly sourceRefs: readonly string[];
};

export interface MonsterStats {
  readonly health: number | null;
  readonly damage: number | null;
  readonly defense: number | null;
  readonly speed: number | null;
  readonly experience: number | null;
  readonly missChance: number | null;
  readonly jitteriness: number | null;
}

export interface MonsterFloorRange {
  readonly min: number | null;
  readonly max: number | null;
}

export interface MonsterSpawn extends Scoped, Evidenced {
  readonly id: string;
  readonly locationId: string;
  readonly location: string;
  readonly floorRange: MonsterFloorRange | null;
  readonly condition: string;
  readonly timing: string;
  readonly quantity: string;
  readonly method: string;
  readonly entry: string;
  readonly entryOverride: (Scoped & { readonly text: string }) | null;
  /** Probability on [0, 1] for the expressly evidenced spawn scenario. */
  readonly probability: number | null;
  readonly probabilityNote: string;
}

export const monsterLinkKinds = [
  "equipment",
  "cooking",
  "crop",
  "forage",
  "artisan",
  "animal-product",
  "plant-item",
  "fish",
  "device",
  "seed",
] as const;

export interface MonsterItemLink extends Scoped {
  readonly kind: (typeof monsterLinkKinds)[number];
  readonly id: string;
}

interface MonsterDropIdentity extends Scoped {
  readonly id: string;
  readonly itemId: string | null;
  readonly name: string;
  readonly locationIds: readonly string[];
  readonly floorRange: MonsterFloorRange | null;
}

export interface MonsterCommonDropIndex extends MonsterDropIdentity {
  readonly monsterIds: readonly string[];
}

export interface MonsterDropRoll extends MonsterDropIdentity {
  readonly link: MonsterItemLink | null;
  /** A local rule's probability, never a sum across independent rolls. */
  readonly probability: number | null;
  readonly probabilityKind:
    "independent-roll" | "conditional-rule" | "configured-loot-entry";
  readonly minQuantity: number | null;
  readonly maxQuantity: number | null;
  readonly condition: string;
  readonly note: string;
}

export interface MonsterDrop<Roll extends MonsterDropRoll = MonsterDropRoll>
  extends Scoped, Evidenced {
  readonly id: string;
  readonly label: string;
  readonly scope: "specific" | "common";
  readonly kind: "ordinary" | "replacement" | "extra";
  readonly condition: string;
  readonly note: string;
  readonly rolls: readonly Roll[];
}

export interface MonsterBehavior extends Scoped, Evidenced {
  readonly id: string;
  readonly kind: string;
  readonly text: string;
}

export interface MonsterVariant extends Scoped, Evidenced {
  readonly id: string;
  readonly condition: string;
  readonly text: string;
  readonly stats: Readonly<Record<string, number | null>>;
}

export interface MonsterSlayerGoal extends Scoped, Evidenced {
  readonly id: string;
  readonly name: string;
  readonly count: number | null;
  readonly rewardItemId: string | null;
  readonly rewardName: string;
  readonly rewardLink: MonsterItemLink | null;
  readonly unlock: string;
}

export interface MonsterRewardSubject extends Scoped {
  readonly id: string;
  readonly name: string;
  readonly contentPack: string;
}

export interface Monster extends MonsterRewardSubject, Evidenced {
  readonly en: string | null;
  readonly icon: string | null;
  readonly description: string;
  readonly stats: MonsterStats;
  readonly isGlider: boolean | null;
  readonly spawns: readonly MonsterSpawn[];
  readonly drops: readonly MonsterDrop[];
  readonly behaviors: readonly MonsterBehavior[];
  readonly variants: readonly MonsterVariant[];
  readonly slayerGoals: readonly MonsterSlayerGoal[];
}

export interface MonsterCatalogueMeta {
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
    readonly capturedAt: string;
  };
  readonly contentPacks: readonly {
    readonly id: string;
    readonly label: string;
  }[];
}

export interface MonsterCatalogueView extends MonsterCatalogueMeta {
  readonly items: readonly Monster[];
  readonly commonDropIndex: readonly MonsterCommonDropIndex[];
}
