"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  normalizeProfessions,
  selectProfession,
  skills,
} = require("../../web/core/domains/professions/catalogue.ts");

test("native profession catalogue covers the five skills and all thirty game IDs", () => {
  assert.deepEqual(
    Object.fromEntries(skills.map((skill) => [skill.id, skill.nativeSkillId])),
    { farming: 0, foraging: 2, fishing: 1, mining: 3, combat: 4 },
  );
  const ids = skills.flatMap((skill) =>
    skill.branches.flatMap((branch) => [
      branch.id,
      ...branch.children.map(([id]) => id),
    ]),
  );
  assert.equal(new Set(ids).size, 30);
  assert.deepEqual(
    ids.map(Number).sort((a, b) => a - b),
    Array.from({ length: 30 }, (_, id) => id),
  );
  assert(skills.every((skill) => Object.isFrozen(skill.branches)));
});

test("profession inputs reject cross-skill, orphaned and non-string identities", () => {
  const value = normalizeProfessions({
    farming: { level5: "6", level10: "8" },
    foraging: { level5: null, level10: "16" },
    fishing: { level5: 6, level10: 8 },
    mining: { level5: "18", level10: "23" },
    combat: { level5: "25", level10: "29" },
  });
  for (const id of ["farming", "foraging", "fishing"]) {
    assert.deepEqual(value[id], { level5: null, level10: null });
  }
  assert.deepEqual(value.mining, { level5: "18", level10: null });
  assert.deepEqual(value.combat, { level5: "25", level10: "29" });
  for (const input of [null, [], false, "职业"]) {
    assert.deepEqual(normalizeProfessions(input), normalizeProfessions({}));
  }
});

test("profession parent changes clear only incompatible children without mutating input", () => {
  const initial = normalizeProfessions({
    farming: { level5: "1", level10: "4" },
    fishing: { level5: "6", level10: "8" },
  });
  const before = JSON.stringify(initial);
  const switched = selectProfession(initial, "farming", 5, "0");
  assert.deepEqual(switched.farming, { level5: "0", level10: null });
  assert.deepEqual(switched.fishing, { level5: "6", level10: "8" });
  const child = selectProfession(switched, "farming", 10, "2");
  assert.deepEqual(child.farming, { level5: "0", level10: "2" });
  assert.deepEqual(selectProfession(child, "farming", 5, null).farming, {
    level5: null,
    level10: null,
  });
  assert.deepEqual(selectProfession(initial, "farming", 10, "2").farming, {
    level5: "1",
    level10: null,
  });
  assert.equal(JSON.stringify(initial), before);
});
