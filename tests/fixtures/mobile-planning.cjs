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

const plantingComparisonHeaders = {
  种植规划: [
    "作物",
    "产季",
    "可收获次数",
    "直卖售价",
    "加工增值",
    "日均收益",
    "加工方式",
    "加工时间",
    "首次收获",
  ],
  果树与灌木: [
    "名称",
    "直卖售价",
    "直卖利润",
    "加工增值",
    "加工方式",
    "加工时间",
    "可收获次数",
    "首次收获",
  ],
  换季保肥: [
    "保肥作物",
    "产季",
    "收获类型",
    "可收获次数",
    "直卖售价",
    "加工增值",
    "日均收益",
    "加工方式",
    "加工时间",
  ],
  蜂房花蜜: ["蜜源花卉", "蜂房日均", "蜂蜜售价", "花蜜", "额外副产物"],
  木桶陈酿: [
    "原料与路线",
    "每木桶日增益",
    "额外占桶天数",
    "每桶完成增值",
    "扣辅料净回款",
    "整批成品售价",
    "每批主原料",
    "陈酿路线",
  ],
};

const plantingComparisonDirectHeaders = {
  种植规划: ["作物", "产季", "可收获次数", "直卖售价", "日均收益", "首次收获"],
  果树与灌木: ["名称", "直卖售价", "直卖利润", "可收获次数", "首次收获"],
  换季保肥: [
    "保肥作物",
    "产季",
    "收获类型",
    "可收获次数",
    "直卖售价",
    "日均收益",
  ],
};

const processingComparisonHeaders = [
  "加工路线",
  "原料直卖",
  "成品售价",
  "加工增值",
  "每设备日增值",
  "辅料成本",
  "净回款",
  "累计设备占用",
  "设备路线",
];

const waterComparisonHeaders = {
  作物加工路线: processingComparisonHeaders,
  畜产品加工路线: processingComparisonHeaders,
  钓点收益: [
    "钓点／场景",
    "直卖期望",
    "全熏扣煤期望",
    "择优期望",
    "天气",
    "水深",
    "覆盖鱼种",
  ],
  熏鱼比较: ["鱼种", "品质", "原鱼直卖", "熏鱼售价", "扣煤净回款", "加工增值"],
  鱼塘赚钱: [
    "鱼种",
    "鱼卵加工合计",
    "全部直卖合计",
    "加工增值",
    "鱼卵直卖",
    "鱼卵加工",
    "材料出售",
    "鱼群",
  ],
  鱼塘得材料: [
    "来源鱼塘",
    "最低鱼群",
    "每日产出概率",
    "当前日均产量",
    "当前鱼群",
    "满塘日均产量",
    "平均产出间隔",
  ],
};

const livestockComparisonHeaders = {
  farm: [
    "动物",
    "日均净收益",
    "周期择优净收益",
    "周期直卖净收益",
    "周期产量",
    "饲料成本",
    "产出间隔",
    "设备占用",
    "采用方式",
  ],
  products: [
    "畜产品／品质",
    "加工方式",
    "原料直卖价",
    "成品售价",
    "扣辅料后的回款",
    "加工增值",
    "单批耗时",
    "每份设备占用",
  ],
  slime: ["史莱姆蛋", "压蛋概率", "蛋售价", "相对直卖增值"],
};

module.exports = {
  plantingTopics,
  planningJourneys,
  plantingComparisonHeaders,
  plantingComparisonDirectHeaders,
  waterComparisonHeaders,
  livestockComparisonHeaders,
};
