// Pure current reward presentation: retain native members, disclose only deltas.
"use strict";
const assert = require("node:assert/strict");
const {
  catalogue,
  dropPlayer,
  rollPlayer,
} = require("../helpers/combat-fixture.cjs");
const M = require("../../web/pc/features/combat/model.js");
const copy = (value) => JSON.parse(JSON.stringify(value));
const itemId = "(O)fixture:ore";
const first = "fixture:monster";
const second = "fixture:mod-monster";
const locationId = "fixture:location";
function facts() {
  const data = catalogue();
  data.drops = [];
  return data;
}
function rule(
  id,
  actor,
  {
    probability = 0.5,
    probabilityKind = "independent-roll",
    condition = "普通表适用时",
    rawConditions = null,
    note = "",
    family = "native:ordinary-drop-table",
    configuredQuantity = null,
    season = null,
  } = {},
) {
  const configured = configuredQuantity !== null;
  const roll = {
    itemId,
    specialToken: null,
    quantity: 1,
    minQuantity: 1,
    maxQuantity: 1,
    probability: configured ? 1 : probability,
    probabilityKind: configured ? "configured-loot-entry" : probabilityKind,
    conditionText: "",
    text: "",
    ...(rawConditions ? { conditions: rawConditions } : {}),
    player: rollPlayer({
      monsterIds: [actor],
      conditionText: condition,
      noteText: note,
      independenceGroupId:
        !configured && probabilityKind === "independent-roll" ? id : null,
      configuredQuantity,
      configuredOutcomeId: configured ? id + ":outcome" : null,
    }),
  };
  return {
    id,
    name: "同名规则",
    pack: "V",
    requires: [],
    description: "",
    conditionText: "",
    sourceRefs: ["fixture:current"],
    monsterIds: [actor],
    locationIds: [],
    rolls: Array.from({ length: configuredQuantity || 1 }, () => copy(roll)),
    ruleText: "明确原生判定机制",
    ...(season ? { conditions: { Seasons: [season] } } : {}),
    player: dropPlayer(configured ? "ftm:configured-loot" : family, {
      scope: "specific",
      kind: configured ? "replacement" : "ordinary",
      label: configured ? "指定变体掉落" : "普通战利品",
      conditionText: season ? "限" + season : "",
      noteText: configured ? "指定候选替换普通表。" : "普通表逐项判定。",
    }),
  };
}
function presentation(data, kind = "monster", id = first) {
  const before = JSON.stringify(data);
  const rows =
    kind === "monster"
      ? M.monsterRewardRows(data, id)
      : M.locationRewardRows(data, id);
  const row = rows.find((row) => row.itemId === itemId);
  assert(row);
  const options = {
    kind,
    monsterId: kind === "monster" ? id : "",
    locationId: kind === "location" ? id : null,
  };
  const result = M.rewardTablePresentation(data, row, options);
  assert.equal(M.rewardTablePresentation(data, row, options), result);
  assert.equal(JSON.stringify(data), before);
  assert.deepEqual(
    result.caseGroups.flatMap((group) => group.caseIds).sort(),
    row.displayCases.map((entry) => entry.id).sort(),
    "All original stable cases remain traceable",
  );
  assert.deepEqual(
    result.caseGroups
      .flatMap((group) =>
        group.variantGroups.flatMap((variant) => variant.variantIds),
      )
      .sort(),
    row.displayCases
      .flatMap((entry) => entry.variants.map((variant) => variant.id))
      .sort(),
    "All original variant members remain traceable",
  );
  for (const group of result.caseGroups) {
    const detail = result.detailGroups.find((detail) =>
      group.caseIds.every((id) => detail.caseIds.includes(id)),
    );
    for (const part of group.conditionParts) {
      assert(
        result.inlineConditionParts.includes(part) ||
          detail?.conditionParts.includes(part),
      );
    }
    for (const part of group.noteParts) {
      assert(
        result.inlineNoteParts.includes(part) ||
          detail?.noteParts.includes(part),
      );
    }
  }
  return result;
}
// A two-roll result is summarized once, with its roll count visible in the row.
{
  const data = facts();
  const source = rule("native:a", first);
  source.player.noteText = source.rolls[0].player.conditionText;
  source.rolls.push({ ...copy(source.rolls[0]), probability: 0.25 });
  data.drops.push(source);
  const p = presentation(data);
  assert.equal(p.quantitySummary, "最多2个");
  assert.equal(p.probabilitySummary, "至少获得1个：62.5%");
  assert(p.inlineNoteParts.includes("2次独立判定"));
  assert.equal(
    p.inlineConditionParts.filter((text) => text === "普通表适用时").length,
    1,
  );
  assert(
    !p.inlineNoteParts.includes("普通表适用时"),
    "A complete string that is both condition and note is displayed once as a condition",
  );
  assert.deepEqual(p.detailGroups, []);
  assert.equal(p.caseGroups[0].cases[0].displayRolls[0].rawRolls.length, 2);
}
// Equal outcomes from different actors share a display group, not a roll.
{
  const data = facts();
  data.drops.push(rule("native:a", first), rule("native:b", second));
  const p = presentation(data, "location", locationId);
  assert.equal(p.row.displayCases.length, 2);
  assert.equal(p.caseGroups.length, 1);
  assert.equal(p.caseGroups[0].cases.length, 2);
  assert.equal(p.caseGroups[0].variantGroups[0].members.length, 2);
  assert.equal(p.dropMonsters.length, 2);
  assert.deepEqual(p.detailGroups, []);
  assert.equal(p.probabilitySummary, "每次独立判定 50%");
}
// The same numeric chance is not enough to merge different mechanisms.
{
  const data = facts();
  data.drops.push(
    rule("native:a", first),
    rule("native:b", first, { probabilityKind: "conditional-rule" }),
  );
  const p = presentation(data);
  assert.equal(p.caseGroups.length, 2);
  assert.equal(p.detailGroups.length, 2);
  assert(p.detailGroups.every((group) => group.quantityText === null));
  assert(p.detailGroups.every((group) => group.probabilityText));
}
// Common conditions are outside; each remaining condition/value stays paired.
{
  const data = facts();
  const spring = rule("native:a", first, {
    condition: "春季",
    probability: 0.5,
  });
  const summer = rule("native:b", first, {
    condition: "夏季",
    probability: 0.25,
  });
  spring.player.conditionText = summer.player.conditionText = "区域开放时";
  data.drops.push(spring, summer);
  const p = presentation(data);
  assert(p.inlineConditionParts.includes("区域开放时"));
  assert.equal(p.detailGroups.length, 2);
  assert(
    p.detailGroups.every(
      (group) => !group.conditionParts.includes("区域开放时"),
    ),
  );
  assert.deepEqual(
    p.detailGroups.flatMap((group) => group.conditionParts).sort(),
    ["夏季", "春季"].sort(),
  );
}
// Equal player prose cannot erase different unparsed native conditions.
{
  const data = facts();
  data.drops.push(
    rule("native:a", first, {
      condition: "需额外条件",
      rawConditions: { query: "native-A" },
    }),
    rule("native:b", first, {
      condition: "需额外条件",
      rawConditions: { query: "native-B" },
    }),
  );
  const p = presentation(data);
  assert.equal(p.caseGroups.length, 2);
  assert.equal(p.detailGroups.length, 2);
  assert(
    p.detailGroups.every(
      (group) =>
        group.mechanismText &&
        group.quantityText === null &&
        group.probabilityText === null,
    ),
  );
  const ruleTextData = facts();
  const a = rule("native:a", first, { condition: "相同玩家条件" });
  const b = rule("native:b", first, { condition: "相同玩家条件" });
  a.conditionText = "RAW_QUERY_A";
  b.conditionText = "RAW_QUERY_B";
  ruleTextData.drops.push(a, b);
  const byRule = presentation(ruleTextData);
  assert.equal(
    byRule.caseGroups.length,
    2,
    "Rule-level and variant-level condition text remain independent semantic guards",
  );
  assert.equal(byRule.detailGroups.length, 2);
}
// A configured quantity is already visible; variants only explain differences.
{
  const data = facts();
  data.drops.push(
    rule("configured:spring", first, {
      condition: "生命50的指定变体",
      configuredQuantity: 2,
      season: "Spring",
    }),
    rule("configured:summer", first, {
      condition: "生命60的指定变体",
      configuredQuantity: 2,
      season: "Summer",
    }),
  );
  const p = presentation(data);
  assert.equal(p.caseGroups.length, 1);
  assert.equal(p.detailGroups.length, 1);
  const detail = p.detailGroups[0];
  assert.equal(detail.quantityText, null);
  assert.equal(detail.probabilityText, null);
  assert.equal(detail.variantGroups.length, 2);
  assert(
    detail.variantGroups.every(
      (variant) =>
        variant.quantityText === null && variant.probabilityText === null,
    ),
  );
  assert(
    detail.variantGroups.every((variant) => variant.conditionParts.length),
  );
  assert(p.inlineNoteParts.includes("不同候选的数量不叠加。"));
  assert(p.inlineNoteParts.every((note) => !note.includes("见详情")));
}
// A lone configured variant needs no extra disclosure when the row covers it.
{
  const data = facts();
  data.drops.push(
    rule("configured:only", first, {
      condition: "生命50的指定变体",
      configuredQuantity: 2,
      season: "Spring",
    }),
  );
  const p = presentation(data);
  assert.equal(p.detailGroups.length, 0);
  assert(p.inlineConditionParts.includes("生命50的指定变体"));
  assert(p.inlineConditionParts.includes("限Spring"));
}
// Native conditions may differ beyond equal readable variant summaries.
{
  const data = facts();
  const a = rule("configured:a", first, {
    condition: "指定变体",
    rawConditions: { settings: { Defense: 1 } },
    configuredQuantity: 1,
  });
  const b = rule("configured:b", first, {
    condition: "指定变体",
    rawConditions: { settings: { Defense: 2 } },
    configuredQuantity: 1,
  });
  data.drops.push(a, b);
  const p = presentation(data);
  assert.equal(p.detailGroups.length, 1);
  assert.equal(p.detailGroups[0].variantGroups.length, 2);
  assert(
    p.detailGroups[0].variantGroups.every((variant) => variant.mechanismText),
  );
}
console.log(
  "PASS combat reward presentation: inline independent rolls/notes, " +
    "native actor grouping, mechanism/condition isolation, sparse detail " +
    "deltas, configured quantities, opaque variant conditions and complete " +
    "native member coverage.",
);
