/* Workloads for every active entry on the planning tab. */
"use strict";

const rows = "view[class*=mobile-module__smallSpacing]";
const populated = /共\s*[1-9]\d*\s*条结果/;

function workload(id, route, marker, search, searched, filter, options = {}) {
  return {
    id,
    route: `/${route}/index`,
    ready: new RegExp(`${populated.source}.*(?:${marker.source})`, "s"),
    rows,
    search,
    searched: new RegExp(`${populated.source}.*(?:${searched.source})`, "s"),
    filter,
    scroll: true,
    ...options,
  };
}

module.exports = [
  workload(
    "planting-calendar",
    "planting/pages/calendar",
    /产季.*直卖售价.*加工增值.*可收获次数/s,
    "防风草",
    /防风草.*可收获次数/s,
    {
      picker: "温室",
      expected: /温室.*共\s*[1-9]\d*\s*条结果.*可收获次数/s,
    },
  ),
  workload(
    "planting-woody",
    "planting/pages/woody",
    /直卖利润.*加工增值/s,
    "茶叶",
    /茶叶.*直卖利润/s,
    {
      picker: "温室",
      expected: /温室\s*⌄.*共\s*[1-9]\d*\s*条结果.*直卖利润/s,
    },
  ),
  workload(
    "planting-transition",
    "planting/pages/transition",
    /产季.*收获类型.*加工增值/s,
    "上古水果",
    /上古水果.*产季/s,
    {
      picker: /^夏\s*→\s*秋$/,
      expected: /夏\s*→\s*秋\s*⌄.*共\s*[1-9]\d*\s*条结果.*收获类型/s,
    },
  ),
  workload(
    "planting-honey",
    "planting/pages/honey",
    /蜂房日均.*蜂蜜售价/s,
    "郁金香",
    /郁金香.*蜂蜜售价/s,
    {
      picker: "全部季节",
      expected: /全部季节\s*⌄.*共\s*[1-9]\d*\s*条结果.*蜂蜜售价/s,
    },
  ),
  workload(
    "planting-aging",
    "planting/pages/aging",
    /每木桶日增益.*额外占桶天数/s,
    "草莓",
    /草莓.*额外占桶天数/s,
    {
      picker: "春季",
      expected: /春季\s*⌄.*共\s*[1-9]\d*\s*条结果.*额外占桶天数/s,
    },
  ),
  workload(
    "processing-crop",
    "processingplan/pages/routes",
    /加工增值.*g\/份原料/s,
    "小麦",
    /小麦.*加工增值/s,
    {
      picker: "夏",
      expected: /夏\s*⌄.*其他筛选.*共\s*[1-9]\d*\s*条结果.*加工增值/s,
    },
  ),
  workload(
    "processing-animal",
    "processingplan/pages/animal",
    /加工增值.*g\/份原料/s,
    "牛奶",
    /牛奶.*加工增值/s,
    {
      picker: "金星",
      expected: /金星\s*⌄.*其他筛选.*共\s*[1-9]\d*\s*条结果.*加工增值/s,
    },
  ),
  workload(
    "waters-sites",
    "waters/pages/sites",
    /直卖期望.*择优期望/s,
    "山区湖泊",
    /山区湖泊.*直卖期望/s,
    {
      picker: "夏",
      expected: /夏\s*⌄.*共\s*[1-9]\d*\s*条结果.*(非雨天|雨天).*直卖期望/s,
    },
  ),
  workload(
    "waters-smoking",
    "waters/pages/smoking",
    /原鱼直卖.*熏鱼售价.*加工增值/s,
    "鲟鱼",
    /鲟鱼.*原鱼直卖/s,
    {
      panel: "#planning-condition-smoking",
      button: /^铱星$/,
      draft: /^✓\s*铱星$/,
      expected: /已筛\s*1\s*组.*共\s*[1-9]\d*\s*条结果.*熏鱼售价/s,
    },
  ),
  workload(
    "waters-pond",
    "waters/pages/pond",
    /鱼卵加工合计.*满塘/s,
    "鲟鱼",
    /鲟鱼.*鱼卵加工合计/s,
    {
      panel: "#planning-condition-pond",
      button: /^1\s*条$/,
      draft: /^✓\s*1\s*条$/,
      acceptSameCount: true,
      expected:
        /当前\s*1\s*条／满塘\s*[2-9]\d*\s*条|当前\s*1\s*条／满塘\s*10\s*条/,
    },
  ),
  workload(
    "waters-pond-materials",
    "waters/pages/pond-materials",
    /最低鱼群.*每日产出概率.*当前日均产量/s,
    "岩浆鳗鱼",
    /岩浆鳗鱼.*每日产出概率/s,
    {
      panel: "#planning-condition-pond-materials",
      button: /^1\s*条$/,
      draft: /^✓\s*1\s*条$/,
      acceptSameCount: true,
      expected: /已筛\s*1\s*组.*共\s*[1-9]\d*\s*条结果.*每日产出概率/s,
    },
  ),
  workload(
    "livestock",
    "livestock/pages/farm",
    /周期净收益|周期产量/,
    "白鸡",
    /白鸡.*(?:周期净收益|周期产量)/s,
    {
      picker: "鸡舍",
      expected: /鸡舍\s*⌄.*共\s*[1-9]\d*\s*条结果.*白鸡.*周期产量/s,
    },
  ),
  workload(
    "meals",
    "meals/pages/pairing",
    /加权得分.*目标时长/s,
    "香辣鳗鱼",
    /香辣鳗鱼.*加权得分/s,
    {
      panel: "#planning-condition-pairing",
      button: /^✓\s*SVE$/,
      draft: "SVE",
      expected: /其他筛选\s*来源\s*\d+\/\d+.*共\s*[1-9]\d*\s*条结果.*目标时长/s,
    },
    {
      ready: /调整目标.*其他筛选.*共\s*0\s*条结果/s,
      prepare: {
        button: "采矿",
        expected: /共\s*[1-9]\d*\s*条结果.*加权得分.*目标时长/s,
      },
    },
  ),
  workload(
    "recovery",
    "meals/pages/recovery",
    /购买单价/,
    "沙拉",
    /沙拉.*购买单价/s,
    {
      button: "吃掉已有物品",
      expected: /沙拉.*放弃售价/s,
    },
  ),
  workload(
    "equipment-comparison",
    "equipment/pages/compare",
    /加入对比/,
    "钢制轻剑",
    /钢制轻剑.*加入对比/s,
    {
      panel: "#planning-condition-equipment",
      button: /^剑$/,
      draft: /^✓\s*剑$/,
      expected: /其他筛选\s*剑\s*⌄.*共\s*[1-9]\d*\s*条结果.*加入对比/s,
    },
  ),
];
