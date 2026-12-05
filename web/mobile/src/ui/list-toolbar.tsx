import { Button, Text, View } from "@tarojs/components";
import styles from "./list-toolbar.module.scss";

export function SortCycle<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const index = options.findIndex((option) => option.value === value);
  const current = options[index];
  const next = options[index + 1] ?? options[0];
  if (!current || !next || options.length < 2) {
    return null;
  }
  return (
    <Button
      className={styles.sortCycle}
      aria-label={`${label}：${current.label}`}
      onClick={() => onChange(next.value)}
    >
      <View className={styles.sortIcon} aria-hidden />
      <Text>{current.label}</Text>
    </Button>
  );
}
