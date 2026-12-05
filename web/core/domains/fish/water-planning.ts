import type { ProfessionSelections } from "../professions/catalogue";
import type { PriceMatrix } from "./prices";

export type Profiles<T> = {
  profiles: { vanilla: T; modded: T };
};
export interface WaterFish {
  id: string;
  name: string;
  en: string;
  contentPack: string;
  legendary: boolean;
  prices: PriceMatrix;
  riveraPrices: PriceMatrix;
  smoked: readonly [PriceMatrix, PriceMatrix];
  riveraSmoked: readonly [PriceMatrix, PriceMatrix];
}
export interface WaterSite {
  id: string;
  name: string;
  contentPack: string;
  entries: {
    fish: string;
    seasons: string[];
    times: number[][];
    issues: string[];
    issueCodes: string[];
    ruleKey: string;
    weatherId: string;
    events: string[];
  }[];
}
export interface PondReward {
  id: string;
  name: string;
  contentPack: string;
  rewardRuleId: string;
  salePrice: number;
  reachable: boolean;
  roe: boolean;
  min: number;
  max: number;
  population: number;
}
export interface PondFish {
  id: string;
  name: string;
  pack: string;
  contentPack: string;
  maxPopulation: number;
  breeds: boolean;
  spawnDays: number;
  roePrice: number;
  agedPrice: number;
  artisanAgedPrice: number;
  agedMinutes: number;
  rewards: PondReward[];
  byPopulation: Record<string, { probabilities: number[]; roeMean: number }>;
}
export interface WaterProfile {
  profile: string;
  fish: WaterFish[];
  sites: WaterSite[];
  ponds: PondFish[];
}
export const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function requireData(test: unknown, label: string): asserts test {
  if (!test) {
    throw new Error("规划资料字段无效 · " + label);
  }
}
export function assertProfiles(
  value: unknown,
): asserts value is Profiles<unknown> {
  requireData(
    record(value) &&
      Object.keys(value).join() === "profiles" &&
      record(value.profiles),
    "profiles",
  );
  for (const key of ["vanilla", "modded"]) {
    const profile = value.profiles[key];
    requireData(record(profile) && profile.profile === key, key);
  }
}
const finite = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const matrix = (v: unknown) =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((q) => Array.isArray(q) && q.length === 4 && q.every(finite));
function rows(v: unknown): v is Record<string, unknown>[] {
  return (
    Array.isArray(v) &&
    v.every(
      (row) =>
        record(row) &&
        typeof row.id === "string" &&
        typeof row.name === "string" &&
        typeof row.contentPack === "string",
    ) &&
    new Set(v.map((row) => row.id)).size === v.length
  );
}
export function validateFish(v: unknown): asserts v is WaterFish[] {
  requireData(
    rows(v) &&
      v.every(
        (f) =>
          typeof f.legendary === "boolean" &&
          matrix(f.prices) &&
          matrix(f.riveraPrices) &&
          [f.smoked, f.riveraSmoked].every(
            (x) => Array.isArray(x) && x.length === 2 && x.every(matrix),
          ),
      ),
    "fish prices",
  );
}
export function parseWaters(v: unknown): Profiles<WaterProfile> {
  assertProfiles(v);
  for (const p of Object.values(v.profiles)) {
    requireData(record(p) && rows(p.sites) && rows(p.ponds), "water profiles");
    validateFish(p.fish);
    const ids = new Set(p.fish.map((f) => f.id));
    for (const s of p.sites) {
      requireData(
        Array.isArray(s.entries) &&
          s.entries.every(
            (e) =>
              record(e) &&
              typeof e.fish === "string" &&
              ids.has(e.fish) &&
              typeof e.ruleKey === "string" &&
              Array.isArray(e.times) &&
              e.times.every(
                (t) => Array.isArray(t) && t.length === 2 && t.every(finite),
              ) &&
              Array.isArray(e.events) &&
              Array.isArray(e.seasons) &&
              Array.isArray(e.issueCodes) &&
              Array.isArray(e.issues) &&
              e.issues.length === e.issueCodes.length,
          ),
        "site rules",
      );
    }
    for (const f of p.ponds) {
      requireData(
        typeof f.id === "string" &&
          ids.has(f.id) &&
          Array.isArray(f.rewards) &&
          record(f.byPopulation) &&
          typeof f.maxPopulation === "number" &&
          Number.isInteger(f.maxPopulation) &&
          f.maxPopulation > 0,
        "pond",
      );
      requireData(
        f.rewards.every(
          (r) =>
            record(r) &&
            typeof r.id === "string" &&
            typeof r.name === "string" &&
            typeof r.contentPack === "string" &&
            typeof r.reachable === "boolean" &&
            typeof r.roe === "boolean" &&
            typeof r.salePrice === "number" &&
            Number.isFinite(r.salePrice) &&
            r.salePrice >= 0,
        ),
        "pond rewards",
      );
      const n = f.rewards.length;
      for (let i = 1; i <= f.maxPopulation; i++) {
        const pop = f.byPopulation[String(i)];
        requireData(
          record(pop) &&
            finite(pop.roeMean) &&
            Array.isArray(pop.probabilities) &&
            pop.probabilities.length === n &&
            pop.probabilities.every(
              (v) => typeof v === "number" && v >= 0 && v <= 1,
            ),
          "population",
        );
      }
    }
  }
  return v as Profiles<WaterProfile>;
}
export interface PlanConditions {
  selectedMods: readonly string[];
  professions: ProfessionSelections;
  rivera: boolean;
  bearKnowledge: boolean;
  artifactBook: boolean;
  goldenCracker: boolean;
  artisanEvents: { susan: boolean };
  assumptions: { coalPrice: number; dailyLuck: number };
  fishingEvents: Readonly<Record<string, boolean>>;
}
export function siteConditions(
  p: Pick<
    PlanConditions,
    "professions" | "rivera" | "selectedMods" | "assumptions" | "fishingEvents"
  >,
) {
  const { farming, fishing } = p.professions;
  return {
    profession: fishing.level10 === "8" ? 2 : fishing.level5 === "6" ? 1 : 0,
    rivera: p.rivera && p.selectedMods.includes("RSV"),
    artisan: farming.level10 === "4",
    coal: p.assumptions.coalPrice,
    dailyLuck: p.assumptions.dailyLuck,
    events: p.selectedMods.includes("SVE")
      ? Object.keys(p.fishingEvents).filter((id) => p.fishingEvents[id])
      : [],
  };
}
export function waterConditions(p: PlanConditions) {
  const site = siteConditions(p);
  const { farming, foraging, mining } = p.professions;
  return {
    ...site,
    fishingProfession: site.profession,
    rancher: farming.level5 === "0",
    tiller: farming.level5 === "1",
    tapper: foraging.level10 === "15",
    blacksmith: mining.level10 === "20",
    gemologist: mining.level10 === "23",
    bearKnowledge: p.bearKnowledge,
    artifactGuide: p.artifactBook,
    goldenCracker: p.goldenCracker,
    susan: p.selectedMods.includes("SVE") && p.artisanEvents.susan,
    coalPrice: p.assumptions.coalPrice,
  };
}
export type WaterConditions = ReturnType<typeof waterConditions>;

export function projectWaterSites(
  profile: WaterProfile,
  selectedMods: readonly string[],
) {
  const allowed = new Set(["V", ...selectedMods]);
  const fish = new Map(
    profile.fish
      .filter((record) => allowed.has(record.contentPack))
      .map((record) => [record.id, record]),
  );
  const sites = profile.sites
    .filter((site) => allowed.has(site.contentPack))
    .map((site) => ({
      ...site,
      entries: site.entries.filter((entry) => fish.has(entry.fish)),
    }));
  return { fish, sites };
}

export function visiblePond(
  f: PondFish,
  owners: ReadonlySet<string>,
): PondFish {
  const indices = f.rewards.flatMap((r, i) =>
    owners.has(r.contentPack) ? [i] : [],
  );
  if (indices.length === f.rewards.length) {
    return f;
  }
  return {
    ...f,
    rewards: f.rewards.filter((r) => owners.has(r.contentPack)),
    byPopulation: Object.fromEntries(
      Object.entries(f.byPopulation).map(([n, p]) => [
        n,
        {
          ...p,
          probabilities: p.probabilities.filter((_, i) => indices.includes(i)),
        },
      ]),
    ),
  };
}

// Selected progression ingredients from native forge, building and crafting rules.
// Order is editorial. Game item IDs remain the identity for rules and grouping.
const pondPurposeOrder = new Map(
  [
    "74",
    "852",
    "848",
    "787",
    "RiverJelly",
    "SeaJelly",
    "CaveJelly",
    "FlashShifter.StardewValleyExpandedCP_Void_Pebble",
    "DN.SnS_WaterEssence",
    "DN.SnS_druidicessence",
  ].map((id, index) => [id, index]),
);

export interface PondMaterialTarget {
  id: string;
  name: string;
  priority: boolean;
}

/** All reachable non-roe targets in the given source projection, regardless of current population. */
export function pondMaterialTargets(
  ponds: readonly PondFish[],
): PondMaterialTarget[] {
  const targets = new Map<
    string,
    { id: string; name: string; price: number; bestChance: number }
  >();
  for (const fish of ponds) {
    const full = fish.byPopulation[String(fish.maxPopulation)];
    if (!full) {
      throw new Error("缺少满塘产出概率：" + fish.id);
    }
    const chances = new Map<string, number>();
    fish.rewards.forEach((reward, i) => {
      if (!reward.reachable || reward.roe) {
        return;
      }
      if (!targets.has(reward.id)) {
        targets.set(reward.id, {
          id: reward.id,
          name: reward.name,
          price: reward.salePrice,
          bestChance: 0,
        });
      }
      // Repeated rules for one item are mutually exclusive. Their daily probabilities add.
      const chance = full.probabilities[i];
      if (chance === undefined) {
        throw new Error("缺少鱼塘材料概率：" + reward.rewardRuleId);
      }
      chances.set(reward.id, (chances.get(reward.id) ?? 0) + chance);
    });
    for (const [id, chance] of chances) {
      const target = targets.get(id);
      if (target && chance > target.bestChance) {
        target.bestChance = chance;
      }
    }
  }
  return [...targets.values()]
    .map((target) => {
      const purpose = pondPurposeOrder.get(target.id);
      const group =
        purpose !== undefined
          ? 0
          : target.price >= 2500
            ? 1
            : target.price >= 500 &&
                target.bestChance > 0 &&
                target.bestChance <= 0.01
              ? 2
              : 3;
      return { ...target, group, purpose: purpose ?? 0 };
    })
    .sort(
      (a, b) =>
        a.group - b.group ||
        a.purpose - b.purpose ||
        (a.group === 1
          ? b.price - a.price
          : a.group === 2
            ? a.bestChance - b.bestChance
            : 0) ||
        a.name.localeCompare(b.name, "zh-CN") ||
        a.id.localeCompare(b.id),
    )
    .map(({ id, name, group }) => ({ id, name, priority: group < 3 }));
}
