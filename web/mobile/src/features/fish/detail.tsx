import { Button, Image, Text, View } from "@tarojs/components";
import { useState } from "react";
import type { Fish, Habitat } from "../../../../core/domains/fish/contracts";
import { assetUrl } from "../../platform/data";
import { useMobile } from "../../platform/state";
import { PinButton } from "../../ui/components";
import { SeasonTags } from "../../ui/season-tags";
import { captureLocations, displayUnits, presentCapture } from "./capture";
import styles from "../../ui/fish.module.scss";

const motionLabels = {
  mixed: "混合型",
  dart: "猛冲型",
  smooth: "平滑型",
  sinker: "下沉型",
  floater: "上浮型",
} as const;

interface DetailLocation {
  readonly id: string;
  readonly name: string;
}

function captureSummary(fish: Fish) {
  const ordinary = fish.habitats.filter(
    (habitat) => habitat.context.specialReasons.length === 0,
  );
  const available = fish.habitats.filter((habitat) => !habitat.magic);
  const availableSeasons = new Set(
    available.flatMap((habitat) => habitat.seasons),
  );
  const seasons = (["spring", "summer", "fall", "winter"] as const).filter(
    (season) => availableSeasons.has(season),
  );
  const presentation = presentCapture(fish.habitats);
  const fieldValue = (field: "time" | "weather") => {
    if (!fish.habitats.length) return "未收录";
    if (!ordinary.length) return "见特殊规则";
    const common = presentation.common.find((fact) => fact.field === field);
    if (common) return common.value;
    if (
      ordinary.every((habitat) =>
        field === "time"
          ? habitat.capture.method === "rod" &&
            habitat.capture.times.length === 0
          : habitat.capture.weatherId === "unsupported",
      )
    )
      return field === "weather" ? "待核实" : "未明确";
    return "依地点变化";
  };
  return {
    seasons,
    seasonFallback: !fish.habitats.length
      ? "未收录"
      : available.length
        ? "未明确"
        : "仅魔法鱼饵，见下方",
    weather: fieldValue("weather"),
    time: fieldValue("time"),
    locations: captureLocations(available),
    locationFallback: fish.habitats.length ? "见魔法鱼饵规则" : "未收录",
    level: minimumLevel(ordinary, fish),
  };
}

/** Only explicit capture gates describe the required level, never a profession. */
function minimumLevel(ordinary: readonly Habitat[], fish: Fish): string {
  if (fish.catchProfile.methodId === "trap") return "不适用";
  if (!fish.habitats.length) return "未收录";
  if (!ordinary.length) return "见特殊规则";
  const levels = ordinary.map((habitat) => habitat.context.minimumFishingLevel);
  const first = levels[0];
  if (
    first !== undefined &&
    first !== null &&
    levels.every((level) => level === first)
  )
    return first === 0 ? "无等级要求" : `${first} 级`;
  return levels.every((level) => level === null) ? "未明确" : "依地点变化";
}

function Property({ label, value }: { label: string; value: string }) {
  return (
    <View className={styles.property} role="group" aria-label={label}>
      <Text className={styles.propertyLabel}>{label}</Text>
      <Text className={styles.propertyValue}>{value}</Text>
    </View>
  );
}

function LocationProperty({
  locations,
  fallback,
}: {
  locations: readonly DetailLocation[];
  fallback: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const previewBudget = 16;
  const fullText = locations.map((location) => location.name).join("、");
  const canExpand =
    locations.length > 1 &&
    (locations.length > 2 || displayUnits(fullText) > previewBudget);
  const suffix = `等${locations.length}处`;
  const twoNames = locations
    .slice(0, 2)
    .map((location) => location.name)
    .join("、");
  const shortNames =
    displayUnits(twoNames + suffix) <= previewBudget
      ? twoNames
      : (locations[0]?.name ?? "");
  const preview = canExpand ? `${shortNames}${suffix}` : fullText || fallback;
  return (
    <View className={styles.property} role="group" aria-label="出现地点">
      <Text className={styles.propertyLabel}>出现地点</Text>
      <View className={styles.locationValue}>
        {expanded ? (
          <>
            <Text className={styles.locationSummary}>
              共{locations.length}处
            </Text>
            <View
              role="list"
              aria-label="全部出现地点"
              className={styles.locations}
            >
              {locations.map((location) => (
                <View
                  role="listitem"
                  data-location-key={location.id}
                  key={location.id}
                >
                  <Text className={styles.locationName}>{location.name}</Text>
                </View>
              ))}
            </View>
            <Text className={styles.locationHint}>
              各地点的完整条件见下方。
            </Text>
          </>
        ) : (
          <Text className={styles.locationSummary}>{preview}</Text>
        )}
        {canExpand && (
          <Button
            className={styles.locationToggle}
            aria-label={expanded ? "收起出现地点" : "展开出现地点"}
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "收起" : "展开"}
          </Button>
        )}
      </View>
    </View>
  );
}

export function FishCoreDetails({
  fish,
  source,
  pinned,
  onTogglePin,
}: {
  fish: Fish;
  source: string;
  pinned: boolean;
  onTogglePin(): void;
}) {
  const { preferences } = useMobile();
  const summary = captureSummary(fish);
  const icon = assetUrl(fish.icon);
  const { catchProfile } = fish;
  const difficulty =
    catchProfile.methodId === "trap"
      ? "不适用"
      : catchProfile.difficulty === null
        ? "未明确"
        : String(catchProfile.difficulty);
  const motion =
    catchProfile.methodId === "trap"
      ? "不适用"
      : catchProfile.motionId === null
        ? "未明确"
        : motionLabels[catchProfile.motionId];
  return (
    <View role="region" aria-label="鱼类核心信息">
      <View className={styles.hero}>
        <View className={styles.iconFrame}>
          {icon ? (
            <Image src={icon} mode="scaleToFill" className={styles.icon} />
          ) : (
            <Text className={styles.missingIcon}>?</Text>
          )}
        </View>
        <View className={styles.identity}>
          <Text className={styles.name}>{fish.name}</Text>
          <Text className={styles.english}>{fish.en}</Text>
          <View className={styles.tags}>
            <Text className={styles.source}>{source}</Text>
            {fish.legendary && (
              <Text className={styles.legendary}>传说鱼类</Text>
            )}
          </View>
        </View>
        <PinButton pinned={pinned} name={fish.name} onClick={onTogglePin} />
      </View>
      <View className={styles.overview} role="region" aria-label="季节天气概览">
        <View className={styles.metric} role="group" aria-label="季节">
          <View className={styles.seasonTags}>
            {summary.seasons.length ? (
              <SeasonTags seasons={summary.seasons} label="出现季节标签" />
            ) : (
              <Text className={styles.seasonEmpty}>
                {summary.seasonFallback}
              </Text>
            )}
          </View>
          <Text className={styles.metricLabel}>出现季节</Text>
        </View>
        <View className={styles.metric} role="group" aria-label="天气">
          <Text className={`${styles.metricValue} ${styles.weather}`}>
            {summary.weather}
          </Text>
          <Text className={styles.metricLabel}>出现天气</Text>
        </View>
      </View>
      <View
        className={styles.properties}
        role="region"
        aria-label="鱼类基础属性"
      >
        <Property label="出现时间" value={summary.time} />
        <LocationProperty
          key={JSON.stringify([
            fish.id,
            preferences.selectedMods,
            summary.locations.map((location) => location.id).sort(),
          ])}
          locations={summary.locations}
          fallback={summary.locationFallback}
        />
        <Property label="难度" value={difficulty} />
        <Property label="行为" value={motion} />
        <Property label="钓鱼等级" value={summary.level} />
      </View>
    </View>
  );
}
