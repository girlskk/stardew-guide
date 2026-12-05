import { SortCycle } from "../../../ui/list-toolbar";
import { Button, ScrollView, Text, View } from "@tarojs/components";
import { useEffect, useMemo, useState } from "react";
import { comparisonDifferences } from "../../../../../core/domains/equipment/comparison";
import {
  equipmentComparisonItems,
  type CompareData,
} from "../../../../../core/domains/equipment/comparison-data";
import type { EquipmentStats } from "../../../../../core/domains/equipment/contracts";
import { loadEquipmentData } from "../../data";
import { useMobile } from "../../../platform/state";
import { usePlanningData } from "../../../platform/planning-data";
import { createDeliveredLoader } from "../../../platform/delivered-data";
import {
  Choice,
  EmptyState,
  Heading,
  Notice,
  Page,
  openDetail,
} from "../../../ui/components";
import {
  SearchField,
  formatGold,
} from "../../../features/planning/parameter-fields";
import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import {
  PlanningConditionRow,
  PlanningConditionTrigger,
  PlanningConditionPanel,
} from "../../../features/planning/condition-panel";
import {
  PlanningResults,
  PlanningResultToolbar,
  PlanningViewToggle,
} from "../../../features/planning/results";
import { decimal } from "../../../ui/planning-controls";
import {
  hasSourceFilter,
  PlanningFilterGroup,
  SourceFilterGroup,
} from "../../../features/planning/filter-group";
import {
  rowAttributes,
  rowMetric,
} from "../../../features/equipment/presentation";
import styles from "../../../ui/mobile.module.scss";
import layout from "./matrix.module.scss";
const load = createDeliveredLoader<CompareData>(
  "equipment-comparison",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/equipment-comparison.packed.json").then(
          (m) => m.default,
        )
    : undefined,
);
const labels: Record<string, string> = {
  melee: "近战武器",
  ranged: "远程武器",
  shields: "盾牌",
  armor: "护甲",
  boots: "鞋子",
  rings: "戒指",
  trinkets: "饰品",
  clothing: "衣物",
  hats: "帽子",
};
const slots: Record<string, string> = {
  shirt: "上衣",
  pants: "裤装",
  trinket: "饰品槽",
  "weapon-keychain": "武器钥饰",
  hat: "帽子",
  ring: "戒指",
  boots: "鞋子",
  weapon: "武器",
  armor: "护甲",
  offhand: "副手",
  "held-or-tool-attachment": "持有物／工具附件",
};
const stats: Record<keyof EquipmentStats, string> = {
  minDamage: "最低基础伤害",
  maxDamage: "最高基础伤害",
  speed: "攻击速度",
  critChance: "暴击率",
  critMultiplier: "暴击倍率",
  knockback: "击退",
  defense: "防御",
  immunity: "免疫",
  armorValue: "护甲容量",
};
const columns: Record<string, string[]> = {
  melee: [
    "minDamage",
    "maxDamage",
    "speed",
    "critChance",
    "critMultiplier",
    "specialAction",
    "knockback",
    "defense",
    "effects",
  ],
  shields: [
    "defense",
    "armorValue",
    "minDamage",
    "maxDamage",
    "mechanism",
    "speed",
    "knockback",
    "critChance",
    "critMultiplier",
    "effects",
  ],
  armor: ["armorValue", "effects", "mechanism"],
  boots: ["defense", "immunity", "effects", "mechanism"],
  ranged: ["mechanism", "effects", "ammo"],
  rings: ["effects", "mechanism"],
  trinkets: ["slot", "effects", "mechanism", "trinket"],
  clothing: ["slot", "effects", "mechanism"],
  hats: ["slot", "effects", "mechanism"],
};
const names: Record<string, string> = {
  ...stats,
  effects: "效果及条件",
  mechanism: "使用方式",
  specialAction: "特殊动作",
  slot: "部位／槽位",
  ammo: "弹药",
  ammoDetails: "各弹药的基础伤害",
  trinket: "等级与随机分支",
  acquisition: "获取",
  source: "来源",
};
type Row = ReturnType<typeof equipmentComparisonItems>[number];
function field(row: Row, k: string) {
  const { record, item } = row;
  if (Object.hasOwn(stats, k)) {
    const n = item.stats[k as keyof EquipmentStats];
    return n === null
      ? "尚未明确"
      : k === "critChance"
        ? decimal(n * 100, 4) + "%"
        : k === "critMultiplier"
          ? decimal(n, 4) + "×"
          : decimal(n, 4);
  }
  if (k === "source") {
    return item.contentPack === "V" ? "原版" : item.contentPack;
  }
  if (k === "acquisition") {
    return (
      item.acquisition.entries
        .map((e) =>
          [e.label, e.costText, e.conditionText].filter(Boolean).join(" · "),
        )
        .join("\n") || "获取资料待核实"
    );
  }
  if (k === "slot") {
    return slots[record.slot] ?? record.slot;
  }
  if (k === "specialAction") {
    return record.specialAction?.text || "未收录特殊动作";
  }
  if (k === "effects") {
    return (
      [
        ...record.effects
          .filter((e) => e.overview !== false)
          .map((e) => [e.text, e.conditionText].filter(Boolean).join(" · ")),
        ...(record.variantRules ?? []).map((v) =>
          [v.conditionText, v.text].filter(Boolean).join(" · "),
        ),
      ].join("\n") ||
      record.effectStatusText ||
      record.effectSummary ||
      "效果待核实"
    );
  }
  if (k === "mechanism") {
    return (
      [
        ...new Set(
          [
            record.usageSummary,
            record.mechanismText,
            record.conditionText,
          ].filter(Boolean),
        ),
      ].join("\n") || "未收录使用限制"
    );
  }
  if (k === "trinket") {
    return (
      [
        ...(item.trinket?.usage.map((fact) => fact.text) ?? []),
        item.trinket?.levelEffects?.conditionText ?? "",
        item.trinket?.reforge.conditionText ?? "",
        item.trinket?.reforge.changesText ?? "",
        ...(item.trinket?.levelEffects?.rows ?? []).map(
          (r) =>
            "等级 " +
            r.level +
            " · 预计金币 " +
            (r.expectedGold === null ? "未知" : formatGold(r.expectedGold)),
        ),
        ...(item.trinket?.reforge.outcomes ?? []).map((r) =>
          [
            r.name,
            r.probability === null
              ? "概率未知"
              : decimal(r.probability * 100, 3) + "%",
            ...(item.trinket?.reforge.parameterColumns ?? []).flatMap(
              (column) =>
                r.parameters[column.id]
                  ? [column.label + " " + r.parameters[column.id]]
                  : [],
            ),
          ].join(" · "),
        ),
      ]
        .filter(Boolean)
        .join("\n") || "不适用"
    );
  }
  if (k === "ammo" || k === "ammoDetails") {
    if (!record.ammoRules.length) {
      return "未收录";
    }
    const groups = new Map<number, string[]>();
    for (const rule of record.ammoRules) {
      const names = groups.get(rule.baseDamage) ?? [];
      names.push(rule.name);
      groups.set(rule.baseDamage, names);
    }
    return [...groups]
      .sort(([a], [b]) => a - b)
      .map(([damage, items]) => {
        const list =
          k === "ammoDetails"
            ? items.join("、")
            : items.slice(0, 2).join("、") +
              (items.length > 2 ? "等 " + items.length + " 种" : "");
        return decimal(damage) + " 伤害 · " + list;
      })
      .join("\n");
  }
  return "";
}
function Matrix({
  rows,
  cat,
  highlight,
  expanded,
}: {
  rows: Row[];
  cat: string;
  highlight: boolean;
  expanded: boolean;
}) {
  const keys = columns[cat] ?? [];
  const extras = expanded
    ? [
        ...keys,
        ...(cat === "ranged" ? ["ammoDetails"] : []),
        "source",
        "acquisition",
      ]
    : keys.slice(0, cat === "melee" ? 6 : cat === "shields" ? 5 : 3);
  const diff = new Set(
    comparisonDifferences(
      rows.map((r) => ({
        kind: "item",
        record: {
          ...r.record,
          ammoRules: r.record.ammoRules.map(({ itemId, baseDamage }) => ({
            itemId,
            baseDamage,
          })),
        },
      })),
      keys.map((k) => ({ id: Object.hasOwn(stats, k) ? "stat:" + k : k })),
    ),
  );
  const cells = (title: string, values: string[], mark: boolean) => (
    <View key={title} className={layout.row} data-comparison-field={title}>
      <Text className={layout.label}>{title}</Text>
      {rows.map((row, i) => (
        <Text
          key={row.item.id}
          className={mark ? layout.different : layout.value}
        >
          {values[i]}
        </Text>
      ))}
    </View>
  );
  return (
    <ScrollView scrollX className={layout.scroll}>
      <View
        className={layout.table}
        style={{ minWidth: 88 + rows.length * 139 + "px" }}
      >
        {cells(
          "属性／效果",
          rows.map((r) => r.item.name),
          false,
        )}
        {extras.map((k) =>
          cells(
            names[k] ?? k,
            rows.map((r) => field(r, k)),
            highlight &&
              (diff.has(Object.hasOwn(stats, k) ? "stat:" + k : k) ||
                ((k === "ammo" || k === "ammoDetails") &&
                  new Set(
                    rows.map((r) =>
                      JSON.stringify(
                        r.record.ammoRules.map(({ itemId, baseDamage }) => [
                          itemId,
                          baseDamage,
                        ]),
                      ),
                    ),
                  ).size > 1) ||
                (k === "trinket" &&
                  new Set(
                    rows.map(({ item: { trinket } }) =>
                      JSON.stringify(
                        trinket && {
                          slot: trinket.slot,
                          usage: trinket.usage.map((r) => r.text),
                          condition: trinket.levelEffects?.conditionText,
                          levels: trinket.levelEffects?.rows.map((r) => [
                            r.level,
                            r.coinContinuationProbability,
                            r.expectedCoins,
                            r.expectedGold,
                          ]),
                          reforge: [
                            trinket.reforge.status,
                            trinket.reforge.conditionText,
                            trinket.reforge.changesText,
                          ],
                          outcomes: trinket.reforge.outcomes.map((r) => [
                            r.name,
                            r.probability,
                            r.parameters,
                          ]),
                        },
                      ),
                    ),
                  ).size > 1)),
          ),
        )}
      </View>
    </ScrollView>
  );
}
export default function ComparePage() {
  const {
    preferences,
    equipmentProfile,
    ensureEquipment,
    retryEquipment,
    equipmentError,
  } = useMobile();
  const supplement = usePlanningData(load);
  useEffect(() => {
    ensureEquipment(loadEquipmentData);
  }, [ensureEquipment]);
  const all = useMemo(
    () =>
      supplement.data && equipmentProfile
        ? equipmentComparisonItems(
            supplement.data,
            equipmentProfile.items,
            preferences.selectedMods,
          )
        : [],
    [supplement.data, equipmentProfile, preferences.selectedMods],
  );
  return (
    <Page detail>
      <Heading title="装备比较" action={<PlanningSettingsButton />} />
      {supplement.error || equipmentError ? (
        <EmptyState
          title="装备资料未能读取"
          description={supplement.error ?? equipmentError ?? "读取失败"}
          retry={() => {
            if (supplement.error) {
              supplement.retry();
            }
            if (equipmentError) {
              retryEquipment();
            }
          }}
        />
      ) : !supplement.data || !equipmentProfile ? (
        <Notice>
          {!supplement.data ? "正在读取装备对比资料…" : "正在读取装备图鉴…"}
        </Notice>
      ) : (
        <Comparison key={preferences.selectedMods.join("|")} all={all} />
      )}
    </Page>
  );
}
function defaultFilters() {
  return { sub: "all", effect: "all", excluded: [] as string[] };
}

function Comparison({ all }: { all: Row[] }) {
  const [cat, setCat] = useState("melee");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const { sub, effect } = filters;
  const [draft, setDraft] = useState<typeof filters | null>(null);
  const [sort, setSort] = useState("name");
  const [{ ids, active }, setComparison] = useState<{
    ids: string[];
    active: boolean;
  }>({ ids: [], active: false });
  const [listMode, setListMode] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(30);
  const choices = Object.entries(labels)
    .filter(([c]) => all.some((r) => r.record.categoryId === c))
    .map(([value, label]) => ({ value, label }));
  const candidates = all.filter((r) => r.record.categoryId === cat);
  const rows = ids.flatMap((id) => candidates.filter((r) => r.item.id === id));
  const metricOpts = (columns[cat] ?? [])
    .filter((key) => key !== "minDamage" && Object.hasOwn(stats, key))
    .filter((key) =>
      candidates.some(
        (row) => row.item.stats[key as keyof EquipmentStats] !== null,
      ),
    )
    .slice(0, 2)
    .map((key) => ({
      value: key,
      label: stats[key as keyof EquipmentStats] + "降序",
    }));
  const fx = (row: Row) => [
    ...Object.keys(stats)
      .filter((id) => (row.item.stats[id as keyof EquipmentStats] ?? 0) !== 0)
      .map((id) => ({
        value: "stat:" + id,
        label: stats[id as keyof EquipmentStats],
      })),
    ...row.record.effects
      .filter((e) => e.overview !== false)
      .map((e) => ({
        value: e.stat ?? e.id,
        label:
          e.stat && Object.hasOwn(stats, e.stat)
            ? stats[e.stat as keyof EquipmentStats]
            : e.text,
      })),
  ];
  const effectOptions = [
    ...new Map(candidates.flatMap(fx).map((e) => [e.value, e])).values(),
  ];
  const packs = Array.from(new Set(candidates.map((r) => r.item.contentPack)));
  const showSourceFilter = hasSourceFilter(packs);
  const excluded = showSourceFilter ? filters.excluded : [];
  const types =
    cat === "melee"
      ? [
          { value: "sword", label: "剑" },
          { value: "dagger", label: "匕首" },
          { value: "club", label: "锤／棍" },
        ]
      : cat === "clothing"
        ? [
            { value: "shirt", label: "上衣" },
            { value: "pants", label: "裤装" },
          ]
        : [];
  const hasFilters =
    showSourceFilter || types.length > 0 || effectOptions.length > 0;
  const excludedCount = packs.filter((id) => excluded.includes(id)).length;
  const summary = [
    excludedCount ? `来源 ${packs.length - excludedCount}/${packs.length}` : "",
    types.find((o) => o.value === sub)?.label,
    effectOptions.find((o) => o.value === effect)?.label,
  ]
    .filter(Boolean)
    .join(" · ");
  const matches = candidates
    .filter(
      (r) =>
        (sub === "all" || r.item.kind === sub || r.record.slot === sub) &&
        !excluded.includes(r.item.contentPack) &&
        (effect === "all" || fx(r).some((e) => e.value === effect)) &&
        (r.item.name + " " + (r.item.en ?? ""))
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase()),
    )
    .sort((a, b) => {
      const x = a.item.stats[sort as keyof EquipmentStats];
      const y = b.item.stats[sort as keyof EquipmentStats];
      return (
        (sort === "name"
          ? 0
          : x === null
            ? Number(y !== null)
            : y === null
              ? -1
              : y - x) ||
        a.item.name.localeCompare(b.item.name, "zh-CN") ||
        a.item.id.localeCompare(b.item.id)
      );
    });
  function changeSelection(id: string, action: "toggle" | "remove") {
    setComparison((current) => {
      if (current.ids.includes(id)) {
        const remaining = current.ids.filter((itemId) => itemId !== id);
        return {
          ids: remaining,
          active: current.active && remaining.length >= 2,
        };
      }
      if (action === "remove" || current.ids.length >= 4) {
        return current;
      }
      return { ...current, ids: [...current.ids, id] };
    });
  }
  return (
    <View>
      {!active && (
        <SearchField
          label="搜索装备名称"
          clearLabel="清空装备搜索"
          value={search}
          onChange={(v) => {
            setSearch(v);
            setLimit(30);
          }}
        />
      )}
      <PlanningConditionRow>
        <Choice
          compact
          label="比较装备大类"
          options={choices}
          value={cat}
          onChange={(c) => {
            setCat(c);
            setFilters({ ...filters, sub: "all", effect: "all" });
            setDraft(null);
            setSort("name");
            setComparison({ ids: [], active: false });
            setLimit(30);
            setExpanded(false);
          }}
        />

        {!active && hasFilters && (
          <PlanningConditionTrigger
            id="planning-condition-equipment"
            label="其他筛选"
            summary={summary || "不限"}
            open={draft !== null}
            onClick={() => setDraft({ ...filters, excluded })}
          />
        )}
      </PlanningConditionRow>
      <SectionSelection
        rows={rows}
        remove={(id) => changeSelection(id, "remove")}
      />
      {active ? (
        <View>
          <Button
            className={styles.linkButton}
            onClick={() =>
              setComparison((current) => ({ ...current, active: false }))
            }
          >
            返回候选
          </Button>
          <Button
            className={styles.linkButton}
            onClick={() => setHighlight(!highlight)}
          >
            {highlight ? "关闭" : "开启"}差异高亮
          </Button>
          <Button
            className={styles.linkButton}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "收起" : "展开"}全部比较字段
          </Button>
          <Matrix
            rows={rows}
            cat={cat}
            expanded={expanded}
            highlight={highlight}
          />
          {rows.map((r) => (
            <Button
              className={styles.linkButton}
              key={r.item.id}
              onClick={() => openDetail("equipment", r.item.id)}
            >
              {r.item.name}资料
            </Button>
          ))}
        </View>
      ) : (
        <View>
          <Button
            className={styles.primaryButton}
            disabled={ids.length < 2}
            onClick={() =>
              setComparison((current) => ({
                ...current,
                active: current.ids.length >= 2,
              }))
            }
          >
            开始对比（{ids.length}／4）
          </Button>
          {hasFilters && draft && (
            <PlanningConditionPanel
              id="planning-condition-equipment-panel"
              title="其他筛选"
              onCancel={() => setDraft(null)}
              onReset={() => setDraft(defaultFilters())}
              onApply={() => {
                setFilters(draft);
                setLimit(30);
                setDraft(null);
              }}
            >
              <SourceFilterGroup
                label="来源"
                options={packs.map((value) => ({
                  value,
                  label: value === "V" ? "原版" : value,
                }))}
                selected={packs.filter((v) => !draft.excluded.includes(v))}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    excluded: v ? packs.filter((p) => !v.includes(p)) : [],
                  })
                }
              />
              {types.length > 0 && (
                <PlanningFilterGroup
                  single
                  label="细分类型"
                  selected={draft.sub}
                  options={[{ value: "all", label: "全部" }, ...types]}
                  onChange={(sub) => setDraft({ ...draft, sub })}
                />
              )}
              {effectOptions.length > 0 && (
                <PlanningFilterGroup
                  single
                  label="效果"
                  selected={draft.effect}
                  options={[
                    { value: "all", label: "全部效果" },
                    ...effectOptions,
                  ]}
                  onChange={(effect) => setDraft({ ...draft, effect })}
                />
              )}
            </PlanningConditionPanel>
          )}
          <PlanningResultToolbar
            count={matches.length}
            sortControl={
              <SortCycle
                label="候选排序"
                value={sort}
                options={[{ value: "name", label: "名称升序" }, ...metricOpts]}
                onChange={setSort}
              />
            }
            viewControl={
              <PlanningViewToggle
                id="equipment-result-view-toggle"
                listMode={listMode}
                onToggle={() => setListMode((current) => !current)}
              />
            }
          />
          <PlanningResults
            showToolbar={false}
            pageSize={Number.MAX_SAFE_INTEGER}
            listMode={listMode}
            listTitle="候选装备"
            listColumns={["主要属性", "效果与补充属性", "来源"]}
            rows={matches.slice(0, limit).map((r) => ({
              id: r.item.id,
              title: r.item.name,
              titleSuffix: (
                <Button
                  className={
                    ids.includes(r.item.id)
                      ? layout.selected
                      : layout.selectCandidate
                  }
                  aria-label={
                    (ids.includes(r.item.id) ? "移除 · " : "加入 · ") +
                    r.item.name
                  }
                  aria-pressed={ids.includes(r.item.id)}
                  disabled={!ids.includes(r.item.id) && ids.length >= 4}
                  onClick={() => changeSelection(r.item.id, "toggle")}
                >
                  <Text
                    className={
                      ids.includes(r.item.id)
                        ? layout.selectedText
                        : layout.selectText
                    }
                  >
                    {ids.includes(r.item.id) ? "✓ 已选" : "加入对比"}
                  </Text>
                </Button>
              ),
              fields: [
                { label: "主要属性", value: rowMetric(r.item) },
                {
                  label: "效果与补充属性",
                  value: rowAttributes(r.item) || r.record.effectSummary || "—",
                },
                {
                  label: "来源",
                  value:
                    r.item.contentPack === "V" ? "原版" : r.item.contentPack,
                },
              ],
              actions: (
                <Button
                  className={styles.linkButton}
                  onClick={() => openDetail("equipment", r.item.id)}
                >
                  资料与获取
                </Button>
              ),
            }))}
            empty="可调整装备大类、搜索或筛选条件。"
          />
          {matches.length > limit && (
            <Button onClick={() => setLimit(limit + 30)}>显示更多</Button>
          )}
        </View>
      )}
    </View>
  );
}
function SectionSelection({
  rows,
  remove,
}: {
  rows: Row[];
  remove: (id: string) => void;
}) {
  return (
    <View className={styles.tags}>
      {rows.map((r) => (
        <Button
          className={styles.categoryAction}
          key={r.item.id}
          onClick={() => remove(r.item.id)}
        >
          移除 {r.item.name}
        </Button>
      ))}
    </View>
  );
}
