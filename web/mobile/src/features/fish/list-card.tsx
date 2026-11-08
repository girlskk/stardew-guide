import { Text } from "@tarojs/components";
import type { FishListItem } from "../../../../core/domains/fish/catalogue";
import type { Fish } from "../../../../core/domains/fish/contracts";
import { CatalogueCard, CataloguePrice } from "../../ui/catalogue-card";
import { openDetail } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import cardStyles from "../../ui/catalogue-card.module.scss";
import { captureLocations, displayUnits } from "./capture";
import { seasonLabel } from "./labels";

function locationPreview(fish: Fish): string {
  const [first, ...rest] = captureLocations(
    fish.habitats.filter((habitat) => !habitat.magic),
  );
  const prefix = "地点 · ";
  if (!first)
    return prefix + (fish.habitats.length ? "见魔法鱼饵规则" : "未收录");

  // Reserve space for whole names and an omission marker in the iPhone 16 footer.
  const budget = 26;
  let preview = prefix + first.name;
  for (const [index, location] of rest.entries()) {
    const next = preview + "、" + location.name;
    const suffix = index < rest.length - 1 ? "等" : "";
    if (displayUnits(next + suffix) > budget) return preview + "等";
    preview = next;
  }
  return preview;
}

export function FishListCard({
  item: { fish, prices },
  pin,
}: {
  item: FishListItem;
  pin?: { pinned: boolean; onPin: () => void };
}) {
  return (
    <CatalogueCard
      name={fish.name}
      english={fish.en}
      icon={fish.icon}
      packId={fish.contentPack}
      detailLabel={`查看${fish.name}详情`}
      onOpen={() => openDetail("fish", fish.id)}
      {...(pin && { pin })}
      data-fish-id={fish.id}
      tags={
        <>
          {fish.habitatSeasons.map((season) => (
            <Text className={styles.tag} key={season}>
              {seasonLabel(season)}
            </Text>
          ))}
          {fish.habitatSeasons.length === 0 && (
            <Text className={styles.tag}>季节见详情</Text>
          )}
          {fish.legendary && (
            <Text className={`${styles.tag} ${styles.goldTag}`}>传说</Text>
          )}
        </>
      }
      metric={
        <CataloguePrice range={[Math.min(...prices), Math.max(...prices)]} />
      }
      footer={
        <Text className={cardStyles.oneLine}>{locationPreview(fish)}</Text>
      }
    />
  );
}
