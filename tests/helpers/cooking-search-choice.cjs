// Actual cooking search-choice controls. Native IDs select options; text stays a draft.
"use strict";
const assert = require("node:assert/strict");

const controls = Object.freeze({
  ingredient: {
    input: "cooking-ingredient-item",
    popup: "cooking-ingredient-popup",
    list: "cooking-ingredient-options",
  },
  exclusion: {
    input: "cooking-pair-exclude-item",
    popup: "cooking-pair-exclude-popup",
    list: "cooking-pair-exclude-options",
  },
});
async function press(locator) {
  await locator.click();
}
async function openChoice(frame, kind, { query = "" } = {}) {
  const spec = controls[kind];
  assert(spec, "Known cooking search-choice");
  const input = frame.locator("#" + spec.input);
  const popup = frame.locator("#" + spec.popup);
  const list = frame.locator("#" + spec.list);
  assert.equal(await input.getAttribute("role"), "combobox");
  assert.equal(await input.evaluate((node) => node.tagName), "INPUT");
  await press(input);
  await popup.waitFor({ state: "visible" });
  await input.fill(query);
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  return { input, popup, list };
}
async function optionIds(frame, kind, { query = "" } = {}) {
  const { list } = await openChoice(frame, kind, { query });
  return list
    .locator("[role=option][data-cooking-choice-id]")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.cookingChoiceId));
}
async function choose(frame, kind, id, { query = "" } = {}) {
  assert.equal(typeof id, "string");
  assert(id);
  const control = await openChoice(frame, kind, { query });
  const option = control.list.locator(
    "[role=option][data-cooking-choice-id=" + JSON.stringify(id) + "]",
  );
  assert.equal(
    await option.count(),
    1,
    "One actual native choice " + kind + "/" + id,
  );
  await press(option);
  await control.popup.waitFor({ state: "hidden" });
  assert.equal(
    await control.input.inputValue(),
    "",
    "Choice clears search draft",
  );
  const preferences = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  if (kind === "ingredient") {
    assert.equal(preferences.recipe.ingredientId, id);
  } else {
    assert(preferences.pairing.excludedItemIds.includes(id));
  }
  return control;
}
async function clearIngredient(frame) {
  const selected = await frame.evaluate(
    () => window.GuidePage.current().preferences.recipe.ingredientId,
  );
  if (selected) {
    await press(frame.locator("#cooking-ingredient-clear"));
  }
  assert.equal(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.recipe.ingredientId,
    ),
    "",
  );
  assert(await frame.locator("#cooking-ingredient-popup").isHidden());
  return !!selected;
}
module.exports = {
  controls,
  press,
  openChoice,
  optionIds,
  choose,
  clearIngredient,
};
