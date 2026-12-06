// 以独立用例对照已交付的手机事实及原生规则。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildSync } = require("esbuild");
const root = path.resolve(__dirname, "../..");
const read = (name) =>
  JSON.parse(
    fs.readFileSync(
      path.join(root, ".build/mobile/inputs/current/data", name + ".json"),
      "utf8",
    ),
  );
function core(entry) {
  const result = buildSync({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const module = { exports: {} };
  vm.runInThisContext(
    "(function(module,exports){" + result.outputFiles[0].text + "})",
  )(module, module.exports);
  return module.exports;
}
const water = core("web/core/domains/fish/water-planning.ts");
const processing = core("web/core/domains/processing/planning.ts");
const { processingConditions } = core(
  "web/core/domains/processing/conditions.ts",
);
const smoking = require("../../web/core/domains/fish/smoking.mjs");
const pond = require("../../web/core/domains/fish/pond.mjs");
const sites = require("../../web/core/domains/fish/sites.mjs");
const datasets = water.parseWaters(read("waters-planning"));
const routes = processing.parseProcessing(read("processing-planning"));
const planting = read("planting-planning").profiles;
const livestock = read("livestock-planning").profiles;
const settings = read("planning-settings").profiles;
for (const [key, profile] of Object.entries(settings)) {
  const ways = new Map(
    profile.ways.map((way) => [JSON.stringify(way.machines), way]),
  );
  assert.equal(ways.size, profile.ways.length);
  const cropWays = planting[key].methods.selectionDevices
    .map((device) => device.machines)
    .filter((machines) => machines.length > 0);
  const processingWays = routes.profiles[key].routes.map((route) =>
    route.steps.map((step) => step.machine),
  );
  const animalWays = Object.values(livestock[key].routes).flatMap((qualities) =>
    Object.values(qualities)
      .flat()
      .map((route) => route.machines),
  );
  for (const machines of [...cropWays, ...processingWays, ...animalWays]) {
    assert(
      machines.length && ways.has(JSON.stringify(machines)),
      `${key}: ${JSON.stringify(machines)}`,
    );
  }
  assert.deepEqual(ways.get('["16"]').requires, [[]]);
  assert(!ways.has("[]"));
  assert.deepEqual(ways.get('["16","163"]').requires, [[]]);
  if (key === "modded") {
    assert.deepEqual(ways.get('["Cornucopia_DryingRack"]').requires, [["AM"]]);
  }
}
const none = { level5: null, level10: null };
const prefs = {
  professions: { fishing: none, farming: none, foraging: none, mining: none },
  selectedMods: [],
  rivera: false,
  bearKnowledge: false,
  artifactBook: false,
  goldenCracker: false,
  artisanEvents: { susan: false },
  assumptions: { coalPrice: 250, dailyLuck: 0 },
  fishingEvents: {},
};
const c = water.waterConditions(prefs);
const processingInput = processingConditions(prefs);
const near = (x, y) => assert(Math.abs(x - y) < 1e-7, `${x} vs ${y}`);
const data = datasets.profiles.vanilla;
const sturgeon = data.fish.find((f) => f.id === "698");
const p = data.ponds.find((f) => f.id === "698");
assert.equal(smoking.project([sturgeon], [0], c)[0].gain, -50);
assert.equal(smoking.project([sturgeon], [3], c)[0].gain, 150);
const e = pond.economy(p, 10, c);
const eggs = pond.materials(p, 10, c).find((r) => r.roe);
near(e.income, 712.5);
near(e.rawIncome, 185.25);
near(eggs.chance, 0.95);
near(eggs.mean, 1.425);
const cracker = { ...c, goldenCracker: true };
near(pond.economy(p, 10, cracker).income, 1425);
near(pond.materials(p, 10, cracker).find((r) => r.roe).chance, 0.95);

const projectedPonds = (mods) => {
  const owners = new Set(["V", ...mods]);
  const source = datasets.profiles[mods.length ? "modded" : "vanilla"];
  return source.ponds
    .filter((fish) => owners.has(fish.contentPack))
    .map((fish) => water.visiblePond(fish, owners));
};
const everyPack = ["MC", "AM", "MF", "SVE", "RSV", "ES", "SNS", "BF", "CR"];
const targets = (mods) => water.pondMaterialTargets(projectedPonds(mods));
const vanillaTargets = targets([]);
const completeTargets = targets(everyPack);
for (const [scope, expected, important] of [
  [vanillaTargets, 59, 11],
  [completeTargets, 152, 20],
]) {
  assert.equal(scope.length, expected);
  assert.equal(new Set(scope.map((r) => r.id)).size, expected);
  assert.equal(scope.filter((r) => r.priority).length, important);
  assert(scope.slice(0, important).every((r) => r.priority));
  assert.equal(scope[0].id, "74");
  assert(!scope.some((r) => r.id === "812"));
}
const lookupTarget = (list, id) => list.find((t) => t.id === id);
const snsTargets = targets(["SNS"]);
assert(lookupTarget(snsTargets, "DN.SnS_WaterEssence").priority);
assert(lookupTarget(snsTargets, "DN.SnS_druidicessence").priority);
assert(!lookupTarget(snsTargets, "DN.SnS_ancientazuredetura").priority);
assert(
  lookupTarget(
    completeTargets,
    "FlashShifter.StardewValleyExpandedCP_Ornate_Treasure_Chest",
  ).priority,
);
assert.equal(lookupTarget(targets(["SVE"]), "Cornucopia_Butter"), undefined);
assert.equal(lookupTarget(targets(["AM"]), "Cornucopia_Butter"), undefined);
assert.equal(
  lookupTarget(targets(["AM", "SVE"]), "Cornucopia_Butter").priority,
  false,
);
assert(lookupTarget(vanillaTargets, "72").priority);
assert(!lookupTarget(completeTargets, "72").priority);
// 同一鱼种若有另一条可达规则，且合计概率超过 1%，该物品便不属于稀有奖励。
const rareFish = projectedPonds([]).find((fish) =>
  fish.rewards.some((r) => r.id === "72" && r.reachable),
);
const gem = rareFish.rewards.find((r) => r.id === "72" && r.reachable);
const renamed = {
  ...gem,
  name: "同名",
  id: "synthetic-ordinary",
  salePrice: 750,
};
const overlapping = {
  ...rareFish,
  rewards: [
    renamed,
    { ...renamed, rewardRuleId: "rule-two" },
    { ...renamed, id: "synthetic-other", rewardRuleId: "rule-three" },
  ],
  byPopulation: {
    [rareFish.maxPopulation]: {
      probabilities: [0.006, 0.006, 0.003],
      roeMean: 0,
    },
  },
};
const sameNames = water.pondMaterialTargets([overlapping]);
assert.equal(sameNames.length, 2);
assert(lookupTarget(sameNames, "synthetic-other").priority);
assert(!lookupTarget(sameNames, "synthetic-ordinary").priority);
const all = new Map(data.fish.map((f) => [f.id, f]));
const visible = new Set(all.keys());
const site = data.sites.find((s) => s.locationId === "Beach");
const s = {
  ...c,
  season: "summer",
  weather: "dry",
  level: 10,
  depth: 5,
  perfect: 0,
  bobbers: 0,
  day: 1,
  start: 600,
  end: 2600,
};
const full = sites.queryRange(site, s, all, visible);
assert(full.value.raw > 0);
assert(full.value.best >= full.value.raw);
const single = sites.queryRange(site, s, all, new Set([full.listed[0].id]));
near(single.value.best, full.value.best);
assert.throws(
  () => sites.queryRange(site, { ...s, start: 2000, end: 900 }, all, visible),
  RangeError,
);

// 全局 Mod 启用条件决定参与竞争的集合，
// 上方局部视图筛选只筛选结果，参算输入保持一致。
for (let mask = 0; mask < 2 ** everyPack.length; mask++) {
  const mods = everyPack.filter((_, index) => mask & (1 << index));
  const profile = datasets.profiles[mask ? "modded" : "vanilla"];
  const projected = water.projectWaterSites(profile, mods);
  const allowed = new Set(["V", ...mods]);
  assert.deepEqual(
    [...projected.fish.keys()],
    profile.fish
      .filter((row) => allowed.has(row.contentPack))
      .map((row) => row.id),
  );
  const allowedSites = profile.sites.filter((row) =>
    allowed.has(row.contentPack),
  );
  assert.deepEqual(
    projected.sites.map((row) => row.id),
    allowedSites.map((row) => row.id),
  );
  for (const [index, row] of projected.sites.entries()) {
    assert.deepEqual(
      row.entries,
      allowedSites[index].entries.filter((entry) =>
        projected.fish.has(entry.fish),
      ),
    );
  }
}
const mountain = "Mountain|";
const spring = { ...s, season: "spring" };
const am = water.projectWaterSites(datasets.profiles.modded, ["AM"]);
const sve = water.projectWaterSites(datasets.profiles.modded, ["AM", "SVE"]);
const mountainQuery = ({ sites: scoped, fish }) =>
  sites.queryRange(
    scoped.find((row) => row.id === mountain),
    spring,
    fish,
    new Set(fish.keys()),
  ).value;
const amMountain = mountainQuery(am);
near(amMountain.raw, 86.78075327589862);
assert(amMountain.rows.every((row) => row.fish.contentPack !== "SVE"));
assert(
  mountainQuery(sve).rows.some(
    (row) => row.fish.contentPack === "SVE" && row.p > 0,
  ),
);

const plain = routes.profiles.vanilla;
const juice = plain.routes.find(
  (r) =>
    r.group === "crop" &&
    r.item === "24" &&
    r.steps.length === 1 &&
    r.steps[0].machine === "12",
);
const v = processing.evaluateRoute(plain, juice, processingInput, false);
near(v.raw, 35);
near(v.sale, 78);
near(v.gain, 43);
near(v.efficiency, 43 / 3.75);
const rack = routes.profiles.modded;
const drying = rack.routes.find(
  (r) =>
    r.steps.length === 1 &&
    r.steps[0].machine === "Cornucopia_DryingRack" &&
    r.work > 0,
);
assert(drying, "The complete Mod profile carries native drying-rack routes");
const outdoor = processing.evaluateRoute(rack, drying, processingInput, false);
const indoor = processing.evaluateRoute(rack, drying, processingInput, true);
near(indoor.work, outdoor.work * 2);
near(indoor.sale, outdoor.sale);
const pickle = plain.routes.find(
  (r) =>
    r.group === "animal" &&
    r.item === "176" &&
    r.quality === 0 &&
    r.steps.length === 1 &&
    r.steps[0].machine === "24",
);
near(processing.evaluateRoute(plain, pickle, processingInput, false).sale, 190);
for (const profile of Object.values(routes.profiles)) {
  assert.deepEqual(
    new Set(profile.routes.map((r) => r.group)),
    new Set(["animal", "crop"]),
  );
  assert(
    !Object.hasOwn(profile, "fish") && !Object.hasOwn(profile, "priceEvents"),
  );
  for (const r of profile.routes) {
    for (const conditions of [
      processingInput,
      {
        ...processingInput,
        artisan: true,
        susan: true,
        bearKnowledge: true,
        artifactGuide: true,
        coalPrice: 37,
      },
    ]) {
      const result = processing.evaluateRoute(profile, r, conditions, true);
      for (const [key, n] of Object.entries(result)) {
        assert(n === null || Number.isFinite(n), r.id + " " + key);
      }
      if (result.gain !== null) {
        near(result.gain, result.sale - result.cost - result.raw);
      }
    }
  }
}
assert.throws(() =>
  processing.parseProcessing({
    profiles: {
      vanilla: { profile: "vanilla" },
      modded: { profile: "modded" },
    },
  }),
);
console.log(
  "PASS mobile water/processing planning: both real profiles, smoke, " +
    "pond, materials, full competition, prices, coal, route units and all " +
    "exported routes",
);
