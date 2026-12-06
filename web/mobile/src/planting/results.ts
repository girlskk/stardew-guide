import type { RowValue } from "../../../core/domains/crops/planning-contracts";
import {
  seasonNames,
  type CalculatedPlantingRow,
} from "../../../core/domains/crops/planting-planning";
import { formatNumber } from "../../../core/shared/format-number.mjs";

export const calendarColumns = [
  "产季",
  "直卖售价",
  "加工增值",
  "可收获次数",
] as const;

export function calendarResultFields(row: CalculatedPlantingRow): RowValue[] {
  const harvestCount = formatNumber(row.harvests);
  return [
    { key: "seasons", label: calendarColumns[0], seasons: row.plant.seasons },
    {
      key: "sale",
      label: calendarColumns[1],
      amountG: row.sale,
      unit: " g／份",
    },
    {
      key: "net",
      label: calendarColumns[2],
      amountG: row.rank,
      unit: " g／格",
    },
    {
      key: "harvests",
      label: calendarColumns[3],
      text: row.harvests === null ? harvestCount : harvestCount + " 次",
    },
  ];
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
