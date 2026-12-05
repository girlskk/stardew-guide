"use strict";

const assert = require("node:assert/strict");

const routes = {
  catalogue: "/pages/catalogue/index",
  fishList: "/pages/fish-list/index",
  fish: "/pages/fish/index",
  sites: "/pages/sites/index",
  site: "/pages/site/index",
  crops: "/crop/pages/crops/index",
  crop: "/crop/pages/crop/index",
  seeds: "/crop/pages/seeds/index",
  seed: "/crop/pages/seed/index",
  forageList: "/forage/pages/list/index",
  forage: "/forage/pages/item/index",
  plants: "/plants/pages/list/index",
  plant: "/plants/pages/plant/index",
  plantItem: "/plants/pages/item/index",
};
const mainCard = "button[class*=catalogue-card-module__main]";
const categoryCard = "button[class*=mobile-module__categoryAction]";
const sortCycle = "button[class*=list-toolbar-module__sortCycle]";

module.exports = async function auditGrowingCatalogue({
  app,
  check,
  open,
  settle,
  text,
  tap,
  find,
  search,
  choose,
  data,
  selectMods,
  prefs,
}) {
  const fishData = data("catalogue").profiles.vanilla;
  const cropData = data("crops").profiles.vanilla;
  const forageData = data("forage");
  const plantData = data("plants").profiles.vanilla;
  const fish = fishData.fish.find(({ id }) => id === "142");
  const site = fishData.sites.find(({ id }) => id === "Mountain|");
  const crop = cropData.crops.find(({ id }) => id === "24");
  const cropSeed = crop.plantings[0].seed;
  const forage = forageData.profiles.vanilla.items.find(
    ({ id }) => id === "16",
  );
  const tree = plantData.plants.find(({ id }) => id === "(O)633");
  const treeItem = plantData.items.find(({ id }) => id === "(O)633");
  const bush = plantData.plants.find(({ id }) => id === "(O)251");
  const flower = plantData.items.find(({ id }) => id === "(O)591");

  async function current(route, ready, id) {
    return settle(`${route}${id ? ` · ${id}` : ""}`, async () => {
      const page = await app.currentPage();
      if (page?.path.replace(/^\//, "") !== route.slice(1)) {
        return false;
      }
      if (!ready.test(await text(page))) {
        return false;
      }
      if (id !== undefined) {
        assert.equal(decodeURIComponent(page.query?.id ?? ""), id);
      }
      return page;
    });
  }

  function hasText(page, expected) {
    return settle(String(expected), async () => {
      const value = await text(page);
      return typeof expected === "string"
        ? value.includes(expected) && value
        : expected.test(value) && value;
    });
  }

  function namedCard(page, name, selector = mainCard) {
    return settle(`卡片 ${name}`, async () => {
      for (const card of await page.$$(selector)) {
        const label = (await card.text()).trim();
        if (label.startsWith(name)) {
          return card;
        }
      }
      return false;
    });
  }

  function resultCount(page, previous = Infinity) {
    return settle("找到的结果总数", async () => {
      const match = (await text(page)).match(/共\s+(\d+)\s*条结果/);
      const count = Number(match?.[1]);
      return count > 0 && count < previous && count;
    });
  }

  async function category(name, route, ready, kind) {
    const home = await open(routes.catalogue, /图鉴/);
    await search(home, name);
    await (await namedCard(home, name, categoryCard)).tap();
    const page = await current(route, ready);
    if (kind) {
      assert.equal(page.query?.kind, kind);
    }
    return page;
  }

  async function image(container, selector, icon) {
    const element = await find(container, selector);
    const src = await element.attribute("src");
    assert(src?.endsWith(`/${icon}`), `图片路径 ${src} 应包含 ${icon}`);
    const info = await app.callWxMethod("getImageInfo", { src });
    assert.equal(info.errMsg, "getImageInfo:ok");
    assert(
      info.width > 0 && info.height > 0,
      `图片必须具有原生像素尺寸 ${src}`,
    );
    return { src, size: [info.width, info.height] };
  }

  async function sorted(page, next) {
    await (await find(page, sortCycle)).tap();
    await settle(`切换排序为 ${next}`, async () => {
      const control = await page.$(sortCycle);
      return (await control?.text())?.trim() === next;
    });
  }

  await check("鱼类图鉴搜索、季节、排序、详情与保留查询返回", async () => {
    const list = await category(
      "鱼类",
      routes.fishList,
      /鱼类图鉴.*共\s*\d+\s*条结果/s,
    );
    await choose(list, /季节筛选|全部季节/, "春季");
    assert.equal(await list.$(sortCycle), null);
    const initial = await resultCount(list);
    await search(list, fish.en);
    const matches = await resultCount(list, initial);
    const row = await namedCard(list, fish.name);
    const listImage = await image(row, "image", fish.icon);
    await row.tap();
    const detail = await current(routes.fish, /地点与捕获规则/, fish.id);
    await hasText(detail, "售价与食用");
    await hasText(detail, "铱星");
    await hasText(detail, site.name);
    const detailImage = await image(detail, "image", fish.icon);
    await app.navigateBack();
    const returned = await current(
      routes.fishList,
      /鱼类图鉴.*共\s*\d+\s*条结果/s,
    );
    assert.equal(await returned.$(sortCycle), null);
    assert.equal(await (await find(returned, "input")).value(), fish.en);
    await namedCard(returned, fish.name);
    return {
      routes: [routes.fishList, routes.fish],
      id: fish.id,
      searchCounts: [initial, matches],
      listImage,
      detailImage,
    };
  });

  await check("钓点搜索、来源、进入说明及鱼类交叉导航", async () => {
    const list = await category(
      "钓点",
      routes.sites,
      /钓点图鉴.*共\s*\d+\s*条结果/s,
    );
    await (await find(list, "#catalogue-condition-sites")).tap();
    const panel = await find(list, "#catalogue-condition-sites-panel");
    await tap(panel, /^原版$/);
    await settle("来源草稿已选原版", async () => {
      const buttons = await panel.$$(
        "button[class*=filter-group-module__filterChip]",
      );
      return (await Promise.all(buttons.map((button) => button.text()))).some(
        (value) => /^✓\s*原版$/.test(value),
      );
    });
    await tap(panel, "应用");
    await settle(
      "来源条件已应用",
      async () => !(await list.$("#catalogue-condition-sites-panel")),
    );
    const initial = await resultCount(list);
    await search(list, site.name);
    const matches = await resultCount(list, initial);
    const row = await namedCard(list, site.name);
    assert.match(await row.text(), /关联鱼类/);
    await row.tap();
    const detail = await current(routes.site, /进入与查询条件/, site.id);
    await hasText(detail, site.access.routeText);
    const fishRow = await namedCard(detail, fish.name);
    await fishRow.tap();
    const fishDetail = await current(routes.fish, /地点与捕获规则/, fish.id);
    await tap(fishDetail, /查看山区湖泊钓点|山区湖泊\s*→/);
    await current(routes.site, /进入与查询条件/, site.id);
    return {
      routes: [routes.sites, routes.site, routes.fish],
      siteId: site.id,
      searchCounts: [initial, matches],
      viaFish: fish.id,
    };
  });

  await check("作物季节筛选、空态、品质和种子导航", async () => {
    const list = await category("作物", routes.crops, /作物图鉴.*条结果/s);
    await search(list, crop.en);
    await choose(list, "季节筛选", "冬季");
    await hasText(list, "没有符合条件的作物");
    await choose(list, "季节筛选", "春季");
    const row = await namedCard(list, crop.name);
    const listImage = await image(row, "image", crop.icon);
    await row.tap();
    const detail = await current(routes.crop, /当前成熟/, crop.id);
    await hasText(detail, "售价与食用");
    await hasText(detail, cropSeed.name);
    await tap(detail, cropSeed.name);
    const seedDetail = await current(routes.seed, /收获作物/, cropSeed.id);
    await hasText(seedDetail, "获取方式");
    return {
      routes: [routes.crops, routes.crop, routes.seed],
      cropId: crop.id,
      seedId: cropSeed.id,
      listImage,
    };
  });

  await check("种子图鉴售价和生长排序、获取渠道与收获作物回链", async () => {
    const list = await category("种子", routes.seeds, /种子图鉴.*条结果/s);
    const initial = await resultCount(list);
    assert.match(await (await find(list, sortCycle)).text(), /售价降序/);
    await sorted(list, "生长天数升序");
    await search(list, cropSeed.id);
    const matches = await resultCount(list, initial);
    const row = await namedCard(list, cropSeed.name);
    const listImage = await image(row, "image", cropSeed.icon);
    await row.tap();
    const detail = await current(routes.seed, /收获作物/, cropSeed.id);
    await hasText(detail, "皮埃尔");
    await tap(detail, crop.name);
    await current(routes.crop, /当前成熟/, crop.id);
    return {
      routes: [routes.seeds, routes.seed, routes.crop],
      seedId: cropSeed.id,
      harvestId: crop.id,
      searchCounts: [initial, matches],
      listImage,
    };
  });

  await check("采集品春季和售价排序、详情地点和品质", async () => {
    const list = await category(
      "采集品",
      routes.forageList,
      /采集品图鉴.*条结果/s,
    );
    await choose(list, "季节筛选", "春季");
    assert.equal(await list.$(sortCycle), null);
    const initial = await resultCount(list);
    await search(list, forage.en);
    const matches = await resultCount(list, initial);
    const row = await namedCard(list, forage.name);
    const listImage = await image(row, "image", forage.icon);
    await row.tap();
    const detail = await current(routes.forage, /出现地点与条件/, forage.id);
    await hasText(detail, "售价与食用");
    const detailImage = await image(detail, "image", forage.icon);
    await app.navigateBack();
    const returned = await current(routes.forageList, /采集品图鉴.*条结果/s);
    assert.equal(await returned.$(sortCycle), null);
    assert.equal(await (await find(returned, "input")).value(), forage.en);
    await namedCard(returned, forage.name);
    return {
      routes: [routes.forageList, routes.forage],
      id: forage.id,
      searchCounts: [initial, matches],
      listImage,
      detailImage,
    };
  });

  await check("花目录按种植获取投影并进入原生作物详情", async () => {
    const list = await category("花", routes.plants, /花.*条结果/s, "flower");
    await (await find(list, "#catalogue-condition-flower")).tap();
    const panel = await find(list, "#catalogue-condition-flower-panel");
    await tap(panel, /^种植获取$/);
    await settle("花种植获取已选", async () =>
      /✓\s*种植获取/.test(await panel.text()),
    );
    await tap(panel, /^应用$/);
    await settle(
      "花条件已应用",
      async () => !(await list.$("#catalogue-condition-flower-panel")),
    );
    await search(list, flower.en);
    await (await namedCard(list, flower.name)).tap();
    await current(routes.crop, /当前成熟/, flower.id.slice(3));
    return {
      routes: [routes.plants + "?kind=flower", routes.crop],
      id: flower.id,
    };
  });

  await check("树目录、生长采收、树苗资料及植株回链", async () => {
    const list = await category("树", routes.plants, /树.*条结果/s, "tree");
    await search(list, tree.name);
    const row = await namedCard(list, tree.name);
    const listImage = await image(row, "image", tree.icon);
    await row.tap();
    const plant = await current(routes.plant, /产物与采收/, tree.id);
    await hasText(plant, "28 天长成");
    await tap(plant, /查看苹果树苗物品详情|^苹果树苗/);
    const item = await current(routes.plantItem, /可种植为/, treeItem.id);
    await hasText(item, treeItem.name);
    const itemImage = await image(item, "image", treeItem.icon);
    await tap(item, /查看苹果植株详情|^苹果$/);
    await current(routes.plant, /产物与采收/, tree.id);
    return {
      routes: [routes.plants + "?kind=tree", routes.plant, routes.plantItem],
      plantId: tree.id,
      listImage,
      itemImage,
    };
  });

  await check("灌木目录独立查询与茶苗产物规则", async () => {
    const list = await category("灌木", routes.plants, /灌木.*条结果/s, "bush");
    await search(list, bush.name);
    await (await namedCard(list, bush.name)).tap();
    const detail = await current(routes.plant, /产物与采收/, bush.id);
    await hasText(detail, "茶叶");
    return {
      routes: [routes.plants + "?kind=bush", routes.plant],
      id: bush.id,
    };
  });

  await check("图鉴未知原生 ID 的明确空状态", async () => {
    const targets = [
      [routes.fish, /当前资料中没有这条鱼/],
      [routes.site, /当前资料中没有这个钓点/],
      [routes.crop, /当前资料中没有这项作物/],
      [routes.seed, /当前资料中没有这项种子/],
      [routes.forage, /当前资料中没有这项采集品/],
      [routes.plant, /当前资料中没有这项植株/],
      [routes.plantItem, /当前资料中没有这项物品/],
    ];
    for (const [route, ready] of targets) {
      await open(route + "?id=__catalogue_audit_unknown__", ready);
    }
    return { routes: targets.map(([route]) => route) };
  });

  await check("启用和关闭 SVE 时的采集品可查询性", async () => {
    const record = forageData.profiles.modded.items.find(
      ({ id }) => id === "FlashShifter.StardewValleyExpandedCP_Dewdrop_Berry",
    );
    assert(record, "现役采集品数据应包含 SVE 露水浆果");
    try {
      await selectMods(["SVE"]);
      const list = await open(routes.forageList, /采集品图鉴.*条结果/s);
      await search(list, record.name);
      const row = await namedCard(list, record.name);
      const listImage = await image(row, "image", record.icon);
      await row.tap();
      await current(routes.forage, /出现地点与条件/, record.id);
      await selectMods([]);
      await open(
        routes.forage + "?id=" + encodeURIComponent(record.id),
        /当前资料中没有这项采集品/,
      );
      return {
        routes: [routes.forageList, routes.forage],
        id: record.id,
        listImage,
        disabledResult: "明确空态",
      };
    } finally {
      if ((await prefs())?.selectedMods?.includes("SVE")) {
        await selectMods([]);
      }
    }
  });
};
