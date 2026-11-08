import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { entityId, queryFish } from "../../../../core/domains/fish/catalogue";
import { useMobile } from "../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  Page,
  SectionTitle,
} from "../../ui/components";
import { FishListCard } from "../../features/fish/list-card";
import { seasons, sorts } from "../../features/fish/labels";
import {
  ConditionSummary,
  fishConditions,
} from "../../features/fish/conditions";
import styles from "../../ui/mobile.module.scss";

// List routes are released on return to the catalogue. Keep only their current
// session presentation here; query and pins remain owned by MobileProvider.
const session = { scrollTop: 0, expanded: false };

export default function FishListPage() {
  const {
    profile,
    error,
    loading,
    retry,
    preferences,
    updateQuery,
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
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const results = useMemo(
    () =>
      profile
        ? queryFish(
            profile,
            preferences.query,
            fishConditions(preferences),
            preferences.pinnedIds,
          )
        : null,
    [profile, preferences],
  );
  const resetFilters = () =>
    updateQuery({
      search: "",
      season: "all",
      contentPack: "all",
      siteId: "all",
    });
  return (
    <Page detail>
      <Heading title="鱼类图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或地点"
          value={preferences.query.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索鱼类"
        />
        {preferences.query.search && (
          <Button
            className={styles.clearButton}
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={styles.filters}>
        <Choice
          label="季节筛选"
          value={preferences.query.season}
          options={seasons}
          onChange={(season) => updateQuery({ season })}
        />
        <Choice
          label="结果排序"
          value={preferences.query.sort}
          options={sorts}
          onChange={(sort) => updateQuery({ sort })}
        />
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          onClick={() => {
            const next = !expanded;
            session.expanded = next;
            setExpanded(next);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && profile && (
        <View className={styles.filters}>
          <Choice
            label="内容来源"
            value={preferences.query.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...profile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateQuery({ contentPack })}
          />
          <Choice
            label="钓点"
            value={preferences.query.siteId}
            options={[
              { value: "all", label: "全部钓点" },
              ...profile.sites.map((site) => ({
                value: site.id,
                label: site.name,
              })),
            ]}
            onChange={(siteId) => updateQuery({ siteId })}
          />
        </View>
      )}
      <ConditionSummary />
      {storageError && <Notice>{storageError}</Notice>}
      {loading && !profile && (
        <View className={styles.section}>
          <EmptyState
            title="正在准备图鉴"
            description="读取鱼类资料与当前查询条件…"
          />
        </View>
      )}
      {error && (
        <View className={styles.section}>
          <EmptyState title="资料加载失败" description={error} retry={retry} />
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
              <View role="list" aria-label="置顶鱼类">
                {results.pinned.map((item) => (
                  <FishListCard
                    key={item.fish.id}
                    item={item}
                    pin={{
                      pinned: true,
                      onPin: () => togglePin(entityId(item.fish)),
                    }}
                  />
                ))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其他鱼类" : "全部鱼类"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="鱼类查询结果">
            {results.others.map((item) => (
              <FishListCard
                key={item.fish.id}
                item={item}
                pin={{
                  pinned: false,
                  onPin: () => togglePin(entityId(item.fish)),
                }}
              />
            ))}
          </View>
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的鱼类"
                description="试试更短的关键词，或调整季节、来源和钓点。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                style={{ padding: "12px 20px 22px" }}
                onClick={resetFilters}
              >
                清空搜索与筛选 →
              </Button>
            </View>
          )}
        </>
      )}
    </Page>
  );
}
