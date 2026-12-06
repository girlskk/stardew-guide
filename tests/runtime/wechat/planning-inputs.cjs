"use strict";

const assert = require("node:assert/strict");
const {
  livestockComparisonHeaders,
} = require("../../fixtures/mobile-planning.cjs");

const equipmentRoute = "/equipment/pages/compare/index";
const livestockRoute = "/livestock/pages/farm/index";
const mealRoute = "/meals/pages/pairing/index";

module.exports = async function verifyPlanningInputs({
  check,
  open,
  settle,
  text,
  button,
  tap,
  find,
  search,
  choose,
  data,
}) {
  function content(page, expected) {
    return settle(String(expected), async () => {
      const body = await text(page);
      return (
        (typeof expected === "string"
          ? body.includes(expected)
          : expected.test(body)) && body
      );
    });
  }

  async function openConditions(page, key) {
    const id = "#planning-condition-" + key;
    await (await find(page, id)).tap();
    await find(page, id + "-panel");
  }

  async function findExclusion(page, name) {
    const input = await find(
      page,
      'input[placeholder="查找要排除的料理或口味"]',
    );
    await input.input(name);
  }

  async function fillNumber(page, label, value) {
    const input = await settle(`数字字段 ${label}`, async () => {
      for (const field of await page.$$(
        "view[class*=mobile-module__setting]",
      )) {
        const caption = await field.$(
          "text[class*=mobile-module__settingLabel]",
        );
        if ((await caption?.text())?.trim() === label) {
          return field.$("input");
        }
      }
      return null;
    });
    const valueText = String(value);
    await input.input(valueText);
    await input.trigger("blur", { value: valueText });
    return input;
  }

  async function resultCount(page, match = () => true) {
    const result = await settle("规划结果数量", async () => {
      const body = await text(page);
      if (body.includes("正在计算匹配组合")) {
        return null;
      }
      const count = Number(body.match(/共\s*(\d+)\s*条结果/)?.[1]);
      return Number.isInteger(count) && match(count) ? { count } : null;
    });
    return result.count;
  }

  async function tableColumns(page) {
    const head = await find(page, "view[class*=results-module__header]");
    const labels = await head.$$("text");
    return Promise.all(labels.map((label) => label.text()));
  }

  await check("装备比较表格选择、四件上限、全部比较项和差异高亮", async () => {
    const page = await open(equipmentRoute, /开始对比（0／4）/);
    await (await find(page, "#equipment-result-view-toggle")).tap();
    const candidateColumns = await tableColumns(page);
    assert(candidateColumns.includes("最低基础伤害"));
    assert(candidateColumns.includes("最高基础伤害"));
    assert(candidateColumns.includes("暴击率"));
    assert(!candidateColumns.includes("来源"));
    assert.equal(await button(page, "查看明细"), null);
    const all = data("equipment").profiles.vanilla.items;
    const samples = [0, 11, 16, 65, 62].map((id) =>
      all.find((item) => item.id === `(W)${id}`),
    );
    for (const [index, item] of samples.slice(0, 4).entries()) {
      await search(page, item.en);
      await resultCount(page, (count) => count === 1);
      await content(page, item.name);
      await tap(page, "加入对比");
      await content(page, `开始对比（${index + 1}／4）`);
      await content(page, `移除 ${item.name}`);
    }
    const fifth = samples[4];
    await search(page, fifth.en);
    await resultCount(page, (count) => count === 1);
    await content(page, fifth.name);
    const cap = await settle("第五件候选按钮禁用", async () => {
      const candidate = await button(page, "加入对比");
      if (!candidate) {
        return null;
      }
      if ((await candidate.property("disabled").catch(() => null)) === true) {
        return true;
      }
      const disabled = await candidate.attribute("disabled");
      return (
        disabled === true || disabled === "true" || disabled === "disabled"
      );
    });
    await tap(page, "开始对比（4／4）");
    const matrix = await find(page, "view[class*=matrix-module__table]");
    const headings = await matrix.$$("view[class*=matrix-module__row]");
    const header = await headings[0].text();
    for (const item of samples.slice(0, 4)) {
      assert(header.includes(item.name));
    }
    await tap(page, "开启差异高亮");
    const highlights = await settle(
      "比较矩阵差异单元格",
      async () =>
        (await page.$$("text[class*=matrix-module__different]")).length,
    );
    const labels = await matrix.$$("text[class*=matrix-module__label]");
    const comparisonFields = await Promise.all(
      labels.map((label) => label.text()),
    );
    assert(comparisonFields.includes("击退"));
    assert(comparisonFields.includes("效果及条件"));
    assert(!comparisonFields.includes("获取"));
    assert(!comparisonFields.includes("来源"));
    assert.equal(await button(page, "展开全部比较字段"), null);
    await tap(page, "关闭差异高亮");
    await settle(
      "高亮清除",
      async () =>
        (await page.$$("text[class*=matrix-module__different]")).length === 0,
    );
    for (const item of samples.slice(1, 3)) {
      await tap(page, `移除 ${item.name}`);
      await settle(
        `已移除 ${item.name}`,
        async () => !(await button(page, `移除 ${item.name}`)),
      );
    }
    await settle("两件装备仍显示对比矩阵", async () => {
      const table = await page.$("view[class*=matrix-module__table]");
      const row = await table?.$("view[class*=matrix-module__row]");
      const names = (await row?.text()) ?? "";
      return (
        names.includes(samples[0].name) &&
        names.includes(samples[3].name) &&
        !names.includes(samples[1].name) &&
        !names.includes(samples[2].name)
      );
    });
    await tap(page, `移除 ${samples[3].name}`);
    await content(page, "开始对比（1／4）");
    assert.equal(await page.$("view[class*=matrix-module__table]"), null);
    return {
      selected: samples.slice(0, 4).map((item) => item.id),
      fifthDisabled: cap,
      highlights,
      candidateColumns,
      comparisonFields,
      twoColumnComparisonRetained: true,
      removalReturnsToCandidates: true,
    };
  });

  await check("饲养计算周期、建筑和畜产品金星加工结果", async () => {
    const page = await open(livestockRoute, /饲养收益/);
    const facts = data("livestock-planning").profiles.vanilla;
    const chicken = facts.animals.find(({ id }) => id === "White Chicken");
    await choose(page, /建筑|全部建筑/, "鸡舍");
    await search(page, chicken.name);
    await resultCount(page, (count) => count === 1);
    const unitsPattern = /周期产量\s*([\d,.]+)\s*个／只／周期/;
    const before = Number(
      (await content(page, unitsPattern)).match(unitsPattern)[1],
    );
    await openConditions(page, "farm");
    await fillNumber(page, "计算周期（天）", 7);
    await tap(page, "应用");
    const after = await settle("缩短周期降低只均产量", async () => {
      const units = Number((await text(page)).match(unitsPattern)?.[1]);
      return units >= 0 && units < before ? { units } : null;
    });
    await (await find(page, "#livestock-view-toggle")).tap();
    const farmColumns = await tableColumns(page);
    assert.deepEqual(farmColumns, livestockComparisonHeaders.farm);
    assert.equal(await button(page, "查看明细"), null);
    await choose(page, /养殖任务|饲养收益/, "畜产品加工");
    await openConditions(page, "farm");
    await tap(page, "畜棚");
    await settle("已选畜棚", () => button(page, /^✓\s*畜棚$/));
    await tap(page, "应用");
    await choose(page, /畜产品原料品质|普通/, "金星");
    const milk = facts.objects["184"].name;
    await search(page, milk);
    await content(page, `${milk}（金星）`);
    await content(page, "加工增值");
    const productColumns = await tableColumns(page);
    assert.deepEqual(productColumns, livestockComparisonHeaders.products);
    assert.equal(await button(page, "查看明细"), null);
    return {
      animalId: chicken.id,
      cycleDays: 7,
      cycleUnits: [before, after.units],
      productId: "184",
      quality: "金星",
      farmColumns,
      productColumns,
    };
  });

  await check("史莱姆数量、有水槽位和周期调整重算", async () => {
    const page = await open(livestockRoute, /饲养收益/);
    await choose(page, /养殖任务|饲养收益/, "史莱姆屋");
    await content(page, /每日\s*4\s*球/);
    await fillNumber(page, "史莱姆数量", 10);
    await content(page, /每日\s*2\s*球/);
    await fillNumber(page, "有水槽位数", 1);
    const measure = /周期直卖\s*([\d,]+)\s*g/;
    await content(page, /每日\s*1\s*球/);
    const before = Number(
      (await content(page, measure)).match(measure)[1].replaceAll(",", ""),
    );
    await openConditions(page, "farm");
    await fillNumber(page, "史莱姆计算天数", 7);
    await tap(page, "应用");
    const after = await settle("7 天史莱姆周期收益重算", async () => {
      const result = (await text(page)).match(measure);
      return result && Number(result[1].replaceAll(",", "")) === before / 4;
    });
    await content(page, "压蛋概率");
    await (await find(page, "#livestock-view-toggle")).tap();
    assert.deepEqual(
      await tableColumns(page),
      livestockComparisonHeaders.slime,
    );
    return {
      balls: [4, 2, 1],
      cycleDays: [28, 7],
      rawGold: [before, before / 4],
      checked: after,
    };
  });

  await check("料理自选目标、权重、整项和单品质排除", async () => {
    const page = await open(mealRoute, /调整目标/);
    const facts = data("meals-planning").profiles.vanilla;
    const food = facts.items.find(({ id }) => id === "(O)226");
    await tap(page, "调整目标");
    await tap(page, "运气");
    await tap(page, "速度");
    await tap(page, /调整排序权重/);
    const speed = await find(page, "#meal-weight-Speed");
    await speed.input("3");
    await tap(page, "应用目标");
    await content(page, /运气\s*×1、速度\s*×3/);
    await content(page, "加权得分");
    await search(page, food.name);
    const matches = await resultCount(page, (count) => count === 16);
    await content(page, /加权得分\s*8(?![\d.])/);
    await openConditions(page, "pairing");
    await content(page, "排除物品／品质口味（0）");
    await findExclusion(page, food.name);
    await tap(page, `排除 ${food.name}`);
    await content(page, "排除物品／品质口味（1）");
    await tap(page, "应用");
    await resultCount(page, (count) => count === 0);
    await content(page, "当前搭配中没有符合搜索的料理或口味。");
    await openConditions(page, "pairing");
    await findExclusion(page, food.name);
    await tap(page, new RegExp(`^✓\\s*排除 ${food.name}$`));
    await content(page, "排除物品／品质口味（0）");
    await tap(page, "应用");
    await resultCount(page, (count) => count === matches);
    await openConditions(page, "pairing");
    await findExclusion(page, food.name);
    const panel = await find(page, "#planning-condition-pairing-panel");
    // input() 返回时，旧列表可能仍有许多相同的变体按钮。
    // 等待筛选后的结果行确实属于本菜品。
    const variants = await settle(`${food.name}的品质选择按钮`, async () => {
      const rows = await panel.$$("view[class*=mobile-module__row]");
      if (rows.length !== 1 || !(await button(rows[0], `排除 ${food.name}`))) {
        return null;
      }
      return button(rows[0], "选品质／口味");
    });
    await variants.tap();
    await content(page, `${food.name}的品质与口味`);
    await tap(panel, food.name);
    await settle("普通品质已在草稿中排除", () =>
      button(panel, new RegExp(`^✓\\s*${food.name}$`)),
    );
    await content(page, "排除物品／品质口味（1）");
    await tap(page, "应用");
    const variant = await resultCount(page, (count) => count === 8);
    return {
      weights: { LuckLevel: 1, Speed: 3 },
      item: food.id,
      highScore: 8,
      matchingCombinations: [matches, 0, matches, variant],
    };
  });

  await check("料理超大最低时长显示零结果并可恢复", async () => {
    const page = await open(mealRoute, /调整目标/);
    await tap(page, "战斗");
    const initial = await resultCount(page, (count) => count > 0);
    const label = "最低持续游戏小时（0 不限）";
    await openConditions(page, "pairing");
    const input = await fillNumber(page, label, Number.MAX_SAFE_INTEGER);
    await settle(
      "可换算时长上限",
      async () =>
        Number(await input.value()) === Number.MAX_SAFE_INTEGER / 42_000,
    );
    await tap(page, "应用");
    await settle("料理零结果", async () => {
      const body = await text(page);
      assert.doesNotMatch(body, /无法完成当前搭配计算/);
      return body.includes("当前目标、时长与排除条件下没有匹配组合");
    });
    await resultCount(page, (count) => count === 0);
    await openConditions(page, "pairing");
    await fillNumber(page, label, 0);
    await tap(page, "应用");
    const restored = await resultCount(page, (count) => count === initial);
    return { initial, limited: 0, restored };
  });
};
