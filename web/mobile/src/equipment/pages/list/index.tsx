import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  equipmentKinds,
  queryEquipment,
} from "../../../../../core/domains/equipment/catalogue";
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
import { CatalogueCard } from "../../../ui/catalogue-card";
import {
  equipmentSorts,
  kindLabel,
  rowAttributes,
  rowMetric,
} from "../../../features/equipment/presentation";
import styles from "../../../ui/mobile.module.scss";
import equipmentStyles from "../../../ui/equipment.module.scss";
const session = { scrollTop: 0, expanded: false };
function EquipmentRow({
  item,
  pinned,
  togglePin,
}: {
  item: Equipment;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  const summary = [rowMetric(item), rowAttributes(item)]
    .filter(Boolean)
    .join(" · ");
  return (
    <CatalogueCard
      data-equipment-id={item.id}
      name={item.name}
      english={item.en}
      icon={item.icon}
      packId={item.contentPack}
      detailLabel={`查看${item.name}装备详情`}
      onOpen={() => openDetail("equipment", item.id)}
      pin={{ pinned, onPin: () => togglePin(item.id) }}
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
    updateEquipmentQuery,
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
    ensureEquipment(loadEquipmentData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const results = useMemo(
    () =>
      equipmentProfile
        ? queryEquipment(
            equipmentProfile,
            preferences.equipmentQuery,
            preferences.pinnedIds,
          )
        : null,
    [equipmentProfile, preferences.equipmentQuery, preferences.pinnedIds],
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
          value={preferences.equipmentQuery.search}
          onInput={(event) =>
            updateEquipmentQuery({ search: event.detail.value })
          }
          confirmType="search"
        />
        {preferences.equipmentQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除装备搜索"
            onClick={() => updateEquipmentQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={equipmentStyles.tabs} role="group" aria-label="装备分类">
        {equipmentKinds.map((kind) => (
          <Button
            key={kind.value}
            className={
              equipmentStyles.tab +
              " " +
              (preferences.equipmentQuery.kind === kind.value
                ? equipmentStyles.active
                : "")
            }
            aria-label={"筛选" + kind.label + "装备"}
            aria-pressed={preferences.equipmentQuery.kind === kind.value}
            onClick={() => updateEquipmentQuery({ kind: kind.value })}
          >
            {kind.label}
          </Button>
        ))}
        <Button
          className={
            equipmentStyles.tab +
            " " +
            (preferences.equipmentQuery.kind === "all"
              ? equipmentStyles.active
              : "")
          }
          aria-label="筛选全部装备"
          aria-pressed={preferences.equipmentQuery.kind === "all"}
          onClick={() => updateEquipmentQuery({ kind: "all" })}
        >
          全部
        </Button>
      </View>
      <View className={styles.conditionBar}>
        <Text>
          {modSelectionLabel(preferences.selectedMods)} ·{" "}
          {kindLabel(preferences.equipmentQuery.kind)}
        </Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起装备筛选" : "展开装备筛选"}
          onClick={() => {
            const next = !expanded;
            session.expanded = next;
            setExpanded(next);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && equipmentProfile && (
        <View className={styles.filters}>
          <Choice
            label="装备内容来源"
            value={preferences.equipmentQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...equipmentProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateEquipmentQuery({ contentPack })}
          />
          <Choice
            label="装备结果排序"
            value={preferences.equipmentQuery.sort}
            options={equipmentSorts}
            onChange={(sort) => updateEquipmentQuery({ sort })}
          />
        </View>
      )}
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
                {results.pinned.map((item) => (
                  <EquipmentRow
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
            title={results.pinned.length ? "其它装备" : "装备列表"}
            note={"找到 " + results.total + " 件"}
          />
          <View role="list" aria-label="装备查询结果">
            {results.others.map((item) => (
              <EquipmentRow
                key={item.id}
                item={item}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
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
                  updateEquipmentQuery({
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
