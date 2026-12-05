// Explicit cost and harvest-route selection. No DOM, storage or display parsing.
function kindId(plant) {
  if (
    !plant ||
    typeof plant !== "object" ||
    Array.isArray(plant) ||
    !["crop", "fruit-tree", "bush"].includes(plant.kindId)
  ) {
    throw new TypeError(
      "Expected explicit planting kindId: crop, fruit-tree or bush",
    );
  }
  return plant.kindId;
}
function coalAdjustment(route, coalPrice) {
  const units = route.coalUnits || 0;
  return units * (coalPrice - (route.coalReferencePrice || 0));
}
function net(route, baseNet, coalPrice) {
  return baseNet - coalAdjustment(route, coalPrice);
}
function auxiliaryCost(route, baseCost, coalPrice) {
  return baseCost + coalAdjustment(route, coalPrice);
}
function harvest(plan, routes, { selectedMethods, coalPrice }) {
  if (!(selectedMethods instanceof Set)) {
    throw new TypeError("Selected processing ways require a Set");
  }
  if (!selectedMethods.size) {
    return null;
  }
  const rawAllowed = selectedMethods.has("raw");
  const work = {};
  const paths = [];
  const times = [];
  const batchDays = [];
  const selections = [];
  let perHarvest = 0;
  for (const output of plan) {
    let best = null;
    let bestNet = -Infinity;
    for (const route of routes[output.item] || []) {
      if (!selectedMethods.has(route.selectionId)) {
        continue;
      }
      const value = net(route, route.net, coalPrice);
      if (value > bestNet) {
        best = route;
        bestNet = value;
      }
    }
    if (rawAllowed && bestNet <= output.raw) {
      best = null;
    }
    if (!best && !rawAllowed) {
      return null;
    }
    perHarvest += output.amount * (best ? bestNet : output.raw);
    batchDays.push(best?.batchDays || 0);
    selections.push({
      itemId: output.item,
      amount: output.amount,
      routeId: best?.id ?? null,
      machines: best ? [...best.machines] : [],
      perItem: best ? bestNet : output.raw,
    });
    const prefix = plan.length > 1 ? output.name + "：" : "";
    paths.push(prefix + (best?.path || "直接出售"));
    times.push(prefix + (best?.time || "无需加工"));
    if (best) {
      for (const [id, value] of Object.entries(best.work)) {
        const target = (work[id] ??= { days: 0, batches: 0 });
        target.bulk = target.bulk || value.bulk;
        target.days += output.amount * value.days;
        target.batches += output.amount * value.batches;
      }
    }
  }
  return {
    perHarvest,
    selections,
    path: paths.join("；"),
    time: [...new Set(times)].join("；"),
    batchDays: [...new Set(batchDays)].sort((a, b) => a - b),
    workPerHarvest: work,
    daysPerHarvest: Object.values(work).reduce(
      (sum, value) => sum + value.days,
      0,
    ),
  };
}
function seasonal(value, plant) {
  const crop = kindId(plant) === "crop";
  if (!value) {
    return null;
  }
  const seeds = crop ? (plant.regrow > 0 ? 1 : Math.max(1, plant.harvests)) : 0;
  const cost = seeds ? seedExpense(plant) : 0;
  return {
    ...value,
    net:
      cost === null ? null : plant.harvests * value.perHarvest - seeds * cost,
  };
}
function seedExpense(plant) {
  const cost = plant.seedCost;
  if (cost === null) {
    return null;
  }
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0) {
    throw new TypeError("Expected explicit normalized seed expense");
  }
  return cost;
}
function summary(value, plant) {
  const crop = kindId(plant) === "crop";
  const cost = crop ? seedExpense(plant) : 0;
  return {
    bestPath: value.path,
    seasonGross: plant.harvests * value.perHarvest,
    seasonDaily: (plant.harvests * value.perHarvest) / 28,
    stableNet: !crop
      ? (plant.harvests * value.perHarvest) / 28
      : plant.regrow > 0
        ? value.perHarvest / plant.regrow
        : cost === null
          ? null
          : (value.perHarvest - cost) / plant.growth,
  };
}
export {
  kindId,
  coalAdjustment,
  net,
  auxiliaryCost,
  harvest,
  seasonal,
  summary,
};
