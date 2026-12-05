import { Button, Text, View } from "@tarojs/components";
import layout from "./filter-group.module.scss";
import sheet from "./processing-selection.module.scss";

export type PlanningSelection = readonly string[] | null;

export function hasSourceFilter(sourceIds: readonly string[]) {
  return sourceIds.some((id) => id !== "all" && id !== "V");
}

export const plantingTypeLabels: Record<string, string> = {
  crop: "作物",
  "fruit-tree": "果树",
  bush: "灌木",
  "category:-75": "蔬菜",
  "category:-79": "水果",
  "category:-74": "种子",
  "tag:herb_item": "草药",
  "category:-80": "花",
  "category:-81": "采集物",
};

const produceOrder = [
  "category:-75",
  "category:-79",
  "category:-80",
  "tag:herb_item",
  "category:-81",
];

export function planningProduceOptions(ids: readonly string[]) {
  const ordered = [
    ...produceOrder.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !produceOrder.includes(id)),
  ];
  return ordered.map((value) => ({
    value,
    label: plantingTypeLabels[value] ?? value,
  }));
}

type Props<T extends string> = {
  id?: string;
  label: string;
  options: readonly { value: T; label: string }[];
} & (
  | { single: true; selected: T; onChange: (value: T) => void }
  | {
      single?: false;
      selected: PlanningSelection;
      onChange: (value: PlanningSelection) => void;
    }
);

export function SourceFilterGroup<T extends string>(props: Props<T>) {
  return hasSourceFilter(props.options.map(({ value }) => value)) ? (
    <PlanningFilterGroup {...props} />
  ) : null;
}

export function PlanningFilterChip({
  value,
  label,
  active,
  onClick,
}: {
  value: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      className={
        active
          ? layout.filterChip + " " + layout.filterChipSelected
          : layout.filterChip
      }
      aria-label={label}
      aria-pressed={active}
      data-planning-option={value}
      onClick={onClick}
    >
      <Text className={layout.filterCheck} aria-hidden>
        {active ? "✓" : ""}
      </Text>
      <Text>{label}</Text>
    </Button>
  );
}

export function PlanningFilterGroup<T extends string>(props: Props<T>) {
  const { id, label, options } = props;
  function select(value: T) {
    if (props.single) {
      props.onChange(value);
      return;
    }
    const current = props.selected ?? options.map((option) => option.value);
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    props.onChange(
      options.every((option) => next.includes(option.value)) ? null : next,
    );
  }
  return (
    <View {...(id && { id })} role="group" aria-label={label}>
      <Text className={sheet.groupLabel}>{label}</Text>
      <View className={layout.filterOptions}>
        {options.map((option) => {
          const active = props.single
            ? props.selected === option.value
            : props.selected === null || props.selected.includes(option.value);
          return (
            <PlanningFilterChip
              key={option.value}
              {...option}
              active={active}
              onClick={() => select(option.value)}
            />
          );
        })}
      </View>
    </View>
  );
}
