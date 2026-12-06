import { useCallback, useState } from "react";
import type { plantingFilterChoices } from "../../../core/domains/crops/planting-planning";
import {
  PlanningConditionPanel,
  PlanningConditionTrigger,
} from "../features/planning/condition-panel";
import {
  cultivationTypeLabels,
  planningProduceOptions,
} from "../features/planning/crop-classification";
import {
  hasSourceFilter,
  FilterGroup,
  type FilterSelection,
} from "../ui/filter-group";
import layout from "../ui/filter-group.module.scss";

export interface PlantingFilters {
  packs: FilterSelection;
  kinds: FilterSelection;
  types: FilterSelection;
}

export const allPlantingFilters: PlantingFilters = {
  packs: null,
  kinds: null,
  types: null,
};

export const filterOptions = (ids: readonly string[]) =>
  ids.map((value) => ({
    value,
    label: value === "V" ? "原版" : (cultivationTypeLabels[value] ?? value),
  }));

interface FilterProps {
  task: "calendar" | "aging";
  choices: ReturnType<typeof plantingFilterChoices>;
  value: PlantingFilters;
  onApply: (filters: PlantingFilters) => void;
}

export function PlantingFilterPanel({
  task,
  choices,
  value,
  onApply,
}: FilterProps) {
  const calendar = task === "calendar";
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  const restricted = Object.values(value).filter(
    (selection) => selection !== null,
  ).length;
  const summary = restricted ? `已筛 ${restricted} 组` : "全部";

  function apply(filters: PlantingFilters) {
    onApply(filters);
    close();
  }

  return (
    <>
      <PlanningConditionTrigger
        id={calendar ? "calendar-other-filters" : "planning-condition-aging"}
        label="其他筛选"
        summary={summary}
        open={open}
        onClick={() => setOpen(true)}
      />
      {open && (
        <FilterPanel
          task={task}
          choices={choices}
          value={value}
          onApply={apply}
          close={close}
        />
      )}
    </>
  );
}

function FilterPanel({
  task,
  choices,
  value,
  onApply,
  close,
}: FilterProps & { close: () => void }) {
  const calendar = task === "calendar";
  const [draft, setDraft] = useState(value);

  function change(group: keyof PlantingFilters, selection: FilterSelection) {
    setDraft((current) => ({ ...current, [group]: selection }));
  }

  return (
    <PlanningConditionPanel
      id={calendar ? "calendar-filter-panel" : "planning-condition-aging-panel"}
      title="其他筛选"
      className={layout.filterPanel}
      onCancel={close}
      onReset={() => setDraft(allPlantingFilters)}
      onApply={() => onApply(draft)}
    >
      {(
        [
          ["packs", "来源", choices.sources],
          ["kinds", "种植类型", choices.kinds],
          ["types", "产物类型", choices.types],
        ] as const
      )
        .filter(([group, , ids]) => group !== "packs" || hasSourceFilter(ids))
        .map(([group, label, ids]) => (
          <FilterGroup
            key={group}
            id={task + "-filter-" + group}
            label={label}
            options={
              group === "types"
                ? planningProduceOptions(ids)
                : filterOptions(ids)
            }
            selected={draft[group]}
            onChange={(selection) => change(group, selection)}
          />
        ))}
    </PlanningConditionPanel>
  );
}
