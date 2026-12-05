import { SortCycle } from "../../../ui/list-toolbar";
import { Button, Text, View } from "@tarojs/components";
import { useMemo, useCallback, useEffect, useState } from "react";
import { useDidHide } from "@tarojs/taro";
import { MealResults } from "./comparison";
import { GoalPanel } from "./goal-panel";
import layout from "./pairing.module.scss";
import panel from "../../../features/planning/processing-selection.module.scss";
import type {
  Ingredient,
  MealRow,
  MealQuery,
  MealPlans,
  Meals,
} from "../../../../../core/domains/meals/planning";
import {
  attributes,
  mealEngine,
  mealOrder,
  presets,
  selectMeals,
  orderedMealGoals,
} from "../../../../../core/domains/meals/planning";
import { useMobile } from "../../../platform/state";
import { usePlanningData } from "../../../platform/planning-data";
import { createDeliveredLoader } from "../../../platform/delivered-data";
import {
  PlanningResultToolbar,
  PlanningViewToggle,
} from "../../../features/planning/results";
import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import {
  PlanningConditionRow,
  PlanningConditionTrigger,
  PlanningConditionPanel,
} from "../../../features/planning/condition-panel";
import { SearchField } from "../../../features/planning/parameter-fields";
import {
  EmptyState,
  Heading,
  Notice,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { NumberField } from "../../../ui/planning-controls";
import {
  PlanningFilterChip,
  hasSourceFilter,
  PlanningFilterGroup,
  SourceFilterGroup,
} from "../../../features/planning/filter-group";
import styles from "../../../ui/mobile.module.scss";
const load = createDeliveredLoader<MealPlans>(
  "meals-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/meals-planning.packed.json").then((m) => m.default)
    : undefined,
);

// The pairing engine converts each game hour to 42,000 milliseconds.
const maximumDurationHours = Number.MAX_SAFE_INTEGER / 42_000;

function VariantExclusions({
  items,
  excluded,
  excludedVariants,
  setItems,
  setVariants,
  data,
}: {
  items: Ingredient[];
  data: Meals;
  excluded: string[];
  excludedVariants: string[];
  setItems: (v: string[]) => void;
  setVariants: (v: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [limit, setLimit] = useState(20);
  const candidates = items.filter(
    (i) =>
      i.name.includes(q.trim()) ||
      i.variants.some((v) => v.name.includes(q.trim())),
  );
  const toggle = (id: string, values: string[]) =>
    values.includes(id) ? values.filter((x) => x !== id) : [...values, id];
  function variantOptions(item: Ingredient) {
    const options = item.variants
      .filter(
        (variant) =>
          item.name.includes(q.trim()) || variant.name.includes(q.trim()),
      )
      .map((variant) => ({
        value: variant.id,
        label: mealEngine.variantName(data, item, variant),
      }));
    const visibleIds = new Set(options.map((option) => option.value));
    return (
      <PlanningFilterGroup
        label={item.name + "的品质与口味"}
        options={options}
        selected={excludedVariants.filter((id) => visibleIds.has(id))}
        onChange={(ids) =>
          setVariants([
            ...excludedVariants.filter((id) => !visibleIds.has(id)),
            ...(ids ?? visibleIds),
          ])
        }
      />
    );
  }
  return (
    <View>
      <SearchField
        label="查找要排除的料理或口味"
        clearLabel="清空排除项搜索"
        value={q}
        onChange={(text) => {
          setQ(text);
          setLimit(20);
        }}
      />
      {candidates.slice(0, limit).map((i) => (
        <View key={i.id}>
          <View className={`${styles.row} ${layout.exclusionRow}`}>
            <PlanningFilterChip
              value={i.id}
              label={`排除 ${i.name}`}
              active={excluded.includes(i.id)}
              onClick={() => setItems(toggle(i.id, excluded))}
            />
            <Button
              className={styles.linkButton}
              aria-expanded={selected === i.id}
              onClick={() => setSelected(i.id === selected ? "" : i.id)}
            >
              选品质／口味
            </Button>
          </View>
          {selected === i.id && variantOptions(i)}
        </View>
      ))}
      {candidates.length > limit && (
        <Button onClick={() => setLimit(limit + 20)}>更多料理</Button>
      )}
    </View>
  );
}
export default function PairingPage() {
  const state = usePlanningData(load);
  const { preferences } = useMobile();
  const data = useMemo(
    () =>
      state.data
        ? selectMeals(
            state.data,
            preferences.selectedMods,
            preferences.artisanEvents.susan,
          )
        : null,
    [state.data, preferences.selectedMods, preferences.artisanEvents.susan],
  );
  return (
    <Page detail>
      <Heading title="料理搭配" action={<PlanningSettingsButton />} />
      {data ? (
        <Pairing data={data} />
      ) : state.error ? (
        <EmptyState
          title="料理资料未能读取"
          description={state.error}
          retry={state.retry}
        />
      ) : (
        <Notice>正在读取料理资料…</Notice>
      )}
    </Page>
  );
}
function defaultConditions() {
  return {
    time: 0,
    hiddenSources: [] as string[],
    hiddenKinds: [] as string[],
    excluded: [] as string[],
    variants: [] as string[],
  };
}

function Pairing({ data }: { data: Meals }) {
  const attrs = useMemo(() => attributes(data), [data]);
  const [chosen, setWeights] = useState<Record<string, number>>({});
  const [conditions, setConditions] = useState(defaultConditions);
  const { time, hiddenSources, hiddenKinds, excluded, variants } = conditions;
  const sources = useMemo(
    () => data.sources.map(({ id }) => id),
    [data.sources],
  );
  const sourceFilter = hasSourceFilter(sources);
  const [draft, setDraft] = useState<typeof conditions | null>(null);
  const [config, setConfig] = useState(false);
  const [sort, setSort] = useState<MealQuery["sort"][0]>("weightedScore");
  const [limit, setLimit] = useState(30);
  const weights = useMemo(
    () =>
      Object.fromEntries(
        attrs
          .filter((a) => Object.hasOwn(chosen, a.id))
          .map((a) => [a.id, chosen[a.id] ?? 1]),
      ),
    [chosen, attrs],
  );
  const [result, setResult] = useState<{
    data: Meals;
    weights: Record<string, number>;
    rows: MealRow[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const rows =
    result?.data === data && result.weights === weights ? result.rows : null;
  const closeGoals = useCallback(() => setConfig(false), []);
  useDidHide(closeGoals);
  const [search, setSearch] = useState("");
  const [listMode, setListMode] = useState(false);
  const orderedRows = useMemo(() => {
    if (sort === "weightedScore" || !rows) {
      return rows;
    }
    return [...rows].sort(mealOrder(sort));
  }, [rows, sort]);
  const matchingRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!orderedRows || !term) {
      return orderedRows ?? [];
    }
    return orderedRows.filter((row) =>
      row.name.toLocaleLowerCase().includes(term),
    );
  }, [orderedRows, search]);
  const goals = useMemo(() => Object.keys(weights), [weights]);
  useEffect(() => {
    setLimit(30);
    setFailed(false);
    if (!goals.length) {
      setResult({ data, weights, rows: [] });
      return;
    }
    setResult(null);
    const job = setTimeout(() => {
      try {
        setResult({
          data,
          weights,
          rows: mealEngine.findCombinations(data, {
            attributeIds: goals,
            attributeWeights: weights,
            minimumDurationHours: time,
            excludedItemIds: excluded,
            excludedVariantIds: variants,
            filters: {
              sources: sourceFilter
                ? sources.filter((id) => !hiddenSources.includes(id))
                : sources,
              kinds: data.kinds
                .map((s) => s.id)
                .filter((id) => !hiddenKinds.includes(id)),
            },
            sort: ["weightedScore", -1],
          }).rows,
        });
      } catch {
        setFailed(true);
      }
    }, 0);
    return () => clearTimeout(job);
  }, [
    data,
    weights,
    goals,
    time,
    hiddenSources,
    hiddenKinds,
    excluded,
    variants,
    sources,
    sourceFilter,
  ]);
  const selections = (list: readonly { id: string; label: string }[]) =>
    list.map((x) => ({ value: x.id, label: x.label }));
  const kinds = data.kinds.map((s) => s.id);
  const selectedSources = sourceFilter
    ? sources.filter((id) => !hiddenSources.includes(id))
    : sources;
  const selectedKinds = kinds.filter((id) => !hiddenKinds.includes(id));
  const summary = [
    time ? `至少 ${time} 小时` : "",
    selectedSources.length < sources.length
      ? `来源 ${selectedSources.length}/${sources.length}`
      : "",
    selectedKinds.length < kinds.length
      ? `类型 ${selectedKinds.length}/${kinds.length}`
      : "",
    excluded.length + variants.length
      ? `排除 ${excluded.length + variants.length} 项`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const displayGoals = useMemo(
    () => orderedMealGoals(attrs, weights),
    [attrs, weights],
  );
  const visibleRows = useMemo(
    () => matchingRows.slice(0, limit),
    [matchingRows, limit],
  );
  const activePreset = presets.find(
    (preset) =>
      Object.keys(preset.weights).length === goals.length &&
      goals.every((id) => weights[id] === preset.weights[id]),
  );
  return (
    <View>
      <SearchField
        label="搜索搭配中的料理或口味"
        value={search}
        onChange={(text) => {
          setSearch(text);
          setLimit(30);
        }}
      />
      <View className={styles.tags} role="group" aria-label="搭配目标">
        {presets.map((p) => (
          <Button
            key={p.name}
            aria-pressed={activePreset === p}
            className={
              panel.secondary + (activePreset === p ? " " + panel.selected : "")
            }
            onClick={() => {
              setWeights({ ...p.weights });
              setSort("weightedScore");
              setConfig(false);
            }}
          >
            {p.name}
          </Button>
        ))}
      </View>
      {config && (
        <GoalPanel
          data={data}
          applied={weights}
          cancel={closeGoals}
          apply={(next) => {
            setWeights(next);
            setConfig(false);
          }}
        />
      )}
      <Text className={styles.body}>
        {attrs
          .filter((a) => Object.hasOwn(weights, a.id))
          .map((a) => a.label + " ×" + weights[a.id])
          .join("、") || "请选择场景或至少一个目标属性。"}
      </Text>
      <PlanningConditionRow>
        <Button
          className={panel.secondary}
          aria-expanded={config}
          onClick={() => setConfig(true)}
        >
          调整目标
        </Button>
        <PlanningConditionTrigger
          id="planning-condition-pairing"
          label="其他筛选"
          open={draft !== null}
          summary={summary || "不限"}
          onClick={() =>
            setDraft({
              ...conditions,
              hiddenSources: sourceFilter ? hiddenSources : [],
            })
          }
        />
      </PlanningConditionRow>
      {draft && (
        <PlanningConditionPanel
          id="planning-condition-pairing-panel"
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() => setDraft(defaultConditions())}
          onApply={() => {
            setConditions(draft);
            setLimit(30);
            setDraft(null);
          }}
        >
          <NumberField
            label="最低持续游戏小时（0 不限）"
            value={draft.time}
            max={maximumDurationHours}
            updateWhileTyping
            onChange={(time) => setDraft({ ...draft, time })}
          />
          <SourceFilterGroup
            label="来源"
            options={selections(data.sources)}
            selected={sources.filter((id) => !draft.hiddenSources.includes(id))}
            onChange={(ids) =>
              setDraft({
                ...draft,
                hiddenSources: ids
                  ? sources.filter((id) => !ids.includes(id))
                  : [],
              })
            }
          />
          <PlanningFilterGroup
            label="成员类型"
            options={selections(data.kinds)}
            selected={kinds.filter((id) => !draft.hiddenKinds.includes(id))}
            onChange={(ids) =>
              setDraft({
                ...draft,
                hiddenKinds: ids ? kinds.filter((id) => !ids.includes(id)) : [],
              })
            }
          />
          <SectionTitle
            title={`排除物品／品质口味（${draft.excluded.length + draft.variants.length}）`}
          />
          <VariantExclusions
            data={data}
            items={data.items}
            excluded={draft.excluded}
            excludedVariants={draft.variants}
            setItems={(excluded) => setDraft({ ...draft, excluded })}
            setVariants={(variants) => setDraft({ ...draft, variants })}
          />
        </PlanningConditionPanel>
      )}
      <PlanningResultToolbar
        count={matchingRows.length}
        sortControl={
          <SortCycle
            label="结果排序"
            value={sort}
            onChange={(value) => {
              setSort(value);
              setLimit(30);
            }}
            options={[
              { value: "weightedScore", label: "加权得分" },
              { value: "jointDuration", label: "共同持续时间" },
            ]}
          />
        }
        viewControl={
          <PlanningViewToggle
            id="meal-result-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((current) => !current)}
          />
        }
      />
      {failed ? (
        <Notice>无法完成当前搭配计算。</Notice>
      ) : rows === null ? (
        <Notice>正在计算匹配组合…</Notice>
      ) : (
        goals.length > 0 && (
          <>
            <MealResults
              data={data}
              rows={visibleRows}
              attrs={attrs}
              goals={displayGoals}
              listMode={listMode}
              empty={
                rows.length
                  ? "当前搭配中没有符合搜索的料理或口味。"
                  : "当前目标、时长与排除条件下没有匹配组合。"
              }
            />
            {matchingRows.length > limit && (
              <Button onClick={() => setLimit(limit + 30)}>
                显示更多（{limit}／{matchingRows.length}）
              </Button>
            )}
          </>
        )
      )}
    </View>
  );
}
