import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  CatalogueSourcePanel,
  catalogueSourcePacks,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsHoneyQuery } from "../../../../../core/domains/artisan/honey";
import { Button, Input, Text, View } from "@tarojs/components";

import { useCallback, useMemo, useState } from "react";
import {
  honeyEntries,
  queryHoney,
  type HoneyListEntry,
  type HoneyQuery,
} from "../../../../../core/domains/artisan/honey";
import { loadArtisanData } from "../../data";
import { useMobile } from "../../../platform/state";
import { referenceName } from "../../../features/artisan/presentation";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import {
  Choice,
  EmptyState,
  Heading,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import common from "../../../ui/mobile.module.scss";
import cardStyles from "../../../ui/catalogue-card.module.scss";
import { ListContinuation } from "../../../ui/list-continuation";

const pageSize = 36;

const seasons: readonly { value: HoneyQuery["season"]; label: string }[] = [
  { value: "all", label: "全部季节" },
  { value: "spring", label: "春季" },
  { value: "summer", label: "夏季" },
  { value: "fall", label: "秋季" },
  { value: "winter", label: "冬季" },
];

export default function HoneyListPage() {
  const {
    artisanProfile,
    artisanLoading,
    artisanError,
    ensureArtisan,
    retryArtisan,
    preferences,
    queries,
    updateHoneyQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateHoneyQuery>[0]) {
    updateHoneyQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureArtisan(loadArtisanData);
    updateQuery({ ...defaultsHoneyQuery });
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
        ? queryHoney(
            artisanProfile,
            queries.honeyQuery,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [artisanProfile, queries.honeyQuery, conditions, preferences.pinnedIds],
  );
  const honeySources = useMemo(
    () =>
      artisanProfile
        ? catalogueSourcePacks(
            artisanProfile.contentPacks,
            honeyEntries(artisanProfile),
          )
        : [],
    [artisanProfile],
  );
  const references = useMemo(
    () => new Map(artisanProfile?.references.map((row) => [row.id, row]) ?? []),
    [artisanProfile],
  );
  const items = useMemo(
    () => new Map(artisanProfile?.items.map((row) => [row.id, row]) ?? []),
    [artisanProfile],
  );
  const card = (entry: HoneyListEntry, pinned: boolean) => {
    const machines = [
      ...new Set(entry.branches.map((branch) => branch.machineName)),
    ];
    const nearby = entry.branches.some(
      (branch) => branch.inputRole === "nearby-flower",
    );
    const inputs = [
      ...new Set(
        entry.branches.flatMap((branch) =>
          branch.cases.flatMap((row) =>
            row.input.itemId === null ? [] : [row.input.itemId],
          ),
        ),
      ),
    ];
    const source = nearby
      ? entry.preserve === null
        ? "无附近蜜源"
        : "蜜源：" + referenceName(entry.preserve, references, items)
      : inputs.length
        ? "原料：" +
          inputs
            .slice(0, 2)
            .map((id) => referenceName(id, references, items))
            .join("、") +
          (inputs.length > 2 ? "等" : "")
        : "生产来源尚未核实";
    return (
      <CatalogueCard
        key={entry.id}
        data-honey-id={entry.id}
        data-honey-available={String(entry.available)}
        name={entry.name}
        english={entry.en}
        nativeId={entry.item.id}
        icon={entry.item.icon}
        packId={entry.contentPack}
        detailLabel={`查看${entry.name}花蜜详情`}
        onOpen={() => openDetail("honey", entry.id)}
        pin={{ pinned, onPin: () => togglePin(entry.id) }}
        metric={
          entry.priceRange ? (
            <CataloguePrice range={entry.priceRange} />
          ) : (
            <Text className={common.price}>售价尚未核实</Text>
          )
        }
        footer={
          <Text className={cardStyles.oneLine}>
            {machines.join("、") || "设备尚未核实"} · {source}
            {entry.available ? "" : " · 需满足生产条件"}
          </Text>
        }
      />
    );
  };
  return (
    <Page detail>
      <Heading title="花蜜图鉴" />
      <View className={common.search}>
        <View className={common.searchIcon} />
        <Input
          className={common.searchInput}
          placeholder="搜索名称、蜜源或原生物品 ID"
          aria-label="搜索花蜜"
          value={queries.honeyQuery.search}
          confirmType="search"
          onInput={(event) => updateQuery({ search: event.detail.value })}
        />
        {queries.honeyQuery.search && (
          <Button
            className={common.clearButton}
            aria-label="清除花蜜搜索"
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="蜜源花生长季节"
          value={queries.honeyQuery.season}
          options={seasons}
          onChange={(season) => updateQuery({ season })}
        />
        {artisanProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-honey"
            packs={honeySources}
            value={queries.honeyQuery.contentPack}
            onApply={(contentPack) => updateQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
      {storageError && <Notice>{storageError}</Notice>}
      {!artisanProfile && !artisanError && (
        <EmptyState
          title="正在准备花蜜图鉴"
          description={
            artisanLoading ? "读取蜂蜜、蜜源与生产资料…" : "准备读取花蜜资料…"
          }
        />
      )}
      {artisanError && (
        <EmptyState
          title="花蜜资料加载失败"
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
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶花蜜">
                {results.pinned
                  .slice(0, limit)
                  .map((entry) => card(entry, true))}
              </View>
            </>
          )}
          <View role="list" aria-label="花蜜查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((entry) => card(entry, false))}
          </View>
          <ListContinuation
            remaining={results.total - limit}
            onContinue={showMore}
          />
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的花蜜"
                description="试试更短的关键词，或调整筛选条件。"
              />
              <Button
                className={common.linkButton}
                onClick={() => updateQuery(defaultsHoneyQuery)}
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
