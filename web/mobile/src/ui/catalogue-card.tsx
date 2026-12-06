import { formatNumber } from "../../../core/shared/format-number.mjs";
import { Button, Text, View } from "@tarojs/components";
import type { ReactNode } from "react";
import { ItemIcon } from "./components";
import { SourceBadge } from "./source-badge";
import { PinButton } from "./components";
import common from "./mobile.module.scss";
import styles from "./catalogue-card.module.scss";
import { displayEnglish } from "./display-name";

export function CataloguePrice({
  range: [min, max],
}: {
  range: readonly [number, number];
}) {
  const minText = formatNumber(min, 3);
  const maxText = formatNumber(max, 3);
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
  nativeId?: string;
  icon?: string | null;
  artisanPackage?: "honey";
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
  nativeId,
  icon,
  artisanPackage,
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
      onClick={onOpen}
      {...identity}
    >
      <View className={styles.top}>
        <Button
          className={styles.main}
          aria-label={detailLabel}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
        >
          {icon !== undefined && (
            <ItemIcon
              path={icon}
              fit={iconFit ?? "scaleToFill"}
              artisanPackage={artisanPackage}
            />
          )}
          <View className={styles.info}>
            <View className={styles.nameLine}>
              <Text className={`${common.fishName} ${styles.inlineName}`}>
                {name}
              </Text>
              <SourceBadge packId={packId} />
            </View>
            {displayEnglish(english, nativeId) && (
              <Text className={common.english}>
                {displayEnglish(english, nativeId)}
              </Text>
            )}
            {tags && <View className={common.tags}>{tags}</View>}
          </View>
        </Button>
        <View className={styles.end}>
          {pin ? (
            <PinButton name={name} pinned={pin.pinned} onClick={pin.onPin} />
          ) : (
            <View className={styles.navigation}>
              <Text aria-hidden>›</Text>
            </View>
          )}
          {metric}
        </View>
      </View>
      <View className={styles.footer}>{footer}</View>
    </View>
  );
}
