import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { useMemo, useRef, useState } from "react";
import {
  animalEntityId,
  queryAnimals,
} from "../../../../../core/domains/animals/catalogue";
import type {
  Animal,
  AnimalQuery,
} from "../../../../../core/domains/animals/contracts";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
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
import {
  money,
  productionSummary,
} from "../../../features/animals/presentation";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/animals.module.scss";

const session = { scrollTop: 0, expanded: false };
const sorts: readonly { value: AnimalQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "purchase-asc", label: "购买参考从低到高" },
  { value: "maturity-asc", label: "成年时间从短到长" },
];
function AnimalCard({
  animal,
  pinned,
  onPin,
}: {
  animal: Animal;
  pinned: boolean;
  onPin: () => void;
}) {
  return (
    <CatalogueCard
      data-animal-id={animal.id}
      name={animal.name}
      english={animal.en}
      icon={animal.icon}
      iconFit="aspectFit"
      packId={animal.contentPack}
      detailLabel={`查看${animal.name}动物详情`}
      onOpen={() => openDetail("animal", animal.id)}
      pin={{ pinned, onPin }}
      tags={<Text className={common.tag}>{animal.housing.label}</Text>}
      metric={
        animal.purchasePriceG !== null && (
          <View className={styles.metric}>
            <Text className={common.price}>
              {money(animal.purchasePriceG)}
              <Text className={common.priceUnit}>g</Text>
            </Text>
            <Text className={styles.caption}>购买参考</Text>
          </View>
        )
      }
      footer={
        <Text className={styles.summary}>{productionSummary(animal)}</Text>
      }
    />
  );
}
export default function AnimalsListPage() {
  const {
    animalsProfile,
    animalsLoading,
    animalsError,
    ensureAnimals,
    retryAnimals,
    preferences,
    updateAnimalQuery,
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
  const query = preferences.animalQuery;
  const results = useMemo(
    () =>
      animalsProfile
        ? queryAnimals(animalsProfile, query, preferences.pinnedIds)
        : null,
    [animalsProfile, query, preferences.pinnedIds],
  );
  return (
    <Page detail>
      <Heading title="动物图鉴" />
      <View className={common.search}>
        <View className={common.searchIcon} />
        <Input
          className={common.searchInput}
          placeholder="搜索中文名、英文名或原生动物 ID"
          aria-label="搜索动物"
          value={query.search}
          confirmType="search"
          onInput={(event) => updateAnimalQuery({ search: event.detail.value })}
        />
        {query.search && (
          <Button
            className={common.clearButton}
            aria-label="清除动物搜索"
            onClick={() => updateAnimalQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={common.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={common.linkButton}
          aria-label={expanded ? "收起动物筛选" : "展开动物筛选"}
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
            label="动物内容来源"
            value={query.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...animalsProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateAnimalQuery({ contentPack })}
          />
          <Choice
            label="动物结果排序"
            value={query.sort}
            options={sorts}
            onChange={(sort) => updateAnimalQuery({ sort })}
          />
        </View>
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!animalsProfile && !animalsError && (
        <EmptyState
          title="正在准备动物图鉴"
          description={
            animalsLoading ? "读取动物、饲养与产物资料…" : "准备读取动物资料…"
          }
        />
      )}
      {animalsError && (
        <EmptyState
          title="动物资料加载失败"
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
              <View role="list" aria-label="置顶动物">
                {results.pinned.map((animal) => (
                  <AnimalCard
                    key={animal.id}
                    animal={animal}
                    pinned
                    onPin={() => togglePin(animalEntityId(animal.id))}
                  />
                ))}
              </View>
            </>
          )}
          <SectionTitle
            title={results.pinned.length ? "其他动物" : "动物列表"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="动物查询结果">
            {results.others.map((animal) => (
              <AnimalCard
                key={animal.id}
                animal={animal}
                pinned={false}
                onPin={() => togglePin(animalEntityId(animal.id))}
              />
            ))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的动物"
                description="试试更短的关键词，或调整内容来源。"
              />
              <Button
                className={common.linkButton}
                onClick={() =>
                  updateAnimalQuery({ search: "", contentPack: "all" })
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
