"use strict";

const assert = require("node:assert/strict");
const Cell = require("../../../helpers/item-detail-cell-oracle.cjs");

module.exports = ({ itemResult, query, truth }) => {
  async function itemFacts(page, i) {
    const data = truth[i.profile].cooking;
    const checked = [];
    for (const id of ["(O)194", "(O)395", "(O)167"]) {
      const item = data.items.find((row) => row.id === id);
      assert(item, "Same-batch culinary evidence");
      const result = itemResult(
        await query(page, {
          id,
        }),
        id,
      );
      const encoded = JSON.stringify(result);
      assert(encoded.includes(item.name));
      assert(
        encoded.includes(item.description),
        "Independent description retained",
      );
      const playerText = Cell.resultText(result);
      assert(
        !/\bnumber\b|毫秒/.test(playerText),
        "Player facts use readable duration and units rather than implementation tokens",
      );
      const variant =
        item.variants.find((row) => row.qualityId === "0") || item.variants[0];
      assert(
        result.variants.some((row) => row.id === variant.id),
        "All valid quality/flavor candidates retained",
      );
      const consumption = result.sections.find((section) =>
        section.id.endsWith("cooking-consumption"),
      );
      assert(
        consumption,
        "Culinary effects are retained regardless of originating module",
      );
      assert.equal(
        String(consumption.rows.values.find((row) => row[0] === "普通")[3]),
        String(variant.price),
      );
      const sources = [];
      for (const sourceId of item.acquisitionIds) {
        const source = data.acquisition.find((row) => row.id === sourceId);
        if (!source.variantIds.includes(variant.id)) {
          continue;
        }
        if (source.kind === "recipe-shop") {
          const unlock = data.unlocks.find((row) =>
            row.acquisitionIds.includes(source.id),
          );
          assert(unlock);
          assert(
            result.sections.some((section) =>
              section.id.endsWith("cooking-recipe:" + unlock.recipeId),
            ),
            "A recipe offer remains a learning source",
          );
        } else if (source.kind === "shop") {
          assert(
            (result.acquisitions || []).some(
              (row) =>
                (row.identities || []).some(
                  (identity) =>
                    identity.kind === "shop" &&
                    identity.shopId === source.shopId &&
                    identity.offerId === source.offerId,
                ) ||
                row.id === JSON.stringify(["shop-acquisition", id, source.id]),
            ),
            "Native shop offer remains in the common acquisition table: " +
              source.id,
          );
        } else {
          assert(
            result.sections.some((section) =>
              section.id.endsWith("cooking-acquisition:" + sourceId),
            ),
            "Applicable production/reward source retained: " + sourceId,
          );
        }
        sources.push({
          id: source.id,
          kind: source.kind,
        });
      }
      for (const recipeId of item.recipeIds) {
        const recipe = data.recipes.find((row) => row.id === recipeId);
        if (recipe.variantIds.includes(variant.id)) {
          assert(
            result.sections.some((section) =>
              section.id.endsWith("cooking-recipe:" + recipeId),
            ),
            "Existing recipe retained: " + recipeId,
          );
        }
      }
      checked.push({
        id,
        sectionIds: result.sections.map((row) => row.id),
        variants: result.variants.length,
        sources,
      });
    }
    const flavors = [];
    for (const item of data.items
      .filter((item) =>
        item.variants.some((variant) => variant.preservedItemId),
      )
      .slice(0, 3)) {
      const variant = item.variants.find((variant) => variant.preservedItemId);
      const reference = {
        id: item.id,
        quality: Number(variant.qualityId),
        preserve: variant.preservedItemId,
      };
      const result = itemResult(await query(page, reference), item.id);
      assert.equal(
        result.selectedVariantId,
        variant.id,
        "Explicit flavor and quality cannot silently select a different variant",
      );
      flavors.push(reference);
    }
    assert.equal(
      (
        await query(page, {
          id: "(O)__unknown_entity__",
        })
      ).status,
      "unavailable",
    );
    return {
      checked,
      flavors,
      unknownUnavailable: true,
    };
  }

  return { itemFacts };
};
