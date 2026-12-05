import type { ProfessionSelections } from "../professions/catalogue";
import type {
  CookingAttribute,
  CookingBuff,
  CookingChannel,
  CookingIngredient,
  CookingItem,
  CookingKind,
  CookingLink,
  CookingProfile,
  CookingRecipe,
  CookingSlot,
  CookingVariant,
  MobileCookingData,
} from "./catalogue-data";

export * from "./catalogue-data";

export interface CookingQuery {
  readonly search: string;
  readonly kind: "all" | CookingKind;
  readonly contentPack: string;
  readonly attributeId: string;
  readonly buffMode: "all" | "with" | "without";
  readonly ingredientId: string | null;
  readonly sort: "price-desc" | "energy-desc" | "health-desc";
}
export interface CookingIngredientUse {
  readonly item: CookingItem;
  readonly recipe: CookingRecipe;
  readonly slots: readonly CookingSlot[];
  readonly seasoning: boolean;
  readonly variantIds: readonly string[];
}
export const defaultsCookingQuery: CookingQuery = Object.freeze({
  search: "",
  kind: "all",
  contentPack: "all",
  attributeId: "all",
  buffMode: "all",
  ingredientId: null,
  sort: "price-desc",
});
const qiSeasoning = "(O)917";

function scope(data: MobileCookingData, selectedMods: readonly string[]) {
  const packs = new Set(
    data.profiles.modded.contentPacks.map((pack) => pack.id),
  );
  const allowed = new Set([
    "V",
    ...selectedMods.filter((pack) => packs.has(pack)),
  ]);
  return {
    profile: data.profiles[allowed.size > 1 ? "modded" : "vanilla"],
    allowed,
    visible: (requires: readonly string[]) =>
      requires.every((pack) => allowed.has(pack)),
  };
}
function itemIsVisible(
  item: CookingItem,
  visibility: ReturnType<typeof scope>,
) {
  return (
    visibility.allowed.has(item.contentPack) &&
    item.variants.some((variant) => visibility.visible(variant.requires))
  );
}
export function countCookingItems(
  data: MobileCookingData,
  selectedMods: readonly string[],
) {
  const visibility = scope(data, selectedMods);
  return visibility.profile.items.filter((item) =>
    itemIsVisible(item, visibility),
  ).length;
}

const recentProjection = new WeakMap<
  MobileCookingData,
  { readonly key: string; readonly profile: CookingProfile }
>();

export function selectCookingProfile(
  data: MobileCookingData,
  selectedMods: readonly string[],
  susan = false,
): CookingProfile {
  const visibility = scope(data, selectedMods);
  const { profile, allowed, visible } = visibility;
  const susanActive = susan && allowed.has("SVE");
  const key = JSON.stringify([[...allowed].sort(), susanActive]);
  const recent = recentProjection.get(data);
  if (recent?.key === key) {
    return recent.profile;
  }
  const visibleItems = profile.items.filter((item) =>
    itemIsVisible(item, visibility),
  );
  const visibleItemIds = new Set(visibleItems.map((item) => item.id));
  const visibleIngredients = profile.ingredients.filter((entry) =>
    allowed.has(entry.contentPack),
  );
  const visibleIngredientIds = new Set(
    visibleIngredients.map((entry) => entry.id),
  );
  const link = (target: CookingLink | null) =>
    target &&
    visible(target.requires) &&
    (target.kind !== "cooking" || visibleItemIds.has(target.id))
      ? target
      : null;
  const channels = (
    entries: readonly CookingChannel[],
    acceptsVariant?: (id: string) => boolean,
  ) =>
    entries
      .filter(
        (entry) =>
          visible(entry.requires) &&
          (!acceptsVariant ||
            !entry.variantIds.length ||
            entry.variantIds.some(acceptsVariant)),
      )
      .map((entry) => ({
        ...entry,
        variantIds: acceptsVariant
          ? entry.variantIds.filter(acceptsVariant)
          : entry.variantIds,
        cost:
          susanActive && entry.cost?.susanAmount != null
            ? { ...entry.cost, amount: entry.cost.susanAmount }
            : entry.cost,
        link: link(entry.link),
      }));
  const items = visibleItems.map((item) => {
    const variants = item.variants
      .filter((variant) => visible(variant.requires))
      .map((variant) =>
        susanActive && variant.susan
          ? {
              ...variant,
              ...variant.susan,
              price: variant.susan.salePrices.none["0"],
            }
          : variant,
      );
    const ids = new Set(variants.map((variant) => variant.id));
    const acceptsVariant = (id: string) => ids.has(id);
    const recipes = item.recipes
      .filter(
        (recipe) =>
          visible(recipe.requires) &&
          (!recipe.variantIds.length ||
            recipe.variantIds.some(acceptsVariant)) &&
          recipe.slots.every((slot) =>
            slot.requiredItemId !== null
              ? visibleIngredientIds.has(slot.requiredItemId)
              : !slot.candidates.length ||
                slot.candidates.some((id) => visibleIngredientIds.has(id)),
          ),
      )
      .map((recipe) => ({
        ...recipe,
        variantIds: recipe.variantIds.filter(acceptsVariant),
        slots: recipe.slots.map((slot) => ({
          ...slot,
          candidates: slot.candidates.filter((id) =>
            visibleIngredientIds.has(id),
          ),
        })),
        unlocks: channels(recipe.unlocks, acceptsVariant),
      }));
    return {
      ...item,
      variants,
      recipes,
      acquisition: channels(item.acquisition, acceptsVariant),
    };
  });
  const projected = {
    ...profile,
    contentPacks: profile.contentPacks.filter((pack) => allowed.has(pack.id)),
    items,
    ingredients: visibleIngredients.map((entry) => ({
      ...entry,
      sources: channels(entry.sources),
      link: link(entry.link),
    })),
  };
  // Reuse the current read-only scope across the catalogue, dish and ingredient pages.
  recentProjection.set(data, { key, profile: projected });
  return projected;
}

export function defaultCookingVariant(item: CookingItem): CookingVariant {
  const candidate =
    item.variants.find(
      (variant) => variant.qualityId === 0 && variant.preservedItemId === null,
    ) ??
    item.variants.find((variant) => variant.qualityId === 0) ??
    item.variants[0];
  if (!candidate) {
    throw new Error("当前料理没有已收录的变体");
  }
  return candidate;
}
export function cookingSalePrice(
  variant: CookingVariant,
  professions?: ProfessionSelections,
): number | null {
  const farming = professions?.farming;
  const mode =
    farming?.level5 === "0"
      ? "rancher"
      : farming?.level5 === "1"
        ? farming.level10 === "4"
          ? "artisan"
          : "nonartisan"
        : "none";
  const tapper =
    professions?.foraging.level5 === "12" &&
    professions.foraging.level10 === "15";
  return variant.salePrices[mode][tapper ? "1" : "0"];
}
export function cookingPriceRange(
  item: CookingItem,
  professions?: ProfessionSelections,
): readonly [number, number] | null {
  const values = item.variants
    .map((variant) => cookingSalePrice(variant, professions))
    .filter((value): value is number => value !== null);
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
}

const activeBuffs = new WeakMap<CookingVariant, readonly CookingBuff[]>();
export function cookingActiveBuffs(
  variant: CookingVariant,
): readonly CookingBuff[] {
  const cached = activeBuffs.get(variant);
  if (cached) {
    return cached;
  }
  // Single-item consumption applies buffs in native order and replaces equal buff IDs.
  const current = new Map<string, CookingBuff>();
  for (const buff of variant.buffs) {
    if (buff.duration.kind === "none") {
      continue;
    }
    current.delete(buff.id);
    current.set(buff.id, buff);
  }
  const effects = [...current.values()];
  activeBuffs.set(variant, effects);
  return effects;
}
export function cookingAttributes(
  profile: CookingProfile,
): readonly CookingAttribute[] {
  return [
    ...profile.attributes,
    { id: "regenHealth", label: "生命再生", unit: "health/s" },
    { id: "regenEnergy", label: "能量再生", unit: "energy/s" },
  ];
}
function attributeValue(buff: CookingBuff, id: string): number {
  if (id === "regenHealth") {
    return buff.regen.healthPerSecond;
  }
  if (id === "regenEnergy") {
    return buff.regen.energyPerSecond;
  }
  return Object.hasOwn(buff.attributes, id) ? (buff.attributes[id] ?? 0) : 0;
}
function matchesEffects(
  variant: CookingVariant,
  { attributeId, buffMode }: Pick<CookingQuery, "attributeId" | "buffMode">,
): boolean {
  if (attributeId === "all" && buffMode === "all") {
    return true;
  }
  const buffs = cookingActiveBuffs(variant);
  if (buffMode === "with" && !buffs.length) {
    return false;
  }
  if (buffMode === "without" && buffs.length) {
    return false;
  }
  return (
    attributeId === "all" ||
    buffs.reduce(
      (value, buff) => value + attributeValue(buff, attributeId),
      0,
    ) !== 0
  );
}
interface CatalogueIndex {
  readonly items: ReadonlyMap<string, CookingItem>;
  readonly ingredients: ReadonlyMap<string, CookingIngredient>;
  uses?: Map<string, CookingIngredientUse[]>;
}
const indices = new WeakMap<CookingProfile, CatalogueIndex>();
function index(profile: CookingProfile): CatalogueIndex {
  let current = indices.get(profile);
  if (!current) {
    current = {
      items: new Map(profile.items.map((item) => [item.id, item])),
      ingredients: new Map(
        profile.ingredients.map((entry) => [entry.id, entry]),
      ),
    };
    indices.set(profile, current);
  }
  return current;
}
export function getCookingItem(
  profile: CookingProfile,
  id: string,
): CookingItem | undefined {
  return index(profile).items.get(id);
}
export function getCookingIngredient(
  profile: CookingProfile,
  id: string,
): CookingIngredient | undefined {
  return index(profile).ingredients.get(id);
}
function collectUseIndex(
  profile: CookingProfile,
): Map<string, CookingIngredientUse[]> {
  const uses = new Map<string, CookingIngredientUse[]>();
  for (const item of profile.items) {
    for (const recipe of item.recipes) {
      const outputIds = new Set(recipe.variantIds);
      const variants = item.variants.filter((variant) =>
        outputIds.has(variant.id),
      );
      const flavorIds = new Map<string, string[]>();
      const unflavoredIds: string[] = [];
      for (const variant of variants) {
        const preserve = variant.preservedItemId;
        if (preserve === null) {
          unflavoredIds.push(variant.id);
        } else {
          const ids = flavorIds.get(preserve) ?? [];
          ids.push(variant.id);
          flavorIds.set(preserve, ids);
        }
      }
      const ingredients = new Map<string, CookingSlot[]>();
      for (const slot of recipe.slots) {
        for (const id of slot.requiredItemId === null
          ? slot.candidates
          : [slot.requiredItemId]) {
          const slots = ingredients.get(id) ?? [];
          slots.push(slot);
          ingredients.set(id, slots);
        }
      }
      const seasoningIds =
        recipe.kind === "cooking"
          ? variants
              .filter((variant) => variant.seasoning)
              .map((variant) => variant.id)
          : [];
      if (seasoningIds.length && !ingredients.has(qiSeasoning)) {
        ingredients.set(qiSeasoning, []);
      }
      for (const [id, slots] of ingredients) {
        const seasoning = id === qiSeasoning && !slots.length;
        const solelyFlavorSlot =
          slots.length > 0 &&
          slots.every((slot) => slot.id === recipe.flavorSlotId);
        const applicableVariants = solelyFlavorSlot
          ? [...unflavoredIds, ...(flavorIds.get(id) ?? [])]
          : recipe.variantIds;
        const row = {
          item,
          recipe,
          slots,
          seasoning,
          variantIds: seasoning ? seasoningIds : applicableVariants,
        };
        const rows = uses.get(id) ?? [];
        rows.push(row);
        uses.set(id, rows);
      }
    }
  }
  return uses;
}
export function recipesUsingIngredient(
  profile: CookingProfile,
  ingredientId: string,
): readonly CookingIngredientUse[] {
  const current = index(profile);
  current.uses ??= collectUseIndex(profile);
  return current.uses.get(ingredientId) ?? [];
}
function byName(
  a: { name: string; id: string },
  b: { name: string; id: string },
) {
  return a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id);
}
function searchable(value: string): string {
  return value.trim().toLocaleLowerCase("zh-CN");
}
export function queryCookingIngredients(
  profile: CookingProfile,
  search: string,
): CookingIngredient[] {
  const current = index(profile);
  current.uses ??= collectUseIndex(profile);
  const needle = searchable(search);
  return profile.ingredients
    .filter(
      (ingredient) =>
        current.uses?.has(ingredient.id) &&
        (!needle ||
          searchable(
            [ingredient.name, ingredient.en, ingredient.id].join(" "),
          ).includes(needle)),
    )
    .sort(byName);
}

export function cookingCatalogueRank(
  item: CookingItem,
  sort: CookingQuery["sort"],
  professions?: ProfessionSelections,
) {
  if (sort === "price-desc") {
    return cookingPriceRange(item, professions)?.[1] ?? null;
  }
  const field = sort === "energy-desc" ? "energy" : "health";
  const results = item.variants
    .map((variant) => variant[field])
    .filter((rating): rating is number => rating !== null);
  return results.length ? Math.max(...results) : null;
}
export function queryCooking(
  profile: CookingProfile,
  query: CookingQuery,
  pinnedIds: readonly string[] = [],
  professions?: ProfessionSelections,
) {
  const needle = searchable(query.search);
  const pinned = new Set(pinnedIds);
  const ingredientUses = query.ingredientId
    ? recipesUsingIngredient(profile, query.ingredientId)
    : null;
  const ingredientVariants = new Map<string, Set<string>>();
  for (const use of ingredientUses ?? []) {
    const variants = ingredientVariants.get(use.item.id) ?? new Set<string>();
    for (const id of use.variantIds) {
      variants.add(id);
    }
    ingredientVariants.set(use.item.id, variants);
  }
  const results = profile.items.flatMap((item) => {
    if (
      (query.kind !== "all" && query.kind !== item.kindId) ||
      (query.contentPack !== "all" && query.contentPack !== item.contentPack) ||
      (ingredientUses !== null && !ingredientVariants.has(item.id))
    ) {
      return [];
    }
    const applicable = ingredientVariants.get(item.id);
    const variants = item.variants.filter(
      (variant) =>
        (!applicable?.size || applicable.has(variant.id)) &&
        matchesEffects(variant, query),
    );
    if (!variants.length) {
      return [];
    }
    if (needle) {
      const itemText = searchable(
        [item.id, item.name, item.en, item.description].join(" "),
      );
      if (
        !itemText.includes(needle) &&
        !variants.some((variant) =>
          searchable(
            [variant.id, variant.name, variant.label].join(" "),
          ).includes(needle),
        ) &&
        !item.recipes.some((recipe) =>
          recipe.slots.some(
            (slot) =>
              searchable(slot.label).includes(needle) ||
              slot.candidates.some((id) => {
                const ingredient = getCookingIngredient(profile, id);
                return (
                  ingredient &&
                  searchable(
                    [id, ingredient.name, ingredient.en].join(" "),
                  ).includes(needle)
                );
              }),
          ),
        )
      ) {
        return [];
      }
    }
    const result =
      variants.length === item.variants.length ? item : { ...item, variants };
    return [
      {
        item: result,
        rank: cookingCatalogueRank(result, query.sort, professions),
      },
    ];
  });
  results.sort((a, b) => {
    if (a.rank === null) {
      return Number(b.rank !== null) || byName(a.item, b.item);
    }
    if (b.rank === null) {
      return -1;
    }
    return b.rank - a.rank || byName(a.item, b.item);
  });
  return {
    pinned: results
      .filter(({ item }) => pinned.has(item.id))
      .map(({ item }) => item),
    others: results
      .filter(({ item }) => !pinned.has(item.id))
      .map(({ item }) => item),
    total: results.length,
  };
}
