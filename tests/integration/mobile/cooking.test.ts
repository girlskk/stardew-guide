import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cookingPriceRange,
  defaultsCookingQuery,
  getCookingIngredient,
  getCookingItem,
  parseMobileCookingData,
  queryCooking,
  queryCookingIngredients,
  recipesUsingIngredient,
  selectCookingProfile,
} from "../../../web/core/domains/meals/catalogue";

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
