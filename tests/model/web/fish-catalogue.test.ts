import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultsFishQuery,
  entityId,
  normalizeFishQuery,
  professionIndex,
  queryFish,
  selectPrice,
  riveraAffects,
} from "../../../web/core/domains/fish/catalogue";
import { parseMobileFishData } from "../../../web/core/domains/fish/validation";
import type {
  Fish,
  Habitat,
  MobileFishData,
  MobileFishProfile,
} from "../../../web/core/domains/fish/contracts";
import {
  normalizeSelectedMods,
  selectContentProfile,
} from "../../../web/core/domains/fish/content";
import { selectFishPrice } from "../../../web/core/domains/fish/prices";

// 独立的显式矩阵：银星价格应用职业前先截断。
// 基础价 75，银星 93，渔夫 116，垂钓者 139。Rivera 在最终截断前翻倍。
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
  // 鱼类 176 仍可见，但其唯一小镇捕获记录属于隐藏的 Mod。
  // 原始小镇列表与可见鱼类取交集会误保留该记录。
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
