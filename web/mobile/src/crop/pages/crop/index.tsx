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
  openCookingIngredient,
  openDetail,
  SectionTitle,
} from "../../../ui/components";
import { maturityLabel, regrowLabel } from "../../../features/crops/labels";
import {
  SeasonTags,
  PlantingFact,
  QualityTable,
} from "../../../features/crops/detail";
import styles from "../../../ui/mobile.module.scss";
import cropStyles from "../../../ui/crops.module.scss";
import { GrowthEffectTags } from "../../../features/crops/growth";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";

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
  if (groups.length === 0) {
    return null;
  }
  return (
    <>
      <SectionTitle title="用途与关联" />
      <View className={styles.card}>
        {groups.map((group) => (
          <View key={group.kind} className={cropStyles.block}>
            <Text className={cropStyles.blockTitle}>{group.label}</Text>
            {group.uses.map((use) => (
              <Text className={styles.body} key={use.id}>
                {use.label}
              </Text>
            ))}
            {group.kind === "cooking" && (
              <Button
                className={styles.linkButton}
                onClick={() => openCookingIngredient(cropEntityId(crop))}
              >
                查看相关料理 →
              </Button>
            )}
          </View>
        ))}
      </View>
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
  if (!cropProfile && !cropError) {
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
  }
  if (cropError) {
    return (
      <Page detail>
        <EmptyState
          title="作物资料加载失败"
          description={cropError}
          retry={retryCrops}
        />
      </Page>
    );
  }
  if (!crop || !cropProfile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项作物"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  const pinned = preferences.pinnedIds.includes(cropEntityId(crop));
  const english = displayEnglish(crop.en, crop.id);
  const maturity = maturityLabel(
    crop,
    preferences.professions,
    preferences.plantingSettings,
    cropProfile.fertilizers,
  );
  const seeds = [
    ...new Map(
      crop.plantings.map((planting) => [planting.seed.id, planting.seed]),
    ).values(),
  ];
  const plantingNotes = [
    ...new Set(crop.plantings.flatMap((planting) => planting.cultivationNotes)),
  ];
  return (
    <Page detail>
      <View className={styles.detailHero}>
        <ItemIcon path={crop.icon} large />
        <View className={styles.heroInfo}>
          <Text className={`${styles.title} ${styles.heroTitle}`}>
            {crop.name}
          </Text>
          {english && <Text className={styles.english}>{english}</Text>}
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
      <View
        className={`${styles.card} ${cropStyles.summary}`}
        aria-label="作物生长概览"
      >
        <View className={cropStyles.summaryItem}>
          <SeasonTags
            centered
            seasons={crop.plantings.flatMap((planting) => planting.seasons)}
          />
          <Text className={cropStyles.summaryLabel}>生长季节</Text>
        </View>
        <View className={cropStyles.summaryItem}>
          <Text
            className={cropStyles.summaryValue}
            aria-label={`当前成熟天数 ${maturity}`}
          >
            {maturity}
          </Text>
          <Text className={cropStyles.summaryLabel}>当前成熟</Text>
        </View>
        <View className={cropStyles.summaryItem}>
          <Text className={cropStyles.summaryValue}>{regrowLabel(crop)}</Text>
          <Text className={cropStyles.summaryLabel}>复收周期</Text>
        </View>
      </View>
      <GrowthEffectTags
        fertilizer={cropProfile.fertilizers.find(
          (row) => row.id === preferences.plantingSettings.fertilizerId,
        )}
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
        <Fact label="作物类型">{crop.categoryLabel}</Fact>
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
      {plantingNotes.length > 0 && (
        <>
          <SectionTitle title="种植提示" />
          <View className={`${styles.card} ${styles.padded}`}>
            {plantingNotes.map((note) => (
              <Text className={styles.body} key={note}>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
      <QualityTable crop={crop} professions={preferences.professions} />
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
      <DataNotes code={cropEntityId(crop)} />
    </Page>
  );
}
