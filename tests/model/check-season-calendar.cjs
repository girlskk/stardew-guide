"use strict";
// Independent local-day simulation, including explicitly estimated mature windows.
const assert = require("node:assert/strict");
const Calendar = require("../../web/core/domains/crops/season-calendar.mjs");
const Model = require("../../web/core/domains/crops/planting-model.mjs");
const modes = ["new-each-season", "continuous-regrowth"];
const plan = (
  season = "all",
  changes = {},
  seasons = ["spring", "summer"],
  startDay = 1,
  mode = "continuous-regrowth",
) =>
  Calendar.evaluate(
    { days: 13, regrow: 4, seedCost: 80, ...changes },
    seasons,
    { season, startDay, mode },
  );
const income = (value) =>
  Model.seasonalResult(
    {
      perHarvest: 100,
      daysPerHarvest: 0.5,
      workPerHarvest: { jar: { days: 0.5, batches: 1 } },
      path: "原生规则",
    },
    value,
  );
const spring = plan("spring");
const summer = plan("summer");
const mean = plan();
assert.deepEqual(
  [
    spring.harvests,
    spring.seeds,
    summer.harvests,
    summer.seeds,
    mean.harvests,
    mean.seeds,
  ],
  [4, 1, 7, 0, 5.5, 0.5],
);
assert.deepEqual(
  [income(spring).net, income(summer).net, income(mean).net],
  [320, 700, 510],
);
assert.equal(income(mean).totalDays, 2.75);
assert.equal(income(mean).seasonTotals.totalDays, 5.5);
assert.equal(income(mean).bySeason.summer.net, 700);
assert.deepEqual(Object.keys(summer.bySeason), ["summer"]);
assert.deepEqual(summer.totals, { harvests: 7, seeds: 0, activeDays: 28 });
assert.equal(Object.hasOwn(mean, "runs"), false);
const fresh = plan("all", {}, undefined, 1, "new-each-season");
assert.deepEqual([fresh.harvests, fresh.seeds, income(fresh).net], [4, 1, 320]);
assert.deepEqual(
  Object.values(fresh.bySeason).map((value) => value.calculation),
  ["new", "new"],
);
for (const mode of modes) {
  for (const regrow of [-1, 0]) {
    const single = plan(
      "all",
      { days: 4, regrow, seedCost: 2 },
      undefined,
      1,
      mode,
    );
    assert.deepEqual(
      Object.values(single.bySeason).map((value) => [
        value.harvests,
        value.seeds,
      ]),
      [
        [6, 6],
        [6, 6],
      ],
    );
    assert.equal(
      Model.seasonalResult({ perHarvest: 20, daysPerHarvest: 0 }, single).net,
      108,
    );
    assert(
      Object.values(single.bySeason).every(
        (value) => value.calculation === "new",
      ),
    );
  }
}
const gaps = plan("all", {}, ["fall", "spring"]);
assert.deepEqual(Object.keys(gaps.bySeason), ["spring", "fall"]);
assert.deepEqual(
  Object.values(gaps.bySeason).map((value) => value.runStart),
  ["spring", "fall"],
);
assert.equal(gaps.harvests, 4);
const cross = plan("all", {}, ["spring", "winter"]);
assert.equal(cross.bySeason.spring.calculation, "regrowth");
assert.equal(cross.bySeason.spring.runStart, "winter");
assert.equal(cross.bySeason.winter.calculation, "new");
for (const mode of modes) {
  const impossible = plan(
    "all",
    { days: 30, regrow: -1, seedCost: 8 },
    ["spring", "winter"],
    1,
    mode,
  );
  assert.deepEqual(impossible.totals, {
    harvests: 0,
    seeds: 2,
    activeDays: 56,
  });
  assert.equal(income(impossible).net, -8);
}
const four = plan(
  "all",
  { days: 28, regrow: 56 },
  [...Calendar.SEASONS].reverse(),
);
assert.deepEqual(
  Object.values(four.bySeason).map((value) => value.calculation),
  ["new", "regrowth", "regrowth", "regrowth"],
);
assert.deepEqual(four.totals, { harvests: 0, seeds: 1, activeDays: 112 });
assert(
  Object.values(four.bySeason).every((value) => value.runStart === "spring"),
);
assert.equal(income(plan("spring", { seedCost: null })).net, null);
assert.equal(income(plan("summer", { seedCost: null })).net, 700);
assert.equal(income(plan("all", { seedCost: null })).net, null);
assert.equal(
  income(plan("summer", { seedCost: null }, undefined, 1, "new-each-season"))
    .net,
  null,
);
const late = plan("all", {}, undefined, 28);
assert.deepEqual(late.bySeason.spring, {
  harvests: 0,
  seeds: 1,
  activeDays: 1,
  calculation: "new",
  startDay: 28,
  runStart: "spring",
});
assert.deepEqual(late.bySeason.summer, {
  harvests: 7,
  seeds: 0,
  activeDays: 28,
  calculation: "regrowth",
  startDay: 1,
  runStart: "spring",
});
assert.equal(income(late).net, 310);
assert.deepEqual(
  [
    plan("summer", {}, undefined, 28).harvests,
    plan("summer", {}, undefined, 28).activeDays,
  ],
  [0, 1],
);
assert.equal(income(plan("summer", { seedCost: null }, undefined, 28)).net, 0);
const tenth = plan("all", {}, undefined, 10);
const summerTenth = plan("summer", {}, undefined, 10);
assert.deepEqual(
  [tenth.bySeason.spring.harvests, tenth.bySeason.summer.harvests],
  [2, 7],
);
assert.deepEqual(
  [summerTenth.harvests, summerTenth.activeDays, income(summerTenth).net],
  [4, 19, 400],
);
assert.equal(income(tenth).net, 410);
assert.equal(
  income(tenth).daily,
  820 / 47,
  "All daily income uses total profit over total operating days",
);
const freshTenth = plan("all", {}, undefined, 10, "new-each-season");
assert.deepEqual(
  Object.values(freshTenth.bySeason).map((value) => value.startDay),
  [10, 10],
);
assert.equal(freshTenth.harvests, 2);
assert.equal(plan("spring", { days: 1 }, undefined, 27).harvests, 1);
assert.equal(
  income(plan("all", { days: 90, regrow: -1 }, undefined, 28)).net,
  -80,
);
assert.equal(plan("winter"), null);
assert.equal(
  Calendar.evaluate(null, [], {
    season: "all",
    startDay: 1,
    mode: "continuous-regrowth",
  }),
  null,
);

function reference(growth, seasons, query, startDay, mode) {
  const expected = {};
  for (const season of query === "all"
    ? Calendar.SEASONS.filter((value) => seasons.includes(value))
    : [query]) {
    const previous =
      Calendar.SEASONS[(Calendar.SEASONS.indexOf(season) + 3) % 4];
    const inherited =
      mode === "continuous-regrowth" &&
      growth.regrow > 0 &&
      seasons.includes(previous) &&
      !(seasons.length === 4 && season === "spring");
    const first = inherited && query === "all" ? 1 : startDay;
    let anchor = season;
    let harvests = 0;
    let seeds = 0;
    if (inherited) {
      if (seasons.length === 4) {
        anchor = "spring";
      } else {
        while (
          seasons.includes(
            Calendar.SEASONS[(Calendar.SEASONS.indexOf(anchor) + 3) % 4],
          )
        ) {
          anchor = Calendar.SEASONS[(Calendar.SEASONS.indexOf(anchor) + 3) % 4];
        }
      }
      let progress = 0;
      for (let day = first; day <= 28; day++) {
        progress++;
        if (progress === growth.regrow) {
          harvests++;
          progress = 0;
        }
      }
    } else {
      seeds = 1;
      let remaining = growth.days;
      for (let day = first + 1; day <= 28; day++) {
        remaining--;
        if (remaining !== 0) {
          continue;
        }
        harvests++;
        if (growth.regrow > 0) {
          remaining = growth.regrow;
        } else if (day + growth.days <= 28) {
          seeds++;
          remaining = growth.days;
        } else {
          break;
        }
      }
    }
    expected[season] = {
      harvests,
      seeds,
      activeDays: 29 - first,
      calculation: inherited ? "regrowth" : "new",
      startDay: first,
      runStart: anchor,
    };
  }
  return expected;
}
let allWindows = 0;
let singleWindows = 0;
for (let mask = 1; mask < 16; mask++) {
  for (const mode of modes) {
    for (const days of [1, 4, 13, 28, 30, 113]) {
      for (const regrow of [-1, 0, 1, 4, 56]) {
        for (const startDay of [1, 10, 28]) {
          const seasons = Calendar.SEASONS.filter(
            (season, index) => mask & (1 << index),
          );
          const growth = { days, regrow, seedCost: 2 };
          const before = JSON.stringify({ growth, seasons });
          for (const season of ["all", ...seasons]) {
            const actual = Calendar.evaluate(growth, seasons, {
              season,
              startDay,
              mode,
            });
            const expected = reference(growth, seasons, season, startDay, mode);
            const count = Object.keys(expected).length;
            assert.deepEqual(
              actual.bySeason,
              expected,
              JSON.stringify({ mask, days, regrow, startDay, mode, season }),
            );
            assert.equal(actual.mode, mode);
            assert.equal(actual.seasonCount, count);
            for (const key of ["harvests", "seeds", "activeDays"]) {
              const total = Object.values(expected).reduce(
                (sum, value) => sum + value[key],
                0,
              );
              assert.equal(actual.totals[key], total);
              assert.equal(actual[key], total / count);
            }
            for (const entry of Object.values(actual.bySeason)) {
              assert.deepEqual(Object.keys(entry), [
                "harvests",
                "seeds",
                "activeDays",
                "calculation",
                "startDay",
                "runStart",
              ]);
            }
            if (season === "all") {
              allWindows++;
            } else {
              singleWindows++;
            }
          }
          assert.equal(JSON.stringify({ growth, seasons }), before);
        }
      }
    }
  }
}
for (const seasons of [[], ["spring", "spring"], ["春季"], [null], Array(1)]) {
  assert.throws(
    () =>
      Calendar.evaluate({ days: 4, regrow: 0, seedCost: 0 }, seasons, {
        season: "all",
        startDay: 1,
        mode: "new-each-season",
      }),
    /native season/,
  );
}
for (const startDay of [true, 0, 29, 1.5, "1"]) {
  assert.throws(() => plan("all", {}, undefined, startDay), /planting day/);
}
for (const changes of [
  { days: true },
  { days: 0 },
  { regrow: 1.2 },
  { seedCost: undefined },
  { seedCost: -1 },
]) {
  assert.throws(() => plan("all", changes), /Season calendar/);
}
for (const mode of [null, "", "continuous", "new", true, []]) {
  assert.throws(() => plan("all", {}, undefined, 1, mode), /planting mode/);
}
assert.throws(
  () =>
    Calendar.evaluate({ days: 1, regrow: 1, seedCost: 0 }, ["spring"], {
      season: "all",
      startDay: 1,
    }),
  /planting mode/,
);
assert.throws(
  () => Calendar.evaluate(null, [], { season: "all", startDay: 1 }),
  /planting mode/,
);
assert.throws(() => plan("春季"), /season query/);
console.log(
  "PASS explicit season planning: " +
    allWindows +
    " all-season and " +
    singleWindows +
    (" single-season windows across both modes; independent local " +
      "ticks, query dates, mature estimates, no cross-season single-crop " +
      "carry, winter/spring, finite year, costs and immutability"),
);
