import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseMobileFishData } from "../../../web/core/domains/fish/validation";
import {
  defaultsFishQuery,
  defaultsSiteQuery,
  queryFish,
  queryFishingSites,
} from "../../../web/core/domains/fish/catalogue";

const data = parseMobileFishData(
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/catalogue.json", "utf8"),
  ),
);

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

test("capture data requires typed context and rejects inconsistent metadata", () => {
  const bad = structuredClone(data) as unknown as {
    profiles: { vanilla: { fish: { habitats: { context?: unknown }[] }[] } };
  };
  const habitat = bad.profiles.vanilla.fish[0]?.habitats[0];
  assert(habitat);
  delete habitat.context;
  assert.throws(() => parseMobileFishData(bad), /context/);
});
