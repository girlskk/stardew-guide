import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  getSeed,
  selectCropPrices,
} from "../../../../../core/domains/crops/catalogue";
import { seedEntityId } from "../../../../../core/domains/crops/seed-catalogue";
import type { SeedOffer } from "../../../../../core/domains/crops/contracts";
import { loadCropData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  ItemIcon,
  openDetail,
  Page,
  PinButton,
  Notice,
} from "../../../ui/components";
import { SeasonTags } from "../../../features/crops/detail";
import { CropConditionSummary } from "../../../features/crops/conditions";
import { money } from "../../../features/crops/labels";
import {
  seedPresentation,
  seedPurchaseSummary,
} from "../../../features/crops/seed";
import commonStyles from "../../../ui/mobile.module.scss";
import styles from "../../../ui/seed.module.scss";
import { GrowthEffectTags } from "../../../features/crops/growth";
import { summarizePlantingGrowth } from "../../../../../core/domains/crops/catalogue";

function offerCost(offer: SeedOffer): string {
  if (offer.kind === "trade")
    return offer.trade
      ? `${offer.trade.name} × ${offer.trade.amount.toLocaleString("zh-CN")}`
      : "兑换代价未明确";
  if (offer.priceRange)
    return `${money(offer.priceRange[0])}–${money(offer.priceRange[1])} g`;
  return offer.price === null ? "报价未明确" : `${money(offer.price)} g`;
}

export default function SeedPage() {
  const router = useRouter();
  const {
    cropProfile,
    cropLoading,
    cropError,
    ensureCrops,
    retryCrops,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureCrops(loadCropData));
  const id = decodeEntityParam(router.params.id);
  const detail = cropProfile ? getSeed(cropProfile, id) : undefined;
  if (!cropProfile && !cropError)
    return (
      <Page detail>
        <EmptyState
          title="正在准备种子资料"
          description={
            cropLoading ? "正在读取种子与播种资料…" : "正在准备读取种子资料…"
          }
        />
      </Page>
    );
  if (cropError)
    return (
      <Page detail>
        <EmptyState
          title="种子资料加载失败"
          description={cropError}
          retry={retryCrops}
        />
      </Page>
    );
  if (!cropProfile || !detail)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项种子"
          description="请返回种子图鉴或作物详情重新选择，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  const { seed, plantings } = detail;
  const presentation = seedPresentation(
    detail,
    preferences.professions,
    preferences.plantingSettings,
    cropProfile.fertilizers,
  );
  const acquisition = seed.acquisition;
  const source =
    cropProfile.contentPacks.find((pack) => pack.id === seed.contentPack)
      ?.label ?? seed.contentPack;
  const cropNames = new Map<string, number>();
  for (const crop of presentation.crops)
    cropNames.set(crop.name, (cropNames.get(crop.name) ?? 0) + 1);
  return (
    <Page detail>
      <View aria-label="种子详情" data-seed-id={seed.id}>
        <View className={styles.hero}>
          <ItemIcon path={seed.icon} large />
          <View className={styles.identity}>
            <Text className={styles.title}>{seed.name}</Text>
            <Text className={styles.english}>{seed.en}</Text>
            <Text className={`${commonStyles.tag} ${commonStyles.sourceTag}`}>
              {source}
            </Text>
          </View>
          <PinButton
            pinned={preferences.pinnedIds.includes(seedEntityId(seed))}
            name={seed.name}
            onClick={() => togglePin(seedEntityId(seed))}
          />
        </View>
        {storageError && <Notice>{storageError}</Notice>}
        <View className={styles.cycles}>
          <View className={styles.cycle}>
            <Text className={styles.cycleValue} aria-label="种子生长周期">
              {presentation.growth}
            </Text>
            <Text className={styles.cycleLabel}>生长周期</Text>
          </View>
          <View className={styles.cycle}>
            <Text className={styles.cycleValue} aria-label="种子复收周期">
              {presentation.regrow}
            </Text>
            <Text className={styles.cycleLabel}>复收周期</Text>
          </View>
        </View>
        <GrowthEffectTags
          effects={
            summarizePlantingGrowth(
              plantings.map((row) => row.planting),
              preferences.professions,
              preferences.plantingSettings,
              cropProfile.fertilizers,
            ).effects
          }
        />
        {presentation.singleHarvest && (
          <Text className={styles.note}>单次收获，成熟后不再复收。</Text>
        )}
        <View className={styles.attributes}>
          <View className={styles.attribute}>
            <Text className={styles.label}>收获作物</Text>
            <View
              role="list"
              aria-label="收获作物"
              className={`${styles.value} ${styles.cropLinks}`}
            >
              {presentation.crops.map((crop) => (
                <View role="listitem" data-crop-id={crop.id} key={crop.id}>
                  <Button
                    className={styles.cropLink}
                    aria-label={`查看${crop.name}作物详情`}
                    onClick={() => openDetail("crop", crop.id)}
                  >
                    {crop.name}
                  </Button>
                  {(cropNames.get(crop.name) ?? 0) > 1 && (
                    <Text className={styles.cropIdentity}>
                      {crop.en} · (O){crop.id}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          </View>
          <View className={styles.attribute}>
            <Text className={styles.label}>生长季节</Text>
            <View className={styles.value}>
              <SeasonTags
                seasons={plantings.flatMap(({ planting }) => planting.seasons)}
              />
            </View>
          </View>
          <View className={styles.attribute}>
            <Text className={styles.label}>种子价格</Text>
            <Text className={styles.value} aria-label="种子购买参考">
              {seedPurchaseSummary(seed)}
            </Text>
          </View>
          <View className={styles.attribute}>
            <Text className={styles.label}>作物售价</Text>
            <View className={styles.value} aria-label="作物普通品质售价">
              {presentation.crops.map((crop) => (
                <View className={styles.saleRow} key={crop.id}>
                  {presentation.crops.length > 1 && (
                    <Text className={styles.saleName}>
                      {(cropNames.get(crop.name) ?? 0) > 1
                        ? crop.en
                        : crop.name}
                    </Text>
                  )}
                  <Text className={styles.saleValue}>
                    {money(selectCropPrices(crop, preferences.professions)[0])}{" "}
                    g
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <Text className={styles.note}>
          种子价格参考已收录的固定金币报价；作物售价按当前职业、普通品质计算，单位为每个。
        </Text>
        <CropConditionSummary />
        <View className={styles.section}>
          <Text className={styles.sectionTitle}>获取方式</Text>
          <View role="list" aria-label="种子获取方式">
            {acquisition.offers.map((offer) => (
              <View
                role="listitem"
                data-offer-id={offer.id}
                className={styles.offer}
                key={offer.id}
              >
                <View className={styles.offerMain}>
                  <Text className={styles.offerShop}>{offer.shop}</Text>
                  <Text className={styles.offerCost}>{offerCost(offer)}</Text>
                </View>
                {offer.limited && (
                  <Text className={styles.offerCondition}>供应受限</Text>
                )}
                {offer.conditions.map((condition, index) => (
                  <Text
                    className={styles.offerCondition}
                    key={`${offer.id}:condition:${index}`}
                  >
                    {condition}
                  </Text>
                ))}
              </View>
            ))}
            {acquisition.methods.map((method) => (
              <View role="listitem" className={styles.method} key={method.id}>
                <Text className={styles.methodTitle}>{method.label}</Text>
                {method.notes.map((note, index) => (
                  <Text
                    className={styles.methodNote}
                    key={`${method.id}:note:${index}`}
                  >
                    {note}
                  </Text>
                ))}
              </View>
            ))}
          </View>
          {!acquisition.offers.length && !acquisition.methods.length && (
            <Text className={styles.note}>
              当前资料尚未明确这项种子的获取方式。
            </Text>
          )}
          <Text className={styles.note}>
            {acquisition.coverage === "unknown"
              ? "获取资料待补充，未收录不代表无法获取。"
              : "仅展示已核实的获取途径，未列出不代表不存在。"}
          </Text>
        </View>
        {(presentation.rules.length > 0 || presentation.notes.length > 0) && (
          <View className={styles.section}>
            <Text className={styles.sectionTitle}>种植备注</Text>
            {presentation.rules.map((rule) => (
              <Text className={styles.description} key={rule.id}>
                {rule.text}
              </Text>
            ))}
            {presentation.notes.map((note, index) => (
              <Text
                className={styles.description}
                key={`${seed.id}:note:${index}`}
              >
                {note}
              </Text>
            ))}
          </View>
        )}
        <Text className={styles.note}>
          生长周期按当前职业与种植设置计算；不同收获方式的差异见种植备注。
        </Text>
        <Text className={styles.code}>游戏物品 ID · (O){seed.id}</Text>
        <View className={styles.section}>
          <Text className={styles.sectionTitle}>详细信息</Text>
          <Text className={styles.description}>
            {seed.description || "当前资料尚未明确种子说明。"}
          </Text>
        </View>
      </View>
    </Page>
  );
}
