import { PlantingSettingsFields } from "../../../features/crops/growth";
import { FieldSelect } from "../../../features/planning/parameter-fields";
import { ProcessingSelection } from "../../../features/planning/processing-selection";
import { CalculationAssumptions } from "../../../features/settings/assumptions";
import { usePlanningData } from "../../../platform/planning-data";
import { createDeliveredLoader } from "../../../platform/delivered-data";
import {
  dryingRackId,
  isPlanningWaySelected,
  planningWayId,
  type PlanningSettingsData,
} from "../../../features/planning/processing-ways";
import { useMobile } from "../../../platform/state";
import {
  EmptyState,
  Heading,
  Notice,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { usePlantingPlanning } from "../../data";

const loadSettings = createDeliveredLoader<PlanningSettingsData>(
  "planning-settings",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/planning-settings.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);

export default function PlantingSettingsPage() {
  const { data, error, retry } = usePlantingPlanning();
  const settings = usePlanningData(loadSettings);
  const {
    preferences,
    applyProcessingWaySelection,
    updatePreferences,
    storageError,
  } = useMobile();
  const key = preferences.selectedMods.length ? "modded" : "vanilla";
  const profile = data?.profiles[key];
  const active = new Set(preferences.selectedMods);
  const ways = settings.data?.profiles[key].ways.filter((way) =>
    way.requires.some((packs) => packs.every((pack) => active.has(pack))),
  );
  const selectedWays = (ways ?? []).filter((way) =>
    isPlanningWaySelected(way.machines, preferences.processingWaySelections),
  );
  const groups = [
    {
      id: "single",
      label: "单步设备",
      options: (ways ?? [])
        .filter((way) => way.machines.length === 1)
        .map((way) => ({ id: planningWayId(way.machines), label: way.label })),
    },
    {
      id: "chain",
      label: "多步路线",
      options: (ways ?? [])
        .filter((way) => way.machines.length > 1)
        .map((way) => ({ id: planningWayId(way.machines), label: way.label })),
    },
  ].filter((group) => group.options.length);
  return (
    <Page detail>
      <Heading title="规划设置" />
      <SectionTitle title="种植条件" />
      {profile ? (
        <PlantingSettingsFields fertilizers={profile.fertilizers} />
      ) : (
        <EmptyState
          title={error ? "资料暂时无法加载" : "正在加载种植设置"}
          description={error ?? "正在读取肥料。"}
          {...(error ? { retry } : {})}
        />
      )}
      {ways ? (
        <ProcessingSelection
          title="加工方式"
          groups={groups}
          selected={selectedWays.map((way) => planningWayId(way.machines))}
          scopeKey={JSON.stringify(preferences.selectedMods)}
          presets={groups.map((group) => ({
            id: group.id,
            label: group.id === "single" ? "仅单步" : "仅多步",
            ids: group.options.map((option) => option.id),
          }))}
          description="种植、作物加工、畜产品加工和动物饲养共用这份选择。直卖始终参与种植和养殖的收益比较。"
          emptySummary="尚未选择加工路线"
          onApply={(ids) =>
            applyProcessingWaySelection(
              ways.map((way) => planningWayId(way.machines)),
              ids,
            )
          }
        />
      ) : (
        <EmptyState
          title={settings.error ? "加工方式加载失败" : "正在加载加工方式"}
          description={settings.error ?? "正在读取已收录的加工路线。"}
          {...(settings.error ? { retry: settings.retry } : {})}
        />
      )}
      {selectedWays.some((way) => way.machines.includes(dryingRackId)) && (
        <FieldSelect
          label="晾晒环境"
          value={preferences.dryingRackIndoors ? "indoors" : "outdoors"}
          options={[
            ["outdoors", "室外无雨"],
            ["indoors", "室内"],
          ]}
          onChange={(value) =>
            updatePreferences({ dryingRackIndoors: value === "indoors" })
          }
        />
      )}
      <CalculationAssumptions />
      {storageError && <Notice>{storageError}</Notice>}
    </Page>
  );
}
