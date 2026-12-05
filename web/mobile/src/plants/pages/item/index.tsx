import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import { useEffect, useMemo } from "react";
import {
  getPlantItem,
  plantProductionForItem,
  selectPlantPrices,
} from "../../../../../core/domains/plants/catalogue";
import {
  cropQualityCells,
  summarizePlantingGrowth,
} from "../../../../../core/domains/crops/catalogue";
import { loadPlantsData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  ItemIcon,
  Notice,
  openDetail,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { QualityTable } from "../../../ui/quality-table";
import { buffAttributeLabel, buffDurationLabel } from "../../../ui/buff-labels";
import { GrowthEffectTags } from "../../../features/crops/growth";
import { growthSummaryText } from "../../../features/crops/labels";
import { plantMembershipLabels } from "../../../features/plants/presentation";
import styles from "../../../ui/mobile.module.scss";
import plantStyles from "../../../ui/plants.module.scss";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
export default function PlantItemPage() {
  const router = useRouter();
  const id = decodeEntityParam(router.params.id);
  const {
    plantsProfile,
    plantsLoading,
    plantsError,
    ensurePlants,
    retryPlants,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensurePlants(loadPlantsData));
  const item = plantsProfile ? getPlantItem(plantsProfile, id) : undefined;
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      plantingSettings: preferences.plantingSettings,
      bearKnowledge: preferences.bearKnowledge,
    }),
    [
      preferences.professions,
      preferences.plantingSettings,
      preferences.bearKnowledge,
    ],
  );
  useEffect(() => {
    if (item && item.detail.kind !== "plant-item") {
      void Taro.redirectTo({
        url:
          (item.detail.kind === "crop"
            ? "/crop/pages/crop/index"
            : "/forage/pages/item/index") +
          "?id=" +
          encodeURIComponent(item.detail.id.slice(3)),
      }).catch(() => {
        void Taro.showToast({
          title: "详情打开失败，请返回后重试",
          icon: "none",
        });
      });
    }
  }, [item]);
  if (!plantsProfile && !plantsError) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备植物物品"
          description={
            plantsLoading ? "正在读取售价、食用与来源…" : "正在准备读取资料…"
          }
        />
      </Page>
    );
  }
  if (plantsError) {
    return (
      <Page detail>
        <EmptyState
          title="植物资料加载失败"
          description={plantsError}
          retry={retryPlants}
        />
      </Page>
    );
  }
  if (!item || !plantsProfile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项物品"
          description="请返回分类查询，或在“我的”调整 Mod。"
        />
      </Page>
    );
  }
  if (item.detail.kind !== "plant-item") {
    return (
      <Page detail>
        <EmptyState
          title="正在打开物品详情"
          description="转到这项物品共用的详情页面。"
        />
      </Page>
    );
  }
  const growth = item.annual
    ? summarizePlantingGrowth(
        item.annual.plantings,
        preferences.professions,
        preferences.plantingSettings,
        plantsProfile.fertilizers,
      )
    : null;
  const producers = item.producerIds.flatMap((id) => {
    const plant = plantsProfile.plants.find((plant) => plant.id === id);
    return plant ? [plant] : [];
  });
  const productionRules = producers.flatMap((plant) =>
    plantProductionForItem(plant, item.id),
  );
  const basePrices = selectPlantPrices(item, conditions);
  const prices = productionRules.length
    ? cropQualityCells(productionRules, basePrices)
    : basePrices;
  const hasUnknownQualityRules = productionRules.some(
    (rule) => rule.qualityMask === null,
  );
  const productionState = (index: 0 | 1 | 2 | 3) =>
    prices[index] !== null
      ? "produced"
      : hasUnknownQualityRules
        ? "unknown"
        : "not-produced";
  const plantedAs = plantsProfile.plants.filter((plant) =>
    plant.seedItemIds.includes(item.id),
  );
  return (
    <Page detail>
      <View
        role="region"
        aria-label="植物物品详情"
        data-plant-item-id={item.id}
      >
        <View className={styles.detailHero}>
          <ItemIcon path={item.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {item.name}
            </Text>
            {displayEnglish(item.en, item.id) && (
              <Text className={styles.english}>
                {displayEnglish(item.en, item.id)}
              </Text>
            )}
            <View className={styles.tags}>
              {item.memberships.map((membership) => (
                <Text key={membership.kind} className={styles.tag}>
                  {plantMembershipLabels[membership.kind]}
                </Text>
              ))}
              <Text className={styles.tag + " " + styles.sourceTag}>
                {plantsProfile.contentPacks.find(
                  (pack) => pack.id === item.contentPack,
                )?.label ?? item.contentPack}
              </Text>
            </View>
          </View>
          <PinButton
            name={item.name}
            pinned={preferences.pinnedIds.includes(item.id)}
            onClick={() => togglePin(item.id)}
          />
        </View>
        {storageError && <Notice>{storageError}</Notice>}
        {growth && (
          <>
            <View className={styles.card + " " + styles.padded}>
              <Fact label="生长周期">{growthSummaryText(growth)}</Fact>
            </View>
            <GrowthEffectTags
              effects={growth.effects}
              fertilizer={plantsProfile.fertilizers.find(
                (row) => row.id === preferences.plantingSettings.fertilizerId,
              )}
            />
          </>
        )}
        <QualityTable
          icon={item.icon}
          prices={prices}
          restoration={item.restoration}
          {...(productionRules.length
            ? {
                productionAvailability: [
                  productionState(0),
                  productionState(1),
                  productionState(2),
                  productionState(3),
                ] as const,
              }
            : {})}
          professionIndicators={[
            {
              id: "farming:1",
              label: "农耕人",
              active: preferences.professions.farming.level5 === "1",
            },
            {
              id: "bear",
              label: "熊的知识",
              active: preferences.bearKnowledge,
            },
          ]}
        />
        {plantedAs.length > 0 && (
          <>
            <SectionTitle title="可种植为" />
            <View className={styles.card + " " + styles.padded}>
              {plantedAs.map((plant) => (
                <Button
                  key={plant.id}
                  className={plantStyles.link}
                  aria-label={"查看" + plant.name + "植株详情"}
                  onClick={() => openDetail("plant", plant.id)}
                >
                  {plant.name}
                </Button>
              ))}
            </View>
          </>
        )}
        {(producers.length > 0 || plantedAs.length === 0) && (
          <>
            <SectionTitle title="来源植株" />
            <View className={styles.card + " " + styles.padded}>
              {producers.length ? (
                producers.map((plant) => (
                  <Button
                    key={plant.id}
                    className={plantStyles.link}
                    aria-label={"查看" + plant.name + "植株详情"}
                    onClick={() => openDetail("plant", plant.id)}
                  >
                    {plant.name}
                  </Button>
                ))
              ) : (
                <Text className={styles.body}>
                  当前尚未收录与此物品关联的植株规则。
                </Text>
              )}
            </View>
          </>
        )}
        {item.buffs.length > 0 && (
          <>
            <SectionTitle title="食用增益" />
            <View className={styles.card}>
              {item.buffs.map((buff) => (
                <View className={plantStyles.rule} key={buff.id}>
                  <Text className={plantStyles.ruleTitle}>
                    {buff.label}
                    {buff.isDebuff ? "（负面效果）" : ""}
                  </Text>
                  {Object.entries(buff.attributes).map(([key, value]) => (
                    <Text key={key} className={styles.body}>
                      {buffAttributeLabel(key, value)}
                    </Text>
                  ))}
                  <Text className={plantStyles.note}>
                    {buffDurationLabel(buff.duration)}
                  </Text>
                  {(buff.regen.healthPerSecond !== 0 ||
                    buff.regen.energyPerSecond !== 0) && (
                    <Text className={plantStyles.note}>
                      每秒生命 {buff.regen.healthPerSecond} · 每秒能量{" "}
                      {buff.regen.energyPerSecond}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </>
        )}
        <SectionTitle title="详细信息" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.body}>
            {item.description || "当前未收录物品说明。"}
          </Text>
        </View>
        <DataNotes code={item.id} />
      </View>
    </Page>
  );
}
