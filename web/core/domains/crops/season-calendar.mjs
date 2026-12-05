// Pure outdoor planning: explicit new planting or mature cross-season regrowth estimates.
const SEASONS = Object.freeze(["spring", "summer", "fall", "winter"]);
function evaluate(growth, seasons, { season, startDay, mode }) {
  if (!["new-each-season", "continuous-regrowth"].includes(mode)) {
    throw new TypeError(
      "Season calendar requires an explicit current planting mode",
    );
  }
  if (growth === null) {
    return null;
  }
  if (
    !Array.isArray(seasons) ||
    !seasons.length ||
    Array.from(seasons).some((value) => !SEASONS.includes(value)) ||
    new Set(seasons).size !== seasons.length
  ) {
    throw new TypeError("Season calendar requires unique native season IDs");
  }
  if (![...SEASONS, "all"].includes(season)) {
    throw new TypeError("Season calendar requires an explicit season query");
  }
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 28) {
    throw new TypeError("Season calendar requires a planting day from 1 to 28");
  }
  if (
    !growth ||
    !Number.isInteger(growth.days) ||
    growth.days < 1 ||
    !Number.isInteger(growth.regrow)
  ) {
    throw new TypeError(
      "Season calendar requires integer growth and regrow days",
    );
  }
  if (
    !Object.hasOwn(growth, "seedCost") ||
    (growth.seedCost !== null &&
      (typeof growth.seedCost !== "number" ||
        !Number.isFinite(growth.seedCost) ||
        growth.seedCost < 0))
  ) {
    throw new TypeError("Season calendar requires explicit seed cost or null");
  }
  const allowed = new Set(seasons);
  if (season !== "all" && !allowed.has(season)) {
    return null;
  }
  const ordered = SEASONS.filter((value) => allowed.has(value));
  const starts =
    allowed.size === 4
      ? [0]
      : SEASONS.flatMap((value, index) =>
          allowed.has(value) && !allowed.has(SEASONS[(index + 3) % 4])
            ? [index]
            : [],
        );
  const runStarts = new Map();
  for (const index of starts) {
    for (
      let offset = 0;
      offset < 4 && allowed.has(SEASONS[(index + offset) % 4]);
      offset++
    ) {
      runStarts.set(SEASONS[(index + offset) % 4], SEASONS[index]);
    }
  }
  const selected = season === "all" ? ordered : [season];
  const bySeason = {};
  for (const value of selected) {
    const regrowth =
      mode === "continuous-regrowth" &&
      growth.regrow > 0 &&
      runStarts.get(value) !== value;
    const day = regrowth && season === "all" ? 1 : startDay;
    const activeDays = 29 - day;
    let harvests;
    let seeds;
    if (regrowth) {
      harvests = Math.floor(activeDays / growth.regrow);
      seeds = 0;
    } else {
      const remaining = 28 - day;
      harvests =
        remaining < growth.days
          ? 0
          : growth.regrow > 0
            ? 1 + Math.floor((remaining - growth.days) / growth.regrow)
            : Math.floor(remaining / growth.days);
      seeds = growth.regrow > 0 ? 1 : Math.max(1, harvests);
    }
    bySeason[value] = {
      harvests,
      seeds,
      activeDays,
      calculation: regrowth ? "regrowth" : "new",
      startDay: day,
      runStart: regrowth ? runStarts.get(value) : value,
    };
  }
  const keys = ["harvests", "seeds", "activeDays"];
  const totals = Object.fromEntries(
    keys.map((key) => [
      key,
      Object.values(bySeason).reduce((sum, value) => sum + value[key], 0),
    ]),
  );
  const seasonCount = selected.length;
  return {
    days: growth.days,
    regrow: growth.regrow,
    seedCost: growth.seedCost,
    season,
    mode,
    startDay,
    seasonCount,
    ...Object.fromEntries(keys.map((key) => [key, totals[key] / seasonCount])),
    totals,
    bySeason,
  };
}
export { SEASONS, evaluate };
