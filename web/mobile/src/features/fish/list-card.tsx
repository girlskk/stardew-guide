import { Text, View } from "@tarojs/components";
import { memo } from "react";
import type { FishListItem } from "../../../../core/domains/fish/catalogue";
import type {
  Fish,
  FishingProfession,
} from "../../../../core/domains/fish/contracts";
import { CatalogueCard, CataloguePrice } from "../../ui/catalogue-card";
import { openDetail } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import cardStyles from "../../ui/catalogue-card.module.scss";
import { captureLocations, displayUnits } from "./capture";
import { SeasonTags } from "../../ui/season-tags";
import {
  entityId,
  riveraAffects,
} from "../../../../core/domains/fish/catalogue";

function locationPreview(fish: Fish): string {
  const [first, ...rest] = captureLocations(
    fish.habitats.filter((habitat) => !habitat.magic),
  );
  const prefix = "地点 · ";
  if (!first) {
    return prefix + (fish.habitats.length ? "见魔法鱼饵规则" : "未收录");
  }

  // Reserve space for whole names and an omission marker in the iPhone 16 footer.
  const budget = 26;
  let preview = prefix + first.name;
  for (const [index, location] of rest.entries()) {
    const next = preview + "、" + location.name;
    const suffix = index < rest.length - 1 ? "等" : "";
    if (displayUnits(next + suffix) > budget) {
      return preview + "等";
    }
    preview = next;
  }
  return preview;
}

export const FishListCard = memo(function FishListCard({
  item: { fish, prices },
  profession,
  riveraEnabled,
  pinned = false,
  onTogglePin,
}: {
  item: FishListItem;
  profession: FishingProfession;
  riveraEnabled: boolean;
  pinned?: boolean;
  onTogglePin?: (id: string) => void;
}) {
  const rivera = riveraAffects(fish, { profession, rivera: riveraEnabled });
  return (
    <CatalogueCard
      name={fish.name}
      english={fish.en}
      nativeId={fish.id}
      icon={fish.icon}
      packId={fish.contentPack}
      detailLabel={`查看${fish.name}详情`}
      onOpen={() => openDetail("fish", fish.id)}
      {...(onTogglePin && {
        pin: { pinned, onPin: () => onTogglePin(entityId(fish)) },
      })}
      data-fish-id={fish.id}
      tags={
        <>
          <SeasonTags compact seasons={fish.habitatSeasons} />
          {fish.legendary && (
            <Text className={`${styles.tag} ${styles.goldTag}`}>传说</Text>
          )}
        </>
      }
      metric={
        <View>
          {rivera && (
            <Text className={styles.tag} data-price-event="rivera">
              里维拉
            </Text>
          )}
          <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
        </View>
      }
      footer={
        <Text className={cardStyles.oneLine}>{locationPreview(fish)}</Text>
      }
    />
  );
});
