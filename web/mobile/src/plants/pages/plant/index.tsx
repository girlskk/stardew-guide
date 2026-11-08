import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import { useMemo } from "react";
import { getWoodyPlant } from "../../../../../core/domains/plants/catalogue";
import { loadPlantsData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  ItemIcon,
  Notice,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { SeasonTags } from "../../../features/crops/detail";
import {
  openPlantItem,
  percentText,
  rangeText,
  woodyKindLabel,
} from "../../../features/plants/presentation";
import styles from "../../../ui/mobile.module.scss";
import plantStyles from "../../../ui/plants.module.scss";
export default function WoodyPlantPage() {
  const router = useRouter(),
    id = decodeEntityParam(router.params.id);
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
  const plant = plantsProfile ? getWoodyPlant(plantsProfile, id) : undefined;
  const items = useMemo(
    () => new Map(plantsProfile?.items.map((item) => [item.id, item]) ?? []),
    [plantsProfile],
  );
  if (!plantsProfile && !plantsError)
    return (
      <Page detail>
        <EmptyState
          title="正在准备植株资料"
          description={
            plantsLoading ? "正在读取生长与产物资料…" : "正在准备读取资料…"
          }
        />
      </Page>
    );
  if (plantsError)
    return (
      <Page detail>
        <EmptyState
          title="植物资料加载失败"
          description={plantsError}
          retry={retryPlants}
        />
      </Page>
    );
  if (!plant || !plantsProfile)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项植株"
          description="请返回图鉴查询，或在“我的”调整 Mod。"
        />
      </Page>
    );
  const itemLinks = (ids: readonly string[]) =>
    ids.map((id) => {
      const item = items.get(id);
      return item ? (
        <Button
          key={id}
          className={plantStyles.link}
          aria-label={"查看" + item.name + "物品详情"}
          onClick={() => openPlantItem(item)}
        >
          {item.name}
        </Button>
      ) : (
        <Text key={id}>资料未收录（{id}）</Text>
      );
    });
  return (
    <Page detail>
      <View role="region" aria-label="植株详情" data-plant-id={plant.id}>
        <View className={styles.detailHero}>
          <ItemIcon path={plant.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {plant.name}
            </Text>
            {plant.en && <Text className={styles.english}>{plant.en}</Text>}
            <View className={styles.tags}>
              <Text className={styles.tag}>{woodyKindLabel(plant.kind)}</Text>
              <Text className={styles.tag + " " + styles.sourceTag}>
                {plantsProfile.contentPacks.find(
                  (pack) => pack.id === plant.contentPack,
                )?.label ?? plant.contentPack}
              </Text>
            </View>
          </View>
          <PinButton
            name={plant.name}
            pinned={preferences.pinnedIds.includes(plant.id)}
            onClick={() => togglePin(plant.id)}
          />
        </View>
        {storageError && <Notice>{storageError}</Notice>}
        <View className={styles.card + " " + styles.padded}>
          <Fact label="生长方式">
            {plant.growth.kind === "fixed" && plant.growth.days !== null
              ? plant.growth.days + " 天长成"
              : plant.growth.kind === "random-stages"
                ? "按阶段随机生长"
                : "尚未核实"}
          </Fact>
          {plant.growth.growthChance !== null && (
            <Fact label="阶段成长概率">
              {percentText(plant.growth.growthChance)}
            </Fact>
          )}
          {plant.growth.fertilizedGrowthChance !== null && (
            <Fact label="树肥时成长概率">
              {percentText(plant.growth.fertilizedGrowthChance)}
            </Fact>
          )}
          <Fact label="树肥适用性">
            {plant.growth.treeFertilizer === "effective"
              ? "适用，具体条件见生长说明"
              : plant.growth.treeFertilizer === "not-applicable"
                ? "不适用"
                : "尚未核实"}
          </Fact>
          {plant.seedItemIds.length > 0 && (
            <Fact label="种苗">
              <View className={plantStyles.links}>
                {itemLinks(plant.seedItemIds)}
              </View>
            </Fact>
          )}
          {plant.growth.notes.map((note, index) => (
            <Text className={plantStyles.note} key={index}>
              {note}
            </Text>
          ))}
        </View>
        <SectionTitle
          title="产物与采收"
          note={plant.production.length + " 条已收录规则"}
        />
        <View className={styles.card}>
          {plant.production.map((rule) => (
            <View
              className={plantStyles.rule}
              key={rule.id}
              data-plant-production-id={rule.id}
            >
              <Fact label="产物">
                <View className={plantStyles.links}>
                  {itemLinks(rule.itemIds)}
                </View>
              </Fact>
              <Fact label="每次产量">
                {rangeText(
                  rule.minCount === null || rule.maxCount === null
                    ? null
                    : [rule.minCount, rule.maxCount],
                  " 个",
                )}
              </Fact>
              <Fact label="出现概率">{percentText(rule.chance)}</Fact>
              <Fact label={plant.kind === "bush" ? "定义季节" : "产出季节"}>
                {rule.seasons.length ? (
                  <SeasonTags seasons={rule.seasons} />
                ) : (
                  "季节未明确，见具体条件"
                )}
              </Fact>
              {rule.dates !== null && (
                <Fact label="采收日期">
                  {rule.dates.length
                    ? rule.dates.join("、") + " 日"
                    : "未列出当季日期"}
                </Fact>
              )}
              {rule.intervalDays !== null && (
                <Fact label="产出间隔">{rule.intervalDays + " 天"}</Fact>
              )}
              {rule.qualityText && <Fact label="品质">{rule.qualityText}</Fact>}
              {rule.conditions.map((condition, index) => (
                <Text className={plantStyles.note} key={"condition:" + index}>
                  {condition}
                </Text>
              ))}
              {rule.notes.map((note, index) => (
                <Text className={plantStyles.note} key={"note:" + index}>
                  {note}
                </Text>
              ))}
            </View>
          ))}
          {!plant.production.length && (
            <View className={plantStyles.rule}>
              <Text className={styles.body}>
                当前尚未收录可核实的产物规则。
              </Text>
            </View>
          )}
        </View>
        <SectionTitle title="获取方式" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.body}>
            {plant.acquisition.summary || "当前资料尚未明确获取方式。"}
          </Text>
          {plant.acquisition.detail && (
            <Text className={plantStyles.note}>{plant.acquisition.detail}</Text>
          )}
          {plant.acquisition.coverage !== "known" && (
            <Text className={plantStyles.note}>
              仅列已记录途径，未列出不代表无法获取。
            </Text>
          )}
        </View>
        <SectionTitle title="说明" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.body}>
            {plant.description || "当前未收录物种简介。"}
          </Text>
          {plant.notes.map((note, index) => (
            <Text className={plantStyles.note} key={index}>
              {note}
            </Text>
          ))}
        </View>
        <Text className={styles.code}>原生类型 ID · {plant.nativeId}</Text>
      </View>
    </Page>
  );
}
