import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cookingActiveBuffs,
  cookingPriceRange,
  cookingSalePrice,
  countCookingItems,
  defaultCookingVariant,
  defaultsCookingQuery,
  getCookingIngredient,
  getCookingItem,
  parseMobileCookingData,
  queryCooking,
  queryCookingIngredients,
  recipesUsingIngredient,
  selectCookingProfile,
  type CookingQuery,
  type CookingVariant,
} from "../../web/core/domains/meals/catalogue";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";

const raw = JSON.parse(
  readFileSync(".build/mobile/inputs/current/data/cooking.json", "utf8"),
);
const data = parseMobileCookingData(raw);
const vanilla = selectCookingProfile(data, []);
const full = selectCookingProfile(
  data,
  data.profiles.modded.contentPacks.map((pack) => pack.id),
);

test("cooking catalogue retains native item IDs, real variants and virtual query state", () => {
  assert.equal(full.items.length, data.profiles.modded.items.length);
  const egg = getCookingItem(vanilla, "(O)194")!;
  assert.equal(egg.name, "煎鸡蛋");
  assert.deepEqual(
    egg.variants.map((variant) => [
      variant.qualityId,
      variant.energy,
      variant.health,
      variant.seasoning,
    ]),
    [
      [0, 50, 22, false],
      [2, 90, 40, true],
    ],
  );
  const recipe = egg.recipes.find((row) => row.id === "Fried Egg")!;
  assert.equal(recipe.outputCount, 1);
  assert.equal(recipe.slots[0]!.count, 1);
  assert.equal(recipe.slots[0]!.requiredItemId, null);
  assert(recipe.slots[0]!.candidates.includes("(O)176"));
  assert.deepEqual(cookingPriceRange(egg), [35, 52]);
  const searched = queryCooking(
    vanilla,
    { ...defaultsCookingQuery, search: "(O)194", kind: "food" },
    ["(O)194", "(O)194"],
  );
  assert.deepEqual(
    searched.pinned.map((item) => item.id),
    ["(O)194"],
  );
  assert.equal(searched.total, searched.pinned.length + searched.others.length);
});

test("cooking catalogue sorts by the highest applicable sale, energy and health values", () => {
  assert.equal(defaultsCookingQuery.sort, "price-desc");
  const ranks: readonly (readonly [
    CookingQuery["sort"],
    (variant: CookingVariant) => number | null,
  ])[] = [
    ["price-desc", (variant) => cookingSalePrice(variant)],
    ["energy-desc", (variant) => variant.energy],
    ["health-desc", (variant) => variant.health],
  ];
  for (const [sort, metric] of ranks) {
    const results = queryCooking(full, { ...defaultsCookingQuery, sort });
    const values = results.others.map(({ variants }) => {
      const known = variants.map(metric).filter((value) => value !== null);
      return known.length ? Math.max(...known) : Number.NEGATIVE_INFINITY;
    });
    assert.equal(results.total, full.items.length);
    assert.ok(Number.isFinite(values[0]));
    assert.deepEqual(
      values,
      [...values].sort((a, b) => b - a),
    );
  }
});

test("reverse ingredient use distinguishes native candidate slots from conditional seasoning", () => {
  const uses = recipesUsingIngredient(vanilla, "(O)176");
  const eggRecipe = uses.find((entry) => entry.recipe.id === "Fried Egg")!;
  assert.equal(eggRecipe.seasoning, false);
  assert.equal(eggRecipe.slots[0]!.count, 1);
  const qi = recipesUsingIngredient(vanilla, "(O)917").find(
    (entry) => entry.item.id === "(O)194",
  )!;
  assert(qi.seasoning && qi.slots.length === 0);
  assert.deepEqual(qi.variantIds, ["(O)194|quality:2"]);
  assert(
    queryCookingIngredients(vanilla, "917").some(
      (ingredient) => ingredient.id === "(O)917",
    ),
  );
  assert(
    getCookingIngredient(vanilla, "(O)176")!.sources.some(
      (channel) => channel.kind === "animal",
    ),
  );
  const seasoningOnly = queryCooking(vanilla, {
    ...defaultsCookingQuery,
    ingredientId: "(O)917",
  });
  assert.deepEqual(
    seasoningOnly.others
      .find((row) => row.id === "(O)194")!
      .variants.map((variant) => variant.qualityId),
    [2],
  );
});

test("cooking effects and prices use selected world facts and legal profession multipliers", () => {
  const sve = selectCookingProfile(data, ["SVE"]);
  const susan = selectCookingProfile(data, ["SVE"], true);
  const ale = getCookingItem(sve, "(O)303")!;
  const aleSusan = getCookingItem(susan, "(O)303")!;
  assert.equal(cookingSalePrice(defaultCookingVariant(ale)), 300);
  assert.equal(cookingSalePrice(defaultCookingVariant(aleSusan)), 450);
  assert.equal(
    cookingSalePrice(
      defaultCookingVariant(aleSusan),
      normalizeProfessions({
        farming: { level5: "1", level10: "4" },
      }),
    ),
    630,
  );
  assert.equal(
    cookingSalePrice(
      defaultCookingVariant(
        getCookingItem(selectCookingProfile(data, ["AM"], true), "(O)303")!,
      ),
    ),
    300,
  );
  const spicyEel = getCookingItem(vanilla, "(O)226")!;
  assert(
    cookingActiveBuffs(defaultCookingVariant(spicyEel)).some(
      (effect) => effect.attributes.LuckLevel === 1,
    ),
  );
  assert(
    queryCooking(vanilla, {
      ...defaultsCookingQuery,
      attributeId: "LuckLevel",
      buffMode: "with",
    }).others.some((item) => item.id === "(O)226"),
  );
  assert(
    !queryCooking(vanilla, {
      ...defaultsCookingQuery,
      attributeId: "LuckLevel",
      buffMode: "without",
    }).total,
  );
  assert(
    defaultCookingVariant(getCookingItem(vanilla, "(O)773")!).actions.some(
      (action) =>
        action.kind === "restore-full" && action.resource === "health",
    ),
  );
});

test("home totals and reverse use follow the same exact Mod scope as the catalogue", () => {
  const selections = [
    [],
    ["NOT_A_MOD"],
    ["SVE"],
    ["AM"],
    ["RSV"],
    ["SVE", "AM", "SVE"],
  ];
  for (const selected of selections) {
    const projected = selectCookingProfile(data, selected, true);
    assert.equal(countCookingItems(data, selected), projected.items.length);
    for (const kind of projected.contentPacks) {
      assert(kind.id === "V" || selected.includes(kind.id));
    }
    for (const item of projected.items) {
      assert.equal(
        item.variants.every((variant) =>
          variant.requires.every(
            (pack) => pack === "V" || selected.includes(pack),
          ),
        ),
        true,
      );
    }
    for (const use of recipesUsingIngredient(projected, "(O)176")) {
      assert.equal(getCookingItem(projected, use.item.id), use.item);
    }
  }
});

test("cooking payload rejects unknown fields, missing edges and impossible effects", () => {
  assert.throws(
    () => parseMobileCookingData({ ...raw, obsolete: true }),
    /料理资料合同不合法/,
  );
  const before = data.profiles.vanilla;
  const variantItem = before.items.findIndex(
    (item) => item.variants[0]?.buffs.length,
  );
  const invalid = structuredClone(raw);
  invalid.profiles.vanilla.items[
    variantItem
  ].variants[0].buffs[0].duration.milliseconds = -10;
  assert.throws(() => parseMobileCookingData(invalid), /duration.milliseconds/);
  const wrongRef = structuredClone(raw);
  const egg = wrongRef.profiles.vanilla.items.find(
    (item: { id: string }) => item.id === "(O)194",
  );
  egg.recipes[0].slots[0].candidates.push("(O)native-id-not-in-this-profile");
  assert.throws(() => parseMobileCookingData(wrongRef), /recipes.slots/);
});
