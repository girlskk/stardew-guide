import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { defaultsAnimalQuery } from "../../../../../core/domains/animals/catalogue";
import { Button, Input, Text, View } from "@tarojs/components";

import { useMemo } from "react";
import {
  animalEntityId,
  queryAnimals,
} from "../../../../../core/domains/animals/catalogue";
import type { Animal } from "../../../../../core/domains/animals/contracts";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
import { CatalogueCard } from "../../../ui/catalogue-card";
import {
  Choice,
  EmptyState,
  Heading,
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
      nativeId={animal.id}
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
    queries,
    updateAnimalQuery,
    togglePin,
    storageError,
  } = useMobile();
  useListSession(() => {
    ensureAnimals(loadAnimalsData);
    updateAnimalQuery({ ...defaultsAnimalQuery });
  });
  const query = queries.animalQuery;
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
      <PlanningConditionRow>
        <Choice
          compact
          label="所需建筑"
          value={query.housingId}
          options={[
            { value: "all", label: "全部建筑" },
            ...Array.from(
              new Map(
                (animalsProfile?.animals ?? []).map((animal) => [
                  animal.housing.id,
                  { value: animal.housing.id, label: animal.housing.label },
                ]),
              ).values(),
            ),
          ]}
          onChange={(housingId) => updateAnimalQuery({ housingId })}
        />
        {animalsProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-animals"
            packs={catalogueSourcePacks(
              animalsProfile.contentPacks,
              animalsProfile.animals,
            )}
            value={query.contentPack}
            onApply={(contentPack) => updateAnimalQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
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
                  updateAnimalQuery({
                    ...defaultsAnimalQuery,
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
