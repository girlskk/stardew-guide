import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseMobileFishData } from "../../../web/core/domains/fish/validation";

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
