(function (root, factory) {
  "use strict";
  const columns =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const api = factory(columns);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CropColumns = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Columns) => {
  "use strict";
  // Inputs are explicit semantic records, not DOM cells or translated headers.
  const columnDefaults = {
    seasonal: {
      order: [
        "name",
        "growth",
        "harvests",
        "yield",
        "seed-cost",
        "raw",
        "net",
        "daily",
        "method",
        "time",
        "acquisition",
      ],
      hidden: ["harvests", "yield", "time"],
    },
    woody: {
      order: [
        "name",
        "kind",
        "growth",
        "production",
        "yield",
        "cost",
        "method",
        "gross",
        "daily",
        "acquisition",
      ],
      hidden: [],
    },
    "year-round": {
      order: ["name", "growth", "seed-cost", "method", "daily", "acquisition"],
      hidden: [],
    },
    honey: {
      order: [
        "name",
        "honey-name",
        "base-price",
        "growth",
        "seasons",
        "sale",
        "daily",
        "extra",
        "acquisition",
      ],
      hidden: [],
    },
    aging: {
      order: ["name", "route", "input", "days", "sale", "net", "efficiency"],
      hidden: [],
    },
    transition: {
      order: [
        "name",
        "seasons",
        "growth",
        "cost",
        "care",
        "span",
        "acquisition",
      ],
      hidden: ["span"],
    },
  };
  const schemas = {
    seasonal: [
      ["name", "作物", "text", null, 220],
      ["growth", "初熟/复收天", "number", "day", 110],
      ["harvests", "收获次数/季", "number", "harvest/season", 110],
      ["yield", "期望产量/次", "number", "item/harvest", 130],
      ["seed-cost", "利润种苗成本g", "number", "g/seed", 130],
      ["raw", "直卖季净利g", "number", "g/plot-season", 145],
      ["net", "所选设备最优季净利g", "number", "g/plot-season", 190],
      ["daily", "所选设备最优日均g/格", "number", "g/plot-day", 145],
      ["method", "所选设备最优方式", "text", null, 260],
      ["time", "所选设备最优加工时间/各步", "text", null, 300],
      ["acquisition", "种苗获取与备注", "text", null, 420],
    ],
    woody: [
      ["name", "果树/灌木", "text", null, 220],
      ["kind", "类型", "text", null, 86],
      ["growth", "成熟天", "number", "day", 110],
      ["production", "产出日", "text", null, 300],
      ["yield", "期望产量/次", "number", "item/harvest", 140],
      ["cost", "初次种苗成本g", "number", "g/plant", 140],
      ["method", "推荐加工", "text", null, 260],
      ["gross", "成熟整季净回款g/株", "number", "g/plant-season", 145],
      ["daily", "产季日均净回款g/株", "number", "g/plant-day", 140],
      ["acquisition", "种苗获取与备注", "text", null, 420],
    ],
    "year-round": [
      ["name", "全年环境作物", "text", null, 220],
      ["growth", "初熟/复收天", "number", "day", 110],
      ["seed-cost", "利润种苗成本g", "number", "g/seed", 140],
      ["method", "推荐加工", "text", null, 260],
      ["daily", "长期经营日收益g/格", "number", "g/plot-day", 145],
      ["acquisition", "种苗获取与备注", "text", null, 420],
    ],
    honey: [
      ["name", "花", "text", null, 220],
      ["honey-name", "花蜜名称", "text", null, 220],
      ["base-price", "基础价", "number", "g/item", 140],
      ["growth", "初熟天", "number", "day", 110],
      ["seasons", "季节", "text", null, 86],
      ["sale", "蜂蜜售价/批", "number", "g/batch", 140],
      ["daily", "每蜂房日均", "number", "g/bee-house-day", 140],
      ["extra", "额外副产物", "text", null, 200],
      ["acquisition", "种苗获取与备注", "text", null, 420],
    ],
    aging: [
      ["name", "原料", "text", null, 220],
      ["route", "路线", "text", null, 260],
      ["input", "主原料数", "number", "item/batch", 140],
      ["days", "额外陈酿天", "number", "day", 110],
      ["sale", "成品售价/批", "number", "g/batch", 140],
      ["net", "扣辅料净回款/主原料", "number", "g/item", 140],
      ["efficiency", "陈酿额外增值/木桶日", "number", "g/cask-day", 140],
    ],
    transition: [
      ["name", "作物", "text", null, 220],
      ["seasons", "可生长季节", "number", "season", 160],
      ["span", "连续存活范围", "number", "season", 210],
      ["growth", "初熟/复收天", "number", "day", 140],
      ["cost", "种苗参考成本 g/格", "number", "g/seed", 175],
      ["care", "浇水/支架", "text", null, 145],
      ["acquisition", "种苗获取与备注", "text", null, 420],
    ],
  };
  const defaults = {
    seasonal: { key: "net", direction: "descending" },
    comparison: { key: "best", direction: "descending" },
    woody: { key: "gross", direction: "descending" },
    "year-round": { key: "daily", direction: "descending" },
    aging: { key: "efficiency", direction: "descending" },
    transition: { key: "cost", direction: "ascending" },
  };
  function productionDays(dates) {
    if (
      !Array.isArray(dates) ||
      Array.from(dates).some(
        (day) => !Number.isInteger(day) || day < 1 || day > 28,
      )
    ) {
      throw new Error(
        "Production display requires explicit month-day integers",
      );
    }
    if (!dates.length) {
      return "无产出日";
    }
    if (dates.length === 28 && dates.every((day, index) => day === index + 1)) {
      return "每日";
    }
    if (dates.some((day, index) => index && day <= dates[index - 1])) {
      return dates.join("、") + "日";
    }
    const step = dates[1] - dates[0];
    if (dates.length >= 3 && step > 1) {
      const full = [];
      for (let day = dates[0]; day <= 28; day += step) {
        full.push(day);
      }
      if (
        full.length === dates.length &&
        full.every((day, index) => day === dates[index])
      ) {
        return "每月从" + dates[0] + "日起，每" + step + "天产出";
      }
    }
    const ranges = [];
    let start = dates[0];
    let end = start;
    for (const day of dates.slice(1)) {
      if (day === end + 1) {
        end = day;
      } else {
        ranges.push(start === end ? String(start) : start + "–" + end);
        start = end = day;
      }
    }
    ranges.push(start === end ? String(start) : start + "–" + end);
    return "每月" + ranges.join("、") + "日";
  }
  function definitions(role, { devices = [] } = {}) {
    const schema =
      role === "comparison"
        ? [
            ["name", "作物", "text", null, 220],
            ["raw", "直卖季净利g", "number", "g/plot-season", 165],
            ...devices
              .filter((device) => device.id !== "raw")
              .map((device) => [
                device.id,
                device.label + "季净利g",
                "number",
                "g/plot-season",
                180,
              ]),
            ["best", "所选方式最优季净利g", "number", "g/plot-season", 190],
            ["acquisition", "种苗获取与备注", "text", null, 420],
          ]
        : schemas[role];
    if (!schema) {
      throw new Error("Unknown crop semantic table role: " + role);
    }
    const deviceIds = new Set(devices.map((device) => device.id));
    return Columns.applyDefaults(
      schema.map(([id, label, kind, unit, width], defaultOrder) => ({
        id,
        label,
        kind,
        unit,
        width,
        fixed: id === "name",
        defaultOrder,
        getValue:
          role === "comparison" &&
          (["raw", "best"].includes(id) || deviceIds.has(id))
            ? (record) => record.valuesByMethod[id]
            : (record) => record[id],
        format: (value, record) =>
          id === "production" && typeof record?.display?.production === "string"
            ? record.display.production
            : id === "growth" && typeof record?.growthText === "string"
              ? record.growthText
              : value == null
                ? "—"
                : typeof value === "number"
                  ? Columns.formatNumber(value, unit)
                  : String(value),
      })),
      role === "comparison"
        ? { order: schema.map((column) => column[0]), hidden: [] }
        : columnDefaults[role],
    );
  }
  function defaultSort(role) {
    if (role !== "comparison" && !Object.hasOwn(schemas, role)) {
      throw new Error("Unknown crop semantic table role: " + role);
    }
    return defaults[role] ? { ...defaults[role] } : null;
  }
  return Object.freeze({
    roles: Object.freeze([...Object.keys(schemas), "comparison"]),
    definitions,
    defaultSort,
    productionDays,
  });
});
