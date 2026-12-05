import type { MobileForageData, MobileForageProfile } from "./contracts";

/** 按各条记录的来源和用途依赖投影，保留季节与地点的配对。 */
export function selectForageProfile(
  data: MobileForageData,
  selectedMods: readonly string[],
): MobileForageProfile {
  const selected = new Set(selectedMods);
  const active = data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V" && selected.has(pack.id),
  );
  if (!active.length) {
    return data.profiles.vanilla;
  }
  const allowed = new Set(["V", ...active.map((pack) => pack.id)]);
  return {
    ...data.profiles.modded,
    contentPacks: data.profiles.modded.contentPacks.filter((pack) =>
      allowed.has(pack.id),
    ),
    items: data.profiles.modded.items
      .filter((item) => allowed.has(item.contentPack))
      .map((item) => ({
        ...item,
        sources: item.sources.filter((source) =>
          source.contentPacks.every((pack) => allowed.has(pack)),
        ),
        uses: item.uses.filter((use) =>
          use.contentPacks.every((pack) => allowed.has(pack)),
        ),
      }))
      .filter((item) => item.sources.length > 0),
  };
}
