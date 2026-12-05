import { formatNumber } from "../../../core/shared/format-number.mjs";
import { Button, Input, Text, View } from "@tarojs/components";
import { useRef, useState } from "react";
import type { PropsWithChildren } from "react";
import styles from "./mobile.module.scss";

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  integer = false,
  updateWhileTyping = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  integer?: boolean;
  updateWhileTyping?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // Clearing an in-progress edit restores the value shown before typing,
  // even when Apply receives the tap before the input loses focus.
  const beforeEdit = useRef<number | null>(null);
  function update(text: string) {
    const number = Number(text);
    if (text.trim() && Number.isFinite(number)) {
      onChange(
        Math.min(max, Math.max(min, integer ? Math.floor(number) : number)),
      );
    } else if (beforeEdit.current !== null) {
      onChange(beforeEdit.current);
    }
  }
  return (
    <View
      className={
        updateWhileTyping
          ? `${styles.setting} ${styles.conditionNumber}`
          : styles.setting
      }
    >
      <Text className={styles.settingLabel}>{label}</Text>
      <Input
        className={updateWhileTyping ? styles.conditionInput : ""}
        type={integer ? "number" : "digit"}
        aria-label={label}
        value={draft ?? String(value)}
        onInput={(e) => {
          setDraft(e.detail.value);
          if (updateWhileTyping) {
            beforeEdit.current ??= value;
            update(e.detail.value);
          }
        }}
        onBlur={(e) => {
          if (!updateWhileTyping) {
            update(e.detail.value);
          }
          beforeEdit.current = null;
          setDraft(null);
        }}
      />
    </View>
  );
}

export function ResultCard({
  title,
  summary,
  children,
}: { title: string; summary: string } & PropsWithChildren) {
  const [open, setOpen] = useState(false);
  return (
    <View className={styles.card + " " + styles.padded}>
      <Button className={styles.linkButton} onClick={() => setOpen(!open)}>
        {title} {open ? "▴" : "▾"}
      </Button>
      <Text className={styles.body}>{summary}</Text>
      {open && children}
    </View>
  );
}
export function StatLine({ label, value }: { label: string; value: string }) {
  return (
    <Text className={styles.body}>
      {label}　{value}
    </Text>
  );
}
export const decimal = (value: number, places = 2) =>
  formatNumber(value, places);
