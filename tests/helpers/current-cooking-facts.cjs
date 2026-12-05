"use strict";
// Fixture construction for the current item facts.
function build(data) {
  const existing = new Map(data.itemFacts.items.map((item) => [item.id, item]));
  const items = data.ingredientItems.map((item) =>
    existing.has(item.id)
      ? { ...existing.get(item.id), contentPack: item.contentPack }
      : {
          id: item.id,
          contentPack: item.contentPack,
          baseSalePrice: null,
          effects: [],
          crafting: [],
          shops: [],
          rewards: [],
          scene: item.sceneObject
            ? {
                toolIds: [],
                toolLabel: null,
                interaction: item.sceneObject.brief,
                appearance: structuredClone(item.sceneObject.appearance),
                sourceRefs: [...item.sceneObject.sourceRefs],
              }
            : null,
          sourceRefs: [...item.sourceRefs],
        },
  );
  return {
    ...data,
    itemFacts: {
      items: [
        ...items,
        ...data.itemFacts.items.filter(
          (item) =>
            !data.ingredientItems.some((native) => native.id === item.id),
        ),
      ],
    },
  };
}
module.exports = { build };
