// Actual candidate pond controller and same-batch rules in the offline DOM.
// No source overlays; small explicit record fixtures bound the contract scope.
const assert = require("node:assert/strict");
const { payload, json, input } =
  require("../helpers/handbook-fixtures.cjs").loadFixtures();
const { environment } = require("../helpers/dom-environment.cjs");
const ids = new Set([
  "136",
  "158",
  "161",
  "162",
  "149",
  "707",
  "796",
  "FlashShifter.StardewValleyExpandedCP_King_Salmon",
]);
const replaceJSON = (html, id, data) =>
  html.replace(
    new RegExp('(<script\\b[^>]*id="' + id + '"[^>]*>)[\\s\\S]*?(<\\/script>)'),
    (_, a, b) => a + JSON.stringify(data).replaceAll("<", "\\u003c") + b,
  );
function fixture(profile, packs) {
  let html = payload[profile].pages.fish;
  const fish = json(html, "fish-data").filter((f) => ids.has(f.id));
  const ponds = json(html, "pond-data");
  const sites = json(html, "fishing-sites-data");
  ponds.fish = ponds.fish.filter((f) => ids.has(f.id));
  sites.sites = sites.sites
    .map((s) => ({ ...s, entries: s.entries.filter((e) => ids.has(e.fish)) }))
    .filter((s) => s.entries.length);
  html = replaceJSON(
    replaceJSON(replaceJSON(html, "fish-data", fish), "pond-data", ponds),
    "fishing-sites-data",
    sites,
  );
  // Browser option values default to text; basicHTML does not reflect this.
  html = html.replace(
    /<option(?![^>]*\bvalue=)([^>]*)>([^<]*)<\/option>/g,
    (_, attributes, text) =>
      "<option" +
      attributes +
      ' value="' +
      text.replaceAll('"', "&quot;") +
      '">' +
      text +
      "</option>",
  );
  return { html, ponds };
}
const $ = (app, id) => app.doc.getElementById("pond-" + id);
const change = (app, id, value) => {
  if (id === "material-item") {
    $(app, id).click();
    const option = $(app, "material-item-options").querySelector(
      "[data-guide-choice-id=" + JSON.stringify(value) + "]",
    );
    assert(option);
    option.click();
  } else {
    app.change($(app, id), value);
  }
};
let revision = 0;
function cracker(app, on) {
  const value = app.context.window.GuideConditions.defaults();
  value.revision = ++revision;
  value.events.goldenCracker = on;
  app.message({
    type: "stardew-conditions",
    schemaVersion: 1,
    revision,
    conditions: value,
  });
}
function open(app) {
  app.route("ponds");
  $(app, "materials-tab").click();
}
function sort(app, dir) {
  const b = $(app, "material-table").querySelector(
    'th button[data-key="quantity"]',
  );
  if (
    b.parentElement.getAttribute("aria-sort") !==
    (dir < 0 ? "descending" : "ascending")
  ) {
    b.click();
  }
  assert.equal(
    b.parentElement.getAttribute("aria-sort"),
    dir < 0 ? "descending" : "ascending",
  );
}
function expectedRows(data, population, mult, packs) {
  const result = new Map();
  for (const fish of data.fish) {
    if (!fish.canPond || (packs && fish.contentPack !== "V")) {
      continue;
    }
    const current =
      fish.byPopulation[
        String(Math.min(population || fish.maxPopulation, fish.maxPopulation))
      ];
    const groups = new Map();
    fish.rewards.forEach((reward, i) => {
      if (
        !reward.reachable ||
        (packs && reward.contentPack && reward.contentPack !== "V")
      ) {
        return;
      }
      const group = groups.get(reward.id) || {
        rewards: [],
        values: new Set(),
        extra: false,
      };
      group.rewards.push({ reward, probability: current.probabilities[i] });
      if (current.probabilities[i] > 0) {
        for (let n = reward.min; n <= reward.max; n++) {
          group.values.add(n * mult);
        }
        group.extra ||= reward.extraRoe;
      }
      groups.set(reward.id, group);
    });
    for (const [id, group] of groups) {
      const chance = group.rewards.reduce((sum, x) => sum + x.probability, 0);
      const bounds = [...group.values].sort((a, b) => a - b);
      // Normalize each alternative first to obtain expected quantity conditional
      // on this product appearing, independent of its daily frequency.
      const conditional =
        chance > 0
          ? group.rewards.reduce(
              (sum, { reward, probability }) =>
                sum +
                (probability / chance) *
                  ((reward.min + reward.max) / 2 +
                    (reward.extraRoe ? 0.25 : 0)) *
                  mult,
              0,
            )
          : null;
      const label = bounds.length
        ? (bounds.length === 1
            ? String(bounds[0])
            : bounds[0] + "–" + bounds.at(-1)) + (group.extra ? "＋额外" : "")
        : "—";
      result.set(fish.id + "|" + id, {
        name: fish.name,
        product: group.rewards[0].reward.name,
        conditional,
        chance,
        daily: chance * (conditional || 0),
        min: bounds[0],
        max: bounds.at(-1),
        label,
        extra: group.extra,
      });
    }
  }
  return result;
}
const near = (a, b, label) =>
  assert(
    Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b)),
    label + ": " + a + " vs " + b,
  );
function check(app, data, { population = 0, mult = 1, dir = -1, packs } = {}) {
  const expected = expectedRows(data, population, mult, packs);
  const rows = [...$(app, "material-body").rows].map((row) => {
    const key = row.dataset.fishId + "|" + row.dataset.materialId;
    const e = expected.get(key);
    assert(e, "expected product " + key);
    const quantity = row.querySelector('td[data-key="quantity"]');
    assert.equal(
      quantity.textContent,
      e.label,
      "quantity display is unchanged",
    );
    near(
      Number(row.querySelector('td[data-key="chance"]').dataset.value),
      e.chance,
      "daily probability unchanged",
    );
    near(
      Number(row.querySelector('td[data-key="mean"]').dataset.value),
      e.daily,
      "daily mean unchanged",
    );
    if (e.conditional != null) {
      near(
        Number(quantity.dataset.value),
        e.conditional,
        "independent conditional quantity",
      );
      assert(quantity.title.includes("单次平均"));
    } else {
      assert.equal(quantity.textContent, "—");
    }
    return { key, ...e };
  });
  assert.equal(
    rows.length,
    expected.size,
    "all available products remain present",
  );
  let unavailable = false;
  for (let i = 0; i < rows.length; i++) {
    const current = rows[i];
    if (current.conditional == null) {
      unavailable = true;
      continue;
    }
    assert(!unavailable, "unavailable quantities are last in both directions");
    const previous = rows[i - 1];
    if (!previous || previous.conditional == null) {
      continue;
    }
    const difference = current.conditional - previous.conditional;
    assert(
      difference * dir >= -1e-8,
      "quantity order " + previous.key + " then " + current.key,
    );
    if (Math.abs(difference) <= 1e-9) {
      assert(
        (current.min - previous.min) * dir >= 0,
        "equal expectation uses base minimum",
      );
      if (current.min === previous.min) {
        assert((current.max - previous.max) * dir >= 0, "then base maximum");
      }
    }
  }
  return rows;
}
const summaries = [];
for (const profile of ["vanilla", "modded"]) {
  const { html, ponds } = fixture(profile);
  const storage = new Map();
  const app = environment(html, storage, {
    skipAutowidth: true,
    bubbleClicks: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  const before = JSON.stringify(ponds);
  open(app);
  change(app, "material-item", "all");
  sort(app, -1);
  const descending = check(app, ponds);
  const fixed = descending.filter((r) => /^\d+$/.test(r.label));
  assert(fixed.some((r) => r.label === "30"));
  assert(fixed.some((r) => r.label === "20"));
  assert(fixed.some((r) => r.label === "5"));
  assert(
    fixed.findIndex((r) => r.label === "30") <
      fixed.findIndex((r) => r.label === "20"),
  );
  assert(
    fixed.findIndex((r) => r.label === "20") <
      fixed.findIndex((r) => r.label === "5"),
  );
  assert(
    descending.some((r) => r.label.includes("–")),
    "real quantity ranges covered",
  );
  assert(
    descending.some((r) => r.extra),
    "random extra roe covered",
  );
  const mixed = descending.find(
    (r) =>
      r.min !== r.max &&
      !r.extra &&
      Math.abs(r.conditional - (r.min + r.max) / 2) > 1e-6,
  );
  assert(
    mixed,
    "same product with differently weighted alternatives is covered",
  );
  const dailyCounterexample = descending.flatMap((a, i) =>
    descending
      .slice(i + 1)
      .filter((b) => a.conditional > b.conditional + 1e-8 && a.daily < b.daily)
      .map((b) => ({ morePerOutput: a, morePerDay: b })),
  )[0];
  assert(dailyCounterexample, "conditional quantity is not daily yield");
  sort(app, 1);
  check(app, ponds, { dir: 1 });
  cracker(app, true);
  const doubled = check(app, ponds, { dir: 1, mult: 2 });
  const originalByKey = new Map(descending.map((row) => [row.key, row]));
  for (const row of doubled) {
    if (row.conditional != null) {
      near(
        row.conditional,
        originalByKey.get(row.key).conditional * 2,
        "cracker doubles quantity",
      );
    }
  }
  sort(app, -1);
  check(app, ponds, { mult: 2 });
  change(app, "material-pop", "1");
  const limited = check(app, ponds, { population: 1, mult: 2 });
  assert(
    limited.some((r) => r.conditional == null),
    "unavailable product quantity covered",
  );
  sort(app, 1);
  check(app, ponds, { population: 1, mult: 2, dir: 1 });
  // Another scenario or reload reads the saved sort/parameters; reactivating
  // the original instance restores the latest state without changing the model.
  const other = environment(fixture(profile).html, storage, {
    skipAutowidth: true,
    bubbleClicks: true,
    pageContext: { schemaVersion: 1, contentPacks: null },
  });
  cracker(other, true);
  other.route("ponds");
  check(other, ponds, { population: 1, mult: 2, dir: 1 });
  change(other, "material-pop", "0");
  cracker(other, false);
  sort(other, -1);
  const latest = check(other, ponds);
  cracker(app, false);
  app.route("ponds");
  assert.deepEqual(
    check(app, ponds).map((row) => row.key),
    latest.map((row) => row.key),
    "cached page restores numeric quantity sorting",
  );
  if (profile === "modded") {
    const partial = environment(fixture(profile, []).html, storage, {
      skipAutowidth: true,
      bubbleClicks: true,
      pageContext: { schemaVersion: 1, contentPacks: [] },
    });
    partial.route("ponds");
    check(partial, ponds, { packs: [] });
    sort(partial, 1);
    check(partial, ponds, { packs: [], dir: 1 });
    app.route("ponds");
    check(app, ponds, { dir: 1 });
  }
  assert.equal(JSON.stringify(ponds), before, "source rules are not mutated");
  const guide = payload[profile].pages.fish;
  assert(guide.includes("日均份数÷每日产出概率"), "sorting rule documented");
  summaries.push({
    profile,
    rows: descending.length,
    fixedQuantitiesDescending: fixed.map((r) => Number(r.label)),
    weightedRange: {
      key: mixed.key,
      display: mixed.label,
      conditional: mixed.conditional,
    },
    dailyCounterexample,
  });
}
const report = {
  status: "passed",
  input,
  scope:
    "Actual packaged pond controller and unchanged rules; independent conditional expectations; DOM contract only",
  summaries,
};
console.log(JSON.stringify(report));
console.log(
  "PASS pond numeric conditional-quantity sorting: fixed counts, " +
    "weighted ranges, random extra roe, global cracker, unavailable rows, " +
    "current cache/partial preferences and unchanged probability",
);
