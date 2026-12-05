// Pure current-content projection. Competition remains the complete source data.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideFishContentModel = api;
  }
})(globalThis, (Input) => {
  "use strict";
  const packs = Object.freeze(Input.packIds.filter((id) => id !== "CR"));
  const owners = new Set(["V", ...packs]);
  const seasons = ["spring", "summer", "fall", "winter"];
  function owner(value) {
    if (!owners.has(value)) {
      throw new Error("Invalid fish content owner: " + String(value));
    }
    return value;
  }
  function habitatLocations(habitats) {
    const locations = new Map();
    for (const habitat of habitats) {
      if (
        typeof habitat.locationId !== "string" ||
        !habitat.locationId.trim() ||
        habitat.locationId !== habitat.locationId.trim() ||
        (habitat.locationAreaId !== null &&
          (typeof habitat.locationAreaId !== "string" ||
            !habitat.locationAreaId.trim() ||
            habitat.locationAreaId !== habitat.locationAreaId.trim()))
      ) {
        throw new TypeError(
          "Fish habitat requires current locationId and locationAreaId",
        );
      }
      const key = JSON.stringify([habitat.locationId, habitat.locationAreaId]);
      if (!locations.has(key)) {
        locations.set(key, habitat);
      }
    }
    return [...locations.values()];
  }
  function habitatSummary(habitats) {
    const times = new Map();
    const seasonVariants = new Set();
    for (const habitat of habitats) {
      const spans = habitat.capture?.times;
      if (
        !Array.isArray(spans) ||
        Array.from(spans).some(
          (span) =>
            !Array.isArray(span) ||
            span.length !== 2 ||
            Array.from(span).some((value) => !Number.isInteger(value)),
        )
      ) {
        throw new TypeError(
          "Fish habitat requires current structured capture times",
        );
      }
      if (
        !Array.isArray(habitat.seasons) ||
        Array.from(habitat.seasons).some((season) => !seasons.includes(season))
      ) {
        throw new TypeError("Fish habitat requires current season IDs");
      }
      const timeKey = JSON.stringify(spans);
      if (!times.has(timeKey)) {
        times.set(timeKey, habitat.time);
      }
      seasonVariants.add(
        JSON.stringify(
          seasons.filter((season) => habitat.seasons.includes(season)),
        ),
      );
    }
    return {
      seasons: seasons.filter((season) =>
        habitats.some((habitat) => habitat.seasons.includes(season)),
      ),
      times: [...times.values()],
      locations: habitatLocations(habitats).map((habitat) => habitat.location),
      varies: seasonVariants.size > 1,
    };
  }
  function create(selection) {
    const context = Input.create({
      environment: "modded",
      contentPacks: selection,
    });
    const partial = packs.some((id) => !context.allows(id));
    const allows = (value) => context.allows(owner(value));
    function fish(records) {
      for (const row of records) {
        owner(row.contentPack);
        for (const habitat of row.habitats) {
          owner(habitat.contentPack);
        }
        habitatSummary(row.habitats);
      }
      if (!partial) {
        return { rows: records, summaries: null };
      }
      const summaries = new Map();
      const rows = records
        .filter((row) => allows(row.contentPack))
        .map((row) => {
          const habitats = row.habitats.filter((habitat) =>
            allows(habitat.contentPack),
          );
          const normal = habitats.filter((habitat) => !habitat.magic);
          const summary = habitatSummary(normal);
          const { varies, ...display } = summary;
          summaries.set(row.id, display);
          return {
            ...row,
            habitats,
            habitatSeasons: summary.seasons,
            habitatVaries: varies,
          };
        });
      return { rows, summaries };
    }
    function ponds(data) {
      for (const row of data.fish) {
        owner(row.contentPack);
        for (const reward of row.rewards || []) {
          owner(reward.contentPack);
        }
      }
      if (!partial) {
        return data;
      }
      return {
        ...data,
        fish: data.fish
          .filter((row) => allows(row.contentPack))
          .map((row) => {
            if (!row.rewards) {
              return row;
            }
            const indices = row.rewards.flatMap((reward, index) =>
              allows(reward.contentPack) ? [index] : [],
            );
            if (indices.length === row.rewards.length) {
              return row;
            }
            const rewards = indices.map((index) => row.rewards[index]);
            const byPopulation = Object.fromEntries(
              Object.entries(row.byPopulation).map(([population, value]) => {
                const probabilities = indices.map(
                  (index) => value.probabilities[index],
                );
                return [
                  population,
                  {
                    ...value,
                    probabilities,
                    anyChance: probabilities.reduce(
                      (sum, chance) => sum + chance,
                      0,
                    ),
                  },
                ];
              }),
            );
            return { ...row, rewards, byPopulation };
          }),
      };
    }
    function sites(data, visibleFish) {
      for (const site of data.sites) {
        owner(site.contentPack);
      }
      if (!partial) {
        return data;
      }
      const ids = new Set(visibleFish.map((row) => row.id));
      return {
        ...data,
        sites: data.sites.filter(
          (site) =>
            allows(site.contentPack) &&
            site.entries.some((entry) => ids.has(entry.fish)),
        ),
      };
    }
    return Object.freeze({ fish, ponds, sites, allows, partial });
  }
  function resolve({ fish, ponds, sites, sources, processing }, context) {
    if (!Array.isArray(sites?.sites)) {
      throw new TypeError("Current fishing-site facts required");
    }
    Input.assertEnvironment(context, processing.profile);
    Input.assertEnvironment(context, ponds.snapshot.profile);
    Input.assertEnvironment(context, sites.profile);
    const content = create(context.partial ? context.contentPacks : null);
    const projection = content.fish(fish);
    const names = { spring: "春", summer: "夏", fall: "秋", winter: "冬" };
    const projectedFish = projection.summaries
      ? projection.rows.map((row) => {
          const { seasons, times, locations } = projection.summaries.get(
            row.id,
          );
          return {
            ...row,
            habitatSeasonText:
              seasons.length === 4
                ? "四季"
                : seasons.map((season) => names[season]).join("／") ||
                  "无所选来源钓点",
            habitatTimeText:
              times.length === 1
                ? times[0].replace("全天（06:00—次日02:00）", "全天")
                : times.length
                  ? "依钓点／方式变化"
                  : "—",
            habitatLocationText: locations.join("；"),
          };
        })
      : projection.rows;
    return Input.define(
      context,
      {
        fish,
        ponds,
        sites,
        sources,
        processing,
        projectedFish,
        projectedPonds: content.ponds(ponds),
        projectedSites: content.sites(sites, projectedFish),
      },
      { partial: context.environment === "modded" && content.partial },
    );
  }
  return Object.freeze({ create, resolve, habitatLocations });
});
