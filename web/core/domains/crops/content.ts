import type { MobileCropData, MobileCropProfile } from "./contracts";

/** Apply the shared selection to recorded facts, never simulate Mod patch order. */
export function selectCropProfile(
  data: MobileCropData,
  selectedMods: readonly string[],
): MobileCropProfile {
  const selected = new Set(selectedMods);
  const active = data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V" && selected.has(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  const source = data.profiles.modded;
  const alternatives = data.cropAlternatives
    .filter(({ withoutPack }) => !allowed.has(withoutPack))
    .map(({ crop }) => crop);
  // SVE replaces the full Joja seed list. When disabled, restore only the
  // original Joja offers by native seed ID; other stores still use their
  // captured active content dependencies.
  const originalJojaOffers = allowed.has("SVE")
    ? new Map()
    : new Map(
        data.profiles.vanilla.crops.flatMap((crop) =>
          crop.plantings.map(
            ({ seed }) =>
              [
                seed.id,
                seed.acquisition.offers.filter(
                  (offer) => offer.shopId === "Joja",
                ),
              ] as const,
          ),
        ),
      );
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    crops: [...source.crops, ...alternatives]
      .filter((crop) => allowed.has(crop.contentPack))
      .map((crop) => ({
        ...crop,
        plantings: crop.plantings
          .filter((planting) => allowed.has(planting.seed.contentPack))
          .map((planting) => {
            const offers = planting.seed.acquisition.offers.filter((offer) =>
              offer.contentPacks.every((pack) => allowed.has(pack)),
            );
            if (!offers.some((offer) => offer.shopId === "Joja")) {
              offers.push(...(originalJojaOffers.get(planting.seed.id) ?? []));
            }
            const methods = planting.seed.acquisition.methods.filter((method) =>
              method.contentPacks.every((pack) => allowed.has(pack)),
            );
            return {
              ...planting,
              seed: {
                ...planting.seed,
                acquisition: {
                  coverage:
                    offers.length || methods.length
                      ? ("partial" as const)
                      : ("unknown" as const),
                  offers,
                  methods,
                },
              },
            };
          }),
        uses: crop.uses.filter((use) =>
          use.contentPacks.every((pack) => allowed.has(pack)),
        ),
      }))
      .filter((crop) => crop.plantings.length > 0),
  };
}
