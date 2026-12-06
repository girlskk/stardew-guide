import { SortCycle } from "../../../ui/list-toolbar";
import { useState } from "react";
import { Text } from "@tarojs/components";
import { population, economy } from "../../../../../core/domains/fish/pond.mjs";
import { formatNumber } from "../../../../../core/shared/format-number.mjs";
import { formatGold } from "../../../features/planning/parameter-fields";
import {
  PlanningResults,
  PlanningViewToggle,
} from "../../../features/planning/results";
import { PondFrame, type PondQuery } from "../../pond-frame";
import styles from "./income.module.scss";

const cash = (value: number) => formatGold(value) + " g/塘/日";
const sortOptions = [
  ["income", "鱼卵加工合计"],
  ["rawIncome", "全部直卖合计"],
  ["gain", "加工增值"],
] as const;
const incomeColumns = [
  { key: "income", label: "鱼卵加工合计", singleLine: true },
  { key: "rawIncome", label: "全部直卖合计", singleLine: true },
  { key: "gain", label: "加工增值" },
  { key: "roeRawIncome", label: "鱼卵直卖" },
  { key: "roeIncome", label: "鱼卵加工" },
  { key: "materialIncome", label: "材料出售" },
  { key: "population", label: "鱼群" },
] as const;
type Metric = (typeof sortOptions)[number][0];

function Income({ query }: { query: PondQuery }) {
  const [metric, setMetric] = useState<Metric>("income");
  const [listMode, setListMode] = useState(false);
  const rows = query.selected
    .filter((f) =>
      [f.name, query.englishNames.get(f.id)]
        .join(" ")
        .toLowerCase()
        .includes(query.needle),
    )
    .map((f) =>
      economy(f, population(f, query.requestedPopulation), query.conditions),
    )
    .sort((a, b) => b[metric] - a[metric])
    .map((r) => ({
      id: r.id,
      title: r.name,
      table: {
        income: cash(r.income),
        rawIncome: cash(r.rawIncome),
        gain: cash(r.gain),
        roeRawIncome: cash(r.roeRawIncome),
        roeIncome: cash(r.roeIncome),
        materialIncome: cash(r.materialIncome),
        population: `${r.population}／${r.maxPopulation} 条`,
      },
      fields: [
        ...sortOptions.map(([key, label]) => ({
          label,
          singleLine: key === "income" || key === "rawIncome",
          value:
            key === metric ? (
              <Text className={styles.selectedAmount}>{cash(r[key])}</Text>
            ) : (
              cash(r[key])
            ),
        })),
        {
          label: "鱼群",
          value:
            r.population === r.maxPopulation
              ? "满塘 · " + r.population + " 条"
              : "当前 " + r.population + " 条／满塘 " + r.maxPopulation + " 条",
        },
      ],
      details: [
        {
          label: "鱼种来源",
          value: r.contentPack === "V" ? "原版" : r.contentPack,
        },
        { label: "鱼卵日均份数", value: formatNumber(r.roeMean) + " 份/塘/日" },
        { label: "鱼卵直卖", value: cash(r.roeRawIncome) },
        { label: "鱼卵加工", value: cash(r.roeIncome) },
        { label: "材料出售", value: cash(r.materialIncome) },
        {
          label: "鱼卵每批加工",
          value: r.hasRoe ? formatNumber(r.processing) + " 天" : "不适用",
        },
        {
          label: "繁殖间隔",
          value: r.breeds ? formatNumber(r.spawn) + " 天" : "不繁殖",
        },
      ],
    }));
  return (
    <PlanningResults
      rows={rows}
      empty="当前鱼种与筛选条件下没有结果。"
      listMode={listMode}
      listTitle="鱼种"
      tableColumns={incomeColumns}
      viewControl={
        <PlanningViewToggle
          id="waters-pond-view-toggle"
          listMode={listMode}
          onToggle={() => setListMode((v) => !v)}
        />
      }
      sortControl={
        <SortCycle
          label="收益降序"
          value={metric}
          options={sortOptions.map(([value, label]) => ({
            value,
            label: label + "降序",
          }))}
          onChange={setMetric}
        />
      }
    />
  );
}

export default function PondIncomePage() {
  return (
    <PondFrame
      task="pond"
      title="鱼塘赚钱"
      subtitle="按及时收取、加工容量充足估算每塘日均回款。"
      searchLabel="搜索鱼种"
    >
      {(query, filters) => (
        <>
          {filters}
          <Income query={query} />
        </>
      )}
    </PondFrame>
  );
}
