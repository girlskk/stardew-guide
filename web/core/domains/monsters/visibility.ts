import type {
  MonsterItemLink,
  MonsterCatalogueMeta,
  MonsterRewardSubject,
} from "./contracts";

export function monsterVisibility(
  { contentPacks }: MonsterCatalogueMeta,
  selectedMods: readonly string[],
) {
  const requested = new Set(selectedMods);
  const allowed = new Set(
    contentPacks
      .map((pack) => pack.id)
      .filter((pack) => pack === "V" || requested.has(pack)),
  );
  const supports = (row: { readonly requires: readonly string[] }) =>
    row.requires.every((pack) => allowed.has(pack));
  const visible = (monster: MonsterRewardSubject) =>
    allowed.has(monster.contentPack) && supports(monster);
  const link = (value: MonsterItemLink | null) =>
    value && supports(value) ? value : null;
  return { allowed, supports, visible, link };
}
