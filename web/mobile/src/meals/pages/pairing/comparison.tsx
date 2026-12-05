import { Button, ScrollView, Text, View } from "@tarojs/components";
import { useMemo, useState } from "react";
import {
  mealComparison,
  mealEngine,
  target,
  type Attribute,
  type MealRow,
  type Meals,
} from "../../../../../core/domains/meals/planning";
import { PlanningResults } from "../../../features/planning/results";
import { EmptyState } from "../../../ui/components";
import { decimal, StatLine } from "../../../ui/planning-controls";
import common from "../../../ui/mobile.module.scss";
import style from "./pairing.module.scss";

type Comparison = ReturnType<typeof mealComparison>;
type Member = Comparison["members"][number];

function amount(n: number, unit: string, total = false) {
  if (!n) {
    return total ? "0" : "—";
  }
  const value = (n > 0 ? "+" : "") + decimal(unit === "ratio" ? n * 100 : n);
  return (
    value +
    ({ ratio: "%", pixels: " 像素", "energy/s": "／秒", "health/s": "／秒" }[
      unit
    ] ?? "")
  );
}

function duration(member: Member) {
  return [
    ...new Set(
      member.goalBuffs.map((buff) => mealEngine.effectTime(buff.duration)),
    ),
  ].join("、");
}
function contribution(member: Member, attr: Attribute) {
  return amount(
    member.values[attr.id] ?? 0,
    attr.unit,
    member.buffs.some((buff) => target(buff, attr.id) !== 0),
  );
}
function timing(comparison: Comparison) {
  return mealEngine.effectTime(comparison.jointDuration);
}
function caution(comparison: Comparison) {
  const first = comparison.penalties[0];
  const penalties =
    comparison.penalties.length > 1
      ? "含 " + comparison.penalties.length + " 项减益"
      : first
        ? "含减益：" +
          first.label +
          " " +
          amount(
            comparison.result.activeBuffs.reduce(
              (sum, buff) => sum + Math.min(0, target(buff, first.id)),
              0,
            ),
            first.unit,
          )
        : "";
  return [penalties, comparison.conflicts.length ? "食用顺序会影响结果" : ""]
    .filter(Boolean)
    .join(" · ");
}

function AttributeTable({
  row,
  comparison,
  attrs,
  times = false,
  recovery = false,
}: {
  row: MealRow;
  comparison: Comparison;
  attrs: readonly Attribute[];
  times?: boolean;
  recovery?: boolean;
}) {
  const { members } = comparison;
  const recovered = (
    values: Member["recovery"],
    resource: "health" | "energy",
  ) => {
    if (values[resource === "energy" ? "energyFull" : "healthFull"]) {
      return "回满";
    }
    const value = values[resource];
    return value === null ? "待核实" : amount(value, "number", true);
  };
  return (
    <ScrollView scrollX className={style.matrixScroll}>
      <View
        className={style.matrix}
        style={
          members.length > 2 ? { minWidth: members.length * 26 + 41 + "%" } : {}
        }
        role="table"
        aria-label="成员贡献与总计"
      >
        <View role="row" className={style.matrixHeader}>
          <View role="columnheader" className={style.metric}>
            属性
          </View>
          {members.map((m) => (
            <View role="columnheader" key={m.id} className={style.member}>
              {m.name}
            </View>
          ))}
          <View role="columnheader" className={style.total}>
            总计
          </View>
        </View>
        {attrs.map((a) => (
          <View role="row" key={a.id} className={style.matrixRow}>
            <View role="rowheader" className={style.metric}>
              {a.label}
            </View>
            {members.map((m) => (
              <View role="cell" className={style.member} key={m.id}>
                {contribution(m, a)}
              </View>
            ))}
            <View role="cell" className={style.total}>
              {amount(target(row, a.id), a.unit, true)}
            </View>
          </View>
        ))}
        {times && (
          <View role="row" className={style.matrixRow}>
            <View role="rowheader" className={style.metric}>
              目标时长
            </View>
            {members.map((m) => (
              <View role="cell" key={m.id} className={style.member}>
                {duration(m)}
              </View>
            ))}
            <View role="cell" className={style.total}>
              {members.length > 1 && "共同 "}
              {timing(comparison)}
            </View>
          </View>
        )}
        {recovery &&
          (["health", "energy"] as const).map((resource) => (
            <View key={resource} role="row" className={style.matrixRow}>
              <View role="rowheader" className={style.metric}>
                {resource === "health" ? "即时生命" : "即时体力"}
              </View>
              {members.map((m) => (
                <View key={m.id} role="cell" className={style.member}>
                  {recovered(m.recovery, resource)}
                </View>
              ))}
              <View role="cell" className={style.total}>
                {recovered(comparison.result.nominalRecovery, resource)}
              </View>
            </View>
          ))}
      </View>
    </ScrollView>
  );
}

function Details({
  row,
  comparison,
  extra,
  attrs,
}: {
  row: MealRow;
  comparison: Comparison;
  extra: readonly Attribute[];
  attrs: readonly Attribute[];
}) {
  const { result, conflicts, members } = comparison;
  function describeBuff(buff: Member["buffs"][number]) {
    const effects = attrs
      .filter((a) => target(buff, a.id) !== 0)
      .map((a) => a.label + " " + amount(target(buff, a.id), a.unit));
    return [buff.label, ...effects].join(" · ");
  }
  return (
    <View className={style.details}>
      <AttributeTable
        row={row}
        comparison={comparison}
        attrs={extra}
        recovery
      />
      <Text className={style.caption}>即时恢复按名义值合计。</Text>
      {conflicts.length > 0 && (
        <>
          <StatLine
            label="食用顺序"
            value={result.steps.map((s) => s.name).join(" → ")}
          />
          {conflicts.map(({ step, kind, previous }) => (
            <StatLine
              key={step.id + previous.id}
              label={step.name}
              value={
                (kind === "removed"
                  ? "移除"
                  : kind === "refreshed"
                    ? "刷新"
                    : "替换") +
                previous.sourceName +
                "的" +
                describeBuff(previous)
              }
            />
          ))}
        </>
      )}
      {members.map((m) => {
        const multipleTimes =
          new Set(m.goalBuffs.map((b) => mealEngine.effectTime(b.duration)))
            .size > 1;
        const buffs = m.buffs.filter(
          (buff) =>
            conflicts.length ||
            buff.kind === "special" ||
            !m.goalBuffs.includes(buff) ||
            multipleTimes,
        );
        if (!buffs.length) {
          return null;
        }
        return (
          <StatLine
            key={m.id}
            label={m.name + "保留效果"}
            value={buffs
              .map(
                (b) =>
                  (conflicts.length || multipleTimes
                    ? describeBuff(b)
                    : b.label) +
                  "（" +
                  mealEngine.effectTime(b.duration) +
                  "）",
              )
              .join("、")}
          />
        );
      })}
      {result.actions
        .filter(
          (a) =>
            a.kind !== "apply-buff" &&
            a.kind !== "restore-full" &&
            a.kind !== "remove-buff",
        )
        .map((a, i) => (
          <StatLine key={i} label={a.sourceName} value={a.label} />
        ))}
      <StatLine label="成员来源" value={row.sourceLabel} />
    </View>
  );
}

export function MealResults({
  data,
  rows,
  attrs,
  goals,
  listMode,
  empty,
}: {
  data: Meals;
  rows: MealRow[];
  attrs: readonly Attribute[];
  goals: readonly Attribute[];
  listMode: boolean;
  empty: string;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const primary = goals.slice(0, 3);
  const items = useMemo(
    () =>
      rows.map((row) => {
        const comparison = mealComparison(data, row, attrs, goals);
        const extra = [
          ...goals.slice(3),
          ...attrs.filter(
            (a) =>
              !goals.some((g) => g.id === a.id) &&
              comparison.result.activeBuffs.some(
                (buff) => target(buff, a.id) !== 0,
              ),
          ),
        ];
        return { row, comparison, extra };
      }),
    [data, rows, attrs, goals],
  );
  if (!items.length) {
    return <EmptyState title="没有符合条件的结果" description={empty} />;
  }
  if (listMode) {
    return (
      <PlanningResults
        listMode
        showToolbar={false}
        pageSize={Number.MAX_SAFE_INTEGER}
        listTitle="生效料理"
        listColumns={[...primary.map((a) => a.label), "目标时长", "加权得分"]}
        rows={items.map(({ row, comparison, extra }) => ({
          id: row.id,
          title: row.name,
          subtitle: [
            comparison.members.length === 1 ? "单品生效" : "同时生效",
            caution(comparison),
          ]
            .filter(Boolean)
            .join(" · "),
          fields: [
            ...primary.map((a) => ({
              label: a.label,
              value: (
                <View>
                  <Text className={style.listTotal}>
                    总计 {amount(target(row, a.id), a.unit, true)}
                  </Text>
                  {comparison.members.map((m) => (
                    <Text className={style.breakdown} key={m.id}>
                      {m.name} {contribution(m, a)}
                    </Text>
                  ))}
                </View>
              ),
            })),
            {
              label: "目标时长",
              value: (
                <View>
                  <Text className={style.listTotal}>
                    共同 {timing(comparison)}
                  </Text>
                  {comparison.members.map((m) => (
                    <Text className={style.breakdown} key={m.id}>
                      {m.name} {duration(m)}
                    </Text>
                  ))}
                </View>
              ),
            },
            { label: "加权得分", value: decimal(row.weightedScore) },
          ],
          actions: (
            <Details
              row={row}
              comparison={comparison}
              extra={extra}
              attrs={attrs}
            />
          ),
        }))}
      />
    );
  }
  return (
    <View className={common.section}>
      {items.map(({ row, comparison, extra }) => (
        <View
          key={row.id}
          className={
            common.card + " " + common.padded + " " + common.smallSpacing
          }
          data-planning-row={row.id}
        >
          <Text className={common.fishName}>{row.name}</Text>
          <Text className={style.caption}>
            {comparison.members.length === 1 ? "单品生效" : "同时生效"} ·
            加权得分 {decimal(row.weightedScore)}
            {goals.length > 3 && ` · 另 ${goals.length - 3} 项目标见明细`}
          </Text>
          <AttributeTable
            row={row}
            comparison={comparison}
            attrs={primary}
            times
          />
          {caution(comparison) && (
            <Text className={style.warning}>{caution(comparison)}</Text>
          )}
          <Button
            className={common.linkButton}
            aria-expanded={expanded === row.id}
            aria-label={
              (expanded === row.id ? "收起" : "展开") + row.name + "明细"
            }
            onClick={() => setExpanded(expanded === row.id ? null : row.id)}
          >
            {expanded === row.id ? "收起明细" : "查看明细"}
          </Button>
          {expanded === row.id && (
            <Details
              row={row}
              comparison={comparison}
              extra={extra}
              attrs={attrs}
            />
          )}
        </View>
      ))}
    </View>
  );
}
