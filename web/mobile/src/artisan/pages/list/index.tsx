import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  artisanDevices,
  queryArtisan,
  type ArtisanListEntry,
} from "../../../../../core/domains/artisan/catalogue";
import { loadArtisanData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import styles from "../../../ui/mobile.module.scss";
const session = { scrollTop: 0, expanded: false };
function ArtisanRow({
  entry,
  pinned,
  togglePin,
}: {
  entry: ArtisanListEntry;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  const { item, priceRange } = entry;
  return (
    <CatalogueCard
      data-artisan-id={item.id}
      name={item.name}
      english={item.en}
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
        <Text>
          {entry.production
            ? "已知生产结果单价范围"
            : "对象参考，不代表已证生产结果"}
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
    updateArtisanQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [expanded, setExpanded] = useState(session.expanded);
  const scroll = useRef(session.scrollTop);
  usePageScroll((event) => {
    scroll.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    ensureArtisan(loadArtisanData);
    if (scroll.current > 0)
      void Taro.pageScrollTo({ scrollTop: scroll.current, duration: 0 });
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
            preferences.artisanQuery,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [
      artisanProfile,
      preferences.artisanQuery,
      conditions,
      preferences.pinnedIds,
    ],
  );
  const devices = useMemo(
    () => (artisanProfile ? artisanDevices(artisanProfile) : []),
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
          value={preferences.artisanQuery.search}
          onInput={(event) =>
            updateArtisanQuery({ search: event.detail.value })
          }
          confirmType="search"
        />
        {preferences.artisanQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除工匠物品搜索"
            onClick={() => updateArtisanQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起工匠物品筛选" : "展开工匠物品筛选"}
          onClick={() => {
            session.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && artisanProfile && (
        <View className={styles.filters}>
          <Choice
            label="工匠物品内容来源"
            value={preferences.artisanQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...artisanProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateArtisanQuery({ contentPack })}
          />
          <Choice
            label="工匠物品设备筛选"
            value={preferences.artisanQuery.deviceId}
            options={[
              { value: "all", label: "全部设备" },
              ...devices.map((device) => ({
                value: device.id,
                label: device.name,
              })),
            ]}
            onChange={(deviceId) => updateArtisanQuery({ deviceId })}
          />
          <Choice
            label="工匠物品结果排序"
            value={preferences.artisanQuery.sort}
            options={[
              { value: "name", label: "按名称排序" },
              { value: "price-desc", label: "最高已知单价从高到低" },
              { value: "price-asc", label: "最低已知单价从低到高" },
            ]}
            onChange={(sort) => updateArtisanQuery({ sort })}
          />
        </View>
      )}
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
                {results.pinned.map((entry) => (
                  <ArtisanRow
                    key={entry.item.id}
                    entry={entry}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其它工匠物品" : "工匠物品列表"}
            note={"找到 " + results.total + " 种"}
          />
          <View role="list" aria-label="工匠物品查询结果">
            {results.others.map((entry) => (
              <ArtisanRow
                key={entry.item.id}
                entry={entry}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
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
                  updateArtisanQuery({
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
