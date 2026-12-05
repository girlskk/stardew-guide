import type { MobilePlantsData, MobilePlantsProfile } from "./contracts";
/** Project known AND dependencies and OR production candidates without replaying patches. */
export function selectPlantsProfile(
  data: MobilePlantsData,
  selectedMods: readonly string[],
): MobilePlantsProfile {
  const source = data.profiles.modded;
  const active = source.contentPacks.filter(
    (pack) => pack.id !== "V" && selectedMods.includes(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  const supports = (ids: readonly string[]) =>
    ids.every((id) => allowed.has(id));
  const visibleItems = source.items.filter((item) =>
    allowed.has(item.contentPack),
  );
  const itemIds = new Set(visibleItems.map((item) => item.id));
  const plants = source.plants
    .filter(
      (plant) => allowed.has(plant.contentPack) && supports(plant.requires),
    )
    .map((plant) => ({
      ...plant,
      acquisition: {
        ...plant.acquisition,
        offers: plant.acquisition.offers.filter((offer) =>
          supports(offer.contentPacks),
        ),
        methods: plant.acquisition.methods.filter((method) =>
          supports(method.contentPacks),
        ),
      },
      seedItemIds: plant.seedItemIds.filter((id) => itemIds.has(id)),
      production: plant.production
        .filter((rule) => supports(rule.requires))
        .map((rule) => ({
          ...rule,
          itemIds: rule.itemIds.filter((id) => itemIds.has(id)),
        }))
        .filter((rule) => rule.itemIds.length > 0),
    }));
  const plantIds = new Set(plants.map((plant) => plant.id));
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    plants,
    items: visibleItems.map((item) => ({
      ...item,
      memberships: item.memberships.filter((membership) =>
        supports(membership.requires),
      ),
      producerIds: item.producerIds.filter((id) => plantIds.has(id)),
      forage: item.forage
        ? {
            sources: item.forage.sources.filter((source) =>
              supports(source.requires),
            ),
          }
        : null,
      annual: item.annual
        ? {
            ...item.annual,
            plantings: item.annual.plantings.filter((row) =>
              itemIds.has(row.seedId),
            ),
          }
        : null,
    })),
  };
}
