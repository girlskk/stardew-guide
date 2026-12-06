import type {
  RowValue,
  Scene,
} from "../../../core/domains/crops/planning-contracts";
import {
  dateLabel,
  seasonNames,
  type CalculatedPlantingRow,
} from "../../../core/domains/crops/planting-planning";
import { formatNumber } from "../../../core/shared/format-number.mjs";

const plantingMetrics = {
  seasons: { key: "seasons", label: "产季", wide: true },
  net: { key: "net", label: "加工增值", requiresProcessing: true },
  sale: { key: "sale", label: "直卖售价" },
  daily: { key: "daily", label: "日均收益" },
  harvests: { key: "harvests", label: "可收获次数" },
  route: {
    key: "route",
    label: "加工方式",
    wide: true,
    requiresProcessing: true,
  },
  steps: {
    key: "steps",
    label: "加工时间",
    wide: true,
    requiresProcessing: true,
  },
  first: { key: "first", label: "首次收获", wide: true },
} as const;

const tableColumns = {
  calendar: [
    plantingMetrics.seasons,
    plantingMetrics.harvests,
    plantingMetrics.sale,
    plantingMetrics.net,
    plantingMetrics.daily,
    plantingMetrics.route,
    plantingMetrics.steps,
    plantingMetrics.first,
  ],
  woody: [
    plantingMetrics.sale,
    { key: "direct", label: "直卖利润", wide: true },
    {
      key: "processed",
      label: "加工增值",
      wide: true,
      requiresProcessing: true,
    },
    plantingMetrics.route,
    plantingMetrics.steps,
    plantingMetrics.harvests,
    plantingMetrics.first,
  ],
  transition: [
    plantingMetrics.seasons,
    { key: "harvest-type", label: "收获类型" },
    plantingMetrics.harvests,
    plantingMetrics.sale,
    plantingMetrics.net,
    plantingMetrics.daily,
    plantingMetrics.route,
    plantingMetrics.steps,
  ],
  honey: [
    { key: "daily", label: "蜂房日均" },
    { key: "sale", label: "蜂蜜售价" },
    { key: "honey", label: "花蜜", wide: true },
    { key: "extra", label: "额外副产物", wide: true },
  ],
  aging: [
    { key: "increase", label: "每木桶日增益", singleLine: true },
    { key: "days", label: "额外占桶天数", singleLine: true },
    { key: "cask-gain", label: "每桶完成增值", singleLine: true },
    { key: "return", label: "扣辅料净回款" },
    { key: "sale", label: "整批成品售价" },
    { key: "qty", label: "每批主原料" },
    { key: "route", label: "陈酿路线", wide: true },
  ],
} as const;

export function plantingTableColumns(
  task: "calendar" | Scene,
  hasProcessing: boolean,
) {
  const columns = tableColumns[task];
  return hasProcessing
    ? columns
    : columns.filter((column) => !("requiresProcessing" in column));
}

function harvestCount(row: CalculatedPlantingRow) {
  const text = formatNumber(row.harvests);
  return row.harvests === null ? text : text + " 次";
}

export function calendarResultFields(row: CalculatedPlantingRow): RowValue[] {
  return [
    { key: "seasons", label: "产季", seasons: row.plant.seasons },
    {
      ...plantingMetrics.sale,
      amountG: row.sale,
      unit: " g／份",
    },
    {
      ...plantingMetrics.net,
      amountG: row.rank,
      unit: " g／格",
    },
    { ...plantingMetrics.harvests, text: harvestCount(row) },
  ];
}

export function plantingTableFields(
  task: "calendar" | Scene,
  row: CalculatedPlantingRow,
  primary: readonly RowValue[],
  columns: ReturnType<typeof plantingTableColumns>,
): RowValue[] {
  const values = new Map(
    [...primary, ...row.details].map((field) => [field.key, field]),
  );
  if (task === "calendar" || task === "transition" || task === "woody") {
    values.set("sale", {
      ...plantingMetrics.sale,
      amountG: row.sale,
      unit: "g",
    });
    if (!row.harvests) {
      values.delete("steps");
    }
  }
  if (task === "transition") {
    values.set("harvests", {
      ...plantingMetrics.harvests,
      text: harvestCount(row),
    });
    if (row.processingTime) {
      values.set("steps", {
        ...plantingMetrics.steps,
        text: row.processingTime,
      });
    }
  }
  if (task === "woody") {
    values.set("route", {
      ...plantingMetrics.route,
      text: row.processingMethod ?? "—",
    });
    values.set("first", {
      ...plantingMetrics.first,
      text: row.first === null ? "—" : dateLabel("spring", row.first),
    });
  }
  return columns.flatMap(({ key }) => {
    const value = values.get(key);
    return value ? [value] : [];
  });
}

const calendarSearchText = new WeakMap<CalculatedPlantingRow, string>();
const topicSearchText = new WeakMap<CalculatedPlantingRow, string>();

export function searchPlantingRows(
  rows: CalculatedPlantingRow[],
  search: string,
  calendar: boolean,
): CalculatedPlantingRow[] {
  if (!search) {
    return rows;
  }
  const needle = search.toLocaleLowerCase();
  const index = calendar ? calendarSearchText : topicSearchText;
  return rows.filter((row) => {
    let text = index.get(row);
    if (text === undefined) {
      const fields = calendar ? calendarResultFields(row) : row.primary;
      const values = fields.map((field) => {
        if ("text" in field) {
          return field.text;
        }
        if ("seasons" in field) {
          return field.seasons.map((season) => seasonNames[season]).join("、");
        }
        const value = formatNumber(field.amountG);
        return field.amountG === null ? value : value + field.unit;
      });
      text = [
        row.name,
        row.plant.name,
        row.plant.seedName,
        ...row.searchTerms,
        ...values,
      ]
        .join(" ")
        .toLocaleLowerCase();
      index.set(row, text);
    }
    return text.includes(needle);
  });
}
