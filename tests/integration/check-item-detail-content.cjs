// Required content is checked separately from the ability to open a detail.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { modules } = require("../../tools/checks/entity_descriptions.cjs");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((all, value, index, values) => {
    if (value.startsWith("--")) {
      all.push([value.slice(2), values[index + 1]]);
    }
    return all;
  }, []),
);
for (const key of ["candidate", "build-root", "output"]) {
  assert(args[key], "--" + key + " required");
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const book = readHandbook(candidate);
const report = {
  schemaVersion: 1,
  purpose: "current-entity-detail-content",
  artifact: { path: candidate, bytes: fs.statSync(candidate).size },
  buildRoot: build,
  scope:
    "Current collected entities; minimum own content is distinct from " +
    "metadata readiness, acquisition completeness and whole-game coverage.",
  profiles: {},
  errors: [],
};
function inspect(profile) {
  const read = (name) =>
    JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work", name + ".json"),
        "utf8",
      ),
    );
  const bundle = read("profile-bundle");
  for (const kind of [
    "planting",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ]) {
    assert.equal(
      book.profiles[profile].pages[kind],
      bundle.pages[kind],
      "Real complete page " + profile + "/" + kind,
    );
  }
  const current = modules(bundle);
  const load = (id) => current.load("web/pc/" + id);
  const cooking = read("cooking-data");
  const combat = read("combat-data");
  const fish = read("fish-prices");
  const devices = JSON.parse(
    bundle.assemblies.processing.inputs["data:processing-equipment-data"].text,
  );
  assert.deepEqual(Object.keys(devices).sort(), ["devices", "profile"]);
  load("contracts/cooking.js").validate(cooking);
  const own = new Map(
    cooking.itemFacts.items.map((value) => [value.id, value]),
  );
  const groups = [];
  for (const [category, id] of [
    [-21, "bait"],
    [-22, "tackle"],
    [-19, "fertilizer"],
    [-102, "ability-book"],
  ]) {
    const items = cooking.ingredientItems.filter(
      (value) => value.nativeCategory === category,
    );
    const missing = items
      .filter((value) => !own.get(value.id)?.effects.length)
      .map((value) => value.id);
    assert(items.length > 0, id + " current population");
    groups.push({
      id,
      nativeCategory: category,
      count: items.length,
      missingOwnMechanisms: missing,
    });
    assert.deepEqual(
      missing,
      [],
      profile + "/" + id + " own effect, application or restriction required",
    );
  }
  const questItems = cooking.ingredientItems.filter(
    (value) => value.nativeType === "Quest",
  );
  const missingQuestUses = questItems
    .filter((value) => !own.get(value.id)?.effects.length)
    .map((value) => value.id);
  assert.deepEqual(
    missingQuestUses,
    [],
    "Every current special/quest native definition has an evidenced own use or recipient restriction",
  );
  groups.push({
    id: "special-quest-item",
    count: questItems.length,
    missingOwnMechanisms: missingQuestUses,
  });
  for (const id of [
    "(O)908",
    "(O)645",
    "(O)288",
    "(O)688",
    "(O)872",
    "(O)388",
    "(O)390",
    "(O)382",
    "(O)74",
  ]) {
    assert(own.has(id), "Known native own record " + id);
  }
  const magic = own.get("(O)908");
  const recipe = magic.crafting.find(
    (value) => value.nativeRecipeId === "Magic Bait",
  );
  assert(recipe);
  assert.equal(recipe.outputCount, 5);
  assert.deepEqual(
    recipe.ingredients
      .flatMap((value) => value.itemIds.map((id) => [id, value.count]))
      .sort(),
    [
      ["(O)684", 3],
      ["(O)909", 1],
    ],
  );
  assert(
    !recipe.learning.some((value) => /初始/.test(value.label)),
    "Native null is not initial knowledge",
  );
  assert(
    magic.shops.some(
      (value) =>
        !value.isRecipe &&
        value.tradeItemId === "(O)858" &&
        value.tradeItemCount === 5 &&
        value.minCount === 20,
    ),
  );
  const rod = fish.filter((value) => value.catchProfile?.methodId === "rod");
  const missingCatch = rod
    .filter(
      (value) =>
        value.catchProfile.difficulty === null ||
        value.catchProfile.motionId === null ||
        value.catchProfile.minLengthInches === null ||
        value.catchProfile.maxLengthInches === null,
    )
    .map((value) => value.id);
  assert(rod.length);
  assert.deepEqual(
    missingCatch,
    [],
    "Rod fish have native difficulty, movement and size parameters",
  );
  const missingOperation = devices.devices
    .filter((value) => !value.operation?.facts.length)
    .map((value) => value.id);
  assert.deepEqual(
    missingOperation,
    [],
    "Every current device has own concise operation",
  );
  const missingBehavior = combat.monsters
    .filter((value) => !value.behaviorRules.length)
    .map((value) => value.id);
  assert.deepEqual(
    [...missingBehavior].sort(),
    (profile === "vanilla"
      ? ["Shadow Brute", "Metal Head"]
      : ["Shadow Brute", "Metal Head", "Stygium Head"]
    ).sort(),
    "Only audited classes without special behavior omit a dedicated rule; base attributes remain present",
  );
  for (const skill of combat.skills) {
    assert.equal(skill.experienceCurve.length, 10);
    assert(
      skill.experienceCurve.every(
        (value, index) =>
          Number.isSafeInteger(value) &&
          value > 0 &&
          (!index || value > skill.experienceCurve[index - 1]),
      ),
    );
  }
  for (const id of [
    "(BC)165",
    "(BC)272",
    "(M)CursedMannequinFemale",
    "(M)CursedMannequinMale",
  ]) {
    assert(
      combat.items.find((value) => value.id === id)?.placementEffect?.sourceRefs
        .length,
      "Own placement effect " + id,
    );
  }
  const scene = cooking.itemFacts.items.filter((value) => value.scene);
  const unassessedScene = scene
    .filter((value) => value.scene.appearance.coverage !== "known")
    .map((value) => value.id);
  return {
    minimumContentGroups: groups,
    magicBait: {
      outputCount: recipe.outputCount,
      learning: recipe.learning.map((value) => value.label),
      nonRecipeTrade: { currency: "(O)858", cost: 5, count: 20 },
    },
    ownObjectRecords: own.size,
    rodFish: rod.length,
    devices: devices.devices.length,
    monsters: combat.monsters.length,
    monstersWithoutDedicatedSpecialRules: missingBehavior,
    skills: combat.skills.length,
    sceneObjects: {
      count: scene.length,
      appearanceNotAssessed: unassessedScene,
    },
    noCompatibilityInputs: true,
  };
}
try {
  for (const profile of ["vanilla", "modded"]) {
    report.profiles[profile] = inspect(profile);
  }
  report.passed = true;
} catch (error) {
  report.errors.push(error.stack);
  report.passed = false;
}
report.finishedAt = new Date().toISOString();
fs.mkdirSync(path.dirname(path.resolve(args.output)), { recursive: true });
fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + "\n");
console.log(
  JSON.stringify({
    passed: report.passed,
    profiles: report.profiles,
    errors: report.errors,
    output: args.output,
  }),
);
if (!report.passed) {
  process.exitCode = 1;
}
