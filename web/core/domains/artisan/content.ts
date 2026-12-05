import type { MobileArtisanData, MobileArtisanProfile } from "./contracts";
/** Current known content projection; never replays arbitrary Mod patches. */
export function selectArtisanProfile(
  data: MobileArtisanData,
  selectedMods: readonly string[],
): MobileArtisanProfile {
  const active = data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V" && selectedMods.includes(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  const supports = (values: readonly string[]) =>
    values.every((value) => allowed.has(value));
  const source = data.profiles.modded;
  const items = source.items.filter(
    (item) => allowed.has(item.contentPack) && supports(item.requires),
  );
  const itemIds = new Set(items.map((item) => item.id));
  const references = source.references.filter((ref) =>
    allowed.has(ref.contentPack),
  );
  const referenceIds = new Set([
    ...references.map((ref) => ref.id),
    ...itemIds,
  ]);
  let variants = source.variants.filter(
    (row) =>
      itemIds.has(row.itemId) &&
      supports(row.contentPacks) &&
      (row.preserve === null || referenceIds.has(row.preserve)),
  );
  const variantIds = new Set(variants.map((row) => row.id));
  const branches = source.branches
    .filter((row) => itemIds.has(row.itemId) && supports(row.contentPacks))
    .map((branch) => ({
      ...branch,
      cases: branch.cases
        .filter(
          (row) =>
            (row.input.itemId === null || referenceIds.has(row.input.itemId)) &&
            (row.input.preserve === null ||
              referenceIds.has(row.input.preserve)) &&
            (row.output.preserve === null ||
              referenceIds.has(row.output.preserve)),
        )
        .map((row) => ({
          ...row,
          variantIds: row.variantIds.filter((id) => variantIds.has(id)),
          extraInputs: row.extraInputs.map((slot) => ({
            ...slot,
            itemIds: slot.itemIds.filter((id) => referenceIds.has(id)),
          })),
        }))
        .filter((row) =>
          row.extraInputs.every((slot) => slot.itemIds.length > 0),
        ),
    }))
    .filter((branch) => branch.cases.length > 0);
  const cases = new Set(
    branches.flatMap((branch) => branch.cases.map((row) => row.id)),
  );
  variants = variants
    .map((row) => ({
      ...row,
      sourceCaseIds: row.sourceCaseIds.filter((id) => cases.has(id)),
    }))
    .filter(
      (row) => row.sourceKind === "reference" || row.sourceCaseIds.length > 0,
    );
  const visibleVariantIds = new Set(variants.map((row) => row.id));
  const branchIds = new Set(branches.map((row) => row.id));
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    items: items.map((item) => ({
      ...item,
      variantIds: item.variantIds.filter((id) => visibleVariantIds.has(id)),
      branchIds: item.branchIds.filter((id) => branchIds.has(id)),
    })),
    references,
    variants,
    branches: branches.map((branch) => ({
      ...branch,
      cases: branch.cases.map((row) => ({
        ...row,
        variantIds: row.variantIds.filter((id) => visibleVariantIds.has(id)),
        byproducts: row.byproducts.filter((value) =>
          value.requires.every((id) => allowed.has(id)),
        ),
      })),
    })),
  };
}
