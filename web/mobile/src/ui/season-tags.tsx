import { Text, View } from "@tarojs/components";
import styles from "./season-tags.module.scss";

type SeasonId = "spring" | "summer" | "fall" | "winter";
const seasons: readonly { id: SeasonId; label: string }[] = [
  { id: "spring", label: "春" },
  { id: "summer", label: "夏" },
  { id: "fall", label: "秋" },
  { id: "winter", label: "冬" },
];

/** A shared display for explicit season IDs; absence is not an all-season claim. */
export function SeasonTags({
  seasons: selected,
  label = "季节标签",
  compact = false,
}: {
  seasons: readonly SeasonId[];
  label?: string;
  compact?: boolean;
}) {
  const tags = seasons.filter((season) => selected.includes(season.id));
  return (
    <View
      className={`${styles.tags} ${compact ? styles.compact : ""}`}
      role="group"
      aria-label={label}
    >
      {tags.map((season) => (
        <Text
          className={`${styles.tag} ${styles[season.id]}`}
          data-season={season.id}
          key={season.id}
        >
          {season.label}
        </Text>
      ))}
      {!tags.length && <Text className={styles.unknown}>未明确</Text>}
    </View>
  );
}
