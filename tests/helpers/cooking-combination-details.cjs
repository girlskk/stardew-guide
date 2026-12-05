"use strict";
const assert = require("node:assert/strict");

async function assertIndependentQualityExclusion(frame, { waitQuery }) {
  const chosen = await frame.evaluate(() => {
    const current = window.GuidePage.current();
    const app = window.GuidePage.application();
    const view = app.project(current.preferences, current.conditions);
    const rows = app.combinations(current.preferences, current.conditions).rows;
    const shown = new Set(
      [
        ...document.querySelectorAll(
          "#cooking-pairingCandidates-table tbody tr",
        ),
      ].map((row) => row.dataset.recordId),
    );
    for (const row of rows.filter((row) => shown.has(row.id))) {
      for (const step of row.sourceSteps) {
        const item = view.data.items.find((item) => item.id === step.itemId);
        const selected = item.variants.find(
          (variant) => variant.id === step.variantId,
        );
        const other = item.variants.find(
          (variant) =>
            ["0", "2"].includes(variant.qualityId) &&
            variant.qualityId !== selected.qualityId &&
            rows.some((row) =>
              row.sourceSteps.some((step) => step.variantId === variant.id),
            ),
        );
        if (["0", "2"].includes(selected.qualityId) && other) {
          return {
            recordId: row.id,
            itemId: item.id,
            variantId: selected.id,
            qualityId: selected.qualityId,
            otherVariantId: other.id,
            otherQualityId: other.qualityId,
          };
        }
      }
    }
    throw Error(
      "No displayed normal/gold member has another usable quality for the selected goals",
    );
  });
  const press = async (locator) => locator.click();
  const before = await frame.evaluate(
    () => window.GuidePage.current().preferences.pairing,
  );
  await press(
    frame.locator(
      "#cooking-pairingCandidates-table tr[data-record-id=" +
        JSON.stringify(chosen.recordId) +
        "] .cooking-item-button",
    ),
  );
  const modal = frame.locator("#cooking-detail-dialog");
  assert.equal(
    await modal.locator("#cooking-detail-title").textContent(),
    "搭配详情",
  );
  assert.equal(await modal.locator("[data-exclude-item-id]").count(), 0);
  assert.equal(
    await modal
      .getByRole("button", { name: "暂不使用此品质", exact: true })
      .count(),
    0,
  );
  for (const member of await modal
    .locator("[data-combination-variant-id]")
    .all()) {
    assert.equal(await member.locator("[data-exclude-variant-id]").count(), 1);
    assert.equal(
      await member
        .getByRole("button", { name: "暂不使用此料理", exact: true })
        .count(),
      1,
    );
  }
  await press(
    modal.locator(
      "[data-combination-variant-id=" +
        JSON.stringify(chosen.variantId) +
        "] [data-exclude-variant-id]",
    ),
  );
  await waitQuery(frame);
  assert(await modal.isHidden());
  const actual = await frame.evaluate((chosen) => {
    const current = window.GuidePage.current();
    const rows = window.GuidePage.application().combinations(
      current.preferences,
      current.conditions,
    ).rows;
    return {
      pairing: current.preferences.pairing,
      selectedAbsent: rows.every((row) =>
        row.sourceSteps.every((step) => step.variantId !== chosen.variantId),
      ),
      otherPresent: rows.some((row) =>
        row.sourceSteps.some(
          (step) => step.variantId === chosen.otherVariantId,
        ),
      ),
    };
  }, chosen);
  assert(actual.pairing.excludedVariantIds.includes(chosen.variantId));
  assert.deepEqual(actual.pairing.excludedItemIds, before.excludedItemIds);
  assert.equal(actual.selectedAbsent, true);
  assert.equal(
    actual.otherPresent,
    true,
    "Excluding one displayed quality keeps the other quality usable",
  );
  const chip = frame.locator(
    "#cooking-pair-exclusions [data-excluded-variant-id=" +
      JSON.stringify(chosen.variantId) +
      "]",
  );
  assert.equal(await chip.count(), 1);
  await press(chip.locator("button"));
  await waitQuery(frame);
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().preferences.pairing),
    before,
  );
  return {
    ...chosen,
    title: "搭配详情",
    singleVariantAction: true,
    otherQualityUsable: true,
    chipRestored: true,
  };
}
module.exports = { assertIndependentQualityExclusion };
