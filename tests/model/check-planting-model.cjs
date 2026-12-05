// Independent calendar/expense examples and optional complete published data checks.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const Model = require("../../web/core/domains/crops/planting-model.mjs");
const State = require("../../web/pc/features/crops/planting-state.js");
const window = (growth, startDay) =>
  Model.seasonalCalendar(growth, ["spring"], {
    season: "spring",
    startDay,
    mode: "new-each-season",
  });
const counts = (value) =>
  value === null
    ? null
    : Object.fromEntries(
        ["days", "regrow", "seedCost", "harvests", "seeds"].map((key) => [
          key,
          value[key],
        ]),
      );
const close = (actual, expected, label = "") => {
  if (expected === null) {
    return assert.equal(actual, null, label);
  }
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) < 1e-7,
    `${label}: ${actual} != ${expected}`,
  );
};
const growth = { days: 4, regrow: -1, seedCost: 20 };
assert.deepEqual(counts(window(growth, 1)), {
  ...growth,
  harvests: 6,
  seeds: 6,
});
assert.deepEqual(counts(window(growth, 24)), {
  ...growth,
  harvests: 1,
  seeds: 1,
});
assert.deepEqual(counts(window(growth, 25)), {
  ...growth,
  harvests: 0,
  seeds: 1,
});
assert.deepEqual(counts(window(growth, 28)), {
  ...growth,
  harvests: 0,
  seeds: 1,
});
const repeating = { days: 13, regrow: 4, seedCost: 80 };
assert.deepEqual(counts(window(repeating, 1)), {
  ...repeating,
  harvests: 4,
  seeds: 1,
});
assert.deepEqual(counts(window(repeating, 16)), {
  ...repeating,
  harvests: 0,
  seeds: 1,
});
assert.equal(window(null, 1), null);
const value = {
  perHarvest: 100,
  net: 480,
  daysPerHarvest: 0.75,
  batchDays: [0.75],
  workPerHarvest: { jar: { days: 0.75, batches: 2 } },
  path: "Jar",
  time: "1200 minutes",
};
const season = Model.seasonalResult(value, window(growth, 1), 1);
close(season.net, 480);
close(season.daily, 480 / 28);
close(season.totalDays, 4.5);
assert.deepEqual(season.work, [{ machineId: "jar", days: 4.5, batches: 12 }]);
assert.equal(season.hasBulkWork, false);
close(Model.seasonalResult(value, window(growth, 25), 25).net, -20);
assert.equal(
  Model.seasonalResult(value, window({ ...growth, seedCost: null }, 1)).net,
  null,
);
close(
  Model.seasonalResult(value, window({ ...growth, seedCost: 0 }, 1)).net,
  600,
);
close(Model.seasonalResult(value, window(repeating, 1), 1).net, 320);
assert.equal(Model.seasonalResult(null, growth, 1), null);
close(Model.stableGrowthResult(growth, value).stableNet, 20);
close(Model.stableGrowthResult(repeating, value).stableNet, 25);
assert.equal(
  Model.stableGrowthResult({ ...growth, seedCost: null }, value).stableNet,
  null,
);
close(
  Model.stableGrowthResult({ ...repeating, seedCost: null }, value).stableNet,
  25,
);
assert.equal(Model.stableGrowthResult(null, value), null);
const fixture = {
  fertilizers: [{ id: "none" }, { id: "465" }],
  selectionDevices: [
    { id: "raw", chain: false, machines: [] },
    { id: "smoker", chain: false, machines: ["smoker"] },
  ],
  plantingMetadata: {
    seed: {
      kind: "作物",
      kindId: "crop",
      regrow: -1,
      harvests: 6,
      seedCost: 20,
    },
  },
  growth: { seed: { none: growth, 465: { ...growth, days: 3 } } },
  agriculturistGrowth: {
    seed: { none: { ...growth, days: 3 }, 465: { ...growth, days: 2 } },
  },
  professions: {
    none: {
      selectionPlans: {
        seed: [{ item: "fruit", name: "Fruit", amount: 1, raw: 50 }],
      },
      selectionRoutes: {
        fruit: [
          {
            selectionId: "smoker",
            machines: ["smoker"],
            net: 100,
            coalUnits: 1,
            coalReferencePrice: 15,
            path: "Smoker",
            time: "Bulk",
            batchDays: 1,
            work: { smoker: { days: 0, batches: 1, bulk: true } },
          },
        ],
      },
    },
  },
  bearProfessions: {
    none: {
      selectionPlans: {
        seed: [{ item: "fruit", name: "Fruit", amount: 1, raw: 150 }],
      },
    },
  },
};
const before = JSON.stringify(fixture);
const methods = Model.professionMethods(fixture);
const evaluate = (data, method, coalPrice = 250) =>
  Model.evaluateSelected(
    data,
    "seed",
    new Set(
      method === "best"
        ? data.selectionDevices.map((device) => device.id)
        : [method],
    ),
    { coalPrice },
  );
const select = (data, ids, coalPrice = 15) =>
  Model.evaluateSelected(data, "seed", new Set(ids), { coalPrice });
close(evaluate(methods, "raw").net, 180);
close(evaluate(methods, "best").perHarvest, 50);
close(evaluate(methods, "smoker").perHarvest, -135);
close(evaluate(methods, "smoker").net, -930);
assert.equal(
  Object.hasOwn(methods, "plants"),
  false,
  "Profession selection does not eagerly derive plant results",
);
const bear = Model.professionMethods(fixture, {
  farmingMode: "none",
  bearKnowledge: true,
});
close(evaluate(bear, "best", 15).perHarvest, 150);
const all = select(methods, ["raw", "smoker"]);
close(all.perHarvest, 100);
close(all.net, 480);
const raw = select(methods, ["raw"]);
assert.equal(
  select(methods, []),
  null,
  "No selected way has no applicable result",
);
assert.equal(
  Model.seasonalResult(raw, null),
  null,
  "A seasonal result requires its explicit current calendar",
);
assert.throws(
  () => Model.evaluateSelected(methods, "seed", undefined, { coalPrice: 15 }),
  /ways require a Set/,
);
assert.throws(
  () => select(methods, ["missing"]),
  /Unknown selected planting way/,
);
assert.throws(
  () => evaluate(methods, "bestSelected"),
  /Unknown selected planting way/,
);
assert.throws(
  () => evaluate(methods, "missing", 15),
  /Unknown selected planting way/,
);
assert.throws(
  () =>
    Model.evaluateSelected(methods, "missing", new Set(["raw"]), {
      coalPrice: 15,
    }),
  /Unknown planting definition/,
);
assert.equal(
  Model.evaluateMethod,
  undefined,
  "The duplicate fixed-method API is retired",
);
assert.equal(Model.repriceMethods, undefined);
assert.equal(Model.selectedHarvest, undefined);
close(raw.perHarvest, 50);
assert.equal(Model.seasonalResult(all, window(growth, 1), 1).hasBulkWork, true);
assert.equal(
  Model.seasonalResult(all, window(growth, 28), 28).hasBulkWork,
  false,
  "No harvest has no bulk work or schedule uncertainty",
);
close(Model.seasonalResult(all, window(growth, 28), 28).totalDays, 0);
assert.equal(
  Model.growthCalendar(fixture, "seed", {
    agriculturist: true,
    fertilizer: "465",
  }).days,
  2,
);
assert.throws(
  () => Model.growthCalendar(fixture, "missing"),
  /native planting kind/,
);
assert.throws(
  () => Model.growthCalendar(fixture, "seed", { fertilizer: "unknown" }),
  /growth fertilizer/,
);
assert.throws(
  () => Model.professionMethods(fixture, { farmingMode: "unknown" }),
  /Unknown farming mode/,
);
assert.equal(
  JSON.stringify(fixture),
  before,
  "Model calls do not mutate source records",
);
for (const kind of ["Changed display", "果树", undefined]) {
  const changed = JSON.parse(before);
  if (kind === undefined) {
    delete changed.plantingMetadata.seed.kind;
  } else {
    changed.plantingMetadata.seed.kind = kind;
  }
  const projected = Model.professionMethods(changed, {
    farmingMode: "none",
    bearKnowledge: false,
  });
  close(evaluate(projected, "raw").net, 180);
  close(evaluate(projected, "smoker").net, -930);
}
for (const kindId of [undefined, null, "作物", "unknown"]) {
  const changed = JSON.parse(before);
  if (kindId === undefined) {
    delete changed.plantingMetadata.seed.kindId;
  } else {
    changed.plantingMetadata.seed.kindId = kindId;
  }
  assert.throws(
    () =>
      evaluate(
        Model.professionMethods(changed, {
          farmingMode: "none",
          bearKnowledge: false,
        }),
        "raw",
      ),
    /explicit planting kindId/,
  );
}
assert.equal(
  Object.hasOwn(Model, "compareProfits"),
  false,
  "Retired display-only rank comparator has no product API",
);
assert.equal(State.startDay(""), 1);
assert.equal(State.startDay(-20), 1);
assert.equal(State.startDay(30), 28);
assert.equal(State.startDay("12"), 12);
assert.equal(Model.matchesObjectSeason(["spring", "summer"], "spring"), true);
assert.equal(Model.matchesObjectSeason(["spring", "summer"], "winter"), false);
assert.equal(Model.matchesObjectSeason([], "all"), true);
assert.equal(
  Model.matchesObjectSeason([], "spring"),
  false,
  "Unmarked objects do not become four-season entries",
);
assert.throws(
  () => Model.matchesObjectSeason(["春季"], "spring"),
  /explicit applicable season IDs/,
);
assert.throws(
  () => Model.matchesObjectSeason(["spring"], "unknown"),
  /normalized object season query/,
);
let candidate = null;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--candidate") {
    candidate = process.argv[++i];
  } else {
    throw new Error("Unknown argument: " + process.argv[i]);
  }
}
const report = {
  independentExamples: "pass",
  candidate: null,
  scenes: [],
  methodValues: 0,
  calendarWindows: 0,
  selectedDeviceValues: 0,
};
if (candidate) {
  const html = fs.readFileSync(candidate, "utf8");
  const match = html.match(
    /<script id="app-payload" type="application\/json">([\s\S]*?)<\/script>/,
  );
  assert.ok(match, "Published app-payload required");
  const payload = readHandbook(candidate).profiles;
  for (const [scene, profile] of Object.entries(payload)) {
    const html = profile.pages.planting;
    const dataMatch = html.match(
      /<script\b[^>]*id="planting-method-data"[^>]*>([\s\S]*?)<\/script>/,
    );
    assert(dataMatch);
    const data = JSON.parse(dataMatch[1]);
    const sourceBefore = JSON.stringify(data);
    const unlockData = JSON.parse(
      html.match(
        /<script\b[^>]*id="planting-unlock-data"[^>]*>([\s\S]*?)<\/script>/,
      )[1],
    );
    const contentData = JSON.parse(
      html.match(
        /<script\b[^>]*id="crop-content-data"[^>]*>([\s\S]*?)<\/script>/,
      )[1],
    );
    const unlocks = new Map(unlockData.map((plant) => [plant.seed, plant]));
    for (const [seed, plant] of Object.entries(data.plantingMetadata)) {
      assert(
        ["crop", "fruit-tree", "bush"].includes(plant.kindId),
        scene + "/" + seed + "/required stable classification",
      );
      assert.equal(
        unlocks.get(seed)?.kindId,
        plant.kindId,
        scene + "/" + seed + "/unlock classification agrees",
      );
      assert.equal(
        contentData.plants[seed]?.kindId,
        plant.kindId,
        scene + "/" + seed + "/content classification agrees",
      );
    }
    for (const mode of Object.keys(data.professions)) {
      for (const bearKnowledge of [false, true]) {
        const current = Model.professionMethods(data, {
          farmingMode: mode,
          bearKnowledge,
        });
        assert.equal(
          Object.hasOwn(current, "plants"),
          false,
          "Current wire never carries eager derived plants",
        );
        const ids = new Set(data.selectionDevices.map((device) => device.id));
        for (const [seed, plan] of Object.entries(current.selectionPlans)) {
          let rawPerHarvest = 0;
          for (const output of plan) {
            rawPerHarvest += output.amount * output.raw;
          }
          const raw = Model.evaluateSelected(current, seed, new Set(["raw"]), {
            coalPrice: 15,
          });
          const best = Model.evaluateSelected(current, seed, ids, {
            coalPrice: 15,
          });
          close(
            raw.perHarvest,
            rawPerHarvest,
            scene + "/" + seed + "/explicit raw quantities",
          );
          assert(best.perHarvest >= rawPerHarvest);
          assert.equal(
            Object.hasOwn(data, "options"),
            false,
            "Published methods contain one canonical complete way catalogue",
          );
          for (const device of data.selectionDevices) {
            const value = Model.evaluateSelected(
              current,
              seed,
              new Set([device.id]),
              { coalPrice: 15 },
            );
            if (value) {
              assert(Number.isFinite(value.perHarvest));
              assert(value.net === null || Number.isFinite(value.net));
              report.methodValues++;
            }
          }
          const selected = Model.evaluateSelected(current, seed, ids, {
            coalPrice: 15,
          });
          close(
            selected.perHarvest,
            best.perHarvest,
            scene + "/" + seed + "/all-devices",
          );
          const none = Model.evaluateSelected(current, seed, new Set(), {
            coalPrice: 15,
          });
          assert.equal(none, null, scene + "/" + seed + "/no-devices");
          report.selectedDeviceValues += 2;
        }
      }
    }
    for (const agriculturist of [false, true]) {
      for (const [seed, calendars] of Object.entries(
        agriculturist ? data.agriculturistGrowth : data.growth,
      )) {
        for (const [fertilizer, expected] of Object.entries(calendars)) {
          const calendar = Model.growthCalendar(data, seed, {
            agriculturist,
            fertilizer,
          });
          const first = window(calendar, 1);
          assert.equal(first.harvests, expected.harvests);
          assert.equal(first.seeds, expected.seeds);
          const last = window(calendar, 28);
          assert.equal(last.harvests, 0);
          assert.equal(last.seeds, 1);
          report.calendarWindows += 2;
        }
      }
    }
    assert.equal(
      JSON.stringify(data),
      sourceBefore,
      scene + ": complete data unchanged",
    );
    report.scenes.push(scene);
  }
  report.candidate = candidate;
}
console.log("PASS: " + JSON.stringify(report));
