"use strict";

const assert = require("node:assert/strict");
const { readResultCount } = require("./result-count.cjs");

const catalogue = "/pages/catalogue/index";
const planning = "/pages/planning/index";
const settings = "/pages/settings/index";
const mods = "/pages/mods/index";
const events = "/pages/events/index";
const planting = "/planting/pages/calendar/index";
const planningSettings = "/planting/pages/settings/index";
const categoryItem = "view[class*=mobile-module__categoryItem]";
const planningEntryCount = 15;
const categories = [
  ["seeds", "种子", "/crop/pages/seeds/index"],
  ["crops", "作物", "/crop/pages/crops/index"],
  ["flowers", "花", "/plants/pages/list/index", "flower"],
  ["honey", "花蜜", "/honey/pages/list/index"],
  ["trees", "树", "/plants/pages/list/index", "tree"],
  ["shrubs", "灌木", "/plants/pages/list/index", "bush"],
  ["fish", "鱼类", "/pages/fish-list/index"],
  ["animals", "动物", "/animals/pages/list/index"],
  ["animal-products", "畜产品", "/animals/pages/products/index"],
  ["forage", "采集品", "/forage/pages/list/index"],
  ["cooking", "料理", "/cooking/pages/list/index"],
  ["artisan-goods", "工匠物品", "/artisan/pages/list/index"],
  ["devices", "设备", "/devices/pages/list/index"],
  ["sites", "钓点", "/pages/sites/index"],
  ["equipment", "装备", "/equipment/pages/list/index"],
  ["trinkets", "饰品", "/equipment/pages/trinkets/index"],
  ["monsters", "怪物", "/monsters/pages/list/index"],
];
const farmingNames = {
  0: "牧场主",
  1: "农耕人",
  2: "鸡舍大师",
  3: "牧羊人",
  4: "工匠",
  5: "农业学家",
};
const morganAny = "摩根畜产品奖励（任意玩家）";
const morganCurrent = "摩根畜产品奖励（当前玩家）";

module.exports = async ({
  app,
  check,
  open,
  settle,
  text,
  button,
  tap,
  find,
  search,
  data,
  at,
  prefs,
}) => {
  const readMods = async () => (await prefs())?.selectedMods ?? [];
  const packs = data("catalogue").profiles.modded.contentPacks.filter(
    ({ id }) => id !== "V",
  );
  const switchTab = async (route) => {
    await app.switchTab(route);
    return at(route);
  };
  const back = async (route) => {
    await app.navigateBack();
    return at(route);
  };
  const categoryName = async (node) =>
    (
      await (await node.$("text[class*=mobile-module__categoryName]"))?.text()
    )?.trim();
  const readCounts = async (page) => {
    const counts = {};
    for (const node of await page.$$(categoryItem)) {
      const name = await categoryName(node);
      const category = categories.find(([, label]) => label === name);
      const count = await (
        await node.$("text[class*=mobile-module__categoryStatus]")
      )?.text();
      const digits = count?.match(/^\s*(\d+)\s*(?:种|处)\s*$/);
      if (category && digits) {
        counts[category[0]] = Number(digits[1]);
      }
    }
    return counts;
  };
  const waitCounts = (page) =>
    settle("17 category counts", async () => {
      const counts = await readCounts(page);
      return Object.keys(counts).length === categories.length && counts;
    });

  await check("wechat-home-layout", async () => {
    const box = async (node) => ({
      ...(await node.offset()),
      ...(await node.size()),
    });
    const home = await open(catalogue, /图鉴/);
    const categoryNodes = await settle(
      "first five catalogue cards",
      async () => {
        const nodes = await home.$$(categoryItem);
        return nodes.length >= 5 && nodes;
      },
    );
    const byName = new Map(
      await Promise.all(
        categoryNodes.map(async (node) => [await categoryName(node), node]),
      ),
    );
    const cards = await Promise.all(
      ["种子", "作物", "花", "花蜜", "树"].map((label) => {
        const category = byName.get(label);
        assert(category, `Missing catalogue card: ${label}`);
        return settle(`catalogue card ${label}`, () => category.$("button"));
      }),
    );
    const catalogueBoxes = await Promise.all(cards.map(box));
    const firstCard = catalogueBoxes[0];
    const catalogueIcon = await box(
      await settle("seed icon", () => cards[0].$("image")),
    );
    for (const [index, card] of catalogueBoxes.slice(0, 4).entries()) {
      assert(Math.abs(card.top - firstCard.top) <= 2, "Catalogue first row");
      if (index > 0) {
        assert(
          card.left >=
            catalogueBoxes[index - 1].left +
              catalogueBoxes[index - 1].width -
              1,
          "Catalogue cards do not overlap",
        );
      }
    }
    assert(catalogueBoxes[4].top > firstCard.top, "Catalogue fifth card wraps");
    assert(
      catalogueIcon.width > 0 &&
        catalogueIcon.height > 0 &&
        catalogueIcon.width <= firstCard.width / 2,
      "Catalogue icon must fit comfortably inside one card",
    );

    const planningPage = await switchTab(planning);
    const entry = await settle("planting card", () =>
      button(planningPage, /^种植规划\s*按播种日期/),
    );
    const planningCard = await box(entry);
    const planningIcon = await box(
      await settle("planting card icon", () => entry.$("image")),
    );
    const description = await settle("planting card description", async () => {
      const children = await entry.$$("text");
      for (const child of children) {
        const label = (await child.text())?.trim();
        if (label?.startsWith("按播种日期")) {
          return child;
        }
      }
      return null;
    });
    const planningCopy = await box(description);
    assert(
      planningIcon.width > 0 &&
        planningIcon.height > 0 &&
        planningIcon.width <= planningCard.width / 4,
      "Planning icon must leave room for text",
    );
    assert(
      planningCopy.left >= planningIcon.left + planningIcon.width - 1 &&
        planningCopy.width >= planningCard.width / 2 &&
        planningCopy.top < planningIcon.top + planningIcon.height &&
        planningCopy.top + planningCopy.height > planningIcon.top,
      "Planning description sits beside the icon in a readable text column",
    );
    return {
      catalogueBoxes,
      catalogueIcon,
      planningCard,
      planningIcon,
      planningCopy,
    };
  });

  await check("一级导航与入口数量", async () => {
    await open(catalogue, /图鉴/);
    const planningPage = await switchTab(planning);
    const entries = await settle(
      `${planningEntryCount} planning entries`,
      async () => {
        const nodes = await planningPage.$$(
          "button[class*=planning-module__entry]",
        );
        return nodes.length === planningEntryCount && nodes;
      },
    );
    const my = await switchTab(settings);
    await find(my, "#settings-mod-summary");
    await find(my, "#settings-event-summary");
    const home = await switchTab(catalogue);
    return {
      tabs: [catalogue, planning, settings],
      planningEntries: entries.length,
      catalogueCategories: Object.keys(await waitCounts(home)).length,
    };
  });

  await check("图鉴网格、图标、搜索和空状态", async () => {
    const page = await open(catalogue, /图鉴/);
    const counts = await waitCounts(page);
    const categoryNodes = await page.$$(categoryItem);
    const offsets = await Promise.all(
      categoryNodes.slice(0, 5).map((node) => node.offset()),
    );
    for (const offset of offsets.slice(0, 4)) {
      assert(
        Math.abs(offset.top - offsets[0].top) <= 1,
        "first four categories share a row",
      );
    }
    for (let index = 1; index < 4; index++) {
      assert(
        offsets[index].left > offsets[index - 1].left,
        "category columns advance",
      );
    }
    assert(offsets[4].top > offsets[0].top, "fifth category starts next row");
    const icons = await Promise.all(
      categoryNodes.map(async (node) => {
        const src = await (await node.$("image"))?.attribute("src");
        assert(src, "missing category icon source");
        return src;
      }),
    );
    assert.equal(new Set(icons).size, 17);
    for (const src of icons) {
      const image = await app.callWxMethod("getImageInfo", { src });
      assert.equal(image.errMsg, "getImageInfo:ok", src);
      assert(image.width > 0 && image.height > 0, src);
    }
    await search(page, "饲养与产物资料");
    await settle("description search", async () => {
      const found = await readCounts(page);
      return (
        Object.keys(found).length === 1 && found.animals === counts.animals
      );
    });
    await search(page, "zzzzNoCatalogueMatch");
    await settle("catalogue no-result state", async () =>
      /没有匹配的分类/.test(await text(page)),
    );
    await tap(page, "清除");
    await waitCounts(page);
    return {
      categoryCounts: counts,
      icons: icons.length,
      columns: 4,
      searchByDescription: true,
    };
  });

  for (const [id, label, route, kind] of categories) {
    await check("图鉴首页入口 · " + label, async () => {
      const home = await open(catalogue, /图鉴/);
      const card = await settle("category label " + label, async () => {
        for (const node of await home.$$(categoryItem)) {
          if ((await categoryName(node)) === label) {
            return node.$("button");
          }
        }
        return null;
      });
      await card.tap();
      const list = await at(route);
      const result = await settle("ready category " + id, async () =>
        readResultCount(await text(list)),
      );
      if (kind) {
        assert.equal(list.query?.kind, kind);
      }
      await back(catalogue);
      return { category: id, route, kind: kind ?? null, summary: result.text };
    });
  }

  async function applyMods(page, selected) {
    const controls = await settle("native Mod switches", async () => {
      const nodes = await page.$$("switch");
      return nodes.length === packs.length && nodes;
    });
    for (let index = 0; index < packs.length; index++) {
      const { id } = packs[index];
      const enabled = selected.includes(id);
      if ((await readMods()).includes(id) === enabled) {
        continue;
      }
      await controls[index].tap();
      await settle(
        "persist Mod " + id,
        async () => (await readMods()).includes(id) === enabled,
      );
    }
    assert.deepEqual(
      (await readMods()).slice().sort(),
      selected.slice().sort(),
    );
    return controls.length;
  }

  const openSummary = async (id, route) => {
    const page = await switchTab(settings);
    const entry = await settle("settings summary " + id, async () => {
      for (const node of await page.$$(
        "button[class*=settings-module__summaryEntry]",
      )) {
        if (await node.$("#settings-" + id + "-summary")) {
          return node;
        }
      }
      return null;
    });
    await entry.tap();
    return at(route);
  };
  const openModSummary = () => openSummary("mod", mods);
  const modTags = async (page) =>
    Promise.all(
      (await page.$$("text[class*=settings-module__selectionTag]")).map(
        (node) => node.text(),
      ),
    );

  await check("Mod 九项开关、双入口、计数变更与保存", async () => {
    const previous = await readMods();
    try {
      const viaSettings = await openModSummary();
      const all = packs.map(({ id }) => id);
      const switches = await applyMods(viaSettings, all);
      const my = await back(settings);
      assert.match(
        await (await find(my, "#settings-mod-summary")).text(),
        /原版.*9 个 Mod/,
      );

      const home = await switchTab(catalogue);
      const fullTags = await settle("10 full-selection tags", async () => {
        const tags = await modTags(home);
        return tags.length === 10 && tags;
      });
      assert.equal(fullTags[0], "原版");
      await (
        await find(home, "button[class*=settings-module__selectionEntry]")
      ).tap();
      const viaHome = await at(mods);
      await applyMods(viaHome, []);
      const vanillaHome = await back(catalogue);
      const vanilla = await waitCounts(vanillaHome);
      assert.deepEqual(await modTags(vanillaHome), ["原版"]);

      await (
        await find(
          vanillaHome,
          "button[class*=settings-module__selectionEntry]",
        )
      ).tap();
      await applyMods(await at(mods), ["SVE"]);
      const sveHome = await back(catalogue);
      const sve = await waitCounts(sveHome);
      assert(sve.equipment > vanilla.equipment);
      assert(sve.animals > vanilla.animals);
      const reopened = await open(catalogue, /图鉴/);
      assert.deepEqual(await readMods(), ["SVE"]);
      assert.deepEqual(await modTags(reopened), ["原版", "SVE"]);
      return {
        switches,
        vanillaPermanent: true,
        none: vanilla,
        sve,
        persisted: true,
      };
    } finally {
      await applyMods(await openModSummary(), previous);
      await back(settings);
    }
  });

  async function pickFarming(page, column, option) {
    const choice = await settle("farming Picker " + option, async () => {
      const rows = await page.$$("view[class*=settings-module__professionRow]");
      const pickers = await rows[1]?.$$("picker");
      const picker = pickers?.[column];
      const range = (await picker?.attribute("range"))?.split(",") ?? [];
      const index = range.indexOf(option);
      return index >= 0 && { picker, index };
    });
    await choice.picker.trigger("change", { value: String(choice.index) });
  }

  await check("我的职业布局、合法 5/10 级分支与保存", async () => {
    const original = (await prefs())?.professions?.farming ?? {
      level5: null,
      level10: null,
    };
    let page = await switchTab(settings);
    try {
      const rows = await settle(
        "five profession rows and heading",
        async () => {
          const nodes = await page.$$(
            "view[class*=settings-module__professionRow]",
          );
          return nodes.length === 6 && nodes;
        },
      );
      for (const row of rows.slice(1)) {
        const label = await row.$("view[class*=settings-module__skillLabel]");
        const first = await row.$("picker");
        assert(label && first);
        const left = await label.offset();
        const choice = await first.offset();
        assert(
          choice.left > left.left,
          "profession Picker sits beside skill label",
        );
        assert(
          Math.abs(choice.top - left.top) < 22,
          "profession Picker aligns with skill row",
        );
      }
      await pickFarming(page, 0, "农耕人");
      await pickFarming(page, 1, "工匠");
      await settle(
        "persist farming artisan",
        async () => (await prefs())?.professions?.farming?.level10 === "4",
      );
      await pickFarming(page, 0, "牧场主");
      await settle("switch parent clears old child", async () => {
        const branch = (await prefs())?.professions?.farming;
        return branch?.level5 === "0" && branch.level10 === null;
      });
      await pickFarming(page, 1, "牧羊人");
      await settle(
        "persist farming shepherd",
        async () => (await prefs())?.professions?.farming?.level10 === "3",
      );
      page = await open(settings, /职业/);
      assert.deepEqual((await prefs()).professions.farming, {
        level5: "0",
        level10: "3",
      });
      return {
        skillRows: rows.length - 1,
        invalidatedArtisan: true,
        savedShepherd: true,
      };
    } finally {
      page = await switchTab(settings);
      await pickFarming(page, 0, farmingNames[original.level5] ?? "未选择");
      if (original.level5 !== null) {
        await pickFarming(page, 1, farmingNames[original.level10] ?? "未选择");
      }
    }
  });

  const openEvents = () => openSummary("event", events);

  const eventSwitch = async (page, name) =>
    settle("native event switch " + name, async () => {
      for (const row of await page.$$(
        "view[class*=settings-module__eventRow]",
      )) {
        const label = await row.$("text[class*=settings-module__eventLabel]");
        if ((await label?.text()) === name) {
          return row.$("switch");
        }
      }
      return null;
    });

  const setMorgan = async (page, field, name, enabled) => {
    if (Boolean((await prefs())?.artisanEvents?.[field]) === enabled) {
      return;
    }
    await (await eventSwitch(page, name)).tap();
    await settle(
      "persist event " + field,
      async () => Boolean((await prefs())?.artisanEvents?.[field]) === enabled,
    );
  };

  await check("事件开关联动、缺少 Mod 提示与返回", async () => {
    const previousMods = await readMods();
    const original = (await prefs())?.artisanEvents ?? {};
    const viaSettings = await openModSummary();
    await applyMods(
      viaSettings,
      previousMods.filter((id) => id !== "SVE"),
    );
    await back(settings);
    try {
      const page = await openEvents();
      const switches = await settle("12 native event switches", async () => {
        const controls = await page.$$("switch");
        return controls.length === 12 && controls;
      });
      await setMorgan(page, "morganAnimalGoods", morganAny, false);
      await setMorgan(page, "morganAnimalGoodsCurrent", morganCurrent, true);
      assert.equal((await prefs()).artisanEvents.morganAnimalGoods, true);
      const my = await back(settings);
      assert.match(
        await (await find(my, "#settings-event-note")).text(),
        /未启用|需启用/,
      );

      const again = await openEvents();
      await setMorgan(again, "morganAnimalGoods", morganAny, false);
      assert.equal(
        (await prefs()).artisanEvents.morganAnimalGoodsCurrent,
        false,
      );
      await back(settings);
      return {
        switches: switches.length,
        currentImpliesAny: true,
        clearingAnyClearsCurrent: true,
        inactiveWarning: true,
      };
    } finally {
      const page = await openEvents();
      await setMorgan(page, "morganAnimalGoodsCurrent", morganCurrent, false);
      await setMorgan(
        page,
        "morganAnimalGoods",
        morganAny,
        Boolean(original.morganAnimalGoods),
      );
      await setMorgan(
        page,
        "morganAnimalGoodsCurrent",
        morganCurrent,
        Boolean(original.morganAnimalGoodsCurrent),
      );
      await back(settings);
      await applyMods(await openModSummary(), previousMods);
      await back(settings);
    }
  });

  async function inputFor(page, name) {
    return settle("assumption " + name, async () => {
      for (const row of await page.$$("view[class*=mobile-module__setting]")) {
        const label = await row.$("text[class*=mobile-module__settingLabel]");
        if ((await label?.text())?.startsWith(name)) {
          return row.$("input");
        }
      }
      return null;
    });
  }

  async function inputValue(page, name, value) {
    const input = await inputFor(page, name);
    await input.input(value);
    await input.trigger("blur", { value });
  }

  await check("我的规划条件与齿轮入口共享有效值", async () => {
    const previous = (await prefs())?.assumptions?.coalPrice ?? 250;
    const testValue = previous === 321 ? 322 : 321;
    let my = await switchTab(settings);
    try {
      await find(my, "input");
      await inputValue(my, "煤炭单价", String(testValue));
      await settle(
        "save coal price",
        async () => (await prefs()).assumptions.coalPrice === testValue,
      );
      await inputValue(my, "煤炭单价", "-1");
      await settle("show invalid coal warning", async () =>
        /请输入非负数字/.test(await text(my)),
      );
      assert.equal((await prefs()).assumptions.coalPrice, testValue);

      const list = await switchTab(planning);
      await tap(list, /^种植规划/);
      const calendar = await at(planting);
      await (await find(calendar, "#planning-settings-button")).tap();
      const shared = await at(planningSettings);
      const field = await inputFor(shared, "煤炭单价");
      assert.equal(Number(await field.value()), testValue);
      await back(planting);
      return {
        persistedCoal: testValue,
        invalidInputRetainedValue: true,
        sharedRoute: planningSettings,
      };
    } finally {
      my = await switchTab(settings);
      await inputValue(my, "煤炭单价", String(previous));
      await settle(
        "restore coal price",
        async () => (await prefs()).assumptions.coalPrice === previous,
      );
    }
  });

  await check("事件说明原生弹窗不改变选择", async () => {
    const page = await openEvents();
    const previous = await prefs();
    await (
      await find(page, "button[class*=settings-module__infoButton]")
    ).tap();
    await settle("confirm native event description", async () => {
      try {
        await app.native().confirmModal();
        return true;
      } catch (error) {
        if (
          /modal|弹窗/i.test(String(error)) &&
          !/not support|不支持/i.test(String(error))
        ) {
          return null;
        }
        throw error;
      }
    });
    assert.deepEqual(await prefs(), previous);
    await back(settings);
    return { nativeModalConfirmed: true, preferencesUnchanged: true };
  });
};
