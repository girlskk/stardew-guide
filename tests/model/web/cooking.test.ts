import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cookingActiveBuffs,
  cookingSalePrice,
  countCookingItems,
  defaultCookingVariant,
  defaultsCookingQuery,
  getCookingItem,
  parseMobileCookingData,
  queryCooking,
  recipesUsingIngredient,
  selectCookingProfile,
  type CookingQuery,
  type CookingVariant,
} from "../../../web/core/domains/meals/catalogue";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";

const raw = JSON.parse(
  readFileSync(".build/mobile/inputs/current/data/cooking.json", "utf8"),
);

const data = parseMobileCookingData(raw);

const vanilla = selectCookingProfile(data, []);

const full = selectCookingProfile(
  data,
  data.profiles.modded.contentPacks.map((pack) => pack.id),
);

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
