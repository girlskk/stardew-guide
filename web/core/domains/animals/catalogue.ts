import { effectiveArtisanEvents } from "../artisan/catalogue";
import type { ArtisanEvents } from "../artisan/contracts";
import type {
  Animal,
  AnimalProduct,
  AnimalProductConditions,
  AnimalProductQuery,
  AnimalProductValue,
  AnimalQuery,
  AnimalValues,
  MobileAnimalProfile,
} from "./contracts";

export const defaultsAnimalQuery: AnimalQuery = {
  search: "",
  contentPack: "all",
  sort: "name",
};
export const defaultsAnimalProductQuery: AnimalProductQuery = {
  search: "",
  contentPack: "all",
  sort: "name",
};
function queryFields(value: unknown) {
  const row =
    value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    search: typeof row.search === "string" ? row.search : "",
    contentPack:
      typeof row.contentPack === "string" && row.contentPack
        ? row.contentPack
        : "all",
    sort: row.sort,
  };
}
export function normalizeAnimalQuery(value: unknown): AnimalQuery {
  const row = queryFields(value);
  return {
    ...row,
    sort:
      row.sort === "purchase-asc" || row.sort === "maturity-asc"
        ? row.sort
        : "name",
  };
}
export function normalizeAnimalProductQuery(
  value: unknown,
): AnimalProductQuery {
  const row = queryFields(value);
  return {
    ...row,
    sort:
      row.sort === "price-asc" || row.sort === "price-desc" ? row.sort : "name",
  };
}
export function animalEntityId(id: string): string {
  return JSON.stringify(["animal", id]);
}
export function isAnimalIdentity(value: string): boolean {
  try {
    const row: unknown = JSON.parse(value);
    return (
      Array.isArray(row) &&
      row.length === 2 &&
      row[0] === "animal" &&
      typeof row[1] === "string" &&
      row[1].length > 0 &&
      row[1].trim() === row[1] &&
      !/[\u0000-\u001f]/.test(row[1]) &&
      !row[1].startsWith("(") &&
      animalEntityId(row[1]) === value
    );
  } catch {
    return false;
  }
}
export function getAnimal(
  profile: MobileAnimalProfile,
  id: string,
): Animal | undefined {
  return profile.animals.find((animal) => animal.id === id);
}
export function getAnimalProduct(
  profile: MobileAnimalProfile,
  id: string,
): AnimalProduct | undefined {
  return profile.products.find((product) => product.id === id);
}
export function selectAnimalProductValue(
  product: AnimalProduct,
  conditions: AnimalProductConditions,
): AnimalProductValue {
  if (!product.eventCases.length) return product;
  const events = effectiveArtisanEvents({ ...conditions, rivera: false });
  const matches = product.eventCases.filter((row) =>
    (Object.keys(row.when) as (keyof ArtisanEvents)[]).every(
      (key) => row.when[key] === events[key],
    ),
  );
  const match = matches[0];
  if (matches.length !== 1 || match === undefined)
    throw new Error("畜产品事件资料未覆盖当前合法条件");
  return match;
}
export function selectAnimalProductPrices(
  product: AnimalProduct,
  conditions: AnimalProductConditions,
): AnimalValues {
  return animalProductPrices(
    selectAnimalProductValue(product, conditions),
    conditions,
  );
}
function animalProductPrices(
  value: AnimalProductValue,
  conditions: AnimalProductConditions,
): AnimalValues {
  const farming = conditions.professions.farming;
  const profession =
    farming.level5 === "0"
      ? "rancher"
      : farming.level5 === "1"
        ? farming.level10 === "4"
          ? "artisan"
          : "tiller"
        : "none";
  const mode = conditions.bearKnowledge
    ? (`${profession}Bear` as const)
    : profession;
  return (conditions.artifactBook ? value.artifactPrices : value.prices)[mode];
}
export function queryAnimals(
  profile: MobileAnimalProfile,
  query: AnimalQuery,
  pinnedIds: readonly string[],
) {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows = profile.animals.filter(
    (animal) =>
      (query.contentPack === "all" ||
        query.contentPack === animal.contentPack) &&
      (!needle ||
        [animal.id, animal.name, animal.en ?? ""].some((value) =>
          value.toLocaleLowerCase("zh-CN").includes(needle),
        )),
  );
  rows.sort((left, right) => {
    const numeric =
      query.sort === "maturity-asc"
        ? left.matureDays - right.matureDays
        : query.sort === "purchase-asc"
          ? left.purchasePriceG === null
            ? right.purchasePriceG === null
              ? 0
              : 1
            : right.purchasePriceG === null
              ? -1
              : left.purchasePriceG - right.purchasePriceG
          : 0;
    return (
      numeric ||
      left.name.localeCompare(right.name, "zh-CN") ||
      left.id.localeCompare(right.id)
    );
  });
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((animal) => pins.has(animalEntityId(animal.id))),
    others: rows.filter((animal) => !pins.has(animalEntityId(animal.id))),
    total: rows.length,
  };
}
export interface AnimalProductListEntry {
  readonly product: AnimalProduct;
  readonly value: AnimalProductValue;
  readonly prices: AnimalValues;
}
export function queryAnimalProducts(
  profile: MobileAnimalProfile,
  query: AnimalProductQuery,
  conditions: AnimalProductConditions,
  pinnedIds: readonly string[],
) {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows: AnimalProductListEntry[] = profile.products
    .filter(
      (product) =>
        query.contentPack === "all" ||
        query.contentPack === product.contentPack,
    )
    .map((product) => {
      const value = selectAnimalProductValue(product, conditions);
      return { product, value, prices: animalProductPrices(value, conditions) };
    })
    .filter(
      ({ product, value }) =>
        !needle ||
        [product.id, product.en ?? "", product.name, value.name].some((label) =>
          label.toLocaleLowerCase("zh-CN").includes(needle),
        ),
    );
  rows.sort(
    (left, right) =>
      (query.sort === "price-desc"
        ? right.prices[0] - left.prices[0]
        : query.sort === "price-asc"
          ? left.prices[0] - right.prices[0]
          : 0) ||
      left.value.name.localeCompare(right.value.name, "zh-CN") ||
      left.product.id.localeCompare(right.product.id),
  );
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter(({ product }) => pins.has(product.id)),
    others: rows.filter(({ product }) => !pins.has(product.id)),
    total: rows.length,
  };
}
