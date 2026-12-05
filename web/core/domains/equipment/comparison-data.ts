import type { Equipment } from "./contracts";
export interface CompareFacts {
  id: string;
  itemId: string;
  categoryId: string;
  slot: string;
  statsUnits: Record<string, string>;
  effectStatusText: string;
  effectSummary: string;
  usageSummary: string;
  mechanismText: string;
  conditionText: string;
  requires: string[];
  weaponType?: number;
  specialAction: null | {
    id: string;
    name: string;
    summary: string;
    text: string;
    cooldownSeconds: number | null;
  };
  effects: {
    id: string;
    stat: string | null;
    value: number | null;
    unit: string | null;
    overview?: boolean;
    requires: string[];
    text: string;
    conditionText: string;
  }[];
  variantRules?: { id: string; text: string; conditionText: string }[];
  ammoRules: { itemId: string; baseDamage: number }[];
}
export interface CompareData {
  profiles: Record<
    "vanilla" | "modded",
    {
      profile: string;
      items: CompareFacts[];
      ammo: Record<string, { name: string; pack: string; requires: string[] }>;
    }
  >;
}
function validRequirements(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === "string" && id.length > 0) &&
    new Set(value).size === value.length
  );
}
export function parseComparisons(raw: unknown): CompareData {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).join() !== "profiles"
  ) {
    throw new Error("装备对比资料不完整");
  }
  const d = raw as CompareData;
  for (const profile of ["vanilla", "modded"] as const) {
    const d0 = d.profiles?.[profile];
    if (
      d0?.profile !== profile ||
      !d0.ammo ||
      !Object.values(d0.ammo).every(
        (a) =>
          typeof a?.name === "string" &&
          typeof a.pack === "string" &&
          validRequirements(a.requires),
      ) ||
      !Array.isArray(d0.items) ||
      !d0.items.every(
        (r) =>
          typeof r.itemId === "string" &&
          typeof r.categoryId === "string" &&
          Array.isArray(r.effects) &&
          r.effects.every(
            (e) => typeof e?.id === "string" && validRequirements(e.requires),
          ) &&
          Array.isArray(r.ammoRules) &&
          r.ammoRules.every((a) => Object.hasOwn(d0.ammo, a.itemId)) &&
          validRequirements(r.requires),
      )
    ) {
      throw new Error("装备对比资料不完整");
    }
  }
  return d;
}
export function equipmentComparisonItems(
  data: CompareData,
  items: readonly Equipment[],
  mods: readonly string[],
) {
  const base = new Map(data.profiles.vanilla.items.map((i) => [i.itemId, i]));
  const modded = new Map(data.profiles.modded.items.map((i) => [i.itemId, i]));
  const allowed = (r: string) => r === "V" || mods.includes(r);
  return items.flatMap((item) => {
    const original = base.get(item.id);
    const modified =
      item.modifiedBy.length === 0 || item.modifiedBy.some(allowed);
    const useModded = mods.length > 0 && (modified || !original);
    const record = useModded ? modded.get(item.id) : original;
    const ammunition = (
      useModded ? data.profiles.modded : data.profiles.vanilla
    ).ammo;
    return record && record.requires.every(allowed)
      ? [
          {
            item,
            record: {
              ...record,
              stats: item.stats,
              ammoRules: record.ammoRules.flatMap((rule) => {
                const ammo = ammunition[rule.itemId];
                return ammo &&
                  allowed(ammo.pack) &&
                  ammo.requires.every(allowed)
                  ? [{ ...rule, name: ammo.name }]
                  : [];
              }),
              effects: record.effects.filter((e) => e.requires.every(allowed)),
            },
          },
        ]
      : [];
  });
}
