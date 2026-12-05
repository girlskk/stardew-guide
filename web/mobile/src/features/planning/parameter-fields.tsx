import { Button, Input, Text, View } from "@tarojs/components";
import { formatNumber } from "../../../../core/shared/format-number.mjs";
import { Choice } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";

export type Option = readonly [string, string];
export const choiceOptions = (options: readonly Option[]) =>
  options.map(([value, label]) => ({ value, label }));

export function FieldSelect({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  const picker = (
    <Choice
      label={label}
      value={value}
      options={choiceOptions(options)}
      onChange={onChange}
      compact={compact}
    />
  );
  return compact ? (
    picker
  ) : (
    <View className={styles.fact}>
      <Text className={styles.factLabel}>{label}</Text>
      {picker}
    </View>
  );
}
export function SearchField({
  value,
  onChange,
  label = "搜索名称",
  clearLabel = "清空搜索",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  clearLabel?: string;
}) {
  return (
    <View className={styles.search} data-planning-search="true">
      <View className={styles.searchIcon} aria-hidden />
      <Input
        type="text"
        className={styles.searchInput}
        value={value}
        placeholder={label}
        aria-label={label}
        onInput={(event) => onChange(event.detail.value)}
      />
      {value && (
        <Button
          className={styles.clearButton}
          aria-label={clearLabel}
          onClick={() => onChange("")}
        >
          ×
        </Button>
      )}
    </View>
  );
}
export const numberOptions = (start: number, end: number): Option[] =>
  Array.from({ length: end - start + 1 }, (_, i) => [
    String(start + i),
    String(start + i),
  ]);
export const seasonOptions: Option[] = [
  ["all", "全部季节"],
  ["spring", "春"],
  ["summer", "夏"],
  ["fall", "秋"],
  ["winter", "冬"],
];
export const qualityOptions: Option[] = [
  ["all", "全部品质"],
  ["0", "普通"],
  ["1", "银星"],
  ["2", "金星"],
  ["4", "铱星"],
];
export const qualityLabel = (q: number) =>
  qualityOptions.find(([value]) => value === String(q))?.[1] ?? "未知品质";
export function formatGold(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return formatNumber(value);
  }
  const magnitude = Math.abs(value);
  // Expected values can arrive just below an exact half gold after floating-point arithmetic.
  const rounded = Number.isInteger(magnitude)
    ? magnitude
    : Math.round(magnitude + Number.EPSILON * Math.max(1, magnitude));
  return formatNumber(value < 0 && rounded ? -rounded : rounded, 0);
}
