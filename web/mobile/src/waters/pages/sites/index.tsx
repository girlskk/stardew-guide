import { SortCycle } from "../../../ui/list-toolbar";
import { useCallback, useMemo, useState } from "react";
import { Text } from "@tarojs/components";
import { WaterFrame } from "../../frame";
import {
  projectWaterSites,
  siteConditions,
  type WaterProfile,
} from "../../../../../core/domains/fish/water-planning";
import {
  combinations,
  queryRange,
} from "../../../../../core/domains/fish/sites.mjs";
import type { Preferences } from "../../../platform/preferences";
import { catalogueContentPacks } from "../../../platform/catalogue-counts";
import {
  FieldSelect,
  SearchField,
  choiceOptions,
  formatGold,
  numberOptions,
  seasonOptions,
  type Option,
} from "../../../features/planning/parameter-fields";
import {
  PlanningResults,
  PlanningViewToggle,
} from "../../../features/planning/results";
import {
  PlanningConditionPanel,
  PlanningConditionRow,
  PlanningConditionTrigger,
} from "../../../features/planning/condition-panel";
import {
  hasSourceFilter,
  FilterGroup,
  SourceFilterGroup,
} from "../../../ui/filter-group";
import styles from "../../../ui/mobile.module.scss";

const clock = (hhmm: number) =>
  String(Math.floor(hhmm / 100) % 24).padStart(2, "0") +
  ":" +
  String(hhmm % 100).padStart(2, "0");
const timeLabel = (value: number) =>
  (value >= 2400 ? "次日" : "") + clock(value);
const times: Option[] = Array.from({ length: 41 }, (_, i) => {
  const h = Math.floor(i / 2) + 6;
  const v = h * 100 + (i % 2) * 30;
  return [String(v), timeLabel(v)];
});
const defaults = {
  day: "1",
  start: "600",
  end: "2600",
  level: "10",
  depth: "5",
  perfect: "0",
  rod: "iridium",
  bobbers: "0",
};
const panelId = "planning-condition-sites";
const siteColumns = [
  { key: "raw", label: "直卖期望" },
  { key: "smoked", label: "全熏扣煤期望", singleLine: true },
  { key: "best", label: "择优期望" },
  { key: "weather", label: "天气" },
  { key: "depth", label: "水深" },
  { key: "coverage", label: "覆盖鱼种" },
] as const;
const expectedGold = (value: number | null) =>
  value === null ? "—" : formatGold(value) + " g/条";

function Sites({ p, data }: { p: Preferences; data: WaterProfile }) {
  const [listMode, setListMode] = useState(false);
  const [season, setSeason] = useState("all");
  const [weather, setWeather] = useState("all");
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("best");
  const [source, setSource] = useState("all");
  const [draft, setDraft] = useState<{
    query: typeof defaults;
    source: string;
  } | null>(null);
  const { selectedMods, professions, rivera, assumptions, fishingEvents } = p;
  const conditions = useMemo(
    () =>
      siteConditions({
        selectedMods,
        professions,
        rivera,
        assumptions,
        fishingEvents,
      }),
    [selectedMods, professions, rivera, assumptions, fishingEvents],
  );
  const projection = useMemo(() => {
    const { fish, sites } = projectWaterSites(data, selectedMods);
    return { fish, sites, visible: new Set(fish.keys()) };
  }, [data, selectedMods]);
  const sources = useMemo(() => {
    const owners = new Set(projection.sites.map((site) => site.contentPack));
    return ["V", ...selectedMods]
      .filter((id) => owners.has(id))
      .map((id): Option => [
        id,
        catalogueContentPacks.find((pack) => pack.id === id)?.label ?? id,
      ]);
  }, [projection.sites, selectedMods]);
  const sourceOption = sources.find(([id]) => id === source);
  const activeSource = hasSourceFilter(sources.map(([id]) => id))
    ? (sourceOption?.[0] ?? "all")
    : "all";
  const calculated = useMemo(() => {
    const { fish, sites, visible } = projection;
    const scenario = {
      ...conditions,
      season,
      weather,
      day: +query.day,
      start: +query.start,
      end: +query.end,
      level: +query.level,
      depth: query.depth === "all" ? ("all" as const) : +query.depth,
      perfect: +query.perfect,
      bobbers: +query.bobbers,
    };
    return sites.flatMap((site) =>
      combinations(site, scenario).flatMap((s) => {
        const { value, listed, coverageCount } = queryRange(
          site,
          s,
          fish,
          visible,
        );
        if (!listed.length) {
          return [];
        }
        const skipped = value.intervals
          .filter((i) => i.raw === null)
          .map((i) => clock(i.time) + "–" + clock(i.timeEnd));
        const notes = Array.from(
          new Set(value.excluded.flatMap((v) => v.entry.issues)),
        );
        return [
          {
            id: JSON.stringify([site.id, s.season, s.weather, s.depth]),
            scenarioKey: JSON.stringify([site.id, s.weather, s.depth]),
            site,
            scenario: s,
            listed,
            searchText: [site.name, ...listed.flatMap((f) => [f.name, f.en])]
              .join(" ")
              .toLowerCase(),
            skipped,
            notes,
            coverageCount,
            raw: value.raw,
            smoked: value.smoked,
            best: value.best,
          },
        ];
      }),
    );
  }, [projection, conditions, query, season, weather]);
  const metric = sort === "raw" ? "raw" : sort === "smoked" ? "smoked" : "best";
  const ordered = useMemo(
    () =>
      [...calculated].sort(
        (a, b) => (b[metric] ?? -Infinity) - (a[metric] ?? -Infinity),
      ),
    [calculated, metric],
  );
  const needle = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      ordered.filter(
        (r) =>
          (activeSource === "all" || r.site.contentPack === activeSource) &&
          r.searchText.includes(needle),
      ),
    [ordered, activeSource, needle],
  );
  const scenarioCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.scenarioKey, (counts.get(row.scenarioKey) ?? 0) + 1);
    }
    return counts;
  }, [rows]);
  const getRows = useCallback(
    (limit: number) =>
      rows.slice(0, limit).map((r) => ({
        id: r.id,
        title: r.site.name,
        tableTitleSuffix:
          (scenarioCounts.get(r.scenarioKey) ?? 0) > 1 ? (
            <Text className={styles.muted}>
              {seasonOptions.find(([id]) => id === r.scenario.season)?.[1]}
            </Text>
          ) : null,
        subtitle: [
          seasonOptions.find((o) => o[0] === r.scenario.season)?.[1],
          r.scenario.weather === "rain" ? "雨天" : "非雨天",
          ...(query.depth === "all" ? [r.scenario.depth + " 格水深"] : []),
        ].join(" · "),
        table: {
          raw: expectedGold(r.raw),
          smoked: expectedGold(r.smoked),
          best: expectedGold(r.best),
          weather: r.scenario.weather === "rain" ? "雨天" : "非雨天",
          depth: r.scenario.depth + " 格",
          coverage: r.coverageCount + "／" + r.listed.length,
        },
        fields: [
          { label: "直卖期望", value: formatGold(r.raw) + " g/条" },
          {
            label: "全熏扣煤期望",
            value: formatGold(r.smoked) + " g/条",
            singleLine: true,
          },
          { label: "择优期望", value: formatGold(r.best) + " g/条" },
        ],
        details: [
          {
            label: "时段／水深",
            value:
              timeLabel(r.scenario.start) +
              "–" +
              timeLabel(r.scenario.end) +
              " · " +
              r.scenario.depth +
              " 格",
          },
          {
            label: "覆盖鱼种",
            value: r.coverageCount + " / " + r.listed.length,
          },
          { label: "当季鱼种", value: r.listed.map((f) => f.name).join("、") },
          {
            label: "来源",
            value: r.site.contentPack === "V" ? "原版" : r.site.contentPack,
          },
          ...(r.skipped.length
            ? [{ label: "未覆盖时段", value: r.skipped.join("、") }]
            : []),
          ...(r.notes.length
            ? [{ label: "模型范围", value: r.notes.join("；") }]
            : []),
        ],
      })),
    [rows, query.depth, scenarioCounts],
  );
  const invalidTime = draft !== null && +draft.query.start >= +draft.query.end;
  const summary = [
    "第" + query.day + "日",
    timeLabel(+query.start) + "–" + timeLabel(+query.end),
    query.depth === "all" ? "全部水深" : "水深" + query.depth + "格",
    sourceOption?.[1],
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <SearchField value={search} onChange={setSearch} label="搜索钓点或鱼名" />
      <PlanningConditionRow>
        <FieldSelect
          compact
          label="季节"
          value={season}
          onChange={setSeason}
          options={seasonOptions}
        />
        <FieldSelect
          compact
          label="天气"
          value={weather}
          onChange={setWeather}
          options={[
            ["all", "全部天气"],
            ["dry", "非雨天"],
            ["rain", "雨天"],
          ]}
        />
      </PlanningConditionRow>
      <PlanningConditionTrigger
        id={panelId}
        label="其他筛选"
        summary={summary}
        open={!!draft}
        onClick={() => setDraft({ query, source: activeSource })}
      />
      {draft && (
        <PlanningConditionPanel
          id={panelId + "-panel"}
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() => setDraft({ query: defaults, source: "all" })}
          applyDisabled={invalidTime}
          onApply={() => {
            if (invalidTime) {
              return;
            }
            setQuery(draft.query);
            setSource(draft.source);
            setDraft(null);
          }}
        >
          <FishingFields
            query={draft.query}
            onChange={(value) => setDraft({ ...draft, query: value })}
            invalidTime={invalidTime}
          />
          <SourceFilterGroup
            single
            label="钓点来源"
            selected={draft.source}
            onChange={(value) => setDraft({ ...draft, source: value })}
            options={choiceOptions([["all", "全部来源"], ...sources])}
          />
          <Text>
            平均每日运气 {p.assumptions.dailyLuck}，每个煤{" "}
            {p.assumptions.coalPrice} g。
          </Text>
        </PlanningConditionPanel>
      )}
      <PlanningResults
        listMode={listMode}
        listTitle="钓点／场景"
        tableColumns={siteColumns}
        viewControl={
          <PlanningViewToggle
            id="waters-sites-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((v) => !v)}
          />
        }
        sortControl={
          <SortCycle
            label="按期望降序"
            value={sort}
            onChange={setSort}
            options={[
              { value: "best", label: "直卖或熏鱼择优降序" },
              { value: "raw", label: "直卖降序" },
              { value: "smoked", label: "全部熏鱼扣煤降序" },
            ]}
          />
        }
        rowCount={rows.length}
        getRows={getRows}
        empty="当前条件下没有匹配的钓点。"
      />
    </>
  );
}
function FishingFields({
  query,
  onChange,
  invalidTime,
}: {
  query: typeof defaults;
  onChange: (value: typeof defaults) => void;
  invalidTime: boolean;
}) {
  function select(key: keyof typeof defaults, value: string) {
    const next = { ...query, [key]: value };
    if (next.rod === "iridium" && next.bobbers === "2") {
      next.bobbers = "1";
    }
    onChange(next);
  }
  const control = (
    key: keyof typeof defaults,
    label: string,
    options: readonly Option[],
  ) => (
    <FieldSelect
      label={label}
      value={query[key]}
      options={options}
      onChange={(value) => select(key, value)}
    />
  );
  return (
    <>
      {control("day", "每季第几日", numberOptions(1, 28))}
      {control("start", "开始时间", times.slice(0, -1))}
      {control("end", "结束时间", times.slice(1))}
      {invalidTime && <Text>结束时间必须晚于开始时间。</Text>}
      {control("depth", "水深（格）", [
        ["all", "全部水深"],
        ...numberOptions(0, 5),
      ])}
      {control("level", "钓鱼等级（含加成）", numberOptions(0, 30))}
      <FilterGroup
        single
        label="鱼竿"
        options={[
          { value: "iridium", label: "铱金鱼竿" },
          { value: "advanced", label: "高级铱金鱼竿" },
        ]}
        selected={query.rod}
        onChange={(value) => select("rod", value)}
      />
      {control(
        "bobbers",
        "品质浮标（个）",
        numberOptions(0, query.rod === "advanced" ? 2 : 1),
      )}
      {control("perfect", "完美捕获率（%）", numberOptions(0, 100))}
    </>
  );
}

export default function FishingSiteYieldPage() {
  return (
    <WaterFrame
      title="钓点收益"
      subtitle="估算所选时段每条常规鱼获的均价，按各时段分钟数加权。"
    >
      {(data, p) => <Sites data={data} p={p} />}
    </WaterFrame>
  );
}
