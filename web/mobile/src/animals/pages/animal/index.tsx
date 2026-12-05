import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  animalEntityId,
  animalProduceMinimumFriendship,
  getAnimal,
  getAnimalProduct,
  selectAnimalProductValue,
} from "../../../../../core/domains/animals/catalogue";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
import { AnimalHero } from "../../../features/animals/hero";
import {
  maturityLabel,
  money,
  probability,
  productionCycleLabel,
  professionLabel,
} from "../../../features/animals/presentation";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import styles from "../../../ui/animals.module.scss";
import { DataNotes } from "../../../ui/data-notes";
import { AcquisitionSection } from "../../../ui/acquisition";

const harvestLabels = {
  drop: "拾取产物",
  tool: "使用工具收取",
  dig: "户外觅食",
  unknown: "收取方式尚未明确",
} as const;
export default function AnimalPage() {
  const router = useRouter();
  const {
    animalsProfile,
    animalsLoading,
    animalsError,
    ensureAnimals,
    retryAnimals,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureAnimals(loadAnimalsData));
  const id = decodeEntityParam(router.params.id);
  const animal = animalsProfile ? getAnimal(animalsProfile, id) : undefined;
  if (animalsError) {
    return (
      <Page detail>
        <EmptyState
          title="动物资料加载失败"
          description={animalsError}
          retry={retryAnimals}
        />
      </Page>
    );
  }
  if (!animalsProfile) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备动物资料"
          description={
            animalsLoading ? "读取饲养与产出资料…" : "准备读取动物资料…"
          }
        />
      </Page>
    );
  }
  if (!animal) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这种动物"
          description="请从动物图鉴重新进入，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  const pinId = animalEntityId(animal.id);
  const conditions = {
    professions: preferences.professions,
    bearKnowledge: preferences.bearKnowledge,
    artifactBook: preferences.artifactBook,
    selectedMods: preferences.selectedMods,
    artisanEvents: preferences.artisanEvents,
  };
  return (
    <Page detail>
      <View
        role="region"
        aria-label="动物核心信息"
        data-animal-detail-id={animal.id}
      >
        <AnimalHero
          name={animal.name}
          english={animal.en}
          nativeId={animal.id}
          icon={animal.icon}
          iconFit="aspectFit"
          packId={animal.contentPack}
          pinned={preferences.pinnedIds.includes(pinId)}
          onPin={() => togglePin(pinId)}
        />
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      <SectionTitle title="饲养资料" />
      <View className={styles.section}>
        <Fact label="所需建筑">{animal.housing.label}</Fact>
        <Fact label="成熟">{maturityLabel(animal.matureDays)}</Fact>
        <Fact label="产出周期">{productionCycleLabel(animal.produceDays)}</Fact>
        <Fact label="收取方式">
          {harvestLabels[animal.harvest.kind]}
          {animal.harvest.tool ? ` · ${animal.harvest.tool}` : ""}
        </Fact>
        <Fact label="可怀孕">{animal.canGetPregnant ? "是" : "否"}</Fact>
        <Fact label="放牧耗草">
          {animal.grassEatAmount > 0
            ? `每次 ${animal.grassEatAmount} 单位`
            : "不外出吃草"}
        </Fact>
        <Fact label="金色饼干">
          {animal.canEatGoldenCrackers ? "可喂食" : "不适用"}
        </Fact>
        <Fact label="基础出售价">
          {animal.saleBaseG === null
            ? "尚未明确"
            : money(animal.saleBaseG) + " g"}
        </Fact>
        {animal.friendshipForFasterProduce !== null && (
          <Fact label="加速友谊">{animal.friendshipForFasterProduce} 点</Fact>
        )}
        {animal.fasterProduceProfession && (
          <Fact label="加速职业">
            {professionLabel(animal.fasterProduceProfession)}
          </Fact>
        )}
        {animal.qualityProfession && (
          <Fact label="品质职业">
            {professionLabel(animal.qualityProfession)}
          </Fact>
        )}
      </View>
      <AcquisitionSection
        label="动物获取方式"
        groups={[
          {
            id: animal.id,
            label: animal.acquisition.summary,
            entries: [
              {
                id: animal.id,
                cost:
                  animal.purchasePriceG === null
                    ? null
                    : `${money(animal.purchasePriceG)} g`,
                notes: animal.acquisition.detail
                  ? [animal.acquisition.detail]
                  : [],
              },
            ],
          },
        ]}
      />
      <SectionTitle
        title="产物与产出条件"
        note={`${animal.produce.length} 条已收录规则`}
      />
      {animal.produce.some((rule) => rule.kind === "deluxe") && (
        <Text className={styles.note}>特殊产物还受心情、友谊和运气影响。</Text>
      )}
      {animal.produce.map((rule) => {
        const product = getAnimalProduct(animalsProfile, rule.productId);
        const productName = product
          ? selectAnimalProductValue(product, conditions).name
          : "";
        return (
          <View
            key={rule.id}
            className={styles.section}
            data-animal-produce-id={rule.id}
          >
            <Text className={styles.label}>
              {rule.kind === "ordinary" ? "普通产物" : "特殊产物候选"}
            </Text>
            {product ? (
              <Button
                className={styles.link}
                aria-label={`查看${productName}畜产品详情`}
                onClick={() => openDetail("animal-product", product.id)}
              >
                {productName} →
              </Button>
            ) : (
              <Text className={styles.text}>产物资料尚未收录</Text>
            )}
            {animalProduceMinimumFriendship(animal, rule) > 0 && (
              <Fact label="最低友谊">
                {animalProduceMinimumFriendship(animal, rule)} 点
              </Fact>
            )}
            {rule.condition !== null && (
              <Fact label="候选通过率">
                {probability(rule.conditionProbability)}
              </Fact>
            )}
          </View>
        );
      })}
      {animal.notes.length > 0 && (
        <>
          <SectionTitle title="饲养与产出说明" />
          <View className={styles.section}>
            {animal.notes.map((note, index) => (
              <Text className={styles.text} key={index}>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
      <DataNotes code={animal.id} />
    </Page>
  );
}
