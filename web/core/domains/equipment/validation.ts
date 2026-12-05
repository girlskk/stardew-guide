import type {
  Equipment,
  TrinketDetails,
  TrinketOutcome,
  EquipmentAcquisition,
  EquipmentEffect,
  EquipmentKind,
  EquipmentStats,
  EquipmentDisplayStats,
  MobileEquipmentData,
  MobileEquipmentProfile,
} from "./contracts";
import { equipmentKinds } from "./catalogue";
type Document = Record<string, unknown>;
function invalid(path: string): never {
  throw new Error("装备资料合同不合法：" + path);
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
  return result.length > 0 &&
    result.trim() === result &&
    !/[\u0000-\u001f]/.test(result)
    ? result
    : invalid(path);
}
function number(value: unknown, path: string): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : invalid(path);
}
function natural(value: unknown, path: string): number {
  const result = number(value, path);
  return Number.isSafeInteger(result) && result >= 0 ? result : invalid(path);
}
function nullable(
  value: unknown,
  path: string,
  positive = false,
): number | null {
  return value === null
    ? null
    : positive
      ? natural(value, path)
      : number(value, path);
}
function array<T>(
  value: unknown,
  path: string,
  parse: (entry: unknown, path: string) => T,
): T[] {
  return Array.isArray(value)
    ? value.map((entry, index) => parse(entry, path + "[" + index + "]"))
    : invalid(path);
}
function unique(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) {
    invalid(path + ".duplicate");
  }
}
function ids(value: unknown, path: string, required = false): string[] {
  const result = array(value, path, id);
  unique(result, path);
  if (required && !result.length) {
    invalid(path);
  }
  return result;
}
function choice<T extends string>(
  value: unknown,
  path: string,
  choices: readonly T[],
): T {
  return choices.find((candidate) => candidate === value) ?? invalid(path);
}
function qualified(value: unknown, path: string): string {
  const result = id(value, path);
  return /^\((?:W|B|O|S|P|H|TR)\).+/.test(result) ? result : invalid(path);
}
function effect(value: unknown, path: string): EquipmentEffect {
  const input = object(value, path);
  return {
    id: id(input.id, path),
    text: text(input.text, path),
    conditionText: text(input.conditionText, path),
    stat: input.stat === null ? null : id(input.stat, path),
    value: nullable(input.value, path),
    unit: input.unit === null ? null : id(input.unit, path),
    requires: ids(input.requires, path),
    sourceRefs: ids(input.sourceRefs, path, true),
  };
}
function acquisition(value: unknown, path: string): EquipmentAcquisition {
  const input = object(value, path);
  return {
    id: id(input.id, path),
    label: id(input.label, path),
    costText: text(input.costText, path),
    quantityText: text(input.quantityText, path),
    conditionText: text(input.conditionText, path),
    priceGold: nullable(input.priceGold, path, true),
    requires: ids(input.requires, path),
    sourceRefs: ids(input.sourceRefs, path, true),
  };
}
function trinket(
  value: unknown,
  path: string,
  entityId: string,
  kind: EquipmentKind,
): TrinketDetails | null {
  if (kind !== "trinket") {
    return value === null && !entityId.startsWith("(TR)")
      ? null
      : invalid(path + ".unexpected");
  }
  const input = object(value, path);
  const reforge = object(input.reforge, path + ".reforge");
  const slot = choice(input.slot, path + ".slot", [
    "trinket",
    "weapon-keychain",
  ]);
  if (
    (slot === "trinket" && !entityId.startsWith("(TR)")) ||
    (slot === "weapon-keychain" && !entityId.startsWith("(O)"))
  ) {
    invalid(path + ".slotIdentity");
  }
  const status = choice(reforge.status, path + ".status", [
    "eligible",
    "conditional",
    "ineligible",
    "unknown",
  ]);
  if (slot === "weapon-keychain" && status !== "ineligible") {
    invalid(path + ".keychainStatus");
  }
  const parameterColumns = array(
    reforge.parameterColumns,
    path + ".columns",
    (value, at) => {
      const column = object(value, at);
      return { id: id(column.id, at), label: id(column.label, at) };
    },
  );
  unique(
    parameterColumns.map((column) => column.id),
    path + ".columns",
  );
  const columns = parameterColumns.map((column) => column.id).sort();
  const outcomes = array<TrinketOutcome>(
    reforge.outcomes,
    path + ".outcomes",
    (value, at) => {
      const row = object(value, at);
      const parameters = object(row.parameters, at + ".parameters");
      if (
        JSON.stringify(Object.keys(parameters).sort()) !==
        JSON.stringify(columns)
      ) {
        invalid(at + ".columns");
      }
      const probability = nullable(row.probability, at + ".probability");
      if (probability !== null && (probability < 0 || probability > 1)) {
        invalid(at + ".probability");
      }
      const outcomeId = id(row.id, at + ".id");
      let parts: unknown;
      try {
        parts = JSON.parse(outcomeId) as unknown;
      } catch {
        invalid(at + ".nativeIdentity");
      }
      if (
        !Array.isArray(parts) ||
        parts.length < 4 ||
        parts[0] !== "trinket-reforge-outcome" ||
        parts[1] !== "StardewValley.Object.OutputAnvil" ||
        parts[2] !== entityId ||
        JSON.stringify(parts) !== outcomeId ||
        parts
          .slice(3)
          .some(
            (part) =>
              !(typeof part === "string" && part.length > 0) &&
              !(
                typeof part === "number" &&
                Number.isSafeInteger(part) &&
                part >= 0
              ),
          )
      ) {
        invalid(at + ".nativeIdentity");
      }
      return {
        id: outcomeId,
        name: id(row.name, at + ".name"),
        probability,
        parameters: Object.fromEntries(
          Object.entries(parameters).map(([key, value]) => [
            key,
            text(value, at + ".parameters." + key),
          ]),
        ),
        sourceRefs: ids(row.sourceRefs, at + ".sourceRefs", true),
      };
    },
  );
  unique(
    outcomes.map((outcome) => outcome.id),
    path + ".outcomes",
  );
  const knownOutcomes = new Set(outcomes.map((outcome) => outcome.id));
  const groups = array(reforge.groups, path + ".groups", (value, at) => {
    const row = object(value, at);
    const outcomeIds = ids(row.outcomeIds, at + ".outcomeIds", true);
    if (outcomeIds.some((outcome) => !knownOutcomes.has(outcome))) {
      invalid(at + ".outcomeReference");
    }
    const groupId = id(row.id, at);
    let parts: unknown;
    try {
      parts = JSON.parse(groupId) as unknown;
    } catch {
      invalid(at + ".nativeIdentity");
    }
    if (
      !Array.isArray(parts) ||
      parts.length < 5 ||
      parts[0] !== "trinket-reforge-group" ||
      parts[1] !== "StardewValley.Object.OutputAnvil" ||
      parts[2] !== entityId ||
      JSON.stringify(parts) !== groupId ||
      parts
        .slice(3)
        .some(
          (part) =>
            !(typeof part === "string" && part.length > 0) &&
            !(
              typeof part === "number" &&
              Number.isSafeInteger(part) &&
              part >= 0
            ),
        )
    ) {
      invalid(at + ".nativeIdentity");
    }
    const members = outcomes.filter((outcome) =>
      outcomeIds.includes(outcome.id),
    );
    if (
      members.every((outcome) => outcome.probability !== null) &&
      Math.abs(
        members.reduce(
          (total, outcome) => total + (outcome.probability ?? 0),
          0,
        ) - 1,
      ) > 1e-9
    ) {
      invalid(at + ".probabilityTotal");
    }
    return {
      id: groupId,
      conditionText: text(row.conditionText, at),
      outcomeIds,
    };
  });
  unique(
    groups.map((group) => group.id),
    path + ".groups",
  );
  const grouped = new Set(groups.flatMap((group) => group.outcomeIds));
  if (
    groups.length &&
    (grouped.size !== outcomes.length ||
      groups.reduce((total, group) => total + group.outcomeIds.length, 0) !==
        outcomes.length)
  ) {
    invalid(path + ".ungroupedOutcome");
  }
  if (
    status === "ineligible" &&
    (outcomes.length || groups.length || parameterColumns.length)
  ) {
    invalid(path + ".ineligibleOutcomes");
  }
  let levelEffects: TrinketDetails["levelEffects"] = null;
  if (input.levelEffects !== null) {
    const levels = object(input.levelEffects, path + ".levelEffects");
    if (entityId !== "(TR)ParrotEgg" || levels.kind !== "parrot") {
      invalid(path + ".levelEffects.kind");
    }
    const rows = array(
      levels.rows,
      path + ".levelEffects.rows",
      (value, at) => {
        const row = object(value, at);
        const level = natural(row.level, at);
        const coinContinuationProbability = number(
          row.coinContinuationProbability,
          at,
        );
        const expectedCoins = number(row.expectedCoins, at);
        const expectedGold = nullable(row.expectedGold, at);
        if (
          level < 1 ||
          level > 4 ||
          coinContinuationProbability < 0 ||
          coinContinuationProbability > 1 ||
          expectedCoins < 0 ||
          (expectedGold !== null && expectedGold < 0)
        ) {
          invalid(at);
        }
        const rowId = id(row.id, at);
        let identity: unknown;
        try {
          identity = JSON.parse(rowId) as unknown;
        } catch {
          invalid(at + ".nativeIdentity");
        }
        if (
          !Array.isArray(identity) ||
          JSON.stringify(identity) !== rowId ||
          identity.length !== 4 ||
          identity[0] !== "trinket-level-effect" ||
          identity[1] !== entityId ||
          identity[2] !== "TrinketEffect.OnDamageMonster" ||
          identity[3] !== level
        ) {
          invalid(at + ".nativeIdentity");
        }
        return {
          id: rowId,
          level,
          coinContinuationProbability,
          expectedCoins,
          expectedGold,
        };
      },
    );
    unique(
      rows.map((row) => row.id),
      path + ".levelEffects.rows",
    );
    if (JSON.stringify(rows.map((row) => row.level).sort()) !== "[1,2,3,4]") {
      invalid(path + ".levelEffects.levels");
    }
    const coinValueGold = nullable(levels.coinValueGold, path);
    if (coinValueGold !== null && coinValueGold < 0) {
      invalid(path + ".levelEffects.coinValueGold");
    }
    levelEffects = {
      kind: "parrot",
      rows,
      coinValueGold,
      conditionText: text(levels.conditionText, path),
      noteText: text(levels.noteText, path),
      sourceRefs: ids(levels.sourceRefs, path, true),
    };
  } else if (entityId === "(TR)ParrotEgg") {
    invalid(path + ".levelEffects.missing");
  }
  const usage = array(input.usage, path + ".usage", (value, at) => {
    const row = object(value, at);
    const usageId = id(row.id, at + ".id");
    if (!usageId.startsWith(entityId + ":usage:")) {
      invalid(at + ".nativeIdentity");
    }
    return {
      id: usageId,
      text: id(row.text, at + ".text"),
      sourceRefs: ids(row.sourceRefs, at + ".sourceRefs", true),
    };
  });
  if (!usage.length) {
    invalid(path + ".usage.missing");
  }
  unique(
    usage.map((row) => row.id),
    path + ".usage",
  );
  return {
    slot,
    usage,
    levelEffects,
    reforge: {
      status,
      reasonText: text(reforge.reasonText, path),
      conditionText: text(reforge.conditionText, path),
      changesText: text(reforge.changesText, path),
      parameterColumns,
      outcomes,
      groups,
      sourceRefs: ids(reforge.sourceRefs, path + ".sourceRefs", true),
    },
  };
}
function item(value: unknown, path: string): Equipment {
  const input = object(value, path);
  const raw = object(input.stats, path);
  const sale = object(input.sale, path);
  const acq = object(input.acquisition, path);
  const display = object(input.displayStats, path);
  const stats: EquipmentStats = {
    minDamage: nullable(raw.minDamage, path),
    maxDamage: nullable(raw.maxDamage, path),
    speed: nullable(raw.speed, path),
    critChance: nullable(raw.critChance, path),
    critMultiplier: nullable(raw.critMultiplier, path),
    knockback: nullable(raw.knockback, path),
    defense: nullable(raw.defense, path),
    immunity: nullable(raw.immunity, path),
    armorValue: nullable(raw.armorValue, path),
  };
  if (
    (stats.minDamage === null) !== (stats.maxDamage === null) ||
    (stats.minDamage !== null &&
      stats.maxDamage !== null &&
      (stats.minDamage < 0 || stats.minDamage > stats.maxDamage))
  ) {
    invalid(path + ".damage");
  }
  if (
    stats.critChance !== null &&
    (stats.critChance < 0 || stats.critChance > 1)
  ) {
    invalid(path + ".critChance");
  }
  const displayStats: EquipmentDisplayStats = {
    speed: nullable(display.speed, path),
    weight: nullable(display.weight, path),
    critChanceBonus: nullable(display.critChanceBonus, path),
    critPowerBonus: nullable(display.critPowerBonus, path),
  };
  const status = choice(sale.status, path, [
    "known",
    "not-sellable",
    "unknown",
  ]);
  const price = nullable(sale.price, path, true);
  if ((status === "known") !== (price !== null)) {
    invalid(path + ".sale");
  }
  const icon = input.icon === null ? null : id(input.icon, path);
  if (
    icon !== null &&
    !/^equipment\/(vanilla|modded)\/[A-Za-z0-9_-]+\.png$/.test(icon)
  ) {
    invalid(path + ".icon");
  }
  const effects = array(input.effects, path, effect);
  const entries = array(acq.entries, path, acquisition);
  unique(
    effects.map((row) => row.id),
    path,
  );
  unique(
    entries.map((row) => row.id),
    path,
  );
  const entityId = qualified(input.id, path);
  const kind = choice<EquipmentKind>(
    input.kind,
    path,
    equipmentKinds.map((kind) => kind.value),
  );
  return {
    id: entityId,
    name: id(input.name, path),
    en: input.en === null ? null : id(input.en, path),
    contentPack: id(input.contentPack, path),
    requires: ids(input.requires, path),
    modifiedBy: ids(input.modifiedBy, path),
    icon,
    kind,
    trinket: trinket(input.trinket, path + ".trinket", entityId, kind),
    description: text(input.description, path),
    level: nullable(input.level, path, true),
    stats,
    displayStats,
    effects,
    acquisition: {
      coverage: choice(acq.coverage, path, ["partial", "unknown"]),
      entries,
    },
    sale: { status, price },
    notes: array(input.notes, path, text),
    sourceRefs: ids(input.sourceRefs, path, true),
  };
}
function profile(
  value: unknown,
  expected: "vanilla" | "modded",
  path: string,
): MobileEquipmentProfile {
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
    for (const dependency of [
      ...row.requires,
      ...row.modifiedBy,
      ...row.effects.flatMap((effect) => effect.requires),
      ...row.acquisition.entries.flatMap((entry) => entry.requires),
    ]) {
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
      sourceRefs: ids(coverage.sourceRefs, path, true),
    },
  };
}
export function parseMobileEquipmentData(value: unknown): MobileEquipmentData {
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
