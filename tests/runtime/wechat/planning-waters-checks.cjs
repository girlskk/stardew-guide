"use strict";

const assert = require("node:assert/strict");

const sites = "/waters/pages/sites/index";
const smoking = "/waters/pages/smoking/index";
const pond = "/waters/pages/pond/index";

module.exports = async ({
  check,
  open,
  settle,
  text,
  tap,
  find,
  search,
  choose,
  prefs,
  selectMods,
  data,
}) => {
  const goldPerFish = /(-?[\d,]+)\s*g\/条/g;
  const goldPerPond = /(-?[\d,]+)\s*g\/塘\/日/g;

  function amounts(body, pattern) {
    return [...body.matchAll(pattern)].map((match) =>
      Number(match[1].replaceAll(",", "")),
    );
  }

  async function result(page, expected, pattern, test = () => true) {
    return settle(`${page.path} ${expected}`, async () => {
      const body = await text(page);
      const values = amounts(body, pattern);
      return (
        expected.test(body) && values.length === 3 && test(values) && values
      );
    });
  }

  async function field(page, label) {
    return settle(label, async () => {
      for (const row of await page.$$("view[class*=mobile-module__fact]")) {
        const heading = await row.$("text[class*=mobile-module__factLabel]");
        if ((await heading?.text())?.trim() === label) {
          return row.$("picker");
        }
      }
      return null;
    });
  }

  const range = async (picker) => (await picker.attribute("range")).split(",");

  const trigger = "#planning-condition-sites";
  const panel = trigger + "-panel";

  async function editSite(page) {
    await (await find(page, trigger)).tap();
    await find(page, panel);
  }

  async function applySite(page) {
    await tap(page, "应用");
    await settle("钓鱼条件已应用并关闭", async () => !(await page.$(panel)));
  }

  async function selectSiteChip(page, label) {
    const scope = await find(page, panel);
    await tap(scope, new RegExp(`^${label}$`));
    await settle(`已选择 ${label}`, async () => {
      const chips = await scope.$$(
        "button[class*=filter-group-module__filterChip]",
      );
      const labels = await Promise.all(chips.map((chip) => chip.text()));
      return labels.some((text) => text.replace(/\s/g, "") === `✓${label}`);
    });
  }

  async function applyChip(page, key, label) {
    const selector = `#planning-condition-${key}`;
    await (await find(page, selector)).tap();
    const scope = await find(page, selector + "-panel");
    await tap(scope, new RegExp(`^${label}$`));
    await settle(`已选择 ${label}`, async () =>
      (await scope.text())
        .replace(/\s/g, "")
        .includes(`✓${label.replace(/\s/g, "")}`),
    );
    await tap(scope, /^应用$/);
    await settle(
      "筛选已关闭",
      async () => !(await page.$(selector + "-panel")),
    );
  }

  async function setNumber(page, label, value) {
    const picker = await field(page, label);
    const options = await range(picker);
    const index = options.indexOf(String(value));
    assert(index >= 0, `Missing ${value} for ${label}`);
    await picker.trigger("change", { value: String(index) });
    const displayed = new RegExp(`^${value}\\s*⌄`);
    await settle(`${label} updated to ${value}`, async () =>
      displayed.test((await (await field(page, label)).text())?.trim()),
    );
    return options;
  }

  await check("钓点收益调整季节、水深与高级鱼竿品质浮标", async () => {
    const page = await open(sites, /钓点收益.*直卖期望/s);
    await search(page, "山区湖泊");
    await choose(page, /季节|全部季节/, "夏");
    await choose(page, /天气|全部天气/, "非雨天");
    // 山区湖泊夏季非雨天，水深 2、等级 10。按 0、1、2 个品质浮标核对每条直卖期望。
    const fishing = (await prefs()).professions.fishing;
    const expected =
      fishing.level10 === "8"
        ? [130, 157, 210]
        : fishing.level5 === "6"
          ? [108, 130, 174]
          : [87, 105, 140];
    await editSite(page);
    await setNumber(page, "水深（格）", 2);
    await applySite(page);
    const scenario = /共\s*1\s*条结果.*山区湖泊.*夏\s*·\s*非雨天/s;
    const atFloats = (count) =>
      result(
        page,
        scenario,
        goldPerFish,
        (values) => values[0] === expected[count],
      );
    const starting = await atFloats(0);
    await editSite(page);
    assert.deepEqual(await range(await field(page, "品质浮标（个）")), [
      "0",
      "1",
    ]);
    await selectSiteChip(page, "高级铱金鱼竿");
    await settle("高级鱼竿两个浮标选项", async () =>
      (await range(await field(page, "品质浮标（个）"))).includes("2"),
    );
    await setNumber(page, "品质浮标（个）", 2);
    await applySite(page);
    const two = await atFloats(2);
    await editSite(page);
    await selectSiteChip(page, "铱金鱼竿");
    await settle("换回铱金鱼竿后保留一个品质浮标", async () => {
      const floats = await field(page, "品质浮标（个）");
      return /^1\s*⌄/.test((await floats.text())?.trim());
    });
    await applySite(page);
    const one = await atFloats(1);
    await editSite(page);
    assert.deepEqual(await range(await field(page, "品质浮标（个）")), [
      "0",
      "1",
    ]);
    await tap(page, "取消");
    return {
      route: sites,
      site: "Mountain|",
      season: "summer",
      depth: 2,
      rawGoldByFloats: { 0: starting[0], 1: one[0], 2: two[0] },
    };
  });

  await check("钓点收益仅启用 AM 时排除未启用的 SVE 竞争鱼", async () => {
    const previous = (await prefs()).selectedMods;
    try {
      await selectMods(["AM"]);
      const active = await prefs();
      assert.deepEqual(active.selectedMods, ["AM"]);
      const profession = active.professions.fishing;
      const raw =
        profession.level10 === "8" ? 130 : profession.level5 === "6" ? 108 : 87;
      const page = await open(sites, /钓点收益.*直卖期望/s);
      await search(page, "山区湖泊");
      await choose(page, /季节|全部季节/, "春");
      await choose(page, /天气|全部天气/, "非雨天");
      const scenario = /共\s*1\s*条结果.*山区湖泊.*春\s*·\s*非雨天/s;
      const values = await result(page, scenario, goldPerFish);
      assert.equal(
        values[0],
        raw,
        "Only enabled Mod fish compete for the catch",
      );
      await editSite(page);
      assert.doesNotMatch(await (await find(page, panel)).text(), /钓点来源/);
      await applySite(page);
      assert.deepEqual(await result(page, scenario, goldPerFish), values);
      await tap(page, "查看明细");
      const body = await settle("山区湖泊场景明细", async () => {
        const value = await text(page);
        return value.includes("当季鱼种") && value;
      });
      const hidden = data("waters-planning").profiles.modded.fish.filter(
        (fish) =>
          [
            "FlashShifter.StardewValleyExpandedCP_Minnow",
            "FlashShifter.StardewValleyExpandedCP_Tadpole",
          ].includes(fish.id),
      );
      assert.equal(hidden.length, 2);
      for (const fish of hidden) {
        assert(!body.includes(fish.name), fish.id);
      }
      return {
        route: sites,
        site: "Mountain|",
        selectedMods: active.selectedMods,
        raw,
        excludedFish: hidden.map((fish) => fish.id),
        localSourceKeepsValue: true,
      };
    } finally {
      const current = (await prefs()).selectedMods;
      if (JSON.stringify(current) !== JSON.stringify(previous)) {
        await selectMods(previous);
      }
    }
  });

  await check("熏鱼普通与铱星品质重新计算售价及扣煤增值", async () => {
    const page = await open(smoking, /熏鱼收益.*原鱼直卖/s);
    await search(page, "鲟鱼");
    const oneSturgeon = /共\s*1\s*条结果.*鲟鱼/s;
    await applyChip(page, "smoking", "普通");
    const normal = await result(page, oneSturgeon, goldPerFish);
    await applyChip(page, "smoking", "铱星");
    const iridium = await result(
      page,
      oneSturgeon,
      goldPerFish,
      (values) => values[0] > normal[0] && values[1] > normal[1],
    );
    const coal = (await prefs()).assumptions.coalPrice;
    for (const [raw, smoked, gain] of [normal, iridium]) {
      assert(
        Math.abs(gain - (smoked - raw - coal)) <= 1,
        "Each displayed gain must deduct the configured coal price",
      );
    }
    return {
      route: smoking,
      fishId: "698",
      fields: ["原鱼直卖", "熏鱼售价", "加工增值"],
      normal,
      iridium,
      coal,
    };
  });

  await check("鱼塘鲟鱼的鱼群由满塘改为一条时日均收益下降", async () => {
    const page = await open(pond, /鱼塘赚钱.*鱼卵加工合计/s);
    const { professions, goldenCracker } = await prefs();
    const artisan = professions.farming.level10 === "4";
    const processedPrice = artisan ? 700 : 500;
    const roePrice = 130;
    // 用万分之一份表示鲟鱼的日均鱼卵量，三项分别在最后取整。
    function expectedIncome(roeTenThousandths) {
      const quantity = roeTenThousandths * (goldenCracker ? 2 : 1);
      return [processedPrice, roePrice, processedPrice - roePrice].map(
        (price) => Math.round((quantity * price) / 10000),
      );
    }
    await search(page, "鲟鱼");
    const full = /共\s*1\s*条结果.*鲟鱼.*满塘\s*·\s*10\s*条/s;
    const fullAmounts = await result(page, full, goldPerPond);
    assert.deepEqual(fullAmounts, expectedIncome(14250));
    await applyChip(page, "pond", "1 条");
    const low = await result(
      page,
      /当前\s*1\s*条／满塘\s*10\s*条/,
      goldPerPond,
    );
    assert.deepEqual(low, expectedIncome(575));
    await applyChip(page, "pond", "各自满塘");
    assert.deepEqual(await result(page, full, goldPerPond), fullAmounts);
    return {
      route: pond,
      fishId: "698",
      artisan,
      goldenCracker,
      fields: ["鱼卵加工合计", "全部直卖合计", "加工增值"],
      fullPopulation: 10,
      adjustedPopulation: 1,
      fullGoldPerDay: fullAmounts,
      adjustedGoldPerDay: low,
    };
  });
};
