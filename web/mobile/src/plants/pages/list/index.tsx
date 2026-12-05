import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import { SeasonTags } from "../../../ui/season-tags";
import { useListSession } from "../../../platform/list-session";
import { defaultsPlantQuery } from "../../../../../core/domains/plants/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useCallback, useMemo, useState } from "react";
import {
  isPlantViewKind,
  queryPlants,
  type PlantListEntry,
} from "../../../../../core/domains/plants/catalogue";
import type { PlantQuery } from "../../../../../core/domains/plants/contracts";
import { loadPlantsData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import { ListContinuation } from "../../../ui/list-continuation";
import { DataNotes } from "../../../ui/data-notes";
import {
  GrowthCardFooter,
  PlantingSettingsSummary,
} from "../../../features/crops/growth";
import { seasons, sorts } from "../../../features/crops/labels";
import {
  openPlantEntry,
  plantLabels,
  woodyGrowthText,
  woodyKindLabel,
} from "../../../features/plants/presentation";
import styles from "../../../ui/mobile.module.scss";
import { SortCycle } from "../../../ui/list-toolbar";
import {
  CatalogueFilterPanel,
  CatalogueResultToolbar,
} from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourceGroup,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { PlanningFilterGroup } from "../../../features/planning/filter-group";
import cropStyles from "../../../ui/crops.module.scss";
const pageSize = 36;
function PlantRow({
  entry,
  label,
  pinned,
  onPin,
  flowerAcquisition,
}: {
  entry: PlantListEntry;
  label: string;
  pinned: boolean;
  onPin: () => void;
  flowerAcquisition: PlantQuery["flowerAcquisition"];
}) {
  const { flowerSources } = entry;
  const alsoForage = flowerSources?.crop && flowerSources.forage;
  return (
    <CatalogueCard
      data-plant-id={entry.id}
      name={entry.name}
      english={entry.en}
      nativeId={entry.plant?.nativeId ?? entry.id}
      icon={entry.icon}
      packId={entry.contentPack}
      detailLabel={`查看${entry.name}${label}详情`}
      onOpen={() => {
        if (entry.item && flowerAcquisition !== "all") {
          openDetail(flowerAcquisition, entry.item.id.slice(3));
        } else {
          openPlantEntry(entry);
        }
      }}
      pin={{ pinned, onPin }}
      tags={
        (entry.seasons.length > 0 || alsoForage) && (
          <>
            {entry.seasons.length > 0 && (
              <SeasonTags compact seasons={entry.seasons} />
            )}
            {alsoForage && <Text className={styles.tag}>也可采集</Text>}
          </>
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
          <GrowthCardFooter summary={entry.growth.summary} />
        ) : flowerSources?.forage ? (
          <Text>采集获取</Text>
        ) : flowerSources?.woodyKinds.length ? (
          <Text>
            {flowerSources.woodyKinds.map(woodyKindLabel).join("、")}产出
          </Text>
        ) : (
          <Text>{woodyGrowthText(entry.growth)}</Text>
        )
      }
    />
  );
}
export default function PlantsListPage() {
  const router = useRouter();
  const kind = isPlantViewKind(router.params.kind) ? router.params.kind : null;
  const {
    plantsProfile,
    plantsLoading,
    plantsError,
    ensurePlants,
    retryPlants,
    preferences,
    queries,
    updatePlantQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  useListSession(() => {
    if (kind) {
      ensurePlants(loadPlantsData);
      updatePlantQuery(kind, { ...defaultsPlantQuery });
    }
    setLimit(pageSize);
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
            queries.plantQueries[kind],
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [
      plantsProfile,
      kind,
      queries.plantQueries,
      conditions,
      preferences.pinnedIds,
    ],
  );
  if (!kind) {
    return (
      <Page detail>
        <EmptyState
          title="未指定植物分类"
          description="请从图鉴选择花、树或灌木。"
        />
      </Page>
    );
  }
  const label = plantLabels[kind];
  const sourcePacks = plantsProfile
    ? catalogueSourcePacks(
        plantsProfile.contentPacks,
        kind === "flower"
          ? plantsProfile.items.filter((item) =>
              item.memberships.some(
                (membership) => membership.kind === "flower",
              ),
            )
          : plantsProfile.plants.filter((plant) =>
              kind === "bush" ? plant.kind === "bush" : plant.kind !== "bush",
            ),
      )
    : [];
  const query = queries.plantQueries[kind];
  const change = (patch: Partial<PlantQuery>) => {
    updatePlantQuery(kind, patch);
    setLimit(pageSize);
  };
  const usesPlantingSettings =
    kind === "flower" && query.flowerAcquisition !== "forage";
  return (
    <Page detail>
      <Heading
        title={label + "图鉴"}
        action={usesPlantingSettings && <PlanningSettingsButton />}
      />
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
      <PlanningConditionRow>
        <Choice
          compact
          label="季节筛选"
          value={query.season}
          options={
            kind === "flower"
              ? seasons.map((season) =>
                  season.value === "special"
                    ? { ...season, label: "额外条件" }
                    : season,
                )
              : seasons.filter((season) => season.value !== "special")
          }
          onChange={(season) => change({ season })}
        />
        {kind === "flower" ? (
          <CatalogueFilterPanel<
            Pick<PlantQuery, "contentPack" | "flowerAcquisition">
          >
            id="catalogue-condition-flower"
            value={{
              contentPack: query.contentPack,
              flowerAcquisition: query.flowerAcquisition,
            }}
            defaults={{ contentPack: "all", flowerAcquisition: "all" }}
            onApply={change}
          >
            {(draft, update) => (
              <>
                <CatalogueSourceGroup
                  packs={sourcePacks}
                  value={draft.contentPack}
                  onChange={(contentPack) => update({ contentPack })}
                />
                <PlanningFilterGroup
                  single
                  label="获取方式"
                  options={
                    [
                      { value: "all", label: "全部获取方式" },
                      { value: "crop", label: "种植获取" },
                      { value: "forage", label: "采集获取" },
                    ] as const
                  }
                  selected={draft.flowerAcquisition}
                  onChange={(flowerAcquisition) =>
                    update({ flowerAcquisition })
                  }
                />
              </>
            )}
          </CatalogueFilterPanel>
        ) : (
          <CatalogueSourcePanel
            id={"catalogue-condition-" + kind}
            packs={sourcePacks}
            value={query.contentPack}
            onApply={(contentPack) => change({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      {usesPlantingSettings && (
        <View className={styles.muted}>
          <PlantingSettingsSummary
            fertilizers={plantsProfile?.fertilizers ?? []}
          />
        </View>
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
          <CatalogueResultToolbar
            count={results.total}
            sortControl={
              kind === "flower" && (
                <SortCycle
                  label={label + "结果排序"}
                  value={query.sort}
                  options={sorts}
                  onChange={(sort) => change({ sort })}
                />
              )
            }
          />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={results.pinned.length + " 种"}
              />
              <View role="list" aria-label={"置顶" + label}>
                {results.pinned.slice(0, limit).map((entry) => (
                  <PlantRow
                    key={entry.id}
                    entry={entry}
                    label={label}
                    pinned
                    flowerAcquisition={
                      kind === "flower" ? query.flowerAcquisition : "all"
                    }
                    onPin={() => togglePin(entry.id)}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label={label + "查询结果"}>
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((entry) => (
                <PlantRow
                  key={entry.id}
                  entry={entry}
                  label={label}
                  pinned={false}
                  flowerAcquisition={
                    kind === "flower" ? query.flowerAcquisition : "all"
                  }
                  onPin={() => togglePin(entry.id)}
                />
              ))}
          </View>
          <ListContinuation
            remaining={results.total - limit}
            onContinue={showMore}
          />
          {results.total === 0 && (
            <>
              <EmptyState
                title={"没有符合条件的" + label}
                description="试试更短的关键词，或调整季节与来源。"
              />
              <Button
                className={styles.linkButton}
                onClick={() =>
                  change({
                    search: "",
                    season: "all",
                    contentPack: "all",
                    flowerAcquisition: "all",
                  })
                }
                aria-label={"清空" + label + "搜索与筛选"}
              >
                清空搜索与筛选 →
              </Button>
            </>
          )}
          {(kind === "tree" || kind === "bush") && (
            <DataNotes
              notes={[
                "按原生植株查阅；产物价格为每个产物的参考单价，随机阶段生长不显示固定成熟天数。",
              ]}
            />
          )}
        </>
      )}
    </Page>
  );
}
