"use strict";

const assert = require("node:assert/strict");
const { sortTo } = require("./list-controls.cjs");

const visible = (locator) => locator.filter({ visible: true });

async function fishingMealSnapshot(page) {
  const snapshot = await page.waitForFunction(() => {
    const shown = (element) => element.getBoundingClientRect().width > 0;
    const counter = Array.from(
      document.querySelectorAll("[data-planning-result-count]"),
    ).find(shown);
    const count = counter?.innerText.trim();
    const rows = Array.from(
      document.querySelectorAll("[data-planning-row]"),
    ).filter(shown);
    // 原版钓鱼预设有 20 个按序排列的组合，全部在第一页。
    if (
      count !== "共 20 条结果" ||
      rows.length !== 20 ||
      !rows.some((row) => row.innerText.includes("海泡布丁"))
    ) {
      return null;
    }
    return {
      count,
      ids: rows.map((row) => row.getAttribute("data-planning-row")).sort(),
    };
  });
  return snapshot.jsonValue();
}

async function verifyMealContributions(page) {
  const press = (label) =>
    visible(page.getByText(label, { exact: true })).click();
  const search = visible(
    page.getByLabel("搜索搭配中的料理或口味", { exact: true }),
  ).locator("input");
  await press("采矿");
  await search.fill("香辣鳗鱼 ＋ 三倍浓缩咖啡");
  const name = "香辣鳗鱼 ＋ 三倍浓缩咖啡";
  const row = visible(page.locator("[data-planning-row]")).filter({
    has: page.getByText(name, { exact: true }),
  });
  const summary = row.getByRole("table", { name: "成员贡献与总计" }).first();
  await summary.waitFor();
  assert.deepEqual(await summary.getByRole("columnheader").allTextContents(), [
    "属性",
    "香辣鳗鱼",
    "三倍浓缩咖啡",
    "总计",
  ]);
  const cells = (label) =>
    summary
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: label, exact: true }),
      })
      .getByRole("cell")
      .allTextContents();
  assert.deepEqual(await cells("速度"), ["+1", "+1", "+2"]);
  assert.deepEqual(await cells("运气"), ["+1", "—", "+1"]);
  assert.deepEqual(await cells("目标时长"), ["7:00", "4:12", "共同 4:12"]);
  const box = await summary.boundingBox();
  const total = await summary
    .getByRole("columnheader", { name: "总计" })
    .boundingBox();
  assert(total.x + total.width <= box.x + box.width + 1);
  await row.getByText("查看明细", { exact: true }).click();
  assert.match(await row.innerText(), /123/);
  assert.match(await row.innerText(), /54/);
  await row.getByText("收起明细", { exact: true }).click();
  await press("调整目标");
  const dialog = visible(page.getByRole("dialog", { name: "调整目标" }));
  const weights = dialog.getByText(/调整排序权重/);
  await weights.click();
  const speed = dialog
    .getByLabel("速度 权重", { exact: true })
    .locator("input");
  assert.equal(await speed.inputValue(), "3");
  const footer = dialog.getByText("应用目标", { exact: true });
  const footerBox = await footer.boundingBox();
  assert(footerBox.y + footerBox.height <= page.viewportSize().height + 1);
  await dialog.getByLabel("提高速度权重", { exact: true }).click();
  await dialog.getByText("取消", { exact: true }).click();
  await visible(page.getByText("运气 ×5、速度 ×3", { exact: true })).waitFor();
  await press("调整目标");
  await weights.click();
  await speed.fill("4");
  await footer.click();
  await visible(page.getByText("运气 ×5、速度 ×4", { exact: true })).waitFor();
  assert.match(await row.innerText(), /加权得分\s*13/);
  await press("调整目标");
  await dialog.getByLabel("采矿", { exact: true }).click();
  await dialog.getByLabel("攻击", { exact: true }).click();
  await footer.click();
  await search.fill("魔法糖冰棍 ＋ 三倍浓缩咖啡");
  const many = visible(page.locator("[data-planning-row]")).filter({
    has: page.getByText("魔法糖冰棍 ＋ 三倍浓缩咖啡", { exact: true }),
  });
  await many.getByText(/另 1 项目标见明细/).waitFor();
  const attrs = await many.getByRole("rowheader").allTextContents();
  assert.deepEqual(attrs, ["运气", "速度", "采矿", "目标时长"]);
  await many.getByText("查看明细", { exact: true }).click();
  await many.getByRole("rowheader", { name: "攻击", exact: true }).waitFor();
  const toggle = visible(page.locator('[aria-label="切换为列表展示"]'));
  await toggle.click();
  const table = visible(page.getByRole("table", { name: "生效料理列表" }));
  assert.deepEqual(await table.getByRole("columnheader").allTextContents(), [
    "生效料理",
    "运气",
    "速度",
    "采矿",
    "攻击",
    "目标时长",
    "加权得分",
    "即时生命",
    "即时体力",
    "效果限制",
  ]);
  assert.match(
    await many.locator('[data-planning-column="goal-Attack"]').innerText(),
    /\+5/,
  );
  assert.equal(await table.getByText("查看明细", { exact: true }).count(), 0);
  await visible(page.locator('[aria-label="切换为卡片展示"]')).click();
  await many.getByRole("rowheader", { name: "攻击", exact: true }).waitFor();
  await sortTo(page, "结果排序", "共同持续时间");
  await many.waitFor();
  await press("钓鱼");
  await search.fill("");
  await press("调整目标");
  assert.equal(await weights.count(), 0);
  await dialog.getByText("取消", { exact: true }).click();
  await fishingMealSnapshot(page);
}

module.exports = { fishingMealSnapshot, verifyMealContributions };
