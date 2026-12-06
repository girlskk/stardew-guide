import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { hasSourceFilter } from "../../../features/planning/filter-group";
import { useListSession } from "../../../platform/list-session";
import { defaultsArtisanQuery } from "../../../../../core/domains/artisan/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  queryArtisanList,
  type ArtisanIndexEntry,
} from "../../../../../core/domains/artisan/list-data";
import { loadArtisanIndex } from "../../index-data";
import { artisanProductionSummary } from "../../../features/artisan/list-summary";
import { useMobile } from "../../../platform/state";
import {
  EmptyState,
  Heading,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import { ListContinuation } from "../../../ui/list-continuation";
import styles from "../../../ui/mobile.module.scss";

const pageSize = 36;

function ArtisanRow({
  entry,
  names,
  pinned,
  togglePin,
}: {
  entry: ArtisanIndexEntry;
  names: ReadonlyMap<string, string>;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  const { item, priceRange } = entry;
  return (
    <CatalogueCard
      data-artisan-id={item.id}
      name={item.name}
      english={item.en}
      nativeId={item.id}
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}工匠物品详情`}
      onOpen={() => openDetail("artisan", item.id)}
      pin={{ pinned, onPin: () => togglePin(item.id) }}
      metric={
        priceRange ? (
          <CataloguePrice range={priceRange} />
        ) : (
          <Text className={styles.price}>售价尚未核实</Text>
        )
      }
      footer={
        <Text data-artisan-summary="true">
          {entry.methods.length || !entry.byproductMachines.length
            ? artisanProductionSummary(entry.methods, names)
            : entry.byproductMachines.join("、") + "加工时可作为副产物获得。"}
        </Text>
      }
    />
  );
}
export default function ArtisanListPage() {
  const {
    artisanListProfile,
    artisanListLoading,
    artisanListError,
    ensureArtisanList,
    retryArtisanList,
    preferences,
    queries,
    updateArtisanQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateArtisanQuery>[0]) {
    updateArtisanQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureArtisanList(loadArtisanIndex);
    updateQuery({ ...defaultsArtisanQuery });
  });
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      rivera: preferences.rivera,
      artisanEvents: preferences.artisanEvents,
      selectedMods: preferences.selectedMods,
    }),
    [
      preferences.professions,
      preferences.rivera,
      preferences.artisanEvents,
      preferences.selectedMods,
    ],
  );
  const results = useMemo(
    () =>
      artisanListProfile
        ? queryArtisanList(
            artisanListProfile,
            queries.artisanQuery,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [
      artisanListProfile,
      queries.artisanQuery,
      conditions,
      preferences.pinnedIds,
    ],
  );
  const sources = useMemo(
    () =>
      artisanListProfile
        ? catalogueSourcePacks(
            artisanListProfile.contentPacks,
            artisanListProfile.items,
          )
        : [],
    [artisanListProfile],
  );
  const names = useMemo(
    () =>
      new Map(
        [
          ...(artisanListProfile?.references ?? []),
          ...(artisanListProfile?.items ?? []),
        ].map(({ id, name }) => [id, name]),
      ),
    [artisanListProfile],
  );
  return (
    <Page detail>
      <Heading title="工匠物品图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或原生物品 ID"
          aria-label="搜索工匠物品"
          value={queries.artisanQuery.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
        />
        {queries.artisanQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除工匠物品搜索"
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      {hasSourceFilter(sources.map(({ id }) => id)) && (
        <PlanningConditionRow>
          <CatalogueSourcePanel
            id="catalogue-condition-artisan-goods"
            packs={sources}
            value={queries.artisanQuery.contentPack}
            onApply={(contentPack) => updateQuery({ contentPack })}
          />
        </PlanningConditionRow>
      )}
      <CatalogueResultToolbar count={results?.total ?? 0} />
      {storageError && <Notice>{storageError}</Notice>}
      {!artisanListProfile && !artisanListError && (
        <EmptyState
          title="正在准备工匠物品"
          description={
            artisanListLoading ? "正在读取工匠物品摘要…" : "正在准备读取资料…"
          }
        />
      )}
      {artisanListError && (
        <EmptyState
          title="工匠物品加载失败"
          description={artisanListError}
          retry={retryArtisanList}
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
              <View role="list" aria-label="置顶工匠物品">
                {results.pinned.slice(0, limit).map((entry) => (
                  <ArtisanRow
                    key={entry.item.id}
                    entry={entry}
                    names={names}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="工匠物品查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((entry) => (
                <ArtisanRow
                  key={entry.item.id}
                  entry={entry}
                  names={names}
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
            <>
              <EmptyState
                title="没有符合条件的工匠物品"
                description="试试更短的关键词，或调整来源。"
              />
              <Button
                className={styles.linkButton}
                aria-label="清空工匠物品搜索与筛选"
                onClick={() => updateQuery(defaultsArtisanQuery)}
              >
                清空搜索与筛选 →
              </Button>
            </>
          )}
        </>
      )}
    </Page>
  );
}
