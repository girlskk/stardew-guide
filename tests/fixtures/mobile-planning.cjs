// 两端从可见导航核对的规划入口和样本。
"use strict";

const plantingTopics = [
  {
    title: "果树与灌木",
    route: "woody",
    description: "按地点比较果树与灌木的直卖和加工利润",
    sample: "茶叶",
    search: "搜索植株、果实或树苗",
  },
  {
    title: "换季保肥",
    route: "transition",
    description: "查哪些作物能跨季保留耕地肥料",
    sample: "小麦",
    search: "搜索保肥作物或种苗",
    excludes: /冬.*春/,
    includes: /夏.*秋/,
  },
  {
    title: "蜂房花蜜",
    route: "honey",
    description: "比较蜜源花卉的蜂蜜售价和蜂房日均收益",
    sample: "郁金香",
    search: "搜索蜜源花卉或蜂蜜",
    excludes: /^秋(?:季)?$/,
    includes: /^春(?:季)?$/,
  },
  {
    title: "木桶陈酿",
    route: "aging",
    description: "比较陈酿的额外增值和木桶占用",
    sample: "草莓",
    search: "搜索原料或陈酿路线",
    excludes: /^冬季$/,
    includes: /^春季$/,
  },
];

const planningJourneys = [
  ["种植规划", "/planting/pages/calendar/index", "planting-planning"],
  ...plantingTopics.map(({ title, route }) => [
    title,
    `/planting/pages/${route}/index`,
    "planting-planning",
  ]),
  ["作物加工路线", "/processingplan/pages/routes/index", "processing-planning"],
  [
    "畜产品加工路线",
    "/processingplan/pages/animal/index",
    "processing-planning",
  ],
  ["钓点收益", "/waters/pages/sites/index", "waters-planning"],
  ["熏鱼比较", "/waters/pages/smoking/index", "waters-planning"],
  ["鱼塘赚钱", "/waters/pages/pond/index", "waters-planning"],
  ["鱼塘得材料", "/waters/pages/pond-materials/index", "waters-planning"],
  ["动物饲养", "/livestock/pages/farm/index", "livestock-planning"],
  ["料理搭配", "/meals/pages/pairing/index", "meals-planning"],
  ["恢复性价比", "/meals/pages/recovery/index", "recovery-planning"],
  ["装备比较", "/equipment/pages/compare/index", "equipment-comparison"],
];

module.exports = { plantingTopics, planningJourneys };
