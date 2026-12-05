// Shared reward cases are formed from native actor/branch/location facts before probability arithmetic.
"use strict";
const total = (summary) =>
  summary.all.itemCount + summary.all.queryCount + summary.all.specialRuleCount;
const assert = require("node:assert/strict");
const fs = require("node:fs");
const M = require("../../web/pc/features/combat/model.js");
const Content = require("../../web/pc/features/combat/content-model.js");
const Application = require("../../web/pc/features/combat/application.js");
const Input = require("../../web/pc/contracts/effective-input.js");
const {
  catalogue,
  rollPlayer,
  dropPlayer,
} = require("../helpers/combat-fixture.cjs");
const base = () => {
  const data = catalogue();
  data.drops = [];
  return data;
};
const A = "fixture:mod-monster";
const B = "fixture:monster";
const L = "fixture:location";
const R = "fixture:location:2";
const I = "(O)fixture:ore";
const J = "(W)4";
const roll = (itemId, actors, extra = {}, player = {}) => ({
  itemId,
  quantity: 1,
  minQuantity: null,
  maxQuantity: null,
  probability: 0.2,
  probabilityKind: "independent-roll",
  text: "原始证据不作显示",
  conditionText: "原始条件不作显示",
  ...extra,
  player: rollPlayer({
    monsterIds: actors,
    conditionText: "适用条件明确说明",
    ...player,
  }),
});
const rule = (id, rolls, extra = {}) => ({
  id,
  name: "同名规则",
  pack: "V",
  requires: [],
  description: "",
  conditionText: "",
  sourceRefs: ["fixture:native"],
  monsterIds: [...new Set(rolls.flatMap((value) => value.player.monsterIds))],
  locationIds: [],
  rolls,
  player: dropPlayer(id),
  ...extra,
});
const lines = (rows) =>
  rows.flatMap((row) =>
    row.displayCases.flatMap((value) => value.displayRolls),
  );
const sources = (rows) =>
  rows.flatMap((row) => row.displayCases.flatMap((value) => value.sourceRows));
const entity = (data, id) => data.monsters.find((monster) => monster.id === id);
{
  const data = base();
  const shared = roll(I, [A, B], {}, { independenceGroupId: "native:shared" });
  const onlyA = roll(
    I,
    [A],
    { probability: 0.3 },
    { independenceGroupId: "native:shared" },
  );
  data.drops = [rule("native:independent-cohorts", [shared, onlyA])];
  M.validate(data);
  const fixed = M.itemRewardRows(data, I);
  assert.equal(fixed.length, 1);
  assert.equal(fixed[0].rules[0].rolls.length, 2);
  assert.equal(
    fixed[0].displayCases.length,
    2,
    "Different applicable per-kill sets remain separate",
  );
  const a = fixed[0].displayCases.find((value) =>
    value.sourceRows.every(
      (source) => source.monsterIds.length === 1 && source.monsterIds[0] === A,
    ),
  );
  const b = fixed[0].displayCases.find((value) =>
    value.sourceRows.every(
      (source) => source.monsterIds.length === 1 && source.monsterIds[0] === B,
    ),
  );
  assert(a && b);
  assert.match(a.displayRolls[0].probabilityText, /44%/);
  assert.match(b.displayRolls[0].probabilityText, /20%/);
  assert.equal(a.displayRolls[0].mechanism.maxQuantity, 2);
  assert.equal(b.displayRolls[0].mechanism.kind, "native");
  for (const id of [A, B]) {
    const actorLines = lines(M.monsterRewardRows(data, id));
    assert.equal(actorLines.length, 1);
    assert.equal(
      actorLines[0].probabilityText,
      (id === A ? a : b).displayRolls[0].probabilityText,
      "Item and monster consume the same arithmetic",
    );
  }
  const separate = base();
  separate.drops = [
    rule("native:separate-actors", [
      roll(
        I,
        [A],
        { probability: 0.2 },
        { independenceGroupId: "native:one-group" },
      ),
      roll(
        I,
        [B],
        { probability: 0.3 },
        { independenceGroupId: "native:one-group" },
      ),
    ]),
  ];
  assert.equal(lines(M.itemRewardRows(separate, I)).length, 2);
  assert(
    lines(M.itemRewardRows(separate, I)).every(
      (line) => !line.probabilityText.includes("44%"),
    ),
    "Two monsters are never two independent trials on one kill",
  );
  const renamed = structuredClone(data);
  for (const item of renamed.items) {
    item.name = "同名";
  }
  for (const monster of renamed.monsters) {
    monster.name = "同名";
  }
  for (const location of renamed.locations) {
    location.name = "同名";
  }
  for (const drop of renamed.drops) {
    for (const value of drop.rolls) {
      value.probability = 0.5;
      value.player.conditionText = "改译条件";
    }
  }
  assert.deepEqual(
    M.itemRewardRows(renamed, I)[0]
      .displayCases.map((value) => value.id)
      .sort(),
    fixed[0].displayCases.map((value) => value.id).sort(),
    "Native identity excludes numeric probability and translated text",
  );
  assert.equal(M.itemRewardRows(data, I), M.itemSources(data, I).rewardRows);
  assert(M.itemRewardRows(data, J).length === 0);
  assert.equal(M.itemRewardRows(data, "同名"), null);
}
{
  const data = base();
  const configured = (actor, quantity, outcome) =>
    Array.from({ length: quantity }, () =>
      roll(
        I,
        [actor],
        { probability: 1, probabilityKind: "configured-loot-entry" },
        {
          configuredQuantity: quantity,
          configuredOutcomeId: outcome,
          locationScope: "only",
          locationIds: [L],
        },
      ),
    );
  data.drops = [
    rule(
      "native:ftm-candidates",
      [
        ...configured(A, 1, "native:green-outcome"),
        ...configured(B, 3, "native:big-outcome"),
      ],
      {
        locationIds: [L],
        player: dropPlayer("ftm:configured-loot", { kind: "replacement" }),
      },
    ),
  ];
  const fixed = M.itemRewardRows(data, I);
  assert.equal(fixed[0].displayCases.length, 2);
  assert.deepEqual(
    lines(fixed)
      .map((line) => line.mechanism.quantity)
      .sort((a, b) => a - b),
    [1, 3],
  );
  for (const value of fixed[0].displayCases) {
    const expected = value.displayRolls[0].mechanism.quantity === 1 ? A : B;
    assert(
      value.sourceRows.every(
        (source) =>
          source.locationId === L &&
          source.monsterIds.length === 1 &&
          source.monsterIds[0] === expected,
      ),
    );
  }
  assert.equal(M.locationRewardRows(data, R).length, 0);
  const local = M.locationRewardRows(data, L, "specific", I);
  assert.equal(local.length, 1);
  assert.equal(local[0].displayCases.length, 2);
  assert.equal(M.locationRewardRows(data, L, "common").length, 0);
  assert.equal(
    M.rewardRowsFiltered(data, B, I, "specific", L)[0].displayCases[0]
      .displayRolls[0].quantityText,
    "3个",
  );
  assert.equal(M.rewardRowsFiltered(data, B, I, null, R).length, 0);
  const localRow = M.locationMonsterRows(data, R).find(
    (row) => row.entityId === A,
  );
  assert.equal(total(localRow.rewardSummary), 0);
  assert.deepEqual(localRow.rewardItemIds, []);
  assert(
    !localRow.searchTerms.some((text) => text.includes("适用条件明确说明")),
    "Other-location FTM reward conditions do not leak into local search",
  );
  assert.equal(localRow.stats, entity(data, A).stats);
  assert.equal(localRow.locationId, R);
  const invalid = structuredClone(data);
  invalid.drops[0].rolls[1].player.configuredQuantity = 2;
  assert.throws(
    () => M.itemRewardRows(invalid, I),
    /Inconsistent native configured/,
  );
}
{
  const data = base();
  const normal = "MineShaft:getSpecialItemForThisMineLevel:normal:lava-first";
  const danger = "MineShaft:getSpecialItemForThisMineLevel:dangerous";
  const player = (scopeRuleId) => ({
    scopeRuleId,
    locationScope: "only",
    locationIds: [L],
    mineLevelRange: { min: 80, max: 99 },
    conditionText: scopeRuleId === normal ? "普通矿井熔岩层" : "危险矿井",
  });
  data.drops = [
    rule("MineShaft:monsterDrop:override", [
      roll(
        I,
        [A],
        { probability: null, probabilityKind: "rule-selection" },
        player(normal),
      ),
      roll(
        I,
        [A],
        { probability: null, probabilityKind: "rule-selection" },
        player(normal),
      ),
      roll(
        I,
        [A],
        { probability: null, probabilityKind: "rule-selection" },
        player(danger),
      ),
    ]),
  ];
  // The native getSpecialItem method selects one slot, even when two slots return the same item.
  for (const value of data.drops[0].rolls) {
    value.probabilityKind = "conditional-rule";
  }
  M.validate(data);
  const result = M.itemRewardRows(data, I);
  assert.equal(
    result[0].displayCases.length,
    2,
    "Mutually exclusive normal/danger branches remain distinct",
  );
  const regular = lines(result).find((line) => line.scopeRuleId === normal);
  assert.equal(regular.quantityText, "1个");
  assert.equal(regular.rawRolls.length, 2);
  assert.equal(regular.mechanism.rawSlots, 2);
  assert.match(regular.noteText, /提高抽取权重/);
  assert(!regular.probabilityText.includes("25%"));
  const independent = base();
  independent.drops = [
    rule("RockGolem:constructor:difficultyMod", [
      roll(
        I,
        [A],
        { probability: 0.03 },
        { independenceGroupId: "native:337" },
      ),
      roll(
        I,
        [A],
        { probability: 0.03 },
        { independenceGroupId: "native:337" },
      ),
    ]),
  ];
  const both = lines(M.itemRewardRows(independent, I))[0];
  assert.equal(both.rawRolls.length, 2);
  assert.equal(both.mechanism.maxQuantity, 2);
  assert(
    Math.abs(both.mechanism.probabilityAtLeastOne - 0.0591) < 1e-12,
    "Actual independent duplicate native rolls retain the full probability",
  );
  assert.equal(
    both.probabilityText,
    "至少获得1个：5.9%",
    "Presentation follows the existing shared one-decimal contract",
  );
  const ring = base();
  ring.drops = [
    rule("RockGolem:getExtraDropItems:Iridium", [
      roll(I, [A], { probability: 0.001, probabilityKind: "conditional-rule" }),
    ]),
    rule("MineShaft:monsterDrop:override", [
      roll(
        I,
        [A],
        { probability: null, probabilityKind: "conditional-rule" },
        player(normal),
      ),
    ]),
  ];
  const ringCases = M.itemRewardRows(ring, I)[0].displayCases;
  assert.equal(ringCases.length, 2);
  assert(
    ringCases.some((value) =>
      value.displayRolls.some((line) => line.probabilityText.includes("0.1%")),
    ),
  );
  assert(
    ringCases.some((value) =>
      value.displayRolls.some((line) => line.rawRolls[0].probability === null),
    ),
    "Distinct native sources never acquire a combined item probability",
  );
}
{
  const data = base();
  data.spawns[0].locationIds = [R];
  const only = roll(
    I,
    [A],
    {},
    {
      locationScope: "only",
      locationIds: [L],
      scopeRuleId: "native:woods-only",
      conditionText: "仅此森林地点",
    },
  );
  data.drops = [rule("native:unlocated-qualification", [only])];
  const fixed = M.itemRewardRows(data, I);
  assert.equal(fixed.length, 1);
  const source = sources(fixed)[0];
  assert.equal(source.locationId, null);
  assert.equal(source.location, null);
  assert.deepEqual(source.monsterIds, [A]);
  assert.match(source.conditionText, /未收录满足此掉落条件的刷新关联/);
  assert.match(source.conditionText, /仅此森林地点/);
  assert.equal(
    fixed[0].rules[0].rolls[0].roll.player.locationScope,
    "only",
    "Unknown associations never relax native scope",
  );
  assert.equal(M.locationRewardRows(data, R).length, 0);
  assert.equal(
    M.locationRewardRows(data, L).length,
    0,
    "Location lookup requires an actual known actor-location intersection",
  );
  assert.equal(M.rewardRowsFiltered(data, A, I, null, R).length, 0);
  assert.equal(
    M.monsterRewardRows(data, A).length,
    1,
    "Global rules serve users beyond the evidence collector current spawn coverage",
  );
  const regional = base();
  regional.drops = [
    rule(
      "native:regional-only",
      [roll(I, [], {}, { locationScope: "only", locationIds: [L] })],
      { locationIds: [L] },
    ),
  ];
  M.validate(regional);
  const regionSources = sources(M.itemRewardRows(regional, I));
  assert.equal(regionSources.length, 1);
  assert.equal(regionSources[0].locationId, L);
  assert.deepEqual(regionSources[0].monsterIds, []);
  assert.equal(M.locationRewardRows(regional, L).length, 1);
  assert.equal(
    M.monsterRewardRows(regional, A).length,
    0,
    "Region-only sources never become all-monster sources",
  );
  assert.equal(
    total(
      M.locationMonsterRows(regional, L).find((row) => row.entityId === A)
        .rewardSummary,
    ),
    0,
  );
}
{
  const data = base();
  data.locations[1].pack = "SNS";
  data.drops = [
    rule("native:only-filter", [
      roll(
        I,
        [B],
        {},
        {
          locationScope: "only",
          locationIds: [R],
          scopeRuleId: "native:scope-filter",
        },
      ),
    ]),
  ];
  const result = Content.resolve(
    data,
    Input.create({ environment: "modded", contentPacks: [] }),
  ).facts.visibleData;
  assert.equal(
    result.drops.length,
    0,
    "An excluded only scope cannot become any",
  );
  M.validate(result);
  const good = base();
  good.drops = [rule("native:scope-valid", [roll(I, [A])])];
  const malformed = [
    {},
    { locationScope: "only" },
    { locationScope: "unknown" },
    { locationIds: [L] },
    { scopeRuleId: "" },
    { mineLevelRange: { min: 0, max: 20 } },
    {
      locationScope: "only",
      locationIds: [L],
      scopeRuleId: "native:range",
      mineLevelRange: { min: 20, max: 19 },
    },
    {
      locationScope: "only",
      locationIds: [L],
      scopeRuleId: "native:range",
      mineLevelRange: { min: 0, max: 20, extra: 1 },
    },
  ];
  for (const patch of malformed) {
    const candidate = structuredClone(good);
    Object.assign(candidate.drops[0].rolls[0].player, patch);
    if (!Object.keys(patch).length) {
      delete candidate.drops[0].rolls[0].player.locationScope;
    }
    assert.throws(() => M.validate(candidate), /location scope/);
  }
  assert.equal(M.locationRewardRows(good, "translated label"), null);
  assert.equal(M.locationMonsterRows(good, "translated label"), null);
  assert.equal(M.rewardRowsFiltered(good, "translated label"), null);
  assert.throws(
    () => M.locationRewardRows(good, L, "invalid"),
    /current scope/,
  );
  assert.throws(() => M.locationRewardRows(good, L, null, []), /current scope/);
  assert.throws(
    () => M.validate({ ...good, drops: null }),
    /Missing combat facts: drops/,
  );
}
{
  const data = base();
  data.spawns[0].monsterIds = [A];
  data.spawns[0].locationIds = [R, L];
  data.drops = [rule("native:known-and-unknown-sources", [roll(I, [A, B])])];
  const result = M.itemRewardRows(data, I);
  const cases = result[0].displayCases;
  assert.equal(cases.length, 1);
  assert.deepEqual(
    cases[0].sourceRows.map((source) => source.locationId),
    [L, R, null],
    "Known source locations sort by native ID before qualified unknown sources",
  );
}
{
  const data = base();
  const onlyR = { locationScope: "only", locationIds: [R] };
  const token = (value) => roll(null, [A], { specialToken: value });
  const query = () => roll(null, [A], { specialToken: null });
  data.drops = [
    rule("native:count-identities", [
      roll(I, [A]),
      roll(I, [A]),
      roll(J, [A], {}, onlyR),
      token(71),
      token(71),
      token(72),
      query(),
      query(),
    ]),
    rule("native:another-query", [query()]),
    rule(
      "native:region-count",
      [roll(J, [], {}, { locationScope: "only", locationIds: [L] })],
      { locationIds: [L] },
    ),
  ];
  let caseProjectionReads = 0;
  for (const drop of data.drops) {
    for (const value of drop.rolls) {
      Object.defineProperty(value.player, "configuredOutcomeId", {
        enumerable: true,
        get() {
          caseProjectionReads++;
          return null;
        },
      });
    }
  }
  const summaries = [
    ...M.locationMonsterRows(data, L),
    ...M.locationMonsterRows(data, R),
  ];
  assert.equal(
    caseProjectionReads,
    0,
    "Local monster reward counts do not create case, probability or source projections",
  );
  for (const row of summaries) {
    assert.equal(
      total(row.rewardSummary),
      row.entityId === A ? (row.locationId === L ? 5 : 6) : 0,
      "Native item/token/query grouping counts each supported identity exactly once",
    );
  }
  for (const row of summaries) {
    assert.equal(
      total(row.rewardSummary),
      M.rewardRowsFiltered(data, row.entityId, "", null, row.locationId).length,
      "Lightweight scoped count equals the complete reward projection, " +
        "including query/token and regional boundaries",
    );
  }
  assert(
    caseProjectionReads > 0,
    "Actual reward details still create the full shared cases on demand",
  );
}
{
  const data = base();
  const value = roll(I, [A]);
  let searchReads = 0;
  let regionReads = 0;
  Object.defineProperty(value.player, "noteText", {
    enumerable: true,
    get() {
      searchReads++;
      return "本地点搜索证据完整保留";
    },
  });
  Object.defineProperty(
    data.spawns[0].choices.find((choice) => choice.monsterId === A),
    "settings",
    {
      enumerable: true,
      get() {
        regionReads++;
        return { Color: "native appearance evidence" };
      },
    },
  );
  data.drops = [rule("native:lazy-local-search", [value])];
  const local = M.locationMonsterRows(data, L).find(
    (row) => row.entityId === A,
  );
  assert.equal(
    searchReads,
    0,
    "A displayed location monster summary does not eagerly walk reward search evidence",
  );
  assert.equal(
    regionReads,
    0,
    "A displayed spawn summary does not eagerly build full spawn groups",
  );
  assert.equal(
    Object.getOwnPropertyDescriptor(local, "searchTerms").enumerable,
    true,
  );
  assert.equal(
    Object.getOwnPropertyDescriptor(local.spawnScope, "groups").enumerable,
    true,
  );
  assert(
    Object.keys(local).indexOf("searchTerms") <
      Object.keys(local).indexOf("locationId"),
    "Local row property order remains unchanged",
  );
  assert.equal(Object.keys(local.spawnScope).at(-1), "groups");
  const terms = local.searchTerms;
  assert(terms.some((text) => text.includes("本地点搜索证据完整保留")));
  const readsAfterSearch = searchReads;
  assert(readsAfterSearch > 0);
  assert.equal(local.searchTerms, terms);
  assert.equal(
    searchReads,
    readsAfterSearch,
    "Search evidence is cached after its first actual use",
  );
  assert.equal(
    regionReads,
    0,
    "Search access does not force unrelated spawn detail",
  );
  const groups = local.spawnScope.groups;
  assert(groups.length > 0);
  assert(regionReads > 0);
  const readsAfterGroups = regionReads;
  assert.equal(local.spawnScope.groups, groups);
  assert.equal(
    regionReads,
    readsAfterGroups,
    "Full spawn groups are cached on demand",
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(local.spawnScope)).groups,
    JSON.parse(JSON.stringify(groups)),
    "Enumerable lazy groups remain complete in public JSON",
  );
}
{
  const data = catalogue();
  const input = Content.resolve(
    data,
    Input.create({ environment: "modded", contentPacks: null }),
  );
  const application = Application.create({ input });
  const visible = input.facts.visibleData;
  let sourceReads = 0;
  Object.defineProperty(visible.drops[0].rolls[0].player, "noteText", {
    enumerable: true,
    get() {
      sourceReads++;
      return "完整获取来源证据";
    },
  });
  const entity = application.entity("item", I);
  const unread = application.item(J);
  assert.equal(entity.status, "found");
  assert.equal(
    entity.record.name,
    visible.items.find((item) => item.id === I).name,
  );
  assert.equal(
    application.publicEntity({ kind: "combat-item", id: I }).status,
    "found",
  );
  assert.equal(
    sourceReads,
    0,
    "Link status/name validation does not generate global item sources",
  );
  assert.equal(M.index(visible).itemSources.size, 0);
  assert.deepEqual(Object.keys(entity), [
    "status",
    "kind",
    "id",
    "record",
    "equipment",
    "heldEffect",
    "information",
    "acquisition",
    "relations",
    "data",
  ]);
  assert.equal(
    Object.getOwnPropertyDescriptor(entity, "acquisition").enumerable,
    true,
  );
  const acquisition = entity.acquisition;
  assert(sourceReads > 0);
  assert.equal(
    acquisition,
    M.itemSources(visible, I),
    "Model remains the only acquisition cache owner",
  );
  const afterRead = sourceReads;
  assert.equal(entity.acquisition, acquisition);
  assert.equal(sourceReads, afterRead);
  const expected = {
    status: "found",
    kind: "item",
    id: I,
    record: entity.record,
    equipment: entity.equipment,
    heldEffect: entity.heldEffect,
    information: entity.information,
    acquisition,
    relations: null,
    data: visible,
  };
  assert.equal(
    JSON.stringify(entity),
    JSON.stringify(expected),
    "Full entity JSON and field order satisfy the current entity contract",
  );
  assert.equal(application.monster(A).acquisition, null);
  assert.deepEqual(application.item("同名"), {
    status: "not-found",
    kind: "item",
    id: "同名",
  });
  application.dispose();
  assert.throws(() => application.item(I), /disposed/);
  assert.equal(
    entity.acquisition,
    acquisition,
    "Already returned immutable facts remain accessible after disposal",
  );
  assert.equal(
    unread.acquisition,
    M.itemSources(visible, J),
    "Disposal does not alter an already returned entity factual value",
  );
  const partial = Application.create({
    input: Content.resolve(
      data,
      Input.create({ environment: "modded", contentPacks: [] }),
    ),
  });
  assert.deepEqual(partial.item(I), {
    status: "excluded",
    kind: "item",
    id: I,
  });
  partial.dispose();
}
// Optional current producer artifacts independently verify real native IDs, without parsing display text for scope.
for (const filename of process.argv.slice(2)) {
  const data = M.validate(JSON.parse(fs.readFileSync(filename, "utf8")));
  const mine = "StardewValley.Locations.MineShaft:getMineArea:";
  const itemLocations = (id) =>
    new Set(
      sources(M.itemRewardRows(data, id) || []).flatMap((source) =>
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
  const woods = M.locationRewardRows(data, "Woods");
  if (woods) {
    for (const location of data.locations.filter(
      (location) => location.id !== "Woods",
    )) {
      assert(
        !(M.locationRewardRows(data, location.id, "common", "(O)292") || [])
          .length,
        "Forest-only seed does not leak to other places",
      );
    }
  }
  const w48 = M.itemRewardRows(data, "(W)48");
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
  const trinket = M.itemRewardRows(data, "(TR)FrogEgg");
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
  console.log("PASS real native unified rewards: " + filename);
}
console.log(
  "PASS shared combat reward model: actor/branch/locality before " +
    "arithmetic, fixed item cases, local monsters, region-only and " +
    "qualified unknown sources, current projection and stable native " +
    "identity.",
);
