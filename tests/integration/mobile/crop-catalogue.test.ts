import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import {
  cropQualityCells,
  getCrop,
  getSeed,
  parseMobileCropData,
  selectCropPrices,
} from "../../../web/core/domains/crops/catalogue";
import { selectCropProfile } from "../../../web/core/domains/crops/content";

const noCropProfessions = normalizeProfessions({});

const tillerProfessions = normalizeProfessions({
  farming: { level5: "1", level10: null },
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
