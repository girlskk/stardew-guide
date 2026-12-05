"use strict";
const assert = require("node:assert/strict");
const Item = require("./item-detail-browser.cjs");
const Cell = require("./item-detail-cell-oracle.cjs");
const recipeSection = (frame, id) =>
  Item.section(frame, "cooking:cooking-recipe:" + id);
async function directRecipeIngredient(frame, recipeId, index) {
  const recipe = recipeSection(frame, recipeId);
  await recipe.waitFor({ state: "visible" });
  assert.equal(await recipe.count(), 1, "One exact native recipe section");
  assert.equal(
    await recipe.locator("details,summary").count(),
    0,
    "Complete ingredients are directly available",
  );
  const row = recipe.locator("tbody tr").nth(index);
  assert(await row.isVisible());
  assert(
    (await row.textContent()).length,
    "Each native requirement remains directly readable, including category-only requirements",
  );
  return row;
}
async function ingredientLink(frame, recipeId, itemId) {
  const link = recipeSection(frame, recipeId)
    .locator(
      "[data-item-link-kind=item][data-item-link-id=" +
        JSON.stringify(itemId) +
        "]",
    )
    .first();
  await link.waitFor({ state: "visible" });
  return link;
}
async function assertIngredientSources(
  frame,
  itemId,
  reference = { id: itemId },
) {
  await Item.ready(frame, itemId);
  const variantId = await Item.modal(frame).getAttribute("data-variant-id");
  const queryReference = variantId ? { ...reference, variantId } : reference;
  const result = await Item.page(frame).evaluate(
    (reference) => GuideItemDetailService.query(reference),
    queryReference,
  );
  assert.equal(result.status, "ready");
  assert.equal(result.item.id, itemId);
  const selected = result.variants.find(
    (variant) => variant.id === result.selectedVariantId,
  );
  const sourceReference = {
    ...queryReference,
    ...(selected
      ? { quality: selected.quality, preserve: selected.preserve }
      : {}),
  };
  const expected = await frame.evaluate(
    ({ itemId, reference }) => {
      const current = window.GuidePage.current();
      const app = window.GuidePage.application();
      const raw = app.ingredientSources(
        itemId,
        current.preferences,
        current.conditions,
      );
      if (!raw) {
        return null;
      }
      const cooked = !!app.item(
        itemId,
        null,
        current.preferences,
        current.conditions,
      );
      const preserve = reference.preserve ?? null;
      const sources = raw.sources.filter(
        (source) =>
          !["fish", "planting"].includes(source.kind) &&
          (!cooked ||
            !["recipe", "shop", "machine", "crafting", "reward"].includes(
              source.kind,
            )) &&
          (source.kind !== "shop" ||
            (source.itemVariant && source.itemVariant.preserve === preserve)) &&
          (source.kind !== "machine" ||
            source.outputVariants === null ||
            source.outputVariants.some((value) => value.preserve === preserve)),
      );
      return {
        ...raw,
        sources,
        rawSourceCount: raw.sources.length,
        retiredFishSourceIds: raw.sources
          .filter((source) => source.kind === "fish")
          .map((source) => source.id),
        retiredPlantSourceIds: raw.sources
          .filter((source) => source.kind === "planting")
          .map((source) => source.id),
      };
    },
    { itemId, reference: sourceReference },
  );
  assert(
    expected,
    "A current native ingredient has its public source snapshot",
  );
  const number = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
  const format = (value) =>
    Cell.cellText(value, (raw) =>
      raw === null
        ? "待补充"
        : typeof raw === "number"
          ? number.format(Math.abs(raw) < 0.05 ? 0 : raw)
          : typeof raw === "boolean"
            ? raw
              ? "是"
              : "否"
            : String(raw),
    );
  const table = Item.section(frame, "acquisitions");
  assert.equal(
    await table.count(),
    result.acquisitions.length ? 1 : 0,
    "All public native sources share the current acquisition table",
  );
  const rows = await table.locator("tbody tr").evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: node.dataset.acquisitionId,
      cells: [...node.cells].map((cell) => cell.textContent),
    })),
  );
  assert.equal(rows.length, result.acquisitions.length);
  for (const source of result.acquisitions) {
    const row = rows.find((row) => row.id === source.id);
    assert(row, "Stable public source identity is rendered");
    assert.deepEqual(
      row.cells.slice(1),
      [source.cost, source.quantity, source.condition].map(
        (value) => format(value) || "—",
      ),
      "Actual inline acquisition cells preserve full text, quantity, condition and linked names",
    );
  }
  const shops = new Map();
  for (const source of expected.sources) {
    if (source.kind === "shop") {
      shops.set(source.shopId, (shops.get(source.shopId) || 0) + 1);
      if (source.offerId) {
        const owners = result.acquisitions.filter((row) =>
          (row.identities || []).some(
            (identity) =>
              identity.shopId === source.shopId &&
              identity.offerId === source.offerId,
          ),
        );
        assert.equal(
          owners.length,
          1,
          "Each exact native shop/offer remains present once: " +
            source.shopId +
            "/" +
            source.offerId,
        );
      }
    }
  }
  for (const source of expected.sources.filter(
    (source) => source.kind === "machine",
  )) {
    assert(
      Cell.resultLinks(result).some(
        (link) =>
          link.kind === "processing-device" && link.id === source.machineId,
      ),
      "The exact native machine source remains actionable",
    );
  }
  assert.equal(
    await Item.section(frame, "cooking:cooking-ingredient-sources").count(),
    0,
    "The retired per-domain source table is not restored",
  );
  assert.equal(
    await Item.modal(frame)
      .locator('[data-item-section^="cooking:cooking-ingredient-source:"]')
      .count(),
    0,
  );
  if (expected.retiredFishSourceIds.length) {
    assert(
      await Item.section(frame, "fish:fish-habitats").count(),
      "The fish owner retains the complete capture table",
    );
  }
  for (const id of expected.retiredPlantSourceIds) {
    assert.equal(
      await Item.section(
        frame,
        "cooking:cooking-ingredient-source:" + id,
      ).count(),
      0,
      "The plant owner supplies planting facts without a cooking mirror",
    );
  }
  const placeholder = Item.section(
    frame,
    "cooking:cooking-ingredient-source-status",
  );
  if (await placeholder.count()) {
    assert((await placeholder.textContent()).includes("暂未收录"));
  }
  assert.equal(
    await Item.modal(frame).locator(".cooking-source-reference").count(),
    0,
  );
  return {
    itemId,
    sourceIds: expected.sources.map((source) => source.id),
    sourceKinds: [...new Set(expected.sources.map((source) => source.kind))],
    factCount: expected.sources.reduce(
      (sum, source) => sum + source.details.length,
      0,
    ),
    shopGroups: [...shops].map(([shopId, offers]) => ({ shopId, offers })),
    compactRows: result.acquisitions.length,
    empty: expected.rawSourceCount === 0,
    retiredFishSummaries: expected.retiredFishSourceIds.length,
    retiredPlantSummaries: expected.retiredPlantSourceIds.length,
  };
}
module.exports = {
  assertIngredientSources,
  directRecipeIngredient,
  recipeSection,
  ingredientLink,
};
