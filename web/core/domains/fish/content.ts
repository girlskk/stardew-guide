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

/** 当前资料图鉴决定 Mod 的标识及显示顺序。 */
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
 * 按选择投影当前已记录的内容，任意 Mod 的安装过程无需模拟。
 * 所有关联和摘要均从保留的原生捕获规则生成。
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
            // 未记录的钓点关联保持未知，仅关联隐藏 Mod 钓点的记录
            // 不会让这些钓点进入可见的摘要。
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
