import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  forageEntityId,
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
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import cardStyles from "../../../ui/catalogue-card.module.scss";
import { ForageConditionSummary } from "../../../features/forage/conditions";
import {
  locationSummary,
  seasons,
  seasonSummary,
  sorts,
} from "../../../features/forage/labels";
import styles from "../../../ui/mobile.module.scss";
import forageStyles from "../../../ui/forage.module.scss";

const session = { scrollTop: 0, expanded: false };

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
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}采集品详情`}
      onOpen={() => openDetail("forage", item.id)}
      pin={{ pinned, onPin: () => togglePin(forageEntityId(item)) }}
      tags={<Text className={styles.tag}>{seasonSummary(item)}</Text>}
      metric={
        <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
      }
      footer={
        <Text className={cardStyles.oneLine}>{locationSummary(item)}</Text>
      }
    />
  );
}

export default function ForageListPage() {
  const {
    forageProfile,
    forageError,
    forageLoading,
    ensureForage,
    retryForage,
    preferences,
    updateForageQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [expanded, setExpanded] = useState(session.expanded);
  const scrollTop = useRef(session.scrollTop);
  usePageScroll((event) => {
    scrollTop.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    ensureForage(loadForageData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const results = useMemo(
    () =>
      forageProfile
        ? queryForage(
            forageProfile,
            preferences.forageQuery,
            preferences.professions,
            preferences.pinnedIds,
            preferences.bearKnowledge,
          )
        : null,
    [forageProfile, preferences],
  );
  return (
    <Page detail>
      <Heading title="采集品图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或物品 ID"
          value={preferences.forageQuery.search}
          onInput={(event) => updateForageQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索采集品"
        />
        {preferences.forageQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除采集品搜索"
            onClick={() => updateForageQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={forageStyles.seasons} aria-label="采集品季节筛选">
        {seasons.map((season) => (
          <Button
            key={season.value}
            className={`${forageStyles.seasonButton} ${preferences.forageQuery.season === season.value ? forageStyles.seasonActive : ""}`}
            aria-label={`筛选${season.label}采集品`}
            aria-pressed={preferences.forageQuery.season === season.value}
            onClick={() => updateForageQuery({ season: season.value })}
          >
            {season.label}
          </Button>
        ))}
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起采集品筛选" : "展开采集品筛选"}
          onClick={() => {
            const next = !expanded;
            session.expanded = next;
            setExpanded(next);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && forageProfile && (
        <View className={styles.filters}>
          <Choice
            label="采集品内容来源"
            value={preferences.forageQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...forageProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateForageQuery({ contentPack })}
          />
          <Choice
            label="采集品结果排序"
            value={preferences.forageQuery.sort}
            options={sorts}
            onChange={(sort) => updateForageQuery({ sort })}
          />
        </View>
      )}
      <ForageConditionSummary />
      {preferences.forageQuery.season === "special" && (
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
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶采集品">
                {results.pinned.map(({ item, prices }) => (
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
          <SectionTitle
            title={results.pinned.length ? "其他采集品" : "全部采集品"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="采集品查询结果">
            {results.others.map(({ item, prices }) => (
              <ForageRow
                key={item.id}
                item={item}
                prices={prices}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的采集品"
                description="试试更短的关键词，或调整季节与来源。置顶记录会保留。"
              />
              <Button
                className={`${styles.linkButton} ${forageStyles.reset}`}
                aria-label="清空采集品搜索与筛选"
                onClick={() =>
                  updateForageQuery({
                    search: "",
                    season: "all",
                    contentPack: "all",
                  })
                }
              >
                清空搜索与筛选 →
              </Button>
            </View>
          )}
          {forageProfile?.coverage.notes.map((note, index) => (
            <Text className={styles.scope} key={`forage:coverage:${index}`}>
              {note}
            </Text>
          ))}
        </>
      )}
    </Page>
  );
}
