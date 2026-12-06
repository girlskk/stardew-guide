"use strict";

const assert = require("node:assert/strict");
const { readResultCount } = require("./result-count.cjs");
const {
  unpackArtisanDetail,
} = require("../../../web/core/domains/artisan/detail-data.ts");

const routes = {
  equipment: "/equipment/pages/list/index",
  trinkets: "/equipment/pages/trinkets/index",
  equipmentDetail: "/equipment/pages/item/index",
  artisan: "/artisan/pages/list/index",
  artisanDetail: "/artisandetail/pages/item/index",
  honey: "/honey/pages/list/index",
  honeyDetail: "/artisandetail/pages/honey/index",
  devices: "/devices/pages/list/index",
  deviceDetail: "/devices/pages/item/index",
  animals: "/animals/pages/list/index",
  animalDetail: "/animals/pages/animal/index",
  products: "/animals/pages/products/index",
  productDetail: "/animals/pages/product/index",
};
const cards = 'button[class*="catalogue-card-module__main"]';
const sortControl = 'button[class*="list-toolbar-module__sortCycle"]';
const filterControl = 'button[id^="catalogue-condition-"]';
const pinControl = 'button[class*="mobile-module__pin"]';
const evidenceControl = 'button[class*="data-notes-module__toggle"]';
const sve = "星露谷扩展（SVE）";
const steel = "(W)11";
const parrot = "(TR)ParrotEgg";
const wine = "(O)348";
const honey = "(O)340";
const rose = JSON.stringify(["honey", honey, "(O)595"]);
const duckEgg = "(O)442";
const modEquipment = "(W)FlashShifter.StardewValleyExpandedCP_Diamond_Wand";
const camel = "FlashShifter.StardewValleyExpandedCP_Camel";
const camelWool = "(O)FlashShifter.StardewValleyExpandedCP_Camel_Wool";

module.exports = async function catalogueEquipment({
  app,
  check,
  open,
  settle,
  text,
  tap,
  find,
  search,
  choose: chooseControl,
  data,
  selectMods,
}) {
  const equipment = data("equipment").profiles;
  const artisan = unpackArtisanDetail(data("artisan")).profiles;
  const devices = data("devices").profiles;
  const animals = data("animals").profiles;

  function readPreferences() {
    return app.evaluate(() =>
      wx.getStorageSync("stardew-mobile-preferences-v19"),
    );
  }

  async function hasText(page, ...expectations) {
    return settle(expectations.join(" / "), async () => {
      const body = await text(page);
      return (
        expectations.every((part) =>
          typeof part === "string" ? body.includes(part) : part.test(body),
        ) && body
      );
    });
  }

  async function count(page, expected) {
    const result = await settle("result count", async () => {
      const result = readResultCount(await text(page));
      return result && (expected === undefined || result.count === expected)
        ? result
        : null;
    });
    return result.count;
  }

  async function fixedPriceOrder(page) {
    assert.equal(await page.$(sortControl), null);
    const order = [];
    for (const card of await page.$$(
      "view[class*=catalogue-card-module__card]",
    )) {
      if (
        (await card.attribute("class")).includes(
          "catalogue-card-module__pinned",
        )
      ) {
        continue;
      }
      const price = await card.$("text[class*=mobile-module__price___]");
      const label = (await price?.text()) || "";
      const value = label.match(/[\d,]+(?=\s*g$)/)?.[0];
      order.push(value ? Number(value.replaceAll(",", "")) : null);
    }
    assert(order.filter((value) => value !== null).length > 1);
    const values = order.map((value) => value ?? -Infinity);
    assert.deepEqual(
      values,
      [...values].sort((a, b) => b - a),
    );
    return order;
  }

  async function onRoute(route, title, id) {
    return settle(`${route}: ${title}`, async () => {
      const page = await app.currentPage();
      if (page?.path.replace(/^\//, "") !== route.slice(1)) {
        return null;
      }
      if (
        id !== undefined &&
        ![id, encodeURIComponent(id)].includes(page.query.id)
      ) {
        return null;
      }
      return (await text(page)).includes(title) ? page : null;
    });
  }

  async function matchingCard(page, name) {
    return settle("result card for " + name, async () => {
      const entries = await page.$$(cards);
      if (entries.length > 16) {
        return null;
      }
      for (const entry of entries) {
        if ((await entry.text()).includes(name)) {
          return entry;
        }
      }
      return null;
    });
  }

  async function selectedCard(page, query, name) {
    await search(page, query);
    return matchingCard(page, name);
  }

  async function openCard(page, name, nextRoute, id) {
    await (await matchingCard(page, name)).tap();
    return onRoute(nextRoute, name, id);
  }

  async function detailEvidence(page, id) {
    const toggle = await find(page, evidenceControl);
    await toggle.tap();
    await hasText(page, "原生 ID", id);
    await toggle.tap();
    await settle(
      "collapse native data notes",
      async () => !(await text(page)).includes("原生 ID · " + id),
    );
  }

  async function qualityPrices(page) {
    const table = await find(page, 'view[class*="quality-module__priceTable"]');
    const [, row] = await table.$$('view[class*="quality-module__priceRow"]');
    assert(row, "The four-quality table must display a price row");
    const cells = await row.$$('view[class*="quality-module__matrixValue"]');
    assert.equal(cells.length, 4);
    return Promise.all(
      cells.map(async (cell) =>
        Number((await cell.text()).trim().replaceAll(",", "")),
      ),
    );
  }

  async function sortCycle(
    page,
    labels,
    { changesOrder = true, limit = 4 } = {},
  ) {
    const samples = [];
    for (const label of labels) {
      const control = await settle("sort " + label, async () => {
        const el = await page.$(sortControl);
        return (await el?.text())?.trim() === label && el;
      });
      const leadingItems = (await page.$$(cards)).slice(0, limit);
      assert(leadingItems.length >= 2);
      const names = await Promise.all(
        leadingItems.map(async (item) => {
          const name = await item.$('text[class*="mobile-module__fishName"]');
          return ((await name?.text()) ?? (await item.text())).trim();
        }),
      );
      samples.push({ label, firstResults: names });
      await control.tap();
    }
    await settle(
      "restore default sort",
      async () =>
        (await (await page.$(sortControl))?.text())?.trim() === labels[0],
    );
    const orders = new Set(
      samples.map(({ firstResults }) => JSON.stringify(firstResults)),
    );
    assert.equal(
      orders.size > 1,
      changesOrder,
      "Rendered order must reflect the actual sorting keys",
    );
    return samples;
  }

  async function showFilters(page) {
    await find(page, filterControl);
  }

  async function choose(page, label, option) {
    if (!String(label).includes("内容来源")) {
      return chooseControl(page, label, option);
    }
    const trigger = await find(page, filterControl);
    await trigger.tap();
    const panel = await settle("来源筛选面板", () =>
      page.$('view[id$="-panel"]'),
    );
    const target = await settle("来源选项", async () => {
      for (const chip of await panel.$$(
        "button[class*=filter-group-module__filterChip]",
      )) {
        const value = (await chip.text()).replace(/^✓\s*/, "").trim();
        if (
          typeof option === "string" ? value === option : option.test(value)
        ) {
          return chip;
        }
      }
      return null;
    });
    await target.tap();
    await settle("来源草稿已选", async () => {
      for (const item of await panel.$$(
        "button[class*=filter-group-module__filterChip]",
      )) {
        const value = (await item.text()).replace(/\s/g, " ").trim();
        if (
          value.startsWith("✓") &&
          (typeof option === "string"
            ? value.includes(option)
            : option.test(value.replace(/^✓\s*/, "")))
        ) {
          return true;
        }
      }
      return false;
    });
    await tap(panel, "应用");
    await settle(
      "来源已应用",
      async () => !(await page.$('view[id$="-panel"]')),
    );
  }

  async function changePin(page, id) {
    const pin = await find(page, pinControl);
    const selected = async () =>
      (await readPreferences()).pinnedIds.includes(id);
    const previous = await selected();
    let tapped = false;
    try {
      await pin.tap();
      tapped = true;
      await settle(
        "persist pin " + id,
        async () => (await selected()) !== previous,
      );
      if (!previous) {
        await hasText(page, "置顶");
      }
    } finally {
      if (tapped && (await selected()) !== previous) {
        await (await find(page, pinControl)).tap();
        await settle(
          "restore pin " + id,
          async () => (await selected()) === previous,
        );
      }
    }
  }

  const initialMods = (await readPreferences())?.selectedMods ?? [];
  try {
    await check(
      "equipment: category, sort, search and actual weapon detail",
      async () => {
        const record = equipment.vanilla.items.find(
          (item) => item.id === steel,
        );
        const list = await open(routes.equipment, /共\s+\d+\s*条结果/);
        const total = await count(list, equipment.vanilla.items.length);
        const sorts = await sortCycle(list, [
          "等级升序",
          "名称",
          "最高基础伤害降序",
        ]);
        await chooseControl(list, "装备分类", "剑");
        const swordCount = await count(
          list,
          equipment.vanilla.items.filter((item) => item.kind === "sword")
            .length,
        );
        assert.equal(
          await list.$(filterControl),
          null,
          "A vanilla-only equipment catalogue has a single source",
        );
        await search(list, "no-equipment-audit-match");
        await hasText(list, "没有符合条件的装备");
        await tap(list, /清空搜索与筛选/);
        await count(list, total);
        await selectedCard(list, steel, record.name);
        await changePin(list, steel);
        const item = await openCard(
          list,
          record.name,
          routes.equipmentDetail,
          steel,
        );
        const damage = `${record.stats.minDamage}–${record.stats.maxDamage}`;
        await hasText(item, "基础攻击力", damage, "探险家公会", "750", "50 g");
        await detailEvidence(item, steel);
        await app.navigateBack();
        const returned = await onRoute(routes.equipment, record.name);
        assert.equal(await (await find(returned, "input")).value(), steel);
        return {
          routes: [routes.equipment, routes.equipmentDetail],
          id: steel,
          total,
          swordCount,
          sorts,
          damage,
          buyGold: 750,
          sellGold: 50,
          queryRestored: true,
          pinPersistence: true,
        };
      },
    );

    await check("equipment: weapon reference rating modal", async () => {
      const item = await open(
        `${routes.equipmentDetail}?id=${encodeURIComponent(steel)}`,
        /参考评分/,
      );
      await tap(item, "ⓘ");
      await app.native().confirmModal();
      await hasText(item, "钢制轻剑", "9/100");
      return {
        route: routes.equipmentDetail,
        id: steel,
        rating: 9,
        modalConfirmed: true,
      };
    });

    await check(
      "equipment trinkets: fixed name order and acquisition toggling",
      async () => {
        const record = equipment.vanilla.items.find(
          (item) => item.id === parrot,
        );
        const list = await open(routes.trinkets, /共\s+\d+\s*条结果/);
        const trinkets = equipment.vanilla.items.filter(
          (item) => item.kind === "trinket",
        );
        const total = await count(list, trinkets.length);
        const saleValues = [
          ...new Set(trinkets.map((item) => item.sale.price)),
        ];
        assert.deepEqual(saleValues, [1000]);
        assert.equal(await list.$(sortControl), null);
        await selectedCard(list, parrot, record.name);
        await changePin(list, parrot);
        const item = await openCard(
          list,
          record.name,
          routes.equipmentDetail,
          parrot,
        );
        await hasText(item, "出售参考", /1,?000\s*g/, "等级效果", "重铸");
        await tap(item, /展开获取条件/);
        await hasText(item, "解锁战斗精通后", "收起获取条件");
        await tap(item, /收起获取条件/);
        await settle(
          "collapse trinket source conditions",
          async () => !(await text(item)).includes("解锁战斗精通后"),
        );
        return {
          routes: [routes.trinkets, routes.equipmentDetail],
          id: parrot,
          total,
          saleGold: record.sale.price,
          levels: record.trinket.levelEffects.rows.length,
          sourceToggle: true,
        };
      },
    );

    await check(
      "artisan: catalogue summary, wine input and linked machine",
      async () => {
        const list = await open(routes.artisan, /共\s+\d+\s*条结果/);
        const total = await count(list, artisan.vanilla.items.length);
        const descendingPrices = await fixedPriceOrder(list);
        assert.equal(await list.$("#catalogue-condition-artisan-goods"), null);
        assert.doesNotMatch(await text(list), /设备筛选|全部设备/);
        await selectedCard(list, wine, "果酒");
        await changePin(list, wine);
        const item = await openCard(list, "果酒", routes.artisanDetail, wine);
        await choose(item, /切换加工设备/, "小桶");
        await choose(item, /切换投入原料/, /^杨桃$/);
        await hasText(item, "杨桃果酒", "成品风味", "小桶");
        const beforeAging = await text(item);
        await choose(item, /切换加工设备/, "木桶");
        await hasText(item, "木桶", "投入品质");
        assert.notEqual(await text(item), beforeAging);
        await choose(item, /切换加工设备/, "小桶");
        await tap(item, /小桶\s*→/);
        const machine = await onRoute(routes.deviceDetail, "小桶", "(BC)12");
        await hasText(machine, "制作配方", "已收录加工规则");
        await app.navigateBack();
        await onRoute(routes.artisanDetail, "果酒", wine);
        return {
          routes: [routes.artisan, routes.artisanDetail, routes.deviceDetail],
          id: wine,
          total,
          descendingPrices,
          selectedInput: "杨桃",
          switchedMachine: "木桶",
          linkedMachine: "(BC)12",
          back: true,
        };
      },
    );

    await check(
      "artisan: wine and juice have distinct packages and jam opens from shared details",
      async () => {
        const paths = data("artisan-detail-index");
        const packages = data("artisan-weapp-detail-packages");
        const juice = "(O)350";
        const jam = "(O)344";
        assert(packages[paths[wine]]);
        assert(packages[paths[juice]]);
        assert.notEqual(packages[paths[wine]], packages[paths[juice]]);
        assert.equal(packages[paths[jam]], undefined);
        const samples = [
          { id: wine, name: "果酒", machine: "小桶" },
          { id: juice, name: "果汁", machine: "小桶" },
          { id: jam, name: "果酱", machine: "罐头瓶" },
        ];
        const details = [];
        for (const sample of samples) {
          const list = await open(routes.artisan, /共\s+\d+\s*条结果/);
          await selectedCard(list, sample.id, sample.name);
          const item = await openCard(
            list,
            sample.name,
            routes.artisanDetail,
            sample.id,
          );
          await hasText(item, "每批投入", sample.machine);
          await detailEvidence(item, sample.id);
          details.push({
            id: sample.id,
            package: packages[paths[sample.id]] ?? "artisan-product-shared",
          });
        }
        return { details };
      },
    );

    await check(
      "honey: nectar growth season, fixed price, pin and shared artisan entry",
      async () => {
        const list = await open(routes.honey, /共\s+\d+\s*条结果/);
        const total = await count(list, 7);
        const descendingPrices = await fixedPriceOrder(list);
        assert.equal(await list.$("#catalogue-condition-honey"), null);
        const growthSeason = /蜜源花生长季节/;
        await choose(list, growthSeason, "春季");
        await count(list, 2);
        await choose(list, growthSeason, "夏季");
        await count(list, 3);
        await choose(list, growthSeason, "秋季");
        await count(list, 2);
        await matchingCard(list, "玫瑰仙子蜂蜜");
        await choose(list, growthSeason, "冬季");
        await count(list, 0);
        await choose(list, growthSeason, "全部季节");
        await count(list, 7);
        await selectedCard(list, "玫瑰仙子", "玫瑰仙子蜂蜜");
        await count(list, 1);
        await changePin(list, rose);
        await (await matchingCard(list, "玫瑰仙子蜂蜜")).tap();
        const item = await onRoute(routes.honeyDetail, "玫瑰仙子蜂蜜", rose);
        await hasText(item, "蜂房", "玫瑰仙子");
        const prices = await qualityPrices(item);
        assert([680, 952].includes(prices[0]));
        await detailEvidence(item, honey);
        await tap(item, /查看完整工匠物品资料/);
        const related = await onRoute(routes.artisanDetail, "蜂蜜", honey);
        await hasText(related, "蜜源", "蜂房");
        await app.navigateBack();
        await onRoute(routes.honeyDetail, "玫瑰仙子蜂蜜", rose);
        return {
          routes: [routes.honey, routes.honeyDetail, routes.artisanDetail],
          id: rose,
          total,
          descendingPrices,
          counts: { spring: 2, summer: 3, fall: 2, winter: 0, all: 7 },
          normalQualityPrice: prices[0],
          linkedArtisanId: honey,
        };
      },
    );

    await check(
      "devices: recipe-unlock skill, fixed name order and linked artisan product",
      async () => {
        const list = await open(routes.devices, /共\s+\d+\s*条结果/);
        const total = await count(list, devices.vanilla.devices.length);
        assert.equal(await list.$(sortControl), null);
        const skill = "配方解锁职业";
        await chooseControl(list, skill, "耕种");
        const farming = await count(list, 8);
        await matchingCard(list, "小桶");
        await chooseControl(list, skill, "其他");
        const other = await count(list, 21);
        await selectedCard(list, "磨坊", "磨坊");
        await count(list, 1);
        await chooseControl(list, skill, "全部职业");
        await selectedCard(list, "蜂房", "蜂房");
        await count(list, 1);
        await changePin(list, "(BC)10");
        const item = await openCard(
          list,
          "蜂房",
          routes.deviceDetail,
          "(BC)10",
        );
        await hasText(item, "制作配方", "木材", "煤炭", "工匠产物");
        await detailEvidence(item, "(BC)10");
        await tap(item, /蜂蜜\s*→/);
        await onRoute(routes.artisanDetail, "蜂蜜", honey);
        await app.navigateBack();
        await onRoute(routes.deviceDetail, "蜂房", "(BC)10");
        return {
          routes: [routes.devices, routes.deviceDetail, routes.artisanDetail],
          id: "(BC)10",
          total,
          counts: { farming, other },
          linkedArtisanId: honey,
        };
      },
    );

    await check(
      "animals: original duck purchase, cycle and detail-to-product navigation",
      async () => {
        const list = await open(routes.animals, /共\s+\d+\s*条结果/);
        const total = await count(list, animals.vanilla.animals.length);
        assert.equal(await list.$(sortControl), null);
        await selectedCard(list, "Duck", "鸭");
        await count(list, 1);
        await changePin(list, JSON.stringify(["animal", "Duck"]));
        const duck = await openCard(list, "鸭", routes.animalDetail, "Duck");
        await hasText(
          duck,
          "所需建筑",
          "大鸡舍",
          "产出周期",
          /2\s*天/,
          /1,?200\s*g/,
        );
        await detailEvidence(duck, "Duck");
        await tap(duck, /鸭蛋\s*→/);
        const egg = await onRoute(routes.productDetail, "鸭蛋", duckEgg);
        await hasText(egg, "来源动物", "工匠加工产物", "鸭蛋黄酱");
        await app.navigateBack();
        await onRoute(routes.animalDetail, "鸭", "Duck");
        return {
          routes: [routes.animals, routes.animalDetail, routes.productDetail],
          id: "Duck",
          total,
          purchaseGold: 1200,
          produceDays: 2,
          linkedProduct: duckEgg,
        };
      },
    );

    await check(
      "animal products: price sort, quality table and follow related links",
      async () => {
        const list = await open(routes.products, /共\s+\d+\s*条结果/);
        const total = await count(list, animals.vanilla.products.length);
        assert.equal(await list.$(sortControl), null);
        await selectedCard(list, duckEgg, "鸭蛋");
        await changePin(list, duckEgg);
        const item = await openCard(
          list,
          "鸭蛋",
          routes.productDetail,
          duckEgg,
        );
        await hasText(item, "售价与食用", "来源动物", "工匠加工产物");
        const prices = await qualityPrices(item);
        const expected = animals.vanilla.products.find(
          (product) => product.id === duckEgg,
        ).prices;
        assert(
          [expected.none, expected.rancher].some((values) =>
            values.every((value, index) => value === prices[index]),
          ),
        );
        await tap(item, /鸭蛋黄酱\s*→/);
        await onRoute(routes.artisanDetail, "鸭蛋黄酱", "(O)307");
        await app.navigateBack();
        const returned = await onRoute(routes.productDetail, "鸭蛋", duckEgg);
        await tap(returned, /^鸭\s*→$/);
        await onRoute(routes.animalDetail, "鸭", "Duck");
        return {
          routes: [
            routes.products,
            routes.productDetail,
            routes.artisanDetail,
            routes.animalDetail,
          ],
          id: duckEgg,
          total,
          prices,
          linkedAnimal: "Duck",
          linkedArtisanId: "(O)307",
        };
      },
    );

    await check(
      "catalogue: enable SVE for targeted source projection",
      async () => {
        await selectMods(["SVE"]);
        assert.deepEqual((await readPreferences()).selectedMods, ["SVE"]);
        return { selectedMods: ["SVE"] };
      },
    );

    await check(
      "equipment: SVE source filter includes mod weapon and hides original fixture",
      async () => {
        const record = equipment.modded.items.find(
          (item) => item.id === modEquipment,
        );
        const list = await open(routes.equipment, /共\s+\d+\s*条结果/);
        await showFilters(list);
        await choose(list, /装备内容来源/, sve);
        await search(list, steel);
        await hasText(list, "没有符合条件的装备");
        await selectedCard(list, modEquipment, record.name);
        const item = await openCard(
          list,
          record.name,
          routes.equipmentDetail,
          modEquipment,
        );
        await hasText(item, record.name, sve);
        return {
          routes: [routes.equipment, routes.equipmentDetail],
          id: modEquipment,
          hiddenOriginalId: steel,
          selectedSource: "SVE",
        };
      },
    );

    await check(
      "device: four SVE recipe variants remain local and survive related-page back",
      async () => {
        const id = "(BC)12";
        const before = await readPreferences();
        const page = await open(
          `${routes.deviceDetail}?id=${encodeURIComponent(id)}`,
          /苏珊制作技巧/,
        );
        const variants = [
          [false, false, 30],
          [true, false, 20],
          [true, true, 30],
          [false, true, 65],
        ];
        const recipe = (wood) => new RegExp(`木材\\s*×\\s*${wood}\\b`);
        await hasText(page, recipe(variants[0][2]));
        for (const [index, control] of [
          "苏珊制作技巧",
          "SVE平衡工艺品",
          "苏珊制作技巧",
        ].entries()) {
          await tap(page, control);
          await hasText(page, recipe(variants[index + 1][2]));
        }
        await tap(page, /果酒\s*→/);
        await onRoute(routes.artisanDetail, "果酒", wine);
        await app.navigateBack();
        const returned = await onRoute(routes.deviceDetail, "小桶", id);
        await hasText(returned, recipe(65));
        const after = await readPreferences();
        assert.deepEqual(after.artisanEvents, before.artisanEvents);
        assert.deepEqual(after.selectedMods, before.selectedMods);
        return {
          routes: [routes.deviceDetail, routes.artisanDetail],
          id,
          variants,
          localOnly: true,
          afterBackWood: 65,
        };
      },
    );

    await check(
      "animals: SVE camel, native gated product and two-way relation",
      async () => {
        const list = await open(routes.animals, /共\s+\d+\s*条结果/);
        await showFilters(list);
        await choose(list, /动物内容来源/, sve);
        await search(list, "Duck");
        await hasText(list, "没有符合条件的动物");
        await selectedCard(list, camel, "骆驼");
        const detail = await openCard(list, "骆驼", routes.animalDetail, camel);
        await hasText(detail, "骆驼毛", "所需建筑");
        await tap(detail, /骆驼毛\s*→/);
        const product = await onRoute(
          routes.productDetail,
          "骆驼毛",
          camelWool,
        );
        await hasText(product, "来源动物", "骆驼");
        await app.navigateBack();
        await onRoute(routes.animalDetail, "骆驼", camel);
        const products = await open(routes.products, /共\s+\d+\s*条结果/);
        await showFilters(products);
        await choose(products, /畜产品内容来源/, sve);
        await selectedCard(products, camelWool, "骆驼毛");
        await count(products, 1);
        return {
          routes: [
            routes.animals,
            routes.animalDetail,
            routes.products,
            routes.productDetail,
          ],
          id: camel,
          productId: camelWool,
          selectedSource: "SVE",
        };
      },
    );

    await check(
      "artisan: SVE-only yarn uses the actual SVE device",
      async () => {
        const id = "(O)FlashShifter.StardewValleyExpandedCP_Yarn";
        const deviceId =
          "(BC)FlashShifter.StardewValleyExpandedCP_Yarn_Spooler";
        const list = await open(routes.artisan, /共\s+\d+\s*条结果/);
        await showFilters(list);
        await choose(list, /工匠物品内容来源/, sve);
        await search(list, wine);
        await hasText(list, "没有符合条件的工匠物品");
        await selectedCard(list, id, "纱线");
        const item = await openCard(list, "纱线", routes.artisanDetail, id);
        await hasText(item, sve, "绕线机", "每批投入");
        await tap(item, /绕线机\s*→/);
        const machine = await onRoute(routes.deviceDetail, "绕线机", deviceId);
        await hasText(machine, "工匠产物", "纱线");
        return {
          routes: [routes.artisan, routes.artisanDetail, routes.deviceDetail],
          id,
          deviceId,
          selectedSource: "SVE",
        };
      },
    );

    await check(
      "honey: Bear Family flavor and conditional trinket dependency",
      async () => {
        const bear = "熊家族";
        const peach = "(O)MadDog.HashtagBearFam_FerskenPeach_Honey";
        const peachEntry = JSON.stringify(["honey", peach, null]);
        const keychain = "(O)MadDog.HashtagBearFam_BearFamilyKeyChain";
        await selectMods(["SVE", "BF"]);
        const honeyList = await open(routes.honey, /共\s+\d+\s*条结果/);
        await showFilters(honeyList);
        await choose(honeyList, /花蜜内容来源/, bear);
        await selectedCard(honeyList, peach, "费什肯桃子蜂蜜");
        const honeyItem = await openCard(
          honeyList,
          "费什肯桃子蜂蜜",
          routes.honeyDetail,
          peachEntry,
        );
        await hasText(honeyItem, "BF", "物品参考", "熔炉");
        const before = await open(routes.trinkets, /共\s+\d+\s*条结果/);
        await search(before, keychain);
        await hasText(before, "没有符合条件的饰品");
        await selectMods(["SVE", "BF", "SNS"]);
        const after = await open(routes.trinkets, /共\s+\d+\s*条结果/);
        assert.equal(await after.$(sortControl), null);
        await selectedCard(after, keychain, "熊家族纪念钥匙扣");
        const item = await openCard(
          after,
          "熊家族纪念钥匙扣",
          routes.equipmentDetail,
          keychain,
        );
        await hasText(item, "武器钥饰附件", bear);
        return {
          routes: [
            routes.honey,
            routes.honeyDetail,
            routes.trinkets,
            routes.equipmentDetail,
          ],
          peachEntry,
          keychain,
          source: "BF",
          requiredMod: "SNS",
        };
      },
    );
  } finally {
    await selectMods(initialMods);
  }
};
