"use strict";
const assert = require("node:assert/strict");
const D = require("../../web/pc/features/items/descriptor.js");
const Directory = require("../../web/pc/features/items/directory.js");
const { description: make } = require("../helpers/catalogue-fixtures.cjs");
const copy = (value) => structuredClone(value);
const claim = make("(O)1", {
  methods: ["purchase"],
  target: { id: "(O)1", quality: 0, preserve: null },
});
const other = make("(O)1", {
  owner: "animals",
  target: { preserve: null, quality: 0, id: "(O)1" },
  methods: ["animal"],
});
const before = JSON.stringify([claim, other]);
const merged = Directory.combine([claim, other]);
assert.equal(merged.length, 1);
assert.deepEqual(merged[0].nativeReference, { kind: "item", id: "(O)1" });
assert.deepEqual(merged[0].detailReference, {
  id: "(O)1",
  quality: 0,
  preserve: null,
});
assert.deepEqual(merged[0].acquisition.methodIds, ["animal", "purchase"]);
assert.equal(JSON.stringify([claim, other]), before);
assert.deepEqual(
  Directory.combine([other, claim]),
  merged,
  "Owner enumeration order never chooses a different native row",
);
const reordered = copy(other);
reordered.nativeReference = { id: "(O)1", kind: "item" };
assert.deepEqual(
  Directory.combine([claim, reordered]),
  merged,
  "Native identity uses explicit kind/id, not property insertion order",
);
assert.throws(
  () => Directory.combine([claim, claim]),
  /Duplicate directory owner/,
);
assert.throws(
  () =>
    Directory.combine([
      claim,
      make("(O)1", { owner: "animals", source: "AM" }),
    ]),
  /content|ownership|pack|Conflicting/i,
);
for (const target of [
  { id: "(O)1", quality: 2, preserve: null },
  { id: "(O)1", quality: 0, preserve: "(O)2" },
]) {
  assert.throws(
    () =>
      Directory.combine([claim, make("(O)1", { owner: "animals", target })]),
    /detail|target|reference|Conflicting/i,
  );
}
assert.throws(() => Directory.combine([D.unavailable()]), /ready/);
assert.throws(
  () =>
    Directory.combine([
      make("seed", {
        kind: "plant",
        roles: ["plant"],
        target: { id: "(O)seed" },
      }),
    ]),
  /linked/,
);
assert.throws(
  () => Directory.combine([make("(O)2", { target: null })]),
  /real common detail target/,
);
const distinct = Directory.combine([
  make("(O)2"),
  make("(O)1"),
  make("native-monster", {
    owner: "combat",
    kind: "combat-monster",
    roles: ["monster"],
  }),
]);
assert.equal(
  distinct.length,
  3,
  "Identical names never merge different native IDs or kinds",
);
assert.deepEqual(
  distinct.map((value) =>
    JSON.stringify([value.nativeReference.kind, value.nativeReference.id]),
  ),
  [
    ...distinct.map((value) =>
      JSON.stringify([value.nativeReference.kind, value.nativeReference.id]),
    ),
  ].sort(),
);
let calls = [];
const listed = D.enumerate(
  [
    { kind: "item", id: "(O)1" },
    { id: "(O)1", kind: "item" },
    { kind: "item", id: "(O)2" },
  ],
  (ref) => {
    calls.push(ref);
    return ref.id === "(O)2" ? D.unavailable() : claim;
  },
);
assert.equal(listed.length, 1);
assert.equal(
  calls.length,
  2,
  "The public enumerator deduplicates native references before describe",
);
assert.throws(
  () => D.enumerate([{ kind: "item", id: "(O)2" }], () => claim),
  /identity|match/i,
);
console.log(
  "PASS directory native identity, owner claims, stable order, exact " +
    "detail targets, property order, linked facts and enumerator failures.",
);
