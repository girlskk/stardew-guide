import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import { SeasonTags } from "../../../ui/season-tags";
import { useListSession } from "../../../platform/list-session";
import { defaultsCropQuery } from "../../../../../core/domains/crops/catalogue";
import { loadCropData } from "../../data";
import { Button, Input, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  cropEntityId,
  queryCrops,
  cropQualityCells,
  selectCropPrices,
  summarizePlantingGrowth,
} from "../../../../../core/domains/crops/catalogue";
import type {
  Crop,
  PlantingSettings,
  CropFertilizer,
} from "../../../../../core/domains/crops/contracts";
import type { ProfessionSelections } from "../../../../../core/domains/professions/catalogue";
import { useMobile } from "../../../platform/state";
import {
  EmptyState,
  Heading,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import { ListContinuation } from "../../../ui/list-continuation";
import { sorts } from "../../../features/crops/labels";
import styles from "../../../ui/mobile.module.scss";
import { SortCycle } from "../../../ui/list-toolbar";
import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import { CropCatalogueFilters } from "../../catalogue-filters";
import { catalogueSourcePacks } from "../../../features/catalogue/source-panel";
import {
  GrowthCardFooter,
  PlantingSettingsSummary,
} from "../../../features/crops/growth";

const pageSize = 36;

function CropRow({
  crop,
  pinned,
  togglePin,
  professions,
  plantingSettings,
  fertilizers,
}: {
  crop: Crop;
  pinned: boolean;
  togglePin: (id: string) => void;
  professions: ProfessionSelections;
  plantingSettings: PlantingSettings;
  fertilizers: readonly CropFertilizer[];
}) {
  const prices = cropQualityCells(
    crop.plantings,
    selectCropPrices(crop, professions),
  ).filter((price): price is number => price !== null);
  const growth = summarizePlantingGrowth(
    crop.plantings,
    professions,
    plantingSettings,
    fertilizers,
  );
  return (
    <CatalogueCard
      data-crop-id={crop.id}
      name={crop.name}
      english={crop.en}
      nativeId={crop.id}
      icon={crop.icon}
      packId={crop.contentPack}
      detailLabel={`查看${crop.name}作物详情`}
      onOpen={() => openDetail("crop", crop.id)}
      pin={{ pinned, onPin: () => togglePin(cropEntityId(crop)) }}
      tags={
        <SeasonTags
          compact
          seasons={crop.plantings.flatMap((row) => row.seasons)}
        />
      }
      metric={
        prices.length > 0 && (
          <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
        )
      }
      footer={<GrowthCardFooter summary={growth} />}
    />
  );
}

export default function CropsPage() {
  const {
    cropProfile,
    cropError,
    cropLoading,
    ensureCrops,
    retryCrops,
    preferences,
    queries,
    updateCropQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateCropQuery>[0]) {
    updateCropQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureCrops(loadCropData);
    updateQuery({ ...defaultsCropQuery });
  });
  const results = useMemo(
    () =>
      cropProfile
        ? queryCrops(
            cropProfile,
            queries.cropQuery,
            preferences.professions,
            preferences.pinnedIds,
            preferences.plantingSettings,
          )
        : null,
    [
      cropProfile,
      preferences.professions,
      preferences.pinnedIds,
      preferences.plantingSettings,
      queries.cropQuery,
    ],
  );
  return (
    <Page detail>
      <Heading title="作物图鉴" action={<PlanningSettingsButton />} />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或物品 ID"
          value={queries.cropQuery.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索作物"
        />
        {queries.cropQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除作物搜索"
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <CropCatalogueFilters
        id="catalogue-condition-crops"
        packs={
          cropProfile
            ? catalogueSourcePacks(cropProfile.contentPacks, cropProfile.crops)
            : []
        }
        query={queries.cropQuery}
        onChange={updateQuery}
      />
      <View className={styles.muted}>
        <PlantingSettingsSummary fertilizers={cropProfile?.fertilizers ?? []} />
      </View>
      {queries.cropQuery.season === "special" && (
        <Notice>
          筛选有额外种植限制的作物；它们仍有各自的生长季节，具体条件见详情。
        </Notice>
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!cropProfile && !cropError && (
        <View className={styles.section}>
          <EmptyState
            title="正在准备作物图鉴"
            description={
              cropLoading ? "读取作物与种植资料…" : "正在准备读取作物资料…"
            }
          />
        </View>
      )}
      {cropError && (
        <View className={styles.section}>
          <EmptyState
            title="作物资料加载失败"
            description={cropError}
            retry={retryCrops}
          />
        </View>
      )}
      {results && (
        <>
          <CatalogueResultToolbar
            count={results.total}
            sortControl={
              <SortCycle
                label="作物结果排序"
                value={queries.cropQuery.sort}
                options={sorts}
                onChange={(sort) => updateQuery({ sort })}
              />
            }
          />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶作物">
                {results.pinned.slice(0, limit).map((item) => (
                  <CropRow
                    key={item.crop.id}
                    crop={item.crop}
                    pinned
                    togglePin={togglePin}
                    professions={preferences.professions}
                    plantingSettings={preferences.plantingSettings}
                    fertilizers={cropProfile?.fertilizers ?? []}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="作物查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map((item) => (
                <CropRow
                  key={item.crop.id}
                  crop={item.crop}
                  pinned={false}
                  togglePin={togglePin}
                  professions={preferences.professions}
                  plantingSettings={preferences.plantingSettings}
                  fertilizers={cropProfile?.fertilizers ?? []}
                />
              ))}
          </View>
          <ListContinuation
            remaining={results.total - limit}
            onContinue={showMore}
          />
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的作物"
                description="试试更短的关键词，或调整季节、来源与收获类型。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空作物搜索与筛选"
                onClick={() =>
                  updateQuery({
                    search: "",
                    season: "all",
                    contentPack: "all",
                    harvestType: "all",
                  })
                }
              >
                清空搜索与筛选 →
              </Button>
            </View>
          )}
        </>
      )}
    </Page>
  );
}
