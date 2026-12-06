// 独立核对数量和竞争路线，包括投入与产出的批次单位。
const assert = require("node:assert/strict");
const Costs = require("../../web/core/domains/crops/processing-costs.mjs");
const RouteCosts = require("../../web/core/domains/processing/route-costs.mjs");
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const base = { coalUnits: 0.4, coalReferencePrice: 15 };
// 每批使用两个煤炭，投入五份起始物品，最终产出售价 1000g，即每份投入对应 200g。
close(RouteCosts.netAfterCoal(base, 194, 250), 100);
close(RouteCosts.auxiliaryCost(base, 6, 250), 100);
close(RouteCosts.netAfterCoal(base, 194, 0), 200);
close(RouteCosts.netAfterCoal(base, 194, 12.5), 195);
const plan = [{ item: "egg", name: "Egg", amount: 2, raw: 50 }];
const smoker = {
  selectionId: "smoker",
  net: 85,
  coalUnits: 1,
  coalReferencePrice: 15,
  machines: ["smoker"],
  path: "smoked egg",
  time: "720 minutes",
  batchDays: 0.45,
  work: { smoker: { days: 0.45, batches: 1 } },
};
const jar = {
  selectionId: "jar",
  net: 70,
  coalUnits: 0,
  coalReferencePrice: 0,
  machines: ["jar"],
  path: "pickled egg",
  time: "1 day",
  batchDays: 1,
  work: { jar: { days: 1, batches: 1 } },
};
const routes = { egg: [smoker, jar] };
const before = JSON.stringify(routes);
const allWays = new Set(["raw", "smoker", "jar"]);
const chosen = Costs.harvest(plan, routes, {
  coalPrice: 15,
  selectedMethods: allWays,
});
assert.equal(chosen.path, "smoked egg");
close(chosen.perHarvest, 170);
const expensive = Costs.harvest(plan, routes, {
  coalPrice: 250,
  selectedMethods: allWays,
});
assert.equal(expensive.path, "pickled egg");
close(expensive.perHarvest, 140);
close(expensive.daysPerHarvest, 2);
const selected = Costs.harvest(plan, routes, {
  coalPrice: 250,
  selectedMethods: new Set(["smoker"]),
});
assert.equal(selected.path, "smoked egg");
close(selected.perHarvest, -300);
close(selected.daysPerHarvest, 0.9);
const withRaw = Costs.harvest(plan, routes, {
  coalPrice: 250,
  selectedMethods: new Set(["raw", "smoker"]),
});
assert.equal(withRaw.path, "直接出售");
close(withRaw.perHarvest, 100);
assert.equal(
  Costs.harvest(plan, routes, { coalPrice: 15, selectedMethods: new Set() }),
  null,
);
assert.throws(
  () => Costs.harvest(plan, routes, { coalPrice: 250 }),
  /ways require a Set/,
);
assert.equal(
  Costs.harvest(plan, routes, {
    coalPrice: 250,
    selectedMethods: new Set(["missing"]),
  }),
  null,
);
assert.equal(
  Costs.harvest([...plan, { item: "missing", amount: 1, raw: 10 }], routes, {
    coalPrice: 250,
    selectedMethods: new Set(["smoker"]),
  }),
  null,
);
const chain = {
  ...jar,
  selectionId: "chain:smoker|jar",
  machines: ["smoker", "jar"],
  net: 200,
  path: "explicit two-step",
};
const richer = { egg: [smoker, jar, chain] };
close(
  Costs.harvest(plan, richer, {
    coalPrice: 15,
    selectedMethods: new Set(["smoker", "jar"]),
  }).perHarvest,
  170,
);
close(
  Costs.harvest(plan, richer, {
    coalPrice: 15,
    selectedMethods: new Set(["chain:smoker|jar"]),
  }).perHarvest,
  400,
);
close(
  Costs.harvest(plan, richer, {
    coalPrice: 15,
    selectedMethods: new Set(["raw", "smoker", "jar", "chain:smoker|jar"]),
  }).perHarvest,
  400,
);
const multi = [
  ...plan,
  { item: "unprocessed", name: "Second output", amount: 0.5, raw: 100 },
];
assert.equal(
  Costs.harvest(multi, richer, {
    coalPrice: 15,
    selectedMethods: new Set(["jar"]),
  }),
  null,
);
close(
  Costs.harvest(multi, richer, {
    coalPrice: 15,
    selectedMethods: new Set(["raw", "jar"]),
  }).perHarvest,
  190,
);
assert.equal(
  JSON.stringify(routes),
  before,
  "Repeated prices never mutate reference routes",
);
close(
  Costs.seasonal(expensive, {
    kind: "作物",
    kindId: "crop",
    regrow: 0,
    harvests: 3,
    cost: 20,
    seedCost: 20,
  }).net,
  360,
);
close(
  Costs.seasonal(expensive, {
    kind: "作物",
    kindId: "crop",
    regrow: 3,
    harvests: 3,
    cost: 20,
    seedCost: 20,
  }).net,
  400,
);
close(
  Costs.seasonal(expensive, {
    kind: "果树",
    kindId: "fruit-tree",
    regrow: 1,
    harvests: 28,
    cost: null,
    seedCost: null,
  }).net,
  3920,
);
assert.equal(
  Costs.seasonal(expensive, {
    kind: "作物",
    kindId: "crop",
    regrow: 0,
    harvests: 3,
    cost: null,
    seedCost: null,
  }).net,
  null,
);
// 显式归一化的零支出优先于未知值和材料获取参考值。
// 空值及显示标签保留各自语义，模型只使用显式成本。
close(
  Costs.seasonal(expensive, {
    kind: "作物",
    kindId: "crop",
    regrow: 0,
    harvests: 3,
    cost: 25,
    seedCost: 0,
  }).net,
  420,
);
close(
  Costs.seasonal(expensive, {
    kind: "作物",
    kindId: "crop",
    regrow: 3,
    harvests: 3,
    cost: null,
    seedCost: 0,
  }).net,
  420,
);
close(
  Costs.summary(expensive, {
    kind: "作物",
    kindId: "crop",
    harvests: 3,
    regrow: 0,
    growth: 7,
    cost: 25,
    seedCost: 0,
  }).stableNet,
  20,
);
close(
  Costs.summary(expensive, {
    kind: "果树",
    kindId: "fruit-tree",
    harvests: 28,
    regrow: 1,
    growth: 28,
    cost: null,
    seedCost: null,
  }).seasonDaily,
  140,
);
close(
  Costs.summary(expensive, {
    kind: "作物",
    kindId: "crop",
    harvests: 3,
    regrow: 0,
    growth: 7,
    cost: 20,
    seedCost: 20,
  }).stableNet,
  120 / 7,
);
close(
  Costs.summary(expensive, {
    kind: "灌木",
    kindId: "bush",
    harvests: 4,
    regrow: 0,
    growth: 112,
    cost: 5000,
    seedCost: 5000,
  }).stableNet,
  20,
);
assert.throws(
  () =>
    Costs.seasonal(expensive, {
      kind: "作物",
      kindId: "crop",
      regrow: 0,
      harvests: 3,
      cost: null,
    }),
  /explicit normalized seed expense/,
);
assert.throws(
  () =>
    Costs.summary(expensive, {
      kind: "作物",
      kindId: "crop",
      regrow: 0,
      harvests: 3,
      growth: 7,
      seedCost: NaN,
    }),
  /explicit normalized seed expense/,
);
// 显示类别可能经过翻译、彼此矛盾或缺失。
// 投入成本和长期收入按所需来源分类确定。
for (const label of ["Translated crop", "果树", "作物", undefined]) {
  const crop = {
    kindId: "crop",
    growth: 7,
    regrow: 0,
    harvests: 3,
    seedCost: 20,
  };
  if (label !== undefined) {
    crop.kind = label;
  }
  assert.equal(Costs.seasonal(expensive, crop).net, 360);
  assert.equal(Costs.summary(expensive, crop).stableNet, 120 / 7);
  for (const kindId of ["fruit-tree", "bush"]) {
    const wood = { ...crop, kindId, harvests: 4, seedCost: 5000 };
    assert.equal(Costs.seasonal(expensive, wood).net, 560);
    assert.equal(Costs.summary(expensive, wood).stableNet, 20);
  }
}
for (const value of [
  undefined,
  null,
  false,
  0,
  {},
  [],
  ["crop"],
  "",
  "crop ",
  "Crop",
  "作物",
  "tree",
  "unknown",
]) {
  const invalid = {
    kind: "作物",
    kindId: value,
    regrow: 0,
    harvests: 3,
    growth: 7,
    seedCost: 20,
  };
  for (const call of [
    () => Costs.kindId(invalid),
    () => Costs.seasonal(expensive, invalid),
    () => Costs.seasonal(null, invalid),
    () => Costs.summary(expensive, invalid),
  ]) {
    assert.throws(call, /explicit planting kindId/);
  }
}
for (const invalid of [null, undefined, [], false]) {
  assert.throws(() => Costs.kindId(invalid), /explicit planting kindId/);
}
assert.equal(
  Costs.seasonal(null, { kindId: "crop" }),
  null,
  "Valid current metadata keeps an inapplicable method null",
);
// 即使最终产物继续陈酿，上游按每份投入分摊的煤炭费用仍应保留。
close(RouteCosts.netAfterCoal(base, 394, 250), 300);
console.log(
  "PASS: crop coal-cost, route choice, units, seasonal/woody and aging expectations.",
);

require("./check-crop-content.cjs");
