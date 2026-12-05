// Actual full seasonal records; stable identities and every visible source cell.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadFixtures,
  json,
  section,
  plain,
  records,
  recordIdentity,
  sameSet,
  unique,
} = require("../helpers/handbook-fixtures.cjs");
const {
  expandPriorityRouteRows,
} = require("../helpers/read-priority-records.cjs");
const { payload, input } = loadFixtures();
const seasons = ["spring", "summer", "fall", "winter"];
const all = [...seasons, "all"];
function routeUnion(page) {
  const expanded = expandPriorityRouteRows(page);
  const data = {};
  for (const season of all) {
    data[season] = records(
      section(expanded, "priority-" + season),
      expanded,
    ).map(recordIdentity);
    assert(data[season].length, "Nonempty seasonal routes");
  }
  unique(data.all, "All-season routes must be unique");
  sameSet(
    data.all,
    seasons.flatMap((season) => data[season]),
    "All-season route union",
  );
  return Object.fromEntries(all.map((season) => [season, data[season].length]));
}
function replaceJSON(page, id, value) {
  const expression = new RegExp(
    '(<script\\b[^>]*id="' + id + '"[^>]*>)[\\s\\S]*?(<\\/script>)',
  );
  assert(expression.test(page), "Known JSON fixture " + id);
  return page.replace(
    expression,
    (_, start, end) =>
      start + JSON.stringify(value).replaceAll("<", "\\u003c") + end,
  );
}
function mutationChecks(page) {
  const index = json(page, "priority-route-index");
  const rows = json(page, "priority-route-priority-all");
  assert(rows.length > 1);
  const variant = (nextRows, nextIndex) =>
    replaceJSON(
      replaceJSON(page, "priority-route-priority-all", nextRows),
      "priority-route-index",
      { ...index, "priority-all": nextIndex },
    );
  assert.throws(
    () => routeUnion(variant(rows.slice(1), index["priority-all"].slice(1))),
    /All-season route union/,
  );
  assert.throws(
    () =>
      routeUnion(
        variant(
          [...rows, rows[0]],
          [...index["priority-all"], index["priority-all"][0]],
        ),
      ),
    /must be unique/,
  );
  let empty = page;
  for (const season of all) {
    empty = replaceJSON(empty, "priority-route-priority-" + season, []);
  }
  empty = replaceJSON(
    empty,
    "priority-route-index",
    Object.fromEntries(all.map((season) => ["priority-" + season, []])),
  );
  assert.throws(() => routeUnion(empty), /Nonempty seasonal routes/);
}
function tablePlans(sectionHTML, role) {
  const table = [
    ...sectionHTML.matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/g),
  ].find((match) =>
    match[1].includes('data-planting-table-role="' + role + '"'),
  );
  assert(table, "Explicit table role " + role);
  const invariantIds =
    role === "seasonal" ? ["growth", "yield", "acquisition"] : ["acquisition"];
  return [...table[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]
    .filter((match) => match[1].includes("<td"))
    .map((match) => {
      const seed = match[0].match(/\bdata-plant-id="([^"]+)"/)?.[1];
      assert(seed, "Stable seed identity");
      const cells = new Map(
        [...match[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)].map((cell) => {
          const id = cell[1].match(/\bdata-column-id="([^"]+)"/)?.[1];
          assert(id, "Explicit semantic cell ID");
          return [id, plain(cell[2])];
        }),
      );
      // Harvests, seed expenditure and profit depend on the queried season and
      // planting mode. Only game facts are invariant across seasonal projections.
      return [
        seed,
        invariantIds.map((id) => {
          assert(cells.has(id), "Required invariant column " + id);
          return [id, cells.get(id)];
        }),
      ];
    });
}
const profiles = {};
for (const [name, profile] of Object.entries(payload)) {
  const counts = {};
  for (const role of ["seasonal", "comparison"]) {
    const actual = tablePlans(
      section(profile.pages.planting, "season-all"),
      role,
    );
    const expected = new Map();
    unique(
      actual.map((row) => row[0]),
      role + " all seed IDs",
    );
    for (const season of seasons) {
      for (const [seed, cells] of tablePlans(
        section(profile.pages.planting, "season-" + season),
        role,
      )) {
        if (expected.has(seed)) {
          assert.deepEqual(
            cells,
            expected.get(seed),
            "Same native seed has invariant game facts",
          );
        }
        expected.set(seed, cells);
      }
    }
    assert.deepEqual(
      actual.sort(),
      [...expected].sort(),
      role + " full stable-ID union and invariant game facts",
    );
    counts[role] = actual.length;
  }
  counts.routes = routeUnion(profile.pages.processing);
  mutationChecks(profile.pages.processing);
  profiles[name] = counts;
}
const output = path.resolve(
  process.env.GUIDE_CHECK_OUTPUT ||
    path.join(__dirname, "../../.build/pc/validation"),
  "page-unions-validation.json",
);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(
  output,
  JSON.stringify(
    {
      status: "passed",
      input,
      profiles,
      negativeCases: 9,
      scope:
        "Complete actual records; no source overlay or browser layout claims",
    },
    null,
    2,
  ),
);
console.log(
  "PASS complete two-profile native-ID crop/processing unions, invariant " +
    "facts and nine coherent missing/duplicate/empty negatives",
);
