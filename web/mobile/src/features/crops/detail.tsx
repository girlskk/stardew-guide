import { Text, View } from "@tarojs/components";
import type {
  Crop,
  CropPlanting,
  CropSeason,
} from "../../../../core/domains/crops/contracts";
import {
  cropConditions,
  cropSeasons,
  selectCropPrices,
} from "../../../../core/domains/crops/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { Fact } from "../../ui/components";
import { QualityTable as ItemQualityTable } from "../../ui/quality-table";
import { seasonLabel } from "./labels";
import styles from "../../ui/crops.module.scss";

export function SeasonTags({ seasons }: { seasons: readonly CropSeason[] }) {
  const selected = new Set(seasons);
  return (
    <View className={styles.seasonTags} aria-label="生长季节">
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
  return (
    <ItemQualityTable
      icon={crop.icon}
      prices={selectCropPrices(crop, professions)}
      restoration={crop.restoration}
      professionIndicators={[
        { id: "1", label: "农耕人", active: conditions.tiller },
      ]}
    />
  );
}
