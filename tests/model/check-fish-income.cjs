// Independent numeric expectations for pure smoking and pond projections.
"use strict";
const assert = require("node:assert/strict");
const Smoke = require("../../web/core/domains/fish/smoking.mjs");
const Pond = require("../../web/core/domains/fish/pond.mjs");
const close = (value, expected) =>
  assert(Math.abs(value - expected) < 1e-10, `${value} != ${expected}`);
const fish = {
  id: "fish:stable",
  name: "A fish",
  prices: [
    [10, 12, 15, 20],
    [12, 15, 18, 25],
    [15, 18, 22, 30],
  ],
  riveraPrices: [
    [20, 24, 30, 40],
    [25, 30, 37, 50],
    [30, 37, 45, 60],
  ],
  smoked: [
    [
      [20, 24, 30, 40],
      [25, 30, 37, 50],
      [30, 37, 45, 60],
    ],
    [
      [28, 33, 42, 56],
      [35, 42, 51, 70],
      [42, 51, 63, 84],
    ],
  ],
  riveraSmoked: [
    [
      [40, 48, 60, 80],
      [50, 60, 74, 100],
      [60, 74, 90, 120],
    ],
    [
      [56, 67, 84, 112],
      [70, 84, 103, 140],
      [84, 103, 126, 168],
    ],
  ],
};
const before = JSON.stringify(fish);
for (const profession of [0, 1, 2]) {
  for (const artisan of [false, true]) {
    for (const rivera of [false, true]) {
      for (const coalPrice of [0, 17.5, 250]) {
        const values = Smoke.project([fish], [0, 1, 2, 3], {
          profession,
          artisan,
          rivera,
          coalPrice,
        });
        assert.deepEqual(
          values.map((value) => value.quality),
          [0, 1, 2, 3],
        );
        for (const value of values) {
          const raw = (rivera ? fish.riveraPrices : fish.prices)[profession][
            value.quality
          ];
          const smoked = (rivera ? fish.riveraSmoked : fish.smoked)[
            artisan ? 1 : 0
          ][profession][value.quality];
          assert.equal(value.raw, raw);
          assert.equal(value.smoked, smoked);
          assert.equal(value.net + coalPrice, smoked);
          assert.equal(value.gain + raw + coalPrice, smoked);
          assert.equal(value.id, fish.id);
        }
      }
    }
  }
}
assert.equal(
  Smoke.project([fish], [0], {
    profession: 0,
    artisan: false,
    rivera: false,
    coalPrice: 10,
  })[0].gain,
  0,
);
assert.equal(JSON.stringify(fish), before);
const reward = (id, min, max, population, extra = {}) => ({
  id,
  name: id,
  roe: false,
  reachable: true,
  min,
  max,
  population,
  salePrice: 10,
  category: 0,
  type: "Basic",
  ...extra,
});
const pond = {
  id: "pond:stable",
  name: "Pond",
  pack: "V",
  maxPopulation: 5,
  roePrice: 50,
  agedPrice: 100,
  artisanAgedPrice: 140,
  agedMinutes: 4000,
  breeds: true,
  spawnDays: 3,
  rewards: [
    reward("material", 1, 3, 1),
    reward("material", 10, 10, 5),
    reward("roe", 2, 2, 1, { roe: true, extraRoe: true }),
    reward("waiting", 5, 5, 5),
    reward("unreachable", 1, 1, 10, { reachable: false }),
  ],
  byPopulation: {
    1: { roeMean: 0.5, probabilities: [0.1, 0, 0.2, 0, 0] },
    5: { roeMean: 1, probabilities: [0.1, 0.3, 0.4, 0, 0] },
  },
};
const original = JSON.stringify(pond);
const base = Pond.economy(pond, 5, {});
const boost = Pond.economy(pond, 5, { artisan: true, goldenCracker: true });
assert.equal(Pond.population(pond, 0), 5);
assert.equal(Pond.population(pond, 10), 5);
assert.equal(Pond.population(pond, 1), 1);
for (const requested of [-1, 1.5, 11, null, "5", NaN]) {
  assert.throws(() => Pond.population(pond, requested), /current integer/);
}
assert.equal(base.hasRoe, true);
assert.equal(base.roeMean, 1);
assert.equal(base.roeRawIncome, 50);
assert.equal(base.roeIncome, 100);
assert.equal(base.materialIncome, 32);
assert.equal(base.rawIncome, 82);
assert.equal(base.income, 132);
assert.equal(base.gain, 50);
assert.equal(base.processing, 2.5);
assert.equal(base.spawn, 3);
assert.equal(base.materialValues.length, 2);
assert.equal(boost.roeMean, 2);
assert.equal(boost.roeRawIncome, 100);
assert.equal(boost.roeIncome, 280);
assert.equal(boost.materialIncome, 64);
assert.equal(boost.income, 344);
assert.equal(boost.gain, 180);
const limited = Pond.materials(pond, 1, {});
const full = Pond.materials(pond, 5, {});
const double = Pond.materials(pond, 5, { goldenCracker: true });
assert.deepEqual(
  full.map((value) => value.id),
  ["material", "roe", "waiting"],
  "Stable ID merges alternative rewards and excludes unreachable rules",
);
const material = full[0];
close(material.chance, 0.4);
close(material.mean, 3.2);
close(material.fullMean, 3.2);
close(material.quantityMean, 8);
assert.equal(material.minimum, 1);
assert.deepEqual(material.quantities, [1, 2, 3, 10]);
assert.equal(material.quantityMin, 1);
assert.equal(material.quantityMax, 10);
assert.equal(material.wait, 2.5);
assert.equal(material.statusCode, "ready");
close(limited[0].quantityMean, 2);
close(limited[0].mean, 0.2);
assert.deepEqual(limited[0].quantities, [1, 2, 3]);
close(limited[0].fullMean, 3.2);
close(full[1].mean, 0.9);
close(full[1].quantityMean, 2.25);
assert.equal(full[1].extra, true);
assert.deepEqual(full[1].quantities, [2]);
assert.equal(limited[2].statusCode, "waiting");
assert.equal(full[2].statusCode, "zeroChance");
assert.equal(full[2].quantityMean, null);
assert.equal(full[2].wait, Infinity);
assert.deepEqual(full[2].quantities, []);
for (let index = 0; index < full.length; index++) {
  const a = full[index];
  const b = double[index];
  assert.equal(b.chance, a.chance);
  close(b.mean, 2 * a.mean);
  close(b.fullMean, 2 * a.fullMean);
  if (a.quantityMean !== null) {
    close(b.quantityMean, 2 * a.quantityMean);
  }
}
const detail = Pond.detail(pond, 1, { goldenCracker: true });
assert.equal(detail[2].min, 4);
assert.equal(detail[2].max, 4);
assert.equal(detail[2].salePrice, 50);
assert.equal(detail[2].chance, 0.2);
assert.equal(detail[2].fullChance, 0.4);
assert.equal(detail[3].statusCode, "waiting");
assert.equal(detail[4].statusCode, "unreachable");
const altered = {
  ...pond,
  rewards: pond.rewards.map((value) => ({
    ...value,
    name: "Translated " + value.name,
  })),
  name: "Translated fish",
};
assert.deepEqual(
  Pond.materials(altered, 5, {}).map(({ id, chance, quantityMean }) => ({
    id,
    chance,
    quantityMean,
  })),
  full.map(({ id, chance, quantityMean }) => ({ id, chance, quantityMean })),
  "Translated labels do not change quantity identity or probability",
);
for (const direction of [-1, 1]) {
  const sorted = [...full].sort((a, b) =>
    Pond.compareQuantity(a, b, direction),
  );
  assert.equal(sorted.at(-1).id, "waiting");
  const low = { quantityMean: 2, quantityMin: 1, quantityMax: 3 };
  const high = { quantityMean: 2, quantityMin: 2, quantityMax: 2 };
  assert.equal(
    Math.sign(Pond.compareQuantity(low, high, direction)),
    -direction,
  );
}
const noRoe = Pond.economy(
  {
    ...pond,
    breeds: false,
    rewards: pond.rewards.filter((value) => !value.roe),
    byPopulation: { 5: { roeMean: 0, probabilities: [0.1, 0.3, 0, 0] } },
  },
  5,
  {},
);
assert.equal(noRoe.hasRoe, false);
assert.equal(noRoe.processing, 0);
assert.equal(noRoe.spawn, Infinity);
assert.equal(
  JSON.stringify(pond),
  original,
  "Income, detail, quantity projection and sorting never mutate captured rules",
);
console.log(
  "PASS fish income: smoking conditions and coal, pond capacity, " +
    "economy, weighted material quantity, extra roe, crackers, missing " +
    "production, detail prices, labels, null-last sorting and immutable " +
    "source",
);
