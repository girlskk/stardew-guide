import { useMemo } from "react";
import { useRouter } from "@tarojs/taro";
import { getArtisanDetail } from "../../../../../core/domains/artisan/catalogue";
import { useArtisanDetailProfile } from "../../data";
import { useMobile } from "../../../platform/state";
import { decodeEntityParam, EmptyState, Page } from "../../../ui/components";
import { ArtisanDetailView } from "../../../features/artisan/detail";
export default function ArtisanItemPage() {
  const router = useRouter();
  const id = decodeEntityParam(router.params.id);
  const { preferences, togglePin, storageError } = useMobile();
  const { profile, loading, error, retry } = useArtisanDetailProfile(
    id,
    preferences.selectedMods,
  );
  const detail = useMemo(
    () => (profile ? getArtisanDetail(profile, id) : undefined),
    [profile, id],
  );
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      rivera: preferences.rivera,
      artisanEvents: preferences.artisanEvents,
      selectedMods: preferences.selectedMods,
    }),
    [
      preferences.professions,
      preferences.rivera,
      preferences.artisanEvents,
      preferences.selectedMods,
    ],
  );
  if (error) {
    return (
      <Page detail>
        <EmptyState
          title="工匠物品加载失败"
          description={error}
          retry={retry}
        />
      </Page>
    );
  }
  if (loading) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备工匠物品资料"
          description="正在读取当前物品的资料…"
        />
      </Page>
    );
  }
  if (!profile || !detail) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这件工匠物品"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  return (
    <Page detail>
      <ArtisanDetailView
        key={detail.item.id}
        profile={profile}
        item={detail.item}
        branches={detail.branches}
        byproducts={detail.byproducts}
        variantList={detail.variants}
        conditions={conditions}
        pinned={preferences.pinnedIds.includes(detail.item.id)}
        togglePin={togglePin}
        storageError={storageError}
      />
    </Page>
  );
}
