import { Text, View } from "@tarojs/components";
import { skills } from "../../../../core/domains/professions/catalogue";
import { useMobile } from "../../platform/state";
import styles from "../../ui/mobile.module.scss";

/** Profession selection belongs to My; forage pages only explain the selection. */
export function ForageConditionSummary() {
  const { preferences } = useMobile();
  const selected = preferences.professions.foraging;
  const branch = skills
    .find((skill) => skill.id === "foraging")
    ?.branches.find((entry) => entry.id === selected.level5);
  const child = branch?.children.find((entry) => entry[0] === selected.level10);
  const label = branch
    ? child
      ? `${branch.name} → ${child[1]}`
      : branch.name
    : "未选择采集职业";
  return (
    <View className={styles.conditionBar}>
      <Text>{label}</Text>
    </View>
  );
}
