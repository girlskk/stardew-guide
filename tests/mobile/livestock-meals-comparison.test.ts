import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  parseAnimalPlans,
  selectLivestock,
} from "../../web/core/domains/animals/planning-input";
import { create } from "../../web/core/domains/animals/planning";
import type { FarmConditions } from "../../web/core/domains/animals/planning";
import {
  parseMeals,
  selectMeals,
  mealEngine,
  mealOrder,
} from "../../web/core/domains/meals/planning";
import type { MealQuery } from "../../web/core/domains/meals/planning";
import type {
  CookingBuff,
  CookingDuration,
} from "../../web/core/domains/meals/catalogue-data";
import { comparisonDifferences } from "../../web/core/domains/equipment/comparison";
import {
  parseComparisons,
  equipmentComparisonItems,
} from "../../web/core/domains/equipment/comparison-data";
import { parseMobileEquipmentData } from "../../web/core/domains/equipment/validation";
import { selectEquipmentProfile } from "../../web/core/domains/equipment/content";

const read = (id: string): unknown =>
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/" + id + ".json", "utf8"),
  ) as unknown;
test("养殖按真实周期与原生品质计算，零觅食和零补水分别保留合法零产量", () => {
  const data = parseAnimalPlans(read("livestock-planning"));
  const base = selectLivestock(data, []);
  const m = create(base);
  const s: FarmConditions = {
    days: 7,
    hayDays: 7,
    friendship: 1000,
    pigForageDaysPerSeason: 0,
    truffles: 3,
    foragingLevel: 10,
    slimes: 20,
    water: 4,
    quality: "0",
    devices: [],
    hayPrice: 50,
    coal: 250,
    luck: 0,
    cracker: false,
    bearKnowledge: false,
    artifact: false,
    rancher: false,
    tiller: false,
    artisan: false,
    coopmaster: false,
    shepherd: false,
    tapper: false,
    gatherer: false,
    botanist: false,
    gemologist: false,
    blacksmith: false,
  };
  const pig = base.animals.find((a) => a.id === "Pig");
  assert(pig);
  const animal = m.animal(pig, s);
  assert.equal(animal.units, 0);
  assert.equal(animal.feed, 350);
  assert.equal(animal.net, -350);
  assert.equal(animal.daily, -50);
  const egg = m.productRows(0, "Coop", s).find((p) => p.itemId === "176");
  assert(egg);
  assert.equal(egg.raw, 50);
  assert.equal(egg.gain, 0);
  const slime = m.slime(s, 28);
  assert.equal(slime.balls, 4);
  assert.equal(slime.slime, 60);
  assert.equal(slime.eggs.length, 4);
  assert.equal(slime.periodTotals.raw, 28 * 60 * 5);
  assert.equal(m.slime({ ...s, water: 0 }, 28).periodTotals.combined, 0);
});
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
test("鞋子按真实防御和免疫差异比较，品牌及获取来源不参与差异", () => {
  const d = parseComparisons(read("equipment-comparison"));
  const equipment = selectEquipmentProfile(
    parseMobileEquipmentData(read("equipment")),
    [],
  );
  const rows = equipmentComparisonItems(d, equipment.items, []).filter((r) =>
    ["(B)504", "(B)505"].includes(r.item.id),
  );
  assert.equal(rows.length, 2);
  assert(rows.every((r) => r.record.categoryId === "boots"));
  const differences = comparisonDifferences(
    rows.map((r) => ({ kind: "item", record: r.record })),
    ["stat:defense", "stat:immunity", "source", "acquisition"].map((id) => ({
      id,
    })),
  );
  assert.deepEqual(differences, ["stat:defense", "stat:immunity"]);
});

test("熊家族武器的内建投射物具有显式依赖，错误载荷在渲染前退出", () => {
  const data = parseComparisons(read("equipment-comparison"));
  const actual = selectEquipmentProfile(
    parseMobileEquipmentData(read("equipment")),
    ["BF"],
  );
  const weaponId = "(W)MadDog.HashtagBearFam_TentacularSpectacular";
  const row = equipmentComparisonItems(data, actual.items, ["BF"]).find(
    (item) => item.item.id === weaponId,
  );
  const projectile = row?.record.effects.find(
    (e) => e.stat === "projectileDamage",
  );
  assert.ok(projectile);
  assert.equal(projectile.value, 15);
  assert.deepEqual(projectile.requires, []);
  const record = data.profiles.modded.items.find(
    (item) => item.itemId === weaponId,
  );
  const effect = record?.effects.find((e) => e.id === projectile.id);
  assert.ok(effect);
  Reflect.deleteProperty(effect, "requires");
  assert.throws(() => parseComparisons(data), /装备对比资料不完整/);
});
