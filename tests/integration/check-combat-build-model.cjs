"use strict";

const assert = require("node:assert/strict");

const fs = require("node:fs");
const path = require("node:path");
const Input = require("../../web/pc/contracts/effective-input.js");
const Content = require("../../web/pc/features/combat/content-model.js");
const Application = require("../../web/pc/features/combat/application.js");
const Model = require("../../web/pc/features/combat/model.js");
const Validation = require("../../web/pc/features/combat/validation.js");
const Definitions = require("../../web/pc/features/combat/definitions.js");
const Item = require("../../web/pc/features/items/model.js");
const { assertRewardSummary } = require("../helpers/combat-reward-oracle.cjs");

const [flag, buildRoot, ...extra] = process.argv.slice(2);
assert(
  flag === "--build-root" && buildRoot && extra.length === 0,
  "Provide --build-root from the same PC build batch",
);
const root = path.resolve(buildRoot);

function nativeRewardSignature(rows) {
  return rows
    .map((row) => ({
      key:
        row.kind === "item"
          ? JSON.stringify(["item", row.itemId])
          : JSON.stringify([
              row.kind,
              row.specialToken ?? null,
              row.rules.map((rule) => rule.id).sort(),
            ]),
      rules: row.rules
        .map((rule) => ({
          id: rule.id,
          scope: rule.scope,
          lines: rule.displayRolls
            .map((line) => ({
              raw: line.rawRolls
                .map((roll) => rule.rule.rolls.indexOf(roll))
                .sort((a, b) => a - b),
              mechanism: line.mechanism,
              quantity: line.quantityText,
              probability: line.probabilityText,
              condition: line.conditionText,
              note: line.noteText,
              sources: line.sourceRows
                .map((source) => [
                  source.locationId,
                  [...source.monsterIds].sort(),
                ])
                .sort(),
            }))
            .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
function checkKnownPairSummaries(facts, profile) {
  const visible = Content.resolve(
    facts,
    Input.create({ environment: profile, contentPacks: null }),
  ).facts.visibleData;
  const actors = Model.rows(visible, "monsters", "catalogue").filter(
    (row) => row.sourceKind === "monster",
  );
  const places = Model.rows(visible, "locations", "catalogue").filter(
    (row) => row.sourceKind === "monster",
  );
  const key = (row) => JSON.stringify([row.monsterId, row.locationId]);
  const opposite = new Map(places.map((row) => [key(row), row]));
  assert.equal(actors.length, profile === "vanilla" ? 74 : 339);
  assert.deepEqual(actors.map(key).sort(), [...opposite.keys()].sort());
  for (const row of actors) {
    const mid = row.monsterId;
    const lid = row.locationId;
    const pair = Model.monsterLocationRewardSummary(visible, mid, lid);
    const monster = Model.monsterDetailQuery(visible, mid, {
      locationId: lid,
      sourceKind: "monster",
    });
    const place = Model.locationDetailRelations(
      visible,
      lid,
      mid,
      "",
      "monster",
    );
    assert.deepEqual(
      nativeRewardSignature(pair.rewardRows),
      nativeRewardSignature(monster.rewardRows),
    );
    assert.deepEqual(
      nativeRewardSignature(pair.rewardRows),
      nativeRewardSignature(place.rewardRows),
    );
    assertRewardSummary(pair.rewardSummary, pair.rewardRows);
    for (const value of [row, opposite.get(key(row)), monster, place]) {
      assert.deepEqual(value.rewardSummary, pair.rewardSummary);
    }
    assert.equal(row.rewardSummary, pair.rewardSummary);
    assert.equal(opposite.get(key(row)).rewardSummary, pair.rewardSummary);
    const spawn = monster.spawnRows.find((value) => value.locationId === lid);
    if (spawn) {
      assert.deepEqual(spawn.rewardSummary, pair.rewardSummary);
    }
    const localMonster = Model.locationMonsterRows(visible, lid).find(
      (value) => value.entityId === mid,
    );
    assert.deepEqual(localMonster.rewardSummary, pair.rewardSummary);
    for (const reward of pair.rewardRows) {
      for (const rule of reward.rules) {
        for (const line of rule.displayRolls) {
          for (const source of line.sourceRows) {
            assert.equal(source.locationId, lid);
            assert(
              source.monsterIds.includes(mid),
              "A common reward must still retain the selected native actor/place scope",
            );
          }
        }
      }
    }
    if (pair.rewardSummary.all.itemIds.length) {
      const id = pair.rewardSummary.all.itemIds[0];
      for (const filtered of [
        Model.monsterDetailQuery(visible, mid, {
          locationId: lid,
          rewardItemId: id,
          sourceKind: "monster",
        }),
        Model.locationDetailRelations(visible, lid, mid, id, "monster"),
      ]) {
        assertRewardSummary(filtered.rewardSummary, filtered.rewardRows);
        assert.equal(filtered.rewardSummary.all.itemCount, 1);
        assert.equal(filtered.rewardSummary.all.queryCount, 0);
        assert.equal(filtered.rewardSummary.all.specialRuleCount, 0);
      }
    }
  }
  const sentry = Model.monsterLocationRewardSummary(
    visible,
    "Dwarvish Sentry",
    "StardewValley.Locations.VolcanoDungeon",
  ).rewardSummary;
  assert.equal(sentry.specific.itemCount, 7);
  assert.equal(sentry.common.itemCount, 21);
  assert.equal(sentry.all.itemCount, 27);
  assert.equal(sentry.all.queryCount, 1);
  assert.deepEqual(sentry.sharedItemIds, ["(O)72"]);
}

const lines = (rows) =>
  rows.flatMap((row) =>
    row.displayCases.flatMap((value) => value.displayRolls),
  );
const sources = (rows) =>
  rows.flatMap((row) => row.displayCases.flatMap((value) => value.sourceRows));

function checkRewardSourceBoundaries(data) {
  const mine = "StardewValley.Locations.MineShaft:getMineArea:";
  const itemLocations = (id) =>
    new Set(
      sources(Model.itemRewardRows(data, id) || []).flatMap((source) =>
        source.locationId ? [source.locationId] : [],
      ),
    );
  for (const id of ["(O)516", "(O)517"]) {
    const shallow = itemLocations(id);
    assert(shallow.has(mine + (id === "(O)516" ? "0" : "40")));
    for (const area of ["80", "121", "77377"]) {
      assert(
        !shallow.has(mine + area),
        id + " must not inherit parent all-mine associations",
      );
    }
  }
  const woods = Model.locationRewardRows(data, "Woods");
  if (woods) {
    for (const location of data.locations.filter(
      (location) => location.id !== "Woods",
    )) {
      assert(
        !(Model.locationRewardRows(data, location.id, "common", "(O)292") || [])
          .length,
        "Forest-only seed does not leak to other places",
      );
    }
  }
  const w48 = Model.itemRewardRows(data, "(W)48");
  if (w48) {
    const slot = lines(w48).find(
      (line) =>
        line.scopeRuleId ===
        "MineShaft:getSpecialItemForThisMineLevel:normal:lava-first",
    );
    assert(slot);
    assert.equal(slot.quantityText, "1个");
    assert.equal(slot.mechanism.rawSlots, 2);
    assert.equal(slot.rawRolls.length, 2);
  }
  const trinket = Model.itemRewardRows(data, "(TR)FrogEgg");
  if (trinket) {
    const common = trinket[0].displayCases.filter((value) =>
      value.ruleIds.includes("Trinket:TrySpawnTrinket:monsterDrop"),
    );
    assert.equal(common.length, 1);
    assert(common[0].sourceRows.length > 1);
    assert(
      common[0].displayRolls.every((line) =>
        line.rawRolls.every((raw) => raw.itemId === "(TR)FrogEgg"),
      ),
    );
  }
}

for (const [profile, count] of [
  ["vanilla", 2],
  ["modded", 15],
]) {
  const facts = JSON.parse(
    fs.readFileSync(
      path.join(root, profile, "work", "combat-data.json"),
      "utf8",
    ),
  );
  Validation.validate(facts);
  checkKnownPairSummaries(facts, profile);
  checkRewardSourceBoundaries(facts);
  const relatedApp = Application.create({
    input: Content.resolve(
      facts,
      Input.create({ environment: profile, contentPacks: null }),
    ),
  });
  for (const [kind, collection] of [
    ["combat-monster", "monsters"],
    ["combat-location", "locations"],
    ["combat-operation", "operations"],
    ["combat-skill", "skills"],
  ]) {
    for (const record of facts[collection]) {
      Item.facet(
        relatedApp.entityFacet({ kind, id: record.id }, {}),
        record.id,
      );
    }
  }
  relatedApp.dispose();
  const rows = Model.itemDropSourceRows(facts, "(W)2");
  assert.equal(
    rows.length,
    count,
    profile + " actual dark sword actor/place pairs",
  );
  assert(
    rows.every(
      (row) => row.sourceKind === "monster" && row.monster && row.location,
    ),
  );
  assert(
    rows.every((row) =>
      row.displayCases.some((entry) =>
        entry.displayRolls.some(
          (line) =>
            line.quantityText === "1" && line.probabilityText === "不固定",
        ),
      ),
    ),
  );
  assert(new Set(rows.map((row) => row.id)).size === rows.length);
  for (const row of rows) {
    const local = Model.rewardRowsFiltered(
      facts,
      row.monsterId,
      "(W)2",
      null,
      row.locationId,
    );
    assert(local.length > 0);
    assert.deepEqual(
      row.displayCases.flatMap((entry) =>
        entry.displayRolls.flatMap((line) => line.rawRolls),
      ),
      local.flatMap((reward) =>
        reward.displayCases.flatMap((entry) =>
          entry.displayRolls.flatMap((line) => line.rawRolls),
        ),
      ),
    );
  }
  const goals = Model.monsterSlayerRows(facts, "Green Slime");
  assert(
    goals.some(
      (row) => row.requiredCount === 1000 && row.rewardItemId === "(O)520",
    ),
  );
  assert(
    facts.equipment
      .filter((row) => row.categoryId === "melee")
      .every((row) =>
        Definitions.weaponTypes.some(
          (type) => type.id === Definitions.weaponTypeId(row),
        ),
      ),
  );
}

console.log("PASS actual combat pairs, rewards, providers and equipment");
