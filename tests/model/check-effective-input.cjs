"use strict";
const assert = require("node:assert/strict");
const Input = require("../../web/pc/contracts/effective-input.js");
const Conditions = require("../../web/pc/contracts/global-conditions.js");
const Crops = require("../../web/pc/features/crops/content-model.js");
const Animals = require("../../web/pc/features/animals/content-model.js");
const Fish = require("../../web/pc/features/fish/content-model.js");
const Cooking = require("../../web/pc/features/cooking/content-model.js");
const create = (environment, contentPacks = null) =>
  Input.create({ environment, contentPacks });
const base = create("vanilla");
const complete = create("modded");
assert.deepEqual(base.contentPacks, []);
assert.deepEqual(complete.contentPacks, Input.packIds);
assert.equal(base.partial, false);
assert.equal(complete.partial, false);
assert(Object.isFrozen(complete));
assert(Object.isFrozen(complete.contentPacks));
for (const value of [
  null,
  [],
  {},
  "modded",
  { environment: "modded" },
  { environment: "modded", contentPacks: null, extra: true },
  { environment: "old", contentPacks: null },
  { environment: "vanilla", contentPacks: ["SVE"] },
]) {
  assert.throws(() => Input.create(value), /Effective input|Vanilla effective/);
}
for (const packs of [
  undefined,
  "SVE",
  {},
  ["V"],
  ["sve"],
  ["SVE", "SVE"],
  ["unknown"],
  ["OTHER"],
  [null],
  [undefined],
  Array(1),
  Object.assign(Array(2), { 0: "SVE" }),
]) {
  assert.throws(
    () => Input.create({ environment: "modded", contentPacks: packs }),
    /unique current content pack IDs/,
  );
}
for (const owner of [undefined, null, "", " SVE", "其他 Mod", "unknown", 0]) {
  assert.throws(
    () => complete.allows(owner),
    /Unknown effective content owner/,
  );
}
assert.equal(
  complete.allows("OTHER"),
  false,
  "Unselectable cooking source facts have an explicit current identity",
);
assert.throws(
  () => complete.requires(Array(1)),
  /Unknown effective content owner/,
);
assert.throws(() => complete.requires(null), /requires content pack IDs/);
const selection = Conditions.selectEvent(
  Conditions.selectEvent(
    Conditions.selectEvent(Conditions.defaults(), "susan", true),
    "rivera",
    true,
  ),
  "fish-1056732",
  true,
);
const original = JSON.stringify(selection);
let contexts = 0;
for (let mask = 0; mask < 1 << Input.packIds.length; mask++) {
  const selected = Input.packIds.filter((id, index) => mask & (1 << index));
  const context = create("modded", [...selected].reverse());
  const effective = context.conditions(selection);
  assert.deepEqual(
    context.contentPacks,
    selected,
    "Selection order is canonical without using labels",
  );
  assert(context.allows("V"));
  for (const pack of Input.packIds) {
    assert.equal(context.allows(pack), selected.includes(pack));
  }
  assert.equal(effective.events.susan, selected.includes("SVE"));
  assert.equal(effective.events.rivera, selected.includes("RSV"));
  assert.deepEqual(
    effective.events.fishingEvents,
    selected.includes("SVE") ? ["1056732"] : [],
  );
  contexts++;
}
assert.equal(base.conditions(selection).events.susan, false);
assert.equal(base.conditions(selection).events.rivera, false);
assert.equal(
  JSON.stringify(selection),
  original,
  "Environment applicability does not rewrite the saved selection",
);
const facts = { nativeId: "301", value: 60 };
const input = Input.define(base, facts, { sectionId: "native-section" });
assert.equal(Input.validate(input), input);
assert.equal(input.facts, facts);
assert(Object.isFrozen(input));
for (const invalid of [
  null,
  {},
  facts,
  { ...input, schemaVersion: 0 },
  { ...input, extra: true },
  { ...input, context: { ...base } },
  { ...input, facts: [] },
  { ...input, view: [] },
]) {
  assert.throws(
    () => Input.validate(invalid),
    /Current effective input required/,
  );
}
for (const args of [
  [base, [], {}],
  [base, {}, []],
  [{ ...base }, {}, {}],
]) {
  assert.throws(() => Input.define(...args), /current context, facts and view/);
}
for (const resolve of [
  () => Crops.resolve({ catalogue: { profile: "modded" } }, base),
  () => Animals.resolve({ profile: "modded" }, base),
  () =>
    Fish.resolve(
      {
        processing: { profile: "modded" },
        ponds: { snapshot: { profile: "modded" } },
        sites: { profile: "modded", sites: [] },
      },
      base,
    ),
  () => Cooking.resolve({ profile: "modded" }, base),
]) {
  assert.throws(resolve, /facts do not match the declared environment/);
}
assert.throws(
  () =>
    Fish.resolve(
      {
        processing: { profile: "vanilla" },
        ponds: { snapshot: { profile: "vanilla" } },
        sites: { profile: "modded", sites: [] },
      },
      base,
    ),
  /facts do not match the declared environment/,
);
console.log(
  "PASS effective input: " +
    contexts +
    (" current selections, explicit IDs, immutable context, exact " +
      "fields, sparse/unknown/duplicate rejection, uniform event " +
      "applicability and four domain environment bindings"),
);
