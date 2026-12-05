export type CookingKind = "food" | "drink" | "medicine";
export type CookingQuality = 0 | 1 | 2 | 4;
export type CookingSalePrices = Readonly<
  Record<
    "none" | "nonartisan" | "artisan" | "rancher",
    Readonly<Record<"0" | "1", number | null>>
  >
>;
interface NamedValue {
  readonly id: string;
  readonly label: string;
}
export interface CookingAttribute extends NamedValue {
  readonly unit: "number" | "pixels" | "ratio" | "energy/s" | "health/s";
}
export interface CookingDuration {
  readonly kind: "timed" | "day" | "unknown" | "none";
  readonly milliseconds: number | null;
}
export interface CookingBuff extends NamedValue {
  readonly kind: "ordinary" | "special";
  readonly attributes: Readonly<Record<string, number>>;
  readonly regen: {
    readonly healthPerSecond: number;
    readonly energyPerSecond: number;
  };
  readonly duration: CookingDuration;
}
export interface CookingAction extends NamedValue {
  readonly kind: string;
  readonly resource?: string;
  readonly statusId?: string;
  readonly buffId?: string;
  readonly destinationId?: string;
}
interface CookingConsumption {
  readonly energy: number | null;
  readonly health: number | null;
  readonly buffs: readonly CookingBuff[];
  readonly actions: readonly CookingAction[];
  readonly salePrices: CookingSalePrices;
}
export interface CookingVariant extends NamedValue, CookingConsumption {
  readonly qualityId: CookingQuality;
  readonly name: string;
  readonly description: string | null;
  readonly preservedItemId: string | null;
  readonly requires: readonly string[];
  readonly price: number | null;
  readonly seasoning: boolean;
  readonly susan: CookingConsumption | null;
}
const linkKinds = [
  "cooking",
  "device",
  "animal",
  "animal-product",
  "fish",
  "forage",
  "crop",
  "artisan",
  "plant",
  "plant-item",
] as const;
export interface CookingLink {
  readonly kind: (typeof linkKinds)[number];
  readonly id: string;
  readonly requires: readonly string[];
}
export interface CookingCost {
  readonly amount: number | null;
  readonly susanAmount: number | null;
  readonly currencyLabel: string;
  readonly tradeItemId: string | null;
  readonly tradeItemLabel: string | null;
  readonly tradeItemCount: number | null;
}
export interface CookingChannel extends NamedValue {
  readonly kind: string;
  readonly notes: readonly string[];
  readonly cost: CookingCost | null;
  readonly variantIds: readonly string[];
  readonly requires: readonly string[];
  readonly link: CookingLink | null;
}
export interface CookingSlot extends NamedValue {
  readonly count: number | null;
  readonly requiredItemId: string | null;
  readonly candidates: readonly string[];
}
export interface CookingRecipe {
  readonly id: string;
  readonly kind: "cooking" | "crafting";
  readonly outputCount: number;
  readonly isValid: boolean;
  readonly flavorSlotId: string | null;
  readonly slots: readonly CookingSlot[];
  readonly unlocks: readonly CookingChannel[];
  readonly variantIds: readonly string[];
  readonly requires: readonly string[];
}
interface CookingEntity {
  readonly id: string;
  readonly name: string;
  readonly en: string | null;
  readonly description: string;
  readonly icon: string | null;
  readonly contentPack: string;
}
export interface CookingItem extends CookingEntity {
  readonly kindId: CookingKind;
  readonly priceSource: string;
  readonly variants: readonly CookingVariant[];
  readonly recipes: readonly CookingRecipe[];
  readonly acquisition: readonly CookingChannel[];
}
export interface CookingIngredient extends CookingEntity {
  readonly sources: readonly CookingChannel[];
  readonly link: CookingLink | null;
}
export interface CookingProfile {
  readonly profile: "vanilla" | "modded";
  readonly provenance: {
    readonly sourceId: string;
    readonly gameVersion: string;
  };
  readonly contentPacks: readonly NamedValue[];
  readonly kinds: readonly {
    readonly id: CookingKind;
    readonly label: string;
  }[];
  readonly attributes: readonly CookingAttribute[];
  readonly items: readonly CookingItem[];
  readonly ingredients: readonly CookingIngredient[];
}
export interface MobileCookingData {
  readonly profiles: Readonly<
    Record<CookingProfile["profile"], CookingProfile>
  >;
}

type Row = Record<string, unknown>;
type Read<T> = (value: unknown, at: string) => T;
const qualityIds = [0, 1, 2, 4] as const;
const kinds = ["food", "drink", "medicine"] as const;
const units = ["number", "pixels", "ratio", "energy/s", "health/s"] as const;

function invalid(at: string): never {
  throw new TypeError(`料理资料合同不合法：${at}`);
}
function record(value: unknown, at: string): Row {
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
function id(value: unknown, at: string): string {
  const result = text(value, at);
  if (
    !result.trim() ||
    result.trim() !== result ||
    /[\u0000-\u001f]/.test(result)
  ) {
    invalid(at);
  }
  return result;
}
function itemId(value: unknown, at: string): string {
  const result = id(value, at);
  if (!/^\(O\).+/.test(result)) {
    invalid(at);
  }
  return result;
}
function finite(value: unknown, at: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    invalid(at);
  }
  return value;
}
function amount(value: unknown, at: string): number {
  const parsed = finite(value, at);
  if (parsed < 0 || !Number.isSafeInteger(parsed)) {
    invalid(at);
  }
  return parsed;
}
function quantity(value: unknown, at: string): number {
  const parsed = amount(value, at);
  return parsed > 0 ? parsed : invalid(at);
}
function flag(value: unknown, at: string): boolean {
  if (typeof value !== "boolean") {
    invalid(at);
  }
  return value;
}
function among<T>(value: unknown, at: string, values: readonly T[]): T {
  return values.find((candidate) => candidate === value) ?? invalid(at);
}
function nullable<T>(value: unknown, at: string, read: Read<T>): T | null {
  return value === null ? null : read(value, at);
}
function list<T>(value: unknown, at: string, read: Read<T>): T[] {
  if (!Array.isArray(value)) {
    invalid(at);
  }
  return value.map((item, index) => read(item, `${at}.${index}`));
}
function unique<T>(values: T[], at: string, key: (value: T) => string): T[] {
  if (new Set(values.map(key)).size !== values.length) {
    invalid(at);
  }
  return values;
}
function ids(value: unknown, at: string, read: Read<string> = id): string[] {
  return unique(list(value, at, read), at, (entry) => entry);
}
function named(row: Row, at: string): NamedValue {
  return { id: id(row.id, at + ".id"), label: id(row.label, at + ".label") };
}
function namedList<T extends { readonly id: string }>(
  value: unknown,
  at: string,
  read: Read<T>,
): T[] {
  return unique(list(value, at, read), at, (entry) => entry.id);
}
function salePrices(value: unknown, at: string): CookingSalePrices {
  const raw = record(value, at);
  const priceRow = (mode: keyof CookingSalePrices) => {
    const path = at + "." + mode;
    const row = record(raw[mode], path);
    return {
      "0": nullable(row["0"], path + ".0", amount),
      "1": nullable(row["1"], path + ".1", amount),
    };
  };
  return {
    none: priceRow("none"),
    nonartisan: priceRow("nonartisan"),
    artisan: priceRow("artisan"),
    rancher: priceRow("rancher"),
  };
}
function buff(value: unknown, at: string): CookingBuff {
  const row = record(value, at);
  const attributes = record(row.attributes, at + ".attributes");
  const regen = record(row.regen, at + ".regen");
  const duration = record(row.duration, at + ".duration");
  const kind = among(duration.kind, at + ".duration.kind", [
    "timed",
    "day",
    "unknown",
    "none",
  ] as const);
  const milliseconds = nullable(
    duration.milliseconds,
    at + ".duration.milliseconds",
    quantity,
  );
  if ((kind === "timed") !== (milliseconds !== null)) {
    invalid(at + ".duration");
  }
  return {
    ...named(row, at),
    kind: among(row.kind, at + ".kind", ["ordinary", "special"] as const),
    attributes: Object.fromEntries(
      Object.entries(attributes).map(([key, amount]) => [
        id(key, at + ".attributeId"),
        finite(amount, at + ".attributes." + key),
      ]),
    ),
    regen: {
      healthPerSecond: finite(
        regen.healthPerSecond,
        at + ".regen.healthPerSecond",
      ),
      energyPerSecond: finite(
        regen.energyPerSecond,
        at + ".regen.energyPerSecond",
      ),
    },
    duration: { kind, milliseconds },
  };
}
function action(value: unknown, at: string): CookingAction {
  const row = record(value, at);
  const optional = {} as Record<string, string>;
  for (const key of ["resource", "statusId", "buffId", "destinationId"]) {
    if (row[key] !== undefined) {
      optional[key] = id(row[key], at + "." + key);
    }
  }
  return { ...named(row, at), kind: id(row.kind, at + ".kind"), ...optional };
}
function consumption(row: Row, at: string): CookingConsumption {
  return {
    energy: nullable(row.energy, at + ".energy", finite),
    health: nullable(row.health, at + ".health", finite),
    buffs: list(row.buffs, at + ".buffs", buff),
    actions: namedList(row.actions, at + ".actions", action),
    salePrices: salePrices(row.salePrices, at + ".salePrices"),
  };
}
function variant(value: unknown, at: string): CookingVariant {
  const row = record(value, at);
  return {
    ...named(row, at),
    ...consumption(row, at),
    name: id(row.name, at + ".name"),
    description: nullable(row.description, at + ".description", text),
    qualityId: among(row.qualityId, at + ".qualityId", qualityIds),
    preservedItemId: nullable(
      row.preservedItemId,
      at + ".preservedItemId",
      itemId,
    ),
    requires: ids(row.requires, at + ".requires"),
    price: nullable(row.price, at + ".price", amount),
    seasoning: flag(row.seasoning, at + ".seasoning"),
    susan: nullable(row.susan, at + ".susan", (data, path) =>
      consumption(record(data, path), path),
    ),
  };
}
function link(value: unknown, at: string): CookingLink {
  const row = record(value, at);
  return {
    kind: among(row.kind, at + ".kind", linkKinds),
    id: id(row.id, at + ".id"),
    requires: ids(row.requires, at + ".requires"),
  };
}
function cost(value: unknown, at: string): CookingCost {
  const row = record(value, at);
  const tradeItemId = nullable(row.tradeItemId, at + ".tradeItemId", itemId);
  const tradeItemCount = nullable(
    row.tradeItemCount,
    at + ".tradeItemCount",
    quantity,
  );
  if ((tradeItemId === null) !== (tradeItemCount === null)) {
    invalid(at);
  }
  return {
    amount: nullable(row.amount, at + ".amount", amount),
    susanAmount: nullable(row.susanAmount, at + ".susanAmount", amount),
    currencyLabel: text(row.currencyLabel, at + ".currencyLabel"),
    tradeItemId,
    tradeItemLabel: nullable(row.tradeItemLabel, at + ".tradeItemLabel", text),
    tradeItemCount,
  };
}
function channel(value: unknown, at: string): CookingChannel {
  const row = record(value, at);
  return {
    ...named(row, at),
    kind: id(row.kind, at + ".kind"),
    notes: list(row.notes, at + ".notes", text),
    cost: nullable(row.cost, at + ".cost", cost),
    variantIds: ids(row.variantIds, at + ".variantIds"),
    requires: ids(row.requires, at + ".requires"),
    link: nullable(row.link, at + ".link", link),
  };
}
function slot(value: unknown, at: string): CookingSlot {
  const row = record(value, at);
  return {
    ...named(row, at),
    count: nullable(row.count, at + ".count", quantity),
    requiredItemId: nullable(
      row.requiredItemId,
      at + ".requiredItemId",
      itemId,
    ),
    candidates: ids(row.candidates, at + ".candidates", itemId),
  };
}
function recipe(value: unknown, at: string): CookingRecipe {
  const row = record(value, at);
  return {
    id: id(row.id, at + ".id"),
    kind: among(row.kind, at + ".kind", ["cooking", "crafting"] as const),
    outputCount: quantity(row.outputCount, at + ".outputCount"),
    isValid: flag(row.isValid, at + ".isValid"),
    flavorSlotId: nullable(row.flavorSlotId, at + ".flavorSlotId", id),
    slots: namedList(row.slots, at + ".slots", slot),
    unlocks: namedList(row.unlocks, at + ".unlocks", channel),
    variantIds: ids(row.variantIds, at + ".variantIds"),
    requires: ids(row.requires, at + ".requires"),
  };
}
function entity(row: Row, at: string): CookingEntity {
  const icon = nullable(row.icon, at + ".icon", id);
  if (
    icon !== null &&
    !/^cooking\/shared\/[A-Za-z0-9_.%~-]+\.png$/.test(icon)
  ) {
    invalid(at + ".icon");
  }
  return {
    id: itemId(row.id, at + ".id"),
    name: id(row.name, at + ".name"),
    en: nullable(row.en, at + ".en", text),
    description: text(row.description, at + ".description"),
    icon,
    contentPack: id(row.contentPack, at + ".contentPack"),
  };
}
function item(value: unknown, at: string): CookingItem {
  const row = record(value, at);
  const variants = namedList(row.variants, at + ".variants", variant);
  if (!variants.length) {
    invalid(at + ".variants");
  }
  return {
    ...entity(row, at),
    kindId: among(row.kindId, at + ".kindId", kinds),
    priceSource: id(row.priceSource, at + ".priceSource"),
    variants,
    recipes: namedList(row.recipes, at + ".recipes", recipe),
    acquisition: namedList(row.acquisition, at + ".acquisition", channel),
  };
}
function ingredient(value: unknown, at: string): CookingIngredient {
  const row = record(value, at);
  return {
    ...entity(row, at),
    sources: namedList(row.sources, at + ".sources", channel),
    link: nullable(row.link, at + ".link", link),
  };
}
function profile(
  value: unknown,
  expected: CookingProfile["profile"],
): CookingProfile {
  const row = record(value, expected);
  if (row.profile !== expected) {
    invalid(expected + ".profile");
  }
  const provenance = record(row.provenance, expected + ".provenance");
  const contentPacks = namedList(
    row.contentPacks,
    expected + ".contentPacks",
    (v, p) => named(record(v, p), p),
  );
  const profileKinds = namedList(row.kinds, expected + ".kinds", (v, p) => {
    const kind = record(v, p);
    return {
      id: among(kind.id, p + ".id", kinds),
      label: id(kind.label, p + ".label"),
    };
  });
  const attributes = namedList(
    row.attributes,
    expected + ".attributes",
    (v, p) => {
      const attribute = record(v, p);
      return {
        ...named(attribute, p),
        unit: among(attribute.unit, p + ".unit", units),
      };
    },
  );
  const items = namedList(row.items, expected + ".items", item);
  const ingredients = namedList(
    row.ingredients,
    expected + ".ingredients",
    ingredient,
  );
  const packs = new Set(contentPacks.map((pack) => pack.id));
  if (!packs.has("V") || (expected === "vanilla" && packs.size !== 1)) {
    invalid(expected + ".contentPacks");
  }
  const attributeIds = new Set(attributes.map((attribute) => attribute.id));
  const ingredientIds = new Set(ingredients.map((entry) => entry.id));
  const kindIds = new Set(profileKinds.map((kind) => kind.id));
  const dependencies = (requires: readonly string[], at: string) => {
    if (requires.some((pack) => !packs.has(pack))) {
      invalid(at);
    }
  };
  const channels = (
    entries: readonly CookingChannel[],
    variants: ReadonlySet<string> | null,
    at: string,
  ) => {
    for (const entry of entries) {
      dependencies(entry.requires, at + ".requires");
      if (entry.link) {
        dependencies(entry.link.requires, at + ".link.requires");
      }
      if (variants && entry.variantIds.some((id) => !variants.has(id))) {
        invalid(at + ".variantIds");
      }
    }
  };
  for (const entry of items) {
    const at = `${expected}.items.${entry.id}`;
    if (!packs.has(entry.contentPack) || !kindIds.has(entry.kindId)) {
      invalid(at);
    }
    const variantIds = new Set(entry.variants.map((variant) => variant.id));
    for (const variant of entry.variants) {
      dependencies(variant.requires, at + ".variants.requires");
      if (variant.susan && !packs.has("SVE")) {
        invalid(at + ".variants.susan");
      }
      for (const effect of [
        ...variant.buffs,
        ...(variant.susan?.buffs ?? []),
      ]) {
        if (
          Object.keys(effect.attributes).some((id) => !attributeIds.has(id))
        ) {
          invalid(at + ".variants.buffs.attributes");
        }
      }
    }
    for (const recipe of entry.recipes) {
      dependencies(recipe.requires, at + ".recipes.requires");
      if (recipe.variantIds.some((id) => !variantIds.has(id))) {
        invalid(at + ".recipes.variantIds");
      }
      if (
        recipe.flavorSlotId !== null &&
        !recipe.slots.some((slot) => slot.id === recipe.flavorSlotId)
      ) {
        invalid(at + ".recipes.flavorSlotId");
      }
      for (const slot of recipe.slots) {
        if (
          slot.candidates.some((id) => !ingredientIds.has(id)) ||
          (slot.requiredItemId !== null &&
            !ingredientIds.has(slot.requiredItemId))
        ) {
          invalid(at + ".recipes.slots");
        }
      }
      channels(recipe.unlocks, variantIds, at + ".recipes.unlocks");
    }
    channels(entry.acquisition, variantIds, at + ".acquisition");
  }
  for (const entry of ingredients) {
    const at = `${expected}.ingredients.${entry.id}`;
    if (!packs.has(entry.contentPack)) {
      invalid(at + ".contentPack");
    }
    if (entry.link) {
      dependencies(entry.link.requires, at + ".link.requires");
    }
    channels(entry.sources, null, at + ".sources");
  }
  return {
    profile: expected,
    provenance: {
      sourceId: id(provenance.sourceId, expected + ".provenance.sourceId"),
      gameVersion: id(
        provenance.gameVersion,
        expected + ".provenance.gameVersion",
      ),
    },
    contentPacks,
    kinds: profileKinds,
    attributes,
    items,
    ingredients,
  };
}
export function parseMobileCookingData(value: unknown): MobileCookingData {
  const root = record(value, "data");
  if (Object.keys(root).length !== 1) {
    invalid("data");
  }
  const profiles = record(root.profiles, "profiles");
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
