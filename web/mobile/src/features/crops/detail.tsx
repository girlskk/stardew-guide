import { Text, View } from "@tarojs/components";
import type {
  Crop,
  CropPlanting,
  CropSeason,
} from "../../../../core/domains/crops/contracts";
import {
  cropConditions,
  cropQualityCells,
  cropSeasons,
  selectCropPrices,
} from "../../../../core/domains/crops/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { Fact } from "../../ui/components";
import { QualityTable as ItemQualityTable } from "../../ui/quality-table";
import { seasonLabel } from "./labels";
import styles from "../../ui/crops.module.scss";

export function SeasonTags({
  seasons,
  centered = false,
}: {
  seasons: readonly CropSeason[];
  centered?: boolean;
}) {
  const selected = new Set(seasons);
  return (
    <View
      className={`${styles.seasonTags} ${centered ? styles.centeredSeasons : ""}`}
      aria-label="生长季节"
    >
      {cropSeasons
        .filter((season) => selected.has(season))
        .map((season) => (
          <Text
            className={`${styles.seasonChip} ${styles[season]}`}
            key={season}
          >
            {seasonLabel(season)}
          </Text>
        ))}
      {!selected.size && <Text>当前资料未明确</Text>}
    </View>
  );
}

/** Present common facts once; retain genuine differences between sowing rules. */
export function PlantingFact({
  crop,
  field,
  label,
}: {
  crop: Crop;
  field: "harvestExperience" | "sickle" | "trellis";
  label: string;
}) {
  const groups = new Map<CropPlanting[typeof field], Set<string>>();
  for (const planting of crop.plantings) {
    const value = planting[field];
    const names = groups.get(value) ?? new Set<string>();
    names.add(
      `${planting.seed.name}${planting.ruleId === "early-harvest" ? "（提前收获）" : ""}`,
    );
    groups.set(value, names);
  }
  const format = (value: CropPlanting[typeof field]) =>
    value === null
      ? "当前证据未明确"
      : typeof value === "boolean"
        ? value
          ? "是"
          : "否"
        : `${value} EXP`;
  return (
    <Fact label={label}>
      {[...groups].map(([value, names]) => (
        <Text className={styles.variantValue} key={String(value)}>
          {groups.size > 1 ? `${[...names].join("、")}：` : ""}
          {format(value)}
        </Text>
      ))}
    </Fact>
  );
}

export function QualityTable({
  crop,
  professions,
}: {
  crop: Crop;
  professions: ProfessionSelections;
}) {
  const conditions = cropConditions(professions);
  const prices = cropQualityCells(
    crop.plantings,
    selectCropPrices(crop, professions),
  );
  const unavailable = crop.plantings.some((row) => row.qualityMask === null)
    ? "unknown"
    : "not-produced";
  const availability = (value: number | null) =>
    value === null ? unavailable : "produced";
  const restoration = crop.restoration && {
    energy: cropQualityCells(crop.plantings, crop.restoration.energy),
    health: cropQualityCells(crop.plantings, crop.restoration.health),
  };
  return (
    <ItemQualityTable
      icon={crop.icon}
      prices={prices}
      restoration={restoration}
      productionAvailability={[
        availability(prices[0]),
        availability(prices[1]),
        availability(prices[2]),
        availability(prices[3]),
      ]}
      professionIndicators={[
        { id: "1", label: "农耕人", active: conditions.tiller },
      ]}
    />
  );
}
