import { Switch, Text, View } from "@tarojs/components";
import { useMobile } from "../../platform/state";
import { catalogueContentPacks } from "../../platform/catalogue-counts";
import { Heading, Notice, Page } from "../../ui/components";
import common from "../../ui/mobile.module.scss";
import styles from "../../features/settings/settings.module.scss";

export default function ModsPage() {
  const { preferences, updatePreferences, storageError } = useMobile();
  const packs = catalogueContentPacks.filter((pack) => pack.id !== "V");
  return (
    <Page detail>
      <Heading title="Mod" />
      <Text className={styles.pageIntro}>
        原版内容始终保留，各个 Mod 可以单独开启或关闭。当前资料基于已核实的 Mod
        组合，不模拟任意安装组合下的补丁变化。
      </Text>
      {storageError && <Notice>{storageError}</Notice>}
      <View className={common.card}>
        {packs.map((pack) => (
          <View className={common.setting} key={pack.id} data-mod-id={pack.id}>
            <View className={common.row}>
              <Text className={common.settingLabel}>{pack.label}</Text>
              <Switch
                color="#456a4e"
                checked={preferences.selectedMods.includes(pack.id)}
                onChange={(event) => {
                  const next = new Set(preferences.selectedMods);
                  if (event.detail.value) {
                    next.add(pack.id);
                  } else {
                    next.delete(pack.id);
                  }
                  updatePreferences({ selectedMods: [...next] });
                }}
                aria-label={`Mod：${pack.label}`}
              />
            </View>
          </View>
        ))}
      </View>
    </Page>
  );
}
