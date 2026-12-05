import type { ArtisanEvents } from "../artisan/contracts";
import type {
  Animal,
  AnimalBuff,
  AnimalProduct,
  AnimalProductValue,
  AnimalValues,
  MobileAnimalData,
  MobileAnimalProfile,
} from "./contracts";

type Document = Record<string, unknown>;
const eventKeys: readonly (keyof ArtisanEvents)[] = [
  "susan",
  "morganAnimalGoods",
  "morganAnimalGoodsCurrent",
  "marnieCheese",
  "sigMansplainsHoney",
];
function invalid(path: string): never {
  throw new Error("动物与畜产品资料合同不合法：" + path);
}
function object(value: unknown, path: string): Document {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Document)
    : invalid(path);
}
function text(value: unknown, path: string): string {
  return typeof value === "string" ? value : invalid(path);
}
function identity(value: unknown, path: string): string {
  const result = text(value, path);
  return result.length > 0 &&
    result.trim() === result &&
    !/[\u0000-\u001f]/.test(result)
    ? result
    : invalid(path);
}
function nativeAnimal(value: unknown, path: string): string {
  const result = identity(value, path);
  return !result.startsWith("(") ? result : invalid(path);
}
function nativeProduct(value: unknown, path: string): string {
  const result = identity(value, path);
  return result.startsWith("(O)") && result.slice(3).trim().length > 0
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
function probability(value: unknown, path: string): number {
  const result = number(value, path);
  return result >= 0 && result <= 1 ? result : invalid(path);
}
function boolean(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : invalid(path);
}
function array<T>(
  value: unknown,
  path: string,
  parse: (value: unknown, path: string) => T,
): T[] {
  return Array.isArray(value)
    ? value.map((entry, index) => parse(entry, `${path}[${index}]`))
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
  allowed: readonly T[],
): T {
  return allowed.find((entry) => entry === value) ?? invalid(path);
}
function unique(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) {
    invalid(path + ".duplicate");
  }
}
function identities(value: unknown, path: string): string[] {
  const values = array(value, path, identity);
  unique(values, path);
  return values;
}
function refs(value: unknown, path: string): string[] {
  const values = identities(value, path);
  return values.length > 0 ? values : invalid(path);
}
function four(value: unknown, path: string, signed = false): AnimalValues {
  const values = array(value, path, signed ? integer : natural);
  return values.length === 4
    ? (values as [number, number, number, number])
    : invalid(path);
}
function icon(value: unknown, path: string): string | null {
  const result = nullable(value, path, identity);
  return result === null ||
    /^animals\/(vanilla|modded)\/[A-Za-z0-9_-]+\.png$/.test(result)
    ? result
    : invalid(path);
}
function profession(value: unknown, path: string): string | null {
  const result = nullable(value, path, identity);
  return result === null || /^\d+$/.test(result) ? result : invalid(path);
}
function buff(value: unknown, path: string): AnimalBuff {
  const row = object(value, path);
  const attributes = Object.fromEntries(
    Object.entries(object(row.attributes, path)).map(([id, value]) => [
      identity(id, path),
      number(value, path),
    ]),
  );
  const time = object(row.duration, path);
  const kind = choice(time.kind, path, ["none", "timed", "day"]);
  const milliseconds = nullable(time.milliseconds, path, natural);
  if (
    kind === "timed"
      ? milliseconds === null || milliseconds === 0
      : milliseconds !== null
  ) {
    invalid(path + ".duration");
  }
  return {
    id: identity(row.id, path),
    attributes,
    duration: { kind, milliseconds },
  };
}
function productValue(value: unknown, path: string): AnimalProductValue {
  const row = object(value, path);
  const prices = object(row.prices, path);
  const artifactPrices = object(row.artifactPrices, path);
  const restoration = nullable(row.restoration, path, (value, at) => {
    const food = object(value, at);
    return {
      energy: four(food.energy, at + ".energy", true),
      health: four(food.health, at + ".health", true),
    };
  });
  return {
    name: identity(row.name, path),
    description: text(row.description, path),
    base: natural(row.base, path),
    prices: {
      none: four(prices.none, path),
      rancher: four(prices.rancher, path),
      tiller: four(prices.tiller, path),
      artisan: four(prices.artisan, path),
      noneBear: four(prices.noneBear, path),
      rancherBear: four(prices.rancherBear, path),
      tillerBear: four(prices.tillerBear, path),
      artisanBear: four(prices.artisanBear, path),
    },
    artifactPrices: {
      none: four(artifactPrices.none, path),
      rancher: four(artifactPrices.rancher, path),
      tiller: four(artifactPrices.tiller, path),
      artisan: four(artifactPrices.artisan, path),
      noneBear: four(artifactPrices.noneBear, path),
      rancherBear: four(artifactPrices.rancherBear, path),
      tillerBear: four(artifactPrices.tillerBear, path),
      artisanBear: four(artifactPrices.artisanBear, path),
    },
    restoration,
    buffs: array(row.buffs, path, buff),
  };
}
function when(value: unknown, path: string): Readonly<Partial<ArtisanEvents>> {
  const row = object(value, path);
  const result: { -readonly [Key in keyof ArtisanEvents]?: boolean } = {};
  for (const key of Object.keys(row)) {
    const known = eventKeys.find((entry) => entry === key);
    if (known === undefined) {
      invalid(path + ".event");
    }
    result[known] = boolean(row[key], path);
  }
  return result;
}
function animal(value: unknown, path: string): Animal {
  const row = object(value, path);
  const housing = object(row.housing, path);
  const acquisition = object(row.acquisition, path);
  const harvest = object(row.harvest, path);
  const kind = choice(harvest.kind, path, ["drop", "tool", "dig", "unknown"]);
  const tool = nullable(harvest.tool, path, identity);
  if ((kind === "tool") !== (tool !== null)) {
    invalid(path + ".harvest");
  }
  const produce = array(row.produce, path, (value, at) => {
    const item = object(value, at);
    return {
      id: identity(item.id, at),
      productId: nativeProduct(item.productId, at),
      kind: choice(item.kind, at, ["ordinary", "deluxe"]),
      minimumFriendship: natural(item.minimumFriendship, at),
      conditionProbability: probability(item.conditionProbability, at),
      condition: nullable(item.condition, at, text),
      requires: identities(item.requires, at),
    };
  });
  unique(
    produce.map((row) => row.id),
    path + ".produce",
  );
  return {
    id: nativeAnimal(row.id, path),
    name: identity(row.name, path),
    en: nullable(row.en, path, text),
    description: text(row.description, path),
    contentPack: identity(row.contentPack, path),
    requires: identities(row.requires, path),
    icon: icon(row.icon, path),
    housing: {
      id: identity(housing.id, path),
      label: identity(housing.label, path),
    },
    acquisition: {
      summary: text(acquisition.summary, path),
      detail: text(acquisition.detail, path),
    },
    purchasePriceG: nullable(row.purchasePriceG, path, natural),
    saleBaseG: nullable(row.saleBaseG, path, natural),
    matureDays: natural(row.matureDays, path),
    produceDays: natural(row.produceDays, path),
    canGetPregnant: boolean(row.canGetPregnant, path),
    canEatGoldenCrackers: boolean(row.canEatGoldenCrackers, path),
    grassEatAmount: natural(row.grassEatAmount, path),
    harvest: { kind, tool },
    deluxeMinimumFriendship: natural(row.deluxeMinimumFriendship, path),
    friendshipForFasterProduce: nullable(
      row.friendshipForFasterProduce,
      path,
      natural,
    ),
    fasterProduceProfession: profession(row.fasterProduceProfession, path),
    qualityProfession: profession(row.qualityProfession, path),
    produce,
    notes: array(row.notes, path, text),
    sourceRefs: refs(row.sourceRefs, path),
  };
}
function product(value: unknown, path: string): AnimalProduct {
  const row = object(value, path);
  const animalIds = array(row.animalIds, path, nativeAnimal);
  unique(animalIds, path + ".animalIds");
  if (!animalIds.length) {
    invalid(path + ".animalIds");
  }
  const artisan = array(row.artisan, path, (value, at) => {
    const item = object(value, at);
    const dependencyAlternatives = array(
      item.dependencyAlternatives,
      at,
      identities,
    );
    if (!dependencyAlternatives.length) {
      invalid(at + ".dependencies");
    }
    unique(
      dependencyAlternatives.map((value) => JSON.stringify(value)),
      at + ".alternatives",
    );
    return {
      id: nativeProduct(item.id, at),
      name: identity(item.name, at),
      requires: identities(item.requires, at),
      dependencyAlternatives,
    };
  });
  unique(
    artisan.map((row) => row.id),
    path + ".artisan",
  );
  const eventCases = array(row.eventCases, path, (value, at) => {
    const event = object(value, at);
    return {
      ...productValue(value, at),
      id: identity(event.id, at),
      when: when(event.when, at),
      sourceRefs: refs(event.sourceRefs, at),
    };
  });
  unique(
    eventCases.map((row) => row.id),
    path + ".eventCases",
  );
  return {
    ...productValue(value, path),
    id: nativeProduct(row.id, path),
    artifactBookEligible: boolean(row.artifactBookEligible, path),
    en: nullable(row.en, path, text),
    contentPack: identity(row.contentPack, path),
    requires: identities(row.requires, path),
    icon: icon(row.icon, path),
    animalIds,
    artisan,
    eventCases,
    notes: array(row.notes, path, text),
    sourceRefs: refs(row.sourceRefs, path),
  };
}
function verifyEventCases(product: AnimalProduct, path: string): void {
  if (!product.eventCases.length) {
    return;
  }
  const reached = new Set<string>();
  for (let mask = 0; mask < 1 << eventKeys.length; mask++) {
    const active = Object.fromEntries(
      eventKeys.map((key, index) => [key, Boolean(mask & (1 << index))]),
    ) as unknown as ArtisanEvents;
    if (active.morganAnimalGoodsCurrent && !active.morganAnimalGoods) {
      continue;
    }
    const matches = product.eventCases.filter((row) =>
      (Object.keys(row.when) as (keyof ArtisanEvents)[]).every(
        (key) => row.when[key] === active[key],
      ),
    );
    const match = matches[0];
    if (matches.length !== 1 || match === undefined) {
      invalid(path + ".event-coverage");
    }
    reached.add(match.id);
  }
  if (reached.size !== product.eventCases.length) {
    invalid(path + ".unreachable-event");
  }
}
function profile(
  value: unknown,
  expected: "vanilla" | "modded",
): MobileAnimalProfile {
  const row = object(value, expected);
  const provenance = object(row.provenance, expected);
  if (row.profile !== expected) {
    invalid(expected);
  }
  const contentPacks = array(row.contentPacks, expected, (value, at) => {
    const pack = object(value, at);
    return { id: identity(pack.id, at), label: identity(pack.label, at) };
  });
  unique(
    contentPacks.map((pack) => pack.id),
    expected + ".contentPacks",
  );
  const animals = array(row.animals, expected + ".animals", animal);
  const products = array(row.products, expected + ".products", product);
  unique(
    animals.map((row) => row.id),
    expected + ".animals",
  );
  unique(
    products.map((row) => row.id),
    expected + ".products",
  );
  const packs = new Set(["V", ...contentPacks.map((pack) => pack.id)]);
  const animalById = new Map(animals.map((animal) => [animal.id, animal]));
  const productById = new Map(products.map((product) => [product.id, product]));
  const dependencies = (ids: readonly string[]) => {
    if (ids.some((id) => !packs.has(id))) {
      invalid(expected + ".dependency");
    }
  };
  for (const animal of animals) {
    dependencies([
      animal.contentPack,
      ...animal.requires,
      ...animal.produce.flatMap((row) => row.requires),
    ]);
    for (const row of animal.produce) {
      if (!productById.get(row.productId)?.animalIds.includes(animal.id)) {
        invalid(expected + ".animal-product-reference");
      }
    }
  }
  for (const product of products) {
    dependencies([
      product.contentPack,
      ...product.requires,
      ...product.artisan.flatMap((row) => [
        ...row.requires,
        ...row.dependencyAlternatives.flat(),
      ]),
    ]);
    for (const id of product.animalIds) {
      if (
        !animalById.get(id)?.produce.some((row) => row.productId === product.id)
      ) {
        invalid(expected + ".product-animal-reference");
      }
    }
    verifyEventCases(product, expected + "." + product.id);
  }
  return {
    profile: expected,
    provenance: {
      sourceId: identity(provenance.sourceId, expected),
      gameVersion: identity(provenance.gameVersion, expected),
    },
    contentPacks,
    animals,
    products,
  };
}
export function parseMobileAnimalData(value: unknown): MobileAnimalData {
  const row = object(value, "data");
  if (Object.keys(row).length !== 1) {
    invalid("data");
  }
  const profiles = object(row.profiles, "profiles");
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
