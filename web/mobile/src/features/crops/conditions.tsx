import { Text, View } from "@tarojs/components";
import { skills } from "../../../../core/domains/professions/catalogue";
import { useMobile } from "../../platform/state";
import styles from "../../ui/mobile.module.scss";

/** The My page owns profession selection; crop pages only show its effect. */
export function CropConditionSummary() {
  const { preferences } = useMobile();
  const selected = preferences.professions.farming;
  const branch = skills
    .find((skill) => skill.id === "farming")
    ?.branches.find((entry) => entry.id === selected.level5);
  const child = branch?.children.find((entry) => entry[0] === selected.level10);
  const label = branch
    ? child
      ? `${branch.name} → ${child[1]}`
      : branch.name
    : "未选择耕种职业";
  return (
    <View className={styles.conditionBar}>
      <Text>{label}</Text>
    </View>
  );
}
