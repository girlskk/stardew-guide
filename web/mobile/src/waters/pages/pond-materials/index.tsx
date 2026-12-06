import { useMemo, useState, type ReactNode } from "react";
import { SortCycle } from "../../../ui/list-toolbar";
import {
  population,
  materials,
} from "../../../../../core/domains/fish/pond.mjs";
import {
  pondMaterialTargets,
  type PondMaterialTarget,
} from "../../../../../core/domains/fish/water-planning";
import { formatNumber } from "../../../../../core/shared/format-number.mjs";
import {
  PlanningResults,
  PlanningViewToggle,
  type PlanningRow,
} from "../../../features/planning/results";
import { PondControls, PondFrame, type PondQuery } from "../../pond-frame";
import { MaterialTarget, targetScopes } from "./target";

const groupOptions = [
  { value: "material", label: "按材料分组" },
  { value: "pond", label: "按鱼塘分组" },
] as const;
type GroupMode = (typeof groupOptions)[number]["value"];

const materialColumns = [
  { key: "minimum", label: "最低鱼群" },
  { key: "chance", label: "每日产出概率", singleLine: true },
  { key: "mean", label: "当前日均产量", singleLine: true },
  { key: "population", label: "当前鱼群" },
  { key: "fullMean", label: "满塘日均产量", wide: true },
  { key: "wait", label: "平均产出间隔", wide: true },
] as const;

function rate(value: number) {
  return value > 0 && value < 0.005 ? "<0.01" : formatNumber(value);
}

function materialRows(
  query: PondQuery,
  target: string,
  groupMode: GroupMode,
  targets: readonly PondMaterialTarget[],
): PlanningRow[] {
  const materialOrder = new Map(targets.map((t, i) => [t.id, i]));
  const rows = query.selected.flatMap((fish) => {
    const count = population(fish, query.requestedPopulation);
    return materials(fish, count, query.conditions)
      .filter((r) => {
        const matchesTarget =
          target === "all" ||
          (target === "roe" && r.roe) ||
          (target === "special" && !r.roe) ||
          target === r.id;
        return (
          matchesTarget &&
          [r.product, fish.name, query.englishNames.get(fish.id)].some((name) =>
            name?.toLocaleLowerCase().includes(query.needle),
          )
        );
      })
      .map((r) => ({ ...r, fish, count }));
  });
  const compareFish = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    a.fish.name.localeCompare(b.fish.name, "zh-CN") ||
    a.fish.id.localeCompare(b.fish.id);
  const compareMaterial = (
    a: (typeof rows)[number],
    b: (typeof rows)[number],
  ) =>
    (materialOrder.get(a.id) ?? targets.length) -
      (materialOrder.get(b.id) ?? targets.length) || a.id.localeCompare(b.id);
  rows.sort((a, b) =>
    groupMode === "material"
      ? compareMaterial(a, b) || b.mean - a.mean || compareFish(a, b)
      : compareFish(a, b) || compareMaterial(a, b),
  );
  return rows.map((r) => ({
    id: JSON.stringify([r.fish.id, r.id]),
    group:
      groupMode === "material"
        ? {
            id: JSON.stringify([groupMode, r.id]),
            title: r.roe ? "鱼卵" : r.product,
          }
        : {
            id: JSON.stringify([groupMode, r.fish.id]),
            title: r.fish.name + "鱼塘",
          },
    title: groupMode === "material" ? r.fish.name + "鱼塘" : r.product,
    table: {
      minimum: r.minimum + " 条",
      chance: rate(r.chance * 100) + "%",
      mean: rate(r.mean) + " 份/塘/日",
      population: r.count + " 条",
      fullMean: rate(r.fullMean) + " 份/塘/日",
      wait: Number.isFinite(r.wait) ? formatNumber(r.wait) + " 天" : "不产出",
    },
    ...(r.statusCode === "waiting"
      ? {
          subtitle:
            "当前 " +
            r.count +
            " 条，还差 " +
            (r.minimum - r.count) +
            " 条达到产出门槛。",
        }
      : r.statusCode === "zeroChance"
        ? { subtitle: "当前鱼群已达门槛，产出概率为 0。" }
        : {}),
    fields: [
      { label: "最低鱼群", value: r.minimum + " 条" },
      {
        label: "每日产出概率",
        value: rate(r.chance * 100) + "%",
        singleLine: true,
      },
      {
        label: "当前日均产量",
        value: rate(r.mean) + " 份/塘/日",
        singleLine: true,
      },
    ],
    details: [
      ...(r.statusCode === "ready"
        ? [{ label: "当前状态", value: "可产出" }]
        : []),
      {
        label: "鱼种来源",
        value: r.fish.contentPack === "V" ? "原版" : r.fish.contentPack,
      },
      { label: "鱼群／容量", value: r.count + " / " + r.fish.maxPopulation },
      {
        label: "实际产出时平均单次份数",
        value: formatNumber(r.quantityMean),
      },
      {
        label: "平均产出间隔",
        value: Number.isFinite(r.wait)
          ? formatNumber(r.wait) + " 天"
          : "当前不会产出",
      },
      {
        label: "满塘日均产量",
        value: rate(r.fullMean) + " 份/塘/日",
      },
    ],
  }));
}

function MaterialPlanner({
  query,
  filters,
}: {
  query: PondQuery;
  filters: ReactNode;
}) {
  const [requestedTarget, setTarget] = useState("special");
  const [groupMode, setGroupMode] = useState<GroupMode>("material");
  const [listMode, setListMode] = useState(false);
  const targets = useMemo(
    () => pondMaterialTargets(query.available),
    [query.available],
  );
  const target =
    targetScopes.some((s) => s.id === requestedTarget) ||
    targets.some((t) => t.id === requestedTarget)
      ? requestedTarget
      : "special";
  const rows = useMemo(
    () => materialRows(query, target, groupMode, targets),
    [query, target, groupMode, targets],
  );
  return (
    <>
      <PondControls
        primary={
          <MaterialTarget
            targets={targets}
            value={target}
            onChange={setTarget}
          />
        }
        filters={filters}
        goldenCracker={query.conditions.goldenCracker}
      />
      <PlanningResults
        rows={rows}
        empty="当前鱼种来源、搜索和目标产物下没有匹配的鱼塘。"
        listMode={listMode}
        listTitle={groupMode === "material" ? "来源鱼塘" : "产物"}
        tableColumns={materialColumns}
        viewControl={
          <PlanningViewToggle
            id="waters-pond-materials-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((v) => !v)}
          />
        }
        sortControl={
          <SortCycle
            label="结果分组"
            value={groupMode}
            onChange={setGroupMode}
            options={groupOptions}
          />
        }
      />
    </>
  );
}

export default function PondMaterialsPage() {
  return (
    <PondFrame
      task="pond-materials"
      title="鱼塘得材料"
      subtitle="按目标产物查看鱼种、所需鱼群、每日产出概率和日均份数。"
      searchLabel="搜索鱼种或产物"
    >
      {(query, filters) => <MaterialPlanner query={query} filters={filters} />}
    </PondFrame>
  );
}
