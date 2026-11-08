import { Text, View } from "@tarojs/components";
import type {
  Forage,
  ForageSeason,
  ForageUse,
} from "../../../../core/domains/forage/contracts";
import { SectionTitle } from "../../ui/components";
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
          data-season="special"
        >
          特殊
        </Text>
      )}
      {!unique.length && !special && <Text>季节未明确</Text>}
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
          </View>
        ))}
        {!groups.length && (
          <View className={forageStyles.block}>
            <Text className={styles.body}>
              当前资料尚未收录这项采集品的用途关联。
            </Text>
          </View>
        )}
      </View>
      <Text className={forageStyles.detailNote}>
        用途资料尚未完整收录，未列出不代表不存在。相关分类开放前，以文字显示已有关系。
      </Text>
    </>
  );
}
