import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  querySeeds,
  seedEntityId,
} from "../../../../../core/domains/crops/seed-catalogue";
import type { SeedQuery } from "../../../../../core/domains/crops/seed-catalogue";
import type {
  SeedDetail,
  PlantingSettings,
  CropFertilizer,
} from "../../../../../core/domains/crops/contracts";
import type { ProfessionSelections } from "../../../../../core/domains/professions/catalogue";
import { loadCropData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard } from "../../../ui/catalogue-card";
import { CropConditionSummary } from "../../../features/crops/conditions";
import { seasonLabel, seasons } from "../../../features/crops/labels";
import {
  seedPresentation,
  seedPurchaseSummary,
} from "../../../features/crops/seed";
import { cropSeasons } from "../../../../../core/domains/crops/catalogue";
import styles from "../../../ui/mobile.module.scss";
import cropStyles from "../../../ui/crops.module.scss";
import seedStyles from "../../../ui/seed-list.module.scss";
import {
  GrowthEffectTags,
  PlantingSettingsControl,
} from "../../../features/crops/growth";
import { summarizePlantingGrowth } from "../../../../../core/domains/crops/catalogue";

const session = { scrollTop: 0, expanded: false, plantingExpanded: false };
const sorts: readonly { value: SeedQuery["sort"]; label: string }[] = [
  { value: "name", label: "按名称排序" },
  { value: "price-asc", label: "购买参考从低到高" },
  { value: "price-desc", label: "购买参考从高到低" },
  { value: "growth-asc", label: "成熟时间从短到长" },
];

function SeedRow({
  detail,
  professions,
  pinned,
  togglePin,
  plantingSettings,
  fertilizers,
}: {
  detail: SeedDetail;
  professions: ProfessionSelections;
  pinned: boolean;
  togglePin: (id: string) => void;
  plantingSettings: PlantingSettings;
  fertilizers: readonly CropFertilizer[];
}) {
  const { seed, plantings } = detail;
  const presentation = seedPresentation(
    detail,
    professions,
    plantingSettings,
    fertilizers,
  );
  const knownSeasons = new Set(
    plantings.flatMap(({ planting }) => planting.seasons),
  );
  const seasonText = cropSeasons
    .filter((season) => knownSeasons.has(season))
    .map(seasonLabel)
    .join(" · ");
  const names = new Map<string, number>();
  for (const crop of presentation.crops)
    names.set(crop.name, (names.get(crop.name) ?? 0) + 1);
  const harvests = presentation.crops.map((crop) =>
    (names.get(crop.name) ?? 0) > 1 ? crop.en : crop.name,
  );
  const harvestText =
    harvests.length > 2
      ? `${harvests.slice(0, 2).join("、")}等 ${harvests.length} 种`
      : harvests.join("、");
  return (
    <CatalogueCard
      data-seed-id={seed.id}
      name={seed.name}
      english={seed.en}
      icon={seed.icon}
      packId={seed.contentPack}
      detailLabel={`查看${seed.name}种子详情`}
      onOpen={() => openDetail("seed", seed.id)}
      pin={{ pinned, onPin: () => togglePin(seedEntityId(seed)) }}
      tags={<Text className={styles.tag}>{seasonText || "季节未明确"}</Text>}
      metric={
        <View aria-label="种子列表购买参考">
          <Text className={styles.price}>{seedPurchaseSummary(seed)}</Text>
          <Text className={cropStyles.priceCaption}>购买参考</Text>
        </View>
      }
      footer={
        <>
          <View className={cropStyles.growthLine}>
            <Text>生长周期</Text>
            <Text className={seedStyles.growth} aria-label="种子列表生长周期">
              {presentation.growth}
            </Text>
            <GrowthEffectTags
              inline
              effects={
                summarizePlantingGrowth(
                  plantings.map((row) => row.planting),
                  professions,
                  plantingSettings,
                  fertilizers,
                ).effects
              }
            />
          </View>
          <View className={seedStyles.facts}>
            <Text className={seedStyles.fact}>
              收获 · {harvestText || "收获资料未明确"}
            </Text>
            <Text className={seedStyles.fact}>
              {presentation.singleHarvest
                ? "单次收获"
                : `复收周期 · ${presentation.regrow}`}
            </Text>
          </View>
        </>
      }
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
    updateSeedQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [expanded, setExpanded] = useState(session.expanded);
  const [plantingExpanded, setPlantingExpanded] = useState(
    session.plantingExpanded,
  );
  const scrollTop = useRef(session.scrollTop);
  usePageScroll((event) => {
    scrollTop.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    ensureCrops(loadCropData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const results = useMemo(
    () =>
      cropProfile
        ? querySeeds(
            cropProfile,
            preferences.seedQuery,
            preferences.professions,
            preferences.pinnedIds,
            preferences.plantingSettings,
          )
        : null,
    [cropProfile, preferences],
  );
  return (
    <Page detail>
      <Heading title="种子图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索种子名、物品 ID 或收获物"
          value={preferences.seedQuery.search}
          onInput={(event) => updateSeedQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索种子"
        />
        {preferences.seedQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除种子搜索"
            onClick={() => updateSeedQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={cropStyles.seasons} aria-label="种子季节筛选">
        {seasons.map((season) => (
          <Button
            key={season.value}
            className={`${cropStyles.season} ${preferences.seedQuery.season === season.value ? cropStyles.seasonActive : ""}`}
            aria-label={`筛选${season.label}种子`}
            aria-pressed={preferences.seedQuery.season === season.value}
            onClick={() => updateSeedQuery({ season: season.value })}
          >
            <Text className={cropStyles.seasonMark}>{season.mark}</Text>
            <Text>{season.label}</Text>
          </Button>
        ))}
      </View>
      <View className={styles.conditionBar}>
        <Text>
          {modSelectionLabel(preferences.selectedMods)} · 当前职业生长周期
        </Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起种子筛选" : "展开种子筛选"}
          onClick={() => {
            const next = !expanded;
            session.expanded = next;
            setExpanded(next);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && cropProfile && (
        <View className={styles.filters}>
          <Choice
            label="种子内容来源"
            value={preferences.seedQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...cropProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateSeedQuery({ contentPack })}
          />
          <Choice
            label="种子结果排序"
            value={preferences.seedQuery.sort}
            options={sorts}
            onChange={(sort) => updateSeedQuery({ sort })}
          />
        </View>
      )}
      <PlantingSettingsControl
        fertilizers={cropProfile?.fertilizers ?? []}
        expanded={plantingExpanded}
        onToggle={() => {
          session.plantingExpanded = !plantingExpanded;
          setPlantingExpanded(!plantingExpanded);
        }}
      />
      <CropConditionSummary />
      {preferences.seedQuery.season === "special" && (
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
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶种子">
                {results.pinned.map(({ detail }) => (
                  <SeedRow
                    key={detail.seed.id}
                    detail={detail}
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
          <SectionTitle
            title={results.pinned.length ? "其他种子" : "全部种子"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="种子查询结果">
            {results.others.map(({ detail }) => (
              <SeedRow
                key={detail.seed.id}
                detail={detail}
                professions={preferences.professions}
                plantingSettings={preferences.plantingSettings}
                fertilizers={cropProfile?.fertilizers ?? []}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的种子"
                description="试试更短的关键词，或调整季节与来源。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空种子搜索与筛选"
                onClick={() =>
                  updateSeedQuery({
                    search: "",
                    season: "all",
                    contentPack: "all",
                  })
                }
              >
                清空搜索与筛选 →
              </Button>
            </View>
          )}
          <Text className={styles.scope}>
            生长周期计入当前职业和种植设置，多个收获规则按实际范围显示。购买排序按已收录非限量固定金币报价的最低值，未明确报价的种子置后。
          </Text>
          <Text className={styles.scope}>
            此目录收录年度作物与花卉种子；树苗与灌木种苗请到各自分类，随机种子资料尚未接入。
          </Text>
        </>
      )}
    </Page>
  );
}
