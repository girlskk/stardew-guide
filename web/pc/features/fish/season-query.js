/* Pure object-season query. Capture seasons select pond fish; they never
 * enter the year-round production, probability or income model.
 */
((root) => {
  "use strict";
  const seasons = Object.freeze(["spring", "summer", "fall", "winter"]);
  const selections = Object.freeze(["all", ...seasons]);
  function normalize(value) {
    return selections.includes(value) ? value : "all";
  }
  function createIndex(fishRows, allowedPackIds) {
    if (
      !Array.isArray(fishRows) ||
      !Array.isArray(allowedPackIds) ||
      allowedPackIds.some((id) => typeof id !== "string" || !id)
    ) {
      throw new TypeError("Invalid fish season query input");
    }
    const allowed = new Set(allowedPackIds);
    const index = new Map();
    for (const fish of fishRows) {
      if (
        !fish ||
        typeof fish.id !== "string" ||
        !fish.id ||
        index.has(fish.id) ||
        !Array.isArray(fish.habitats)
      ) {
        throw new TypeError("Invalid or duplicate fish season ID: " + fish?.id);
      }
      const present = new Set();
      for (const habitat of fish.habitats) {
        if (
          !habitat ||
          typeof habitat.contentPack !== "string" ||
          !habitat.contentPack ||
          typeof habitat.magic !== "boolean" ||
          !Array.isArray(habitat.seasons) ||
          habitat.seasons.some((season) => !seasons.includes(season))
        ) {
          throw new TypeError("Invalid habitat season data: " + fish.id);
        }
        if (!habitat.magic && allowed.has(habitat.contentPack)) {
          for (const season of habitat.seasons) {
            present.add(season);
          }
        }
      }
      index.set(
        fish.id,
        Object.freeze(seasons.filter((season) => present.has(season))),
      );
    }
    return index;
  }
  function seasonsFor(index, fishId) {
    if (!index.has(fishId)) {
      throw new Error("Missing pond fish season ID: " + fishId);
    }
    return index.get(fishId);
  }
  function matches(available, selection) {
    if (
      !Array.isArray(available) ||
      available.some((season) => !seasons.includes(season)) ||
      !selections.includes(selection)
    ) {
      throw new TypeError("Invalid fish season selection");
    }
    return selection === "all" || available.includes(selection);
  }
  const api = Object.freeze({
    seasons,
    selections,
    normalize,
    createIndex,
    seasonsFor,
    matches,
  });
  root.FishSeasonQuery = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof window === "undefined" ? globalThis : window);
