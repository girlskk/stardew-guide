import { Text, View } from "@tarojs/components";
import { PinButton } from "./components";
import styles from "./source-badge.module.scss";

/** Stable palette keyed by the content pack IDs supplied by each domain. */
const sourceColors = new Map([
  ["SVE", "#a42f42"],
  ["RSV", "#653b70"],
  ["ES", "#346e3c"],
  ["SNS", "#2e5b86"],
  ["BF", "#784b26"],
  ["MC", "#28665d"],
  ["MF", "#893664"],
  ["AM", "#575e2d"],
  ["CR", "#514586"],
]);

export function SourceBadge({ packId }: { packId: string }) {
  if (packId === "V") return null;
  const backgroundColor = sourceColors.get(packId) ?? "#435d50";
  return (
    <Text
      className={styles.badge}
      style={{ backgroundColor }}
      data-content-pack={packId}
      aria-label={`来源：${packId}`}
    >
      {packId}
    </Text>
  );
}

export function ListSourcePin({
  packId,
  name,
  pinned,
  onPin,
}: {
  packId: string;
  name: string;
  pinned: boolean;
  onPin: () => void;
}) {
  return (
    <View className={styles.rowTools}>
      <SourceBadge packId={packId} />
      <PinButton name={name} pinned={pinned} onClick={onPin} />
    </View>
  );
}
