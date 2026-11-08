import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { queryTrinkets } from "../../../../../core/domains/equipment/trinkets";
import type { Equipment } from "../../../../../core/domains/equipment/contracts";
import { loadEquipmentData } from "../../data";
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
import { saleText } from "../../../features/equipment/presentation";
import styles from "../../../ui/mobile.module.scss";
const session = { scrollTop: 0, expanded: false };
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
    updateTrinketQuery,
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
    ensureEquipment(loadEquipmentData);
    if (scroll.current > 0)
      void Taro.pageScrollTo({ scrollTop: scroll.current, duration: 0 });
  });
  const results = useMemo(
    () =>
      equipmentProfile
        ? queryTrinkets(
            equipmentProfile,
            preferences.trinketQuery,
            preferences.pinnedIds,
          )
        : null,
    [equipmentProfile, preferences.trinketQuery, preferences.pinnedIds],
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
          value={preferences.trinketQuery.search}
          onInput={(event) =>
            updateTrinketQuery({ search: event.detail.value })
          }
          confirmType="search"
        />
        {preferences.trinketQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除饰品搜索"
            onClick={() => updateTrinketQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)} · 饰品</Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起饰品筛选" : "展开饰品筛选"}
          onClick={() => {
            session.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && equipmentProfile && (
        <View className={styles.filters}>
          <Choice
            label="饰品内容来源"
            value={preferences.trinketQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...equipmentProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateTrinketQuery({ contentPack })}
          />
          <Choice
            label="饰品结果排序"
            value={preferences.trinketQuery.sort}
            options={[
              { value: "name", label: "按名称排序" },
              { value: "sale-desc", label: "基础出售参考从高到低" },
            ]}
            onChange={(sort) => updateTrinketQuery({ sort })}
          />
        </View>
      )}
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
          <SectionTitle
            title={results.pinned.length ? "其它饰品" : "饰品列表"}
            note={"找到 " + results.total + " 件"}
          />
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
                  updateTrinketQuery({ search: "", contentPack: "all" })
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
