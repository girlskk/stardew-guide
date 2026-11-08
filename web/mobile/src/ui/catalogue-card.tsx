import { Button, Text, View } from "@tarojs/components";
import type { ReactNode } from "react";
import { ItemIcon } from "./components";
import { ListSourcePin, SourceBadge } from "./source-badge";
import common from "./mobile.module.scss";
import styles from "./catalogue-card.module.scss";

export function CataloguePrice({
  range: [min, max],
}: {
  range: readonly [number, number];
}) {
  const minText = min.toLocaleString("zh-CN");
  const maxText = max.toLocaleString("zh-CN");
  return (
    <Text
      className={common.price}
      aria-label={`售价 ${min === max ? min : `${min}-${max}`} g`}
    >
      {min === max ? minText : `${minText}-${maxText}`}
      <Text className={common.priceUnit}>g</Text>
    </Text>
  );
}

interface CatalogueCardProps {
  name: string;
  english?: string | null;
  icon?: string | null;
  iconFit?: "aspectFit";
  packId: string;
  detailLabel: string;
  onOpen: () => void;
  pin?: { pinned: boolean; onPin: () => void };
  tags?: ReactNode;
  metric?: ReactNode;
  footer: ReactNode;
  [key: `data-${string}`]: string;
}

export function CatalogueCard({
  name,
  english,
  icon,
  iconFit,
  packId,
  detailLabel,
  onOpen,
  pin,
  tags,
  metric,
  footer,
  ...identity
}: CatalogueCardProps) {
  return (
    <View
      className={`${styles.card} ${pin?.pinned ? styles.pinned : ""}`}
      role="listitem"
      {...identity}
    >
      <View className={styles.top}>
        <Button
          className={styles.main}
          aria-label={detailLabel}
          onClick={onOpen}
        >
          {icon !== undefined && (
            <ItemIcon path={icon} fit={iconFit ?? "scaleToFill"} />
          )}
          <View className={styles.info}>
            <Text className={common.fishName}>{name}</Text>
            {english && <Text className={common.english}>{english}</Text>}
            {tags && <View className={common.tags}>{tags}</View>}
          </View>
        </Button>
        <View className={styles.end}>
          {pin ? (
            <ListSourcePin packId={packId} name={name} {...pin} />
          ) : (
            <View className={styles.navigation}>
              <SourceBadge packId={packId} />
              <Text aria-hidden>›</Text>
            </View>
          )}
          {metric}
        </View>
      </View>
      <View className={styles.footer} onClick={onOpen}>
        {footer}
      </View>
    </View>
  );
}
