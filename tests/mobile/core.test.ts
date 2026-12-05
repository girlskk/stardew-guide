import "./catalogue-counts.test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  formatNumber,
  formatPercent,
} from "../../web/core/shared/format-number.mjs";
import "./fish-capture.test";
import "./equipment.test";
import "./trinkets.test";
import "./devices.test";
import "./cooking.test";
import "./recovery.test";
import "./monsters.test";
import "./animals.test";
import "./honey.test";
import { fixtureFertilizers, growthFixture } from "./crop-growth.fixture";
import { defaultsPlantingSettings } from "../../web/core/domains/crops/catalogue";
import {
  defaultsFishQuery,
  entityId,
  normalizeFishQuery,
  professionIndex,
  queryFish,
  selectPrice,
  riveraAffects,
} from "../../web/core/domains/fish/catalogue";
import { parseMobileFishData } from "../../web/core/domains/fish/validation";
import type {
  Fish,
  Habitat,
  MobileFishData,
  MobileFishProfile,
} from "../../web/core/domains/fish/contracts";
import {
  normalizeSelectedMods,
  selectContentProfile,
} from "../../web/core/domains/fish/content";
import { selectFishPrice } from "../../web/core/domains/fish/prices";
import {
  normalizeProfessions,
  selectProfession,
  skills,
} from "../../web/core/domains/professions/catalogue";
import type {
  Crop,
  CropPlanting,
  MobileCropData,
  MobileCropProfile,
} from "../../web/core/domains/crops/contracts";
import {
  cropConditions,
  cropQualityCells,
  cropEntityId,
  defaultsCropQuery,
  getCrop,
  getSeed,
  seedPurchaseRange,
  normalizeCropQuery,
  parseMobileCropData,
  queryCrops,
  selectCropGrowth,
  selectCropPrices,
} from "../../web/core/domains/crops/catalogue";
import { selectCropProfile } from "../../web/core/domains/crops/content";

test("shared number formatting groups, rounds and preserves missing values", () => {
  assert.equal(formatNumber(null), "-");
  assert.equal(formatNumber(undefined), "-");
  assert.equal(formatNumber(NaN), "-");
  assert.equal(formatNumber(Infinity), "-");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(1234.5), "1,234.5");
  assert.equal(formatNumber(999.995), "1,000");
  assert.equal(formatNumber(-1.005), "-1.01");
  assert.equal(formatNumber(1234.5, 0), "1,235");
  assert.equal(formatNumber(0.000001, 6), "0.000001");
  assert.equal(formatNumber(1.23456, 3), "1.235");
  assert.equal(formatNumber(1.23456, 4), "1.2346");
  assert.equal(formatPercent(null), "-");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(0.00035), "0.04%");
  assert.equal(formatPercent(1.5e-8, 6), "0.000002%");
});

test("native profession catalogue covers the five skills and all thirty game IDs", () => {
  assert.deepEqual(
    Object.fromEntries(skills.map((skill) => [skill.id, skill.nativeSkillId])),
    { farming: 0, foraging: 2, fishing: 1, mining: 3, combat: 4 },
  );
  const ids = skills.flatMap((skill) =>
    skill.branches.flatMap((branch) => [
      branch.id,
      ...branch.children.map(([id]) => id),
    ]),
  );
  assert.equal(new Set(ids).size, 30);
  assert.deepEqual(
    ids.map(Number).sort((a, b) => a - b),
    Array.from({ length: 30 }, (_, id) => id),
  );
  assert(skills.every((skill) => Object.isFrozen(skill.branches)));
});

test("profession inputs reject cross-skill, orphaned and non-string identities", () => {
  const value = normalizeProfessions({
    farming: { level5: "6", level10: "8" },
    foraging: { level5: null, level10: "16" },
    fishing: { level5: 6, level10: 8 },
    mining: { level5: "18", level10: "23" },
    combat: { level5: "25", level10: "29" },
  });
  for (const id of ["farming", "foraging", "fishing"] as const) {
    assert.deepEqual(value[id], { level5: null, level10: null });
  }
  assert.deepEqual(value.mining, { level5: "18", level10: null });
  assert.deepEqual(value.combat, { level5: "25", level10: "29" });
  for (const input of [null, [], false, "职业"]) {
    assert.deepEqual(normalizeProfessions(input), normalizeProfessions({}));
  }
});

test("profession parent changes clear only incompatible children without mutating input", () => {
  const initial = normalizeProfessions({
    farming: { level5: "1", level10: "4" },
    fishing: { level5: "6", level10: "8" },
  });
  const before = JSON.stringify(initial);
  const switched = selectProfession(initial, "farming", 5, "0");
  assert.deepEqual(switched.farming, { level5: "0", level10: null });
  assert.deepEqual(switched.fishing, { level5: "6", level10: "8" });
  const child = selectProfession(switched, "farming", 10, "2");
  assert.deepEqual(child.farming, { level5: "0", level10: "2" });
  assert.deepEqual(selectProfession(child, "farming", 5, null).farming, {
    level5: null,
    level10: null,
  });
  assert.deepEqual(selectProfession(initial, "farming", 10, "2").farming, {
    level5: "1",
    level10: null,
  });
  assert.equal(JSON.stringify(initial), before);
});

// Independent explicit matrix: silver-quality value is truncated before profession.
// Base 75 -> silver 93, Fisher 116, Angler 139. Rivera doubles pre-final-truncation.
const facts = {
  prices: [
    [75, 93, 112, 150],
    [93, 116, 140, 187],
    [112, 139, 168, 225],
  ],
  riveraPrices: [
    [150, 186, 224, 300],
    [187, 232, 280, 375],
    [225, 279, 336, 450],
  ],
} as const;
const habitat = (locationId: string, seasons: Habitat["seasons"]): Habitat => ({
  id: `${locationId}:rule`,
  locationId,
  locationAreaId: null,
  siteIds: [`${locationId}|`],
  contentPack: "V",
  location: "同名地点",
  seasons,
  season: "显示文本不参与筛选",
  time: "全天",
  weather: "不限",
  method: "鱼竿",
  notes: "",
  magic: false,
  context: {
    ruleKey: `${locationId}:rule`,
    minimumFishingLevel: 0,
    specialReasons: [],
    festivalIds: [],
    days: [],
    condition: null,
    playerPosition: null,
    bobberPosition: null,
  },
  capture: {
    method: "rod",
    times: [[600, 2600]],
    weatherId: "all",
    eventIds: [],
  },
});
const fish = (id: string, contentPack = "V"): Fish => ({
  ...facts,
  id,
  name: "同名鱼",
  en: "Fish",
  contentPack,
  base: 75,
  legendary: false,
  icon: null,
  catchProfile: {
    methodId: "rod",
    difficulty: 0,
    motionId: "mixed",
    minLengthInches: 0,
    maxLengthInches: 10,
    sourceRefs: ["native:Data/Fish"],
  },
  restoration: null,
  habitats: [habitat("Town", ["spring"]), habitat("Beach", ["winter"])],
  habitatSeasons: ["spring", "winter"],
  habitatSeasonText: "春／冬",
  habitatTimeText: "全天",
  habitatLocationText: "同名地点",
});
const profile: MobileFishProfile = {
  profile: "modded",
  provenance: { sourceId: "fixture", gameVersion: "1.6.15" },
  contentPacks: [
    { id: "V", label: "原版" },
    { id: "RSV", label: "扩展" },
  ],
  fish: [fish("128"), fish("mod.fish", "RSV")],
  sites: ["Town", "Beach"].map((locationId) => ({
    id: `${locationId}|`,
    locationId,
    locationAreaId: null,
    name: "同名地点",
    contentPack: "V",
    fishIds: ["128", "mod.fish"],
    access: {
      coverage: "unknown",
      routeText: "未知",
      requirementsText: "未知",
      sourceRefs: [],
    },
  })),
};

function modSelectionFixture(): MobileFishData {
  const town = habitat("Town", ["spring"]);
  const hidden = {
    ...habitat("RSVForest", ["summer"]),
    contentPack: "RSV",
    location: "隐藏Mod地点",
    time: "隐藏Mod时间",
  };
  const rsvTown = {
    ...habitat("Town", ["fall"]),
    id: "Town:rsv-rule",
    contentPack: "RSV",
  };
  const sveWater = {
    ...habitat("SVEWater", ["summer"]),
    contentPack: "SVE",
    location: "扩展水域",
  };
  const magic = {
    ...sveWater,
    id: "SVEWater:magic-rule",
    magic: true,
    context: {
      ...sveWater.context,
      ruleKey: "SVEWater:magic-rule",
      specialReasons: ["magic-bait"] as const,
    },
    seasons: ["winter"] as const,
    location: "魔法地点",
    time: "魔法时段",
    capture: { ...sveWater.capture, times: [[800, 2000]] as const },
  };
  const baseFish = { ...fish("128"), habitats: [town, hidden, magic] };
  const unrecordedFish = { ...fish("176"), habitats: [rsvTown] };
  const sveFish = { ...fish("SVE.Fish", "SVE"), habitats: [sveWater] };
  const rsvFish = { ...fish("RSV.Fish", "RSV"), habitats: [hidden] };
  const siteTemplate = profile.sites[0];
  assert(siteTemplate);
  const makeSite = (
    locationId: string,
    contentPack: string,
    fishIds: readonly string[],
  ) => ({
    ...siteTemplate,
    id: `${locationId}|`,
    locationId,
    locationAreaId: null,
    contentPack,
    fishIds,
  });
  const townSite = makeSite("Town", "V", ["128", "176"]);
  const modded: MobileFishProfile = {
    ...profile,
    contentPacks: [
      { id: "V", label: "原版" },
      { id: "SVE", label: "扩展" },
      { id: "RSV", label: "山脊村" },
      { id: "MC", label: "无鱼类扩展" },
    ],
    fish: [baseFish, unrecordedFish, sveFish, rsvFish],
    sites: [
      townSite,
      makeSite("SVEWater", "SVE", ["128", "SVE.Fish"]),
      makeSite("RSVForest", "RSV", ["128", "RSV.Fish"]),
    ],
  };
  const vanilla: MobileFishProfile = {
    ...profile,
    profile: "vanilla",
    contentPacks: [{ id: "V", label: "原版" }],
    fish: [{ ...baseFish, habitats: [town] }],
    sites: [{ ...townSite, fishIds: ["128"] }],
  };
  return { profiles: { vanilla, modded } };
}

test("Mod selection is catalogued, deduplicated and empty selection uses vanilla facts", () => {
  const data = modSelectionFixture();
  assert.deepEqual(
    normalizeSelectedMods(
      ["RSV", "SVE", "RSV", "V", "unknown", 1],
      data.profiles.modded.contentPacks,
    ),
    ["SVE", "RSV"],
  );
  assert.deepEqual(
    normalizeSelectedMods(null, data.profiles.modded.contentPacks),
    [],
  );
  assert.strictEqual(selectContentProfile(data, []), data.profiles.vanilla);
  assert.strictEqual(
    selectContentProfile(data, ["V", "unrecorded"]),
    data.profiles.vanilla,
  );
});

test("Mod projection removes hidden captures and rebuilds actual site membership", () => {
  const data = modSelectionFixture();
  const before = JSON.stringify(data);
  const projected = selectContentProfile(data, ["SVE"]);
  assert.equal(projected.profile, "modded");
  assert.deepEqual(
    projected.contentPacks.map((pack) => pack.id),
    ["V", "SVE"],
  );
  assert.deepEqual(
    projected.fish.map((entry) => entry.id),
    ["128", "176", "SVE.Fish"],
  );
  const base = projected.fish.find((entry) => entry.id === "128");
  assert(base);
  assert.deepEqual(base.habitatSeasons, ["spring"]);
  assert.equal(base.habitatSeasonText, "春");
  assert.equal(base.habitatTimeText, "全天");
  assert.equal(base.habitatLocationText, "同名地点");
  assert(base.habitats.some((entry) => entry.magic));
  assert(base.habitats.every((entry) => entry.contentPack !== "RSV"));
  // Fish 176 stays visible, but its only Town capture belongs to a hidden Mod.
  // Intersecting the original Town list with visible fish would wrongly keep it.
  assert.deepEqual(
    projected.sites.find((site) => site.id === "Town|")?.fishIds,
    ["128"],
  );
  const unknown = projected.fish.find((entry) => entry.id === "176");
  assert(unknown);
  assert.deepEqual(unknown.habitats, []);
  assert.deepEqual(unknown.habitatSeasons, []);
  assert.equal(unknown.habitatSeasonText, "所选来源无普通捕获资料");
  assert.equal(unknown.habitatLocationText, "");
  assert(!projected.sites.some((site) => site.id === "RSVForest|"));
  const nativeOnly = selectContentProfile(data, ["MC"]);
  assert.equal(nativeOnly.profile, "modded");
  assert.deepEqual(
    nativeOnly.fish.map((entry) => entry.id),
    ["128", "176"],
  );
  assert.equal(JSON.stringify(data), before);
  const crossOwner = {
    ...data,
    profiles: {
      ...data.profiles,
      modded: {
        ...data.profiles.modded,
        fish: [
          {
            ...fish("128"),
            habitats: [
              {
                ...habitat("RSVForest", ["summer"]),
                location: "隐藏Mod地点",
              },
            ],
          },
        ],
        sites: [
          {
            id: "RSVForest|",
            name: "隐藏Mod地点",
            locationId: "RSVForest",
            locationAreaId: null,
            contentPack: "RSV",
            fishIds: ["128"],
            access: {
              coverage: "unknown" as const,
              routeText: "未知",
              requirementsText: "未知",
              sourceRefs: [],
            },
          },
        ],
      },
    },
  };
  assert.doesNotThrow(() => parseMobileFishData(crossOwner));
  const retained = selectContentProfile(crossOwner, ["SVE"]).fish[0];
  assert(retained);
  assert.deepEqual(retained.habitats, []);
  assert.equal(retained.habitatLocationText, "");
});

test("capture summary keeps distinct native areas even when their display names match", () => {
  const data = modSelectionFixture();
  const first = {
    ...habitat("Town", ["spring"]),
    locationAreaId: "north",
    siteIds: ["Town|north"],
  };
  const second = {
    ...habitat("Town", ["summer"]),
    id: "Town:south-rule",
    locationAreaId: "south",
    siteIds: ["Town|south"],
  };
  const source = data.profiles.modded;
  const siteTemplate = source.sites[0];
  assert(siteTemplate);
  const input: MobileFishData = {
    ...data,
    profiles: {
      ...data.profiles,
      modded: {
        ...source,
        fish: [{ ...fish("128"), habitats: [first, second] }],
        sites: ["north", "south"].map((area) => ({
          ...siteTemplate,
          id: `Town|${area}`,
          locationAreaId: area,
          fishIds: ["128"],
        })),
      },
    },
  };
  const selected = selectContentProfile(input, ["SVE"]).fish[0];
  assert(selected);
  assert.deepEqual(selected.habitatSeasons, ["spring", "summer"]);
  assert.equal(selected.habitatLocationText, "同名地点；同名地点");
});
test("Rivera label applies only to active event prices that differ for this fish", () => {
  const eligible = fish("128");
  const unaffected = { ...eligible, riveraPrices: eligible.prices };
  for (const profession of ["none", "fisher", "angler"] as const) {
    assert.equal(riveraAffects(eligible, { profession, rivera: false }), false);
    assert.equal(riveraAffects(eligible, { profession, rivera: true }), true);
    assert.equal(
      riveraAffects(unaffected, { profession, rivera: true }),
      false,
    );
  }
});

test("current professional matrices preserve exact native rounding and quality stages", () => {
  assert.equal(
    selectFishPrice(facts, { profession: 1, rivera: false }, 1),
    116,
  );
  assert.equal(selectFishPrice(facts, { profession: 2, rivera: true }, 1), 279);
  assert.equal(
    selectPrice(fish("128"), { profession: "pirate", rivera: false }, 1),
    116,
  );
  for (const role of ["none", "trapper", "mariner", "luremaster"] as const) {
    assert.equal(professionIndex(role), 0);
  }
  assert.equal(professionIndex("angler"), 2);
});
test("pins share native identity across profiles, obey filters and never duplicate", () => {
  const before = JSON.stringify(profile);
  const pinned = [entityId(fish("128")), entityId(fish("mod.fish"))];
  const all = queryFish(
    profile,
    defaultsFishQuery,
    { profession: "none", rivera: false },
    pinned,
  );
  assert.equal(all.total, 2);
  assert.equal(all.pinned.length, 2);
  assert.equal(all.others.length, 0);
  const vanilla = {
    ...profile,
    fish: profile.fish.filter((row) => row.contentPack === "V"),
  };
  assert.equal(
    queryFish(
      vanilla,
      defaultsFishQuery,
      { profession: "none", rivera: false },
      pinned,
    ).pinned.length,
    1,
  );
  assert.equal(
    queryFish(
      profile,
      defaultsFishQuery,
      { profession: "none", rivera: false },
      pinned,
    ).pinned.length,
    2,
  );
  assert.equal(
    queryFish(
      profile,
      { ...defaultsFishQuery, search: "不存在" },
      { profession: "none", rivera: false },
      pinned,
    ).total,
    0,
  );
  assert.equal(JSON.stringify(profile), before);
  assert.deepEqual(pinned, ["(O)128", "(O)mod.fish"]);
});
test("site and season conditions must match the same capture context", () => {
  const conditions = { profession: "none", rivera: false } as const;
  assert.equal(
    queryFish(
      profile,
      { ...defaultsFishQuery, siteId: "Town|", season: "winter" },
      conditions,
      [],
    ).total,
    0,
  );
  assert.equal(
    queryFish(
      profile,
      { ...defaultsFishQuery, siteId: "Beach|", season: "winter" },
      conditions,
      [],
    ).total,
    2,
  );
  assert.equal(
    queryFish(
      profile,
      { ...defaultsFishQuery, siteId: "unknown" },
      conditions,
      [],
    ).total,
    0,
  );
});
test("current-contract boundary rejects invalid numeric facts, identities and links", () => {
  const valid = {
    profiles: { vanilla: { ...profile, profile: "vanilla" }, modded: profile },
  };
  assert.equal(parseMobileFishData(valid).profiles.modded.fish.length, 2);
  assert.throws(
    () => parseMobileFishData({ ...valid, obsolete: true }),
    /鱼类资料合同不合法/,
  );
  const damaged = structuredClone(valid);
  damaged.profiles.modded.fish = [fish("128"), fish("128")];
  assert.throws(() => parseMobileFishData(damaged), /duplicate-id/);
  const invalidPrice = structuredClone(valid);
  Object.assign(invalidPrice.profiles.modded.fish[0] ?? {}, { prices: [[-1]] });
  assert.throws(() => parseMobileFishData(invalidPrice), /prices/);
  const wrongSite = structuredClone(valid);
  Object.assign(wrongSite.profiles.modded.fish[0]?.habitats[0] ?? {}, {
    siteIds: ["Beach|"],
  });
  assert.throws(() => parseMobileFishData(wrongSite), /habitat.siteIds/);
  const unknownSource = structuredClone(valid);
  Object.assign(unknownSource.profiles.modded.fish[0]?.habitats[0] ?? {}, {
    contentPack: "unrecorded",
  });
  assert.throws(
    () => parseMobileFishData(unknownSource),
    /habitat.contentPack/,
  );
  assert.deepEqual(normalizeFishQuery(null), defaultsFishQuery);
});
test("fish metadata boundary preserves zero, inedible and signed four-quality restoration", () => {
  const input = (entry: Fish | object) => ({
    profiles: {
      vanilla: { ...profile, profile: "vanilla" },
      modded: { ...profile, fish: [entry, ...profile.fish.slice(1)] },
    },
  });
  const zero = parseMobileFishData(input(fish("128"))).profiles.modded.fish[0];
  assert.equal(zero?.catchProfile.difficulty, 0);
  assert.equal(zero?.habitats[0]?.context.minimumFishingLevel, 0);
  assert.equal(zero?.restoration, null);
  const signed = {
    ...fish("128"),
    restoration: { energy: [-5, 0, 4, 8], health: [-2, 0, 1, 3] },
  };
  assert.deepEqual(
    parseMobileFishData(input(signed)).profiles.modded.fish[0]?.restoration,
    signed.restoration,
  );
  assert.throws(
    () =>
      parseMobileFishData(
        input({
          ...signed,
          restoration: { energy: [1, 2, 3], health: [1, 2, 3, 4] },
        }),
      ),
    /restoration/,
  );
  assert.throws(
    () =>
      parseMobileFishData(
        input({
          ...signed,
          restoration: { energy: [1, 2.5, 3, 4], health: [1, 2, 3, 4] },
        }),
      ),
    /restoration/,
  );
  assert.throws(
    () =>
      parseMobileFishData(
        input({
          ...signed,
          catchProfile: { ...signed.catchProfile, difficulty: null },
        }),
      ),
    /catchProfile/,
  );
  const firstHabitat = signed.habitats[0];
  assert(firstHabitat);
  assert.throws(
    () =>
      parseMobileFishData(
        input({
          ...signed,
          habitats: [
            {
              ...firstHabitat,
              context: { ...firstHabitat.context, minimumFishingLevel: null },
            },
            ...signed.habitats.slice(1),
          ],
        }),
      ),
    /context/,
  );
});
test("fresh exported profiles satisfy current contract and known vanilla price evidence", () => {
  const file = path.resolve(".build/mobile/inputs/current/data/catalogue.json");
  const data = parseMobileFishData(
    JSON.parse(readFileSync(file, "utf8")) as unknown,
  );
  assert.ok(data.profiles.vanilla.fish.length > 0);
  assert.ok(
    data.profiles.modded.fish.length > data.profiles.vanilla.fish.length,
  );
  const sunfish = data.profiles.vanilla.fish.find((row) => row.id === "145");
  assert.ok(sunfish);
  assert.equal(
    selectPrice(sunfish, { profession: "none", rivera: false }, 0),
    30,
  );
  assert.equal(
    selectPrice(sunfish, { profession: "angler", rivera: false }, 3),
    90,
  );
});

test("all current independent Mod selections keep native membership and capture links coherent", () => {
  const data = parseMobileFishData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/catalogue.json"),
        "utf8",
      ),
    ) as unknown,
  );
  const before = JSON.stringify(data);
  const modIds = data.profiles.modded.contentPacks
    .filter((pack) => pack.id !== "V")
    .map((pack) => pack.id);
  assert.equal(modIds.length, 9);
  for (let mask = 0; mask < 2 ** modIds.length; mask++) {
    const selected = modIds.filter((_, index) => mask & (1 << index));
    const projected = selectContentProfile(data, selected);
    const allowed = new Set(["V", ...selected]);
    const fishById = new Map(projected.fish.map((entry) => [entry.id, entry]));
    const sitesById = new Map(
      projected.sites.map((entry) => [entry.id, entry]),
    );
    assert.equal(fishById.size, projected.fish.length);
    assert.equal(sitesById.size, projected.sites.length);
    assert(projected.contentPacks.every((pack) => allowed.has(pack.id)));
    for (const fish of projected.fish) {
      assert(allowed.has(fish.contentPack));
      for (const habitat of fish.habitats) {
        assert(allowed.has(habitat.contentPack));
        for (const siteId of habitat.siteIds) {
          const site = sitesById.get(siteId);
          assert(site?.fishIds.includes(fish.id));
        }
      }
    }
    for (const site of projected.sites) {
      assert(allowed.has(site.contentPack));
      for (const fishId of site.fishIds) {
        assert(
          fishById
            .get(fishId)
            ?.habitats.some((habitat) => habitat.siteIds.includes(site.id)),
        );
      }
    }
  }
  const all = selectContentProfile(data, modIds);
  assert.equal(all.fish.length, data.profiles.modded.fish.length);
  assert.equal(all.sites.length, data.profiles.modded.sites.length);
  assert.equal(JSON.stringify(data), before);
});

const cropPlantingFixture = (
  itemId: string,
  seedId = "499",
  contentPack = "V",
): CropPlanting => ({
  id: JSON.stringify(["crop-harvest", seedId, "base", itemId]),
  ruleId: "base",
  seed: {
    id: seedId,
    name: "同名种子",
    en: "Seed",
    contentPack,
    icon: null,
    salePrice: 0,
    acquisition: { coverage: "unknown", offers: [], methods: [] },
    description: "原生种子说明",
    sourceRefs: ["native-objects:" + seedId],
  },
  seasons: ["spring", "summer", "fall"],
  special: true,
  growthDays: 28,
  growth: growthFixture(),
  regrowDays: 7,
  qualityMask: 15,
  harvestExperience: 38,
  sickle: false,
  trellis: false,
  cultivationNotes: ["基础成熟时间，未应用生长加成"],
  sourceRefs: ["native-crops:499"],
});
const cropFixture = (
  id: string,
  contentPack = "V",
  overrides: Partial<Crop> = {},
): Crop => ({
  id,
  name: "同名水果",
  en: "Ancient Fruit",
  contentPack,
  icon: null,
  categoryId: -79,
  categoryLabel: "水果",
  base: 550,
  prices: [
    [550, 687, 825, 1100],
    [605, 755, 907, 1210],
  ],
  restoration: null,
  description: "千万年来冬眠中的水果。",
  notes: [],
  plantings: [cropPlantingFixture(id, `${id}-seed`, contentPack)],
  uses: [
    {
      id: `tailoring:${id}:native-rule`,
      kind: "tailoring",
      label: "原生裁制规则",
      contentPacks: ["V"],
      sourceRefs: ["native-tailoring:rule"],
    },
  ],
  usesCoverage: "partial",
  sourceRefs: ["native-objects:454"],
  ...overrides,
});
const cropProfileFixture = (
  profile: MobileCropProfile["profile"],
  crops: readonly Crop[],
): MobileCropProfile => ({
  profile,
  provenance: { sourceId: "independent-fixture", gameVersion: "1.6.15" },
  contentPacks:
    profile === "vanilla"
      ? [{ id: "V", label: "原版" }]
      : [
          { id: "V", label: "原版" },
          { id: "MC", label: "更多作物" },
          { id: "SVE", label: "星露谷扩展" },
          { id: "RSV", label: "山脊村" },
          { id: "CR", label: "无作物的来源" },
        ],
  crops,
  fertilizers: fixtureFertilizers,
});
const noCropProfessions = normalizeProfessions({});
const tillerProfessions = normalizeProfessions({
  farming: { level5: "1", level10: null },
});

test("crop prices select the authoritative quality row and farming effects preserve base growth", () => {
  // Independent native Ancient Fruit evidence: truncation applies after all sale factors.
  const ancient = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454")],
  });
  assert.deepEqual(
    selectCropPrices(ancient, noCropProfessions),
    [550, 687, 825, 1100],
  );
  assert.deepEqual(
    selectCropPrices(ancient, tillerProfessions),
    [605, 755, 907, 1210],
  );
  for (const level10 of ["4", "5"]) {
    assert.deepEqual(
      selectCropPrices(
        ancient,
        normalizeProfessions({ farming: { level5: "1", level10 } }),
      ),
      [605, 755, 907, 1210],
    );
  }
  assert.deepEqual(
    selectCropPrices(
      ancient,
      normalizeProfessions({
        farming: { level5: "0", level10: "2" },
        fishing: { level5: "6", level10: "8" },
      }),
    ),
    [550, 687, 825, 1100],
  );
  assert.deepEqual(
    cropConditions(
      normalizeProfessions({ farming: { level5: "1", level10: "5" } }),
    ),
    { tiller: true, agriculturist: true },
  );
  assert.equal(ancient.plantings[0]?.growthDays, 28);
  assert.equal(ancient.plantings[0]?.regrowDays, 7);
  const planting = ancient.plantings[0];
  assert.ok(planting);
  assert.equal(
    selectCropGrowth(
      planting,
      noCropProfessions,
      defaultsPlantingSettings,
      fixtureFertilizers,
    ).days,
    28,
  );
  assert.equal(
    selectCropGrowth(
      planting,
      normalizeProfessions({ farming: { level5: "1", level10: "5" } }),
      defaultsPlantingSettings,
      fixtureFertilizers,
    ).days,
    25,
  );
  assert.equal(ancient.restoration, null);
  assert.equal(cropEntityId(ancient), "(O)454");
});

test("crop query uses native identities, one harvest per entity and genuine season/restriction facts", () => {
  const winter: CropPlanting = {
    ...cropPlantingFixture("454", "winter.seed"),
    seasons: ["winter"],
    growthDays: 5,
    growth: growthFixture(5, 4),
    regrowDays: null,
    special: false,
  };
  const ancient = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454"), winter],
  });
  const flower = cropFixture("591", "V", {
    categoryId: -80,
    categoryLabel: "花",
  });
  const other = cropFixture("other", "V", {
    name: "同名水果",
    plantings: [
      { ...cropPlantingFixture("other", "other.seed"), special: false },
    ],
  });
  const data = cropProfileFixture("vanilla", [ancient, other, flower]);
  const before = JSON.stringify(data);
  assert.equal(
    queryCrops(
      data,
      defaultsCropQuery,
      noCropProfessions,
      [],
      defaultsPlantingSettings,
    ).total,
    2,
  );
  const winterResult = queryCrops(
    data,
    { ...defaultsCropQuery, season: "winter" },
    noCropProfessions,
    [],
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    winterResult.others.map(({ crop }) => crop.id),
    ["454"],
  );
  assert.deepEqual(
    queryCrops(
      data,
      { ...defaultsCropQuery, season: "special" },
      noCropProfessions,
      [],
      defaultsPlantingSettings,
    ).others.map(({ crop }) => crop.id),
    ["454"],
  );
  for (const search of [
    "454",
    "(O)454",
    "499",
    "(O)499",
    "winter.seed",
    "ancient fruit",
  ]) {
    assert.equal(
      queryCrops(
        data,
        { ...defaultsCropQuery, search },
        noCropProfessions,
        [],
        defaultsPlantingSettings,
      ).total,
      search === "ancient fruit" ? 2 : 1,
    );
  }
  assert.equal(getCrop(data, "591"), flower);
  assert.equal(getCrop(data, "(O)454"), undefined);
  assert.equal(JSON.stringify(data), before);
});

test("crop display and price ordering share conditions and filtered pins appear exactly once", () => {
  const ancient = cropFixture("454");
  const expensive = cropFixture("expensive", "MC", {
    prices: [
      [1000, 1250, 1500, 2000],
      [1100, 1375, 1650, 2200],
    ],
  });
  const data = cropProfileFixture("modded", [ancient, expensive]);
  const pins = ["(O)454", "(O)expensive"];
  const result = queryCrops(
    data,
    { ...defaultsCropQuery, sort: "price-desc" },
    tillerProfessions,
    pins,
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    result.pinned.map(({ crop, price }) => [crop.id, price]),
    [
      ["expensive", 1100],
      ["454", 605],
    ],
  );
  assert.equal(result.others.length, 0);
  assert.equal(result.total, 2);
  for (const entry of result.pinned) {
    assert.equal(
      entry.price,
      selectCropPrices(entry.crop, tillerProfessions)[0],
    );
  }
  assert.equal(
    queryCrops(
      data,
      { ...defaultsCropQuery, contentPack: "V" },
      tillerProfessions,
      pins,
      defaultsPlantingSettings,
    ).total,
    1,
  );
  assert.equal(
    queryCrops(
      data,
      { ...defaultsCropQuery, search: "不存在" },
      tillerProfessions,
      pins,
      defaultsPlantingSettings,
    ).total,
    0,
  );
  assert.deepEqual(pins, ["(O)454", "(O)expensive"]);
  assert.deepEqual(
    normalizeCropQuery({
      season: "fake",
      sort: "broken",
      contentPack: "",
      search: 4,
    }),
    defaultsCropQuery,
  );
  assert.equal(normalizeCropQuery({ season: "special" }).season, "special");
});

test("crop Mod projection filters seed and use dependencies while retaining immutable raw facts", () => {
  const v = cropFixture("454", "V", {
    plantings: [
      cropPlantingFixture("454"),
      cropPlantingFixture("454", "mod.seed", "MC"),
    ],
    uses: [
      {
        id: "bundle:base",
        kind: "bundle",
        label: "原版用途",
        contentPacks: ["V"],
        sourceRefs: ["native-bundle:base"],
      },
      {
        id: "recipe:joint",
        kind: "cooking",
        label: "共同依赖",
        contentPacks: ["MC", "RSV"],
        sourceRefs: ["native-recipe:joint"],
      },
    ],
  });
  const modId = "Native.Mod_namespace_crop_with_a_very_long_native_identifier";
  const mod = cropFixture(modId, "MC", {
    name: "名称很长的拓展作物，不用于任何身份判断",
  });
  const raw: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [cropFixture("454")]),
      modded: cropProfileFixture("modded", [v, mod]),
    },
  };
  const before = JSON.stringify(raw);
  const selected = selectCropProfile(raw, ["MC"]);
  assert.equal(selected.profile, "modded");
  assert.equal(selected.crops.length, 2);
  assert.equal(getCrop(selected, "454")?.plantings.length, 2);
  assert.deepEqual(
    getCrop(selected, "454")?.uses.map((use) => use.id),
    ["bundle:base"],
  );
  assert.equal(
    getCrop(selectCropProfile(raw, ["RSV"]), "454")?.plantings.length,
    1,
  );
  assert.equal(
    getCrop(selectCropProfile(raw, ["MC", "RSV"]), "454")?.uses.length,
    2,
  );
  assert.equal(selectCropProfile(raw, ["CR"]).profile, "modded");
  assert.equal(selectCropProfile(raw, ["unknown"]).profile, "vanilla");
  assert.equal(selectCropProfile(raw, []).profile, "vanilla");
  const pins = [`(O)${modId}`];
  assert.equal(
    queryCrops(
      selectCropProfile(raw, []),
      defaultsCropQuery,
      noCropProfessions,
      pins,
      defaultsPlantingSettings,
    ).pinned.length,
    0,
  );
  assert.equal(
    queryCrops(
      selected,
      defaultsCropQuery,
      noCropProfessions,
      pins,
      defaultsPlantingSettings,
    ).pinned.length,
    1,
  );
  assert.deepEqual(pins, [`(O)${modId}`]);
  assert.equal(JSON.stringify(raw), before);
});

test("crop boundary distinguishes inedible from signed restoration and rejects corrupt native facts", () => {
  const valid = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [cropFixture("454")]),
      modded: cropProfileFixture("modded", [
        cropFixture("454", "V", {
          restoration: { energy: [-5, -6, -9, -13], health: [-2, -2, -4, -5] },
        }),
      ]),
    },
  };
  const parsed = parseMobileCropData(valid);
  assert.equal(parsed.profiles.vanilla.crops[0]?.restoration, null);
  assert.equal(parsed.profiles.modded.crops[0]?.restoration?.energy[0], -5);
  assert.throws(
    () => parseMobileCropData({ ...valid, obsolete: true }),
    /作物资料合同不合法/,
  );
  const corruptions: readonly [Partial<Crop>, RegExp][] = [
    [{ id: "(O)454" }, /\.id/],
    [{ contentPack: "unknown" }, /contentPack/],
    [
      {
        prices: [
          [-1, 0, 0, 0],
          [0, 0, 0, 0],
        ],
      },
      /prices/,
    ],
    [{ icon: "crops/vanilla/../secret.png" }, /icon/],
    [{ plantings: [] }, /plantings/],
    [
      { plantings: [{ ...cropPlantingFixture("454"), id: "name-derived" }] },
      /planting.id/,
    ],
    [
      { plantings: [{ ...cropPlantingFixture("454"), growthDays: 0 }] },
      /growthDays/,
    ],
    [
      { plantings: [{ ...cropPlantingFixture("454"), regrowDays: 0 }] },
      /regrowDays/,
    ],
    [
      {
        plantings: [
          {
            ...cropPlantingFixture("454"),
            cultivationNotes: undefined,
          } as unknown as CropPlanting,
        ],
      },
      /cultivationNotes/,
    ],
    [
      {
        plantings: [
          { ...cropPlantingFixture("454"), seasons: ["spring", "spring"] },
        ],
      },
      /duplicate-id/,
    ],
    [{ sourceRefs: [] }, /sourceRefs/],
    [
      {
        uses: [
          {
            id: "recipe:missing",
            kind: "cooking",
            label: "不合法来源",
            contentPacks: ["missing"],
            sourceRefs: ["rule:missing"],
          },
        ],
      },
      /use.contentPacks/,
    ],
  ];
  for (const [change, expected] of corruptions) {
    const damaged = structuredClone(valid);
    Object.assign(damaged.profiles.modded.crops[0] ?? {}, change);
    assert.throws(() => parseMobileCropData(damaged), expected);
  }
  const duplicate = structuredClone(valid);
  duplicate.profiles.modded.crops = [cropFixture("454"), cropFixture("454")];
  assert.throws(() => parseMobileCropData(duplicate), /duplicate-id/);
});

test("fresh crop payload keeps native Ancient Fruit quality, growth and independent Mod membership", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/crops.json"),
        "utf8",
      ),
    ) as unknown,
  );
  const ancient = getCrop(data.profiles.vanilla, "454");
  assert.ok(ancient);
  assert.deepEqual(
    selectCropPrices(ancient, noCropProfessions),
    [550, 687, 825, 1100],
  );
  assert.deepEqual(
    selectCropPrices(ancient, tillerProfessions),
    [605, 755, 907, 1210],
  );
  assert(
    ancient.plantings.some(
      (planting) =>
        planting.seed.id === "499" &&
        planting.growthDays === 28 &&
        planting.regrowDays === 7,
    ),
  );
  const modIds = data.profiles.modded.contentPacks
    .filter((pack) => pack.id !== "V")
    .map((pack) => pack.id);
  assert.equal(modIds.length, 9);
  const before = JSON.stringify(data);
  for (let mask = 0; mask < 2 ** modIds.length; mask++) {
    const selected = modIds.filter((_, index) => mask & (1 << index));
    const projected = selectCropProfile(data, selected);
    const allowed = new Set(["V", ...selected]);
    assert.equal(
      new Set(projected.crops.map((crop) => crop.id)).size,
      projected.crops.length,
    );
    for (const crop of projected.crops) {
      assert(allowed.has(crop.contentPack));
      assert(crop.plantings.length > 0);
      assert(
        crop.plantings.every((planting) =>
          allowed.has(planting.seed.contentPack),
        ),
      );
      assert(
        crop.uses.every((use) =>
          use.contentPacks.every((pack) => allowed.has(pack)),
        ),
      );
    }
  }
  assert.equal(JSON.stringify(data), before);
});

test("seed detail uses one native identity and retains all currently visible harvest rules", () => {
  const first = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454", "499")],
  });
  const second = cropFixture("771", "V", {
    plantings: [cropPlantingFixture("771", "499")],
  });
  const mod = cropFixture("Mod.NativeCrop", "MC", {
    plantings: [cropPlantingFixture("Mod.NativeCrop", "Mod.NativeSeed", "MC")],
  });
  const data: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [first, second]),
      modded: cropProfileFixture("modded", [first, second, mod]),
    },
  };
  const before = JSON.stringify(data);
  const detail = getSeed(selectCropProfile(data, []), "499");
  assert.ok(detail);
  assert.equal(detail.seed.id, "499");
  assert.equal(detail.seed.acquisition.coverage, "unknown");
  assert.equal(detail.seed.description, "原生种子说明");
  assert.deepEqual(
    detail.plantings.map((entry) => entry.crop.id),
    ["454", "771"],
  );
  assert.equal(getSeed(data.profiles.vanilla, "同名种子"), undefined);
  assert.equal(
    getSeed(selectCropProfile(data, []), "Mod.NativeSeed"),
    undefined,
  );
  assert.equal(
    getSeed(selectCropProfile(data, ["MC"]), "Mod.NativeSeed")?.plantings[0]
      ?.crop.id,
    "Mod.NativeCrop",
  );
  assert.equal(JSON.stringify(data), before);
});

test("seed source boundary rejects missing data and conflicting repeated native seed facts", () => {
  const data = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [
        cropFixture("454", "V", {
          plantings: [cropPlantingFixture("454", "499")],
        }),
      ]),
      modded: cropProfileFixture("modded", [
        cropFixture("454", "V", {
          plantings: [cropPlantingFixture("454", "499")],
        }),
      ]),
    },
  };
  const missing = structuredClone(data);
  const seed = missing.profiles.vanilla.crops[0]?.plantings[0]?.seed;
  assert.ok(seed);
  Object.assign(seed, { acquisition: undefined });
  assert.throws(() => parseMobileCropData(missing), /acquisition/);
  const missingPrice = structuredClone(data);
  Object.assign(missingPrice.profiles.vanilla.crops[0]?.plantings[0]?.seed, {
    salePrice: undefined,
  });
  assert.throws(() => parseMobileCropData(missingPrice), /salePrice/);
  const extra = cropFixture("771", "V", {
    plantings: [cropPlantingFixture("771", "499")],
  });
  data.profiles.modded.crops = [
    ...data.profiles.modded.crops,
    {
      ...extra,
      plantings: extra.plantings.map((row) => ({
        ...row,
        seed: { ...row.seed, description: "同ID冲突事实" },
      })),
    },
  ];
  assert.throws(() => parseMobileCropData(data), /conflicting-native-facts/);
});

test("seed purchase summary respects explicit gold/barter values and selected Mod route dependencies", () => {
  const source = cropFixture("454", "V", {
    plantings: [cropPlantingFixture("454", "499")],
  });
  const first = source.plantings[0];
  assert.ok(first);
  const gold = {
    id: "native-shop-rule",
    shopId: "SeedShop",
    shop: "皮埃尔",
    kind: "gold" as const,
    price: 20,
    priceRange: null,
    trade: null,
    conditions: ["春季出售"],
    limited: false,
    contentPacks: ["V"],
    sourceRefs: ["native-shops:SeedShop/rule"],
  };
  const seed = {
    ...first.seed,
    acquisition: {
      coverage: "partial" as const,
      offers: [
        gold,
        { ...gold, id: "mod-shop-rule", price: 5, contentPacks: ["SVE"] },
        { ...gold, id: "limited", price: 1, limited: true },
        { ...gold, id: "unknown", price: null },
      ],
      methods: [
        {
          id: "mod-event",
          label: "事件获取",
          notes: [],
          materialCost: null,
          contentPacks: ["SVE"],
          sourceRefs: ["native-event:1"],
        },
      ],
    },
  };
  const crop = { ...source, plantings: [{ ...first, seed }] };
  const data: MobileCropData = {
    cropAlternatives: [],
    profiles: {
      vanilla: cropProfileFixture("vanilla", [source]),
      modded: cropProfileFixture("modded", [crop]),
    },
  };
  const before = JSON.stringify(data);
  const hidden = getSeed(selectCropProfile(data, ["MC"]), "499");
  assert.ok(hidden);
  assert.deepEqual(
    hidden.seed.acquisition.offers.map((offer) => offer.id),
    ["native-shop-rule", "limited", "unknown"],
  );
  assert.equal(hidden.seed.acquisition.methods.length, 0);
  assert.deepEqual(seedPurchaseRange(hidden.seed), [20, 20]);
  const active = getSeed(selectCropProfile(data, ["SVE"]), "499");
  assert.ok(active);
  assert.deepEqual(seedPurchaseRange(active.seed), [5, 20]);
  assert.equal(active.seed.acquisition.methods.length, 1);
  assert.deepEqual(
    seedPurchaseRange({
      ...seed,
      acquisition: { ...seed.acquisition, offers: [{ ...gold, price: 0 }] },
    }),
    [0, 0],
  );
  assert.equal(
    seedPurchaseRange({
      ...seed,
      acquisition: {
        ...seed.acquisition,
        offers: [
          {
            ...gold,
            kind: "trade",
            price: null,
            trade: { id: "310", name: "松果", amount: 2 },
          },
        ],
      },
    }),
    null,
  );
  assert.equal(JSON.stringify(data), before);
});
test("the annual grape and its native offers follow independent Mod selections", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/crops.json"),
        "utf8",
      ),
    ),
  );
  const vanilla = selectCropProfile(data, []);
  const ridge = selectCropProfile(data, ["RSV"]);
  const expanded = selectCropProfile(data, ["SVE", "ES"]);
  const cornucopia = selectCropProfile(data, ["MC", "SVE"]);
  const vanillaGrape = getCrop(vanilla, "398");
  const ridgeGrape = getCrop(ridge, "398");
  assert.ok(vanillaGrape && ridgeGrape);
  assert.equal(ridgeGrape.plantings[0]?.growthDays, 10);
  assert.equal(ridgeGrape.plantings[0]?.regrowDays, 3);
  assert.ok(ridgeGrape.plantings[0]?.trellis);
  assert.deepEqual(
    getSeed(ridge, "301")
      ?.seed.acquisition.offers.filter(({ shopId }) => shopId === "Joja")
      .map(({ price }) => price)
      .sort(),
    [60, 75],
  );
  const expandedOffers =
    getSeed(expanded, "301")?.seed.acquisition.offers ?? [];
  assert.deepEqual(
    [
      ...new Set(
        expandedOffers
          .filter(({ shopId }) => shopId === "Joja")
          .map(({ price }) => price),
      ),
    ].sort(),
    [42, 54],
  );
  assert(
    expandedOffers.some(
      ({ shopId, price }) =>
        shopId === "Lemurkat.EastScarp_JojaMetroMart" && price === 60,
    ),
  );
  assert.equal(getCrop(cornucopia, "398"), undefined);
  assert.equal(getSeed(cornucopia, "301"), undefined);
  assert(
    getSeed(ridge, "472")?.seed.acquisition.offers.some(
      ({ shopId }) => shopId === "Joja",
    ),
  );
  assert.throws(
    () =>
      parseMobileCropData({
        ...data,
        cropAlternatives: [{ ...data.cropAlternatives[0], withoutPack: "V" }],
      }),
    /cropAlternatives/,
  );
});

test("reconciled harvests show one experienced phase and a shared mung bean note", () => {
  const data = parseMobileCropData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/crops.json"),
        "utf8",
      ),
    ),
  );
  const profile = selectCropProfile(data, ["MC"]);
  const bean = getCrop(profile, "Cornucopia_BeanSprouts");
  assert.ok(bean);
  assert.deepEqual(
    bean.plantings.map((row) => row.harvestExperience),
    [5, 5],
  );
  assert.deepEqual(
    bean.plantings[0]?.cultivationNotes,
    bean.plantings[1]?.cultivationNotes,
  );
  assert.match(
    bean.plantings[0]?.cultivationNotes[0] ?? "",
    /成熟时还能收获可再次播种的绿豆/,
  );
  const colors = ["", "Green", "Orange", "Yellow"].map((color) =>
    getCrop(profile, "Cornucopia_BellPepper" + color),
  );
  assert.equal(new Set(colors.map((crop) => crop?.name)).size, 4);
  assert(colors.every((crop) => crop?.plantings[0]?.harvestExperience === 5));
  assert.deepEqual(
    colors.map((crop) => crop?.plantings[0]?.qualityMask),
    [15, 1, 1, 1],
  );
  assert.deepEqual(
    bean.plantings.map((row) => row.qualityMask),
    [15, 1],
  );
  for (const id of ["771", "889", "797"]) {
    const crop = getCrop(selectCropProfile(data, ["ES"]), id);
    assert.ok(crop);
    assert.deepEqual(
      cropQualityCells(
        crop.plantings,
        selectCropPrices(crop, noCropProfessions),
      ),
      [crop.base, null, null, null],
    );
  }
});

import "./forage.test";
import "./seed-catalogue.test";
import "./artisan-packed.test";
import "./artisan.test";
import "./crop-growth.test";
import "./plants.test";
import "./livestock-meals-comparison.test";
