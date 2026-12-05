/* Pure numerical evidence contracts; no source text parsing or browser state. */
"use strict";
const assert = require("node:assert/strict");
const P = require("../../web/pc/features/combat/probability.js");
const facts = (kind, extra = {}) => ({
  kind,
  scopeId: "fixture:native-rule",
  noteText: "仅说明，不参与数学",
  sourceRefs: ["fixture:numeric-evidence"],
  ...extra,
});
const profile = (scopeId, monsterIds, factors) => ({
  scopeId,
  monsterIds,
  factors,
  noteText: "明确条件",
});
const close = (actual, wanted) =>
  assert(Math.abs(actual - wanted) < 1e-12, actual + " != " + wanted);
const pool = facts("weighted-pool", {
  pool: [
    { monsterId: "native:A", weight: 1 },
    { monsterId: "native:A", weight: 1 },
    { monsterId: "native:B", weight: 2 },
  ],
});
close(P.spawn(pool, "native:A").probability, 0.5);
close(P.spawn(pool, "native:B").probability, 0.5);
close(P.spawn(pool, "translated display label").probability, 0);
assert.equal(P.spawn(pool, "native:A").totalWeight, 4);
const original = JSON.stringify(pool);
pool.noteText = "此文字故意写99%，不能变成数值输入";
close(P.spawn(pool, "native:A").probability, 0.5);
pool.noteText = "仅说明，不参与数学";
assert.equal(
  JSON.stringify(pool),
  original,
  "The numerical domain does not mutate its evidence",
);
const branches = facts("chance-profiles", {
  profiles: [
    profile("native:floor-one", ["native:A"], [0.1]),
    profile("native:later-floor", ["native:A", "native:B"], [0.1, 0.5]),
  ],
});
const values = P.spawn(branches, "native:A");
assert.equal(values.probability, null);
assert.equal(values.profiles.length, 2);
close(values.profiles[0].probability, 0.1);
close(values.profiles[1].probability, 0.05);
assert.equal(P.spawn(branches, "native:B").profiles.length, 1);
assert.equal(
  P.spawn(branches, "native:other").profiles.length,
  0,
  "Different conditional branches are never summed into one encounter rate",
);
const sentry = facts("chance-profiles", {
  profiles: [
    {
      scopeId: "native:volcano-container",
      monsterIds: ["Dwarvish Sentry"],
      noteText: "非固定特殊桶",
      ruleKind: "volcano-container-sentry",
      primaryChance: 0.75,
      lootChance: 0.8,
      outcomeCount: 7,
      fallbackLootChance: 0.4,
    },
  ],
});
close(
  P.spawn(sentry, "Dwarvish Sentry").profiles[0].probability,
  (0.75 * 0.8) / 7 + (1 - 0.75) * (1 - 0.4),
);
assert.equal(P.spawn(facts("not-fixed"), "native:A").probability, null);
for (const bad of [
  facts("weighted-pool", { pool: [] }),
  facts("weighted-pool", { pool: [{ monsterId: "native:A", weight: 0 }] }),
  facts("weighted-pool", { pool: [{ monsterId: "native:A", weight: -1 }] }),
  facts("weighted-pool", {
    pool: [{ monsterId: "native:A", weight: Infinity }],
  }),
  facts("chance-profiles", {
    profiles: [profile("native:bad", ["native:A"], ["50%"])],
  }),
  facts("chance-profiles", {
    profiles: [profile("native:bad", ["native:A"], [1.1])],
  }),
  facts("chance-profiles", {
    profiles: [{ ...sentry.profiles[0], outcomeCount: 0 }],
  }),
  { ...pool, scopeId: "" },
  { ...pool, sourceRefs: [] },
]) {
  assert.throws(() => P.validateSpawnFacts(bad));
}
const roll = (probability, extra = {}) => ({
  itemId: "(O)766",
  quantity: 1,
  minQuantity: null,
  maxQuantity: null,
  probability,
  probabilityKind: "independent-roll",
  player: {
    independenceGroupId: "native:base-drop",
    configuredOutcomeId: null,
    configuredQuantity: null,
  },
  ...extra,
});
const rolls = [roll(0.75), roll(0.05)];
const before = JSON.stringify(rolls);
const summaries = P.independentRewards(rolls);
assert.equal(summaries.length, 1);
close(summaries[0].probabilityAtLeastOne, 0.7625);
assert.equal(summaries[0].maxQuantity, 2);
assert.equal(summaries[0].rollCount, 2);
assert.equal(JSON.stringify(rolls), before);
const separate = P.independentRewards([
  roll(0.75),
  roll(0.05, { player: { independenceGroupId: "native:other-branch" } }),
]);
assert.equal(
  separate.length,
  2,
  "Different branch scopes do not gain a combined probability",
);
close(separate[0].probabilityAtLeastOne, 0.75);
close(separate[1].probabilityAtLeastOne, 0.05);
assert.equal(
  P.independentRewards([roll(0.75), roll(0.05, { itemId: "(O)153" })]).length,
  2,
  "Different native item identities remain separate",
);
assert.deepEqual(
  P.independentRewards([
    roll(1, {
      probabilityKind: "configured-loot-entry",
      player: {
        independenceGroupId: null,
        configuredOutcomeId: "native:mutually-exclusive-variant",
        configuredQuantity: 2,
      },
    }),
  ]),
  [],
  "A configured candidate is not a global independent 100% drop",
);
const unknown = P.independentRewards([
  roll(0.75, { quantity: null, minQuantity: null, maxQuantity: null }),
])[0];
assert.equal(unknown.probabilityAtLeastOne, null);
assert.equal(
  unknown.maxQuantity,
  null,
  "Unknown quantity is never silently filled with one",
);
assert.throws(
  () =>
    P.independentRewards([roll(0.2, { probabilityKind: "conditional-rule" })]),
  /independent/,
);
assert.throws(() => P.independentRewards([roll(NaN)]));
assert.throws(() => P.independentRewards([roll(0.2, { quantity: -1 })]));
console.log(
  "PASS combat probability: complete native pools, duplicate candidates, " +
    "independent scope, explicit conditional factors, volcano branch " +
    "formula, unknown facts and same-item independent reward bounds.",
);
