/* 使用原版配置操作可见的恢复规划。 */
"use strict";

const assert = require("node:assert/strict");
const { readSortCycle, sortControl, sortTo } = require("./list-controls.cjs");

const visible = (locator) => locator.filter({ visible: true });

module.exports = async function verifyRecovery(page, openPlanningCondition) {
  const rows = visible(page.locator("[data-planning-row]"));
  const resultCount = visible(page.locator("[data-planning-result-count]"));
  const input = visible(
    page.getByPlaceholder("搜索食物或口味", { exact: true }),
  ).locator("input");
  const button = (label) =>
    visible(page.locator("taro-button-core")).filter({
      hasText: new RegExp("^" + label + "$"),
    });
  const ordinary = (name) =>
    rows.filter({
      has: page.getByText(new RegExp("^" + name + "（普通(?:品质)?）$")),
    });
  const sorter = sortControl(page, "结果排序");

  async function checkDescending(mode, unit) {
    await sortTo(page, "结果排序", mode);
    const metrics = rows.getByText(unit);
    await metrics.first().waitFor();
    const values = (await metrics.allTextContents()).map((text) => {
      const match = text.replaceAll(",", "").match(/^\s*(\d+(?:\.\d+)?)/);
      assert(match, mode + ": " + text);
      return Number(match[1]);
    });
    assert(new Set(values).size > 1, mode + "必须实际比较多种恢复量或性价比");
    assert.deepEqual(
      values,
      [...values].sort((a, b) => b - a),
      mode,
    );
    return values.length;
  }

  await sorter.waitFor();
  const startCount = await resultCount.innerText();
  assert.match(startCount, /共 [1-9]\d* 条结果/);
  assert.deepEqual(await readSortCycle(sorter), [
    "性价比",
    "单份回血量",
    "单份回能量",
  ]);
  const measured = {
    efficiency: await checkDescending("性价比", /^\s*[\d,.]+\s*生命／100g$/),
    health: await checkDescending("单份回血量", /^\s*[\d,.]+\s*生命／份$/),
    energy: await checkDescending("单份回能量", /^\s*[\d,.]+\s*能量／份$/),
  };
  assert.equal(await button("回血").count(), 0);
  assert.equal(await button("回能量").count(), 0);

  await sortTo(page, "结果排序", "性价比");
  await input.fill("沙拉");
  const salad = ordinary("沙拉");
  await salad.getByText("22.73 生命／100g", { exact: true }).waitFor();
  assert.match(await salad.innerText(), /回血\s*50\s+回能\s*113/);
  assert.match(await salad.innerText(), /星之果实酒吧[^\n]*220\s*g／份/);
  await salad.getByText("查看明细", { exact: true }).click();
  const exchange = salad.getByRole("group", {
    name: "沙漠节 · 莉亚摊位",
    exact: true,
  });
  await exchange.waitFor();
  assert.match(await exchange.innerText(), /20\s*×\s*卡利科三花蛋/);
  assert.doesNotMatch(await exchange.innerText(), /\b0\s*g\b/);
  await salad.getByText("收起明细", { exact: true }).click();
  await button("回能量").click();
  await salad.getByText("51.36 能量／100g", { exact: true }).waitFor();
  await button("吃掉已有物品").click();
  await salad.getByText("102.73 能量／100g", { exact: true }).waitFor();
  await button("回血").click();
  await salad.getByText("45.45 生命／100g", { exact: true }).waitFor();
  assert.match(await salad.innerText(), /110\s*g／份/);

  await visible(page.locator("#recovery-result-view-toggle")).click();
  const table = visible(page.locator("[data-planning-result-list]"));
  await table.waitFor();
  assert.deepEqual(
    await table.locator('[role="columnheader"]').allTextContents(),
    ["食物", "单份回血", "单份回能", "生命／100g", "放弃售价", "食用影响"],
  );
  assert.deepEqual(
    await ordinary("沙拉").locator('[role="cell"]').allTextContents(),
    ["50", "113", "45.45", "110 g／份", "保留普通食物和饮品增益"],
  );
  assert.equal(await table.getByText("查看明细", { exact: true }).count(), 0);
  await button("商店购买").click();
  assert.deepEqual(await table.getByRole("columnheader").allTextContents(), [
    "食物",
    "单份回血",
    "单份回能",
    "生命／100g",
    "购买单价",
    "商店",
    "供货方式",
    "食用影响",
  ]);
  assert.equal(
    await ordinary("沙拉")
      .locator('[data-planning-column="price"]')
      .innerText(),
    "220 g／份",
  );
  assert.match(
    await ordinary("沙拉").locator('[data-planning-column="shop"]').innerText(),
    /星之果实酒吧/,
  );
  await button("吃掉已有物品").click();
  await visible(page.locator("#recovery-result-view-toggle")).click();
  await salad.getByText("45.45 生命／100g", { exact: true }).waitFor();

  await input.fill("奶酪");
  const cheese = ordinary("奶酪");
  await cheese.getByText("24.35 生命／100g", { exact: true }).waitFor();
  assert.match(await cheese.innerText(), /回血\s*56\s+回能\s*125/);
  await button("商店购买").click();
  await cheese.waitFor({ state: "hidden" });
  await sortTo(page, "结果排序", "单份回血量");
  await cheese.getByText("56 生命／份", { exact: true }).waitFor();
  assert.match(await cheese.innerText(), /暂无可比较的金币报价/);
  await input.fill("香辣鳗鱼");
  await ordinary("香辣鳗鱼").waitFor();
  const conditions = await openPlanningCondition(page, "recovery");
  const preserve = conditions.getByLabel("保留增益", { exact: true });
  const unrestricted = conditions.getByLabel("不限", { exact: true });
  assert.equal(await unrestricted.getAttribute("aria-pressed"), "true");
  await preserve.click();
  assert.equal(await unrestricted.getAttribute("aria-pressed"), "false");
  assert.equal(await preserve.getAttribute("aria-pressed"), "true");
  await conditions.getByText("取消", { exact: true }).click();
  await ordinary("香辣鳗鱼").waitFor();
  await openPlanningCondition(page, "recovery");
  assert.equal(await preserve.getAttribute("aria-pressed"), "false");
  await preserve.click();
  await conditions.getByText("应用", { exact: true }).click();
  await visible(page.getByText("共 0 条结果", { exact: true })).waitFor();
  await visible(page.locator("#planning-condition-recovery"))
    .getByText("已保留普通食物和饮品增益", { exact: true })
    .waitFor();
  await input.fill("奶酪");
  await cheese.getByText("56 生命／份", { exact: true }).waitFor();
  await input.fill("香辣鳗鱼");
  await openPlanningCondition(page, "recovery");
  assert.equal(await preserve.getAttribute("aria-pressed"), "true");
  await conditions.getByText("重置", { exact: true }).click();
  await conditions.getByText("应用", { exact: true }).click();
  await ordinary("香辣鳗鱼").waitFor();
  await input.fill("生命药水");
  const full = ordinary("生命药水");
  await full.getByText("回满生命", { exact: true }).waitFor();
  await visible(
    page.getByText("回满生命（按当前缺口）", { exact: true }),
  ).waitFor();
  await sortTo(page, "结果排序", "性价比");
  await full.waitFor({ state: "hidden" });
  await input.fill("不存在的恢复补给");
  await visible(page.getByText("共 0 条结果", { exact: true })).waitFor();
  await visible(
    page.getByText("没有符合条件的结果", { exact: true }),
  ).waitFor();
  await visible(page.getByLabel("清空搜索", { exact: true })).click();
  await visible(page.getByText(startCount, { exact: true })).waitFor();
  return { initialCount: startCount, measured };
};
