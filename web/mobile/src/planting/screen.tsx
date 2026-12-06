import { useCallback, useMemo, useState } from "react";
import { Text, View } from "@tarojs/components";
import {
  seasons,
  type Payload,
  type Place,
  type RowValue,
  type Scene,
  type Season,
  type HarvestType,
} from "../../../core/domains/crops/planning-contracts";
import {
  calendarFilterChoices,
  filterPlantingRows,
  plantingChoices,
  plantingFilterChoices,
  plantingRows,
  sortPlantingRows,
  seasonAfter,
  seasonLabel,
  seasonNames,
  type PlantingScenario,
  type PlantingSort,
  type Conditions,
} from "../../../core/domains/crops/planting-planning";
import { skills } from "../../../core/domains/professions/catalogue";
import { SearchField, formatGold } from "../features/planning/parameter-fields";
import {
  PlanningResults,
  PlanningViewToggle,
} from "../features/planning/results";
import { PlanningSettingsButton } from "../features/planning/settings-button";
import {
  PlanningConditionPanel,
  PlanningConditionRow,
  PlanningConditionTrigger,
} from "../features/planning/condition-panel";
import { useMobilePreferences } from "../platform/state";
import { Choice, EmptyState, Heading, Page } from "../ui/components";
import { SortCycle } from "../ui/list-toolbar";
import { SeasonTags } from "../ui/season-tags";
import { SourceBadge } from "../ui/source-badge";
import styles from "../ui/mobile.module.scss";
import { selectedPlantingDevices, usePlantingPlanning } from "./data";
import {
  calendarResultFields,
  plantingTableColumns,
  plantingTableFields,
  searchPlantingRows,
} from "./results";
import {
  allPlantingFilters,
  PlantingFilterPanel,
  filterOptions,
  type PlantingFilters,
} from "./filters";
import { cultivationTypeLabels } from "../features/planning/crop-classification";
import {
  hasSourceFilter,
  FilterGroup,
  SourceFilterGroup,
} from "../ui/filter-group";
import layout from "./planting.module.scss";

type Task = "calendar" | Scene;
const tasks = {
  calendar: {
    title: "种植规划",
    search: "搜索作物、种苗或路线",
    anchor: "作物",
    rank: "加工增值",
  },
  woody: {
    title: "果树与灌木",
    search: "搜索植株、果实或树苗",
    anchor: "名称",
    rank: "直卖利润／年",
  },
  transition: {
    title: "换季保肥",
    search: "搜索保肥作物或种苗",
    anchor: "保肥作物",
    rank: "加工增值",
  },
  honey: {
    title: "蜂房花蜜",
    search: "搜索蜜源花卉或蜂蜜",
    anchor: "蜜源花卉",
    rank: "蜂房日均收益",
  },
  aging: {
    title: "木桶陈酿",
    search: "搜索原料或陈酿路线",
    anchor: "原料与路线",
    rank: "每木桶日增益",
  },
} as const;
const seasonsList = seasons.map((value) => ({
  value,
  label: seasonNames[value] + "季",
}));
const allSeasons = [
  ...seasonsList,
  { value: "all", label: "全部季节" },
] as const;
const transitions = [
  ...seasons.map((value) => ({
    value,
    label: seasonNames[value] + " → " + seasonNames[seasonAfter(value, 1)],
  })),
  { value: "all", label: "全部换季" },
] as const;
const topicLabels = {
  transition: "换季",
  honey: "蜜源花季",
  aging: "原料适生季",
} as const;
type TopicDraft = {
  season: Season | "all";
  packs: PlantingFilters["packs"];
  woodyKind: string;
  harvestType: HarvestType | "all";
};
const locations = [
  { value: "outdoor", label: "室外" },
  { value: "greenhouse", label: "温室" },
  { value: "gingerIsland", label: "姜岛" },
] as const;
const dates = Array.from({ length: 28 }, (_, i) => ({
  value: String(i + 1),
  label: i + 1 + " 日",
}));
function fieldValue(f: RowValue, inTable = false) {
  if ("seasons" in f) {
    return {
      label: f.label,
      value: (
        <SeasonTags compact seasons={f.seasons} label={f.label + "标签"} />
      ),
    };
  }
  if ("text" in f) {
    return { label: f.label, value: f.text };
  }
  if ("dailyG" in f) {
    return {
      label: f.label,
      value:
        f.amountG === null || f.dailyG === null ? (
          "—"
        ) : (
          <View className={inTable ? layout.profitStack : ""}>
            <Text className={layout.profitPart}>
              {formatGold(f.amountG)}
              {inTable ? "g/年" : f.unit}
            </Text>
            <Text className={layout.profitPart}>
              （{formatGold(f.dailyG)}
              {inTable ? "g/日" : " g／日"}）
            </Text>
          </View>
        ),
    };
  }
  const value = formatGold(f.amountG);
  return { label: f.label, value: f.amountG === null ? value : value + f.unit };
}
export function PlantingPage({ task }: { task: Task }) {
  const { data, error, retry } = usePlantingPlanning();
  return (
    <Page detail>
      <Heading title={tasks[task].title} action={<PlanningSettingsButton />} />
      {data ? (
        <Planner task={task} payload={data} />
      ) : (
        <EmptyState
          title={error ? "资料暂时无法加载" : "正在加载种植规划"}
          description={error ?? "正在读取作物和生产条件。"}
          {...(error ? { retry } : {})}
        />
      )}
    </Page>
  );
}
function Planner({ task, payload }: { task: Task; payload: Payload }) {
  const preferences = useMobilePreferences();
  const profile =
    payload.profiles[preferences.selectedMods.length ? "modded" : "vanilla"];
  const {
    selectedMods,
    professions,
    bearKnowledge,
    plantingSettings,
    artisanEvents: { susan },
    assumptions: { coalPrice },
  } = preferences;
  const conditions = useMemo<Conditions>(
    () => ({
      mods: selectedMods,
      professions,
      bear: bearKnowledge,
      susan: selectedMods.includes("SVE") && susan,
      soil: plantingSettings,
      coal: coalPrice,
    }),
    [
      selectedMods,
      professions,
      bearKnowledge,
      plantingSettings,
      susan,
      coalPrice,
    ],
  );
  const devices = useMemo(
    () => [
      "raw",
      ...selectedPlantingDevices(
        plantingChoices(payload, conditions),
        preferences.processingWaySelections,
      ),
    ],
    [payload, conditions, preferences.processingWaySelections],
  );
  const hasProcessing = devices.length > 1;
  const columns = useMemo(
    () => plantingTableColumns(task, hasProcessing),
    [task, hasProcessing],
  );
  const calendar = task === "calendar";
  const [search, setSearch] = useState("");
  const [place, setPlace] = useState<Place>("outdoor");
  const [season, setSeason] = useState<Season | "all">(
    task === "aging" || task === "woody" ? "all" : "spring",
  );
  const [start, setStart] = useState<Season>("spring");
  const [day, setDay] = useState("1");
  const [deadline, setDeadline] = useState<Season | null>(null);
  const end = deadline ?? seasonAfter(start, 1);
  const [woodyKind, setWoodyKind] = useState("all");
  const [harvestType, setHarvestType] = useState<HarvestType | "all">("all");
  const [filters, setFilters] = useState(allPlantingFilters);
  const [draft, setDraft] = useState<TopicDraft | null>(null);
  const closePanel = useCallback(() => setDraft(null), []);
  const [sort, setSort] = useState<PlantingSort>("rank");
  const [listMode, setListMode] = useState(false);
  const { kinds, types } = filters;

  const topic = useMemo(() => {
    if (task === "calendar") {
      return null;
    }
    return task === "woody"
      ? ({ scene: task, place } as const)
      : ({ scene: task } as const);
  }, [task, place]);
  const query = useMemo<PlantingScenario>(
    () =>
      topic
        ? { ...topic, date: null, season, devices }
        : {
            devices,
            date: { season: start, day: Number(day), endSeason: end, place },
          },
    [topic, devices, start, day, end, place, season],
  );
  // 更窄的季节范围没有匹配结果时，仍保留当前主题的来源选项。
  const allSeasonRows = useMemo(() => {
    if (!topic || (!selectedMods.length && topic.scene !== "aging")) {
      return null;
    }
    return plantingRows(payload, conditions, {
      ...topic,
      season: "all",
      date: null,
      devices,
    });
  }, [topic, selectedMods, payload, conditions, devices]);
  const topicChoices = useMemo(
    () =>
      allSeasonRows
        ? plantingFilterChoices(
            allSeasonRows.map((row) => row.plant),
            selectedMods,
          )
        : null,
    [allSeasonRows, selectedMods],
  );
  const calendarChoices = useMemo(
    () =>
      calendar
        ? calendarFilterChoices(payload, preferences.selectedMods)
        : null,
    [calendar, payload, preferences.selectedMods],
  );
  const sources = calendarChoices?.sources ?? topicChoices?.sources ?? ["V"];
  const showSourceFilter = hasSourceFilter(sources);
  const packs = showSourceFilter ? filters.packs : null;
  const calculated = useMemo(() => {
    if (query.season === "all" && allSeasonRows) {
      return allSeasonRows;
    }
    return plantingRows(payload, conditions, query);
  }, [payload, conditions, query, allSeasonRows]);
  const ordered = useMemo(
    () => sortPlantingRows(calculated, sort),
    [calculated, sort],
  );
  const rows = useMemo(
    () =>
      searchPlantingRows(
        filterPlantingRows(ordered, {
          harvestType,
          packs,
          types,
          kinds:
            task === "woody"
              ? woodyKind === "all"
                ? null
                : [woodyKind]
              : kinds,
        }),
        search,
        calendar,
      ),
    [
      ordered,
      search,
      calendar,
      packs,
      types,
      task,
      woodyKind,
      kinds,
      harvestType,
    ],
  );
  const includeUnavailable = Boolean(search.trim());
  const shown = useMemo(() => {
    if (!calendar) {
      return rows;
    }
    const ready = rows.filter((row) => row.status === "ready");
    return includeUnavailable
      ? ready.concat(rows.filter((row) => row.status !== "ready"))
      : ready;
  }, [calendar, rows, includeUnavailable]);
  const getRows = useCallback(
    (limit: number) =>
      shown.slice(0, limit).map((r) => {
        const plant = r.plant;
        const identity = {
          id: r.id,
          title: r.name,
        };
        const titleSuffix = plant.pack !== "V" && (
          <SourceBadge packId={plant.pack} />
        );
        const fields = calendar ? calendarResultFields(r) : r.primary;
        if (listMode) {
          return {
            ...identity,
            tableTitleSuffix: titleSuffix,
            fields: [],
            table: Object.fromEntries(
              plantingTableFields(task, r, fields, columns).map((field) => [
                field.key,
                fieldValue(field, true).value,
              ]),
            ),
          };
        }
        const subtitle =
          task === "aging"
            ? (profile.aging[r.id] ?? payload.profiles.vanilla.aging[r.id])
                ?.path
            : task === "woody"
              ? cultivationTypeLabels[plant.kind]
              : task === "honey"
                ? profile.honey[plant.id]?.honeyName
                : calendar && r.status !== "ready"
                  ? r.status === "excluded"
                    ? "本期无法收获"
                    : "暂无法按日期推算"
                  : undefined;
        return {
          ...identity,
          ...(subtitle && { subtitle }),
          titleSuffix,
          fields:
            task === "aging"
              ? fields.map((field) => ({
                  ...fieldValue(field),
                  singleLine: true,
                }))
              : fields.map((field) => fieldValue(field)),
          details: r.details.map((field) => fieldValue(field)),
        };
      }),
    [shown, task, profile, payload, calendar, listMode, columns],
  );
  const activeFarming = skills.find((s) => s.id === "farming");
  const farming = preferences.professions.farming;
  const branch = activeFarming?.branches.find((b) => b.id === farming.level5);
  const occupation =
    branch?.children.find(([id]) => id === farming.level10)?.[1] ??
    branch?.name ??
    "未选耕种职业";
  const activeConditions = [
    calendar || branch ? occupation : "",
    conditions.bear ? "熊的知识" : "",
    conditions.susan ? "苏珊奖励" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const cropSoil = profile.fertilizers.find(
    (f) => f.id === conditions.soil.fertilizerId,
  )?.name;
  const sortOptions: { value: PlantingSort; label: string }[] = [
    { value: "rank", label: tasks[task].rank },
  ];
  if (calendar || task === "transition") {
    sortOptions.push(
      { value: "sale", label: "售价" },
      { value: "daily", label: "日均收益" },
    );
  } else if (task === "aging") {
    sortOptions.push(
      { value: "days", label: "占桶天数从少到多" },
      { value: "cask-gain", label: "每桶完成增值" },
    );
  } else if (task === "woody") {
    sortOptions.push(
      { value: "processed", label: "加工增值／年" },
      { value: "sale", label: "售价" },
    );
  } else {
    sortOptions.push({ value: "name", label: "名称" });
  }
  const hasPanel =
    task === "woody" ||
    task === "transition" ||
    (task === "honey" && showSourceFilter);
  const triggerId = "planning-condition-" + task;
  const restricted =
    Number(task === "woody" && season !== "all") +
    Number(woodyKind !== "all") +
    Number(harvestType !== "all") +
    Number(packs !== null);
  return (
    <>
      <SearchField
        label={tasks[task].search}
        value={search}
        onChange={setSearch}
      />
      {calendarChoices && (
        <>
          <View className={layout.dates}>
            <View className={layout.dateRow}>
              <Text className={layout.label}>播种日期</Text>
              <Choice
                label="播种季节"
                value={start}
                options={seasonsList}
                onChange={setStart}
              />
              <Choice
                label="播种日"
                value={day}
                options={dates}
                onChange={setDay}
              />
            </View>
            <View className={layout.dateRow + " " + layout.deadlineRow}>
              <Text className={layout.label}>收获截止</Text>
              <Choice
                label="截止季节"
                value={end}
                options={seasons.map((_, i) => ({
                  value: seasonAfter(start, i),
                  label: seasonLabel(start, i) + " 28 日",
                }))}
                onChange={setDeadline}
              />
            </View>
          </View>
          <View className={layout.filterActions}>
            <Choice
              label="种植地点"
              value={place}
              options={locations}
              onChange={(location) => {
                setPlace(location);
                setSort("rank");
              }}
            />
            <PlantingFilterPanel
              task="calendar"
              choices={calendarChoices}
              value={{ ...filters, packs }}
              onApply={setFilters}
            />
          </View>
        </>
      )}
      {task !== "calendar" && (
        <>
          <PlanningConditionRow>
            {task === "woody" ? (
              <Choice
                compact
                label="种植地点"
                value={place}
                options={locations}
                onChange={setPlace}
              />
            ) : (
              <Choice
                compact
                label={topicLabels[task]}
                value={season}
                options={task === "transition" ? transitions : allSeasons}
                onChange={setSeason}
              />
            )}
            {task === "aging" && topicChoices && (
              <PlantingFilterPanel
                task="aging"
                choices={topicChoices}
                value={{ ...filters, packs }}
                onApply={setFilters}
              />
            )}
            {hasPanel && (
              <PlanningConditionTrigger
                id={triggerId}
                label="其他筛选"
                summary={restricted ? `已筛 ${restricted} 组` : "全部"}
                open={draft !== null}
                onClick={() =>
                  setDraft({ season, packs, woodyKind, harvestType })
                }
              />
            )}
          </PlanningConditionRow>
          {hasPanel && draft && (
            <PlanningConditionPanel
              compact
              id={triggerId + "-panel"}
              title="其他筛选"
              onCancel={closePanel}
              onReset={() =>
                setDraft({
                  season: "all",
                  packs: null,
                  woodyKind: "all",
                  harvestType: "all",
                })
              }
              onApply={() => {
                if (task === "woody") {
                  setSeason(draft.season);
                  setWoodyKind(draft.woodyKind);
                }
                if (task === "transition") {
                  setHarvestType(draft.harvestType);
                }
                setFilters({ ...filters, packs: draft.packs });
                closePanel();
              }}
            >
              {task === "woody" && (
                <>
                  <FilterGroup
                    single
                    id="woody-filter-kind"
                    label="植株类型"
                    options={[
                      { value: "all", label: "全部植株" },
                      ...filterOptions(["fruit-tree", "bush"]),
                    ]}
                    selected={draft.woodyKind}
                    onChange={(woodyKind) => setDraft({ ...draft, woodyKind })}
                  />
                  <FilterGroup
                    single
                    id="woody-filter-season"
                    label="产季"
                    options={
                      [
                        { value: "all", label: "全部季节" },
                        ...seasonsList,
                      ] as const
                    }
                    selected={draft.season}
                    onChange={(season) => setDraft({ ...draft, season })}
                  />
                </>
              )}
              {task === "transition" && (
                <FilterGroup
                  single
                  id="transition-filter-harvest"
                  label="收获类型"
                  options={
                    [
                      { value: "all", label: "全部" },
                      { value: "single", label: "单收" },
                      { value: "repeat", label: "复收" },
                    ] as const
                  }
                  selected={draft.harvestType}
                  onChange={(harvestType) =>
                    setDraft({ ...draft, harvestType })
                  }
                />
              )}
              <SourceFilterGroup
                id={task + "-filter-packs"}
                label="来源"
                options={filterOptions(sources)}
                selected={draft.packs}
                onChange={(packs) => setDraft({ ...draft, packs })}
              />
            </PlanningConditionPanel>
          )}
        </>
      )}
      {(activeConditions || task === "woody") && (
        <View className={layout.summary}>
          {task === "woody" && (
            <Text className={styles.muted}>
              成熟植株按全年 112 天折算日均。
              {!hasProcessing ? "未选加工方式。" : ""}
            </Text>
          )}
          {activeConditions && (
            <Text className={styles.muted}>{activeConditions}</Text>
          )}
          {calendar && (
            <Text className={styles.muted}>
              {cropSoil} · {conditions.soil.paddyWatered ? "临水" : "不临水"}
            </Text>
          )}
        </View>
      )}
      <PlanningResults
        key={calendar || task === "woody" ? place : task}
        sortControl={
          <SortCycle
            label="结果排序"
            value={sort}
            options={sortOptions}
            onChange={setSort}
          />
        }
        listMode={listMode}
        listTitle={tasks[task].anchor}
        tableColumns={columns}
        viewControl={
          <PlanningViewToggle
            id={
              calendar
                ? "planting-result-view-toggle"
                : "planting-" + task + "-view-toggle"
            }
            listMode={listMode}
            onToggle={() => setListMode((v) => !v)}
          />
        }
        rowCount={shown.length}
        getRows={getRows}
        empty={
          calendar
            ? "可调整播种日期、截止季节或地点，也可搜索特定作物查看原因。"
            : task === "aging"
              ? "当前原料、季节或来源下没有匹配的陈酿路线。"
              : task === "transition"
                ? "这次换季没有符合当前搜索和来源条件的作物。"
                : task === "honey"
                  ? "当前花季和来源下没有匹配的蜜源。可切换花季或清除搜索。"
                  : "当前地点和筛选条件下没有匹配的植株。"
        }
      />
    </>
  );
}
