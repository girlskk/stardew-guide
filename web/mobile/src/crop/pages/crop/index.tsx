import { loadCropData } from "../../data";
import { Button, Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  cropEntityId,
  getCrop,
  summarizePlantingGrowth,
} from "../../../../../core/domains/crops/catalogue";
import type {
  Crop,
  CropUse,
  MobileCropProfile,
} from "../../../../../core/domains/crops/contracts";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  ItemIcon,
  Notice,
  Page,
  PinButton,
  openDetail,
  SectionTitle,
} from "../../../ui/components";
import { CropConditionSummary } from "../../../features/crops/conditions";
import { maturityLabel, regrowLabel } from "../../../features/crops/labels";
import {
  SeasonTags,
  PlantingFact,
  QualityTable,
} from "../../../features/crops/detail";
import styles from "../../../ui/mobile.module.scss";
import cropStyles from "../../../ui/crops.module.scss";
import { GrowthEffectTags } from "../../../features/crops/growth";

const useKinds: readonly { kind: CropUse["kind"]; label: string }[] = [
  { kind: "bundle", label: "收集包" },
  { kind: "cooking", label: "料理配方" },
  { kind: "crafting", label: "制作配方" },
  { kind: "tailoring", label: "裁缝" },
  { kind: "quest", label: "任务" },
];

function contentPackLabel(profile: MobileCropProfile, id: string): string {
  return profile.contentPacks.find((pack) => pack.id === id)?.label ?? id;
}

function CropUses({ crop }: { crop: Crop }) {
  const groups = useKinds
    .map((group) => ({
      ...group,
      uses: crop.uses.filter((use) => use.kind === group.kind),
    }))
    .filter((group) => group.uses.length > 0);
  return (
    <>
      <SectionTitle
        title="用途与关联"
        note={`${crop.uses.length} 条已收录关联`}
      />
      <View className={styles.card}>
        {groups.map((group) => (
          <View key={group.kind} className={cropStyles.block}>
            <Text className={cropStyles.blockTitle}>{group.label}</Text>
            {group.uses.map((use) => (
              <Text className={styles.body} key={use.id}>
                {use.label}
              </Text>
            ))}
          </View>
        ))}
        {!groups.length && (
          <View className={cropStyles.block}>
            <Text className={styles.body}>
              当前资料尚未收录这项作物的用途关联。
            </Text>
          </View>
        )}
      </View>
      <Text className={cropStyles.detailNote}>
        用途资料尚未完整收录，未列出不代表不存在。相关分类开放前，以文字显示已有关系。
      </Text>
    </>
  );
}

export default function CropPage() {
  const router = useRouter();
  const {
    cropProfile,
    cropError,
    cropLoading,
    ensureCrops,
    retryCrops,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureCrops(loadCropData));
  const id = decodeEntityParam(router.params.id);
  const crop = cropProfile ? getCrop(cropProfile, id) : undefined;
  if (!cropProfile && !cropError)
    return (
      <Page detail>
        <EmptyState
          title="正在准备作物资料"
          description={
            cropLoading ? "正在读取这项作物的资料…" : "正在准备读取作物资料…"
          }
        />
      </Page>
    );
  if (cropError)
    return (
      <Page detail>
        <EmptyState
          title="作物资料加载失败"
          description={cropError}
          retry={retryCrops}
        />
      </Page>
    );
  if (!crop || !cropProfile)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项作物"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  const pinned = preferences.pinnedIds.includes(cropEntityId(crop));
  const seeds = [
    ...new Map(
      crop.plantings.map((planting) => [planting.seed.id, planting.seed]),
    ).values(),
  ];
  return (
    <Page detail>
      <View className={styles.detailHero}>
        <ItemIcon path={crop.icon} large />
        <View className={styles.heroInfo}>
          <Text className={`${styles.title} ${styles.heroTitle}`}>
            {crop.name}
          </Text>
          <Text className={styles.english}>{crop.en}</Text>
          <View className={styles.tags}>
            <Text className={`${styles.tag} ${styles.sourceTag}`}>
              {contentPackLabel(cropProfile, crop.contentPack)}
            </Text>
          </View>
        </View>
        <PinButton
          pinned={pinned}
          name={crop.name}
          onClick={() => togglePin(cropEntityId(crop))}
        />
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      <View className={`${styles.card} ${cropStyles.summary}`}>
        <View className={cropStyles.summaryItem}>
          <Text className={cropStyles.summaryValue}>{crop.categoryLabel}</Text>
          <Text className={cropStyles.summaryLabel}>作物类型</Text>
        </View>
        <View className={cropStyles.summaryItem}>
          <Text
            className={cropStyles.summaryValue}
            aria-label={`当前成熟天数 ${maturityLabel(crop, preferences.professions, preferences.plantingSettings, cropProfile.fertilizers)}`}
          >
            {maturityLabel(
              crop,
              preferences.professions,
              preferences.plantingSettings,
              cropProfile.fertilizers,
            )}
          </Text>
          <Text className={cropStyles.summaryLabel}>当前成熟</Text>
        </View>
        <View className={cropStyles.summaryItem}>
          <Text className={cropStyles.summaryValue}>{regrowLabel(crop)}</Text>
          <Text className={cropStyles.summaryLabel}>复收周期</Text>
        </View>
      </View>
      <GrowthEffectTags
        effects={
          summarizePlantingGrowth(
            crop.plantings,
            preferences.professions,
            preferences.plantingSettings,
            cropProfile.fertilizers,
          ).effects
        }
      />
      <View className={`${styles.card} ${styles.facts} ${styles.smallSpacing}`}>
        <Fact label="生长季节">
          <SeasonTags
            seasons={crop.plantings.flatMap((planting) => planting.seasons)}
          />
        </Fact>
        <PlantingFact crop={crop} field="harvestExperience" label="收获经验" />
        <Fact label="种子">
          <View className={cropStyles.seedLinks}>
            {seeds.map((seed) => (
              <Button
                className={cropStyles.seedLink}
                key={seed.id}
                aria-label={`查看${seed.name}种子详情`}
                onClick={() => openDetail("seed", seed.id)}
              >
                {seed.name}
              </Button>
            ))}
          </View>
        </Fact>
        <PlantingFact crop={crop} field="sickle" label="镰刀收割" />
        <PlantingFact crop={crop} field="trellis" label="爬架" />
        {crop.description && <Fact label="描述">{crop.description}</Fact>}
      </View>
      <Text className={cropStyles.detailNote}>
        收获经验为手动收获的基础耕种经验；祝尼魔代收不授予该经验。
      </Text>
      <CropConditionSummary />
      <QualityTable crop={crop} professions={preferences.professions} />
      {!crop.restoration && (
        <Text className={cropStyles.detailNote}>
          不可食用，能量和生命恢复不适用，以横线表示。
        </Text>
      )}
      <CropUses crop={crop} />
      {crop.notes.length > 0 && (
        <>
          <SectionTitle title="备注" />
          <View className={`${styles.card} ${styles.padded}`}>
            {crop.notes.map((note, index) => (
              <Text className={styles.body} key={`${crop.id}:note:${index}`}>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
      <Text className={styles.code}>游戏物品 ID · {cropEntityId(crop)}</Text>
    </Page>
  );
}
