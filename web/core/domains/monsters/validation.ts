import {
  monsterLinkKinds,
  type MonsterCatalogueView,
  type Monster,
  type MonsterBehavior,
  type MonsterCommonDropIndex,
  type MonsterDrop,
  type MonsterDropRoll,
  type MonsterFloorRange,
  type MonsterItemLink,
  type MonsterCatalogueMeta,
  type MonsterRewardSubject,
  type MonsterSlayerGoal,
  type MonsterSpawn,
  type MonsterStats,
  type MonsterVariant,
} from "./contracts";
import { isMonsterIdentity } from "./identity";

type Row = Record<string, unknown>;
type Read<T> = (value: unknown, at: string) => T;

export function invalid(at: string): never {
  throw new TypeError(`怪物资料合同不合法：${at}`);
}

export function record(value: unknown, at: string): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    invalid(at);
  }
  return value as Row;
}

function text(value: unknown, at: string): string {
  if (typeof value !== "string") {
    invalid(at);
  }
  return value;
}

export function id(value: unknown, at: string): string {
  const parsed = text(value, at);
  if (!parsed || parsed.trim() !== parsed) {
    invalid(at);
  }
  for (const character of parsed) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) {
      invalid(at);
    }
  }
  return parsed;
}

function itemId(value: unknown, at: string): string {
  const parsed = id(value, at);
  return /^\([A-Za-z][A-Za-z0-9]*\).+$/.test(parsed) ? parsed : invalid(at);
}

function linkedItemId(link: MonsterItemLink): string {
  switch (link.kind) {
    case "crop":
    case "fish":
    case "forage":
    case "seed":
      return "(O)" + link.id;
    default:
      return link.id;
  }
}

function finite(value: unknown, at: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    invalid(at);
  }
  return value;
}

function integer(value: unknown, at: string): number {
  const parsed = finite(value, at);
  return Number.isSafeInteger(parsed) ? parsed : invalid(at);
}

function natural(value: unknown, at: string): number {
  const parsed = integer(value, at);
  return parsed >= 0 ? parsed : invalid(at);
}

function probability(value: unknown, at: string): number {
  const parsed = finite(value, at);
  return parsed >= 0 && parsed <= 1 ? parsed : invalid(at);
}

function flag(value: unknown, at: string): boolean {
  return typeof value === "boolean" ? value : invalid(at);
}

function among<T>(value: unknown, at: string, choices: readonly T[]): T {
  return choices.find((choice) => choice === value) ?? invalid(at);
}

function nullable<T>(value: unknown, at: string, read: Read<T>): T | null {
  return value === null ? null : read(value, at);
}

function unique<T>(
  value: unknown,
  at: string,
  read: Read<T>,
  key: (value: T) => string,
): T[] {
  if (!Array.isArray(value)) {
    invalid(at);
  }
  const parsed = value.map((entry, index) => read(entry, `${at}.${index}`));
  if (new Set(parsed.map(key)).size !== parsed.length) {
    invalid(at);
  }
  return parsed;
}

function ids(value: unknown, at: string): string[] {
  return unique(value, at, id, (entry) => entry);
}

export function entries<T extends { readonly id: string }>(
  value: unknown,
  at: string,
  read: Read<T>,
): T[] {
  return unique(value, at, read, (entry) => entry.id);
}

function sourceRefs(value: unknown, at: string): string[] {
  const refs = ids(value, at);
  return refs.length ? refs : invalid(at);
}

function floorRange(value: unknown, at: string): MonsterFloorRange {
  const row = record(value, at);
  const min = nullable(row.min, at + ".min", natural);
  const max = nullable(row.max, at + ".max", natural);
  if (min === null && max === null) {
    invalid(at);
  }
  if (min !== null && max !== null && min > max) {
    invalid(at);
  }
  return { min, max };
}

function stats(value: unknown, at: string): MonsterStats {
  const row = record(value, at);
  return {
    health: nullable(row.health, at + ".health", natural),
    damage: nullable(row.damage, at + ".damage", natural),
    defense: nullable(row.defense, at + ".defense", integer),
    speed: nullable(row.speed, at + ".speed", integer),
    experience: nullable(row.experience, at + ".experience", natural),
    missChance: nullable(row.missChance, at + ".missChance", probability),
    jitteriness: nullable(row.jitteriness, at + ".jitteriness", probability),
  };
}

function icon(value: unknown, at: string): string {
  const parsed = text(value, at);
  return /^monsters\/shared\/[A-Za-z0-9_-]+\.png$/.test(parsed)
    ? parsed
    : invalid(at);
}

export function readMonsterIds(
  value: unknown,
  at: string,
  known: ReadonlySet<string>,
): string[] {
  const identities = ids(value, at);
  if (
    !identities.length ||
    identities.some((identity) => !known.has(identity))
  ) {
    invalid(at);
  }
  return identities;
}

export function monsterReaders(row: Record<string, unknown>, at: string) {
  const provenance = record(row.provenance, at + ".provenance");
  const contentPacks = entries(
    row.contentPacks,
    at + ".contentPacks",
    (value, at) => {
      const pack = record(value, at);
      return {
        id: id(pack.id, at + ".id"),
        label: id(pack.label, at + ".label"),
      };
    },
  );
  const packs = new Set(contentPacks.map((pack) => pack.id));
  if (!packs.has("V")) {
    invalid(at + ".contentPacks");
  }

  const meta: MonsterCatalogueMeta = {
    provenance: {
      sourceId: id(provenance.sourceId, at + ".provenance.sourceId"),
      gameVersion: id(provenance.gameVersion, at + ".provenance.gameVersion"),
      capturedAt: id(provenance.capturedAt, at + ".provenance.capturedAt"),
    },
    contentPacks,
  };

  function requires(value: unknown, at: string): string[] {
    const requirements = ids(value, at);
    if (requirements.some((requirement) => !packs.has(requirement))) {
      invalid(at);
    }
    return requirements;
  }

  function link(value: unknown, at: string): MonsterItemLink {
    const raw = record(value, at);
    return {
      kind: among(raw.kind, at + ".kind", monsterLinkKinds),
      id: id(raw.id, at + ".id"),
      requires: requires(raw.requires, at + ".requires"),
    };
  }

  function subject(raw: Row, at: string): MonsterRewardSubject {
    const identity = id(raw.id, at + ".id");
    if (!isMonsterIdentity(identity)) {
      invalid(at + ".id");
    }
    const contentPack = id(raw.contentPack, at + ".contentPack");
    if (!packs.has(contentPack)) {
      invalid(at + ".contentPack");
    }
    return {
      id: identity,
      name: id(raw.name, at + ".name"),
      contentPack,
      requires: requires(raw.requires, at + ".requires"),
    };
  }

  function rollIdentity(raw: Row, at: string) {
    return {
      id: id(raw.id, at + ".id"),
      itemId: nullable(raw.itemId, at + ".itemId", itemId),
      name: id(raw.name, at + ".name"),
      requires: requires(raw.requires, at + ".requires"),
      locationIds: ids(raw.locationIds, at + ".locationIds"),
      floorRange: nullable(raw.floorRange, at + ".floorRange", floorRange),
    };
  }

  function roll(value: unknown, at: string): MonsterDropRoll {
    const raw = record(value, at);
    const identity = rollIdentity(raw, at);
    const minimum = nullable(raw.minQuantity, at + ".minQuantity", natural);
    const maximum = nullable(raw.maxQuantity, at + ".maxQuantity", natural);
    if (minimum !== null && maximum !== null && minimum > maximum) {
      invalid(at + ".maxQuantity");
    }
    const targetLink = nullable(raw.link, at + ".link", link);
    if (targetLink && linkedItemId(targetLink) !== identity.itemId) {
      invalid(at + ".link.id");
    }
    return {
      ...identity,
      link: targetLink,
      probability: nullable(raw.probability, at + ".probability", probability),
      probabilityKind: among(raw.probabilityKind, at + ".probabilityKind", [
        "independent-roll",
        "conditional-rule",
        "configured-loot-entry",
      ] as const),
      minQuantity: minimum,
      maxQuantity: maximum,
      condition: text(raw.condition, at + ".condition"),
      note: text(raw.note, at + ".note"),
    };
  }

  function drop<Roll extends MonsterDropRoll>(
    value: unknown,
    at: string,
    scope: MonsterDrop["scope"],
    readRoll: Read<Roll>,
  ): MonsterDrop<Roll> {
    const raw = record(value, at);
    if (raw.scope !== scope) {
      invalid(at + ".scope");
    }
    const rolls = entries(raw.rolls, at + ".rolls", readRoll);
    if (!rolls.length) {
      invalid(at + ".rolls");
    }
    const requiredPacks = requires(raw.requires, at + ".requires");
    if (
      rolls.some((roll) =>
        requiredPacks.some((pack) => !roll.requires.includes(pack)),
      )
    ) {
      invalid(at + ".rolls.requires");
    }
    return {
      id: id(raw.id, at + ".id"),
      label: id(raw.label, at + ".label"),
      scope,
      kind: among(raw.kind, at + ".kind", [
        "ordinary",
        "replacement",
        "extra",
      ] as const),
      requires: requiredPacks,
      condition: text(raw.condition, at + ".condition"),
      note: text(raw.note, at + ".note"),
      rolls,
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  return { meta, subject, requires, link, rollIdentity, roll, drop };
}

export function parseMobileMonsterData(value: unknown): MonsterCatalogueView {
  const row = record(value, "monsters");
  if (Object.keys(row).length !== 4) {
    invalid("monsters");
  }
  const { meta, subject, requires, link, rollIdentity, roll, drop } =
    monsterReaders(row, "monsters");

  function spawn(value: unknown, at: string): MonsterSpawn {
    const raw = record(value, at);
    return {
      id: id(raw.id, at + ".id"),
      locationId: id(raw.locationId, at + ".locationId"),
      location: id(raw.location, at + ".location"),
      requires: requires(raw.requires, at + ".requires"),
      floorRange: nullable(raw.floorRange, at + ".floorRange", floorRange),
      condition: text(raw.condition, at + ".condition"),
      timing: text(raw.timing, at + ".timing"),
      quantity: text(raw.quantity, at + ".quantity"),
      method: text(raw.method, at + ".method"),
      entry: text(raw.entry, at + ".entry"),
      entryOverride: nullable(
        raw.entryOverride,
        at + ".entryOverride",
        (value, at) => {
          const entry = record(value, at);
          const packs = requires(entry.requires, at + ".requires");
          if (!packs.some((pack) => pack !== "V")) {
            invalid(at + ".requires");
          }
          return { requires: packs, text: id(entry.text, at + ".text") };
        },
      ),
      probability: nullable(raw.probability, at + ".probability", probability),
      probabilityNote: text(raw.probabilityNote, at + ".probabilityNote"),
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  function behavior(value: unknown, at: string): MonsterBehavior {
    const raw = record(value, at);
    return {
      id: id(raw.id, at + ".id"),
      kind: id(raw.kind, at + ".kind"),
      text: text(raw.text, at + ".text"),
      requires: requires(raw.requires, at + ".requires"),
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  function variant(value: unknown, at: string): MonsterVariant {
    const raw = record(value, at);
    const overrides = record(raw.stats, at + ".stats");
    return {
      id: id(raw.id, at + ".id"),
      requires: requires(raw.requires, at + ".requires"),
      condition: text(raw.condition, at + ".condition"),
      text: text(raw.text, at + ".text"),
      stats: Object.fromEntries(
        Object.entries(overrides).map(([key, number]) => [
          id(key, at + ".stat"),
          nullable(number, `${at}.stats.${key}`, finite),
        ]),
      ),
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  function slayerGoal(value: unknown, at: string): MonsterSlayerGoal {
    const raw = record(value, at);
    const reward = nullable(raw.rewardItemId, at + ".rewardItemId", itemId);
    const rewardLink = nullable(raw.rewardLink, at + ".rewardLink", link);
    if (rewardLink && linkedItemId(rewardLink) !== reward) {
      invalid(at + ".rewardLink.id");
    }
    return {
      id: id(raw.id, at + ".id"),
      name: id(raw.name, at + ".name"),
      count: nullable(raw.count, at + ".count", natural),
      rewardItemId: reward,
      rewardName: text(raw.rewardName, at + ".rewardName"),
      rewardLink,
      unlock: text(raw.unlock, at + ".unlock"),
      requires: requires(raw.requires, at + ".requires"),
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  function monster(value: unknown, at: string): Monster {
    const raw = record(value, at);
    return {
      ...subject(raw, at),
      en: nullable(raw.en, at + ".en", text),
      icon: nullable(raw.icon, at + ".icon", icon),
      description: text(raw.description, at + ".description"),
      stats: stats(raw.stats, at + ".stats"),
      isGlider: nullable(raw.isGlider, at + ".isGlider", flag),
      spawns: entries(raw.spawns, at + ".spawns", spawn),
      drops: entries(raw.drops, at + ".drops", (group, groupAt) =>
        drop(group, groupAt, "specific", roll),
      ),
      behaviors: entries(raw.behaviors, at + ".behaviors", behavior),
      variants: entries(raw.variants, at + ".variants", variant),
      slayerGoals: entries(raw.slayerGoals, at + ".slayerGoals", slayerGoal),
      sourceRefs: sourceRefs(raw.sourceRefs, at + ".sourceRefs"),
    };
  }

  const items = entries(row.items, "monsters.items", monster);
  const known = new Set(items.map((item) => item.id));
  const commonDropIndex = entries(
    row.commonDropIndex,
    "monsters.commonDropIndex",
    (value, at): MonsterCommonDropIndex => {
      const raw = record(value, at);
      return {
        ...rollIdentity(raw, at),
        monsterIds: readMonsterIds(raw.monsterIds, at + ".monsterIds", known),
      };
    },
  );
  return { ...meta, items, commonDropIndex };
}
