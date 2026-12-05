import { SeasonTags } from "../../../ui/season-tags";
import { useListSession } from "../../../platform/list-session";
import { defaultsForageQuery } from "../../../../../core/domains/forage/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  forageEntityId,
  forageLocations,
  queryForage,
} from "../../../../../core/domains/forage/catalogue";
import type {
  Forage,
  ForageQualityValues,
} from "../../../../../core/domains/forage/contracts";
import { loadForageData } from "../../data";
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
import { DataNotes } from "../../../ui/data-notes";
import cardStyles from "../../../ui/catalogue-card.module.scss";
import {
  locationSummary,
  seasons,
  itemSeasons,
} from "../../../features/forage/labels";
import { ListContinuation } from "../../../ui/list-continuation";
import styles from "../../../ui/mobile.module.scss";
import {
  CatalogueFilterPanel,
  CatalogueResultToolbar,
} from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourceGroup,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { PlanningFilterGroup } from "../../../features/planning/filter-group";
import forageStyles from "../../../ui/forage.module.scss";

function ForageRow({
  item,
  prices,
  pinned,
  togglePin,
}: {
  item: Forage;
  prices: ForageQualityValues;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  return (
    <CatalogueCard
      data-forage-id={item.id}
      name={item.name}
      english={item.en}
      nativeId={item.id}
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}采集品详情`}
      onOpen={() => openDetail("forage", item.id)}
      pin={{ pinned, onPin: () => togglePin(forageEntityId(item)) }}
      tags={
        <>
          <SeasonTags compact seasons={itemSeasons(item)} />
          {item.sources.some((source) => source.special) && (
            <Text className={styles.tag}>特殊条件</Text>
          )}
        </>
      }
      metric={
        <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
      }
      footer={
        <Text className={cardStyles.oneLine}>{locationSummary(item)}</Text>
      }
    />
  );
}

const pageSize = 36;

export default function ForageListPage() {
  const {
    forageProfile,
    forageError,
    forageLoading,
    ensureForage,
    retryForage,
    preferences,
    queries,
    updateForageQuery: commitForageQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateForageQuery(changes: Parameters<typeof commitForageQuery>[0]) {
    commitForageQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureForage(loadForageData);
    updateForageQuery({ ...defaultsForageQuery });
  });
  const query = queries.forageQuery;
  const locations = useMemo(
    () => (forageProfile ? forageLocations(forageProfile) : []),
    [forageProfile],
  );
  const { pinnedIds, bearKnowledge } = preferences;
  const { farming, foraging } = preferences.professions;
  const results = useMemo(
    () =>
      forageProfile
        ? queryForage(
            forageProfile,
            query,
            { farming, foraging },
            pinnedIds,
            bearKnowledge,
          )
        : null,
    [forageProfile, query, farming, foraging, pinnedIds, bearKnowledge],
  );
  return (
    <Page detail>
      <Heading title="采集品图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或物品 ID"
          value={queries.forageQuery.search}
          onInput={(event) => updateForageQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索采集品"
        />
        {queries.forageQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除采集品搜索"
            onClick={() => updateForageQuery({ search: "" })}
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
          options={seasons}
          onChange={(season) => updateForageQuery({ season })}
        />
        <CatalogueFilterPanel<Pick<typeof query, "contentPack" | "locationId">>
          id="catalogue-condition-forage"
          value={{
            contentPack: query.contentPack,
            locationId: query.locationId,
          }}
          defaults={{ contentPack: "all", locationId: "all" }}
          onApply={updateForageQuery}
        >
          {(draft, update) => (
            <>
              <CatalogueSourceGroup
                packs={
                  forageProfile
                    ? catalogueSourcePacks(
                        forageProfile.contentPacks,
                        forageProfile.items,
                      )
                    : []
                }
                value={draft.contentPack}
                onChange={(contentPack) => update({ contentPack })}
              />
              <PlanningFilterGroup
                single
                label="采集地点"
                options={[{ value: "all", label: "全部地点" }, ...locations]}
                selected={draft.locationId}
                onChange={(locationId) => update({ locationId })}
              />
            </>
          )}
        </CatalogueFilterPanel>
      </PlanningConditionRow>
      {query.locationId !== "all" && (
        <Text className={styles.muted}>
          采集地点 ·{" "}
          {
            locations.find((location) => location.value === query.locationId)
              ?.label
          }
        </Text>
      )}
      {queries.forageQuery.season === "special" && (
        <Notice>
          筛选具有特殊出现条件的来源；具体地点、季节及条件见详情。
        </Notice>
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!forageProfile && !forageError && (
        <View className={styles.section}>
          <EmptyState
            title="正在准备采集品图鉴"
            description={
              forageLoading
                ? "读取采集品与出现资料…"
                : "正在准备读取采集品资料…"
            }
          />
        </View>
      )}
      {forageError && (
        <View className={styles.section}>
          <EmptyState
            title="采集品资料加载失败"
            description={forageError}
            retry={retryForage}
          />
        </View>
      )}
      {results && (
        <>
          <CatalogueResultToolbar count={results.total} />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶采集品">
                {results.pinned.slice(0, limit).map(({ item, prices }) => (
                  <ForageRow
                    key={item.id}
                    item={item}
                    prices={prices}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="采集品查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map(({ item, prices }) => (
                <ForageRow
                  key={item.id}
                  item={item}
                  prices={prices}
                  pinned={false}
                  togglePin={togglePin}
                />
              ))}
          </View>
          <ListContinuation
            remaining={results.total - limit}
            onContinue={showMore}
          />
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的采集品"
                description="试试更短的关键词，或调整季节、来源与采集地点。置顶记录会保留。"
              />
              <Button
                className={`${styles.linkButton} ${forageStyles.reset}`}
                aria-label="清空采集品搜索与筛选"
                onClick={() =>
                  updateForageQuery({
                    search: "",
                    season: "all",
                    contentPack: "all",
                    locationId: "all",
                  })
                }
              >
                清空搜索与筛选 →
              </Button>
            </View>
          )}
          <DataNotes notes={forageProfile?.coverage.notes ?? []} />
        </>
      )}
    </Page>
  );
}
