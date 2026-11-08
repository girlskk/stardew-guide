const { buildSync } = require("esbuild");
const path = require("node:path");
const assert = require("node:assert/strict");
const { test } = require("node:test");

const root = path.resolve(__dirname, "../..");
const outfile = path.join(root, ".build/mobile/tests/preferences.cjs");
buildSync({
  entryPoints: [path.join(root, "web/mobile/src/platform/preferences.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "cjs",
});
const { parsePreferences, availablePreferences } = require(outfile);

const equipment = require(path.join(root, ".build/mobile/data/equipment.json"));
const artisan = require(path.join(root, ".build/mobile/data/artisan.json"));
const plants = require(path.join(root, ".build/mobile/data/plants.json"));
const animals = require(path.join(root, ".build/mobile/data/animals.json"));

const emptyProfessions = {
  farming: { level5: null, level10: null },
  foraging: { level5: null, level10: null },
  fishing: { level5: null, level10: null },
  mining: { level5: null, level10: null },
  combat: { level5: null, level10: null },
};
const legalProfessions = {
  farming: { level5: "1", level10: "4" },
  foraging: { level5: "13", level10: "16" },
  fishing: { level5: "6", level10: "9" },
  mining: { level5: "19", level10: "23" },
  combat: { level5: "25", level10: "29" },
};

test("reject old settings without restoring either the old profession or other preferences", () => {
  for (const schemaVersion of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) {
    const old = parsePreferences({
      schemaVersion,
      profile: "modded",
      selectedMods: ["SVE"],
      pinnedIds: ["(O)128"],
      profession: "angler",
      professions: legalProfessions,
      rivera: true,
      query: { search: "太阳鱼" },
      plantQueries: { herb: { search: "退役分类" } },
    });
    assert.deepEqual(old.selectedMods, []);
    assert.deepEqual(old.pinnedIds, []);
    assert.deepEqual(old.professions, emptyProfessions);
    assert.equal(old.rivera, false);
    assert.equal(old.query.search, "");
    assert.equal(Object.hasOwn(old, "profession"), false);
    assert.equal(Object.hasOwn(old, "profile"), false);
    assert.equal(Object.hasOwn(old.plantQueries, "herb"), false);
  }
});

test("current settings preserve five independent legal native profession branches and pins", () => {
  const current = parsePreferences({
    schemaVersion: 14,
    selectedMods: ["RSV", "SVE", "RSV", "", null, 3],
    pinnedIds: ["(O)128", "(O)Mod.Fish", "(O)128", "中文鱼名"],
    professions: legalProfessions,
    rivera: true,
    query: { season: "winter", sort: "price-desc" },
  });
  assert.deepEqual(current.pinnedIds, ["(O)128", "(O)Mod.Fish"]);
  assert.deepEqual(current.selectedMods, ["RSV", "SVE"]);
  assert.deepEqual(current.professions, legalProfessions);
  assert.equal(current.rivera, true);
  assert.equal(current.query.season, "winter");
  assert.equal(Object.hasOwn(current, "profession"), false);
  assert.equal(Object.hasOwn(current, "profile"), false);
});

test("selected Mods normalize against the current catalogue without dropping hidden pins or professions", () => {
  const data = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const modFish = data.profiles.modded.fish.find(
    (fish) => fish.contentPack !== "V",
  );
  const modSite = data.profiles.modded.sites.find(
    (site) => site.contentPack !== "V",
  );
  assert.ok(modFish);
  assert.ok(modSite);
  const preferences = parsePreferences({
    schemaVersion: 14,
    selectedMods: ["RSV", modFish.contentPack, "unknown", "V", " "],
    pinnedIds: ["(O)145", `(O)${modFish.id}`, "(O)missing"],
    professions: {
      ...legalProfessions,
      fishing: { level5: "6", level10: "8" },
    },
    rivera: true,
    query: {
      search: "太阳鱼",
      season: "winter",
      contentPack: modFish.contentPack,
      siteId: modSite.id,
      sort: "price-desc",
    },
  });
  const saved = JSON.stringify(preferences);
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const modded = availablePreferences(
    preferences,
    data,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(
    modded.selectedMods,
    data.profiles.modded.contentPacks
      .filter((pack) => ["RSV", modFish.contentPack].includes(pack.id))
      .map((pack) => pack.id),
  );
  const vanilla = availablePreferences(
    { ...modded, selectedMods: [] },
    data,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(vanilla.selectedMods, []);
  assert.deepEqual(vanilla.pinnedIds, ["(O)145", `(O)${modFish.id}`]);
  assert.equal(vanilla.query.contentPack, "all");
  assert.equal(vanilla.query.siteId, "all");
  assert.equal(vanilla.query.search, "太阳鱼");
  assert.equal(vanilla.query.season, "winter");
  assert.equal(vanilla.query.sort, "price-desc");
  assert.equal(vanilla.rivera, true);
  assert.deepEqual(vanilla.professions, preferences.professions);
  assert.deepEqual(
    availablePreferences(
      { ...vanilla, selectedMods: [modFish.contentPack] },
      data,
      crops,
      forage,
      equipment,
      artisan,
      plants,
    ).pinnedIds,
    vanilla.pinnedIds,
  );
  assert.equal(JSON.stringify(preferences), saved);
});

test("malformed persisted values cannot become legal profession, filter or entity identities", () => {
  const preferences = parsePreferences({
    schemaVersion: 14,
    selectedMods: [null, 12, "SVE", "SVE", ""],
    pinnedIds: [null, 145, "(O)", "(O)145"],
    professions: {
      farming: { level5: 1, level10: "4" },
      foraging: { level5: "19", level10: "16" },
      fishing: { level5: "6", level10: "10" },
      mining: { level5: "18", level10: "20" },
      combat: "25",
    },
    rivera: "true",
    query: {
      search: null,
      season: "rain",
      sort: "random",
      contentPack: 1,
      siteId: false,
    },
  });
  assert.deepEqual(preferences.selectedMods, ["SVE"]);
  assert.equal(Object.hasOwn(preferences, "profile"), false);
  assert.deepEqual(preferences.pinnedIds, ["(O)145"]);
  assert.deepEqual(preferences.professions, {
    ...emptyProfessions,
    fishing: { level5: "6", level10: null },
    mining: { level5: "18", level10: "20" },
  });
  assert.equal(preferences.rivera, false);
  assert.deepEqual(preferences.query, {
    search: "",
    season: "all",
    sort: "name",
    contentPack: "all",
    siteId: "all",
  });
});

test("unloaded domain facts cannot discard saved pins; all loaded facts validate their union", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const preferences = parsePreferences({
    schemaVersion: 14,
    pinnedIds: ["(O)454", "(O)145", "(O)missing"],
    cropQuery: {
      search: "上古水果",
      season: "fall",
      sort: "price-desc",
      contentPack: "unknown",
    },
    query: { search: "太阳鱼" },
  });
  const pending = availablePreferences(preferences, fish);
  assert.deepEqual(pending.pinnedIds, preferences.pinnedIds);
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const native = forage.profiles.vanilla.items.find(
    (item) =>
      !fish.profiles.vanilla.fish.some((x) => x.id === item.id) &&
      !crops.profiles.vanilla.crops.some((x) => x.id === item.id),
  );
  assert.ok(native);
  const withForagePin = {
    ...pending,
    pinnedIds: [...pending.pinnedIds, `(O)${native.id}`],
  };
  assert.deepEqual(
    availablePreferences(withForagePin, fish, crops).pinnedIds,
    withForagePin.pinnedIds,
  );
  const loaded = availablePreferences(
    withForagePin,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(loaded.pinnedIds, ["(O)454", "(O)145", `(O)${native.id}`]);
  assert.equal(loaded.cropQuery.contentPack, "all");
  assert.equal(loaded.cropQuery.search, "上古水果");
  assert.equal(loaded.query.search, "太阳鱼");
});

test("current forage query and bear event normalize and persist independently", () => {
  const value = parsePreferences({
    schemaVersion: 14,
    bearKnowledge: true,
    forageQuery: {
      search: "黑莓",
      season: "fall",
      sort: "price-asc",
      contentPack: "SVE",
    },
    cropQuery: { search: "玉米" },
    query: { search: "太阳鱼" },
  });
  assert.equal(value.bearKnowledge, true);
  assert.deepEqual(value.forageQuery, {
    search: "黑莓",
    season: "fall",
    sort: "price-asc",
    contentPack: "SVE",
  });
  assert.equal(value.cropQuery.search, "玉米");
  assert.equal(value.query.search, "太阳鱼");
  const malformed = parsePreferences({
    schemaVersion: 14,
    bearKnowledge: "true",
    forageQuery: {
      search: null,
      season: "rain",
      sort: "random",
      contentPack: 2,
    },
  });
  assert.equal(malformed.bearKnowledge, false);
  assert.deepEqual(malformed.forageQuery, {
    search: "",
    season: "all",
    sort: "name",
    contentPack: "all",
  });
});

test("seed preferences are independent and native seed pins survive complete domain validation", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const modSeed = crops.profiles.modded.crops
    .flatMap((crop) => crop.plantings.map((planting) => planting.seed))
    .find((seed) => seed.contentPack !== "V");
  assert.ok(modSeed);
  const preferences = parsePreferences({
    schemaVersion: 14,
    selectedMods: [modSeed.contentPack],
    pinnedIds: ["(O)472", `(O)${modSeed.id}`, "(O)missing"],
    seedQuery: {
      search: "防风草",
      season: "spring",
      sort: "growth-asc",
      contentPack: modSeed.contentPack,
    },
    cropQuery: { search: "玉米", season: "summer" },
    query: { search: "太阳鱼" },
    forageQuery: { search: "黑莓" },
  });
  const pending = availablePreferences(preferences, fish);
  assert.deepEqual(pending.pinnedIds, preferences.pinnedIds);
  const vanilla = availablePreferences(
    { ...pending, selectedMods: [] },
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(vanilla.pinnedIds, ["(O)472", `(O)${modSeed.id}`]);
  assert.deepEqual(vanilla.seedQuery, {
    search: "防风草",
    season: "spring",
    sort: "growth-asc",
    contentPack: "all",
  });
  assert.equal(vanilla.cropQuery.search, "玉米");
  assert.equal(vanilla.query.search, "太阳鱼");
  assert.equal(vanilla.forageQuery.search, "黑莓");
  const malformed = parsePreferences({
    schemaVersion: 14,
    seedQuery: {
      search: 3,
      season: "rain",
      sort: "random",
      contentPack: false,
    },
  });
  assert.deepEqual(malformed.seedQuery, {
    search: "",
    season: "all",
    sort: "name",
    contentPack: "all",
  });
});

test("equipment qualified pins await all six domains and current query stays independent", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const preferences = parsePreferences({
    schemaVersion: 14,
    pinnedIds: ["(W)65", "(O)65", "(B)65", "(W)65", "中文", "(W)missing"],
    equipmentQuery: {
      search: "彩虹猫",
      kind: "sword",
      contentPack: "unknown",
      sort: "damage-desc",
    },
    seedQuery: { search: "防风草" },
    cropQuery: { search: "玉米" },
  });
  assert.deepEqual(preferences.pinnedIds, [
    "(W)65",
    "(O)65",
    "(B)65",
    "(W)missing",
  ]);
  assert.deepEqual(
    availablePreferences(preferences, fish, crops, forage).pinnedIds,
    preferences.pinnedIds,
  );
  const loaded = availablePreferences(
    preferences,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert(loaded.pinnedIds.includes("(W)65"));
  assert(!loaded.pinnedIds.includes("(W)missing"));
  assert.equal(loaded.equipmentQuery.search, "彩虹猫");
  assert.equal(loaded.equipmentQuery.contentPack, "all");
  assert.equal(loaded.seedQuery.search, "防风草");
  assert.equal(loaded.cropQuery.search, "玉米");
});

test("trinkets share equipment readiness and pins while preserving an independent current query", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const keychain = equipment.profiles.modded.items.find(
    (item) => item.kind === "trinket" && item.contentPack !== "V",
  );
  assert(keychain);
  const saved = parsePreferences({
    schemaVersion: 14,
    selectedMods: [keychain.contentPack, ...keychain.requires],
    pinnedIds: ["(TR)FrogEgg", keychain.id, "(TR)missing"],
    trinketQuery: {
      search: "青蛙",
      contentPack: keychain.contentPack,
      sort: "sale-desc",
    },
    equipmentQuery: { search: "无限", kind: "sword", sort: "damage-desc" },
    seedQuery: { search: "防风草" },
  });
  const pending = availablePreferences(saved, fish, crops, forage);
  assert.deepEqual(pending.pinnedIds, saved.pinnedIds);
  const current = availablePreferences(
    { ...pending, selectedMods: [] },
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(current.pinnedIds, ["(TR)FrogEgg", keychain.id]);
  assert.deepEqual(current.trinketQuery, {
    search: "青蛙",
    contentPack: "all",
    sort: "sale-desc",
  });
  assert.equal(current.equipmentQuery.search, "无限");
  assert.equal(current.equipmentQuery.kind, "sword");
  assert.equal(current.equipmentQuery.sort, "damage-desc");
  assert.equal(current.seedQuery.search, "防风草");
  const malformed = parsePreferences({
    schemaVersion: 14,
    trinketQuery: { search: false, contentPack: 2, sort: "damage-desc" },
  });
  assert.deepEqual(malformed.trinketQuery, {
    search: "",
    contentPack: "all",
    sort: "name",
  });
});

test("artisan events preserve legal player scope, independent query and native domain pins", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const saved = parsePreferences({
    schemaVersion: 14,
    pinnedIds: ["(O)340", "(O)missing"],
    artisanEvents: {
      morganAnimalGoodsCurrent: true,
      susan: true,
      marnieCheese: "true",
    },
    artisanQuery: { search: "蜂蜜", deviceId: "(BC)10", sort: "price-desc" },
    equipmentQuery: { search: "无限" },
  });
  assert.equal(saved.artisanEvents.morganAnimalGoods, true);
  assert.equal(saved.artisanEvents.morganAnimalGoodsCurrent, true);
  assert.equal(saved.artisanEvents.marnieCheese, false);
  assert.deepEqual(
    availablePreferences(saved, fish, crops, forage, equipment).pinnedIds,
    saved.pinnedIds,
  );
  const loaded = availablePreferences(
    saved,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(loaded.pinnedIds, ["(O)340"]);
  assert.equal(loaded.artisanQuery.search, "蜂蜜");
  assert.equal(loaded.artisanQuery.deviceId, "(BC)10");
  assert.equal(loaded.artisanEvents.susan, true);
  assert.equal(loaded.equipmentQuery.search, "无限");
  const malformed = parsePreferences({
    schemaVersion: 14,
    artisanQuery: { search: 42, deviceId: 3, sort: "random" },
    artisanEvents: [],
  });
  assert.equal(malformed.artisanQuery.search, "");
  assert.equal(malformed.artisanQuery.sort, "name");
  assert.equal(malformed.artisanEvents.susan, false);
});

test("planting settings and three plant queries persist independently and sixth-domain composites survive hydration", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const composite = plants.profiles.vanilla.plants.find((row) =>
    row.id.startsWith("["),
  );
  assert(composite);
  const saved = parsePreferences({
    schemaVersion: 14,
    pinnedIds: [composite.id, "(O)340", "(O)missing"],
    plantingSettings: { fertilizerId: "466", paddyWatered: false },
    plantQueries: {
      flower: { search: "玫瑰", season: "summer" },
      tree: { search: "橡", sort: "growth-asc" },
    },
  });
  assert.deepEqual(saved.plantingSettings, {
    fertilizerId: "466",
    paddyWatered: false,
  });
  assert.deepEqual(
    availablePreferences(saved, fish, crops, forage, equipment, artisan)
      .pinnedIds,
    saved.pinnedIds,
  );
  const loaded = availablePreferences(
    saved,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    null,
    animals,
  );
  assert.deepEqual(loaded.pinnedIds, [composite.id, "(O)340"]);
  assert.deepEqual(loaded.plantingSettings, saved.plantingSettings);
  assert.equal(loaded.plantQueries.tree.search, "橡");
  assert.equal(loaded.plantQueries.flower.search, "玫瑰");
  assert.equal(loaded.plantQueries.bush.search, "");
  assert.deepEqual(Object.keys(loaded.plantQueries), [
    "flower",
    "tree",
    "bush",
  ]);
  const invalid = parsePreferences({
    schemaVersion: 14,
    plantingSettings: { fertilizerId: "805", paddyWatered: "false" },
    plantQueries: { tree: { season: "monsoon", sort: "random" } },
  });
  assert.deepEqual(invalid.plantingSettings, {
    fertilizerId: "none",
    paddyWatered: true,
  });
  assert.equal(invalid.plantQueries.tree.season, "all");
});

test("device queries and native building pins survive lazy loading and source switches", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const devices = require(path.join(root, ".build/mobile/data/devices.json"));
  const saved = parsePreferences({
    schemaVersion: 14,
    pinnedIds: ["Mill", "(BC)12", "(BC)missing"],
    deviceQuery: { search: "小桶", contentPack: "SVE", sort: "name-desc" },
  });
  assert.deepEqual(
    availablePreferences(saved, fish).pinnedIds,
    saved.pinnedIds,
  );
  const loaded = availablePreferences(
    saved,
    fish,
    null,
    null,
    null,
    null,
    null,
    devices,
  );
  assert.deepEqual(loaded.pinnedIds, ["Mill", "(BC)12"]);
  assert.equal(loaded.deviceQuery.contentPack, "all");
  assert.equal(loaded.deviceQuery.search, "小桶");
  assert.equal(loaded.deviceQuery.sort, "name-desc");
});

test("animal and product queries share native pins safely across lazy domains", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const crops = require(path.join(root, ".build/mobile/data/crops.json"));
  const forage = require(path.join(root, ".build/mobile/data/forage.json"));
  const devices = require(path.join(root, ".build/mobile/data/devices.json"));
  const modAnimal = animals.profiles.modded.animals.find(
    (animal) => animal.contentPack !== "V",
  );
  const saved = parsePreferences({
    schemaVersion: 14,
    pinnedIds: [
      JSON.stringify(["animal", "White Chicken"]),
      JSON.stringify(["animal", modAnimal.id]),
      JSON.stringify(["animal", "missing"]),
      "(O)176",
      "(O)missing",
    ],
    animalQuery: { search: "白鸡", contentPack: "SVE", sort: "maturity-asc" },
    animalProductQuery: {
      search: "蛋",
      contentPack: "SVE",
      sort: "price-desc",
    },
    artifactBook: true,
  });
  const pending = availablePreferences(
    saved,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    devices,
  );
  assert.deepEqual(pending.pinnedIds, saved.pinnedIds);
  const loaded = availablePreferences(
    saved,
    fish,
    crops,
    forage,
    equipment,
    artisan,
    plants,
    devices,
    animals,
  );
  assert.deepEqual(loaded.pinnedIds, [
    JSON.stringify(["animal", "White Chicken"]),
    JSON.stringify(["animal", modAnimal.id]),
    "(O)176",
  ]);
  assert.equal(loaded.animalQuery.search, "白鸡");
  assert.equal(loaded.animalQuery.contentPack, "all");
  assert.equal(loaded.animalProductQuery.search, "蛋");
  assert.equal(loaded.artifactBook, true);
});

test("honey flavors persist independently and await only artisan facts for native pin validation", () => {
  const fish = require(path.join(root, ".build/mobile/data/catalogue.json"));
  const wild = JSON.stringify(["honey", "(O)340", null]);
  const rose = JSON.stringify(["honey", "(O)340", "(O)595"]);
  const invalid = JSON.stringify(["honey", "(O)340", "(O)missing"]);
  const mod = artisan.profiles.modded.variants.find(
    (v) =>
      v.itemId === "(O)340" &&
      v.preserve &&
      v.contentPacks.some((p) => p !== "V"),
  );
  assert(mod);
  const modPin = JSON.stringify(["honey", "(O)340", mod.preserve]);
  const saved = parsePreferences({
    schemaVersion: 14,
    pinnedIds: [wild, rose, modPin, invalid],
    honeyQuery: { search: "玫瑰", contentPack: "all", sort: "price-desc" },
    artisanQuery: { search: "果酒" },
  });
  assert.deepEqual(
    availablePreferences(saved, fish).pinnedIds,
    saved.pinnedIds,
  );
  const loaded = availablePreferences(saved, fish, null, null, null, artisan);
  assert.deepEqual(loaded.pinnedIds, [wild, rose, modPin]);
  assert.equal(loaded.honeyQuery.search, "玫瑰");
  assert.equal(loaded.artisanQuery.search, "果酒");
  assert.equal(loaded.honeyQuery.sort, "price-desc");
  assert.deepEqual(
    parsePreferences({ ...saved, schemaVersion: 14 }).honeyQuery,
    saved.honeyQuery,
  );
});
