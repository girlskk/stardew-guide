/* Maintenance-only reader of the accepted bundle's public domain descriptions.
 * Loads explicit resource identities and JSON slots; never parses HTML or calls
 * a facet, table query, browser, storage adapter, or product list API.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {
  modules,
  createApplications,
} = require("../../pipeline/src/stardew_guide/build/page_applications.cjs");

function describeBundle(bundle, { contentPacks = null } = {}) {
  const {
    current,
    Descriptor,
    Conditions,
    applications,
    cooking,
    combat,
    animal,
    cropFacts,
    processingFacts,
    fishFacts,
  } = createApplications(bundle, { contentPacks });
  const references = Object.fromEntries(
    Object.keys(applications).map((owner) => [owner, new Map()]),
  );
  const add = (owner, kind, id) =>
    references[owner].set(JSON.stringify([kind, id]), { kind, id });
  for (const row of [
    ...cooking.ingredientItems,
    ...cooking.items,
    ...cooking.detailItems,
  ]) {
    add("cooking", "item", row.id);
  }
  for (const row of combat.items) {
    add("combat", "item", row.id);
  }
  for (const [field, kind] of [
    ["monsters", "combat-monster"],
    ["locations", "combat-location"],
    ["operations", "combat-operation"],
    ["skills", "combat-skill"],
  ]) {
    for (const row of combat[field]) {
      add("combat", kind, row.id);
    }
  }
  for (const row of animal.products) {
    add("animals", "item", "(O)" + row.id);
  }
  for (const qualities of Object.values(animal.routes)) {
    for (const routes of Object.values(qualities)) {
      for (const route of routes) {
        add("animals", "item", "(O)" + route.output);
      }
    }
  }
  for (const row of animal.animals) {
    add("animals", "animal", row.id);
  }
  for (const row of fishFacts.fish) {
    add("fish", "item", "(O)" + row.id);
  }
  for (const input of fishFacts.processing.inputs) {
    add("fish", "item", "(O)" + input.item);
    for (const route of input.routes) {
      add("fish", "item", "(O)" + route.outputId);
    }
  }
  for (const source of fishFacts.ponds.fish) {
    for (const reward of source.rewards || []) {
      if (reward.id) {
        add("fish", "item", "(O)" + reward.id);
      }
    }
  }
  for (const row of fishFacts.sites.sites) {
    add("fish", "fishing-site", row.id);
  }
  for (const row of cropFacts.catalogue.plants) {
    const seed = cropFacts.views.plants[row.id].seedItem;
    assert(seed.id.startsWith("(O)"), "Explicit native seed item");
    add("crops", "plant", seed.id.slice(3));
    add("crops", "item", seed.id);
    for (const output of Object.keys(row.produceTypesByItem)) {
      add("crops", "item", "(O)" + output);
    }
  }
  for (const fertilizer of cropFacts.methods.fertilizers) {
    if (fertilizer.item !== null) {
      add("cooking", "item", fertilizer.item.id);
    }
  }
  add("crops", "item", "(O)340");
  for (const row of processingFacts.equipment.devices) {
    add(
      "processing",
      row.kind === "machine" ? "item" : "building",
      row.kind === "machine" ? "(BC)" + row.id : row.construction.buildingId,
    );
  }
  for (const row of applications.professions.entries()) {
    add("professions", "profession", row.id);
  }
  const records = new Map();
  const unavailable = [];
  try {
    for (const [owner, app] of Object.entries(applications)) {
      assert.equal(
        typeof app.describe,
        "function",
        "Missing public describe: " + owner,
      );
      for (const ref of references[owner].values()) {
        const reference = ref.kind === "item" ? { id: ref.id } : ref;
        const result = app.describe(reference);
        Descriptor.validate(result);
        if (result.status === "unavailable") {
          unavailable.push({ owner, nativeReference: ref });
          continue;
        }
        assert.equal(
          result.nativeReference.kind,
          ref.kind,
          "Unexpected native description kind",
        );
        assert.equal(
          result.nativeReference.id,
          ref.id,
          "Unexpected native description identity",
        );
        const key = JSON.stringify([ref.kind, ref.id]);
        if (!records.has(key)) {
          records.set(key, { entityKey: [ref.kind, ref.id], claims: [] });
        }
        records.get(key).claims.push(result);
      }
    }
    for (const row of records.values()) {
      row.combined = Descriptor.combine(row.claims);
    }
  } finally {
    for (const app of Object.values(applications)) {
      app.dispose?.();
    }
  }
  const skills = Conditions.skills;
  return {
    schemaVersion: 1,
    profile: cooking.profile,
    records: [...records.values()].sort((a, b) =>
      JSON.stringify(a.entityKey).localeCompare(JSON.stringify(b.entityKey)),
    ),
    unavailable,
    resourceIdentities: current.identities(),
    skills,
  };
}

function main() {
  const args = process.argv.slice(2);
  assert.equal(args.length, 2);
  assert.equal(args[0], "--build-root");
  const profiles = {};
  for (const profile of ["vanilla", "modded"]) {
    const bundle = JSON.parse(
      fs.readFileSync(
        path.join(args[1], profile, "work/profile-bundle.json"),
        "utf8",
      ),
    );
    profiles[profile] = describeBundle(bundle);
    assert.equal(profiles[profile].profile, profile);
  }
  process.stdout.write(JSON.stringify({ schemaVersion: 1, profiles }));
}
module.exports = { modules, describeBundle };
if (require.main === module) {
  main();
}
