import { Text, View } from "@tarojs/components";
import type { CropFertilizer } from "../../../../core/domains/crops/contracts";
import type { GrowthSummary } from "../../../../core/domains/crops/catalogue";
import { useMobile } from "../../platform/state";
import { Choice } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import cropStyles from "../../ui/crops.module.scss";
import { growthSummaryText } from "./labels";

/** Only the selected native scenario supplies effect status; these are not editing controls. */
export function GrowthEffectTags({
  effects,
  inline = false,
  fertilizer,
}: {
  effects: GrowthSummary["effects"];
  inline?: boolean;
  fertilizer?: CropFertilizer | undefined;
}) {
  const labels = [
    { key: "agriculturist", label: "农业学家" },
    { key: "fertilizer", label: "肥料" },
    { key: "paddy", label: "临水" },
  ] as const;
  return (
    <View
      className={
        cropStyles.growthTags +
        " " +
        (inline ? cropStyles.growthTagsInline : "")
      }
      role="group"
      aria-label="生长加成状态"
    >
      {labels.map(({ key, label }) => {
        if (key === "paddy" && !effects.paddy.applicable) {
          return null;
        }
        const state = effects[key];
        const status = state.partial
          ? "部分种植生效"
          : state.active
            ? "已生效"
            : "未生效";
        return (
          <View
            key={key}
            role="status"
            aria-label={label + "：" + status}
            data-growth-effect={key}
            data-active={state.active}
            data-partial={state.partial}
            className={
              cropStyles.growthTag +
              " " +
              (state.active
                ? cropStyles.growthActive
                : cropStyles.growthInactive)
            }
          >
            <Text>
              {key === "fertilizer" && fertilizer && fertilizer.id !== "none"
                ? `肥料 · ${fertilizer.name}`
                : label}
              {state.partial ? "（部分）" : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function GrowthCardFooter({ summary }: { summary: GrowthSummary }) {
  return (
    <View className={cropStyles.growthLine}>
      <Text>{growthSummaryText(summary)}</Text>
      <GrowthEffectTags effects={summary.effects} inline />
    </View>
  );
}

export function PlantingSettingsSummary({
  fertilizers,
}: {
  fertilizers: readonly CropFertilizer[];
}) {
  const { preferences } = useMobile();
  const selected = preferences.plantingSettings;
  const fertilizer = fertilizers.find(
    (row) => row.id === selected.fertilizerId,
  );
  return (
    <Text>
      {fertilizer?.name ?? "种植资料准备中"} ·{" "}
      {selected.paddyWatered ? "临水" : "不临水"}
    </Text>
  );
}

export function PlantingSettingsFields({
  fertilizers,
}: {
  fertilizers: readonly CropFertilizer[];
}) {
  const { preferences, updatePlantingSettings } = useMobile();
  const selected = preferences.plantingSettings;
  if (fertilizers.length === 0) {
    return null;
  }
  return (
    <View className={styles.filters} role="group" aria-label="种植设置">
      <Choice
        label="种植肥料"
        value={selected.fertilizerId}
        options={fertilizers.map((row) => ({
          value: row.id,
          label:
            row.id === "none"
              ? row.name
              : row.speedScenarioId === "none"
                ? `${row.name}（不加快成熟）`
                : `${row.name}（加快成熟）`,
        }))}
        onChange={(fertilizerId) => updatePlantingSettings({ fertilizerId })}
      />
      <Choice
        label="临水种植"
        value={selected.paddyWatered ? "on" : "off"}
        options={[
          { value: "off", label: "不临水" },
          { value: "on", label: "临水" },
        ]}
        onChange={(value) =>
          updatePlantingSettings({ paddyWatered: value === "on" })
        }
      />
      <Text className={cropStyles.detailNote}>仅对受选项影响的作物生效</Text>
    </View>
  );
}
