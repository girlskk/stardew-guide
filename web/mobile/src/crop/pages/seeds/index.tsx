import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import { SeasonTags } from "../../../ui/season-tags";
import { useListSession } from "../../../platform/list-session";
import { defaultsSeedQuery } from "../../../../../core/domains/crops/seed-catalogue";
import { Button, Input, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";

import {
  querySeeds,
  seedEntityId,
} from "../../../../../core/domains/crops/seed-catalogue";
import type { SeedCostReference } from "../../../../../core/domains/crops/seed-catalogue";
import type {
  SeedDetail,
  PlantingSettings,
  CropFertilizer,
} from "../../../../../core/domains/crops/contracts";
import type { ProfessionSelections } from "../../../../../core/domains/professions/catalogue";
import { loadCropData } from "../../data";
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
import { DataNotes } from "../../../ui/data-notes";
import { seedCostSummary } from "../../../features/crops/seed";
import { summarizePlantingGrowth } from "../../../../../core/domains/crops/catalogue";
import styles from "../../../ui/mobile.module.scss";
import { SortCycle } from "../../../ui/list-toolbar";
import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import { CropCatalogueFilters } from "../../catalogue-filters";
import { catalogueSourcePacks } from "../../../features/catalogue/source-panel";
import { sorts } from "../../../features/crops/labels";
import {
  GrowthCardFooter,
  PlantingSettingsSummary,
} from "../../../features/crops/growth";

const pageSize = 36;

function SeedRow({
  detail,
  cost,
  professions,
  pinned,
  togglePin,
  plantingSettings,
  fertilizers,
}: {
  detail: SeedDetail;
  cost: SeedCostReference | null;
  professions: ProfessionSelections;
  pinned: boolean;
  togglePin: (id: string) => void;
  plantingSettings: PlantingSettings;
  fertilizers: readonly CropFertilizer[];
}) {
  const { seed, plantings } = detail;
  const growth = summarizePlantingGrowth(
    plantings.map((row) => row.planting),
    professions,
    plantingSettings,
    fertilizers,
  );
  return (
    <CatalogueCard
      data-seed-id={seed.id}
      name={seed.name}
      english={seed.en}
      nativeId={seed.id}
      icon={seed.icon}
      packId={seed.contentPack}
      detailLabel={`查看${seed.name}种子详情`}
      onOpen={() => openDetail("seed", seed.id)}
      pin={{ pinned, onPin: () => togglePin(seedEntityId(seed)) }}
      tags={
        <SeasonTags
          compact
          seasons={plantings.flatMap(({ planting }) => planting.seasons)}
        />
      }
      metric={
        <View>
          <View aria-label="种子列表直卖售价">
            {seed.salePrice === null ? (
              <Text className={styles.price}>未核实</Text>
            ) : (
              <CataloguePrice range={[seed.salePrice, seed.salePrice]} />
            )}
            <Text className={styles.sectionNote}>直卖售价</Text>
          </View>
          <View className={styles.sectionNote}>
            获取{" "}
            <Text aria-label="种子列表购买参考">
              {seedCostSummary(seed, cost)}
            </Text>
            {cost?.kind === "limited-gold" ? " · 随机／限量" : ""}
          </View>
        </View>
      }
      footer={<GrowthCardFooter summary={growth} />}
    />
  );
}

export default function SeedsPage() {
  const {
    cropProfile,
    cropError,
    cropLoading,
    ensureCrops,
    retryCrops,
    preferences,
    queries,
    updateSeedQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  function updateQuery(changes: Parameters<typeof updateSeedQuery>[0]) {
    updateSeedQuery(changes);
    setLimit(pageSize);
  }
  useListSession(() => {
    ensureCrops(loadCropData);
    updateQuery({ ...defaultsSeedQuery });
  });
  const results = useMemo(
    () =>
      cropProfile
        ? querySeeds(
            cropProfile,
            queries.seedQuery,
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
      queries.seedQuery,
    ],
  );
  return (
    <Page detail>
      <Heading title="种子图鉴" action={<PlanningSettingsButton />} />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索种子名、物品 ID 或收获物"
          value={queries.seedQuery.search}
          onInput={(event) => updateQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索种子"
        />
        {queries.seedQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除种子搜索"
            onClick={() => updateQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <CropCatalogueFilters
        id="catalogue-condition-seeds"
        packs={
          cropProfile
            ? catalogueSourcePacks(
                cropProfile.contentPacks,
                cropProfile.crops.flatMap((crop) =>
                  crop.plantings.map(({ seed }) => seed),
                ),
              )
            : []
        }
        query={queries.seedQuery}
        onChange={updateQuery}
      />
      <View className={styles.muted}>
        <PlantingSettingsSummary fertilizers={cropProfile?.fertilizers ?? []} />
      </View>
      {queries.seedQuery.season === "special" && (
        <Notice>
          筛选存在额外种植限制的种子；具体地点、季节与条件见同一种子详情。
        </Notice>
      )}
      {storageError && <Notice>{storageError}</Notice>}
      {!cropProfile && !cropError && (
        <View className={styles.section}>
          <EmptyState
            title="正在准备种子图鉴"
            description={
              cropLoading ? "读取种子与种植资料…" : "正在准备读取种子资料…"
            }
          />
        </View>
      )}
      {cropError && (
        <View className={styles.section}>
          <EmptyState
            title="种子资料加载失败"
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
                label="种子结果排序"
                value={queries.seedQuery.sort}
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
              <View role="list" aria-label="置顶种子">
                {results.pinned.slice(0, limit).map(({ detail, cost }) => (
                  <SeedRow
                    key={detail.seed.id}
                    detail={detail}
                    cost={cost}
                    professions={preferences.professions}
                    plantingSettings={preferences.plantingSettings}
                    fertilizers={cropProfile?.fertilizers ?? []}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="种子查询结果">
            {results.others
              .slice(0, Math.max(0, limit - results.pinned.length))
              .map(({ detail, cost }) => (
                <SeedRow
                  key={detail.seed.id}
                  detail={detail}
                  cost={cost}
                  professions={preferences.professions}
                  plantingSettings={preferences.plantingSettings}
                  fertilizers={cropProfile?.fertilizers ?? []}
                  pinned={false}
                  togglePin={togglePin}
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
                title="没有符合条件的种子"
                description="试试更短的关键词，或调整季节、来源与收获类型。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空种子搜索与筛选"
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
          <DataNotes
            notes={[
              "获取成本排序先列固定金币报价，再按同种材料需要的数量排序，未明确成本置后。",
              "此目录收录年度作物与花卉种子；树苗与灌木种苗请到各自分类，随机种子资料尚未接入。",
            ]}
          />
        </>
      )}
    </Page>
  );
}
