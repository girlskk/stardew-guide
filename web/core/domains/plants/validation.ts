import {
  parseCropFertilizers,
  parseCropGrowth,
  parseCropQualityMask,
  parseSeedOffer,
} from "../crops/validation";
import { isPlantIdentity } from "./catalogue";
import type {
  MobilePlantsData,
  MobilePlantsProfile,
  PlantItem,
  WoodyPlant,
} from "./contracts";
type RecordValue = Record<string, unknown>;
function fail(path: string): never {
  throw new Error("植物资料合同不合法：" + path);
}
function record(value: unknown, path: string): RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as RecordValue)
    : fail(path);
}
function text(value: unknown, path: string, nonempty = false): string {
  return typeof value === "string" &&
    (!nonempty ||
      (value.length > 0 &&
        value.trim() === value &&
        !/[\u0000-\u001f]/.test(value)))
    ? value
    : fail(path);
}
function nullableText(value: unknown, path: string): string | null {
  return value === null ? null : text(value, path, true);
}
function number(value: unknown, path: string, minimum = -Infinity): number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum
    ? value
    : fail(path);
}
function integer(value: unknown, path: string, minimum = -Infinity): number {
  const result = number(value, path, minimum);
  return Number.isSafeInteger(result) ? result : fail(path);
}
function nullableInteger(
  value: unknown,
  path: string,
  minimum = 0,
): number | null {
  return value === null ? null : integer(value, path, minimum);
}
function probability(value: unknown, path: string): number | null {
  return value === null
    ? null
    : number(value, path, 0) <= 1
      ? (value as number)
      : fail(path);
}
function boolean(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : fail(path);
}
function list<T>(
  value: unknown,
  path: string,
  read: (value: unknown, path: string) => T,
): T[] {
  return Array.isArray(value)
    ? value.map((item, index) => read(item, `${path}[${index}]`))
    : fail(path);
}
function unique<T>(values: readonly T[], path: string): void {
  if (new Set(values).size !== values.length) {
    fail(path);
  }
}
function texts(value: unknown, path: string, nonempty = false): string[] {
  const result = list(value, path, (entry, p) => text(entry, p, true));
  if (nonempty && !result.length) {
    fail(path);
  }
  return result;
}
function refs(value: unknown, path: string): void {
  texts(value, path, true);
}
function oid(value: unknown, path: string): string {
  const result = text(value, path, true);
  return /^\(O\)\S+$/.test(result) ? result : fail(path);
}
function oneOf<T extends string>(
  value: unknown,
  values: readonly T[],
  path: string,
): T {
  return typeof value === "string" && values.includes(value as T)
    ? (value as T)
    : fail(path);
}
function icon(value: unknown, path: string, profile: string): void {
  if (
    value !== null &&
    (typeof value !== "string" ||
      !new RegExp(`^plants/${profile}/[A-Za-z0-9_.%~-]+\\.png$`).test(value) ||
      value.includes(".."))
  ) {
    fail(path);
  }
}
function seasons(value: unknown, path: string): void {
  const result = list(value, path, (item, p) =>
    oneOf(item, ["spring", "summer", "fall", "winter"], p),
  );
  unique(result, path);
}
function quality(value: unknown, path: string, minimum = -Infinity): void {
  const result = list(value, path, (item, p) => integer(item, p, minimum));
  if (result.length !== 4) {
    fail(path);
  }
}
function dependencies(
  value: unknown,
  path: string,
  packs: ReadonlySet<string>,
): void {
  const result = texts(value, path);
  unique(result, path);
  for (const item of result) {
    if (!packs.has(item)) {
      fail(path);
    }
  }
}
function item(
  value: unknown,
  path: string,
  profile: string,
  packs: ReadonlySet<string>,
): PlantItem {
  const data = record(value, path);
  oid(data.id, path + ".id");
  text(data.name, path + ".name", true);
  nullableText(data.en, path + ".en");
  if (!packs.has(text(data.contentPack, path + ".contentPack"))) {
    fail(path);
  }
  icon(data.icon, path + ".icon", profile);
  text(data.description, path + ".description");
  integer(data.categoryId, path + ".categoryId");
  integer(data.base, path + ".base", 0);
  refs(data.sourceRefs, path + ".sourceRefs");
  list(data.memberships, path + ".memberships", (entry, p) => {
    const row = record(entry, p);
    oneOf(row.kind, ["flower", "herb"], p);
    dependencies(row.requires, p + ".requires", packs);
    refs(row.sourceRefs, p + ".sourceRefs");
    if (row.kind === "flower" && data.categoryId !== -80) {
      fail(p);
    }
    return row.kind;
  });
  const prices = record(data.prices, path + ".prices");
  for (const key of ["none", "tiller", "bear", "tillerBear"]) {
    quality(prices[key], path + ".prices." + key, 0);
  }
  if (data.restoration !== null) {
    const food = record(data.restoration, path + ".restoration");
    quality(food.energy, path + ".energy");
    quality(food.health, path + ".health");
  }
  list(data.buffs, path + ".buffs", (entry, p) => {
    const buff = record(entry, p);
    text(buff.id, p, true);
    text(buff.label, p);
    for (const [key, val] of Object.entries(record(buff.attributes, p))) {
      text(key, p, true);
      number(val, p);
    }
    const duration = record(buff.duration, p);
    oneOf(duration.kind, ["day", "timed", "none"], p);
    if (duration.milliseconds !== null) {
      number(duration.milliseconds, p, 0);
    }
    const regen = record(buff.regen, p);
    number(regen.healthPerSecond, p);
    number(regen.energyPerSecond, p);
    boolean(buff.isDebuff, p);
    return buff;
  });
  if (data.annual !== null) {
    const annual = record(data.annual, path + ".annual");
    const plantings = list(
      annual.plantings,
      path + ".annual.plantings",
      (entry, p) => {
        const row = record(entry, p);
        text(row.id, p, true);
        oid(row.seedId, p);
        text(row.name, p, true);
        seasons(row.seasons, p);
        boolean(row.special, p);
        integer(row.growthDays, p, 1);
        parseCropGrowth(row.growth, p + ".growth");
        nullableInteger(row.regrowDays, p, 1);
        nullableInteger(row.harvestExperience, p);
        parseCropQualityMask(row.qualityMask, p + ".qualityMask");
        boolean(row.sickle, p);
        boolean(row.trellis, p);
        return row.id;
      },
    );
    unique(plantings, path + ".annual.plantings");
    if (!plantings.length) {
      fail(path + ".annual");
    }
  }
  if (data.forage !== null) {
    const forage = record(data.forage, path + ".forage");
    const identities = list(
      forage.sources,
      path + ".forage.sources",
      (entry, p) => {
        const source = record(entry, p);
        const id = text(source.id, p + ".id", true);
        seasons(source.seasons, p + ".seasons");
        boolean(source.special, p + ".special");
        dependencies(source.requires, p + ".requires", packs);
        refs(source.sourceRefs, p + ".sourceRefs");
        return id;
      },
    );
    unique(identities, path + ".forage.sources");
  }
  texts(data.producerIds, path + ".producerIds");
  const detail = record(data.detail, path + ".detail");
  oneOf(detail.kind, ["crop", "forage", "plant-item"], path + ".detail.kind");
  oid(detail.id, path + ".detail.id");
  if (detail.id !== data.id) {
    fail(path + ".detail.id");
  }
  return data as unknown as PlantItem;
}
function plant(
  value: unknown,
  path: string,
  profile: string,
  packs: ReadonlySet<string>,
): WoodyPlant {
  const data = record(value, path);
  if (!isPlantIdentity(data.id)) {
    fail(path + ".id");
  }
  text(data.nativeId, path + ".nativeId", true);
  const kind = oneOf(
    data.kind,
    ["wild-tree", "fruit-tree", "bush"],
    path + ".kind",
  );
  if (!(data.id as string).startsWith("(O)")) {
    const native: unknown = JSON.parse(data.id as string);
    if (
      !Array.isArray(native) ||
      native[1] !== kind ||
      native[2] !== data.nativeId
    ) {
      fail(path + ".id");
    }
  }
  text(data.name, path + ".name", true);
  nullableText(data.en, path);
  if (!packs.has(text(data.contentPack, path))) {
    fail(path);
  }
  dependencies(data.requires, path, packs);
  icon(data.icon, path + ".icon", profile);
  text(data.description, path);
  refs(data.sourceRefs, path);
  texts(data.notes, path);
  const seeds = list(data.seedItemIds, path, oid);
  unique(seeds, path);
  const growth = record(data.growth, path + ".growth");
  const growthKind = oneOf(
    growth.kind,
    ["fixed", "random-stages", "unknown"],
    path,
  );
  nullableInteger(growth.days, path, 1);
  if ((growthKind === "fixed") !== (growth.days !== null)) {
    fail(path + ".growth.days");
  }
  probability(growth.growthChance, path);
  probability(growth.fertilizedGrowthChance, path);
  oneOf(
    growth.treeFertilizer,
    ["effective", "not-applicable", "unknown"],
    path,
  );
  texts(growth.notes, path);
  refs(growth.sourceRefs, path);
  const productionIds = list(
    data.production,
    path + ".production",
    (entry, p) => {
      const row = record(entry, p);
      text(row.id, p, true);
      const items = list(row.itemIds, p + ".itemIds", oid);
      unique(items, p);
      if (!items.length) {
        fail(p);
      }
      const min = nullableInteger(row.minCount, p);
      const max = nullableInteger(row.maxCount, p);
      if (min !== null && max !== null && min > max) {
        fail(p);
      }
      probability(row.chance, p);
      seasons(row.seasons, p);
      if (row.dates !== null) {
        const dates = list(row.dates, p, (val, at) => integer(val, at, 1));
        unique(dates, p);
        if (dates.some((day) => day > 28)) {
          fail(p);
        }
      }
      nullableInteger(row.intervalDays, p, 1);
      parseCropQualityMask(row.qualityMask, p + ".qualityMask");
      text(row.qualityText, p);
      texts(row.conditions, p);
      texts(row.notes, p);
      dependencies(row.requires, p, packs);
      refs(row.sourceRefs, p);
      return row.id;
    },
  );
  unique(productionIds, path + ".production");
  const acquisition = record(data.acquisition, path + ".acquisition");
  oneOf(acquisition.coverage, ["known", "partial", "unknown"], path);
  const methodIds = list(
    acquisition.methods,
    path + ".acquisition.methods",
    (value, at) => {
      const method = record(value, at);
      const mode = oneOf(
        method.mode,
        ["method", "shop-access", "shop-alternative"],
        at,
      );
      const shopId = nullableText(method.shopId, at);
      if ((mode === "method") !== (shopId === null)) {
        fail(at);
      }
      text(method.label, at, true);
      const cost = nullableText(method.cost, at);
      texts(method.notes, at, cost === null);
      dependencies(method.contentPacks, at, packs);
      return text(method.id, at, true);
    },
  );
  unique(methodIds, path + ".acquisition.methods");
  const offerIds = list(
    acquisition.offers,
    path + ".acquisition.offers",
    (value, at) => {
      const offer = parseSeedOffer(value, at);
      dependencies(offer.contentPacks, at, packs);
      return offer.id;
    },
  );
  unique(offerIds, path + ".acquisition.offers");
  refs(acquisition.sourceRefs, path);
  return data as unknown as WoodyPlant;
}
function profile(
  value: unknown,
  name: "vanilla" | "modded",
): MobilePlantsProfile {
  const data = record(value, name);
  if (data.profile !== name) {
    fail(name);
  }
  const provenance = record(data.provenance, name);
  text(provenance.sourceId, name, true);
  text(provenance.gameVersion, name, true);
  const packs = list(data.contentPacks, name, (entry, path) => {
    const pack = record(entry, path);
    text(pack.label, path, true);
    return text(pack.id, path, true);
  });
  unique(packs, name);
  if (!packs.includes("V")) {
    fail(name);
  }
  const allowed = new Set(packs);
  parseCropFertilizers(data.fertilizers, name + ".fertilizers");
  const items = list(data.items, name + ".items", (entry, p) =>
    item(entry, p, name, allowed),
  );
  unique(
    items.map((item) => item.id),
    name + ".items",
  );
  const plants = list(data.plants, name + ".plants", (entry, p) =>
    plant(entry, p, name, allowed),
  );
  unique(
    plants.map((plant) => plant.id),
    name + ".plants",
  );
  const itemIds = new Set(items.map((item) => item.id));
  const plantIds = new Set(plants.map((plant) => plant.id));
  for (const item of items) {
    if (item.producerIds.some((id) => !plantIds.has(id))) {
      fail(name + ".producerIds");
    }
    for (const row of item.annual?.plantings ?? []) {
      if (!itemIds.has(row.seedId)) {
        fail(name + ".seedId");
      }
    }
  }
  for (const plant of plants) {
    for (const id of plant.seedItemIds) {
      if (!itemIds.has(id)) {
        fail(name + ".seedItemIds");
      }
    }
    for (const rule of plant.production) {
      for (const id of rule.itemIds) {
        if (!itemIds.has(id)) {
          fail(name + ".production.itemIds");
        }
      }
    }
  }
  const coverage = record(data.coverage, name);
  if (coverage.kind !== "partial") {
    fail(name);
  }
  texts(coverage.notes, name);
  refs(coverage.sourceRefs, name);
  return data as unknown as MobilePlantsProfile;
}
export function parseMobilePlantsData(value: unknown): MobilePlantsData {
  const data = record(value, "data");
  if (Object.keys(data).length !== 1) {
    fail("data");
  }
  const profiles = record(data.profiles, "profiles");
  profile(profiles.vanilla, "vanilla");
  profile(profiles.modded, "modded");
  return data as unknown as MobilePlantsData;
}
