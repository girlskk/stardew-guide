import type {
  MonsterDrop,
  MonsterDropRoll,
  MonsterCatalogueMeta,
  MonsterRewardSubject,
} from "./contracts";
import {
  entries,
  id,
  invalid,
  monsterReaders,
  readMonsterIds,
  record,
} from "./validation";
import { monsterVisibility } from "./visibility";

type SharedRoll = MonsterDropRoll & { readonly monsterIds: readonly string[] };
interface RewardLocation {
  readonly id: string;
  readonly label: string;
}

export interface MobileMonsterRewardsData extends MonsterCatalogueMeta {
  readonly items: readonly MonsterRewardSubject[];
  readonly groups: readonly MonsterDrop<SharedRoll>[];
  readonly locations: readonly RewardLocation[];
}

export function parseMobileMonsterRewards(
  value: unknown,
): MobileMonsterRewardsData {
  const row = record(value, "rewards");
  if (Object.keys(row).length !== 5) {
    invalid("rewards");
  }
  const { meta, subject, roll, drop } = monsterReaders(row, "rewards");
  const items = entries(row.items, "rewards.items", (value, at) =>
    subject(record(value, at), at),
  );
  const locations = entries(row.locations, "rewards.locations", (value, at) => {
    const raw = record(value, at);
    return {
      id: id(raw.id, at + ".id"),
      label: id(raw.label, at + ".label"),
    };
  });
  const knownMonsters = new Set(items.map(({ id }) => id));
  const knownLocations = new Set(locations.map(({ id }) => id));
  const rollIds = new Set<string>();
  const groups = entries(row.groups, "rewards.groups", (value, at) =>
    drop(value, at, "common", (value, at): SharedRoll => {
      const parsed = roll(value, at);
      if (rollIds.has(parsed.id)) {
        invalid(at + ".id");
      }
      rollIds.add(parsed.id);
      if (parsed.locationIds.some((id) => !knownLocations.has(id))) {
        invalid(at + ".locationIds");
      }
      const raw = record(value, at);
      return {
        ...parsed,
        monsterIds: readMonsterIds(
          raw.monsterIds,
          at + ".monsterIds",
          knownMonsters,
        ),
      };
    }),
  );
  return { ...meta, items, locations, groups };
}

export interface MonsterRewardDetail {
  readonly monster: MonsterRewardSubject;
  readonly groups: readonly MonsterDrop[];
  readonly locations: readonly RewardLocation[];
}

/** Project only the shared rolls whose native scope includes the current monster. */
export function selectMonsterRewardDetail(
  data: MobileMonsterRewardsData,
  selectedMods: readonly string[],
  monsterId: string,
): MonsterRewardDetail | null {
  const { supports, visible, link } = monsterVisibility(data, selectedMods);
  const monster = data.items.find(
    (row) => row.id === monsterId && visible(row),
  );
  if (!monster) {
    return null;
  }
  const groups: MonsterDrop[] = [];
  const locationIds = new Set<string>();
  for (const group of data.groups) {
    if (!supports(group)) {
      continue;
    }
    const rolls: MonsterDropRoll[] = [];
    for (const { monsterIds, ...roll } of group.rolls) {
      if (!monsterIds.includes(monsterId) || !supports(roll)) {
        continue;
      }
      for (const id of roll.locationIds) {
        locationIds.add(id);
      }
      rolls.push({ ...roll, link: link(roll.link) });
    }
    if (rolls.length > 0) {
      groups.push({ ...group, rolls });
    }
  }
  const locations = data.locations.filter((row) => locationIds.has(row.id));
  return { monster, groups, locations };
}
