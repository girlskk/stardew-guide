import { useRouter } from "@tarojs/taro";
import {
  entityId,
  getFish,
  selectQualityPrices,
  riveraAffects,
} from "../../../../core/domains/fish/catalogue";
import { useFishCatalogue } from "../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Notice,
  Page,
} from "../../ui/components";
import { FishCapture } from "../../features/fish/capture-view";
import { FishCoreDetails } from "../../features/fish/detail";
import { QualityTable } from "../../ui/quality-table";
import { fishConditions } from "../../features/fish/conditions";
import { DataNotes } from "../../ui/data-notes";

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
  } = useFishCatalogue();
  const id = decodeEntityParam(router.params.id);
  const fish = profile ? getFish(profile, id) : undefined;
  if (loading && !profile) {
    return (
      <Page detail>
        <EmptyState title="正在准备资料" description="正在读取这条鱼的资料…" />
      </Page>
    );
  }
  if (error) {
    return (
      <Page detail>
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      </Page>
    );
  }
  if (!fish || !profile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这条鱼"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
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
    ...(riveraAffects(fish, conditions)
      ? [{ id: "rivera", label: "里维拉", active: true }]
      : []),
  ];
  return (
    <Page detail>
      <FishCoreDetails
        fish={fish}
        source={source}
        pinned={pinned}
        onTogglePin={() => togglePin(entityId(fish))}
      />
      {storageError && <Notice>{storageError}</Notice>}
      <QualityTable
        icon={fish.icon}
        prices={prices}
        restoration={fish.restoration}
        professionIndicators={professionIndicators}
      />
      <FishCapture habitats={fish.habitats} profile={profile} />
      <DataNotes code={entityId(fish)} />
    </Page>
  );
}
