import type { MobileAnimalData, MobileAnimalProfile } from "./contracts";

/** 按明确记录的原生关联投影。隐藏动物时一并移除失去来源的产物关联。 */
export function selectAnimalProfile(
  data: MobileAnimalData,
  selectedMods: readonly string[],
): MobileAnimalProfile {
  const selected = new Set(selectedMods);
  const source = data.profiles.modded;
  const active = source.contentPacks.filter(
    (pack) => pack.id !== "V" && selected.has(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  const visible = (requires: readonly string[]) =>
    requires.every((pack) => allowed.has(pack));
  const candidates = source.products.filter(
    (product) => allowed.has(product.contentPack) && visible(product.requires),
  );
  const productIds = new Set(candidates.map((product) => product.id));
  const animals = source.animals
    .filter(
      (animal) => allowed.has(animal.contentPack) && visible(animal.requires),
    )
    .map((animal) => ({
      ...animal,
      produce: animal.produce.filter(
        (row) => productIds.has(row.productId) && visible(row.requires),
      ),
    }));
  const producers = new Map<string, Set<string>>();
  for (const animal of animals) {
    for (const row of animal.produce) {
      const members = producers.get(row.productId) ?? new Set<string>();
      members.add(animal.id);
      producers.set(row.productId, members);
    }
  }
  const products = candidates
    .map((product) => ({
      ...product,
      animalIds: product.animalIds.filter((id) =>
        producers.get(product.id)?.has(id),
      ),
      artisan: product.artisan.filter(
        (item) =>
          visible(item.requires) && item.dependencyAlternatives.some(visible),
      ),
    }))
    .filter((product) => product.animalIds.length > 0);
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    animals,
    products,
  };
}
