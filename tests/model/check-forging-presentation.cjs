/* Native-identity checks for forging query policy and candidate presentation. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Model = require("../../web/pc/features/combat/model.js");
const Definitions = require("../../web/pc/features/combat/definitions.js");
const args = process.argv.slice(2);
assert.equal(args.length, 2, "Use --build-root <accepted-or-candidate-build>");
assert.equal(args[0], "--build-root");
const root = path.resolve(args[1]);
const defaults = {
  forge: ["name", "results", "inputs", "stage", "retention"],
  enchant: ["name", "effects", "targets", "method", "conditions"],
  rings: ["name", "results", "inputs", "retention"],
  reforge: ["name", "reforgeStatus", "reforgeChanges", "results"],
};
const expectedPolicy = {
  vanilla: {
    forge: [false, true, false],
    enchant: [false, true, true],
    rings: [false, false, false],
    reforge: [false, true, false],
    workshop: [false, false, false],
  },
  modded: {
    forge: [false, true, false],
    enchant: [false, true, true],
    rings: [true, false, false],
    reforge: [true, true, false],
    workshop: [false, false, false],
  },
};
let categoryChecks = 0;
let candidateChecks = 0;
for (const profile of ["vanilla", "modded"]) {
  const data = JSON.parse(
    fs.readFileSync(
      path.join(root, profile, "work", "combat-data.json"),
      "utf8",
    ),
  );
  const before = JSON.stringify(data);
  for (const category of Definitions.forging) {
    const id = category.id;
    const policy = Definitions.forgingFilterPolicy(data, id);
    assert.deepEqual(
      [policy.sources, policy.effect, policy.targetKind],
      expectedPolicy[profile][id],
    );
    const translated = structuredClone(data);
    for (const item of translated.items) {
      item.name = "translated " + item.id;
    }
    for (const source of translated.sources) {
      source.name = "translated " + source.id;
    }
    assert.deepEqual(
      Definitions.forgingFilterPolicy(translated, id),
      policy,
      "Presentation labels cannot determine query availability",
    );
    assert.deepEqual(
      Definitions.forgingSourceIds(translated, id),
      Definitions.forgingSourceIds(data, id),
    );
    if (defaults[id]) {
      assert.deepEqual(
        Definitions.columns("forging:" + id)
          .filter((column) => column.defaultVisible)
          .map((column) => column.id),
        defaults[id],
      );
    }
    if (["forge", "enchant", "rings"].includes(id)) {
      assert(
        !Definitions.columns("forging:" + id).some(
          (column) => column.id === "costs",
        ),
        "No empty generic expense column",
      );
    }
    const overview = Model.forgingOverview(data, id);
    const operations = data.operations.filter(
      (operation) => operation.primaryView === id,
    );
    assert.equal(overview.category, id);
    if (operations.length && id !== "workshop") {
      assert.deepEqual(
        overview.facilities.map((facility) => facility.id),
        operations[0].facilities.map((facility) => facility.id),
      );
    }
    assert.deepEqual(
      overview.methods.map((method) => method.id),
      id === "enchant" ? operations.map((operation) => operation.id) : [],
      "Only repeated enchantment methods require a shared operation summary",
    );
    for (const method of overview.methods) {
      const operation = operations.find(
        (operation) => operation.id === method.id,
      );
      assert(operation);
      assert.equal(method.stageText, operation.stageText);
      assert.equal(method.retentionText, operation.retentionText);
      assert(method.conditionText.includes(operation.conditionText));
      assert.equal(method.inputs.length, operation.inputs.length);
      method.inputs.forEach((input, index) => {
        assert.equal(input.itemId, operation.inputs[index].itemId);
        assert.equal(input.quantity, operation.inputs[index].quantity);
        assert.equal(
          input.conditionText,
          operation.inputs[index].conditionText,
        );
        assert.equal(input.item?.id ?? null, input.itemId);
        assert(input.displayText);
      });
    }
    categoryChecks++;
  }
  const innate = data.operations.find(
    (operation) => operation.id === "StardewValley.Tool.Forge:DragonTooth",
  );
  const defense = Model.rows(data, "forging", "enchant").find(
    (row) => row.resultId === innate.results[0].id,
  );
  assert(
    defense.conditions.includes("12.5%"),
    "Individual outcome probability remains visible",
  );
  assert(
    !defense.conditions.includes(innate.conditionText),
    "Shared method eligibility is not repeated in every result row",
  );
  const mixed = structuredClone(data);
  const methods = mixed.operations.filter(
    (operation) => operation.primaryView === "enchant",
  );
  methods[1].facilities[0].conditionText += " extra native condition";
  assert.deepEqual(
    Model.forgingOverview(mixed, "enchant").facilities,
    [],
    "Different per-method facility conditions cannot be promoted as common facts",
  );
  for (const operation of data.operations.filter(
    (operation) => operation.primaryView === "workshop",
  )) {
    const original = Model.workshopPresentation(data, operation.id);
    const query =
      operation.workshopKind === "weapon-modification" ? "虫肉" : "吟游诗人";
    const expectedItemId =
      operation.workshopKind === "weapon-modification"
        ? "(O)684"
        : "(W)DN.SnS_BardShield";
    const selected = Model.workshopPresentation(data, operation.id, {
      search: query,
    });
    assert.deepEqual(
      selected.groups.map((group) => group.id),
      original.groups.map((group) => group.id),
      "Search preserves the three-slot operation and its group ordering",
    );
    assert.deepEqual(
      selected.searchMatches.map((match) => match.itemId),
      [expectedItemId],
    );
    const match = selected.searchMatches[0];
    const group = selected.groups.find((group) => group.id === match.groupId);
    assert.equal(group.choices[0].itemId, expectedItemId);
    assert.equal(group.choices[0].searchMatch, true);
    for (const group of selected.groups) {
      const base = original.groups.find((value) => value.id === group.id);
      assert.deepEqual(
        [...group.choices.map((choice) => choice.id)].sort(),
        [...base.choices.map((choice) => choice.id)].sort(),
        "Matching does not discard other candidates",
      );
    }
    assert.deepEqual(
      Model.workshopPresentation(data, operation.id, { search: "" }).groups.map(
        (group) => group.choices.map((choice) => choice.id),
      ),
      original.groups.map((group) => group.choices.map((choice) => choice.id)),
      "Clearing search restores native candidate order",
    );
    assert(
      original.groups.every((group) =>
        group.choices.every((choice) => choice.searchMatch === false),
      ),
    );
    assert.deepEqual(original.searchMatches, []);
    if (operation.workshopKind === "weapon-modification") {
      assert.deepEqual(
        Model.workshopPresentation(data, operation.id, {
          search: "海蓝宝石",
        }).searchMatches.map((match) => match.itemId),
        ["(O)DN.SnS_ExquisiteAquamarine"],
        "A shared slot result mentioning one material must not match all slot candidates",
      );
      assert.deepEqual(
        Model.workshopPresentation(data, operation.id, {
          search: "未生效",
        }).searchMatches.map((match) => match.itemId),
        ["(O)DN.SnS_ExquisiteAquamarine"],
      );
      assert.equal(
        Model.workshopPresentation(data, operation.id, {
          search: "不会提供额外伤害加成",
        }).searchMatches.length,
        5,
        "The explicit shared inactive status applies to all five native alloys",
      );
    }
    candidateChecks += selected.groups.reduce(
      (count, group) => count + group.choices.length,
      0,
    );
  }
  assert.equal(
    JSON.stringify(data),
    before,
    "Presentation and query metadata do not mutate native facts",
  );
}
console.log(
  JSON.stringify({
    status: "passed",
    profiles: 2,
    categoryChecks,
    candidateChecks,
  }),
);
