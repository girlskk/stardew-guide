import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsEquipmentQuery } from "../../../../../core/domains/equipment/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  equipmentKinds,
  queryEquipment,
} from "../../../../../core/domains/equipment/catalogue";
import type { Equipment } from "../../../../../core/domains/equipment/contracts";
import { weaponRating } from "../../../../../core/domains/equipment/rating";
import { loadEquipmentData } from "../../data";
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
import { CatalogueCard } from "../../../ui/catalogue-card";
import { ListContinuation } from "../../../ui/list-continuation";
import {
  equipmentSorts,
  kindLabel,
  rowAttributes,
  rowMetric,
} from "../../../features/equipment/presentation";
import styles from "../../../ui/mobile.module.scss";
import { SortCycle } from "../../../ui/list-toolbar";
import equipmentStyles from "../../../ui/equipment.module.scss";

const pageSize = 36;

function EquipmentRow({
  item,
  pinned,
  togglePin,
  showKind,
}: {
  item: Equipment;
  pinned: boolean;
  togglePin: (id: string) => void;
  showKind: boolean;
}) {
  const rating = weaponRating(item);
  const summary = [rowMetric(item), rowAttributes(item)]
    .filter(Boolean)
    .join(" · ");
  return (
    <CatalogueCard
      data-equipment-id={item.id}
      name={item.name}
      english={item.en}
      nativeId={item.id}
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}装备详情`}
      onOpen={() => openDetail("equipment", item.id)}
      pin={{ pinned, onPin: () => togglePin(item.id) }}
      tags={
        showKind ? (
          <Text
            className={styles.tag}
            aria-label={`装备分类：${kindLabel(item.kind)}`}
            data-equipment-kind={item.kind}
          >
            {kindLabel(item.kind)}
          </Text>
        ) : undefined
      }
      metric={
        rating ? (
          <View
            className={equipmentStyles.ratingMetric}
            aria-label="武器参考评分"
          >
            <Text className={equipmentStyles.ratingCaption}>参考评分</Text>
            <Text className={equipmentStyles.ratingValue}>
              {rating.score}
              <Text className={equipmentStyles.ratingUnit}>/100</Text>
            </Text>
          </View>
        ) : undefined
      }
      footer={<Text>{summary}</Text>}
    />
  );
}
export default function EquipmentListPage() {
  const {
    equipmentProfile,
    equipmentError,
    equipmentLoading,
    ensureEquipment,
    retryEquipment,
    preferences,
    queries,
    updateEquipmentQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateEquipmentQuery>[0]) {
    updateEquipmentQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureEquipment(loadEquipmentData);
    updateQuery({ ...defaultsEquipmentQuery, kind: "all" });
  });
  const results = useMemo(
    () =>
      equipmentProfile
        ? queryEquipment(
            equipmentProfile,
            queries.equipmentQuery,
            preferences.pinnedIds,
          )
        : null,
    [equipmentProfile, queries.equipmentQuery, preferences.pinnedIds],
  );
  return (
    <Page detail>
      <Heading title="装备图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或原生物品 ID"
          aria-label="搜索装备"
          value={queries.equipmentQuery.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
        />
        {queries.equipmentQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除装备搜索"
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="装备分类"
          value={queries.equipmentQuery.kind}
          options={[
            { value: "all" as const, label: "全部装备" },
            ...equipmentKinds,
          ]}
          onChange={(kind) => updateQuery({ kind })}
        />
        {equipmentProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-equipment"
            packs={catalogueSourcePacks(
              equipmentProfile.contentPacks,
              equipmentProfile.items.filter(({ kind }) => kind !== "trinket"),
            )}
            value={queries.equipmentQuery.contentPack}
            onApply={(contentPack) => updateQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar
        count={results?.total ?? 0}
        sortControl={
          <SortCycle
            label="装备结果排序"
            value={queries.equipmentQuery.sort}
            options={equipmentSorts}
            onChange={(sort) => updateQuery({ sort })}
          />
        }
      />
      {storageError && <Notice>{storageError}</Notice>}
      {!equipmentProfile && !equipmentError && (
        <EmptyState
          title="正在准备装备图鉴"
          description={
            equipmentLoading ? "读取装备与来源资料…" : "正在准备读取装备资料…"
          }
        />
      )}
      {equipmentError && (
        <EmptyState
          title="装备资料加载失败"
          description={equipmentError}
          retry={retryEquipment}
        />
      )}
      {results && (
        <>
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={results.pinned.length + " 件"}
              />
              <View role="list" aria-label="置顶装备">
                {results.pinned.slice(0, limit).map((item) => (
                  <EquipmentRow
                    key={item.id}
                    item={item}
                    pinned
                    togglePin={togglePin}
                    showKind={queries.equipmentQuery.kind === "all"}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="装备查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((item) => (
                <EquipmentRow
                  key={item.id}
                  item={item}
                  pinned={false}
                  togglePin={togglePin}
                  showKind={queries.equipmentQuery.kind === "all"}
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
                title="没有符合条件的装备"
                description="试试更短的关键词，或调整分类与来源。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                aria-label="清空装备搜索与筛选"
                onClick={() =>
                  updateQuery({
                    search: "",
                    kind: "all",
                    contentPack: "all",
                  })
                }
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
