"use strict";

const assert = require("node:assert/strict");

const cooking = "/cooking/pages/list/index";
const home = "/pages/catalogue/index";
const ingredients = "/cooking/pages/ingredients/index";
const monsters = "/monsters/pages/list/index";
const monster = "/monsters/pages/item/index";
const rewards = "/monsterrewards/pages/item/index";
const dish = (id) => "/cooking/pages/item/index?id=" + encodeURIComponent(id);

module.exports = async ({
  app,
  check,
  at,
  open,
  settle,
  text,
  tap,
  find,
  search,
  choose,
  selectMods,
  prefs,
}) => {
  const ready = (page, expected) =>
    settle(`${page.path} ${expected}`, async () =>
      expected.test(await text(page)),
    );
  const back = async (route) => {
    await app.navigateBack();
    return at(route);
  };
  const contentCard = async (page, name) => {
    const primary = await settle(`card ${name}`, async () => {
      for (const card of await page.$$(
        "button[class*=catalogue-card-module__main]",
      )) {
        if ((await card.text()).includes(name)) {
          return card;
        }
      }
      return null;
    });
    await primary.tap();
  };
  async function continuation(page, minimum) {
    const first = await settle(`first card batch ${page.path}`, async () => {
      const count = (await page.$$("image")).length;
      return count >= minimum && count;
    });
    await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
    const next = await settle(`continuation ${page.path}`, async () => {
      const count = (await page.$$("image")).length;
      return count > first && count;
    });
    return [first, next];
  }
  async function image(page) {
    const src = await (await find(page, "image")).attribute("src");
    const info = await app.callWxMethod("getImageInfo", { src });
    assert.equal(info.errMsg, "getImageInfo:ok");
    return [info.width, info.height];
  }
  async function sort(page) {
    const selector = "button[class*=list-toolbar-module__sort]";
    const initial = await (await find(page, selector)).text();
    await (await find(page, selector)).tap();
    const selected = await settle("next sort", async () => {
      const value = await (await find(page, selector)).text();
      return value !== initial && value;
    });
    return [initial, selected];
  }
  async function verifyPin(page, id) {
    const selected = async () => (await prefs()).pinnedIds.includes(id);
    const before = await selected();
    const selector = "button[class*=mobile-module__pin]";
    await (await find(page, selector)).tap();
    await settle(`toggle pin ${id}`, async () => (await selected()) !== before);
    await (await find(page, selector)).tap();
    await settle(
      `restore pin ${id}`,
      async () => (await selected()) === before,
    );
  }
  async function filters(page, id) {
    await (await find(page, `#catalogue-condition-${id}`)).tap();
    return find(page, `#catalogue-condition-${id}-panel`);
  }
  async function chip(panel, label) {
    const pattern =
      label instanceof RegExp ? label : new RegExp(`^(?:✓\\s*)?${label}$`);
    await tap(panel, pattern);
    await settle(`已选择 ${label}`, async () => {
      const buttons = await panel.$$(
        "button[class*=filter-group-module__filterChip]",
      );
      const values = await Promise.all(buttons.map((button) => button.text()));
      return values.some(
        (value) =>
          value.trim().startsWith("✓") &&
          pattern.test(value.replace(/^✓\s*/, "")),
      );
    });
  }
  async function apply(page, panel, id) {
    await tap(panel, "应用");
    await settle(
      "筛选已应用",
      async () => !(await page.$(`#catalogue-condition-${id}-panel`)),
    );
  }
  await check("料理列表续显、分类、排序和效果筛选", async () => {
    const page = await open(cooking, /料理图鉴.*共\s*\d+\s*条结果/s);
    const batches = await continuation(page, 36);
    const sorted = await sort(page);
    await choose(page, /料理分类/, "药剂");
    await ready(page, /共\s*5\s*条结果.*生命药水/s);
    await choose(page, /料理分类/, "全部分类");
    const panel = await filters(page, "cooking");
    await chip(panel, "防御");
    await apply(page, panel, "cooking");
    await ready(page, /共\s*8\s*条结果.*南瓜汤/s);
    return { batches, sorted, effect: "防御" };
  });
  await check("料理搜索、详情、金星效果及返回", async () => {
    const list = await open(cooking, /料理图鉴.*共\s*\d+\s*条结果/s);
    await search(list, "煎鸡蛋");
    await contentCard(list, "煎鸡蛋");
    const detail = await at(dish("(O)194"));
    await ready(detail, /煎鸡蛋.*制作配方.*获取方式/s);
    const size = await image(detail);
    await verifyPin(detail, "(O)194");
    await tap(detail, "金星");
    await ready(detail, /能量\s*\+90\s*生命\s*\+40/);
    const returned = await back(cooking);
    assert.equal(await (await find(returned, "input")).value(), "煎鸡蛋");
    return { size, goldEnergy: 90, goldHealth: 40 };
  });
  await check("原料反查入口、搜索、相关料理与返回", async () => {
    const list = await open(cooking, /料理图鉴.*共\s*\d+\s*条结果/s);
    await tap(list, /原料反查/);
    const page = await at(ingredients);
    await search(page, "齐氏调味料");
    await ready(page, /齐氏调味料/);
    await contentCard(page, "齐氏调味料");
    const detail = await settle("齐氏调味料反查详情", async () => {
      const active = await app.currentPage();
      return /齐氏调味料.*相关料理/s.test(await text(active)) && active;
    });
    const batches = await continuation(detail, 30);
    await app.navigateBack();
    const returned = await at(ingredients);
    await ready(returned, /齐氏调味料/);
    await back(cooking);
    return { batches };
  });
  await check("料理关联原料、药剂和风味详情", async () => {
    const raw = await open(
      `${ingredients}?ingredientId=${encodeURIComponent("(O)176")}`,
      /相关料理.*煎鸡蛋/s,
    );
    await ready(raw, /备选原料/);
    await open(dish("(O)773"), /生命药水.*恢复/s);
    const wine = await open(dish("(O)348"), /果酒.*切换口味/s);
    await tap(wine, /切换口味/);
    await search(wine, "草莓");
    await tap(wine, /草莓.*酒/);
    await ready(wine, /草莓.*酒.*切换口味/s);
    return { ids: ["(O)176", "(O)773", "(O)348"] };
  });
  await check("怪物续显、排序、地点和掉落筛选", async () => {
    const page = await open(monsters, /怪物图鉴.*共\s*\d+\s*条结果/s);
    const batches = await continuation(page, 36);
    const sorted = await sort(page);
    const location = await choose(
      page,
      /怪物出现地点/,
      /沙漠矿洞|骷髅洞穴|头骨山洞/,
    );
    const panel = await filters(page, "monsters");
    await chip(panel, "太阳精华");
    const drops = await panel.$$(
      "button[class*=filter-group-module__filterChip]",
    );
    await apply(page, panel, "monsters");
    await ready(page, /共\s*3\s*条结果.*木乃伊/s);
    return {
      batches,
      sorted,
      locationOptions: location.length,
      dropOptions: drops.length,
    };
  });
  await check("怪物原生搜索、详情、通用奖励及列表状态", async () => {
    const hub = await open(home, /怪物/);
    await tap(hub, /^怪物\s*\d+\s*种$/);
    const list = await at(monsters);
    await ready(list, /怪物图鉴.*共\s*\d+\s*条结果/s);
    await search(list, "Mummy");
    await ready(list, /共\s*1\s*条结果.*木乃伊/s);
    await contentCard(list, "木乃伊");
    const detail = await at(monster);
    await ready(detail, /木乃伊.*基础属性.*260.*掉落物.*99%/s);
    assert.deepEqual(await image(detail), [16, 32]);
    await verifyPin(detail, "(Monster)Mummy");
    await tap(detail, "查看通用掉落奖励");
    const reward = await at(rewards);
    await ready(reward, /木乃伊.*通用击杀加成.*金色谜之盒/s);
    await back(monster);
    const returned = await back(monsters);
    assert.equal(await (await find(returned, "input")).value(), "Mummy");
    const exited = await back(home);
    await tap(exited, /^怪物\s*\d+\s*种$/);
    const reopened = await at(monsters);
    await ready(reopened, /怪物图鉴.*共\s*\d+\s*条结果/s);
    assert.equal(await (await find(reopened, "input")).value(), "");
    return { nativeId: "(Monster)Mummy", reward: true, listRestored: true };
  });
  await check("怪物与料理的 Mod 来源筛选", async () => {
    await selectMods(["SVE"]);
    try {
      const cookList = await open(cooking, /共\s*150\s*条结果/);
      const cookPanel = await filters(cookList, "cooking");
      await chip(cookPanel, /星露谷扩展|SVE/);
      await apply(cookList, cookPanel, "cooking");
      await ready(cookList, /共\s*40\s*条结果/);
      const monsterList = await open(monsters, /共\s*49\s*条结果/);
      await choose(monsterList, /怪物出现地点/, "城堡村前哨站");
      await ready(monsterList, /共\s*4\s*条结果.*木乃伊/s);
      await selectMods(["ES", "SNS"]);
      const sns = await open(monsters, /共\s*67\s*条结果/);
      const snsPanel = await filters(sns, "monsters");
      await chip(snsPanel, /剑与魔法|SNS/);
      await apply(sns, snsPanel, "monsters");
      await ready(sns, /共\s*18\s*条结果/);
      return {
        sveCooking: 40,
        sveSpawnLocation: "城堡村前哨站",
        snsMonsters: 18,
      };
    } finally {
      await selectMods([]);
    }
  });
};
