"use strict";

function fixture(id, route, total, search, witness, filter) {
  const ready = new RegExp(`共\\s*${total}\\s*条结果`);
  const narrowed = `共\\s*(?!${total}\\s*条结果)[1-9]\\d*\\s*条结果`;
  return {
    id,
    route,
    total,
    ready,
    search,
    searched: new RegExp(`(?=[\\s\\S]*${narrowed})(?=[\\s\\S]*${witness})`),
    filter: {
      ...filter,
      ...(filter.panel === true && { panel: `#catalogue-condition-${id}` }),
      expected: new RegExp(narrowed),
    },
    scroll: true,
  };
}

const spring = { picker: "春季" };
const original = { panel: true, button: /^原版$/, draft: /^✓\s*原版$/ };

module.exports = [
  fixture(
    "seeds",
    "/crop/pages/seeds/index",
    202,
    "防风草种子",
    "防风草种子",
    spring,
  ),
  fixture("crops", "/crop/pages/crops/index", 153, "防风草", "防风草", spring),
  fixture(
    "flowers",
    "/plants/pages/list/index?kind=flower",
    83,
    "郁金香",
    "郁金香",
    spring,
  ),
  fixture(
    "honey",
    "/artisan/pages/honey-list/index",
    54,
    "郁金香",
    "郁金香",
    original,
  ),
  fixture(
    "trees",
    "/plants/pages/list/index?kind=tree",
    74,
    "苹果",
    "苹果",
    spring,
  ),
  fixture("shrubs", "/plants/pages/list/index?kind=bush", 17, "茶苗", "茶苗", {
    ...original,
    panel: "#catalogue-condition-bush",
  }),
  fixture("fish", "/pages/fish-list/index", 155, "鲤鱼", "鲤鱼", {
    picker: "春季",
  }),
  fixture("animals", "/animals/pages/list/index", 21, "白鸡", "白鸡", original),
  fixture(
    "animal-products",
    "/animals/pages/products/index",
    27,
    "鸭蛋",
    "鸭蛋",
    original,
  ),
  fixture("forage", "/forage/pages/list/index", 94, "野山葵", "野山葵", spring),
  fixture("cooking", "/cooking/pages/list/index", 893, "煎鸡蛋", "煎鸡蛋", {
    picker: "饮品",
  }),
  fixture(
    "artisan-goods",
    "/artisan/pages/list/index",
    152,
    "(O)348",
    "果酒",
    original,
  ),
  fixture("devices", "/devices/pages/list/index", 53, "小桶", "小桶", original),
  fixture("sites", "/pages/sites/index", 83, "山区湖泊", "山区湖泊", {
    picker: "春季",
  }),
  fixture(
    "equipment",
    "/equipment/pages/list/index",
    769,
    "(W)11",
    "钢制轻剑",
    { picker: "剑" },
  ),
  {
    ...fixture(
      "trinkets",
      "/equipment/pages/trinkets/index",
      10,
      "鹦鹉蛋",
      "鹦鹉蛋",
      original,
    ),
    distance: 650,
  },
  fixture("monsters", "/monsters/pages/list/index", 67, "木乃伊", "木乃伊", {
    panel: "#catalogue-condition-monsters",
    button: /^原版$/,
    draft: "原版",
  }),
];
