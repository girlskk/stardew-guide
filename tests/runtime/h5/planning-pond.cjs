"use strict";

const assert = require("node:assert/strict");

module.exports = function pondChecks({
  openPlanningCondition,
  option,
  panelButton,
  visible,
}) {
  const pondTarget = (page) => visible(page.locator("#pond-material-target"));
  const targetSearch = (page) =>
    visible(page.getByPlaceholder("搜索目标材料", { exact: true })).locator(
      "input",
    );
  const targetOption = (page, id) =>
    visible(page.locator(`[data-pond-target-id=${JSON.stringify(id)}]`));

  async function verifyTargetSections(page, samples, sizes) {
    const trigger = pondTarget(page);
    const initial = await trigger.innerText();
    await trigger.click();
    const sections = visible(page.locator("[data-pond-target-section]"));
    await sections.first().waitFor();
    const order = await sections.evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-pond-target-section")),
    );
    assert(
      order.includes("priority") &&
        order.indexOf("priority") < order.indexOf("other"),
      order,
    );
    if (sizes) {
      for (const [section, expected] of Object.entries(sizes)) {
        const area = visible(
          page.locator(`[data-pond-target-section="${section}"]`),
        );
        assert.equal(
          await area.locator("[data-pond-target-id]").count(),
          expected,
          section,
        );
      }
    }
    for (const [id, name, section] of samples) {
      await targetSearch(page).fill(name);
      const option = targetOption(page, id);
      if (!section) {
        await option.waitFor({ state: "hidden" });
        await visible(
          page.getByText("没有匹配的材料", { exact: true }),
        ).waitFor();
        continue;
      }
      await option.waitFor();
      assert((await option.innerText()).includes(name));
      assert.equal(
        await option
          .locator("xpath=ancestor::*[@data-pond-target-section][1]")
          .getAttribute("data-pond-target-section"),
        section,
        name,
      );
    }
    await visible(page.getByLabel("关闭目标产物", { exact: true })).click();
    await targetSearch(page).waitFor({ state: "hidden" });
    assert.equal(await trigger.innerText(), initial);
  }

  async function choosePondTarget(page, id, name) {
    await pondTarget(page).click();
    if (name) {
      await targetSearch(page).fill(name);
    }
    await targetOption(page, id).click();
    await targetSearch(page).waitFor({ state: "hidden" });
  }

  async function verifyVanillaPondSource(page, key) {
    const filters = await openPlanningCondition(page, key);
    const sources = filters.getByRole("group", { name: "鱼种来源" });
    assert.equal(await sources.count(), 0, "Only the original pond source");
    await filters.getByRole("group", { name: "鱼群数量" }).waitFor();
    await filters.getByText("取消", { exact: true }).click();
    await visible(page.getByText(/^共 [1-9][\d,]* 条结果$/)).waitFor();
  }

  async function applyPondPopulation(page, key, population) {
    const panel = await openPlanningCondition(page, key);
    const group = panel.getByRole("group", { name: "鱼群数量", exact: true });
    await option(group, population).click();
    await group
      .locator(`[aria-label="${population}"][aria-pressed="true"]`)
      .waitFor();
    await panelButton(panel, "应用").click();
    await panel.waitFor({ state: "hidden" });
  }

  async function verifyDiamondGroups(page, mode) {
    const groups = visible(page.locator("[data-planning-group]"));
    const expected = mode === "material" ? ["72"] : ["158", "161"];
    await visible(
      page.locator(
        `[data-planning-group=${JSON.stringify(JSON.stringify([mode, expected[0]]))}]`,
      ),
    ).waitFor();
    assert.equal(await visible(page.locator("[data-planning-row]")).count(), 2);
    assert.deepEqual(
      (
        await groups.evaluateAll((nodes) =>
          nodes.map((n) => n.getAttribute("data-planning-group")),
        )
      ).sort(),
      expected.map((id) => JSON.stringify([mode, id])).sort(),
    );
    for (const [fishId, name] of [
      ["158", "石鱼"],
      ["161", "冰柱鱼"],
    ]) {
      const groupKey = JSON.stringify([
        mode,
        mode === "material" ? "72" : fishId,
      ]);
      const group = visible(
        page.locator(`[data-planning-group=${JSON.stringify(groupKey)}]`),
      );
      assert(
        (
          await group.locator("[data-planning-group-title]").innerText()
        ).includes(mode === "material" ? "钻石" : name),
      );
      const key = JSON.stringify([fishId, "72"]);
      const row = group.locator(`[data-planning-row=${JSON.stringify(key)}]`);
      assert.match(await row.innerText(), /9\s*条/);
      assert.match(await row.innerText(), /0\.73\s*%/);
      assert.match(await row.innerText(), /0\.01\s*份[／/]塘[／/]日/);
    }
  }

  return {
    verifyTargetSections,
    choosePondTarget,
    verifyVanillaPondSource,
    applyPondPopulation,
    verifyDiamondGroups,
  };
};
