import type {
  Fish,
  Habitat,
  MobileFishData,
  MobileFishProfile,
  Season,
} from "./contracts";

const seasonOrder: readonly Season[] = ["spring", "summer", "fall", "winter"];
const seasonNames: Readonly<Record<Season, string>> = {
  spring: "春",
  summer: "夏",
  fall: "秋",
  winter: "冬",
};

/** The current data catalogue owns Mod identities and their display order. */
export function normalizeSelectedMods(
  value: unknown,
  contentPacks: MobileFishProfile["contentPacks"],
): readonly string[] {
  const selected = new Set(
    Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [],
  );
  return contentPacks
    .filter((pack) => pack.id !== "V" && selected.has(pack.id))
    .map((pack) => pack.id);
}

function habitatSummary(habitats: readonly Habitat[]) {
  const ordinary = habitats.filter((habitat) => !habitat.magic);
  const seasons = seasonOrder.filter((season) =>
    ordinary.some((habitat) => habitat.seasons.includes(season)),
  );
  const times = new Map<string, string>();
  const locations = new Map<string, string>();
  for (const habitat of ordinary) {
    const timeId = JSON.stringify(habitat.capture.times);
    if (!times.has(timeId)) {
      times.set(timeId, habitat.time);
    }
    const locationId = JSON.stringify([
      habitat.locationId,
      habitat.locationAreaId,
    ]);
    if (!locations.has(locationId)) {
      locations.set(locationId, habitat.location);
    }
  }
  const timeLabels = [...times.values()];
  return {
    habitatSeasons: seasons,
    habitatSeasonText:
      seasons.length === seasonOrder.length
        ? "四季"
        : seasons.map((season) => seasonNames[season]).join("／") ||
          (ordinary.length ? "季节未明确" : "所选来源无普通捕获资料"),
    habitatTimeText:
      timeLabels.length === 1
        ? timeLabels[0] || "未明确"
        : timeLabels.length
          ? "依钓点／方式变化"
          : "—",
    habitatLocationText: [...locations.values()].join("；"),
  };
}

/**
 * Select currently recorded content, not a simulation of arbitrary Mod installs.
 * All relationships and summaries come from the remaining native capture rules.
 */
export function selectContentProfile(
  data: MobileFishData,
  selectedMods: readonly string[],
): MobileFishProfile {
  const selected = normalizeSelectedMods(
    selectedMods,
    data.profiles.modded.contentPacks,
  );
  if (!selected.length) {
    return data.profiles.vanilla;
  }

  const source = data.profiles.modded;
  const allowed = new Set(["V", ...selected]);
  const candidateSites = source.sites.filter((site) =>
    allowed.has(site.contentPack),
  );
  const candidateSiteIds = new Set(candidateSites.map((site) => site.id));
  const fish = source.fish
    .filter((entry) => allowed.has(entry.contentPack))
    .map((entry) => ({
      ...entry,
      habitats: entry.habitats
        .filter(
          (habitat) =>
            allowed.has(habitat.contentPack) &&
            // Unrecorded site links remain unknown; links exclusively to hidden
            // Mod sites must not leak those locations into visible summaries.
            (!habitat.siteIds.length ||
              habitat.siteIds.some((id) => candidateSiteIds.has(id))),
        )
        .map((habitat) => ({
          ...habitat,
          siteIds: habitat.siteIds.filter((id) => candidateSiteIds.has(id)),
        })),
    }));

  const relationships = new Map<string, Set<string>>();
  for (const entry of fish) {
    for (const habitat of entry.habitats) {
      for (const siteId of habitat.siteIds) {
        const members = relationships.get(siteId) ?? new Set<string>();
        members.add(entry.id);
        relationships.set(siteId, members);
      }
    }
  }
  const sites = candidateSites.flatMap((site) => {
    const members = relationships.get(site.id);
    const fishIds = site.fishIds.filter((id) => members?.has(id));
    return fishIds.length ? [{ ...site, fishIds }] : [];
  });
  const siteIds = new Set(sites.map((site) => site.id));
  const projectedFish: readonly Fish[] = fish.map((entry) => {
    const habitats = entry.habitats.map((habitat) => ({
      ...habitat,
      siteIds: habitat.siteIds.filter((id) => siteIds.has(id)),
    }));
    return { ...entry, habitats, ...habitatSummary(habitats) };
  });
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    fish: projectedFish,
    sites,
  };
}
