import type {
  Forage,
  ForageBuff,
  ForageQualityValues,
  ForageSource,
  ForageUse,
  MobileForageData,
  MobileForageProfile,
} from "./contracts";
import { forageSeasons } from "./catalogue";

type Document = Record<string, unknown>;
function invalid(path: string): never {
  throw new Error(`采集品资料合同不合法：${path}`);
}
function object(value: unknown, path: string): Document {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Document)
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
function number(value: unknown, path: string): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : invalid(path);
}
function integer(value: unknown, path: string): number {
  const result = number(value, path);
  return Number.isSafeInteger(result) ? result : invalid(path);
}
function natural(value: unknown, path: string): number {
  const result = integer(value, path);
  return result >= 0 ? result : invalid(path);
}
function flag(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : invalid(path);
}
function array<T>(
  value: unknown,
  path: string,
  parse: (entry: unknown, path: string) => T,
): T[] {
  return Array.isArray(value)
    ? value.map((entry, index) => parse(entry, `${path}[${index}]`))
    : invalid(path);
}
function choice<T extends string>(
  value: unknown,
  path: string,
  choices: readonly T[],
): T {
  return choices.find((entry) => entry === value) ?? invalid(path);
}
function unique(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) {
    invalid(`${path}.duplicate`);
  }
}
function refs(value: unknown, path: string): string[] {
  const result = array(value, path, id);
  if (!result.length) {
    invalid(path);
  }
  return result;
}
function four(
  value: unknown,
  path: string,
  signed = false,
): ForageQualityValues {
  const result = array(value, path, signed ? integer : natural);
  if (result.length !== 4) {
    invalid(path);
  }
  return result as [number, number, number, number];
}
function native(value: unknown, path: string): string {
  const result = id(value, path);
  return result.startsWith("(") ? invalid(path) : result;
}
function source(value: unknown, path: string): ForageSource {
  const input = object(value, path);
  const seasons = array(input.seasons, `${path}.seasons`, (entry, at) =>
    choice(entry, at, forageSeasons),
  );
  unique(seasons, path);
  return {
    id: id(input.id, path),
    locationId: id(input.locationId, path),
    location: id(input.location, path),
    seasons,
    special: flag(input.special, path),
    conditions: array(input.conditions, path, text),
    quality: choice(input.quality, path, ["forage", "fixed", "unknown"]),
    contentPacks: refs(input.contentPacks, path),
    sourceRefs: refs(input.sourceRefs, path),
  };
}
function use(value: unknown, path: string): ForageUse {
  const input = object(value, path);
  return {
    id: id(input.id, path),
    kind: choice(input.kind, path, [
      "cooking",
      "crafting",
      "tailoring",
      "quest",
      "bundle",
    ]),
    label: id(input.label, path),
    contentPacks: refs(input.contentPacks, path),
    sourceRefs: refs(input.sourceRefs, path),
  };
}
function buff(value: unknown, path: string): ForageBuff {
  const input = object(value, path);
  const raw = object(input.attributes, path);
  const time = object(input.duration, path);
  const attributes = Object.fromEntries(
    Object.entries(raw).map(([key, amount]) => [
      id(key, path),
      number(amount, path),
    ]),
  );
  const kind = choice(time.kind, path, ["none", "timed", "day"]);
  const milliseconds =
    time.milliseconds === null ? null : natural(time.milliseconds, path);
  if (
    kind === "timed"
      ? milliseconds === null || milliseconds === 0
      : milliseconds !== null
  ) {
    invalid(path);
  }
  return {
    id: id(input.id, path),
    attributes,
    duration: { kind, milliseconds },
  };
}
function item(value: unknown, path: string): Forage {
  const input = object(value, path);
  const prices = object(input.prices, path);
  let restoration: Forage["restoration"] = null;
  if (input.restoration !== null) {
    const raw = object(input.restoration, path);
    restoration = {
      energy: four(raw.energy, path, true),
      health: four(raw.health, path, true),
    };
  }
  const sources = array(input.sources, path, source);
  const uses = array(input.uses, path, use);
  if (!sources.length) {
    invalid(path);
  }
  unique(
    sources.map((row) => row.id),
    path,
  );
  unique(
    uses.map((row) => row.id),
    path,
  );
  const icon = input.icon === null ? null : text(input.icon, path);
  if (
    icon !== null &&
    (!/^forage\/(vanilla|modded)\/[A-Za-z0-9_.%~-]+\.png$/.test(icon) ||
      icon.includes(".."))
  ) {
    invalid(`${path}.icon`);
  }
  return {
    id: native(input.id, path),
    name: id(input.name, path),
    en: id(input.en, path),
    contentPack: id(input.contentPack, path),
    icon,
    base: natural(input.base, path),
    prices: {
      none: four(prices.none, path),
      tiller: four(prices.tiller, path),
      bear: four(prices.bear, path),
      tillerBear: four(prices.tillerBear, path),
    },
    restoration,
    buffs: array(input.buffs, path, buff),
    description: text(input.description, path),
    notes: array(input.notes, path, text),
    sources,
    uses,
    usesCoverage: choice(input.usesCoverage, path, ["partial"]),
    sourceRefs: refs(input.sourceRefs, path),
  };
}
function profile(
  value: unknown,
  expected: "vanilla" | "modded",
  path: string,
): MobileForageProfile {
  const input = object(value, path);
  const provenance = object(input.provenance, path);
  const coverage = object(input.coverage, path);
  if (input.profile !== expected) {
    invalid(path);
  }
  const contentPacks = array(input.contentPacks, path, (entry, at) => {
    const pack = object(entry, at);
    return { id: id(pack.id, at), label: id(pack.label, at) };
  });
  unique(
    contentPacks.map((pack) => pack.id),
    path,
  );
  const allowed = new Set(contentPacks.map((pack) => pack.id));
  if (!allowed.has("V")) {
    invalid(path);
  }
  const items = array(input.items, path, item);
  unique(
    items.map((row) => row.id),
    path,
  );
  for (const row of items) {
    if (!allowed.has(row.contentPack)) {
      invalid(path);
    }
    for (const dependency of [...row.sources, ...row.uses].flatMap(
      (entry) => entry.contentPacks,
    )) {
      if (!allowed.has(dependency)) {
        invalid(path);
      }
    }
  }
  return {
    profile: expected,
    provenance: {
      sourceId: id(provenance.sourceId, path),
      gameVersion: id(provenance.gameVersion, path),
    },
    contentPacks,
    items,
    coverage: {
      kind: choice(coverage.kind, path, ["partial"]),
      notes: array(coverage.notes, path, text),
    },
  };
}
export function parseMobileForageData(value: unknown): MobileForageData {
  const input = object(value, "data");
  const profiles = object(input.profiles, "profiles");
  if (Object.keys(input).length !== 1) {
    invalid("data");
  }
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla", "vanilla"),
      modded: profile(profiles.modded, "modded", "modded"),
    },
  };
}
