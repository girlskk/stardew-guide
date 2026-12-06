/*
 * 鱼类领域模型根据明确的奖励数据及派生的全局条件计算售价和生产倍率。
 * 模型独立于 DOM、存储和外壳状态。
 * 产量证据来自 FishPond；奖励单价使用通用物品售价规则。
 */
import { itemSalePrice } from "../items/sale-price.mjs";

function productionMultiplier(conditions) {
  return conditions.goldenCracker ? 2 : 1;
}
function population(fish, requested) {
  if (!Number.isInteger(requested) || requested < 0 || requested > 10) {
    throw new TypeError(
      "Pond population requires a current integer from 0 to 10",
    );
  }
  return Math.min(requested || fish.maxPopulation, fish.maxPopulation);
}
function materialIncome(fish, population, conditions) {
  const state = fish.byPopulation[String(population)];
  const quantityMultiplier = productionMultiplier(conditions);
  return fish.rewards
    .map((reward, index) => ({
      id: reward.id,
      name: reward.name,
      value:
        reward.roe || !reward.reachable
          ? 0
          : state.probabilities[index] *
            ((reward.min + reward.max) / 2 + (reward.extraRoe ? 0.25 : 0)) *
            quantityMultiplier *
            itemSalePrice(reward, conditions),
    }))
    .filter((reward) => reward.value > 0);
}
function roePrices(fish, conditions) {
  return {
    raw: fish.roePrice,
    aged: conditions.artisan ? fish.artisanAgedPrice : fish.agedPrice,
  };
}
function economy(fish, currentPopulation, conditions) {
  const current = fish.byPopulation[String(currentPopulation)];
  const hasRoe = fish.rewards.some((reward) => reward.roe && reward.reachable);
  const materials = materialIncome(fish, currentPopulation, conditions);
  const agedPrice = roePrices(fish, conditions).aged;
  const roeMean = current.roeMean * productionMultiplier(conditions);
  const roeRawIncome = roeMean * fish.roePrice;
  const roeIncome = roeMean * agedPrice;
  const materialValue = materials.reduce(
    (sum, reward) => sum + reward.value,
    0,
  );
  return {
    ...fish,
    population: currentPopulation,
    hasRoe,
    agedPrice,
    roeMean,
    roeRawIncome,
    roeIncome,
    materialIncome: materialValue,
    rawIncome: roeRawIncome + materialValue,
    income: roeIncome + materialValue,
    gain: roeIncome - roeRawIncome,
    processing: hasRoe ? fish.agedMinutes / 1600 : 0,
    spawn: fish.breeds ? fish.spawnDays : Infinity,
    materialValues: materials,
  };
}
function materials(fish, currentPopulation, conditions) {
  const groups = new Map();
  const current = fish.byPopulation[String(currentPopulation)];
  const full = fish.byPopulation[String(fish.maxPopulation)];
  const multiplier = productionMultiplier(conditions);
  fish.rewards.forEach((reward, index) => {
    if (!reward.reachable) {
      return;
    }
    if (!groups.has(reward.id)) {
      groups.set(reward.id, {
        name: fish.name,
        pack: fish.pack,
        fish,
        product: reward.name,
        id: reward.id,
        roe: reward.roe,
        population: currentPopulation,
        minimum: Infinity,
        chance: 0,
        mean: 0,
        fullMean: 0,
        quantities: new Set(),
        extra: false,
        rewardRuleIds: [],
      });
    }
    const group = groups.get(reward.id);
    const quantity =
      ((reward.min + reward.max) / 2 + (reward.extraRoe ? 0.25 : 0)) *
      multiplier;
    group.rewardRuleIds.push(reward.rewardRuleId);
    group.minimum = Math.min(group.minimum, reward.population);
    group.chance += current.probabilities[index];
    group.mean += current.probabilities[index] * quantity;
    group.fullMean += full.probabilities[index] * quantity;
    if (current.probabilities[index] > 0) {
      for (let value = reward.min; value <= reward.max; value++) {
        group.quantities.add(value * multiplier);
      }
      group.extra = group.extra || reward.extraRoe;
    }
  });
  return [...groups.values()].map((group) => {
    const quantities = [...group.quantities].sort((a, b) => a - b);
    return {
      ...group,
      quantities,
      statusCode:
        group.population < group.minimum
          ? "waiting"
          : group.chance > 0
            ? "ready"
            : "zeroChance",
      wait: group.chance > 0 ? 1 / group.chance : Infinity,
      quantityMean: group.chance > 0 ? group.mean / group.chance : null,
      quantityMin: quantities[0] ?? null,
      quantityMax: quantities.at(-1) ?? null,
    };
  });
}
function detail(fish, currentPopulation, conditions) {
  const current = fish.byPopulation[String(currentPopulation)];
  const full = fish.byPopulation[String(fish.maxPopulation)];
  const multiplier = productionMultiplier(conditions);
  return fish.rewards.map((reward, index) => ({
    reward,
    min: reward.min * multiplier,
    max: reward.max * multiplier,
    salePrice: reward.roe ? fish.roePrice : itemSalePrice(reward, conditions),
    chance: current.probabilities[index],
    fullChance: full.probabilities[index],
    statusCode: !reward.reachable
      ? "unreachable"
      : currentPopulation < reward.population
        ? "waiting"
        : "ready",
  }));
}
function compareQuantity(a, b, direction) {
  if (a.quantityMean == null || b.quantityMean == null) {
    return a.quantityMean == null ? (b.quantityMean == null ? 0 : 1) : -1;
  }
  const difference = a.quantityMean - b.quantityMean;
  const compare = (x, y) => (x === y ? 0 : x < y ? -1 : 1) * direction;
  return (
    (Math.abs(difference) > 1e-9 ? difference * direction : 0) ||
    compare(a.quantityMin, b.quantityMin) ||
    compare(a.quantityMax, b.quantityMax)
  );
}
export {
  productionMultiplier,
  materialIncome,
  population,
  roePrices,
  economy,
  materials,
  detail,
  compareQuantity,
};
