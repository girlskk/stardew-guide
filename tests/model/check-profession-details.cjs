"use strict";
const assert = require("node:assert/strict");
const C = require("../../web/pc/contracts/global-conditions.js");
const D = require("../../web/pc/features/items/descriptor.js");
const M = require("../../web/pc/features/professions/model.js");
const Model = require("../../web/pc/features/items/model.js");
const before = JSON.stringify({
  skills: C.skills,
  effects: C.professionEffects,
  selection: C.defaults(),
});
const app = M.create({
  skills: C.skills,
  effects: C.professionEffects,
  sourceLabel: "原版",
});
assert.equal(app.entries().length, 30);
for (let id = 0; id < 30; id++) {
  const reference = { kind: "profession", id: String(id) };
  const description = app.describe(reference);
  const facet = app.entityFacet(reference);
  D.validate(description);
  Model.facet(facet, reference.id);
  assert.equal(description.status, "ready");
  assert.equal(description.item.description, C.professionEffects[id]);
  assert.equal(description.acquisition.semantic, "learn");
  assert(description.brief.length <= 160);
  assert(facet.sections.flatMap((section) => section.links || []).length === 5);
}
const artisan = app.describe({ kind: "profession", id: "4" });
assert(artisan.acquisition.summary.includes("10"));
assert(artisan.acquisition.summary.includes("农耕人"));
assert.equal(
  app.describe({ kind: "profession", id: "30" }).status,
  "unavailable",
);
for (const extra of [
  { quality: 0 },
  { preserve: null },
  { variantId: "native" },
]) {
  assert.throws(() => app.describe({ kind: "profession", id: "0", ...extra }));
}
const entries = app.entries();
entries[0].name = "修改";
assert.notEqual(app.entries()[0].name, "修改");
assert.equal(
  JSON.stringify({
    skills: C.skills,
    effects: C.professionEffects,
    selection: C.defaults(),
  }),
  before,
);
console.log(
  JSON.stringify({
    status: "passed",
    professions: 30,
    scope:
      "All native profession branches, exact current effects, immutable " +
      "source and selection, strict references and authoritative descriptions",
  }),
);
