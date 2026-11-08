import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, usePageScroll, useRouter } from "@tarojs/taro";
import { useMemo, useRef, useState } from "react";
import {
  isPlantViewKind,
  queryPlants,
  type PlantListEntry,
} from "../../../../../core/domains/plants/catalogue";
import type {
  PlantQuery,
  PlantViewKind,
} from "../../../../../core/domains/plants/contracts";
import { loadPlantsData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import {
  GrowthEffectTags,
  PlantingSettingsControl,
} from "../../../features/crops/growth";
import { seasonLabel, seasons } from "../../../features/crops/labels";
import {
  entryGrowthText,
  openPlantEntry,
  plantLabels,
} from "../../../features/plants/presentation";
import styles from "../../../ui/mobile.module.scss";
import cropStyles from "../../../ui/crops.module.scss";
const sessions: Record<
  PlantViewKind,
  { scrollTop: number; expanded: boolean; plantingExpanded: boolean }
> = {
  flower: { scrollTop: 0, expanded: false, plantingExpanded: false },
  tree: { scrollTop: 0, expanded: false, plantingExpanded: false },
  bush: { scrollTop: 0, expanded: false, plantingExpanded: false },
};
const sortOptions: readonly { value: PlantQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
  { value: "growth-asc", label: "生长时间从短到长" },
];
function PlantRow({
  entry,
  label,
  pinned,
  onPin,
}: {
  entry: PlantListEntry;
  label: string;
  pinned: boolean;
  onPin: () => void;
}) {
  return (
    <CatalogueCard
      data-plant-id={entry.id}
      name={entry.name}
      english={entry.en}
      icon={entry.icon}
      packId={entry.contentPack}
      detailLabel={`查看${entry.name}${label}详情`}
      onOpen={() => openPlantEntry(entry)}
      pin={{ pinned, onPin }}
      tags={
        entry.seasons.length > 0 && (
          <Text className={styles.tag}>
            {entry.seasons.map(seasonLabel).join(" · ")}
          </Text>
        )
      }
      metric={
        <View>
          {entry.qualityPriceRange ? (
            <CataloguePrice range={entry.qualityPriceRange} />
          ) : (
            <Text className={styles.price}>尚未核实</Text>
          )}
          {entry.priceKind === "produce" && (
            <Text className={cropStyles.priceCaption}>产物单价参考</Text>
          )}
        </View>
      }
      footer={
        entry.growth.kind === "annual" ? (
          <View className={cropStyles.growthLine}>
            <Text>{entryGrowthText(entry)}</Text>
            <GrowthEffectTags effects={entry.growth.summary.effects} inline />
          </View>
        ) : (
          <Text>{entryGrowthText(entry)}</Text>
        )
      }
    />
  );
}
export default function PlantsListPage() {
  const router = useRouter(),
    kind = isPlantViewKind(router.params.kind) ? router.params.kind : null;
  const {
    plantsProfile,
    plantsLoading,
    plantsError,
    ensurePlants,
    retryPlants,
    preferences,
    updatePlantQuery,
    togglePin,
    storageError,
  } = useMobile();
  const session = kind ? sessions[kind] : null;
  const [expanded, setExpanded] = useState(session?.expanded ?? false),
    [plantingExpanded, setPlantingExpanded] = useState(
      session?.plantingExpanded ?? false,
    ),
    scroll = useRef(session?.scrollTop ?? 0);
  usePageScroll((event) => {
    if (kind) {
      scroll.current = event.scrollTop;
      sessions[kind].scrollTop = event.scrollTop;
    }
  });
  useDidShow(() => {
    if (kind) {
      ensurePlants(loadPlantsData);
      if (scroll.current > 0)
        void Taro.pageScrollTo({ scrollTop: scroll.current, duration: 0 });
    }
  });
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      plantingSettings: preferences.plantingSettings,
      bearKnowledge: preferences.bearKnowledge,
    }),
    [
      preferences.professions,
      preferences.plantingSettings,
      preferences.bearKnowledge,
    ],
  );
  const results = useMemo(
    () =>
      plantsProfile && kind
        ? queryPlants(
            plantsProfile,
            kind,
            preferences.plantQueries[kind],
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [
      plantsProfile,
      kind,
      preferences.plantQueries,
      conditions,
      preferences.pinnedIds,
    ],
  );
  if (!kind)
    return (
      <Page detail>
        <EmptyState
          title="未指定植物分类"
          description="请从图鉴选择花、树或灌木。"
        />
      </Page>
    );
  const currentSession = sessions[kind];
  const label = plantLabels[kind],
    query = preferences.plantQueries[kind],
    change = (patch: Partial<PlantQuery>) => updatePlantQuery(kind, patch);
  return (
    <Page detail>
      <Heading title={label + "图鉴"} />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          aria-label={"搜索" + label}
          placeholder="搜索中文名、英文名或原生 ID"
          value={query.search}
          onInput={(event) => change({ search: event.detail.value })}
          confirmType="search"
        />
        {query.search && (
          <Button
            className={styles.clearButton}
            aria-label={"清除" + label + "搜索"}
            onClick={() => change({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={cropStyles.seasons} aria-label={label + "季节筛选"}>
        {seasons.map((season) => (
          <Button
            key={season.value}
            className={
              cropStyles.season +
              " " +
              (query.season === season.value ? cropStyles.seasonActive : "")
            }
            aria-label={"筛选" + season.label + label}
            aria-pressed={query.season === season.value}
            onClick={() => change({ season: season.value })}
          >
            <Text className={cropStyles.seasonMark}>{season.mark}</Text>
            <Text>{season.label}</Text>
          </Button>
        ))}
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          aria-label={
            expanded ? "收起" + label + "筛选" : "展开" + label + "筛选"
          }
          onClick={() => {
            currentSession.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && plantsProfile && (
        <View className={styles.filters}>
          <Choice
            label={label + "内容来源"}
            value={query.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...plantsProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => change({ contentPack })}
          />
          <Choice
            label={label + "结果排序"}
            value={query.sort}
            options={sortOptions}
            onChange={(sort) => change({ sort })}
          />
        </View>
      )}
      {kind === "flower" && (
        <PlantingSettingsControl
          fertilizers={plantsProfile?.fertilizers ?? []}
          expanded={plantingExpanded}
          onToggle={() => {
            currentSession.plantingExpanded = !plantingExpanded;
            setPlantingExpanded(!plantingExpanded);
          }}
        />
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!plantsProfile && !plantsError && (
        <EmptyState
          title={"正在准备" + label + "资料"}
          description={
            plantsLoading ? "正在读取植物与产物资料…" : "正在准备读取资料…"
          }
        />
      )}
      {plantsError && (
        <EmptyState
          title={label + "资料加载失败"}
          description={plantsError}
          retry={retryPlants}
        />
      )}
      {results && (
        <>
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={results.pinned.length + " 种"}
              />
              <View role="list" aria-label={"置顶" + label}>
                {results.pinned.map((entry) => (
                  <PlantRow
                    key={entry.id}
                    entry={entry}
                    label={label}
                    pinned
                    onPin={() => togglePin(entry.id)}
                  />
                ))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其它" + label : label + "列表"}
            note={"找到 " + results.total + " 种"}
          />
          <View role="list" aria-label={label + "查询结果"}>
            {results.others.map((entry) => (
              <PlantRow
                key={entry.id}
                entry={entry}
                label={label}
                pinned={false}
                onPin={() => togglePin(entry.id)}
              />
            ))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title={"没有符合条件的" + label}
                description="试试更短的关键词，或调整季节与来源。"
              />
              <Button
                className={styles.linkButton}
                onClick={() =>
                  change({ search: "", season: "all", contentPack: "all" })
                }
                aria-label={"清空" + label + "搜索与筛选"}
              >
                清空搜索与筛选 →
              </Button>
            </>
          )}
          {(kind === "tree" || kind === "bush") && (
            <Text className={styles.scope}>
              按原生植株查阅；产物价格为每个产物的参考单价，随机阶段生长不显示固定成熟天数。
            </Text>
          )}
        </>
      )}
    </Page>
  );
}
