import { useMemo } from "react";
import { useDidShow, useRouter } from "@tarojs/taro";
import { getArtisanDetail } from "../../../../../core/domains/artisan/catalogue";
import { loadArtisanData } from "../../data";
import { useMobile } from "../../../platform/state";
import { decodeEntityParam, EmptyState, Page } from "../../../ui/components";
import { ArtisanDetailView } from "../../../features/artisan/detail";
export default function ArtisanItemPage() {
  const router = useRouter();
  const id = decodeEntityParam(router.params.id);
  const {
    artisanProfile,
    artisanLoading,
    artisanError,
    ensureArtisan,
    retryArtisan,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureArtisan(loadArtisanData));
  const detail = useMemo(
    () => (artisanProfile ? getArtisanDetail(artisanProfile, id) : undefined),
    [artisanProfile, id],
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
  if (artisanError) {
    return (
      <Page detail>
        <EmptyState
          title="工匠物品加载失败"
          description={artisanError}
          retry={retryArtisan}
        />
      </Page>
    );
  }
  if (!artisanProfile) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备工匠物品资料"
          description={
            artisanLoading ? "正在读取当前物品的资料…" : "正在准备读取资料…"
          }
        />
      </Page>
    );
  }
  if (!detail) {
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
        profile={artisanProfile}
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
