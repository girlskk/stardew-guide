import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { useMemo, useRef, useState } from "react";
import { queryAnimalProducts } from "../../../../../core/domains/animals/catalogue";
import type { AnimalProductQuery } from "../../../../../core/domains/animals/contracts";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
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
import { producerSummary } from "../../../features/animals/presentation";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/animals.module.scss";

const session = { scrollTop: 0, expanded: false };
const sorts: readonly { value: AnimalProductQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-desc", label: "售价从高到低" },
  { value: "price-asc", label: "售价从低到高" },
];
export default function AnimalProductsPage() {
  const {
    animalsProfile,
    animalsLoading,
    animalsError,
    ensureAnimals,
    retryAnimals,
    preferences,
    updateAnimalProductQuery,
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
    ensureAnimals(loadAnimalsData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const query = preferences.animalProductQuery;
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      bearKnowledge: preferences.bearKnowledge,
      artifactBook: preferences.artifactBook,
      selectedMods: preferences.selectedMods,
      artisanEvents: preferences.artisanEvents,
    }),
    [
      preferences.professions,
      preferences.bearKnowledge,
      preferences.artifactBook,
      preferences.selectedMods,
      preferences.artisanEvents,
    ],
  );
  const results = useMemo(
    () =>
      animalsProfile
        ? queryAnimalProducts(
            animalsProfile,
            query,
            conditions,
            preferences.pinnedIds,
          )
        : null,
    [animalsProfile, query, conditions, preferences.pinnedIds],
  );
  const animals = useMemo(
    () =>
      new Map(
        animalsProfile?.animals.map((animal) => [animal.id, animal]) ?? [],
      ),
    [animalsProfile],
  );
  const card = (
    entry: NonNullable<typeof results>["others"][number],
    pinned: boolean,
  ) => {
    const { product, value, prices } = entry;
    return (
      <CatalogueCard
        key={product.id}
        data-animal-product-id={product.id}
        name={value.name}
        english={product.en}
        icon={product.icon}
        packId={product.contentPack}
        detailLabel={`查看${value.name}畜产品详情`}
        onOpen={() => openDetail("animal-product", product.id)}
        pin={{ pinned, onPin: () => togglePin(product.id) }}
        metric={
          <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
        }
        footer={
          <Text className={styles.summary}>
            {producerSummary(product.animalIds, animals)}
          </Text>
        }
      />
    );
  };
  return (
    <Page detail>
      <Heading title="畜产品图鉴" />
      <View className={common.search}>
        <View className={common.searchIcon} />
        <Input
          className={common.searchInput}
          placeholder="搜索中文名、英文名或原生物品 ID"
          aria-label="搜索畜产品"
          value={query.search}
          confirmType="search"
          onInput={(event) =>
            updateAnimalProductQuery({ search: event.detail.value })
          }
        />
        {query.search && (
          <Button
            className={common.clearButton}
            aria-label="清除畜产品搜索"
            onClick={() => updateAnimalProductQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={common.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={common.linkButton}
          aria-label={expanded ? "收起畜产品筛选" : "展开畜产品筛选"}
          onClick={() => {
            session.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && animalsProfile && (
        <View className={common.filters}>
          <Choice
            label="畜产品内容来源"
            value={query.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...animalsProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) =>
              updateAnimalProductQuery({ contentPack })
            }
          />
          <Choice
            label="畜产品结果排序"
            value={query.sort}
            options={sorts}
            onChange={(sort) => updateAnimalProductQuery({ sort })}
          />
        </View>
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!animalsProfile && !animalsError && (
        <EmptyState
          title="正在准备畜产品图鉴"
          description={
            animalsLoading ? "读取动物产物与品质资料…" : "准备读取畜产品资料…"
          }
        />
      )}
      {animalsError && (
        <EmptyState
          title="畜产品资料加载失败"
          description={animalsError}
          retry={retryAnimals}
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
              <View role="list" aria-label="置顶畜产品">
                {results.pinned.map((entry) => card(entry, true))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其他畜产品" : "畜产品列表"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="畜产品查询结果">
            {results.others.map((entry) => card(entry, false))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的畜产品"
                description="试试更短的关键词，或调整内容来源。"
              />
              <Button
                className={common.linkButton}
                onClick={() =>
                  updateAnimalProductQuery({ search: "", contentPack: "all" })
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
