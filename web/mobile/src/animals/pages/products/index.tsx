import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsAnimalProductQuery } from "../../../../../core/domains/animals/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";

import { useMemo } from "react";
import { queryAnimalProducts } from "../../../../../core/domains/animals/catalogue";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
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
import { producerSummary } from "../../../features/animals/presentation";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/animals.module.scss";

export default function AnimalProductsPage() {
  const {
    animalsProfile,
    animalsLoading,
    animalsError,
    ensureAnimals,
    retryAnimals,
    preferences,
    queries,
    updateAnimalProductQuery,
    togglePin,
    storageError,
  } = useMobile();
  useListSession(() => {
    ensureAnimals(loadAnimalsData);
    updateAnimalProductQuery({ ...defaultsAnimalProductQuery });
  });
  const query = queries.animalProductQuery;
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
        nativeId={product.id}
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
      <PlanningConditionRow>
        <Choice
          compact
          label="来源动物"
          value={query.animalId}
          options={[
            { value: "all", label: "全部动物" },
            ...(animalsProfile?.animals ?? [])
              .filter((animal) =>
                animalsProfile?.products.some((product) =>
                  product.animalIds.includes(animal.id),
                ),
              )
              .map((animal) => ({ value: animal.id, label: animal.name })),
          ]}
          onChange={(animalId) => updateAnimalProductQuery({ animalId })}
        />
        {animalsProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-animal-products"
            packs={catalogueSourcePacks(
              animalsProfile.contentPacks,
              animalsProfile.products,
            )}
            value={query.contentPack}
            onApply={(contentPack) => updateAnimalProductQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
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
                  updateAnimalProductQuery({
                    ...defaultsAnimalProductQuery,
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
