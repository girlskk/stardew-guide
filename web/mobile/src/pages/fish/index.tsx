import { Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import {
  entityId,
  getFish,
  selectQualityPrices,
} from "../../../../core/domains/fish/catalogue";
import { useMobile } from "../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Notice,
  Page,
} from "../../ui/components";
import { FishCapture } from "../../features/fish/capture-view";
import { FishCoreDetails } from "../../features/fish/detail";
import { QualityTable } from "../../ui/quality-table";
import {
  ConditionSummary,
  fishConditions,
} from "../../features/fish/conditions";
import styles from "../../ui/fish.module.scss";

export default function FishPage() {
  const router = useRouter();
  const {
    profile,
    error,
    loading,
    retry,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  const id = decodeEntityParam(router.params.id);
  const fish = profile ? getFish(profile, id) : undefined;
  if (loading && !profile)
    return (
      <Page detail className={styles.page}>
        <EmptyState title="正在准备资料" description="正在读取这条鱼的资料…" />
      </Page>
    );
  if (error)
    return (
      <Page detail className={styles.page}>
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      </Page>
    );
  if (!fish || !profile)
    return (
      <Page detail className={styles.page}>
        <EmptyState
          title="当前资料中没有这条鱼"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  const pinned = preferences.pinnedIds.includes(entityId(fish));
  const conditions = fishConditions(preferences);
  const source =
    profile.contentPacks.find((pack) => pack.id === fish.contentPack)?.label ??
    fish.contentPack;
  const prices = selectQualityPrices(fish, conditions);
  const professionIndicators = [
    {
      id: "6",
      label: "渔夫",
      active: preferences.professions.fishing.level5 === "6",
    },
    {
      id: "8",
      label: "垂钓者",
      active: preferences.professions.fishing.level10 === "8",
    },
  ];
  return (
    <Page detail className={styles.page}>
      <FishCoreDetails
        fish={fish}
        source={source}
        pinned={pinned}
        onTogglePin={() => togglePin(entityId(fish))}
      />
      {storageError && <Notice>{storageError}</Notice>}
      <ConditionSummary className={styles.conditions} />
      <QualityTable
        icon={fish.icon}
        prices={prices}
        restoration={fish.restoration}
        professionIndicators={professionIndicators}
      />
      {fish.restoration === null && (
        <View className={styles.foodState} role="note" aria-label="食用状态">
          <Text>不可食用</Text>
        </View>
      )}
      <FishCapture habitats={fish.habitats} profile={profile} />
      <Text className={styles.code}>游戏物品 ID · {entityId(fish)}</Text>
    </Page>
  );
}
