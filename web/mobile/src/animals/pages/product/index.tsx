import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  getAnimal,
  getAnimalProduct,
  selectAnimalProductPrices,
  selectAnimalProductValue,
} from "../../../../../core/domains/animals/catalogue";
import { loadAnimalsData } from "../../data";
import { useMobile } from "../../../platform/state";
import { AnimalHero } from "../../../features/animals/hero";
import { buffAttributeLabel, buffDurationLabel } from "../../../ui/buff-labels";
import {
  decodeEntityParam,
  EmptyState,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { QualityTable } from "../../../ui/quality-table";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/animals.module.scss";

export default function AnimalProductPage() {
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
  const product = animalsProfile
    ? getAnimalProduct(animalsProfile, id)
    : undefined;
  if (animalsError)
    return (
      <Page detail>
        <EmptyState
          title="畜产品资料加载失败"
          description={animalsError}
          retry={retryAnimals}
        />
      </Page>
    );
  if (!animalsProfile)
    return (
      <Page detail>
        <EmptyState
          title="正在准备畜产品资料"
          description={
            animalsLoading ? "读取产物、品质与食用效果…" : "准备读取畜产品资料…"
          }
        />
      </Page>
    );
  if (!product)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这种畜产品"
          description="请从畜产品图鉴重新进入，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  const conditions = {
    professions: preferences.professions,
    bearKnowledge: preferences.bearKnowledge,
    artifactBook: preferences.artifactBook,
    selectedMods: preferences.selectedMods,
    artisanEvents: preferences.artisanEvents,
  };
  const value = selectAnimalProductValue(product, conditions);
  const prices = selectAnimalProductPrices(product, conditions);
  const producers = product.animalIds.flatMap((id) => {
    const animal = getAnimal(animalsProfile, id);
    return animal ? [animal] : [];
  });
  return (
    <Page detail>
      <View
        role="region"
        aria-label="畜产品核心信息"
        data-animal-product-detail-id={product.id}
      >
        <AnimalHero
          name={value.name}
          english={product.en}
          icon={product.icon}
          packId={product.contentPack}
          pinned={preferences.pinnedIds.includes(product.id)}
          onPin={() => togglePin(product.id)}
        />
        {value.description && (
          <Text className={styles.text}>{value.description}</Text>
        )}
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      <QualityTable
        icon={product.icon}
        prices={prices}
        restoration={value.restoration}
        professionIndicators={[
          {
            id: "0",
            label: "牧场主",
            active: preferences.professions.farming.level5 === "0",
          },
          {
            id: "1",
            label: "农耕人",
            active: preferences.professions.farming.level5 === "1",
          },
          ...(product.artifactBookEligible
            ? [
                {
                  id: "artifact-book",
                  label: "古物鉴定指南",
                  active: preferences.artifactBook,
                },
              ]
            : []),
        ]}
      />
      {value.restoration === null && (
        <Text className={styles.note}>不可食用，能量与生命恢复不适用。</Text>
      )}
      {value.buffs.length > 0 && (
        <>
          <SectionTitle title="食用增益" />
          <View className={styles.section}>
            {value.buffs.map((buff) => (
              <View key={buff.id} className={styles.rule}>
                {Object.entries(buff.attributes).map(([attribute, amount]) => (
                  <Text key={attribute} className={styles.text}>
                    {buffAttributeLabel(attribute, amount)}
                  </Text>
                ))}
                <Text className={styles.note}>
                  {buffDurationLabel(buff.duration)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
      <SectionTitle title="来源动物" note={`${producers.length} 种`} />
      <View className={styles.section}>
        {producers.length ? (
          producers.map((animal) => (
            <Button
              key={animal.id}
              className={styles.link}
              aria-label={`查看${animal.name}动物详情`}
              onClick={() => openDetail("animal", animal.id)}
            >
              {animal.name} →
            </Button>
          ))
        ) : (
          <Text className={styles.text}>来源动物资料尚未明确。</Text>
        )}
      </View>
      {product.artisan.length > 0 && (
        <>
          <SectionTitle title="工匠加工产物" />
          <View className={styles.section}>
            {product.artisan.map((item) => (
              <Button
                key={item.id}
                className={styles.link}
                aria-label={`查看${item.name}工匠物品详情`}
                onClick={() => openDetail("artisan", item.id)}
              >
                {item.name} →
              </Button>
            ))}
          </View>
        </>
      )}
      {product.notes.length > 0 && (
        <>
          <SectionTitle title="产物说明" />
          <View className={styles.section}>
            {product.notes.map((note, index) => (
              <Text key={index} className={styles.text}>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
      <Text className={common.code}>原生物品 ID · {product.id}</Text>
    </Page>
  );
}
