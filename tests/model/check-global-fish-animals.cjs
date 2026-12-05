// Independent examples from Object.getPriceAfterMultipliers/IsBar,
// FarmAnimal cracker exclusion and fish-pond production. No DOM or app fixture.
const assert = require("node:assert/strict");
const Pond = require("../../web/core/domains/fish/pond.mjs");
const Animals = require("../../web/core/domains/animals/planning.js");
const pigPlanning = require("../helpers/pig-planning-fixture.cjs");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const reward = (id, salePrice, category, type = "Basic", extra = {}) => ({
  id,
  salePrice,
  category,
  type,
  ...extra,
});
const none = {};
for (const [item, flags, expected] of [
  [reward("108", 50, -9, "Arch"), { artifactGuide: true }, 150],
  [reward("108", 50, -9, "Arch"), { gemologist: true }, 50],
  [reward("557", 120, -12), { gemologist: true, artifactGuide: true }, 156],
  [reward("74", 2000, -2), { gemologist: true }, 2600],
  [
    reward("337", 1000, -15, "Basic", { isBar: true }),
    { blacksmith: true },
    1500,
  ],
  [
    reward("910", 3000, -15, "Basic", { isBar: true }),
    { blacksmith: true },
    4500,
  ],
  [reward("386", 100, -15), { blacksmith: true }, 100],
  [reward("725", 200, -27), { tapper: true }, 250],
  [reward("725", 200, -27), { artisan: true }, 200],
  [reward("814", 500, -26), { artisan: true }, 700],
  [
    reward("812", 130, -23),
    { artisan: true, gemologist: true, artifactGuide: true },
    130,
  ],
  [reward("296", 5, -79), { bearKnowledge: true }, 15],
  [reward("399", 40, -81), { susan: true }, 40], // Susan wine reward is not spring-onion mastery (3910979).
  [reward("109", 25, -9, "Arch"), { artifactGuide: true }, 75],
  [
    reward("428", 470, -26, "Basic", { rancherEligible: true }),
    { rancher: true },
    564,
  ],
  [
    reward("440", 340, -18, "Basic", { rancherEligible: true }),
    { rancher: true },
    408,
  ],
  [
    reward("305", 65, -5, "Basic", { rancherEligible: true }),
    { rancher: true },
    78,
  ],
  [
    reward("Cornucopia_Butter", 200, -26, "Basic", { rancherEligible: false }),
    { rancher: true },
    200,
  ],
  [
    reward("Cornucopia_Butter", 200, -26, "Basic", { rancherEligible: false }),
    { artisan: true },
    280,
  ],
  [
    reward("428", 470, -26, "Basic", { rancherEligible: true }),
    { artisan: true },
    658,
  ],
  [reward("717", 100, -4), { fishingProfession: 0 }, 100],
  [reward("717", 100, -4), { fishingProfession: 1 }, 125],
  [reward("717", 100, -4), { fishingProfession: 2 }, 150],
  [
    reward("FlashShifter.StardewValleyExpandedCP_Frog", 100, -4),
    { fishingProfession: 2 },
    150,
  ],
  [reward("812", 130, -23), { fishingProfession: 2 }, 130],
]) {
  assert.equal(
    Pond.salePrice(item, flags),
    expected,
    item.id + " effect/exclusion",
  );
}
const trapper = Conditions.selectProfession(
  Conditions.defaults(),
  "fishing",
  5,
  "7",
);
assert.equal(
  Pond.salePrice(reward("717", 100, -4), Conditions.derive(trapper)),
  100,
  "Trapper does not imply a fish sale profession",
);
assert.equal(Pond.productionMultiplier(none), 1);
assert.equal(Pond.productionMultiplier({ goldenCracker: true }), 2);
const fish = {
  rewards: [
    {
      ...reward("108", 50, -9, "Arch"),
      reachable: true,
      roe: false,
      min: 1,
      max: 1,
    },
  ],
  byPopulation: { 10: { probabilities: [0.1] } },
};
assert.equal(Pond.materialIncome(fish, 10, none)[0].value, 5);
assert.equal(
  Pond.materialIncome(fish, 10, { artifactGuide: true, goldenCracker: true })[0]
    .value,
  30,
);
const clothPond = {
  rewards: [
    {
      ...reward("428", 470, -26, "Basic", { rancherEligible: true }),
      reachable: true,
      roe: false,
      min: 1,
      max: 1,
    },
  ],
  byPopulation: { 10: { probabilities: [0.1] } },
};
assert.ok(
  Math.abs(
    Pond.materialIncome(clothPond, 10, {
      rancher: true,
      goldenCracker: true,
    })[0].value - 112.8,
  ) < 1e-9,
  "Rancher daily material income shares cracker multiplier",
);
const D = {
  pigPlanning,
  objects: {
    176: { name: "Egg", price: 50, category: -5, rancherEligible: true },
    430: { name: "Truffle", price: 625, category: -17, rancherEligible: false },
    399: {
      name: "Spring Onion",
      price: 40,
      category: -81,
      rancherEligible: false,
    },
  },
  routes: {},
};
const M = Animals.create(D);
const s = {
  days: 28,
  friendship: 1000,
  quality: "0",
  devices: [],
  hayDays: 0,
  hayPrice: 0,
  pigForageDaysPerSeason: 28,
  truffles: 3,
  foragingLevel: 0,
  luck: 0,
};
const chicken = {
  id: "White Chicken",
  name: "Chicken",
  pack: "V",
  House: "Coop",
  DaysToProduce: 1,
  FriendshipForFasterProduce: -1,
  ProfessionForFasterProduce: -1,
  ProduceItemIds: [{ ItemId: "176" }],
  DeluxeProduceItemIds: [],
  GrassEatAmount: 1,
  CanEatGoldenCrackers: true,
};
const pig = {
  ...chicken,
  id: "Pig",
  ProduceItemIds: [{ ItemId: "430" }],
  CanEatGoldenCrackers: true,
};
assert.equal(M.sale("176", 0, { rancher: true }), 60);
assert.equal(M.animal(chicken, s).units, 28);
assert.equal(M.animal(chicken, { ...s, cracker: true }).units, 56);
assert.equal(
  M.animal({ ...chicken, CanEatGoldenCrackers: false }, { ...s, cracker: true })
    .units,
  28,
);
assert.equal(
  M.animal(pig, { ...s, cracker: true }).units,
  84,
  "Pig excluded even if input capability is true",
);
assert.equal(
  M.animal(pig, { ...s, cracker: true, gatherer: true }).units,
  100.8,
);
assert.equal(
  M.animal(pig, { ...s, cracker: true, pigForageDaysPerSeason: 0 }).units,
  0,
);
assert.equal(
  M.sale("430", 4, { rancher: true }),
  1250,
  "Rancher does not affect forage truffle",
);
assert.equal(
  M.sale("399", 0, { susan: true }),
  40,
  "Susan wine reward does not imply spring-onion mastery",
);
assert.equal(
  M.animal(chicken, { ...s, hayDays: 10, hayPrice: 50 }).feed,
  500,
  "Ten fed days use the explicit shared hay unit cost",
);
assert.equal(
  M.animal(chicken, { ...s, hayDays: 10, hayPrice: 50 }).raw,
  900,
  "Hay cost is deducted from the 28-day raw return",
);
assert.equal(
  M.animal(
    { ...chicken, GrassEatAmount: 0 },
    { ...s, hayDays: 28, hayPrice: 50 },
  ).feed,
  0,
  "Animals that do not eat incur no hay expense",
);
// Data_FarmAnimals vanilla Duck: two-day production and 1.01 daily-luck
// multiplier. FarmAnimal.dayUpdate replaces the egg when deluxe succeeds.
const duckModel = Animals.create({
  pigPlanning,
  objects: {
    442: { name: "Duck Egg", price: 95, category: -5, rancherEligible: true },
    444: {
      name: "Duck Feather",
      price: 250,
      category: -18,
      rancherEligible: true,
    },
  },
  routes: {},
});
const duck = {
  ...chicken,
  id: "Duck",
  DaysToProduce: 2,
  ProduceItemIds: [{ ItemId: "442" }],
  DeluxeProduceItemIds: [{ ItemId: "444" }],
  DeluxeProduceCareDivisor: 4750,
  DeluxeProduceMinimumFriendship: 200,
  DeluxeProduceLuckMultiplier: 1.01,
};
assert.ok(
  Math.abs(
    duckModel.animal(duck, { ...s, luck: 0.05 }).raw -
      duckModel.animal(duck, s).raw -
      109.585,
  ) < 1e-9,
  "Daily luck adds 0.0505 feather probability per two-day collection",
);
assert.deepEqual(
  duckModel.animal(duck, { ...s, friendship: 199, luck: 0.1 }).products,
  [
    { itemId: "442", probability: 1 },
    { itemId: "444", probability: 0 },
  ],
  "Daily luck does not bypass the deluxe friendship requirement",
);
assert.equal(
  M.animal(pig, { ...s, luck: 0.1 }).units,
  84,
  "Daily luck does not change the explicit truffle quantity assumption",
);
// Cornucopia deluxe smoker's normal smoked egg: 100g output and one coal.
const smoker = Animals.create({
  pigPlanning,
  objects: {
    Cornucopia_SmokedEgg: {
      name: "Smoked Egg",
      price: 100,
      category: -26,
      rancherEligible: false,
    },
    382: { name: "Coal", price: 15, category: -15, rancherEligible: false },
  },
  routes: {},
});
const smokedEgg = {
  output: "Cornucopia_SmokedEgg",
  price: 100,
  quality: 0,
  amount: 1,
  fuels: [["382", 1]],
};
assert.equal(
  smoker.routeValue(smokedEgg, { coal: 25 }),
  75,
  "Coal input uses the configured cost rather than its 15g sale value",
);
assert.equal(
  smoker.routeValue(smokedEgg, { coal: 250 }),
  -150,
  "Shared default coal expense can make a smoking route unprofitable",
);
assert.equal(
  smoker.routeValue(smokedEgg, { coal: 25, artisan: true }),
  115,
  "Artisan output multiplier is applied before deducting coal",
);
console.log(
  "PASS: independent fish reward pricing, production and animal " +
    "cracker/profession, hay, daily-luck and coal examples.",
);
require("./check-fish-income.cjs");
