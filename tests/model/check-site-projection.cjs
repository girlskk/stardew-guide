// Independent site query/result/presentation contracts. No DOM or old-code oracle.
"use strict";
const assert = require("node:assert/strict");
const V = require("../../web/pc/features/fish/sites-presenter.js");
module.exports = (M) => {
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const near = (actual, expected) =>
    assert(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
  const seasons = ["spring", "summer", "fall", "winter"];
  const priced = (id, value) => ({
    id,
    name: "Fish " + id,
    en: "Search " + id,
    pack: "Source label",
    prices: [[value, value, value, value]],
    smoked: [[[value * 2, value * 2, value * 2, value * 2]]],
  });
  const F = new Map([
    ["100", priced("100", 100)],
    ["300", priced("300", 300)],
  ]);
  const base = {
    seasons,
    times: [[600, 2600]],
    weatherId: "all",
    weather: "不限",
    time: "全天",
    notes: "无额外捕获条件",
    issueCodes: [],
    issues: [],
    events: [],
    minLevel: 0,
    minDepth: 0,
    limitDepth: -1,
    precedence: 0,
    chance: 1,
    base: 1,
    depthMultiplier: 0,
    maxDepth: 0,
    ignore: true,
    applyDailyLuck: false,
  };
  const site = {
    id: "site:stable",
    name: "Town site",
    entries: [
      { ...base, fish: "100", ruleKey: "morning", times: [[600, 1200]] },
      { ...base, fish: "300", ruleKey: "later", times: [[1200, 2600]] },
    ],
  };
  const scenario = {
    season: "spring",
    day: 1,
    start: 600,
    end: 2600,
    weather: "dry",
    level: 0,
    depth: 0,
    perfect: 0,
    bobbers: 0,
    rod: "iridium",
    profession: 0,
    artisan: false,
    rivera: false,
    coal: 250,
    dailyLuck: 0,
    events: [],
  };
  const before = JSON.stringify({ site, scenario, fish: [...F.values()] });
  const combinations = M.combinations(site, {
    ...scenario,
    season: "all",
    weather: "all",
    depth: "all",
  });
  const expected = [];
  for (const season of seasons) {
    for (const weather of ["dry", "rain"]) {
      for (let depth = 0; depth <= 5; depth++) {
        expected.push([season, weather, depth]);
      }
    }
  }
  assert.deepEqual(
    plain(
      combinations.map((value) => [value.season, value.weather, value.depth]),
    ),
    expected,
  );
  assert.equal(combinations.length, 48);
  assert(
    combinations.every((value) => value.start === 600 && value.end === 2600),
  );
  const summerOnly = {
    ...site,
    entries: site.entries.map((entry) => ({ ...entry, seasons: ["summer"] })),
  };
  assert.equal(
    M.combinations(summerOnly, {
      ...scenario,
      season: "all",
      weather: "rain",
      depth: 3,
    }).length,
    1,
  );
  assert.equal(M.combinations(summerOnly, scenario).length, 0);
  const visible = new Set(["100"]);
  const projection = M.queryRange(site, scenario, F, visible);
  assert.equal(projection.value.complete, true);
  near(projection.value.raw, 240);
  near(projection.value.smoked, 230);
  near(projection.value.best, 275);
  assert.deepEqual(plain(projection.listed.map((fish) => fish.id)), ["100"]);
  assert.equal(projection.coverageCount, 1);
  const potential = M.potentialFish(site, "spring", F, new Set(["100", "300"]));
  const search = V.searchText(site, potential);
  const row = V.listRow(site, scenario, projection, search);
  assert.deepEqual(plain(potential.map((fish) => fish.id)), ["100", "300"]);
  assert(search.includes("search 300"));
  assert(search.includes("town site"));
  assert.equal(row.count, 1);
  assert.equal(row.coverageCount, 1);
  near(row.raw, 240);
  assert.equal(row.notes, "");
  assert.equal(row.timeLabel, "06:00—次日02:00");
  assert.equal(Object.hasOwn(row, "value"), false);
  assert.equal(
    Object.hasOwn(row, "intervals"),
    false,
    "Only the flat list result is cached by its view",
  );
  const fullProjection = M.queryRange(
    site,
    scenario,
    F,
    new Set(["100", "300"]),
  );
  near(fullProjection.value.raw, projection.value.raw);
  assert.equal(fullProjection.listed.length, 2);
  assert.equal(V.qualityLabel([1, 0, 0, 0]), "普通 100%");
  const missingSite = { ...site, entries: [site.entries[0]] };
  const missing = M.queryRange(missingSite, scenario, F, visible);
  assert.equal(missing.value.complete, false);
  assert.equal(missing.value.modeledMinutes, 360);
  assert.equal(missing.value.raw, null);
  const missingRow = V.listRow(missingSite, scenario, missing, search);
  assert.equal(missingRow.raw, null);
  assert.equal(missingRow.smoked, null);
  assert.equal(missingRow.best, null);
  assert.match(missingRow.notes, /14小时/);
  const alternateSite = {
    ...site,
    entries: [
      { ...base, fish: "100", ruleKey: "ordinary" },
      {
        ...base,
        fish: "100",
        ruleKey: "unsupported",
        issueCodes: ["unsupported-condition"],
        issues: ["Independent unsupported rule"],
      },
    ],
  };
  const alternate = M.queryRange(alternateSite, scenario, F, visible);
  assert.equal(alternate.value.complete, true);
  near(alternate.value.rows[0].p, 1);
  assert.equal(
    V.listRow(alternateSite, scenario, alternate, search).notes,
    "未计入规则：Independent unsupported rule",
  );
  const excludedSite = {
    ...site,
    entries: [
      {
        ...base,
        fish: "100",
        ruleKey: "wrong-date",
        days: [2],
        times: [[600, 1200]],
      },
    ],
  };
  const excluded = M.queryRange(excludedSite, scenario, F, visible);
  assert.equal(excluded.value.raw, null);
  assert(
    excluded.value.excluded.some((entry) =>
      entry.reasonDetails.some((reason) => reason.id === "date"),
    ),
  );
  assert.equal(
    JSON.stringify({ site, scenario, fish: [...F.values()] }),
    before,
    "Queries and presenters do not mutate source or normalized query",
  );
  const renamed = {
    ...site,
    name: "Translated site",
    entries: site.entries.map((entry) => ({
      ...entry,
      weather: "Translated weather",
      time: "Translated time",
      notes: "Translated capture text",
      issues: ["Display-only warning"],
    })),
  };
  const renamedProjection = M.queryRange(renamed, scenario, F, visible);
  near(renamedProjection.value.raw, 240);
  near(
    renamedProjection.value.rows.find((row) => row.fish.id === "100").p,
    0.3,
  );
  const habitat = {
    habitatId: "native-habitat",
    season: "冬",
    time: "17:00—次日02:00",
    weather: "雨天",
    method: "鱼竿",
    magic: true,
    notes: "仅任务进行中；需要落钩坐标",
  };
  assert.deepEqual(plain(V.habitatRow(F.get("100"), habitat)), {
    fishId: "100",
    habitatId: "native-habitat",
    name: "Fish 100",
    en: "Search 100",
    pack: "Source label",
    season: "冬",
    time: "17:00—次日02:00",
    weather: "雨天",
    method: "鱼竿",
    notes: "魔法鱼饵专属；仅任务进行中；需要落钩坐标",
  });
  assert.equal(Object.hasOwn(M, "detailRows"), false);
  assert.equal(Object.hasOwn(V, "detailRows"), false);
  assert.equal(Object.hasOwn(V, "detailNote"), false);
  console.log(
    "PASS site query/presenter: 48 combinations, unchanged full-pool " +
      "income and time weights, partial non-normalization, uncovered nulls, " +
      "main-table remarks, immutable inputs and non-economic capture records",
  );
};
