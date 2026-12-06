/* 读取两份交付产物，再穷尽核对支持的 Mod 子集。 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { randomUUID } = require("node:crypto");
const { h5DataDirectory } = require("../helpers/mobile-h5-data.cjs");
const esbuild = require("esbuild");
const {
  unpackArtisanDetail,
} = require("../../web/core/domains/artisan/detail-data.ts");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const build = path.join(root, ".build/mobile");
const out = path.join(root, ".build/mobile/validation/mobile-mod-matrix.json");
const read = (file) => fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
const json = (file) => JSON.parse(read(file));
const canonical = (name) =>
  json(path.join(build, "inputs/current/data", name + ".json"));
const h5 = (...parts) => path.join(build, "h5/current", ...parts);
const weappDirectory = currentWeappDirectory(root);
const weapp = (...parts) => path.join(weappDirectory, ...parts);
const relative = (file) => path.relative(root, file).split(path.sep).join("/");
const plain = {
  crops: "crop",
  forage: "forage",
  plants: "plants",
  devices: "devices",
  animals: "animals",
};
const packed = {
  catalogue: "fish-catalogue.js",
  "artisan-index": "artisan/data.js",
  "honey-index": "honey/data.js",
  equipment: "equipment/data.js",
  cooking: "cooking/data.js",
  monsters: "monsters/data.js",
  "monster-rewards": "monsterrewards/data.js",
  ...Object.fromEntries(
    Object.entries(json(path.join(root, "web/mobile/planning-data.json"))).map(
      ([name, pack]) => [name, `${pack}/${name}.js`],
    ),
  ),
};
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  scope:
    "Both built targets' complete Mod-count table and catalogue/planning " +
    "payloads, with shared selectors and an independent membership oracle. " +
    "Runtime operations and performance are outside this script's scope.",
  artifacts: {},
  checks: {},
};

function literal(source, start, close) {
  assert(start >= 0, "Expected literal was not found");
  const open = source[start];
  let depth = 0;
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (char === '"' || char === "'") {
      for (index++; index < source.length; index++) {
        if (source[index] === "\\") {
          index++;
        } else if (source[index] === char) {
          break;
        }
      }
    } else if (char === open) {
      depth++;
    } else if (char === close && --depth === 0) {
      return source.slice(start, index + 1);
    }
  }
  throw new Error("Unterminated data literal");
}

function countCarrier(files, matrix) {
  const bindings = [];
  for (const file of files) {
    const source = read(file);
    const pattern =
      /\{contentPacks:([\w$]+),categoryIds:([\w$]+),rows:([\w$]+)\}/g;
    for (const match of source.matchAll(pattern)) {
      const [_, packs, categories, rows] = match;
      for (const [binding, expected] of [
        [packs, matrix.contentPacks],
        [categories, matrix.categoryIds],
        [rows, matrix.rows],
      ]) {
        const prefix = `${binding}=[`;
        const start = source.lastIndexOf(prefix, match.index);
        assert(start >= 0, `${relative(file)} missing binding ${binding}`);
        const array = literal(source, start + prefix.length - 1, "]");
        const actual = JSON.parse(
          JSON.stringify(
            vm.runInNewContext(`(${array})`, {}, { timeout: 5000 }),
          ),
        );
        assert.deepEqual(actual, expected, `${relative(file)} ${binding}`);
      }
      bindings.push(file);
    }
  }
  assert.equal(
    bindings.length,
    1,
    "One shipping module must own the complete navigation registry",
  );
  return bindings[0];
}

function unpack(carrier) {
  assert.deepEqual(Object.keys(carrier).sort(), [
    "data",
    "encoding",
    "jsonBytes",
  ]);
  assert.equal(carrier.encoding, "gzip-base64");
  const payload = zlib.gunzipSync(Buffer.from(carrier.data, "base64"));
  assert.equal(payload.length, carrier.jsonBytes);
  return JSON.parse(payload.toString("utf8"));
}

function readInputs(matrix) {
  const weappScripts = [
    ...fs
      .readdirSync(weapp())
      .filter((name) => name.endsWith(".js"))
      .map((name) => weapp(name)),
    weapp("pages/catalogue/index.js"),
  ];
  const h5Scripts = fs
    .readdirSync(h5("js"))
    .filter((name) => name.endsWith(".js"))
    .map((name) => h5("js", name));
  const views = [
    countCarrier(weappScripts, matrix),
    countCarrier(h5Scripts, matrix),
  ];
  const dataDirectory = h5(h5DataDirectory);
  const facts = {};
  for (const [name, pack] of Object.entries(plain)) {
    const file = weapp(pack, "data.js");
    const source = read(file);
    const binding = source.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,(?:cropAlternatives:[\w$]+,)?default:([\w$]+),profiles:/,
    )?.[1];
    assert(binding, relative(file));
    const context = {
      require(module) {
        assert.equal(module, "../common.js");
        return {
          createDeliveredLoader(dataset, readPackage) {
            assert.equal(dataset, name);
            return readPackage;
          },
        };
      },
      exports: {},
    };
    vm.runInNewContext(`${source};globalThis.readback=${binding};`, context, {
      timeout: 5000,
    });
    facts[name] = JSON.parse(JSON.stringify(context.readback));
    assert.deepEqual(facts[name], canonical(name), relative(file));
    assert.deepEqual(
      facts[name],
      json(path.join(dataDirectory, name + ".json")),
      name,
    );
  }
  for (const [name, file] of Object.entries(packed)) {
    const carrier = canonical(name + ".packed");
    assert(
      read(weapp(file)).includes(`"${carrier.data}"`),
      relative(weapp(file)),
    );
    facts[name] = unpack(carrier);
    assert.deepEqual(facts[name], canonical(name), name);
    if (name === "equipment") {
      assert.deepEqual(
        facts[name],
        json(path.join(dataDirectory, "equipment.json")),
      );
    } else {
      assert.deepEqual(
        carrier,
        json(path.join(dataDirectory, name + ".packed.json")),
        name,
      );
    }
  }
  report.artifacts = {
    views: views.map(relative),
    wechatBuildId: readWeappBuildId(weappDirectory),
    countRowsPerTarget: matrix.rows.length,
    countCellsPerTarget: matrix.rows.length * matrix.categoryIds.length,
    matchingPayloadsPerTarget: Object.keys(facts).length,
    weappArtifact: relative(weapp("app.json")),
    weappArtifactModifiedAt: fs.statSync(weapp("app.json")).mtime.toISOString(),
    h5ArtifactModifiedAt: fs.statSync(h5("index.html")).mtime.toISOString(),
  };
  return { ...facts, artisan: unpackArtisanDetail(canonical("artisan")) };
}

const ids = (rows) => rows.map(({ id }) => id).sort();
const sameIds = (actual, expected, label) =>
  assert.deepEqual(ids(actual), ids(expected), label);
const profile = (payload, mods) =>
  payload.profiles[mods.length ? "modded" : "vanilla"];

// 测试预期直接读取来源归属、已声明的适用条件和原生关联，
// 独立于生成的统计数量及导出的图鉴投影器。
function rawCatalogue(facts, mods) {
  const allowed = new Set(["V", ...mods]);
  const enabled = (requires = []) =>
    requires.every((pack) => allowed.has(pack));
  const owns = ({ contentPack }) => allowed.has(contentPack);
  const visible = (row) => owns(row) && enabled(row.requires);
  const fishData = profile(facts.catalogue, mods);
  const cropData = profile(facts.crops, mods);
  const plants = profile(facts.plants, mods);
  const animals = profile(facts.animals, mods);
  const artisan = profile(facts.artisan, mods);
  const equipment = profile(facts.equipment, mods).items.filter(visible);
  const cropAlternatives = mods.length
    ? facts.crops.cropAlternatives
        .filter(({ withoutPack }) => !allowed.has(withoutPack))
        .map(({ crop }) => crop)
    : [];
  const cropRows = [...cropData.crops, ...cropAlternatives]
    .filter(owns)
    .filter((row) => row.plantings.some(({ seed }) => owns(seed)));
  const knownFish = fishData.fish.filter(owns);
  const linkedFishBySite = new Map();
  for (const fish of knownFish) {
    for (const habitat of fish.habitats.filter(owns)) {
      for (const site of habitat.siteIds) {
        if (!linkedFishBySite.has(site)) {
          linkedFishBySite.set(site, new Set());
        }
        linkedFishBySite.get(site).add(fish.id);
      }
    }
  }
  const sites = fishData.sites
    .filter(owns)
    .filter(
      (site) =>
        !mods.length ||
        site.fishIds.some((fish) => linkedFishBySite.get(site.id)?.has(fish)),
    );
  const animalRows = animals.animals.filter(visible);
  const productRows = animals.products
    .filter(visible)
    .filter((product) =>
      animalRows.some(
        (animal) =>
          product.animalIds.includes(animal.id) &&
          animal.produce.some(
            (production) =>
              production.productId === product.id &&
              enabled(production.requires),
          ),
      ),
    );
  const artisanRows = artisan.items.filter(visible);
  const artisanIds = new Set(
    [...artisanRows, ...artisan.references.filter(owns)].map(({ id }) => id),
  );
  const hasNativeReference = (id) => id === null || artisanIds.has(id);
  const honeyItems = new Map(
    artisanRows
      .filter((item) => item.honey)
      .map((item) => [item.id, new Set()]),
  );
  for (const variant of artisan.variants) {
    if (
      variant.sourceKind === "reference" &&
      enabled(variant.contentPacks) &&
      hasNativeReference(variant.preserve)
    ) {
      honeyItems.get(variant.itemId)?.add(variant.preserve);
    }
  }
  for (const branch of artisan.branches) {
    const preserves = honeyItems.get(branch.itemId);
    if (!preserves || !enabled(branch.contentPacks)) {
      continue;
    }
    for (const production of branch.cases) {
      if (
        [
          production.input.itemId,
          production.input.preserve,
          production.output.preserve,
        ].every(hasNativeReference) &&
        production.extraInputs.every(({ itemIds }) =>
          itemIds.some(hasNativeReference),
        )
      ) {
        preserves.add(production.output.preserve);
      }
    }
  }
  const honey = [...honeyItems].flatMap(([id, preserves]) =>
    [...(preserves.size ? preserves : [null])].map((preserve) => ({
      id: JSON.stringify(["honey", id, preserve]),
    })),
  );
  const plantsVisible = plants.plants.filter(visible);
  const cooking = profile(facts.cooking, mods)
    .items.filter(owns)
    .filter((item) =>
      item.variants.some((variant) => enabled(variant.requires)),
    );
  return {
    seeds: [
      ...new Set(
        cropRows.flatMap((crop) =>
          crop.plantings
            .filter(({ seed }) => owns(seed))
            .map(({ seed }) => seed.id),
        ),
      ),
    ].map((id) => ({ id })),
    crops: cropRows.filter((crop) => crop.categoryId !== -80),
    flowers: plants.items
      .filter(owns)
      .filter((item) =>
        item.memberships.some(
          (entry) => entry.kind === "flower" && enabled(entry.requires),
        ),
      ),
    honey,
    trees: plantsVisible.filter((plant) => plant.kind !== "bush"),
    shrubs: plantsVisible.filter((plant) => plant.kind === "bush"),
    fish: knownFish,
    animals: animalRows,
    "animal-products": productRows,
    forage: profile(facts.forage, mods)
      .items.filter(owns)
      .filter((item) =>
        item.sources.some(({ contentPacks }) => enabled(contentPacks)),
      ),
    cooking,
    "artisan-goods": artisanRows,
    devices: profile(facts.devices, mods).devices.filter(visible),
    sites,
    equipment,
    trinkets: equipment.filter((item) => item.kind === "trinket"),
    monsters: facts.monsters.items.filter(visible),
  };
}

function loadCore() {
  const imports = {
    fish: "fish/content",
    crops: "crops/content",
    cropList: "crops/catalogue",
    seeds: "crops/seed-catalogue",
    forage: "forage/content",
    plants: "plants/content",
    plantList: "plants/catalogue",
    equipment: "equipment/content",
    devices: "devices/content",
    animals: "animals/content",
    artisan: "artisan/content",
    artisanList: "artisan/list-data",
    honey: "artisan/honey",
    cooking: "meals/catalogue",
    monsters: "monsters/catalogue",
    rewards: "monsters/rewards",
    professions: "professions/catalogue",
    planting: "crops/planting-planning",
    livestock: "animals/planning-input",
    meals: "meals/planning",
    comparison: "equipment/comparison-data",
    water: "fish/water-planning",
    ponds: "fish/pond.mjs",
    smoking: "fish/smoking.mjs",
    sites: "fish/sites.mjs",
    processing: "processing/planning",
    processingConditions: "processing/conditions",
  };
  const contents = Object.entries(imports)
    .map(
      ([alias, file]) =>
        `export * as ${alias} from './web/core/domains/${file}';`,
    )
    .join("\n");
  const code = esbuild.buildSync({
    stdin: { contents, resolveDir: root },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
  }).outputFiles[0].text;
  const module = { exports: {} };
  new Function("module", "exports", "require", code)(
    module,
    module.exports,
    require,
  );
  return module.exports;
}

function checkCatalogue(core, facts, mods, expected, label, professions) {
  const allowed = new Set(["V", ...mods]);
  const enabled = (requires = []) =>
    requires.every((pack) => allowed.has(pack));
  const active = (row) =>
    assert(
      allowed.has(row.contentPack) && enabled(row.requires),
      `${label} hidden identity ${row.id}`,
    );
  const fish = core.fish.selectContentProfile(facts.catalogue, mods);
  const crops = core.crops.selectCropProfile(facts.crops, mods);
  const plants = core.plants.selectPlantsProfile(facts.plants, mods);
  const forage = core.forage.selectForageProfile(facts.forage, mods);
  const animals = core.animals.selectAnimalProfile(facts.animals, mods);
  const artisan = core.artisan.selectArtisanProfile(facts.artisan, mods);
  const equipment = core.equipment.selectEquipmentProfile(
    facts.equipment,
    mods,
  );
  const devices = core.devices.selectDeviceProfile(facts.devices, mods);
  const cooking = core.cooking.selectCookingProfile(facts.cooking, mods);
  const monsters = core.monsters.selectMonsterCatalogue(facts.monsters, mods);
  const plantingSettings = core.cropList.defaultsPlantingSettings;
  const plantConditions = {
    professions,
    plantingSettings,
    bearKnowledge: false,
  };
  const rows = {
    seeds: core.seeds
      .querySeeds(
        crops,
        core.seeds.defaultsSeedQuery,
        professions,
        [],
        plantingSettings,
      )
      .others.map(({ detail }) => detail.seed),
    crops: core.cropList
      .queryCrops(
        crops,
        core.cropList.defaultsCropQuery,
        professions,
        [],
        plantingSettings,
      )
      .others.map(({ crop }) => crop),
    flowers: core.plantList.queryPlants(
      plants,
      "flower",
      core.plantList.defaultsPlantQuery,
      plantConditions,
      [],
    ).others,
    honey: core.honey.honeyEntries(artisan),
    trees: core.plantList.queryPlants(
      plants,
      "tree",
      core.plantList.defaultsPlantQuery,
      plantConditions,
      [],
    ).others,
    shrubs: core.plantList.queryPlants(
      plants,
      "bush",
      core.plantList.defaultsPlantQuery,
      plantConditions,
      [],
    ).others,
    fish: fish.fish,
    sites: fish.sites,
    forage: forage.items,
    animals: animals.animals,
    "animal-products": animals.products,
    "artisan-goods": artisan.items,
    devices: devices.devices,
    cooking: cooking.items,
    equipment: equipment.items,
    trinkets: equipment.items.filter(({ kind }) => kind === "trinket"),
    monsters: monsters.items,
  };
  for (const [category, values] of Object.entries(rows)) {
    sameIds(values, expected[category], `${label} ${category}`);
  }

  const artisanList = core.artisanList.selectArtisanListProfile(
    facts["artisan-index"],
    mods,
  );
  const honeyList = core.artisanList.selectArtisanListProfile(
    facts["honey-index"],
    mods,
  );
  sameIds(
    artisanList.items,
    expected["artisan-goods"],
    `${label} shipped artisan index`,
  );
  sameIds(
    core.artisanList.honeyListEntries(honeyList),
    expected.honey,
    `${label} shipped honey index`,
  );

  const rawEquipment = new Map(
    profile(facts.equipment, mods).items.map((item) => [item.id, item]),
  );
  const baseEquipment = new Map(
    facts.equipment.profiles.vanilla.items.map((item) => [item.id, item]),
  );
  for (const item of equipment.items) {
    active(item);
    const raw = rawEquipment.get(item.id);
    const useBase =
      mods.length &&
      baseEquipment.has(item.id) &&
      raw.modifiedBy.length &&
      raw.modifiedBy.every((pack) => !allowed.has(pack));
    const source = useBase ? baseEquipment.get(item.id) : raw;
    assert.deepEqual(
      item.stats,
      source.stats,
      `${label} equipment stats variant ${item.id}`,
    );
    sameIds(
      item.effects,
      source.effects.filter(
        (effect) => !mods.length || enabled(effect.requires),
      ),
      `${label} equipment effects ${item.id}`,
    );
    sameIds(
      item.acquisition.entries,
      raw.acquisition.entries.filter(
        (entry) => !mods.length || enabled(entry.requires),
      ),
      `${label} equipment availability ${item.id}`,
    );
  }
  for (const item of devices.devices) {
    active(item);
    assert(
      item.recipes.every((row) => enabled(row.requires)) &&
        item.rules.every((row) => enabled(row.requires)),
      `${label} device nested eligibility ${item.id}`,
    );
  }
  for (const item of forage.items) {
    assert(
      item.sources.length &&
        item.sources.every((source) => enabled(source.contentPacks)),
      `${label} forage sources ${item.id}`,
    );
  }
  const fishIds = new Set(ids(fish.fish));
  const siteIds = new Set(ids(fish.sites));
  for (const row of fish.fish) {
    assert(
      row.habitats.every(
        (habitat) =>
          allowed.has(habitat.contentPack) &&
          habitat.siteIds.every((id) => siteIds.has(id)),
      ),
      `${label} fish relationships ${row.id}`,
    );
  }
  for (const row of fish.sites) {
    assert(
      row.fishIds.every((id) => fishIds.has(id)),
      `${label} site relationships ${row.id}`,
    );
  }
  const animalIds = new Set(ids(animals.animals));
  for (const product of animals.products) {
    assert(
      product.animalIds.length > 0 &&
        product.animalIds.every((id) => animalIds.has(id)),
      `${label} product producer ${product.id}`,
    );
    assert(
      product.artisan.every(
        (item) =>
          enabled(item.requires) && item.dependencyAlternatives.some(enabled),
      ),
      `${label} animal artisan eligibility ${product.id}`,
    );
  }
  const ingredientIds = new Set(ids(cooking.ingredients));
  const rawDishes = new Map(
    profile(facts.cooking, mods).items.map((item) => [item.id, item]),
  );
  for (const dish of cooking.items) {
    const raw = rawDishes.get(dish.id);
    sameIds(
      dish.variants,
      raw.variants.filter((variant) => enabled(variant.requires)),
      `${label} dish variants ${dish.id}`,
    );
    const variantIds = new Set(ids(dish.variants));
    for (const recipe of dish.recipes) {
      assert(
        enabled(recipe.requires) &&
          recipe.variantIds.every((id) => variantIds.has(id)),
        `${label} recipe scopes ${recipe.id}`,
      );
      assert(
        recipe.slots.every(
          (slot) =>
            (slot.requiredItemId === null ||
              ingredientIds.has(slot.requiredItemId)) &&
            slot.candidates.every((id) => ingredientIds.has(id)),
        ),
        `${label} recipe inputs ${recipe.id}`,
      );
    }
  }
  const visibleArtisanVariants = new Set(ids(artisan.variants));
  const visibleArtisanCases = new Set(
    artisan.branches.flatMap(({ cases }) => ids(cases)),
  );
  for (const row of artisan.branches) {
    assert(
      enabled(row.contentPacks) &&
        row.cases.every(
          ({ variantIds, byproducts }) =>
            variantIds.every((id) => visibleArtisanVariants.has(id)) &&
            byproducts.every((output) => enabled(output.requires)),
        ),
      `${label} artisan branches ${row.id}`,
    );
  }
  for (const row of artisan.variants) {
    assert(
      enabled(row.contentPacks) &&
        row.sourceCaseIds.every((id) => visibleArtisanCases.has(id)),
      `${label} artisan variant ${row.id}`,
    );
  }
  const rewardData = facts["monster-rewards"];
  const monsterIds = new Set(ids(monsters.items));
  for (const row of facts.monsters.items) {
    const result = core.rewards.selectMonsterRewardDetail(
      rewardData,
      mods,
      row.id,
    );
    if (!monsterIds.has(row.id)) {
      assert.equal(result, null, `${label} hidden monster rewards ${row.id}`);
      continue;
    }
    assert(result, `${label} missing monster rewards scope ${row.id}`);
    const rawRolls = rewardData.groups
      .filter((group) => enabled(group.requires))
      .flatMap((group) =>
        group.rolls.filter(
          (roll) => enabled(roll.requires) && roll.monsterIds.includes(row.id),
        ),
      );
    sameIds(
      result.groups.flatMap(({ rolls }) => rolls),
      rawRolls,
      `${label} monster reward scopes ${row.id}`,
    );
  }
  return equipment.items;
}

function planningMemberRows(payload, mods, allowed) {
  const current = profile(payload, mods);
  const alternatives = mods.length
    ? payload.annualAlternatives.filter((row) => !allowed.has(row.withoutPack))
    : [];
  const suppressed = new Set(alternatives.map((row) => row.seedId));
  const records = Object.values(current.plants)
    .filter((row) => allowed.has(row.pack) && !suppressed.has(row.seedId))
    .map((row) => ({ row, source: current }));
  const base = payload.profiles.vanilla;
  for (const row of Object.values(base.plants)) {
    if (
      alternatives.some(
        (alternate) =>
          alternate.seedId === row.seedId && alternate.ruleId === row.ruleId,
      )
    ) {
      records.push({ row, source: base });
    }
  }
  return records;
}

function checkPlanning(core, facts, mods, equipment, label, professions) {
  const allowed = new Set(["V", ...mods]);
  const enabled = (requires = []) =>
    requires.every((pack) => allowed.has(pack));
  const prefs = {
    selectedMods: mods,
    professions,
    rivera: false,
    bearKnowledge: false,
    goldenCracker: false,
    artifactBook: false,
    artisanEvents: { susan: false },
    assumptions: { coalPrice: 250, dailyLuck: 0 },
    fishingEvents: {},
  };
  const result = {};

  const planning = facts["planting-planning"];
  const pruning = planningMemberRows(planning, mods, allowed);
  const crops = pruning.filter(({ row }) => row.kind === "crop");
  const types = new Set(crops.flatMap(({ row }) => row.types));
  for (const id of [
    "category:-17",
    "category:-74",
    "category:-16",
    "category:0",
  ]) {
    types.delete(id);
  }
  assert.deepEqual(
    [...core.planting.calendarFilterChoices(planning, mods).types].sort(),
    [...types].sort(),
    `${label} planting filter categories`,
  );
  const conditions = {
    mods,
    professions,
    bear: false,
    susan: false,
    soil: { fertilizerId: "none", paddyWatered: false },
    coal: 250,
  };
  const query = {
    devices: ["raw"],
    season: "all",
  };
  const calendar = core.planting.plantingRows(planning, conditions, {
    ...query,
    date: { season: "spring", day: 1, endSeason: "summer", place: "outdoor" },
  });
  sameIds(
    calendar,
    pruning.map(({ row }) => row),
    `${label} planting calendar membership`,
  );
  assert(
    calendar.length &&
      calendar.every(
        (row) =>
          allowed.has(row.plant.pack) &&
          (row.rank === null || Number.isFinite(row.rank)),
      ),
    `${label} planting calendar scope`,
  );
  result.calendar = calendar.length;
  for (const scene of ["honey", "woody", "transition", "aging"]) {
    const actual = core.planting.plantingRows(planning, conditions, {
      ...query,
      scene,
    });
    const expected =
      scene === "aging"
        ? [
            ...new Map(
              pruning.flatMap(({ row, source }) =>
                Object.entries(source.aging)
                  .filter(
                    ([, route]) =>
                      route.plantingId === row.id &&
                      enabled(route.contentPacks),
                  )
                  .map(([id]) => [id, { id }]),
              ),
            ).values(),
          ]
        : pruning
            .filter(({ row, source }) =>
              scene === "honey"
                ? Boolean(source.honey[row.id])
                : scene === "woody"
                  ? (source.woodyProduction[row.id] ?? []).some((entry) =>
                      enabled(entry.requires),
                    )
                  : Object.values(source.transition).some((ids) =>
                      ids.includes(row.id),
                    ),
            )
            .map(({ row }) => row);
    sameIds(actual, expected, `${label} ${scene} planning membership`);
    result[scene] = actual.length;
  }

  const settings = profile(facts["planning-settings"], mods);
  const availableWays = settings.ways.filter((way) =>
    way.requires.some((packs) => packs.every((pack) => mods.includes(pack))),
  );
  assert.equal(
    new Set(availableWays.map(({ machines }) => JSON.stringify(machines))).size,
    availableWays.length,
    `${label} duplicate setting route`,
  );
  result.settings = availableWays.length;

  const livestock = facts["livestock-planning"];
  const animals = core.livestock.selectLivestock(livestock, mods);
  const rawLivestock = profile(livestock, mods);
  sameIds(
    animals.animals,
    rawLivestock.animals.filter((row) => allowed.has(row.contentPack)),
    `${label} livestock membership`,
  );
  const livestockIds = new Set(ids(animals.animals));
  sameIds(
    animals.products,
    rawLivestock.products.filter(
      (row) =>
        allowed.has(row.contentPack) &&
        row.animalIds.some((id) => livestockIds.has(id)),
    ),
    `${label} livestock product membership`,
  );
  for (const product of animals.products) {
    for (const [quality, routes] of Object.entries(
      rawLivestock.routes[product.id] ?? {},
    )) {
      const expected = routes.filter(
        (row) =>
          enabled(row.contentPacks) &&
          row.machines.every((machine) =>
            allowed.has(rawLivestock.machinePacks[machine]),
          ),
      );
      assert.deepEqual(
        animals.routes[product.id][quality],
        expected,
        `${label} livestock route dependencies ${product.id}/${quality}`,
      );
    }
  }
  result.livestock = animals.animals.length;

  const meals = facts["meals-planning"];
  const menu = core.meals.selectMeals(meals, mods, false);
  const effectiveMenu = core.meals.selectMeals(meals, mods, true);
  const rawMenu = profile(meals, mods).items.filter(
    (row) =>
      allowed.has(row.contentPack) &&
      row.variants.some((variant) => enabled(variant.contentPacks)),
  );
  sameIds(menu.items, rawMenu, `${label} meal membership`);
  sameIds(effectiveMenu.items, rawMenu, `${label} Susan meal membership`);
  for (const [index, row] of rawMenu.entries()) {
    const variants = row.variants.filter((variant) =>
      enabled(variant.contentPacks),
    );
    assert.deepEqual(
      menu.items[index].variants,
      variants,
      `${label} meal variants ${row.id}`,
    );
    assert.deepEqual(
      effectiveMenu.items[index].variants,
      variants.map((variant) =>
        mods.includes("SVE") && variant.susan ? variant.susan : variant,
      ),
      `${label} Susan meal variants ${row.id}`,
    );
  }
  result.meals = menu.items.length;

  const comparison = facts["equipment-comparison"];
  const rows = core.comparison.equipmentComparisonItems(
    comparison,
    equipment,
    mods,
  );
  const base = new Map(
    comparison.profiles.vanilla.items.map((row) => [row.itemId, row]),
  );
  const modded = new Map(
    comparison.profiles.modded.items.map((row) => [row.itemId, row]),
  );
  const expected = equipment
    .map((item) => {
      const modVariant =
        mods.length &&
        (!base.has(item.id) ||
          !item.modifiedBy.length ||
          item.modifiedBy.some((id) => allowed.has(id)));
      return {
        item,
        rule: (modVariant ? modded : base).get(item.id),
        ammo: comparison.profiles[modVariant ? "modded" : "vanilla"].ammo,
      };
    })
    .filter(({ rule }) => rule && enabled(rule.requires));
  sameIds(
    rows.map(({ item }) => item),
    expected.map(({ item }) => item),
    `${label} comparison membership`,
  );
  for (const [index, { item, rule, ammo }] of expected.entries()) {
    const actual = rows[index].record;
    assert.deepEqual(
      actual.stats,
      item.stats,
      `${label} comparison stats ${item.id}`,
    );
    assert.deepEqual(
      actual.ammoRules.map(({ itemId }) => itemId),
      rule.ammoRules
        .filter(
          ({ itemId }) =>
            ammo[itemId] &&
            allowed.has(ammo[itemId].pack) &&
            enabled(ammo[itemId].requires),
        )
        .map(({ itemId }) => itemId),
      `${label} comparison ammo ${item.id}`,
    );
    sameIds(
      actual.effects,
      rule.effects.filter((effect) => enabled(effect.requires)),
      `${label} comparison effects ${item.id}`,
    );
  }
  result.comparison = rows.length;

  const waters = profile(facts["waters-planning"], mods);
  const pond = waters.ponds.filter((row) => allowed.has(row.contentPack));
  const waterConditions = core.water.waterConditions(prefs);
  for (const row of pond) {
    const projected = core.water.visiblePond(row, allowed);
    const enabledRewards = row.rewards.filter((reward) =>
      allowed.has(reward.contentPack),
    );
    assert.deepEqual(
      projected.rewards,
      enabledRewards,
      `${label} pond reward membership ${row.id}`,
    );
    for (const requested of [1, row.maxPopulation]) {
      const population = core.ponds.population(projected, requested);
      const evaluated = core.ponds.economy(
        projected,
        population,
        waterConditions,
      );
      assert.equal(
        evaluated.population,
        requested,
        `${label} pond population ${row.id}`,
      );
      assert(
        Number.isFinite(evaluated.income),
        `${label} pond income ${row.id}`,
      );
    }
  }
  const allowedFish = waters.fish.filter((row) => allowed.has(row.contentPack));
  const smoky = core.smoking.project(
    allowedFish,
    [0, 1, 2, 3],
    waterConditions,
  );
  assert.equal(
    smoky.length,
    allowedFish.length * 4,
    `${label} smoking quality rows`,
  );
  assert(
    smoky.every(
      (row) => allowed.has(row.contentPack) && Number.isFinite(row.gain),
    ),
    `${label} smoking values`,
  );
  const { fish: fishIndex, sites: waterSites } = core.water.projectWaterSites(
    waters,
    mods,
  );
  sameIds(
    waterSites,
    waters.sites.filter((row) => allowed.has(row.contentPack)),
    `${label} water site membership`,
  );
  assert.deepEqual([...fishIndex.keys()].sort(), ids(allowedFish));
  const lake = waterSites.find(({ id }) => id === "Mountain|");
  assert(lake, `${label} missing original mountain lake`);
  const scenario = {
    ...waterConditions,
    season: "summer",
    weather: "dry",
    day: 1,
    start: 600,
    end: 2600,
    level: 10,
    depth: 2,
    perfect: 0,
    bobbers: 1,
  };
  const combinations = core.sites.combinations(lake, scenario);
  assert.equal(combinations.length, 1, `${label} mountain lake scenario`);
  const fishScope = new Set(fishIndex.keys());
  const site = core.sites.queryRange(
    lake,
    combinations[0],
    fishIndex,
    fishScope,
  );
  assert(
    site.listed.length && site.listed.every((fish) => fishScope.has(fish.id)),
    `${label} site listed fish scope`,
  );
  assert(Number.isFinite(site.value.raw), `${label} mountain lake model`);
  result.waters = {
    ponds: pond.length,
    smoking: smoky.length,
    sites: waterSites.length,
  };

  const processing = profile(facts["processing-planning"], mods);
  const processingInput = core.processingConditions.processingConditions(prefs);
  const routes = processing.routes.filter(
    (row) =>
      allowed.has(row.owner) &&
      enabled(row.packs) &&
      (row.group !== "animal" ||
        row.owners.some((id) => allowed.has(processing.animals[id]?.pack))),
  );
  for (const group of ["crop", "animal"]) {
    const inGroup = routes.filter((row) => row.group === group);
    assert(inGroup.length > 0, `${label} processing ${group}`);
    for (const route of inGroup) {
      const model = core.processing.evaluateRoute(
        processing,
        route,
        processingInput,
        false,
      );
      assert(
        Number.isFinite(model.raw) &&
          (model.gain === null || Number.isFinite(model.gain)),
        `${label} processing ${group} value ${route.id}`,
      );
    }
    result["processing-" + group] = inGroup.length;
  }
  return result;
}

try {
  const matrix = canonical("catalogue-counts");
  const modIds = matrix.contentPacks
    .filter(({ id }) => id !== "V")
    .map(({ id }) => id);
  assert.equal(modIds.length, 9);
  assert.equal(matrix.categoryIds.length, 17);
  assert.equal(matrix.rows.length, 2 ** modIds.length);
  const facts = readInputs(matrix);
  const core = loadCore();
  const professions = core.professions.normalizeProfessions(undefined);
  let checked = 0;
  const failures = [];
  report.planningExamples = {};
  for (const [mask, baked] of matrix.rows.entries()) {
    const mods = modIds.filter((_, index) => mask & (1 << index));
    const label = `${mask} [${mods.join(",")}]`;
    try {
      const expected = rawCatalogue(facts, mods);
      const values = matrix.categoryIds.map(
        (category) => expected[category].length,
      );
      assert.deepEqual(baked, values, `Baked counts differ: ${label}`);
      const items = checkCatalogue(
        core,
        facts,
        mods,
        expected,
        label,
        professions,
      );
      const planning = checkPlanning(
        core,
        facts,
        mods,
        items,
        label,
        professions,
      );
      if ([0, 1, 4, 8, 12, 511].includes(mask)) {
        report.planningExamples[mask] = planning;
      }
      checked++;
    } catch (error) {
      failures.push({ mask, mods, message: error.message.split("\n")[0] });
      if (failures.length === 10) {
        break;
      }
    }
  }
  report.checks = {
    masks: checked,
    expectedMasks: matrix.rows.length,
    categories: matrix.categoryIds,
    modIds,
    comparedCells: checked * matrix.categoryIds.length,
  };
  report.failures = failures;
  assert.equal(failures.length, 0, JSON.stringify(failures));
  assert.equal(checked, matrix.rows.length);
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  report.error = error.stack || String(error);
  process.exitCode = 1;
} finally {
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify({
      status: report.status,
      artifacts: report.artifacts,
      checks: report.checks,
      failures: report.failures,
      error: report.error,
    }),
  );
}
