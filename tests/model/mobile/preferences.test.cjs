const path = require("node:path");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const {
  parsePreferences,
  defaultPreferences,
  preferencesSchemaVersion,
} = require("../../../web/mobile/src/platform/preferences.ts");
const {
  availablePreferences,
} = require("../../../web/mobile/src/platform/catalogue-pins.ts");
const {
  projectCatalogueProfiles,
} = require("../../../web/mobile/src/platform/catalogue-profiles.ts");
const {
  defaultListQueries,
  availableListQueries,
} = require("../../../web/mobile/src/platform/catalogue-queries.ts");
const {
  createCatalogueState,
  reduceCatalogueState,
} = require("../../../web/mobile/src/platform/catalogue-state.ts");
const read = (name) =>
  JSON.parse(
    readFileSync(
      path.resolve(".build/mobile/inputs/current/data", name + ".json"),
      "utf8",
    ),
  );
const fish = read("catalogue");
const crops = read("crops");
const forage = read("forage");
const equipment = read("equipment");
const artisan = read("artisan-index");
const honey = read("honey-index");
const plants = read("plants");
const devices = read("devices");
const animals = read("animals");
const cooking = read("cooking");
const sources = {
  data: fish,
  cropData: crops,
  forageData: forage,
  equipmentData: equipment,
  artisanListData: artisan,
  plantsData: plants,
  devicesData: devices,
  animalsData: animals,
};
const cookingIds = new Set(
  Object.values(cooking.profiles).flatMap((profile) =>
    profile.items.map((item) => item.id),
  ),
);
const complete = (preferences) =>
  availablePreferences(preferences, {
    ...sources,
    cookingPinIds: cookingIds,
    honeyListData: honey,
  });
const current = (value) =>
  parsePreferences({ schemaVersion: preferencesSchemaVersion, ...value });
test("catalogue loads reuse other projected lists and Mod changes update their scope", () => {
  const contentPacks = fish.profiles.modded.contentPacks;
  const reduce = (state, action) =>
    reduceCatalogueState(state, action, contentPacks);
  let state = reduce(createCatalogueState(), {
    type: "preferences",
    changes: { selectedMods: ["SVE"] },
  });
  state = reduce(state, { type: "loaded", data: fish });
  const projectedFish = state.profiles.profile;
  assert.ok(projectedFish.contentPacks.some(({ id }) => id === "SVE"));
  state = reduce(state, { type: "cropLoaded", data: crops });
  assert.ok(state.profiles.cropProfile);
  assert.equal(state.profiles.profile, projectedFish);
  state = reduce(state, { type: "load" });
  assert.equal(state.profiles.profile, projectedFish);
  state = reduce(state, { type: "error", error: "资料加载失败" });
  assert.equal(state.profiles.profile, projectedFish);
  state = reduce(state, {
    type: "preferences",
    changes: { selectedMods: [] },
  });
  assert.equal(state.profiles.profile, fish.profiles.vanilla);
});
test("monster pins retain native IDs and are checked after the lazy catalogue loads", () => {
  const vanilla = "(Monster)Mummy";
  const mod = "(Monster)Stygium Miner";
  const missing = "(Monster)missing";
  const value = current({ pinnedIds: [vanilla, mod, missing, "(Monster)"] });
  assert.deepEqual(complete(value).pinnedIds, [vanilla, mod, missing]);
  const monsterIds = new Set(read("monsters").items.map(({ id }) => id));
  assert.deepEqual(
    availablePreferences(value, {
      ...sources,
      monsterPinIds: monsterIds,
    }).pinnedIds,
    [vanilla, mod],
  );
});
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
const queryKeys = Object.keys(defaultListQueries());
function noPersistedQueries(preferences) {
  for (const key of queryKeys) {
    assert.equal(Object.hasOwn(preferences, key), false, key);
  }
}

test("only schema19 restores global choices; older schemas have no recovery path", () => {
  assert.equal(preferencesSchemaVersion, 19);
  for (
    let schemaVersion = 0;
    schemaVersion < preferencesSchemaVersion;
    schemaVersion++
  ) {
    const old = parsePreferences({
      schemaVersion,
      selectedMods: ["SVE"],
      pinnedIds: ["(O)128"],
      professions: legalProfessions,
      rivera: true,
      dryingRackIndoors: true,
      query: { search: "太阳鱼" },
    });
    assert.deepEqual(old, defaultPreferences());
    noPersistedQueries(old);
  }
});

test("current settings preserve five legal profession branches, global conditions and qualified pins", () => {
  const value = current({
    selectedMods: ["RSV", "SVE", "RSV", "", null, 3],
    pinnedIds: ["(O)128", "(O)Mod.Fish", "(O)128", "中文鱼名"],
    professions: legalProfessions,
    rivera: true,
    bearKnowledge: true,
    artifactBook: true,
  });
  assert.deepEqual(value.selectedMods, ["RSV", "SVE"]);
  assert.deepEqual(value.pinnedIds, ["(O)128", "(O)Mod.Fish"]);
  assert.deepEqual(value.professions, legalProfessions);
  assert.equal(value.rivera, true);
  assert.equal(value.bearKnowledge, true);
  assert.equal(value.artifactBook, true);
  noPersistedQueries(value);
  assert.equal(Object.hasOwn(value, "profile"), false);
  assert.equal(Object.hasOwn(value, "profession"), false);
});

test("malformed stored identities and impossible profession branches cannot enter global preferences", () => {
  const value = current({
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
    bearKnowledge: "true",
    artifactBook: 1,
  });
  assert.deepEqual(value.selectedMods, ["SVE"]);
  assert.deepEqual(value.pinnedIds, ["(O)145"]);
  assert.deepEqual(value.professions, {
    ...emptyProfessions,
    fishing: { level5: "6", level10: null },
    mining: { level5: "18", level10: "20" },
  });
  assert.equal(value.rivera, false);
  assert.equal(value.bearKnowledge, false);
  assert.equal(value.artifactBook, false);
});

test("planning assumptions and native event flags persist independently", () => {
  const value = current({
    assumptions: { coalPrice: 0, hayPrice: 75, dailyLuck: -0.1 },
    goldenCracker: true,
    fishingEvents: {
      1056732: true,
      5553210: false,
      69069247: true,
      unrelated: true,
    },
  });
  assert.deepEqual(value.assumptions, {
    coalPrice: 0,
    hayPrice: 75,
    dailyLuck: -0.1,
  });
  assert.deepEqual(value.fishingEvents, {
    1056732: true,
    5553210: false,
    69069247: true,
  });
  assert.equal(value.goldenCracker, true);
  const malformed = current({
    assumptions: { coalPrice: -4, hayPrice: "50", dailyLuck: 0.126 },
    goldenCracker: 1,
    fishingEvents: { 1056732: "true" },
  });
  assert.deepEqual(malformed.assumptions, defaultPreferences().assumptions);
  assert.deepEqual(malformed.fishingEvents, defaultPreferences().fishingEvents);
  assert.equal(malformed.goldenCracker, false);
});

test("query fields are rejected from durable parsing and every fresh list starts without filters", () => {
  const injected = Object.fromEntries(
    queryKeys.map((key) => [
      key,
      {
        search: "应忽略",
        season: "winter",
        contentPack: "SVE",
        siteId: "Beach",
        deviceId: "(BC)10",
        kind: "sword",
        sort: "price-desc",
      },
    ]),
  );
  const value = current({
    ...injected,
    selectedMods: ["SVE"],
    plantingSettings: { fertilizerId: "466", paddyWatered: false },
  });
  noPersistedQueries(value);
  assert.deepEqual(value.plantingSettings, {
    fertilizerId: "466",
    paddyWatered: false,
  });
  const a = defaultListQueries();
  const b = defaultListQueries();
  for (const [key, query] of Object.entries(a)) {
    const rows = key === "plantQueries" ? Object.values(query) : [query];
    for (const row of rows) {
      assert.equal(row.search, "");
      assert.equal(row.contentPack, "all");
      if ("season" in row) {
        assert.equal(row.season, "all");
      }
      if ("siteId" in row) {
        assert.equal(row.siteId, "all");
      }
      if ("deviceId" in row) {
        assert.equal(row.deviceId, "all");
      }
      if ("kind" in row) {
        assert.equal(row.kind, "all");
      }
    }
    assert.notEqual(query, b[key]);
  }
  assert.notEqual(a.plantQueries.flower, b.plantQueries.flower);
  noPersistedQueries(
    parsePreferences({
      ...JSON.parse(JSON.stringify(value)),
      schemaVersion: preferencesSchemaVersion,
    }),
  );
});

test("live list queries legalize source changes independently without becoming stored preferences", () => {
  const allMods = fish.profiles.modded.contentPacks
    .filter((p) => p.id !== "V")
    .map((p) => p.id);
  const modFish = fish.profiles.modded.fish.find((r) => r.contentPack !== "V");
  const modSite = fish.profiles.modded.sites.find((r) => r.contentPack !== "V");
  const modArtisan = artisan.profiles.modded.items.find((item) =>
    allMods.includes(item.contentPack),
  );
  const modHoney = honey.profiles.modded.items.find(
    (item) => item.honey && allMods.includes(item.contentPack),
  );
  assert(modFish && modSite && modArtisan && modHoney);
  let queries = defaultListQueries();
  assert.equal(Object.hasOwn(queries.artisanQuery, "deviceId"), false);
  queries = {
    ...queries,
    query: {
      ...queries.query,
      search: "太阳鱼",
      season: "winter",
      contentPack: modFish.contentPack,
      siteId: modSite.id,
    },
    cropQuery: {
      ...queries.cropQuery,
      sort: "growth-asc",
    },
    artisanQuery: {
      ...queries.artisanQuery,
      search: "蜂蜜",
      contentPack: modArtisan.contentPack,
      deviceId: "(BC)missing",
    },
    honeyQuery: {
      ...queries.honeyQuery,
      search: "桃子",
      season: "summer",
      contentPack: modHoney.contentPack,
    },
    plantQueries: {
      ...queries.plantQueries,
      tree: {
        ...queries.plantQueries.tree,
        search: "橡",
        contentPack: "missing",
      },
    },
  };
  const before = JSON.stringify(queries);
  const modded = availableListQueries(
    queries,
    projectCatalogueProfiles({ ...sources, honeyListData: honey }, allMods),
  );
  assert.equal(modded.query.contentPack, modFish.contentPack);
  assert.equal(modded.query.siteId, modSite.id);
  assert.equal(modded.artisanQuery.contentPack, modArtisan.contentPack);
  assert.equal(modded.honeyQuery.contentPack, modHoney.contentPack);
  const pendingHoney = availableListQueries(
    queries,
    projectCatalogueProfiles(sources, []),
  );
  assert.equal(pendingHoney.artisanQuery.contentPack, "all");
  assert.equal(pendingHoney.honeyQuery.contentPack, modHoney.contentPack);
  const vanilla = availableListQueries(
    queries,
    projectCatalogueProfiles({ ...sources, honeyListData: honey }, []),
  );
  assert.equal(vanilla.query.contentPack, "all");
  assert.equal(vanilla.query.siteId, "all");
  assert.equal(vanilla.query.search, "太阳鱼");
  assert.equal(vanilla.query.season, "winter");
  assert.equal(vanilla.cropQuery.sort, "growth-asc");
  assert.equal(Object.hasOwn(vanilla.artisanQuery, "deviceId"), false);
  assert.equal(vanilla.artisanQuery.search, "蜂蜜");
  assert.equal(vanilla.honeyQuery.contentPack, "all");
  assert.equal(vanilla.honeyQuery.search, "桃子");
  assert.equal(vanilla.honeyQuery.season, "summer");
  assert.equal(vanilla.plantQueries.tree.contentPack, "all");
  assert.equal(vanilla.plantQueries.tree.search, "橡");
  assert.equal(JSON.stringify(queries), before);
  noPersistedQueries(current({ selectedMods: allMods, ...queries }));
});

test("changing legal Mod choices preserves hidden native pins and profession choices", () => {
  const modFish = fish.profiles.modded.fish.find((r) => r.contentPack !== "V");
  assert(modFish);
  const value = current({
    selectedMods: ["RSV", modFish.contentPack],
    pinnedIds: ["(O)145", `(O)${modFish.id}`, "(O)missing"],
    professions: legalProfessions,
    rivera: true,
  });
  const before = JSON.stringify(value);
  const modded = complete(value);
  assert.strictEqual(modded.selectedMods, value.selectedMods);
  const vanilla = complete({ ...modded, selectedMods: [] });
  assert.deepEqual(vanilla.pinnedIds, ["(O)145", `(O)${modFish.id}`]);
  assert.deepEqual(vanilla.professions, legalProfessions);
  assert.equal(vanilla.rivera, true);
  assert.equal(JSON.stringify(value), before);
});

test("unloaded domain facts cannot discard pins; the loaded native identity union removes only invalid pins", () => {
  const native = forage.profiles.vanilla.items.find(
    (item) =>
      !fish.profiles.vanilla.fish.some((r) => r.id === item.id) &&
      !crops.profiles.vanilla.crops.some((r) => r.id === item.id),
  );
  assert(native);
  const value = current({
    pinnedIds: ["(O)454", "(O)145", `(O)${native.id}`, "(O)missing"],
  });
  assert.deepEqual(
    availablePreferences(value, { data: fish }).pinnedIds,
    value.pinnedIds,
  );
  assert.deepEqual(
    availablePreferences(value, {
      data: fish,
      cropData: crops,
      forageData: forage,
    }).pinnedIds,
    value.pinnedIds,
  );
  assert.strictEqual(
    availablePreferences(value, {
      ...sources,
      data: null,
      cookingPinIds: cookingIds,
    }),
    value,
    "A deliberately deferred fish catalogue leaves native pins and the preferences snapshot intact",
  );
  assert.deepEqual(complete(value).pinnedIds, [
    "(O)454",
    "(O)145",
    `(O)${native.id}`,
  ]);
});

test("native seed pins remain valid across Mod visibility and complete lazy-domain validation", () => {
  const seed = crops.profiles.modded.crops
    .flatMap((c) => c.plantings.map((p) => p.seed))
    .find((s) => s.contentPack !== "V");
  assert(seed);
  const value = current({
    selectedMods: [seed.contentPack],
    pinnedIds: ["(O)472", `(O)${seed.id}`, "(O)missing"],
  });
  assert.deepEqual(
    availablePreferences(value, { data: fish }).pinnedIds,
    value.pinnedIds,
  );
  assert.deepEqual(complete({ ...value, selectedMods: [] }).pinnedIds, [
    "(O)472",
    `(O)${seed.id}`,
  ]);
});

test("qualified equipment pins keep native namespaces and await complete readiness", () => {
  const value = current({
    pinnedIds: ["(W)65", "(O)65", "(B)65", "(W)65", "中文", "(W)missing"],
  });
  assert.deepEqual(value.pinnedIds, ["(W)65", "(O)65", "(B)65", "(W)missing"]);
  assert.deepEqual(
    availablePreferences(value, {
      data: fish,
      cropData: crops,
      forageData: forage,
    }).pinnedIds,
    value.pinnedIds,
  );
  const loaded = complete(value);
  assert(loaded.pinnedIds.includes("(W)65"));
  assert(!loaded.pinnedIds.includes("(W)missing"));
});

test("trinkets share equipment identity readiness while hidden Mod keychain pins survive", () => {
  const keychain = equipment.profiles.modded.items.find(
    (i) => i.kind === "trinket" && i.contentPack !== "V",
  );
  assert(keychain);
  const value = current({
    selectedMods: [keychain.contentPack, ...keychain.requires],
    pinnedIds: ["(TR)FrogEgg", keychain.id, "(TR)missing"],
  });
  assert.deepEqual(
    availablePreferences(value, {
      data: fish,
      cropData: crops,
      forageData: forage,
    }).pinnedIds,
    value.pinnedIds,
  );
  assert.deepEqual(complete({ ...value, selectedMods: [] }).pinnedIds, [
    "(TR)FrogEgg",
    keychain.id,
  ]);
});

test("artisan global events retain legal player implications independently of transient queries", () => {
  const value = current({
    pinnedIds: ["(O)340", "(O)missing"],
    artisanEvents: {
      morganAnimalGoodsCurrent: true,
      susan: true,
      marnieCheese: "true",
    },
  });
  assert.equal(value.artisanEvents.morganAnimalGoods, true);
  assert.equal(value.artisanEvents.morganAnimalGoodsCurrent, true);
  assert.equal(value.artisanEvents.marnieCheese, false);
  assert.deepEqual(
    availablePreferences(value, {
      data: fish,
      cropData: crops,
      forageData: forage,
      equipmentData: equipment,
    }).pinnedIds,
    value.pinnedIds,
  );
  const loaded = complete(value);
  assert.deepEqual(loaded.pinnedIds, ["(O)340"]);
  assert.equal(loaded.artisanEvents.susan, true);
  assert.equal(current({ artisanEvents: [] }).artisanEvents.susan, false);
});

test("drying defaults to outdoors and keeps the indoor choice while the rack is unavailable", () => {
  assert.equal(defaultPreferences().dryingRackIndoors, false);
  for (const invalid of [undefined, null, false, "true", 1]) {
    assert.equal(
      current({ dryingRackIndoors: invalid }).dryingRackIndoors,
      false,
    );
  }
  const restored = current({
    selectedMods: [],
    dryingRackIndoors: true,
    processingWaySelections: { '["Cornucopia_DryingRack"]': false },
  });
  assert.equal(complete(restored).dryingRackIndoors, true);
});

test("planning equipment choices restore by ordered native IDs and exclude direct sale", () => {
  const selections = {
    '["12"]': true,
    '["12","16"]': false,
    '["16","12"]': true,
  };
  for (const raw of [true, false]) {
    const restored = current({
      processingWaySelections: {
        ...selections,
        raw,
        " raw ": true,
        "[]": true,
        '[ "12" ]': true,
        "chain:12|16": true,
        12: true,
        "": true,
        bad: "true",
      },
    });
    assert.deepEqual(restored.processingWaySelections, selections);
    assert.strictEqual(
      complete(restored).processingWaySelections,
      restored.processingWaySelections,
    );
  }
  for (const invalid of [undefined, false, [], "raw"]) {
    assert.deepEqual(
      current({ processingWaySelections: invalid }).processingWaySelections,
      {},
    );
  }
});

test("planting settings persist and composite plant pins await their real source domain", () => {
  const composite = plants.profiles.vanilla.plants.find((r) =>
    r.id.startsWith("["),
  );
  assert(composite);
  const value = current({
    pinnedIds: [composite.id, "(O)340", "(O)missing"],
    plantingSettings: { fertilizerId: "466", paddyWatered: false },
  });
  assert.deepEqual(value.plantingSettings, {
    fertilizerId: "466",
    paddyWatered: false,
  });
  assert.deepEqual(
    availablePreferences(value, {
      data: fish,
      cropData: crops,
      forageData: forage,
      equipmentData: equipment,
      artisanListData: artisan,
    }).pinnedIds,
    value.pinnedIds,
  );
  const loaded = complete(value);
  assert.deepEqual(loaded.pinnedIds, [composite.id, "(O)340"]);
  assert.deepEqual(loaded.plantingSettings, value.plantingSettings);
  assert.deepEqual(
    current({
      plantingSettings: { fertilizerId: "805", paddyWatered: "false" },
    }).plantingSettings,
    { fertilizerId: "none", paddyWatered: true },
  );
});

test("device building and animal composite pins retain independent lazy-domain identities", () => {
  const mod = animals.profiles.modded.animals.find(
    (r) => r.contentPack !== "V",
  );
  assert(mod);
  const animalPin = JSON.stringify(["animal", "White Chicken"]);
  const modPin = JSON.stringify(["animal", mod.id]);
  const value = current({
    pinnedIds: [
      "Mill",
      "(BC)12",
      "(BC)missing",
      animalPin,
      modPin,
      JSON.stringify(["animal", "missing"]),
      "(O)176",
      "(O)missing",
    ],
    artifactBook: true,
  });
  assert.deepEqual(
    availablePreferences(value, { data: fish }).pinnedIds,
    value.pinnedIds,
  );
  const loaded = complete(value);
  assert.deepEqual(loaded.pinnedIds, [
    "Mill",
    "(BC)12",
    animalPin,
    modPin,
    "(O)176",
  ]);
  assert.equal(loaded.artifactBook, true);
});

test("honey flavor pins await their own index and validate independently of artisan pins", () => {
  const wild = JSON.stringify(["honey", "(O)340", null]);
  const rose = JSON.stringify(["honey", "(O)340", "(O)595"]);
  const invalid = JSON.stringify(["honey", "(O)340", "(O)missing"]);
  const mod = honey.profiles.modded.values.find(
    (v) =>
      v.itemId === "(O)340" && v.preserve && v.packs.some((p) => p !== "V"),
  );
  assert(mod);
  const modPin = JSON.stringify(["honey", "(O)340", mod.preserve]);
  const native = "(O)340";
  const missingNative = "(O)missing";
  const value = current({
    pinnedIds: [wild, rose, modPin, invalid, native, missingNative],
  });
  assert.deepEqual(
    availablePreferences(value, { data: fish }).pinnedIds,
    value.pinnedIds,
  );
  assert.deepEqual(
    availablePreferences(value, { ...sources, cookingPinIds: cookingIds })
      .pinnedIds,
    [wild, rose, modPin, invalid, native],
  );
  assert.deepEqual(
    availablePreferences(value, { honeyListData: honey }).pinnedIds,
    [wild, rose, modPin, native, missingNative],
  );
  assert.deepEqual(complete(value).pinnedIds, [wild, rose, modPin, native]);
});
