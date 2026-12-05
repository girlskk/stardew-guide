import { useListSession } from "../../platform/list-session";
import { Button, Input, Text, View } from "@tarojs/components";
import { useEffect, useMemo, useState } from "react";

import { useFishCatalogue } from "../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
} from "../../ui/components";
import { CatalogueCard } from "../../ui/catalogue-card";
import styles from "../../ui/mobile.module.scss";
import {
  CatalogueResultToolbar,
  CatalogueFilterPanel,
} from "../../features/catalogue/list-controls";
import {
  PlanningFilterGroup,
  SourceFilterGroup,
} from "../../features/planning/filter-group";
import { seasons } from "../../features/fish/labels";
import { fishLegendaryOptions } from "../../features/fish/legendary-options";
import {
  defaultsSiteQuery,
  queryFishingSites,
} from "../../../../core/domains/fish/catalogue";
import { PlanningConditionRow } from "../../features/planning/condition-panel";
import toolbarStyles from "../../ui/list-toolbar.module.scss";

export default function SitesPage() {
  const { profile, error, loading, retry, preferences, storageError } =
    useFishCatalogue();
  const [query, setQuery] = useState(defaultsSiteQuery);
  const { search, season, legend, method } = query;
  function update(patch: Partial<typeof query>) {
    setQuery((current) => ({ ...current, ...patch }));
  }
  useListSession(() => setQuery(defaultsSiteQuery));
  const contentPack = profile?.sites.some(
    (site) => site.contentPack === query.contentPack,
  )
    ? query.contentPack
    : "all";
  useEffect(() => {
    if (profile && query.contentPack !== contentPack) {
      setQuery((current) => ({ ...current, contentPack }));
    }
  }, [profile, query.contentPack, contentPack]);
  const sites = useMemo(
    () =>
      profile ? queryFishingSites(profile, { ...query, contentPack }) : [],
    [profile, query, contentPack],
  );
  const filteredFish = season !== "all" || legend !== "all" || method !== "all";
  const sources = [
    { value: "all", label: "全部来源" },
    ...[...new Set(profile?.sites.map((site) => site.contentPack) ?? [])].map(
      (id) => ({
        value: id,
        label:
          profile?.contentPacks.find((pack) => pack.id === id)?.label ??
          (id === "V" ? "原版" : id),
      }),
    ),
  ];
  return (
    <Page detail>
      <Heading title="钓点图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索钓点名称或到达说明"
          value={search}
          onInput={(event) => {
            update({ search: event.detail.value });
          }}
          confirmType="search"
          aria-label="搜索钓点"
        />
        {search && (
          <Button
            className={styles.clearButton}
            onClick={() => {
              update({ search: "" });
            }}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="钓点季节"
          value={season}
          options={seasons}
          onChange={(season) => update({ season })}
        />
        {profile && (
          <CatalogueFilterPanel
            id="catalogue-condition-sites"
            value={{ contentPack, legend, method }}
            defaults={{
              contentPack: defaultsSiteQuery.contentPack,
              legend: defaultsSiteQuery.legend,
              method: defaultsSiteQuery.method,
            }}
            onApply={update}
          >
            {(draft, change) => (
              <>
                <SourceFilterGroup
                  single
                  label="钓点内容来源"
                  options={sources}
                  selected={draft.contentPack}
                  onChange={(contentPack) => change({ contentPack })}
                />
                <PlanningFilterGroup
                  single
                  label="传说类别"
                  options={fishLegendaryOptions}
                  selected={draft.legend}
                  onChange={(legend) => change({ legend })}
                />
                <PlanningFilterGroup
                  single
                  label="捕获方式"
                  options={[
                    { value: "all", label: "全部" },
                    { value: "rod", label: "鱼竿" },
                    { value: "trap", label: "蟹笼" },
                  ]}
                  selected={draft.method}
                  onChange={(method) => change({ method })}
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
        <EmptyState title="正在准备钓点" description="读取水域与进入条件…" />
      )}
      {error && (
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      )}
      {profile && !error && (
        <>
          <CatalogueResultToolbar count={sites.length} />
          <View role="list" aria-label="钓点查询结果">
            {sites.map(({ site, count }) => (
              <CatalogueCard
                key={site.id}
                data-site-id={site.id}
                name={site.name}
                packId={site.contentPack}
                detailLabel={`查看${site.name}钓点详情`}
                onOpen={() => openDetail("site", site.id)}
                tags={
                  <>
                    {site.contentPack === "V" && (
                      <Text className={styles.tag}>原版</Text>
                    )}
                    <Text className={styles.tag}>
                      {count} 种{filteredFish ? "匹配鱼类" : "关联鱼类"}
                    </Text>
                  </>
                }
                footer={
                  <>
                    <Text>
                      {site.access.routeText || site.access.requirementsText}
                    </Text>
                    {site.access.routeText &&
                      site.access.coverage !== "known" && (
                        <Text className={styles.siteCoverage}>
                          进入条件资料尚不完整
                        </Text>
                      )}
                  </>
                }
              />
            ))}
          </View>
          {!sites.length && (
            <>
              <EmptyState
                title="没有符合条件的钓点"
                description="试试更短的关键词，或调整季节、来源、传说类别和捕获方式。"
              />
              <Button
                className={styles.linkButton}
                onClick={() => setQuery(defaultsSiteQuery)}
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
