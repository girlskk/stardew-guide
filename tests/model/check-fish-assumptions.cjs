// Explicit model inputs, with independent game-rule examples. No DOM or storage.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const context = { window: {} };
vm.runInNewContext(
  fs.readFileSync(
    path.join(__dirname, "../../.build/pc/browser-runtime/fish-sites.js"),
    "utf8",
  ),
  context,
);
const M = context.FishingSiteModel;
const near = (actual, expected) =>
  assert(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
require("./check-site-projection.cjs")(M);
// SpawnFishData.GetChance: .4 +/- .1 = .5 / .3; GameLocation's independent
// fish-data roll: .6 +/- .1 = .7 / .5, then multiply the two valid probabilities.
const entry = {
  chance: 0.4,
  base: 0.6,
  depthMultiplier: 0,
  maxDepth: 0,
  ignore: false,
  applyDailyLuck: true,
};
const state = { level: 0, depth: 0, dailyLuck: 0 };
near(M.catchProbability(entry, { ...state, dailyLuck: 0.1 }), 0.35);
near(M.catchProbability(entry, { ...state, dailyLuck: -0.1 }), 0.15);
near(M.catchProbability(entry, state), 0.24);
for (const dailyLuck of [-0.1, 0.125]) {
  near(
    M.catchProbability(
      { ...entry, applyDailyLuck: false },
      { ...state, dailyLuck },
    ),
    0.24,
  );
}
near(
  M.catchProbability({ ...entry, ignore: true }, { ...state, dailyLuck: 0.1 }),
  0.5,
);
near(
  M.catchProbability({ ...entry, ignore: true }, { ...state, dailyLuck: -0.1 }),
  0.3,
);
// The fish-data .9 cap precedes the luck addition; each effective roll is
// clamped separately, and a negative base may become positive after luck.
near(
  M.catchProbability(
    { ...entry, base: 1 },
    { ...state, level: 10, dailyLuck: 0.1 },
  ),
  0.5,
);
near(
  M.catchProbability(
    { ...entry, chance: 0.95, base: 1 },
    { ...state, dailyLuck: 0.125 },
  ),
  1,
);
near(
  M.catchProbability({ ...entry, chance: -0.05 }, { ...state, dailyLuck: 0.1 }),
  0.035,
);
near(
  M.catchProbability({ ...entry, base: -0.05 }, { ...state, dailyLuck: 0.1 }),
  0.025,
);
near(
  M.catchProbability({ ...entry, chance: 0.01 }, { ...state, dailyLuck: -0.1 }),
  0,
);
near(
  M.catchProbability({ ...entry, base: 0.01 }, { ...state, dailyLuck: -0.1 }),
  0,
);
near(M.catchProbability(entry, { level: 0, depth: 0 }), 0.24);
// Luck changes competition only for flagged entries; it changes neither price
// nor quality. A manually declared low-price fish gains share as luck rises.
const prices = (value) => ({
  id: String(value),
  name: String(value),
  prices: [[value, value, value, value]],
  smoked: [[[2 * value, 2 * value, 2 * value, 2 * value]]],
});
const fish = new Map([
  ["100", prices(100)],
  ["300", prices(300)],
]);
for (const f of fish.values()) {
  f.riveraPrices = f.prices;
  f.riveraSmoked = f.smoked;
}
const gates = {
  seasons: ["spring"],
  times: [[600, 2600]],
  weatherId: "all",
  weather: "不限",
  issueCodes: [],
  issues: [],
  events: [],
  minLevel: 0,
  minDepth: 0,
  limitDepth: -1,
  precedence: 0,
};
const site = {
  entries: [
    { ...gates, ...entry, fish: "100", ruleKey: "A" },
    { ...gates, ...entry, applyDailyLuck: false, fish: "300", ruleKey: "B" },
  ],
};
const conditions = {
  ...state,
  season: "spring",
  time: 1200,
  weather: "dry",
  profession: 0,
  artisan: false,
  rivera: false,
  coal: 250,
};
const noLuck = M.evaluate(site, conditions, fish);
const goodLuck = M.evaluate(site, { ...conditions, dailyLuck: 0.1 }, fish);
const badLuck = M.evaluate(site, { ...conditions, dailyLuck: -0.1 }, fish);
assert(goodLuck.raw < noLuck.raw && badLuck.raw > noLuck.raw);
assert.deepEqual(
  Array.from(M.qualityDistribution(conditions)),
  Array.from(M.qualityDistribution({ ...conditions, dailyLuck: 0.1 })),
);
// Ordered asset-row keys are mandatory even when another condition would
// hide a row. Public ruleId values are not a replacement row identity.
for (const invalidKey of [undefined, null, "", "   ", 0, 7, false, {}]) {
  const invalid = {
    ...gates,
    ...entry,
    fish: "absent-current-fish",
    seasons: ["winter"],
    ruleId: "same-public-id",
  };
  if (invalidKey !== undefined) {
    invalid.ruleKey = invalidKey;
  }
  assert.throws(
    () => M.evaluate({ entries: [invalid] }, conditions, fish),
    /ruleKey/,
    "Every current entry validates its key before seasonal/content filtering",
  );
  assert.throws(
    () =>
      M.evaluateRange(
        { entries: [invalid] },
        { ...conditions, start: 600, end: 2600 },
        fish,
      ),
    /ruleKey/,
    "Time-range queries also reject invalid current row identity",
  );
}
const independent = {
  entries: [
    {
      ...gates,
      ...entry,
      fish: "100",
      ignore: true,
      applyDailyLuck: false,
      chance: 0.2,
      ruleId: "same-public-id",
      ruleKey: "Location#0",
    },
    {
      ...gates,
      ...entry,
      fish: "300",
      ignore: true,
      applyDailyLuck: false,
      chance: 0.8,
      ruleId: "same-public-id",
      ruleKey: "Location#1",
    },
  ],
};
const independentRows = M.evaluate(independent, conditions, fish).rows;
// Two shuffled independent tests: .2*(1-.8/2)=.12 and .8*(1-.2/2)=.72;
// condition on the .84 modeled total to obtain 1/7 and 6/7.
near(independentRows.find((row) => row.fish.id === "100").p, 1 / 7);
near(independentRows.find((row) => row.fish.id === "300").p, 6 / 7);
// Coal is an explicit global input: every fish consumes one unit per smoke.
const original = M.fishValue(fish.get("100"), conditions, [1, 0, 0, 0]);
for (const coal of [0, 100, 150, 175.5, 250, 1000]) {
  const value = M.fishValue(
    fish.get("100"),
    { ...conditions, coal },
    [1, 0, 0, 0],
  );
  near(value.raw, 100);
  near(value.smoked, original.smoked + 250 - coal);
  near(value.best, Math.max(100, 200 - coal));
}
// Exclusion descriptions carry stable IDs. Translations never decide whether
// a reason denotes an ordinary condition or an unsupported capture rule.
const baseEntry = { ...gates, ...entry, fish: "100", ruleKey: "coverage-A" };
const reasonCases = [
  [
    { issueCodes: ["unsupported-condition"], issues: ["独立未建模样例"] },
    "rule-unmodeled",
  ],
  [{ days: [2] }, "date"],
  [{ times: [[1300, 2600]] }, "time"],
  [{ weatherId: "rain", weather: "雨天" }, "weather"],
  [
    {
      weatherId: "unsupported",
      weather: "特殊天气样例",
      issueCodes: ["weather-unmodeled"],
      issues: ["特殊天气规则"],
    },
    "weather-unmodeled",
  ],
  [{ minLevel: 1 }, "level"],
  [{ minDepth: 1 }, "depth"],
  [{ events: ["required"] }, "event"],
];
for (const [patch, id] of reasonCases) {
  const value = M.evaluate(
    { entries: [{ ...baseEntry, ...patch }] },
    { ...conditions, day: 1 },
    fish,
  );
  assert.equal(value.raw, null);
  assert.equal(value.excluded.length, 1);
  const details = value.excluded[0].reasonDetails;
  assert.equal(details.length, 1);
  assert.equal(details[0].id, id);
  assert.equal(typeof details[0].text, "string");
  assert.equal(
    JSON.stringify(value.excluded[0].reasons),
    JSON.stringify(details.map((reason) => reason.text)),
  );
}
const rangeConditions = { ...conditions, start: 600, end: 2600 };
const fullRange = M.evaluateRange(
  {
    entries: [
      { ...baseEntry, times: [[600, 1200]] },
      {
        ...baseEntry,
        fish: "300",
        ruleKey: "coverage-B",
        times: [[1200, 2600]],
      },
    ],
  },
  rangeConditions,
  fish,
);
assert(fullRange.complete);
near(fullRange.raw, 240);
near(fullRange.rows.find((row) => row.fish.id === "100").p, 0.3);
const missingRange = M.evaluateRange(
  { entries: [{ ...baseEntry, times: [[600, 1200]] }] },
  rangeConditions,
  fish,
);
assert(!missingRange.complete);
assert.equal(missingRange.modeledMinutes, 360);
assert.equal(missingRange.raw, null);
assert(
  missingRange.excluded.some((value) =>
    value.reasonDetails.some((reason) => reason.id === "time"),
  ),
);
const alternate = M.evaluateRange(
  {
    entries: [
      baseEntry,
      {
        ...baseEntry,
        ruleKey: "unsupported-alternate",
        issueCodes: ["unsupported-condition"],
        issues: ["独立未建模样例"],
      },
    ],
  },
  rangeConditions,
  fish,
);
assert(alternate.complete);
assert.equal(alternate.rows.length, 1);
near(alternate.rows[0].p, 1);
near(alternate.raw, 100);
assert(
  alternate.excluded.every((value) =>
    value.reasonDetails.some((reason) => reason.id === "rule-unmodeled"),
  ),
  "A participating fish must retain its unsupported alternate-rule warning",
);
const unsupported = M.evaluateRange(
  {
    entries: [
      {
        ...baseEntry,
        issueCodes: ["special-location"],
        issues: ["特殊地点独立样例"],
      },
    ],
  },
  rangeConditions,
  fish,
);
assert(!unsupported.complete);
assert.equal(unsupported.modeledMinutes, 0);
assert.equal(unsupported.raw, null);
assert.equal(unsupported.rows.length, 0);
// Current capture fields are mandatory even when season/content would hide a
// row. Display strings, including an empty issues list, never supply rules.
const invalidCaptureFields = [
  ["weatherId", undefined],
  ["weatherId", null],
  ["weatherId", ""],
  ["weatherId", "rainy"],
  ["weatherId", "雨天"],
  ["weatherId", 0],
  ["weatherId", {}],
  ["issueCodes", undefined],
  ["issueCodes", null],
  ["issueCodes", ""],
  ["issueCodes", {}],
  ["issueCodes", [undefined]],
  ["issueCodes", [""]],
  ["issueCodes", ["unsupported-code"]],
  ["issueCodes", ["catch-limit", "catch-limit"]],
  ["issueCodes", Array(1)],
];
let invalidCaptureQueries = 0;
for (const [field, value] of invalidCaptureFields) {
  const invalid = {
    ...baseEntry,
    fish: "absent-current-fish",
    seasons: ["winter"],
  };
  if (value === undefined) {
    delete invalid[field];
  } else {
    invalid[field] = value;
  }
  assert.throws(
    () => M.evaluate({ entries: [invalid] }, conditions, fish),
    new RegExp(field),
    "Current capture fields validate before season/content projection",
  );
  assert.throws(
    () => M.evaluateRange({ entries: [invalid] }, rangeConditions, fish),
    new RegExp(field),
    "Range queries reject the same invalid capture fields",
  );
  invalidCaptureQueries += 2;
}
for (const patch of [
  { weatherId: "unsupported", issueCodes: [] },
  { weatherId: "all", issueCodes: ["weather-unmodeled"] },
]) {
  const invalid = {
    ...baseEntry,
    ...patch,
    fish: "absent-current-fish",
    seasons: ["winter"],
  };
  assert.throws(
    () => M.evaluate({ entries: [invalid] }, conditions, fish),
    /weatherId and issueCodes/,
  );
  assert.throws(
    () => M.evaluateRange({ entries: [invalid] }, rangeConditions, fish),
    /weatherId and issueCodes/,
  );
  invalidCaptureQueries += 2;
}
const issueCodes = [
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
];
for (const code of issueCodes) {
  const blocked = {
    ...baseEntry,
    weatherId: code === "weather-unmodeled" ? "unsupported" : "all",
    issueCodes: [code],
    issues: ["Displayed " + code],
  };
  const result = M.evaluate({ entries: [blocked] }, conditions, fish);
  assert.equal(result.raw, null);
  assert.equal(result.excluded.length, 1);
  assert.equal(result.excluded[0].reasonDetails.length, 1);
  assert.equal(
    result.excluded[0].reasonDetails[0].id,
    code === "weather-unmodeled" ? "weather-unmodeled" : "rule-unmodeled",
  );
}
const displaySite = {
  entries: [
    { ...baseEntry, ruleKey: "display-rain", weatherId: "rain" },
    { ...baseEntry, fish: "300", ruleKey: "display-dry", weatherId: "dry" },
    {
      ...baseEntry,
      fish: "300",
      ruleKey: "display-blocked",
      issueCodes: ["unsupported-condition"],
      issues: ["Original explanation"],
    },
  ],
};
const renamedDisplay = {
  entries: displaySite.entries.map((value) => ({
    ...value,
    weather: "Unrelated weather translation",
    time: "Unrelated hours",
    notes: "Unrelated capture description",
    issues: [],
  })),
};
const displayBefore = JSON.stringify([displaySite, renamedDisplay]);
const numeric = (value) => ({
  raw: value.raw,
  smoked: value.smoked,
  best: value.best,
  rows: value.rows.map((row) => ({
    fish: row.fish.id,
    p: row.p,
    raw: row.raw,
    smoked: row.smoked,
    best: row.best,
  })),
  listed: value.listed.map((fish) => fish.id),
  excluded: value.excluded.map((row) => ({
    ruleKey: row.entry.ruleKey,
    reasons: row.reasonDetails.map((reason) => reason.id),
  })),
  complete: value.complete,
  minutes: value.minutes,
  modeledMinutes: value.modeledMinutes,
});
for (const [weather, id, raw, smoked, best] of [
  ["rain", "100", 100, -50, 100],
  ["dry", "300", 300, 350, 350],
]) {
  const state = { ...conditions, weather };
  const expected = M.evaluate(displaySite, state, fish);
  assert.equal(expected.rows.length, 1);
  assert.equal(expected.rows[0].fish.id, id);
  near(expected.rows[0].p, 1);
  near(expected.raw, raw);
  near(expected.smoked, smoked);
  near(expected.best, best);
  assert.equal(expected.excluded.length, 2);
  assert.equal(
    JSON.stringify(numeric(M.evaluate(renamedDisplay, state, fish))),
    JSON.stringify(numeric(expected)),
  );
  const range = { ...rangeConditions, weather };
  const expectedRange = M.evaluateRange(displaySite, range, fish);
  assert(expectedRange.complete);
  near(expectedRange.raw, raw);
  near(expectedRange.smoked, smoked);
  near(expectedRange.best, best);
  assert.equal(
    JSON.stringify(numeric(M.evaluateRange(renamedDisplay, range, fish))),
    JSON.stringify(numeric(expectedRange)),
  );
}
assert.equal(
  JSON.stringify([displaySite, renamedDisplay]),
  displayBefore,
  "Evaluating capture facts does not mutate either source or its translated display",
);
console.log(
  "PASS: 14 independent daily-luck probability cases; flagged " +
    "competition, unaffected quality, 6 explicit coal-cost cases, 8 stable " +
    "exclusion IDs, 4 coverage/unsupported-rule cases, 16 invalid current " +
    "rule-key queries, " +
    invalidCaptureQueries +
    " invalid current capture queries, 12 issue codes and dry/rain display-invariant numeric results.",
);

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const option = process.argv[i];
  assert(
    ["--build-root", "--output"].includes(option),
    "Unknown option: " + option,
  );
  const value = process.argv[++i];
  assert(value && !value.startsWith("--"), "Missing value for " + option);
  args[option] = value;
}
if (args["--build-root"]) {
  const buildRoot = path.resolve(args["--build-root"]);
  const sourceRoot = path.resolve(__dirname, "../../data_sources/assets");
  const read = (filename) => JSON.parse(fs.readFileSync(filename, "utf8"));
  const manifest = read(path.join(sourceRoot, "manifest.json"));
  const result = {
    status: "pass",
    buildRoot,
    sourceSnapshot: manifest.sourceId,
    gameVersion: manifest.gameVersion,
    model: {
      probabilityCases: 14,
      coalCostCases: 6,
      exclusionReasonCases: 8,
      coverageCases: 4,
      invalidRuleKeyQueries: 16,
      invalidCaptureQueries,
      issueCodes: 12,
      displayInvariantWeatherCases: 2,
      independentAssetRows: true,
      flagCompetition: true,
      qualityUnaffected: true,
    },
    profiles: {},
  };
  for (const profile of ["vanilla", "modded"]) {
    const root = path.join(buildRoot, profile, "work");
    const habitats = read(path.join(root, "fish-habitats.json"));
    const sites = read(path.join(root, "fishing-sites-data.json"));
    const snapshot = read(
      path.join(
        sourceRoot,
        profile === "vanilla" ? "game" : "content",
        "Data_Locations.json",
      ),
    );
    let entries = 0;
    let flaggedEntries = 0;
    let matchedCaptureRules = 0;
    const foundKeys = new Set();
    for (const site of sites.sites) {
      for (const entry of site.entries) {
        entries++;
        assert(
          Object.hasOwn(entry, "applyDailyLuck"),
          "Missing explicit luck flag: " + site.id + "/" + entry.ruleKey,
        );
        assert.equal(
          typeof entry.applyDailyLuck,
          "boolean",
          "Luck flag must be boolean: " + site.id + "/" + entry.ruleKey,
        );
        const area = site.id.slice(site.locationId.length + 1);
        const candidates = (habitats[entry.fish] || []).filter(
          (h) =>
            h.capture?.method === "rod" &&
            !h.rule.requiremagicbait &&
            h.locationId === site.locationId &&
            (!h.rule.fishareaid || h.rule.fishareaid === area) &&
            h.capture.ruleKey === entry.ruleKey,
        );
        assert(
          candidates.length,
          "No independent habitat source for " + site.id + "/" + entry.ruleKey,
        );
        for (const h of candidates) {
          assert.equal(
            entry.weatherId,
            h.capture.weatherId,
            "Weather ID differs from explicit habitat capture: " +
              entry.ruleKey,
          );
          assert.equal(
            JSON.stringify(entry.times),
            JSON.stringify(h.capture.times),
            "Time ranges differ from explicit habitat capture: " +
              entry.ruleKey,
          );
          assert.equal(
            JSON.stringify(entry.events),
            JSON.stringify([...h.capture.eventIds].sort()),
            "Canonical event IDs differ from explicit habitat capture: " +
              entry.ruleKey,
          );
        }
        assert(
          Array.isArray(entry.issueCodes) &&
            entry.issueCodes.every((code) => issueCodes.includes(code)) &&
            new Set(entry.issueCodes).size === entry.issueCodes.length,
          "Invalid actual issue codes: " + entry.ruleKey,
        );
        assert.equal(
          entry.weatherId === "unsupported",
          entry.issueCodes.includes("weather-unmodeled"),
          "Actual weather/code consistency: " + entry.ruleKey,
        );
        const flags = new Set(
          candidates.map((h) => {
            const flag = h.rule.applydailyluck;
            assert(
              flag === undefined || typeof flag === "boolean",
              "Raw habitat flag must be boolean",
            );
            return flag ?? false;
          }),
        );
        assert.equal(
          flags.size,
          1,
          "Ambiguous raw habitat flag for " + entry.ruleKey,
        );
        assert.equal(
          entry.applyDailyLuck,
          [...flags][0],
          "Luck flag differs from raw habitat rule: " + entry.ruleKey,
        );
        if (entry.applyDailyLuck) {
          flaggedEntries++;
        }
        const original = entry.ruleKey.match(/^([^#>]+)#(\d+)$/);
        if (original && snapshot[original[1]]) {
          const rule = snapshot[original[1]].Fish?.[Number(original[2])];
          assert(
            rule,
            "Captured location rule does not exist: " + entry.ruleKey,
          );
          assert(
            rule.ApplyDailyLuck === undefined ||
              typeof rule.ApplyDailyLuck === "boolean",
            "Captured luck flag must be boolean",
          );
          assert.equal(
            entry.applyDailyLuck,
            rule.ApplyDailyLuck ?? false,
            "Luck flag differs from captured location rule: " + entry.ruleKey,
          );
          matchedCaptureRules++;
          foundKeys.add(entry.ruleKey);
        }
      }
    }
    const capturedFlagged = [];
    for (const [location, data] of Object.entries(snapshot)) {
      for (const [index, rule] of (data.Fish || []).entries()) {
        if (rule.ApplyDailyLuck === true) {
          capturedFlagged.push(location + "#" + index);
        }
      }
    }
    for (const key of capturedFlagged) {
      assert(
        foundKeys.has(key),
        "Captured enabled-luck rule omitted from actual model: " + key,
      );
    }
    assert(
      flaggedEntries >= capturedFlagged.length,
      "Enabled luck flags were silently defaulted to false",
    );
    result.profiles[profile] = {
      entries,
      flaggedEntries,
      matchedCaptureRules,
      capturedFlaggedRules: capturedFlagged.length,
    };
  }
  if (args["--output"]) {
    const output = path.resolve(args["--output"]);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
  }
  console.log(JSON.stringify(result));
} else {
  assert(!args["--output"], "--output requires --build-root");
}
