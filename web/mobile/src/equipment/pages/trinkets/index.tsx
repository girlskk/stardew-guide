import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsTrinketQuery } from "../../../../../core/domains/equipment/trinkets";
import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo } from "react";

import { queryTrinkets } from "../../../../../core/domains/equipment/trinkets";
import type { Equipment } from "../../../../../core/domains/equipment/contracts";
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
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import { saleText } from "../../../features/equipment/presentation";
import styles from "../../../ui/mobile.module.scss";
function TrinketCard({
  item,
  pinned,
  togglePin,
}: {
  item: Equipment;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  const price = item.sale.price;
  const summary =
    item.trinket?.slot === "weapon-keychain"
      ? (item.trinket.usage[0]?.text ?? item.description)
      : item.description;
  return (
    <CatalogueCard
      data-trinket-id={item.id}
      name={item.name}
      english={item.en}
      nativeId={item.id}
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}饰品详情`}
      onOpen={() => openDetail("equipment", item.id)}
      pin={{ pinned, onPin: () => togglePin(item.id) }}
      metric={
        item.sale.status === "known" && price !== null ? (
          <CataloguePrice range={[price, price]} />
        ) : (
          <Text className={styles.price}>{saleText(item)}</Text>
        )
      }
      footer={<Text>{summary || "效果见详情"}</Text>}
    />
  );
}
export default function TrinketsPage() {
  const {
    equipmentProfile,
    equipmentLoading,
    equipmentError,
    ensureEquipment,
    retryEquipment,
    preferences,
    queries,
    updateTrinketQuery,
    togglePin,
    storageError,
  } = useMobile();
  useListSession(() => {
    ensureEquipment(loadEquipmentData);
    updateTrinketQuery({ ...defaultsTrinketQuery });
  });
  const results = useMemo(
    () =>
      equipmentProfile
        ? queryTrinkets(
            equipmentProfile,
            queries.trinketQuery,
            preferences.pinnedIds,
          )
        : null,
    [equipmentProfile, queries.trinketQuery, preferences.pinnedIds],
  );
  return (
    <Page detail>
      <Heading title="饰品图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          aria-label="搜索饰品"
          placeholder="搜索中文名、英文名或原生物品 ID"
          value={queries.trinketQuery.search}
          onInput={(event) =>
            updateTrinketQuery({ search: event.detail.value })
          }
          confirmType="search"
        />
        {queries.trinketQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除饰品搜索"
            onClick={() => updateTrinketQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="重铸条件"
          value={queries.trinketQuery.reforge}
          options={[
            { value: "all" as const, label: "全部重铸条件" },
            ...[
              { value: "eligible" as const, label: "可重铸" },
              { value: "conditional" as const, label: "满足条件可重铸" },
              { value: "ineligible" as const, label: "不可重铸" },
              { value: "unknown" as const, label: "尚未明确" },
            ].filter((option) =>
              equipmentProfile?.items.some(
                (item) =>
                  item.kind === "trinket" &&
                  item.trinket?.reforge.status === option.value,
              ),
            ),
          ]}
          onChange={(reforge) => updateTrinketQuery({ reforge })}
        />
        {equipmentProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-trinkets"
            packs={catalogueSourcePacks(
              equipmentProfile.contentPacks,
              equipmentProfile.items.filter(({ kind }) => kind === "trinket"),
            )}
            value={queries.trinketQuery.contentPack}
            onApply={(contentPack) => updateTrinketQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
      {storageError && <Notice>{storageError}</Notice>}
      {!equipmentProfile && !equipmentError && (
        <EmptyState
          title="正在准备饰品图鉴"
          description={
            equipmentLoading ? "读取饰品与重铸资料…" : "正在准备读取饰品资料…"
          }
        />
      )}
      {equipmentError && (
        <EmptyState
          title="饰品资料加载失败"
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
              <View role="list" aria-label="置顶饰品">
                {results.pinned.map((item) => (
                  <TrinketCard
                    key={item.id}
                    item={item}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="饰品查询结果">
            {results.others.map((item) => (
              <TrinketCard
                key={item.id}
                item={item}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的饰品"
                description="试试更短的关键词，或调整来源。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                aria-label="清空饰品搜索与筛选"
                onClick={() =>
                  updateTrinketQuery({
                    ...defaultsTrinketQuery,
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
