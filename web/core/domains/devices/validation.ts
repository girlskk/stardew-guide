import type {
  Device,
  DeviceMaterial,
  DeviceRuleStep,
  MobileDeviceData,
  MobileDeviceProfile,
} from "./contracts";
import { skills } from "../professions/catalogue";
import { isDeviceIdentity } from "./catalogue";

const skillIds = skills.map((skill) => skill.id);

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
  if (new Set(values).size !== values.length) {
    invalid(path);
  }
  return values;
}
function refs(value: unknown, path: string): string[] {
  const values = strings(value, path);
  return values.length ? values : invalid(path);
}
function material(value: unknown, path: string): DeviceMaterial {
  const row = obj(value, path);
  const itemId = id(row.itemId, path);
  if (!/^\((O|BC)\)\S+$/.test(itemId)) {
    invalid(path);
  }
  const count = num(row.count, path);
  if (!count) {
    invalid(path);
  }
  return {
    itemId,
    label: id(row.label, path),
    count,
    contentPack: id(row.contentPack, path),
  };
}
function probability(value: unknown, path: string): number {
  return typeof value === "number" && value >= 0 && value <= 1
    ? value
    : invalid(path);
}
function step(value: unknown, path: string): DeviceRuleStep {
  const row = obj(value, path);
  return {
    id: id(row.id, path),
    input: id(row.input, path),
    output: id(row.output, path),
    candidateChance: nullable(
      row.candidateChance,
      path + ".chance",
      probability,
    ),
    quantityBonus: nullable(
      row.quantityBonus,
      path + ".quantityBonus",
      (value, at) => {
        const bonus = obj(value, at);
        const chance = probability(bonus.chance, at);
        const multiplier = num(bonus.multiplier, at);
        const baseCount = num(bonus.baseCount, at);
        if (
          !chance ||
          multiplier <= 1 ||
          !baseCount ||
          !Number.isSafeInteger(multiplier * baseCount)
        ) {
          invalid(at);
        }
        return { chance, multiplier, baseCount };
      },
    ),
    notes: strings(row.notes, path),
  };
}
function device(value: unknown, path: string): Device {
  const row = obj(value, path);
  const native = id(row.id, path);
  const kind = choice(row.kind, path, ["machine", "building"]);
  if (
    !isDeviceIdentity(native) ||
    (kind === "building") !== (native === "Mill")
  ) {
    invalid(path);
  }
  const acquisition = obj(row.acquisition, path);
  const operation = obj(row.operation, path);
  const icon = nullable(row.icon, path, id);
  if (
    icon !== null &&
    !/^devices\/(vanilla|modded)\/[A-Za-z0-9_-]+\.png$/.test(icon)
  ) {
    invalid(path);
  }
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
      channels: list(acquisition.channels, path, (value, at) => {
        const channel = obj(value, at);
        return {
          id: id(channel.id, at),
          label: id(channel.label, at),
          notes: strings(channel.notes, at),
          cost: nullable(channel.cost, at, (value, location) => {
            const cost = obj(value, location);
            return {
              currencyId: num(cost.currencyId, location),
              amount: nullable(cost.amount, location, num),
              itemId: nullable(cost.itemId, location, id),
              itemLabel: nullable(cost.itemLabel, location, text),
            };
          }),
          requires: strings(channel.requires, at),
        };
      }),
      sourceRefs: refs(acquisition.sourceRefs, path),
    },
    recipes: list(row.recipes, path, (value, at) => {
      const recipe = obj(value, at);
      const count = num(recipe.count, at);
      if (!count) {
        invalid(at);
      }
      return {
        id: id(recipe.id, at),
        recipeId: id(recipe.recipeId, at),
        label: id(recipe.label, at),
        count,
        unlockSkill: nullable(recipe.unlockSkill, at, (value, location) =>
          choice(value, location, skillIds),
        ),
        materials: list(recipe.materials, at, material),
        condition: nullable(recipe.condition, at, (value, location) => {
          const condition = obj(value, location);
          if (
            condition.contentPack !== "SVE" ||
            ![null, "1000083"].includes(condition.eventId as string | null) ||
            (condition.eventId === null && condition.susanCrafting !== false)
          ) {
            invalid(location);
          }
          return {
            contentPack: "SVE" as const,
            eventId: condition.eventId as "1000083" | null,
            susanCrafting: bool(condition.susanCrafting, location),
            balancedCrafting: bool(condition.balancedCrafting, location),
          };
        }),
        requires: strings(recipe.requires, at),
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
      const steps = list(rule.steps, at + ".steps", step);
      if (
        !steps.length ||
        new Set(steps.map((entry) => entry.id)).size !== steps.length
      ) {
        invalid(at + ".steps");
      }
      return {
        id: id(rule.id, at),
        steps,
        minutes: nullable(rule.minutes, at, num),
        days: nullable(rule.days, at, num),
        schedule: nullable(rule.schedule, at + ".schedule", id),
        notes: strings(rule.notes, at),
        requires: strings(rule.requires, at),
      };
    }),
    artisan: list(row.artisan, path, (value, at) => {
      const item = obj(value, at);
      const native = id(item.id, at);
      if (!/^\(O\)\S+$/.test(native)) {
        invalid(at);
      }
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
  const row = obj(value, expected);
  const provenance = obj(row.provenance, expected);
  if (row.profile !== expected) {
    invalid(expected);
  }
  const packs = list(row.contentPacks, expected, (value, at) => {
    const pack = obj(value, at);
    return { id: id(pack.id, at), label: id(pack.label, at) };
  });
  if (new Set(packs.map((pack) => pack.id)).size !== packs.length) {
    invalid(expected);
  }
  const devices = list(row.devices, expected, device);
  if (new Set(devices.map((device) => device.id)).size !== devices.length) {
    invalid(expected);
  }
  const known = new Set(["V", ...packs.map((pack) => pack.id)]);
  for (const entry of devices) {
    const dependencies = [
      entry.contentPack,
      ...entry.requires,
      ...entry.acquisition.channels.flatMap((channel) => channel.requires),
      ...entry.recipes.flatMap((recipe) => recipe.requires),
      ...entry.rules.flatMap((rule) => rule.requires),
      ...entry.artisan.flatMap((item) => item.requires),
    ];
    if (dependencies.some((pack) => !known.has(pack))) {
      invalid(expected + ".dependencies");
    }
    for (const values of [
      entry.acquisition.channels,
      entry.recipes,
      entry.rules,
      entry.artisan,
      entry.operation.facts,
    ]) {
      if (new Set(values.map((value) => value.id)).size !== values.length) {
        invalid(expected + ".duplicate");
      }
    }
    for (const recipeId of new Set(
      entry.recipes.map((recipe) => recipe.recipeId),
    )) {
      const conditional = entry.recipes.flatMap((recipe) =>
        recipe.recipeId === recipeId && recipe.condition !== null
          ? [{ condition: recipe.condition, requires: recipe.requires }]
          : [],
      );
      if (!conditional.length) {
        continue;
      }
      const events = new Set(
        conditional.map((recipe) => recipe.condition.eventId),
      );
      const states = new Set(
        conditional.map((recipe) =>
          JSON.stringify([
            recipe.condition.susanCrafting,
            recipe.condition.balancedCrafting,
          ]),
        ),
      );
      if (
        events.size !== 1 ||
        conditional.some((recipe) => !recipe.requires.includes("SVE")) ||
        states.size !== conditional.length ||
        states.size !== (events.has("1000083") ? 4 : 2)
      ) {
        invalid(expected + ".recipeConditions");
      }
    }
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
  if (Object.keys(row).length !== 1) {
    invalid("data");
  }
  const profiles = obj(row.profiles, "profiles");
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
