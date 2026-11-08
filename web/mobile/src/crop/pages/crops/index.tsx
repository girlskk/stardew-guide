import { loadCropData } from "../../data";
import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  cropEntityId,
  queryCrops,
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
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { CatalogueCard, CataloguePrice } from "../../../ui/catalogue-card";
import { CropConditionSummary } from "../../../features/crops/conditions";
import {
  growingSeasons,
  growthSummaryText,
  seasons,
  sorts,
} from "../../../features/crops/labels";
import styles from "../../../ui/mobile.module.scss";
import cropStyles from "../../../ui/crops.module.scss";
import {
  GrowthEffectTags,
  PlantingSettingsControl,
} from "../../../features/crops/growth";

// Keep presentation when this list route is released; persisted query belongs
// to MobileProvider and survives both detail return and catalogue re-entry.
const session = { scrollTop: 0, expanded: false, plantingExpanded: false };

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
  const seasonText = growingSeasons(crop);
  const prices = selectCropPrices(crop, professions);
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
      icon={crop.icon}
      packId={crop.contentPack}
      detailLabel={`查看${crop.name}作物详情`}
      onOpen={() => openDetail("crop", crop.id)}
      pin={{ pinned, onPin: () => togglePin(cropEntityId(crop)) }}
      tags={<Text className={styles.tag}>{seasonText || "季节未明确"}</Text>}
      metric={
        <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
      }
      footer={
        <View className={cropStyles.growthLine}>
          <Text>{growthSummaryText(growth)}</Text>
          <GrowthEffectTags effects={growth.effects} inline />
        </View>
      }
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
    updateCropQuery,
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
        ? queryCrops(
            cropProfile,
            preferences.cropQuery,
            preferences.professions,
            preferences.pinnedIds,
          )
        : null,
    [cropProfile, preferences],
  );
  return (
    <Page detail>
      <Heading title="作物图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或物品 ID"
          value={preferences.cropQuery.search}
          onInput={(event) => updateCropQuery({ search: event.detail.value })}
          confirmType="search"
          aria-label="搜索作物"
        />
        {preferences.cropQuery.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除作物搜索"
            onClick={() => updateCropQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <View className={cropStyles.seasons} aria-label="作物季节筛选">
        {seasons.map((season) => (
          <Button
            key={season.value}
            className={`${cropStyles.season} ${preferences.cropQuery.season === season.value ? cropStyles.seasonActive : ""}`}
            aria-label={`筛选${season.label}作物`}
            aria-pressed={preferences.cropQuery.season === season.value}
            onClick={() => updateCropQuery({ season: season.value })}
          >
            <Text className={cropStyles.seasonMark}>{season.mark}</Text>
            <Text>{season.label}</Text>
          </Button>
        ))}
      </View>
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起作物筛选" : "展开作物筛选"}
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
            label="作物内容来源"
            value={preferences.cropQuery.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...cropProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateCropQuery({ contentPack })}
          />
          <Choice
            label="作物结果排序"
            value={preferences.cropQuery.sort}
            options={sorts}
            onChange={(sort) => updateCropQuery({ sort })}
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
      {preferences.cropQuery.season === "special" && (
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
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 种`}
              />
              <View role="list" aria-label="置顶作物">
                {results.pinned.map((item) => (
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
          <SectionTitle
            title={results.pinned.length ? "其他作物" : "全部作物"}
            note={`找到 ${results.total} 种`}
          />
          <View role="list" aria-label="作物查询结果">
            {results.others.map((item) => (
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
          {results.total === 0 && (
            <View className={styles.card}>
              <EmptyState
                title="没有符合条件的作物"
                description="试试更短的关键词，或调整季节与来源。置顶记录会保留。"
              />
              <Button
                className={styles.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空作物搜索与筛选"
                onClick={() =>
                  updateCropQuery({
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
        </>
      )}
    </Page>
  );
}
