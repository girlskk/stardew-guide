import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  getSeed,
  selectCropPrices,
} from "../../../../../core/domains/crops/catalogue";
import {
  seedCostReference,
  seedEntityId,
} from "../../../../../core/domains/crops/seed-catalogue";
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
import { money } from "../../../features/crops/labels";
import {
  seedPresentation,
  seedCostSummary,
  seedCostLabel,
} from "../../../features/crops/seed";
import commonStyles from "../../../ui/mobile.module.scss";
import styles from "../../../ui/seed.module.scss";
import { GrowthEffectTags } from "../../../features/crops/growth";
import { summarizePlantingGrowth } from "../../../../../core/domains/crops/catalogue";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import { seedOfferCost } from "../../../features/crops/seed-acquisition";
import {
  AcquisitionSection,
  type AcquisitionGroup,
} from "../../../ui/acquisition";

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
  if (!cropProfile && !cropError) {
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
  }
  if (cropError) {
    return (
      <Page detail>
        <EmptyState
          title="种子资料加载失败"
          description={cropError}
          retry={retryCrops}
        />
      </Page>
    );
  }
  if (!cropProfile || !detail) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项种子"
          description="请返回种子图鉴或作物详情重新选择，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  const { seed, plantings } = detail;
  const presentation = seedPresentation(
    detail,
    preferences.professions,
    preferences.plantingSettings,
    cropProfile.fertilizers,
  );
  const acquisition = seed.acquisition;
  const referenceCost = seedCostReference(seed);
  const shopOffers = new Map<string, { shop: string; offers: SeedOffer[] }>();
  for (const offer of acquisition.offers) {
    const group = shopOffers.get(offer.shopId) ?? {
      shop: offer.shop,
      offers: [],
    };
    group.offers.push(offer);
    shopOffers.set(offer.shopId, group);
  }
  const acquisitionGroups: AcquisitionGroup[] = [
    ...[...shopOffers].map(([shopId, { shop, offers }]) => ({
      id: shopId,
      label: shop,
      attributes: { "data-shop-id": shopId },
      entries: offers.map((offer) => ({
        id: offer.id,
        cost: seedOfferCost(offer),
        notes: offer.conditions,
        attributes: { "data-offer-id": offer.id },
      })),
    })),
    ...acquisition.methods.map((method) => ({
      id: method.id,
      label: method.label,
      entries: [
        {
          id: method.id,
          ...(method.materialCost
            ? {
                cost: `${method.materialCost.name} × ${money(method.materialCost.amount)}`,
                notes: [
                  ...method.notes,
                  `选择“${method.materialCost.profession.name}”后，每粒需 ${money(method.materialCost.profession.amount)} 份。`,
                ],
              }
            : { notes: method.notes }),
          attributes: { "data-method-id": method.id },
        },
      ],
    })),
  ];
  const source =
    cropProfile.contentPacks.find((pack) => pack.id === seed.contentPack)
      ?.label ?? seed.contentPack;
  const cropNames = new Map<string, number>();
  for (const crop of presentation.crops) {
    cropNames.set(crop.name, (cropNames.get(crop.name) ?? 0) + 1);
  }
  return (
    <Page detail>
      <View aria-label="种子详情" data-seed-id={seed.id}>
        <View className={styles.hero}>
          <ItemIcon path={seed.icon} large />
          <View className={styles.identity}>
            <Text className={styles.title}>{seed.name}</Text>
            {displayEnglish(seed.en, seed.id) && (
              <Text className={styles.english}>
                {displayEnglish(seed.en, seed.id)}
              </Text>
            )}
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
        <View className={styles.cycles} aria-label="种子生长概览">
          <View className={styles.cycle}>
            <SeasonTags
              centered
              seasons={plantings.flatMap(({ planting }) => planting.seasons)}
            />
            <Text className={styles.cycleLabel}>生长季节</Text>
          </View>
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
          fertilizer={cropProfile.fertilizers.find(
            (row) => row.id === preferences.plantingSettings.fertilizerId,
          )}
          effects={
            summarizePlantingGrowth(
              plantings.map((row) => row.planting),
              preferences.professions,
              preferences.plantingSettings,
              cropProfile.fertilizers,
            ).effects
          }
        />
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
            <Text className={styles.label}>{seedCostLabel(referenceCost)}</Text>
            <Text className={styles.value} aria-label="种子购买参考">
              {seedCostSummary(seed, referenceCost)}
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
        <AcquisitionSection
          label="种子获取方式"
          groups={acquisitionGroups}
          empty="当前资料尚未明确这项种子的获取方式。"
        />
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
        <View className={styles.section}>
          <Text className={styles.sectionTitle}>详细信息</Text>
          <Text className={styles.description}>
            {seed.description || "当前资料尚未明确种子说明。"}
          </Text>
        </View>
        <DataNotes code={`(O)${seed.id}`} />
      </View>
    </Page>
  );
}
