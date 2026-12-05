/* Current forging query policy: complete native scope, neutral retired filters. */
"use strict";
const assert = require("node:assert/strict");
const { catalogue } = require("../helpers/combat-fixture.cjs");
const D = require("../../web/pc/features/combat/definitions.js");
const S = require("../../web/pc/features/combat/state.js");
const Storage = require("../../web/pc/features/combat/storage.js");
const App = require("../../web/pc/features/combat/application.js");
const Content = require("../../web/pc/features/combat/content-model.js");
const Input = require("../../web/pc/contracts/effective-input.js");
const data = catalogue();
const operation = data.operations[0];
operation.primaryView = "forge";
operation.workshopKind = null;
operation.inputGroups = [];
const base = S.defaults(data);
assert.equal(base.schemaVersion, 11);
assert.deepEqual(D.forgingSourceIds(data, "forge"), [operation.pack]);
assert.equal(D.forgingFilterPolicy(data, "forge").sources, false);
const hidden = S.patch(data, base, {
  groups: {
    "forging:forge": {
      sources: [],
      targetKind: "melee",
      locationId: data.locations[0].id,
    },
    "forging:workshop": {
      effect: "fixture:retired-effect",
      sources: ["V"],
      targetKind: "shields",
    },
  },
});
assert.deepEqual(hidden.groups["forging:forge"].sources, [operation.pack]);
assert.equal(hidden.groups["forging:forge"].targetKind, "all");
assert.equal(hidden.groups["forging:forge"].locationId, "all");
assert(!Object.hasOwn(hidden.groups["forging:workshop"], "effect"));
assert.equal(hidden.groups["forging:workshop"].targetKind, "all");
assert.deepEqual(
  S.normalize(data, { ...hidden, schemaVersion: 10 }),
  base,
  "Previous preferences do not enter the current contract",
);
const multi = structuredClone(data);
const copy = structuredClone(operation);
copy.id = "fixture:forge:second-source";
copy.pack = "SVE";
copy.requires = [];
copy.results = copy.results.map((row, i) => ({
  ...row,
  id: "fixture:forge:second-result:" + i,
}));
multi.operations.push(copy);
const preferences = S.defaults(multi);
const policy = D.forgingFilterPolicy(multi, "forge");
assert.equal(policy.sources, true);
assert.deepEqual(
  D.forgingSourceIds(multi, "forge"),
  multi.sources
    .filter((row) => [operation.pack, "SVE"].includes(row.id))
    .map((row) => row.id),
);
const empty = S.patch(multi, preferences, {
  groups: { "forging:forge": { sources: [] } },
});
assert.deepEqual(
  empty.groups["forging:forge"].sources,
  [],
  "An intentional empty choice remains legal when the control is available",
);
const choose = S.patch(multi, preferences, {
  groups: {
    "forging:forge": {
      sources: ["SVE"],
      search: "not a matching display name",
    },
  },
});
const app = App.create({
  input: Content.resolve(
    multi,
    Input.create({ environment: "modded", contentPacks: null }),
  ),
});
assert.deepEqual(
  app
    .choices({ role: "forging", category: "forge", preferences: choose })
    .sources.map((row) => row.id),
  D.forgingSourceIds(multi, "forge"),
  "Local query does not shrink its own legal source directory",
);
assert.deepEqual(
  app.choices({ role: "forging", category: "forge", preferences: choose })
    .filterPolicy,
  policy,
);
assert.equal(
  app.query({ role: "forging", category: "forge", preferences: empty }).rows
    .length,
  0,
);
const workshopChoices = app.choices({
  role: "forging",
  category: "workshop",
  preferences,
});
assert.deepEqual(workshopChoices.effects, []);
assert.deepEqual(workshopChoices.targetKinds, []);
assert.deepEqual(workshopChoices.filterPolicy, {
  sources: false,
  effect: false,
  targetKind: false,
});
app.dispose();
const projected = App.create({
  input: Content.resolve(
    multi,
    Input.create({ environment: "modded", contentPacks: ["SNS"] }),
  ),
});
assert.deepEqual(
  projected
    .choices({ role: "forging", category: "forge", preferences: choose })
    .sources.map((row) => row.id),
  D.forgingSourceIds(multi, "forge"),
  "Partial content visibility does not erase current-profile legal choices",
);
projected.dispose();
const renamed = structuredClone(multi);
for (const row of renamed.sources) {
  row.name = "同一显示名";
}
for (const row of renamed.operations) {
  row.name = "同一显示名";
}
assert.deepEqual(
  D.forgingSourceIds(renamed, "forge"),
  D.forgingSourceIds(multi, "forge"),
);
assert.deepEqual(D.forgingFilterPolicy(renamed, "forge"), policy);
const memory = new Map([
  [
    "stardew-guide-combat-v10:modded",
    JSON.stringify({ ...base, schemaVersion: 10, role: "forging" }),
  ],
]);
const reads = [];
const store = Storage.create({
  data,
  state: S,
  storage: {
    getItem(key) {
      reads.push(key);
      return memory.get(key);
    },
    setItem(key, value) {
      memory.set(key, value);
    },
  },
});
assert.equal(store.key, "stardew-guide-combat-v11:modded");
assert.deepEqual(store.read(), base);
assert.deepEqual(reads, [store.key]);
assert(store.write(hidden));
assert.deepEqual(store.read(), hidden);
console.log(
  "forging filter scope, neutral state, native identities and current persistence passed",
);
