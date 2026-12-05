import { formatNumber } from "../../../../../core/shared/format-number.mjs";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";
import {
  defaultsMonsterQuery,
  monsterDropChoices,
  monsterLocationChoices,
  queryMonsters,
  type Monster,
  type MonsterQuery,
} from "../../../../../core/domains/monsters/catalogue";
import { useListSession } from "../../../platform/list-session";
import { CatalogueCard } from "../../../ui/catalogue-card";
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
import toolbarStyles from "../../../ui/list-toolbar.module.scss";
import {
  CatalogueFilterPanel,
  CatalogueResultToolbar,
} from "../../../features/catalogue/list-controls";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import {
  catalogueSourcePacks,
  CatalogueSourceGroup,
} from "../../../features/catalogue/source-panel";
import { SearchableOptions } from "../../../features/catalogue/searchable-options";
import { ListContinuation } from "../../../ui/list-continuation";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/monsters.module.scss";
import { MonsterLoading, useMonsterCatalogue } from "../../view";

const pageSize = 36;
function MonsterCard({
  monster,
  pinned,
  onPin,
}: {
  monster: Monster;
  pinned: boolean;
  onPin: (id: string) => void;
}) {
  const locationNames = new Map(
    monster.spawns
      .filter((spawn) => Boolean(spawn.location))
      .map((spawn) => [spawn.locationId, spawn.location]),
  );
  const locations = [...locationNames.values()];
  const locationSummary = locations.length
    ? locations.slice(0, 2).join("、") + (locations.length > 2 ? "等" : "")
    : "出现地点未收录";
  const { health, damage, experience } = monster.stats;
  return (
    <CatalogueCard
      data-monster-id={monster.id}
      name={monster.name}
      english={monster.en}
      nativeId={monster.id}
      icon={monster.icon}
      iconFit="aspectFit"
      packId={monster.contentPack}
      detailLabel={`查看${monster.name}怪物详情`}
      onOpen={() => openDetail("monster", monster.id)}
      pin={{ pinned, onPin: () => onPin(monster.id) }}
      tags={
        <>
          {damage !== null && <Text className={common.tag}>伤害 {damage}</Text>}
          {experience !== null && (
            <Text className={common.tag}>经验 {experience}</Text>
          )}
        </>
      }
      metric={
        health === null ? undefined : (
          <Text className={styles.listHealth}>
            <Text className={styles.listHealthLabel}>生命</Text>{" "}
            {formatNumber(health, 3)}
          </Text>
        )
      }
      footer={<Text className={styles.footer}>{locationSummary}</Text>}
    />
  );
}

export default function MonstersListPage() {
  const {
    profile,
    error,
    loading,
    retry,
    preferences,
    storageError,
    togglePin,
  } = useMonsterCatalogue();
  const [query, setQuery] = useState<MonsterQuery>(defaultsMonsterQuery);
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  useListSession(() => {
    setQuery(defaultsMonsterQuery);
    setLimit(pageSize);
  });
  function update(patch: Partial<MonsterQuery>) {
    setQuery((current) => ({ ...current, ...patch }));
    setLimit(pageSize);
  }
  const { pinnedIds, selectedMods } = preferences;
  const results = useMemo(
    () => (profile ? queryMonsters(profile, query, pinnedIds) : null),
    [profile, query, pinnedIds],
  );
  const locations = useMemo(
    () => (profile ? monsterLocationChoices(profile) : []),
    [profile],
  );
  return (
    <Page detail>
      <Heading title="怪物图鉴" />
      <View className={common.search}>
        <View className={common.searchIcon} />
        <Input
          className={common.searchInput}
          aria-label="搜索怪物"
          placeholder="搜索名称、地点、掉落物或 ID"
          confirmType="search"
          value={query.search}
          onInput={(event) => update({ search: event.detail.value })}
        />
        {query.search && (
          <Button
            className={common.clearButton}
            aria-label="清除怪物搜索"
            onClick={() => update({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="怪物出现地点"
          value={query.locationId}
          options={[
            { value: "all", label: "全部地点" },
            ...locations.map((place) => ({
              value: place.id,
              label: place.label,
            })),
          ]}
          onChange={(locationId) => update({ locationId })}
        />
        {profile && (
          <CatalogueFilterPanel
            id="catalogue-condition-monsters"
            value={{
              contentPack: query.contentPack,
              dropItemId: query.dropItemId ?? "all",
            }}
            defaults={{
              contentPack: defaultsMonsterQuery.contentPack,
              dropItemId: defaultsMonsterQuery.dropItemId ?? "all",
            }}
            onApply={update}
          >
            {(draft, change) => (
              <>
                <CatalogueSourceGroup
                  label="怪物内容来源"
                  value={draft.contentPack}
                  packs={catalogueSourcePacks(
                    profile.contentPacks,
                    profile.items,
                  )}
                  onChange={(contentPack) => change({ contentPack })}
                />
                <SearchableOptions
                  label="掉落物筛选"
                  allLabel="全部掉落物"
                  options={monsterDropChoices(profile).map((drop) => ({
                    value: drop.id,
                    label: drop.label,
                  }))}
                  selected={draft.dropItemId}
                  onChange={(dropItemId) => change({ dropItemId })}
                />
              </>
            )}
          </CatalogueFilterPanel>
        )}
      </PlanningConditionRow>
      <View className={toolbarStyles.summary}>
        <Text>{modSelectionLabel(selectedMods)}</Text>
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      {results ? (
        <>
          <CatalogueResultToolbar count={results.total} />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶怪物">
                {results.pinned.map((monster) => (
                  <MonsterCard
                    key={monster.id}
                    monster={monster}
                    pinned
                    onPin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          {results.total === 0 ? (
            <View className={common.card}>
              <EmptyState
                title="没有符合条件的怪物"
                description="试试缩短关键词，或调整筛选条件。"
              />
              <Button
                className={common.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空怪物搜索与筛选"
                onClick={() => update(defaultsMonsterQuery)}
              >
                清空搜索与筛选 →
              </Button>
            </View>
          ) : (
            <View role="list" aria-label="怪物查询结果">
              {results.others.slice(0, limit).map((monster) => (
                <MonsterCard
                  key={monster.id}
                  monster={monster}
                  pinned={false}
                  onPin={togglePin}
                />
              ))}
            </View>
          )}
          <ListContinuation
            remaining={results.others.length - limit}
            onContinue={showMore}
          />
        </>
      ) : (
        <MonsterLoading error={error} loading={loading} retry={retry} />
      )}
    </Page>
  );
}
