import type { MobileEquipmentData, MobileEquipmentProfile } from "./contracts";
/** Project native records from known snapshots, without replaying content patches. */
export function selectEquipmentProfile(
  data: MobileEquipmentData,
  selectedMods: readonly string[],
): MobileEquipmentProfile {
  const selected = new Set(selectedMods);
  const active = data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V" && selected.has(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  const supports = (requires: readonly string[]) =>
    requires.every((pack) => allowed.has(pack));
  const vanilla = new Map(
    data.profiles.vanilla.items.map((item) => [item.id, item]),
  );
  return {
    ...data.profiles.modded,
    contentPacks: data.profiles.modded.contentPacks.filter((pack) =>
      allowed.has(pack.id),
    ),
    items: data.profiles.modded.items
      .filter(
        (item) => allowed.has(item.contentPack) && supports(item.requires),
      )
      .map((item) => {
        const base = vanilla.get(item.id);
        const fallback =
          base &&
          item.modifiedBy.length > 0 &&
          !item.modifiedBy.some((pack) => allowed.has(pack));
        const projected = fallback
          ? {
              ...base,
              id: item.id,
              contentPack: item.contentPack,
              requires: item.requires,
              modifiedBy: item.modifiedBy,
            }
          : item;
        const entries = item.acquisition.entries.filter((entry) =>
          supports(entry.requires),
        );
        return {
          ...projected,
          effects: projected.effects.filter((effect) =>
            supports(effect.requires),
          ),
          acquisition: {
            coverage: entries.length ? item.acquisition.coverage : "unknown",
            entries,
          },
        };
      }),
  };
}
