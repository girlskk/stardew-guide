import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsArtisanQuery } from "../../../../../core/domains/artisan/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  artisanDevices,
  queryArtisan,
  type ArtisanListEntry,
} from "../../../../../core/domains/artisan/catalogue";
import { loadArtisanData } from "../../data";
import { artisanProductionSummary } from "../../../features/artisan/list-summary";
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
import styles from "../../../ui/mobile.module.scss";

const pageSize = 36;

function ArtisanRow({
  entry,
  names,
  pinned,
  togglePin,
}: {
  entry: ArtisanListEntry;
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
          {entry.branches.length || !entry.byproductMachines.length
            ? artisanProductionSummary(entry.branches, names)
            : entry.byproductMachines.join("、") + "加工时可作为副产物获得。"}
        </Text>
      }
    />
  );
}
export default function ArtisanListPage() {
  const {
    artisanProfile,
    artisanLoading,
    artisanError,
    ensureArtisan,
    retryArtisan,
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
    ensureArtisan(loadArtisanData);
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
      artisanProfile
        ? queryArtisan(
            artisanProfile,
            queries.artisanQuery,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [artisanProfile, queries.artisanQuery, conditions, preferences.pinnedIds],
  );
  const devices = useMemo(
    () => (artisanProfile ? artisanDevices(artisanProfile) : []),
    [artisanProfile],
  );
  const names = useMemo(
    () =>
      new Map(
        [
          ...(artisanProfile?.references ?? []),
          ...(artisanProfile?.items ?? []),
        ].map(({ id, name }) => [id, name]),
      ),
    [artisanProfile],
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
      <PlanningConditionRow>
        <Choice
          compact
          label="工匠物品设备筛选"
          value={queries.artisanQuery.deviceId}
          options={[
            { value: "all", label: "全部设备" },
            ...devices.map((device) => ({
              value: device.id,
              label: device.name,
            })),
          ]}
          onChange={(deviceId) => updateQuery({ deviceId })}
        />
        {artisanProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-artisan-goods"
            packs={catalogueSourcePacks(
              artisanProfile.contentPacks,
              artisanProfile.items,
            )}
            value={queries.artisanQuery.contentPack}
            onApply={(contentPack) => updateQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
      {storageError && <Notice>{storageError}</Notice>}
      {!artisanProfile && !artisanError && (
        <EmptyState
          title="正在准备工匠物品"
          description={
            artisanLoading
              ? "正在读取物品、原料与生产分支…"
              : "正在准备读取资料…"
          }
        />
      )}
      {artisanError && (
        <EmptyState
          title="工匠物品加载失败"
          description={artisanError}
          retry={retryArtisan}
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
                description="试试更短的关键词，或调整来源与设备。"
              />
              <Button
                className={styles.linkButton}
                aria-label="清空工匠物品搜索与筛选"
                onClick={() =>
                  updateQuery({
                    search: "",
                    contentPack: "all",
                    deviceId: "all",
                  })
                }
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
