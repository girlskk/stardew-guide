/* Native-pair scope, display provenance and conditional probability summaries. */
"use strict";
const assert = require("node:assert/strict");
const Model = require("../../web/pc/features/combat/model.js");
const { catalogue } = require("../helpers/combat-fixture.cjs");
const FTM = "combat.rules.semantic.FarmTypeManager.ModEntry+Generation";
const SC = "combat.rules.runtime.spacechase0.SpaceCore.SpawningGroups";
const SCRIPT = "combat.rules.semantic.ModSnS.MonsterLifecycle";
const base = catalogue();
const monsterId = base.monsters[0].id;
const otherId = base.monsters[1].id;
const locationId = base.locations[0].id;
const otherLocationId = base.locations[1].id;
function spawn(
  id,
  {
    kind = "weighted-pool",
    pool = [
      { monsterId, weight: 1 },
      { monsterId: otherId, weight: 3 },
    ],
    profiles = [],
    locations = [locationId],
    pack = "SVE",
    refs = [FTM],
    ...extra
  } = {},
) {
  return {
    id,
    name: "显示相同也不能合并规则",
    pack,
    requires: [],
    description: "",
    conditionText: "春季，标准模式",
    sourceRefs: refs,
    monsterIds: [monsterId, otherId],
    locationIds: locations,
    methodText: "区域条件成立后追加",
    countText: "每日4–8次生成尝试",
    timingText: "06:00–18:00；间隔10游戏分钟",
    choices: [
      {
        monsterId,
        weight: 1,
        stats: { health: 50, damage: 10 },
        statsUnits: { health: "health", damage: "health" },
        conditionText: "RAW-CHOICE-CONDITION",
        variantText: "RAW-SPRITE-PATH",
        settings: { Sprite: "private/native/path", Color: "0 255 0" },
      },
      { monsterId: otherId, weight: 3, stats: { health: 999 } },
    ],
    probabilityFacts: {
      kind,
      scopeId: id + ":candidate-selection",
      noteText: "条件满足后的候选抽取，不是整图遇到率。",
      sourceRefs: refs,
      ...(kind === "weighted-pool"
        ? { pool }
        : kind === "chance-profiles"
          ? { profiles }
          : {}),
    },
    ...extra,
  };
}
function facts(spawns) {
  const data = structuredClone(base);
  data.spawns = spawns;
  return data;
}
function detail(data, monster = monsterId, location = locationId) {
  const result = Model.monsterSpawnRules(data, monster, location);
  assert(result);
  return result;
}
const rows = (value) => value.groups.flatMap((group) => group.rows);
{
  const data = facts([spawn("native:area:a"), spawn("native:area:b")]);
  const before = JSON.stringify(data);
  const result = detail(data);
  const overview = Model.monsterSpawnRows(data, monsterId)[0];
  assert.equal(overview.ruleCount, 2);
  assert.equal(overview.summaryProbabilityText, "单次抽取 25%");
  assert.equal(overview.ruleSummaryText, "查看2条规则");
  assert.equal(result.ruleCount, 2);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].layout, "table");
  assert.equal(result.groups[0].kind, "ftm");
  assert.equal(
    rows(result).length,
    2,
    "Identical display fields do not erase native rules",
  );
  assert.equal(rows(result)[0].rule, data.spawns[0]);
  assert.equal(rows(result)[1].ruleId, "native:area:b");
  assert.notEqual(rows(result)[0].id, rows(result)[1].id);
  assert.equal(rows(result)[0].variants.length, 1);
  assert.equal(rows(result)[0].variants[0].monsterId, monsterId);
  assert.equal(rows(result)[0].variants[0].stats.health, 50);
  assert(
    !Object.hasOwn(rows(result)[0].variants[0], "id"),
    "Unnamed native choices remain nested facts rather than index-identified entities",
  );
  assert(!JSON.stringify(rows(result)[0].variants).includes("RAW-"));
  assert(
    !JSON.stringify(rows(result)[0].variants).includes("private/native/path"),
  );
  assert.equal(
    JSON.stringify(data),
    before,
    "Projection does not mutate captured facts",
  );
  assert.equal(
    Model.monsterSpawnRules(data, monsterId, locationId),
    result,
    "Pair detail is cached for the same immutable facts",
  );
}
{
  const data = facts([
    spawn("native:area:a"),
    spawn("native:area:b", {
      pool: [
        { monsterId, weight: 3 },
        { monsterId: otherId, weight: 1 },
      ],
    }),
  ]);
  assert.equal(
    Model.monsterSpawnRows(data, monsterId)[0].summaryProbabilityText,
    "单次抽取 25%–75%（依规则）",
  );
  assert(
    !Model.monsterSpawnRows(data, monsterId)[0].summaryProbabilityText.includes(
      "50%",
    ),
    "Never average different candidate pools",
  );
  const renamed = structuredClone(data);
  renamed.monsters[0].name = "另一种翻译";
  renamed.locations[0].name = "同名地点";
  for (const record of renamed.spawns) {
    record.name = "译名全部变化";
  }
  assert.deepEqual(
    rows(detail(data)).map((row) => row.id),
    rows(detail(renamed)).map((row) => row.id),
  );
  assert.equal(
    detail(data).summaryProbabilityText,
    detail(renamed).summaryProbabilityText,
  );
  const changed = structuredClone(data);
  changed.spawns[0].probabilityFacts.pool[0].weight = 2;
  assert.deepEqual(
    rows(detail(changed)).map((row) => row.id),
    rows(detail(data)).map((row) => row.id),
    "Native lineage IDs do not contain numeric probabilities",
  );
}
{
  const profiles = [
    {
      monsterIds: [monsterId],
      scopeId: "native:season:spring",
      noteText: "春夏",
      factors: [0.25],
    },
    {
      monsterIds: [monsterId],
      scopeId: "native:season:fall",
      noteText: "秋季",
      factors: [0.25, 0.5],
    },
    {
      monsterIds: [otherId],
      scopeId: "native:season:winter",
      noteText: "冬季",
      factors: [0.99],
    },
  ];
  const native = spawn("native:woods", {
    kind: "chance-profiles",
    profiles,
    pack: "V",
    refs: ["fixture:woods"],
    choices: [],
  });
  const data = facts([native]);
  const result = detail(data);
  assert.equal(result.summaryProbabilityText, "条件触发 12.5%–25%（依条件）");
  assert.equal(result.groups[0].layout, "sections");
  assert.equal(result.groups[0].kind, "native");
  assert.deepEqual(
    rows(result)[0].profiles.map((profile) => profile.conditionText),
    ["春夏", "秋季"],
  );
  assert.deepEqual(
    rows(result)[0].profiles.map((profile) => profile.probabilityText),
    ["25%", "12.5%"],
  );
  assert.equal(rows(result)[0].conditionScope, "shared-location-rule");
  assert.match(rows(result)[0].noteText, /整体.*其他怪物分支/);
  assert(
    !JSON.stringify(rows(result)[0].profiles).includes("99%"),
    "Other native monster branches never become this monster percentages",
  );
  const mixed = facts([native, spawn("mod:woods")]);
  assert.equal(detail(mixed).summaryProbabilityText, "按刷新方式变化");
  assert.equal(detail(mixed).groups.length, 2);
  assert.equal(rows(detail(mixed)).length, 2);
  const duplicateParent = facts([
    native,
    { ...native, id: "native:woods:additional" },
  ]);
  assert.equal(
    detail(duplicateParent).summaryProbabilityText,
    "按刷新方式变化",
    "Separate conditional parent mechanisms are not summarized as one chance",
  );
}
{
  const unknown = spawn("native:unknown", {
    kind: "not-fixed",
    pack: "V",
    refs: ["fixture:unknown"],
    choices: [],
  });
  const data = facts([unknown]);
  assert.equal(detail(data).summaryProbabilityText, "不固定");
  assert.equal(rows(detail(data))[0].profiles.length, 0);
  assert.equal(rows(detail(data))[0].probabilityText, "不固定");
  const noApplicableProfile = spawn("native:no-profile", {
    kind: "chance-profiles",
    profiles: [
      {
        monsterIds: [otherId],
        scopeId: "native:other",
        noteText: "其它怪物分支",
        factors: [0.9],
      },
    ],
    pack: "V",
    refs: ["fixture:unknown"],
  });
  assert.equal(
    detail(facts([noApplicableProfile])).summaryProbabilityText,
    "不固定",
  );
  const mixed = facts([unknown, spawn("mod:weighted")]);
  assert.equal(detail(mixed).summaryProbabilityText, "按刷新方式变化");
}
{
  const data = facts([spawn("native:only-here", { locations: [locationId] })]);
  data.locations[1].name = data.locations[0].name;
  assert.equal(
    Model.monsterSpawnRules(data, monsterId, otherLocationId),
    null,
    "A known location with no rule is not replaced with another location",
  );
  assert.equal(
    Model.monsterSpawnRules(data, "unknown-native-monster", locationId),
    null,
  );
  assert.equal(
    Model.monsterSpawnRules(data, monsterId, "unknown-native-location"),
    null,
  );
  assert.equal(
    Model.monsterSpawnRules(data, data.monsters[0].name, locationId),
    null,
    "Display name cannot resolve native identity",
  );
  assert.equal(
    Model.monsterSpawnRules(data, monsterId, null),
    null,
    "Absent unlocated scope does not fall back to a known location",
  );
  assert.throws(() => Model.monsterSpawnRules(data, monsterId, []), /native/);
  const clone = structuredClone(data);
  clone.spawns[0].locationIds.push(otherLocationId);
  const first = detail(clone);
  const second = detail(clone, monsterId, otherLocationId);
  assert.notEqual(first.id, second.id);
  assert.notEqual(rows(first)[0].id, rows(second)[0].id);
  assert.equal(
    rows(second)[0].ruleId,
    rows(first)[0].ruleId,
    "The same actual rule may be referenced by distinct native pair views",
  );
}
{
  const unlocated = spawn("native:unlocated", { locations: [] });
  const unresolved = spawn("native:unresolved", {
    locations: ["missing-source-location"],
  });
  const known = spawn("native:known");
  const data = facts([unlocated, unresolved, known]);
  const result = Model.monsterSpawnRules(data, monsterId, null);
  assert(result);
  assert.equal(result.locationId, null);
  assert.equal(result.location, null);
  assert.deepEqual(
    rows(result).map((row) => row.ruleId),
    ["native:unlocated", "native:unresolved"],
  );
  assert.equal(result.ruleCount, 2);
  assert.match(result.noteText, /未提供.*具体地点/);
  assert.equal(
    Model.monsterSpawnRules(data, monsterId, "missing-source-location"),
    null,
  );
  assert.deepEqual(
    rows(detail(data)).map((row) => row.ruleId),
    ["native:known"],
  );
  assert.notEqual(
    result.id,
    detail(data).id,
    "Typed null scope is not an alias for any native location",
  );
}
{
  const record = spawn("native:coordinates", {
    region: {
      include: ["67,59;24,9", "105,128/164,149", "64,153,33,113"],
      exclude: ["1,2;3,4"],
    },
    conditions: {
      CPConditions: { "HasFlag |contains=PRIVATE_NATIVE_RULE": "true" },
    },
    conditionText: "挑战模式已开启",
  });
  const data = facts([record]);
  const row = rows(detail(data))[0];
  assert.equal(
    row.conditionText,
    "挑战模式已开启",
    "Only the producer-provided player condition is exposed",
  );
  assert(!row.conditionText.includes("HasFlag"));
  assert.equal(row.regionText, "3组生成区域配置（含1组排除配置）");
  assert.equal(row.regionDetails.length, 4);
  assert(
    row.regionDetails.some((entry) => entry.text.endsWith("64,153,33,113")),
    "Do not guess semantics of an unproven coordinate grammar",
  );
  assert.equal(row.rule.region, record.region);
  assert(!Object.hasOwn(row, "conditionVariants"));
}
{
  const spacecore = spawn("native:spacecore", {
    refs: [SC],
    pack: "SNS",
    actionId: "native:enter-action",
  });
  const scripted = spawn("native:boss", {
    kind: "not-fixed",
    refs: [SCRIPT],
    pack: "SNS",
    choices: [],
  });
  const other = spawn("native:other", {
    kind: "not-fixed",
    refs: ["fixture:other"],
    pack: "SNS",
    choices: [],
  });
  const result = detail(facts([spacecore, scripted, other]));
  assert.deepEqual(
    result.groups.map((group) => [group.kind, group.layout]),
    [
      ["spacecore", "table"],
      ["scripted", "sections"],
      ["other", "sections"],
    ],
  );
  assert.equal(result.ruleCount, 3);
  assert.equal(new Set(result.groups.map((group) => group.id)).size, 3);
}
{
  let unrelatedReads = 0;
  const local = spawn("native:local-only");
  const other = spawn("native:other-location", {
    locations: [otherLocationId],
  });
  Object.defineProperty(other, "timingText", {
    enumerable: true,
    get() {
      unrelatedReads++;
      return "另一地点的原生时机";
    },
  });
  const data = facts([local, other]);
  const result = detail(data);
  assert.equal(
    unrelatedReads,
    0,
    "A native-pair query does not build summaries for unrelated locations",
  );
  assert.equal(result.ruleCount, 1);
  assert.equal(result.summaryProbabilityText, "单次抽取 25%");
  assert.deepEqual(
    rows(result).map((row) => row.ruleId),
    [local.id],
  );
  assert.equal(
    rows(result)[0].rule.choices.length,
    2,
    "Pair restriction preserves all native candidates in the original spawn rule",
  );
  assert.equal(
    unrelatedReads,
    0,
    "Full pair detail also stays in the requested location scope",
  );
}
console.log(
  "PASS combat native-pair spawn rules: scoped provenance, conditional " +
    "summaries, genuine mechanism groups, no raw condition/variant " +
    "leakage, source coordinates and stable native identities.",
);
