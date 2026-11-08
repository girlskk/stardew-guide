import { Text, View } from "@tarojs/components";
import { ItemIcon, PinButton } from "../../ui/components";
import { SourceBadge } from "../../ui/source-badge";
import common from "../../ui/mobile.module.scss";

export function AnimalHero({
  name,
  english,
  icon,
  iconFit = "scaleToFill",
  packId,
  pinned,
  onPin,
}: {
  name: string;
  english: string | null;
  icon: string | null;
  iconFit?: "scaleToFill" | "aspectFit";
  packId: string;
  pinned: boolean;
  onPin: () => void;
}) {
  return (
    <View className={common.detailHero}>
      <ItemIcon path={icon} large fit={iconFit} />
      <View className={common.heroInfo}>
        <Text className={common.title + " " + common.heroTitle}>{name}</Text>
        {english && <Text className={common.english}>{english}</Text>}
        <View className={common.tags}>
          <SourceBadge packId={packId} />
        </View>
      </View>
      <PinButton name={name} pinned={pinned} onClick={onPin} />
    </View>
  );
}
