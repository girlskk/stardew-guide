/* 使用微信构建携带的数据验证共用规划规则。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { randomUUID } = require("node:crypto");
const { gunzipSync } = require("node:zlib");
const { buildSync } = require("esbuild");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const artifact = currentWeappDirectory(root);
const packages = require("../../web/mobile/planning-data.json");
const result = {
  runId: randomUUID(),
  scope:
    "Shared rules with planning facts decoded from actual WeChat subpackages",
  artifact: path
    .relative(root, path.join(artifact, "app.json"))
    .split(path.sep)
    .join("/"),
  artifactBuildId: readWeappBuildId(artifact),
  artifactModifiedAt: fs
    .statSync(path.join(artifact, "app.json"))
    .mtime.toISOString(),
  carriers: [],
  checks: [],
};

function payload(name) {
  const relative =
    name === "equipment" ? "equipment/data.js" : `${packages[name]}/${name}.js`;
  const file = path.join(artifact, relative);
  const source = fs.readFileSync(file, "utf8");
  const frames = source.match(/"(H4sI[A-Za-z0-9+/]+={0,2})"/g) ?? [];
  assert.equal(frames.length, 1, relative);
  const data = JSON.parse(
    gunzipSync(Buffer.from(frames[0].slice(1, -1), "base64")),
  );
  result.carriers.push({
    relative,
    modifiedAt: fs.statSync(file).mtime.toISOString(),
  });
  return data;
}

function core(domain) {
  const source = path.join(root, "web/core/domains", domain);
  const { text } = buildSync({
    entryPoints: [source],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  }).outputFiles[0];
  const module = new Module(source);
  module._compile(text, source);
  return module.exports;
}

function check(name, action) {
  const start = Date.now();
  try {
    const evidence = action();
    result.checks.push({
      name,
      status: "passed",
      durationMs: Date.now() - start,
      evidence,
    });
    console.log("PASS", name, JSON.stringify(evidence));
  } catch (error) {
    result.checks.push({
      name,
      status: "failed",
      durationMs: Date.now() - start,
      error: error.stack || String(error),
    });
    console.error("FAIL", name, error.message);
  }
}

const tolerance = (maximum) => Math.max(1, Math.abs(maximum)) * 1e-9;
function near(actual, expected, message) {
  assert(
    Math.abs(actual - expected) <= tolerance(expected),
    `${message}: ${actual} vs ${expected}`,
  );
}

const equipmentData = core("equipment/validation.ts").parseMobileEquipmentData(
  payload("equipment"),
);
const modIds = equipmentData.profiles.modded.contentPacks
  .filter(({ id }) => id !== "V")
  .map(({ id }) => id);
const scopes = [[], ["SVE"], ["AM"], ["AM", "SVE"], ["MC", "MF"], modIds];
const seasons = ["spring", "summer", "fall", "winter"];

check("播种与截止季组合、保护地、复收和日期边界", () => {
  const { plantingDates } = core("crops/planting-planning.ts");
  const facts = core("crops/planning-contracts.ts").parsePlantingPlanning(
    payload("planting-planning"),
  );
  const crops = ["472", "273", "487", "885", "833"].map(
    (id) => facts.profiles.vanilla.plants[id],
  );
  let cases = 0;
  for (const crop of crops) {
    for (const [start, season] of seasons.entries()) {
      for (const [end, endSeason] of seasons.entries()) {
        for (const day of [1, 28]) {
          for (const place of ["outdoor", "greenhouse", "gingerIsland"]) {
            const date = { season, endSeason, day, place };
            const expected = [];
            let suitableDays = 0;
            let alive = true;
            let nextHarvest = day + crop.growth;
            const last = (1 + ((end - start + 4) % 4)) * 28;
            for (let time = day; time <= last; time++) {
              const current =
                seasons[(start + Math.floor((time - 1) / 28)) % 4];
              const suitable =
                place === "outdoor"
                  ? crop.outdoor && crop.seasons.includes(current)
                  : crop.locations.includes(place);
              if (suitable) {
                suitableDays++;
              }
              alive &&= suitable;
              if (alive && time === nextHarvest) {
                expected.push(time);
                nextHarvest += crop.regrow > 0 ? crop.regrow : crop.growth;
              }
            }
            const actual = plantingDates(crop, crop.growth, crop.regrow, date);
            assert.deepEqual(
              actual.dates,
              expected,
              JSON.stringify([crop.id, date]),
            );
            assert.equal(actual.suitableDays, suitableDays);
            cases++;
          }
        }
      }
    }
  }
  for (const day of [0, 1.5, 29]) {
    assert.throws(
      () =>
        plantingDates(crops[0], crops[0].growth, -1, {
          season: "spring",
          endSeason: "spring",
          day,
          place: "outdoor",
        }),
      RangeError,
    );
  }
  return { cases, invalidDates: 3, crops: crops.map(({ id }) => id) };
});

const none = { level5: null, level10: null };
const { waterConditions, parseWaters, projectWaterSites, visiblePond } = core(
  "fish/water-planning.ts",
);
const preferences = {
  selectedMods: [],
  professions: { fishing: none, farming: none, foraging: none, mining: none },
  rivera: false,
  bearKnowledge: false,
  artifactBook: false,
  goldenCracker: false,
  artisanEvents: { susan: false },
  assumptions: { coalPrice: 250, dailyLuck: 0 },
  fishingEvents: {},
};
const neutral = waterConditions(preferences);

check("全部加工路线、职业事件组合、煤价与室内时间", () => {
  const { parseProcessing, evaluateRoute } = core("processing/planning.ts");
  const { processingConditions } = core("processing/conditions.ts");
  const { profiles } = parseProcessing(payload("processing-planning"));
  const processingInput = processingConditions(preferences);
  const modes = [
    processingInput,
    { ...processingInput, rancher: true, bearKnowledge: true },
    { ...processingInput, tiller: true, artisan: true, susan: true },
    {
      ...processingInput,
      tiller: true,
      artifactGuide: true,
      fishingProfession: 2,
    },
  ];
  let cases = 0;
  let coalWitnesses = 0;
  for (const profile of Object.values(profiles)) {
    for (const route of profile.routes) {
      for (const mode of modes) {
        const label = `${profile.profile} ${route.id}`;
        const fuel = route.fuels.reduce(
          (sum, [id, count]) => sum + (id === "382" ? count : 0),
          0,
        );
        const cheap = evaluateRoute(
          profile,
          route,
          { ...mode, coalPrice: 0 },
          false,
        );
        const expensive = evaluateRoute(
          profile,
          route,
          { ...mode, coalPrice: 10000 },
          true,
        );
        assert.equal(expensive.raw, cheap.raw, label);
        assert.equal(expensive.sale, cheap.sale, label);
        near(expensive.cost - cheap.cost, fuel * 10000, label);
        assert.equal(cheap.work, route.work, label);
        assert.equal(expensive.work, route.indoorWork, label);
        if (cheap.gain !== null) {
          near(cheap.gain - expensive.gain, fuel * 10000, label);
        } else {
          assert.equal(expensive.gain, null, label);
        }
        if (fuel) {
          coalWitnesses++;
        }
        cases += 2;
      }
    }
  }
  return {
    cases,
    coalWitnesses,
    routes: Object.fromEntries(
      Object.entries(profiles).map(([id, data]) => [id, data.routes.length]),
    ),
  };
});

check("钓鱼品质、非整点时间、鱼塘容量及金色动物饼干", () => {
  const {
    qualityDistribution,
    evaluateRange,
  } = require("../../web/core/domains/fish/sites.mjs");
  const pond = require("../../web/core/domains/fish/pond.mjs");
  const { profiles } = parseWaters(payload("waters-planning"));
  let qualityCases = 0;
  for (let level = 0; level <= 30; level++) {
    for (let depth = 0; depth <= 5; depth++) {
      for (const perfect of [0, 100]) {
        let previous = -1;
        for (const bobbers of [0, 1, 2]) {
          const values = qualityDistribution({
            level,
            depth,
            perfect,
            bobbers,
          });
          near(
            values.reduce((sum, value) => sum + value, 0),
            1,
            "total probability",
          );
          assert(values.every((value) => value >= 0 && value <= 1));
          const mean = values.reduce(
            (sum, value, index) => sum + value * index,
            0,
          );
          assert(mean + 1e-9 >= previous);
          previous = mean;
          qualityCases++;
        }
      }
    }
  }
  const am = projectWaterSites(profiles.modded, ["AM"]);
  const mountain = am.sites.find(({ id }) => id === "Mountain|");
  const options = {
    ...neutral,
    season: "spring",
    weather: "dry",
    day: 1,
    start: 630,
    end: 2530,
    level: 10,
    depth: 5,
    perfect: 0,
    bobbers: 0,
  };
  const range = evaluateRange(mountain, options, am.fish);
  assert.equal(range.minutes, 19 * 60);
  assert(range.rows.every(({ fish }) => fish.contentPack !== "SVE"));
  for (const [start, end] of [
    [630, 630],
    [1200, 900],
    [559, 600],
    [1200, 1260],
    [1200, 2630],
  ]) {
    assert.throws(
      () => evaluateRange(mountain, { ...options, start, end }, am.fish),
      RangeError,
    );
  }
  let populations = 0;
  for (const mods of scopes) {
    const profile = profiles[mods.length ? "modded" : "vanilla"];
    const allowed = new Set(["V", ...mods]);
    for (const raw of profile.ponds.filter((fish) =>
      allowed.has(fish.contentPack),
    )) {
      const fish = visiblePond(raw, allowed);
      for (let requested = 0; requested <= 10; requested++) {
        const capacity = Math.min(
          requested || fish.maxPopulation,
          fish.maxPopulation,
        );
        const count = pond.population(fish, requested);
        assert.equal(count, capacity);
        const basic = pond.economy(fish, count, neutral);
        const doubled = pond.economy(fish, count, {
          ...neutral,
          goldenCracker: true,
        });
        near(doubled.income, 2 * basic.income, fish.id);
        near(doubled.rawIncome, 2 * basic.rawIncome, fish.id);
        assert(basic.income >= 0);
        populations++;
      }
    }
  }
  for (const value of [-1, 1.5, 11]) {
    assert.throws(
      () => pond.population(profiles.vanilla.ponds[0], value),
      TypeError,
    );
  }
  return {
    qualityCases,
    populations,
    invalidTimeRanges: 5,
    invalidPopulations: 3,
  };
});

check("饲养周期、品质、好感、设备和史莱姆两端", () => {
  const { parseAnimalPlans, selectLivestock } = core(
    "animals/planning-input.ts",
  );
  const { create } = require("../../web/core/domains/animals/planning.js");
  const plans = parseAnimalPlans(payload("livestock-planning"));
  const base = {
    friendship: 0,
    pigForageDaysPerSeason: 0,
    truffles: 3,
    foragingLevel: 10,
    slimes: 0,
    water: 0,
    quality: "expected",
    devices: [],
    hayPrice: 50,
    coal: 250,
    luck: 0,
    cracker: false,
  };
  let animals = 0;
  let slimes = 0;
  for (const mods of scopes) {
    const facts = selectLivestock(plans, mods);
    const model = create(facts);
    for (const days of [1, 112]) {
      for (const friendship of [0, 1000]) {
        for (const cracker of [false, true]) {
          for (const animal of facts.animals) {
            const s = {
              ...base,
              days,
              hayDays: days,
              friendship,
              cracker,
              pigForageDaysPerSeason: friendship ? 28 : 0,
              quality: cracker ? "4" : "expected",
            };
            const raw = model.animal(animal, s);
            const routes = model.animal(animal, {
              ...s,
              devices: Object.keys(facts.machines),
            });
            assert(Number.isFinite(routes.net) && raw.units >= 0, animal.id);
            near(raw.net, raw.raw, animal.id);
            near(routes.units, raw.units, animal.id);
            assert(routes.net + tolerance(raw.net) >= raw.net, animal.id);
            if (animal.id === "Pig" && friendship === 0) {
              assert.equal(routes.units, 0);
            }
            animals++;
          }
        }
      }
    }
    for (const days of [1, 112]) {
      for (let count = 0; count <= 20; count++) {
        for (let water = 0; water <= 4; water++) {
          const actual = model.slime({ ...base, slimes: count, water }, days);
          const expected = Math.min(Math.floor(count / 5), water);
          assert.equal(actual.balls, expected);
          assert.equal(
            actual.periodTotals.raw,
            expected * days * 15 * facts.objects["766"].price,
          );
          slimes++;
        }
      }
    }
    for (const days of [0, 1.5, 113]) {
      assert.throws(() => model.slime(base, days), /period/);
    }
  }
  return { animals, slimes, scopes: scopes.length };
});

check("料理目标权重、持续时间、来源类型与排除项", () => {
  const { parseMeals, selectMeals, mealEngine, target } =
    core("meals/planning.ts");
  const plans = parseMeals(payload("meals-planning"));
  let cases = 0;
  let rows = 0;
  for (const mods of [scopes[0], scopes[1], scopes[5]]) {
    const model = selectMeals(plans, mods, false);
    const categories = [["Speed"], ["FishingLevel"], ["LuckLevel", "Speed"]];
    for (const attributeIds of categories) {
      for (const weight of [1, 3]) {
        for (const minimumDurationHours of [0, 12]) {
          const attributeWeights = Object.fromEntries(
            attributeIds.map((id) => [id, weight]),
          );
          const query = {
            attributeIds,
            attributeWeights,
            minimumDurationHours,
            excludedItemIds: ["(O)204"],
            excludedVariantIds: ["(O)226|quality:0"],
            filters: { sources: ["V"], kinds: ["food", "drink"] },
            sort: ["weightedScore", -1],
          };
          const matching = mealEngine.findCombinations(model, query).rows;
          assert.equal(
            new Set(matching.map((row) => row.id)).size,
            matching.length,
          );
          for (const row of matching) {
            assert(
              row.sourceSteps.every(
                (step) =>
                  step.itemId !== "(O)204" &&
                  step.variantId !== "(O)226|quality:0",
              ),
            );
            near(
              row.weightedScore,
              attributeIds.reduce(
                (total, id) => total + weight * target(row, id),
                0,
              ),
              row.id,
            );
          }
          cases++;
          rows += matching.length;
        }
      }
    }
    const boundary = Math.floor(Number.MAX_SAFE_INTEGER / 42000);
    const query = {
      attributeIds: ["FishingLevel"],
      minimumDurationHours: boundary,
    };
    assert.equal(mealEngine.findCombinations(model, query).rows.length, 0);
    assert.throws(
      () =>
        mealEngine.findCombinations(model, {
          ...query,
          minimumDurationHours: boundary + 1,
        }),
      /nonnegative game hours/,
    );
    assert.throws(
      () =>
        mealEngine.findCombinations(model, {
          ...query,
          attributeWeights: { FishingLevel: 0 },
        }),
      /positive safe integers/,
    );
    assert.throws(
      () => mealEngine.findCombinations(model, { ...query, attributeIds: [] }),
      /selected attributes/,
    );
  }
  assert(rows > 0);
  return { cases, rows, scopes: 3 };
});

check("装备对比全部 Mod 启用组合及原生依赖", () => {
  const { parseComparisons, equipmentComparisonItems } = core(
    "equipment/comparison-data.ts",
  );
  const { selectEquipmentProfile } = core("equipment/content.ts");
  const comparisons = parseComparisons(payload("equipment-comparison"));
  let rows = 0;
  for (let mask = 0; mask < 2 ** modIds.length; mask++) {
    const mods = modIds.filter((_, index) => mask & (1 << index));
    const allowed = (id) => id === "V" || mods.includes(id);
    const items = selectEquipmentProfile(equipmentData, mods).items;
    const selected = equipmentComparisonItems(comparisons, items, mods);
    assert(selected.length > 0 && selected.length <= items.length);
    assert.equal(
      new Set(selected.map(({ item }) => item.id)).size,
      selected.length,
    );
    for (const { item, record } of selected) {
      assert(allowed(item.contentPack) && item.requires.every(allowed));
      assert(
        record.requires.every(allowed) &&
          record.effects.every((effect) => effect.requires.every(allowed)),
      );
      assert.equal(record.itemId, item.id);
    }
    rows += selected.length;
  }
  return { masks: 2 ** modIds.length, rows };
});

result.completedAt = new Date().toISOString();
result.status = result.checks.some((check) => check.status === "failed")
  ? "failed"
  : "passed";
const output = path.join(
  root,
  ".build/mobile/weapp/validation/mobile-wechat-planning-parameters.json",
);
fs.writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
if (result.status === "failed") {
  process.exitCode = 1;
}
