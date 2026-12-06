"use strict";
// 真实双配置导出的独立样例。使用 '-' 从标准输入读取候选产物。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { buildSync } = require("esbuild");
function load(relative) {
  const source = path.resolve(relative);
  const code = buildSync({
    entryPoints: [source],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  }).outputFiles[0].text;
  const result = new Module(source);
  result._compile(code, source);
  return result.exports;
}
const { parsePlantingPlanning } = load(
  "web/core/domains/crops/planning-contracts.ts",
);
const {
  plantingRows: calculateRows,
  sortPlantingRows,
  filterPlantingRows,
  plantingDates,
  plantingChoices,
  calendarFilterChoices,
  plantingFilterChoices,
  seasonLabel,
  seasonOffset,
} = load("web/core/domains/crops/planting-planning.ts");
const { calendarResultFields, searchPlantingRows } = load(
  "web/mobile/src/planting/results.ts",
);
function plantingRows(payload, conditions, query) {
  const rows = calculateRows(payload, conditions, query);
  return searchPlantingRows(
    filterPlantingRows(sortPlantingRows(rows, query.sort), query),
    query.search,
    Boolean(query.date),
  );
}
const input =
  process.argv[2] === "-"
    ? 0
    : process.argv[2] ||
      ".build/mobile/inputs/current/data/planting-planning.json";
const data = parsePlantingPlanning(
  JSON.parse(fs.readFileSync(input, "utf8").replace(/^\uFEFF/, "")),
);
const c = {
  mods: [],
  professions: { farming: { level5: null, level10: null } },
  bear: false,
  susan: false,
  soil: { fertilizerId: "none", paddyWatered: false },
  coal: 250,
};
const q = {
  devices: ["raw", "12", "15"],
  search: "",
  packs: null,
  types: null,
  date: { season: "spring", day: 1, endSeason: "spring", place: "outdoor" },
  sort: "rank",
};
const find = (options = {}, conditions = c, id = "472") =>
  plantingRows(data, conditions, { ...q, ...options }).find((r) => r.id === id);
const first = find();
assert.deepEqual([first.rank, first.harvests], [600, 6]);
const irrigated = { ...c, soil: { ...c.soil, paddyWatered: true } };
assert.equal(find({}, irrigated).rank, first.rank);
assert.ok(find({}, irrigated, "273").harvests > find({}, c, "273").harvests);
for (const mods of [
  [],
  ["MC", "MF", "AM", "SVE", "RSV", "SNS", "BF", "CR", "ES"],
]) {
  const profile = data.profiles[mods.length ? "modded" : "vanilla"];
  for (const f of profile.fertilizers) {
    for (const level10 of [null, "4", "5"]) {
      const conditions = {
        ...irrigated,
        mods,
        soil: { fertilizerId: f.id, paddyWatered: true },
        professions: { farming: { level5: "1", level10 } },
      };
      const rows = plantingRows(data, conditions, q);
      assert.ok(
        rows.length &&
          rows.every((r) => r.rank === null || Number.isFinite(r.rank)),
      );
    }
  }
}
const changes = [
  [["12"], 348],
  [["raw"], 90],
  [["15"], 600],
  [[], null],
];
for (const [devices, n] of changes) {
  const row = find({ devices });
  assert.equal(row.rank, n);
}
const date = {
  season: "spring",
  day: 24,
  endSeason: "summer",
  place: "outdoor",
};
let row = find({ date });
const calendarLabels = ["产季", "直卖售价", "加工增值", "可收获次数"];
const retiredDateFields = [
  "source",
  "pack",
  "seed-cost",
  "dates",
  "offers",
  "seeds",
  "seed-total",
  "raw",
  "reseed",
  "yield",
  "per-harvest",
];
assert.deepEqual(
  calendarResultFields(row).map((f) => f.label),
  calendarLabels,
);
assert.deepEqual(row.primary, []);
assert.ok(
  row.details.some((f) => f.key === "first" && f.text === "春季 28 日"),
);
assert.ok(row.details.every((f) => !retiredDateFields.includes(f.key)));
assert.deepEqual(
  row.details.slice(0, 2).map(({ key }) => key),
  ["route", "daily"],
);
assert.equal(row.details.find(({ key }) => key === "daily").unit, "g");
const allModIds = ["MC", "SVE", "RSV", "ES", "AM", "CR", "MF", "SNS", "BF"];
const options = calendarFilterChoices(data, allModIds);
assert.ok(options.sources.includes("V") && options.sources.includes("MC"));
assert.ok(["RSV", "AM", "CR"].every((id) => !options.sources.includes(id)));
assert.ok(
  ["category:-16", "category:-17", "category:-74", "category:0"].every(
    (id) => !options.types.includes(id),
  ),
);
const allCalendarRows = plantingRows(
  data,
  { ...c, mods: allModIds },
  { ...q, date },
);
assert.ok(
  allCalendarRows.some((r) => r.plant.seedId === "885"),
  "Removed filter chips must not remove fiber seeds from the complete query",
);
assert.ok(
  allCalendarRows.every(
    (r) =>
      calendarResultFields(r)
        .map((f) => f.label)
        .join("|") === calendarLabels.join("|"),
  ),
);
assert.ok(
  allCalendarRows.some(
    (r) => r.status === "unknown" && r.details.some((f) => f.key === "first"),
  ),
);
const unknownHarvest = allCalendarRows.find(
  (row) => row.status === "unknown" && row.harvests === null,
);
assert.ok(unknownHarvest, "Expected a calendar row with no measured harvests");
assert.deepEqual(
  calendarResultFields(unknownHarvest).find(
    (field) => field.key === "harvests",
  ),
  { key: "harvests", label: "可收获次数", text: "-" },
);
for (const profile of Object.values(data.profiles)) {
  assert.ok(
    Object.values(profile.plants).every((p) => !Object.hasOwn(p, "goldOffers")),
  );
}
assert.deepEqual(
  [
    row.first,
    row.harvests,
    row.rank,
    row.sale,
    row.daily,
    row.suitableDays,
    row.status,
  ],
  [28, 1, 100, 35, 20, 5, "ready"],
);
const dateRows = (sort) =>
  plantingRows(data, c, { ...q, date: { ...date, day: 1 }, sort }).filter(
    (r) => r.status === "ready",
  );
for (const [sort, field] of [
  ["rank", "rank"],
  ["daily", "daily"],
  ["sale", "sale"],
]) {
  const values = dateRows(sort).map((r) => r[field]);
  assert.ok(values.length > 1);
  assert.ok(
    values.every(
      (v, i) =>
        !i || v === null || (values[i - 1] !== null && values[i - 1] >= v),
    ),
  );
}
const names = plantingRows(data, c, {
  ...q,
  date: null,
  scene: "woody",
  place: "outdoor",
  season: "all",
  sort: "name",
}).map((r) => r.name);
assert.deepEqual(
  names,
  [...names].sort((a, b) => a.localeCompare(b, "zh-CN")),
);
row = find({ date, devices: ["raw"] });
assert.deepEqual(
  [row.first, row.harvests, row.rank, row.status],
  [28, 1, 15, "ready"],
);
assert.equal(row.daily, 3);
assert.equal(find({ date, devices: ["raw"], search: "直卖" }).id, "472");
assert.deepEqual(
  [
    find({ date: { ...date, day: 25 } }).rank,
    find({ date: { ...date, day: 25 } }).status,
  ],
  [-20, "excluded"],
);
assert.equal(
  find(
    { date: { ...date, day: 25 } },
    { ...c, soil: { fertilizerId: "465", paddyWatered: false } },
  ).first,
  28,
);
const corn = data.profiles.vanilla.plants["487"];
const cornWindow = {
  season: "summer",
  day: 28,
  endSeason: "spring",
  place: "outdoor",
};
const cornPeriod = plantingDates(corn, 14, 4, cornWindow);
assert.deepEqual(
  [cornPeriod.dates, cornPeriod.seeds, cornPeriod.suitableDays],
  [[42, 46, 50, 54], 1, 29],
);
const cornRow = find({ date: cornWindow, devices: ["raw"] }, c, "487");
assert.deepEqual(
  [cornRow.rank, cornRow.daily, cornRow.suitableDays],
  [50, 50 / 29, 29],
);
assert.equal(cornRow.details.find((f) => f.key === "daily").amountG, 50 / 29);
assert.equal(
  cornRow.details.find((f) => f.key === "suitable-days").text,
  "29 天",
);
const greenhouse = find({
  date: { ...cornWindow, place: "greenhouse" },
  devices: ["raw"],
});
assert.deepEqual(
  [
    greenhouse.harvests,
    greenhouse.suitableDays,
    greenhouse.rank,
    greenhouse.daily,
  ],
  [21, 85, 315, 315 / 85],
);
assert.equal(
  plantingDates(data.profiles.vanilla.plants["472"], 4, -1, {
    ...cornWindow,
    place: "greenhouse",
  }).dates.at(-1),
  112,
);
assert.equal(
  find({ date: { ...cornWindow, day: 1, place: "greenhouse" } }).suitableDays,
  112,
);
assert.equal(
  plantingDates(corn, 14, 4, { ...cornWindow, season: "fall", day: 25 })
    .earliest,
  null,
);
const sameSeason = { ...cornWindow, day: 14, endSeason: "summer" };
assert.equal(seasonOffset("summer", sameSeason.endSeason), 0);
const sameRow = find({ date: sameSeason, devices: ["raw"] }, c, "487");
assert.deepEqual(
  [
    sameRow.first,
    sameRow.harvests,
    sameRow.suitableDays,
    sameRow.rank,
    sameRow.daily,
  ],
  [28, 1, 15, -100, -100 / 15],
);
const nextRow = find(
  { date: { ...sameSeason, endSeason: "fall" }, devices: ["raw"] },
  c,
  "487",
);
assert.deepEqual(
  [nextRow.harvests, nextRow.suitableDays, nextRow.rank],
  [8, 43, 250],
);
const lastDay = find(
  { date: { ...sameSeason, day: 28 }, devices: ["raw"] },
  c,
  "487",
);
assert.deepEqual(
  [
    lastDay.harvests,
    lastDay.suitableDays,
    lastDay.rank,
    lastDay.daily,
    lastDay.status,
  ],
  [0, 1, -150, -150, "excluded"],
);
for (const invalid of [{ season: "invalid" }, { endSeason: "invalid" }]) {
  assert.throws(
    () => plantingDates(corn, 14, 4, { ...cornWindow, ...invalid }),
    RangeError,
  );
}
for (const day of [0, 29, 0.5]) {
  assert.throws(
    () => plantingDates(corn, 14, 4, { ...cornWindow, day }),
    RangeError,
  );
}
const allSeasons = { ...corn, seasons: ["spring", "summer", "fall", "winter"] };
const continuous = plantingDates(allSeasons, 1, 28, {
  ...cornWindow,
  season: "winter",
  endSeason: "fall",
});
assert.deepEqual(continuous.dates, [29, 57, 85]);
assert.equal(continuous.suitableDays, 85);
assert.equal(seasonOffset("winter", "fall"), 3);
assert.equal(seasonLabel("winter", 3), "次年秋季");
assert.equal(seasonLabel("summer", 2), "冬季");
// 后续适宜季节计入分母，被冬季冻死的作物不会重新生长。
const intermittent = { ...corn, seasons: ["fall", "spring"] };
const gap = plantingDates(intermittent, 1, 4, {
  ...cornWindow,
  season: "fall",
  day: 24,
});
assert.deepEqual([gap.dates, gap.seeds, gap.suitableDays], [[25], 1, 33]);
const outside = plantingDates(intermittent, 1, 4, {
  ...cornWindow,
  season: "winter",
  day: 28,
});
assert.deepEqual(
  [outside.dates, outside.seeds, outside.suitableDays],
  [[], 0, 28],
);
for (const place of ["greenhouse", "gingerIsland"]) {
  const indoor = plantingDates(allSeasons, 1, 28, { ...cornWindow, place });
  assert.deepEqual([indoor.dates, indoor.suitableDays], [[29, 57, 85], 85]);
  const unsupported = plantingDates({ ...allSeasons, locations: [] }, 1, 28, {
    ...cornWindow,
    place,
  });
  assert.deepEqual([unsupported.dates, unsupported.suitableDays], [[], 0]);
}
const autumnWindow = {
  season: "fall",
  day: 1,
  endSeason: "winter",
  place: "outdoor",
};
const byDaily = plantingRows(
  data,
  { ...c, mods: ["MC"] },
  {
    ...q,
    devices: ["raw"],
    date: autumnWindow,
    sort: "daily",
  },
).filter((r) => r.status === "ready");
const soybean = byDaily.find((r) => r.id === "Cornucopia_Soybeans");
assert(soybean.harvests > 0);
assert.deepEqual(
  [soybean.rank, soybean.daily, soybean.suitableDays],
  [null, null, 28],
);
const firstUnknown = byDaily.findIndex((r) => r.daily === null);
assert(
  firstUnknown > 0 &&
    byDaily.slice(firstUnknown).every((r) => r.daily === null),
);
const noSeason = find({
  date: { season: "fall", day: 1, endSeason: "winter", place: "outdoor" },
});
assert.deepEqual([noSeason.suitableDays, noSeason.daily], [0, null]);
for (const scene of ["woody", "transition", "honey", "aging"]) {
  const rows = plantingRows(data, c, {
    ...q,
    date: null,
    scene,
    ...(scene === "woody" && { place: "outdoor" }),
    season: "all",
  });
  assert.ok(
    rows.length &&
      rows.every((r) => Number.isFinite(r.rank) || r.rank === null),
    scene,
  );
}
const subject = (scene, options = {}, conditions = c) =>
  plantingRows(data, conditions, {
    ...q,
    date: null,
    scene,
    ...(scene === "woody" && { place: "outdoor" }),
    season: "all",
    ...options,
  });
const metric = (row, key) => row.primary.find((f) => f.key === key).amountG;
const honey = subject("honey").find((r) => r.id === "425");
assert.deepEqual(
  honey.primary.map(({ key, amountG }) => [key, amountG]),
  [
    ["daily", 170],
    ["sale", 680],
  ],
);
const artisan = {
  ...c,
  professions: { farming: { level5: "1", level10: "4" } },
};
const artisanHoney = subject("honey", {}, artisan).find((r) => r.id === "425");
assert.deepEqual(
  artisanHoney.primary.map(({ key, amountG }) => [key, amountG]),
  [
    ["daily", 238],
    ["sale", 952],
  ],
);
const wine = subject("aging", { search: "果酒" }).find(
  (r) => r.plant.seedId === "486",
);
assert.equal(metric(wine, "cask-gain"), 2250);
for (const mods of [[], allModIds]) {
  const rows = subject("aging", {}, { ...c, mods });
  const choices = plantingFilterChoices(
    rows.map((row) => row.plant),
    mods,
  );
  assert.deepEqual(
    choices.kinds,
    mods.length ? ["crop", "fruit-tree", "bush"] : ["crop", "fruit-tree"],
  );
  assert.deepEqual(
    new Set(choices.sources),
    new Set(rows.map((row) => row.plant.pack)),
  );
  assert.deepEqual(
    new Set(choices.types),
    new Set(
      mods.length
        ? ["category:-75", "category:-79", "category:-81"]
        : ["category:-75", "category:-79"],
    ),
  );
  const fruitTrees = filterPlantingRows(rows, {
    packs: ["V"],
    kinds: ["fruit-tree"],
    types: ["category:-79"],
  });
  assert(fruitTrees.length > 0);
  assert(
    fruitTrees.every(
      ({ plant }) =>
        plant.pack === "V" &&
        plant.kind === "fruit-tree" &&
        plant.types.includes("category:-79"),
    ),
  );
  if (mods.length) {
    assert(rows.some(({ plant }) => plant.id === "Cornucopia_Soybeans"));
  }
}
assert.equal(wine.rank, 2250 / 56);
assert.equal(wine.primary.find((f) => f.key === "days").text, "56 天");
// 在显示取整前，根据原生事实推导各预期顺序。
for (const [scene, sort, ascending, field] of [
  [
    "woody",
    "harvests",
    false,
    (row) => {
      const [rule] = data.profiles.vanilla.woodyProduction[row.plant.id];
      return rule.seasons.length * (rule.dates?.length ?? 28) * rule.chance;
    },
  ],
  ["aging", "days", true, (row) => data.profiles.vanilla.aging[row.id].days],
  [
    "aging",
    "cask-gain",
    false,
    (row) => {
      const route = data.profiles.vanilla.aging[row.id];
      return (route.values.none.extraPerCaskDay * route.days) / route.caskCount;
    },
  ],
]) {
  const ordered = subject(scene, { sort });
  assert(new Set(ordered.map(field)).size > 1);
  const expected = [...ordered].sort(
    (a, b) =>
      (ascending ? field(a) - field(b) : field(b) - field(a)) ||
      a.name.localeCompare(b.name, "zh-CN") ||
      a.id.localeCompare(b.id),
  );
  assert.deepEqual(
    ordered.map((row) => row.id),
    expected.map((row) => row.id),
    sort,
  );
}
const direct = { devices: ["raw"] };
const allTransitions = subject("transition", direct);
assert.equal(
  new Set(allTransitions.map((r) => r.id)).size,
  allTransitions.length,
);
const wheat = subject("transition", { ...direct, season: "summer" }).find(
  (r) => r.id === "483",
);
assert.deepEqual(
  wheat.primary.map((f) => f.key),
  ["seasons", "harvest-type", "sale", "net"],
);
assert.deepEqual(wheat.primary[0].seasons, ["summer", "fall"]);
assert.deepEqual(
  wheat.details.map(({ key }) => key),
  ["route", "daily"],
);
assert.equal(wheat.details[1].unit, "g");
assert(
  searchPlantingRows(allTransitions, "直卖", false).some(
    ({ id }) => id === wheat.id,
  ),
);
assert.deepEqual(
  [wheat.harvests, wheat.sale, wheat.rank, wheat.daily],
  [6, 25, 80, 80 / 28],
);
const breweryWheat = subject("transition", {
  season: "summer",
  devices: ["raw", "12"],
}).find((row) => row.id === "483");
assert.equal(breweryWheat.processingTime, "小桶：1.1 天");
const sunflower = allTransitions.find((r) => r.id === "431");
assert.deepEqual([sunflower.harvests, sunflower.rank], [0, -200]);
const ancient = allTransitions.find((r) => r.id === "499");
for (const [harvestType, included, excluded] of [
  ["single", wheat, ancient],
  ["repeat", ancient, wheat],
]) {
  const rows = filterPlantingRows(allTransitions, {
    packs: null,
    types: null,
    harvestType,
  });
  assert(rows.some((row) => row.id === included.id));
  assert(!rows.some((row) => row.id === excluded.id));
  assert(
    rows.every((row) => row.plant.regrow > 0 === (harvestType === "repeat")),
  );
}
assert.deepEqual([ancient.harvests, ancient.rank], [0, 0]);
assert(
  !ancient.details.some((f) =>
    ["cost", "source", "seed-cost", "span", "care"].includes(f.key),
  ),
);
for (const mods of [[], allModIds]) {
  const conditions = { ...c, mods };
  const allRows = subject("transition", direct, conditions);
  const keys = new Set();
  for (const season of ["spring", "summer", "fall", "winter"]) {
    for (const single of subject(
      "transition",
      { ...direct, season },
      conditions,
    )) {
      keys.add(single.id);
      const aggregate = allRows.find((r) => r.id === single.id);
      assert.deepEqual(
        [single.rank, single.daily, single.harvests],
        [aggregate.rank, aggregate.daily, aggregate.harvests],
      );
    }
  }
  assert.equal(keys.size, allRows.length);
}
const apricot = subject("woody", { ...direct, season: "spring" }).find(
  (r) => r.id === "629",
);
assert.deepEqual(
  apricot.primary.map((f) => f.key),
  ["seasons", "sale", "direct", "processed", "harvests"],
);
assert.deepEqual(apricot.primary.at(-1), {
  key: "harvests",
  label: "可收获次数",
  text: "28次",
});
assert.deepEqual(
  [apricot.harvests, apricot.rank, apricot.sale, apricot.processed],
  [28, 1400, 50, null],
);
assert.equal(
  apricot.primary.find((f) => f.key === "direct").dailyG,
  1400 / 112,
);
assert.deepEqual(
  apricot.details.map((f) => f.key),
  ["seed", "production"],
);
assert(
  apricot.details.some((f) => f.key === "production" && f.text === "产季每日"),
);
const tea = subject("woody", { ...direct, season: "spring" }).find(
  (r) => r.id === "251",
);
assert.deepEqual([tea.harvests, tea.rank, tea.processed], [21, 1050, null]);
assert.equal(tea.primary.find((f) => f.key === "direct").dailyG, 1050 / 112);
assert(
  tea.details.some((f) => f.key === "production" && f.text === "产季 22–28 日"),
);
assert(
  !subject("woody", { ...direct, season: "winter" }).some(
    (r) => r.id === tea.id,
  ),
);
for (const [place, count, cherryCount] of [
  ["outdoor", 21, 28],
  ["greenhouse", 28, 112],
  ["gingerIsland", 28, 112],
]) {
  const rows = subject("woody", { place, devices: ["12"] });
  const tea = rows.find(({ id }) => id === "251");
  assert.deepEqual(
    [tea.harvests, tea.rank, tea.processed, tea.sale],
    [count, count * 50, count * 100, 50],
  );
  const cherry = rows.find(({ id }) => id === "628");
  assert.deepEqual(
    [cherry.harvests, cherry.rank, cherry.processed, cherry.sale],
    [cherryCount, cherryCount * 80, cherryCount * 240, 80],
  );
  const peach = rows.find(({ id }) => id === "631");
  assert.deepEqual(
    [tea.first, cherry.first, peach.first, cherry.processingMethod],
    [22, 1, place === "outdoor" ? 29 : 1, "小桶"],
  );
  const winter = subject("woody", { place, season: "winter" });
  assert.equal(
    winter.some((row) => row.id === tea.id),
    place !== "outdoor",
  );
  const expectedSeasons = ["spring", "summer", "fall"];
  if (place !== "outdoor") {
    expectedSeasons.push("winter");
  }
  assert.deepEqual(
    tea.primary.find(({ key }) => key === "seasons").seasons,
    expectedSeasons,
  );
}
const moddedTrees = subject("woody", direct, { ...c, mods: allModIds });
const peach = moddedTrees.find(
  (r) => r.id === "MadDog.HashtagBearFam_FerskenPeachSapling",
);
assert.deepEqual([peach.harvests, peach.rank], [28, 28 * 169]);
const cherries = moddedTrees.find(
  (r) => r.id === "Lemurkat_Heirloom_Cherry_Tree",
);
assert(Math.abs(cherries.harvests - 2.8) < 1e-10);
assert(Math.abs(cherries.rank - 224) < 1e-10);
const berries = moddedTrees.find((r) => r.id === "Cornucopia_RaspberrySeeds");
assert.deepEqual([berries.harvests, berries.rank], [7, 7 * 3 * 60]);
const apricotJars = subject("woody", { devices: ["raw", "15"] }).find(
  (r) => r.id === "629",
);
assert.deepEqual(
  [apricotJars.rank, apricotJars.processed],
  [28 * 50, 28 * 150],
);
for (const sort of ["rank", "processed", "sale"]) {
  const rows = subject("woody", { devices: ["12"], sort });
  const comparable = rows.map((row) => row[sort] ?? -Infinity);
  assert(
    comparable.every((value, i) => !i || comparable[i - 1] >= value),
    sort,
  );
}
const nutDevices = { devices: ["raw", "chain:12|16|Cornucopia_DeluxeSmoker"] };
const pistachio = (coal) =>
  subject("woody", nutDevices, { ...c, mods: ["AM", "MC"], coal }).find(
    (r) => r.id === "Cornucopia_PistachioSapling",
  );
assert.equal(pistachio(15).processed, 28 * 489);
assert.equal(pistachio(25).processed, 28 * (489 - 10));
const nativeGrape = subject("aging").find((row) => row.plant.itemId === "398");
for (const [mods, kind] of [
  [["AM"], "crop"],
  [["MC"], "bush"],
]) {
  const matching = subject("aging", { season: "fall" }, { ...c, mods }).filter(
    (row) => row.id === nativeGrape.id,
  );
  assert.equal(matching.length, 1);
  assert.equal(matching[0].plant.kind, kind);
  assert.equal(matching[0].plant.itemId, "398");
}
for (const mods of [
  [],
  ["SVE"],
  ["SVE", "MC", "MF", "AM"],
  ["MC", "RSV", "ES", "SVE", "BF", "SNS", "MF", "AM", "CR"],
]) {
  const conditions = { ...c, mods };
  const devices = plantingChoices(data, conditions).map((d) => d.id);
  const list = plantingRows(data, conditions, { ...q, devices });
  assert.equal(new Set(list.map((r) => r.id)).size, list.length);
  assert.ok(
    list.every((r) => r.plant.pack === "V" || mods.includes(r.plant.pack)),
  );
  assert.equal(
    list.some((r) => r.plant.seedId === "301" && r.plant.kind === "crop"),
    !mods.includes("MC"),
  );
}
console.log(
  "PASS planting planning: actual-date crop returns, calendar " +
    "boundaries, growth, soil, four specialist tasks, content and scoped " +
    "routes.",
);
