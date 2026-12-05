// Cooking evidence projection. The domain model receives effective facts only.
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
    node ? require("../../contracts/cooking.js") : root.GuideCookingContract,
  );
  if (node) {
    module.exports = api;
  } else {
    root.GuideCookingContentModel = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Input, Contract) => {
  "use strict";
  function resolve(data, context) {
    Input.assertEnvironment(context, data.profile);
    Contract.validate(data);
    const effects = (item) =>
      item.effects
        .filter(
          (effect) =>
            context.requires(effect.scope.requires) &&
            effect.scope.excludes.every((pack) => !context.allows(pack)),
        )
        .map((effect) => ({
          ...effect,
          scope: { requires: effect.scope.requires, excludes: [] },
        }));
    if (!context.partial) {
      return Input.define(context, {
        data,
        visibleData: {
          ...data,
          itemFacts: {
            items: data.itemFacts.items.map((item) => ({
              ...item,
              effects: effects(item),
            })),
          },
        },
      });
    }
    const enabled = context.allows;
    const items = data.items
      .filter((item) => enabled(item.contentPack))
      .map((item) => ({
        ...item,
        variants: item.variants.filter((facts) =>
          context.requires(facts.contentPacks),
        ),
      }))
      .filter((item) => item.variants.length);
    const itemIds = new Set(items.map((item) => item.id));
    const variantIds = new Set(
      items.flatMap((item) => item.variants.map((facts) => facts.id)),
    );
    const ingredientItems = data.ingredientItems.filter((item) =>
      enabled(item.contentPack),
    );
    const ingredientIds = new Set([
      ...ingredientItems.map((item) => item.id),
      ...itemIds,
    ]);
    const slots = (values) =>
      values.map((slot) => ({
        ...slot,
        candidateItemIds: slot.candidateItemIds.filter((id) =>
          ingredientIds.has(id),
        ),
      }));
    const recipes = data.recipes
      .filter(
        (recipe) =>
          itemIds.has(recipe.outputItemId) &&
          recipe.missingIngredients.every((slot) =>
            ingredientIds.has(slot.itemId),
          ),
      )
      .map((recipe) => ({
        ...recipe,
        variantIds: recipe.variantIds.filter((id) => variantIds.has(id)),
        ingredients: slots(recipe.ingredients),
      }))
      .filter((recipe) => recipe.variantIds.length);
    const acquisition = data.acquisition
      .filter((fact) => itemIds.has(fact.itemId))
      .map((fact) => {
        const outputIds = fact.variantIds.filter((id) => variantIds.has(id));
        const ingredients = fact.ingredients
          ? { ingredients: slots(fact.ingredients) }
          : {};
        if (fact.kind !== "machine") {
          return { ...fact, variantIds: outputIds, ...ingredients };
        }
        const cases = fact.condition.machineCases.filter(
          (value) =>
            (value.inputItemId === null ||
              ingredientIds.has(value.inputItemId)) &&
            (!Object.hasOwn(value, "contentPacks") ||
              context.requires(value.contentPacks)),
        );
        const output = items.find((item) => item.id === fact.itemId);
        const scopes = new Set(
          cases
            .filter((value) => value.outputQualityId !== null)
            .map((value) =>
              JSON.stringify([value.outputQualityId, value.outputPreserve]),
            ),
        );
        return {
          ...fact,
          ...ingredients,
          condition: { ...fact.condition, machineCases: cases },
          variantIds: outputIds.filter((id) => {
            const variant = output.variants.find((value) => value.id === id);
            return scopes.has(
              JSON.stringify([
                Number(variant.qualityId),
                variant.preservedItemId || null,
              ]),
            );
          }),
        };
      })
      .filter((fact) =>
        fact.kind === "machine"
          ? fact.condition.machineCases.length &&
            (fact.variantIds.length ||
              fact.condition.machineCases.every(
                (value) => value.status === "unresolved",
              ))
          : fact.variantIds.length,
      );
    const recipeIds = new Set(recipes.map((recipe) => recipe.id));
    const acquisitionIds = new Set(acquisition.map((fact) => fact.id));
    const unlockIds = new Set(recipes.flatMap((recipe) => recipe.unlockIds));
    const unlocks = data.unlocks
      .filter((unlock) => unlockIds.has(unlock.id))
      .map((unlock) => ({
        ...unlock,
        acquisitionIds: unlock.acquisitionIds.filter((id) =>
          acquisitionIds.has(id),
        ),
      }));
    const detailItems = data.detailItems
      .filter((item) => enabled(item.contentPack))
      .map((item) => ({
        ...item,
        variants: item.variants.filter((facts) =>
          context.requires(facts.contentPacks),
        ),
      }))
      .filter((item) => item.variants.length);
    const projected = {
      ...data,
      items: items.map((item) => ({
        ...item,
        recipeIds: item.recipeIds.filter((id) => recipeIds.has(id)),
        acquisitionIds: item.acquisitionIds.filter((id) =>
          acquisitionIds.has(id),
        ),
      })),
      detailItems,
      ingredientItems,
      recipes,
      acquisition,
      unlocks,
      sources: data.sources.filter((source) => enabled(source.id)),
    };
    projected.itemFacts = {
      items: data.itemFacts.items
        .filter((item) => enabled(item.contentPack))
        .map((item) => ({
          ...item,
          effects: effects(item),
          crafting: item.crafting
            .filter((recipe) => context.requires(recipe.contentPacks))
            .map((recipe) => ({
              ...recipe,
              ingredients: recipe.ingredients.map((slot) => ({
                ...slot,
                itemIds: slot.itemIds.filter((id) => ingredientIds.has(id)),
              })),
            })),
          shops: item.shops.filter((shop) =>
            context.requires(shop.contentPacks),
          ),
          rewards: item.rewards.filter((reward) =>
            context.requires(reward.contentPacks),
          ),
        })),
    };
    const detailEventItems = enabled("SVE")
      ? data.detailEventRules.items.filter((item) => ingredientIds.has(item.id))
      : [];
    const detailEventIds = new Set(detailEventItems.map((item) => item.id));
    projected.detailEventRules = {
      events: data.detailEventRules.events
        .map((event) => ({
          ...event,
          itemIds: event.itemIds.filter((id) => detailEventIds.has(id)),
        }))
        .filter((event) => event.itemIds.length),
      items: detailEventItems,
    };
    projected.ingredientSources = Object.fromEntries(
      Contract.ingredientIds(projected).map((id) => [
        id,
        data.ingredientSources[id].filter((fact) =>
          context.requires(fact.contentPacks),
        ),
      ]),
    );
    return Input.define(context, { data, visibleData: projected });
  }
  return Object.freeze({ resolve });
});
