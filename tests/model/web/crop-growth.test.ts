import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultsPlantingSettings,
  normalizePlantingSettings,
  selectCropGrowth,
  summarizePlantingGrowth,
} from "../../../web/core/domains/crops/catalogue";
import type { CropGrowth } from "../../../web/core/domains/crops/contracts";
import {
  parseCropFertilizers,
  parseCropGrowth,
} from "../../../web/core/domains/crops/validation";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import {
  fixtureFertilizers,
  growthFixture,
} from "../../fixtures/mobile-crop-growth";
const none = normalizeProfessions({});
const agriculturist = normalizeProfessions({
  farming: { level5: "1", level10: "5" },
});
const scenario: CropGrowth = {
  axes: {
    fertilizer: ["none", "465", "466", "918"],
    agriculturist: [false, true],
    paddy: [false, true],
  },
  cells: [
    [28, 0],
    [21, 4],
    [25, 1],
    [18, 5],
    [25, 2],
    [18, 6],
    [23, 3],
    [16, 7],
    [21, 2],
    [14, 6],
    [18, 3],
    [11, 7],
    [18, 2],
    [11, 6],
    [16, 3],
    [9, 7],
  ],
};
test("planting settings retain only current native soil choices and explicit waterside boolean", () => {
  assert.deepEqual(defaultsPlantingSettings, {
    fertilizerId: "none",
    paddyWatered: true,
  });
  assert.deepEqual(
    normalizePlantingSettings({ fertilizerId: "805", paddyWatered: "true" }),
    defaultsPlantingSettings,
  );
  assert.deepEqual(
    normalizePlantingSettings({ fertilizerId: "369", paddyWatered: true }),
    { fertilizerId: "369", paddyWatered: true },
  );
  assert.deepEqual(
    normalizePlantingSettings({ fertilizerId: "369", paddyWatered: false }),
    { fertilizerId: "369", paddyWatered: false },
  );
  for (const value of [null, undefined, [], "fertilizer"]) {
    assert.deepEqual(
      normalizePlantingSettings(value),
      defaultsPlantingSettings,
    );
  }
});
test("growth selection reads exact Python-owned cells and public fertilizer metadata", () => {
  const row = { growth: parseCropGrowth(scenario, "fixture.growth") };
  assert.deepEqual(
    selectCropGrowth(
      row,
      agriculturist,
      { fertilizerId: "466", paddyWatered: true },
      fixtureFertilizers,
    ),
    {
      days: 11,
      applied: { agriculturist: true, fertilizer: true, paddy: true },
    },
  );
  assert.deepEqual(
    selectCropGrowth(
      row,
      none,
      { fertilizerId: "369", paddyWatered: false },
      fixtureFertilizers,
    ),
    {
      days: 28,
      applied: { agriculturist: false, fertilizer: false, paddy: false },
    },
  );
  assert.equal(
    selectCropGrowth(
      row,
      agriculturist,
      { fertilizerId: "918", paddyWatered: false },
      fixtureFertilizers,
    ).days,
    16,
  );
  const nonpaddy = { growth: growthFixture(28, 25) };
  assert.equal(
    selectCropGrowth(
      nonpaddy,
      agriculturist,
      { fertilizerId: "none", paddyWatered: true },
      fixtureFertilizers,
    ).applied.paddy,
    false,
  );
});
test("effect summaries preserve partial native planting applicability and unchanged repeat periods", () => {
  const records = [
    { growth: scenario, regrowDays: 7 },
    { growth: growthFixture(1, 1), regrowDays: null },
  ];
  const result = summarizePlantingGrowth(
    records,
    agriculturist,
    { fertilizerId: "465", paddyWatered: true },
    fixtureFertilizers,
  );
  assert.deepEqual(result.days, [1, 16]);
  assert.deepEqual(result.regrowDays, [7, 7]);
  assert.equal(result.partialRegrow, true);
  assert.deepEqual(result.effects, {
    agriculturist: { active: true, partial: true },
    fertilizer: { active: true, partial: true },
    paddy: { active: true, partial: true, applicable: true },
  });
  assert.deepEqual(
    summarizePlantingGrowth(
      records,
      agriculturist,
      { fertilizerId: "465", paddyWatered: false },
      fixtureFertilizers,
    ).effects.paddy,
    { active: false, partial: false, applicable: true },
  );
  const early = summarizePlantingGrowth(
    [{ growth: growthFixture(1, 1), regrowDays: null }],
    agriculturist,
    defaultsPlantingSettings,
    fixtureFertilizers,
  );
  assert.equal(early.effects.agriculturist.active, false);
  assert.deepEqual(early.effects.paddy, {
    active: false,
    partial: false,
    applicable: false,
  });
});
test(
  "growth matrix rejects incomplete axes, missing scenarios, impossible " +
    "applied bits and unsupported fertilizer facts",
  () => {
    for (const value of [
      { ...scenario, cells: scenario.cells.slice(0, 15) },
      { ...scenario, axes: { ...scenario.axes, paddy: [true, false] } },
      {
        ...scenario,
        cells: scenario.cells.map((cell, index) =>
          index === 0 ? [28, 1] : cell,
        ),
      },
      {
        ...scenario,
        cells: scenario.cells.map((cell, index) =>
          index === 15 ? [9, 8] : cell,
        ),
      },
    ]) {
      assert.throws(
        () => parseCropGrowth(value, "fixture"),
        /作物资料合同不合法/,
      );
    }
    assert.equal(
      parseCropFertilizers(fixtureFertilizers, "fertilizers").length,
      10,
    );
    assert.throws(
      () => parseCropFertilizers(fixtureFertilizers.slice(1), "fertilizers"),
      /complete-order/,
    );
    assert.throws(
      () =>
        parseCropFertilizers(
          fixtureFertilizers.map((row) =>
            row.id === "369" ? { ...row, speedScenarioId: "466" } : row,
          ),
          "fertilizers",
        ),
      /speedScenarioId/,
    );
  },
);
