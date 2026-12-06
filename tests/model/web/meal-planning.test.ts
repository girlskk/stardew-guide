import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseMeals,
  selectMeals,
  mealEngine,
  mealOrder,
} from "../../../web/core/domains/meals/planning";
import type { MealQuery } from "../../../web/core/domains/meals/planning";
import type {
  CookingBuff,
  CookingDuration,
} from "../../../web/core/domains/meals/catalogue-data";
const read = (id: string): unknown =>
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/" + id + ".json", "utf8"),
  ) as unknown;

test("料理共同目标时长按仍生效的成员排序，当天与未知各自保留", () => {
  const data = selectMeals(parseMeals(read("meals-planning")), [], false);
  const query: MealQuery = {
    attributeIds: ["LuckLevel", "Speed"],
    attributeWeights: { LuckLevel: 5, Speed: 3 },
    excludedItemIds: [],
    excludedVariantIds: [],
    minimumDurationHours: 0,
    filters: { sources: ["V"], kinds: ["food", "drink"] },
    sort: ["jointDuration", -1],
  };
  const { rows } = mealEngine.findCombinations(data, query);
  const pair = rows.find((row) =>
    ["(O)226", "(O)253"].every((id) =>
      row.sourceSteps.some((step) => step.variantId === id + "|quality:0"),
    ),
  );
  assert(pair);
  assert.equal(pair.ordinaryDuration, null);
  assert.deepEqual(pair.jointDuration, { kind: "timed", milliseconds: 252000 });
  assert(
    rows
      .slice(rows.indexOf(pair) + 1)
      .some((row) => (row.jointDuration.milliseconds ?? 0) < 252000),
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    [...rows]
      .reverse()
      .sort(mealOrder("jointDuration"))
      .map((row) => row.id),
  );
  const eel = data.items.find((item) => item.id === "(O)226");
  const ordinary = eel?.variants.find((v) => v.qualityId === "0");
  assert(eel && ordinary);
  const food = ordinary.buffs[0] as CookingBuff;
  const durations: CookingDuration[] = [
    { kind: "unknown", milliseconds: null },
    { kind: "day", milliseconds: null },
    { kind: "timed", milliseconds: 84000 },
  ];
  const fixture = {
    ...data,
    items: [
      {
        ...eel,
        variants: durations.map((duration) => ({
          ...ordinary,
          id: "fixture-" + duration.kind,
          buffs: [
            { ...food, duration },
            {
              ...food,
              id: "test-unrelated",
              attributes: { Defense: 1 },
              duration: { kind: "timed", milliseconds: 1 },
            },
          ],
        })),
      },
    ],
  };
  assert.deepEqual(
    mealEngine
      .findCombinations(fixture, query)
      .rows.map((row) => row.jointDuration),
    [durations[2], durations[1], durations[0]],
  );
});

test("料理从实际角色目标生成正贡献组合，品质排除、权重与时长分别生效", () => {
  const d = selectMeals(parseMeals(read("meals-planning")), [], false);
  const q: MealQuery = {
    attributeIds: ["FishingLevel"],
    attributeWeights: { FishingLevel: 5 },
    excludedItemIds: [],
    excludedVariantIds: [],
    minimumDurationHours: 0,
    filters: { sources: ["V"], kinds: ["food"] },
    sort: ["weightedScore", -1],
  };
  const r = mealEngine.findCombinations(d, q).rows;
  assert(r.length > 1);
  assert(
    r.every(
      (row) =>
        row.weightedScore === row.attributes.FishingLevel! * 5 &&
        row.sourceSteps.length > 0,
    ),
  );
  assert(r.some((row) => row.sourceSteps.some((s) => s.itemId === "(O)219")));
  const selected = r[0];
  assert(selected);
  const first = selected.sourceSteps[0];
  assert(first);
  assert(
    !mealEngine
      .findCombinations(d, { ...q, excludedVariantIds: [first.variantId] })
      .rows.some((row) =>
        row.sourceSteps.some((s) => s.variantId === first.variantId),
      ),
  );
  assert(
    !mealEngine
      .findCombinations(d, { ...q, excludedItemIds: ["(O)219"] })
      .rows.some((row) => row.sourceSteps.some((s) => s.itemId === "(O)219")),
  );
  assert.equal(
    mealEngine.findCombinations(d, { ...q, minimumDurationHours: 99999 }).rows
      .length,
    0,
  );
});
