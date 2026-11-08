import type {
  Crop,
  CropPlanting,
  CropPriceMatrix,
  CropProfileId,
  CropQualityValues,
  CropSeason,
  CropSeed,
  CropUse,
  MobileCropData,
  MobileCropProfile,
  SeedAcquisition,
  SeedOffer,
  SeedMethod,
  CropGrowth,
  CropFertilizer,
} from "./contracts";

type Document = Record<string, unknown>;
function invalid(path: string): never {
  throw new Error(`作物资料合同不合法：${path}`);
}
function object(value: unknown, path: string): Document {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return invalid(path);
  return value as Document;
}
function text(value: unknown, path: string): string {
  return typeof value === "string" ? value : invalid(path);
}
function identity(value: unknown, path: string): string {
  const result = text(value, path);
  if (
    !result.trim() ||
    result !== result.trim() ||
    /[\u0000-\u001f]/.test(result)
  )
    return invalid(path);
  return result;
}
function nativeId(value: unknown, path: string): string {
  const result = identity(value, path);
  if (result.startsWith("(")) return invalid(path);
  return result;
}
function flag(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : invalid(path);
}
function signedInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value))
    return invalid(path);
  return value;
}
function integer(value: unknown, path: string): number {
  const result = signedInteger(value, path);
  return result >= 0 ? result : invalid(path);
}
function positive(value: unknown, path: string): number {
  const result = integer(value, path);
  return result > 0 ? result : invalid(path);
}
function array<T>(
  value: unknown,
  path: string,
  parse: (entry: unknown, path: string) => T,
): T[] {
  if (!Array.isArray(value)) return invalid(path);
  return value.map((entry: unknown, index: number) =>
    parse(entry, `${path}[${index}]`),
  );
}
function choice<T extends string>(
  value: unknown,
  path: string,
  choices: readonly T[],
): T {
  return choices.find((entry) => entry === value) ?? invalid(path);
}
function uniqueValues(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) invalid(`${path}.duplicate-id`);
}
function sourceRefs(value: unknown, path: string): readonly string[] {
  const result = array(value, path, identity);
  return result.length ? result : invalid(path);
}
function icon(value: unknown, path: string): string | null {
  if (value === null) return null;
  const result = text(value, path);
  if (
    !/^crops\/(vanilla|modded)\/[A-Za-z0-9_.-]+\.png$/.test(result) ||
    result.includes("..")
  )
    return invalid(path);
  return result;
}
function qualityValues(
  value: unknown,
  path: string,
  signed = false,
): CropQualityValues {
  if (!Array.isArray(value) || value.length !== 4) return invalid(path);
  const parse = signed ? signedInteger : integer;
  return [
    parse(value[0], `${path}[0]`),
    parse(value[1], `${path}[1]`),
    parse(value[2], `${path}[2]`),
    parse(value[3], `${path}[3]`),
  ];
}
function prices(value: unknown, path: string): CropPriceMatrix {
  if (!Array.isArray(value) || value.length !== 2) return invalid(path);
  return [
    qualityValues(value[0], `${path}[0]`),
    qualityValues(value[1], `${path}[1]`),
  ];
}
function dependencies(value: unknown, path: string): readonly string[] {
  const values = sourceRefs(value, path);
  uniqueValues(values, path);
  return values;
}
function acquisitionOffer(value: unknown, path: string): SeedOffer {
  const data = object(value, path);
  const kind = choice(data.kind, `${path}.kind`, ["gold", "trade"]);
  const price =
    data.price === null ? null : integer(data.price, `${path}.price`);
  let priceRange: readonly [number, number] | null = null;
  if (data.priceRange !== null) {
    if (!Array.isArray(data.priceRange) || data.priceRange.length !== 2)
      return invalid(`${path}.priceRange`);
    priceRange = [
      integer(data.priceRange[0], `${path}.priceRange[0]`),
      integer(data.priceRange[1], `${path}.priceRange[1]`),
    ];
    if (priceRange[0] > priceRange[1]) return invalid(`${path}.priceRange`);
  }
  const rawTrade =
    data.trade === null ? null : object(data.trade, `${path}.trade`);
  const trade =
    rawTrade === null
      ? null
      : {
          id: nativeId(rawTrade.id, `${path}.trade.id`),
          name: text(rawTrade.name, `${path}.trade.name`),
          amount: positive(rawTrade.amount, `${path}.trade.amount`),
        };
  if (
    (kind === "trade" && (!trade || price !== null || priceRange !== null)) ||
    (kind === "gold" &&
      (trade !== null || (price !== null && priceRange !== null)))
  )
    return invalid(`${path}.quote-kind`);
  return {
    id: identity(data.id, `${path}.id`),
    shopId: identity(data.shopId, `${path}.shopId`),
    shop: text(data.shop, `${path}.shop`),
    kind,
    price,
    priceRange,
    trade,
    conditions: array(data.conditions, `${path}.conditions`, text),
    limited: flag(data.limited, `${path}.limited`),
    contentPacks: dependencies(data.contentPacks, `${path}.contentPacks`),
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
function acquisitionMethod(value: unknown, path: string): SeedMethod {
  const data = object(value, path);
  return {
    id: identity(data.id, `${path}.id`),
    label: text(data.label, `${path}.label`),
    notes: array(data.notes, `${path}.notes`, text),
    contentPacks: dependencies(data.contentPacks, `${path}.contentPacks`),
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
function acquisition(value: unknown, path: string): SeedAcquisition {
  const data = object(value, path);
  const coverage = choice(data.coverage, `${path}.coverage`, [
    "partial",
    "unknown",
  ]);
  const offers = array(data.offers, `${path}.offers`, acquisitionOffer);
  const methods = array(data.methods, `${path}.methods`, acquisitionMethod);
  uniqueValues(
    offers.map((entry) => entry.id),
    `${path}.offers`,
  );
  uniqueValues(
    methods.map((entry) => entry.id),
    `${path}.methods`,
  );
  if (coverage === "unknown" && (offers.length || methods.length))
    return invalid(`${path}.coverage`);
  return { coverage, offers, methods };
}
function seed(value: unknown, path: string): CropSeed {
  const data = object(value, path);
  return {
    id: nativeId(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    en: text(data.en, `${path}.en`),
    contentPack: identity(data.contentPack, `${path}.contentPack`),
    icon: icon(data.icon, `${path}.icon`),
    description: text(data.description, `${path}.description`),
    acquisition: acquisition(data.acquisition, `${path}.acquisition`),
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
function planting(value: unknown, path: string): CropPlanting {
  const data = object(value, path);
  const seasons = array(
    data.seasons,
    `${path}.seasons`,
    (entry, at): CropSeason =>
      choice(entry, at, ["spring", "summer", "fall", "winter"]),
  );
  uniqueValues(seasons, `${path}.seasons`);
  return {
    id: identity(data.id, `${path}.id`),
    ruleId: identity(data.ruleId, `${path}.ruleId`),
    seed: seed(data.seed, `${path}.seed`),
    seasons,
    special: flag(data.special, `${path}.special`),
    growthDays: positive(data.growthDays, `${path}.growthDays`),
    growth: parseCropGrowth(data.growth, `${path}.growth`),
    regrowDays:
      data.regrowDays === null
        ? null
        : positive(data.regrowDays, `${path}.regrowDays`),
    harvestExperience:
      data.harvestExperience === null
        ? null
        : integer(data.harvestExperience, `${path}.harvestExperience`),
    sickle: flag(data.sickle, `${path}.sickle`),
    trellis: flag(data.trellis, `${path}.trellis`),
    cultivationNotes: array(
      data.cultivationNotes,
      `${path}.cultivationNotes`,
      text,
    ),
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
/** Shared annual-crop projection boundary, also consumed by thin plant item summaries. */
export function parseCropGrowth(value: unknown, path = "growth"): CropGrowth {
  const data = object(value, path),
    axes = object(data.axes, path + ".axes");
  if (
    JSON.stringify(axes.fertilizer) !==
      JSON.stringify(["none", "465", "466", "918"]) ||
    JSON.stringify(axes.agriculturist) !== JSON.stringify([false, true]) ||
    JSON.stringify(axes.paddy) !== JSON.stringify([false, true])
  )
    invalid(path + ".axes");
  const cells = array(data.cells, path + ".cells", (value, at) => {
    if (!Array.isArray(value) || value.length !== 2) invalid(at);
    const days = positive(value[0], at + "[0]"),
      mask = integer(value[1], at + "[1]");
    if (mask > 7) invalid(at + ".mask");
    return [days, mask] as const;
  });
  if (cells.length !== 16) invalid(path + ".cells");
  for (let index = 0; index < cells.length; index++) {
    const mask = cells[index]?.[1] ?? 0;
    if (
      (index % 2 === 0 && (mask & 4) !== 0) ||
      (Math.floor((index % 4) / 2) === 0 && (mask & 1) !== 0) ||
      (index < 4 && (mask & 2) !== 0)
    )
      invalid(path + ".unselected-effect");
  }
  return {
    axes: {
      fertilizer: ["none", "465", "466", "918"],
      agriculturist: [false, true],
      paddy: [false, true],
    },
    cells,
  };
}
export function parseCropFertilizers(
  value: unknown,
  path = "fertilizers",
): readonly CropFertilizer[] {
  const ids = [
    "none",
    "368",
    "369",
    "919",
    "370",
    "371",
    "920",
    "465",
    "466",
    "918",
  ] as const;
  const rows = array(value, path, (entry, at): CropFertilizer => {
    const row = object(entry, at);
    return {
      id: choice(row.id, at + ".id", ids),
      name: identity(row.name, at + ".name"),
      speedScenarioId: choice(row.speedScenarioId, at + ".speedScenarioId", [
        "none",
        "465",
        "466",
        "918",
      ]),
      sourceRefs: sourceRefs(row.sourceRefs, at + ".sourceRefs"),
    };
  });
  if (JSON.stringify(rows.map((row) => row.id)) !== JSON.stringify(ids))
    invalid(path + ".complete-order");
  for (const row of rows)
    if (
      row.speedScenarioId !==
      (["465", "466", "918"].includes(row.id) ? row.id : "none")
    )
      invalid(path + ".speedScenarioId");
  return rows;
}
function use(value: unknown, path: string): CropUse {
  const data = object(value, path);
  const contentPacks = array(
    data.contentPacks,
    `${path}.contentPacks`,
    identity,
  );
  uniqueValues(contentPacks, `${path}.contentPacks`);
  return {
    id: identity(data.id, `${path}.id`),
    kind: choice(data.kind, `${path}.kind`, [
      "cooking",
      "crafting",
      "tailoring",
      "quest",
      "bundle",
    ]),
    label: text(data.label, `${path}.label`),
    contentPacks,
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
function crop(value: unknown, path: string): Crop {
  const data = object(value, path);
  const restoration =
    data.restoration === null
      ? null
      : object(data.restoration, `${path}.restoration`);
  const plantings = array(data.plantings, `${path}.plantings`, planting);
  if (!plantings.length) return invalid(`${path}.plantings`);
  const uses = array(data.uses, `${path}.uses`, use);
  uniqueValues(
    plantings.map((row) => row.id),
    `${path}.plantings`,
  );
  uniqueValues(
    uses.map((row) => row.id),
    `${path}.uses`,
  );
  return {
    id: nativeId(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    en: text(data.en, `${path}.en`),
    contentPack: identity(data.contentPack, `${path}.contentPack`),
    icon: icon(data.icon, `${path}.icon`),
    categoryId: signedInteger(data.categoryId, `${path}.categoryId`),
    categoryLabel: text(data.categoryLabel, `${path}.categoryLabel`),
    base: integer(data.base, `${path}.base`),
    prices: prices(data.prices, `${path}.prices`),
    restoration:
      restoration === null
        ? null
        : {
            energy: qualityValues(
              restoration.energy,
              `${path}.restoration.energy`,
              true,
            ),
            health: qualityValues(
              restoration.health,
              `${path}.restoration.health`,
              true,
            ),
          },
    description: text(data.description, `${path}.description`),
    notes: array(data.notes, `${path}.notes`, text),
    plantings,
    uses,
    usesCoverage: choice(data.usesCoverage, `${path}.usesCoverage`, [
      "partial",
    ]),
    sourceRefs: sourceRefs(data.sourceRefs, `${path}.sourceRefs`),
  };
}
function profile(value: unknown, expected: CropProfileId): MobileCropProfile {
  const path = `profiles.${expected}`;
  const data = object(value, path);
  const provenance = object(data.provenance, `${path}.provenance`);
  if (data.profile !== expected) return invalid(`${path}.profile`);
  const result: MobileCropProfile = {
    profile: expected,
    provenance: {
      sourceId: identity(provenance.sourceId, `${path}.provenance.sourceId`),
      gameVersion: identity(
        provenance.gameVersion,
        `${path}.provenance.gameVersion`,
      ),
    },
    contentPacks: array(
      data.contentPacks,
      `${path}.contentPacks`,
      (entry, at) => {
        const row = object(entry, at);
        return {
          id: identity(row.id, `${at}.id`),
          label: text(row.label, `${at}.label`),
        };
      },
    ),
    crops: array(data.crops, `${path}.crops`, crop),
    fertilizers: parseCropFertilizers(data.fertilizers, path + ".fertilizers"),
  };
  uniqueValues(
    result.contentPacks.map((row) => row.id),
    `${path}.contentPacks`,
  );
  uniqueValues(
    result.crops.map((row) => row.id),
    `${path}.crops`,
  );
  const packs = new Set(result.contentPacks.map((row) => row.id));
  const seeds = new Map<string, string>();
  if (!packs.has("V")) return invalid(`${path}.contentPacks.V`);
  for (const item of result.crops) {
    if (!packs.has(item.contentPack)) invalid(`${path}.crop.contentPack`);
    for (const entry of item.plantings) {
      if (!packs.has(entry.seed.contentPack))
        invalid(`${path}.seed.contentPack`);
      const seedFact = JSON.stringify(entry.seed);
      const previousSeed = seeds.get(entry.seed.id);
      if (previousSeed !== undefined && previousSeed !== seedFact)
        invalid(`${path}.seed.conflicting-native-facts`);
      seeds.set(entry.seed.id, seedFact);
      for (const relation of [
        ...entry.seed.acquisition.offers,
        ...entry.seed.acquisition.methods,
      ]) {
        if (relation.contentPacks.some((pack) => !packs.has(pack)))
          invalid(`${path}.seed.acquisition.contentPacks`);
      }
      if (
        entry.id !==
        JSON.stringify(["crop-harvest", entry.seed.id, entry.ruleId, item.id])
      )
        invalid(`${path}.planting.id`);
    }
    for (const entry of item.uses) {
      if (
        !entry.contentPacks.length ||
        entry.contentPacks.some((pack) => !packs.has(pack))
      )
        invalid(`${path}.use.contentPacks`);
    }
  }
  return result;
}

/** External payloads fail explicitly; malformed facts never become empty results. */
export function parseMobileCropData(value: unknown): MobileCropData {
  const data = object(value, "data");
  if (data.schemaVersion !== 4) return invalid("schemaVersion");
  const profiles = object(data.profiles, "profiles");
  return {
    schemaVersion: 4,
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
