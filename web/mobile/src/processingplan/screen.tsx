import { SortCycle } from "../ui/list-toolbar";
import { useCallback, useMemo, useState } from "react";
import { Button, Text, View } from "@tarojs/components";
import {
  EmptyState,
  Heading,
  Page,
  openDetail,
  decodeEntityParam,
} from "../ui/components";
import { useRouter } from "@tarojs/taro";
import { formatNumber } from "../../../core/shared/format-number.mjs";
import { isPlanningProduceType } from "../../../core/domains/crops/produce-types";
import {
  FieldSelect,
  SearchField,
  formatGold,
  qualityOptions,
  qualityLabel,
  seasonOptions,
} from "../features/planning/parameter-fields";
import { ResultToolbar } from "../ui/result-toolbar";
import {
  PlanningResults,
  PlanningViewToggle,
  type PlanningRow,
} from "../features/planning/results";
import { PlanningSettingsButton } from "../features/planning/settings-button";
import {
  PlanningConditionPanel,
  PlanningConditionRow,
  PlanningConditionTrigger,
} from "../features/planning/condition-panel";
import {
  cultivationTypeLabels,
  planningProduceOptions,
} from "../features/planning/crop-classification";
import {
  hasSourceFilter,
  FilterGroup,
  SourceFilterGroup,
  type FilterSelection,
} from "../ui/filter-group";
import filterLayout from "../ui/filter-group.module.scss";
import {
  dryingRackId,
  isPlanningWaySelected,
} from "../features/planning/processing-ways";
import { usePlanningData } from "../platform/planning-data";
import { useMobilePreferences } from "../platform/state";
import type { Preferences } from "../platform/preferences";
import { processingConditions } from "../../../core/domains/processing/conditions";
import {
  evaluateRoute,
  type PlanRoute,
  type ProcessingProfile,
} from "../../../core/domains/processing/planning";
import type { Profiles } from "../../../core/shared/planning-profiles";
import styles from "../ui/mobile.module.scss";
import layout from "./screen.module.scss";
const buildings: Record<string, string> = { Coop: "鸡舍", Barn: "畜棚" };
const sortOptions = [
  { value: "sale", label: "成品售价" },
  { value: "gain", label: "加工增值" },
  { value: "efficiency", label: "每设备日增值" },
] as const;
const routeColumns = [
  { key: "raw", label: "原料直卖" },
  { key: "sale", label: "成品售价" },
  { key: "gain", label: "加工增值" },
  { key: "efficiency", label: "每设备日增值", singleLine: true },
  { key: "cost", label: "辅料成本" },
  { key: "net", label: "净回款" },
  { key: "work", label: "累计设备占用", wide: true },
  { key: "machine", label: "设备路线", wide: true },
] as const;
type RouteSort = (typeof sortOptions)[number]["value"];
type Evaluated = {
  r: PlanRoute;
  v: ReturnType<typeof evaluateRoute>;
  input: InputDescription;
};
function compareRoutes(a: Evaluated, b: Evaluated, sort: RouteSort) {
  const x = a.v[sort];
  const y = b.v[sort];
  if (x !== y) {
    if (x === null) {
      return 1;
    }
    if (y === null) {
      return -1;
    }
    return y - x;
  }
  const byName = a.r.label.localeCompare(b.r.label, "zh-CN");
  if (byName) {
    return byName;
  }
  if (a.r.quality !== b.r.quality) {
    return a.r.quality - b.r.quality;
  }
  if (a.r.inputIdentity !== b.r.inputIdentity) {
    return a.r.inputIdentity < b.r.inputIdentity ? -1 : 1;
  }
  return a.r.id === b.r.id ? 0 : a.r.id < b.r.id ? -1 : 1;
}
interface InputDescription {
  title: string;
  summary: string;
  facts: PlanningRow["fields"];
  names: string[];
}
type ProcessingGroup = "crop" | "animal";
const pageTitles: Record<ProcessingGroup, string> = {
  crop: "作物加工路线",
  animal: "畜产品加工路线",
};
interface ProcessingFilters {
  sources: FilterSelection;
  kinds: FilterSelection;
  products: FilterSelection;
}
const defaultFilters: ProcessingFilters = {
  sources: null,
  kinds: null,
  products: null,
};

function matchesSearch(
  route: PlanRoute,
  data: ProcessingProfile,
  names: string[],
  needle: string,
) {
  return (
    !needle ||
    [
      route.label,
      ...route.products.map((product) => product.label),
      ...route.steps.map((step) => data.machines[step.machine]),
      ...route.fuels.map((fuel) => data.names[fuel[0]]),
      ...names,
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle)
  );
}

function usesDryingRack(route: PlanRoute): boolean {
  return route.steps.some((step) => step.machine === dryingRackId);
}
function describeInput(
  r: PlanRoute,
  data: ProcessingProfile,
  active: ReadonlySet<string>,
  kinds: FilterSelection,
): InputDescription | null {
  if (r.group === "crop") {
    const seasonNames = seasonOptions
      .filter(([id]) => r.seasons.includes(id))
      .map(([, name]) => name);
    const seasons =
      seasonNames.length === 4 ? "四季" : seasonNames.join("、") || "尚未明确";
    return {
      title: r.label,
      summary: [cultivationTypeLabels[r.kind] ?? r.kind, seasons].join(" · "),
      names: [],
      facts: [],
    };
  }
  const producers = r.owners.flatMap((id) => {
    const animal = data.animals[id];
    const house = r.houses?.[id];
    return animal &&
      active.has(animal.pack) &&
      (kinds === null || kinds.includes(house ?? ""))
      ? [
          {
            id,
            name: animal.name,
            house: house ? (buildings[house] ?? house) : "尚未明确",
          },
        ]
      : [];
  });
  if (!producers.length) {
    return null;
  }
  const names = producers.map((a) => a.name);
  return {
    title: r.label + "（" + qualityLabel(r.quality) + "）",
    summary: "来自" + names.join("、"),
    names,
    facts: [
      {
        label: "来源动物",
        value: (
          <View className={layout.producers}>
            {producers.map((a) => (
              <Button
                key={a.id}
                className={styles.linkButton}
                aria-label={"查看" + a.name + "动物详情"}
                onClick={() => openDetail("animal", a.id)}
              >
                {a.name} · {a.house}
              </Button>
            ))}
          </View>
        ),
      },
    ],
  };
}
function presentRoute(
  { r, v, input }: Evaluated,
  data: ProcessingProfile,
  indoors: boolean,
): PlanningRow {
  const machine = r.steps.map((s) => data.machines[s.machine]).join(" → ");
  const perInput = (amount: number | null) =>
    amount === null ? "—" : formatGold(amount) + " g/份原料";
  const net = v.sale === null ? null : v.sale - v.cost;
  const efficiency =
    v.efficiency === null ? "不适用" : formatGold(v.efficiency) + " g/设备日";
  const work = r.bulk ? "批量隔夜" : formatNumber(v.work) + " 设备天";
  return {
    id: JSON.stringify([r.group, r.id]),
    title:
      input.title +
      " → " +
      r.products
        .map(
          (o) =>
            o.label + (o.quality ? "（" + qualityLabel(o.quality) + "）" : ""),
        )
        .join("、"),
    subtitle: r.group === "crop" ? machine : input.summary + " · " + machine,
    table: {
      raw: perInput(v.raw),
      sale: perInput(v.sale),
      gain: perInput(v.gain),
      efficiency,
      cost: perInput(v.cost),
      net: perInput(net),
      work,
      machine,
    },
    fields: [
      { label: "原料直卖", value: formatGold(v.raw) + " g/份原料" },
      ...sortOptions.map(({ value, label }) => {
        if (value === "efficiency") {
          return {
            label,
            singleLine: true,
            value: efficiency,
          };
        }
        return { label, value: formatGold(v[value]) + " g/份原料" };
      }),
    ],
    details: [
      ...input.facts,
      ...(r.group === "animal"
        ? [
            {
              label: "每份净回款",
              value: formatGold(net) + " g/份原料",
            },
          ]
        : []),
      ...(r.group === "animal" || r.fuels.length > 0
        ? [{ label: "每份原料辅料成本", value: formatGold(v.cost) + " g" }]
        : []),
      {
        label: "辅料",
        value:
          r.fuels
            .map(([id, n]) => (data.names[id] ?? id) + " × " + formatNumber(n))
            .join("、") || "无",
      },
      {
        label: "最终产量（每份原料）",
        value: r.products
          .map(
            (o) =>
              o.label +
              "（" +
              qualityLabel(o.quality) +
              "） × " +
              formatNumber(o.count),
          )
          .join("、"),
      },
      ...(r.group === "animal"
        ? [
            {
              label: "累计设备占用",
              value: r.bulk
                ? "批量隔夜，依排批而定"
                : formatNumber(v.work) + " 设备天",
            },
          ]
        : []),
      ...r.steps.map((s, i) => ({
        label: "第 " + (i + 1) + " 步 · " + data.machines[s.machine],
        value:
          (data.names[s.input] ?? (i === 0 ? r.label : s.input)) +
          " × " +
          formatNumber(s.batch) +
          " → " +
          (data.names[s.output] ??
            r.products.find((o) => o.id === s.output)?.label ??
            s.output) +
          " × " +
          formatNumber(s.count) +
          "，每批 " +
          formatNumber(
            s.days * (indoors && s.machine === dryingRackId ? 2 : 1),
          ) +
          " 天",
      })),
      ...(r.condition === "unconditional"
        ? []
        : [{ label: "适用条件", value: r.requirements.join("、") }]),
      ...(r.group === "animal"
        ? Array.from(new Set(r.steps.map((s) => s.machine))).map((id) => ({
            label: data.machines[id] + "来源",
            value: (
              <Button
                className={styles.linkButton}
                onClick={() =>
                  openDetail("device", id === "Mill" ? id : "(BC)" + id)
                }
              >
                {data.machines[id]} · 获取与制作
              </Button>
            ),
          }))
        : []),
    ],
  };
}
function Routes({
  data,
  p,
  group,
}: {
  data: ProcessingProfile;
  p: Preferences;
  group: ProcessingGroup;
}) {
  const { params } = useRouter();
  const [entryFocus, setEntryFocus] = useState(() => ({
    item: decodeEntityParam(params.item),
    route: decodeEntityParam(params.route),
  }));
  const [season, setSeason] = useState("all");
  const [sort, setSort] = useState<RouteSort>("sale");
  const [filters, setFilters] = useState(defaultFilters);
  const { kinds, products } = filters;
  const [draft, setDraft] = useState<ProcessingFilters | null>(null);
  const closePanel = useCallback(() => setDraft(null), []);
  const [search, setSearch] = useState("");
  const [quality, setQuality] = useState(
    ["0", "1", "2", "4"].includes(String(params.quality))
      ? String(params.quality)
      : "0",
  );
  const [listMode, setListMode] = useState(false);
  const { item: focusedItem, route: focusedRoute } = entryFocus;
  const active = useMemo(
    () => new Set(["V", ...p.selectedMods]),
    [p.selectedMods],
  );
  const conditions = useMemo(() => processingConditions(p), [p]);
  const visible = useMemo(
    () =>
      data.routes.filter(
        (r) =>
          r.group === group &&
          active.has(r.owner) &&
          r.packs.every((id) => active.has(id)) &&
          (group !== "animal" ||
            r.owners.some((id) => active.has(data.animals[id]?.pack ?? ""))),
      ),
    [group, active, data],
  );
  const kindOptions = useMemo(() => {
    if (group === "crop") {
      const available = new Set(visible.map((route) => route.kind));
      return ["crop", "fruit-tree", "bush"]
        .filter((id) => available.has(id))
        .map((value) => ({
          value,
          label: cultivationTypeLabels[value] ?? value,
        }));
    }
    const available = new Set(
      visible.flatMap((route) =>
        route.owners
          .filter((id) => active.has(data.animals[id]?.pack ?? ""))
          .map((id) => route.houses?.[id]),
      ),
    );
    return Object.entries(buildings)
      .filter(([id]) => available.has(id))
      .map(([value, label]) => ({ value, label }));
  }, [group, visible, active, data]);
  const focused = useMemo(
    () =>
      visible.filter(
        (r) =>
          (!focusedItem || r.item === focusedItem) &&
          (!focusedRoute || r.id === focusedRoute),
      ),
    [visible, focusedItem, focusedRoute],
  );
  const sourceOptions = useMemo(() => {
    const available = new Set(visible.map((route) => route.owner));
    return ["V", ...p.selectedMods]
      .filter((id) => available.has(id))
      .map((value) => ({ value, label: value === "V" ? "原版" : value }));
  }, [visible, p.selectedMods]);
  const sourceFilter = hasSourceFilter(sourceOptions.map(({ value }) => value))
    ? filters.sources
    : null;
  const produceOptions = useMemo(() => {
    const types = new Set(visible.flatMap((route) => route.produceTypes ?? []));
    return planningProduceOptions([...types].filter(isPlanningProduceType));
  }, [visible]);
  const scopedRoutes = useMemo(() => {
    const inputs = new Map<string, InputDescription | null>();
    return focused.flatMap((r) => {
      if (sourceFilter && !sourceFilter.includes(r.owner)) {
        return [];
      }
      if (r.group === "crop") {
        if (kinds && !kinds.includes(r.kind)) {
          return [];
        }
        if (products && !r.produceTypes?.some((id) => products.includes(id))) {
          return [];
        }
      }
      let input = inputs.get(r.inputIdentity);
      if (input === undefined) {
        input = describeInput(r, data, active, kinds);
        inputs.set(r.inputIdentity, input);
      }
      return input ? [{ r, input }] : [];
    });
  }, [focused, data, active, kinds, products, sourceFilter]);
  const selected = useMemo(
    () =>
      scopedRoutes.filter(({ r }) =>
        isPlanningWaySelected(
          r.steps.map((step) => step.machine),
          p.processingWaySelections,
        ),
      ),
    [scopedRoutes, p.processingWaySelections],
  );
  const needle = search.trim().toLowerCase();
  const matching = useMemo(
    () =>
      selected.filter(
        ({ r, input }) =>
          (group === "crop"
            ? season === "all" || r.seasons.includes(season)
            : quality === "all" || r.quality === Number(quality)) &&
          matchesSearch(r, data, input.names, needle),
      ),
    [selected, season, group, quality, data, needle],
  );
  const rackSelected = useMemo(
    () => matching.some(({ r }) => usesDryingRack(r)),
    [matching],
  );
  const indoors = rackSelected && p.dryingRackIndoors;
  const evaluated = useMemo(
    () =>
      matching.map(({ r, input }) => ({
        r,
        input,
        v: evaluateRoute(data, r, conditions, indoors && usesDryingRack(r)),
      })),
    [matching, data, conditions, indoors],
  );
  const sorted = useMemo(
    () => [...evaluated].sort((a, b) => compareRoutes(a, b, sort)),
    [evaluated, sort],
  );
  const getVisibleRoutes = useCallback(
    (limit: number) =>
      sorted.slice(0, limit).map((entry) => presentRoute(entry, data, indoors)),
    [sorted, data, indoors],
  );
  const directReferences = useMemo(() => {
    if ((!focusedItem && !focusedRoute) || matching.length) {
      return [];
    }
    const inputs = new Map<string, (typeof scopedRoutes)[number]>();
    for (const origin of scopedRoutes) {
      const { r } = origin;
      if (
        group !== "crop" &&
        quality !== "all" &&
        r.quality !== Number(quality)
      ) {
        continue;
      }
      if (!inputs.has(r.inputIdentity)) {
        inputs.set(r.inputIdentity, origin);
      }
    }
    return [...inputs.values()].map(({ r, input }) => ({
      id: r.inputIdentity,
      title: input.title,
      subtitle: input.summary,
      fields: [
        {
          label: "原料直卖参考",
          value:
            formatGold(evaluateRoute(data, r, conditions, false).raw) +
            " g/份原料",
        },
      ],
    }));
  }, [
    matching.length,
    focusedItem,
    focusedRoute,
    scopedRoutes,
    group,
    quality,
    data,
    conditions,
  ]);
  const emptyTitle = !focused.length
    ? "当前范围未收录加工方式"
    : !selected.length && scopedRoutes.length
      ? "尚未选择加工方式"
      : "没有符合条件的加工路线";
  const emptyDescription =
    !selected.length && scopedRoutes.length
      ? "在规划设置中选择要比较的加工方式。"
      : "请调整原料范围或筛选条件。";
  const triggerId = "planning-condition-" + group + "-processing";
  const restricted = [sourceFilter, kinds, products].filter(
    (selection) => selection !== null,
  ).length;
  return (
    <>
      <SearchField
        value={search}
        onChange={setSearch}
        label={
          group === "crop"
            ? "搜索收获物、成品或设备"
            : "搜索畜产品、来源动物、成品或设备"
        }
      />
      {(focusedItem || focusedRoute) && (
        <Button
          className={styles.linkButton}
          onClick={() => {
            setEntryFocus({ item: "", route: "" });
          }}
        >
          已定位{data.names[focusedItem] ?? "指定原料"} · 查看全部原料
        </Button>
      )}
      <PlanningConditionRow>
        {group === "crop" ? (
          <FieldSelect
            compact
            label="季节"
            value={season}
            onChange={setSeason}
            options={seasonOptions}
          />
        ) : (
          <FieldSelect
            compact
            label="原料品质"
            value={quality}
            onChange={setQuality}
            options={qualityOptions}
          />
        )}
        <PlanningConditionTrigger
          id={triggerId}
          label="其他筛选"
          summary={restricted ? `已筛 ${restricted} 组` : "全部"}
          open={draft !== null}
          onClick={() => setDraft({ ...filters, sources: sourceFilter })}
        />
      </PlanningConditionRow>
      {draft && (
        <PlanningConditionPanel
          className={filterLayout.filterPanel}
          id={triggerId + "-panel"}
          title="其他筛选"
          onCancel={closePanel}
          onReset={() => setDraft(defaultFilters)}
          onApply={() => {
            setFilters(draft);
            closePanel();
          }}
        >
          <SourceFilterGroup
            id={triggerId + "-sources"}
            label="来源"
            options={sourceOptions}
            selected={draft.sources}
            onChange={(sources) => setDraft({ ...draft, sources })}
          />
          <FilterGroup
            id={triggerId + "-kinds"}
            label={group === "crop" ? "种植类型" : "饲养建筑"}
            options={kindOptions}
            selected={draft.kinds}
            onChange={(kinds) => setDraft({ ...draft, kinds })}
          />
          {group === "crop" && (
            <FilterGroup
              id={triggerId + "-products"}
              label="产物类型"
              options={produceOptions}
              selected={draft.products}
              onChange={(products) => setDraft({ ...draft, products })}
            />
          )}
        </PlanningConditionPanel>
      )}
      {rackSelected && (
        <Text className={styles.muted} data-processing-environment="true">
          晾晒环境 · {indoors ? "室内" : "室外无雨"}
        </Text>
      )}
      <ResultToolbar
        count={sorted.length}
        sortControl={
          <SortCycle<RouteSort>
            label={group === "crop" ? "作物加工排序" : "畜产品加工排序"}
            value={sort}
            options={sortOptions}
            onChange={setSort}
          />
        }
        viewControl={
          <PlanningViewToggle
            id="processing-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((current) => !current)}
          />
        }
      />
      {!sorted.length ? (
        <>
          <EmptyState title={emptyTitle} description={emptyDescription} />
          {directReferences.length > 0 && (
            <View data-processing-reference="direct">
              <PlanningResults rows={directReferences} showToolbar={false} />
            </View>
          )}
        </>
      ) : (
        <PlanningResults
          rowCount={sorted.length}
          getRows={getVisibleRoutes}
          showToolbar={false}
          listTitle="加工路线"
          tableColumns={routeColumns}
          listMode={listMode}
        />
      )}
    </>
  );
}
export function ProcessingPage({
  group,
  loadPacked,
}: {
  group: ProcessingGroup;
  loadPacked: () => Promise<Profiles<ProcessingProfile>>;
}) {
  const { data, error, retry } = usePlanningData(loadPacked);
  const preferences = useMobilePreferences();
  return (
    <Page detail>
      <Heading title={pageTitles[group]} action={<PlanningSettingsButton />} />
      {error ? (
        <EmptyState
          title="加工资料加载失败"
          description={String(error)}
          retry={retry}
        />
      ) : data ? (
        <Routes
          group={group}
          data={
            data.profiles[
              preferences.selectedMods.length ? "modded" : "vanilla"
            ]
          }
          p={preferences}
        />
      ) : (
        <EmptyState
          title="正在读取加工路线"
          description="正在准备设备和工艺资料。"
        />
      )}
    </Page>
  );
}
