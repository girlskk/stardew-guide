// Independent typed-result and presentation examples. No old implementation,
// generated page, label parsing or current user's conditions are an oracle.
"use strict";
const assert = require("node:assert/strict");
const Animals = require("../../web/core/domains/animals/planning.js");
const Presentation = require("../../web/pc/features/animals/presenter.js");
const object = (name, price, category = 0) => ({
  name,
  price,
  category,
  rancherEligible: false,
});
const hen = {
  id: "hen",
  name: "相同译名",
  pack: "原版",
  House: "Coop",
  DaysToProduce: 1,
  FriendshipForFasterProduce: -1,
  ProfessionForFasterProduce: -1,
  ProduceItemIds: [{ ItemId: "176" }],
  DeluxeProduceItemIds: [],
  GrassEatAmount: 1,
  CanEatGoldenCrackers: true,
  buy: 800,
  DaysToMature: 3,
  building: "鸡舍",
  obtain: "购买",
  acquisition: {
    methodLabel: "购买",
    requiredBuildingId: "Coop",
    buildingLabel: "鸡舍",
  },
};
const barn = {
  ...hen,
  id: "barn",
  House: "Barn",
  building: "畜棚",
  acquisition: {
    methodLabel: "购买",
    requiredBuildingId: "Barn",
    buildingLabel: "畜棚",
  },
};
const route = {
  machines: ["mayo"],
  path: "先加热再加工",
  output: "306",
  price: 190,
  quality: 0,
  amount: 1,
  fuels: [
    ["382", 0.5],
    ["176", 0.25],
    ["382", 1.5],
    ["176", 0.75],
  ],
  work: 2.2875,
  steps: [
    {
      machine: "mayo",
      rule: "first",
      input: 1,
      count: 1,
      days: 0.0375,
      minutes: 60,
      calendarDays: null,
    },
    {
      machine: "mayo",
      rule: "second",
      input: 1,
      count: 1,
      days: 2,
      minutes: 7,
      calendarDays: 2,
    },
    { machine: "mayo", rule: "third", input: 1, count: 1, days: 0.25 },
  ],
};
const fast = {
  ...route,
  path: "更快路线",
  work: 1,
  steps: route.steps.map((step, index) => ({ ...step, rule: "fast-" + index })),
};
const D = {
  pigPlanning: require("../helpers/pig-planning-fixture.cjs"),
  animals: [hen, barn],
  products: [{ id: "176", name: "配方原料名称", animalIds: ["hen", "barn"] }],
  objects: {
    176: object("鸡蛋", 50, -5),
    306: object("蛋黄酱", 190, -26),
    382: object("煤炭", 15),
    766: object("史莱姆", 5),
    557: object("石化史莱姆", 120),
    680: object("绿蛋", 1000),
    413: object("蓝蛋", 1750),
    437: object("红蛋", 2500),
    439: object("紫蛋", 5000),
  },
  machines: { mayo: "蛋黄酱机" },
  routes: { 176: { 0: [route, fast] } },
};
for (const animal of D.animals) {
  animal.contentPack = "V";
}
D.products[0].contentPack = "V";
for (const value of Object.values(D.objects)) {
  value.contentPack = "V";
}
const freeze = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) {
      freeze(item);
    }
  }
  return value;
};
freeze(D);
const missingAcquisition = structuredClone(D);
delete missingAcquisition.animals[0].acquisition;
assert.throws(
  () => Presentation.create(missingAcquisition),
  /structured acquisition/,
  "Current presentation never reconstructs acquisition from formatted obtain text",
);
const before = JSON.stringify(D);
const M = Animals.create(D);
const P = Presentation.create(D);
const s = freeze({
  days: 2,
  friendship: 1000,
  quality: "0",
  devices: ["mayo"],
  hayDays: 1,
  hayPrice: 5,
  pigForageDaysPerSeason: 28,
  truffles: 1,
  foragingLevel: 0,
  luck: 0,
  coal: 25,
  slimes: 20,
  water: 4,
});
const near = (actual, expected) =>
  assert(Math.abs(actual - expected) < 1e-10, actual + " != " + expected);
assert.equal(Object.hasOwn(M, "equipmentDays"), false);
assert.equal(
  Object.hasOwn(M, "stepTime"),
  false,
  "The domain has no formatting aliases",
);
const value = M.animal(hen, s);
assert.deepEqual(value.products, [{ itemId: "176", probability: 1 }]);
const fastChoiceId =
  '["176",["306",0,1,[["382",0.5],["176",0.25],["382",1.5],["176",0.75]],[["mayo","fast-0",1,1,0.0375],["mayo","fast-1",1,1,2],["mayo","fast-2",1,1,0.25]]]]';
assert.deepEqual(value.choices, [
  { id: fastChoiceId, itemId: "176", quality: 0, quantity: 2, route: fast },
]);
assert.deepEqual(value.equipmentGroups, [
  { id: '["equipment-route","mayo"]', machineIds: ["mayo"] },
]);
assert.equal(value.equipmentStatus, "selected");
assert.deepEqual(
  {
    interval: value.interval,
    units: value.units,
    raw: value.raw,
    net: value.net,
    daily: value.daily,
    work: value.work,
    feed: value.feed,
  },
  { interval: 1, units: 2, raw: 95, net: 175, daily: 87.5, work: 2, feed: 5 },
);
for (const key of ["name", "obtain", "paths"]) {
  assert.equal(
    Object.hasOwn(value, key),
    false,
    "The model does not assemble display " + key,
  );
}
const shown = P.animal(value);
assert.equal(shown.display.name, "相同译名（原版）");
assert.equal(shown.display.products, "鸡蛋 100%");
assert.equal(shown.display.paths, "更快路线");
assert.equal(shown.display.obtain, "鸡舍；购买");
assert.equal(shown.net, 175);
assert.equal(
  shown.products,
  value.products,
  "Display preserves the raw probability array",
);
assert.equal(shown.contentPack, "V");
assert.equal(shown.display.equipment, "蛋黄酱机");
assert.equal(
  shown.equipmentGroups,
  value.equipmentGroups,
  "Presentation preserves the explicit native equipment groups",
);
const noProducts = M.animal(
  { ...hen, ProduceItemIds: [{ ItemId: "176", MinimumFriendship: 1001 }] },
  s,
);
assert.deepEqual(noProducts.products, []);
assert.deepEqual(noProducts.choices, []);
assert.equal(noProducts.raw, -5);
assert.equal(P.animal(noProducts).display.products, "当前好感度无产物");
assert.equal(P.animal(noProducts).display.paths, "未达到产物条件");
assert.equal(noProducts.equipmentStatus, "unavailable");
assert.deepEqual(noProducts.equipmentGroups, []);
assert.equal(P.animal(noProducts).display.equipment, "未达到产物条件");
const winter = M.animal(
  { ...hen, id: "Pig" },
  { ...s, pigForageDaysPerSeason: 0 },
);
assert.equal(winter.units, 0);
assert.equal(
  winter.choices.length,
  1,
  "Zero output retains its eligible rule choice",
);
assert.equal(winter.choices[0].quantity, 0);
assert.equal(winter.choices[0].route, fast);
assert.equal(winter.raw, -5);
assert.equal(winter.equipmentStatus, "no-output");
assert.deepEqual(winter.equipmentGroups, []);
assert.equal(
  Presentation.create({
    ...D,
    animals: [...D.animals, { ...hen, id: "Pig" }],
  }).animal(winter).display.equipment,
  "无产量（无需设备）",
  "Zero output does not claim a working device from a hypothetical eligible route",
);
const noDevices = M.animal(hen, { ...s, devices: [] });
assert.equal(noDevices.net, 95);
assert.equal(noDevices.work, 0);
assert.equal(P.animal(noDevices).display.paths, "直接出售鸡蛋");
assert.equal(noDevices.equipmentStatus, "selected");
assert.deepEqual(noDevices.equipmentGroups, [
  { id: '["equipment-route"]', machineIds: [] },
]);
assert.equal(P.animal(noDevices).display.equipment, "直接出售（无需设备）");
const chained = {
  ...fast,
  fuels: [],
  machines: ["mayo", "aging"],
  steps: [
    { machine: "mayo", rule: "egg", input: 1, count: 1, days: 1 },
    { machine: "aging", rule: "age", input: 1, count: 1, days: 1 },
  ],
};
const reversed = {
  ...chained,
  machines: ["aging", "mayo"],
  steps: [chained.steps[1], chained.steps[0]],
};
const mixedData = {
  ...D,
  machines: { mayo: "相同设备", aging: "相同设备" },
  routes: {
    176: {
      0: [chained],
      1: [{ ...chained, path: "另一个品质的相同设备路线" }],
      2: [reversed],
      4: [],
    },
  },
};
const mixedModel = Animals.create(mixedData);
const mixedPresentation = Presentation.create(mixedData);
const mixed = mixedModel.animal(hen, {
  ...s,
  quality: "expected",
  friendship: 200,
  devices: ["mayo", "aging"],
});
assert.deepEqual(
  mixed.equipmentGroups,
  [
    { id: '["equipment-route","mayo","aging"]', machineIds: ["mayo", "aging"] },
    { id: '["equipment-route","aging","mayo"]', machineIds: ["aging", "mayo"] },
  ],
  "Distinct machine orders remain separate even when translated device " +
    "names are identical; repeated quality routes deduplicate by native " +
    "combination",
);
// Force a real high-quality direct-sale choice alongside the two processing routes.
const mixedWithDirect = mixedModel.animal(hen, {
  ...s,
  quality: "expected",
  friendship: 1000,
  devices: ["mayo", "aging"],
});
assert(
  mixedWithDirect.choices.some(
    (choice) => choice.route === null && choice.quantity > 0,
  ),
);
assert.deepEqual(mixedWithDirect.equipmentGroups.at(-1), {
  id: '["equipment-route"]',
  machineIds: [],
});
assert(
  mixedPresentation
    .animal(mixedWithDirect)
    .display.equipment.endsWith("直接出售（无需设备）"),
);
const results = M.productRows(0, "all", s);
assert.equal(results.length, 3);
assert.deepEqual(
  results.map((row) => row.route),
  [null, route, fast],
);
assert.deepEqual(
  results.map((row) => [row.raw, row.gross, row.net, row.gain, row.preferred]),
  [
    [50, 50, 50, 0, false],
    [50, 190, 90, 40, true],
    [50, 190, 90, 40, true],
  ],
  "Every maximum-return tie is marked, while animal rules choose the faster route",
);
assert.deepEqual(results[1].animalIds, ["hen", "barn"]);
assert.deepEqual(
  results[1].inputs,
  [
    { itemId: "176", quantity: 1, kind: "product" },
    { itemId: "382", quantity: 2, kind: "fuel" },
    { itemId: "176", quantity: 1, kind: "fuel" },
  ],
  "Fuel aggregation preserves first occurrence and keeps the primary input separate",
);
assert.deepEqual(
  results.map((row) => row.batchMinutes),
  [null, 3660, 3660],
  "Calendar days precede minutes, then device days; all totals remain game minutes",
);
assert.deepEqual(
  M.productRows(0, "Coop", s).map((row) => row.animalIds),
  [["hen"], ["hen"], ["hen"]],
);
assert.deepEqual(
  M.productRows(0, "Barn", s).map((row) => row.animalIds),
  [["barn"], ["barn"], ["barn"]],
);
assert.deepEqual(
  M.productRows(0, "all", { ...s, devices: [] }).map((row) => [
    row.route,
    row.preferred,
    row.net,
  ]),
  [[null, true, 50]],
);
assert.deepEqual(
  M.productRows(0, "all", { ...s, coal: 50 }).map((row) => [
    row.gain,
    row.preferred,
  ]),
  [
    [0, true],
    [-10, false],
    [-10, false],
  ],
  "Fuel cost may make every processing route less valuable than direct sale",
);
assert.deepEqual(
  M.productRows(0, "all", { ...s, coal: 50 }).map((row) => row.gross),
  [50, 190, 190],
  "Auxiliary price changes affect gain and recommendations, never final-product sales",
);
const multipleData = {
  ...D,
  routes: { 176: { 0: [{ ...route, amount: 3 }] } },
};
const multiple = Animals.create(multipleData).productRows(0, "all", s)[1];
assert.deepEqual(
  [multiple.gross, multiple.net, multiple.gain],
  [570, 470, 420],
  "Final-product sales include all outputs per primary input; both coal " +
    "and same-ID auxiliary egg remain deducted only from net and gain",
);
assert.throws(() => M.productRows(3, "all", s), /quality/);
assert.throws(() => M.productRows("0", "all", s), /quality/);
const productRows = P.products(results);
assert.equal(
  productRows[1].display.name,
  "配方原料名称 ×1 ＋ 煤炭 ×2 ＋ 鸡蛋 ×1",
);
assert.equal(
  productRows[1].display.animals,
  "相同译名、相同译名",
  "Distinct animal owner IDs survive equal display names",
);
assert.equal(productRows[1].display.equipment, "蛋黄酱机");
assert.equal(productRows[1].display.batch, "<0.1 天 + 2 天 + 0.3 天");
assert.equal(productRows[1].batchMinutes, 3660);
assert.equal(productRows[1].display.preferred, "加工增值最高");
assert.equal(productRows[1].preferred, true, "Recommendation stays a boolean");
assert.equal(productRows[1].route, results[1].route);
assert.equal(productRows[0].display.path, "直接出售");
assert.equal(productRows[0].display.equipment, "—");
assert.equal(productRows[0].display.batch, "—");
assert.equal(productRows[0].batchMinutes, null);
assert.equal(productRows[0].display.input, "—");
assert(
  productRows.every((row) => row.contentPack === "V"),
  "Source filters consume the primary input ownership explicitly",
);
assert.equal(results[0].id, '["176",0,null]');
assert.equal(
  M.productId("176", 0, route),
  M.productId("176", 0, { ...route, path: "Translated path" }),
);
assert.notEqual(M.productId("176", 0, route), M.productId("176", 0, fast));
const searchPresenter = Presentation.create({
  ...D,
  animals: [
    { ...hen, name: "首动物" },
    { ...barn, name: "后动物" },
  ],
});
const searchProduct = searchPresenter.products(results)[1];
const searchProductBefore = JSON.stringify(searchProduct);
const promoted = searchPresenter.searchPresentation(searchProduct, "后");
assert.equal(promoted.display.animals, "后动物、首动物");
assert.equal(promoted.animalIds, searchProduct.animalIds);
assert.equal(promoted.route, searchProduct.route);
assert.equal(JSON.stringify(searchProduct), searchProductBefore);
const searchAnimal = searchPresenter.animal({
  ...value,
  products: [
    { itemId: "176", probability: 0.2 },
    { itemId: "306", probability: 0.8 },
  ],
});
assert.equal(
  searchPresenter.searchPresentation(searchAnimal, "蛋黄酱").display.products,
  "蛋黄酱 80% / 鸡蛋 20%",
);
assert.equal(searchAnimal.products[0].itemId, "176");
const routeLabels = {
  ...value,
  choices: [
    { ...value.choices[0], route: { ...fast, path: "同译名路线" } },
    {
      ...value.choices[0],
      quality: 1,
      route: { ...fast, path: "另一个显示文案" },
    },
    {
      id: '["176",["306",0,1,[],[["mayo","other-rule",1,1,1]]]]',
      itemId: "176",
      quality: 0,
      quantity: 1,
      route: { ...route, path: "同译名路线" },
    },
  ],
};
assert.equal(
  P.animal(routeLabels).display.paths,
  "同译名路线；同译名路线",
  "First label is displayed once per stable route identity; equal labels do not merge distinct rules",
);
assert.equal(
  P.animal({
    ...value,
    choices: [
      {
        id: '["176",null]',
        itemId: "176",
        quality: 0,
        quantity: 1,
        route: null,
      },
      {
        id: '["176",null]',
        itemId: "176",
        quality: 1,
        quantity: 1,
        route: null,
      },
    ],
  }).display.paths,
  "直接出售鸡蛋",
  "Quality projections of the same direct-sale item share one adopted method",
);
assert.throws(
  () =>
    P.animal({
      ...value,
      choices: [{ itemId: "176", quality: 0, quantity: 1, route: null }],
    }),
  /stable identity/,
  "The presenter cannot recover current choice identity from a label",
);
assert.equal(Presentation.equipmentDays(0.0001), "<0.1");
assert.equal(Presentation.equipmentDays(0), "0");
assert.equal(Presentation.equipmentDays(0.0375), "<0.1");
assert.equal(
  Presentation.stepTime({ calendarDays: 0, minutes: 100, days: 2 }),
  "0 天",
);
assert.equal(
  Presentation.stepTime({ calendarDays: null, minutes: 0, days: 2 }),
  "0 天",
);
assert.equal(Presentation.stepTime({ days: 0.0001 }), "<0.1 天");
const translated = structuredClone(D);
for (const animal of translated.animals) {
  animal.name = "Translated animal";
  animal.pack = "Translated pack";
  animal.building = "Translated building";
  animal.obtain = "Translated acquisition";
  animal.acquisition.buildingLabel = "Translated building";
  animal.acquisition.methodLabel = "Translated acquisition";
}
for (const obj of Object.values(translated.objects)) {
  obj.name = "Translated " + obj.name;
}
translated.products[0].name = "Translated primary";
translated.machines.mayo = "Translated machine";
for (const recipe of translated.routes["176"]["0"]) {
  recipe.path = "Translated " + recipe.path;
}
assert.equal(Presentation.stepTime({ minutes: 6000, days: 3.75 }), "3.8 天");
assert.equal(Presentation.stepTime({ minutes: 3000, days: 1.875 }), "1.9 天");
assert.equal(Presentation.stepTime({ minutes: 50, days: 0.03125 }), "<0.1 天");
const translatedM = Animals.create(translated);
const translatedP = Presentation.create(translated);
const translatedValue = translatedM.animal(translated.animals[0], s);
assert.deepEqual(translatedValue.products, value.products);
assert.deepEqual(
  translatedValue.choices.map((choice) => [
    choice.id,
    choice.itemId,
    choice.quality,
    choice.quantity,
    translatedM.productId(choice.itemId, choice.quality, choice.route),
  ]),
  value.choices.map((choice) => [
    choice.id,
    choice.itemId,
    choice.quality,
    choice.quantity,
    M.productId(choice.itemId, choice.quality, choice.route),
  ]),
);
assert.equal(translatedValue.net, value.net);
assert.equal(
  translatedP.animal(translatedValue).display.name,
  "Translated animal（Translated pack）",
);
assert.equal(
  translatedP.products(translatedM.productRows(0, "all", s))[1].id,
  productRows[1].id,
);
assert.equal(
  translatedP.products(translatedM.productRows(0, "all", s))[1].net,
  90,
);
assert.deepEqual(translatedValue.equipmentGroups, value.equipmentGroups);
assert.equal(
  translatedP.animal(translatedValue).display.equipment,
  "Translated machine",
  "Translated machine labels do not change native group identities or selected economics",
);
const slime = M.slime(s, 28);
const weekly = M.slime(s, 7);
assert.deepEqual(
  slime.eggs.map((egg) => [egg.id, egg.probability]),
  [
    ["680", 0.64125],
    ["413", 0.21375],
    ["437", 0.095],
    ["439", 0.05],
  ],
);
assert.equal(slime.eggValue, 1502.8125);
assert.equal(slime.eggGain, 1002.8125);
assert.deepEqual(
  slime.eggs.map((egg) => egg.gain),
  [500, 1250, 2000, 4500],
);
assert.equal(slime.balls, 4);
assert.equal(slime.slime, 60);
assert.equal(slime.raw, 300);
assert.equal(slime.pressed, 901.6875);
assert.equal(slime.gain, 601.6875);
near(slime.work, 0.45);
near(slime.mineral, (4 * 0.33) / 0.67);
near(slime.byproduct, ((4 * 0.33) / 0.67) * 120);
assert.equal(slime.periodTotals.raw, 8400);
assert.equal(slime.periodTotals.pressed, 25247.25);
near(slime.periodTotals.combined, (901.6875 + ((4 * 0.33) / 0.67) * 120) * 28);
assert.equal(weekly.periodTotals.raw, 2100);
assert.equal(weekly.periodTotals.pressed, 6311.8125);
assert.equal(weekly.raw, slime.raw);
assert.deepEqual(weekly.eggs, slime.eggs);
assert.equal(weekly.days, 7);
for (const period of [undefined, null, "28", 0, -1, 1.5, 113, Infinity]) {
  assert.throws(
    () => M.slime(s, period),
    /period/,
    "The explicit current period is required",
  );
}
assert.equal(M.slime({ ...s, slimes: 0 }, 1).pressed, 0);
assert.equal(M.slime({ ...s, water: 0 }, 112).periodTotals.combined, 0);
assert.equal(M.slime({ ...s, slimes: 9, water: 4 }, 1).balls, 1);
assert.deepEqual(P.slimeCards(slime)[1], [
  "直接卖史莱姆",
  "300 g/日",
  "28天 8,400g",
]);
assert.deepEqual(P.slimeCards(weekly)[2], [
  "压蛋后出售",
  "902 g/日",
  "7天长期期望 6,312g",
]);
const eggRows = P.slimeEggs(slime);
assert.equal(eggRows.length, 5);
assert.equal(eggRows[0].id, "slime-egg:680");
assert.equal(eggRows[0].display.name, "绿蛋");
assert.deepEqual(eggRows.at(-1), {
  id: "slime-egg:expected",
  display: { name: "概率加权期望" },
  probability: 1,
  price: 1502.8125,
  gain: 1002.8125,
  summary: true,
});
assert.equal(eggRows[0].itemId, "680");
assert.equal(eggRows[0].contentPack, "V");
// Deliberately inconsistent raw values prove that the presenter uses the
// supplied economics and period totals rather than computing its own rules.
const explicit = {
  ...slime,
  gain: 12,
  work: 0.125,
  eggGain: 13,
  periodTotals: { raw: 21, pressed: 22, combined: 23 },
  eggs: slime.eggs.map((egg) => ({ ...egg, gain: 14 })),
};
assert.equal(P.slimeCards(explicit)[1][2], "28天 21g");
assert.equal(P.slimeCards(explicit)[3][1], "12 g/日");
assert.equal(P.slimeCards(explicit)[5][1], "23 g");
assert.equal(P.slimeEggs(explicit)[0].gain, 14);
assert.equal(P.slimeEggs(explicit).at(-1).gain, 13);
assert.equal(
  JSON.stringify(D),
  before,
  "Projection and presentation cannot mutate source evidence",
);
console.log(
  "PASS: typed animal/route/slime results, independent " +
    "money/probability/unit/tie cases, explicit period totals, identity " +
    "and pure presentation.",
);
