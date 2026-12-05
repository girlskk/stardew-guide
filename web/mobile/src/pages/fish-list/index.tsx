import { useListSession } from "../../platform/list-session";
import { defaultsFishQuery } from "../../../../core/domains/fish/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import { queryFish } from "../../../../core/domains/fish/catalogue";
import { useFishCatalogue } from "../../platform/state";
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
import { seasons } from "../../features/fish/labels";
import { fishLegendaryOptions } from "../../features/fish/legendary-options";
import { fishConditions } from "../../features/fish/conditions";
import { ListContinuation } from "../../ui/list-continuation";
import styles from "../../ui/mobile.module.scss";
import toolbarStyles from "../../ui/list-toolbar.module.scss";
import {
  CatalogueFilterPanel,
  CatalogueResultToolbar,
} from "../../features/catalogue/list-controls";
import { PlanningConditionRow } from "../../features/planning/condition-panel";
import {
  catalogueSourcePacks,
  CatalogueSourceGroup,
} from "../../features/catalogue/source-panel";
import { PlanningFilterGroup } from "../../features/planning/filter-group";
import { SearchableOptions } from "../../features/catalogue/searchable-options";

const pageSize = 36;

export default function FishListPage() {
  const {
    profile,
    error,
    loading,
    retry,
    preferences,
    queries,
    updateQuery: updateFishQuery,
    togglePin,
    storageError,
  } = useFishCatalogue();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateFishQuery>[0]) {
    updateFishQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    updateQuery({ ...defaultsFishQuery });
  });
  const query = queries.query;
  const { pinnedIds } = preferences;
  const { profession, rivera } = fishConditions(preferences);
  const results = useMemo(
    () =>
      profile
        ? queryFish(profile, query, { profession, rivera }, pinnedIds)
        : null,
    [profile, query, profession, rivera, pinnedIds],
  );
  const resetFilters = () =>
    updateQuery({
      search: "",
      season: "all",
      legend: "all",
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
          value={queries.query.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索鱼类"
        />
        {queries.query.search && (
          <Button
            className={styles.clearButton}
            onClick={() => updateQuery({ search: "" })}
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
          onChange={(season) => updateQuery({ season })}
        />
        {profile && (
          <CatalogueFilterPanel
            id="catalogue-condition-fish"
            value={{
              contentPack: query.contentPack,
              siteId: query.siteId,
              legend: query.legend,
            }}
            defaults={{
              contentPack: defaultsFishQuery.contentPack,
              siteId: defaultsFishQuery.siteId,
              legend: defaultsFishQuery.legend,
            }}
            onApply={updateQuery}
          >
            {(draft, update) => (
              <>
                <CatalogueSourceGroup
                  label="内容来源"
                  value={draft.contentPack}
                  packs={catalogueSourcePacks(
                    profile.contentPacks,
                    profile.fish,
                  )}
                  onChange={(contentPack) => update({ contentPack })}
                />
                <PlanningFilterGroup
                  single
                  label="传说类别"
                  selected={draft.legend}
                  options={fishLegendaryOptions}
                  onChange={(legend) => update({ legend })}
                />
                <SearchableOptions
                  label="钓点"
                  allLabel="全部钓点"
                  options={profile.sites.map((site) => ({
                    value: site.id,
                    label: site.name,
                  }))}
                  selected={draft.siteId}
                  onChange={(siteId) => update({ siteId })}
                />
              </>
            )}
          </CatalogueFilterPanel>
        )}
      </PlanningConditionRow>
      <View className={toolbarStyles.summary}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
      </View>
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
          <CatalogueResultToolbar count={results.total} />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶鱼类">
                {results.pinned.slice(0, limit).map((item) => (
                  <FishListCard
                    key={item.fish.id}
                    item={item}
                    profession={profession}
                    riveraEnabled={rivera}
                    pinned
                    onTogglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="鱼类查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((item) => (
                <FishListCard
                  key={item.fish.id}
                  item={item}
                  profession={profession}
                  riveraEnabled={rivera}
                  onTogglePin={togglePin}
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
                title="没有符合条件的鱼类"
                description="试试更短的关键词，或调整季节、来源、传说类别和钓点。置顶记录会保留。"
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
