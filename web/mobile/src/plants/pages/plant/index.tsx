import { Button, ScrollView, Text, View } from "@tarojs/components";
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
  harvestDatesText,
} from "../../../features/plants/presentation";
import { seedOfferCost } from "../../../features/crops/seed-acquisition";
import {
  AcquisitionSection,
  type AcquisitionGroup,
} from "../../../ui/acquisition";
import styles from "../../../ui/mobile.module.scss";
import plantStyles from "../../../ui/plants.module.scss";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
export default function WoodyPlantPage() {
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
  const plant = plantsProfile ? getWoodyPlant(plantsProfile, id) : undefined;
  const items = useMemo(
    () => new Map(plantsProfile?.items.map((item) => [item.id, item]) ?? []),
    [plantsProfile],
  );
  if (!plantsProfile && !plantsError) {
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
  if (!plant || !plantsProfile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项植株"
          description="请返回图鉴查询，或在“我的”调整 Mod。"
        />
      </Page>
    );
  }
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
  const groups = new Map<string, AcquisitionGroup>();
  for (const offer of plant.acquisition.offers) {
    const current = groups.get(offer.shopId) ?? {
      id: offer.shopId,
      label: offer.shop,
      attributes: { "data-shop-id": offer.shopId },
      entries: [],
    };
    groups.set(offer.shopId, {
      ...current,
      entries: [
        ...current.entries,
        {
          id: offer.id,
          cost: seedOfferCost(offer),
          notes: offer.conditions,
          attributes: { "data-offer-id": offer.id },
        },
      ],
    });
  }
  const offeredShops = new Set(groups.keys());
  for (const method of plant.acquisition.methods) {
    const { mode, shopId, label } = method;
    const offered = shopId !== null && offeredShops.has(shopId);
    if (
      (mode === "shop-access" && !offered) ||
      (mode === "shop-alternative" && offered)
    ) {
      continue;
    }
    const key = shopId ?? method.id;
    const group = groups.get(key) ?? {
      id: key,
      label,
      ...(shopId !== null && { attributes: { "data-shop-id": shopId } }),
      entries: [],
    };
    groups.set(key, {
      ...group,
      entries: [
        ...group.entries,
        {
          id: method.id,
          cost: method.cost,
          notes: method.notes,
          attributes: { "data-acquisition-method-id": method.id },
        },
      ],
    });
  }
  const notes = [
    ...new Set(
      [
        plant.description,
        ...plant.growth.notes,
        ...plant.notes,
        ...plant.production.flatMap((rule) => rule.notes),
      ].filter(Boolean),
    ),
  ];
  return (
    <Page detail>
      <View role="region" aria-label="植株详情" data-plant-id={plant.id}>
        <View className={styles.detailHero}>
          <ItemIcon path={plant.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {plant.name}
            </Text>
            {displayEnglish(plant.en, plant.nativeId) && (
              <Text className={styles.english}>
                {displayEnglish(plant.en, plant.nativeId)}
              </Text>
            )}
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
              ? "适用"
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
        </View>
        <SectionTitle
          title="产物与采收"
          note={plant.production.length + " 条已收录规则"}
        />
        <View
          className={plantStyles.productionViewport}
          role="region"
          aria-label="产物与采收规则"
        >
          <ScrollView
            className={plantStyles.productionScroller}
            scrollX
            enhanced
            showScrollbar={false}
            data-plant-rule-scroll="production"
          >
            <View className={plantStyles.productionTrack}>
              {plant.production.map((rule) => (
                <View
                  className={[
                    styles.card,
                    plantStyles.productionCard,
                    plant.production.length === 1 ? plantStyles.singleCard : "",
                  ].join(" ")}
                  role="group"
                  aria-label="采收规则"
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
                    <Fact
                      label={
                        plant.kind === "wild-tree" ? "日期条件" : "采收日期"
                      }
                    >
                      {harvestDatesText(rule.dates)}
                    </Fact>
                  )}
                  {rule.intervalDays !== null && (
                    <Fact label="产出间隔">{rule.intervalDays + " 天"}</Fact>
                  )}
                  {rule.qualityText && (
                    <Fact label="品质">{rule.qualityText}</Fact>
                  )}
                  {rule.conditions.map((condition, index) => (
                    <Text
                      className={plantStyles.note}
                      key={"condition:" + index}
                    >
                      {condition}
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
          </ScrollView>
        </View>
        <AcquisitionSection
          groups={[...groups.values()]}
          label="植株获取方式"
        />
        <SectionTitle title="说明" />
        <View className={styles.card + " " + styles.padded}>
          {notes.map((note, index) => (
            <Text className={plantStyles.note} key={index}>
              {note}
            </Text>
          ))}
        </View>
        <DataNotes
          code={plant.nativeId}
          notes={
            plant.acquisition.coverage !== "known"
              ? ["仅列已记录途径，未列出不代表无法获取。"]
              : []
          }
        />
      </View>
    </Page>
  );
}
