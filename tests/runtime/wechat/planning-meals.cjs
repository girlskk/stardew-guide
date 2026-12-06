"use strict";

const assert = require("node:assert/strict");

module.exports = function mealChecks({
  eventually,
  report,
  returnTo,
  tapButton,
}) {
  async function verifyMealPages(app) {
    const origin = await app.currentPage();
    const visited = async (title, route, verify) => {
      report.current = { title, route, stage: "进入页面" };
      const page = await app.navigateTo(route);
      try {
        const facts = await verify(page);
        report.pages.push({ title, route, ...facts });
      } finally {
        if ((await app.currentPage())?.path === page.path) {
          await returnTo(app, origin);
        }
      }
    };
    const rowText = (page, pattern) =>
      eventually(async () => {
        const first = await page.$("view[class*=mobile-module__smallSpacing]");
        if (!first) {
          return null;
        }
        const value = await first.text();
        return pattern.test(value) && value;
      });
    const inspectTable = async (page, id) => {
      const toggle = await eventually(() => page.$(`#${id}`));
      await toggle.tap();
      const table = await eventually(() =>
        page.$("scroll-view[class*=results-module__scroll]"),
      );
      const header = await eventually(() =>
        table.$("view[class*=results-module__header]"),
      );
      const labels = await Promise.all(
        (await header.$$("text")).map((label) => label.text()),
      );
      const text = await table.text();
      assert.doesNotMatch(text, /查看明细|收起明细/);
      await toggle.tap();
      await eventually(
        async () =>
          !(await page.$("scroll-view[class*=results-module__scroll]")),
      );
      return { labels, text };
    };
    await visited("料理搭配", "/meals/pages/pairing/index", async (page) => {
      report.current.stage = "采矿搭配";
      await tapButton(page, /^采矿$/);
      const search = await eventually(() =>
        page.$('input[placeholder="搜索搭配中的料理或口味"]'),
      );
      await search.input("香辣鳗鱼 ＋ 三倍浓缩咖啡");
      const card = await rowText(
        page,
        /香辣鳗鱼.*三倍浓缩咖啡.*总计.*运气.*速度/s,
      );
      assert.match(card, /速度\s*\+1\s*\+1\s*\+2/);
      assert.match(card, /7:00\s*4:12\s*共同\s*4:12/);
      report.current.stage = "对照列坐标";
      const header = await page.$("view[class*=pairing-module__matrixHeader]");
      const columns = await header.$$("view");
      assert.equal(columns.length, 4);
      const positions = await Promise.all(
        columns.map((column) => column.offset()),
      );
      const last = await columns[3].size();
      assert(positions.every((p, i) => !i || p.left > positions[i - 1].left));
      assert(
        positions[3].left + last.width <= report.simulator.windowWidth + 1,
      );
      await tapButton(page, "查看明细");
      await rowText(page, /123/);
      report.current.stage = "目标草稿";
      await tapButton(page, /^调整目标$/);
      await tapButton(page, /调整排序权重/);
      const speed = await eventually(() => page.$("#meal-weight-Speed"));
      assert.equal(await speed.value(), "3");
      await speed.input("4");
      await tapButton(page, "应用目标");
      await rowText(page, /加权得分\s*13/);
      const comparison = await inspectTable(page, "meal-result-view-toggle");
      for (const label of [
        "运气",
        "速度",
        "目标时长",
        "加权得分",
        "即时生命",
        "即时体力",
      ]) {
        assert(comparison.labels.includes(label), label);
      }
      assert.match(comparison.text, /香辣鳗鱼.*\+2.*4:12.*13/s);
      return {
        members: ["香辣鳗鱼", "三倍浓缩咖啡"],
        speedTotal: 2,
        jointDuration: "4:12",
        columnLeftPx: positions.map((p) => Math.round(p.left)),
        updatedScore: 13,
      };
    });
    await visited("恢复性价比", "/meals/pages/recovery/index", async (page) => {
      report.current.stage = "恢复量与排序";
      const input = await eventually(() =>
        page.$('input[placeholder="搜索食物或口味"]'),
      );
      await input.input("沙拉");
      const salad = async (pattern) =>
        eventually(async () => {
          for (const node of (
            await page.$$("view[class*=mobile-module__smallSpacing]")
          ).slice(0, 30)) {
            const value = await node.text();
            if (/沙拉（普通）/.test(value) && pattern.test(value)) {
              return value;
            }
          }
          return null;
        });
      await salad(/22\.7\d*\s*生命／100g/);
      const comparison = await inspectTable(
        page,
        "recovery-result-view-toggle",
      );
      assert.deepEqual(comparison.labels, [
        "食物",
        "单份回血",
        "单份回能",
        "生命／100g",
        "购买单价",
        "商店",
        "供货方式",
        "食用影响",
      ]);
      assert.match(
        comparison.text,
        /沙拉（普通）.*50.*113.*22\.7.*220\s*g／份/s,
      );
      await tapButton(page, /^回能量$/);
      await salad(/51\.3\d*\s*能量／100g|51\.4\s*能量／100g/);
      await tapButton(page, "吃掉已有物品");
      await salad(/102\.(?:7|73)\s*能量／100g/);
      await tapButton(page, /^性价比$/);
      await salad(/50\s*生命／份/);
      await tapButton(page, /^单份回血量$/);
      await salad(/113\s*能量／份/);
      await tapButton(page, /^单份回能量$/);
      await salad(/102\.(?:7|73)\s*能量／100g/);
      return {
        sorts: ["性价比", "单份回血量", "单份回能量"],
        purchase: 220,
        sale: 110,
        health: 50,
        energy: 113,
      };
    });
    delete report.current;
    assert.deepEqual(report.errors, []);
  }

  return { verifyMealPages };
};
