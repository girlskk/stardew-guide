import { Button, Text, View } from "@tarojs/components";
import { useMemo, useState } from "react";
import { create } from "../../../../../core/domains/animals/planning";
import type {
  FarmConditions,
  FarmSettings,
  LivestockFacts,
} from "../../../../../core/domains/animals/planning";
import {
  type AnimalPlans,
  selectLivestock,
} from "../../../../../core/domains/animals/planning-input";
import { useMobile, useMobilePreferences } from "../../../platform/state";
import { usePlanningData } from "../../../platform/planning-data";
import { createDeliveredLoader } from "../../../platform/delivered-data";
import {
  SearchField,
  formatGold,
} from "../../../features/planning/parameter-fields";
import {
  PlanningResults,
  PlanningViewToggle,
  type PlanningRow,
} from "../../../features/planning/results";
import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import {
  hasSourceFilter,
  FilterGroup,
  SourceFilterGroup,
} from "../../../ui/filter-group";
import {
  PlanningConditionRow,
  PlanningConditionTrigger,
  PlanningConditionPanel,
} from "../../../features/planning/condition-panel";
import { isPlanningWaySelected } from "../../../features/planning/processing-ways";
import { SortCycle } from "../../../ui/list-toolbar";
import {
  Choice,
  EmptyState,
  Heading,
  Notice,
  Page,
  openDetail,
} from "../../../ui/components";
import {
  decimal,
  NumberField,
  ResultCard,
  StatLine,
} from "../../../ui/planning-controls";
import styles from "../../../ui/mobile.module.scss";

const load = createDeliveredLoader<AnimalPlans>(
  "livestock-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/livestock-planning.packed.json").then(
          (m) => m.default,
        )
    : undefined,
);
const opts = (entries: readonly (readonly [string, string])[]) =>
  entries.map(([value, label]) => ({ value, label }));
const qualities = opts([
  ["0", "普通"],
  ["1", "银星"],
  ["2", "金星"],
  ["4", "铱星"],
]);
const tabs = [
  { value: "farm", label: "饲养收益" },
  { value: "products", label: "畜产品加工" },
  { value: "slime", label: "史莱姆屋" },
] as const;
type Task = (typeof tabs)[number]["value"];
const sortOptions = {
  farm: opts([
    ["daily", "日均净收益降序"],
    ["raw", "直卖净收益降序"],
    ["units", "周期产量降序"],
  ]),
  products: opts([
    ["gain", "加工增值降序"],
    ["gross", "成品售价降序"],
    ["raw", "原料直卖价降序"],
  ]),
  slime: opts([
    ["probability", "压蛋概率降序"],
    ["price", "蛋售价降序"],
  ]),
};
const tableTitles = {
  farm: "动物",
  products: "畜产品／品质",
  slime: "史莱姆蛋",
};
const tableColumns = {
  farm: [
    { key: "daily", label: "日均净收益" },
    { key: "net", label: "周期择优净收益" },
    { key: "raw", label: "周期直卖净收益" },
    { key: "units", label: "周期产量" },
    { key: "feed", label: "饲料成本" },
    { key: "interval", label: "产出间隔" },
    { key: "work", label: "设备占用" },
    { key: "route", label: "采用方式", wide: true },
  ],
  products: [
    { key: "route", label: "加工方式", wide: true },
    { key: "raw", label: "原料直卖价" },
    { key: "gross", label: "成品售价" },
    { key: "net", label: "扣辅料后的回款" },
    { key: "gain", label: "加工增值" },
    { key: "batch", label: "单批耗时" },
    { key: "work", label: "每份设备占用" },
  ],
  slime: [
    { key: "probability", label: "压蛋概率" },
    { key: "price", label: "蛋售价" },
    { key: "gain", label: "相对直卖增值" },
  ],
};
export default function FarmPage() {
  const state = usePlanningData(load);
  const preferences = useMobilePreferences();
  const facts = useMemo(
    () =>
      state.data ? selectLivestock(state.data, preferences.selectedMods) : null,
    [state.data, preferences.selectedMods],
  );
  return (
    <Page detail>
      <Heading title="动物饲养" action={<PlanningSettingsButton />} />
      {facts ? (
        <Scenario facts={facts} />
      ) : state.error ? (
        <EmptyState
          title="养殖资料未能读取"
          description={state.error}
          retry={state.retry}
        />
      ) : (
        <Notice>正在读取养殖资料…</Notice>
      )}
    </Page>
  );
}
const houses = opts([
  ["all", "全部建筑"],
  ["Coop", "鸡舍"],
  ["Barn", "畜棚"],
]);

function defaults(facts: LivestockFacts): FarmSettings {
  return {
    days: 28,
    friendship: 1000,
    hayDays: 28,
    quality: "expected",
    pigForageDaysPerSeason: facts.pigPlanning.defaultForageDaysPerSeason,
    truffles: facts.pigPlanning.defaultTrufflesPerForageDay,
    foragingLevel: 10,
    slimes: 20,
    water: 4,
  };
}

function Scenario({ facts }: { facts: LivestockFacts }) {
  const { preferences: p } = useMobile();
  const applied = useMemo(() => {
    let routeCount = 0;
    const routes = Object.fromEntries(
      Object.entries(facts.routes).map(([item, qualities]) => [
        item,
        Object.fromEntries(
          Object.entries(qualities).map(([quality, options]) => {
            const selected = options.filter((route) =>
              isPlanningWaySelected(route.machines, p.processingWaySelections),
            );
            routeCount += selected.length;
            return [quality, selected];
          }),
        ),
      ]),
    );
    return { model: create({ ...facts, routes }), routeCount };
  }, [facts, p.processingWaySelections]);
  const { model } = applied;
  const [tab, setTab] = useState<Task>("farm");
  const [search, setSearch] = useState("");
  const [house, setHouse] = useState("all");
  const [quality, setQuality] = useState("0");
  const [listMode, setListMode] = useState(false);
  const [sorts, setSorts] = useState<Record<Task, string>>({
    farm: "daily",
    products: "gain",
    slime: "probability",
  });
  const sort = sorts[tab];
  const [slimeDays, setSlimeDays] = useState(28);
  const [sourceFilters, setSourceFilters] = useState<Record<string, string[]>>(
    {},
  );
  const [parameters, setParameters] = useState(() => defaults(facts));
  const [draft, setDraft] = useState<{
    parameters: FarmSettings;
    house: string;
    slimeDays: number;
    hiddenSources: string[];
  } | null>(null);
  const draftFarm = draft && {
    ...draft.parameters,
    hayDays: Math.min(draft.parameters.days, draft.parameters.hayDays),
  };
  const has = (id: string) =>
    Object.values(p.professions).some(
      (v) => v.level5 === id || v.level10 === id,
    );
  const conditions: FarmConditions = {
    ...parameters,
    devices: Object.keys(facts.machines),
    hayPrice: p.assumptions.hayPrice,
    coal: p.assumptions.coalPrice,
    luck: p.assumptions.dailyLuck,
    cracker: p.goldenCracker,
    bearKnowledge: p.bearKnowledge,
    artifact: p.artifactBook,
    rancher: has("0"),
    tiller: has("1"),
    artisan: has("4"),
    coopmaster: has("2"),
    shepherd: has("3"),
    gatherer: has("13"),
    tapper: has("15"),
    botanist: has("16"),
    blacksmith: has("20"),
    gemologist: has("23"),
  };
  const farmInput = (
    key: Exclude<keyof FarmSettings, "quality" | "slimes" | "water">,
    label: string,
    max: number,
    min = 0,
    integer = true,
  ) =>
    draft &&
    draftFarm && (
      <NumberField
        label={label}
        value={draftFarm[key]}
        max={max}
        min={min}
        integer={integer}
        updateWhileTyping
        onChange={(n) =>
          setDraft(
            (current) =>
              current && {
                ...current,
                parameters: { ...current.parameters, [key]: n },
              },
          )
        }
      />
    );
  const title = (id: string) => facts.objects[id]?.name ?? id;
  const routeName = (ids: string[]) =>
    ids.length ? ids.map((id) => facts.machines[id]).join(" → ") : "直卖";
  const slime = tab === "slime" ? model.slime(conditions, slimeDays) : null;
  const sources = Array.from(
    new Set(
      (tab === "farm"
        ? facts.animals
        : tab === "products"
          ? facts.products
          : (slime?.eggs ?? [])
              .map(({ id }) => facts.objects[id])
              .filter((r) => r !== undefined)
      ).map((x) => x.contentPack),
    ),
  );
  const sourceOptions = sources.map((id) => ({
    value: id,
    label: id === "V" ? "原版" : id,
  }));
  const hiddenSources = hasSourceFilter(sources)
    ? (sourceFilters[tab] ?? [])
    : [];
  const scope = (pack: string, name: string) =>
    !hiddenSources.includes(pack) &&
    name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const showPig =
    draft &&
    facts.animals.some(
      (a) =>
        a.id === "Pig" &&
        (house === "all" || a.House === house) &&
        !draft.hiddenSources.includes(a.contentPack),
    );
  const summary = [
    tab === "products"
      ? houses.find((item) => item.value === house)?.label
      : `${tab === "farm" ? parameters.days : slimeDays} 天`,
    hiddenSources.length
      ? `来源 ${sources.filter((id) => !hiddenSources.includes(id)).length}/${sources.length}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const farmMetric =
    sort === "units" ? "units" : sort === "raw" ? "raw" : "daily";
  const productMetric =
    sort === "gross" ? "gross" : sort === "raw" ? "raw" : "gain";
  const farms =
    tab === "farm"
      ? facts.animals
          .filter(
            (a) =>
              (house === "all" || house === a.House) &&
              scope(a.contentPack, a.name),
          )
          .map((a) => ({ a, r: model.animal(a, conditions) }))
          .sort((a, b) => b.r[farmMetric] - a.r[farmMetric])
      : [];
  const products =
    tab === "products"
      ? model
          .productRows(Number(quality), house, conditions)
          .filter((r) =>
            scope(facts.objects[r.itemId]?.contentPack ?? "", title(r.itemId)),
          )
          .sort((a, b) => b[productMetric] - a[productMetric])
      : [];
  const eggs =
    slime?.eggs
      .filter((e) => scope(facts.objects[e.id]?.contentPack ?? "", title(e.id)))
      .sort((a, b) =>
        sort === "price" ? b.price - a.price : b.probability - a.probability,
      ) ?? [];
  const qualityName = (id: number | string) =>
    qualities.find((q) => q.value === String(id))?.label ?? "品质待核实";
  const rows: PlanningRow[] =
    tab === "farm"
      ? farms.map(({ a, r }) => {
          const metrics = {
            daily: formatGold(r.daily) + " g／只／日",
            net: formatGold(r.net) + " g／只／周期",
            raw: formatGold(r.raw) + " g／只／周期",
            units: decimal(r.units) + " 个／只／周期",
            feed: formatGold(r.feed) + " g／只／周期",
            interval: r.interval + " 天／次",
            work: decimal(r.work) + " 设备天／只／周期",
            route:
              r.equipmentStatus === "selected"
                ? r.equipmentGroups
                    .map((g) => routeName(g.machineIds))
                    .join("、")
                : "—",
          };
          return {
            id: a.id,
            title: a.name,
            subtitle:
              r.equipmentStatus === "selected"
                ? metrics.route
                : r.equipmentStatus === "no-output"
                  ? "周期预计产量为 0"
                  : "当前条件无适用产物",
            fields: [
              { label: "日均净收益", value: metrics.daily },
              { label: "周期择优净收益", value: metrics.net },
              { label: "周期直卖净收益", value: metrics.raw },
              { label: "周期产量", value: metrics.units },
            ],
            table: metrics,
            details: [
              { label: "饲料成本", value: metrics.feed },
              { label: "产出间隔", value: metrics.interval },
              {
                label: "产物概率",
                value: r.products
                  .map(
                    (v) =>
                      title(v.itemId) +
                      " " +
                      decimal(v.probability * 100) +
                      "%",
                  )
                  .join("、"),
              },
              ...(r.equipmentStatus === "selected"
                ? [
                    {
                      label: "各品质预计产物去向",
                      value: (
                        <View>
                          {r.choices
                            .filter((choice) => choice.quantity > 0)
                            .map((choice) => (
                              <StatLine
                                key={JSON.stringify([
                                  choice.id,
                                  choice.quality,
                                ])}
                                label={
                                  title(choice.itemId) +
                                  "（" +
                                  qualityName(choice.quality) +
                                  "）"
                                }
                                value={
                                  "预计 " +
                                  (choice.quantity < 0.0001
                                    ? "<0.0001"
                                    : decimal(choice.quantity, 4)) +
                                  " 个／只／周期 · " +
                                  (choice.route
                                    ? routeName(choice.route.machines) +
                                      "（" +
                                      choice.route.path +
                                      "）"
                                    : "直卖")
                                }
                              />
                            ))}
                        </View>
                      ),
                    },
                  ]
                : []),
              { label: "设备占用", value: metrics.work },
              {
                label: "成熟／购入价",
                value:
                  a.DaysToMature +
                  " 天 · " +
                  (a.buy === null
                    ? "没有直接报价"
                    : formatGold(a.buy) + " g／只"),
              },
              ...(a.id === "Pig"
                ? [
                    {
                      label: "本周期可觅食",
                      value:
                        decimal(model.pigPlanning(conditions).forageDays) +
                        " 天",
                    },
                  ]
                : []),
            ],
            actions: (
              <Button
                className={styles.linkButton}
                onClick={() => openDetail("animal", a.id)}
              >
                动物资料
              </Button>
            ),
          };
        })
      : tab === "products"
        ? products.map((r) => {
            const metrics = {
              route:
                routeName(r.route?.machines ?? []) +
                (r.preferred ? " · 当前择优" : ""),
              raw: formatGold(r.raw) + " g／份主料",
              gross: formatGold(r.gross) + " g／份主料",
              net: formatGold(r.net) + " g／份主料",
              gain: formatGold(r.gain) + " g／份主料",
              batch:
                r.batchMinutes === null
                  ? "不适用"
                  : decimal(r.batchMinutes) + " 游戏分钟",
              work: decimal(r.work) + " 设备天／份",
            };
            return {
              id: r.id,
              title: title(r.itemId) + "（" + qualityName(quality) + "）",
              subtitle: metrics.route,
              fields: [
                { label: "原料直卖价", value: metrics.raw },
                { label: "成品售价", value: metrics.gross },
                { label: "加工增值", value: metrics.gain },
              ],
              table: metrics,
              details: [
                { label: "扣辅料后的回款", value: metrics.net },
                {
                  label: "来源动物",
                  value: r.animalIds
                    .map(
                      (id) =>
                        facts.animals.find((a) => a.id === id)?.name ?? id,
                    )
                    .join("、"),
                },
                { label: "产出与步骤", value: r.route?.path ?? "直卖" },
                {
                  label: "投入",
                  value: r.inputs
                    .map((i) => title(i.itemId) + " × " + decimal(i.quantity))
                    .join("、"),
                },
                {
                  label: "单批耗时／每份设备占用",
                  value: metrics.batch + " · " + metrics.work,
                },
              ],
              actions: (
                <Button
                  className={styles.linkButton}
                  onClick={() => openDetail("animal-product", "(O)" + r.itemId)}
                >
                  畜产品资料
                </Button>
              ),
            };
          })
        : eggs.map((e) => {
            const metrics = {
              probability: decimal(e.probability * 100, 4) + "%",
              price: formatGold(e.price) + " g／蛋",
              gain: formatGold(e.gain) + " g／100 份史莱姆",
            };
            return {
              id: e.id,
              title: title(e.id),
              fields: [
                { label: "压蛋概率", value: metrics.probability },
                { label: "蛋售价", value: metrics.price },
                { label: "相对直卖增值", value: metrics.gain },
              ],
              table: metrics,
            };
          });
  return (
    <View>
      <SearchField
        label={
          tab === "farm"
            ? "搜索动物"
            : tab === "products"
              ? "搜索畜产品"
              : "搜索史莱姆蛋"
        }
        value={search}
        onChange={setSearch}
      />
      <Choice
        label="养殖任务"
        value={tab}
        options={tabs}
        onChange={(v) => {
          setTab(v);
          setSearch("");
        }}
      />
      {slime && (
        <View className={styles.card + " " + styles.padded}>
          <NumberField
            label="史莱姆数量"
            value={parameters.slimes}
            max={20}
            integer
            onChange={(slimes) =>
              setParameters((current) => ({ ...current, slimes }))
            }
          />
          <NumberField
            label="有水槽位数"
            value={parameters.water}
            max={4}
            integer
            onChange={(water) =>
              setParameters((current) => ({ ...current, water }))
            }
          />
        </View>
      )}
      <PlanningConditionRow>
        {tab === "farm" && (
          <Choice
            compact
            label="建筑"
            value={house}
            options={houses}
            onChange={setHouse}
          />
        )}
        {tab === "products" && (
          <Choice
            compact
            label="畜产品原料品质"
            value={quality}
            options={qualities}
            onChange={setQuality}
          />
        )}
        <PlanningConditionTrigger
          id="planning-condition-farm"
          label="其他筛选"
          summary={summary}
          open={draft !== null}
          onClick={() =>
            setDraft({ parameters, house, slimeDays, hiddenSources })
          }
        />
      </PlanningConditionRow>
      {draft && draftFarm && (
        <PlanningConditionPanel
          compact={tab !== "farm"}
          id="planning-condition-farm-panel"
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() =>
            setDraft({
              parameters: {
                ...defaults(facts),
                slimes: parameters.slimes,
                water: parameters.water,
              },
              house: "all",
              slimeDays: 28,
              hiddenSources: [],
            })
          }
          onApply={() => {
            if (tab === "farm") {
              setParameters(draftFarm);
            } else if (tab === "products") {
              setHouse(draft.house);
            } else {
              setSlimeDays(draft.slimeDays);
            }
            setSourceFilters({ ...sourceFilters, [tab]: draft.hiddenSources });
            setDraft(null);
          }}
        >
          {tab === "farm" && (
            <>
              {farmInput("days", "计算周期（天）", 112, 1)}
              {farmInput("friendship", "好感度", 1000)}
              {farmInput("hayDays", "喂干草（天）", draftFarm.days)}
              <FilterGroup
                single
                label="产物品质"
                selected={draftFarm.quality}
                options={[
                  { value: "expected", label: "期望品质" },
                  ...qualities,
                ]}
                onChange={(quality) =>
                  setDraft({
                    ...draft,
                    parameters: { ...draft.parameters, quality },
                  })
                }
              />
              <Text className={styles.body}>
                每只成熟动物，按正常收取、每天喂饱且满心情估算。干草{" "}
                {p.assumptions.hayPrice} g／份，平均每日运气{" "}
                {p.assumptions.dailyLuck}。
              </Text>
            </>
          )}
          {tab === "products" && (
            <FilterGroup
              single
              label="建筑"
              selected={draft.house}
              options={houses}
              onChange={(house) => setDraft({ ...draft, house })}
            />
          )}
          {tab === "slime" && (
            <NumberField
              label="史莱姆计算天数"
              min={1}
              max={112}
              integer
              updateWhileTyping
              value={draft.slimeDays}
              onChange={(slimeDays) => setDraft({ ...draft, slimeDays })}
            />
          )}
          <SourceFilterGroup
            label={
              tab === "slime" ? "史莱姆蛋来源（仅筛选蛋列表）" : "内容来源"
            }
            options={sourceOptions}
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
          {tab === "farm" && showPig && (
            <>
              <Text className={styles.settingLabel}>猪与松露</Text>
              {farmInput(
                "pigForageDaysPerSeason",
                "猪平均每季可觅食天数",
                28,
                0,
                false,
              )}
              {farmInput(
                "truffles",
                "每只猪每有效觅食日的松露",
                Number.MAX_SAFE_INTEGER,
                0,
                false,
              )}
              {!conditions.botanist &&
                farmInput("foragingLevel", "采集等级", 30)}
            </>
          )}
        </PlanningConditionPanel>
      )}
      {tab !== "slime" && applied.routeCount === 0 && (
        <Notice>当前仅直卖，饲养收益仍扣除饲料成本。</Notice>
      )}
      {slime && (
        <View className={styles.card + " " + styles.padded}>
          <ResultCard
            title={"每日 " + slime.balls + " 球"}
            summary={
              "周期直卖 " +
              formatGold(slime.periodTotals.raw) +
              " g · 压蛋 " +
              formatGold(slime.periodTotals.pressed) +
              " g · 含副产物 " +
              formatGold(slime.periodTotals.combined) +
              " g"
            }
          >
            <StatLine
              label="每日史莱姆／石化史莱姆"
              value={
                decimal(slime.slime) + "／" + decimal(slime.mineral) + " 份"
              }
            />
            <StatLine
              label="日均压蛋增值"
              value={formatGold(slime.gain) + " g／日"}
            />
            <StatLine
              label="压蛋占用"
              value={decimal(slime.work) + " 设备天／日"}
            />
          </ResultCard>
          <Notice>压蛋按长期均值折算，每批需攒足 100 份史莱姆。</Notice>
        </View>
      )}
      <PlanningResults
        key={tab}
        rows={rows}
        listTitle={tableTitles[tab]}
        tableColumns={tableColumns[tab]}
        listMode={listMode}
        sortControl={
          <SortCycle
            label={tabs.find((t) => t.value === tab)?.label + "结果排序"}
            value={sort}
            options={sortOptions[tab]}
            onChange={(v) => setSorts((old) => ({ ...old, [tab]: v }))}
          />
        }
        viewControl={
          <PlanningViewToggle
            id="livestock-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((v) => !v)}
          />
        }
        empty={
          tab === "slime"
            ? "没有符合当前搜索和来源的史莱姆蛋。"
            : "当前条件下没有匹配结果。"
        }
      />
      {slime && (
        <StatLine
          label="全部蛋的概率加权期望"
          value={
            formatGold(slime.eggValue) +
            " g／蛋 · 增值 " +
            formatGold(slime.eggGain) +
            " g／100 份"
          }
        />
      )}
    </View>
  );
}
