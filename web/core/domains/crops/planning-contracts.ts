import type { CropFertilizer } from "./contracts";

export const seasons = ["spring", "summer", "fall", "winter"] as const;
export type Season = (typeof seasons)[number];
export type Place = "outdoor" | "greenhouse" | "gingerIsland";
export type HarvestType = "single" | "repeat";
export type Mode = "none" | "artisan" | "nonartisan" | "rancher";
export type Scene = "woody" | "transition" | "honey" | "aging";
export interface Plant {
  care: { isPaddy: boolean } | null;
  id: string;
  seedId: string;
  ruleId: string;
  itemId: string;
  name: string;
  seedName: string;
  kind: "crop" | "fruit-tree" | "bush";
  pack: string;
  types: string[];
  seasons: Season[];
  amount: number;
  growth: number;
  regrow: number;
  cost: number | null;
  referenceCost: number | null;
  acquisition: string;
  outdoor: boolean;
  locations: Place[];
}
export interface Device {
  id: string;
  name: string;
  chain: boolean;
  machines: string[];
}
export interface Growth {
  days: number;
  regrow: number;
  seedCost: number | null;
}
export interface PlanItem {
  item: string;
  name: string;
  raw: number;
  amount: number;
  eventValues?: Record<string, { raw: number }>;
}
export interface Route {
  id: string;
  selectionId: string;
  net: number;
  path: string;
  machines: string[];
  time: string;
  work: Record<string, { days: number; batches: number; bulk: boolean }>;
  contentPacks: string[];
  coalUnits: number;
  coalReferencePrice: number;
  batchDays: number;
}
export interface Variant {
  selectionPlans: Record<string, PlanItem[]>;
  selectionRoutes: Record<string, Route[]>;
}
export interface Methods {
  fertilizers: { id: string; name: string }[];
  selectionDevices: Device[];
  machineNames: Record<string, string>;
  professions: Record<Mode, Variant>;
  bearProfessions: Record<Mode, Partial<Variant>>;
  plantingMetadata: Record<
    string,
    {
      kindId: string;
      harvests: number;
      seedCost: number | null;
      regrow: number;
      growth: number;
    }
  >;
  growth: Record<string, Record<string, Growth>>;
  agriculturistGrowth: Methods["growth"];
  paddyGrowth: Methods["growth"];
  paddyAgriculturistGrowth: Methods["growth"];
}
export interface Payment {
  gross: number;
  perRaw: number;
  extraPerCaskDay: number;
  eventValues?: Record<string, Partial<Payment>>;
}
export interface Honey {
  honeyName: string;
  base: number;
  values: Record<string, { sale: number; extra: string }>;
  extraPacks: string[];
}
export interface Aging {
  caskCount: number;
  plantingId: string;
  itemId: string;
  name: string;
  path: string;
  rawCount: number;
  days: number;
  values: Record<string, Payment>;
  contentPacks: string[];
  coalUnits: number;
  coalReferencePrice: number;
}
export interface WoodyProduction {
  itemIds: string[];
  seasons: Season[];
  dates: number[] | null;
  intervalDays: number | null;
  chance: number;
  minCount: number | null;
  maxCount: number | null;
  requires: string[];
}
export interface Profile {
  profile: "vanilla" | "modded";
  provenance: { sourceId: string; gameVersion: string };
  plants: Record<string, Plant>;
  methods: Methods;
  machinePacks: Record<string, string>;
  fertilizers: CropFertilizer[];
  woodyProduction: Record<string, WoodyProduction[]>;
  honey: Record<string, Honey>;
  wildHoneySaleByMode: Record<Mode, number>;
  aging: Record<string, Aging>;
  transition: Record<Season, string[]>;
}
export interface Payload {
  profiles: { vanilla: Profile; modded: Profile };
  annualAlternatives: {
    withoutPack: string;
    seedId: string;
    ruleId: string;
  }[];
}
export interface Harvest {
  perHarvest: number;
  path: string;
  time: string;
  workPerHarvest: Route["work"];
  daysPerHarvest: number;
  selections: {
    itemId: string;
    amount: number;
    routeId: string | null;
    machines: string[];
    perItem: number;
  }[];
}
export interface Calendar {
  days: number;
  regrow: number;
  harvests: number;
  seeds: number;
  activeDays: number;
  seedCost: number | null;
  bySeason: Record<
    string,
    { harvests: number; seeds: number; activeDays: number }
  >;
  totals: { harvests: number; seeds: number; activeDays: number };
}
export type RowValue = { key: string; label: string } & (
  | { text: string }
  | { amountG: number | null; unit: string; dailyG?: number | null }
  | { seasons: Season[] }
);
export interface PlanningRow {
  harvestType?: HarvestType;
  id: string;
  plant: Plant;
  name: string;
  primary: RowValue[];
  details: RowValue[];
  rank: number | null;
  processed: number | null;
  // 木本方案所用的设备或设备链，缺失表示没有可用的加工方案。
  processingMethod?: string;
  // 换季保肥方案的加工耗时，未产生收获时缺失。
  processingTime?: string;
  daily: number | null;
  suitableDays: number | null;
  days: number | null;
  caskGain: number | null;
  harvests: number | null;
  // 从查询起始季起算的首次收获日，木本年表从春季 1 日起算。
  first: number | null;
  sale: number | null;
  status: "ready" | "unknown" | "excluded";
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
/** 计算前验证同批资料，包括原生 ID 及引用。 */
export function parsePlantingPlanning(value: unknown): Payload {
  if (
    !record(value) ||
    Object.keys(value).sort().join() !== "annualAlternatives,profiles" ||
    !record(value.profiles) ||
    !Array.isArray(value.annualAlternatives)
  ) {
    throw new Error("种植规划资料不完整");
  }
  for (const profile of ["vanilla", "modded"] as const) {
    const p = value.profiles[profile];
    if (
      !record(p) ||
      p.profile !== profile ||
      !record(p.provenance) ||
      typeof p.provenance.sourceId !== "string" ||
      typeof p.provenance.gameVersion !== "string" ||
      !record(p.plants) ||
      !record(p.methods) ||
      !record(p.woodyProduction) ||
      !record(p.methods.professions) ||
      !record(p.methods.bearProfessions) ||
      !Array.isArray(p.methods.selectionDevices) ||
      !record(p.transition) ||
      !record(p.honey) ||
      !record(p.wildHoneySaleByMode) ||
      !record(p.aging) ||
      !record(p.machinePacks) ||
      !Array.isArray(p.fertilizers)
    ) {
      throw new Error("种植规划资料不完整");
    }
    const plants = p.plants;
    for (const season of seasons) {
      const ids = p.transition[season];
      if (
        !Array.isArray(ids) ||
        !ids.every((id) => typeof id === "string" && Object.hasOwn(plants, id))
      ) {
        throw new Error("无效换季种植名单");
      }
    }
    for (const [id, rules] of Object.entries(p.woodyProduction)) {
      if (
        !Object.hasOwn(plants, id) ||
        !Array.isArray(rules) ||
        !rules.length ||
        !rules.every(
          (rule: unknown) =>
            record(rule) &&
            Array.isArray(rule.itemIds) &&
            rule.itemIds.length > 0 &&
            rule.itemIds.every((item) => typeof item === "string") &&
            Array.isArray(rule.seasons) &&
            rule.seasons.every((s) => seasons.includes(s)) &&
            (rule.dates === null ||
              (Array.isArray(rule.dates) &&
                rule.dates.every(
                  (d) => Number.isInteger(d) && d >= 1 && d <= 28,
                ))) &&
            (rule.intervalDays === null ||
              (typeof rule.intervalDays === "number" &&
                Number.isInteger(rule.intervalDays) &&
                rule.intervalDays > 0)) &&
            typeof rule.chance === "number" &&
            rule.chance >= 0 &&
            rule.chance <= 1 &&
            (rule.minCount === null ||
              (typeof rule.minCount === "number" &&
                Number.isFinite(rule.minCount) &&
                rule.minCount >= 0)) &&
            (rule.maxCount === null ||
              (typeof rule.maxCount === "number" &&
                Number.isFinite(rule.maxCount) &&
                rule.maxCount >= 0)) &&
            Array.isArray(rule.requires) &&
            rule.requires.every((p) => typeof p === "string"),
        )
      ) {
        throw new Error("无效木本产出规则 " + id);
      }
    }
    for (const row of Object.values(p.aging)) {
      if (
        !record(row) ||
        typeof row.caskCount !== "number" ||
        !Number.isFinite(row.caskCount) ||
        row.caskCount <= 0
      ) {
        throw new Error("无效陈酿批量");
      }
    }
    for (const [id, plant] of Object.entries(p.plants)) {
      if (
        !record(plant) ||
        plant.id !== id ||
        typeof plant.seedId !== "string" ||
        !["normal", "early-harvest"].includes(String(plant.ruleId)) ||
        !Array.isArray(plant.seasons) ||
        plant.seasons.some((s) => !seasons.includes(s)) ||
        !Array.isArray(plant.locations) ||
        !Array.isArray(plant.types) ||
        (plant.kind === "crop" &&
          (!record(plant.care) || typeof plant.care.isPaddy !== "boolean")) ||
        typeof plant.name !== "string" ||
        typeof plant.pack !== "string" ||
        typeof plant.growth !== "number" ||
        (plant.cost !== null && typeof plant.cost !== "number")
      ) {
        throw new Error("无效种植记录 " + id);
      }
    }
    for (const mode of ["none", "nonartisan", "artisan", "rancher"]) {
      const wildSale = p.wildHoneySaleByMode[mode];
      if (
        typeof wildSale !== "number" ||
        !Number.isFinite(wildSale) ||
        wildSale < 0
      ) {
        throw new Error("缺少野蜂蜜职业报价 " + mode);
      }
      const v = p.methods.professions[mode];
      if (
        !record(v) ||
        !record(v.selectionPlans) ||
        !record(v.selectionRoutes)
      ) {
        throw new Error("缺少职业规划资料 " + mode);
      }
      for (const id of Object.keys(p.plants)) {
        if (!Array.isArray(v.selectionPlans[id])) {
          throw new Error("缺少种植路线 " + id);
        }
      }
    }
  }
  return value as unknown as Payload;
}
