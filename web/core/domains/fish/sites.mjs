const clamp = (x) => Math.max(0, Math.min(1, x));
const weatherIds = new Set(["all", "rain", "dry", "unsupported"]);
const issueIds = new Set([
  "missing-fish-data",
  "catch-limit",
  "position-required",
  "probability-modifier",
  "inherited-location",
  "unsupported-patch",
  "special-location",
  "legendary-family-order",
  "missing-season",
  "unsupported-condition",
  "missing-time",
  "weather-unmodeled",
]);
function validateEntry(e) {
  if (typeof e.ruleKey !== "string" || !e.ruleKey.trim()) {
    throw new TypeError("Fishing site entry requires a nonempty ruleKey");
  }
  if (!weatherIds.has(e.weatherId)) {
    throw new TypeError("Fishing site entry requires a current weatherId");
  }
  if (
    !Array.isArray(e.issueCodes) ||
    Array.from(e.issueCodes).some((code) => !issueIds.has(code)) ||
    new Set(e.issueCodes).size !== e.issueCodes.length
  ) {
    throw new TypeError(
      "Fishing site entry requires unique current issueCodes",
    );
  }
  if (
    (e.weatherId === "unsupported") !==
    e.issueCodes.includes("weather-unmodeled")
  ) {
    throw new TypeError(
      "Fishing site weatherId and issueCodes must agree on unsupported weather",
    );
  }
}
// FishingRod.startMinigame: finite uniform rolls, including float32
// arithmetic at the 0.33/0.66 thresholds. Indices are normal/silver/gold/iridium.
function qualityDistribution(s) {
  const weights = [0, 0, 0, 0];
  const level = Math.max(0, Math.floor(Number(s.level) || 0));
  const depth = Math.max(0, Math.min(5, Number(s.depth) || 0));
  const low = 1 + Math.floor(level / 2);
  const high = Math.max(low + 1, 6);
  const bobbers = Math.max(0, Math.min(2, Math.floor(Number(s.bobbers) || 0)));
  const perfect = clamp((Number(s.perfect) || 0) / 100);
  const f = Math.fround;
  for (let roll = low; roll < high; roll++) {
    for (let jitter = -10; jitter <= 10; jitter++) {
      const size = clamp(
        f(f(f(depth / 5) * f(roll / 5)) * f(1 + f(jitter / 100))),
      );
      const q = Math.min(3, (size < 0.33 ? 0 : size < 0.66 ? 1 : 2) + bobbers);
      const up = q > 0 ? Math.min(3, q + 1) : 0;
      const p = 1 / ((high - low) * 21);
      weights[q] += p * (1 - perfect);
      weights[up] += p * perfect;
    }
  }
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((p) => p / total);
}
function fishValue(f, s, qualities = qualityDistribution(s)) {
  const rawPrices = (s.rivera ? f.riveraPrices : f.prices)[s.profession];
  const smokedPrices = (s.rivera ? f.riveraSmoked : f.smoked)[
    s.artisan ? 1 : 0
  ][s.profession];
  const result = { raw: 0, smoked: 0, best: 0 };
  qualities.forEach((p, q) => {
    const raw = rawPrices[q];
    const smoked = smokedPrices[q] - (s.coal ?? 250);
    result.raw += p * raw;
    result.smoked += p * smoked;
    result.best += p * Math.max(raw, smoked);
  });
  return result;
}
// GameData SpawnFishData.GetChance and GameLocation.CheckGenericFishRequirements
// apply the same DailyLuck flag at two separate rolls. Ignored fish-data rules
// only make the location roll. Luck is added after the fish-data 0.9 cap.
function catchProbability(e, s) {
  const f = Math.fround;
  const luck = Number.isFinite(s.dailyLuck) ? f(s.dailyLuck) : 0;
  const locationChance = e.applyDailyLuck ? f(f(e.chance) + luck) : e.chance;
  let dataChance = 1;
  if (!e.ignore) {
    if (e.applyDailyLuck) {
      const base = f(e.base);
      const depthPenalty = f(
        f(Math.max(0, e.maxDepth - s.depth)) * f(f(e.depthMultiplier) * base),
      );
      const withLevel = f(f(base - depthPenalty) + f(s.level / 50));
      dataChance = f(Math.min(f(0.9), withLevel) + luck);
    } else {
      dataChance = Math.min(
        0.9,
        e.base -
          Math.max(0, e.maxDepth - s.depth) * e.depthMultiplier * e.base +
          s.level / 50,
      );
    }
  }
  return clamp(locationChance) * clamp(dataChance);
}
// Each precedence group is uniformly shuffled. Average the failure product
// over every possible predecessor-subset size using nonnegative coefficients.
function distribution(entries) {
  const result = new Map();
  const groups = new Map();
  for (const e of entries) {
    if (!groups.has(e.precedence)) {
      groups.set(e.precedence, []);
    }
    groups.get(e.precedence).push(e);
  }
  let survive = 1;
  for (const key of [...groups.keys()].sort((a, b) => a - b)) {
    const g = groups.get(key);
    for (let i = 0; i < g.length; i++) {
      let dp = [1];
      let n = 0;
      for (let j = 0; j < g.length; j++) {
        if (j !== i) {
          n++;
          const next = [1];
          for (let k = 1; k <= n; k++) {
            next[k] =
              ((n - k) / n) * (dp[k] || 0) +
              (k / n) * (1 - g[j].p) * (dp[k - 1] || 0);
          }
          dp = next;
        }
      }
      const probability =
        (survive * g[i].p * dp.reduce((a, b) => a + b, 0)) / g.length;
      for (const f of g[i].fish) {
        result.set(f.id, (result.get(f.id) || 0) + probability * f.share);
      }
    }
    survive *= g.reduce((p, e) => p * (1 - e.p), 1);
  }
  const total = [...result.values()].reduce((a, b) => a + b, 0);
  return new Map([...result].map(([id, p]) => [id, total ? p / total : 0]));
}
function evaluate(site, s, fishMap) {
  const eligible = [];
  const excluded = [];
  const listed = new Map();
  for (const e of site.entries) {
    validateEntry(e);
    if (!e.seasons.includes(s.season) || !fishMap.has(e.fish)) {
      continue;
    }
    const f = fishMap.get(e.fish);
    listed.set(f.id, f);
    const reasonDetails = e.issueCodes.map((code, index) => ({
      id: code === "weather-unmodeled" ? "weather-unmodeled" : "rule-unmodeled",
      text: e.issues[index],
    }));
    const reason = (id, text) => reasonDetails.push({ id, text });
    if (e.days?.length && !e.days.includes(Number(s.day ?? 1))) {
      reason("date", "日期不符（" + e.days.join("／") + "日）");
    }
    if (!e.times.some(([a, b]) => s.time >= a && s.time < b)) {
      reason("time", "当前时刻不出现");
    }
    if (
      (e.weatherId === "rain" && s.weather !== "rain") ||
      (e.weatherId === "dry" && s.weather !== "dry")
    ) {
      reason("weather", "天气不符");
    }
    if (e.minLevel > s.level) {
      reason("level", "钓鱼等级不足");
    }
    if (s.depth < e.minDepth || (e.limitDepth >= 0 && s.depth > e.limitDepth)) {
      reason("depth", "水深不符");
    }
    if (e.events.some((id) => !(s.events || []).includes(id))) {
      reason("event", "尚未选择已完成所需剧情");
    }
    if (reasonDetails.length) {
      excluded.push({
        entry: e,
        fish: f,
        reasons: reasonDetails.map((r) => r.text),
        reasonDetails,
      });
      continue;
    }
    eligible.push({ entry: e, fish: f, p: catchProbability(e, s) });
  }
  // A RandomItemId rule is one test with mutually exclusive outputs, not an
  // independent chance for every member. ruleKey identifies an ordered asset
  // row; identical public Id values in separate rows remain separate tests.
  const rules = new Map();
  for (const v of eligible) {
    const e = v.entry;
    const key = e.ruleKey;
    if (!rules.has(key)) {
      rules.set(key, {
        precedence: e.precedence,
        members: new Map(),
        random: e.random,
      });
    }
    const group = rules.get(key);
    const prev = group.members.get(v.fish.id);
    if (!prev || v.p > prev.p) {
      group.members.set(v.fish.id, v);
    }
  }
  const tests = [];
  for (const g of rules.values()) {
    const values = [...g.members.values()];
    const divisor = g.random?.length || 1;
    const p = clamp(values.reduce((sum, v) => sum + v.p / divisor, 0));
    if (p) {
      tests.push({
        precedence: g.precedence,
        p,
        fish: values.map((v) => ({ id: v.fish.id, share: v.p / divisor / p })),
      });
    }
  }
  const weights = distribution(tests);
  const rows = [];
  const qualities = qualityDistribution(s);
  for (const [id, p] of weights) {
    const f = fishMap.get(id);
    rows.push({ fish: f, p, ...fishValue(f, s, qualities) });
  }
  const mean = (key) =>
    rows.length ? rows.reduce((sum, r) => sum + r.p * r[key], 0) : null;
  return {
    site,
    listed: [...listed.values()],
    rows,
    excluded,
    raw: mean("raw"),
    smoked: mean("smoked"),
    best: mean("best"),
  };
}
const toMinutes = (n) => Math.floor(n / 100) * 60 + (n % 100);
const fromMinutes = (n) => Math.floor(n / 60) * 100 + (n % 60);
function evaluateRange(site, s, fishMap) {
  const start = s.start ?? 600;
  const end = s.end ?? 2600;
  const a = toMinutes(start);
  const b = toMinutes(end);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start % 100 >= 60 ||
    end % 100 >= 60 ||
    a < 360 ||
    b > 1560 ||
    b <= a
  ) {
    throw new RangeError("请选择06:00至次日02:00内、结束晚于开始的时间范围");
  }
  for (const e of site.entries) {
    validateEntry(e);
  }
  const boundaries = [
    ...new Set([
      a,
      b,
      ...site.entries
        .filter((e) => e.seasons.includes(s.season))
        .flatMap((e) => e.times.flat().map(toMinutes))
        .filter((t) => t > a && t < b),
    ]),
  ].sort((x, y) => x - y);
  const intervals = [];
  const listed = new Map();
  const rows = new Map();
  const excluded = [];
  const sums = { raw: 0, smoked: 0, best: 0 };
  let modeledMinutes = 0;
  for (let i = 0; i < boundaries.length - 1; i++) {
    const minutes = boundaries[i + 1] - boundaries[i];
    const time = fromMinutes(boundaries[i]);
    const timeEnd = fromMinutes(boundaries[i + 1]);
    const v = evaluate(site, { ...s, time }, fishMap);
    intervals.push({ ...v, time, timeEnd, minutes });
    for (const f of v.listed) {
      listed.set(f.id, f);
    }
    excluded.push(...v.excluded);
    if (v.raw == null) {
      continue;
    }
    modeledMinutes += minutes;
    for (const key of Object.keys(sums)) {
      sums[key] += v[key] * minutes;
    }
    for (const r of v.rows) {
      if (!rows.has(r.fish.id)) {
        rows.set(r.fish.id, { ...r, p: 0 });
      }
      rows.get(r.fish.id).p += (r.p * minutes) / (b - a);
    }
  }
  // Never silently discard unmodelled hours and present the remainder as a
  // full-range mean. Weights use real elapsed minutes, not HHMM subtraction.
  const complete = modeledMinutes === b - a;
  return {
    site,
    listed: [...listed.values()],
    rows: [...rows.values()],
    excluded,
    intervals,
    minutes: b - a,
    modeledMinutes,
    complete,
    ...Object.fromEntries(
      Object.entries(sums).map(([k, v]) => [k, complete ? v / (b - a) : null]),
    ),
  };
}
function combinations(site, query) {
  const result = [];
  const seasons = ["spring", "summer", "fall", "winter"];
  for (const season of query.season === "all" ? seasons : [query.season]) {
    const entries = site.entries.filter((entry) =>
      entry.seasons.includes(season),
    );
    if (!entries.length) {
      continue;
    }
    for (const weather of query.weather === "all"
      ? ["dry", "rain"]
      : [query.weather]) {
      for (const depth of query.depth === "all"
        ? [0, 1, 2, 3, 4, 5]
        : [query.depth]) {
        result.push({ ...query, season, weather, depth });
      }
    }
  }
  return result;
}
function potentialFish(site, season, fishMap, visibleIds) {
  return [
    ...new Set(
      site.entries
        .filter(
          (entry) =>
            (season === "all" || entry.seasons.includes(season)) &&
            visibleIds.has(entry.fish),
        )
        .map((entry) => entry.fish),
    ),
  ]
    .map((id) => fishMap.get(id))
    .filter(Boolean);
}
function queryRange(site, scenario, fishMap, visibleIds) {
  const value = evaluateRange(site, scenario, fishMap);
  const listed = value.listed.filter((fish) => visibleIds.has(fish.id));
  return {
    value,
    listed,
    coverageCount: value.rows.filter(
      (row) => row.p > 0 && visibleIds.has(row.fish.id),
    ).length,
  };
}
export {
  evaluate,
  evaluateRange,
  distribution,
  toMinutes,
  qualityDistribution,
  fishValue,
  catchProbability,
  combinations,
  potentialFish,
  queryRange,
};
