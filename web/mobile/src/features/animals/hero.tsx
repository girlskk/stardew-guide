import { Text, View } from "@tarojs/components";
import { ItemIcon, PinButton } from "../../ui/components";
import { SourceBadge } from "../../ui/source-badge";
import common from "../../ui/mobile.module.scss";
import { displayEnglish } from "../../ui/display-name";

export function AnimalHero({
  name,
  english,
  nativeId,
  icon,
  iconFit = "scaleToFill",
  packId,
  pinned,
  onPin,
}: {
  name: string;
  english: string | null;
  nativeId: string;
  icon: string | null;
  iconFit?: "scaleToFill" | "aspectFit";
  packId: string;
  pinned: boolean;
  onPin: () => void;
}) {
  const englishLabel = displayEnglish(english, nativeId);
  return (
    <View className={common.detailHero}>
      <ItemIcon path={icon} large fit={iconFit} />
      <View className={common.heroInfo}>
        <Text className={common.title + " " + common.heroTitle}>{name}</Text>
        {englishLabel && <Text className={common.english}>{englishLabel}</Text>}
        <View className={common.tags}>
          <SourceBadge packId={packId} />
        </View>
      </View>
      <PinButton name={name} pinned={pinned} onClick={onPin} />
    </View>
  );
}
