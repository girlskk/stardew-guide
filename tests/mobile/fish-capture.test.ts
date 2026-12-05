import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Habitat } from "../../web/core/domains/fish/contracts";
import { parseMobileFishData } from "../../web/core/domains/fish/validation";
import { selectContentProfile } from "../../web/core/domains/fish/content";
import {
  defaultsFishQuery,
  defaultsSiteQuery,
  queryFish,
  queryFishingSites,
} from "../../web/core/domains/fish/catalogue";
import {
  captureFacts,
  captureRuleGroups,
  presentCapture,
} from "../../web/mobile/src/features/fish/capture";

const data = parseMobileFishData(
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/catalogue.json", "utf8"),
  ),
);
const nativeFish = (id: string) => {
  const fish = data.profiles.vanilla.fish.find((entry) => entry.id === id);
  assert(fish, `Current native fish ${id}`);
  return fish;
};

test("legend filters partition fish and fishing sites match season and capture method in one habitat", () => {
  const profile = data.profiles.vanilla;
  const conditions = { profession: "none", rivera: false } as const;
  const all = queryFish(profile, defaultsFishQuery, conditions, []);
  const legends = queryFish(
    profile,
    { ...defaultsFishQuery, legend: "legendary" },
    conditions,
    [],
  );
  const ordinary = queryFish(
    profile,
    { ...defaultsFishQuery, legend: "normal" },
    conditions,
    [],
  );
  assert.equal(all.total, legends.total + ordinary.total);
  assert(legends.total > 0 && ordinary.total > 0);
  assert(legends.others.every(({ fish }) => fish.legendary));
  assert(ordinary.others.every(({ fish }) => !fish.legendary));
  const selected = {
    ...defaultsSiteQuery,
    season: "spring",
    legend: "legendary",
    method: "rod",
  } as const;
  const sites = queryFishingSites(profile, selected);
  assert(sites.length > 0);
  for (const { site, count } of sites) {
    const expected = profile.fish.filter(
      (fish) =>
        fish.legendary &&
        site.fishIds.includes(fish.id) &&
        fish.habitats.some(
          (habitat) =>
            habitat.siteIds.includes(site.id) &&
            !habitat.magic &&
            habitat.seasons.includes("spring") &&
            habitat.capture.method === "rod",
        ),
    );
    assert.equal(count, expected.length);
    assert(count > 0);
  }
  assert.equal(
    queryFishingSites(profile, { ...selected, method: "trap" }).length,
    0,
  );
});

test("native legend exports catch characteristics, encounter level and quality restoration", () => {
  const legend = nativeFish("163");
  assert.equal(legend.catchProfile.methodId, "rod");
  assert.equal(legend.catchProfile.difficulty, 110);
  assert.equal(legend.catchProfile.motionId, "mixed");
  assert.deepEqual(legend.restoration, {
    energy: [500, 700, 900, 1300],
    health: [225, 315, 405, 585],
  });
  const mountain = legend.habitats.find(
    (habitat) => habitat.locationId === "Mountain",
  );
  assert.equal(mountain?.context.minimumFishingLevel, 10);
});

test("Highlands Cavern stonefish displays equivalent conditions once", () => {
  const fish = data.profiles.modded.fish.find((entry) => entry.id === "158");
  assert(fish);
  const habitats = fish.habitats.filter(
    (entry) => entry.locationId === "Custom_HighlandsCavern",
  );
  assert.equal(habitats.length, 2);
  assert.notEqual(habitats[0]?.context.ruleKey, habitats[1]?.context.ruleKey);
  assert.deepEqual(captureRuleGroups(habitats), [habitats]);
});

test("tuna shares time/weather but keeps mainland and island seasons bound to their locations", () => {
  const result = presentCapture(nativeFish("130").habitats);
  assert.deepEqual(
    result.common.map((fact) => fact.field),
    ["time", "weather", "method"],
  );
  assert.equal(
    result.common.find((fact) => fact.field === "time")?.value,
    "06:00—19:00",
  );
  const mainland = result.locations.find((location) =>
    location.habitats.some((habitat) => habitat.locationId === "Beach"),
  );
  const island = result.locations.find((location) =>
    location.habitats.some((habitat) => habitat.locationId === "IslandSouth"),
  );
  assert(mainland && island);
  assert.notEqual(mainland.id, island.id);
  assert(
    mainland.habitats.every(
      (habitat) =>
        JSON.stringify(habitat.seasons) ===
        JSON.stringify(["summer", "winter"]),
    ),
  );
  assert(island.habitats.every((habitat) => habitat.seasons.length === 4));
  for (const locationId of [
    "IslandSouth",
    "IslandSouthEast",
    "IslandSouthEastCave",
    "IslandWest",
  ]) {
    assert(
      result.locations.some((location) =>
        location.habitats.some((habitat) => habitat.locationId === locationId),
      ),
    );
  }
  assert(
    result.locations.some((location) =>
      location.habitats.some(
        (habitat) =>
          habitat.locationId === "BeachNightMarket" &&
          habitat.context.specialReasons.includes("festival"),
      ),
    ),
  );
});

test("salmon position override and trout festival never broaden ordinary shared conditions", () => {
  const salmon = presentCapture(nativeFish("139").habitats);
  assert.equal(
    salmon.common.find((fact) => fact.field === "time")?.value,
    "06:00—19:00",
  );
  const position = salmon.locations
    .flatMap((location) => location.habitats)
    .find(
      (habitat) =>
        habitat.locationId === "Forest" &&
        habitat.context.specialReasons.includes("position"),
    );
  assert(position);
  assert.deepEqual(position.capture.times, [[600, 2600]]);
  assert.deepEqual(position.context.bobberPosition, {
    x: 51,
    y: 100,
    width: 15,
    height: 255,
  });
  const trout = presentCapture(nativeFish("138").habitats);
  assert.equal(
    trout.common.find((fact) => fact.field === "time")?.value,
    "06:00—19:00",
  );
  assert.equal(
    trout.common.find((fact) => fact.field === "weather")?.value,
    "非雨天",
  );
  const festival = trout.locations
    .flatMap((location) => location.habitats)
    .find((habitat) => habitat.context.festivalIds.includes("TroutDerby"));
  assert(festival);
  assert.deepEqual(festival.context.days, [20, 21]);
  assert.equal(festival.capture.weatherId, "all");
});

test("display names do not merge native places or discard alternative native rules", () => {
  const source = nativeFish("130").habitats.find(
    (habitat) => habitat.locationId === "IslandSouth",
  );
  assert(source);
  const habitats: readonly Habitat[] = [
    {
      ...source,
      id: "Town#one",
      locationId: "Town",
      location: "同名地点",
      notes: "额外要求甲",
    },
    {
      ...source,
      id: "Town#two",
      locationId: "Town",
      location: "同名地点",
      notes: "额外要求乙",
      context: {
        ...source.context,
        specialReasons: ["position"],
        bobberPosition: { x: 1, y: 2, width: 3, height: 4 },
      },
    },
    {
      ...source,
      id: "Forest#one",
      locationId: "Forest",
      location: "同名地点",
      notes: "额外要求丙",
    },
  ];
  const before = JSON.stringify(habitats);
  const result = presentCapture(habitats);
  assert.equal(result.locations.length, 2);
  assert.equal(result.locations[0]?.habitats.length, 2);
  assert.deepEqual(
    result.locations[0]?.habitats.map((habitat) => habitat.notes),
    ["额外要求甲", "额外要求乙"],
  );
  assert.deepEqual(
    result.locations[0]?.habitats.map(
      (habitat) => habitat.context.specialReasons,
    ),
    [[], ["position"]],
  );
  const renamed = presentCapture(
    habitats.map((habitat, index) => ({
      ...habitat,
      location: `新名称${index}`,
      season: "新翻译",
      notes: "说明已更名",
    })),
  );
  assert.deepEqual(
    renamed.locations.map((location) => location.id),
    result.locations.map((location) => location.id),
  );
  assert.deepEqual(
    renamed.common.map((fact) => fact.field),
    result.common.map((fact) => fact.field),
  );
  assert.equal(JSON.stringify(habitats), before);
});

test("unknown intervals cannot become a shared time and crab pots do not invent rod intervals", () => {
  const source = nativeFish("130").habitats[0];
  assert(source);
  const unknown = { ...source, capture: { ...source.capture, times: [] } };
  assert(
    !presentCapture([unknown]).common.some((fact) => fact.field === "time"),
  );
  assert.equal(
    captureFacts(unknown).find((fact) => fact.field === "time")?.value,
    "未明确",
  );
  assert.equal(
    captureFacts({ ...source, seasons: [] }).find(
      (fact) => fact.field === "season",
    )?.value,
    "未明确",
  );
  assert.equal(
    captureFacts({
      ...source,
      capture: { ...source.capture, weatherId: "unsupported" },
    }).find((fact) => fact.field === "weather")?.value,
    "待核实",
  );
  const lobster = presentCapture(nativeFish("715").habitats);
  assert(
    lobster.common.some(
      (fact) => fact.field === "method" && fact.value === "蟹笼",
    ),
  );
  assert(
    lobster.locations
      .flatMap((location) => location.habitats)
      .every((habitat) => habitat.capture.times.length === 0),
  );
  assert.deepEqual(presentCapture([]), { common: [], locations: [] });
});

test("every projected source record appears exactly once and hidden Mod places stay absent", () => {
  for (const selected of [
    [],
    ["SVE"],
    ["RSV"],
    ["ES"],
    data.profiles.modded.contentPacks
      .filter((pack) => pack.id !== "V")
      .map((pack) => pack.id),
  ]) {
    const profile = selectContentProfile(data, selected);
    const before = JSON.stringify(profile);
    for (const fish of profile.fish) {
      const result = presentCapture(fish.habitats);
      const shown = result.locations.flatMap((location) => location.habitats);
      assert.equal(
        new Set(result.locations.map((location) => location.id)).size,
        result.locations.length,
      );
      for (const location of result.locations) {
        assert(
          location.habitats.every(
            (habitat) =>
              JSON.stringify([habitat.locationId, habitat.locationAreaId]) ===
              location.id,
          ),
        );
      }
      assert.deepEqual(
        shown.map((habitat) => habitat.id).sort(),
        fish.habitats.map((habitat) => habitat.id).sort(),
      );
      assert.equal(
        new Set(shown.map((habitat) => habitat.id)).size,
        fish.habitats.length,
      );
    }
    assert.equal(JSON.stringify(profile), before);
  }
});

test("capture data requires typed context and rejects inconsistent metadata", () => {
  const bad = structuredClone(data) as unknown as {
    profiles: { vanilla: { fish: { habitats: { context?: unknown }[] }[] } };
  };
  const habitat = bad.profiles.vanilla.fish[0]?.habitats[0];
  assert(habitat);
  delete habitat.context;
  assert.throws(() => parseMobileFishData(bad), /context/);
});
