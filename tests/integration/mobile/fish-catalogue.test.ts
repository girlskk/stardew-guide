import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { selectPrice } from "../../../web/core/domains/fish/catalogue";
import { parseMobileFishData } from "../../../web/core/domains/fish/validation";
import { selectContentProfile } from "../../../web/core/domains/fish/content";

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
