// Real, shared cooking target picker interactions for actual-artifact browser checks.
"use strict";
const assert = require("node:assert/strict");
const SearchChoice = require("./cooking-search-choice.cjs");
const Groups = require("./cooking-control-groups.cjs");
const advancedIds = [
  "Immunity",
  "AttackMultiplier",
  "WeaponSpeedMultiplier",
  "CriticalChanceMultiplier",
  "CriticalPowerMultiplier",
  "KnockbackMultiplier",
  "regenHealth",
  "regenEnergy",
];
const value = async (panel, id) =>
  Number(
    await panel
      .locator("[data-cooking-weight-id=" + JSON.stringify(id) + "]")
      .textContent(),
  );
async function press(locator) {
  await locator.click();
}
async function setWeight(panel, id, weight) {
  assert(
    Number.isSafeInteger(weight) && weight >= 1,
    "The browser helper edits a legal integer weight",
  );
  let current = await value(panel, id);
  assert(
    Math.abs(weight - current) <= 32,
    "Large integer boundaries belong to pure state checks, not synthetic UI writes",
  );
  const action = weight > current ? "increase" : "decrease";
  const button = panel.locator(
    "[data-cooking-weight-" + action + "=" + JSON.stringify(id) + "]",
  );
  while (current !== weight) {
    await press(button);
    current = await value(panel, id);
  }
  return current;
}
async function targetDraft(frame, ids, weights = {}) {
  const picker = frame.locator("#cooking-pair-config-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator("#cooking-pair-configure"));
  }
  const panel = picker.locator("#cooking-pair-config-panel");
  await panel.waitFor({ state: "visible" });
  assert.equal(
    await panel.locator("input[type=number]").count(),
    0,
    "Weights are readonly outputs with explicit step buttons",
  );
  for (const input of await panel.locator("[data-cooking-target-id]").all()) {
    const id = await input.getAttribute("data-cooking-target-id");
    const selected = ids.includes(id);
    if ((await input.isChecked()) !== selected) {
      if (!(await input.isVisible())) {
        await press(panel.locator("#cooking-pair-config-more"));
      }
      await press(input);
    }
  }
  for (const id of ids) {
    if (Object.hasOwn(weights, id)) {
      const row = panel.locator(
        "[data-cooking-target-row=" + JSON.stringify(id) + "]",
      );
      if (!(await row.isVisible())) {
        await press(panel.locator("#cooking-pair-config-more"));
      }
      await setWeight(panel, id, weights[id]);
    }
  }
  return panel;
}
async function applyTarget(frame, panel) {
  await press(panel.locator("#cooking-pair-config-apply"));
  await panel.waitFor({ state: "hidden" });
}
async function cancelTarget(frame, panel) {
  await press(panel.locator("#cooking-pair-config-cancel"));
  await panel.waitFor({ state: "hidden" });
}
async function resetPairing(frame) {
  const prior = await frame.evaluate(
    () => window.GuidePage.current().preferences.pairing,
  );
  const panel = await targetDraft(frame, [], {});
  const reset = panel.locator("#cooking-pair-config-reset");
  assert.equal(await reset.textContent(), "恢复默认");
  await press(reset);
  await applyTarget(frame, panel);
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().preferences.pairing),
    { ...prior, attributeIds: [], attributeWeights: {} },
  );
  assert.equal(
    await frame.locator("#cooking-pairingCandidates-table tbody tr").count(),
    0,
  );
}

async function assertResetDraft(frame, { waitQuery, leaveAndReturn }) {
  const origin = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  const conditions = await frame.evaluate(
    () => window.GuidePage.current().conditions,
  );
  assert(origin.pairing.attributeIds.length);
  assert.deepEqual(origin.pairing.excludedItemIds, []);
  assert.deepEqual(origin.pairing.excludedVariantIds, []);
  assert.deepEqual(origin.sorts.pairingCandidates, ["weightedScore", -1]);
  assert.equal(await frame.locator("#cooking-clear-pairing").count(), 0);
  const rowIds = () =>
    frame
      .locator("#cooking-pairingCandidates-table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
  async function apply(ids, weights) {
    const panel = await targetDraft(frame, ids, weights);
    await applyTarget(frame, panel);
    if (ids.length) {
      await waitQuery(frame);
    }
  }
  async function excludeBoth() {
    const itemId = await frame.evaluate(() => {
      const current = window.GuidePage.current();
      const app = window.GuidePage.application();
      const used = new Set(
        app
          .combinations(current.preferences, current.conditions)
          .rows.flatMap((row) => row.sourceSteps.map((step) => step.itemId)),
      );
      const directory = app.project(current.preferences, current.conditions)
        .catalogue.exclusionItems;
      return directory.find((entry) => !used.has(entry.id))?.id || null;
    });
    assert(
      itemId,
      "An unrelated actual Buff item exists for the reset fixture",
    );
    await SearchChoice.choose(frame, "exclusion", itemId);
    await waitQuery(frame);
    const selected = await frame.evaluate(() => {
      const current = window.GuidePage.current();
      const rows = window.GuidePage.application().combinations(
        current.preferences,
        current.conditions,
      ).rows;
      const shown = new Set(
        [
          ...document.querySelectorAll(
            "#cooking-pairingCandidates-table tbody tr",
          ),
        ].map((row) => row.dataset.recordId),
      );
      for (const row of rows.filter((row) => shown.has(row.id))) {
        const step =
          row.sourceSteps.find(
            (step) =>
              rows.filter((candidate) =>
                candidate.sourceSteps.some(
                  (source) => source.variantId === step.variantId,
                ),
              ).length < rows.length,
          ) || row.sourceSteps[0];
        if (step) {
          return { recordId: row.id, variantId: step.variantId };
        }
      }
      return null;
    });
    assert(selected);
    await press(
      frame.locator(
        "#cooking-pairingCandidates-table tr[data-record-id=" +
          JSON.stringify(selected.recordId) +
          "] .cooking-item-button",
      ),
    );
    await press(
      frame.locator(
        "#cooking-detail-body [data-combination-variant-id=" +
          JSON.stringify(selected.variantId) +
          "] [data-exclude-variant-id]",
      ),
    );
    await waitQuery(frame);
    const pairing = await frame.evaluate(
      () => window.GuidePage.current().preferences.pairing,
    );
    assert(pairing.excludedItemIds.includes(itemId));
    assert(pairing.excludedVariantIds.includes(selected.variantId));
    return { itemId, variantId: selected.variantId };
  }
  const excluded = await excludeBoth();
  for (const exit of ["cancel", "escape", "outside", "leave"]) {
    const before = await frame.evaluate(
      () => window.GuidePage.current().preferences,
    );
    const disk = await frame.evaluate(() =>
      localStorage.getItem(window.GuidePage.storageKey),
    );
    const rows = await rowIds();
    const query = await frame.evaluate(() =>
      window.GuidePage.queries.current("combinations"),
    );
    const panel = await targetDraft(
      frame,
      before.pairing.attributeIds,
      before.pairing.attributeWeights,
    );
    assert.equal(await panel.locator("#cooking-pair-config-reset").count(), 1);
    await press(panel.locator("#cooking-pair-config-reset"));
    assert.equal(
      await panel.locator("[data-cooking-target-id]:checked").count(),
      0,
    );
    assert(
      (
        await panel
          .locator("[data-cooking-weight-id]")
          .evaluateAll((nodes) => nodes.map((node) => node.textContent))
      ).every((value) => value === "1"),
    );
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      before,
    );
    assert.equal(
      await frame.evaluate(() =>
        localStorage.getItem(window.GuidePage.storageKey),
      ),
      disk,
    );
    assert.deepEqual(await rowIds(), rows);
    assert.deepEqual(
      await frame.evaluate(() =>
        window.GuidePage.queries.current("combinations"),
      ),
      query,
      "Draft reset never starts or cancels the applied query",
    );
    if (exit === "cancel") {
      await press(panel.locator("#cooking-pair-config-cancel"));
    } else if (exit === "escape") {
      await panel.locator("#cooking-pair-config-cancel").press("Escape");
    } else if (exit === "outside") {
      await press(
        frame.locator(
          "#cooking-pair-target-panel > .cooking-required-heading > strong",
        ),
      );
    } else {
      await leaveAndReturn();
    }
    await panel.waitFor({ state: "hidden" });
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      before,
    );
    assert.equal(
      await frame.evaluate(() =>
        localStorage.getItem(window.GuidePage.storageKey),
      ),
      disk,
    );
    assert.deepEqual(await rowIds(), rows);
  }
  await press(
    frame.locator(
      "#cooking-pairingCandidates-table th[data-column-id=weightedScore] .sort-button",
    ),
  );
  const beforeEmpty = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.deepEqual(beforeEmpty.sorts.pairingCandidates, ["weightedScore", 1]);
  await resetPairing(frame);
  const cleared = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.deepEqual(
    { ...cleared, pairing: beforeEmpty.pairing },
    beforeEmpty,
    "Applying an empty reset preserves sorting and every unrelated preference",
  );
  assert.notEqual(
    await frame.evaluate(
      () => window.GuidePage.queries.current("combinations").status,
    ),
    "running",
  );
  await Groups.restoreExclusions(frame);
  await apply(origin.pairing.attributeIds, origin.pairing.attributeWeights);
  await excludeBoth();
  const beforeRetarget = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  let panel = await targetDraft(
    frame,
    origin.pairing.attributeIds,
    origin.pairing.attributeWeights,
  );
  await press(panel.locator("#cooking-pair-config-reset"));
  panel = await targetDraft(frame, ["Speed"], { Speed: 2 });
  await applyTarget(frame, panel);
  await waitQuery(frame);
  const retargeted = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.deepEqual(retargeted.pairing, {
    ...beforeRetarget.pairing,
    attributeIds: ["Speed"],
    attributeWeights: { Speed: 2 },
  });
  assert.deepEqual(
    retargeted.sorts.pairingCandidates,
    beforeRetarget.sorts.pairingCandidates,
  );
  assert.deepEqual(
    {
      ...retargeted,
      pairing: origin.pairing,
      sorts: {
        ...retargeted.sorts,
        pairingCandidates: origin.sorts.pairingCandidates,
      },
    },
    origin,
  );
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().conditions),
    conditions,
  );
  await Groups.restoreExclusions(frame);
  await apply(origin.pairing.attributeIds, origin.pairing.attributeWeights);
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().preferences),
    origin,
  );
  assert(!Object.hasOwn(origin.pairing, "clearExclusions"));
  return {
    internalOnly: true,
    excluded,
    draftDoesNotWriteOrQuery: true,
    cancel: true,
    escape: true,
    outside: true,
    leave: true,
    applyClearsTargetsWeightsPreservesExclusions: true,
    emptyApplyPreservesSort: true,
    resetThenSelectCalculates: true,
    unrelatedPreferencesAndConditionsPreserved: true,
    restored: true,
  };
}
module.exports = {
  applyTarget,
  cancelTarget,
  advancedIds,
  targetDraft,
  setWeight,
  value,
  press,
  resetPairing,
  assertResetDraft,
};
