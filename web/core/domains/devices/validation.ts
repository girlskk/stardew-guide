import type {
  Device,
  DeviceMaterial,
  MobileDeviceData,
  MobileDeviceProfile,
} from "./contracts";
import { isDeviceIdentity } from "./catalogue";

function invalid(path: string): never {
  throw new Error("设备资料合同不合法：" + path);
}
function obj(value: unknown, path: string): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid(path);
}
function text(value: unknown, path: string): string {
  return typeof value === "string" ? value : invalid(path);
}
function id(value: unknown, path: string): string {
  const result = text(value, path);
  return result.trim() === result &&
    result.length > 0 &&
    !/[\u0000-\u001f]/.test(result)
    ? result
    : invalid(path);
}
function num(value: unknown, path: string): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : invalid(path);
}
function bool(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : invalid(path);
}
function list<T>(
  value: unknown,
  path: string,
  parse: (value: unknown, path: string) => T,
): T[] {
  return Array.isArray(value)
    ? value.map((entry, index) => parse(entry, path + "." + index))
    : invalid(path);
}
function nullable<T>(
  value: unknown,
  path: string,
  parse: (value: unknown, path: string) => T,
): T | null {
  return value === null ? null : parse(value, path);
}
function choice<T extends string>(
  value: unknown,
  path: string,
  values: readonly T[],
): T {
  return values.find((entry) => entry === value) ?? invalid(path);
}
function strings(value: unknown, path: string): string[] {
  const values = list(value, path, id);
  if (new Set(values).size !== values.length) invalid(path);
  return values;
}
function refs(value: unknown, path: string): string[] {
  const values = strings(value, path);
  return values.length ? values : invalid(path);
}
function material(value: unknown, path: string): DeviceMaterial {
  const row = obj(value, path),
    itemId = id(row.itemId, path);
  if (!/^\((O|BC)\)\S+$/.test(itemId)) invalid(path);
  const count = num(row.count, path);
  if (!count) invalid(path);
  return {
    itemId,
    label: id(row.label, path),
    count,
    contentPack: id(row.contentPack, path),
  };
}
function device(value: unknown, path: string): Device {
  const row = obj(value, path),
    native = id(row.id, path);
  const kind = choice(row.kind, path, ["machine", "building"]);
  if (
    !isDeviceIdentity(native) ||
    (kind === "building") !== (native === "Mill")
  )
    invalid(path);
  const acquisition = obj(row.acquisition, path),
    operation = obj(row.operation, path);
  const icon = nullable(row.icon, path, id);
  if (
    icon !== null &&
    !/^devices\/(vanilla|modded)\/[A-Za-z0-9_.%~-]+\.png$/.test(icon)
  )
    invalid(path);
  return {
    id: native,
    kind,
    name: id(row.name, path),
    en: nullable(row.en, path, text),
    description: text(row.description, path),
    contentPack: id(row.contentPack, path),
    requires: strings(row.requires, path),
    icon,
    acquisition: {
      coverage: choice(acquisition.coverage, path, [
        "known",
        "partial",
        "unknown",
      ]),
      summary: text(acquisition.summary, path),
      detail: text(acquisition.detail, path),
      sourceRefs: refs(acquisition.sourceRefs, path),
    },
    recipes: list(row.recipes, path, (value, at) => {
      const recipe = obj(value, at),
        count = num(recipe.count, at);
      if (!count) invalid(at);
      return {
        id: id(recipe.id, at),
        recipeId: id(recipe.recipeId, at),
        label: id(recipe.label, at),
        count,
        unlock: id(recipe.unlock, at),
        materials: list(recipe.materials, at, material),
        condition: nullable(recipe.condition, at, text),
        requires: strings(recipe.requires, at),
      };
    }),
    offers: list(row.offers, path, (value, at) => {
      const offer = obj(value, at);
      return {
        id: id(offer.id, at),
        shopId: id(offer.shopId, at),
        shopLabel: id(offer.shopLabel, at),
        recipe: bool(offer.recipe, at),
        currencyId: num(offer.currencyId, at),
        amount: nullable(offer.amount, at, num),
        itemId: nullable(offer.itemId, at, id),
        itemLabel: nullable(offer.itemLabel, at, text),
        condition: text(offer.condition, at),
      };
    }),
    construction: nullable(row.construction, path, (value, at) => {
      const building = obj(value, at);
      return {
        priceG: num(building.priceG, at),
        days: num(building.days, at),
        builderLabel: id(building.builderLabel, at),
        materials: list(building.materials, at, material),
        condition: nullable(building.condition, at, text),
      };
    }),
    operation: {
      facts: list(operation.facts, path, (value, at) => {
        const fact = obj(value, at);
        return {
          id: id(fact.id, at),
          label: id(fact.label, at),
          value: id(fact.value, at),
        };
      }),
      consumables: list(operation.consumables, path, material),
      sourceRefs: refs(operation.sourceRefs, path),
    },
    rules: list(row.rules, path, (value, at) => {
      const rule = obj(value, at);
      return {
        id: id(rule.id, at),
        input: id(rule.input, at),
        output: id(rule.output, at),
        minutes: nullable(rule.minutes, at, num),
        days: nullable(rule.days, at, num),
        condition: nullable(rule.condition, at, text),
        requires: strings(rule.requires, at),
      };
    }),
    artisan: list(row.artisan, path, (value, at) => {
      const item = obj(value, at),
        native = id(item.id, at);
      if (!/^\(O\)\S+$/.test(native)) invalid(at);
      return {
        id: native,
        name: id(item.name, at),
        requires: strings(item.requires, at),
      };
    }),
    sourceRefs: refs(row.sourceRefs, path),
  };
}
function profile(
  value: unknown,
  expected: "vanilla" | "modded",
): MobileDeviceProfile {
  const row = obj(value, expected),
    provenance = obj(row.provenance, expected);
  if (row.profile !== expected) invalid(expected);
  const packs = list(row.contentPacks, expected, (value, at) => {
    const pack = obj(value, at);
    return { id: id(pack.id, at), label: id(pack.label, at) };
  });
  if (new Set(packs.map((pack) => pack.id)).size !== packs.length)
    invalid(expected);
  const devices = list(row.devices, expected, device);
  if (new Set(devices.map((device) => device.id)).size !== devices.length)
    invalid(expected);
  const known = new Set(["V", ...packs.map((pack) => pack.id)]);
  for (const entry of devices) {
    const dependencies = [
      entry.contentPack,
      ...entry.requires,
      ...entry.recipes.flatMap((recipe) => recipe.requires),
      ...entry.rules.flatMap((rule) => rule.requires),
      ...entry.artisan.flatMap((item) => item.requires),
    ];
    if (dependencies.some((pack) => !known.has(pack)))
      invalid(expected + ".dependencies");
    for (const values of [
      entry.recipes,
      entry.rules,
      entry.artisan,
      entry.operation.facts,
    ])
      if (new Set(values.map((value) => value.id)).size !== values.length)
        invalid(expected + ".duplicate");
  }
  return {
    profile: expected,
    provenance: {
      sourceId: id(provenance.sourceId, expected),
      gameVersion: id(provenance.gameVersion, expected),
    },
    contentPacks: packs,
    devices,
  };
}
export function parseMobileDeviceData(value: unknown): MobileDeviceData {
  const row = obj(value, "data");
  if (row.schemaVersion !== 1) invalid("schemaVersion");
  const profiles = obj(row.profiles, "profiles");
  return {
    schemaVersion: 1,
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
