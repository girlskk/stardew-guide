import type {
  MonsterCatalogueView,
  Monster,
  MonsterCommonDropIndex,
  MonsterDropRoll,
  MonsterFloorRange,
} from "./contracts";
import { monsterVisibility } from "./visibility";

export type {
  MonsterCatalogueView,
  Monster,
  MonsterBehavior,
  MonsterDrop,
  MonsterDropRoll,
  MonsterFloorRange,
  MonsterItemLink,
  MonsterSlayerGoal,
  MonsterSpawn,
  MonsterStats,
  MonsterVariant,
} from "./contracts";
export { isMonsterIdentity, monsterEntityId } from "./identity";
export { parseMobileMonsterData } from "./validation";

export interface MonsterQuery {
  readonly search: string;
  readonly locationId: string;
  readonly contentPack: string;
  readonly dropItemId?: string;
}

export const defaultsMonsterQuery: MonsterQuery = Object.freeze({
  search: "",
  locationId: "all",
  contentPack: "all",
  dropItemId: "all",
});

/** Use the same membership rule as the detail/list projection for cold counts. */
export function countMonsters(
  data: MonsterCatalogueView,
  selectedMods: readonly string[],
): number {
  const { visible } = monsterVisibility(data, selectedMods);
  return data.items.filter(visible).length;
}

export function selectMonsterCatalogue(
  data: MonsterCatalogueView,
  selectedMods: readonly string[],
): MonsterCatalogueView {
  const { allowed, supports, visible, link } = monsterVisibility(
    data,
    selectedMods,
  );
  const items = data.items.filter(visible);
  const visibleIds = new Set(items.map((monster) => monster.id));
  return {
    provenance: data.provenance,
    contentPacks: data.contentPacks.filter((pack) => allowed.has(pack.id)),
    commonDropIndex: data.commonDropIndex
      .filter(supports)
      .map((roll) => ({
        ...roll,
        monsterIds: roll.monsterIds.filter((id) => visibleIds.has(id)),
      }))
      .filter((roll) => roll.monsterIds.length > 0),
    items: items.map((monster) => ({
      ...monster,
      spawns: monster.spawns.filter(supports).map((spawn) => {
        const variant = spawn.entryOverride;
        if (!variant) {
          return spawn;
        }
        return supports(variant)
          ? { ...spawn, entry: variant.text }
          : { ...spawn, entryOverride: null };
      }),
      drops: monster.drops
        .filter(supports)
        .map((group) => ({
          ...group,
          rolls: group.rolls
            .filter(supports)
            .map((roll) => ({ ...roll, link: link(roll.link) })),
        }))
        .filter((group) => group.rolls.length > 0),
      behaviors: monster.behaviors.filter(supports),
      variants: monster.variants.filter(supports),
      slayerGoals: monster.slayerGoals.filter(supports).map((goal) => ({
        ...goal,
        rewardLink: link(goal.rewardLink),
      })),
    })),
  };
}

export function getMonster(
  profile: MonsterCatalogueView,
  id: string,
): Monster | undefined {
  return profile.items.find((monster) => monster.id === id);
}

export function hasMonsterCommonRewards(
  profile: MonsterCatalogueView,
  monsterId: string,
): boolean {
  return profile.commonDropIndex.some((roll) =>
    roll.monsterIds.includes(monsterId),
  );
}

export interface MonsterChoice {
  readonly id: string;
  readonly label: string;
}

function choices(known: ReadonlyMap<string, string>): MonsterChoice[] {
  return Array.from(known, ([id, label]) => ({ id, label })).sort(
    (a, b) =>
      a.label.localeCompare(b.label, "zh-CN") || a.id.localeCompare(b.id),
  );
}

export function monsterLocationChoices(
  profile: MonsterCatalogueView,
): readonly MonsterChoice[] {
  const names = new Map<string, string>();
  for (const item of profile.items) {
    for (const spawn of item.spawns) {
      if (!names.has(spawn.locationId)) {
        names.set(spawn.locationId, spawn.location);
      }
    }
  }
  return choices(names);
}

export function monsterDropChoices(
  profile: MonsterCatalogueView,
): readonly MonsterChoice[] {
  const names = new Map<string, string>();
  for (const item of profile.items) {
    for (const drop of item.drops) {
      for (const roll of drop.rolls) {
        if (roll.itemId !== null && !names.has(roll.itemId)) {
          names.set(roll.itemId, roll.name);
        }
      }
    }
  }
  for (const roll of profile.commonDropIndex) {
    if (roll.itemId !== null && !names.has(roll.itemId)) {
      names.set(roll.itemId, roll.name);
    }
  }
  return choices(names);
}

function overlaps(
  left: MonsterFloorRange | null,
  right: MonsterFloorRange | null,
) {
  return (
    left === null ||
    right === null ||
    ((left.min === null || right.max === null || left.min <= right.max) &&
      (right.min === null || left.max === null || right.min <= left.max))
  );
}

function matchesFilters(
  monster: Monster,
  { locationId, dropItemId, contentPack }: MonsterQuery,
  commonDrops: readonly MonsterCommonDropIndex[],
) {
  if (contentPack !== "all" && monster.contentPack !== contentPack) {
    return false;
  }
  const locations =
    locationId === "all"
      ? null
      : monster.spawns.filter((spawn) => spawn.locationId === locationId);
  if (locations?.length === 0) {
    return false;
  }
  if (dropItemId === undefined || dropItemId === "all") {
    return true;
  }
  const applies = (
    roll: Pick<MonsterDropRoll, "itemId" | "locationIds" | "floorRange">,
  ) =>
    roll.itemId === dropItemId &&
    (locations === null ||
      ((!roll.locationIds.length || roll.locationIds.includes(locationId)) &&
        locations.some((spawn) =>
          overlaps(spawn.floorRange, roll.floorRange),
        )));
  return (
    monster.drops.some((group) => group.rolls.some(applies)) ||
    commonDrops.some(applies)
  );
}

function commonDropsByMonster(rolls: readonly MonsterCommonDropIndex[]) {
  const index = new Map<string, MonsterCommonDropIndex[]>();
  for (const roll of rolls) {
    for (const monsterId of roll.monsterIds) {
      const existing = index.get(monsterId);
      if (existing) {
        existing.push(roll);
      } else {
        index.set(monsterId, [roll]);
      }
    }
  }
  return index;
}

function compareNullableDescending(a: number | null, b: number | null) {
  if (a === null) {
    return b === null ? 0 : 1;
  }
  return b === null ? -1 : b - a;
}

export interface MonsterListResult {
  readonly pinned: readonly Monster[];
  readonly others: readonly Monster[];
  readonly total: number;
}

export function queryMonsters(
  profile: MonsterCatalogueView,
  query: MonsterQuery,
  pinnedIds: readonly string[],
): MonsterListResult {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const pinSet = new Set(pinnedIds);
  const commonDrops =
    needle || (query.dropItemId && query.dropItemId !== "all")
      ? commonDropsByMonster(profile.commonDropIndex)
      : null;
  const ordered = profile.items.filter((monster) => {
    const sharedDrops = commonDrops?.get(monster.id) ?? [];
    if (!matchesFilters(monster, query, sharedDrops)) {
      return false;
    }
    if (!needle) {
      return true;
    }
    const terms = [
      monster.name,
      monster.en,
      monster.id,
      ...monster.spawns.map((row) => row.location),
      ...monster.drops.flatMap((group) =>
        group.rolls.flatMap((row) => [row.name, row.itemId]),
      ),
      ...sharedDrops.flatMap((row) => [row.name, row.itemId]),
    ];
    return terms.some((term) =>
      term?.toLocaleLowerCase("zh-CN").includes(needle),
    );
  });
  ordered.sort(
    (a, b) =>
      compareNullableDescending(a.stats.damage, b.stats.damage) ||
      a.name.localeCompare(b.name, "zh-CN") ||
      a.id.localeCompare(b.id),
  );
  const pinned: Monster[] = [];
  const others: Monster[] = [];
  for (const monster of ordered) {
    (pinSet.has(monster.id) ? pinned : others).push(monster);
  }
  return { pinned, others, total: ordered.length };
}
