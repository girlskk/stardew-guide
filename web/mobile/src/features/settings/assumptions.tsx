import { Input, Text, View } from "@tarojs/components";
import { useState } from "react";
import {
  assumptionFields,
  validAssumption,
  type AssumptionField,
} from "../../platform/planning-conditions";
import { useMobile } from "../../platform/state";
import { SectionTitle } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";

function AssumptionInput({
  field,
  value,
  onChange,
}: {
  field: AssumptionField;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  function apply(text: string) {
    const next = text.trim() === "" ? field.defaultValue : Number(text);
    if (!validAssumption(field, next)) {
      setError(true);
      return;
    }
    setDraft(null);
    setError(false);
    if (value !== next) {
      onChange(next);
    }
  }
  return (
    <View className={styles.setting}>
      <Text className={styles.settingLabel}>
        {field.label}
        {field.unit ? ` · ${field.unit}` : ""}
      </Text>
      <Input
        className={styles.select}
        aria-label={field.label}
        value={draft ?? String(value)}
        onInput={(event) => {
          setDraft(event.detail.value);
          setError(false);
        }}
        onBlur={(event) => apply(event.detail.value)}
        onConfirm={(event) => apply(event.detail.value)}
      />
      {error && (
        <View className={styles.body} role="alert">
          {"max" in field
            ? "请输入 −0.1 至 0.125，结果仍使用上次有效值。"
            : "请输入非负数字，结果仍使用上次有效值。"}
        </View>
      )}
    </View>
  );
}

export function CalculationAssumptions() {
  const { preferences, updatePreferences } = useMobile();
  return (
    <>
      <SectionTitle title="规划计算条件" />
      <View className={styles.card}>
        {assumptionFields.map((field) => (
          <AssumptionInput
            key={field.id}
            field={field}
            value={preferences.assumptions[field.id]}
            onChange={(value) =>
              updatePreferences({
                assumptions: { ...preferences.assumptions, [field.id]: value },
              })
            }
          />
        ))}
      </View>
    </>
  );
}
