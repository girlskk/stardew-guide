import { Button, Text, View } from "@tarojs/components";
import type {
  Forage,
  ForageSeason,
  ForageUse,
} from "../../../../core/domains/forage/contracts";
import { openCookingIngredient, SectionTitle } from "../../ui/components";
import { seasonLabel, seasonOrder } from "./labels";
import styles from "../../ui/mobile.module.scss";
import forageStyles from "../../ui/forage.module.scss";

export function ForageSeasonTags({
  values,
  special = false,
}: {
  values: readonly ForageSeason[];
  special?: boolean;
}) {
  const unique = seasonOrder.filter((season) => values.includes(season));
  return (
    <View className={forageStyles.seasonTags}>
      {unique.map((season) => (
        <Text
          className={`${forageStyles.seasonChip} ${forageStyles[season]}`}
          key={season}
          data-season={season}
        >
          {seasonLabel(season)}
        </Text>
      ))}
      {special && (
        <Text
          className={`${forageStyles.seasonChip} ${forageStyles.special}`}
          data-forage-extra-rule="true"
        >
          有额外规则
        </Text>
      )}
      {!unique.length && <Text>季节未明确</Text>}
    </View>
  );
}

const useKinds: readonly { kind: ForageUse["kind"]; label: string }[] = [
  { kind: "bundle", label: "收集包" },
  { kind: "cooking", label: "料理配方" },
  { kind: "crafting", label: "制作配方" },
  { kind: "tailoring", label: "裁缝" },
  { kind: "quest", label: "任务" },
];

export function ForageUses({ item }: { item: Forage }) {
  if (!item.uses.length) {
    return null;
  }
  const groups = useKinds
    .map((group) => ({
      ...group,
      uses: item.uses.filter((use) => use.kind === group.kind),
    }))
    .filter((group) => group.uses.length > 0);
  return (
    <>
      <SectionTitle
        title="用途与关联"
        note={`${item.uses.length} 条已收录关联`}
      />
      <View className={styles.card}>
        {groups.map((group) => (
          <View key={group.kind} className={forageStyles.block}>
            <Text className={forageStyles.blockTitle}>{group.label}</Text>
            {group.uses.map((use) => (
              <Text className={styles.body} key={use.id}>
                {use.label}
              </Text>
            ))}
            {group.kind === "cooking" && (
              <Button
                className={styles.linkButton}
                onClick={() => openCookingIngredient(`(O)${item.id}`)}
              >
                查看相关料理 →
              </Button>
            )}
          </View>
        ))}
      </View>
    </>
  );
}
