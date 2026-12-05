// Pure planting calendar and income model. All data and player conditions are explicit.
import * as Costs from "./processing-costs.mjs";
import { evaluate as seasonalCalendar } from "./season-calendar.mjs";
function professionMethods(
  data,
  { farmingMode = "none", bearKnowledge = false, susan = false } = {},
) {
  if (typeof susan !== "boolean") {
    throw new TypeError("Planting price event requires an explicit boolean");
  }
  const base = data.professions[farmingMode];
  if (!base) {
    throw new TypeError("Unknown farming mode: " + farmingMode);
  }
  const overrides = bearKnowledge ? data.bearProfessions?.[farmingMode] : null;
  const result = { ...data };
  for (const key of ["selectionPlans", "selectionRoutes"]) {
    result[key] = overrides?.[key]
      ? { ...base[key], ...overrides[key] }
      : base[key];
    if (susan) {
      result[key] = Object.fromEntries(
        Object.entries(result[key]).map(([id, records]) => [
          id,
          records.map((record) =>
            record.eventValues?.susan
              ? { ...record, ...record.eventValues.susan }
              : record,
          ),
        ]),
      );
    }
  }
  return result;
}
function evaluateSelected(methods, seed, selectedMethods, { coalPrice } = {}) {
  if (!(selectedMethods instanceof Set)) {
    throw new TypeError("Selected planting ways require a Set");
  }
  const allowed = new Set(methods.selectionDevices.map((device) => device.id));
  for (const id of selectedMethods) {
    if (!allowed.has(id)) {
      throw new TypeError("Unknown selected planting way: " + id);
    }
  }
  const plan = methods.selectionPlans[seed];
  if (!plan) {
    throw new TypeError("Unknown planting definition: " + seed);
  }
  return Costs.seasonal(
    Costs.harvest(plan, methods.selectionRoutes, {
      selectedMethods,
      coalPrice,
    }),
    methods.plantingMetadata[seed],
  );
}
function growthCalendar(
  data,
  seed,
  { agriculturist = false, fertilizer = "none", paddyWatered = false } = {},
) {
  if (typeof paddyWatered !== "boolean" || typeof agriculturist !== "boolean") {
    throw new TypeError("Explicit crop growth conditions required");
  }
  const meta = data.plantingMetadata[seed];
  if (!meta || !["crop", "fruit-tree", "bush"].includes(meta.kindId)) {
    throw new TypeError("Current native planting kind required");
  }
  if (!data.fertilizers.some((value) => value.id === fertilizer)) {
    throw new TypeError("Current growth fertilizer required");
  }
  if (meta.kindId !== "crop") {
    return null;
  }
  const table = paddyWatered
    ? agriculturist
      ? data.paddyAgriculturistGrowth
      : data.paddyGrowth
    : agriculturist
      ? data.agriculturistGrowth
      : data.growth;
  const calendar = table?.[seed]?.[fertilizer];
  if (
    !calendar ||
    !Number.isInteger(calendar.days) ||
    calendar.days < 1 ||
    calendar.regrow !== meta.regrow
  ) {
    throw new TypeError("Complete current crop growth scenario required");
  }
  return calendar;
}
function seasonalResult(value, growth) {
  if (!value || !growth) {
    return null;
  }
  const settle = (harvests, seeds) =>
    seeds && growth.seedCost === null
      ? null
      : harvests * value.perHarvest - seeds * (growth.seedCost || 0);
  const net = settle(growth.harvests, growth.seeds);
  const harvests = growth.harvests;
  return {
    ...value,
    net,
    daily: net === null ? null : net / growth.activeDays,
    seasonPlan: growth,
    seasonTotals: {
      ...growth.totals,
      net: settle(growth.totals.harvests, growth.totals.seeds),
      totalDays: growth.totals.harvests * (value.daysPerHarvest || 0),
    },
    bySeason: Object.fromEntries(
      Object.entries(growth.bySeason).map(([season, plan]) => {
        const net = settle(plan.harvests, plan.seeds);
        return [
          season,
          {
            ...plan,
            net,
            daily: net === null ? null : net / plan.activeDays,
            totalDays: plan.harvests * (value.daysPerHarvest || 0),
          },
        ];
      }),
    ),
    totalDays: harvests * (value.daysPerHarvest || 0),
    hasBulkWork:
      harvests > 0 &&
      Object.values(value.workPerHarvest || {}).some((work) => work.bulk),
    work: Object.entries(value.workPerHarvest || {}).map(
      ([machineId, work]) => ({
        machineId,
        days: work.days * harvests,
        batches: work.batches * harvests,
      }),
    ),
  };
}
function stableGrowthResult(growth, value) {
  if (!growth) {
    return null;
  }
  const stableNet = !value
    ? null
    : growth.regrow > 0
      ? value.perHarvest / growth.regrow
      : growth.seedCost == null
        ? null
        : (value.perHarvest - growth.seedCost) / growth.days;
  return { ...growth, stableNet };
}
function matchesObjectSeason(seasons, season) {
  if (
    !Array.isArray(seasons) ||
    seasons.some((id) => !["spring", "summer", "fall", "winter"].includes(id))
  ) {
    throw new TypeError("Expected explicit applicable season IDs");
  }
  if (!["all", "spring", "summer", "fall", "winter"].includes(season)) {
    throw new TypeError("Expected normalized object season query");
  }
  return season === "all" || seasons.includes(season);
}
export {
  professionMethods,
  evaluateSelected,
  growthCalendar,
  seasonalCalendar,
  seasonalResult,
  stableGrowthResult,
  matchesObjectSeason,
};
