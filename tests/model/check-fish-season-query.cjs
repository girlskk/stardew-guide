// Independent canonical examples for capture-season selection, not pond income.
"use strict";
const assert = require("node:assert/strict");
const Query = require("../../web/pc/features/fish/season-query.js");
const habitat = (seasons, contentPack = "V", magic = false) => ({
  seasons,
  contentPack,
  magic,
});
const records = [
  { id: "151", habitats: [habitat(["winter"])] },
  { id: "145", habitats: [habitat(["summer", "spring"]), habitat(["spring"])] },
  { id: "136", habitats: [habitat(["winter", "fall", "summer", "spring"])] },
  {
    id: "698",
    habitats: [
      habitat(["summer", "winter"]),
      habitat(["spring", "fall"], "ES"),
      habitat(["spring"], "V", true),
    ],
  },
  { id: "unmarked", habitats: [] },
  {
    id: "magic-only",
    habitats: [habitat(["spring", "summer", "fall", "winter"], "V", true)],
  },
];
const before = JSON.stringify(records);
const index = Query.createIndex(records, ["V", "ES"]);
assert.deepEqual(Query.seasonsFor(index, "151"), ["winter"]);
assert.deepEqual(Query.seasonsFor(index, "145"), ["spring", "summer"]);
assert.deepEqual(Query.seasonsFor(index, "136"), [
  "spring",
  "summer",
  "fall",
  "winter",
]);
assert.deepEqual(Query.seasonsFor(index, "698"), [
  "spring",
  "summer",
  "fall",
  "winter",
]);
assert.deepEqual(Query.seasonsFor(index, "unmarked"), []);
assert.deepEqual(Query.seasonsFor(index, "magic-only"), []);
for (const season of Query.seasons) {
  assert(Query.matches(Query.seasonsFor(index, "136"), season));
}
assert(Query.matches([], "all"));
assert(!Query.matches([], "winter"));
assert(!Query.matches(Query.seasonsFor(index, "151"), "spring"));
const baseOnly = Query.createIndex(records, ["V"]);
assert.deepEqual(
  Query.seasonsFor(baseOnly, "698"),
  ["summer", "winter"],
  "Disabled habitat source cannot extend the capture season",
);
assert(
  !Query.matches(Query.seasonsFor(baseOnly, "698"), "spring"),
  "Magic bait does not extend ordinary capture seasons",
);
assert.equal(JSON.stringify(records), before, "No mutation of source habitats");
assert(Object.isFrozen(Query.seasonsFor(index, "145")));
for (const value of [null, "autumn", "Spring", "", 42, {}, undefined]) {
  assert.equal(Query.normalize(value), "all");
}
for (const value of Query.selections) {
  assert.equal(Query.normalize(value), value);
}
assert.throws(
  () => Query.createIndex([...records, records[0]], ["V"]),
  /duplicate.*151/,
);
assert.throws(() => Query.seasonsFor(index, "missing"), /Missing.*missing/);
assert.throws(
  () =>
    Query.createIndex([{ id: "bad", habitats: [habitat(["autumn"])] }], ["V"]),
  /habitat.*bad/,
);
assert.throws(
  () =>
    Query.createIndex(
      [{ id: "bad", habitats: [{ seasons: ["spring"], contentPack: "V" }] }],
      ["V"],
    ),
  /habitat.*bad/,
);
assert.throws(
  () => Query.createIndex([{ id: "bad" }], ["V"]),
  /fish season ID/,
);
assert.throws(() => Query.createIndex(records, [null]), /input/);
assert.throws(() => Query.matches([], "autumn"), /selection/);
assert.throws(() => Query.matches(["all"], "all"), /selection/);
console.log(
  "PASS fish capture-season query: stable IDs, canonical union, four " +
    "seasons, unknown seasons, explicit partial content, magic exclusion, " +
    "strict current input and no mutation",
);
