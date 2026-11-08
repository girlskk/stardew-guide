/** Native profession catalogue and legal selections shared by PC and mobile. */
export type SkillId = "farming" | "foraging" | "fishing" | "mining" | "combat";

export interface ProfessionSelection {
  readonly level5: string | null;
  readonly level10: string | null;
}

export type ProfessionSelections = Readonly<
  Record<SkillId, ProfessionSelection>
>;

export interface ProfessionBranch {
  readonly id: string;
  readonly name: string;
  readonly children: readonly (readonly [id: string, name: string])[];
}

export interface Skill {
  readonly id: SkillId;
  readonly name: string;
  readonly nativeSkillId: number;
  readonly nativeSkillSourceRef: string;
  readonly branches: readonly ProfessionBranch[];
}

const nativeSkillSourceRef =
  "data_sources/equipment-acquisition-2026-11-01/semantic-rules.json#StardewValley.Farmer::GetUnmodifiedSkillLevel";

export const skills: readonly Skill[] = [
  {
    id: "farming",
    name: "耕种",
    nativeSkillId: 0,
    nativeSkillSourceRef,
    branches: [
      {
        id: "0",
        name: "牧场主",
        children: [
          ["2", "鸡舍大师"],
          ["3", "牧羊人"],
        ],
      },
      {
        id: "1",
        name: "农耕人",
        children: [
          ["4", "工匠"],
          ["5", "农业学家"],
        ],
      },
    ],
  },
  {
    id: "foraging",
    name: "采集",
    nativeSkillId: 2,
    nativeSkillSourceRef,
    branches: [
      {
        id: "12",
        name: "护林人",
        children: [
          ["14", "伐木工人"],
          ["15", "树液采集者"],
        ],
      },
      {
        id: "13",
        name: "收集者",
        children: [
          ["16", "植物学家"],
          ["17", "追踪者"],
        ],
      },
    ],
  },
  {
    id: "fishing",
    name: "钓鱼",
    nativeSkillId: 1,
    nativeSkillSourceRef,
    branches: [
      {
        id: "6",
        name: "渔夫",
        children: [
          ["8", "垂钓者"],
          ["9", "海盗"],
        ],
      },
      {
        id: "7",
        name: "捕猎者",
        children: [
          ["10", "水手"],
          ["11", "诱饵大师"],
        ],
      },
    ],
  },
  {
    id: "mining",
    name: "采矿",
    nativeSkillId: 3,
    nativeSkillSourceRef,
    branches: [
      {
        id: "18",
        name: "矿工",
        children: [
          ["20", "铁匠"],
          ["21", "勘探者"],
        ],
      },
      {
        id: "19",
        name: "地质学家",
        children: [
          ["22", "挖掘者"],
          ["23", "宝石专家"],
        ],
      },
    ],
  },
  {
    id: "combat",
    name: "战斗",
    nativeSkillId: 4,
    nativeSkillSourceRef,
    branches: [
      {
        id: "24",
        name: "战士",
        children: [
          ["26", "野蛮人"],
          ["27", "防御者"],
        ],
      },
      {
        id: "25",
        name: "侦察兵",
        children: [
          ["28", "特技演员"],
          ["29", "亡命徒"],
        ],
      },
    ],
  },
];

for (const skill of skills) {
  for (const branch of skill.branches) {
    for (const child of branch.children) Object.freeze(child);
    Object.freeze(branch.children);
    Object.freeze(branch);
  }
  Object.freeze(skill.branches);
  Object.freeze(skill);
}
Object.freeze(skills);

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reject orphaned, cross-skill and incompatible native profession IDs. */
export function normalizeProfessions(value: unknown): ProfessionSelections {
  const input = record(value) ? value : {};
  const result: Record<SkillId, ProfessionSelection> = {
    farming: { level5: null, level10: null },
    foraging: { level5: null, level10: null },
    fishing: { level5: null, level10: null },
    mining: { level5: null, level10: null },
    combat: { level5: null, level10: null },
  };
  for (const skill of skills) {
    const raw = input[skill.id];
    const selected = record(raw) ? raw : {};
    const branch = skill.branches.find((entry) => entry.id === selected.level5);
    const child = branch?.children.find(
      (entry) => entry[0] === selected.level10,
    );
    result[skill.id] = {
      level5: branch?.id ?? null,
      level10: child?.[0] ?? null,
    };
  }
  return result;
}

/** A parent change clears incompatible children; other skills retain selection. */
export function selectProfession(
  value: ProfessionSelections,
  skillId: SkillId,
  tier: 5 | 10,
  id: string | null,
): ProfessionSelections {
  const current = normalizeProfessions(value);
  return normalizeProfessions({
    ...current,
    [skillId]: { ...current[skillId], [`level${tier}`]: id },
  });
}
