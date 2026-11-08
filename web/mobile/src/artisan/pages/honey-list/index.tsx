import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { useMemo, useRef, useState } from "react";
import {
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
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import common from "../../../ui/mobile.module.scss";
import cardStyles from "../../../ui/catalogue-card.module.scss";

const session = { scrollTop: 0, expanded: false };
const sorts: readonly { value: HoneyQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
];

export default function HoneyListPage() {
  const {
    artisanProfile,
    artisanLoading,
    artisanError,
    ensureArtisan,
    retryArtisan,
    preferences,
    updateHoneyQuery,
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
    ensureArtisan(loadArtisanData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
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
            preferences.honeyQuery,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [artisanProfile, preferences.honeyQuery, conditions, preferences.pinnedIds],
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
          value={preferences.honeyQuery.search}
          confirmType="search"
          onInput={(event) => updateHoneyQuery({ search: event.detail.value })}
        />
        {preferences.honeyQuery.search && (
          <Button
            className={common.clearButton}
            aria-label="清除花蜜搜索"
            onClick={() => updateHoneyQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={common.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={common.linkButton}
          aria-label={expanded ? "收起花蜜筛选" : "展开花蜜筛选"}
          onClick={() => {
            session.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && artisanProfile && (
        <View className={common.filters}>
          <Choice
            label="花蜜内容来源"
            value={preferences.honeyQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...artisanProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateHoneyQuery({ contentPack })}
          />
          <Choice
            label="花蜜结果排序"
            value={preferences.honeyQuery.sort}
            options={sorts}
            onChange={(sort) => updateHoneyQuery({ sort })}
          />
        </View>
      )}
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
                {results.pinned.map((entry) => card(entry, true))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其他花蜜" : "花蜜列表"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="花蜜查询结果">
            {results.others.map((entry) => card(entry, false))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的花蜜"
                description="试试更短的关键词，或调整内容来源。"
              />
              <Button
                className={common.linkButton}
                onClick={() =>
                  updateHoneyQuery({ search: "", contentPack: "all" })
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
