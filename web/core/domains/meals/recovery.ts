import {
  effectiveProductionEvents,
  matchesProductionEvents,
  productionEventKeys,
  type ProductionEventConditions,
  type ProductionEvents,
} from "../processing/events";
import type { ProfessionSelections } from "../professions/catalogue";

type Flag =
  | "rancher"
  | "tiller"
  | "artisan"
  | "tapper"
  | "bear"
  | "fisher"
  | "angler"
  | "rivera"
  | "artifact";
type Price = number | null | [Flag, Price, Price];
type Resource = "energy" | "health";
type Quality = 0 | 1 | 2 | 4;
export interface RecoveryOffer {
  id: string;
  shop: string;
  amount: number | null;
  currency: string | number;
  currencyLabel: string;
  tradeItemId: string | null;
  tradeItemName: string | null;
  tradeCount: number | null;
  minCount: number | null;
  maxCount: number | null;
  stock: number | null;
  condition: string;
  supplyKind: "fixed" | "conditional" | "random";
}
interface ShopFact extends RecoveryOffer {
  susanAmount: number | null;
  requires: string[];
}
interface VariantCase {
  name: string;
  health: number | null;
  energy: number | null;
  price: Price;
  when: Partial<ProductionEvents>;
  requires: string[];
  buffs: [string, string][];
  actions: [string, string, string][];
}
interface Variant {
  id: string;
  itemId: string;
  quality: Quality;
  pack: string;
  cases: VariantCase[];
  offers: number[];
}
interface Profile {
  profile: "vanilla" | "modded";
  packs: { id: string; label: string }[];
  rows: Variant[];
  offers: ShopFact[];
}
export interface RecoveryData {
  profiles: Record<"vanilla" | "modded", Profile>;
}
export interface RecoveryQuery extends ProductionEventConditions {
  readonly professions: ProfessionSelections;
  readonly rivera: boolean;
  search: string;
  sort: "efficiency" | "health" | "energy";
  basis: "purchase" | "sale";
  target: Resource;
  preserveBuffs: boolean;
  artifactBook: boolean;
  bearKnowledge: boolean;
}
export interface RecoveryRow {
  id: string;
  itemId: string;
  name: string;
  source: string;
  quality: number;
  qualityLabel: string;
  health: number | null;
  energy: number | null;
  fullHealth: boolean;
  fullEnergy: boolean;
  impacts: string[];
  salePrice: number | null;
  unitPurchase: number | null;
  offer: RecoveryOffer | null;
  offers: RecoveryOffer[];
  efficiency: number | null;
}

const qualities: Record<Quality, string> = {
  0: "普通",
  1: "银星",
  2: "金星",
  4: "铱星",
};
const flags = [
  "rancher",
  "tiller",
  "artisan",
  "tapper",
  "bear",
  "fisher",
  "angler",
  "rivera",
  "artifact",
];
const numberOrNull = (v: unknown) => v === null || Number.isSafeInteger(v);
const nonnegative = (v: unknown) =>
  v === null || (Number.isSafeInteger(v) && Number(v) >= 0);
const stringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((s) => typeof s === "string");
const priceValid = (v: Price): boolean =>
  Array.isArray(v)
    ? v.length === 3 &&
      flags.includes(v[0]) &&
      priceValid(v[1]) &&
      priceValid(v[2])
    : nonnegative(v);
export function parseRecovery(raw: unknown): RecoveryData {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).join() !== "profiles"
  ) {
    throw new TypeError("恢复补给资料不完整");
  }
  const data = raw as RecoveryData;
  for (const name of ["vanilla", "modded"] as const) {
    const p = data.profiles?.[name];
    if (
      p?.profile !== name ||
      !Array.isArray(p.packs) ||
      !Array.isArray(p.offers) ||
      !Array.isArray(p.rows)
    ) {
      throw new TypeError("恢复补给资料不完整");
    }
    const packs = new Set(p.packs.map((s) => s.id));
    const scope = (v: unknown) => stringList(v) && v.every((s) => packs.has(s));
    if (
      !packs.has("V") ||
      !p.packs.every((s) => !!s.id && !!s.label) ||
      !p.offers.every(
        (o) =>
          !!o.id &&
          !!o.shop &&
          (typeof o.currency === "string" ||
            Number.isSafeInteger(o.currency)) &&
          typeof o.currencyLabel === "string" &&
          nonnegative(o.amount) &&
          nonnegative(o.susanAmount) &&
          nonnegative(o.tradeCount) &&
          (o.tradeItemId === null
            ? o.tradeItemName === null
            : o.tradeItemId.startsWith("(O)") && !!o.tradeItemName) &&
          nonnegative(o.minCount) &&
          nonnegative(o.maxCount) &&
          numberOrNull(o.stock) &&
          typeof o.condition === "string" &&
          ["fixed", "random", "conditional"].includes(o.supplyKind) &&
          scope(o.requires),
      )
    ) {
      throw new TypeError("恢复补给商店报价不完整");
    }
    const ids = new Set<string>();
    for (const row of p.rows) {
      if (
        !row.id ||
        ids.has(row.id) ||
        !row.itemId.startsWith("(O)") ||
        !packs.has(row.pack) ||
        !Object.hasOwn(qualities, row.quality) ||
        !Array.isArray(row.cases) ||
        !row.cases.length ||
        !Array.isArray(row.offers) ||
        !row.offers.every(
          (i) => Number.isSafeInteger(i) && i >= 0 && i < p.offers.length,
        ) ||
        !row.cases.every(
          (c) =>
            c.name &&
            scope(c.requires) &&
            numberOrNull(c.health) &&
            numberOrNull(c.energy) &&
            c.when &&
            Object.entries(c.when).every(
              ([key, value]) =>
                productionEventKeys.some((known) => known === key) &&
                typeof value === "boolean",
            ) &&
            priceValid(c.price) &&
            Array.isArray(c.buffs) &&
            c.buffs.every((b) => stringList(b) && b.length === 2) &&
            Array.isArray(c.actions) &&
            c.actions.every((a) => stringList(a) && a.length === 3),
        )
      ) {
        throw new TypeError("恢复补给变体资料不完整：" + row.id);
      }
      ids.add(row.id);
    }
  }
  return data;
}

function choosePrice(
  value: Price,
  active: Record<Flag, boolean>,
): number | null {
  while (Array.isArray(value)) {
    value = value[active[value[0]] ? 2 : 1];
  }
  return value;
}
function consumptionImpacts(v: VariantCase): string[] {
  const effects = v.buffs.map(([id, label]) =>
    id === "food"
      ? "替换当前食物增益"
      : id === "drink"
        ? "替换当前饮品增益"
        : "独立效果 · " + label,
  );
  for (const [kind, resource, label] of v.actions) {
    if (kind === "restore-full" || kind === "apply-buff") {
      continue;
    }
    if (label) {
      effects.push(label);
    } else if (kind === "remove-buff") {
      effects.push("移除状态 " + resource);
    } else if (kind === "increase-maximum" && resource === "energy") {
      effects.push("提高最大能量");
    }
  }
  return [...new Set(effects)];
}
function perUnit(o: RecoveryOffer): number | null {
  return o.currency === "gold" &&
    o.tradeItemId === null &&
    o.amount !== null &&
    o.amount >= 0 &&
    o.minCount !== null &&
    o.minCount > 0 &&
    o.minCount === o.maxCount &&
    o.stock !== 0
    ? o.amount / o.minCount
    : null;
}
export function queryRecovery(
  data: RecoveryData,
  q: RecoveryQuery,
): RecoveryRow[] {
  const current = data.profiles[q.selectedMods.length ? "modded" : "vanilla"];
  const enabled = new Set(["V", ...q.selectedMods]);
  const events = effectiveProductionEvents(q);
  const { farming, fishing, foraging } = q.professions;
  const active = {
    rancher: farming.level5 === "0",
    tiller: farming.level5 === "1",
    artisan: farming.level5 === "1" && farming.level10 === "4",
    tapper: foraging.level5 === "12" && foraging.level10 === "15",
    bear: q.bearKnowledge,
    artifact: q.artifactBook,
    fisher: fishing.level5 === "6",
    angler: fishing.level5 === "6" && fishing.level10 === "8",
    rivera: enabled.has("RSV") && q.rivera,
  };
  const term = q.search.trim().toLocaleLowerCase();
  const resource = q.sort === "efficiency" ? q.target : q.sort;
  const rows: RecoveryRow[] = [];
  for (const raw of current.rows) {
    if (!enabled.has(raw.pack)) {
      continue;
    }
    const v = raw.cases.find(
      (c) =>
        c.requires.every((id) => enabled.has(id)) &&
        matchesProductionEvents(c.when, events),
    );
    if (!v || (term && !v.name.toLocaleLowerCase().includes(term))) {
      continue;
    }
    const fullHealth = v.actions.some(
      (a) => a[0] === "restore-full" && a[1] === "health",
    );
    const fullEnergy = v.actions.some(
      (a) => a[0] === "restore-full" && a[1] === "energy",
    );
    if (
      (v[resource] ?? 0) <= 0 &&
      !(resource === "health" ? fullHealth : fullEnergy)
    ) {
      continue;
    }
    if (
      q.preserveBuffs &&
      (v.buffs.some(([id]) => id === "food" || id === "drink") ||
        v.actions.some(
          ([kind, id]) =>
            kind === "remove-buff" && (id === "food" || id === "drink"),
        ))
    ) {
      continue;
    }
    const offers: RecoveryOffer[] = [];
    let offer: RecoveryOffer | null = null;
    let unitPurchase: number | null = null;
    for (const index of raw.offers) {
      const fact = current.offers[index];
      if (!fact) {
        throw new TypeError("恢复补给报价引用无效");
      }
      if (!fact.requires.every((id) => enabled.has(id))) {
        continue;
      }
      const item =
        events.susan && fact.susanAmount !== null
          ? { ...fact, amount: fact.susanAmount }
          : fact;
      offers.push(item);
      const unit = perUnit(item);
      if (unit !== null && (unitPurchase === null || unit < unitPurchase)) {
        unitPurchase = unit;
        offer = item;
      }
    }
    const salePrice = choosePrice(v.price, active);
    const denominator = q.basis === "purchase" ? unitPurchase : salePrice;
    const amount = v[q.target];
    const fullTarget = q.target === "health" ? fullHealth : fullEnergy;
    const efficiency =
      !fullTarget &&
      amount !== null &&
      amount > 0 &&
      denominator !== null &&
      denominator > 0
        ? (amount * 100) / denominator
        : null;
    if (q.sort === "efficiency" && efficiency === null) {
      continue;
    }
    rows.push({
      id: raw.id,
      itemId: raw.itemId,
      name: v.name,
      quality: raw.quality,
      qualityLabel: qualities[raw.quality],
      source: raw.pack,
      health: v.health,
      energy: v.energy,
      fullHealth,
      fullEnergy,
      impacts: consumptionImpacts(v),
      salePrice,
      offers,
      offer,
      unitPurchase,
      efficiency,
    });
  }
  return rows.sort((a, b) => {
    // 完全恢复没有固定数值，排在可数值比较的结果之后。
    const av = a[q.sort];
    const bv = b[q.sort];
    return (
      (av === null ? Number(bv !== null) : bv === null ? -1 : bv - av) ||
      a.name.localeCompare(b.name, "zh-CN") ||
      a.quality - b.quality ||
      a.id.localeCompare(b.id)
    );
  });
}
