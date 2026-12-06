"use strict";

const assert = require("node:assert/strict");

function expectedRewardSummary(rows) {
  const key = (row) =>
    JSON.stringify([
      row.kind,
      row.specialToken ?? null,
      row.rules.map((rule) => rule.id).sort(),
    ]);
  const count = (scope) => {
    const selected = scope
      ? rows.filter((row) =>
          row.rules.some((rule) => rule.rule.player.scope === scope),
        )
      : rows;
    const itemIds = [
      ...new Set(
        selected.filter((row) => row.kind === "item").map((row) => row.itemId),
      ),
    ].sort();
    return {
      itemIds,
      itemCount: itemIds.length,
      queryCount: new Set(
        selected.filter((row) => row.kind === "unresolved-item-query").map(key),
      ).size,
      specialRuleCount: new Set(
        selected.filter((row) => row.kind === "special-token").map(key),
      ).size,
    };
  };
  const specific = count("specific");
  const common = count("common");
  return {
    specific,
    common,
    all: count(null),
    sharedItemIds: specific.itemIds.filter((id) => common.itemIds.includes(id)),
  };
}
function assertRewardSummary(summary, rows) {
  const expected = expectedRewardSummary(rows);
  for (const scope of ["specific", "common", "all"]) {
    assert.deepEqual(
      [...summary[scope].itemIds].sort(),
      expected[scope].itemIds,
    );
    for (const count of ["itemCount", "queryCount", "specialRuleCount"]) {
      assert.equal(
        summary[scope][count],
        expected[scope][count],
        scope + "/" + count,
      );
    }
    assert.equal(
      new Set(summary[scope].itemIds).size,
      summary[scope].itemIds.length,
    );
  }
  assert.deepEqual([...summary.sharedItemIds].sort(), expected.sharedItemIds);
  assert.equal(typeof summary.countText, "string");
  assert(summary.countText.length > 0);
}

module.exports = { assertRewardSummary };
