import { create } from "./pairing";
import type { ActiveMealBuff } from "./pairing";
import type { CookingDuration } from "./catalogue-data";
export interface Attribute {
  id: string;
  label: string;
  unit: string;
}
export interface Variant {
  id: string;
  name: string;
  label: string;
  qualityId: string;
  health: number | null;
  energy: number | null;
  contentPacks: string[];
  buffs: readonly unknown[];
  actions: readonly unknown[];
  susan?: Variant;
}
export interface Ingredient {
  id: string;
  name: string;
  kindId: string;
  contentPack: string;
  variants: Variant[];
}
interface Labels {
  qualities: Record<string, string>;
  energyRegen: string;
  healthRegen: string;
}
export interface Meals {
  profile: string;
  items: Ingredient[];
  attributes: Attribute[];
  sources: { id: string; label: string }[];
  kinds: { id: string; label: string }[];
  labels: Labels;
}
export interface MealPlans {
  profiles: Record<"vanilla" | "modded", Meals>;
}
export interface MealRow {
  id: string;
  name: string;
  sourceSteps: { itemId: string; variantId: string }[];
  sourceLabel: string;
  weightedScore: number;
  attributes: Record<string, number>;
  regen: { energyPerSecond: number; healthPerSecond: number };
  ordinaryDuration: number | null;
  durationStatus: string;
  jointDuration: CookingDuration;
  notes: string;
}
export interface MealQuery {
  attributeIds: string[];
  attributeWeights: Record<string, number>;
  excludedItemIds: string[];
  excludedVariantIds: string[];
  minimumDurationHours: number;
  filters: { sources: string[]; kinds: string[] };
  sort: ["weightedScore" | "jointDuration", -1];
}
export function parseMeals(raw: unknown): MealPlans {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).join() !== "profiles"
  ) {
    throw new Error("料理资料不完整");
  }
  const d = raw as MealPlans;
  for (const profile of ["vanilla", "modded"] as const) {
    const v = d.profiles?.[profile];
    if (
      v?.profile !== profile ||
      !Array.isArray(v.attributes) ||
      !Array.isArray(v.sources) ||
      !Array.isArray(v.items) ||
      !v.items.every(
        (i) =>
          typeof i.id === "string" &&
          Array.isArray(i.variants) &&
          i.variants.every(
            (s) =>
              typeof s.id === "string" &&
              Array.isArray(s.buffs) &&
              Array.isArray(s.actions) &&
              Array.isArray(s.contentPacks),
          ),
      )
    ) {
      throw new Error("料理资料不完整");
    }
  }
  return d;
}
export function selectMeals(
  data: MealPlans,
  mods: readonly string[],
  susan: boolean,
): Meals {
  const base = data.profiles[mods.length ? "modded" : "vanilla"];
  const allows = (p: string) => p === "V" || mods.includes(p);
  const items = base.items
    .filter((i) => allows(i.contentPack))
    .map((i) => ({
      ...i,
      variants: i.variants
        .filter((v) => v.contentPacks.every(allows))
        .map((v) => (susan && mods.includes("SVE") && v.susan ? v.susan : v)),
    }))
    .filter((i) => i.variants.length);
  return { ...base, items, sources: base.sources.filter((s) => allows(s.id)) };
}
export function attributes(d: Meals): Attribute[] {
  return [
    ...d.attributes,
    { id: "regenHealth", label: d.labels.healthRegen, unit: "health/s" },
    { id: "regenEnergy", label: d.labels.energyRegen, unit: "energy/s" },
  ];
}
export function target(r: Pick<MealRow, "attributes" | "regen">, id: string) {
  if (id === "regenHealth") {
    return r.regen.healthPerSecond;
  }
  if (id === "regenEnergy") {
    return r.regen.energyPerSecond;
  }
  return r.attributes[id] ?? 0;
}
export const presets: ReadonlyArray<{
  name: string;
  weights: Record<string, number>;
}> = [
  { name: "钓鱼", weights: { FishingLevel: 5 } },
  { name: "战斗", weights: { Attack: 5, Speed: 2 } },
  { name: "采矿", weights: { LuckLevel: 5, Speed: 3 } },
  { name: "耕种", weights: { FarmingLevel: 5, Speed: 2 } },
  { name: "采集", weights: { ForagingLevel: 2, Speed: 5 } },
];
const indices = new WeakMap<
  Meals,
  {
    items: Map<string, Ingredient>;
    sources: Map<string, { id: string; label: string }>;
  }
>();
function index(d: Meals) {
  let result = indices.get(d);
  if (!result) {
    result = {
      items: new Map(d.items.map((i) => [i.id, i])),
      sources: new Map(d.sources.map((s) => [s.id, s])),
    };
    indices.set(d, result);
  }
  return result;
}
export function variant(d: Meals, itemId: string, variantId: string) {
  const item = index(d).items.get(itemId);
  const facts = item?.variants.find((v) => v.id === variantId);
  if (!item || !facts) {
    throw new Error("未知料理变体");
  }
  return { item, variant: facts };
}
export function mealOrder(key: MealQuery["sort"][0]) {
  return (a: MealRow, b: MealRow) => {
    if (key === "weightedScore") {
      return b.weightedScore - a.weightedScore || a.id.localeCompare(b.id);
    }
    const left = a.jointDuration;
    const right = b.jointDuration;
    // Day-bound effects have no comparable millisecond value.
    const group = { timed: 0, day: 1, none: 2, unknown: 3 };
    return (
      group[left.kind] - group[right.kind] ||
      (right.milliseconds ?? 0) - (left.milliseconds ?? 0) ||
      a.id.localeCompare(b.id)
    );
  };
}
export const mealEngine = create({
  index,
  variant,
  targetAttributes: attributes,
  targetValue: target,
  jointDuration: mealDuration,
  sortRows: (_data, rows, _table, sort) => rows.sort(mealOrder(sort[0])),
});

export function orderedMealGoals(
  attrs: readonly Attribute[],
  weights: Readonly<Record<string, number>>,
) {
  // Stable sort leaves equal weights in the source attribute order.
  return attrs
    .filter((attr) => Object.hasOwn(weights, attr.id))
    .sort((a, b) => (weights[b.id] ?? 1) - (weights[a.id] ?? 1));
}

function mealDuration(
  buffs: readonly ActiveMealBuff[],
  ids: readonly string[],
): CookingDuration {
  let common: CookingDuration | undefined;
  for (const buff of buffs) {
    if (!ids.some((id) => target(buff, id) !== 0)) {
      continue;
    }
    const current = buff.duration;
    if (
      current.kind === "unknown" ||
      (common && common.kind !== current.kind)
    ) {
      return { kind: "unknown", milliseconds: null };
    }
    if (
      !common ||
      (current.milliseconds !== null &&
        common.milliseconds !== null &&
        current.milliseconds < common.milliseconds)
    ) {
      common = current;
    }
  }
  return common ?? { kind: "none", milliseconds: null };
}

export function mealComparison(
  data: Meals,
  row: MealRow,
  attrs: readonly Attribute[],
  goals: readonly Attribute[],
) {
  const result = mealEngine.evaluateSequence(data, row.sourceSteps);
  const members = result.steps
    .map((step) => {
      const buffs = result.activeBuffs.filter(
        (buff) => buff.stepId === step.id,
      );
      const rank = buffs.some((buff) => buff.id === "food")
        ? 0
        : buffs.some((buff) => buff.id === "drink")
          ? 1
          : 2;
      const values = Object.fromEntries(
        attrs.map((attr) => [
          attr.id,
          buffs.reduce((value, buff) => value + target(buff, attr.id), 0),
        ]),
      );
      const goalBuffs = buffs.filter((buff) =>
        goals.some((attr) => target(buff, attr.id) !== 0),
      );
      const facts = variant(data, step.itemId, step.variantId).variant;
      const recovery = {
        health: facts.health,
        energy: facts.energy,
        healthFull: step.actions.some(
          (a) => a.kind === "restore-full" && a.resource === "health",
        ),
        energyFull: step.actions.some(
          (a) => a.kind === "restore-full" && a.resource === "energy",
        ),
      };
      return {
        id: step.id,
        name: step.name,
        buffs,
        values,
        rank,
        goalBuffs,
        recovery,
      };
    })
    .sort((a, b) => a.rank - b.rank);
  const conflicts = result.steps.flatMap((step) =>
    step.changes.flatMap((change) =>
      change.previous && change.previous.stepId !== step.id
        ? [{ step, kind: change.kind, previous: change.previous }]
        : [],
    ),
  );
  const penalties = attrs.filter((attr) =>
    members.some((member) =>
      member.buffs.some((buff) => target(buff, attr.id) < 0),
    ),
  );
  return {
    result,
    members,
    conflicts,
    penalties,
    jointDuration: row.jointDuration,
  };
}
