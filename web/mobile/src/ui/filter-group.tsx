import { Button, Text, View } from "@tarojs/components";
import layout from "./filter-group.module.scss";

export type FilterSelection = readonly string[] | null;

export function hasSourceFilter(sourceIds: readonly string[]) {
  return sourceIds.some((id) => id !== "all" && id !== "V");
}

type Props<T extends string> = {
  id?: string;
  label: string;
  options: readonly { value: T; label: string }[];
} & (
  | { single: true; selected: T; onChange: (value: T) => void }
  | {
      single?: false;
      selected: FilterSelection;
      onChange: (value: FilterSelection) => void;
    }
);

export function SourceFilterGroup<T extends string>(props: Props<T>) {
  return hasSourceFilter(props.options.map(({ value }) => value)) ? (
    <FilterGroup {...props} />
  ) : null;
}

export function FilterChip({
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

export function FilterGroup<T extends string>(props: Props<T>) {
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
      <Text className={layout.groupLabel}>{label}</Text>
      <View className={layout.filterOptions}>
        {options.map((option) => {
          const active = props.single
            ? props.selected === option.value
            : props.selected === null || props.selected.includes(option.value);
          return (
            <FilterChip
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
