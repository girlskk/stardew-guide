"use strict";

const assert = require("node:assert/strict");
const {
  catalogueSortModes,
} = require("../../helpers/mobile-catalogue-controls.cjs");

const entries = [
  ["种子", "/crop/pages/seeds/index", "seeds"],
  ["作物", "/crop/pages/crops/index", "crops"],
  ["花", "/plants/pages/list/index?kind=flower", "flower"],
  ["花蜜", "/honey/pages/list/index", "honey"],
  ["树", "/plants/pages/list/index?kind=tree", "tree"],
  ["灌木", "/plants/pages/list/index?kind=bush", "bush"],
  ["鱼类", "/pages/fish-list/index", "fish"],
  ["动物", "/animals/pages/list/index", "animals"],
  ["畜产品", "/animals/pages/products/index", "animal-products"],
  ["采集品", "/forage/pages/list/index", "forage"],
  ["料理", "/cooking/pages/list/index", "cooking"],
  ["工匠物品", "/artisan/pages/list/index", "artisan-goods"],
  ["设备", "/devices/pages/list/index", "devices"],
  ["钓点", "/pages/sites/index", "sites"],
  ["装备", "/equipment/pages/list/index", "equipment"],
  ["饰品", "/equipment/pages/trinkets/index", "trinkets"],
  ["怪物", "/monsters/pages/list/index", "monsters"],
];

module.exports = async ({
  check,
  open,
  settle,
  find,
  text,
  tap,
  selectMods,
}) => {
  for (const [title, route, key] of entries) {
    await check(`${title}图鉴结果栏与其他筛选`, async () => {
      const page = await open(route, /共\s*[1-9][\d,]*\s*条结果/);
      const readCount = async () =>
        (await text(page)).match(/共\s*([\d,]+)\s*条结果/)?.[1];
      const count = await readCount();
      const result = await find(
        page,
        "view[class*=result-toolbar-module__toolbar]",
      );
      const sort = await result.$(
        "button[class*=list-toolbar-module__sortCycle]",
      );
      const modes = catalogueSortModes[title];
      if (modes) {
        assert(sort, `${title} requires a live sort control beside the count`);
        assert.equal((await sort.text()).trim(), modes[0]);
        for (const mode of [...modes.slice(1), modes[0]]) {
          await sort.tap();
          await settle(
            `${title} sort ${mode}`,
            async () => (await sort.text()).trim() === mode,
          );
        }
      } else if (key === "equipment") {
        assert(sort, `${title} requires a live sort control beside the count`);
        const previous = await sort.text();
        await sort.tap();
        await settle(
          `${title} sort changes`,
          async () => (await sort.text()) !== previous,
        );
      } else {
        assert.equal(sort, null, `${title} uses a fixed result order`);
      }
      assert.equal(
        await page.$("button[class*=results-module__viewToggle]"),
        null,
      );
      const triggerId = `#catalogue-condition-${key}`;
      if (
        [
          "tree",
          "bush",
          "honey",
          "animals",
          "animal-products",
          "artisan-goods",
          "devices",
          "equipment",
          "trinkets",
        ].includes(key)
      ) {
        assert.equal(
          await page.$(triggerId),
          null,
          "Only vanilla and no other group",
        );
        return { count, sorted: Boolean(sort), sharedPanel: false };
      }
      const trigger = await find(page, triggerId);
      assert.match(await trigger.text(), /^其他筛选/);
      const id = `#catalogue-condition-${key}-panel`;
      await trigger.tap();
      const panel = await find(page, id);
      const actions = await panel.$(
        "view[class*=processing-selection-module__footerActions]",
      );
      assert.match(await actions.text(), /重置\s*取消\s*应用/);
      const chips = await panel.$$(
        "button[class*=filter-group-module__filterChip]",
      );
      assert(chips.length > 0, `${title} should use planning's filter chips`);
      const labels = await Promise.all(chips.map((chip) => chip.text()));
      assert(!labels.some((label) => /^\s*✓?\s*原版\s*$/.test(label)));
      if (["fish", "crops"].includes(key)) {
        for (const chip of chips) {
          const label = (await chip.text()).trim();
          if (!label.startsWith("✓")) {
            await chip.tap();
            await settle(`${title} draft checked`, async () =>
              (await chip.text()).includes("✓"),
            );
            break;
          }
        }
        assert.equal(await readCount(), count, "Draft does not update results");
      }
      await tap(panel, /^取消$/);
      await settle(`${title} sheet closes`, async () => !(await page.$(id)));
      assert.equal(await readCount(), count);
      return { count, sorted: Boolean(sort), sharedPanel: true };
    });
  }
  await check("图鉴来源随有效 Mod 内容显示", async () => {
    const route = "/pages/fish-list/index";
    const panelId = "#catalogue-condition-fish-panel";
    try {
      await selectMods(["AM"]);
      let page = await open(route, /共\s*[1-9][\d,]*\s*条结果/);
      await (await find(page, "#catalogue-condition-fish")).tap();
      assert.doesNotMatch(await (await find(page, panelId)).text(), /内容来源/);
      await selectMods(["SVE"]);
      page = await open(route, /共\s*[1-9][\d,]*\s*条结果/);
      await (await find(page, "#catalogue-condition-fish")).tap();
      const panel = await find(page, panelId);
      assert.match(await panel.text(), /内容来源.*原版/s);
      await tap(panel, /^取消$/);
      return { unrelatedSourceHidden: true, actualModSourceVisible: true };
    } finally {
      await selectMods([]);
    }
  });
};
