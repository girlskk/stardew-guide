import { Text, View } from "@tarojs/components";
import { useMobile } from "../../platform/state";
import type {
  FishConditions,
  FishingProfession,
} from "../../../../core/domains/fish/contracts";
import { skills } from "../../../../core/domains/professions/catalogue";
import type { Preferences } from "../../platform/preferences";
import styles from "../../ui/mobile.module.scss";

const fishingModes: Readonly<Record<string, FishingProfession>> = {
  "6": "fisher",
  "7": "trapper",
  "8": "angler",
  "9": "pirate",
  "10": "mariner",
  "11": "luremaster",
};

/** Convert the normalized native selection to the fish domain's price mode. */
export function fishConditions(preferences: Preferences): FishConditions {
  const selected = preferences.professions.fishing;
  return {
    profession:
      fishingModes[selected.level10 ?? selected.level5 ?? ""] ?? "none",
    rivera: preferences.rivera && preferences.selectedMods.includes("RSV"),
  };
}

/** Results consume the conditions edited exclusively in My. */
export function ConditionSummary({ className = "" }: { className?: string }) {
  const { preferences } = useMobile();
  const selected = preferences.professions.fishing;
  const branch = skills
    .find((skill) => skill.id === "fishing")
    ?.branches.find((entry) => entry.id === selected.level5);
  const child = branch?.children.find((entry) => entry[0] === selected.level10);
  const label = branch
    ? child
      ? `${branch.name} → ${child[1]}`
      : branch.name
    : "未选择钓鱼职业";
  return (
    <View className={`${styles.conditionBar} ${className}`}>
      <Text>
        {label}
        {preferences.rivera && preferences.selectedMods.includes("RSV")
          ? " · 里维拉事件"
          : ""}
      </Text>
    </View>
  );
}
