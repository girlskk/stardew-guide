import { Button, Text, View } from "@tarojs/components";
import type { CropFertilizer } from "../../../../core/domains/crops/contracts";
import type { GrowthSummary } from "../../../../core/domains/crops/catalogue";
import { useMobile } from "../../platform/state";
import { Choice } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import cropStyles from "../../ui/crops.module.scss";

/** Only the selected native scenario supplies effect status; these are not editing controls. */
export function GrowthEffectTags({
  effects,
  inline = false,
}: {
  effects: GrowthSummary["effects"];
  inline?: boolean;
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
        if (key === "paddy" && !effects.paddy.applicable) return null;
        const state = effects[key],
          status = state.partial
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
              {label}
              {state.partial ? "（部分）" : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function PlantingSettingsControl({
  fertilizers,
  expanded,
  onToggle,
}: {
  fertilizers: readonly CropFertilizer[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const { preferences, updatePlantingSettings } = useMobile();
  const selected = preferences.plantingSettings,
    fertil = fertilizers.find((row) => row.id === selected.fertilizerId);
  return (
    <>
      <View className={styles.conditionBar}>
        <Text>
          {fertil?.name ?? "种植资料准备中"} ·{" "}
          {selected.paddyWatered ? "临水" : "不临水"}
        </Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起种植设置" : "展开种植设置"}
          onClick={onToggle}
        >
          {expanded ? "收起种植设置 −" : "种植设置 +"}
        </Button>
      </View>
      {expanded && fertilizers.length > 0 && (
        <View className={styles.filters} role="group" aria-label="种植设置">
          <Choice
            label="种植肥料"
            value={selected.fertilizerId}
            options={fertilizers.map((row) => ({
              value: row.id,
              label: row.name,
            }))}
            onChange={(fertilizerId) =>
              updatePlantingSettings({ fertilizerId })
            }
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
          <Text className={cropStyles.detailNote}>
            只对符合原生条件的种植方式生效；职业与事件在“我的”中选择。
          </Text>
        </View>
      )}
    </>
  );
}
